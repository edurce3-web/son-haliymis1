import React, { useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { staffApi } from '../staffApi';
import { ago, useFilters, useLoad, usePanel } from '../panel';
import { Button, Empty, ErrorBox, LinkButton, Loading, Person, ReasonBox, Rows, Tabs, Tag } from '../ui';

const TABS = [
    { value: 'low', label: 'Düşük puanlı' },
    { value: 'suspicious', label: 'Şüpheli' },
];

/**
 * Yorum denetimi.
 *
 * Düşük puan ihlal değildir; yalnız bakılması gereken yerdir. Şüpheli listesi
 * sunucunun kural tabanlı puanıyla gelir (kayıtsız yorumcu, seri yorum, kopya
 * metin, yeni hesap). Gizlenen yorum silinmez, geri gösterilebilir.
 */
const ReviewIntegrity: React.FC = () => {
    const { refreshCounts } = usePanel();
    const [f, setF] = useFilters({ liste: 'low' });
    const { data, error, reload } = useLoad(() => f.liste === 'low' ? staffApi.lowReviews({ max: 2, limit: 60 }) : staffApi.suspiciousReviews(), [f.liste]);
    const [acting, setActing] = useState(0);

    const hide = async (id: number, on: boolean, note: string) => {
        await staffApi.hideReview(id, on, note);
        toast.success(on ? 'Yorum gizlendi' : 'Yorum yeniden görünüyor');
        setActing(0); reload(); refreshCounts();
    };

    return (
        <>
            <Tabs value={f.liste} onChange={liste => setF({ liste })} options={TABS} />
            <p className="text-[15px] leading-relaxed text-[#4B5563] max-w-[72ch]">
                {f.liste === 'low'
                    ? '1 ve 2 yıldızlı yorumlar. Düşük puan kuralı bozmaz; yalnız göz atman için burada.'
                    : 'Sahte olma ihtimali yüksek yorumlar. Puan yüksekse kesin sahtedir demek değil, bakman gerekir demek.'}
            </p>
            {error && <ErrorBox message={error} onRetry={reload} />}
            {!data ? (!error && <Loading />) : data.items.length === 0 ? <Empty text={f.liste === 'low' ? 'Düşük puanlı yorum yok' : 'Şüpheli yorum yok'} /> : (
                <Rows>
                    {data.items.map((v: any) => (
                        <div key={v.review_id} className={cn('px-5 sm:px-6 py-5', v.is_hidden ? 'bg-white/60' : 'bg-white')}>
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5">
                                <div className="min-w-0">
                                    <Person id={v.user_id} name={v.user_name} sub={`${ago(v.created_at)}, ${v.course_title}`} />
                                    <p className="mt-3 text-[15.5px] leading-relaxed max-w-[75ch]">{v.comment || 'Yazı yazmamış.'}</p>
                                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                                        {v.is_hidden ? <Tag tone="dark">Gizli</Tag> : null}
                                        {Number(v.report_count) > 0 && <Tag tone="warn">{v.report_count} şikâyet</Tag>}
                                        {(v.signals || []).map((s: string, i: number) => <Tag key={i} tone="warn">{s}</Tag>)}
                                    </div>
                                </div>
                                <div className="flex sm:flex-col sm:items-end gap-3 shrink-0">
                                    <p className="text-[28px] leading-none font-extrabold">{v.rating}<span className="text-[15px] font-bold text-[#5B6570]"> / 5</span></p>
                                    {f.liste === 'suspicious' && <p className="text-[14px] font-bold text-[#8A5600]">Şüphe puanı {v.spam_score}</p>}
                                    <div className="flex gap-1.5">
                                        <LinkButton size="sm" href={`#/kurslar/${v.course_id}/yorumlar`}>Kursu aç</LinkButton>
                                        {v.is_hidden
                                            ? <Button size="sm" onClick={() => hide(v.review_id, false, '').catch(e => toast.error(e.message))}>Geri göster</Button>
                                            : <Button size="sm" variant="danger" onClick={() => setActing(v.review_id)}>Gizle</Button>}
                                    </div>
                                </div>
                            </div>
                            {acting === v.review_id && (
                                <ReasonBox danger title="Yorum neden gizleniyor?" confirmLabel="Yorumu gizle" suggestions={['Hakaret içeriyor.', 'Reklam yapıyor.', 'Sahte yorum.', 'Kursla ilgisi yok.']}
                                    onCancel={() => setActing(0)} onConfirm={n => hide(v.review_id, true, n)} />
                            )}
                        </div>
                    ))}
                </Rows>
            )}
        </>
    );
};

export default ReviewIntegrity;
