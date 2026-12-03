import React, { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { staffApi } from '../staffApi';
import { ago, money, number, useDebounced, useFilters, useLoad, usePanel, COURSE_STATE } from '../panel';
import { Body, CountTiles, Cover, Empty, ErrorBox, Loading, Meter, PageHead, Pager, Picker, Rows, SearchBox, Tag, TONE } from '../ui';
import { SplitBar } from '../charts';

const TILES = [
    { value: '', label: 'Bütün kurslar' },
    { value: 'pending', label: 'Onay bekliyor', tone: 'warn' },
    { value: 'live', label: 'Yayında', tone: 'ok' },
    { value: 'problem', label: 'Sorunlu', tone: 'danger' },
    { value: 'paused', label: 'Onaylı, kapalı', tone: 'info' },
    { value: 'rejected', label: 'Reddedildi', tone: 'danger' },
    { value: 'taken_down', label: 'Kaldırıldı', tone: 'neutral' },
    { value: 'draft', label: 'Taslak', tone: 'neutral' },
];

const EXPLAIN: Record<string, string> = {
    ...Object.fromEntries(Object.entries(COURSE_STATE).map(([k, v]) => [k, v.means])),
    problem: 'Videosu hata veren ya da yayında olduğu halde izlenecek dersi olmayan kurslar.',
};

/** Dersin durumları: hazır, işleniyor, hatalı, video yok. */
export const lessonParts = (x: { lesson_total: number; lesson_ready: number; lesson_busy: number; lesson_failed: number }) => [
    { key: 'ready', label: 'hazır', value: x.lesson_ready, color: TONE.ok.solid },
    { key: 'busy', label: 'işleniyor', value: x.lesson_busy, color: TONE.warn.solid },
    { key: 'failed', label: 'hatalı', value: x.lesson_failed, color: TONE.danger.solid },
    { key: 'none', label: 'videosuz', value: Math.max(0, x.lesson_total - x.lesson_ready - x.lesson_busy - x.lesson_failed), color: '#C3C9D0' },
];

export const lessonSentence = (x: any) => {
    if (!x.lesson_total) return 'Hiç ders yok';
    return lessonParts(x).filter(p => p.value > 0).map(p => `${p.value} ${p.label}`).join(', ');
};

const Courses: React.FC = () => {
    const { can } = usePanel();
    const money_ = can('finance.view');
    const [f, setF] = useFilters({ state: '', q: '', sort: '', page: '1' });
    const [text, setText] = useState(f.q);
    const typed = useDebounced(text);
    useEffect(() => { if (typed !== f.q) setF({ q: typed, page: '1' }); /* eslint-disable-next-line */ }, [typed]);

    const { data, error, loading, reload } = useLoad(
        () => staffApi.catalog({ state: f.state, q: f.q, sort: f.sort, page: f.page, limit: 30 }),
        [f.state, f.q, f.sort, f.page],
    );

    return (
        <>
            <PageHead title="Kurslar" desc={EXPLAIN[f.state] || 'Sitedeki bütün kurslar. Bir kursa tıkla: derslerini izle, öğrencilerini gör, onayla ya da kaldır.'}>
                <CountTiles
                    value={f.state}
                    onChange={state => setF({ state, page: '1' })}
                    options={TILES.map(t => ({ ...t, count: data?.counts?.[t.value || 'all'] ?? 0 }))}
                />
            </PageHead>

            <Body>
                <div className="flex flex-col sm:flex-row gap-2">
                    <SearchBox value={text} onChange={setText} placeholder="Kurs adı, eğitmen adı ya da e-posta" className="sm:max-w-[420px]" />
                    <Picker
                        label="Sıralama" value={f.sort || data?.sort || 'new'} onChange={sort => setF({ sort, page: '1' })}
                        options={[
                            { value: 'new', label: 'En yeni' },
                            { value: 'waiting', label: 'En uzun süredir bekleyen' },
                            { value: 'updated', label: 'Son değişen' },
                            { value: 'students', label: 'En çok öğrencisi olan' },
                            ...(money_ ? [{ value: 'revenue', label: 'En çok kazandıran' }] : []),
                            { value: 'rating', label: 'En yüksek puanlı' },
                            { value: 'title', label: 'Ada göre' },
                        ]}
                    />
                </div>

                {error && <ErrorBox message={error} onRetry={reload} />}
                {!data ? (!error && <Loading rows={6} />) : data.items.length === 0 ? (
                    <Empty
                        text={f.q ? `"${f.q}" için kurs bulunamadı` : f.state === 'pending' ? 'Onay bekleyen kurs yok' : 'Burada kurs yok'}
                        sub={f.state === 'pending' && !f.q ? 'Eğitmen bir kursu gönderince burada görünür ve menüde sayısı çıkar.' : undefined}
                    />
                ) : (
                    <div className={cn('transition-opacity', loading && 'opacity-60')}>
                        <Rows>{data.items.map((c: any) => <CourseRow key={c.course_id} c={c} showMoney={money_} />)}</Rows>
                        <Pager page={data.page} total={data.total} limit={data.limit} onPage={p => setF({ page: String(p) })} />
                    </div>
                )}
            </Body>
        </>
    );
};

const CourseRow: React.FC<{ c: any; showMoney: boolean }> = ({ c, showMoney }) => {
    const state = COURSE_STATE[c.state];
    const real = c.student_total - c.student_grants;
    return (
        <a
            href={`#/kurslar/${c.course_id}`}
            className="group block bg-white px-4 sm:px-6 py-5 hover:bg-[#EEFBF3] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1B7A43]/60"
        >
            <div className="grid grid-cols-1 gap-x-7 gap-y-4 sm:grid-cols-[148px_minmax(0,1fr)] xl:grid-cols-[148px_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_120px] xl:items-center">
                <Cover id={c.course_id} title={c.title} image={c.image_path} className="w-full sm:w-[148px] aspect-video" />

                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-2">
                        <Tag tone={state?.tone} title={state?.means}>{state?.label}</Tag>
                        {c.lesson_closed > 0 && <Tag tone="danger">{c.lesson_closed} ders kapalı</Tag>}
                    </div>
                    <p className="text-[17px] leading-snug font-extrabold tracking-[-0.01em] text-[#0A2A1A] group-hover:underline underline-offset-4">{c.title}</p>
                    <p className="mt-1 text-[14px] text-[#5B6570]">
                        {[c.instructor_name || 'Eğitmeni yok', c.category_name || 'Kategorisiz', c.price > 0 ? money(c.price) : 'Ücretsiz'].join(', ')}
                    </p>
                    {c.state === 'pending' && <p className="mt-1 text-[14px] font-bold text-[#8A5600]">{ago(c.updated_at)} gönderildi</p>}
                    {['rejected', 'taken_down'].includes(c.state) && c.review_note && <p className="mt-1 text-[14px] text-[#84190B] line-clamp-2">{c.review_note}</p>}
                </div>

                <div className="sm:col-start-2 xl:col-start-auto min-w-0">
                    <p className="text-[15px] font-bold">{c.lesson_total} ders</p>
                    <SplitBar className="mt-2 max-w-[260px]" thin legend={false} parts={lessonParts(c)} />
                    <p className={cn('mt-1.5 text-[13.5px]', c.lesson_failed > 0 ? 'font-bold text-[#A32413]' : 'text-[#5B6570]')}>{lessonSentence(c)}</p>
                </div>

                <div className="sm:col-start-2 xl:col-start-auto min-w-0">
                    <p className="text-[15px] font-bold">{real > 0 ? `${number(real)} öğrenci` : 'Öğrenci yok'}</p>
                    {c.student_total > 0
                        ? <><Meter className="mt-1.5 max-w-[240px]" value={c.avg_progress} label="Ortalama ilerleme" /><p className="text-[13.5px] text-[#5B6570]">ortalama ilerleme</p></>
                        : <p className="mt-1 text-[13.5px] text-[#5B6570]">Kayıt olan yok</p>}
                </div>

                <div className="sm:col-start-2 xl:col-start-auto xl:w-[128px] xl:text-right">
                    {showMoney && <p className="text-[18px] font-extrabold tracking-[-0.02em] text-[#0A2A1A]">{money(c.revenue)}</p>}
                    {showMoney && <p className="text-[13.5px] text-[#5B6570]">{c.sale_count > 0 ? `${number(c.sale_count)} satış` : 'satış yok'}</p>}
                    {c.review_count > 0 && <p className="mt-1 text-[14px] font-bold">{c.rating.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} puan <span className="font-medium text-[#5B6570]">({c.review_count})</span></p>}
                </div>
            </div>
        </a>
    );
};

export default Courses;
