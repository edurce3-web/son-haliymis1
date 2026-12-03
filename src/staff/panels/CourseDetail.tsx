import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { staffApi, PERMISSIONS as P } from '../staffApi';
import { ago, dateOnly, dateTime, duration, go, money, number, useDebounced, readable, useLoad, usePanel, COURSE_STATE, KIND, LANGUAGE, LESSON_STATE } from '../panel';
import {
    Block, Body, Button, Cover, DeleteBox, Empty, ErrorBox, Figures, LinkButton, Loading, Meter, Notice, Pager, Person, Picker, ReasonBox,
    Rows, SearchBox, Tabs, Tag, TextLink, TONE,
} from '../ui';
import { SplitBar } from '../charts';
import CourseEditForm from './CourseEditForm';
import { GiftBox, KindTag, ProgressList, RevokeBox, WatchSummary } from './shared';

const HLSVideoPlayer = lazy(() => import('@/components/video/HLSVideoPlayer'));

const REJECT_REASONS = [
    'Ses kalitesi düşük, yeniden kayıt gerekiyor.',
    'Bazı derslerin videosu eksik ya da açılmıyor.',
    'Kapak görseli uygun değil.',
    'Açıklama çok kısa, kursta ne öğretildiği anlaşılmıyor.',
    'Ders içeriği başka bir kaynaktan alınmış.',
];

