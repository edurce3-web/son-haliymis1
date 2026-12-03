import React, { useState } from 'react';
import { toast } from 'sonner';
import { staffApi } from '../staffApi';
import { ago, useFilters, useLoad, usePanel } from '../panel';
import { Button, Empty, ErrorBox, Loading, Person, ReasonBox, Rows, Tabs, Tag } from '../ui';

const TABS = [
    { value: 'pending', label: 'Bekleyen' },
    { value: 'approved', label: 'Onaylanan' },
    { value: 'rejected', label: 'Reddedilen' },
];

const parseExpertise = (raw: any): string[] => {
    if (Array.isArray(raw)) return raw;
    if (!raw) return [];
    try {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return Array.isArray(parsed) ? parsed : Object.values(parsed);
    } catch { return []; }
};

/** Eğitmen başvuruları. Onay verilmezse kişi eğitmen paneline giremez. */
const ApplicationQueue: React.FC = () => {
    const { refreshCounts } = usePanel();
    const [f, setF] = useFilters({ durum: 'pending' });
    const { data, error, reload } = useLoad(() => staffApi.applications(f.durum), [f.durum]);
    const [acting, setActing] = useState<{ id: number; approve: boolean } | null>(null);

    return (
        <>
            <Tabs value={f.durum} onChange={durum => setF({ durum })} options={TABS} />
            {error && <ErrorBox message={error} onRetry={reload} />}
            {!data ? (!error && <Loading />) : data.items.length === 0 ? (
                <Empty text={f.durum === 'pending' ? 'Bekleyen başvuru yok' : 'Burada başvuru yok'} />
            ) : (
                <Rows>
                    {data.items.map((app: any) => {
                        const expertise = parseExpertise(app.expertise);
                        const isActing = acting?.id === app.application_id;
                        return (
                            <div key={app.application_id} className="bg-white px-5 sm:px-6 py-6">
                                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5">
                                    <div className="min-w-0">
                                        <Person id={app.user_id} name={app.full_name} image={app.profile_image_path} sub={`${app.title || 'Unvan yazmamış'}, ${app.email}`} size={56} />
                                        <div className="mt-3 flex flex-wrap gap-1.5">
                                            {app.account_status !== 'active' && <Tag tone="danger">Hesabı kısıtlı</Tag>}
                                            {Number(app.course_count) > 0 && <Tag tone="info">{app.course_count} kursu var</Tag>}
                                            {expertise.map((e, i) => <Tag key={i}>{String(e)}</Tag>)}
                                        </div>
                                        {app.bio && <p className="mt-3 text-[15.5px] leading-relaxed whitespace-pre-line max-w-[75ch]">{app.bio}</p>}
                                        <p className="mt-2 text-[14px] text-[#5B6570]">{ago(app.created_at)} başvurdu</p>
                                    </div>
                                    {f.durum === 'pending' && !isActing && (
                                        <div className="flex gap-2 shrink-0">
                                            <Button variant="primary" onClick={() => setActing({ id: app.application_id, approve: true })}>Onayla</Button>
                                            <Button variant="danger" onClick={() => setActing({ id: app.application_id, approve: false })}>Reddet</Button>
                                        </div>
                                    )}
                                </div>
                                {isActing && (
                                    <ReasonBox
                                        danger={!acting.approve}
                                        title={acting.approve ? `${app.full_name} eğitmen olsun mu?` : `${app.full_name} neden reddediliyor?`}
                                        note={acting.approve ? 'Eğitmen paneline girebilir ve kurs açabilir.' : 'Yazdığın sebep başvurana bildirim olarak gider.'}
                                        confirmLabel={acting.approve ? 'Onayla' : 'Reddet'} minLength={acting.approve ? 0 : 10}
                                        suggestions={acting.approve ? [] : ['Bilgiler eksik.', 'Uzmanlık alanı anlaşılmıyor.', 'Sahte hesap gibi görünüyor.']}
                                        onCancel={() => setActing(null)}
                                        onConfirm={async note => {
                                            await staffApi.decideApplication(app.application_id, acting.approve, note);
                                            toast.success(acting.approve ? 'Başvuru onaylandı' : 'Başvuru reddedildi');
                                            setActing(null); reload(); refreshCounts();
                                        }}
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

export default ApplicationQueue;
