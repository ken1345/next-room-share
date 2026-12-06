'use client';

import { useState } from 'react';

export default function ListingAreaMap({ area }: { area: string }) {
    const [showMap, setShowMap] = useState(false);
    if (!area) return null;

    return (
        <section id="location" className="mb-8 scroll-mt-24 border-b pb-6">
            <h2 className="mb-3 text-xl font-bold text-gray-800">立地</h2>
            <p className="mb-4 text-sm text-gray-600">{area}周辺の地図です。</p>
            {showMap ? (
                <>
                    <iframe
                        title={area + '周辺の地図'}
                        src={'https://maps.google.com/maps?' + new URLSearchParams({ q: area, z: '13', output: 'embed' })}
                        className="h-64 w-full rounded-xl border border-gray-200"
                        referrerPolicy="no-referrer"
                    />
                    <a
                        href={'https://www.google.com/maps/search/?' + new URLSearchParams({ api: '1', query: area })}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-block text-sm font-bold text-[#bf0000]"
                    >
                        Google マップで開く
                    </a>
                </>
            ) : (
                <button
                    type="button"
                    onClick={() => setShowMap(true)}
                    style={{ backgroundImage: "url('/mapbottun_small.png')" }}
                    className="group flex min-h-24 w-full items-center justify-center rounded-xl border border-gray-200 bg-gray-100 bg-cover bg-center bg-no-repeat px-4 py-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf0000]"
                >
                    <span className="rounded-lg border border-gray-300 bg-white px-4 py-2 font-bold text-gray-900 group-hover:border-[#bf0000] group-hover:text-[#bf0000]">
                        地図を見る
                    </span>
                </button>
            )}
        </section>
    );
}