const CourseDetail: React.FC<{ id: number; tab: string }> = ({ id, tab }) => {
    const { can, refreshCounts } = usePanel();
    const { data, error, reload } = useLoad(() => staffApi.catalogCourse(id), [id]);
    const [ask, setAsk] = useState<null | 'approved' | 'rejected' | 'taken_down' | 'delete' | 'edit'>(null);

    if (error && !data) return <Body><ErrorBox message={error} onRetry={reload} /></Body>;
    if (!data) return <Body><Loading rows={6} /></Body>;

    const { course, metrics } = data;
    const state = COURSE_STATE[course.state];
    const money_ = can(P.FINANCE_VIEW);

    const changed = () => { setAsk(null); reload(); refreshCounts(); };
    const decide = async (decision: string, note: string) => {
        await staffApi.decideCourse(id, decision, note);
        toast.success(decision === 'approved' ? 'Kurs yayında, eğitmene mail gitti' : decision === 'rejected' ? 'Kurs reddedildi, eğitmene mail gitti' : 'Kurs kaldırıldı, eğitmene mail gitti');
        changed();
    };

    const tabs = [
        { value: '', label: 'Genel' },
        { value: 'dersler', label: 'Dersler', count: metrics.lessons },
        ...(can(P.USER_VIEW) ? [{ value: 'ogrenciler', label: 'Öğrenciler', count: metrics.students }] : []),
        ...(money_ ? [{ value: 'satislar', label: 'Satışlar', count: metrics.sales }] : []),
        { value: 'yorumlar', label: 'Yorumlar', count: course.review_count },
        { value: 'gecmis', label: 'Geçmiş' },
    ];
    const current = tabs.some(t => t.value === tab) ? tab : '';

    return (
        <>
            <header className="bg-[#B2F0C8] px-4 sm:px-8 lg:px-10 pt-6 pb-8 text-[#0A2A1A]">
                <a href="#/kurslar" className="inline-block text-[14.5px] font-bold hover:underline underline-offset-4">Bütün kurslara dön</a>
                <div className="mt-4 grid grid-cols-1 gap-7 lg:grid-cols-[320px_minmax(0,1fr)]">
                    <Cover id={course.course_id} title={course.title} image={course.image_path} className="w-full max-w-[420px] lg:max-w-none aspect-video" />
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <Tag tone={state?.tone}>{state?.label}</Tag>
                            <span className="text-[14.5px] font-semibold">{state?.means}</span>
                        </div>
                        <h1 className="mt-3 text-[28px] sm:text-[36px] leading-[1.1] font-extrabold tracking-[-0.03em] text-balance">{course.title}</h1>
                        <p className="mt-3 text-[15.5px] font-medium">
                            <a href={`#/kisiler/${course.instructor_id}`} className="font-extrabold hover:underline underline-offset-4">{course.instructor_name || 'Eğitmeni yok'}</a>
                            {`, ${[course.category_name, course.subcategory_name].filter(Boolean).join(' / ') || 'kategorisiz'}, ${course.price > 0 ? money(course.price) : 'ücretsiz'}`}
                        </p>
                        <p className="mt-1 text-[14.5px] text-[#134D30]">
                            {[
                                `Açıldı: ${dateOnly(course.created_at)}`,
                                course.published_at && `Yayınlandı: ${dateOnly(course.published_at)}`,
                                course.reviewed_at && `Son karar: ${dateOnly(course.reviewed_at)}${course.reviewed_by_name ? ` (${course.reviewed_by_name})` : ''}`,
                            ].filter(Boolean).join(', ')}
                        </p>

                        <div className="mt-6 flex flex-wrap gap-2">
                            {['pending', 'rejected', 'taken_down', 'paused'].includes(course.state) && (
                                <Button variant="dark" onClick={() => setAsk('approved')}>{course.state === 'pending' ? 'Onayla ve yayınla' : 'Yayına al'}</Button>
                            )}
                            {course.state === 'pending' && <Button variant="danger" onClick={() => setAsk('rejected')}>Reddet</Button>}
                            {['live', 'paused'].includes(course.state) && can(P.CONTENT_TAKEDOWN) && <Button variant="danger" onClick={() => setAsk('taken_down')}>Yayından kaldır</Button>}
                            <Button variant="white" onClick={() => setAsk('edit')}>Bilgilerini düzenle</Button>
                            <LinkButton variant="white" external href={`https://edurce.com/course/${course.slug || course.course_id}`}>Sitede aç</LinkButton>
                            {can(P.CONTENT_DELETE) && <Button variant="danger" onClick={() => setAsk('delete')}>Kalıcı sil</Button>}
                        </div>
                    </div>
                </div>

                {ask === 'approved' && (
                    <ReasonBox
                        title="Kurs yayına alınsın mı?" confirmLabel="Onayla ve yayınla" minLength={0}
                        note={data.checks.some((c: any) => !c.ok)
                            ? `Dikkat: ${data.checks.filter((c: any) => !c.ok).map((c: any) => c.text).join(', ')}. Yine de yayınlayabilirsin. Eğitmene mail gider.`
                            : 'Kontrol listesinde eksik yok. Eğitmene mail gider.'}
                        onCancel={() => setAsk(null)} onConfirm={n => decide('approved', n)}
                    />
                )}
                {ask === 'rejected' && (
                    <ReasonBox
                        danger title="Kurs neden onaylanmıyor?" confirmLabel="Reddet" suggestions={REJECT_REASONS}
                        note="Yazdığın sebep eğitmene mail olarak aynen gider. Eğitmen düzeltip yeniden gönderebilir."
                        onCancel={() => setAsk(null)} onConfirm={n => decide('rejected', n)}
                    />
                )}
                {ask === 'taken_down' && (
                    <ReasonBox
                        danger title="Kurs neden yayından kaldırılıyor?" confirmLabel="Yayından kaldır" suggestions={['Telif şikâyeti doğrulandı.', 'Yanıltıcı içerik var.', 'Kurallara aykırı içerik var.']}
                        note="Kurs satıştan kalkar. Önceden alanlar izlemeye devam eder. Sebep eğitmene mail olarak gider."
                        onCancel={() => setAsk(null)} onConfirm={n => decide('taken_down', n)}
                    />
                )}
                {ask === 'delete' && (
                    <DeleteBox
                        title={`"${course.title}" kalıcı silinsin mi?`}
                        warning="Kurs, dersleri ve videoları silinir. Kayıtlı öğrenciler giremez. Geri alınamaz."
                        confirmLabel="Kursu kalıcı sil"
                        loadCheck={() => staffApi.courseDeleteCheck(id)}
                        onCancel={() => setAsk(null)}
                        onConfirm={async n => { await staffApi.deleteCourse(id, n); toast.success('Kurs silindi'); refreshCounts(); go('kurslar'); }}
                    />
                )}
                {ask === 'edit' && <div className="mt-4"><CourseEditForm course={course} onCancel={() => setAsk(null)} onSaved={() => { toast.success('Kurs güncellendi'); changed(); }} /></div>}
            </header>

            <section className="bg-white px-4 sm:px-8 lg:px-10 py-7 text-[#0A2A1A]">
                <Figures items={[
                    { label: 'öğrenci', value: number(metrics.students), sub: metrics.grants > 0 ? `${metrics.grants} hediye` : undefined },
                    { label: 'ortalama ilerleme', value: `%${metrics.progress}`, sub: `${metrics.started} kişi başladı` },
                    { label: 'bitiren', value: number(metrics.finished), sub: `${metrics.certificates} sertifika` },
                    { label: 'izlenen süre', value: duration(metrics.watched_seconds), sub: metrics.last_watch ? `son ${ago(metrics.last_watch)}` : undefined },
                    money_ && { label: 'satış', value: money(metrics.revenue), sub: metrics.sales > 0 ? `${number(metrics.sales)} adet, son ${ago(metrics.last_sale)}` : undefined },
                    { label: 'puan', value: course.review_count > 0 ? course.rating.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : 'yok', sub: course.review_count > 0 ? `${course.review_count} yorum` : 'yorum yazılmamış' },
                ]} />
            </section>

            <Body>
                <Tabs value={current} onChange={v => go(`kurslar/${id}${v ? '/' + v : ''}`)} options={tabs} />
                {current === '' && <General data={data} id={id} />}
                {current === 'dersler' && <Lessons data={data} onChanged={reload} />}
                {current === 'ogrenciler' && <Students id={id} course={course} onChanged={reload} />}
                {current === 'satislar' && <Sales id={id} />}
                {current === 'yorumlar' && <Reviews id={id} />}
                {current === 'gecmis' && <History items={data.history} />}
            </Body>
        </>
    );
};

