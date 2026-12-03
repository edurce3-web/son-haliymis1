import React, { useState } from 'react';
import { toast } from 'sonner';
import { staffApi } from '../staffApi';
import { ago, useFilters, useLoad, usePanel } from '../panel';
import { Button, Empty, ErrorBox, LinkButton, Loading, ReasonBox, Rows, Tabs, Tag } from '../ui';
import { TargetBox } from './shared';

const TABS = [
    { value: 'open', label: 'Açık' },
    { value: 'in_review', label: 'İncelenen' },
    { value: 'actioned', label: 'İşlem yapılan' },
    { value: 'dismissed', label: 'Reddedilen' },
];

const CATEGORY: Record<string, string> = {
    spam: 'İstenmeyen içerik', harassment: 'Taciz', copyright: 'Telif',
    misleading: 'Yanıltıcı', sexual: 'Cinsel içerik', violence: 'Şiddet', other: 'Diğer',
};
const TARGET: Record<string, string> = {
    course: 'Kurs', lesson: 'Ders', review: 'Yorum', question: 'Soru', answer: 'Cevap', message: 'Mesaj', user: 'Kişi',
};

/** Şikâyetler. Karar iki seçenekli: işlem yapıldı ya da reddedildi. */
const ReportQueue: React.FC = () => {
    const { refreshCounts } = usePanel();
    const [f, setF] = useFilters({ durum: 'open' });
    const { data, error, reload } = useLoad(() => staffApi.reports(f.durum), [f.durum]);
    const [acting, setActing] = useState<{ id: number; action: string } | null>(null);

    return (
        <>
            <Tabs value={f.durum} onChange={durum => setF({ durum })} options={TABS} />
            {error && <ErrorBox message={error} onRetry={reload} />}
            {!data ? (!error && <Loading />) : data.items.length === 0 ? <Empty text={f.durum === 'open' ? 'Açık şikâyet yok' : 'Burada şikâyet yok'} /> : (
                <Rows>
                    {data.items.map((r: any) => {
                        const isActing = acting?.id === r.id;
                        const open = ['open', 'in_review'].includes(r.status);
                        return (
                            <div key={r.id} className="bg-white px-5 sm:px-6 py-5">
                                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <Tag tone="warn">{CATEGORY[r.category] || r.category}</Tag>
                                            <span className="text-[16px] font-extrabold">{TARGET[r.target_type] || r.target_type} şikâyet edildi</span>
                                            <span className="text-[14px] text-[#5B6570]">{ago(r.created_at)}</span>
                                        </div>
                                        <p className="mt-2.5 text-[15.5px] leading-relaxed whitespace-pre-line max-w-[75ch]">{r.detail || 'Açıklama yazılmamış.'}</p>
                                        <p className="mt-1 text-[14px] text-[#5B6570]">Bildiren: {r.reporter_name || 'isimsiz'}</p>
                                        <TargetBox label="Şikâyet edilen" target={r.target} />
                                        {r.resolution && <p className="mt-2 text-[15px] font-semibold">Sonuç: {r.resolution}</p>}
                                    </div>
                                    {open && !isActing && (
                                        <div className="flex flex-wrap gap-2 shrink-0">
                                            {r.target?.path && <LinkButton href={`#/${r.target.path}`}>Aç ve bak</LinkButton>}
                                            <Button variant="primary" onClick={() => setActing({ id: r.id, action: 'actioned' })}>İşlem yaptım</Button>
                                            <Button onClick={() => setActing({ id: r.id, action: 'dismissed' })}>Haklı değil</Button>
                                        </div>
                                    )}
                                </div>
                                {isActing && (
                                    <ReasonBox
                                        title={acting.action === 'actioned' ? 'Ne yaptın?' : 'Neden işlem yapmıyorsun?'}
                                        note="Kayda geçer, sonra dönüp bakabilirsin."
                                        confirmLabel="Şikâyeti kapat"
                                        suggestions={acting.action === 'actioned' ? ['İçerik kaldırıldı.', 'Kişi uyarıldı.', 'Hesap askıya alındı.'] : ['Kurala aykırı bir durum yok.', 'Aynı şikâyet daha önce incelendi.']}
                                        onCancel={() => setActing(null)}
                                        onConfirm={async note => { await staffApi.resolveReport(r.id, acting.action, note); toast.success('Şikâyet kapatıldı'); setActing(null); reload(); refreshCounts(); }}
                                    />
                                )}
                            </div>
                        );
                    })}
                </Rows>
            )}
        </>
    );
};

export default ReportQueue;
