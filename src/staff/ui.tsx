import React, { useEffect, useState } from 'react';
import { API_BASE_URL, getCourseImageUrl } from '@/lib/api';
import { cn } from '@/lib/utils';
import { dateTime } from './panel';

/*
 * Panelin ortak parçaları.
 *
 * Görünüm kuralı: çizgi yok, köşeler kare. Bölümler zemin tonuyla ayrılır:
 * gri sayfa, beyaz blok, beyaz bloğun içinde açık gri alan. Renk bir anlam
 * taşır: yeşil iyi, sarı bekliyor, kırmızı sorun, mavi bilgi.
 */

// ── Renkler ─────────────────────────────────────────────────────────────────

export const TONE: Record<string, { chip: string; solid: string; text: string }> = {
    ok: { chip: 'bg-[#CFF3DC] text-[#0E4A2A]', solid: '#22A95A', text: 'text-[#16613A]' },
    warn: { chip: 'bg-[#FFE6AE] text-[#5E3B00]', solid: '#E8A317', text: 'text-[#8A5600]' },
    danger: { chip: 'bg-[#FFD9D1] text-[#84190B]', solid: '#D9432F', text: 'text-[#A32413]' },
    info: { chip: 'bg-[#D9E7FF] text-[#173A75]', solid: '#4C7DE0', text: 'text-[#1E4E9E]' },
    violet: { chip: 'bg-[#E8DFFF] text-[#43288F]', solid: '#7C5CD6', text: 'text-[#553399]' },
    dark: { chip: 'bg-[#2B2F33] text-white', solid: '#2B2F33', text: 'text-[#2B2F33]' },
    neutral: { chip: 'bg-[#E4E7EB] text-[#374151]', solid: '#9AA3AF', text: 'text-[#4B5563]' },
};

const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7A43]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white';

// ── Sayfa ───────────────────────────────────────────────────────────────────

/** Sayfanın üst bandı: adı, ne işe yaradığı ve varsa düğmeleri. */
export const PageHead: React.FC<{ title: string; desc?: React.ReactNode; actions?: React.ReactNode; children?: React.ReactNode }> = ({ title, desc, actions, children }) => (
    <header className="bg-[#B2F0C8] text-[#0A2A1A] px-4 sm:px-8 lg:px-10 pt-9 pb-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
            <div className="min-w-0">
                <h1 className="text-[32px] sm:text-[40px] leading-[1.05] font-extrabold tracking-[-0.03em] text-balance">{title}</h1>
                {desc && <p className="mt-3 text-[16px] leading-relaxed font-medium text-[#134D30] max-w-[72ch]">{desc}</p>}
            </div>
            {actions && <div className="flex flex-wrap gap-2 shrink-0">{actions}</div>}
        </div>
        {children && <div className="mt-6">{children}</div>}
    </header>
);

/** Sayfanın içeriği: bandın altındaki gri alan. */
export const Body: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className }) => (
    <div className={cn('px-4 sm:px-8 lg:px-10 py-6 space-y-4', className)}>{children}</div>
);

/** Başlıklı beyaz blok. */
export const Block: React.FC<{
    title?: React.ReactNode; hint?: React.ReactNode; actions?: React.ReactNode; children?: React.ReactNode; className?: string; flush?: boolean;
}> = ({ title, hint, actions, children, className, flush }) => (
    <section className={cn('bg-white', className)}>
        {(title || actions) && (
            <div className={cn('flex flex-col sm:flex-row sm:items-start justify-between gap-3 px-5 sm:px-6 pt-6', children ? 'pb-4' : 'pb-6')}>
                <div className="min-w-0">
                    {title && <h2 className="text-[19px] font-extrabold tracking-[-0.015em] text-[#0A2A1A]">{title}</h2>}
                    {hint && <p className="mt-1 text-[14px] leading-relaxed text-[#5B6570] max-w-[70ch]">{hint}</p>}
                </div>
                {actions && <div className="flex flex-wrap gap-2 shrink-0">{actions}</div>}
            </div>
        )}
        {children && <div className={flush ? '' : cn('px-5 sm:px-6 pb-6', !title && !actions && 'pt-6')}>{children}</div>}
    </section>
);

/** Eski ekranların kullandığı sade blok. */
export const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
    <div className={cn('bg-white', className || 'p-5')}>{children}</div>
);

// ── Durumlar ────────────────────────────────────────────────────────────────

