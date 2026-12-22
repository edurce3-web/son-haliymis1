import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { API_BASE_URL } from '@/lib/api';
import { useSeo } from '@/hooks/useSeo';
import { cn } from '@/lib/utils';
import { SlidersHorizontal, X, ChevronDown, Check, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import CatalogFilters, { type CatalogFacets, type FilterState, type FacetCategory } from './CatalogFilters';
import { type CatalogCourse } from './CatalogCourseCard';
import { MiniCourseCard } from './MiniCourseCard';
import { useCategoryNav } from '@/hooks/useCategoryNav';
import { useOwnedCourses } from '@/hooks/useOwnedCourses';
import { CATEGORY_TREE } from '@/data/categoryTree';
import { BundleStrip, InstructorRow, useCatalogBundles, useRelatedTopics } from './CatalogShowcase';

interface CategoryRef {
    category_id: number;
    name: string;
    slug: string;
    description?: string;
}

interface CatalogResponse {
    courses: CatalogCourse[];
    category: CategoryRef | null;
    subcategory: CategoryRef | null;
    subcategories: FacetCategory[];
    facets: CatalogFacets;
    pagination: { page: number; limit: number; total: number; totalPages: number };
    sort: string;
    seo: {
        title: string; description: string; robots: string; canonical: string;
        prev: string | null; next: string | null;
        breadcrumbs: Array<{ name: string; url: string }>;
        jsonLd: unknown[];
    };
}

const SORT_OPTIONS = [
    { value: 'relevance', label: 'En ilgili' },
    { value: 'popular', label: 'Popüler' },
    { value: 'rating', label: 'En yüksek puan' },
    { value: 'newest', label: 'En yeni' },
    { value: 'price_asc', label: 'Ucuzdan pahalıya' },
    { value: 'price_desc', label: 'Pahalıdan ucuza' },
];

interface Props {
    /** 'search' = /search, 'category' = /courses/:slug */
    mode: 'search' | 'category';
    categorySlug?: string;
    subcategorySlug?: string;
}

export const CatalogPage: React.FC<Props> = ({ mode, categorySlug, subcategorySlug }) => {
    const [searchParams, setSearchParams] = useSearchParams();

    const [data, setData] = useState<CatalogResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [notFound, setNotFound] = useState(false);
    const [showMobileFilters, setShowMobileFilters] = useState(false);

    // Sahip olunan ve sepetteki kurslar — kartın doğru butonu göstermesi için
    const { ownedIds, cartIds, progressById } = useOwnedCourses();

    // URL tek gerçek kaynak: filtreler adres çubuğunda durur ki sayfa
    // paylaşılabilsin, geri tuşu çalışsın ve arama motoru varyantları görsün.
    const query = searchParams.get('q') || '';
    const page = Math.max(1, parseInt(searchParams.get('page') || '1') || 1);
    const sort = searchParams.get('sort') || '';

    const filters: FilterState = useMemo(() => ({
        levels: (searchParams.get('level') || '').split(',').filter(Boolean),
        minRating: parseFloat(searchParams.get('minRating') || '0') || 0,
        freeOnly: searchParams.get('free') === '1',
    }), [searchParams]);

    // Kategori ağacı — yan çubuk ve alt kategori şeridi bunu kullanır.
    // Katalog yanıtındaki facet'lerden ayrı: facet'ler aktif filtreye göre
    // daralır, bu ise her zaman tüm kategorileri verir.
    const { data: navData } = useCategoryNav();
    const navCategories = navData?.categories || [];

    const updateParams = useCallback((changes: Record<string, string | null>, resetPage = true) => {
        const next = new URLSearchParams(searchParams);
        for (const [key, value] of Object.entries(changes)) {
            if (value === null || value === '') next.delete(key);
            else next.set(key, value);
        }
        if (resetPage) next.delete('page');
        setSearchParams(next, { replace: false });
    }, [searchParams, setSearchParams]);

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            setLoading(true);
            setNotFound(false);
            try {
                const params = new URLSearchParams();
                if (query) params.set('q', query);
                if (categorySlug) params.set('category', categorySlug);
                if (subcategorySlug) params.set('subcategory', subcategorySlug);
                if (filters.levels.length) params.set('level', filters.levels.join(','));
                if (filters.minRating) params.set('minRating', String(filters.minRating));
                if (filters.freeOnly) params.set('free', '1');
                if (sort) params.set('sort', sort);
                if (page > 1) params.set('page', String(page));
                params.set('limit', '36');

                const token = localStorage.getItem('token');
                const res = await fetch(`${API_BASE_URL}/catalog?${params.toString()}`, {
                    headers: token ? { Authorization: `Bearer ${token}` } : {},
                });

                if (res.status === 404) {
                    if (!cancelled) { setNotFound(true); setData(null); }
                    return;
                }
                if (!res.ok) throw new Error('Katalog alınamadı');

                const json = await res.json();
                if (!cancelled) setData(json);
            } catch {
                if (!cancelled) setData(null);
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        load();
        return () => { cancelled = true; };
    }, [query, categorySlug, subcategorySlug, filters, sort, page]);

    // Sayfa değişince listenin başına dön — filtre değiştirince kullanıcı
    // sonuçların ortasında kalmasın
    useEffect(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, [page]);

    useSeo(data?.seo, [data?.seo?.canonical, data?.seo?.title]);

    const facets = data?.facets;
    const pagination = data?.pagination;
    const courses = data?.courses || [];

    /**
     * Kategori bağlantısı.
     *
     * Arama terimi bilinçli olarak taşınmıyor: kategori seçimi ile arama iki
     * ayrı gezinme yolu. Önceden ikisi birleşiyor ve "yazılım" araması bir
     * kategoriye girildiğinde de uygulanmaya devam ediyordu; kullanıcı
     * kategoriye baktığını sanarken aslında kategori içinde arama sonucu
     * görüyordu.
     */
    const categoryHref = useCallback((slug: string) => `/courses/${slug}`, []);

    const columns = useColumns();
    const topics = useRelatedTopics(query);
    const bundleSet = useCatalogBundles({
        categorySlug: data?.category?.slug,
        categoryName: data?.category?.name,
        subcategoryName: data?.subcategory?.name,
        query: data?.category ? undefined : query || undefined,
    });

    const resetFilters = () => updateParams({ level: null, minRating: null, free: null });

    /** "Tüm kurslar" — arama terimini taşımaz, katalogun tamamına gider */
    const allCoursesHref = '/courses';


    const heading = data?.subcategory?.name
        || data?.category?.name
        || (query ? `"${query}" için sonuçlar` : 'Tüm kurslar');

    const activeFilterCount =
        filters.levels.length + (filters.minRating ? 1 : 0) + (filters.freeOnly ? 1 : 0);


    if (notFound) {
        return (
            <div className="min-h-[70vh] bg-white flex items-center justify-center px-4">
                <div className="text-center max-w-md">
                    <h1 className="text-xl font-bold text-slate-900 mb-2">Kategori bulunamadı</h1>
                    <p className="text-sm text-slate-500 mb-6">
                        Aradığın kategori kaldırılmış ya da adresi değişmiş olabilir.
                    </p>
                    <Link to="/courses">
                        <Button className=" bg-[#1B7A43] hover:bg-[#16613A] font-bold">
                            Tüm kurslara göz at
                        </Button>
                    </Link>
                </div>
            </div>
        );
    }

    const activeCat = data?.category ? navCategories.find(c => c.slug === data.category!.slug) : null;
    const treeCat = data?.category ? CATEGORY_TREE.find(c => c.slug === data.category!.slug) : null;
    const description = data?.subcategory?.description
        || data?.category?.description
        || (!data?.subcategory ? treeCat?.description : null)
        || (query ? null : (!data?.category ? 'Yazılımdan tasarıma, mühendislikten iş dünyasına; alanında uzman eğitmenlerden Türkçe online kurslar.' : null));

    // Bu sayfadaki kursların eğitmenleri. Aynı adla iki hesap varsa tek
    // çip görünsün; listede aynı ismin iki kez durması bozuk görünüyordu.
    const instructors = (() => {
        const map = new Map<string, { id: number; name: string; count: number }>();
        for (const c of courses as any[]) {
            const name = String(c.instructor_name || '').trim();
            if (!c.instructor_id || !name) continue;
            const key = name.toLocaleLowerCase('tr-TR');
            const cur = map.get(key) || { id: c.instructor_id, name, count: 0 };
            cur.count += 1;
            map.set(key, cur);
        }
        return [...map.values()].sort((a, b) => b.count - a.count).slice(0, 8);
    })();

    const currentSort = data?.sort || sort || (query ? 'relevance' : 'popular');
    const sortOptions = SORT_OPTIONS.filter(o => o.value !== 'relevance' || query);
    const applyFilters = (changes: Partial<FilterState>) => updateParams({
        level: changes.levels !== undefined
            ? (changes.levels.length ? changes.levels.join(',') : null)
            : searchParams.get('level'),
        minRating: changes.minRating !== undefined
            ? (changes.minRating ? String(changes.minRating) : null)
            : searchParams.get('minRating'),
        free: changes.freeOnly !== undefined
            ? (changes.freeOnly ? '1' : null)
            : searchParams.get('free'),
    });
    const toggleLevel = (lvl: string) => applyFilters({
        levels: filters.levels.includes(lvl) ? filters.levels.filter(l => l !== lvl) : [...filters.levels, lvl],
    });

    // Paket şeridi ızgaranın ikinci satırından sonra giriyor
    const split = Math.min(courses.length, columns * 2);
    const showBundles = page === 1 && bundleSet.list.length > 0;
    const bundleTitle = query
        ? `"${query}" içeren paketler`
        : bundleSet.related ? `${data?.subcategory?.name || data?.category?.name} paketleri` : 'Paketler: birkaç kurs, tek fiyat';

    const card = (course: CatalogCourse) => {
        const id = course.course_id ?? course.id;
        return (
            <MiniCourseCard
                key={course.id}
                course={course}
                owned={ownedIds.has(id)}
                progress={progressById.get(id) ?? 0}
            />
        );
    };
    const gridClass = 'grid grid-cols-2 md:grid-cols-3 gap-x-3 sm:gap-x-5 gap-y-7 sm:gap-y-9';
    const tone = data?.category ? toneFor(data.category.slug) : null;
    const photo = data?.category ? CATEGORY_PHOTOS[data.category.slug] : null;

    // Sol listedeki bağlantılar: kategoride konular, aramada ilgili konular,
    // tüm kurslarda ana kategoriler.
    const navTitle = data?.category ? 'Konular' : query ? 'İlgili konular' : 'Kategoriler';
    const navItems: NavItem[] = activeCat
        ? [
            { key: '_all', label: 'Tüm kurslar', short: 'Tümü', to: `/courses/${activeCat.slug}`, count: activeCat.count, on: !data?.subcategory },
            ...activeCat.subcategories.map(sub => ({
                key: sub.slug,
                label: sub.name,
                to: `/courses/${activeCat.slug}/${sub.slug}`,
                count: sub.count,
                on: data?.subcategory?.slug === sub.slug,
            })),
        ]
        : data?.category
            ? []
            : query
                ? topics.map(t => ({ key: t.to, label: t.name, to: t.to }))
                : navCategories.map(c => ({ key: c.slug, label: c.name, to: `/courses/${c.slug}`, count: c.count }));
    const topicCount = activeCat?.subcategories.length || 0;

    const sideFilters = (
        <SideFilters
            facets={facets}
            filters={filters}
            onToggleLevel={toggleLevel}
            onRating={v => updateParams({ minRating: v ? String(v) : null })}
            onFree={v => updateParams({ free: v ? '1' : null })}
            onReset={resetFilters}
            activeCount={activeFilterCount}
        />
    );

    return (
        <div className="min-h-screen bg-white text-[#111827] font-jakarta">
            {/* ── Başlık bandı: kategoride kendi rengi ve fotoğrafı, aramada açık gri ── */}
            <header className="relative overflow-hidden" style={{ backgroundColor: tone || '#F5F6F8' }}>
                {photo && (
                    <div aria-hidden className="hidden md:block absolute inset-y-0 right-0 w-[46%] lg:w-[44%]">
                        <img
                            src={photo.src}
                            alt=""
                            className="absolute inset-0 w-full h-full object-cover"
                            style={{ objectPosition: photo.focus }}
                            decoding="async"
                        />
                        <div className="absolute inset-0" style={{ background: `linear-gradient(90deg, ${tone} 0%, ${tone}00 38%)` }} />
                    </div>
                )}
                <div className={cn(
                    'relative max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8',
                    photo ? 'pt-6 sm:pt-10 pb-8 sm:pb-12 md:min-h-[300px] lg:min-h-[330px] flex flex-col justify-center' : 'pt-6 sm:pt-9 pb-7 sm:pb-10'
                )}>
                    <div className={cn(photo && 'md:max-w-[52%]')}>
                        {data?.seo?.breadcrumbs && data.seo.breadcrumbs.length > 1 && (
                            <nav aria-label="Kırıntı navigasyonu" className="mb-3 sm:mb-4">
                                <ol className="flex items-center gap-1.5 text-[13px] font-semibold text-[#111827]/60 flex-wrap">
                                    {data.seo.breadcrumbs.slice(0, -1).map(b => {
                                        const path = b.url.replace(/^https?:\/\/[^/]+/, '') || '/';
                                        return (
                                            <li key={b.url} className="flex items-center gap-1.5">
                                                <Link to={path} className="hover:text-[#111827] underline-offset-4 hover:underline">{b.name}</Link>
                                                <span aria-hidden className="text-[#111827]/35">/</span>
                                            </li>
                                        );
                                    })}
                                </ol>
                            </nav>
                        )}

                        <h1 className="font-montserrat text-[32px] sm:text-[44px] lg:text-[54px] font-extrabold tracking-[-0.04em] leading-[1.04] text-balance">
                            {loading && !data ? '\u00a0' : heading}
                        </h1>
                        {description && (
                            <p className="mt-3 sm:mt-4 text-[15px] sm:text-[17px] leading-relaxed text-[#111827]/75 max-w-[56ch]">
                                {description}
                            </p>
                        )}
                        {pagination && (
                            <div className="mt-5 sm:mt-6 flex flex-wrap items-center gap-2">
                                <span className="h-9 px-4 rounded-full inline-flex items-center bg-white/75 text-[14px] font-bold tabular-nums">
                                    {pagination.total > 0 ? `${pagination.total.toLocaleString('tr-TR')} kurs` : query ? 'Sonuç bulunamadı' : 'Henüz kurs yok'}
                                </span>
                                {!data?.subcategory && topicCount > 0 && (
                                    <span className="h-9 px-4 rounded-full inline-flex items-center bg-white/45 text-[14px] font-semibold tabular-nums">
                                        {`${topicCount} konu`}
                                    </span>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </header>

            {/* Telefonda konular: tek satır, yana kayıyor */}
            {navItems.length > 0 && (
                <ChipRow items={navItems} label={navTitle} className="lg:hidden" />
            )}

            <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-8 pb-16 lg:grid lg:grid-cols-[236px_minmax(0,1fr)] lg:gap-10 xl:gap-12">
                {/* ── Sol sütun: konular ve filtreler ── */}
                <aside className="hidden lg:block">
                    <div className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto pb-6 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]">
                        {navItems.length > 0 && <SideNav title={navTitle} items={navItems} />}
                        {(courses.length > 0 || activeFilterCount > 0) && sideFilters}
                    </div>
                </aside>

                <div className="min-w-0">
                    {/* Araç çubuğu: telefonda filtre düğmesi, seçili filtreler, sağda sıralama */}
                    <div id="catalog-results" className={cn('scroll-mt-28 mb-5 sm:mb-7 flex items-center gap-2', !loading && courses.length === 0 && activeFilterCount === 0 && 'hidden')}>
                        <div className="min-w-0 flex-1 flex items-center gap-2 overflow-x-auto -my-1 py-1 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]">
                            <button
                                type="button"
                                onClick={() => setShowMobileFilters(true)}
                                className={cn(
                                    'lg:hidden shrink-0 h-10 pl-3.5 pr-4 rounded-full inline-flex items-center gap-2 text-[14px] font-bold transition-colors',
                                    activeFilterCount > 0 ? 'bg-[#1B7A43] text-white hover:bg-[#16613A]' : 'bg-[#F1F3F5] text-[#111827] hover:bg-[#E5E7EB]'
                                )}
                            >
                                <SlidersHorizontal className="w-4 h-4" />
                                Filtrele
                                {activeFilterCount > 0 && (
                                    <span className="min-w-[20px] h-5 px-1 rounded-full bg-white text-[#1B7A43] text-[11.5px] font-extrabold flex items-center justify-center tabular-nums">
                                        {activeFilterCount}
                                    </span>
                                )}
                            </button>
                            {filters.levels.map(l => (
                                <RemovableChip key={l} onRemove={() => toggleLevel(l)}>{l}</RemovableChip>
                            ))}
                            {filters.minRating > 0 && (
                                <RemovableChip onRemove={() => updateParams({ minRating: null })}>{`${filters.minRating}+ puan`}</RemovableChip>
                            )}
                            {filters.freeOnly && (
                                <RemovableChip onRemove={() => updateParams({ free: null })}>Ücretsiz</RemovableChip>
                            )}
                        </div>

                        <SortMenu options={sortOptions} value={currentSort} onChange={v => updateParams({ sort: v })} />
                    </div>

                    {/* Kurslar */}
                    {loading ? (
                        <div className={gridClass}>
                            {Array.from({ length: 6 }).map((_, i) => (
                                <div key={i} className="animate-pulse">
                                    <div className="aspect-video bg-[#F1F3F5]" />
                                    <div className="h-4 bg-[#F1F3F5] w-4/5 mt-3" />
                                    <div className="h-3 bg-[#F5F6F8] w-2/5 mt-2.5" />
                                    <div className="h-4 bg-[#F5F6F8] w-1/3 mt-4" />
                                </div>
                            ))}
                        </div>
                    ) : courses.length === 0 ? (
                        <div className="bg-[#F5F6F8] py-16 text-center px-6">
                            <h2 className="text-[22px] font-extrabold tracking-[-0.02em] mb-2">
                                {query ? `"${query}" için sonuç yok` : 'Burada henüz kurs yok'}
                            </h2>
                            <p className="text-[14px] text-[#6B7280] max-w-md mx-auto mb-5">
                                {activeFilterCount > 0
                                    ? 'Filtreleri gevşetmeyi dene; sonuçlar genişleyebilir.'
                                    : query ? 'Farklı bir kelime deneyebilir ya da kategorilere göz atabilirsin.' : 'Bu bölüme yakında yeni kurslar eklenecek.'}
                            </p>
                            <div className="flex flex-wrap gap-2 justify-center">
                                {activeFilterCount > 0 && (
                                    <button onClick={resetFilters} className="h-11 px-5 bg-white hover:bg-[#E5E7EB] text-[14px] font-bold transition-colors">Filtreleri temizle</button>
                                )}
                                <Link to="/courses" className="h-11 px-5 inline-flex items-center bg-[#1B7A43] hover:bg-[#16613A] text-white text-[14px] font-bold">
                                    Tüm kurslara göz at
                                </Link>
                            </div>
                        </div>
                    ) : (
                        <>
                            <div className={gridClass}>
                                {courses.slice(0, split).map(card)}
                                {showBundles && <BundleStrip bundles={bundleSet.list} title={bundleTitle} />}
                                {courses.slice(split).map(card)}
                            </div>

                            {pagination && pagination.totalPages > 1 && (
                                <Pagination
                                    page={pagination.page}
                                    totalPages={pagination.totalPages}
                                    onChange={p => updateParams({ page: p > 1 ? String(p) : null }, false)}
                                />
                            )}

                            {page === 1 && data?.category && (
                                <InstructorRow instructors={instructors} scope={data.subcategory?.name || data.category.name} />
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* Filtre penceresi: ekranın ortasında, telefonda alttan */}
            {showMobileFilters && (
                <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true" aria-label="Filtreler">
                    <div className="absolute inset-0 bg-black/40 animate-in fade-in duration-150" onClick={() => setShowMobileFilters(false)} />
                    <div className="relative w-full sm:max-w-[600px] max-h-[88vh] flex flex-col bg-white   shadow-[0_40px_90px_-30px_rgba(17,24,39,0.6)] animate-in fade-in zoom-in-95 duration-200">
                        <div className="flex items-center justify-between px-6 pt-5 pb-2">
                            <h2 className="text-[19px] font-extrabold">Filtrele</h2>
                            <button onClick={() => setShowMobileFilters(false)} className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[#F1F3F5]" aria-label="Kapat">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto px-6 pb-2">
                            <CatalogFilters
                                facets={facets}
                                navCategories={navCategories}
                                activeCategory={data?.category ? { name: data.category.name, slug: data.category.slug } : null}
                                allCoursesHref={allCoursesHref}
                                filters={filters}
                                onChange={applyFilters}
                                onReset={resetFilters}
                                categoryHref={categoryHref}
                                className="w-full"
                                layout="modal"
                            />
                        </div>
                        <div className="flex items-center gap-3 px-6 py-4">
                            <button
                                onClick={resetFilters}
                                disabled={activeFilterCount === 0}
                                className="h-11 px-5  text-[14px] font-bold text-[#374151] hover:bg-[#F1F3F5] disabled:opacity-40"
                            >
                                Temizle
                            </button>
                            <button
                                onClick={() => setShowMobileFilters(false)}
                                className="flex-1 h-11  bg-[#1B7A43] hover:bg-[#16613A] text-white text-[14.5px] font-bold"
                            >
                                {loading ? 'Yükleniyor…' : `${pagination?.total ?? 0} kursu göster`}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

/** Ekran genişliğine göre ızgaranın sütun sayısı (Tailwind kırılımlarıyla aynı). */
function useColumns() {
    const get = () => {
        if (typeof window === 'undefined') return 3;
        const w = window.innerWidth;
        return w >= 768 ? 3 : 2;
    };
    const [n, setN] = useState(get);
    useEffect(() => {
        const onResize = () => setN(get());
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);
    return n;
}

/** Kategori başlık bandının rengi: ana sayfa vitriniyle aynı palet. */
const CATEGORY_TONES: Record<string, string> = {
    'yazilim-teknoloji': '#FFD24D',
    'muhendislik-donanim': '#A9D8FF',
    'tasarim-gorsel-sanatlar': '#FFA48F',
    'is-dunyasi-yonetim-finans': '#DCD3FF',
    'kisisel-gelisim-kariyer': '#FFD8B8',
    'dil-akademik-hazirlik': '#C7D7FF',
    'muzik-ses-hobi': '#FFC2D9',
    'saglik-tip-yasam': '#BFE8F2',
};
const toneFor = (slug: string) => CATEGORY_TONES[slug] || '#F5F6F8';

/** Başlık bandının sağındaki fotoğraf; kenarı bandın rengine eriyor. */
const CATEGORY_PHOTOS: Record<string, { src: string; focus: string }> = {
    'yazilim-teknoloji': { src: '/hero/yazilim.webp', focus: '34% 30%' },
    'muhendislik-donanim': { src: '/hero/muhendislik.webp', focus: '58% 30%' },
    'tasarim-gorsel-sanatlar': { src: '/hero/tasarim.webp', focus: '22% 30%' },
    'is-dunyasi-yonetim-finans': { src: '/hero/egitmen.webp', focus: '46% 30%' },
    'kisisel-gelisim-kariyer': { src: '/hero/basla-2.webp', focus: '46% 35%' },
    'dil-akademik-hazirlik': { src: '/hero/basla-2.webp', focus: '46% 35%' },
    'muzik-ses-hobi': { src: '/hero/ogret.webp', focus: '24% 40%' },
    'saglik-tip-yasam': { src: '/hero/egitmen.webp', focus: '46% 30%' },
};

interface NavItem { key: string; label: string; short?: string; to: string; count?: number; on?: boolean }

/**
 * Sol sütundaki konu listesi. Hepsi birden görünmüyor: ilk yedisi açık,
 * kalanı "+N konu daha" ile açılıyor. Seçili konu gizli kısımdaysa liste
 * kendiliğinden açık geliyor.
 */
const SideNav: React.FC<{ title: string; items: NavItem[] }> = ({ title, items }) => {
    const LIMIT = 7;
    const activeIndex = items.findIndex(i => i.on);
    const [open, setOpen] = useState(activeIndex >= LIMIT);
    const hidden = items.length - LIMIT;
    const shown = open || hidden <= 1 ? items : items.slice(0, LIMIT);
    return (
        <nav aria-label={title} className="mb-9">
            <h2 className="text-[17px] font-extrabold tracking-[-0.01em] mb-3 px-3">{title}</h2>
            <ul className="space-y-0.5">
                {shown.map(it => (
                    <li key={it.key}>
                        <Link
                            to={it.to}
                            aria-current={it.on ? 'page' : undefined}
                            className={cn(
                                'min-h-10 py-2 px-3 flex items-center justify-between gap-3 text-[14.5px] leading-snug transition-colors',
                                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7A43]',
                                it.on
                                    ? 'bg-[#1B7A43] text-white font-bold'
                                    : cn('font-semibold hover:bg-[#F5F6F8]', it.count === 0 ? 'text-[#9CA3AF]' : 'text-[#374151] hover:text-[#111827]')
                            )}
                        >
                            <span>{it.label}</span>
                            {typeof it.count === 'number' && it.count > 0 && (
                                <span className={cn('text-[12.5px] font-semibold tabular-nums', it.on ? 'text-white/75' : 'text-[#9CA3AF]')}>{it.count}</span>
                            )}
                        </Link>
                    </li>
                ))}
            </ul>
            {hidden > 1 && (
                <button
                    type="button"
                    onClick={() => setOpen(v => !v)}
                    className="mt-1 h-10 px-3 inline-flex items-center gap-1.5 text-[14px] font-bold text-[#1B7A43] hover:underline underline-offset-4"
                >
                    {open ? 'Daha az göster' : `${hidden} konu daha`}
                    <ChevronDown className={cn('w-4 h-4 transition-transform duration-200', open && 'rotate-180')} />
                </button>
            )}
        </nav>
    );
};

/** Telefonda konular: tek satır, yana kayan haplar. Seçili olan görünür alana kayar. */
const ChipRow: React.FC<{ items: NavItem[]; label: string; className?: string }> = ({ items, label, className }) => {
    const ref = React.useRef<HTMLUListElement>(null);
    useEffect(() => {
        const el = ref.current?.querySelector<HTMLElement>('[aria-current="page"]');
        if (el && ref.current) ref.current.scrollLeft = el.offsetLeft - 16;
    }, [items]);
    return (
        <nav aria-label={label} className={className}>
            <ul ref={ref} className="flex gap-2 overflow-x-auto px-4 sm:px-6 pt-4 pb-1 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]">
                {items.map(it => (
                    <li key={it.key} className="shrink-0">
                        <Link
                            to={it.to}
                            aria-current={it.on ? 'page' : undefined}
                            className={cn(
                                'h-9 px-4 rounded-full inline-flex items-center text-[14px] font-bold whitespace-nowrap transition-colors',
                                it.on ? 'bg-[#1B7A43] text-white' : 'bg-[#F1F3F5] text-[#111827]'
                            )}
                        >
                            {it.short || it.label}
                        </Link>
                    </li>
                ))}
            </ul>
        </nav>
    );
};

/** Sol sütundaki filtreler: seviye, puan, fiyat. Her tıklama hemen uygulanır. */
const SideFilters: React.FC<{
    facets?: CatalogFacets | null;
    filters: FilterState;
    onToggleLevel: (level: string) => void;
    onRating: (min: number) => void;
    onFree: (on: boolean) => void;
    onReset: () => void;
    activeCount: number;
}> = ({ facets, filters, onToggleLevel, onRating, onFree, onReset, activeCount }) => {
    const levels = (facets?.levels || []).filter(l => l.count > 0 || filters.levels.includes(l.level));
    const ratings = (facets?.ratings || []).filter(r => r.count > 0 || filters.minRating === r.min);
    const free = facets?.priceRange?.freeCount || 0;
    const row = 'w-full min-h-10 py-2 px-3 flex items-center gap-3 text-left text-[14.5px] font-semibold text-[#374151] hover:bg-[#F5F6F8] hover:text-[#111827] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7A43]';
    const count = (n: number) => <span className="ml-auto text-[12.5px] font-semibold tabular-nums text-[#9CA3AF]">{n}</span>;
    const box = (on: boolean) => (
        <span aria-hidden className={cn('w-[18px] h-[18px] shrink-0 flex items-center justify-center transition-colors', on ? 'bg-[#1B7A43]' : 'bg-[#E5E7EB]')}>
            {on && <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />}
        </span>
    );
    const dot = (on: boolean) => (
        <span aria-hidden className={cn('w-[18px] h-[18px] shrink-0 rounded-full flex items-center justify-center transition-colors', on ? 'bg-[#1B7A43]' : 'bg-[#E5E7EB]')}>
            {on && <span className="w-[7px] h-[7px] rounded-full bg-white" />}
        </span>
    );

    return (
        <div className="space-y-8">
            {levels.length > 0 && (
                <section>
                    <h3 className="text-[17px] font-extrabold tracking-[-0.01em] mb-2 px-3">Seviye</h3>
                    {levels.map(l => {
                        const on = filters.levels.includes(l.level);
                        return (
                            <button key={l.level} type="button" role="checkbox" aria-checked={on} onClick={() => onToggleLevel(l.level)} className={row}>
                                {box(on)}{l.level}{count(l.count)}
                            </button>
                        );
                    })}
                </section>
            )}
            {ratings.length > 0 && (
                <section>
                    <h3 className="text-[17px] font-extrabold tracking-[-0.01em] mb-2 px-3">Puan</h3>
                    {ratings.map(r => {
                        const on = filters.minRating === r.min;
                        return (
                            <button key={r.min} type="button" role="radio" aria-checked={on} onClick={() => onRating(on ? 0 : r.min)} className={row}>
                                {dot(on)}
                                <span className="inline-flex items-center gap-1">
                                    <Star className="w-3.5 h-3.5 fill-[#F5A524] text-[#F5A524]" />
                                    {`${r.min.toLocaleString('tr-TR')} ve üzeri`}
                                </span>
                                {count(r.count)}
                            </button>
                        );
                    })}
                </section>
            )}
            {(free > 0 || filters.freeOnly) && (
                <section>
                    <h3 className="text-[17px] font-extrabold tracking-[-0.01em] mb-2 px-3">Fiyat</h3>
                    <button type="button" role="checkbox" aria-checked={filters.freeOnly} onClick={() => onFree(!filters.freeOnly)} className={row}>
                        {box(filters.freeOnly)}Ücretsiz kurslar{count(free)}
                    </button>
                </section>
            )}
            {activeCount > 0 && (
                <button type="button" onClick={onReset} className="h-10 px-3 text-[14px] font-bold text-[#1B7A43] hover:underline underline-offset-4">
                    Filtreleri temizle
                </button>
            )}
        </div>
    );
};

const RemovableChip: React.FC<{ onRemove: () => void; children: React.ReactNode }> = ({ onRemove, children }) => (
    <button
        type="button"
        onClick={onRemove}
        className="shrink-0 h-10 rounded-full inline-flex items-center gap-1.5 bg-[#1B7A43] text-white pl-4 pr-3 text-[14px] font-semibold whitespace-nowrap"
    >
        {children}
        <X className="w-3.5 h-3.5 opacity-70" />
    </button>
);

/** Sıralama: tek düğme, açılır liste. Altı sekme yerine yer kaplamıyor. */
const SortMenu: React.FC<{
    options: Array<{ value: string; label: string }>;
    value: string;
    onChange: (v: string) => void;
}> = ({ options, value, onChange }) => {
    const [open, setOpen] = useState(false);
    const ref = React.useRef<HTMLDivElement>(null);
    const current = options.find(o => o.value === value) || options[0];

    useEffect(() => {
        if (!open) return;
        const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
        const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
        document.addEventListener('mousedown', close);
        document.addEventListener('keydown', esc);
        return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
    }, [open]);

    return (
        <div ref={ref} className="relative shrink-0">
            <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={open}
                onClick={() => setOpen(v => !v)}
                className="h-10 pl-4 pr-3 rounded-full inline-flex items-center gap-1.5 text-[14px] font-bold text-[#111827] bg-[#F1F3F5] hover:bg-[#E5E7EB] transition-colors"
            >
                <span className="hidden sm:inline font-semibold text-[#6B7280]">Sırala:</span>
                {current?.label}
                <ChevronDown className={cn('w-4 h-4 text-[#6B7280] transition-transform duration-200', open && 'rotate-180')} />
            </button>
            {open && (
                <ul
                    role="listbox"
                    className="absolute right-0 top-[calc(100%+6px)] z-30 w-[220px] p-1.5  bg-white shadow-[0_20px_50px_-12px_rgba(17,24,39,0.3)] animate-in fade-in zoom-in-95 duration-150 origin-top-right"
                >
                    {options.map(o => (
                        <li key={o.value}>
                            <button
                                type="button"
                                role="option"
                                aria-selected={o.value === value}
                                onClick={() => { onChange(o.value); setOpen(false); }}
                                className={cn(
                                    'w-full h-10 px-3  flex items-center justify-between text-left text-[13.5px] transition-colors',
                                    o.value === value ? 'bg-[#F1F3F5] text-[#1B7A43] font-bold' : 'text-[#374151] font-semibold hover:bg-[#F5F6F8]'
                                )}
                            >
                                {o.label}
                                {o.value === value && <Check className="w-4 h-4" />}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};

/** Sayfa numaraları — çok sayfada "1 … 4 5 6 … 20" biçimine düşer. */
const Pagination: React.FC<{
    page: number;
    totalPages: number;
    onChange: (page: number) => void;
}> = ({ page, totalPages, onChange }) => {
    const pages = useMemo(() => {
        const out: Array<number | '…'> = [];
        const push = (n: number) => { if (!out.includes(n)) out.push(n); };

        push(1);
        if (page > 3) out.push('…');
        for (let p = Math.max(2, page - 1); p <= Math.min(totalPages - 1, page + 1); p++) push(p);
        if (page < totalPages - 2) out.push('…');
        if (totalPages > 1) push(totalPages);
        return out;
    }, [page, totalPages]);

    return (
        <nav className="flex items-center justify-center gap-1.5 mt-10" aria-label="Sayfalama">
            <button
                onClick={() => onChange(page - 1)}
                disabled={page <= 1}
                className="h-10 px-4  text-[14px] font-semibold text-[#374151] hover:bg-[#F1F3F5] disabled:opacity-30 disabled:hover:bg-transparent"
            >
                Önceki
            </button>

            {pages.map((p, i) =>
                p === '…' ? (
                    <span key={`gap-${i}`} className="px-1 text-slate-400">…</span>
                ) : (
                    <button
                        key={p}
                        onClick={() => onChange(p)}
                        aria-current={p === page ? 'page' : undefined}
                        className={cn(
                            'h-10 min-w-[40px] px-2  text-[14px] font-bold tabular-nums transition-colors',
                            p === page
                                ? 'bg-[#1B7A43] text-white'
                                : 'text-[#374151] bg-[#F5F6F8] hover:bg-[#E9ECEF]'
                        )}
                    >
                        {p}
                    </button>
                )
            )}

            <button
                onClick={() => onChange(page + 1)}
                disabled={page >= totalPages}
                className="h-10 px-4  text-[14px] font-semibold text-[#374151] hover:bg-[#F1F3F5] disabled:opacity-30 disabled:hover:bg-transparent"
            >
                Sonraki
            </button>
        </nav>
    );
};

export default CatalogPage;
