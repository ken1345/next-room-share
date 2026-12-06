
"use client";
import { primaryRoomId, readListingRooms, type ListingRoom } from '@/lib/listing-rooms';
import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { requestLittleServerListings, useLittleServerListings } from '@/lib/little-server-listings-client';
import { isLittleServerListingPhoto } from '@/lib/little-server-listing-photos';
import { MdCloudUpload, MdHome, MdAttachMoney, MdTrain, MdInfo, MdCheck, MdArrowBack, MdEdit, MdChevronLeft, MdChevronRight } from 'react-icons/md';
import PhotoPropertyCard from '@/components/PhotoPropertyCard';
import TRAIN_DATA_JSON from '@/data/pref_line_station_full.json';
import REGION_MAPPING from '@/data/region-mapping.json';
import AREA_DATA_JSON from '@/data/generated-area-data.json';

const TRAIN_DATA: { [key: string]: { [key: string]: string[] } } = TRAIN_DATA_JSON;
const REGION_DATA: { [key: string]: string } = REGION_MAPPING;
const AREA_DATA: { [key: string]: { [key: string]: string[] } } = AREA_DATA_JSON;
const UNIQUE_REGIONS = Array.from(new Set(Object.values(REGION_DATA)));

function RoomPhotoInput({ label, photo, onChange }: {
    label: string;
    photo?: File | string;
    onChange: (photo: File | undefined) => void;
}) {
    const [preview, setPreview] = useState<string>();

    useEffect(() => {
        if (!photo || typeof photo === 'string') {
            setPreview(undefined);
            return;
        }
        const url = URL.createObjectURL(photo);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [photo]);

    const src = typeof photo === 'string' ? photo : preview;

    return (
        <div className="flex flex-wrap items-center gap-3">
            {src && <img src={src} alt={label} className="size-20 rounded-lg object-cover" />}
            <label className="grid gap-1 text-sm">
                <span className="font-bold">{label}</span>
                <input type="file" accept="image/*" className="max-w-full text-sm"
                    onChange={event => {
                        const file = event.currentTarget.files?.[0];
                        if (file) onChange(file);
                        event.currentTarget.value = '';
                    }}
                />
            </label>
            {photo && <button type="button" onClick={() => onChange(undefined)} className="text-sm font-bold text-[#bf0000]">写真を外す</button>}
        </div>
    );
}

function HostPageContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const editId = searchParams.get('edit');
    // Auth State
    const [user, setUser] = useState<any>(null);
    const [loadingAuth, setLoadingAuth] = useState(true);

    // Flow State: 'input' | 'confirm' | 'complete'
    const [step, setStep] = useState<'input' | 'confirm' | 'complete'>('input');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const previewPhoto = (image: { type: string; url: string }) =>
        useLittleServerListings && image.type === 'existing' && !isLittleServerListingPhoto(image.url)
            ? '/nophoto-text.webp'
            : image.url;

    // Form State
    const [form, setForm] = useState({
        title: '',
        description: '',
        region: '',
        prefecture: '東京都',
        city: '',
        stationLine: '',
        stationName: '',
        minutesToStation: '',
        rent: '',
        type: 'private', // private, semi, shared
        gender: 'any',
        amenities: [] as string[],
        equipment: [] as string[],
        personalEquipment: [] as string[],
        buildingType: 'mansion',
    });

    // Get cities for current prefecture
    const cities = React.useMemo(() => {
        if (!form.prefecture) return [];
        const region = REGION_DATA[form.prefecture];
        if (!region) return [];
        return AREA_DATA[region]?.[form.prefecture] || [];
    }, [form.prefecture]);

    const buildingTypeOptions = [
        { value: 'detached', label: '一戸建て' },
        { value: 'mansion', label: 'マンション' },
        { value: 'apartment', label: 'アパート' },
        { value: 'other', label: 'その他' }
    ];

    const equipmentOptions = [
        "炊飯器", "電子レンジ", "冷蔵庫", "食洗器", "シャワー", "お風呂", "洗濯機", "トイレ", "テレビ", "エアコン", "Wifi",
        "掃除機", "ドライヤー", "アイロン", "オートロック"
    ];

    const personalEquipmentOptions = [
        "布団", "ベッド", "エアコン", "インターネット", "テレビ", "机", "椅子", "収納", "ベランダ", "フローリング", "畳"
    ];

    const amenityOptions = [
        "即入居可",
        "住民票登録可",
        "年齢制限なし",
        "預り金なし",
        "駐車場有",
        "駐輪場有",
        "ペット相談可",
        "高速インターネット(光回線)",
        "外国人歓迎",
        "楽器可",
        "DIY可",
        "鍵付き個室",
        "2人入居可",
        "光熱費込み",
        "仕事場利用可",
        "友人宿泊可",
        "カップル可",
        "家族宿泊可",
        "喫煙可",
        "新築",
        "リノベ"
    ];

    const toggleAmenity = (option: string) => {
        setForm(prev => {
            const newAmenities = prev.amenities.includes(option)
                ? prev.amenities.filter(a => a !== option)
                : [...prev.amenities, option];
            return { ...prev, amenities: newAmenities };
        });
    };

    const toggleEquipment = (option: string) => {
        setForm(prev => {
            const newEquipment = prev.equipment.includes(option)
                ? prev.equipment.filter(a => a !== option)
                : [...prev.equipment, option];
            return { ...prev, equipment: newEquipment };
        });
    };

    const togglePersonalEquipment = (option: string) => {
        setForm(prev => {
            const newPersonal = prev.personalEquipment.includes(option)
                ? prev.personalEquipment.filter(a => a !== option)
                : [...prev.personalEquipment, option];
            return { ...prev, personalEquipment: newPersonal };
        });
    };

    // Image State
    type ImageItem =
        | { type: 'existing', url: string }
        | { type: 'new', file: File, url: string };

    const [primaryAvailable, setPrimaryAvailable] = useState(true);
    const [primaryRoomName, setPrimaryRoomName] = useState('');
    const [primaryRoomDescription, setPrimaryRoomDescription] = useState('');
    const [additionalRooms, setAdditionalRooms] = useState<ListingRoom[]>([]);
    const [roomPhotos, setRoomPhotos] = useState<Partial<Record<string, File | string>>>({});
    const [images, setImages] = useState<ImageItem[]>([]);
    const [originalHostId, setOriginalHostId] = useState<string | null>(null);
    const [isDraggingFile, setIsDraggingFile] = useState(false);
    const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
    const [completedId, setCompletedId] = useState<string | null>(null);

    useEffect(() => {
        // Initial check
        const checkUser = async () => {
            const { data: { session } } = await supabase.auth.getSession();
            setUser(session?.user || null);
            setLoadingAuth(false);
        };
        checkUser();

        // Listener for changes
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            setUser(session?.user || null);
            setLoadingAuth(false);
        });

        return () => subscription.unsubscribe();
        return () => subscription.unsubscribe();
    }, []);

    // Edit Mode: Fetch Data
    useEffect(() => {
        if (!editId) return;
        const fetchListing = async () => {
            const { data, error } = useLittleServerListings
                ? await requestLittleServerListings<{ listings: any[] }>(new URLSearchParams({ id: editId, mine: '1' }))
                    .then(({ listings }) => ({ data: listings[0], error: null }))
                    .catch(error => ({ data: null, error }))
                : await supabase
                .from('listings')
                .select('*')
                .eq('id', editId)
                .single();

            if (data) {
                const rooms = readListingRooms(data.additional_rooms);
                const primaryRoom = rooms.find(room => room.id === primaryRoomId);
                setPrimaryAvailable(primaryRoom?.available ?? true);
                setPrimaryRoomName(primaryRoom?.name ?? '');
                setPrimaryRoomDescription(primaryRoom?.description ?? '');
                setAdditionalRooms(rooms.filter(room => room.id !== primaryRoomId));
                setRoomPhotos(Object.fromEntries(rooms.flatMap(room =>
                    typeof room.photo_url === 'string' &&
                    (!useLittleServerListings || isLittleServerListingPhoto(room.photo_url))
                        ? [[room.id, room.photo_url]] : []
                )));
                setForm({
                    title: data.title,
                    description: data.description,
                    region: REGION_DATA[data.prefecture] || '',
                    prefecture: data.prefecture,
                    city: data.city,
                    stationLine: data.station_line,
                    stationName: data.station_name,
                    minutesToStation: data.minutes_to_station ? String(data.minutes_to_station) : '',
                    rent: String(data.price),
                    type: data.room_type,
                    gender: data.gender_restriction,
                    amenities: data.amenities || [],
                    equipment: data.equipment || [],
                    personalEquipment: data.personal_equipment || [],
                    buildingType: data.building_type || 'mansion',
                });
                if (data.images) {
                    setImages(data.images.map((url: string) => ({ type: 'existing', url })));
                }
                setOriginalHostId(data.host_id);
            } else if (error) {
                console.error("Error fetching listing:", error);
            }
        };
        fetchListing();
    }, [editId]);

    // WebP Conversion Utility
    const convertToWebP = async (file: File, maxEdge = Infinity): Promise<File> => {
        return new Promise((resolve, reject) => {
            const img = new Image();
            const source = URL.createObjectURL(file);
            img.onload = () => {
                URL.revokeObjectURL(source);
                const canvas = document.createElement('canvas');
                const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
                canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
                canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    reject(new Error('Canvas context not available'));
                    return;
                }
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                canvas.toBlob((blob) => {
                    if (blob?.type === 'image/webp') {
                        const newFile = new File([blob], file.name.replace(/\.[^/.]+$/, "") + ".webp", {
                            type: 'image/webp',
                            lastModified: Date.now(),
                        });
                        resolve(newFile);
                    } else {
                        reject(new Error('Conversion failed'));
                    }
                }, 'image/webp', 0.8); // Quality 0.8
            };
            img.onerror = () => {
                URL.revokeObjectURL(source);
                reject(new Error('Image decoding failed'));
            };
            img.src = source;
        });
    };

    const processFiles = async (files: FileList | File[]) => {
        const fileArray = Array.from(files);
        for (const originalFile of fileArray) {
            if (!originalFile.type.startsWith('image/')) continue;

            try {
                // Convert to WebP immediately
                const webpFile = await convertToWebP(originalFile);
                const url = URL.createObjectURL(webpFile);
                setImages(prev => [...prev, { type: 'new', file: webpFile, url }]);
            } catch (error) {
                console.error("WebP conversion failed:", error);
                // Fallback
                const url = URL.createObjectURL(originalFile);
                setImages(prev => [...prev, { type: 'new', file: originalFile, url }]);
            }
        }
    };

    const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            processFiles(e.target.files);
        }
    };

    // File Drag Handlers
    const handleFileDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDraggingFile(true);
    };

    const handleFileDragLeave = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDraggingFile(false);
    };

    const handleFileDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDraggingFile(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            processFiles(e.dataTransfer.files);
        }
    };

    // Sort Drag Handlers
    const handleSortDragStart = (e: React.DragEvent, index: number) => {
        setDraggedIndex(index);
        // Ensure effect allows drop
        e.dataTransfer.effectAllowed = "move";
    };

    const handleSortDragOver = (e: React.DragEvent, index: number) => {
        e.preventDefault(); // Necessary to allow dropping
        e.dataTransfer.dropEffect = "move";
    };

    const handleSortDrop = (e: React.DragEvent, dropIndex: number) => {
        e.preventDefault();
        if (draggedIndex === null || draggedIndex === dropIndex) return;

        setImages(prev => {
            const newImages = [...prev];
            const [draggedItem] = newImages.splice(draggedIndex, 1);
            newImages.splice(dropIndex, 0, draggedItem);
            return newImages;
        });
        setDraggedIndex(null);
    };

    const removeImage = (index: number) => {
        setImages(prev => {
            const target = prev[index];
            if (target.type === 'new') {
                URL.revokeObjectURL(target.url);
            }
            return prev.filter((_, i) => i !== index);
        });
    };

    const moveImage = (index: number, direction: 'left' | 'right') => {
        setImages(prev => {
            const newImages = [...prev];
            const targetIndex = direction === 'left' ? index - 1 : index + 1;

            if (targetIndex >= 0 && targetIndex < newImages.length) {
                const temp = newImages[targetIndex];
                newImages[targetIndex] = newImages[index];
                newImages[index] = temp;
            }
            return newImages;
        });
    };

    const renderRoomPhoto = (roomId: string, label: string) => (
        <RoomPhotoInput
            label={label}
            photo={roomPhotos[roomId]}
            onChange={photo => setRoomPhotos(current => ({ ...current, [roomId]: photo }))}
        />
    );

    const primaryRoomTitle = primaryRoomName.trim() ||
        (form.type === 'private' ? '個室' : form.type === 'semi' ? '半個室' : 'ドミトリー');

    const handleCheck = (e: React.FormEvent) => {
        e.preventDefault();
        if (readListingRooms(additionalRooms).length !== additionalRooms.length) {
            alert('部屋名と月額家賃を確認してください。');
            return;
        }
        window.scrollTo(0, 0);
        setStep('confirm');
    };

    const uploadListingPhoto = async (file: File, ownerId: string) => {
        if (useLittleServerListings) {
            const { url } = await requestLittleServerListings<{ url: string }>(
                new URLSearchParams({ upload: '1' }), { method: 'POST', body: file },
            );
            return url;
        }

        const extension = file.name.split('.').pop() || 'webp';
        const path = `listings/${ownerId}/${crypto.randomUUID()}.${extension}`;
        const { error } = await supabase.storage.from('images').upload(path, file);
        if (error) throw error;
        const { data } = supabase.storage.from('images').getPublicUrl(path);
        return data.publicUrl;
    };

    const handleFinalSubmit = async () => {
        if (!user) return;

        // Check ownership before submitting if editing
        if (editId && originalHostId && user.id !== originalHostId) {
            alert(`エラー: あなたはこの物件の作成者ではありません。`);
            return;
        }

        setIsSubmitting(true);

        try {
            // 0. Ensure User Profile Exists (Fix for FK violation)
            const { data: profile } = await supabase.from('users').select('id').eq('id', user.id).single();
            if (!profile) {
                console.log("Creating missing public profile on host page...");
                const { error: createError } = await supabase.from('users').insert({
                    id: user.id,
                    display_name: user.user_metadata?.full_name || 'User',
                    photo_url: user.user_metadata?.avatar_url || null,
                });
                if (createError) throw createError;
            }

            // --- AI Content Moderation Check ---
            try {
                const textToCheck = [
                    form.title, form.description, primaryRoomTitle, primaryRoomDescription,
                    ...additionalRooms.flatMap(room => [room.name, room.description]),
                ].join('\n');
                for (const text of textToCheck.match(/[\s\S]{1,10000}/gu) ?? []) {
                    if (!text.trim()) continue;
                    const modResponse = await fetch('/api/moderation/check', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ text }),
                    });
                    if (!modResponse.ok) continue;
                    const modResult = await modResponse.json();
                    if (modResult.flagged) {
                        alert(`投稿内容に不適切な表現が含まれている可能性があります。\n(理由: ${modResult.categories.join(', ')})`);
                        setIsSubmitting(false);
                        return; // Stop submission
                    }
                }
            } catch (e) {
                console.warn("Moderation check failed, proceeding anyway...", e);
            }
            // -----------------------------------

            const roomsToSave: ListingRoom[] = [
                {
                    id: primaryRoomId,
                    name: primaryRoomTitle,
                    description: primaryRoomDescription.trim(),
                    rent: parseInt(form.rent),
                    available: primaryAvailable,
                },
                ...additionalRooms.map(room => ({ ...room, name: room.name.trim(), description: room.description?.trim() })),
            ];
            for (const room of roomsToSave) {
                const photo = roomPhotos[room.id];
                delete room.photo_url;
                if (typeof photo === 'string') {
                    room.photo_url = photo;
                } else if (photo) {
                    const webp = await convertToWebP(photo, 1600).catch(() => {
                        throw new Error(`「${room.name}」の写真をWebPに変換できませんでした。別の画像を選んでください。`);
                    });
                    const url = await uploadListingPhoto(webp, user.id);
                    room.photo_url = url;
                    setRoomPhotos(current => ({ ...current, [room.id]: url }));
                }
            }

            const uploadedImageUrls: string[] = [];
            for (const img of images) {
                uploadedImageUrls.push(img.type === 'existing' ? img.url : await uploadListingPhoto(img.file, user.id));
            }

            const payload = {
                title: form.title,
                description: form.description,
                price: parseInt(form.rent),
                address: `${form.prefecture}${form.city}`,
                // Detalied location info for filtering
                prefecture: form.prefecture,
                city: form.city,
                // Generate Slug
                slug: '', // Placeholder (English)
                slug_jp: '', // Placeholder (Japanese)
                station_line: form.stationLine,
                station_name: form.stationName,
                minutes_to_station: form.minutesToStation ? parseInt(form.minutesToStation) : null,
                // Type and Gender
                // Type and Gender
                room_type: form.type,
                gender_restriction: form.gender,
                building_type: form.buildingType,

                latitude: 35.681236,
                longitude: 139.767125,
                amenities: form.amenities,
                equipment: form.equipment,
                personal_equipment: form.personalEquipment,
                additional_rooms: roomsToSave,
                images: uploadedImageUrls,
            };

            // Generate Slug via API
            try {
                const locationString = `${form.prefecture} ${form.city}`;

                // 1. Generate English Slug
                const slugRes = await fetch('/api/generate-slug', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ text: locationString }),
                });
                if (slugRes.ok) {
                    const { slug } = await slugRes.json();
                    if (slug) {
                        (payload as any).slug = slug;
                    }
                }

                // 2. Generate Japanese Slug (simple concat with hyphens)
                // "東京都 渋谷区" -> "東京都-渋谷区"
                const slugJp = `${form.prefecture}-${form.city}`.replace(/\s+/g, '-');
                (payload as any).slug_jp = slugJp;

            } catch (e) {
                console.error("Failed to generate slug:", e);
            }

            let error;
            if (useLittleServerListings) {
                const id = editId || crypto.randomUUID();
                await requestLittleServerListings(new URLSearchParams({ id }), {
                    method: editId ? 'PATCH' : 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                });
                setCompletedId(id);
            } else if (editId) {
                const { data: updatedData, error: updateError } = await supabase
                    .from('listings')
                    .update({ ...payload, host_id: user.id })
                    .eq('id', editId)
                    .select(); // Return the updated row

                if (updatedData && updatedData.length === 0) {
                    throw new Error("更新できませんでした。権限がないか、物件が存在しません。");
                }
                error = updateError;
                setCompletedId(editId);
            } else {
                const { data: insertedData, error: insertError } = await supabase
                    .from('listings')
                    .insert({ ...payload, host_id: user.id })
                    .select();

                if (insertedData && insertedData.length > 0) {
                    setCompletedId(insertedData[0].id);
                }
                error = insertError;
            }

            if (error) throw error;

            window.scrollTo(0, 0);
            setStep('complete');
        } catch (error: any) {
            console.error("Submission Error:", error);
            alert("掲載に失敗しました: " + error.message);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleBackToInput = () => {
        window.scrollTo(0, 0);
        setStep('input');
    };

    // Completion View
    if (step === 'complete') {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center font-sans">
                <div className="bg-white p-10 rounded-xl shadow-lg text-center max-w-md w-full">
                    <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
                        <MdCheck className="text-4xl text-green-600" />
                    </div>
                    <h2 className="text-2xl font-bold text-gray-800 mb-2">{editId ? '修正完了しました！' : '掲載完了しました！'}</h2>
                    <p className="text-gray-500 mb-6">{editId ? '物件情報が更新されました。' : 'あなたの部屋が公開されました。'}<br />お問い合わせをお待ちください。</p>
                    <div className="flex flex-col gap-3">
                        {completedId && (
                            <Link href={`/rooms/${completedId}`} className="bg-gray-100 text-gray-800 font-bold py-3 px-8 rounded-full hover:bg-gray-200 transition">
                                物件を確認する
                            </Link>
                        )}
                        <Link href="/" className="bg-[#bf0000] text-white font-bold py-3 px-8 rounded-full shadow-md hover:opacity-80 transition">
                            トップに戻る
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    if (loadingAuth) {
        return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
    }

    // Not Logged In View
    if (!user) {
        return (
            <div className="min-h-screen bg-background flex flex-col items-center justify-center font-sans p-4">
                <div className="bg-white p-8 md:p-12 rounded-2xl shadow-xl max-w-lg w-full text-center">
                    <MdHome className="text-6xl text-[#bf0000] mx-auto mb-4" />
                    <h1 className="site-title mb-2">ホストとして登録</h1>
                    <p className="text-gray-500 mb-8">お部屋を貸し出すにはログインが必要です。<br />素敵なルームメイトを見つけましょう。</p>

                    <div className="space-y-4">
                        <Link
                            href="/login?redirect=/host"
                            className="block w-full bg-[#bf0000] text-white font-bold py-3.5 rounded-lg shadow hover:bg-[#900000] transition text-lg"
                        >
                            ログインして始める
                        </Link>
                        <Link
                            href="/signup?redirect=/host"
                            className="block w-full bg-white text-gray-700 border border-gray-300 font-bold py-3.5 rounded-lg hover:bg-gray-50 transition"
                        >
                            新規会員登録
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    // Confirmation View
    if (step === 'confirm') {
        return (
            <div className="min-h-screen bg-background py-12 font-sans">
                <div className="container mx-auto px-4 max-w-4xl">
                    <div className="mb-6">
                        <button onClick={handleBackToInput} className="text-gray-500 hover:text-gray-800 flex items-center gap-1 font-bold">
                            <MdArrowBack /> 修正する
                        </button>
                    </div>

                    <h1 className="site-title mb-8 text-center">入力内容の確認</h1>
                    <section className="mb-6 rounded-xl border bg-white p-4">
                        <h2 className="mb-2 font-bold">部屋ごとの募集</h2>
                        <p className="text-sm">1部屋目 · {primaryRoomTitle} · ¥{Number(form.rent).toLocaleString('ja-JP')}/月 · {primaryAvailable ? '募集中' : '募集終了'}{roomPhotos[primaryRoomId] && ' · 写真あり'}</p>
                        {primaryRoomDescription.trim() && <p className="mb-2 whitespace-pre-wrap break-words text-sm text-gray-600">{primaryRoomDescription.trim()}</p>}
                        {additionalRooms.map(room => (
                            <div key={room.id} className="mb-2">
                                <p className="text-sm">{room.name} · ¥{room.rent.toLocaleString('ja-JP')}/月 · {room.available ? '募集中' : '募集終了'}{roomPhotos[room.id] && ' · 写真あり'}</p>
                                {room.description?.trim() && <p className="whitespace-pre-wrap break-words text-sm text-gray-600">{room.description.trim()}</p>}
                            </div>
                        ))}
                    </section>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                        {/* Preview Card */}
                        <div className="md:col-span-1">
                            <h3 className="font-bold text-gray-600 mb-4 text-center md:text-left">検索結果での表示</h3>
                            <div className="max-w-sm mx-auto md:mx-0">
                                <PhotoPropertyCard
                                    imageUrl={images.length > 0 ? images[0].url : undefined}
                                    image={images.length > 0 ? undefined : 'bg-gray-200'}
                                    price={form.rent}
                                    station={`${form.stationName} ${form.minutesToStation}分`}
                                    badges={[
                                        form.type === 'private' ? '個室' : form.type === 'semi' ? '半個室' : 'ドミトリー',
                                        form.gender === 'female' ? '女性限定' : form.gender === 'male' ? '男性限定' : '性別不問'
                                    ]}
                                    title={form.title}
                                    prefecture={form.prefecture}
                                    city={form.city}
                                />
                            </div>
                            <p className="text-xs text-gray-400 mt-2 text-center md:text-left">※実際の表示イメージです</p>
                        </div>

                        {/* Data Summary */}
                        <div className="md:col-span-2 space-y-6">
                            <div className="bg-white p-8 rounded-xl shadow-sm border border-gray-100">
                                <h2 className="section-title mb-6 flex items-center gap-2 pb-2 border-b">
                                    <MdInfo className="text-gray-400" /> 登録情報
                                </h2>
                                <dl className="grid grid-cols-1 gap-y-4">
                                    <div className="grid grid-cols-3 border-b border-gray-50 pb-2">
                                        <dt className="text-gray-500 text-sm font-bold">タイトル</dt>
                                        <dd className="col-span-2 font-bold text-gray-800">{form.title}</dd>
                                    </div>
                                    <div className="grid grid-cols-3 border-b border-gray-50 pb-2">
                                        <dt className="text-gray-500 text-sm font-bold">紹介文</dt>
                                        <dd className="col-span-2 text-sm text-gray-600 whitespace-pre-wrap">{form.description}</dd>
                                    </div>
                                    <div className="grid grid-cols-3 border-b border-gray-50 pb-2">
                                        <dt className="text-gray-500 text-sm font-bold">家賃</dt>
                                        <dd className="col-span-2 font-bold text-[#bf0000] text-lg">¥{form.rent}</dd>
                                    </div>
                                    <div className="grid grid-cols-3 border-b border-gray-50 pb-2">
                                        <dt className="text-gray-500 text-sm font-bold">エリア</dt>
                                        <dd className="col-span-2 text-gray-800">{form.prefecture} {form.city}</dd>
                                    </div>
                                    <div className="grid grid-cols-3 border-b border-gray-50 pb-2">
                                        <dt className="text-gray-500 text-sm font-bold">最寄り駅</dt>
                                        <dd className="col-span-2 text-gray-800">{form.stationLine} {form.stationName} 徒歩{form.minutesToStation}分</dd>
                                    </div>
                                    <div className="grid grid-cols-3 border-b border-gray-50 pb-2">
                                        <dt className="text-gray-500 text-sm font-bold">タイプ・条件</dt>
                                        <dd className="col-span-2 text-gray-800">
                                            {form.type === 'private' ? '個室' : form.type === 'semi' ? '半個室' : 'ドミトリー'} /
                                            {form.gender === 'female' ? ' 女性限定' : form.gender === 'male' ? ' 男性限定' : ' 性別不問'}
                                        </dd>
                                    </div>
                                    <div className="grid grid-cols-3 border-b border-gray-50 pb-2">
                                        <dt className="text-gray-500 text-sm font-bold">こだわり条件</dt>
                                        <dd className="col-span-2 text-gray-800">
                                            {form.amenities.length > 0 ? (
                                                <div className="flex flex-wrap gap-1">
                                                    {form.amenities.map(tag => (
                                                        <span key={tag} className="text-xs bg-red-50 text-[#bf0000] px-2 py-1 rounded-full font-bold">
                                                            {tag}
                                                        </span>
                                                    ))}
                                                </div>
                                            ) : (
                                                <span className="text-gray-400 text-xs">なし</span>
                                            )}
                                        </dd>
                                    </div>
                                    <div className="grid grid-cols-3 border-b border-gray-50 pb-2">
                                        <dt className="text-gray-500 text-sm font-bold">個室設備</dt>
                                        <dd className="col-span-2 text-gray-800">
                                            {form.personalEquipment.length > 0 ? (
                                                <div className="flex flex-wrap gap-1">
                                                    {form.personalEquipment.map(tag => (
                                                        <span key={tag} className="text-xs bg-blue-50 text-blue-600 px-2 py-1 rounded-full font-bold">
                                                            {tag}
                                                        </span>
                                                    ))}
                                                </div>
                                            ) : (
                                                <span className="text-gray-400 text-xs">なし</span>
                                            )}
                                        </dd>
                                    </div>
                                    <div className="grid grid-cols-3">
                                        <dt className="text-gray-500 text-sm font-bold">写真</dt>
                                        <dd className="col-span-2 text-gray-800">
                                            <div className="flex gap-2 bg-gray-50 p-2 rounded overflow-x-auto">
                                                {images.map((img, i) => (
                                                    <img key={i} src={previewPhoto(img)} alt="物件写真のプレビュー" className="h-16 w-16 object-cover rounded" />
                                                ))}
                                                {images.length === 0 && <span className="text-gray-400 text-xs">なし</span>}
                                            </div>
                                        </dd>
                                    </div>
                                </dl>
                            </div>

                            <div className="flex gap-4">
                                <button onClick={handleBackToInput} disabled={isSubmitting} className="flex-1 bg-gray-200 text-gray-700 font-bold py-4 rounded-xl hover:bg-gray-300 transition text-lg">
                                    修正する
                                </button>
                                <button
                                    onClick={handleFinalSubmit}
                                    disabled={isSubmitting}
                                    className="flex-1 bg-[#bf0000] text-white font-bold py-4 rounded-xl shadow-lg hover:opacity-80 transition text-lg flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                                >
                                    {isSubmitting ? '送信中...' : <><MdCheck /> この内容で掲載</>}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    // Logged In - Form View (Input)
    return (
        <div className="min-h-screen bg-background py-12 font-sans">
            <div className="container mx-auto px-4 max-w-3xl">
                <h1 className="site-title mb-2">物件情報の入力</h1>
                <p className="text-gray-500 mb-8">あなたの物件の魅力を伝えましょう。</p>

                <form onSubmit={handleCheck} className="space-y-8">
                    <section className="site-card space-y-4 p-6">
                        <h2 className="section-title">部屋ごとの募集</h2>
                        <p className="text-sm text-gray-600">基本情報に入力した家賃と部屋タイプが1部屋目になります。</p>
                        <fieldset className="grid gap-3 rounded-lg border border-gray-200 p-4">
                            <legend className="px-1 text-sm font-bold">1部屋目</legend>
                            <label className="grid gap-1 text-sm">部屋名
                                <input maxLength={80} value={primaryRoomName} placeholder={primaryRoomTitle} className="rounded border p-2"
                                    onChange={event => setPrimaryRoomName(event.target.value)} />
                            </label>
                            <label className="grid gap-1 text-sm">部屋の説明（任意）
                                <textarea rows={3} maxLength={1000} value={primaryRoomDescription} className="rounded border p-2"
                                    onChange={event => setPrimaryRoomDescription(event.target.value)} />
                            </label>
                            <label className="flex items-center gap-2 text-sm">
                                <input type="checkbox" checked={primaryAvailable} onChange={event => setPrimaryAvailable(event.target.checked)} />
                                募集中
                            </label>
                            {renderRoomPhoto(primaryRoomId, '1部屋目の写真')}
                        </fieldset>
                        {additionalRooms.map((room, index) => (
                            <fieldset key={room.id} className="grid gap-3 rounded-lg border border-gray-200 p-4 sm:grid-cols-2">
                                <legend className="px-1 text-sm font-bold">{index + 2}部屋目</legend>
                                <label className="grid gap-1 text-sm">部屋名
                                    <input required maxLength={80} value={room.name} className="rounded border p-2"
                                        onChange={e => setAdditionalRooms(rooms => rooms.map(item => item.id === room.id ? { ...item, name: e.target.value } : item))} />
                                </label>
                                <label className="grid gap-1 text-sm">月額家賃（円）
                                    <input required type="number" min={0} max={2147483647} value={Number.isNaN(room.rent) ? '' : room.rent} className="rounded border p-2"
                                        onChange={e => setAdditionalRooms(rooms => rooms.map(item => item.id === room.id ? { ...item, rent: e.target.valueAsNumber } : item))} />
                                </label>
                                <label className="flex items-center gap-2 text-sm">
                                    <input type="checkbox" checked={room.available}
                                        onChange={e => setAdditionalRooms(rooms => rooms.map(item => item.id === room.id ? { ...item, available: e.target.checked } : item))} />
                                    募集中
                                </label>
                                <label className="grid gap-1 text-sm sm:col-span-2">部屋の説明（任意）
                                    <textarea rows={3} maxLength={1000} value={room.description ?? ''} className="rounded border p-2"
                                        onChange={event => {
                                            const description = event.target.value;
                                            setAdditionalRooms(rooms => rooms.map(item => item.id === room.id ? { ...item, description } : item));
                                        }} />
                                </label>
                                <div className="sm:col-span-2">{renderRoomPhoto(room.id, `${index + 2}部屋目の写真`)}</div>
                                <button type="button" className="justify-self-end text-sm text-[#bf0000]"
                                    onClick={() => {
                                        setAdditionalRooms(rooms => rooms.filter(item => item.id !== room.id));
                                        setRoomPhotos(current => ({ ...current, [room.id]: undefined }));
                                    }}>削除</button>
                            </fieldset>
                        ))}
                        <button type="button" disabled={additionalRooms.length >= 20} className="rounded-lg border px-4 py-2 font-bold text-[#bf0000] disabled:opacity-50"
                            onClick={() => setAdditionalRooms(rooms => [...rooms, { id: crypto.randomUUID(), name: '', rent: NaN, available: true }])}>
                            部屋を追加
                        </button>
                    </section>

                    {/* 基本情報 */}
                    <div className="site-card p-6 md:p-8">
                        <h2 className="section-title mb-6 flex items-center gap-2 pb-2 border-b">
                            <MdHome className="text-gray-400" /> 基本情報 {editId && <span className="text-sm rounded-full bg-blue-100 text-blue-600 px-2 py-0.5 ml-auto">収集中...</span>}
                        </h2>

                        <div className="space-y-6">
                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-2">タイトル <span className="text-[#bf0000] text-xs ml-1">必須</span></label>
                                <input
                                    type="text"
                                    value={form.title}
                                    onChange={e => setForm({ ...form, title: e.target.value })}
                                    required
                                    placeholder="例：【新宿10分】広々キッチンがあるシェアハウス"
                                    className="w-full p-4 bg-gray-50 rounded-lg border border-gray-200 focus:bg-white focus:border-[#bf0000] focus:ring-1 focus:ring-[#bf0000] outline-none transition font-bold"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-2">紹介文</label>
                                <textarea
                                    value={form.description}
                                    onChange={e => setForm({ ...form, description: e.target.value })}
                                    placeholder="部屋の特徴や周辺環境について詳しく書きましょう"
                                    rows={5}
                                    className="w-full p-4 bg-gray-50 rounded-lg border border-gray-200 focus:bg-white focus:border-[#bf0000] outline-none transition"
                                ></textarea>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div>
                                    <label className="block text-sm font-bold text-gray-700 mb-2">部屋タイプ</label>
                                    <select
                                        value={form.type}
                                        onChange={e => setForm({ ...form, type: e.target.value })}
                                        className="w-full p-3 bg-gray-50 rounded-lg border border-gray-200 focus:border-[#bf0000] outline-none font-bold"
                                    >
                                        <option value="private">個室</option>
                                        <option value="semi">半個室</option>
                                        <option value="shared">ドミトリー・シェア</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-gray-700 mb-2">建物の種類</label>
                                    <select
                                        value={form.buildingType}
                                        onChange={e => setForm({ ...form, buildingType: e.target.value })}
                                        className="w-full p-3 bg-gray-50 rounded-lg border border-gray-200 focus:border-[#bf0000] outline-none font-bold"
                                    >
                                        {buildingTypeOptions.map(opt => (
                                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-gray-700 mb-2">入居者条件</label>
                                    <select
                                        value={form.gender}
                                        onChange={e => setForm({ ...form, gender: e.target.value })}
                                        className="w-full p-3 bg-gray-50 rounded-lg border border-gray-200 focus:border-[#bf0000] outline-none font-bold"
                                    >
                                        <option value="any">性別不問</option>
                                        <option value="female">女性限定</option>
                                        <option value="male">男性限定</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* アクセス・住所 */}
                    <div className="site-card p-6 md:p-8">
                        <h2 className="section-title mb-6 flex items-center gap-2 pb-2 border-b">
                            <MdTrain className="text-gray-400" /> エリア・アクセス
                        </h2>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-2">地域 <span className="text-[#bf0000] text-xs ml-1">必須</span></label>
                                <select
                                    value={form.region}
                                    onChange={e => {
                                        const newRegion = e.target.value;
                                        setForm({
                                            ...form,
                                            region: newRegion,
                                            prefecture: '', // Reset Pref
                                            city: '', // Reset City
                                            stationLine: '',
                                            stationName: ''
                                        });
                                    }}
                                    required
                                    className="w-full p-3 bg-gray-50 rounded-lg border border-gray-200 focus:border-[#bf0000] outline-none font-bold"
                                >
                                    <option value="">地域を選択</option>
                                    {UNIQUE_REGIONS.map(r => (
                                        <option key={r} value={r}>{r}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-2">都道府県 <span className="text-[#bf0000] text-xs ml-1">必須</span></label>
                                <select
                                    value={form.prefecture}
                                    onChange={e => {
                                        const newPref = e.target.value;
                                        setForm({
                                            ...form,
                                            prefecture: newPref,
                                            city: '', // Reset City
                                            stationLine: '', // Reset Line
                                            stationName: ''  // Reset Station
                                        });
                                    }}
                                    required
                                    className="w-full p-3 bg-gray-50 rounded-lg border border-gray-200 focus:border-[#bf0000] outline-none font-bold"
                                >
                                    <option value="">都道府県を選択</option>
                                    {Object.keys(TRAIN_DATA)
                                        .filter(pref => form.region ? REGION_DATA[pref] === form.region : true)
                                        .map(pref => (
                                            <option key={pref} value={pref}>{pref}</option>
                                        ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-2">市区町村 <span className="text-[#bf0000] text-xs ml-1">必須</span></label>
                                <select
                                    value={form.city}
                                    onChange={e => setForm({ ...form, city: e.target.value })}
                                    required
                                    className="w-full p-3 bg-gray-50 rounded-lg border border-gray-200 focus:border-[#bf0000] outline-none font-bold"
                                    disabled={!form.prefecture}
                                >
                                    <option value="">市区町村を選択</option>
                                    {cities.map(c => (
                                        <option key={c} value={c}>{c}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <label className="block text-sm font-bold text-gray-700">最寄り駅</label>
                            <div className="flex flex-col md:flex-row gap-4">
                                <select
                                    value={form.stationLine}
                                    onChange={e => {
                                        const newLine = e.target.value;
                                        setForm({
                                            ...form,
                                            stationLine: newLine,
                                            stationName: '' // Reset Station
                                        });
                                    }}
                                    className="flex-1 p-3 bg-gray-50 rounded-lg border border-gray-200 focus:border-[#bf0000] outline-none font-bold"
                                    disabled={!form.prefecture}
                                >
                                    <option value="">路線を選択</option>
                                    {form.prefecture && TRAIN_DATA[form.prefecture] && Object.keys(TRAIN_DATA[form.prefecture]).map(line => (
                                        <option key={line} value={line}>{line}</option>
                                    ))}
                                </select>

                                <select
                                    value={form.stationName}
                                    onChange={e => setForm({ ...form, stationName: e.target.value })}
                                    className="flex-1 p-3 bg-gray-50 rounded-lg border border-gray-200 focus:border-[#bf0000] outline-none font-bold"
                                    disabled={!form.stationLine}
                                >
                                    <option value="">駅を選択</option>
                                    {form.prefecture && form.stationLine && TRAIN_DATA[form.prefecture][form.stationLine]?.map(station => (
                                        <option key={station} value={station}>{station}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <div className="relative">
                                    <input
                                        type="number"
                                        placeholder="徒歩何分？"
                                        value={form.minutesToStation}
                                        onChange={e => setForm({ ...form, minutesToStation: e.target.value })}
                                        className="w-full md:w-1/3 p-3 pl-4 pr-12 bg-gray-50 rounded-lg border border-gray-200 focus:bg-white focus:border-[#bf0000] outline-none font-bold"
                                    />
                                    <span className="absolute left-32 top-1/2 -translate-y-1/2 text-gray-500 text-sm font-bold">分</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* 家賃 */}
                    <div className="site-card p-6 md:p-8">
                        <h2 className="section-title mb-6 flex items-center gap-2 pb-2 border-b">
                            <MdAttachMoney className="text-gray-400" /> 家賃・条件
                        </h2>

                        <div>
                            <label className="block text-sm font-bold text-gray-700 mb-2">月額家賃 <span className="text-[#bf0000] text-xs ml-1">必須</span></label>
                            <div className="relative max-w-xs">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-bold">¥</span>
                                <input
                                    type="number"
                                    value={form.rent}
                                    onChange={e => setForm({ ...form, rent: e.target.value })}
                                    placeholder="65000"
                                    required
                                    min="0"
                                    className="w-full p-4 pl-8 bg-gray-50 rounded-lg border border-gray-200 focus:bg-white focus:border-[#bf0000] outline-none transition font-bold text-lg"
                                />
                            </div>
                        </div>

                        <div className="mt-6 mb-6">
                            <label className="block text-sm font-bold text-gray-700 mb-2">共用設備</label>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                {equipmentOptions.map((option) => (
                                    <label key={option} className={`flex items-center gap-2 p-3 rounded-lg border cursor-pointer transition ${form.equipment.includes(option)
                                        ? 'bg-blue-50 border-blue-500 text-blue-600'
                                        : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
                                        }`}>
                                        <input
                                            type="checkbox"
                                            checked={form.equipment.includes(option)}
                                            onChange={() => toggleEquipment(option)}
                                            className="w-4 h-4 text-blue-600 focus:ring-blue-500 rounded border-gray-300"
                                        />
                                        <span className="text-sm font-bold">{option}</span>
                                    </label>
                                ))}
                            </div>
                        </div>

                        <div className="mt-6 mb-6">
                            <label className="block text-sm font-bold text-gray-700 mb-2">個室設備（部屋にあるもの）</label>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                {personalEquipmentOptions.map((option) => (
                                    <label key={option} className={`flex items-center gap-2 p-3 rounded-lg border cursor-pointer transition ${form.personalEquipment.includes(option)
                                        ? 'bg-blue-50 border-blue-500 text-blue-600'
                                        : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
                                        }`}>
                                        <input
                                            type="checkbox"
                                            checked={form.personalEquipment.includes(option)}
                                            onChange={() => togglePersonalEquipment(option)}
                                            className="w-4 h-4 text-blue-600 focus:ring-blue-500 rounded border-gray-300"
                                        />
                                        <span className="text-sm font-bold">{option}</span>
                                    </label>
                                ))}
                            </div>
                        </div>

                        <div className="mt-6">
                            <label className="block text-sm font-bold text-gray-700 mb-2">特徴・こだわり条件</label>
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                                {amenityOptions.map((option) => (
                                    <label key={option} className={`flex items-center gap-2 p-3 rounded-lg border cursor-pointer transition ${form.amenities.includes(option)
                                        ? 'bg-red-50 border-[#bf0000] text-[#bf0000]'
                                        : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
                                        }`}>
                                        <input
                                            type="checkbox"
                                            checked={form.amenities.includes(option)}
                                            onChange={() => toggleAmenity(option)}
                                            className="w-4 h-4 text-[#bf0000] focus:ring-[#bf0000] rounded border-gray-300"
                                        />
                                        <span className="text-sm font-bold">{option}</span>
                                    </label>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* 写真 */}
                    <div className="site-card p-6 md:p-8">
                        <h2 className="section-title mb-6 flex items-center gap-2 pb-2 border-b">
                            <MdCloudUpload className="text-gray-400" /> 写真アップロード
                        </h2>

                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                            {images.map((img, idx) => (
                                <div
                                    key={idx}
                                    className="aspect-square rounded-lg bg-gray-100 overflow-hidden relative group cursor-move"
                                    draggable
                                    onDragStart={(e) => handleSortDragStart(e, idx)}
                                    onDragOver={(e) => handleSortDragOver(e, idx)}
                                    onDrop={(e) => handleSortDrop(e, idx)}
                                >
                                    <img src={previewPhoto(img)} alt="物件写真のプレビュー" className="w-full h-full object-cover pointer-events-none" />

                                    {/* Remove Button */}
                                    <button
                                        type="button"
                                        onClick={() => removeImage(idx)}
                                        className="absolute top-1 right-1 bg-black/50 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition hover:bg-black/70 z-10"
                                    >
                                        <span className="text-xs">×</span>
                                    </button>

                                    {/* Reorder Controls */}
                                    <div className="absolute bottom-1 left-1 right-1 flex justify-between opacity-0 group-hover:opacity-100 transition z-10">
                                        <button
                                            type="button"
                                            onClick={() => moveImage(idx, 'left')}
                                            disabled={idx === 0}
                                            className="bg-black/50 text-white p-1 rounded hover:bg-black/70 disabled:opacity-30 disabled:hover:bg-black/50"
                                        >
                                            <MdChevronLeft size={20} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => moveImage(idx, 'right')}
                                            disabled={idx === images.length - 1}
                                            className="bg-black/50 text-white p-1 rounded hover:opacity-80/70 disabled:opacity-30 disabled:hover:opacity-80/50"
                                        >
                                            <MdChevronRight size={20} />
                                        </button>
                                    </div>
                                </div>
                            ))}

                            <label
                                onDragOver={handleFileDragOver}
                                onDragLeave={handleFileDragLeave}
                                onDrop={handleFileDrop}
                                className={`aspect-square rounded-lg border-2 border-dashed flex flex-col items-center justify-center cursor-pointer transition ${isDraggingFile
                                    ? 'border-[#bf0000] bg-red-50'
                                    : 'border-gray-300 hover:border-[#bf0000] hover:bg-gray-50'
                                    }`}
                            >
                                <input
                                    type="file"
                                    multiple
                                    accept="image/*"
                                    className="hidden"
                                    onChange={handleImageUpload}
                                />
                                <MdCloudUpload className={`text-3xl mb-2 ${isDraggingFile ? 'text-[#bf0000]' : 'text-gray-400'}`} />
                                <span className={`text-xs font-bold text-center px-2 ${isDraggingFile ? 'text-[#bf0000]' : 'text-gray-500'}`}>
                                    {isDraggingFile ? 'ドロップして追加' : 'ドラッグ＆ドロップで写真を追加'}
                                </span>
                            </label>
                        </div>
                    </div>

                    <div className="pt-4">
                        <button type="submit" className="w-full bg-[#bf0000] text-white font-bold py-4 rounded-xl shadow-lg hover:opacity-80 transition text-lg flex items-center justify-center gap-2">
                            確認画面へ進む
                        </button>
                    </div>

                </form>
            </div>
        </div>
    );
}

export default function HostPage() {
    return (
        <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}>
            <HostPageContent />
        </Suspense>
    );
}