export const Empty: React.FC<{ text: string; sub?: string; action?: React.ReactNode }> = ({ text, sub, action }) => (
    <div className="bg-white px-6 py-14 text-center">
        <p className="text-[17px] font-extrabold text-[#0A2A1A]">{text}</p>
        {sub && <p className="mt-1.5 text-[14.5px] text-[#5B6570] max-w-[56ch] mx-auto">{sub}</p>}
        {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
);

/** İlk yükleme: gelecek satırların yeri. */
export const Loading: React.FC<{ rows?: number }> = ({ rows = 4 }) => (
    <div className="space-y-[3px]" role="status" aria-label="Yükleniyor">
        {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="bg-white px-5 sm:px-6 py-5 flex items-center gap-5 motion-safe:animate-pulse">
                <div className="w-14 h-14 bg-[#EDEFF1] shrink-0" />
                <div className="flex-1 space-y-2.5">
                    <div className="h-4 bg-[#EDEFF1]" style={{ width: `${55 - i * 7}%` }} />
                    <div className="h-3 bg-[#F3F4F6]" style={{ width: `${36 - i * 4}%` }} />
                </div>
            </div>
        ))}
    </div>
);

export const ErrorBox: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
    <div className="bg-[#FFE9E4] px-5 py-4 flex flex-wrap items-center justify-between gap-3" role="alert">
        <p className="text-[14.5px] font-semibold text-[#84190B] max-w-[75ch]">{message}</p>
        {onRetry && <Button onClick={onRetry}>Tekrar dene</Button>}
    </div>
);

/** Dikkat çeken bilgi kutusu. */
export const Notice: React.FC<{ tone?: 'warn' | 'info' | 'danger' | 'ok'; title: React.ReactNode; children?: React.ReactNode; action?: React.ReactNode }> = ({ tone = 'warn', title, children, action }) => {
    const bg = { warn: 'bg-[#FFF1CC]', info: 'bg-[#E6EFFF]', danger: 'bg-[#FFE9E4]', ok: 'bg-[#E1F8EA]' }[tone];
    return (
        <div className={cn(bg, 'px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3')}>
            <div className="min-w-0">
                <p className="text-[15px] font-extrabold text-[#1F2937]">{title}</p>
                {children && <div className="mt-1 text-[14px] leading-relaxed text-[#374151]">{children}</div>}
            </div>
            {action && <div className="shrink-0">{action}</div>}
        </div>
    );
};

export const Tag: React.FC<{ tone?: string; children: React.ReactNode; title?: string }> = ({ tone = 'neutral', children, title }) => (
    <span title={title} className={cn('inline-flex items-center px-2 py-[3px] text-[12.5px] leading-none font-bold whitespace-nowrap', (TONE[tone] || TONE.neutral).chip)}>
        {children}
    </span>
);

// ── Düğmeler ────────────────────────────────────────────────────────────────

const BUTTON = {
    primary: 'bg-[#1B7A43] text-white hover:bg-[#16613A]',
    dark: 'bg-[#0A2A1A] text-[#B2F0C8] hover:bg-[#123F28]',
    ghost: 'bg-[#E7EAED] text-[#111827] hover:bg-[#D9DDE2]',
    danger: 'bg-[#FFE0D9] text-[#84190B] hover:bg-[#FFCFC4]',
    dangerSolid: 'bg-[#B42318] text-white hover:bg-[#8F1B12]',
    mint: 'bg-[#B2F0C8] text-[#0A2A1A] hover:bg-[#9AE8B6]',
    white: 'bg-white text-[#0A2A1A] hover:bg-[#EAF6EF]',
};

const buttonBase = cn(
    'inline-flex items-center justify-center font-bold whitespace-nowrap select-none',
    'transition-[background-color,transform] duration-150 active:scale-[0.98]',
    'disabled:opacity-45 disabled:pointer-events-none', focus,
);

type ButtonVariant = keyof typeof BUTTON;

export const Button: React.FC<{
    onClick?: (e: React.MouseEvent) => void; variant?: ButtonVariant; disabled?: boolean; children: React.ReactNode;
    type?: 'button' | 'submit'; size?: 'sm' | 'md'; title?: string; className?: string;
}> = ({ onClick, variant = 'ghost', disabled, children, type = 'button', size = 'md', title, className }) => (
    <button
        type={type} onClick={onClick} disabled={disabled} title={title}
        className={cn(buttonBase, size === 'sm' ? 'h-9 px-3 text-[13px]' : 'h-10 px-4 text-[14px]', BUTTON[variant], className)}
    >
        {children}
    </button>
);

