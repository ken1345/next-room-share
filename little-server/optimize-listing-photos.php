<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require __DIR__ . '/listing-database.php';
require __DIR__ . '/listing-image.php';

$privateDirectory = dirname(__DIR__);
$directory = dirname($privateDirectory) . '/pub/roommikke-listing-images/';
$prefix = 'https://dfofox.lsv.jp/roommikke-listing-images/';
$db = listingDatabase();
$catalog = $db->query('SELECT source_hash, destination_url FROM listing_photo_migrations')->fetchAll(PDO::FETCH_ASSOC);
$oldBytes = 0;
$newBytes = 0;
$changes = [];
$failures = 0;

foreach ($catalog as $photo) {
    $oldUrl = $photo['destination_url'];
    $file = basename($oldUrl);
    if (!str_starts_with($oldUrl, $prefix) || !preg_match('/^[a-f0-9]{48}\.(jpg|png|webp)$/D', $file)) {
        $failures++;
        continue;
    }
    $input = $directory . $file;
    $before = @filesize($input);
    $info = @getimagesize($input);
    if ($before === false || $info === false) {
        $failures++;
        continue;
    }
    $oldBytes += $before;
    if ($info[2] === IMAGETYPE_WEBP && max($info[0], $info[1]) <= LISTING_PHOTO_MAX_EDGE && $before <= 300_000) {
        $newBytes += $before;
        continue;
    }

    $temporary = tempnam($privateDirectory, 'optimized-');
    if ($temporary === false) {
        throw new RuntimeException('Cannot stage optimized photo');
    }
    try {
        if (!encodeListingPhotoAsWebp($input, $temporary)) {
            $newBytes += $before;
            $failures++;
            continue;
        }
        $after = filesize($temporary);
        if ($info[2] === IMAGETYPE_WEBP && $after >= $before) {
            $newBytes += $before;
            continue;
        }
        $newFile = substr(hash('sha256', 'optimized-webp-v1:' . $photo['source_hash']), 0, 48) . '.webp';
        if (chmod($temporary, 0644) === false || rename($temporary, $directory . $newFile) === false) {
            throw new RuntimeException('Cannot publish optimized photo');
        }
        $newBytes += $after;
        $changes[$oldUrl] = ['url' => $prefix . $newFile, 'hash' => $photo['source_hash']];
    } finally {
        if (is_file($temporary)) {
            unlink($temporary);
        }
    }
}

if ($changes !== []) {
    $backup = tempnam($privateDirectory, 'photo-url-backup-');
    if ($backup === false || file_put_contents($backup, json_encode($changes, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES)) === false) {
        throw new RuntimeException('Cannot record the original photo URLs');
    }

    $db->beginTransaction();
    try {
        $listings = $db->query('SELECT id, images FROM listings WHERE images IS NOT NULL FOR UPDATE')->fetchAll(PDO::FETCH_ASSOC);
        $writeListing = $db->prepare('UPDATE listings SET images = ? WHERE id = ?');
        foreach ($listings as $row) {
            $original = json_decode($row['images'], true, 512, JSON_THROW_ON_ERROR);
            $photos = array_map(static fn (string $url): string => $changes[$url]['url'] ?? $url, $original);
            if ($photos !== $original) {
                $writeListing->execute([json_encode($photos, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES), $row['id']]);
            }
        }
        $writeMapping = $db->prepare('UPDATE listing_photo_migrations SET destination_url = ? WHERE source_hash = ? AND destination_url = ?');
        foreach ($changes as $oldUrl => $change) {
            $writeMapping->execute([$change['url'], $change['hash'], $oldUrl]);
            if ($writeMapping->rowCount() !== 1) {
                throw new RuntimeException('Photo migration changed concurrently');
            }
        }
        $db->commit();
    } catch (Throwable $error) {
        $db->rollBack();
        throw $error;
    }
}

echo json_encode([
    'images' => count($catalog),
    'updated' => count($changes),
    'before_bytes' => $oldBytes,
    'active_bytes' => $newBytes,
    'failures' => $failures,
], JSON_THROW_ON_ERROR), PHP_EOL;
exit($failures === 0 ? 0 : 1);
