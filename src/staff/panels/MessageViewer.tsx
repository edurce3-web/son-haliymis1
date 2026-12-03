import React, { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { staffApi } from '../staffApi';
import { ago, dateTime, useDebounced, useLoad } from '../panel';
import { Avatar, Empty, ErrorBox, Loading, SearchBox } from '../ui';

/** Yazışmalar. Yalnız okunur; açılan her yazışma işlem geçmişine yazılır. */
const MessageViewer: React.FC = () => {
    const [text, setText] = useState('');
    const q = useDebounced(text);
    const { data, error, reload } = useLoad(() => staffApi.messages({ q, limit: 60 }), [q]);
    const [active, setActive] = useState<{ a: number; b: number; aName: string; bName: string } | null>(null);

    return (
        <>
            <SearchBox value={text} onChange={setText} placeholder="Kişi adı ya da mesajın içinde ara" className="max-w-[460px]" />
            {error && <ErrorBox message={error} onRetry={reload} />}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] gap-4 items-start">
                {!data ? <Loading /> : data.items.length === 0 ? <Empty text="Yazışma bulunamadı" /> : (
                    <div className="space-y-[3px] lg:max-h-[calc(100vh-260px)] overflow-y-auto">
                        {data.items.map((m: any) => {
                            const on = active?.a === m.sender_id && active?.b === m.receiver_id;
                            return (
                                <button
                                    key={m.message_id} type="button"
                                    onClick={() => setActive({ a: m.sender_id, b: m.receiver_id, aName: m.sender_name, bName: m.receiver_name })}
                                    className={cn('w-full px-5 py-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1B7A43]/60', on ? 'bg-[#B2F0C8]' : 'bg-white hover:bg-[#EEFBF3]')}
                                >
                                    <span className="flex items-baseline justify-between gap-3">
                                        <span className="text-[15px] font-bold truncate">{m.sender_name} ve {m.receiver_name}</span>
                                        <span className="shrink-0 text-[13px] text-[#4B5563]">{ago(m.sent_at)}</span>
                                    </span>
                                    <span className="mt-1 block text-[14px] text-[#374151] line-clamp-2">{m.message_content}</span>
                                    <span className="mt-1 block text-[13px] text-[#4B5563]">{m.message_count} mesaj</span>
                                </button>
                            );
                        })}
                    </div>
                )}
                {active ? <Thread key={`${active.a}-${active.b}`} {...active} /> : <Empty text="Bir yazışma seç" sub="Açtığın yazışma işlem geçmişine yazılır." />}
            </div>
        </>
    );
};

const Thread: React.FC<{ a: number; b: number; aName: string; bName: string }> = ({ a, b, aName, bName }) => {
    const { data, error, reload } = useLoad(() => staffApi.messageThread(a, b), [a, b]);
    const end = useRef<HTMLDivElement>(null);
    useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [data]);

    if (error) return <ErrorBox message={error} onRetry={reload} />;
    return (
        <section className="bg-white">
            <div className="px-5 sm:px-6 py-4 bg-[#E1F8EA] flex flex-wrap items-center gap-x-5 gap-y-2">
                {[[a, aName], [b, bName]].map(([id, name]) => (
                    <a key={id} href={`#/kisiler/${id}`} className="flex items-center gap-2.5 text-[15px] font-bold hover:underline underline-offset-4">
                        <Avatar id={Number(id)} name={String(name)} size={34} />{name}
                    </a>
                ))}
            </div>
            {!data ? <div className="p-6 text-[15px] text-[#5B6570]">Mesajlar getiriliyor</div> : (
                <div className="p-5 sm:p-6 space-y-4 max-h-[60vh] overflow-y-auto">
                    {data.items.map((m: any) => {
                        const left = m.sender_id === a;
                        return (
                            <div key={m.message_id} className={cn('max-w-[82%]', !left && 'ml-auto')}>
                                <div className={cn('px-4 py-3', left ? 'bg-[#F1F3F5]' : 'bg-[#0A2A1A] text-white')}>
                                    {m.subject && <p className="text-[13.5px] font-bold opacity-80 mb-1">{m.subject}</p>}
                                    <p className="text-[15px] leading-relaxed whitespace-pre-line break-words">{m.message_content}</p>
                                </div>
                                <p className={cn('mt-1 text-[13px] text-[#5B6570]', !left && 'text-right')}>{m.sender_name}, {dateTime(m.sent_at)}{!m.is_read ? ', okunmadı' : ''}</p>
                            </div>
                        );
                    })}
                    <div ref={end} />
                </div>
            )}
        </section>
    );
};

export default MessageViewer;
