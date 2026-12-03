import React from 'react';
import { staffApi } from '../staffApi';
import { ago, duration, number, useLoad } from '../panel';
import { Avatar, Block, Body, Cover, Empty, ErrorBox, Figures, Loading, Meter, PageHead, Rows, Tag } from '../ui';
import { ColumnChart } from '../charts';

const Watching: React.FC = () => {
    const { data, error, reload } = useLoad(() => staffApi.watching(), []);
    const head = (
        <PageHead title="İzleme durumu" desc="Kim ne izliyor, hangi kurslar bitiriliyor, hangi dersler yarıda kalıyor. Süre yalnız video oynarken sayılır.">
            {data && (
                <Figures className="text-[#0A2A1A]" items={[
                    { label: 'bugün izleyen', value: number(data.totals.today), sub: 'kişi' },
                    { label: 'son 7 günde izleyen', value: number(data.totals.week), sub: `30 günde ${number(data.totals.month)} kişi` },
                    { label: 'toplam izlenen', value: duration(data.totals.seconds) },
                    { label: 'bitirilen ders', value: number(data.totals.lessons_done) },
                    { label: 'bitirilen kurs', value: number(data.totals.finished), sub: `${number(data.totals.enrollments)} kayıttan` },
                    { label: 'kursuna hiç başlamayan', value: number(data.totals.untouched), sub: 'kayıt' },
                ]} />
            )}
        </PageHead>
    );

    if (error && !data) return <>{head}<Body><ErrorBox message={error} onRetry={reload} /></Body></>;
    if (!data) return <>{head}<Body><Loading rows={6} /></Body></>;

    return (
        <>
            {head}
            <Body>
                <Block title="Günde bitirilen ders" hint="Son 30 gün.">
                    <ColumnChart
                        name="Günde bitirilen ders"
                        data={data.daily.map((d: any) => ({ day: d.day, value: d.n, note: d.people ? `${d.people} kişi` : '' }))}
                        format={v => `${number(v)} ders`} emptyText="Son 30 günde bitirilen ders yok."
                    />
                </Block>

                <div className="grid grid-cols-1 2xl:grid-cols-2 gap-4 items-start">
                    <section>
                        <h2 className="bg-white px-5 sm:px-6 py-4 text-[19px] font-extrabold text-[#0A2A1A]">Kurslara göre izleme</h2>
                        {data.courses.length === 0 ? <div className="mt-[3px]"><Empty text="Henüz kayıtlı öğrenci yok" /></div> : (
                            <Rows className="mt-[3px]">
                                {data.courses.map((c: any) => (
                                    <a key={c.course_id} href={`#/kurslar/${c.course_id}/ogrenciler`} className="group block bg-white px-4 sm:px-6 py-4 hover:bg-[#EEFBF3] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1B7A43]/60">
                                        <div className="grid grid-cols-1 gap-x-5 gap-y-2 sm:grid-cols-[96px_minmax(0,1.2fr)_minmax(0,1fr)] sm:items-center">
                                            <Cover id={c.course_id} title={c.title} image={c.image_path} className="w-[96px] h-[54px]" />
                                            <div className="min-w-0">
                                                <p className="text-[15.5px] leading-snug font-extrabold text-[#0A2A1A] group-hover:underline underline-offset-4">{c.title}</p>
                                                <p className="mt-0.5 text-[13.5px] text-[#5B6570]">
                                                    {`${number(c.students)} öğrenci, ${number(c.started)} başladı, ${number(c.finished)} bitirdi`}
                                                </p>
                                            </div>
                                            <div className="min-w-0">
                                                <Meter value={c.progress} label="Ortalama ilerleme" />
                                                <p className="mt-0.5 text-[13.5px] text-[#5B6570]">{c.last_at ? `${duration(c.seconds)}, son ${ago(c.last_at)}` : 'izleyen yok'}</p>
                                            </div>
                                        </div>
                                    </a>
                                ))}
                            </Rows>
                        )}
                    </section>

                    <div className="space-y-4">
                        <section>
                            <h2 className="bg-white px-5 sm:px-6 pt-4 pb-1 text-[19px] font-extrabold text-[#0A2A1A]">En çok yarıda kalan dersler</h2>
                            <p className="bg-white px-5 sm:px-6 pb-4 text-[14px] text-[#5B6570]">Başlayıp bitirmeyenlerin en çok olduğu dersler. Ses, uzunluk ya da anlatım sorunu olabilir.</p>
                            {data.stuck.length === 0 ? <div className="mt-[3px]"><Empty text="Yarıda kalan ders yok" /></div> : (
                                <Rows className="mt-[3px]">
                                    {data.stuck.map((l: any) => (
                                        <a key={l.lesson_id} href={`#/kurslar/${l.course_id}/dersler`} className="group block bg-white px-5 sm:px-6 py-3.5 hover:bg-[#EEFBF3] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1B7A43]/60">
                                            <div className="flex items-center justify-between gap-5">
                                                <div className="min-w-0">
                                                    <p className="text-[15px] font-bold truncate group-hover:underline underline-offset-4">{l.title}</p>
                                                    <p className="text-[13.5px] text-[#5B6570] truncate">{l.course_title}</p>
                                                </div>
                                                <p className="shrink-0 text-[14px] font-bold text-[#8A5600]">{l.starters} başladı, {l.starters - l.done} yarıda bıraktı</p>
                                            </div>
                                        </a>
                                    ))}
                                </Rows>
                            )}
                        </section>

                        <section>
                            <h2 className="bg-white px-5 sm:px-6 py-4 text-[19px] font-extrabold text-[#0A2A1A]">Son izlenenler</h2>
                            {data.recent.length === 0 ? <div className="mt-[3px]"><Empty text="Henüz ders izleyen yok" /></div> : (
                                <Rows className="mt-[3px]">
                                    {data.recent.map((w: any) => (
                                        <div key={`${w.user_id}-${w.lesson_id}`} className="bg-white px-5 sm:px-6 py-3.5 flex items-center gap-4">
                                            <Avatar id={w.user_id} name={w.name} image={w.profile_image_path} size={42} />
                                            <div className="min-w-0 flex-1">
                                                <a href={`#/kisiler/${w.user_id}`} className="block text-[15px] font-bold truncate hover:underline underline-offset-4">{w.name}</a>
                                                <p className="text-[13.5px] text-[#5B6570] truncate">{w.lesson_title}, <a href={`#/kurslar/${w.course_id}`} className="hover:underline underline-offset-4">{w.course_title}</a></p>
                                            </div>
                                            <div className="shrink-0 text-right">
                                                {w.is_completed ? <Tag tone="ok">Bitirdi</Tag> : <p className="text-[14px] font-bold">{duration(w.watch_time_seconds)}</p>}
                                                <p className="mt-0.5 text-[13px] text-[#5B6570]">{ago(w.updated_at)}</p>
                                            </div>
                                        </div>
                                    ))}
                                </Rows>
                            )}
                        </section>
                    </div>
                </div>
            </Body>
        </>
    );
};

export default Watching;
