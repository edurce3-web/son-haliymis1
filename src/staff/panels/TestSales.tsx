import React, { useState } from 'react';
import { toast } from 'sonner';
import { staffApi } from '../staffApi';
import { money, number, usePanel } from '../panel';
import { Block, Button, ErrorBox, inputClass } from '../ui';

const isDelete = (word: string) => ['SIL', 'SİL'].includes(word.trim().toLocaleUpperCase('tr-TR'));

/**
 * Deneme satışlarını silme.
 *
 * Önce ne silineceği gösterilir. Gerçek satışlar burada hiç görünmez; sunucu da
 * silmez.
 */
export const TestSalesBox: React.FC<{ onDone: () => void }> = ({ onDone }) => {
    const { refreshCounts } = usePanel();
    const [data, setData] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [access, setAccess] = useState(true);
    const [word, setWord] = useState('');
    const [busy, setBusy] = useState(false);

    const load = async () => {
        setLoading(true);
        setError(null);
        try { setData(await staffApi.testSales()); } catch (e: any) { setError(e.message); } finally { setLoading(false); }
    };

    const remove = async () => {
        setBusy(true);
        setError(null);
        try {
            const r = await staffApi.deleteTestSales(access);
            toast.success(`${r.done.orders} ödeme kaydı ve ${r.done.sales} satış silindi`);
            setData(null);
            setWord('');
            refreshCounts();
            onDone();
        } catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };

    const nothing = data && data.orders.count === 0 && data.loose.count === 0;

    return (
        <Block
            title="Deneme satışlarını sil"
            hint="PayTR test modundayken yapılan alışverişleri temizler. Canlı moda geçtikten sonraki gerçek satışlar silinmez."
            actions={!data && <Button variant="danger" disabled={loading} onClick={load}>{loading ? 'Bakılıyor' : 'Neler silinecek?'}</Button>}
        >
            {error && <div className="mb-4"><ErrorBox message={error} /></div>}
            {nothing && (
                <div className="flex flex-wrap items-center gap-3">
                    <p className="text-[15px] font-semibold">Silinecek deneme satışı yok.{data.blocked > 0 ? ` ${data.blocked} kaydın yasal faturası kesilmiş, onlar silinmez.` : ''}</p>
                    <Button onClick={() => setData(null)}>Tamam</Button>
                </div>
            )}
            {data && !nothing && (
                <div className="bg-[#FFF0EC] p-5 max-w-[900px]">
                    <p className="text-[16px] font-extrabold text-[#84190B]">Bunlar silinecek</p>
                    <ul className="mt-2 space-y-1 text-[15px] text-[#1F2937]">
                        <li><b>{number(data.orders.count)}</b> ödeme kaydı ({number(data.orders.completed)} tamamlanmış, {number(data.orders.pending)} yarım, {number(data.orders.failed)} başarısız)</li>
                        <li><b>{number(data.sales.count + data.loose.count)}</b> satış, toplam {money(data.sales.amount + data.loose.amount)}. Eğitmen kazancından da düşer.</li>
                        {data.invoices > 0 && <li><b>{number(data.invoices)}</b> deneme belgesi</li>}
                        {data.credits > 0 && <li><b>{number(data.credits)}</b> Edurce Kredi (bu alışverişlerden kazanılan)</li>}
                    </ul>
                    {data.people.length > 0 && (
                        <p className="mt-3 text-[14.5px] leading-relaxed text-[#374151]">
                            Alışveriş yapan hesaplar: {data.people.map((p: any) => `${p.name || p.email} (${p.n})`).join(', ')}{data.peopleTotal > data.people.length ? ` ve ${data.peopleTotal - data.people.length} hesap daha` : ''}.
                        </p>
                    )}
                    {data.access > 0 && (
                        <label className="mt-4 flex items-start gap-2.5 text-[15px] font-semibold text-[#111827]">
                            <input type="checkbox" className="mt-0.5 w-5 h-5 accent-[#B42318]" checked={access} onChange={e => setAccess(e.target.checked)} />
                            <span>Bu alışverişlerle açılan {number(data.access)} kurs erişimi de kapansın<span className="block text-[14px] font-normal text-[#4B5563]">Hediye edilen ve ücretsiz kurslar etkilenmez.</span></span>
                        </label>
                    )}
                    {data.blocked > 0 && <p className="mt-3 text-[14.5px] font-semibold text-[#374151]">{data.blocked} kaydın yasal faturası kesilmiş, onlar silinmez.</p>}
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                        <input value={word} onChange={e => setWord(e.target.value)} placeholder='Onay için "SİL" yaz' aria-label="Onay için SİL yaz" className={`${inputClass} bg-white max-w-[220px]`} />
                        <Button variant="dangerSolid" disabled={!isDelete(word) || busy} onClick={remove}>{busy ? 'Siliniyor' : 'Hepsini sil'}</Button>
                        <Button disabled={busy} onClick={() => { setData(null); setWord(''); }}>Vazgeç</Button>
                    </div>
                </div>
            )}
        </Block>
    );
};

/** Tek bir deneme ödemesini silme. */
export const TestSaleRow: React.FC<{ p: any; onCancel: () => void; onDone: () => void }> = ({ p, onCancel, onDone }) => {
    const { refreshCounts } = usePanel();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const run = async () => {
        setBusy(true);
        setError(null);
        try {
            await staffApi.deleteTestSales(true, [p.id]);
            toast.success('Deneme kaydı silindi');
            refreshCounts();
            onDone();
        } catch (e: any) { setError(e.message); setBusy(false); }
    };
    return (
        <div className="mt-3 bg-[#FFF0EC] p-5">
            <p className="text-[15.5px] font-extrabold text-[#84190B]">Bu deneme ödemesi silinsin mi?</p>
            <p className="mt-1 text-[14.5px] text-[#374151]">Ödeme kaydı, satışı, belgesi ve bu ödemeyle açılan kurs erişimi silinir.</p>
            {error && <p className="mt-2 text-[14px] font-semibold text-[#A32413]">{error}</p>}
            <div className="mt-3 flex gap-2">
                <Button variant="dangerSolid" disabled={busy} onClick={run}>{busy ? 'Siliniyor' : 'Sil'}</Button>
                <Button disabled={busy} onClick={onCancel}>Vazgeç</Button>
            </div>
        </div>
    );
};
