/**
 * Moderasyon paneli istemcisi.
 *
 * Panelin API yolu gizli bir ön ekin arkasında ve derleme sırasında
 * VITE_ADMIN_PATH ile geliyor. Ön ek tanımsızsa panel hiç yüklenmez —
 * ana uygulamanın paketine tahmin edilebilir bir yol gömmek, gizli yol
 * katmanını anlamsızlaştırırdı.
 */

const API_ROOT = (import.meta as any).env?.VITE_ADMIN_API_URL
    || (import.meta as any).env?.VITE_API_URL?.replace(/\/api$/, '')
    || 'https://api.edurce.com';

const PREFIX = String((import.meta as any).env?.VITE_ADMIN_PATH || '').replace(/^\/+|\/+$/g, '');

export const isStaffPanelEnabled = () => PREFIX.length >= 16;

/** Tarayıcı yolundaki panel kökü. */
export const staffBasePath = () => `/${PREFIX}`;

const TOKEN_KEY = 'edurce_staff_token';

export const staffToken = {
    get: () => {
        try { return sessionStorage.getItem(TOKEN_KEY); } catch { return null; }
    },
    set: (value: string) => {
        // sessionStorage bilinçli: sekme kapanınca oturum da düşsün. Panel
        // jetonu localStorage'da günlerce durmamalı.
        try { sessionStorage.setItem(TOKEN_KEY, value); } catch { /* engelliyse yoksay */ }
    },
    clear: () => {
        try { sessionStorage.removeItem(TOKEN_KEY); } catch { /* yoksay */ }
    },
};

export class StaffApiError extends Error {
    status: number;
    code?: string;
    constructor(message: string, status: number, code?: string) {
        super(message);
        this.status = status;
        this.code = code;
    }
}

async function request<T = any>(
    path: string,
    options: { method?: string; body?: unknown; auth?: boolean } = {}
): Promise<T> {
    const { method = 'GET', body, auth = true } = options;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };

    if (auth) {
        const token = staffToken.get();
        if (!token) throw new StaffApiError('Oturum yok', 401, 'STAFF_AUTH_REQUIRED');
        headers.Authorization = `Bearer ${token}`;
    }

    let res: Response;
    try {
        res = await fetch(`${API_ROOT}/${PREFIX}${path}`, {
            method,
            headers,
            body: body === undefined ? undefined : JSON.stringify(body),
        });
    } catch {
        throw new StaffApiError('Sunucuya ulaşılamadı. İnternetini kontrol et; sorun sürerse sunucu kapalı olabilir.', 0, 'NETWORK');
    }

    const text = await res.text();

    // Ağ kapısı, panelin varlığını gizlemek için 404 döndürüyor. Boş gövdeli
    // 404'ü "adres yok" değil, "erişim reddedildi" diye okumak gerekiyor.
    if (res.status === 404 && !text) throw new StaffApiError('Bu ağdan erişim yok', 404, 'NETWORK_BLOCKED');

    let data: any = {};
    let isJson = true;
    try { data = JSON.parse(text || '{}'); } catch { isJson = false; }

    // Panel yeni, sunucudaki dosyalar eski: uç henüz yok
    if (res.status === 404 && !isJson) {
        throw new StaffApiError('Sunucudaki dosyalar eski. Yeni backend dosyalarını yükleyip "pm2 restart backend" yapınca bu sayfa açılır.', 404, 'OLD_BACKEND');
    }

    if (!res.ok) {
        if (res.status === 401) {
            staffToken.clear();
            // Oturum düştü: panel giriş ekranına dönsün
            if (auth) window.dispatchEvent(new Event('panel-oturum-bitti'));
        }
        throw new StaffApiError(data.error || 'İşlem tamamlanamadı', res.status, data.code);
    }
    return data as T;
}

/** Dosya isteği: belge PDF'i ya da liste. Hata olursa sunucunun mesajını verir. */
async function requestFile(path: string): Promise<Blob> {
    const token = staffToken.get();
    if (!token) throw new StaffApiError('Oturum yok', 401, 'STAFF_AUTH_REQUIRED');
    let res: Response;
    try {
        res = await fetch(`${API_ROOT}/${PREFIX}${path}`, { headers: { Authorization: `Bearer ${token}` } });
    } catch {
        throw new StaffApiError('Sunucuya ulaşılamadı.', 0, 'NETWORK');
    }
    if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new StaffApiError(data.error || 'Dosya alınamadı', res.status, data.code);
    }
    return res.blob();
}

