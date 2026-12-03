import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { staffApi, staffToken, StaffApiError, PERMISSIONS as P, isStaffPanelEnabled } from './staffApi';
import { PanelContext, StaffUser, go, useDebounced, useRoute, COURSE_STATE } from './panel';
import { Avatar, Body, Button, Cover, Empty, ErrorBox, PageHead, Tag } from './ui';
import StaffLogin from './StaffLogin';
import StaffDashboard from './panels/StaffDashboard';
import Courses from './panels/Courses';
import CourseDetail from './panels/CourseDetail';
import People from './panels/People';
import PersonDetail from './panels/PersonDetail';
import Payments from './panels/Payments';
import Watching from './panels/Watching';
import Videos from './panels/Videos';
import Invoices from './panels/Invoices';
import InvoiceDetail from './panels/InvoiceDetail';
import CompanyInfo from './panels/CompanyInfo';
import Storage from './panels/Storage';
import ApplicationQueue from './panels/ApplicationQueue';
import ReportQueue from './panels/ReportQueue';
import AppealQueue from './panels/AppealQueue';
import DmcaQueue from './panels/DmcaQueue';
import ReviewIntegrity from './panels/ReviewIntegrity';
import Announcements from './panels/Announcements';
import StaffTeam from './panels/StaffTeam';
import AuditLog from './panels/AuditLog';
import CourseGrants from './panels/CourseGrants';
import HomeShelves from './panels/HomeShelves';
import Bundles from './panels/Bundles';
import MessageViewer from './panels/MessageViewer';

export type { StaffUser } from './panel';

interface Section {
    key: string;
    label: string;
    group: string;
    /** Sayfanın üstünde yazan, ne işe yaradığını anlatan cümle */
    desc?: string;
    permission?: string;
    badge?: (todo: Record<string, number>) => number;
    /** Kendi üst bandını çizen sayfalar */
    own?: boolean;
    render: (parts: string[]) => React.ReactNode;
}

