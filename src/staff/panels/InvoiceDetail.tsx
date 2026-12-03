import React, { useState } from 'react';
import { toast } from 'sonner';
import BillingForm from '@/components/payment/BillingForm';
import { Billing, BillingErrors, checkBilling, emptyBilling } from '@/components/payment/billing';
import { staffApi, PERMISSIONS as P } from '../staffApi';
import { dateOnly, dateTime, money, openFile, useLoad, usePanel, INVOICE_STATE, invoiceStateOf } from '../panel';
import { Block, Body, Button, ErrorBox, Field, LinkButton, Loading, Notice, PageHead, ReasonBox, Tag, inputClass } from '../ui';

/** Fatura programına yapıştırmak için kopyalanabilen satır. */
const CopyRow: React.FC<{ label: string; value?: string | null }> = ({ label, value }) => {
    const [done, setDone] = useState(false);
    if (!value) return null;
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(value);
            setDone(true);
            setTimeout(() => setDone(false), 1500);
        } catch { toast.error('Kopyalanamadı, elle seç'); }
    };
    return (
        <div className="flex items-center justify-between gap-4 bg-[#F6F7F8] px-4 py-2.5">
            <div className="min-w-0">
                <dt className="text-[13px] text-[#5B6570]">{label}</dt>
                <dd className="text-[15px] font-bold text-[#111827] break-words select-all">{value}</dd>
            </div>
            <Button size="sm" onClick={copy} className="bg-white hover:bg-[#EAF6EF] shrink-0 w-[92px]">{done ? 'Alındı' : 'Kopyala'}</Button>
        </div>
    );
};

const readFile = (file: File) => new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('Dosya okunamadı'));
    r.readAsDataURL(file);
});

/** Kesilen yasal faturanın numarasını ve dosyasını ekleme. */
const IssueForm: React.FC<{ invoice: any; onDone: () => void; onCancel?: () => void }> = ({ invoice, onDone, onCancel }) => {
    const [number, setNumber] = useState(invoice.official_no || '');
    const [date, setDate] = useState(invoice.official_date ? new Date(invoice.official_date).toLocaleDateString('en-CA') : new Date().toLocaleDateString('en-CA'));
    const [file, setFile] = useState<File | null>(null);
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState<string | null>(null);
    const tooBig = file && file.size > 5 * 1024 * 1024;

    const save = async () => {
        setBusy(true);
        setFailed(null);
        try {
            const r = await staffApi.issueInvoice(invoice.invoice_id, {
                number, date, ...(file ? { file: { name: file.name, data: await readFile(file) } } : {}),
            });
            if (r.mailed) toast.success('Fatura kaydedildi, alıcıya gönderildi');
            else toast.warning(`Fatura kaydedildi ama mail gitmedi: ${r.mailError || 'bilinmeyen hata'}`);
            onDone();
        } catch (e: any) { setFailed(e.message); } finally { setBusy(false); }
    };

    return (
        <div className="max-w-[820px] space-y-4">
            {failed && <ErrorBox message={failed} />}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Fatura numarası" hint="Faturanın üzerinde yazar. Örnek: GIB2026000000001">
                    <input value={number} onChange={e => setNumber(e.target.value)} maxLength={40} autoComplete="off" className={inputClass} />
                </Field>
                <Field label="Fatura tarihi"><input type="date" value={date} onChange={e => setDate(e.target.value)} className={inputClass} /></Field>
            </div>
            <Field label="Faturanın PDF dosyası" hint={invoice.has_file ? 'Yeni dosya seçersen eskisinin yerine geçer.' : 'Dosya eklemezsen alıcıya satış belgesi ve fatura numarası gider.'}>
                <input
                    type="file" accept="application/pdf,.pdf" onChange={e => setFile(e.target.files?.[0] || null)}
                    className="block w-full text-[14.5px] text-[#374151] file:mr-4 file:h-11 file:px-4 file:border-0 file:bg-[#E7EAED] file:text-[14px] file:font-bold file:text-[#111827] hover:file:bg-[#D9DDE2] file:cursor-pointer"
                />
            </Field>
            {tooBig && <p className="text-[14px] font-semibold text-[#A32413]">Dosya en fazla 5 MB olabilir.</p>}
            <div className="flex flex-wrap items-center gap-2">
                <Button variant="primary" disabled={busy || number.trim().length < 3 || !date || Boolean(tooBig)} onClick={save}>{busy ? 'Kaydediliyor' : 'Kaydet ve alıcıya gönder'}</Button>
                {onCancel && <Button onClick={onCancel} disabled={busy}>Vazgeç</Button>}
            </div>
        </div>
    );
};

