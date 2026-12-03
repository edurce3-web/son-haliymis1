import React, { useState } from 'react';
import { toast } from 'sonner';
import { staffApi } from '../staffApi';
import { ago, useFilters, useLoad, usePanel } from '../panel';
import { Button, Empty, ErrorBox, LinkButton, Loading, Person, ReasonBox, Rows, Tabs, Tag } from '../ui';
import { TargetBox } from './shared';

const TABS = [
    { value: 'open', label: 'Açık' },
    { value: 'in_review', label: 'İncelenen' },
    { value: 'upheld', label: 'Reddedilen' },
    { value: 'overturned', label: 'Kabul edilen' },
];
const SUBJECT: Record<string, string> = {
    course: 'Kurs kararı', book: 'Kitap kararı', account: 'Hesap kısıtlaması', review: 'Yorum kararı',
};

/** İtirazlar. Kabul etmek kararı kendiliğinden geri almaz; ilgili sayfadan ayrıca düzeltirsin. */
const AppealQueue: React.FC = () => {
    const { refreshCounts } = usePanel();
    const [f, setF] = useFilters({ durum: 'open' });
    const { data, error, reload } = useLoad(() => staffApi.appeals(f.durum), [f.durum]);
    const [acting, setActing] = useState<{ id: number; decision: string } | null>(null);

    return (
        <>
            <Tabs value={f.durum} onChange={durum => setF({ durum })} options={TABS} />
            {error && <ErrorBox message={error} onRetry={reload} />}
            {!data ? (!error && <Loading />) : data.items.length === 0 ? <Empty text={f.durum === 'open' ? 'Açık itiraz yok' : 'Burada itiraz yok'} /> : (
                <Rows>
                    {data.items.map((a: any) => {
                        const isActing = acting?.id === a.id;
                        return (
                            <div key={a.id} className="bg-white px-5 sm:px-6 py-5">
                                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2 mb-3">
                                            <Tag tone="info">{SUBJECT[a.subject_type] || a.subject_type}</Tag>
                                            <span className="text-[14px] text-[#5B6570]">{ago(a.created_at)}</span>
                                        </div>
                                        <Person id={a.user_id} name={a.user_name} sub={a.email} />
                                        <p className="mt-3 text-[15.5px] leading-relaxed whitespace-pre-line max-w-[75ch]">{a.message}</p>
                                        {a.subject_type !== 'account' && <TargetBox label="İtiraz edilen" target={a.target} />}
                                        {a.decision_note && <p className="mt-2 text-[15px] font-semibold">Cevap: {a.decision_note}</p>}
                                    </div>
                                    {['open', 'in_review'].includes(a.status) && !isActing && (
                                        <div className="flex flex-wrap gap-2 shrink-0">
                                            {(a.target?.path || a.user_id) && <LinkButton href={`#/${a.target?.path || `kisiler/${a.user_id}`}`}>Aç ve bak</LinkButton>}
                                            <Button variant="primary" onClick={() => setActing({ id: a.id, decision: 'overturned' })}>Haklı, kabul et</Button>
                                            <Button variant="danger" onClick={() => setActing({ id: a.id, decision: 'upheld' })}>Reddet</Button>
                                        </div>
                                    )}
                                </div>
                                {isActing && (
                                    <ReasonBox
                                        danger={acting.decision === 'upheld'}
                                        title={acting.decision === 'upheld' ? 'İtiraz neden reddediliyor?' : 'İtiraz kabul ediliyor'}
                                        note={`Yazdığın cevap kişiye aynen gider.${acting.decision === 'overturned' ? ' Kararı geri almak için ilgili kursun ya da kişinin sayfasına git.' : ''}`}
                                        confirmLabel={acting.decision === 'upheld' ? 'İtirazı reddet' : 'İtirazı kabul et'}
                                        onCancel={() => setActing(null)}
                                        onConfirm={async note => { await staffApi.decideAppeal(a.id, acting.decision, note); toast.success('Cevap gönderildi'); setActing(null); reload(); refreshCounts(); }}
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

export default AppealQueue;