const SECTIONS: Section[] = [
    { key: '', label: 'Genel bakış', group: '', own: true, render: () => <StaffDashboard /> },

    {
        key: 'kurslar', label: 'Kurslar', group: 'Kurslar', permission: P.CONTENT_REVIEW, own: true,
        badge: t => t.pendingCourses,
        render: parts => Number(parts[0]) ? <CourseDetail key={parts[0]} id={Number(parts[0])} tab={parts[1] || ''} /> : <Courses />,
    },
    {
        key: 'videolar', label: 'Video işleme', group: 'Kurslar', permission: P.CONTENT_REVIEW, own: true,
        badge: t => t.failedVideos, render: () => <Videos />,
    },
    {
        key: 'degerlendirmeler', label: 'Değerlendirmeler', group: 'Kurslar', permission: P.REPORT_HANDLE,
        desc: 'Düşük puanlı ve şüpheli yorumlar. Gizlediğin yorum sitede görünmez ve kurs puanına katılmaz.',
        badge: t => t.lowReviews, render: () => <ReviewIntegrity />,
    },
    {
        key: 'vitrin', label: 'Ana sayfa vitrini', group: 'Kurslar', permission: P.CONTENT_REVIEW,
        desc: 'Ana sayfadaki üç şeridin kurslarını buradan seçersin. Boş bıraktığın şerit kaybolmaz, kendiliğinden dolar.',
        render: () => <HomeShelves />,
    },
    {
        key: 'paylasim', label: 'Kurs hediye et', group: 'Kurslar', permission: P.CONTENT_REVIEW,
        desc: 'Bir kursu bir kişiye ücretsiz açarsın. Satış sayılmaz, öğrenci sayısına ve gelire eklenmez.',
        render: () => <CourseGrants />,
    },

    {
        key: 'kisiler', label: 'Öğrenciler ve eğitmenler', group: 'Kişiler', permission: P.USER_VIEW, own: true,
        render: parts => Number(parts[0]) ? <PersonDetail key={parts[0]} id={Number(parts[0])} tab={parts[1] || ''} /> : <People />,
    },
    { key: 'izleme', label: 'İzleme durumu', group: 'Kişiler', permission: P.USER_VIEW, own: true, render: () => <Watching /> },
    {
        key: 'basvurular', label: 'Eğitmen başvuruları', group: 'Kişiler', permission: P.INSTRUCTOR_VERIFY,
        desc: 'Eğitmen olmak isteyenler. Onayladığın kişi eğitmen paneline girer ve kurs açabilir.',
        badge: t => t.pendingApplications, render: () => <ApplicationQueue />,
    },

    {
        key: 'satislar', label: 'Satışlar', group: 'Satış', permission: P.FINANCE_VIEW, own: true,
        badge: t => (t.unverifiedPayments || 0) + (t.missingAccess || 0), render: () => <Payments />,
    },
    {
        key: 'faturalar', label: 'Faturalar', group: 'Satış', permission: P.FINANCE_VIEW, own: true,
        badge: t => t.dueInvoices,
        render: parts => parts[0] === 'sirket' ? <CompanyInfo /> : Number(parts[0]) ? <InvoiceDetail key={parts[0]} id={Number(parts[0])} /> : <Invoices />,
    },
    {
        key: 'paketler', label: 'Kurs paketleri', group: 'Satış', permission: P.FINANCE_VIEW,
        desc: 'Birkaç kursu tek fiyata satarsın. Öğrencinin zaten aldığı kurs paketten düşer ve fiyat iner.',
        render: () => <Bundles />,
    },

    {
        key: 'sikayetler', label: 'Şikâyetler', group: 'Destek', permission: P.REPORT_HANDLE,
        desc: 'Kullanıcıların bildirdiği kurs, yorum, mesaj ve kişiler.',
        badge: t => t.openReports, render: () => <ReportQueue />,
    },
    {
        key: 'itirazlar', label: 'İtirazlar', group: 'Destek', permission: P.APPEAL_HANDLE,
        desc: 'Verdiğin kararlara yapılan itirazlar.', badge: t => t.openAppeals, render: () => <AppealQueue />,
    },
    {
        key: 'telif', label: 'Telif bildirimleri', group: 'Destek', permission: P.DMCA_HANDLE,
        desc: 'Hak sahiplerinin bildirimleri. "İçeriği kaldır" dersen kurs ya da ders gerçekten yayından kalkar.',
        badge: t => t.openDmca, render: () => <DmcaQueue />,
    },
    {
        key: 'mesajlar', label: 'Mesajlar', group: 'Destek', permission: P.REPORT_HANDLE,
        desc: 'Kullanıcıların birbirine yazdıkları. Yalnız okuyabilirsin; açtığın her yazışma kayda geçer.',
        render: () => <MessageViewer />,
    },
    {
        key: 'duyurular', label: 'Duyurular', group: 'Destek', permission: P.ANNOUNCE_SEND,
        desc: 'Bütün kullanıcılara ya da bir gruba site bildirimi gönderirsin.', render: () => <Announcements />,
    },

    { key: 'depolama', label: 'Depolama ve trafik', group: 'Yönetim', permission: P.SYSTEM_VIEW, own: true, render: () => <Storage /> },
    {
        key: 'ekip', label: 'Ekip', group: 'Yönetim', permission: P.STAFF_MANAGE,
        desc: 'Panele kimlerin gireceğini ve neleri yapabileceğini buradan belirlersin.', render: () => <StaffTeam />,
    },
    {
        key: 'gecmis', label: 'İşlem geçmişi', group: 'Yönetim', permission: P.AUDIT_VIEW,
        desc: 'Panelde kim, ne zaman, ne yaptı. Bu kayıtlar değiştirilemez ve silinemez.', render: () => <AuditLog />,
    },
];

/**
 * Moderasyon paneli kabuğu.
 *
 * Ana sitenin üst ve alt menüsünü kullanmaz; kendi menüsü, araması ve adres
 * düzeni vardır.
 */
const StaffPortal: React.FC = () => {
    const [staff, setStaff] = useState<StaffUser | null>(null);
    const [checking, setChecking] = useState(true);
    const [blocked, setBlocked] = useState(false);

    const loadSession = useCallback(async () => {
        if (!staffToken.get()) { setChecking(false); return; }
        try {
            const data = await staffApi.me();
            setStaff(data.staff);
        } catch (e) {
            if (e instanceof StaffApiError && e.code === 'NETWORK_BLOCKED') setBlocked(true);
            staffToken.clear();
        } finally {
            setChecking(false);
        }
    }, []);

    useEffect(() => { loadSession(); }, [loadSession]);

    useEffect(() => {
        const ended = () => setStaff(null);
        window.addEventListener('panel-oturum-bitti', ended);
        return () => window.removeEventListener('panel-oturum-bitti', ended);
    }, []);

    if (!isStaffPanelEnabled()) return <Blank text="Panel bu sitede kurulu değil." />;
    if (blocked) return <Blank text="Bu ağdan panele girilemiyor." />;
    if (checking) return <Blank text="" />;
    if (!staff) return <StaffLogin onAuthenticated={setStaff} />;
    return <Panel staff={staff} onLogout={() => setStaff(null)} />;
};

