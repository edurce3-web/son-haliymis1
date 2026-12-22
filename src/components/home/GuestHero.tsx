import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    ArrowRight, Award, BadgeCheck, Check, ChevronLeft, ChevronRight, Pause, Play, UploadCloud,
} from 'lucide-react';
import { CATEGORY_TREE } from '@/data/categoryTree';
import { cn } from '@/lib/utils';

export interface HeroStats {
    courses: number;
    students: number;
    instructors: number;
    hours: number;
    reviews: number;
}

interface HeroInstructor {
    id: number;
    name: string;
    image: string;
}

/**
 * Misafir ana sayfasının üst bölümü: kayan vitrin.
 *
 * Beş slayt, her biri kendi renginde: platformun vaadi, üç büyük alan ve
 * eğitmen çağrısı. Her slaytın insan fotoğrafı (StockSnap, CC0) bölümün
 * parçası: geniş ekranda sağ yarıyı üstten alta ve sağ kenara kadar kaplar,
 * sol kenarı zemin rengine erir; telefonda üstte kenardan kenara bant olur.
 * Fotoğrafın kişi olmayan köşesine hareketli çizim kartı biner. Kurs kapağına
 * dayanmaz, kapak yüklenmemiş kurslar vitrini boş göstermesin.
 *
 * Fotoğraflar sırayla iner: açılışta ilk ikisi, sonra her slaytta bir sonraki.
 *
 * Kendiliğinden 7 saniyede bir ilerler. Fare üstündeyken, klavyeyle
 * gezinilirken, sekme arka plandayken ve "durdur"a basılınca bekler.
 * Hareketi azalt ayarı açıksa hiç kaymaz ve sahneler son hâliyle durur.
 * Telefonda parmakla kaydırılır.
 */

const DURATION = 7000;
const STAGE_W = 540;
const STAGE_H = 440;

type Scene = 'player' | 'code' | 'canvas' | 'circuit' | 'teach';

interface Slide {
    id: string;
    tab: string;
    bg: string;
    fg: string;
    title: React.ReactNode;
    text: string;
    cta: { label: string; to: string };
    more?: { label: string; to: string };
    category?: string;
    scene: Scene;
    /** Sağdaki insan fotoğrafı; çizim kartı fotoğrafın boş tarafına biner. */
    photo: string;
    /** object-position: yüz kırpılmasın */
    focus: string;
    /** Çizim kartı hangi köşede dursun (kişinin olmadığı taraf) */
    sceneSide: 'left' | 'right';
    /** Kişi yakın plansa kart küçülsün, yüzü örtmesin */
    sceneSize?: string;
}

const SLIDES: Slide[] = [
    {
        id: 'basla', tab: 'Başla', bg: '#1B7A43', fg: '#FFFFFF', scene: 'player', photo: '/hero/basla-2.webp', focus: '12% 30%', sceneSide: 'left', sceneSize: 'w-[40%] h-[38%]',
        title: <>Yeni bir beceri, <Mark color="#0E5A30">bir kurs</Mark> uzağında.</>,
        text: 'Alanında çalışan eğitmenlerden Türkçe kurslar. Bir kez öde, istediğin zaman izle, bitirince sertifikanı al.',
        cta: { label: 'Kursları keşfet', to: '/courses' },
        more: { label: 'Ücretsiz kurslar', to: '/courses?free=1' },
    },
    {
        id: 'yazilim', tab: 'Yazılım', bg: '#FFD24D', fg: '#111827', scene: 'code', photo: '/hero/yazilim.webp', focus: '34% 30%', sceneSide: 'right', category: 'yazilim-teknoloji',
        title: <>Kod yazmayı <Mark color="#FFFFFF">yazarak</Mark> öğren.</>,
        text: 'Web geliştirmeden yapay zekâya, yazılımın her alanında adım adım ilerleyen kurslar.',
        cta: { label: 'Yazılım kursları', to: '/courses/yazilim-teknoloji' },
    },
    {
        id: 'tasarim', tab: 'Tasarım', bg: '#FFA48F', fg: '#111827', scene: 'canvas', photo: '/hero/tasarim.webp', focus: '22% 30%', sceneSide: 'right', category: 'tasarim-gorsel-sanatlar',
        title: <>Tasarımda <Mark color="#FFFFFF">kendi dilini</Mark> bul.</>,
        text: 'Grafik tasarım, illüstrasyon, arayüz ve fotoğraf. Araçları öğren, kendi işini üret.',
        cta: { label: 'Tasarım kursları', to: '/courses/tasarim-gorsel-sanatlar' },
    },
    {
        id: 'muhendislik', tab: 'Mühendislik', bg: '#A9D8FF', fg: '#111827', scene: 'circuit', photo: '/hero/muhendislik.webp', focus: '58% 30%', sceneSide: 'left', category: 'muhendislik-donanim',
        title: <>Sahada <Mark color="#FFFFFF">işe yarayan</Mark> mühendislik.</>,
        text: 'Elektrik tesisatından otomasyona, elektronikten makineye; uygulayarak anlatılan konular.',
        cta: { label: 'Mühendislik kursları', to: '/courses/muhendislik-donanim' },
    },
    {
        id: 'egitmen', tab: 'Eğitmen ol', bg: '#DCD3FF', fg: '#111827', scene: 'teach', photo: '/hero/egitmen.webp', focus: '46% 30%', sceneSide: 'right',
        title: <>Bildiğini öğret, <Mark color="#FFFFFF">kazanmaya</Mark> başla.</>,
        text: 'Kursunu hazırla, yayına al, satıldıkça kazan. Video işleme, ödeme ve sertifika bizde.',
        cta: { label: 'Eğitmen ol', to: '/become-instructor' },
    },
];

