import React, { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { staffApi } from '../staffApi';
import { ago, dateOnly, duration, money, number, useDebounced, useFilters, useLoad, usePanel, ACCOUNT, ROLE_LABEL } from '../panel';
import { Avatar, Body, CountTiles, Empty, ErrorBox, Loading, PageHead, Pager, Picker, Rows, SearchBox, Tag } from '../ui';

const TILES = [
    { value: 'all', label: 'Bütün üyeler' },
    { value: 'students', label: 'Öğrenci', tone: 'ok' },
    { value: 'buyers', label: 'Satın alan', tone: 'ok' },
    { value: 'instructors', label: 'Eğitmen', tone: 'info' },
    { value: 'restricted', label: 'Kısıtlı hesap', tone: 'warn' },
    { value: 'deleted', label: 'Silinmiş', tone: 'neutral' },
];

const People: React.FC = () => {
    const { can } = usePanel();
    const showMoney = can('finance.view');
    const [f, setF] = useFilters({ filter: 'all', q: '', sort: 'new', page: '1' });
    const [text, setText] = useState(f.q);
    const typed = useDebounced(text);
    useEffect(() => { if (typed !== f.q) setF({ q: typed, page: '1' }); /* eslint-disable-next-line */ }, [typed]);

    const { data, error, loading, reload } = useLoad(
        () => staffApi.people({ filter: f.filter, q: f.q, sort: f.sort, page: f.page, limit: 40 }),
        [f.filter, f.q, f.sort, f.page],
    );

    return (
        <>
            <PageHead title="Öğrenciler ve eğitmenler" desc="Bir kişiye tıkla: hangi kursları aldığını, ne kadar ödediğini ve hangi dersi ne kadar izlediğini gör.">
                <CountTiles
                    value={f.filter} onChange={filter => setF({ filter, page: '1' })}
                    options={TILES.filter(t => showMoney || t.value !== 'buyers').map(t => ({ ...t, count: data?.counts?.[t.value] ?? 0 }))}
                />
            </PageHead>
            <Body>
                <div className="flex flex-col sm:flex-row gap-2">
                    <SearchBox value={text} onChange={setText} placeholder="Ad ya da e-posta" className="sm:max-w-[420px]" />
                    <Picker label="Sıralama" value={f.sort} onChange={sort => setF({ sort, page: '1' })} options={[
                        { value: 'new', label: 'Son üye olan' }, { value: 'active', label: 'Son izleyen' }, { value: 'courses', label: 'En çok kursu olan' },
                        ...(showMoney ? [{ value: 'spent', label: 'En çok ödeyen' }] : []), { value: 'name', label: 'Ada göre' },
                    ]} />
                </div>
                {error && <ErrorBox message={error} onRetry={reload} />}
                {!data ? (!error && <Loading rows={6} />) : data.items.length === 0 ? <Empty text={f.q ? `"${f.q}" için kimse bulunamadı` : 'Burada kimse yok'} /> : (
                    <div className={cn('transition-opacity', loading && 'opacity-60')}>
                        <Rows>{data.items.map((u: any) => <PersonRow key={u.user_id} u={u} showMoney={showMoney} />)}</Rows>
                        <Pager page={data.page} total={data.total} limit={data.limit} onPage={p => setF({ page: String(p) })} />
                    </div>
                )}
            </Body>
        </>
    );
};

const PersonRow: React.FC<{ u: any; showMoney: boolean }> = ({ u, showMoney }) => {
    const name = `${u.first_name} ${u.last_name}`;
    return (
        <a
            href={`#/kisiler/${u.user_id}`}
            className="group block bg-white px-4 sm:px-6 py-4 hover:bg-[#EEFBF3] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1B7A43]/60"
        >
            <div className="grid grid-cols-2 gap-x-4 sm:gap-x-7 gap-y-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_120px] lg:items-center">
                <div className="col-span-2 lg:col-span-1 flex items-center gap-4 min-w-0">
                    <Avatar id={u.user_id} name={name} image={u.profile_image_path} size={52} />
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-[16px] font-extrabold text-[#0A2A1A] group-hover:underline underline-offset-4">{name}</p>
                            {u.is_instructor ? <Tag tone="info">Eğitmen</Tag> : null}
                            {u.staff_role && <Tag tone="violet">{ROLE_LABEL[u.staff_role] || 'Ekip'}</Tag>}
                            {u.deleted_at ? <Tag tone="neutral">Silinmiş</Tag> : u.account_status !== 'active' && <Tag tone={ACCOUNT[u.account_status]?.tone}>{ACCOUNT[u.account_status]?.label}</Tag>}
                            {u.open_reports > 0 && <Tag tone="warn">{u.open_reports} şikâyet</Tag>}
                        </div>
                        <p className="text-[14px] text-[#5B6570] truncate">{u.email}</p>
                        {u.status_reason && u.account_status !== 'active' && <p className="text-[13.5px] text-[#84190B] truncate">{u.status_reason}</p>}
                    </div>
                </div>
                <div>
                    <p className="text-[15px] font-bold">{u.enrollment_count > 0 ? `${number(u.enrollment_count)} kursu var` : 'Kursu yok'}</p>
                    <p className="text-[13.5px] text-[#5B6570]">
                        {[u.finished_count > 0 && `${u.finished_count} bitirdi`, u.course_count > 0 && `${u.course_count} kurs veriyor`].filter(Boolean).join(', ') || (u.enrollment_count > 0 ? 'bitirdiği yok' : '')}
                    </p>
                </div>
                <div>
                    <p className="text-[15px] font-bold">{u.last_at ? `${duration(u.watched_seconds)} izledi` : 'Hiç izlemedi'}</p>
                    <p className="text-[13.5px] text-[#5B6570]">{u.last_at ? `son ${ago(u.last_at)}` : `${dateOnly(u.created_at)} üye oldu`}</p>
                </div>
                {showMoney && (
                    <div className="col-span-2 lg:col-span-1 flex items-baseline gap-2 lg:block lg:text-right">
                        {u.spent > 0 && <p className="text-[17px] font-extrabold tabular-nums">{money(u.spent)}</p>}
                        <p className="text-[13.5px] text-[#5B6570]">{u.purchase_count > 0 ? `${u.purchase_count} satın alma` : 'satın alma yok'}</p>
                    </div>
                )}
            </div>
        </a>
    );
};

export default People;
