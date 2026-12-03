import React, { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { staffApi, PERMISSIONS as P } from '../staffApi';
import { ago, dateTime, money, number, useDebounced, useFilters, useLoad, usePanel, PAYMENT_STATE } from '../panel';
import { Block, Body, Button, CountTiles, Cover, Empty, ErrorBox, Figures, Loading, Notice, PageHead, Pager, Person, Rows, SearchBox, Tag } from '../ui';
import { ColumnChart } from '../charts';
import { InvoiceLink, PaymentItems, RestoreBox } from './shared';
import { TestSaleRow, TestSalesBox } from './TestSales';

const Payments: React.FC = () => {
    const { can, refreshCounts } = usePanel();
    const [f, setF] = useFilters({ state: 'all', q: '', page: '1' });
    const [text, setText] = useState(f.q);
    const typed = useDebounced(text);
    useEffect(() => { if (typed !== f.q) setF({ q: typed, page: '1' }); /* eslint-disable-next-line */ }, [typed]);

    const { data, error, loading, reload } = useLoad(
        () => staffApi.payments({ state: f.state, q: f.q, page: f.page, limit: 30 }), [f.state, f.q, f.page],
    );
    const [restore, setRestore] = useState<{ key: string; userId: number; courseId: number; who: string; course: string } | null>(null);
    const [removing, setRemoving] = useState(0);
    const done = () => { setRestore(null); setRemoving(0); reload(); refreshCounts(); };

    if (error && !data) return <><PageHead title="Satışlar" /><Body><ErrorBox message={error} onRetry={reload} /></Body></>;
    if (!data) return <><PageHead title="Satışlar" /><Body><Loading rows={6} /></Body></>;

    const { summary } = data;

    return (
        <>
            <PageHead
                title="Satışlar" desc="Kim, hangi kursu, ne zaman, kaça aldı. Yalnız PayTR'nin onayladığı ödemeler satış sayılır."
                actions={can(P.SALES_PURGE) ? <Button variant="white" onClick={() => document.getElementById('deneme-sil')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>Deneme satışlarını sil</Button> : undefined}
            >
                <Figures className="text-[#0A2A1A]" items={[
                    { label: 'bugün', value: money(summary.today.amount), sub: `${summary.today.n} kurs` },
                    { label: 'bu ay', value: money(summary.month.amount), sub: `${summary.month.n} kurs` },
                    { label: 'toplam', value: money(summary.total.amount), sub: `${number(summary.total.n)} kurs` },
                    { label: 'toplamdan eğitmenlere düşen', value: money(summary.split.instructor), sub: `bu ay ${money(summary.splitMonth.instructor)}` },
                    { label: 'toplamdan siteye kalan', value: money(summary.split.platform), sub: `bu ay ${money(summary.splitMonth.platform)}` },
                    { label: 'toplamdan vergi', value: money(summary.split.tax), sub: `bu ay ${money(summary.splitMonth.tax)}` },
                ]} />
            </PageHead>

            <Body>
                {data.missing.map((m: any) => {
                    const key = `${m.user_id}-${m.course_id}`;
                    return (
                        <div key={key}>
                            <Notice
                                tone="danger" title={`${m.name || m.email} ödedi ama "${m.title}" kursu açılmadı`}
                                action={can(P.ACCESS_MANAGE) && restore?.key !== key ? <Button variant="primary" onClick={() => setRestore({ key, userId: m.user_id, courseId: m.course_id, who: m.name || m.email, course: m.title })}>Kursu aç</Button> : undefined}
                            >
                                {money(m.price)}, {dateTime(m.sold_at)}
                            </Notice>
                            {restore?.key === key && <RestoreBox userId={restore.userId} courseId={restore.courseId} who={restore.who} course={restore.course} onCancel={() => setRestore(null)} onDone={done} />}
                        </div>
                    );
                })}

                <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-4">
                    <Block title="Son 30 gün">
                        <ColumnChart
                            name="Son 30 günün satışı"
                            data={data.daily.map((d: any) => ({ day: d.day, value: d.amount, note: d.n ? `${d.n} satış` : '' }))}
                            format={money} emptyText="Son 30 günde onaylanmış satış yok."
                        />
                    </Block>
                    <Block title="En çok kazandıran kurslar">
                        {data.top.length === 0 ? <p className="text-[15px] text-[#5B6570]">Henüz satış yok.</p> : (
                            <ol className="space-y-3.5">
                                {data.top.slice(0, 6).map((t: any) => (
                                    <li key={t.course_id} className="flex items-center gap-3.5">
                                        <Cover id={t.course_id} title={t.title} image={t.image_path} className="w-[72px] h-[41px]" />
                                        <div className="min-w-0 flex-1">
                                            <a href={`#/kurslar/${t.course_id}/satislar`} className="block text-[15px] font-bold truncate hover:underline underline-offset-4">{t.title}</a>
                                            <div className="mt-1.5 h-2 bg-[#E4E7EB]"><div className="h-full bg-[#1B7A43]" style={{ width: `${Math.max(2, t.amount / data.top[0].amount * 100)}%` }} /></div>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <p className="text-[15.5px] font-extrabold tabular-nums">{money(t.amount)}</p>
                                            <p className="text-[13.5px] text-[#5B6570]">{t.n} satış</p>
                                        </div>
                                    </li>
                                ))}
                            </ol>
                        )}
                    </Block>
                </div>

                <section className="pt-5">
                    <h2 className="text-[22px] font-extrabold tracking-[-0.02em] text-[#0A2A1A]">Bütün ödemeler</h2>
                    <p className="mt-1 mb-4 text-[15px] text-[#4B5563]">{PAYMENT_STATE[f.state]?.means || 'Ödeme ekranını açan herkes burada. Bir kutuya tıkla, yalnız onlar kalsın.'}</p>
                    <CountTiles
                        value={f.state} onChange={state => setF({ state, page: '1' })}
                        options={[{ value: 'all', label: 'Hepsi', count: data.counts.all },
                            ...Object.entries(PAYMENT_STATE).map(([k, s]) => ({ value: k, label: s.label, tone: s.tone, count: data.counts[k] || 0 }))]}
                    />
                    <SearchBox value={text} onChange={setText} placeholder="Ad, e-posta, kurs ya da sipariş numarası" className="mt-4 max-w-[460px]" />
                </section>

                {error && <ErrorBox message={error} onRetry={reload} />}
                {data.items.length === 0 ? <Empty text={f.q ? `"${f.q}" için ödeme bulunamadı` : 'Burada ödeme yok'} /> : (
                    <div className={cn('transition-opacity', loading && 'opacity-60')}>
                        <Rows>
                            {data.items.map((p: any) => {
                                const key = `p${p.id}`;
                                return (
                                    <div key={p.id} className="bg-white px-5 sm:px-6 py-5">
                                        <div className="grid grid-cols-1 gap-x-7 gap-y-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_120px] lg:items-start">
                                            <div className="min-w-0">
                                                <Person id={p.user_id} name={p.name || 'Silinmiş kişi'} image={p.profile_image_path} sub={p.email} link={!!p.name} />
                                            </div>
                                            <div className="min-w-0">
                                                <PaymentItems p={p} onRestore={can(P.ACCESS_MANAGE) ? item => setRestore({ key, userId: p.user_id, courseId: item.course_id, who: p.name || p.email, course: item.title }) : undefined} />
                                                <p className="mt-2 text-[13.5px] text-[#5B6570] break-all">{dateTime(p.created_at)}, sipariş {p.merchant_oid}</p>
                                                {p.invoice && <div className="mt-2"><InvoiceLink p={p} /></div>}
                                            </div>
                                            <div className="lg:text-right">
                                                <p className="text-[20px] font-extrabold tabular-nums">{money(p.amount)}</p>
                                                <div className="mt-1"><Tag tone={PAYMENT_STATE[p.state].tone} title={PAYMENT_STATE[p.state].means}>{PAYMENT_STATE[p.state].label}</Tag></div>
                                                <p className="mt-1 text-[13.5px] text-[#5B6570]">{ago(p.created_at)}</p>
                                                {p.deletable && can(P.SALES_PURGE) && removing !== p.id && (
                                                    <div className="mt-2 flex lg:justify-end"><Button size="sm" variant="danger" onClick={() => setRemoving(p.id)} title="Test modunda yapılmış ödeme">Denemeyi sil</Button></div>
                                                )}
                                            </div>
                                        </div>
                                        {removing === p.id && <TestSaleRow p={p} onCancel={() => setRemoving(0)} onDone={done} />}
                                        {p.state === 'unverified' && <p className="mt-3 text-[14px] font-semibold text-[#84190B]">{PAYMENT_STATE.unverified.means}</p>}
                                        {restore?.key === key && <RestoreBox userId={restore.userId} courseId={restore.courseId} who={restore.who} course={restore.course} onCancel={() => setRestore(null)} onDone={done} />}
                                    </div>
                                );
                            })}
                        </Rows>
                        <Pager page={data.page} total={data.total} limit={data.limit} onPage={p => setF({ page: String(p) })} />
                    </div>
                )}

                {can(P.SALES_PURGE) && <div id="deneme-sil" className="pt-4 scroll-mt-24"><TestSalesBox onDone={done} /></div>}
            </Body>
        </>
    );
};

export default Payments;