// ── Genel ───────────────────────────────────────────────────────────────────

const LEVEL: Record<string, string> = { beginner: 'Başlangıç', intermediate: 'Orta', advanced: 'İleri', all: 'Tüm seviyeler' };

const General: React.FC<{ data: any; id: number }> = ({ data, id }) => {
    const { course, metrics, checks } = data;
    const missing = checks.filter((c: any) => !c.ok).length;
    const parts = [
        { key: 'paid', value: metrics.paid }, { key: 'free', value: metrics.free },
        { key: 'grant', value: metrics.grants }, { key: 'unpaid', value: metrics.unpaid },
    ];
    return (
        <>
            {course.review_note && ['rejected', 'taken_down'].includes(course.state) && (
                <Notice tone="danger" title={course.state === 'rejected' ? 'Reddedilme sebebi' : 'Kaldırılma sebebi'}>{course.review_note}</Notice>
            )}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
                <Block title="Yayına hazır mı?" hint={missing ? `${missing} eksik var.` : 'Her şey tamam.'} actions={<TextLink to={`kurslar/${id}/dersler`}>Dersleri aç</TextLink>}>
                    <ul className="space-y-[3px]">
                        {checks.map((c: any) => (
                            <li key={c.text} className="flex items-center justify-between gap-4 bg-[#F6F7F8] px-4 py-3">
                                <span className="text-[15px] font-semibold">{c.text}</span>
                                <Tag tone={c.ok ? 'ok' : 'danger'}>{c.ok ? 'Tamam' : 'Eksik'}</Tag>
                            </li>
                        ))}
                    </ul>
                </Block>

                <div className="space-y-4">
                    <Block title="Öğrenciler kursa nasıl girdi?" actions={metrics.students > 0 ? <TextLink to={`kurslar/${id}/ogrenciler`}>Öğrencileri aç</TextLink> : undefined}>
                        {metrics.students === 0 ? <p className="text-[15px] text-[#5B6570]">Henüz öğrenci yok.</p> : (
                            <SplitBar parts={parts.filter(p => p.value > 0).map(p => ({ key: p.key, label: KIND[p.key].label, value: p.value, color: TONE[KIND[p.key].tone].solid, onClick: () => go(`kurslar/${id}/ogrenciler?kind=${p.key === 'unpaid' ? 'problem' : p.key}`) }))} />
                        )}
                        {metrics.unpaid > 0 && <p className="mt-3 text-[14.5px] font-bold text-[#84190B]">{metrics.unpaid} kişinin onaylı ödemesi yok. Öğrenciler sekmesinden kontrol et.</p>}
                    </Block>

                    <Block title="Bilgiler">
                        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 text-[15px]">
                            {[
                                ['Seviye', LEVEL[course.level] || course.level || 'Seçilmemiş'],
                                ['Dil', LANGUAGE[course.language] || course.language || 'Seçilmemiş'],
                                ['Toplam süre', duration(data.lessons.reduce((s: number, l: any) => s + (Number(l.duration_seconds) || 0), 0))],
                                ['Eğitmenin e-postası', course.instructor_email || 'Yok'],
                                ['Paketleri', data.bundles.length ? data.bundles.map((b: any) => b.title).join(', ') : 'Pakette değil'],
                                ['Silinmiş ama izlenen ders', metrics.hiddenLessons || 'Yok'],
                            ].map(([k, v]) => (
                                <div key={k as string} className="min-w-0">
                                    <dt className="text-[14px] text-[#5B6570]">{k}</dt>
                                    <dd className="mt-0.5 font-bold break-words">{v}</dd>
                                </div>
                            ))}
                        </dl>
                    </Block>
                </div>
            </div>

            <Block title="Açıklama">
                {course.short_description && <p className="text-[16px] font-bold mb-2 max-w-[75ch]">{course.short_description}</p>}
                <p className="text-[15.5px] leading-relaxed text-[#374151] whitespace-pre-line max-w-[75ch]">{course.description || 'Açıklama yazılmamış.'}</p>
            </Block>

            {data.coupons.length > 0 && (
                <Block title="Kuponlar">
                    <ul className="space-y-[3px]">
                        {data.coupons.map((c: any) => (
                            <li key={c.coupon_id} className="flex flex-wrap items-center gap-x-6 gap-y-1 bg-[#F6F7F8] px-4 py-3 text-[15px]">
                                <span className="font-extrabold tracking-wide">{c.code}</span>
                                <span>{money(c.discount_price)}</span>
                                <span className="text-[#5B6570]">{c.used_count}{c.usage_limit ? ` / ${c.usage_limit}` : ''} kez kullanıldı</span>
                                {c.expires_at && <span className="text-[#5B6570]">son gün {dateOnly(c.expires_at)}</span>}
                                <Tag tone={c.is_active ? 'ok' : 'neutral'}>{c.is_active ? 'Açık' : 'Kapalı'}</Tag>
                            </li>
                        ))}
                    </ul>
                </Block>
            )}
        </>
    );
};

