import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { API_BASE_URL } from '@/lib/api';
import { cn, formatPrice } from '@/lib/utils';
import { downloadInvoice } from '@/components/payment/billing';

interface Purchase {
    id: number; course_id: number; title: string; slug?: string; image: string; instructor: string;
    date: string; amount: number; reference: string | null;
}
interface Invoice {
    invoice_id: number; doc_no: string; merchant_oid: string; status: 'pending' | 'issued' | 'cancelled';
    is_test: boolean; official_no: string | null; has_file: boolean; total: number;
}
interface Order { key: string; date: string; reference: string | null; items: Purchase[]; total: number; invoice?: Invoice }

const dateText = (v: string) => new Date(v).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });

/** Belgenin öğrenciye söylenen durumu. */
function invoiceState(i: Invoice) {
    if (i.status === 'cancelled') return 'İptal edildi';
    if (i.is_test) return 'Deneme ödemesi';
    return i.official_no ? `Fatura no ${i.official_no}` : 'Faturan hazırlanıyor';
}

const button = 'h-10 px-4 inline-flex items-center text-[14px] font-bold whitespace-nowrap transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7A43]/60';

const PurchaseHistorySettings: React.FC = () => {
    const [purchases, setPurchases] = useState<Purchase[] | null>(null);
    const [invoices, setInvoices] = useState<Invoice[]>([]);
    const [failed, setFailed] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const [busy, setBusy] = useState(0);

    const load = async () => {
        setFailed(null);
        const headers = { Authorization: `Bearer ${localStorage.getItem('token')}` };
        try {
            const [a, b] = await Promise.all([
                fetch(`${API_BASE_URL}/account/purchases`, { headers }),
                // Belgeler gelmese de satın alma listesi açılsın
                fetch(`${API_BASE_URL}/account/invoices`, { headers }).catch(() => null),
            ]);
            if (!a.ok) throw new Error('Satın alma geçmişin getirilemedi');
            setPurchases((await a.json()).purchases || []);
            if (b?.ok) setInvoices((await b.json()).invoices || []);
        } catch (e: any) {
            setFailed(e.message);
        }
    };
    useEffect(() => { load(); }, []);

    // Aynı ödemede alınan kurslar tek satırda toplanır
    const orders = useMemo<Order[]>(() => {
        const byOid = new Map(invoices.map(i => [i.merchant_oid, i]));
        const map = new Map<string, Order>();
        for (const p of purchases || []) {
            const key = p.reference || `tek-${p.id}`;
            const order: Order = map.get(key) || { key, date: p.date, reference: p.reference, items: [], total: 0, invoice: p.reference ? byOid.get(p.reference) : undefined };
            order.items.push(p);
            order.total = Math.round((order.total + p.amount) * 100) / 100;
            map.set(key, order);
        }
        return [...map.values()];
    }, [purchases, invoices]);

    const shown = useMemo(() => {
        const q = query.trim().toLocaleLowerCase('tr-TR');
        if (!q) return orders;
        return orders.filter(o => [o.reference, o.invoice?.doc_no, o.invoice?.official_no, ...o.items.flatMap(i => [i.title, i.instructor])]
            .some(x => String(x || '').toLocaleLowerCase('tr-TR').includes(q)));
    }, [orders, query]);

    const paid = orders.reduce((s, o) => s + (o.invoice?.status === 'cancelled' ? 0 : o.invoice?.total ?? o.total), 0);

    const download = async (i: Invoice) => {
        setBusy(i.invoice_id);
        try {
            await downloadInvoice(i.invoice_id, i.has_file ? `edurce-fatura-${i.official_no}.pdf` : `edurce-satis-belgesi-${i.doc_no}.pdf`);
        } catch (e: any) {
            toast.error(e.message);
        } finally {
            setBusy(0);
        }
    };

    if (failed) {
        return (
            <div className="bg-[#FFE9E4] px-5 py-4 flex flex-wrap items-center justify-between gap-3" role="alert">
                <p className="text-[15px] font-semibold text-[#84190B]">{failed}</p>
                <button type="button" onClick={load} className={cn(button, 'bg-white hover:bg-[#FFF5F2]')}>Tekrar dene</button>
            </div>
        );
    }
    if (!purchases) {
        return <div className="space-y-1.5" role="status" aria-label="Yükleniyor">{[0, 1, 2].map(i => <div key={i} className="h-[150px] bg-[#F5F6F8] motion-safe:animate-pulse" />)}</div>;
    }

    return (
        <div>
            <h1 className="text-[26px] font-extrabold tracking-[-0.02em] text-[#111827]">Satın alma geçmişi</h1>

            {orders.length === 0 ? (
                <div className="mt-6 bg-[#F5F6F8] px-6 py-14 text-center">
                    <p className="text-[18px] font-extrabold text-[#111827]">Henüz kurs almadın</p>
                    <p className="mt-2 text-[15px] text-[#4B5563]">Aldığın kurslar ve belgeleri burada durur.</p>
                    <Link to="/courses" className="mt-6 h-12 px-7 inline-flex items-center bg-[#1B7A43] hover:bg-[#16613A] text-white text-[15px] font-bold transition-colors">Kurslara bak</Link>
                </div>
            ) : (
                <>
                    <p className="mt-2 text-[15px] text-[#4B5563]">{orders.length} alışveriş, toplam <b className="text-[#111827]">{formatPrice(paid)}</b></p>
                    {orders.length > 4 && (
                        <input
                            type="search" value={query} onChange={e => setQuery(e.target.value)}
                            placeholder="Kurs, eğitmen ya da belge no ara" aria-label="Alışverişlerinde ara"
                            className="mt-5 w-full max-w-[420px] h-12 px-4 bg-[#F1F3F5] text-[15px] placeholder:text-[#6B7280] outline-none focus:bg-white focus:ring-2 focus:ring-[#1B7A43]/70"
                        />
                    )}

                    <div className="mt-6 space-y-1.5">
                        {shown.map(o => (
                            <article key={o.key} className="bg-[#F5F6F8]">
                                <header className="px-5 sm:px-6 pt-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                                    <div className="min-w-0">
                                        <p className="text-[16px] font-extrabold text-[#111827]">{dateText(o.date)}</p>
                                        <p className="mt-0.5 text-[14px] text-[#4B5563] break-all">
                                            {o.invoice ? `${invoiceState(o.invoice)}, belge ${o.invoice.doc_no}` : o.reference ? `Sipariş ${o.reference}` : 'Ücretsiz kayıt'}
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                                        <p className="text-[20px] font-extrabold text-[#111827] tabular-nums">{formatPrice(o.invoice?.total ?? o.total)}</p>
                                        {o.invoice && (
                                            <button type="button" disabled={busy === o.invoice.invoice_id} onClick={() => download(o.invoice!)} className={cn(button, 'bg-[#B2F0C8] text-[#0A2A1A] hover:bg-[#9AE8B6]')}>
                                                {busy === o.invoice.invoice_id ? 'İndiriliyor' : o.invoice.has_file ? 'Faturayı indir' : 'Belgeyi indir'}
                                            </button>
                                        )}
                                    </div>
                                </header>
                                <ul className="px-5 sm:px-6 py-5 space-y-4">
                                    {o.items.map(p => (
                                        <li key={p.id} className="flex items-center gap-4">
                                            <img
                                                src={p.image} alt="" loading="lazy"
                                                onError={e => { (e.currentTarget as HTMLImageElement).src = '/placeholder.svg'; }}
                                                className="w-[104px] h-[59px] object-cover bg-[#E5E7EB] shrink-0"
                                            />
                                            <div className="min-w-0 flex-1">
                                                <Link to={`/course/${p.slug || p.course_id}`} className="block text-[15px] font-bold text-[#111827] line-clamp-2 hover:underline underline-offset-4">{p.title}</Link>
                                                <p className="text-[14px] text-[#4B5563] truncate">{p.instructor}{o.items.length > 1 ? `, ${formatPrice(p.amount)}` : ''}</p>
                                            </div>
                                            <Link to={`/learning/${p.course_id}`} className={cn(button, 'hidden sm:inline-flex bg-white text-[#111827] hover:bg-[#EEFBF3]')}>Kursa git</Link>
                                        </li>
                                    ))}
                                </ul>
                            </article>
                        ))}
                        {shown.length === 0 && <p className="bg-[#F5F6F8] px-6 py-10 text-center text-[15px] text-[#4B5563]">"{query}" bulunamadı.</p>}
                    </div>
                </>
            )}
        </div>
    );
};

export default PurchaseHistorySettings;