const Panel: React.FC<{ staff: StaffUser; onLogout: () => void }> = ({ staff, onLogout }) => {
    const route = useRoute();
    const [todo, setTodo] = useState<Record<string, number>>({});
    const [menuOpen, setMenuOpen] = useState(false);

    const can = useCallback((p: string) => staff.permissions.includes(p), [staff]);

    const refreshCounts = useCallback(() => {
        staffApi.overview().then(d => setTodo(d.todo || {})).catch(() => { /* rozet olmasa da panel çalışır */ });
    }, []);

    // Menüdeki sayılar: açılışta ve dakikada bir
    useEffect(() => {
        refreshCounts();
        const timer = setInterval(refreshCounts, 60000);
        return () => clearInterval(timer);
    }, [refreshCounts]);

    const visible = useMemo(() => SECTIONS.filter(s => !s.permission || can(s.permission)), [can]);
    const groups = useMemo(() => {
        const map = new Map<string, Section[]>();
        for (const s of visible) map.set(s.group, [...(map.get(s.group) || []), s]);
        return [...map.entries()];
    }, [visible]);

    const [key = '', ...rest] = route.parts;
    const current = visible.find(s => s.key === key);

    // Yeni sayfaya geçince başa dön (sekme değişince değil)
    const pageKey = `${key}/${rest[0] || ''}`;
    useEffect(() => { window.scrollTo(0, 0); setMenuOpen(false); }, [pageKey]);

    useEffect(() => {
        const old = document.title;
        document.title = `${current?.label || 'Panel'} | Edurce moderasyon`;
        return () => { document.title = old; };
    }, [current?.label]);

    const logout = async () => {
        try { await staffApi.logout(); } catch { /* zaten düşmüş olabilir */ }
        staffToken.clear();
        onLogout();
    };

    // Kısa ekranda seçili sayfa menünün altında kalmasın
    const menu = useRef<HTMLElement>(null);
    useEffect(() => {
        menu.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
    }, [key, menuOpen]);

    const context = useMemo(() => ({ staff, can, refreshCounts }), [staff, can, refreshCounts]);

    return (
        <PanelContext.Provider value={context}>
            <div className="min-h-screen bg-[#F1F3F5] text-[#111827] font-jakarta lg:pl-[268px] selection:bg-[#B2F0C8]">
                {/* Menü */}
                {menuOpen && <button type="button" aria-label="Menüyü kapat" className="fixed inset-0 z-40 bg-[#0A2A1A]/50 lg:hidden" onClick={() => setMenuOpen(false)} />}
                <aside
                    className={cn(
                        'fixed inset-y-0 left-0 z-50 w-[268px] bg-white flex flex-col transition-transform duration-200 ease-out lg:translate-x-0',
                        menuOpen ? 'translate-x-0' : '-translate-x-full',
                    )}
                >
                    <a href="#/" className="block px-6 pt-5 pb-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1B7A43]/60">
                        <img src="/logo-wordmark.png" alt="Edurce" className="h-7 w-auto" />
                        <span className="block mt-2 text-[14px] font-bold text-[#1B7A43]">Moderasyon paneli</span>
                    </a>

                    <nav ref={menu} className="flex-1 overflow-y-auto pb-5" aria-label="Panel menüsü">
                        {groups.map(([group, items]) => (
                            <div key={group || 'ana'}>
                                {group && <p className="px-6 pt-4 lg:pt-3.5 pb-1 text-[13px] font-bold text-[#6B7280]">{group}</p>}
                                {items.map(item => {
                                    const n = item.badge?.(todo) || 0;
                                    const active = current?.key === item.key;
                                    return (
                                        <a
                                            key={item.key} href={`#/${item.key}`} aria-current={active ? 'page' : undefined}
                                            className={cn(
                                                'flex items-center justify-between gap-3 px-6 h-11 lg:h-[38px] text-[15px] transition-colors',
                                                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1B7A43]/60',
                                                active ? 'bg-[#B2F0C8] text-[#0A2A1A] font-extrabold' : 'font-semibold text-[#1F2937] hover:bg-[#F1F3F5]',
                                            )}
                                        >
                                            <span className="truncate">{item.label}</span>
                                            {n > 0 && (
                                                <span className="shrink-0 min-w-[24px] h-6 px-1.5 bg-[#FFC94D] text-[#3D2A00] text-[13px] font-extrabold tabular-nums flex items-center justify-center">
                                                    {n > 99 ? '99+' : n}
                                                </span>
                                            )}
                                        </a>
                                    );
                                })}
                            </div>
                        ))}
                    </nav>
                </aside>

                {/* Üst şerit */}
                <div className="sticky top-0 z-30 bg-white px-4 sm:px-8 lg:px-10 h-[68px] flex items-center gap-3">
                    <Button className="lg:hidden" onClick={() => setMenuOpen(true)}>Menü</Button>
                    <GlobalSearch />
                    <div className="ml-auto flex items-center gap-3">
                        <div className="hidden md:block text-right leading-tight">
                            <p className="text-[14.5px] font-bold">{staff.name}</p>
                            <p className="text-[13px] text-[#5B6570]">{staff.roleLabel}</p>
                        </div>
                        <Button onClick={logout}>Çıkış</Button>
                    </div>
                </div>

                <main>
                    {!current ? (
                        <>
                            <PageHead title="Sayfa bulunamadı" />
                            <Body><Empty text="Bu adreste bir sayfa yok ya da yetkin yok." action={<Button variant="primary" onClick={() => go('')}>Genel bakışa dön</Button>} /></Body>
                        </>
                    ) : current.own ? current.render(rest) : (
                        <>
                            <PageHead title={current.label} desc={current.desc} />
                            <Body>{current.render(rest)}</Body>
                        </>
                    )}
                </main>
            </div>
        </PanelContext.Provider>
    );
};

