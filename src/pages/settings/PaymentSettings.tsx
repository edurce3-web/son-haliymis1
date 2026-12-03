import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import BillingForm from '@/components/payment/BillingForm';
import { Billing, BillingErrors, checkBilling, loadBilling, storeBilling } from '@/components/payment/billing';

/**
 * Fatura bilgileri. Burada kaydedilen bilgi ödeme sayfasında hazır gelir.
 */
const PaymentSettings: React.FC = () => {
    const [billing, setBilling] = useState<Billing | null>(null);
    const [saved, setSaved] = useState(false);
    const [errors, setErrors] = useState<BillingErrors>({});
    const [failed, setFailed] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const load = () => {
        setFailed(null);
        loadBilling()
            .then(d => { setBilling(d.saved || d.blank); setSaved(Boolean(d.saved)); })
            .catch(e => setFailed(e.message));
    };
    useEffect(load, []);

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!billing) return;
        const found = checkBilling(billing);
        setErrors(found);
        const first = Object.keys(found)[0];
        if (first) { document.getElementById(`fatura-${first}`)?.focus(); return; }
        setBusy(true);
        try {
            setBilling(await storeBilling(billing));
            setSaved(true);
            toast.success('Fatura bilgin kaydedildi');
        } catch (err: any) {
            if (err.field) setErrors({ [err.field]: err.message });
            toast.error(err.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div>
            <h1 className="text-[26px] font-extrabold tracking-[-0.02em] text-[#111827]">Fatura bilgileri</h1>
            <p className="mt-2 mb-6 text-[15px] leading-relaxed text-[#4B5563] max-w-[62ch]">
                Belgende ve faturanda bu bilgiler yazar. Ödeme yaparken hazır gelir, orada da değiştirebilirsin.
            </p>

            {failed && (
                <div className="bg-[#FFE9E4] px-5 py-4 flex flex-wrap items-center justify-between gap-3" role="alert">
                    <p className="text-[15px] font-semibold text-[#84190B]">{failed}</p>
                    <button type="button" onClick={load} className="h-10 px-4 bg-white text-[14px] font-bold hover:bg-[#FFF5F2]">Tekrar dene</button>
                </div>
            )}
            {!billing && !failed && <div className="h-[420px] bg-[#F5F6F8] motion-safe:animate-pulse" role="status" aria-label="Yükleniyor" />}
            {billing && (
                <form onSubmit={save} noValidate className="bg-[#F5F6F8] p-5 sm:p-7">
                    <BillingForm value={billing} onChange={b => { setBilling(b); setErrors({}); }} errors={errors} />
                    <button
                        type="submit" disabled={busy}
                        className="mt-6 h-12 px-7 bg-[#1B7A43] hover:bg-[#16613A] text-white text-[15px] font-bold transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7A43]/60 focus-visible:ring-offset-2"
                    >
                        {busy ? 'Kaydediliyor' : saved ? 'Değişikliği kaydet' : 'Kaydet'}
                    </button>
                </form>
            )}
        </div>
    );
};

export default PaymentSettings;
