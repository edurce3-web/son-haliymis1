import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { PROVINCES } from '@/data/provinces';
import { staffApi, PERMISSIONS as P } from '../staffApi';
import { openFile, useLoad, usePanel } from '../panel';
import { Block, Body, Button, ErrorBox, Field, LinkButton, Loading, Notice, PageHead, Tag, inputClass, textareaClass } from '../ui';

/** Belgede ve faturada satıcı olarak görünen şirket. */
const CompanyInfo: React.FC = () => {
    const { can } = usePanel();
    const { data, error, reload } = useLoad(() => staffApi.invoiceSettings(), []);
    const [form, setForm] = useState<any>(null);
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState<string | null>(null);
    const editable = can(P.SETTINGS_MANAGE);
    useEffect(() => { if (data) setForm({ ...data.seller, vat_rate: String(data.seller.vat_rate).replace('.', ',') }); }, [data]);

    const head = (
        <PageHead
            title="Şirket bilgileri" desc="Belgede satıcı olarak bu bilgiler yazar. Vergi levhanla aynı olmalı."
            actions={<>
                <Button variant="white" onClick={() => openFile(staffApi.sampleInvoice).catch(e => toast.error(e.message))}>Örnek belge</Button>
                <LinkButton href="#/faturalar" variant="white">Bütün faturalar</LinkButton>
            </>}
        />
    );
    if (error && !data) return <>{head}<Body><ErrorBox message={error} onRetry={reload} /></Body></>;
    if (!form) return <>{head}<Body><Loading /></Body></>;

    const set = (k: string, v: string) => setForm((f: any) => ({ ...f, [k]: v }));
    const input = (k: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
        <input value={form[k] || ''} onChange={e => set(k, e.target.value)} disabled={!editable} className={cn(inputClass, 'disabled:opacity-70')} autoComplete="off" {...extra} />
    );
    const missing = [['title', 'unvan'], ['tax_office', 'vergi dairesi'], ['tax_no', 'vergi no'], ['address', 'adres'], ['city', 'il']]
        .filter(([k]) => !String(form[k] || '').trim()).map(x => x[1]);

    const save = async () => {
        setBusy(true);
        setFailed(null);
        try {
            const r = await staffApi.saveInvoiceSettings(form);
            toast.success(r.ready ? 'Şirket bilgileri kaydedildi' : 'Kaydedildi, eksik bilgiler var');
            reload();
        } catch (e: any) { setFailed(e.message); } finally { setBusy(false); }
    };

    return (
        <>
            {head}
            <Body>
                {missing.length > 0 && <Notice tone="warn" title={`Eksik: ${missing.join(', ')}`}>Bu bilgiler tamamlanınca bekleyen belgelerde de görünür.</Notice>}
                {failed && <ErrorBox message={failed} />}
                <Block title="Şirket" hint={editable ? undefined : 'Bu bilgileri yalnız sahip değiştirebilir.'}>
                    <div className="max-w-[900px] grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="sm:col-span-2"><Field label="Şirketin tam unvanı" hint="Şahıs şirketinde ad soyad yazılır.">{input('title', { maxLength: 200 })}</Field></div>
                        <Field label="Vergi dairesi">{input('tax_office', { maxLength: 80 })}</Field>
                        <Field label="Vergi numarası" hint="Şahıs şirketinde T.C. kimlik no.">{input('tax_no', { inputMode: 'numeric', maxLength: 14 })}</Field>
                        <div className="sm:col-span-2"><Field label="Adres">{input('address', { maxLength: 300 })}</Field></div>
                        <Field label="İlçe">{input('district', { maxLength: 60 })}</Field>
                        <Field label="İl">
                            <select value={form.city || ''} onChange={e => set('city', e.target.value)} disabled={!editable} className={cn(inputClass, 'disabled:opacity-70')}>
                                <option value="">İl seç</option>
                                {PROVINCES.map(p => <option key={p} value={p}>{p}</option>)}
                            </select>
                        </Field>
                        <Field label="MERSİS no" hint="Varsa.">{input('mersis', { maxLength: 20 })}</Field>
                        <Field label="Ticaret sicil no" hint="Varsa.">{input('trade_no', { maxLength: 40 })}</Field>
                        <Field label="Telefon">{input('phone', { maxLength: 30 })}</Field>
                        <Field label="E-posta">{input('email', { type: 'email', maxLength: 120 })}</Field>
                        <Field label="Site">{input('web', { maxLength: 120 })}</Field>
                        <Field label="KDV oranı (%)" hint="Online kursta çoğunlukla 20. Muhasebecine sor.">{input('vat_rate', { inputMode: 'decimal', maxLength: 5 })}</Field>
                    </div>
                </Block>
                <Block title="Eğitmenlere not" hint="Doldurursan eğitmenin ödeme sayfasında, şirket bilgilerinle birlikte görünür. Boşsa hiçbir şey görünmez.">
                    <div className="max-w-[900px]">
                        <textarea
                            rows={3} maxLength={1000} value={form.instructor_note || ''} onChange={e => set('instructor_note', e.target.value)} disabled={!editable} aria-label="Eğitmenlere not"
                            placeholder="Şirketin varsa her ay payın için bize fatura kes ve e-posta ile gönder." className={cn(textareaClass, 'disabled:opacity-70')}
                        />
                    </div>
                </Block>
                {editable && (
                    <div className="flex flex-wrap items-center gap-3">
                        <Button variant="primary" disabled={busy} onClick={save}>{busy ? 'Kaydediliyor' : 'Kaydet'}</Button>
                        {data.ready && <Tag tone="ok">Bilgiler tamam</Tag>}
                    </div>
                )}
            </Body>
        </>
    );
};

export default CompanyInfo;
