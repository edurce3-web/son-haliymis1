import React, { useState } from 'react';
import { toast } from 'sonner';
import { staffApi, PERMISSIONS as P } from '../staffApi';
import { ago, useFilters, useLoad, usePanel } from '../panel';
import { Button, Empty, ErrorBox, LinkButton, Loading, ReasonBox, Rows, Tabs, Tag } from '../ui';
import { TargetBox } from './shared';

const TABS = [
    { value: 'received', label: 'Yeni' },
    { value: 'in_review', label: 'İncelenen' },
    { value: 'content_removed', label: 'İçerik kaldırıldı' },
    { value: 'rejected', label: 'Reddedilen' },
    { value: 'counter_claimed', label: 'Karşı bildirim' },
];
const TARGET: Record<string, string> = { course: 'Kurs', lesson: 'Ders', book: 'Kitap', resource: 'Kaynak' };

/** Telif bildirimleri. "İçeriği kaldır" seçilince kurs ya da ders gerçekten yayından kalkar. */
const DmcaQueue: React.FC = () => {
    const { can, refreshCounts } = usePanel();
    const [f, setF] = useFilters({ durum: 'received' });
    const { data, error, reload } = useLoad(() => staffApi.dmca(f.durum), [f.durum]);
    const [acting, setActing] = useState<{ id: number; next: string } | null>(null);

    return (
        <>
            <Tabs value={f.durum} onChange={durum => setF({ durum })} options={TABS} />
            {error && <ErrorBox message={error} onRetry={reload} />}
            {!data ? (!error && <Loading />) : data.items.length === 0 ? <Empty text={f.durum === 'received' ? 'Yeni telif bildirimi yok' : 'Burada bildirim yok'} /> : (
                <Rows>
                    {data.items.map((n: any) => {
                        const isActing = acting?.id === n.id;
                        const open = ['received', 'in_review'].includes(n.status);
                        return (
                            <div key={n.id} className="bg-white px-5 sm:px-6 py-5">
                                <div className="flex flex-wrap items-center gap-2">
                                    <Tag tone="warn">{TARGET[n.target_type] || n.target_type}</Tag>
                                    <span className="text-[16px] font-extrabold">{n.claimant_name}{n.claimant_org ? `, ${n.claimant_org}` : ''}</span>
                                    <span className="text-[14px] text-[#5B6570]">{n.claimant_email}, DMCA-{n.id}, {ago(n.created_at)}</span>
                                </div>
                                <p className="mt-2.5 text-[15.5px] leading-relaxed whitespace-pre-line max-w-[75ch]">{n.work_description}</p>
                                {n.target_url && <a href={n.target_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-[15px] font-bold text-[#16613A] hover:underline underline-offset-4 break-all">{n.target_url}</a>}
                                <TargetBox label="Bildirilen" target={n.target} />
                                {n.action_note && <p className="mt-2 text-[15px] font-semibold">Karar notu: {n.action_note}</p>}

                                {open && !isActing && (
                                    <div className="mt-4 flex flex-wrap gap-2">
                                        {n.target?.path && <LinkButton href={`#/${n.target.path}`}>Aç ve bak</LinkButton>}
                                        {can(P.CONTENT_TAKEDOWN) && <Button variant="danger" onClick={() => setActing({ id: n.id, next: 'content_removed' })}>İçeriği kaldır</Button>}
                                        <Button onClick={() => setActing({ id: n.id, next: 'rejected' })}>Bildirimi reddet</Button>
                                        {n.status === 'received' && <Button onClick={() => setActing({ id: n.id, next: 'in_review' })}>İncelemeye al</Button>}
                                    </div>
                                )}
                                {isActing && (
                                    <ReasonBox
                                        danger={acting.next === 'content_removed'}
                                        title={acting.next === 'content_removed' ? 'İçerik yayından kaldırılsın mı?' : acting.next === 'rejected' ? 'Bildirim neden reddediliyor?' : 'İncelemeye alınsın mı?'}
                                        note={acting.next === 'content_removed' ? 'Kurs ya da ders hemen yayından kalkar. Kurs kaldırılırsa eğitmene mail gider.' : 'Notun dosyaya işlenir.'}
                                        confirmLabel={acting.next === 'content_removed' ? 'İçeriği kaldır' : acting.next === 'rejected' ? 'Reddet' : 'İncelemeye al'}
                                        minLength={acting.next === 'in_review' ? 0 : 10}
                                        onCancel={() => setActing(null)}
                                        onConfirm={async note => { await staffApi.resolveDmca(n.id, acting.next, note); toast.success('Karar kaydedildi'); setActing(null); reload(); refreshCounts(); }}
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

export default DmcaQueue;