/** Her sayfadan kurs ve kişi araması. */
const GlobalSearch: React.FC = () => {
    const [q, setQ] = useState('');
    const [open, setOpen] = useState(false);
    const [result, setResult] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const term = useDebounced(q.trim(), 250);
    const box = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (term.length < 2) { setResult(null); return; }
        let live = true;
        staffApi.find(term)
            .then(d => { if (live) { setResult(d); setError(null); } })
            .catch(e => { if (live) setError(e.message); });
        return () => { live = false; };
    }, [term]);

    useEffect(() => {
        const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, []);

    const pick = (path: string) => { setOpen(false); setQ(''); go(path); };
    const none = result && result.courses.length === 0 && result.people.length === 0;

    return (
        <div ref={box} className="relative flex-1 max-w-[560px]">
            <input
                type="search" value={q} placeholder="Kurs veya kişi ara" aria-label="Kurs veya kişi ara"
                onChange={e => { setQ(e.target.value); setOpen(true); }}
                onFocus={() => setOpen(true)}
                onKeyDown={e => { if (e.key === 'Escape') setOpen(false); }}
                className="w-full h-11 px-4 bg-[#F1F3F5] text-[15px] placeholder:text-[#6B7280] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1B7A43]/60"
            />
            {open && term.length >= 2 && (
                <div className="absolute left-0 right-0 top-full mt-2 bg-white shadow-[0_18px_50px_rgba(10,42,26,0.18)] max-h-[70vh] overflow-y-auto py-2">
                    {error && <div className="p-3"><ErrorBox message={error} /></div>}
                    {none && <p className="px-5 py-4 text-[15px] text-[#5B6570]">"{term}" bulunamadı.</p>}
                    {result?.courses.length > 0 && (
                        <>
                            <p className="px-5 pt-2 pb-1 text-[13px] font-bold text-[#6B7280]">Kurslar</p>
                            {result.courses.map((c: any) => (
                                <button key={c.course_id} type="button" onClick={() => pick(`kurslar/${c.course_id}`)} className="w-full flex items-center gap-3 px-5 py-2.5 text-left hover:bg-[#EEFBF3] focus-visible:outline-none focus-visible:bg-[#EEFBF3]">
                                    <Cover id={c.course_id} title={c.title} image={c.image_path} className="w-[72px] h-[41px]" />
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-[15px] font-bold truncate">{c.title}</span>
                                        <span className="block text-[13.5px] text-[#5B6570] truncate">{c.instructor_name}</span>
                                    </span>
                                    <Tag tone={COURSE_STATE[c.state]?.tone}>{COURSE_STATE[c.state]?.label}</Tag>
                                </button>
                            ))}
                        </>
                    )}
                    {result?.people.length > 0 && (
                        <>
                            <p className="px-5 pt-3 pb-1 text-[13px] font-bold text-[#6B7280]">Kişiler</p>
                            {result.people.map((u: any) => (
                                <button key={u.user_id} type="button" onClick={() => pick(`kisiler/${u.user_id}`)} className="w-full flex items-center gap-3 px-5 py-2.5 text-left hover:bg-[#EEFBF3] focus-visible:outline-none focus-visible:bg-[#EEFBF3]">
                                    <Avatar id={u.user_id} name={`${u.first_name} ${u.last_name}`} image={u.profile_image_path} size={40} />
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-[15px] font-bold truncate">{u.first_name} {u.last_name}</span>
                                        <span className="block text-[13.5px] text-[#5B6570] truncate">{u.email}</span>
                                    </span>
                                    {Boolean(u.is_instructor) && <Tag tone="info">Eğitmen</Tag>}
                                </button>
                            ))}
                        </>
                    )}
                </div>
            )}
        </div>
    );
};

const Blank: React.FC<{ text: string }> = ({ text }) => (
    <div className="min-h-screen bg-[#F1F3F5] flex items-center justify-center font-jakarta">
        <p className="text-[16px] font-semibold text-[#5B6570]">{text}</p>
    </div>
);

export default StaffPortal;
