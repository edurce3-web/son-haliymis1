import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

/*
 * Panelin ortak altyapısı: adres (hash) yönetimi, veri yükleme ve biçimlendirme.
 *
 * Adres "#/kurslar/12/dersler?q=react" biçiminde. Böylece sayfa yenilenince aynı
 * yerde kalınır, geri tuşu çalışır ve bir sayfanın bağlantısı paylaşılabilir.
 */

export interface StaffUser {
    user_id: number;
    name: string;
    email: string;
    role: string;
    roleLabel: string;
    permissions: string[];
}

// ── Adres ───────────────────────────────────────────────────────────────────

export interface Route { parts: string[]; query: URLSearchParams; path: string }

function readRoute(): Route {
    const raw = window.location.hash.replace(/^#\/?/, '');
    const [path, query = ''] = raw.split('?');
    return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(query), path };
}

export const go = (path: string) => { window.location.hash = '/' + path.replace(/^\/+/, ''); };

/** Adresteki sorguyu, geçmişe yeni kayıt eklemeden değiştirir. */
function replaceQuery(changes: Record<string, string>) {
    const { path, query } = readRoute();
    for (const [k, v] of Object.entries(changes)) v ? query.set(k, v) : query.delete(k);
    const q = query.toString();
    window.history.replaceState(null, '', `#/${path}${q ? '?' + q : ''}`);
    window.dispatchEvent(new Event('panel-adres'));
}

export function useRoute(): Route {
    const [route, setRoute] = useState(readRoute);
    useEffect(() => {
        const read = () => setRoute(readRoute());
        window.addEventListener('hashchange', read);
        window.addEventListener('panel-adres', read);
        return () => {
            window.removeEventListener('hashchange', read);
            window.removeEventListener('panel-adres', read);
        };
    }, []);
    return route;
}

