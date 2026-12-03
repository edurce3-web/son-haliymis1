import React from 'react';
import { cn } from '@/lib/utils';
import { countries } from '@/data/countries';
import { PROVINCES } from '@/data/provinces';
import { Billing, BillingErrors, TURKEY } from './billing';

const input = cn(
    'w-full h-12 px-4 bg-white text-[15px] text-[#111827] placeholder:text-[#6B7280]',
    'outline-none focus:ring-2 focus:ring-[#1B7A43]/70 transition-shadow',
);

const Field: React.FC<{ id: string; label: string; error?: string; hint?: string; className?: string; children: React.ReactNode }> = ({ id, label, error, hint, className, children }) => (
    <div className={className}>
        <label htmlFor={id} className="block mb-1.5 text-[14px] font-bold text-[#111827]">{label}</label>
        {children}
        {error
            ? <p id={`${id}-not`} className="mt-1.5 text-[13.5px] font-semibold text-[#B42318]">{error}</p>
            : hint ? <p id={`${id}-not`} className="mt-1.5 text-[13.5px] text-[#4B5563]">{hint}</p> : null}
    </div>
);

/**
 * Fatura bilgisi alanları. Gri bir alanın içinde kullanılır; kutular beyazdır.
 */
const BillingForm: React.FC<{ value: Billing; onChange: (b: Billing) => void; errors: BillingErrors; idPrefix?: string }> = ({ value, onChange, errors, idPrefix = 'fatura' }) => {
    const set = (changes: Partial<Billing>) => onChange({ ...value, ...changes });
    const company = value.type === 'company';
    const local = value.country === TURKEY;
    const id = (k: string) => `${idPrefix}-${k}`;
    const props = (k: keyof Billing) => ({
        id: id(k), value: value[k], 'aria-invalid': Boolean(errors[k]), 'aria-describedby': `${id(k)}-not`,
        className: cn(input, errors[k] && 'bg-[#FFE4DD]'),
    });

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-4">
            <div className="sm:col-span-2 grid grid-cols-2 gap-1.5 max-w-[360px]" role="radiogroup" aria-label="Fatura kime kesilsin?">
                {([['person', 'Bireysel'], ['company', 'Şirket']] as const).map(([k, label]) => (
                    <button
                        key={k} type="button" role="radio" aria-checked={value.type === k}
                        onClick={() => set({ type: k, tax_no: '', tax_office: '' })}
                        className={cn(
                            'h-12 text-[15px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7A43]/70',
                            value.type === k ? 'bg-[#B2F0C8] text-[#0A2A1A]' : 'bg-white text-[#374151] hover:bg-[#EEFBF3]',
                        )}
                    >
                        {label}
                    </button>
                ))}
            </div>

            {company && (
                <Field id={id('title')} label="Şirketin unvanı" error={errors.title} className="sm:col-span-2">
                    <input {...props('title')} onChange={e => set({ title: e.target.value })} maxLength={200} autoComplete="organization" placeholder="Örnek Yazılım Ltd. Şti." />
                </Field>
            )}

            <Field id={id('name')} label={company ? 'İlgili kişi' : 'Ad soyad'} error={errors.name}>
                <input {...props('name')} onChange={e => set({ name: e.target.value })} maxLength={120} autoComplete="name" />
            </Field>
            <Field
                id={id('tax_no')} error={errors.tax_no}
                label={company ? 'Vergi numarası' : 'T.C. kimlik no'}
                hint={company ? (local ? 'Şahıs işletmesinde T.C. kimlik no.' : undefined) : 'İstersen boş bırak.'}
            >
                <input
                    {...props('tax_no')} inputMode={local ? 'numeric' : 'text'} autoComplete="off"
                    onChange={e => set({ tax_no: local ? e.target.value.replace(/\D/g, '').slice(0, 11) : e.target.value.slice(0, 30) })}
                />
            </Field>
            {company && local && (
                <Field id={id('tax_office')} label="Vergi dairesi" error={errors.tax_office} className="sm:col-span-2">
                    <input {...props('tax_office')} onChange={e => set({ tax_office: e.target.value })} maxLength={80} placeholder="Kadıköy" />
                </Field>
            )}

            <Field id={id('country')} label="Ülke" error={errors.country} className="sm:col-span-2">
                <select {...props('country')} onChange={e => set({ country: e.target.value, city: '', district: '' })} autoComplete="country-name">
                    {countries.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
            </Field>
            <Field id={id('city')} label={local ? 'İl' : 'Şehir'} error={errors.city}>
                {local ? (
                    <select {...props('city')} onChange={e => set({ city: e.target.value })} autoComplete="address-level1">
                        <option value="">İl seç</option>
                        {PROVINCES.map(p => <option key={p} value={p}>{p}</option>)}
                    </select>
                ) : (
                    <input {...props('city')} onChange={e => set({ city: e.target.value })} maxLength={60} autoComplete="address-level1" />
                )}
            </Field>
            <Field id={id('district')} label={local ? 'İlçe' : 'Bölge'} error={errors.district} hint={local ? undefined : 'İstersen boş bırak.'}>
                <input {...props('district')} onChange={e => set({ district: e.target.value })} maxLength={60} autoComplete="address-level2" />
            </Field>
            <Field id={id('address')} label="Açık adres" error={errors.address} className="sm:col-span-2">
                <textarea
                    {...props('address')} rows={2} maxLength={300} autoComplete="street-address" placeholder="Mahalle, sokak, kapı no"
                    onChange={e => set({ address: e.target.value })}
                    className={cn(input, 'h-auto py-3 resize-y leading-relaxed', errors.address && 'bg-[#FFE4DD]')}
                />
            </Field>
        </div>
    );
};

export default BillingForm;