export const LinkButton: React.FC<{ href: string; variant?: ButtonVariant; children: React.ReactNode; external?: boolean; size?: 'sm' | 'md' }> = ({ href, variant = 'ghost', children, external, size = 'md' }) => (
    <a
        href={href}
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        className={cn(buttonBase, size === 'sm' ? 'h-9 px-3 text-[13px]' : 'h-10 px-4 text-[14px]', BUTTON[variant])}
    >
        {children}
    </a>
);

/** Yazının içindeki bağlantı. */
export const TextLink: React.FC<{ to: string; children: React.ReactNode; className?: string }> = ({ to, children, className }) => (
    <a href={`#/${to}`} className={cn('font-bold text-[#16613A] hover:underline underline-offset-4', focus, className)}>{children}</a>
);

// ── Form ────────────────────────────────────────────────────────────────────

/** Beyaz blok içindeki alanlar gri, gri zemindekiler beyaz görünür. */
export const inputClass = cn(
    'w-full h-11 px-3.5 bg-[#F1F3F5] text-[15px] text-[#111827] placeholder:text-[#6B7280]',
    'focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1B7A43]/60 transition-colors',
);
export const textareaClass = cn(
    'w-full p-3.5 bg-[#F1F3F5] text-[15px] leading-relaxed text-[#111827] placeholder:text-[#6B7280] resize-y',
    'focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1B7A43]/60 transition-colors',
);

export const Field: React.FC<{ label: string; hint?: string; children: React.ReactNode }> = ({ label, hint, children }) => (
    <label className="block">
        <span className="block text-[14px] font-bold text-[#111827] mb-1.5">{label}</span>
        {children}
        {hint && <span className="block mt-1.5 text-[13px] text-[#5B6570]">{hint}</span>}
    </label>
);

export const SearchBox: React.FC<{ value: string; onChange: (v: string) => void; placeholder: string; className?: string }> = ({ value, onChange, placeholder, className }) => (
    <input
        type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}
        className={cn('h-11 w-full px-4 bg-white text-[15px] text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#1B7A43]/60', className)}
    />
);

export const Picker: React.FC<{ value: string; onChange: (v: string) => void; options: Array<{ value: string; label: string }>; label: string }> = ({ value, onChange, options, label }) => (
    <select
        value={value} onChange={e => onChange(e.target.value)} aria-label={label}
        className="h-11 px-3.5 bg-white text-[14.5px] font-semibold text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1B7A43]/60"
    >
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
);

// ── Sekmeler ────────────────────────────────────────────────────────────────

export const Tabs: React.FC<{
    value: string; onChange: (v: string) => void; options: Array<{ value: string; label: string; count?: number }>;
}> = ({ value, onChange, options }) => (
    <div className="flex gap-1 overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0" role="tablist">
        {options.map(o => (
            <button
                key={o.value} type="button" role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
                className={cn(
                    'shrink-0 h-11 px-4 text-[15px] font-bold transition-colors', focus,
                    value === o.value ? 'bg-[#0A2A1A] text-[#B2F0C8]' : 'bg-white text-[#374151] hover:bg-[#E1F8EA]',
                )}
            >
                {o.label}
                {o.count != null && <span className={cn('ml-2 tabular-nums', value === o.value ? 'text-white' : 'text-[#6B7280]')}>{o.count}</span>}
            </button>
        ))}
    </div>
);

/** Kutu rengi: sarı bekleyen, kırmızı sorunlu, kalanı beyaz. */
const TILE: Record<string, string> = {
    warn: 'bg-[#FFE6AE] text-[#5E3B00] hover:bg-[#FFDD92]',
    danger: 'bg-[#FFD9D1] text-[#84190B] hover:bg-[#FFCABF]',
    ok: 'bg-white text-[#16613A] hover:bg-[#F1FAF5]',
    info: 'bg-white text-[#1E4E9E] hover:bg-[#F1FAF5]',
};
/** Kutular satırlara eşit dağılsın. */
const TILE_COLS: Record<number, string> = {
    5: 'sm:grid-cols-3 lg:grid-cols-5', 6: 'sm:grid-cols-3 xl:grid-cols-6', 7: 'sm:grid-cols-4 xl:grid-cols-7', 8: 'sm:grid-cols-4 2xl:grid-cols-8',
};

