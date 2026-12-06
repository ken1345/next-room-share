export type ListingRoom = {
    id: string;
    name: string;
    rent: number;
    available: boolean;
    photo_url?: string;
    description?: string;
};

export const primaryRoomId = '00000000-0000-0000-0000-000000000000';

export function readListingRooms(value: unknown): ListingRoom[] {
    if (!Array.isArray(value)) return [];
    return value.filter((room): room is ListingRoom =>
        room && typeof room.id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(room.id) &&
        typeof room.name === 'string' && room.name.trim().length > 0 && room.name.length <= 80 &&
        Number.isInteger(room.rent) && room.rent >= 0 && room.rent <= 2147483647 &&
        typeof room.available === 'boolean'
    );
}

export function publicListingRooms(listing: { additional_rooms?: unknown; room_type?: string; price: number }): ListingRoom[] {
    const rooms = readListingRooms(listing.additional_rooms);
    if (rooms.some(room => room.id === primaryRoomId)) return rooms;
    const labels: Record<string, string> = { private: '個室', semi: '半個室', dormitory: 'ドミトリー', dorm: 'ドミトリー' };
    return [{ id: primaryRoomId, name: labels[listing.room_type ?? ''] ?? '募集部屋', rent: listing.price, available: true }, ...rooms];
}