// ── Dersler ─────────────────────────────────────────────────────────────────

const Lessons: React.FC<{ data: any; onChanged: () => void }> = ({ data, onChanged }) => {
    const [playing, setPlaying] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const player = useRef<HTMLDivElement>(null);

    const watch = async (lesson: any) => {
        setError(null);
        try {
            const v = await staffApi.lessonVideo(lesson.lesson_id);
            setPlaying({ ...v, lesson_id: lesson.lesson_id });
            requestAnimationFrame(() => player.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
        } catch (e: any) { setError(e.message); }
    };

    const groups = [
        ...data.sections.map((s: any) => ({ ...s, lessons: data.lessons.filter((l: any) => l.section_id === s.section_id) })),
        { section_id: 0, title: 'Bölümsüz dersler', lessons: data.lessons.filter((l: any) => !l.section_id) },
    ].filter(g => g.section_id !== 0 || g.lessons.length > 0);

    const count = (s: string) => data.lessons.filter((l: any) => l.video_state === s).length;

    if (data.lessons.length === 0) return <Empty text="Bu kursta henüz ders yok" sub="Eğitmen ders ekleyince burada görünür." />;

    let no = 0;
    return (
        <>
            <Block>
                <SplitBar parts={Object.entries(LESSON_STATE).map(([key, s]) => ({ key, label: s.label, value: count(key), color: key === 'none' ? '#C3C9D0' : TONE[s.tone].solid }))} />
            </Block>

            {error && <ErrorBox message={error} />}

            <div className={cn('grid gap-4 items-start', playing && '2xl:grid-cols-[minmax(0,1fr)_minmax(420px,44%)]')}>
                {playing && (
                    <div ref={player} className="2xl:order-2 2xl:sticky 2xl:top-[84px] bg-[#0A2A1A]">
                        <Suspense fallback={<div className="aspect-video bg-black" />}>
                            <HLSVideoPlayer key={playing.lesson_id} src={playing.url} videoType={playing.type} title={playing.title} autoPlay onRefresh={() => watch(playing)} />
                        </Suspense>
                        <div className="flex items-center justify-between gap-3 px-5 py-4">
                            <p className="text-[16px] font-extrabold text-white min-w-0 truncate">{playing.title}</p>
                            <Button variant="mint" size="sm" onClick={() => setPlaying(null)}>Kapat</Button>
                        </div>
                    </div>
                )}

                <div className="space-y-4 min-w-0">
                    {groups.map((g, gi) => (
                        <section key={g.section_id}>
                            <h2 className="bg-white px-5 sm:px-6 py-4 text-[17px] font-extrabold text-[#0A2A1A]">
                                {g.section_id ? `${gi + 1}. bölüm: ${g.title}` : g.title}
                                <span className="ml-2 text-[14.5px] font-semibold text-[#5B6570]">{g.lessons.length} ders</span>
                            </h2>
                            <Rows className="mt-[3px]">
                                {g.lessons.map((l: any) => {
                                    no += 1;
                                    return <LessonRow key={l.lesson_id} l={l} no={no} active={playing?.lesson_id === l.lesson_id} onWatch={() => watch(l)} onChanged={onChanged} />;
                                })}
                            </Rows>
                        </section>
                    ))}
                </div>
            </div>
        </>
    );
};

const LessonRow: React.FC<{ l: any; no: number; active: boolean; onWatch: () => void; onChanged: () => void }> = ({ l, no, active, onWatch, onChanged }) => {
    const { can } = usePanel();
    const [closing, setClosing] = useState(false);
    const [busy, setBusy] = useState(false);
    const state = LESSON_STATE[l.video_state];
    const w = l.watch;
    const processing = l.video_state === 'busy' && l.job;

    const run = async (fn: () => Promise<unknown>, done: string) => {
        setBusy(true);
        try { await fn(); toast.success(done); onChanged(); } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
    };

    return (
        <div className={cn('px-5 sm:px-6 py-4', active ? 'bg-[#E1F8EA]' : 'bg-white')}>
            <div className="grid grid-cols-1 gap-x-6 gap-y-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_324px] lg:items-start">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <Tag tone={state.tone}>{state.label}</Tag>
                        {l.is_free ? <Tag tone="info">Ücretsiz izlenir</Tag> : null}
                        {l.is_taken_down ? <Tag tone="dark">Öğrenciye kapalı</Tag> : null}
                    </div>
                    <p className={cn('mt-1.5 text-[16px] font-bold', l.is_taken_down && 'text-[#84190B]')}>{no}. {l.title}</p>
                    <p className="mt-0.5 text-[14px] text-[#5B6570]">
                        {[l.duration_seconds > 0 && duration(l.duration_seconds), l.file_name, l.files > 0 && `${l.files} ek dosya`].filter(Boolean).join(', ') || 'Video yüklenmemiş'}
                    </p>
                    {l.is_taken_down && l.takedown_reason ? <p className="mt-1 text-[14px] text-[#84190B]">Kapatma sebebi: {l.takedown_reason}</p> : null}
                    {l.video_state === 'failed' && <p className="mt-1 text-[14px] text-[#84190B]">{l.error_message || 'Video işlenemedi.'} Eğitmenin yeniden yüklemesi gerekiyor.</p>}
                    {processing && (
                        <div className="mt-2 max-w-[360px]">
                            <Meter value={l.job.progress} tone="warn" label="İşlenme" />
                            <p className="text-[13.5px] text-[#5B6570]">{l.job.stage || 'Sırada'}</p>
                        </div>
                    )}
                </div>

                <div className="min-w-0">
                    {w.starters > 0 ? (
                        <>
                            <p className="text-[15px] font-bold">{w.starters} kişi izledi, {w.done} kişi bitirdi</p>
                            <Meter className="mt-1.5 max-w-[260px]" value={w.done / w.starters * 100} label="Bitirme oranı" />
                            <p className="text-[13.5px] text-[#5B6570]">toplam {duration(w.seconds)}, son {ago(w.last_at)}</p>
                        </>
                    ) : <p className="text-[14.5px] text-[#5B6570]">Henüz izleyen yok</p>}
                </div>

                <div className="flex flex-wrap xl:justify-end gap-1.5">
                    {l.video_state === 'ready' && <Button size="sm" variant="primary" onClick={onWatch}>İzle</Button>}
                    <Button size="sm" disabled={busy} onClick={() => run(() => staffApi.setLessonFree(l.lesson_id, !l.is_free), l.is_free ? 'Artık yalnız alanlar izler' : 'Ders ücretsiz izlenebilir')}>
                        {l.is_free ? 'Ücretliye çevir' : 'Ücretsiz yap'}
                    </Button>
                    {can(P.CONTENT_TAKEDOWN) && (l.is_taken_down
                        ? <Button size="sm" disabled={busy} onClick={() => run(() => staffApi.lessonTakedown(l.lesson_id, false, ''), 'Ders yeniden açıldı')}>Yeniden aç</Button>
                        : <Button size="sm" variant="danger" onClick={() => setClosing(true)}>Öğrenciye kapat</Button>)}
                </div>
            </div>
            {closing && (
                <ReasonBox
                    danger title={`"${l.title}" dersi kapatılsın mı?`} confirmLabel="Dersi kapat"
                    note="Öğrenciler dersin adını görür ama izleyemez. Kurs bitirme hesabına katılmaz. Eğitmene bildirim gider."
                    suggestions={['Telif hakkı ihlali var.', 'Ses ya da görüntü bozuk.', 'Uygunsuz içerik var.']}
                    onCancel={() => setClosing(false)}
                    onConfirm={async n => { await staffApi.lessonTakedown(l.lesson_id, true, n); toast.success('Ders öğrencilere kapatıldı'); setClosing(false); onChanged(); }}
                />
            )}
        </div>
    );
};

// ── Öğrenciler ──────────────────────────────────────────────────────────────

const Students: React.FC<{ id: number; course: any; onChanged: () => void }> = ({ id, course, onChanged }) => {
    const { can } = usePanel();
    const [f, set] = useState(() => {
        const q = new URLSearchParams(window.location.hash.split('?')[1] || '');
        return { q: '', kind: q.get('kind') || '', watch: '', sort: 'new', page: 1 };
    });
    const [text, setText] = useState('');
    const typed = useDebounced(text);
    useEffect(() => { set(x => ({ ...x, q: typed, page: 1 })); }, [typed]);
    const [gift, setGift] = useState(false);
    const { data, error, reload } = useLoad(() => staffApi.courseStudents(id, { ...f, limit: 30 }), [id, f]);
    const refresh = () => { reload(); onChanged(); };

    return (
        <>
            <Block
                title="Öğrenciler" hint="Bir öğrenciye tıkla: hangi dersi ne kadar izlediğini gör, erişimini aç ya da kapat."
                actions={course.state === 'live' && !gift ? <Button variant="primary" onClick={() => setGift(true)}>Birine hediye et</Button> : undefined}
            >
                {gift && <div className="mb-4"><GiftBox courseId={id} courseTitle={course.title} onCancel={() => setGift(false)} onDone={() => { setGift(false); refresh(); }} /></div>}
                <div className="flex flex-col md:flex-row gap-2 [&_input]:bg-[#F1F3F5] [&_select]:bg-[#F1F3F5]">
                    <SearchBox value={text} onChange={setText} placeholder="Ad ya da e-posta" className="md:max-w-[320px]" />
                    <Picker label="Kayıt türü" value={f.kind} onChange={kind => set(x => ({ ...x, kind, page: 1 }))} options={[
                        { value: '', label: 'Bütün kayıtlar' }, { value: 'paid', label: 'Satın alanlar' }, { value: 'free', label: 'Ücretsiz kayıtlar' },
                        { value: 'grant', label: 'Hediye edilenler' }, { value: 'problem', label: 'Onaylı ödemesi olmayanlar' },
                    ]} />
                    <Picker label="İzleme durumu" value={f.watch} onChange={watch => set(x => ({ ...x, watch, page: 1 }))} options={[
                        { value: '', label: 'Bütün izleme durumları' }, { value: 'none', label: 'Hiç izlemeyenler' }, { value: 'started', label: 'İzlemeye devam edenler' }, { value: 'finished', label: 'Bitirenler' },
                    ]} />
                    <Picker label="Sıralama" value={f.sort} onChange={sort => set(x => ({ ...x, sort, page: 1 }))} options={[
                        { value: 'new', label: 'Son katılan' }, { value: 'active', label: 'Son izleyen' }, { value: 'progress', label: 'En çok ilerleyen' },
                    ]} />
                </div>
            </Block>

            {error && <ErrorBox message={error} onRetry={reload} />}
            {!data ? (!error && <Loading />) : data.items.length === 0 ? <Empty text="Bu süzgece uyan öğrenci yok" /> : (
                <>
                    <Rows>{data.items.map((e: any) => <StudentRow key={e.enrollment_id} e={e} courseTitle={course.title} canManage={can(P.ACCESS_MANAGE)} onChanged={refresh} />)}</Rows>
                    <Pager page={data.page} total={data.total} limit={data.limit} onPage={page => set(x => ({ ...x, page }))} />
                </>
            )}
        </>
    );
};

const StudentRow: React.FC<{ e: any; courseTitle: string; canManage: boolean; onChanged: () => void }> = ({ e, courseTitle, canManage, onChanged }) => {
    const [open, setOpen] = useState(false);
    const [closing, setClosing] = useState(false);
    const name = `${e.first_name} ${e.last_name}`;
    return (
        <div className="bg-white">
            <div className="px-5 sm:px-6 py-4 grid grid-cols-1 gap-x-7 gap-y-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)_minmax(0,1.1fr)_210px] lg:items-center">
                <Person id={e.user_id} name={name} image={e.profile_image_path} sub={e.email} />
                <div className="min-w-0">
                    <KindTag e={e} />
                    <p className="mt-1 text-[14px] text-[#5B6570]">{dateOnly(e.enrollment_date)} katıldı</p>
                    {['unverified', 'unpaid'].includes(e.kind) && <p className="mt-0.5 text-[13.5px] font-semibold text-[#84190B]">{KIND[e.kind].means}</p>}
                    {e.kind === 'grant' && e.grant_note && <p className="mt-0.5 text-[13.5px] text-[#5B6570]">{e.grant_note}</p>}
                </div>
                <WatchSummary e={e} />
                <div className="flex flex-wrap xl:justify-end gap-1.5">
                    <Button size="sm" onClick={() => setOpen(o => !o)}>{open ? 'Gizle' : 'Dersleri gör'}</Button>
                    {canManage && <Button size="sm" variant="danger" onClick={() => setClosing(true)}>Erişimi kapat</Button>}
                </div>
            </div>
            {closing && <div className="px-5 sm:px-6 pb-5"><RevokeBox e={e} who={name} course={courseTitle} onCancel={() => setClosing(false)} onDone={() => { setClosing(false); onChanged(); }} /></div>}
            {open && <div className="px-5 sm:px-6 py-5 bg-[#E9ECEF]"><ProgressList userId={e.user_id} courseId={e.course_id} canEdit onChanged={onChanged} /></div>}
        </div>
    );
};

// ── Satışlar, yorumlar, geçmiş ──────────────────────────────────────────────

const Sales: React.FC<{ id: number }> = ({ id }) => {
    const [page, setPage] = useState(1);
    const { data, error, reload } = useLoad(() => staffApi.courseSales(id, { page, limit: 40 }), [id, page]);
    if (error) return <ErrorBox message={error} onRetry={reload} />;
    if (!data) return <Loading />;
    if (data.items.length === 0) return <Empty text="Bu kursun onaylı satışı yok" sub="Yalnız PayTR'nin onayladığı ödemeler satış sayılır." />;
    return (
        <>
            <Rows>
                {data.items.map((s: any) => (
                    <div key={s.order_item_id} className="bg-white px-5 sm:px-6 py-4 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_120px] sm:items-center">
                        <Person id={s.user_id} name={s.name || 'Silinmiş kişi'} image={s.profile_image_path} sub={s.email} />
                        <p className="text-[14px] text-[#5B6570]">{dateTime(s.sold_at)}<span className="block break-all">Sipariş {s.merchant_oid}</span></p>
                        <div className="sm:text-right">
                            <p className="text-[18px] font-extrabold tabular-nums">{money(s.price)}</p>
                            {!s.has_access && <Tag tone="danger">Kursu kapalı</Tag>}
                        </div>
                    </div>
                ))}
            </Rows>
            <Pager page={data.page} total={data.total} limit={data.limit} onPage={setPage} />
        </>
    );
};

const Reviews: React.FC<{ id: number }> = ({ id }) => {
    const { can } = usePanel();
    const { data, error, reload } = useLoad(() => staffApi.courseReviews(id), [id]);
    const [hiding, setHiding] = useState(0);
    if (error) return <ErrorBox message={error} onRetry={reload} />;
    if (!data) return <Loading />;
    if (data.items.length === 0) return <Empty text="Bu kursa henüz yorum yazılmamış" />;
    return (
        <Rows>
            {data.items.map((v: any) => (
                <div key={v.review_id} className={cn('px-5 sm:px-6 py-5', v.is_hidden ? 'bg-white/60' : 'bg-white')}>
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="min-w-0">
                            <Person id={v.user_id} name={v.name || 'Silinmiş kişi'} image={v.profile_image_path} sub={ago(v.created_at)} />
                            <p className="mt-3 text-[15.5px] leading-relaxed max-w-[75ch]">{v.comment || 'Yazı yazmamış.'}</p>
                            <div className="mt-2 flex gap-1.5">
                                {v.is_hidden ? <Tag tone="dark">Gizli</Tag> : null}
                                {v.report_count > 0 && <Tag tone="warn">{v.report_count} şikâyet</Tag>}
                            </div>
                        </div>
                        <div className="flex sm:flex-col sm:items-end gap-3 shrink-0">
                            <p className="text-[26px] leading-none font-extrabold">{v.rating}<span className="text-[15px] font-bold text-[#5B6570]"> / 5</span></p>
                            {can(P.REPORT_HANDLE) && (v.is_hidden
                                ? <Button size="sm" onClick={async () => { await staffApi.hideReview(v.review_id, false, ''); reload(); }}>Geri göster</Button>
                                : <Button size="sm" variant="danger" onClick={() => setHiding(v.review_id)}>Gizle</Button>)}
                        </div>
                    </div>
                    {hiding === v.review_id && (
                        <ReasonBox danger title="Yorum neden gizleniyor?" confirmLabel="Yorumu gizle" suggestions={['Hakaret içeriyor.', 'Reklam yapıyor.', 'Kursla ilgisi yok.']}
                            onCancel={() => setHiding(0)} onConfirm={async n => { await staffApi.hideReview(v.review_id, true, n); setHiding(0); reload(); }} />
                    )}
                </div>
            ))}
        </Rows>
    );
};

const History: React.FC<{ items: any[] }> = ({ items }) => items.length === 0
    ? <Empty text="Bu kursta henüz işlem yapılmamış" />
    : (
        <Rows>
            {items.map((h, i) => (
                <div key={i} className="bg-white px-5 sm:px-6 py-4 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-[170px_minmax(0,1fr)_160px]">
                    <p className="text-[14px] text-[#5B6570]">{dateTime(h.created_at)}</p>
                    <p className="text-[15px] font-semibold">{readable(h.summary)}</p>
                    <p className="text-[14px] text-[#5B6570]">{h.actor_name || 'Sistem'}</p>
                </div>
            ))}
        </Rows>
    );

export default CourseDetail;