/** Boş değerleri atarak sorgu metni üretir. */
const qs = (params: Record<string, string | number | undefined> = {}) =>
    new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)])).toString();

type Params = Record<string, string | number | undefined>;

/** Silmeden önce sunucunun verdiği özet: kaybolacaklar ve engeller. */
/** Depodaki sahipsiz dosya taraması ya da temizliği. */
export interface OrphanReport {
    at: string;
    mode: 'scan' | 'manual' | 'auto';
    failed: string[];
    deleted: number;
    deletedBytes: number;
    buckets: Array<{ bucket: string; scanned: number; orphans: number; expired?: number; bytes: number; suspicious: boolean; deleted: number; deletedBytes: number }>;
}

export interface MediaReport {
    enabled: boolean;
    kinds: Record<string, { done: number; kept: number; failed: number; before: number; after: number }>;
    queued: number;
    running: boolean;
    cache: { enabled: boolean; files?: number; bytes?: number; limit?: number };
    rawKeepDays: number;
}

export interface DeleteCheck {
    info: Record<string, number>;
    blockers: string[];
}

export const staffApi = {
    /** 1. adım — parolayı doğrular, kodun mu QR'ın mı gerektiğini söyler. */
    beginLogin: (email: string, password: string) =>
        request<any>('/auth/login/begin', { method: 'POST', body: { email, password }, auth: false }),

    login: (email: string, password: string, code: string) =>
        request<any>('/auth/login', { method: 'POST', body: { email, password, code }, auth: false }),

    confirmTotp: (email: string, password: string, code: string) =>
        request<any>('/auth/totp/confirm', { method: 'POST', body: { email, password, code }, auth: false }),

    logout: () => request('/auth/logout', { method: 'POST' }),
    me: () => request<any>('/auth/me'),
    // ── Genel bakış ve arama ────────────────────────────────────────────
    overview: () => request<any>('/overview'),
    find: (q: string) => request<any>(`/find?${qs({ q })}`),

    // ── Kurslar ve dersler ──────────────────────────────────────────────
    catalog: (params: Params) => request<any>(`/catalog?${qs(params)}`),
    catalogCourse: (id: number) => request<any>(`/catalog/${id}`),
    courseStudents: (id: number, params: Params) => request<any>(`/catalog/${id}/students?${qs(params)}`),
    courseSales: (id: number, params: Params) => request<any>(`/catalog/${id}/sales?${qs(params)}`),
    courseReviews: (id: number) => request<any>(`/catalog/${id}/reviews`),
    lessonVideo: (id: number) => request<{ title: string; type: 'hls' | 'mp4'; url: string }>(`/lessons/${id}/video`),
    setLessonFree: (id: number, free: boolean) => request(`/lessons/${id}/free`, { method: 'POST', body: { free } }),

    // ── Kişiler, erişim, ilerleme ───────────────────────────────────────
    people: (params: Params) => request<any>(`/people?${qs(params)}`),
    person: (id: number) => request<any>(`/people/${id}`),
    personProgress: (id: number, courseId: number) => request<any>(`/people/${id}/progress/${courseId}`),
    revokeAccess: (enrollment_id: number, note: string) =>
        request('/access/revoke', { method: 'POST', body: { enrollment_id, note } }),
    restoreAccess: (user_id: number, course_id: number, note: string) =>
        request<any>('/access/restore', { method: 'POST', body: { user_id, course_id, note } }),
    setProgress: (user_id: number, lesson_id: number, completed: boolean) =>
        request<{ progress: number }>('/progress', { method: 'POST', body: { user_id, lesson_id, completed } }),

    // ── Satışlar, izleme, video işleme ──────────────────────────────────
    payments: (params: Params) => request<any>(`/payments?${qs(params)}`),
    watching: () => request<any>('/watching'),
    videos: (params: Params) => request<any>(`/videos?${qs(params)}`),
    stopVideo: (jobId: number, note: string) => request(`/videos/${jobId}/stop`, { method: 'POST', body: { note } }),

    // ── Faturalar ───────────────────────────────────────────────────────
    invoices: (params: Params) => request<any>(`/invoices?${qs(params)}`),
    invoice: (id: number) => request<any>(`/invoices/${id}`),
    invoicePdf: (id: number, saleOnly = false) => requestFile(`/invoices/${id}/pdf${saleOnly ? '?belge=satis' : ''}`),
    sampleInvoice: () => requestFile('/invoices/sample'),
    exportInvoices: (params: Params) => requestFile(`/invoices/export?${qs(params)}`),
    issueInvoice: (id: number, body: { number: string; date: string; file?: { name: string; data: string }; mail?: boolean }) =>
        request<{ mailed: boolean; mailError: string | null }>(`/invoices/${id}/official`, { method: 'POST', body }),
    mailInvoice: (id: number) => request(`/invoices/${id}/mail`, { method: 'POST' }),
    cancelInvoice: (id: number, note: string) => request(`/invoices/${id}/cancel`, { method: 'POST', body: { note } }),
    reopenInvoice: (id: number) => request(`/invoices/${id}/reopen`, { method: 'POST' }),
    updateInvoiceBuyer: (id: number, billing: unknown) => request(`/invoices/${id}/buyer`, { method: 'PUT', body: billing }),
    createInvoice: (merchant_oid: string) => request<{ invoice_id: number }>('/invoices/for-order', { method: 'POST', body: { merchant_oid } }),
    invoiceSettings: () => request<any>('/invoice-settings'),
    saveInvoiceSettings: (seller: Record<string, unknown>) => request<any>('/invoice-settings', { method: 'PUT', body: seller }),

    // ── Deneme satışları ────────────────────────────────────────────────
    testSales: () => request<any>('/sales/test-data'),
    deleteTestSales: (removeAccess: boolean, ids?: number[]) =>
        request<{ done: Record<string, number> }>('/sales/test-data/delete', { method: 'POST', body: { confirm: 'SIL', removeAccess, ...(ids ? { ids } : {}) } }),

    // ── Depolama ve trafik ──────────────────────────────────────────────
    storage: () => request<any>('/storage'),
    measureStorage: () => request<{ done: boolean; failed?: string[] }>('/storage/measure', { method: 'POST' }),
    saveStorageRules: (rules: Record<string, unknown>) => request<any>('/storage/rules', { method: 'PUT', body: rules }),
    storageMedia: () => request<MediaReport>('/storage/media'),
    storageOrphans: () => request<{ last: OrphanReport | null; scan: OrphanReport | null }>('/storage/orphans'),
    scanOrphans: () => request<{ done: boolean; report?: OrphanReport }>('/storage/orphans/scan', { method: 'POST' }),
    deleteOrphans: () => request<{ done: boolean; report?: OrphanReport }>('/storage/orphans/delete', { method: 'POST', body: { confirm: 'SIL' } }),

    decideCourse: (id: number, decision: string, note: string) =>
        request(`/courses/${id}/decision`, { method: 'POST', body: { decision, note } }),
    courseDeleteCheck: (id: number) => request<DeleteCheck>(`/courses/${id}/delete-check`),
    deleteCourse: (id: number, note: string) =>
        request(`/courses/${id}/delete`, { method: 'POST', body: { note, confirm: 'SIL' } }),
    lessonTakedown: (id: number, takeDown: boolean, reason: string) =>
        request(`/lessons/${id}/takedown`, { method: 'POST', body: { takeDown, reason } }),

    sanction: (id: number, payload: Record<string, unknown>) =>
        request(`/users/${id}/sanction`, { method: 'POST', body: payload }),
    userDeleteCheck: (id: number) => request<DeleteCheck>(`/users/${id}/delete-check`),
    deleteUser: (id: number, note: string) =>
        request(`/users/${id}/delete`, { method: 'POST', body: { note, confirm: 'SIL' } }),
    liftSanction: (id: number, note: string) =>
        request(`/users/${id}/lift`, { method: 'POST', body: { note } }),

    // Ana sayfa vitrini — yalnızca iki şerit panelden yönetiliyor.
    homeShelves: () => request<any>('/home-shelves'),
    searchShelfCourses: (q: string) =>
        request<any>(`/home-shelves/search?q=${encodeURIComponent(q)}`),
    addToShelf: (slot: string, courseId: number) =>
        request('/home-shelves', { method: 'POST', body: { slot, courseId } }),
    removeFromShelf: (id: number) =>
        request(`/home-shelves/${id}`, { method: 'DELETE' }),
    reorderShelf: (slot: string, ids: number[]) =>
        request('/home-shelves/reorder', { method: 'POST', body: { slot, ids } }),

    // Kurs paketleri
    bundles: () => request<any>('/bundles'),
    createBundle: (body: Record<string, unknown>) =>
        request<any>('/bundles', { method: 'POST', body }),
    updateBundle: (id: number, body: Record<string, unknown>) =>
        request<any>(`/bundles/${id}`, { method: 'PATCH', body }),
    deleteBundle: (id: number) =>
        request(`/bundles/${id}`, { method: 'DELETE' }),

    applications: (status = 'pending') => request<any>(`/applications?status=${status}`),
    decideApplication: (id: number, approve: boolean, note: string) =>
        request(`/applications/${id}/decision`, { method: 'POST', body: { approve, note } }),

    reports: (status = 'open') => request<any>(`/reports?status=${status}`),
    resolveReport: (id: number, action: string, resolution: string) =>
        request(`/reports/${id}/resolve`, { method: 'POST', body: { action, resolution } }),

    appeals: (status = 'open') => request<any>(`/appeals?status=${status}`),
    decideAppeal: (id: number, decision: string, note: string) =>
        request(`/appeals/${id}/decision`, { method: 'POST', body: { decision, note } }),

    dmca: (status = 'received') => request<any>(`/dmca?status=${status}`),
    resolveDmca: (id: number, status: string, note: string) =>
        request(`/dmca/${id}/resolve`, { method: 'POST', body: { status, note } }),

    suspiciousReviews: () => request<any>('/reviews/suspicious'),
    hideReview: (id: number, hide: boolean, note: string) =>
        request(`/reviews/${id}/hide`, { method: 'POST', body: { hide, note } }),

    announcements: () => request<any>('/announcements'),
    sendAnnouncement: (payload: Record<string, unknown>) =>
        request('/announcements', { method: 'POST', body: payload }),

    staffList: () => request<any>('/staff'),
    addStaff: (email: string, role: string, note: string) =>
        request('/staff', { method: 'POST', body: { email, role, note } }),
    disableStaff: (userId: number) =>
        request(`/staff/${userId}/disable`, { method: 'POST' }),

    // ── Kurs düzenleme ──────────────────────────────────────────────────
    editCourse: (id: number, fields: Record<string, unknown>) =>
        request(`/courses/${id}`, { method: 'PATCH', body: fields }),

    // ── Gizli paylaşım ──────────────────────────────────────────────────
    grants: (params: Record<string, string | number> = {}) =>
        request<any>(`/grants?${new URLSearchParams(params as any)}`),
    searchGrantCourses: (q: string) =>
        request<any>(`/grants/courses?q=${encodeURIComponent(q)}`),
    searchGrantUsers: (q: string) =>
        request<any>(`/grants/users?q=${encodeURIComponent(q)}`),
    createGrant: (course_id: number, user_id: number, note: string) =>
        request('/grants', { method: 'POST', body: { course_id, user_id, note } }),
    revokeGrant: (enrollmentId: number) =>
        request(`/grants/${enrollmentId}`, { method: 'DELETE' }),

    // ── Mesajlar ────────────────────────────────────────────────────────
    messages: (params: Record<string, string | number> = {}) =>
        request<any>(`/messages?${new URLSearchParams(params as any)}`),
    messageThread: (a: number, b: number) =>
        request<any>(`/messages/thread?a=${a}&b=${b}`),

    // ── Düşük puanlı değerlendirmeler ───────────────────────────────────
    lowReviews: (params: Record<string, string | number> = {}) =>
        request<any>(`/reviews/low?${new URLSearchParams(params as any)}`),

    audit: (params: Record<string, string | number> = {}) =>
        request<any>(`/audit?${new URLSearchParams(params as any)}`),
};

export const PERMISSIONS = {
    CONTENT_REVIEW: 'content.review',
    CONTENT_TAKEDOWN: 'content.takedown',
    CONTENT_DELETE: 'content.delete',
    CATEGORY_MANAGE: 'category.manage',
    USER_VIEW: 'user.view',
    USER_SANCTION: 'user.sanction',
    USER_DELETE: 'user.delete',
    INSTRUCTOR_VERIFY: 'instructor.verify',
    REPORT_HANDLE: 'report.handle',
    APPEAL_HANDLE: 'appeal.handle',
    DMCA_HANDLE: 'dmca.handle',
    ANNOUNCE_SEND: 'announce.send',
    FINANCE_VIEW: 'finance.view',
    FINANCE_ACT: 'finance.act',
    ACCESS_MANAGE: 'access.manage',
    SALES_PURGE: 'sales.purge',
    SETTINGS_MANAGE: 'settings.manage',
    SYSTEM_VIEW: 'system.view',
    STAFF_MANAGE: 'staff.manage',
    AUDIT_VIEW: 'audit.view',
} as const;