/** Büyük sayılı süzgeç kutuları: kaç tane olduğunu gösterir, tıklayınca süzer. */
export const CountTiles: React.FC<{
    value: string; onChange: (v: string) => void; options: Array<{ value: string; label: string; count: number; tone?: string }>;
}> = ({ value, onChange, options }) => (
    <div className={cn('grid grid-cols-2 gap-1.5', TILE_COLS[options.length] || 'sm:grid-cols-4')} role="tablist">
        {options.map((o, i) => {
            const active = value === o.value;
            return (
                <button
                    key={o.value} type="button" role="tab" aria-selected={active} onClick={() => onChange(o.value)}
                    className={cn(
                        'px-4 py-4 text-left transition-colors', focus,
                        i === 0 && options.length % 2 === 1 && 'col-span-2 sm:col-span-1',
                        active ? 'bg-[#0A2A1A] text-white' : o.count > 0 || !o.tone ? TILE[o.tone || ''] || 'bg-white text-[#0A2A1A] hover:bg-[#F1FAF5]' : 'bg-white/60 text-[#4B5563] hover:bg-white',
                    )}
                >
                    <span className={cn('block text-[30px] leading-none font-extrabold tracking-[-0.03em]', active && 'text-[#B2F0C8]')}>{o.count.toLocaleString('tr-TR')}</span>
                    <span className={cn('block mt-1.5 text-[14px] font-bold', !active && (o.tone === 'ok' || o.tone === 'info') && 'text-[#0A2A1A]')}>{o.label}</span>
                </button>
            );
        })}
    </div>
);

// ── Sayılar ─────────────────────────────────────────────────────────────────

/** Yan yana büyük sayılar; kutusuz. */
export const Figures: React.FC<{ items: Array<{ label: string; value: React.ReactNode; sub?: React.ReactNode } | null | false | undefined>; className?: string }> = ({ items, className }) => (
    <dl className={cn('grid grid-cols-2 sm:grid-cols-3 lg:flex lg:flex-wrap gap-x-6 sm:gap-x-12 gap-y-6', className)}>
        {items.filter(Boolean).map((f: any) => (
            <div key={f.label} className="min-w-0 flex flex-col-reverse justify-end">
                <dt className="mt-1.5 text-[14px] font-semibold opacity-80">{f.label}{f.sub && <span className="block font-medium opacity-80">{f.sub}</span>}</dt>
                <dd className="text-[23px] sm:text-[30px] leading-none font-extrabold tracking-[-0.03em] whitespace-nowrap">{f.value}</dd>
            </div>
        ))}
    </dl>
);

/** Yüzde çubuğu. */
export const Meter: React.FC<{ value: number; label?: string; tone?: string; className?: string; showText?: boolean }> = ({ value, label, tone, className, showText = true }) => {
    const v = Math.max(0, Math.min(100, Math.round(value)));
    return (
        <div className={cn('flex items-center gap-2.5', className)} role="meter" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label || `%${v}`}>
            <div className="flex-1 min-w-[48px] h-2 bg-[#DDE6E1] rounded-full overflow-hidden">
                <div className="h-full rounded-full" style={{ width: `${v}%`, background: TONE[tone || (v >= 100 ? 'ok' : 'ok')].solid }} />
            </div>
            {showText && <span className="w-10 text-right text-[13.5px] font-bold tabular-nums text-[#111827]">%{v}</span>}
        </div>
    );
};

// ── Görseller ───────────────────────────────────────────────────────────────

const HUES = ['#CFF3DC', '#D9E7FF', '#FFE6AE', '#E8DFFF', '#FFD9D1', '#CFEDEE'];

