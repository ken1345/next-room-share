"use client";

import Link from 'next/link';
import { MdTrain, MdLocationOn, MdArrowBack, MdCheck, MdPerson, MdFavoriteBorder, MdFavorite, MdFlag, MdStar, MdStarBorder } from 'react-icons/md';
import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import ListingAreaMap from './ListingAreaMap';
import { publicListingRooms } from '@/lib/listing-rooms';
import { getGenderRestrictionLabel } from '@/lib/listing-gender';
import ImageGallery from '@/components/ImageGallery';
import { listingPhotosPending } from '@/lib/little-server-listing-photos';
import { ensureLittleServerListingReference, useLittleServerListings } from '@/lib/little-server-listings-client';

// Using functional component with props
interface RoomDetailClientProps {
    property: any;
    host: any;
    currentUser?: any;
}

export default function RoomDetailClient({ property, host, currentUser: initialUser }: RoomDetailClientProps) {
    // Supabase client from project lib

    // Use local state for user to handle client-side fetching
    const [user, setUser] = useState(initialUser);

    const [isLiked, setIsLiked] = useState(false);
    const [backUrl, setBackUrl] = useState('/search');
    const countedListingId = useRef<string | null>(null);
    const listingId = property?.id;

    useEffect(() => {
        if (!listingId || countedListingId.current === listingId) return;
        countedListingId.current = listingId;
        void supabase.rpc('increment_view_count', { listing_id: listingId }).then(({ error }) => {
            if (error) console.error('[Listing view] Could not record view:', error.code);
        });
    }, [listingId]);

    useEffect(() => {
        // Fetch User if not provided
        if (!user) {
            const fetchUser = async () => {
                const { data: { session } } = await supabase.auth.getSession();
                if (session?.user) setUser(session.user);
            };
            fetchUser();
        }

        // Handle Back URL
        const lastUrl = sessionStorage.getItem('last_search_url');
        if (lastUrl) {
            setBackUrl(lastUrl);
        }

        // Check Like Status
        const checkLikeStatus = async () => {
            if (user && property?.id) {
                const { data } = await supabase
                    .from('favorites')
                    .select('id')
                    .eq('user_id', user.id)
                    .eq('listing_id', property.id)
                    .single();
                setIsLiked(!!data);
            }
        };
        checkLikeStatus();

    }, [property?.id, user, supabase]);

    const handleToggleLike = async () => {
        if (!user) {
            alert("ウォッチリスト登録にはログインが必要です");
            return;
        }

        if (isLiked) {
            // Unlike
            const { error } = await supabase
                .from('favorites')
                .delete()
                .eq('user_id', user.id)
                .eq('listing_id', property.id);

            if (!error) setIsLiked(false);
        } else {
            // Like
            if (useLittleServerListings) {
                try {
                    await ensureLittleServerListingReference(property.id);
                } catch (error) {
                    alert(error instanceof Error ? error.message : 'ウォッチリストに登録できませんでした。');
                    return;
                }
            }
            const { error } = await supabase
                .from('favorites')
                .insert({
                    user_id: user.id,
                    listing_id: property.id
                });

            if (!error) setIsLiked(true);
        }
    };

    // Safely parse arrays
    const amenities = property.amenities || [];
    const equipment = property.equipment || [];
    const images = property.images || [];
    const rooms = publicListingRooms(property);
    const availableRooms = rooms.filter(room => room.available);
    const lowestRent = availableRooms.length ? Math.min(...availableRooms.map(room => room.rent)) : null;
    const area = [property.prefecture, property.city].filter(Boolean).join(' ');
    const mapArea = property.city ? area : [property.prefecture, property.station_name].filter(Boolean).join(' ');
    const rentLabel = lowestRent === null ? '募集終了' : `¥${lowestRent.toLocaleString('ja-JP')} / 月${availableRooms.length > 1 ? '〜' : ''}`;
    const stationLabel = property.station_name
        ? `${property.station_name}${property.minutes_to_station != null ? ` ${property.minutes_to_station}分` : ''}`
        : '最寄駅未設定';

    const buildingTypeLabel: { [key: string]: string } = {
        'detached': '一戸建て',
        'mansion': 'マンション',
        'apartment': 'アパート',
        'other': 'その他'
    };
    const buildingTypeName = property.building_type ? buildingTypeLabel[property.building_type] || property.building_type : '建物種別不明';


    const genderRestrictionLabel = getGenderRestrictionLabel(property.gender_restriction);

    return (
        <div className="min-h-screen bg-background pb-24 font-sans">
            {/* Header (Back & Actions) */}
            <div className="px-4 pt-6 container mx-auto max-w-6xl">
                <Link href={backUrl} className="text-gray-500 hover:text-gray-800 font-bold flex items-center gap-1 text-sm w-fit transition">
                    <MdArrowBack /> 検索に戻る
                </Link>
            </div>

            <div className="container mx-auto max-w-6xl">
                {/* Hero Section (Boxed Layout) */}
                <div className="mt-4 md:mt-6 mx-0 md:mx-4 lg:mx-0">
                    <ImageGallery images={images} title={property.title} emptyMessage={listingPhotosPending ? '写真は準備中です' : undefined} />
                </div>

                <div className="flex flex-col gap-8 px-4 pt-6 lg:flex-row lg:gap-10">
                    {/* Main Content */}
                    <main className="flex-1 min-w-0">
                        {/* Title & Stats */}
                        <div className="mb-8 border-b border-gray-200 pb-6">

                            <h1 className="site-title mb-4">{property.title}</h1>
                            <div className="flex flex-wrap gap-4 text-sm font-bold text-gray-500">
                                <span className="flex items-center gap-1"><MdLocationOn className="text-[#bf0000]" /> {area || 'エリア未設定'}</span>
                                <span className="flex items-center gap-1"><MdTrain className="text-gray-400" /> {stationLabel}</span>
                                <span className="flex items-center gap-1 bg-gray-100 px-2 rounded text-gray-600 border border-gray-200">{buildingTypeName}</span>
                                {genderRestrictionLabel && (
                                    <span className="flex items-center gap-1 bg-gray-100 px-2 rounded text-gray-600 border border-gray-200">{genderRestrictionLabel}</span>
                                )}
                                {property.updated_at && (
                                    <span className="text-xs font-normal text-gray-400 self-center ml-auto">
                                        最終更新: {new Date(property.updated_at).toLocaleDateString()}
                                    </span>
                                )}
                            </div>
                        </div>

                        <nav aria-label="投稿内の移動" className="mb-8 flex flex-wrap gap-x-6 gap-y-2 rounded-xl bg-gray-100 px-4 py-3 text-sm font-semibold text-foreground [&_a:hover]:underline">
                            <a href="#rooms">部屋</a>
                            <a href="#overview">紹介</a>
                            {mapArea && <a href="#location">立地</a>}
                        </nav>

                        <section id="rooms" className="mb-8 scroll-mt-24 border-b border-gray-200 pb-6">
                            <h2 className="section-title mb-5">部屋ごとの募集</h2>
                            <ul className="space-y-4">
                                {rooms.map(room => (
                                    <li key={room.id} className="site-card grid min-h-32 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 p-4 sm:gap-x-4 sm:p-5 xl:min-h-36 xl:grid-cols-[auto_minmax(0,1fr)_auto_auto]">
                                        <img
                                            src={typeof room.photo_url === 'string' && room.photo_url.startsWith('https://') ? room.photo_url : '/nophoto-text.webp'}
                                            alt={typeof room.photo_url === 'string' && room.photo_url.startsWith('https://') ? room.name : '個室写真は準備中'}
                                            className="aspect-square w-20 rounded-xl bg-gray-100 object-cover object-center sm:w-36 xl:w-40"
                                            loading="lazy"
                                            onError={event => {
                                                const image = event.currentTarget;
                                                if (image.getAttribute('src') !== '/nophoto-text.webp') {
                                                    image.src = '/nophoto-text.webp';
                                                    image.alt = '個室写真は準備中';
                                                }
                                            }}
                                        />
                                        <div className="min-w-0">
                                            <h3 className="mb-2 break-words text-lg font-bold leading-snug text-foreground">{room.name}</h3>
                                            {typeof room.description === 'string' && room.description.trim() && (
                                                <p className="mb-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-600">{room.description}</p>
                                            )}
                                            <p className="inline-block rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700">{room.available ? '募集中' : '募集終了'}</p>
                                        </div>
                                        <p className="whitespace-nowrap text-right text-lg font-bold tabular-nums text-foreground sm:text-xl">¥{room.rent.toLocaleString('ja-JP')}<span className="text-sm font-normal text-gray-600"> / 月</span></p>
                                        {room.available && (
                                            <Link href={`/rooms/${property.id}/contact?room=${room.id}`} className="col-span-3 flex min-h-11 items-center justify-center rounded-lg border border-gray-400 px-3 py-2 text-center text-sm font-bold text-foreground transition hover:border-[#bf0000] hover:bg-red-50 hover:text-[#bf0000] xl:col-span-1">
                                                この部屋に問い合わせる
                                            </Link>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </section>

                        {/* Description */}
                        <div id="overview" className="mb-8 scroll-mt-24 border-b border-gray-200 pb-6">
                            <h2 className="section-title mb-5">物件について</h2>
                            <p className="text-gray-600 leading-relaxed whitespace-pre-wrap">
                                {property.description || '詳細な説明はまだありません。ホストに問い合わせてみましょう。'}
                            </p>
                        </div>

                        {/* Shared Facilities */}
                        <div className="mb-8 border-b border-gray-200 pb-6">
                            <h2 className="section-title mb-5">共用設備</h2>
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm font-bold text-gray-600">
                                {equipment.map((item: string, i: number) => (
                                    <div key={i} className="flex items-center gap-2 bg-blue-50 text-blue-800 px-3 py-2 rounded-lg"><MdCheck className="text-blue-500" /> {item}</div>
                                ))}
                                {equipment.length === 0 && <div className="text-gray-400">登録された設備はありません</div>}
                            </div>
                        </div>

                        {/* Personal Equipment */}
                        <div className="mb-8 border-b border-gray-200 pb-6">
                            <h2 className="section-title mb-5">個室設備（部屋にあるもの）</h2>
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm font-bold text-gray-600">
                                {property.personal_equipment && property.personal_equipment.length > 0 ? (
                                    property.personal_equipment.map((item: string, i: number) => (
                                        <div key={i} className="flex items-center gap-2 bg-green-50 text-green-800 px-3 py-2 rounded-lg"><MdCheck className="text-green-500" /> {item}</div>
                                    ))
                                ) : (
                                    <div className="text-gray-400">登録された個室設備はありません</div>
                                )}
                            </div>
                        </div>

                        {/* Amenities / Features */}
                        <div className="mb-8 border-b border-gray-200 pb-6">
                            <h2 className="section-title mb-5">特徴・こだわり</h2>
                            <div className="grid grid-cols-2 gap-4 text-sm font-bold text-gray-600">
                                {amenities.map((item: string, i: number) => (
                                    <div key={i} className="flex items-center gap-2"><MdCheck className="text-green-500" /> {item}</div>
                                ))}
                                {amenities.length === 0 && <div className="text-gray-400">登録された設備はありません</div>}
                            </div>
                        </div>

                        <ListingAreaMap area={mapArea} />

                        {/* Host Info */}
                        <div className="mb-8 pb-6">
                            <h2 className="section-title mb-5">ホストについて</h2>
                            <Link href={host?.id ? `/users/${host.id}?backUrl=/rooms/${property.id}` : '#'} className="site-card p-6 hover:shadow-md transition flex flex-col md:flex-row items-center md:items-start gap-6 group">
                                <div className="flex flex-col items-center">
                                    <div className="w-20 h-20 bg-gray-200 rounded-full flex items-center justify-center text-gray-400 overflow-hidden mb-2 group-hover:opacity-90 transition">
                                        {host?.photo_url ? (
                                            <img src={host.photo_url} alt="Host" className="w-full h-full object-cover" />
                                        ) : (
                                            <MdPerson size={48} />
                                        )}
                                    </div>
                                </div>
                                <div className="flex-1 w-full text-center md:text-left">
                                    <p className="font-bold text-xl text-gray-800 mb-4 group-hover:text-[#bf0000] transition">{host?.display_name || 'Host'}</p>

                                    <div className="grid grid-cols-3 gap-2 border-t border-b border-gray-100 py-4 mb-4">
                                        <div className="text-center md:text-left border-r border-gray-100 last:border-0">
                                            <p className="text-xs text-gray-400 font-bold mb-1">性別</p>
                                            <p className="font-bold text-gray-800">{host?.gender || '-'}</p>
                                        </div>
                                        <div className="text-center md:text-left border-r border-gray-100 last:border-0">
                                            <p className="text-xs text-gray-400 font-bold mb-1">年齢</p>
                                            <p className="font-bold text-gray-800">{host?.age ? `${host.age}歳` : '-'}</p>
                                        </div>
                                        <div className="text-center md:text-left">
                                            <p className="text-xs text-gray-400 font-bold mb-1">職業</p>
                                            <p className="font-bold text-gray-800">{host?.occupation || '-'}</p>
                                        </div>
                                    </div>
                                    <p className="text-xs text-right text-[#bf0000] font-bold">プロフィールを見る &gt;</p>
                                </div>
                            </Link>
                        </div>


                    </main>

                    {/* Sidebar (Sticky CTA) */}
                    <aside className="w-full shrink-0 lg:w-72">
                        <div className="site-card p-5 lg:sticky lg:top-24">
                            <div className="flex items-end justify-center gap-1 mb-6 border-b border-gray-100 pb-4">
                                <span className="text-3xl font-bold text-[#bf0000]">{rentLabel}</span>
                            </div>

                            <a href="#rooms" className="mb-3 flex w-full items-center justify-center rounded-xl bg-[#bf0000] py-4 font-bold text-white hover:bg-[#990000]">
                                部屋を見る
                            </a>

                            <div className="flex gap-2">
                                <button
                                    onClick={handleToggleLike}
                                    className={`flex-1 font-bold py-3 rounded-xl border transition flex items-center justify-center gap-2 ${isLiked
                                        ? 'bg-yellow-50 text-yellow-500 border-yellow-200'
                                        : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'
                                        }`}
                                >
                                    {isLiked ? <MdStar size={24} /> : <MdStarBorder size={24} />}
                                    {isLiked ? 'リスト登録済' : 'ウォッチリスト'}
                                </button>
                                <button
                                    onClick={() => {
                                        if (!user) {
                                            alert("通報するにはログインが必要です");
                                            window.location.href = `/login?redirect=/rooms/${property.id}/report`;
                                        } else {
                                            window.location.href = `/rooms/${property.id}/report`;
                                        }
                                    }}
                                    className="bg-gray-50 text-gray-400 font-bold py-3 px-4 rounded-xl border border-gray-200 hover:bg-red-50 hover:text-red-600 hover:border-red-100 transition"
                                    title="この物件を通報する"
                                >
                                    <MdFlag size={20} />
                                </button>
                            </div>
                        </div>
                    </aside>
                </div>

                {/* Mobile Bottom Action Bar */}
                <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 p-4 px-6 flex items-center justify-between shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)] z-50">
                    <div>
                        <span className="block text-xs font-bold text-gray-500">家賃</span>
                        <span className="text-xl font-bold text-[#bf0000]">{rentLabel}</span>
                    </div>
                    <a href="#rooms" className="bg-[#bf0000] text-white font-bold py-3 px-8 rounded-full shadow-md">
                        部屋を見る
                    </a>
                </div>
            </div>
        </div>
    );
}
