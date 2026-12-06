<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require __DIR__ . '/listing-database.php';

const SOURCE_PREFIX = 'https://npyltdogbuvnorjapeym.supabase.co/storage/v1/object/public/images/';
const DESTINATION_PREFIX = 'https://dfofox.lsv.jp/roommikke-listing-images/';
const MAX_PHOTO_BYTES = 32 * 1024 * 1024;

function copyPhoto(string $sourceUrl, string $directory, string $privateDirectory): ?string
{
    if (!str_starts_with($sourceUrl, SOURCE_PREFIX)) {
        return null;
    }
    $temporaryPath = tempnam($privateDirectory, 'photo-');
    if ($temporaryPath === false) {
        throw new RuntimeException('Cannot open temporary photo file');
    }
    $file = null;
    try {
        $file = fopen($temporaryPath, 'wb');
        if ($file === false) {
            throw new RuntimeException('Cannot write temporary photo file');
        }
        $size = 0;
        $curl = curl_init($sourceUrl);
        curl_setopt_array($curl, [
            CURLOPT_CONNECTTIMEOUT => 6,
            CURLOPT_TIMEOUT => 45,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk) use ($file, &$size): int {
                $size += strlen($chunk);
                return $size > MAX_PHOTO_BYTES ? 0 : (int) fwrite($file, $chunk);
            },
        ]);
        $downloaded = curl_exec($curl);
        $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        curl_close($curl);
        fclose($file);
        $file = null;
        if ($downloaded !== true || $status !== 200) {
            return null;
        }
        $image = @getimagesize($temporaryPath);
        $extension = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp'][$image[2] ?? 0] ?? null;
        if ($extension === null) {
            return null;
        }
        $filename = substr(hash('sha256', $sourceUrl), 0, 48) . '.' . $extension;
        if (!chmod($temporaryPath, 0644) || !rename($temporaryPath, $directory . '/' . $filename)) {
            throw new RuntimeException('Cannot publish verified photo');
        }
        return DESTINATION_PREFIX . $filename;
    } finally {
        if (is_resource($file)) {
            fclose($file);
        }
        if (is_file($temporaryPath)) {
            unlink($temporaryPath);
        }
    }
}

$privateDirectory = dirname(__DIR__);
$directory = dirname($privateDirectory) . '/pub/roommikke-listing-images';
if (!is_dir($directory) && !mkdir($directory, 0755) && !is_dir($directory)) {
    throw new RuntimeException('Photo destination is unavailable');
}

$db = listingDatabase();
$db->exec('CREATE TABLE IF NOT EXISTS listing_photo_migrations (
    source_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    source_url TEXT NOT NULL,
    destination_url TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
$readMapping = $db->prepare('SELECT destination_url FROM listing_photo_migrations WHERE source_hash = ?');
$recordMapping = $db->prepare('INSERT IGNORE INTO listing_photo_migrations (source_hash, source_url, destination_url) VALUES (?, ?, ?)');
$update = $db->prepare('UPDATE listings SET images = ? WHERE id = ? AND BINARY images = BINARY ?');
$rows = $db->query('SELECT id, images FROM listings WHERE images IS NOT NULL ORDER BY id')->fetchAll(PDO::FETCH_ASSOC);
$updated = 0;
$downloaded = 0;
$remaining = [];
$conflicts = 0;

foreach ($rows as $row) {
    $original = json_decode($row['images'], true, 512, JSON_THROW_ON_ERROR);
    $images = $original;
    foreach ($original as $position => $url) {
        if (!is_string($url) || !str_starts_with($url, SOURCE_PREFIX)) {
            continue;
        }
        $hash = hash('sha256', $url);
        $readMapping->execute([$hash]);
        $destination = $readMapping->fetchColumn();
        if ($destination === false || !is_file($directory . '/' . basename($destination))) {
            $destination = copyPhoto($url, $directory, $privateDirectory);
            if ($destination === null) {
                $remaining[$hash] = true;
                continue;
            }
            $recordMapping->execute([$hash, $url, $destination]);
            $downloaded++;
        }
        $images[$position] = $destination;
    }
    if ($images !== $original) {
        $update->execute([json_encode($images, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), $row['id'], $row['images']]);
        $updated += $update->rowCount();
        $conflicts += (int) ($update->rowCount() === 0);
    }
}

echo json_encode([
    'downloaded' => $downloaded,
    'listings_updated' => $updated,
    'unavailable_unique_photos' => count($remaining),
    'concurrent_changes' => $conflicts,
], JSON_THROW_ON_ERROR), PHP_EOL;
exit($remaining === [] && $conflicts === 0 ? 0 : 1);
