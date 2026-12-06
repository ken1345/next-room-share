"use client";
import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { MdArrowBack, MdCheck, MdEmail } from 'react-icons/md';
import Honeypot from '@/components/Honeypot';

export default function GiveContactPage() {
    const params = useParams();
    const router = useRouter();
    const id = params.id as string;

    const [item, setItem] = useState<any>(null);
    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [honeypot, setHoneypot] = useState('');

    const [form, setForm] = useState({
        message: '投稿を拝見しました。譲っていただけないでしょうか？'
    });

    const [isSubmitted, setIsSubmitted] = useState(false);

    useEffect(() => {
        const fetchData = async () => {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) {
                router.push(`/login?redirect=/give/${id}/contact`);
                return;
            }
            setUser(session.user);

            const { data: itemData, error: itemError } = await supabase
                .from('giveaways')
                .select('*')
                .eq('id', id)
                .single();

            if (itemError) {
                console.error(itemError);
            } else {
                const { data: posterData } = await supabase
                    .from('users')
                    .select('display_name')
                    .eq('id', itemData.user_id)
                    .single();

                setItem({ ...itemData, users: posterData });
            }

            setLoading(false);
        };
        fetchData();
    }, [id, router]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (honeypot) return; // Bot Check

        if (!user || !item) return;

        setSubmitting(true);

        // --- AI Content Moderation Check ---
        try {
            const modResponse = await fetch('/api/moderation/check', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: form.message }),
            });

            if (modResponse.ok) {
                const modResult = await modResponse.json();
                if (modResult.flagged) {
                    alert(`メッセージ内容に不適切な表現が含まれている可能性があります。\n(理由: ${modResult.categories.join(', ')})`);
                    setSubmitting(false);
                    return; // Stop submission
                }
            }
        } catch (e) {
            console.warn("Moderation check failed, proceeding anyway...", e);
        }
        // -----------------------------------

        try {
            let threadId;

            // Check if thread exists
            const { data: existingThreads } = await supabase
                .from('threads')
                .select('id')
                .eq('giveaway_id', id)
                .eq('seeker_id', user.id)
                .eq('host_id', item.user_id)
                .single();

            if (existingThreads) {
                threadId = existingThreads.id;
            } else {
                // Create Thread
                const { data: newThread, error: threadError } = await supabase
                    .from('threads')
                    .insert({
                        giveaway_id: id,
                        host_id: item.user_id,
                        seeker_id: user.id
                    })
                    .select()
                    .single();

                if (threadError) throw threadError;
                threadId = newThread.id;
            }

            // Send Message
            const { error: msgError } = await supabase
                .from('messages')
                .insert({
                    thread_id: threadId,
                    sender_id: user.id,
                    content: form.message
                });

            if (msgError) throw msgError;

            setIsSubmitted(true);

        } catch (error: any) {
            console.error(error);
            alert("送信に失敗しました: " + error.message);
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) return <div className="min-h-screen flex items-center justify-center">読み込み中...</div>;

    if (!item) return <div>Item not found</div>;

    if (isSubmitted) {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center p-4 font-sans">
                <div className="bg-white p-8 rounded-xl shadow-lg max-w-md w-full text-center">
                    <div className="w-16 h-16 bg-green-100 text-green-500 rounded-full flex items-center justify-center mx-auto mb-4">
                        <MdCheck size={40} />
                    </div>
                    <h2 className="text-2xl font-bold text-gray-800 mb-2">送信完了</h2>
                    <p className="text-gray-600 mb-6">メッセージを送信しました。</p>
                    <Link href={`/give/${id}`} className="block w-full bg-gray-100 text-gray-800 font-bold py-3 rounded-xl hover:bg-gray-200 transition">
                        戻る
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-background pb-20 font-sans">
            <div className="bg-white border-b sticky top-0 z-10">
                <div className="container mx-auto px-4 h-16 flex items-center">
                    <Link href={`/give/${id}`} className="text-gray-500 hover:text-gray-800 font-bold flex items-center gap-1">
                        <MdArrowBack /> 戻る
                    </Link>
                    <h1 className="font-bold text-lg text-gray-800 ml-4">メッセージを送る</h1>
                </div>
            </div>

            <div className="container mx-auto px-4 py-8 max-w-2xl">
                <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm mb-6">
                    <h2 className="font-bold text-gray-800 mb-2">送信先: {item.users?.display_name || 'ゲスト'}</h2>
                    <p className="text-sm text-gray-800 font-bold">{item.title}</p>
                </div>

                <form onSubmit={handleSubmit} className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm">
                    <div className="mb-6">
                        <label className="block text-sm font-bold text-gray-700 mb-2">メッセージ</label>
                        <textarea
                            required
                            rows={8}
                            className="w-full p-4 bg-gray-50 rounded-lg border border-gray-200 focus:border-[#bf0000] outline-none font-bold resize-none"
                            value={form.message}
                            onChange={e => setForm({ ...form, message: e.target.value })}
                        ></textarea>
                    </div>

                    <div className="mb-0">
                        <Honeypot onChange={setHoneypot} />
                    </div>

                    <button type="submit" disabled={submitting} className="w-full bg-[#bf0000] text-white font-bold py-4 rounded-xl shadow-md hover:opacity-80 transition flex items-center justify-center gap-2">
                        <MdEmail /> {submitting ? '送信中...' : '送信する'}
                    </button>
                </form>
            </div>
        </div>
    );
}