const BuyerEditor: React.FC<{ invoice: any; onDone: () => void; onCancel: () => void }> = ({ invoice, onDone, onCancel }) => {
    const [billing, setBilling] = useState<Billing>({ ...emptyBilling(), ...invoice.buyer });
    const [errors, setErrors] = useState<BillingErrors>({});
    const [busy, setBusy] = useState(false);
    const save = async () => {
        const found = checkBilling(billing);
        setErrors(found);
        if (Object.keys(found).length) return;
        setBusy(true);
        try {
            await staffApi.updateInvoiceBuyer(invoice.invoice_id, billing);
            toast.success('Alıcı bilgisi düzeltildi');
            onDone();
        } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
    };
    return (
        <div className="bg-[#EAF6EF] p-5">
            <BillingForm value={billing} onChange={b => { setBilling(b); setErrors({}); }} errors={errors} idPrefix="alici" />
            <div className="mt-5 flex flex-wrap gap-2">
                <Button variant="primary" disabled={busy} onClick={save}>{busy ? 'Kaydediliyor' : 'Kaydet'}</Button>
                <Button onClick={onCancel} disabled={busy}>Vazgeç</Button>
            </div>
        </div>
    );
};

const InvoiceDetail: React.FC<{ id: number }> = ({ id }) => {
    const { can, refreshCounts } = usePanel();
    const { data: i, error, reload } = useLoad(() => staffApi.invoice(id), [id]);
    const [mode, setMode] = useState<null | 'issue' | 'buyer' | 'cancel'>(null);
    const [busy, setBusy] = useState(false);

    const back = <LinkButton href="#/faturalar" variant="white">Bütün faturalar</LinkButton>;
    if (error && !i) return <><PageHead title="Fatura" actions={back} /><Body><ErrorBox message={error} onRetry={reload} /></Body></>;
    if (!i) return <><PageHead title="Fatura" actions={back} /><Body><Loading /></Body></>;

    const act = can(P.FINANCE_ACT);
    const state = invoiceStateOf(i);
    const done = () => { setMode(null); reload(); refreshCounts(); };
    const open = (saleOnly = false) => openFile(() => staffApi.invoicePdf(i.invoice_id, saleOnly)).catch(e => toast.error(e.message));
    const run = async (fn: () => Promise<unknown>, message: string) => {
        setBusy(true);
        try { await fn(); toast.success(message); done(); } catch (e: any) { toast.error(e.message); reload(); } finally { setBusy(false); }
    };
    const b = i.buyer;

    return (
        <>
            <PageHead
                title={i.official_no || i.doc_no}
                desc={<>{i.buyer_name}, <b>{money(i.total)}</b>, {dateTime(i.paid_at)}</>}
                actions={<>
                    <Button variant="white" onClick={() => open()}>{i.has_file ? 'Faturayı gör' : 'Belgeyi gör'}</Button>
                    {i.has_file && <Button variant="white" onClick={() => open(true)}>Satış belgesi</Button>}
                    {back}
                </>}
            >
                <Tag tone={INVOICE_STATE[state].tone}>{INVOICE_STATE[state].label}</Tag>
            </PageHead>

            <Body>
                {i.mail_error && (
                    <Notice tone="danger" title="Son mail gitmedi" action={act ? <Button variant="primary" disabled={busy} onClick={() => run(() => staffApi.mailInvoice(i.invoice_id), 'Mail gönderildi')}>Yeniden gönder</Button> : undefined}>{i.mail_error}</Notice>
                )}
                {state === 'test' && <Notice tone="info" title="Deneme ödemesi">PayTR deneme modunda yapıldı, para çekilmedi. Fatura kesilmez. Kaydı Satışlar sayfasından silebilirsin.</Notice>}
                {state === 'cancelled' && (
                    <Notice tone="warn" title="Bu satış iptal edildi" action={act ? <Button disabled={busy} onClick={() => run(() => staffApi.reopenInvoice(i.invoice_id), 'İptal geri alındı')}>İptali geri al</Button> : undefined}>
                        Sebep: {i.cancel_note}{i.official_no ? ' — Yasal faturayı GİB portalından ya da fatura programından da iptal etmeyi unutma.' : ''}
                    </Notice>
                )}

                {(state === 'pending' || state === 'overdue') && (
                    <Block
                        title={state === 'overdue' ? `Yasal faturanın süresi ${dateOnly(i.due_at)} günü doldu` : `Yasal fatura en geç ${dateOnly(i.due_at)} günü kesilmeli`}
                        hint="Faturayı GİB e-Arşiv portalından ya da fatura programından kes. Gereken bilgiler aşağıda, kopyalayabilirsin. Sonra numarasını ve dosyasını buraya ekle."
                        className={state === 'overdue' ? 'bg-[#FFF3F0]' : undefined}
                    >
                        {act ? <IssueForm invoice={i} onDone={done} /> : <p className="text-[15px] text-[#5B6570]">Eklemek için yetkin yok.</p>}
                    </Block>
                )}
                {state === 'issued' && (
                    <Block title="Yasal fatura" hint={`${dateOnly(i.official_date)} tarihinde kesildi.`} actions={act && mode !== 'issue' ? <Button onClick={() => setMode('issue')}>Düzelt ya da dosya ekle</Button> : undefined}>
                        {mode === 'issue' ? <IssueForm invoice={i} onDone={done} onCancel={() => setMode(null)} /> : (
                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                <CopyRow label="Fatura numarası" value={i.official_no} />
                                <div className="bg-[#F6F7F8] px-4 py-2.5">
                                    <dt className="text-[13px] text-[#5B6570]">Alıcıya gönderim</dt>
                                    <dd className="text-[15px] font-bold">{i.official_mailed_at ? dateTime(i.official_mailed_at) : 'Gitmedi'}</dd>
                                </div>
                                {!i.has_file && <p className="sm:col-span-2 text-[14.5px] font-semibold text-[#8A5600]">Faturanın dosyası eklenmemiş. Alıcı numarayı görüyor ama faturayı indiremiyor.</p>}
                            </dl>
                        )}
                    </Block>
                )}

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
                    <Block title="Alıcı" actions={act && state !== 'issued' && mode !== 'buyer' ? <Button onClick={() => setMode('buyer')}>Düzelt</Button> : undefined}>
                        {mode === 'buyer' ? <BuyerEditor invoice={i} onDone={done} onCancel={() => setMode(null)} /> : (
                            <dl className="space-y-[3px]">
                                <CopyRow label={b.type === 'company' ? 'Unvan' : 'Ad soyad'} value={i.buyer_name} />
                                <CopyRow
                                    label={b.tax_no ? (b.tax_no.length === 10 ? 'Vergi numarası' : 'T.C. kimlik / vergi no') : 'T.C. kimlik no (alıcı vermedi, bu yazılır)'}
                                    value={b.tax_no || (b.type === 'company' ? '' : '11111111111')}
                                />
                                <CopyRow label="Vergi dairesi" value={b.tax_office} />
                                <CopyRow label="Adres" value={b.address} />
                                <CopyRow label="İlçe / il" value={[b.district, b.city].filter(Boolean).join(' / ')} />
                                <CopyRow label="Ülke" value={b.country} />
                                <CopyRow label="E-posta" value={b.email} />
                                {!b.address && <p className="pt-2 text-[14.5px] font-semibold text-[#8A5600]">Alıcı adres girmemiş. Faturada adres gerekir, alıcıya yazıp ekleyebilirsin.</p>}
                            </dl>
                        )}
                    </Block>

                    <Block title="Satış">
                        <ul className="space-y-[3px]">
                            {i.lines.map((l: any, n: number) => (
                                <li key={n} className="bg-[#F6F7F8] px-4 py-3 flex items-start justify-between gap-5">
                                    <div className="min-w-0">
                                        {l.course_id
                                            ? <a href={`#/kurslar/${l.course_id}`} className="text-[15px] font-bold hover:underline underline-offset-4">{l.title}</a>
                                            : <p className="text-[15px] font-bold">{l.title}</p>}
                                        <p className="text-[13.5px] text-[#5B6570]">KDV hariç {money(l.net)}, KDV %{l.rate} {money(l.vat)}</p>
                                    </div>
                                    <p className="text-[15.5px] font-extrabold tabular-nums whitespace-nowrap">{money(l.total)}</p>
                                </li>
                            ))}
                        </ul>
                        <dl className="mt-4 space-y-1.5 text-[15px]">
                            {[['KDV hariç toplam', i.net], [`KDV (%${i.vat_rate})`, i.vat]].map(([k, v]) => (
                                <div key={String(k)} className="flex justify-between gap-6 px-4"><dt className="text-[#4B5563]">{k}</dt><dd className="font-bold tabular-nums">{money(v)}</dd></div>
                            ))}
                            <div className="flex justify-between items-center gap-6 bg-[#B2F0C8] px-4 py-3 text-[#0A2A1A]"><dt className="font-extrabold">Ödenen tutar</dt><dd className="text-[19px] font-extrabold tabular-nums">{money(i.total)}</dd></div>
                        </dl>
                        <p className="mt-3 text-[14px] text-[#5B6570] break-all">Sipariş {i.merchant_oid}, <a href={`#/satislar?q=${encodeURIComponent(i.merchant_oid)}`} className="font-bold text-[#16613A] hover:underline underline-offset-4">ödemeyi gör</a></p>
                    </Block>
                </div>

                <Block title="Belgeyi alıcıya gönder" hint={`Satış belgesi ${i.mailed_at ? `${dateTime(i.mailed_at)} gönderildi` : 'henüz gönderilmedi'}. Alıcı: ${b.email || 'e-posta adresi yok'}`}>
                    {act && (
                        <div className="flex flex-wrap gap-2">
                            <Button disabled={busy || !b.email} onClick={() => run(() => staffApi.mailInvoice(i.invoice_id), 'Mail gönderildi')}>{i.official_no ? 'Faturayı yeniden gönder' : 'Belgeyi yeniden gönder'}</Button>
                            {state !== 'cancelled' && mode !== 'cancel' && <Button variant="danger" onClick={() => setMode('cancel')}>Satışı iptal et</Button>}
                        </div>
                    )}
                    {mode === 'cancel' && (
                        <ReasonBox
                            danger title="Bu satış iptal edilsin mi?" confirmLabel="İptal et" minLength={5}
                            note="Yalnız kayıt iptal görünür. Para iadesini PayTR panelinden, yasal faturanın iptalini fatura programından ayrıca yapman gerekir."
                            suggestions={['Para iadesi yapıldı.', 'Yanlışlıkla alınmış.', 'Çift ödeme.']}
                            onCancel={() => setMode(null)}
                            onConfirm={async note => { await staffApi.cancelInvoice(i.invoice_id, note); toast.success('İptal edildi'); done(); }}
                        />
                    )}
                </Block>
            </Body>
        </>
    );
};

export default InvoiceDetail;
