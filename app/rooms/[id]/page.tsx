import type { Metadata } from 'next';
import Link from 'next/link';
import { MdArrowBack } from 'react-icons/md';
import { supabase } from '@/lib/supabase';
import RoomDetailClient from '@/components/rooms/RoomDetailClient';

import { extractIdFromSlug } from '@/lib/url-utils';
import { readPublicLittleServerListing, useLittleServerListings } from '@/lib/little-server-listings';

type PageProps = {
    params: Promise<{ id: string }>;
};

async function getListing(idSlug: string) {
    const id = extractIdFromSlug(idSlug);
    if (useLittleServerListings) return readPublicLittleServerListing(id);

    const { data: listing, error } = await supabase
        .from('listings')
        .select('*')
        .eq('id', id)
        .single();

    if (error || !listing) return null;
    return listing;
}

async function getHost(hostId: string) {
    const { data: host, error } = await supabase
        .from('users')
        .select('id, display_name, photo_url, gender, age, occupation')
        .eq('id', hostId)
        .single();

    if (error || !host) return null;
    return host;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
    const { id } = await params;
    const listing = await getListing(id);

    if (!listing) {
        return {
            title: '物件が見つかりません | ルームシェアmikke',
        };
    }

    return {
        title: `${listing.title} | ルームシェアmikke`,
        description: listing.description ? listing.description.substring(0, 120) : `${[listing.prefecture, listing.city].filter(Boolean).join(' ')}のシェアハウス情報。`,
        openGraph: {
            title: listing.title,
            description: listing.description ? listing.description.substring(0, 120) : undefined,
            images: listing.images && listing.images.length > 0 ? [listing.images[0]] : [],
        },
    };
}

// No change needed for 404 link, but ensuring consistency.
// The main change was handled in getListing above.
export default async function RoomPage({ params }: PageProps) {
    const { id } = await params;
    const listing = await getListing(id);
    // ...

    if (!listing) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center bg-background">
                <h1 className="text-2xl font-bold text-gray-800 mb-4">物件が見つかりませんでした</h1>
                <Link href="/search" className="text-[#bf0000] font-bold hover:underline flex items-center gap-1">
                    <MdArrowBack /> 検索に戻る
                </Link>
            </div>
        );
    }

    const host = listing.host_id ? await getHost(listing.host_id) : null;

    return <RoomDetailClient property={{ ...listing, address: null, latitude: null, longitude: null }} host={host} />;
}
