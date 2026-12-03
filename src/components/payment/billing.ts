import { API_BASE_URL } from '@/lib/api';

/*
 * Fatura bilgisi: alıcının belgede ve faturada görünecek adı ve adresi.
 * Aynı kurallar sunucuda da var (backend/services/billing.js); buradaki denetim
 * hatayı göndermeden göstermek için.
 */

export interface Billing {
    type: 'person' | 'company';
    name: string;
    title: string;
    tax_no: string;
    tax_office: string;
    country: string;
    city: string;
    district: string;
    address: string;
}

export const TURKEY = 'Türkiye';

export const emptyBilling = (name = ''): Billing => ({
    type: 'person', name, title: '', tax_no: '', tax_office: '', country: TURKEY, city: '', district: '', address: '',
});

export type BillingErrors = Partial<Record<keyof Billing, string>>;

function validTckn(value: string) {
    if (!/^[1-9]\d{10}$/.test(value)) return false;
    const d = [...value].map(Number);
    const odd = d[0] + d[2] + d[4] + d[6] + d[8];
    const even = d[1] + d[3] + d[5] + d[7];
    return d[9] === (((odd * 7 - even) % 10) + 10) % 10 && d[10] === d.slice(0, 10).reduce((a, b) => a + b, 0) % 10;
}

function validVkn(value: string) {
    if (!/^\d{10}$/.test(value)) return false;
    const d = [...value].map(Number);
    let sum = 0;
    for (let i = 1; i <= 9; i++) {
        const a = (d[i - 1] + 10 - i) % 10;
        let b = (a * 2 ** (10 - i)) % 9;
        if (a !== 0 && b === 0) b = 9;
        sum += b;
    }
    return d[9] === (10 - (sum % 10)) % 10;
}

export function checkBilling(b: Billing): BillingErrors {
    const e: BillingErrors = {};
    const local = b.country === TURKEY;
    const taxNo = b.tax_no.replace(/\s/g, '');
    if (b.type === 'company') {
        if (b.title.trim().length < 3) e.title = 'Şirketin unvanını yaz.';
        if (local && !validVkn(taxNo) && !validTckn(taxNo)) e.tax_no = taxNo ? 'Vergi numarası hatalı.' : 'Vergi numarasını yaz.';
        if (local && b.tax_office.trim().length < 2) e.tax_office = 'Vergi dairesini yaz.';
    } else {
        if (b.name.trim().length < 3) e.name = 'Adını ve soyadını yaz.';
        if (local && taxNo && !validTckn(taxNo)) e.tax_no = 'T.C. kimlik numarası hatalı. Boş da bırakabilirsin.';
    }
    if (!b.city.trim()) e.city = local ? 'İli seç.' : 'Şehri yaz.';
    if (local && !b.district.trim()) e.district = 'İlçeyi yaz.';
    if (b.address.trim().length < 5) e.address = 'Adresini yaz.';
    return e;
}

const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` });

/** Kayıtlı bilgi yoksa adı doldurulmuş boş form döner. */
export async function loadBilling(): Promise<{ saved: Billing | null; blank: Billing }> {
    const res = await fetch(`${API_BASE_URL}/account/billing`, { headers: headers() });
    if (!res.ok) throw new Error('Fatura bilgin getirilemedi');
    const data = await res.json();
    return { saved: data.billing ? { ...emptyBilling(), ...data.billing } : null, blank: emptyBilling(data.name || '') };
}

export async function storeBilling(b: Billing): Promise<Billing> {
    const res = await fetch(`${API_BASE_URL}/account/billing`, { method: 'PUT', headers: headers(), body: JSON.stringify(b) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || 'Kaydedilemedi'), { field: data.field });
    return { ...emptyBilling(), ...data.billing };
}

export const billingName = (b: Billing) => b.type === 'company' ? b.title : b.name;
export const billingPlace = (b: Billing) => [b.address, [b.district, b.city].filter(Boolean).join(' / '), b.country !== TURKEY ? b.country : ''].filter(Boolean).join(', ');

/** Belgeyi indirir. Adres herkese açık değil, oturumla istenir. */
export async function downloadInvoice(id: number, filename: string, saleOnly = false) {
    const res = await fetch(`${API_BASE_URL}/account/invoices/${id}/pdf${saleOnly ? '?belge=satis' : ''}`, { headers: headers() });
    if (!res.ok) throw new Error('Belge indirilemedi');
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
}
