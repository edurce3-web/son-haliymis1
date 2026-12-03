import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { staffApi, PERMISSIONS as P } from '../staffApi';
import { ago, duration, gigabytes, useFilters, useLoad, usePanel } from '../panel';
import { Block, Body, Button, CountTiles, Cover, Empty, ErrorBox, Loading, Meter, Notice, PageHead, ReasonBox, Rows, Tag, TONE } from '../ui';
import { SplitBar } from '../charts';

const STATE: Record<string, { label: string; tone: string; means: string }> = {
    processing: { label: 'İşleniyor', tone: 'warn', means: 'Şu an kaliteleri hazırlanan video. Aynı anda tek video işlenir.' },
    queued: { label: 'Sırada', tone: 'info', means: 'Sırasını bekleyen videolar.' },
    failed: { label: 'Hatalı', tone: 'danger', means: 'Üç denemede de olmadı. Eğitmenin yeniden yüklemesi gerekiyor.' },
    completed: { label: 'Tamamlandı', tone: 'ok', means: 'İzlenmeye hazır videolar.' },
};

const Videos: React.FC = () => {
    const { can, refreshCounts } = usePanel();
    const [f, setF] = useFilters({ state: '' });
    const { data, error, loading, reload } = useLoad(() => staffApi.videos({ state: f.state }), [f.state]);
    const [stopping, setStopping] = useState(0);

    // İşlenen video varken sayfa kendini yeniler
    const active = data ? data.counts.processing + data.counts.queued > 0 : false;
    useEffect(() => {
        if (!active || stopping) return;
        const t = setInterval(reload, 10000);
        return () => clearInterval(t);
    }, [active, stopping, reload]);

    const head = (
        <PageHead title="Video işleme" desc={STATE[f.state]?.means || 'Eğitmenlerin yüklediği videolar sırayla 360p, 480p, 720p ve 1080p olarak hazırlanır. Bitince eğitmene mail gider.'}>
            {data && (
                <CountTiles value={f.state} onChange={state => setF({ state })} options={[
                    { value: '', label: 'Bütün işler', count: Object.values(data.counts as Record<string, number>).reduce((a, b) => a + b, 0) },
                    ...Object.entries(STATE).map(([k, s]) => ({ value: k, label: s.label, tone: s.tone, count: data.counts[k] || 0 })),
                ]} />
            )}
        </PageHead>
    );

    if (error && !data) return <>{head}<Body><ErrorBox message={error} onRetry={reload} /></Body></>;
    if (!data) return <>{head}<Body><Loading /></Body></>;

    const lowDisk = data.disk && data.disk.free < 8 * 1024 ** 3;

    return (
        <>
            {head}
            <Body>
                {lowDisk && <Notice tone="danger" title={`Sunucuda ${gigabytes(data.disk.free)} boş yer kaldı`}>Büyük videolar kabul edilmeyebilir. Sunucu diskinde yer aç.</Notice>}

                <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-4">
                    <Block title="Bütün derslerin videoları" hint={`Sitede ${data.lessons.total} ders var.`}>
                        <SplitBar parts={[
                            { key: 'ready', label: 'Hazır', value: data.lessons.ready, color: TONE.ok.solid },
                            { key: 'busy', label: 'İşleniyor', value: data.lessons.busy, color: TONE.warn.solid },
                            { key: 'failed', label: 'Hatalı', value: data.lessons.failed, color: TONE.danger.solid },
                            { key: 'none', label: 'Video yok', value: data.lessons.none, color: '#C3C9D0' },
                        ]} />
                    </Block>
                    {data.disk && (
                        <Block
                            title="Hetzner sunucusunun diski"
                            hint={<>{gigabytes(data.disk.total)} diskin {gigabytes(data.disk.free)} kadarı boş. Videolar burada durmaz, yalnız işlenirken geçici yer kaplar. iDrive'daki yer <a href="#/depolama" className="font-bold text-[#16613A] hover:underline underline-offset-4">Depolama</a> sayfasında.</>}
                        >
                            <Meter value={(1 - data.disk.free / data.disk.total) * 100} tone={lowDisk ? 'danger' : data.disk.free / data.disk.total < 0.2 ? 'warn' : 'ok'} label="Disk doluluğu" />
                        </Block>
                    )}
                </div>

                {error && <ErrorBox message={error} onRetry={reload} />}
                {data.items.length === 0 ? <Empty text="Burada video yok" /> : (
                    <Rows className={cn('transition-opacity', loading && 'opacity-80')}>
                        {data.items.map((j: any) => (
                            <div key={j.job_id} className="bg-white px-4 sm:px-6 py-5">
                                <div className="grid grid-cols-1 gap-x-7 gap-y-4 sm:grid-cols-[132px_minmax(0,1fr)] xl:grid-cols-[132px_minmax(0,1.2fr)_minmax(0,1fr)_84px] xl:items-center">
                                    <Cover id={j.course_id} title={j.course_title} image={j.image_path} className="w-full sm:w-[132px] aspect-video" />
                                    <div className="min-w-0">
                                        <Tag tone={STATE[j.status].tone}>{STATE[j.status].label}</Tag>
                                        <p className="mt-1.5 text-[16px] font-extrabold text-[#0A2A1A]">{j.lesson_title || 'Silinmiş ders'}</p>
                                        <p className="text-[14px] text-[#5B6570] truncate">
                                            {j.course_id ? <a href={`#/kurslar/${j.course_id}/dersler`} className="hover:underline underline-offset-4">{j.course_title}</a> : 'Kurs silinmiş'}
                                            {j.name && <>, <a href={`#/kisiler/${j.user_id}`} className="hover:underline underline-offset-4">{j.name}</a></>}
                                        </p>
                                        <p className="text-[13.5px] text-[#5B6570] truncate">{[j.original_name, j.duration_seconds > 0 && duration(j.duration_seconds)].filter(Boolean).join(', ')}</p>
                                    </div>
                                    <div className="sm:col-start-2 xl:col-start-auto min-w-0">
                                        {['processing', 'queued'].includes(j.status) && <Meter value={j.progress} tone="warn" label="İşlenme" />}
                                        <p className="mt-1 text-[14px] font-semibold">{j.status === 'failed' ? j.error_message || 'Bilinmeyen hata' : j.stage || ''}</p>
                                        <p className="text-[13.5px] text-[#5B6570]">{ago(j.updated_at)}{j.attempts > 1 ? `, ${j.attempts}. deneme` : ''}</p>
                                    </div>
                                    <div className="sm:col-start-2 xl:col-start-auto">
                                        {['processing', 'queued'].includes(j.status) && can(P.CONTENT_TAKEDOWN) && <Button size="sm" variant="danger" onClick={() => setStopping(j.job_id)}>Durdur</Button>}
                                    </div>
                                </div>
                                {stopping === j.job_id && (
                                    <ReasonBox
                                        danger title="Bu video durdurulsun mu?" confirmLabel="Videoyu durdur"
                                        note="İşleme durur, o ana kadar hazırlanan kopyalar silinir. Eğitmene bildirim gider, videoyu yeniden yükleyebilir."
                                        suggestions={['Yanlış dosya yüklenmiş.', 'Uygunsuz içerik var.']}
                                        onCancel={() => setStopping(0)}
                                        onConfirm={async n => { await staffApi.stopVideo(j.job_id, n); toast.success('Video durduruldu'); setStopping(0); reload(); refreshCounts(); }}
                                    />
                                )}
                            </div>
                        ))}
                    </Rows>
                )}
            </Body>
        </>
    );
};

export default Videos;