export const Avatar: React.FC<{ id?: number; name?: string | null; image?: string | null; size?: number }> = ({ id = 0, name, image, size = 44 }) => {
    const [broken, setBroken] = useState(false);
    const initials = String(name || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toLocaleUpperCase('tr-TR');
    return (
        <span
            className="shrink-0 rounded-full overflow-hidden inline-flex items-center justify-center font-extrabold text-[#0A2A1A]"
            style={{ width: size, height: size, fontSize: size * 0.36, background: HUES[Math.abs(id) % HUES.length] }}
            aria-hidden
        >
            {image && !broken
                ? <img src={`${API_BASE_URL}/media/profile-image/${id}`} alt="" className="w-full h-full object-cover" loading="lazy" onError={() => setBroken(true)} />
                : initials}
        </span>
    );
};

export const Cover: React.FC<{ id?: number; title?: string; image?: string | null; className?: string }> = ({ id = 0, title, image, className }) => {
    const [broken, setBroken] = useState(false);
    return (
        <span className={cn('relative shrink-0 block overflow-hidden', className || 'w-[132px] h-[74px]')} style={{ background: HUES[Math.abs(id) % HUES.length] }} aria-hidden>
            {image && !broken
                ? <img src={getCourseImageUrl(id, image)} alt="" className="w-full h-full object-cover" loading="lazy" onError={() => setBroken(true)} />
                : <span className="absolute inset-0 p-2.5 flex items-end text-[12px] leading-tight font-extrabold text-[#0A2A1A]/75">{String(title || '').slice(0, 42)}</span>}
        </span>
    );
};

/** Kişi: fotoğraf, ad ve altında küçük yazı. */
export const Person: React.FC<{ id: number; name: string; image?: string | null; sub?: React.ReactNode; size?: number; link?: boolean }> = ({ id, name, image, sub, size = 44, link = true }) => {
    const inner = (
        <>
            <Avatar id={id} name={name} image={image} size={size} />
            <span className="min-w-0">
                <span className="block text-[15px] font-bold text-[#111827] truncate group-hover/p:underline underline-offset-4">{name}</span>
                {sub && <span className="block text-[13.5px] text-[#5B6570] truncate">{sub}</span>}
            </span>
        </>
    );
    return link
        ? <a href={`#/kisiler/${id}`} className={cn('group/p flex items-center gap-3 min-w-0', focus)}>{inner}</a>
        : <span className="flex items-center gap-3 min-w-0">{inner}</span>;
};

// ── Listeler ────────────────────────────────────────────────────────────────

/** Satırlar çizgiyle değil, aralarındaki ince gri boşlukla ayrılır. */
export const Rows: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className }) => (
    <div className={cn('space-y-[3px]', className)}>{children}</div>
);

export const Pager: React.FC<{ page: number; total: number; limit: number; onPage: (p: number) => void }> = ({ page, total, limit, onPage }) => {
    const pages = Math.max(1, Math.ceil(total / limit));
    if (pages <= 1) return null;
    return (
        <div className="flex items-center gap-3 pt-2">
            <Button disabled={page <= 1} onClick={() => onPage(page - 1)}>Önceki</Button>
            <span className="text-[14.5px] font-bold tabular-nums">{page} / {pages}</span>
            <Button disabled={page >= pages} onClick={() => onPage(page + 1)}>Sonraki</Button>
            <span className="text-[14px] text-[#5B6570]">{total.toLocaleString('tr-TR')} kayıt</span>
        </div>
    );
};

// ── Onay kutuları ───────────────────────────────────────────────────────────

/**
 * Gerekçe isteyen onay kutusu. Satırın altında açılır, moderatör bağlamı
 * kaybetmez. Hazır gerekçeler tıklanınca yazıya eklenir.
 */
