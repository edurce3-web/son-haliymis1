import React from 'react';
import { cn } from '@/lib/utils';
import { staffApi, PERMISSIONS as P } from '../staffApi';
import { ago, duration, go, money, number, usePanel, useLoad, COURSE_STATE } from '../panel';
import { Avatar, Block, Body, Cover, ErrorBox, Figures, LinkButton, Loading, Meter, Notice, Tag, TextLink, TONE } from '../ui';
import { ColumnChart, SplitBar } from '../charts';

/** Bekleyen işler: sayı, ne olduğu ve tıklayınca açılan yer. */
const TODO: Array<{ key: string; one: string; to: string }> = [
    { key: 'pendingCourses', one: 'kurs onayını bekliyor', to: 'kurslar?state=pending' },
    { key: 'failedVideos', one: 'dersin videosu hata verdi', to: 'kurslar?state=problem' },
    { key: 'unverifiedPayments', one: 'ödemenin PayTR onayı yok', to: 'satislar?state=unverified' },
    { key: 'missingAccess', one: 'kişi ödedi ama kursu açılmadı', to: 'satislar' },
    { key: 'dueInvoices', one: 'satışın yasal faturası kesilecek', to: 'faturalar?state=pending' },
    { key: 'pendingApplications', one: 'kişi eğitmen olmak istiyor', to: 'basvurular' },
    { key: 'openReports', one: 'şikâyet cevap bekliyor', to: 'sikayetler' },
    { key: 'openAppeals', one: 'itiraz cevap bekliyor', to: 'itirazlar' },
    { key: 'openDmca', one: 'telif bildirimi var', to: 'telif' },
    { key: 'lowReviews', one: 'düşük puanlı yeni yorum var', to: 'degerlendirmeler' },
];