/** Başlıktaki vurgu: kelimenin altında kalın bir boya şeridi. */
function Mark({ color, children }: { color: string; children: React.ReactNode }) {
    return (
        <span className="relative inline-block whitespace-nowrap">
            <span aria-hidden className="gh-mark absolute left-[-0.03em] right-[-0.05em] bottom-[0.06em] h-[0.34em] -z-0" style={{ background: color }} />
            <span className="relative">{children}</span>
        </span>
    );
}

const usePrefersReducedMotion = () => {
    const [reduced, setReduced] = useState(() =>
        typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    useEffect(() => {
        const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
        if (!mq) return;
        const on = () => setReduced(mq.matches);
        mq.addEventListener?.('change', on);
        return () => mq.removeEventListener?.('change', on);
    }, []);
    return reduced;
};

export const GuestHero: React.FC<{
    stats?: HeroStats;
    instructors?: HeroInstructor[];
}> = () => {
    const reduced = usePrefersReducedMotion();
    const [index, setIndex] = useState(0);
    const [round, setRound] = useState(0);          // aynı slayda dönünce çubuk baştan dolsun
    const [stopped, setStopped] = useState(false);  // kullanıcı durdurdu
    const [hover, setHover] = useState(false);
    const [focus, setFocus] = useState(false);
    const [hidden, setHidden] = useState(false);
    const touch = useRef<{ x: number; y: number } | null>(null);
    const tabsRef = useRef<Array<HTMLButtonElement | null>>([]);
    const slideRefs = useRef<Array<HTMLDivElement | null>>([]);

    const slide = SLIDES[index];
    const paused = stopped || hover || focus || hidden || reduced;

    const go = useCallback((next: number) => {
        setIndex((next + SLIDES.length) % SLIDES.length);
        setRound(r => r + 1);
    }, []);

    useEffect(() => {
        const on = () => setHidden(document.hidden);
        document.addEventListener('visibilitychange', on);
        return () => document.removeEventListener('visibilitychange', on);
    }, []);

    // Görünmeyen slaytlardaki bağlantılar klavyeyle de seçilmesin
    useEffect(() => {
        slideRefs.current.forEach((el, i) => el?.toggleAttribute('inert', i !== index));
    }, [index]);

    const onTabKey = (e: React.KeyboardEvent) => {
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        const edge = e.key === 'Home' ? 0 : e.key === 'End' ? SLIDES.length - 1 : null;
        if (!step && edge === null) return;
        e.preventDefault();
        const next = edge ?? (index + step + SLIDES.length) % SLIDES.length;
        go(next);
        tabsRef.current[next]?.focus();
    };

    const onTouchStart = (e: React.TouchEvent) => {
        touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };
    const onTouchEnd = (e: React.TouchEvent) => {
        const start = touch.current;
        touch.current = null;
        if (!start) return;
        const dx = e.changedTouches[0].clientX - start.x;
        const dy = e.changedTouches[0].clientY - start.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) go(index + (dx < 0 ? 1 : -1));
    };

    // Fotoğraflar sırayla iner: açılışta yalnız ilk ikisi, sonra her slaytta bir sonraki.
    const [seen, setSeen] = useState<Set<number>>(() => new Set([0, 1]));
    useEffect(() => {
        setSeen(prev => {
            const next = (index + 1) % SLIDES.length;
            if (prev.has(index) && prev.has(next)) return prev;
            return new Set([...prev, index, next]);
        });
    }, [index]);

    return (
        <section
            aria-roledescription="carousel"
            aria-label="Edurce vitrini"
            className="gh relative overflow-hidden transition-[background-color] duration-700 ease-[cubic-bezier(0.23,1,0.32,1)]"
            style={{ backgroundColor: slide.bg, color: slide.fg }}
            onPointerEnter={e => { if (e.pointerType === 'mouse') setHover(true); }}
            onPointerLeave={() => setHover(false)}
            // Yalnız klavyeyle gelince durur; fareyle tıklamak kaymayı durdurmasın
            onFocus={e => setFocus(Boolean((e.target as HTMLElement).matches?.(':focus-visible')))}
            onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setFocus(false); }}
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
        >
            <style>{HERO_CSS}</style>

            <div aria-hidden className="pointer-events-none absolute -bottom-72 -left-56 w-[620px] h-[620px] rounded-full bg-black/[0.04]" />

            {/* Fotoğraf bölümün kendisi: telefonda üstte kenardan kenara bant,
                geniş ekranda sağ yarı, üstten alta. Kutu değil; kenarı zemine erir. */}
            <div aria-hidden className="relative h-[250px] sm:h-[360px] lg:absolute lg:inset-y-0 lg:right-0 lg:left-1/2 lg:h-auto">
                {SLIDES.map((s, i) => (
                    <div
                        key={s.id}
                        className={cn(
                            'absolute inset-0 overflow-hidden transition-opacity duration-700 ease-[cubic-bezier(0.23,1,0.32,1)]',
                            i === index ? 'gh-on opacity-100' : 'opacity-0',
                        )}
                    >
                        {seen.has(i) && (
                            <img
                                src={s.photo}
                                alt=""
                                width={960}
                                height={640}
                                decoding="async"
                                draggable={false}
                                {...(i === 0 ? { fetchpriority: 'high' } : {})}
                                className="gh-photo absolute inset-0 w-full h-full object-cover select-none"
                                style={{ objectPosition: s.focus }}
                            />
                        )}
                        {/* Kenar zemine karışsın: telefonda alttan, geniş ekranda soldan */}
                        <div className="absolute inset-0 lg:hidden" style={{ background: `linear-gradient(0deg, ${s.bg} 0%, transparent 38%)` }} />
                        <div className="absolute inset-0 hidden lg:block" style={{ background: `linear-gradient(90deg, ${s.bg} 0%, transparent 22%)` }} />
                        {i === index && (
                            <Stage className={cn('hidden lg:block absolute bottom-[7%]', s.sceneSize || 'w-[60%] h-[52%]', s.sceneSide === 'left' ? 'left-[4%]' : 'right-[6%]')}>
                                <SceneView scene={s.scene} />
                            </Stage>
                        )}
                    </div>
                ))}
            </div>

            <div className="relative mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 pt-2 sm:pt-6 lg:pt-0 pb-5 sm:pb-7 lg:pb-8 lg:min-h-[600px] xl:min-h-[640px] lg:grid lg:grid-cols-2 lg:gap-16">
                <div className="flex flex-col min-w-0">
                    <div className="grid [grid-template-areas:'s'] lg:flex-1 lg:items-center lg:py-14">
                        {SLIDES.map((s, i) => (
                            <div
                                key={s.id}
                                id={`gh-slide-${s.id}`}
                                ref={el => { slideRefs.current[i] = el; }}
                                role="tabpanel"
                                aria-roledescription="slide"
                                aria-label={`${i + 1} / ${SLIDES.length}: ${s.tab}`}
                                aria-hidden={i !== index}
                                className={cn(
                                    '[grid-area:s] self-center transition-opacity duration-500',
                                    i === index ? 'gh-on opacity-100' : 'opacity-0 pointer-events-none',
                                )}
                                style={{ color: s.fg }}
                            >
                                <SlideText slide={s} heading={i === 0 ? 'h1' : 'h2'} />
                            </div>
                        ))}
                    </div>

                    {/* Slayt düğmeleri: her birinin altında dolan süre çubuğu */}
                    <div className="mt-5 sm:mt-8 lg:mt-0 flex items-center gap-2 sm:gap-3">
                        <div
                            role="tablist"
                            aria-label="Slaytlar"
                            className="flex-1 min-w-0 flex gap-1.5 sm:gap-2"
                            onKeyDown={onTabKey}
                        >
                            {SLIDES.map((s, i) => {
                                const active = i === index;
                                return (
                                    <button
                                        key={s.id}
                                        ref={el => { tabsRef.current[i] = el; }}
                                        type="button"
                                        role="tab"
                                        aria-selected={active}
                                        aria-controls={`gh-slide-${s.id}`}
                                        tabIndex={active ? 0 : -1}
                                        aria-label={s.tab}
                                        onClick={() => go(i)}
                                        className={cn(
                                            'group flex-1 min-w-0 text-left px-0.5 sm:px-1 pt-4 sm:pt-2 pb-4 sm:pb-2.5 transition-opacity duration-200',
                                            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current focus-visible:ring-offset-0',
                                            active ? 'opacity-100' : 'opacity-60 hover:opacity-100',
                                        )}
                                    >
                                        <span className="hidden sm:block lg:hidden xl:block text-[14px] font-bold whitespace-nowrap truncate">{s.tab}</span>
                                        <span className="sm:mt-2 lg:mt-0 xl:mt-2 block h-[3px] rounded-full overflow-hidden" style={{ backgroundColor: `color-mix(in srgb, ${slide.fg} 22%, transparent)` }}>
                                            {active && (
                                                <span
                                                    key={round}
                                                    className={cn('block h-full rounded-full bg-current', !reduced && 'gh-fill')}
                                                    style={{ animationPlayState: paused ? 'paused' : 'running', animationDuration: `${DURATION}ms` }}
                                                    onAnimationEnd={() => go(index + 1)}
                                                />
                                            )}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="shrink-0 flex items-center gap-1.5">
                            {/* Geniş ekranda sekme adları tıklanıyor; oklar sekmelere yer açsın diye gizli */}
                            <CtrlButton label="Önceki slayt" onClick={() => go(index - 1)} fg={slide.fg} className="lg:hidden"><ChevronLeft className="w-5 h-5" /></CtrlButton>
                            <CtrlButton label="Sonraki slayt" onClick={() => go(index + 1)} fg={slide.fg} className="lg:hidden"><ChevronRight className="w-5 h-5" /></CtrlButton>
                            {!reduced && (
                                <CtrlButton label={stopped ? 'Slaytları oynat' : 'Slaytları durdur'} onClick={() => setStopped(v => !v)} fg={slide.fg}>
                                    {stopped ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4 fill-current" />}
                                </CtrlButton>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
};

const CtrlButton: React.FC<{ label: string; onClick: () => void; fg: string; className?: string; children: React.ReactNode }> = ({ label, onClick, fg, className, children }) => (
    <button
        type="button"
        aria-label={label}
        title={label}
        onClick={onClick}
        className={cn(className, "w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center transition-[background-color,transform] duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current")}
        style={{ backgroundColor: `color-mix(in srgb, ${fg} 12%, transparent)` }}
    >
        {children}
    </button>
);

const SlideText: React.FC<{ slide: Slide; heading: 'h1' | 'h2' }> = ({ slide, heading: Heading }) => {
    const onGreen = slide.fg === '#FFFFFF';
    const cat = slide.category ? CATEGORY_TREE.find(c => c.slug === slide.category) : null;
    return (
        <div className="min-w-0 max-w-[620px]">
            <Heading className="gh-rise font-montserrat text-[34px] sm:text-[50px] lg:text-[48px] xl:text-[58px] leading-[1.04] font-extrabold tracking-[-0.04em] text-balance" style={{ ['--d' as string]: '0ms' }}>
                {slide.title}
            </Heading>
            <p
                className="gh-rise mt-4 sm:mt-6 text-[16px] sm:text-[18px] leading-relaxed max-w-[48ch]"
                style={{ ['--d' as string]: '90ms', color: `color-mix(in srgb, ${slide.fg} 80%, transparent)` }}
            >
                {slide.text}
            </p>

            {cat && (
                <ul className="gh-rise mt-5 hidden sm:flex flex-wrap gap-2" style={{ ['--d' as string]: '160ms' }}>
                    {cat.children.slice(0, 4).map(c => (
                        <li key={c.slug}>
                            <Link
                                to={`/courses/${cat.slug}/${c.slug}`}
                                className="h-8 px-3.5 inline-flex items-center rounded-full bg-white/55 text-[13px] font-semibold hover:bg-white transition-colors"
                            >
                                {c.name}
                            </Link>
                        </li>
                    ))}
                </ul>
            )}

            <div className="gh-rise mt-6 sm:mt-8 flex flex-wrap items-center gap-3" style={{ ['--d' as string]: '220ms' }}>
                <Link
                    to={slide.cta.to}
                    className={cn(
                        'group inline-flex items-center gap-2 h-12 sm:h-[52px] px-6 text-[15px] sm:text-[16px] font-bold transition-[background-color,transform] duration-150 active:scale-[0.98]',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-current',
                        onGreen ? 'bg-[#B2F0C8] text-[#111827] hover:bg-white' : 'bg-[#1B7A43] text-white hover:bg-[#16613A]',
                    )}
                >
                    {slide.cta.label}
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>
                {slide.more && (
                    <Link
                        to={slide.more.to}
                        className="inline-flex items-center h-12 sm:h-[52px] px-5 text-[15px] font-bold underline-offset-[5px] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
                    >
                        {slide.more.label}
                    </Link>
                )}
            </div>
        </div>
    );
};

/**
 * Sahneler sabit ölçüde çizilir (540 x 440) ve kutuya sığacak kadar küçülür;
 * telefonda da aynı resim görünür, yalnız küçük.
 */
const Stage: React.FC<{ className?: string; children: React.ReactNode }> = ({ className, children }) => {
    const ref = useRef<HTMLDivElement>(null);
    const [scale, setScale] = useState(1);
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        const fit = () => setScale(Math.min(1, el.clientWidth / STAGE_W, el.clientHeight / STAGE_H));
        fit();
        const ro = new ResizeObserver(fit);
        ro.observe(el);
        return () => ro.disconnect();
    }, []);
    return (
        <div ref={ref} aria-hidden className={cn('w-full', className)}>
            <div
                className="absolute left-1/2 top-1/2"
                style={{ width: STAGE_W, height: STAGE_H, marginLeft: -STAGE_W / 2, marginTop: -STAGE_H / 2, transform: `scale(${scale})` }}
            >
                {children}
            </div>
        </div>
    );
};

const SceneView: React.FC<{ scene: Scene }> = ({ scene }) => {
    switch (scene) {
        case 'player': return <PlayerScene />;
        case 'code': return <CodeScene />;
        case 'canvas': return <CanvasScene />;
        case 'circuit': return <CircuitScene />;
        default: return <TeachScene />;
    }
};

const d = (ms: number) => ({ ['--d' as string]: `${ms}ms` }) as React.CSSProperties;
const LIFT = 'shadow-[0_34px_70px_-34px_rgba(17,24,39,0.55)]';

/** Ders izleniyor, dersler bitiyor, sertifika geliyor. */
const PlayerScene: React.FC = () => (
    <div className="absolute inset-0 text-[#111827]">
        <div className={cn('gh-pop absolute left-2 top-4 w-[480px] bg-white', LIFT)} style={d(60)}>
            <div className="relative h-[250px] bg-[#0F5A31] overflow-hidden">
                <div className="absolute -right-16 -top-20 w-64 h-64 rounded-full bg-[#B2F0C8]/20" />
                <div className="absolute -left-10 bottom-[-90px] w-56 h-56 rounded-full bg-white/[0.07]" />
                <div className="absolute left-6 top-6 text-white">
                    <p className="text-[12px] font-bold text-[#B2F0C8]">Bölüm 2 · Ders 3</p>
                    <p className="mt-1 text-[22px] font-extrabold tracking-[-0.02em]">Verilerle ilk grafik</p>
                </div>
                <span className="gh-breathe absolute left-1/2 top-1/2 -ml-8 -mt-6 w-16 h-16 rounded-full bg-white flex items-center justify-center">
                    <Play className="w-6 h-6 ml-1 text-[#1B7A43] fill-current" />
                </span>
                <div className="absolute left-0 right-0 bottom-0 h-1.5 bg-white/20">
                    <div className="gh-grow-x h-full bg-[#B2F0C8] origin-left" style={{ ...d(300), ['--to' as string]: '0.72' }} />
                </div>
            </div>
            <ul className="p-3">
                {['Kurulum ve ilk adım', 'Değişkenler ve listeler', 'Verilerle ilk grafik'].map((t, i) => (
                    <li key={t} className={cn('flex items-center gap-3 px-3 h-11', i === 2 && 'bg-[#F1F3F5]')}>
                        {i < 2 ? (
                            <span className="gh-check w-6 h-6 rounded-full bg-[#1B7A43] text-white flex items-center justify-center" style={d(700 + i * 600)}>
                                <Check className="w-3.5 h-3.5" strokeWidth={3} />
                            </span>
                        ) : (
                            <span className="w-6 h-6 flex items-end justify-center gap-[3px] pb-1">
                                {[0, 1, 2].map(b => <span key={b} className="gh-eq w-[3px] h-3.5 bg-[#1B7A43] origin-bottom" style={d(b * 160)} />)}
                            </span>
                        )}
                        <span className={cn('text-[14.5px]', i === 2 ? 'font-bold' : 'font-semibold text-[#4B5563]')}>{t}</span>
                        <span className="ml-auto text-[12.5px] tabular-nums text-[#6B7280]">{['04:12', '11:38', '08:05'][i]}</span>
                    </li>
                ))}
            </ul>
        </div>
        <div className={cn('gh-slide-in absolute right-0 bottom-6 w-[250px] bg-[#B2F0C8] px-5 py-4 flex items-center gap-3.5', LIFT)} style={d(2200)}>
            <span className="w-11 h-11 shrink-0 rounded-full bg-white flex items-center justify-center text-[#1B7A43]">
                <Award className="w-5 h-5" />
            </span>
            <span>
                <span className="block text-[15px] font-extrabold">Sertifikan hazır</span>
                <span className="block text-[13px] text-[#111827]/70">Kursu bitirdin, indir ve paylaş</span>
            </span>
        </div>
    </div>
);

const CODE: Array<{ n: number; html: React.ReactNode }> = [
    { n: 19, html: <><K>import</K> pandas <K>as</K> pd</> },
    { n: 35, html: <>satis = pd.read_excel(<S>"satis.xlsx"</S>)</> },
    { n: 33, html: <>aylik = satis.groupby(<S>"ay"</S>).sum()</> },
    { n: 22, html: <>aylik.plot(kind=<S>"bar"</S>)</> },
];
function K({ children }: { children: React.ReactNode }) { return <span className="text-[#1B7A43] font-bold">{children}</span>; }
function S({ children }: { children: React.ReactNode }) { return <span className="text-[#B4560B]">{children}</span>; }

/** Kod yazılıyor, altında grafiği çıkıyor. */
const CodeScene: React.FC = () => {
    let at = 250;
    return (
        <div className="absolute inset-0 text-[#111827]">
            <div className={cn('gh-pop absolute left-0 top-3 w-[460px] bg-white', LIFT)} style={d(40)}>
                <div className="h-10 px-4 flex items-center gap-2 bg-[#F1F3F5]">
                    {['#FF8A7A', '#FFD24D', '#7EDFA2'].map(c => <span key={c} className="w-3 h-3 rounded-full" style={{ background: c }} />)}
                    <span className="ml-3 text-[12.5px] font-semibold text-[#4B5563]">rapor.py</span>
                </div>
                <div className="px-5 py-4 font-mono text-[14.5px] leading-[2]">
                    {CODE.map((line, i) => {
                        const delay = at;
                        at += line.n * 22 + 120;
                        return (
                            <div key={i} className="flex">
                                <span className="w-7 shrink-0 text-[#9CA3AF] tabular-nums select-none">{i + 1}</span>
                                <span className="gh-type block overflow-hidden whitespace-pre" style={{ ...d(delay), ['--n' as string]: line.n }}>{line.html}</span>
                            </div>
                        );
                    })}
                    <div className="flex">
                        <span className="w-7 shrink-0 text-[#9CA3AF] tabular-nums">5</span>
                        <span className="gh-caret w-[9px] h-[20px] mt-[5px] bg-[#1B7A43]" />
                    </div>
                </div>
            </div>
            <div className={cn('gh-slide-in absolute right-0 bottom-2 w-[300px] bg-white p-5', LIFT)} style={d(at - 200)}>
                <p className="text-[13px] font-bold text-[#4B5563]">Aylık satış</p>
                <div className="mt-3 h-[120px] flex items-end gap-3">
                    {[0.42, 0.58, 0.5, 0.74, 0.66, 0.92].map((h, i) => (
                        <span key={i} className="flex-1 flex flex-col items-center gap-1.5">
                            <span className="gh-grow-y w-full bg-[#1B7A43] origin-bottom" style={{ height: `${h * 100}px`, ...d(at + i * 90) }} />
                            <span className="text-[11px] font-semibold text-[#6B7280]">{['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz'][i]}</span>
                        </span>
                    ))}
                </div>
            </div>
        </div>
    );
};

/** Çizim tahtasında şekiller beliriyor, biri seçiliyor, imleç geliyor. */
const CanvasScene: React.FC = () => (
    <div className="absolute inset-0 text-[#111827]">
        <div
            className={cn('gh-pop absolute left-2 top-2 w-[470px] h-[330px] bg-white overflow-hidden', LIFT)}
            style={{ ...d(40), backgroundImage: 'radial-gradient(#E5E7EB 1.2px, transparent 1.2px)', backgroundSize: '18px 18px' }}
        >
            <span className="gh-shape absolute left-[38px] top-[58px] w-[170px] h-[170px] rounded-full bg-[#1B7A43]" style={{ ...d(250), ['--r' as string]: '0deg' }} />
            <span className="gh-shape absolute left-[230px] top-[40px] w-[130px] h-[130px] bg-[#FFD24D]" style={{ ...d(480), ['--r' as string]: '12deg' }} />
            <span className="gh-shape absolute left-[260px] top-[170px] w-[150px] h-[130px] bg-[#6C5CE7] [clip-path:polygon(50%_0,100%_100%,0_100%)]" style={{ ...d(700), ['--r' as string]: '-8deg' }} />
            <span className="gh-shape absolute left-[60px] top-[250px] text-[30px] font-montserrat font-extrabold tracking-[-0.03em]" style={{ ...d(900), ['--r' as string]: '0deg' }}>Afiş 01</span>
            {/* Seçim kutusu: sarı karenin etrafında */}
            <svg className="gh-fade absolute left-[214px] top-[24px] overflow-visible" width="162" height="162" style={d(1300)}>
                <rect x="1" y="1" width="160" height="160" fill="none" stroke="#2563EB" strokeWidth="2" />
                {[[1, 1], [161, 1], [1, 161], [161, 161]].map(([x, y]) => (
                    <rect key={`${x}-${y}`} x={x - 5} y={y - 5} width="10" height="10" fill="#fff" stroke="#2563EB" strokeWidth="2" />
                ))}
            </svg>
            <svg className="gh-cursor absolute left-[370px] top-[180px]" width="26" height="30" viewBox="0 0 26 30" style={d(1100)}>
                <path d="M2 2 L2 24 L8 18 L12 28 L16 26 L12 16 L21 16 Z" fill="#111827" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
            </svg>
        </div>
        <div className={cn('gh-slide-in absolute right-0 bottom-4 bg-white p-4', LIFT)} style={d(1600)}>
            <p className="text-[12.5px] font-bold text-[#4B5563]">Renkler</p>
            <div className="mt-2.5 flex gap-2">
                {['#1B7A43', '#FFD24D', '#6C5CE7', '#FFA48F', '#111827'].map((c, i) => (
                    <span key={c} className="gh-pop-sm w-10 h-10" style={{ background: c, ...d(1750 + i * 90) }} />
                ))}
            </div>
        </div>
    </div>
);

/** Devre kuruluyor, anahtar kapanıyor, lamba yanıyor. */
const CircuitScene: React.FC = () => (
    <div className="absolute inset-0 text-[#111827]">
        <div className={cn('gh-pop absolute left-1 top-4 w-[500px] h-[330px] bg-white', LIFT)} style={d(40)}>
            <div className="h-10 px-5 flex items-center justify-between bg-[#F1F3F5]">
                <span className="text-[12.5px] font-semibold text-[#4B5563]">Devre şeması</span>
                <span className="gh-fade text-[12px] font-bold text-[#1B7A43]" style={d(2300)}>Devre tamam</span>
            </div>
            <svg width="500" height="290" viewBox="0 0 500 290" className="block">
                <path className="gh-wire" style={d(250)} d="M90 70 H410 V220 H90 Z" fill="none" stroke="#111827" strokeWidth="4" strokeLinejoin="round" />
                {/* Pil */}
                <rect x="70" y="120" width="40" height="52" fill="#fff" />
                <line x1="70" y1="132" x2="110" y2="132" stroke="#111827" strokeWidth="5" />
                <line x1="78" y1="150" x2="102" y2="150" stroke="#111827" strokeWidth="5" />
                <text x="122" y="150" fontSize="13" fontWeight="700" fill="#4B5563">12 V</text>
                {/* Anahtar */}
                <rect x="210" y="58" width="80" height="24" fill="#fff" />
                <circle cx="215" cy="70" r="5" fill="#111827" />
                <circle cx="285" cy="70" r="5" fill="#111827" />
                <line className="gh-switch" style={d(1500)} x1="215" y1="70" x2="283" y2="70" stroke="#111827" strokeWidth="4" strokeLinecap="round" />
                <text x="228" y="48" fontSize="13" fontWeight="700" fill="#4B5563">Anahtar</text>
                {/* Lamba */}
                <rect x="380" y="118" width="60" height="60" fill="#fff" />
                <circle className="gh-bulb" style={d(1900)} cx="410" cy="148" r="22" fill="#E5E7EB" stroke="#111827" strokeWidth="4" />
                <path d="M398 136 L422 160 M422 136 L398 160" stroke="#111827" strokeWidth="3" />
                <g className="gh-rays" style={d(2000)} stroke="#F59E0B" strokeWidth="4" strokeLinecap="round">
                    <line x1="448" y1="148" x2="466" y2="148" /><line x1="438" y1="118" x2="452" y2="104" /><line x1="438" y1="178" x2="452" y2="192" />
                </g>
                {/* Direnç */}
                <rect x="210" y="208" width="80" height="24" fill="#fff" />
                <path d="M210 220 L222 220 L228 208 L240 232 L252 208 L264 232 L276 208 L282 220 L290 220" fill="none" stroke="#111827" strokeWidth="4" strokeLinejoin="round" />
                <text x="232" y="258" fontSize="13" fontWeight="700" fill="#4B5563">24 Ω</text>
            </svg>
        </div>
        <div className={cn('gh-slide-in absolute right-0 bottom-0 w-[230px] bg-white px-5 py-4', LIFT)} style={d(2300)}>
            <p className="text-[12.5px] font-bold text-[#4B5563]">Ölçüm</p>
            <div className="mt-2 flex items-baseline gap-4 tabular-nums">
                <span><b className="text-[24px] font-extrabold">0,5</b> <span className="text-[13px] font-semibold text-[#4B5563]">A</span></span>
                <span><b className="text-[24px] font-extrabold">6</b> <span className="text-[13px] font-semibold text-[#4B5563]">W</span></span>
            </div>
        </div>
    </div>
);

/** Eğitmenin yolu: yükle, yayına al, ilk öğrenci gelsin. */
const TeachScene: React.FC = () => (
    <div className="absolute inset-0 text-[#111827]">
        <div className={cn('gh-pop absolute left-0 top-6 w-[400px] bg-white px-5 py-5', LIFT)} style={d(60)}>
            <div className="flex items-center gap-3.5">
                <span className="w-11 h-11 shrink-0 bg-[#EDE9FE] text-[#5B21B6] flex items-center justify-center"><UploadCloud className="w-5 h-5" /></span>
                <span className="min-w-0">
                    <span className="block text-[15px] font-extrabold">Bölüm 1 yükleniyor</span>
                    <span className="block text-[13px] text-[#6B7280]">ders-01.mp4 · ders-02.mp4</span>
                </span>
            </div>
            <div className="mt-4 h-2 rounded-full bg-[#F1F3F5] overflow-hidden">
                <div className="gh-grow-x h-full rounded-full bg-[#6C5CE7] origin-left" style={{ ...d(300), ['--to' as string]: '1' }} />
            </div>
        </div>
        <div className={cn('gh-slide-in absolute left-[90px] top-[160px] w-[400px] bg-white px-5 py-5 flex items-center gap-3.5', LIFT)} style={d(1500)}>
            <span className="w-11 h-11 shrink-0 bg-[#B2F0C8] text-[#1B7A43] flex items-center justify-center"><BadgeCheck className="w-5 h-5" /></span>
            <span className="min-w-0">
                <span className="block text-[15px] font-extrabold">Kursun yayında</span>
                <span className="block text-[13px] text-[#6B7280]">Excel ile raporlama · 24 ders</span>
            </span>
        </div>
        <div className={cn('gh-slide-in absolute left-[40px] top-[290px] w-[440px] bg-white px-5 py-5 flex items-center gap-4', LIFT)} style={d(2300)}>
            <span className="flex -space-x-1.5">
                {[['AY', '#FFD24D'], ['MK', '#A9D8FF'], ['EŞ', '#FFA48F']].map(([t, c], i) => (
                    <span key={t} className="gh-pop-sm w-10 h-10 rounded-full flex items-center justify-center text-[12.5px] font-extrabold ring-[3px] ring-white" style={{ background: c, ...d(2450 + i * 110) }}>{t}</span>
                ))}
            </span>
            <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-extrabold">Yeni öğrenciler kaydoldu</span>
                <span className="block text-[13px] text-[#6B7280]">Her satışta bildirim gelir</span>
            </span>
        </div>
    </div>
);

/**
 * Hareketler yalnız görünen slaytta (.gh-on) çalışır; slayt değişince baştan
 * başlar. Hareketi azalt açıksa hepsi son hâlinde durur.
 */
const HERO_CSS = `
.gh ::selection { background: rgba(17,24,39,0.85); color: #fff; }
@keyframes gh-rise { from { opacity: 0; transform: translateY(18px); filter: blur(6px); } to { opacity: 1; transform: none; filter: none; } }
@keyframes gh-pop { from { opacity: 0; transform: translateY(26px) scale(0.96); } to { opacity: 1; transform: none; } }
@keyframes gh-pop-sm { 0% { opacity: 0; transform: scale(0.4); } 70% { opacity: 1; transform: scale(1.08); } 100% { transform: scale(1); } }
@keyframes gh-slide-in { from { opacity: 0; transform: translateX(34px); } to { opacity: 1; transform: none; } }
@keyframes gh-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes gh-fill { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes gh-grow-x { from { transform: scaleX(0); } to { transform: scaleX(var(--to, 1)); } }
@keyframes gh-grow-y { from { transform: scaleY(0); } to { transform: scaleY(1); } }
@keyframes gh-check { 0% { transform: scale(0); background: #E5E7EB; } 60% { transform: scale(1.15); } 100% { transform: scale(1); } }
@keyframes gh-eq { 0%, 100% { transform: scaleY(0.35); } 50% { transform: scaleY(1); } }
@keyframes gh-breathe { 0%, 100% { box-shadow: 0 0 0 0 rgba(255,255,255,0.45); } 50% { box-shadow: 0 0 0 14px rgba(255,255,255,0); } }
@keyframes gh-type { from { width: 0; } to { width: calc(var(--n) * 1ch); } }
@keyframes gh-caret { 0%, 49% { opacity: 1; } 50%, 100% { opacity: 0; } }
@keyframes gh-shape { 0% { opacity: 0; transform: scale(0.3) rotate(calc(var(--r) - 25deg)); } 70% { opacity: 1; transform: scale(1.06) rotate(var(--r)); } 100% { transform: scale(1) rotate(var(--r)); } }
@keyframes gh-cursor { from { opacity: 0; transform: translate(70px, 90px); } 30% { opacity: 1; } to { opacity: 1; transform: translate(0, 0); } }
@keyframes gh-wire { from { stroke-dashoffset: 940; } to { stroke-dashoffset: 0; } }
@keyframes gh-switch { from { transform: rotate(-28deg); } to { transform: rotate(0); } }
@keyframes gh-bulb { to { fill: #FFD24D; filter: drop-shadow(0 0 14px rgba(245,158,11,0.75)); } }
@keyframes gh-photo { from { transform: scale(1.08); } to { transform: scale(1); } }
@keyframes gh-mark { from { transform: scaleX(0); } to { transform: scaleX(1); } }

.gh .gh-fill { transform-origin: left; animation-name: gh-fill; animation-timing-function: linear; animation-fill-mode: both; }

.gh-on .gh-photo { animation: gh-photo 7600ms cubic-bezier(0.25,1,0.5,1) both; }
.gh-on .gh-rise { animation: gh-rise 760ms cubic-bezier(0.16,1,0.3,1) var(--d, 0ms) both; }
.gh-on .gh-mark { transform-origin: left; animation: gh-mark 620ms cubic-bezier(0.23,1,0.32,1) 380ms both; }
.gh-on .gh-pop { animation: gh-pop 720ms cubic-bezier(0.16,1,0.3,1) var(--d, 0ms) both; }
.gh-on .gh-pop-sm { animation: gh-pop-sm 420ms cubic-bezier(0.23,1,0.32,1) var(--d, 0ms) both; }
.gh-on .gh-slide-in { animation: gh-slide-in 640ms cubic-bezier(0.16,1,0.3,1) var(--d, 0ms) both; }
.gh-on .gh-fade { animation: gh-fade 400ms ease-out var(--d, 0ms) both; }
.gh-on .gh-grow-x { transform: scaleX(var(--to, 1)); animation: gh-grow-x 2200ms cubic-bezier(0.33,1,0.68,1) var(--d, 0ms) both; }
.gh-on .gh-grow-y { animation: gh-grow-y 620ms cubic-bezier(0.16,1,0.3,1) var(--d, 0ms) both; }
.gh-on .gh-check { animation: gh-check 420ms cubic-bezier(0.23,1,0.32,1) var(--d, 0ms) both; }
.gh-on .gh-eq { animation: gh-eq 900ms ease-in-out var(--d, 0ms) infinite; }
.gh-on .gh-breathe { animation: gh-breathe 2200ms ease-out 900ms infinite; }
.gh-on .gh-type { animation: gh-type calc(var(--n) * 22ms) steps(var(--n)) var(--d, 0ms) both; }
.gh-on .gh-caret { animation: gh-caret 1s steps(1) infinite; }
.gh-on .gh-shape { animation: gh-shape 620ms cubic-bezier(0.23,1,0.32,1) var(--d, 0ms) both; }
.gh-on .gh-cursor { animation: gh-cursor 900ms cubic-bezier(0.45,0,0.2,1) var(--d, 0ms) both; }
.gh-on .gh-wire { stroke-dasharray: 940; animation: gh-wire 1300ms cubic-bezier(0.65,0,0.35,1) var(--d, 0ms) both; }
.gh-on .gh-switch { transform-box: fill-box; transform-origin: left center; animation: gh-switch 380ms cubic-bezier(0.23,1,0.32,1) var(--d, 0ms) both; }
.gh-on .gh-bulb { animation: gh-bulb 500ms ease-out var(--d, 0ms) both; }
.gh-on .gh-rays { animation: gh-fade 400ms ease-out var(--d, 0ms) both; }

.gh-shape { transform: rotate(var(--r, 0deg)); }
.gh-grow-x { transform: scaleX(var(--to, 1)); }
.gh-wire { stroke-dasharray: 940; }
.gh-switch { transform-box: fill-box; transform-origin: left center; }

@media (prefers-reduced-motion: reduce) {
  .gh-on .gh-photo, .gh-on .gh-rise, .gh-on .gh-mark, .gh-on .gh-pop, .gh-on .gh-pop-sm, .gh-on .gh-slide-in, .gh-on .gh-fade,
  .gh-on .gh-grow-x, .gh-on .gh-grow-y, .gh-on .gh-check, .gh-on .gh-eq, .gh-on .gh-breathe, .gh-on .gh-type,
  .gh-on .gh-caret, .gh-on .gh-shape, .gh-on .gh-cursor, .gh-on .gh-wire, .gh-on .gh-switch, .gh-on .gh-rays { animation: none; }
  .gh-on .gh-type { width: calc(var(--n) * 1ch); }
  .gh-on .gh-bulb { fill: #FFD24D; }
  .gh, .gh * { transition-duration: 0ms !important; }
}
`;

export default GuestHero;