/** Süzgeç değerlerini adreste tutar: yenileyince ve geri gelince kaybolmaz. */
export function useFilters<T extends Record<string, string>>(defaults: T): [T, (changes: Partial<T>) => void] {
    const { query } = useRoute();
    const values = Object.fromEntries(Object.keys(defaults).map(k => [k, query.get(k) ?? defaults[k]])) as T;
    const set = useCallback((changes: Partial<T>) => {
        const out: Record<string, string> = {};
        for (const [k, v] of Object.entries(changes)) out[k] = v === defaults[k] ? '' : String(v ?? '');
        replaceQuery(out);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return [values, set];
}

// ── Ortak bağlam ────────────────────────────────────────────────────────────

export const PanelContext = createContext<{
    staff: StaffUser;
    can: (permission: string) => boolean;
    refreshCounts: () => void;
}>({ staff: null as any, can: () => false, refreshCounts: () => { } });

export const usePanel = () => useContext(PanelContext);

// ── Veri yükleme ────────────────────────────────────────────────────────────

/** Yenilenirken eski veriyi ekranda tutar; sayfa zıplamaz. */
export function useLoad<T = any>(fn: () => Promise<T>, deps: unknown[]) {
    const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
    const [tick, setTick] = useState(0);
    const latest = useRef(fn);
    latest.current = fn;

    useEffect(() => {
        let live = true;
        setState(s => ({ ...s, loading: true, error: null }));
        latest.current()
            .then(data => { if (live) setState({ data, error: null, loading: false }); })
            .catch(e => { if (live) setState(s => ({ ...s, error: e.message, loading: false })); });
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [...deps, tick]);

    const reload = useCallback(() => setTick(x => x + 1), []);
    return { ...state, reload };
}

/** Yazarken her tuşta istek gitmesin. */
export function useDebounced<T>(value: T, ms = 350): T {
    const [v, setV] = useState(value);
    useEffect(() => {
        const t = setTimeout(() => setV(value), ms);
        return () => clearTimeout(t);
    }, [value, ms]);
    return v;
}

// ── Dosya ───────────────────────────────────────────────────────────────────

/** Dosyayı yeni sekmede açar. Sekme tıklama anında açılır ki tarayıcı engellemesin. */
export async function openFile(load: () => Promise<Blob>) {
    const tab = window.open('', '_blank');
    try {
        const url = URL.createObjectURL(await load());
        if (tab) tab.location.href = url;
        else window.location.href = url;
        setTimeout(() => URL.revokeObjectURL(url), 120000);
    } catch (e) {
        tab?.close();
        throw e;
    }
}

/** Dosyayı indirir. */
export async function saveFile(load: () => Promise<Blob>, name: string) {
    const url = URL.createObjectURL(await load());
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// ── Biçimlendirme ───────────────────────────────────────────────────────────

export const money = (v: unknown) => {
    const n = Number(v || 0);
    // Kuruş varsa iki hane yazılır: 2.186,40 ₺
    return `${n.toLocaleString('tr-TR', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })} ₺`;
};

const FIELD: Record<string, string> = { title: 'adı', short_description: 'kısa tanıtımı', description: 'açıklaması', price: 'fiyatı', level: 'seviyesi', language: 'dili' };
const CODE: Record<string, string> = {
    warning: 'uyarı', suspension: 'askıya alma', ban: 'hesap kapatma',
    content_removed: 'içerik kaldırıldı', rejected: 'reddedildi', in_review: 'incelemeye alındı', counter_claimed: 'karşı bildirim geldi',
};

/** İşlem geçmişindeki kısa kodları günlük dile çevirir. */
export const readable = (summary: unknown) => String(summary || '')
    .replace(/düzenlendi: ([\w, ]+)$/, (_, keys: string) => `düzenlendi: ${keys.split(', ').map(k => FIELD[k] || k).join(', ')}`)
    .replace(/ için (warning|suspension|ban) uygulandı$/, (_, k: string) => `: ${CODE[k]}`)
    .replace(/sonuçlandı: (\w+)$/, (_, k: string) => `sonuçlandı: ${CODE[k] || k}`);

/** Kurs dilinin adı. */
export const LANGUAGE: Record<string, string> = { tr: 'Türkçe', en: 'İngilizce', de: 'Almanca', fr: 'Fransızca', ar: 'Arapça', ru: 'Rusça', es: 'İspanyolca' };

export const number = (v: unknown) => Number(v || 0).toLocaleString('tr-TR');

/** 4 dk 10 sn · 3 sa 12 dk */
export const duration = (seconds: unknown) => {
    const s = Math.round(Number(seconds) || 0);
    if (s <= 0) return '0 dk';
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (h > 0) return `${h.toLocaleString('tr-TR')} sa${m ? ` ${m} dk` : ''}`;
    if (m >= 10) return `${m} dk`;
    return m > 0 ? `${m} dk${s % 60 ? ` ${s % 60} sn` : ''}` : `${s} sn`;
};

export const dateTime = (v?: string | null) => v ? new Date(v).toLocaleString('tr-TR', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
}) : '';

export const dateOnly = (v?: string | null) => v ? new Date(v).toLocaleDateString('tr-TR', {
    day: 'numeric', month: 'short', year: 'numeric',
}) : '';

/** 2026-12 -> Aralık 2026 */
export const monthText = (month: string) => {
    const [y, m] = month.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
};

/** az önce · 12 dk önce · dün · 5 gün önce · 3 Ara 2026 */
export const ago = (v?: string | null) => {
    if (!v) return '';
    const min = Math.floor((Date.now() - new Date(v).getTime()) / 60000);
    if (min < 1) return 'az önce';
    if (min < 60) return `${min} dk önce`;
    const h = Math.floor(min / 60);
    if (h < 24) return `${h} saat önce`;
    const d = Math.floor(h / 24);
    if (d === 1) return 'dün';
    return d < 30 ? `${d} gün önce` : dateOnly(v);
};

/** 820 MB · 12,4 GB · 1,2 TB */
export const bytesText = (bytes: unknown) => {
    const n = Number(bytes || 0);
    const [div, unit, digits] = n >= 1024 ** 4 ? [1024 ** 4, 'TB', 2] as const
        : n >= 1024 ** 3 ? [1024 ** 3, 'GB', 1] as const
            : n >= 1024 ** 2 ? [1024 ** 2, 'MB', n >= 100 * 1024 ** 2 ? 0 : 1] as const
                : [1024, 'KB', 0] as const;
    return `${(n / div).toLocaleString('tr-TR', { maximumFractionDigits: digits })} ${unit}`;
};

export const gigabytes = (bytes: unknown) =>
    `${(Number(bytes || 0) / 1024 ** 3).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} GB`;

// ── Sözlükler ───────────────────────────────────────────────────────────────

/** Kurs durumu: kısa ad, açıklama ve renk. */
export const COURSE_STATE: Record<string, { label: string; tone: string; means: string }> = {
    pending: { label: 'Onay bekliyor', tone: 'warn', means: 'Eğitmen gönderdi, senin kararını bekliyor.' },
    live: { label: 'Yayında', tone: 'ok', means: 'Onaylı ve sitede satışta.' },
    paused: { label: 'Onaylı, kapalı', tone: 'info', means: 'Onaylı ama şu an sitede görünmüyor.' },
    rejected: { label: 'Reddedildi', tone: 'danger', means: 'Onaylanmadı. Eğitmen düzeltip yeniden gönderebilir.' },
    taken_down: { label: 'Kaldırıldı', tone: 'dark', means: 'Yayındayken kaldırıldı. Önceden alanlar izlemeye devam eder.' },
    draft: { label: 'Taslak', tone: 'neutral', means: 'Eğitmen hazırlıyor, henüz göndermedi.' },
};

export const LESSON_STATE: Record<string, { label: string; tone: string }> = {
    ready: { label: 'Hazır', tone: 'ok' },
    busy: { label: 'İşleniyor', tone: 'warn' },
    failed: { label: 'Hatalı', tone: 'danger' },
    none: { label: 'Video yok', tone: 'neutral' },
};

/** Öğrenci kursa nasıl girdi? */
export const KIND: Record<string, { label: string; tone: string; means: string }> = {
    paid: { label: 'Satın aldı', tone: 'ok', means: 'PayTR ödemeyi onayladı.' },
    free: { label: 'Ücretsiz', tone: 'info', means: 'Ücretsiz kursa kayıt oldu.' },
    grant: { label: 'Paylaşıldı', tone: 'violet', means: 'Kursu ekip açtı, satış sayılmaz.' },
    unverified: { label: 'Ödeme onaysız', tone: 'warn', means: 'Ödeme ekranından dönmüş ama PayTR onayı gelmemiş. PayTR panelinden kontrol et.' },
    unpaid: { label: 'Ödeme yok', tone: 'danger', means: 'Ücretli kursta ama ödeme kaydı yok.' },
};

export const PAYMENT_STATE: Record<string, { label: string; tone: string; means: string }> = {
    paid: { label: 'Ödendi', tone: 'ok', means: 'PayTR ödemeyi onayladı.' },
    unverified: { label: 'Onaysız', tone: 'warn', means: 'Öğrenci ödeme ekranından döndü ama PayTR onayı gelmedi. PayTR panelinden kontrol et.' },
    waiting: { label: 'Bekliyor', tone: 'info', means: 'Ödeme ekranı açıldı, henüz sonuç yok.' },
    abandoned: { label: 'Yarım kaldı', tone: 'neutral', means: 'Ödeme ekranı açıldı ama bir günden uzun süredir ödenmedi.' },
    failed: { label: 'Başarısız', tone: 'danger', means: 'Banka ya da PayTR ödemeyi reddetti.' },
};

/** Satış belgesinin durumu. Deneme, durumdan önce gelir. */
export const INVOICE_STATE: Record<string, { label: string; tone: string; means: string }> = {
    pending: { label: 'Kesilecek', tone: 'warn', means: 'Satış belgesi alıcıya gitti. Yasal faturası henüz kesilmedi.' },
    overdue: { label: 'Süresi geçti', tone: 'danger', means: 'Satıştan sonra 7 gün geçti, yasal fatura hâlâ kesilmedi.' },
    issued: { label: 'Kesildi', tone: 'ok', means: 'Yasal faturası kesildi ve kayda eklendi.' },
    cancelled: { label: 'İptal', tone: 'neutral', means: 'İptal edilen satışlar.' },
    test: { label: 'Deneme', tone: 'neutral', means: 'PayTR deneme modunda yapılan ödemeler. Fatura kesilmez.' },
};

export const invoiceStateOf = (i: { status: string; is_test?: boolean; overdue?: boolean }) =>
    i.status === 'cancelled' ? 'cancelled' : i.is_test ? 'test' : i.overdue ? 'overdue' : i.status;

export const ACCOUNT: Record<string, { label: string; tone: string }> = {
    active: { label: 'Açık', tone: 'ok' },
    suspended: { label: 'Askıda', tone: 'warn' },
    banned: { label: 'Kapatıldı', tone: 'danger' },
};

export const ROLE_LABEL: Record<string, string> = {
    owner: 'Sahip', admin: 'Yönetici', content_moderator: 'İçerik moderatörü',
    support_moderator: 'Destek moderatörü', finance_moderator: 'Finans moderatörü', read_only: 'Salt okunur',
};
