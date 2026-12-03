import React from 'react';
import { staffApi } from '../staffApi';
import { dateTime, readable, useFilters, useLoad } from '../panel';
import { Empty, ErrorBox, Loading, Pager, Picker, Rows, Tag } from '../ui';

const FILTERS = [
    { value: '', label: 'Bütün işlemler' }, { value: 'course', label: 'Kurs' }, { value: 'lesson', label: 'Ders' }, { value: 'video', label: 'Video' },
    { value: 'access', label: 'Kurs erişimi' }, { value: 'grant', label: 'Kurs hediyesi' }, { value: 'progress', label: 'İlerleme' }, { value: 'user', label: 'Hesap' },
    { value: 'report', label: 'Şikâyet' }, { value: 'appeal', label: 'İtiraz' }, { value: 'dmca', label: 'Telif' }, { value: 'review', label: 'Yorum' },
    { value: 'bundle', label: 'Paket' }, { value: 'home_shelf', label: 'Vitrin' }, { value: 'announcement', label: 'Duyuru' },
    { value: 'messages', label: 'Mesaj okuma' }, { value: 'staff', label: 'Panel girişi ve ekip' },
];

/** İşlemin türü tek bakışta belli olsun. */
const toneFor = (action: string) => {
    if (/rejected|\.ban|taken_down|removed|hidden|failed|revoked|deleted|stopped/.test(action)) return 'danger';
    if (/approved|restored|lifted|created|add|completed/.test(action)) return 'ok';
    if (/suspension|warning/.test(action)) return 'warn';
    return 'neutral';
};
const groupOf = (action: string) => FILTERS.find(f => f.value && action.startsWith(f.value))?.label || 'Diğer';

/** Yalnız okunur: moderatör kendi yaptığını da değiştiremez. */
const AuditLog: React.FC = () => {
    const [f, setF] = useFilters({ tur: '', page: '1' });
    const { data, error, reload } = useLoad(() => staffApi.audit({ action: f.tur, page: f.page, limit: 50 }), [f.tur, f.page]);

    return (
        <>
            <Picker label="İşlem türü" value={f.tur} onChange={tur => setF({ tur, page: '1' })} options={FILTERS} />
            {error && <ErrorBox message={error} onRetry={reload} />}
            {!data ? (!error && <Loading rows={6} />) : data.items.length === 0 ? <Empty text="Burada kayıt yok" /> : (
                <>
                    <Rows>
                        {data.items.map((x: any) => (
                            <div key={x.id} className="bg-white px-5 sm:px-6 py-4 grid grid-cols-1 gap-x-6 gap-y-1.5 md:grid-cols-[168px_150px_minmax(0,1fr)_200px] md:items-start">
                                <p className="text-[14px] text-[#5B6570]">{dateTime(x.created_at)}</p>
                                <div><Tag tone={toneFor(x.action)} title={x.action}>{groupOf(x.action)}</Tag></div>
                                <p className="text-[15px] font-semibold">{readable(x.summary) || x.action}</p>
                                <p className="text-[14px] text-[#5B6570] min-w-0">
                                    <span className="block font-semibold text-[#374151]">{x.actor_name || 'Sistem'}</span>
                                    {x.ip && <span className="block text-[13px]">IP {x.ip}</span>}
                                </p>
                            </div>
                        ))}
                    </Rows>
                    <Pager page={data.page} total={data.total} limit={data.limit} onPage={p => setF({ page: String(p) })} />
                </>
            )}
        </>
    );
};

export default AuditLog;