const StaffDashboard: React.FC = () => {
    const { staff, can } = usePanel();
    const { data, error, reload } = useLoad(() => staffApi.overview(), []);

    if (error && !data) return <Body><ErrorBox message={error} onRetry={reload} /></Body>;
    if (!data) return <Body><Loading rows={6} /></Body>;

    const todo = TODO.filter(t => data.todo[t.key] > 0);
    const total = todo.reduce((s, t) => s + data.todo[t.key], 0);
    const firstName = String(staff.name || '').split(' ')[0];
    const people = data.people;
    const seeCourses = can(P.CONTENT_REVIEW);
    const processing = Boolean(data.video && (data.video.job || data.video.queued > 0));

    return (
        <>
            <header className="bg-[#B2F0C8] px-4 sm:px-8 lg:px-10 pt-9 pb-9">
                <h1 className="text-[32px] sm:text-[42px] leading-[1.05] font-extrabold tracking-[-0.035em] text-[#0A2A1A] text-balance max-w-[22ch]">
                    {total > 0 ? `Merhaba ${firstName}, ${total} iş seni bekliyor` : `Merhaba ${firstName}, bekleyen iş yok`}
                </h1>
                <p className="mt-3 text-[16px] font-medium text-[#134D30] max-w-[60ch]">
                    {total > 0 ? 'Bir işe tıkla, o sayfa açılsın.' : 'Yeni bir kurs, şikâyet ya da sorunlu ödeme gelirse burada görünür.'}
                </p>

                {todo.length > 0 && (
                    <ul className="mt-7 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-1.5">
                        {todo.map(t => (
                            <li key={t.key}>
                                <button
                                    type="button" onClick={() => go(t.to)}
                                    className="group w-full h-full flex items-center gap-4 px-5 py-4 bg-white text-left hover:bg-[#0A2A1A] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A2A1A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#B2F0C8]"
                                >
                                    <span className="text-[34px] leading-none font-extrabold tracking-[-0.03em] text-[#1B7A43] group-hover:text-[#B2F0C8] transition-colors min-w-[1.1em]">{data.todo[t.key]}</span>
                                    <span className="text-[15.5px] leading-snug font-bold text-[#0A2A1A] group-hover:text-white transition-colors">{t.one}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </header>

            <section className="bg-white px-4 sm:px-8 lg:px-10 py-7 text-[#0A2A1A]">
                <Figures items={[
                    data.sales && { label: 'bugünkü satış', value: money(data.sales.today.amount), sub: `${data.sales.today.n} kurs` },
                    data.sales && { label: 'bu ayki satış', value: money(data.sales.month.amount), sub: `${data.sales.month.n} kurs` },
                    { label: 'bugün izleyen', value: number(people.watchingToday), sub: `7 günde ${number(people.watchingWeek)} kişi` },
                    { label: 'bugün kursa giren', value: number(people.enrolledToday), sub: `toplam ${number(people.enrollments)} kayıt` },
                    { label: 'bugün üye olan', value: number(people.newToday), sub: `toplam ${number(people.total)} üye` },
                ]} />
            </section>

            <Body>
                {data.egressPercent >= 80 && (
                    <Notice
                        tone={data.egressPercent >= 100 ? 'danger' : 'warn'}
                        title={data.egressPercent >= 100 ? `iDrive çıkış hakkı doldu (%${data.egressPercent})` : `iDrive çıkış hakkının %${data.egressPercent} kadarı doldu`}
                        action={<LinkButton href="#/depolama" variant="white">Depolamayı aç</LinkButton>}
                    >
                        {data.egressPercent >= 100 ? 'Bundan sonra inen her GB ücretli.' : 'Hak dolarsa sonrası için GB başına ücret ödenir.'}
                    </Notice>
                )}
                {data.sales && (
                    <Block title="Son 30 günün satışı" hint="PayTR'nin onayladığı ödemeler. Hediye ve ücretsiz kayıtlar sayılmaz.">
                        <ColumnChart
                            name="Son 30 günün satışı"
                            data={data.daily.map((d: any) => ({ day: d.day, value: d.amount, note: d.n ? `${d.n} satış` : '' }))}
                            format={money}
                            emptyText="Son 30 günde onaylanmış satış yok."
                        />
                    </Block>
                )}

                <div className={cn('grid gap-4', processing && 'xl:grid-cols-2')}>
                <Block title="Kursların durumu" hint={seeCourses ? 'Bir duruma tıklayınca o kurslar açılır.' : undefined}>
                    <SplitBar
                        parts={Object.entries(COURSE_STATE).map(([key, s]) => ({
                            key, label: s.label, value: data.states[key] || 0, color: TONE[s.tone].solid,
                            onClick: seeCourses ? () => go(`kurslar?state=${key}`) : undefined,
                        }))}
                    />
                </Block>

                {processing && (
                    <Block title="Şu an işlenen video" actions={<TextLink to="videolar">Bütün videolar</TextLink>}>
                        {data.video.job && (
                            <div className="max-w-[720px]">
                                <p className="text-[16px] font-bold">{data.video.job.lesson_title}</p>
                                <p className="text-[14.5px] text-[#5B6570]">{data.video.job.course_title}</p>
                                <Meter className="mt-3" value={data.video.job.progress} label="İşlenme" />
                                <p className="mt-1.5 text-[14px] text-[#5B6570]">{data.video.job.stage}</p>
                            </div>
                        )}
                        {data.video.queued > 0 && <p className="mt-3 text-[14.5px] font-semibold">Sırada {data.video.queued} video daha var.</p>}
                    </Block>
                )}
                </div>

                <div className={cn('grid grid-cols-1 gap-4', data.sales && 'xl:grid-cols-2')}>
                    {data.sales && (
                        <Block title="Son satışlar" actions={<TextLink to="satislar">Bütün satışlar</TextLink>}>
                            {data.latestSales.length === 0 ? <p className="text-[15px] text-[#5B6570]">Henüz satış yok.</p> : (
                                <ul className="space-y-4">
                                    {data.latestSales.map((s: any) => (
                                        <li key={s.order_item_id} className="flex items-center gap-4">
                                            <Cover id={s.course_id} title={s.title} image={s.image_path} className="w-[84px] h-[48px]" />
                                            <div className="min-w-0 flex-1">
                                                <a href={`#/kisiler/${s.user_id}`} className="block text-[15px] font-bold truncate hover:underline underline-offset-4">{s.name || 'Silinmiş kişi'}</a>
                                                <a href={`#/kurslar/${s.course_id}`} className="block text-[14px] text-[#5B6570] truncate hover:underline underline-offset-4">{s.title}</a>
                                            </div>
                                            <div className="text-right shrink-0">
                                                <p className="text-[16px] font-extrabold tabular-nums">{money(s.price)}</p>
                                                <p className="text-[13px] text-[#5B6570]">{ago(s.sold_at)}</p>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Block>
                    )}

                    <Block title="Son izleyenler" actions={<TextLink to="izleme">İzleme durumu</TextLink>}>
                        {data.latestWatch.length === 0 ? <p className="text-[15px] text-[#5B6570]">Henüz ders izleyen yok.</p> : (
                            <ul className="space-y-4">
                                {data.latestWatch.map((w: any) => (
                                    <li key={`${w.user_id}-${w.lesson_id}`} className="flex items-center gap-4">
                                        <Avatar id={w.user_id} name={w.name} image={w.profile_image_path} size={46} />
                                        <div className="min-w-0 flex-1">
                                            <a href={`#/kisiler/${w.user_id}`} className="block text-[15px] font-bold truncate hover:underline underline-offset-4">{w.name}</a>
                                            <p className="text-[14px] text-[#5B6570] truncate">{w.lesson_title}, <a href={`#/kurslar/${w.course_id}`} className="hover:underline underline-offset-4">{w.course_title}</a></p>
                                        </div>
                                        <div className="text-right shrink-0">
                                            {w.is_completed ? <Tag tone="ok">Bitirdi</Tag> : <p className="text-[14.5px] font-bold">{duration(w.watch_time_seconds)}</p>}
                                            <p className="mt-0.5 text-[13px] text-[#5B6570]">{ago(w.updated_at)}</p>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Block>
                </div>
            </Body>
        </>
    );
};

export default StaffDashboard;
