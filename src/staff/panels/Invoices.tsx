import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { API_BASE_URL } from '@/lib/api';
import { staffApi, PERMISSIONS as P } from '../staffApi';
import { dateOnly, dateTime, money, monthText, number, openFile, saveFile, useDebounced, useFilters, useLoad, usePanel, INVOICE_STATE, invoiceStateOf } from '../panel';
import { Block, Body, Button, CountTiles, Empty, ErrorBox, LinkButton, Loading, Notice, PageHead, Pager, Person, Picker, Rows, SearchBox, Tag } from '../ui';

const CALLBACK = `${API_BASE_URL}/payment/paytr-callback`;

/** Yasal fatura nasıl kesilir? Üç adım. */
const HowTo: React.FC = () => (
    <Block title="Yasal fatura nasıl kesilir?" hint="Aşağıdaki belgeler fatura yerine geçmez. Yasal fatura (e-Arşiv) yalnız devletin sisteminden ya da yetkili bir fatura programından kesilir.">
        <ol className="grid grid-cols-1 md:grid-cols-3 gap-1.5">
            {[
                ['Faturayı kes', 'GİB e-Arşiv portalına ya da kullandığın fatura programına gir. Satışın sayfasındaki bilgileri kopyala.'],
                ['Buraya ekle', 'Faturanın numarasını yaz, PDF dosyasını yükle.'],
                ['Alıcıya gitsin', 'Kaydettiğin anda fatura alıcının e-postasına gider, hesabından da indirebilir.'],
            ].map(([title, text], i) => (
                <li key={title} className="bg-[#F3F5F4] px-5 py-4">
                    <p className="text-[15.5px] font-extrabold text-[#0A2A1A]">{i + 1}. {title}</p>
                    <p className="mt-1 text-[14.5px] leading-relaxed text-[#374151]">{text}</p>
                </li>
            ))}
        </ol>
    </Block>
);