export const ReasonBox: React.FC<{
    title: string; confirmLabel: string; minLength?: number; danger?: boolean; suggestions?: string[]; note?: string;
    onCancel: () => void; onConfirm: (note: string) => Promise<void> | void;
}> = ({ title, confirmLabel, minLength = 10, danger, suggestions = [], note: hint, onCancel, onConfirm }) => {
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const missing = Math.max(0, minLength - note.trim().length);

    const run = async () => {
        setBusy(true);
        setError(null);
        try { await onConfirm(note.trim()); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };

    return (
        <div className={cn('mt-3 p-5', danger ? 'bg-[#FFF0EC]' : 'bg-[#EAF6EF]')}>
            <p className="text-[16px] font-extrabold text-[#111827]">{title}</p>
            {hint && <p className="mt-1 text-[14px] leading-relaxed text-[#374151] max-w-[70ch]">{hint}</p>}
            {suggestions.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                    {suggestions.map(s => (
                        <button
                            key={s} type="button"
                            onClick={() => setNote(n => n.includes(s) ? n : [n.trim(), s].filter(Boolean).join(' '))}
                            className={cn('px-3 py-1.5 bg-white text-[13.5px] font-semibold text-[#374151] hover:bg-[#F1F3F5]', focus)}
                        >
                            {s}
                        </button>
                    ))}
                </div>
            )}
            <textarea
                rows={3} value={note} onChange={e => setNote(e.target.value)} autoFocus
                placeholder={minLength > 0 ? 'Sebebi yaz' : 'İstersen not yaz'}
                className={cn(textareaClass, 'mt-3 bg-white')}
            />
            {error && <p className="mt-2 text-[14px] font-semibold text-[#A32413]">{error}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button variant={danger ? 'dangerSolid' : 'primary'} disabled={missing > 0 || busy} onClick={run}>{busy ? 'Gönderiliyor' : confirmLabel}</Button>
                <Button onClick={onCancel} disabled={busy}>Vazgeç</Button>
                {missing > 0 && note.length > 0 && <span className="text-[13.5px] text-[#5B6570]">{missing} karakter daha</span>}
            </div>
        </div>
    );
};

const CHECK_LABELS: Record<string, string> = {
    students: 'öğrenci kaydı', lessons: 'ders', reviews: 'değerlendirme', certificates: 'sertifika',
    courses: 'kurs', books: 'kitap', enrollments: 'kurs kaydı',
};

/**
 * Kalıcı silme kutusu.
 *
 * Önce sunucudan özeti ister: engel varsa silme düğmesi hiç çıkmaz. Engel
 * yoksa gerekçe ve "SİL" yazılması gerekir; yanlışlıkla basmaya karşı.
 */
export const DeleteBox: React.FC<{
    title: string;
    warning: string;
    confirmLabel: string;
    /** Silinenlerden ayrı: hesap silinince kalanlar listede gösterilmez */
    hide?: string[];
    loadCheck: () => Promise<{ info: Record<string, number>; blockers: string[] }>;
    onCancel: () => void;
    onConfirm: (note: string) => Promise<void>;
}> = ({ title, warning, confirmLabel, hide = [], loadCheck, onCancel, onConfirm }) => {
    const [check, setCheck] = useState<{ info: Record<string, number>; blockers: string[] } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState('');
    const [word, setWord] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let live = true;
        loadCheck().then(c => { if (live) setCheck(c); }).catch(e => { if (live) setError(e.message); });
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const typed = ['SIL', 'SİL'].includes(word.trim().toLocaleUpperCase('tr-TR'));
    const ready = note.trim().length >= 10 && typed && !busy;
    const losses = check ? Object.entries(check.info).filter(([k, n]) => n > 0 && !hide.includes(k)) : [];

    const run = async () => {
        setBusy(true);
        setError(null);
        try {
            await onConfirm(note.trim());
        } catch (e: any) {
            setError(e.message);
            setBusy(false);
        }
    };

    return (
        <div className="mt-3 bg-[#FFF0EC] p-5">
            <p className="text-[16px] font-extrabold text-[#84190B]">{title}</p>
            {error && <p className="mt-2 text-[14px] font-semibold text-[#A32413]">{error}</p>}
            {!check && !error && <p className="mt-2 text-[14px] text-[#5B6570]">Silinebilir mi diye bakılıyor</p>}

            {check && check.blockers.length > 0 && (
                <>
                    <p className="mt-2 text-[14.5px] font-bold text-[#1F2937]">Şu an silinemez:</p>
                    <ul className="mt-1 space-y-1">
                        {check.blockers.map((b, i) => <li key={i} className="text-[14.5px] text-[#374151]">{b}</li>)}
                    </ul>
                    <div className="mt-4"><Button onClick={onCancel}>Tamam</Button></div>
                </>
            )}

            {check && check.blockers.length === 0 && (
                <>
                    <p className="mt-1.5 text-[14.5px] leading-relaxed text-[#374151] max-w-[70ch]">{warning}</p>
                    {losses.length > 0 && (
                        <p className="mt-2 text-[14.5px] font-bold text-[#1F2937]">
                            {`Silinecekler: ${losses.map(([k, n]) => `${n} ${CHECK_LABELS[k] || k}`).join(', ')}`}
                        </p>
                    )}
                    <textarea
                        rows={2} value={note} onChange={e => setNote(e.target.value)}
                        placeholder="Sebebi yaz (en az 10 karakter)"
                        className={cn(textareaClass, 'mt-3 bg-white')}
                    />
                    <input
                        value={word} onChange={e => setWord(e.target.value)}
                        placeholder="Onaylamak için SİL yaz" aria-label="Onaylamak için SİL yaz"
                        className={cn(inputClass, 'mt-2 bg-white max-w-[260px]')}
                    />
                    <div className="mt-3 flex gap-2">
                        <Button variant="dangerSolid" disabled={!ready} onClick={run}>{busy ? 'Siliniyor' : confirmLabel}</Button>
                        <Button onClick={onCancel} disabled={busy}>Vazgeç</Button>
                    </div>
                </>
            )}
            {!check && error && <div className="mt-3"><Button onClick={onCancel}>Kapat</Button></div>}
        </div>
    );
};

export const formatDate = dateTime;