const Invoices: React.FC = () => {
    const { can } = usePanel();
    const [f, setF] = useFilters({ state: 'all', q: '', month: '', page: '1' });
    const [text, setText] = useState(f.q);
    const typed = useDebounced(text);
    const [busy, setBusy] = useState(false);
    useEffect(() => { if (typed !== f.q) setF({ q: typed, page: '1' }); /* eslint-disable-next-line */ }, [typed]);

    const { data, error, loading, reload } = useLoad(
        () => staffApi.invoices({ state: f.state, q: f.q, month: f.month, page: f.page, limit: 30 }), [f.state, f.q, f.month, f.page],
    );

    const open = (load: () => Promise<Blob>) => openFile(load).catch(e => toast.error(e.message));
    const exportList = async () => {
        setBusy(true);
        try {
            await saveFile(() => staffApi.exportInvoices({ state: f.state, q: f.q, month: f.month }), `edurce-faturalar${f.month ? `-${f.month}` : ''}.csv`);
        } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
    };

    const head = (
        <PageHead
            title="Faturalar"
            desc="PayTR bir ödemeyi onaylayınca satışın belgesi kendiliğinden oluşur ve alıcıya mail gider."
            actions={<>
                <LinkButton href="#/faturalar/sirket" variant="white">Şirket bilgileri</LinkButton>
                <Button variant="white" onClick={() => open(staffApi.sampleInvoice)}>Örnek belge</Button>
                <Button variant="white" disabled={busy || !data?.counts.all} onClick={exportList}>{busy ? 'Hazırlanıyor' : 'Excel listesi indir'}</Button>
            </>}
        >
            {data && (
                <CountTiles
                    value={f.state} onChange={state => setF({ state, page: '1' })}
                    options={[{ value: 'all', label: 'Hepsi', count: data.counts.all },
                        ...Object.entries(INVOICE_STATE).map(([k, s]) => ({ value: k, label: s.label, tone: s.tone === 'neutral' ? undefined : s.tone, count: data.counts[k] || 0 }))]}
                />
            )}
        </PageHead>
    );

    if (error && !data) return <>{head}<Body><ErrorBox message={error} onRetry={reload} /></Body></>;
    if (!data) return <>{head}<Body><Loading rows={6} /></Body></>;

    return (
        <>
            {head}
            <Body>
                {!data.seller.ready && (
                    <Notice
                        tone="danger" title="Şirket bilgilerin eksik"
                        action={<LinkButton href="#/faturalar/sirket" variant="primary">{can(P.SETTINGS_MANAGE) ? 'Bilgileri gir' : 'Bilgilere bak'}</LinkButton>}
                    >
                        Belgede satıcı olarak yalnız "{data.seller.title || 'Edurce'}" yazıyor. Unvan, vergi dairesi, vergi no ve adres gerekiyor.
                    </Notice>
                )}
                {!data.paytr ? (
                    <Notice title="PayTR'den henüz ödeme bildirimi gelmedi">
                        Belge, bu bildirimle oluşur. PayTR panelinde Ayarlar sayfasındaki "Bildirim URL" şu olmalı: <span className="font-bold break-all select-all">{CALLBACK}</span>
                    </Notice>
                ) : (
                    <p className="text-[14.5px] text-[#4B5563]">PayTR'den son bildirim: <b>{dateTime(data.paytr.at)}</b>{data.paytr.test === 1 ? ' (deneme ödemesi)' : ''}</p>
                )}

                <HowTo />

                <div className="flex flex-wrap items-center gap-2 pt-2">
                    <SearchBox value={text} onChange={setText} placeholder="Alıcı, kurs, belge ya da fatura no" className="sm:max-w-[380px]" />
                    <Picker label="Ay" value={f.month} onChange={month => setF({ month, page: '1' })} options={[{ value: '', label: 'Bütün aylar' }, ...data.months.map((m: string) => ({ value: m, label: monthText(m) }))]} />
                    <p className="text-[14.5px] text-[#4B5563] sm:ml-2">{number(data.total)} satış, toplam <b className="text-[#111827]">{money(data.sum.total)}</b>, içindeki KDV <b className="text-[#111827]">{money(data.sum.vat)}</b></p>
                </div>
                {f.state !== 'all' && <p className="text-[14.5px] text-[#4B5563]">{INVOICE_STATE[f.state]?.means}</p>}

                {error && <ErrorBox message={error} onRetry={reload} />}
                {data.items.length === 0 ? (
                    <Empty
                        text={f.q ? `"${f.q}" bulunamadı` : data.counts.all === 0 ? 'Henüz belge yok' : 'Burada belge yok'}
                        sub={data.counts.all === 0 ? 'İlk onaylı ödemeden sonra burada görünür.' : undefined}
                        action={data.counts.all === 0 ? <Button variant="primary" onClick={() => open(staffApi.sampleInvoice)}>Belge nasıl görünüyor?</Button> : undefined}
                    />
                ) : (
                    <div className={cn('transition-opacity', loading && 'opacity-60')}>
                        <Rows>
                            {data.items.map((i: any) => {
                                const state = invoiceStateOf(i);
                                const courses = i.lines.filter((l: any) => l.course_id).map((l: any) => l.title);
                                return (
                                    <div key={i.invoice_id} className="bg-white px-5 sm:px-6 py-5 grid grid-cols-1 gap-x-6 gap-y-3 lg:grid-cols-[176px_minmax(0,1fr)_minmax(0,1.1fr)_112px_150px_72px] lg:items-center">
                                        <div className="min-w-0">
                                            <a href={`#/faturalar/${i.invoice_id}`} className="block text-[16px] font-extrabold text-[#0A2A1A] break-words hover:underline underline-offset-4">{i.official_no || i.doc_no}</a>
                                            {i.official_no && <p className="text-[13.5px] text-[#5B6570]">belge {i.doc_no}</p>}
                                            <p className="text-[13.5px] text-[#5B6570]">{dateTime(i.paid_at)}</p>
                                        </div>
                                        <Person id={i.user_id} name={i.buyer_name || i.user_name || 'Alıcı'} image={i.profile_image_path} sub={i.buyer.type === 'company' ? 'Şirket' : i.buyer.email} link={!i.deleted_at} />
                                        <p className="min-w-0 text-[14.5px] text-[#374151] line-clamp-2">{courses.join(', ') || 'Kurs'}</p>
                                        <div className="lg:text-right">
                                            <p className="text-[17px] font-extrabold tabular-nums">{money(i.total)}</p>
                                            <p className="text-[13.5px] text-[#5B6570] tabular-nums">KDV {money(i.vat)}</p>
                                        </div>
                                        <div className="flex flex-wrap items-center lg:flex-col lg:items-start gap-x-3 gap-y-1.5">
                                            <Tag tone={INVOICE_STATE[state].tone} title={INVOICE_STATE[state].means}>{INVOICE_STATE[state].label}</Tag>
                                            {(state === 'pending' || state === 'overdue') && <p className={cn('text-[13.5px]', state === 'overdue' ? 'font-bold text-[#A32413]' : 'text-[#5B6570]')}>son gün {dateOnly(i.due_at)}</p>}
                                            {i.mail_error && <p className="text-[13.5px] font-bold text-[#A32413]">Mail gitmedi</p>}
                                        </div>
                                        <div className="lg:text-right"><LinkButton size="sm" href={`#/faturalar/${i.invoice_id}`}>Aç</LinkButton></div>
                                    </div>
                                );
                            })}
                        </Rows>
                        <Pager page={data.page} total={data.total} limit={data.limit} onPage={p => setF({ page: String(p) })} />
                    </div>
                )}
            </Body>
        </>
    );
};

export default Invoices;
