import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { staffApi, PERMISSIONS as P } from '../staffApi';
import { ago, bytesText, dateOnly, gigabytes, number, useLoad, usePanel } from '../panel';
import { Block, Body, Button, ErrorBox, Field, Figures, Loading, Meter, Notice, PageHead, Rows, Tag, inputClass } from '../ui';
import { ColumnChart } from '../charts';

/** Depoların günlük dildeki adı. */
const BUCKET: Record<string, { label: string; what: string }> = {
    dagitim_video: { label: 'Ders videoları', what: 'Öğrencinin izlediği kopyalar' },
    ham_video: { label: 'Ham videolar', what: 'Eğitmenin yüklediği asıl dosyalar' },
    giris_video: { label: 'Tanıtım videoları', what: 'Kurs sayfasındaki tanıtımlar' },
    kurs_kapak: { label: 'Kurs kapakları', what: 'Kapak resimleri' },
    profil_foto: { label: 'Profil fotoğrafları', what: 'Üyelerin fotoğrafları' },
    kurs_kaynak: { label: 'Ders dosyaları', what: 'Derslere eklenen dosyalar' },
    kitaplar: { label: 'Kitaplar', what: 'Kitap dosyaları' },
    kitap_kapak: { label: 'Kitap kapakları', what: 'Kapak resimleri' },
    kurs_sertifika: { label: 'Sertifikalar', what: 'Öğrencilerin sertifikaları' },
    liste: { label: 'Dosya listeleri', what: 'Ölçüm yapılırken okunan listeler' },
};

const usd = (v: number) => `${v.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;
const localDay = (day: string) => { const [y, m, d] = day.split('-').map(Number); return dateOnly(new Date(y, m - 1, d).toISOString()); };

const Rules: React.FC<{ rules: any; onSaved: () => void }> = ({ rules, onSaved }) => {
    const [form, setForm] = useState({ free_ratio: String(rules.free_ratio).replace('.', ','), price_per_gb: String(rules.price_per_gb).replace('.', ','), cycle_day: String(rules.cycle_day) });
    const [busy, setBusy] = useState(false);
    const set = (k: keyof typeof form, v: string) => setForm(f => ({ ...f, [k]: v }));
    const save = async () => {
        setBusy(true);
        try {
            await staffApi.saveStorageRules({ ...form, cycle_day: Number(form.cycle_day) });
            toast.success('Kaydedildi');
            onSaved();
        } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
    };
    return (
        <div className="max-w-[820px]">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Field label="Ücretsiz çıkış, duran verinin kaç katı?"><input value={form.free_ratio} onChange={e => set('free_ratio', e.target.value)} inputMode="decimal" className={inputClass} /></Field>
                <Field label="Aşınca GB ücreti ($)"><input value={form.price_per_gb} onChange={e => set('price_per_gb', e.target.value)} inputMode="decimal" className={inputClass} /></Field>
                <Field label="Dönem ayın kaçında başlıyor?"><input value={form.cycle_day} onChange={e => set('cycle_day', e.target.value)} inputMode="numeric" className={inputClass} /></Field>
            </div>
            <div className="mt-4"><Button variant="primary" disabled={busy} onClick={save}>{busy ? 'Kaydediliyor' : 'Kaydet'}</Button></div>
        </div>
    );
};

const isDelete = (word: string) => ['SIL', 'SİL'].includes(word.trim().toLocaleUpperCase('tr-TR'));

/** Hiçbir ders ya da kursun göstermediği video dosyaları. */
const Orphans: React.FC<{ canDelete: boolean; onChanged: () => void }> = ({ canDelete, onChanged }) => {
    const { data, error, reload } = useLoad(() => staffApi.storageOrphans(), []);
    const [busy, setBusy] = useState<'scan' | 'delete' | null>(null);
    const [word, setWord] = useState('');

    const go = async (kind: 'scan' | 'delete') => {
        setBusy(kind);
        try {
            const r = kind === 'scan' ? await staffApi.scanOrphans() : await staffApi.deleteOrphans();
            if (!r.done) toast.info('Çok dosya var, iş sürüyor. Birkaç dakika sonra yenile.');
            else if (kind === 'delete') toast.success(r.report?.deleted ? `${number(r.report.deleted)} dosya silindi` : 'Silinecek dosya yoktu');
            else toast.success(r.report?.buckets.some(b => b.orphans) ? 'Tarandı' : 'Sahipsiz dosya yok');
            setWord('');
            reload();
            if (kind === 'delete') onChanged();
        } catch (e: any) { toast.error(e.message); } finally { setBusy(null); }
    };

    if (error && !data) return <ErrorBox message={error} onRetry={reload} />;
    if (!data) return <Loading rows={2} />;

    const last = data.last;
    // Son tarama son temizlikten yeniyse onu göster; değilse son temizlikten sonra kalanı
    const view = data.scan && (!last || data.scan.at > last.at) ? data.scan : last;
    const rows = view?.buckets.filter(b => b.bucket in BUCKET) || [];
    const waiting = view ? rows.reduce((s, b) => s + (b.orphans - b.deleted), 0) : 0;
    const waitingBytes = view ? rows.reduce((s, b) => s + (b.bytes - b.deletedBytes), 0) : 0;
    const suspicious = rows.filter(b => b.suspicious && b.deleted < b.orphans);

    return (
        <div>
            <div className="bg-[#F3F5F4] px-5 py-4 text-[15px] leading-relaxed text-[#374151]">
                {last
                    ? <p><b className="text-[#0A2A1A]">Son temizlik {ago(last.at)}.</b> {last.deleted ? `${number(last.deleted)} dosya silindi (${bytesText(last.deletedBytes)}).` : 'Silinecek dosya yoktu.'}</p>
                    : <p><b className="text-[#0A2A1A]">Henüz temizlik yapılmadı.</b> Sunucu açıldıktan 20 dakika sonra ilk temizlik kendiliğinden yapılır.</p>}
                {view?.failed.length ? <p className="mt-1">{view.failed.map(b => BUCKET[b]?.label || b).join(', ')} okunamadı; bir sonraki turda yeniden denenecek.</p> : null}
            </div>

            {suspicious.length > 0 && (
                <div className="mt-3">
                    <Notice tone="warn" title="Bazı dosyalar kendiliğinden silinmedi">
                        {suspicious.map(b => BUCKET[b.bucket]?.label || b.bucket).join(', ')} deposundaki dosyaların yarısından çoğu sahipsiz göründü. Bu beklenmedik olduğu için dokunulmadı. Derslerin videoları açılıyorsa sorun yoktur, aşağıdan silebilirsin.
                    </Notice>
                </div>
            )}

            {view && rows.length > 0 && (
                <Rows className="mt-3">
                    {rows.map(b => {
                        const left = b.orphans - b.deleted;
                        return (
                            <div key={b.bucket} className="bg-[#F3F5F4] px-5 py-3.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
                                <div className="min-w-0">
                                    <p className="text-[15.5px] font-extrabold text-[#0A2A1A]">{BUCKET[b.bucket].label}</p>
                                    <p className="text-[13.5px] text-[#5B6570]">
                                        {number(b.scanned)} dosyaya bakıldı
                                        {b.expired ? ` · ${number(b.expired)} tanesi süresi dolan ham yedek` : ''}
                                    </p>
                                </div>
                                <p className="text-[15px] font-bold tabular-nums">
                                    {left > 0 ? `${number(left)} sahipsiz · ${bytesText(b.bytes - b.deletedBytes)}` : <span className="text-[#1B7A43]">Temiz</span>}
                                </p>
                            </div>
                        );
                    })}
                </Rows>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-3">
                <Button variant="ghost" disabled={!!busy} onClick={() => go('scan')}>{busy === 'scan' ? 'Taranıyor' : 'Şimdi tara'}</Button>
                {canDelete && waiting > 0 && (
                    <>
                        <input value={word} onChange={e => setWord(e.target.value)} placeholder='Onay için "SİL" yaz' aria-label="Onay için SİL yaz" className={`${inputClass} max-w-[220px]`} />
                        <Button variant="danger" disabled={!!busy || !isDelete(word)} onClick={() => go('delete')}>
                            {busy === 'delete' ? 'Siliniyor' : `${number(waiting)} dosyayı sil (${bytesText(waitingBytes)})`}
                        </Button>
                    </>
                )}
            </div>
        </div>
    );
};

const KIND_LABEL: Record<string, string> = {
    cover: 'Kurs kapakları', profile: 'Profil fotoğrafları', bookCover: 'Kitap kapakları', preview: 'Tanıtım videoları',
};

/** Görseller ve tanıtım videoları ne kadar küçüldü, sunucu önbelleği ne durumda. */
const MediaSavings: React.FC = () => {
    const { data, error, reload } = useLoad(() => staffApi.storageMedia(), []);
    if (error && !data) return <ErrorBox message={error} onRetry={reload} />;
    if (!data) return <Loading rows={2} />;

    const kinds = Object.keys(KIND_LABEL).map(k => ({ k, ...(data.kinds[k] || { done: 0, kept: 0, failed: 0, before: 0, after: 0 }) }));
    const before = kinds.reduce((s, x) => s + x.before, 0);
    const after = kinds.reduce((s, x) => s + x.after, 0);
    const saved = before - after;

    return (
        <div>
            <div className="bg-[#F3F5F4] px-5 py-4 text-[15px] leading-relaxed text-[#374151]">
                {!data.enabled
                    ? <p><b className="text-[#0A2A1A]">Küçültme kapalı.</b> Sunucu ayarında MEDIA_OPTIMIZE=off yazıyor.</p>
                    : saved > 0
                        ? <p><b className="text-[#0A2A1A]">{bytesText(saved)} kazanıldı.</b> Küçültülen dosyalar {bytesText(before)} yerine {bytesText(after)} tutuyor (%{Math.round((saved / before) * 100)} daha az).</p>
                        : <p><b className="text-[#0A2A1A]">Henüz küçültülen dosya yok.</b> Yeni yüklemeler hemen, eskiler sunucu açıldıktan 15 dakika sonra sırayla küçültülür.</p>}
                <p className="mt-1">
                    {data.queued > 0 ? `Sırada ${number(data.queued)} dosya var. ` : ''}
                    {data.rawKeepDays < 0
                        ? 'Ham video yedekleri silinmiyor.'
                        : `Ham video yedekleri ${number(data.rawKeepDays)} gün sonra siliniyor; izleme kopyaları kalıyor.`}
                </p>
            </div>
            <Rows className="mt-3">
                {kinds.map(x => (
                    <div key={x.k} className="bg-[#F3F5F4] px-5 py-3.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
                        <div className="min-w-0">
                            <p className="text-[15.5px] font-extrabold text-[#0A2A1A]">{KIND_LABEL[x.k]}</p>
                            <p className="text-[13.5px] text-[#5B6570]">
                                {number(x.done)} küçültüldü{x.kept ? ` · ${number(x.kept)} zaten küçüktü` : ''}{x.failed ? ` · ${number(x.failed)} olmadı` : ''}
                            </p>
                        </div>
                        <p className="text-[15px] font-bold tabular-nums">
                            {x.before > 0 ? `${bytesText(x.before)} → ${bytesText(x.after)}` : '—'}
                        </p>
                    </div>
                ))}
                {data.cache.enabled && (
                    <div className="bg-[#F3F5F4] px-5 py-3.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
                        <div className="min-w-0">
                            <p className="text-[15.5px] font-extrabold text-[#0A2A1A]">Sunucu önbelleği</p>
                            <p className="text-[13.5px] text-[#5B6570]">Görseller ve tanıtım videoları depodan bir kez çekilir, sonra sunucu diskinden verilir</p>
                        </div>
                        <p className="text-[15px] font-bold tabular-nums">
                            {number(data.cache.files || 0)} dosya · {bytesText(data.cache.bytes || 0)} / {bytesText(data.cache.limit || 0)}
                        </p>
                    </div>
                )}
            </Rows>
        </div>
    );
};

const Storage: React.FC = () => {
    const { can } = usePanel();
    const { data, error, reload } = useLoad(() => staffApi.storage(), []);
    const [measuring, setMeasuring] = useState(false);

    // Sayaç yarım dakikada bir yazılıyor; sayfa açıkken sayılar da ilerlesin
    useEffect(() => {
        const t = setInterval(reload, 60000);
        return () => clearInterval(t);
    }, [reload]);

    const measure = async () => {
        setMeasuring(true);
        try {
            const r = await staffApi.measureStorage();
            if (!r.done) toast.info('Çok dosya var, ölçüm sürüyor. Birkaç dakika sonra yenile.');
            else if (r.failed?.length) toast.warning(`${r.failed.length} depo okunamadı, kalanı ölçüldü`);
            else toast.success('Ölçüldü');
            reload();
        } catch (e: any) { toast.error(e.message); } finally { setMeasuring(false); }
    };

    const head = (children?: React.ReactNode) => (
        <PageHead
            title="Depolama ve trafik"
            desc="iDrive'da ne kadar dosya duruyor, iDrive'dan ne kadar veri çıkıyor."
            actions={<Button variant="white" disabled={measuring || !data} onClick={measure}>{measuring ? 'Ölçülüyor' : 'Şimdi ölç'}</Button>}
        >
            {children}
        </PageHead>
    );
    if (error && !data) return <>{head()}<Body><ErrorBox message={error} onRetry={reload} /></Body></>;
    if (!data) return <>{head()}<Body><Loading rows={5} /></Body></>;

    const e = data.egress;
    const measured = Boolean(data.measuredAt);
    const level = e.percent == null ? 'ok' : e.percent >= 100 ? 'danger' : e.percent >= 80 ? 'warn' : 'ok';
    const versioned = data.buckets.filter((x: any) => x.versioned);
    const lowDisk = data.disk && data.disk.free < 8 * 1024 ** 3;

    return (
        <>
            {head(
                <Figures className="text-[#0A2A1A]" items={[
                    { label: 'iDrive’da duran', value: measured ? bytesText(data.stored) : 'Ölçülmedi', sub: measured ? `${number(data.objects)} dosya` : 'Şimdi ölç’e bas' },
                    { label: 'bu dönem çıkan', value: bytesText(e.used), sub: `bugün ${bytesText(e.today)}` },
                    measured && { label: 'ücretsiz çıkış hakkı', value: bytesText(e.free), sub: `duran verinin ${data.rules.free_ratio.toLocaleString('tr-TR')} katı` },
                    measured && (e.over > 0
                        ? { label: 'hak aşıldı', value: bytesText(e.over), sub: `yaklaşık ${usd(e.cost)}` }
                        : { label: 'kalan hak', value: bytesText(e.free - e.used), sub: e.percent != null ? `%${e.percent} kullanıldı` : undefined }),
                ]} />,
            )}
            <Body>
                {level === 'danger' && <Notice tone="danger" title="Ücretsiz çıkış hakkı doldu">Bundan sonra iDrive'dan inen her GB için {usd(data.rules.price_per_gb)} ödersin. Şu ana kadarki aşım yaklaşık {usd(e.cost)}.</Notice>}
                {level === 'warn' && <Notice tone="warn" title={`Ücretsiz çıkış hakkının %${e.percent} kadarı doldu`}>Dönem {localDay(data.cycle.end)} günü bitiyor. Hak dolarsa sonrası için GB başına {usd(data.rules.price_per_gb)} ödenir.</Notice>}
                {versioned.length > 0 && (
                    <Notice tone="warn" title="Silinen dosyalar hâlâ yer kaplıyor olabilir">
                        {versioned.map((x: any) => BUCKET[x.bucket]?.label || x.bucket).join(', ')} deposunda sürümleme açık. iDrive panelinden kapatmazsan silinen dosyalar depoda kalır ve ücretlendirilir.
                    </Notice>
                )}
                {!data.countedSince && <Notice tone="info" title="Çıkış sayımı bugün başladı">Önceki günlerin çıkışı bilinmiyor. O günleri iDrive panelindeki kullanım sayfasından görebilirsin.</Notice>}

                <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-4">
                    <Block title="Bu dönemin çıkış hakkı" hint={`${localDay(data.cycle.start)} ile ${localDay(data.cycle.end)} arası.`}>
                        {measured ? (
                            <>
                                <p className="text-[34px] leading-none font-extrabold tracking-[-0.03em] text-[#0A2A1A]">{bytesText(e.used)}</p>
                                <p className="mt-2 mb-4 text-[15px] text-[#4B5563]">{bytesText(e.free)} hakkın {e.percent != null ? `%${e.percent} kadarı` : 'ne kadarı'} kullanıldı.</p>
                                <Meter value={e.percent ?? 0} tone={level} label="Çıkış hakkı" showText={false} />
                            </>
                        ) : <p className="text-[15px] text-[#5B6570]">Hakkı hesaplamak için önce duran veri ölçülmeli. Yukarıdaki "Şimdi ölç" düğmesine bas; sonra her gün kendiliğinden ölçülür.</p>}
                        <p className="mt-4 text-[14px] leading-relaxed text-[#5B6570]">
                            Sitedeki bütün dosyalar sunucudan geçtiği için iDrive'dan gelen her veri sayılıyor.
                            iDrive panelinden elle indirdiklerin sayılmaz.{data.countedSince ? ` Sayım ${localDay(data.countedSince)} günü başladı.` : ''}
                        </p>
                    </Block>
                    <Block title="Son 30 günde iDrive'dan çıkan">
                        <ColumnChart name="Son 30 günde iDrive'dan çıkan veri" data={data.daily.map((d: any) => ({ day: d.day, value: d.bytes }))} format={bytesText} emptyText="Henüz sayılan çıkış yok." />
                    </Block>
                </div>

                <section className="pt-4">
                    <h2 className="text-[22px] font-extrabold tracking-[-0.02em] text-[#0A2A1A]">Depolar</h2>
                    <p className="mt-1 mb-4 text-[15px] text-[#4B5563]">Duran veri {data.measuredAt ? `${ago(data.measuredAt)} ölçüldü` : 'henüz ölçülmedi'}. Çıkış bu dönemin toplamı.</p>
                    <Rows>
                        {data.buckets.map((x: any) => (
                            <div key={x.bucket} className="bg-white px-5 sm:px-6 py-4 grid grid-cols-2 gap-x-6 gap-y-3 md:grid-cols-[minmax(0,1.3fr)_120px_minmax(0,1fr)_150px] md:items-center">
                                <div className="col-span-2 md:col-span-1 min-w-0">
                                    <p className="text-[16px] font-extrabold text-[#0A2A1A]">{BUCKET[x.bucket]?.label || x.bucket}</p>
                                    <p className="text-[14px] text-[#5B6570]">{BUCKET[x.bucket]?.what || ''}</p>
                                    {x.versioned && <div className="mt-1"><Tag tone="warn">Sürümleme açık</Tag></div>}
                                </div>
                                <div>
                                    <p className="text-[16px] font-extrabold tabular-nums">{x.measured ? bytesText(x.stored) : '-'}</p>
                                    <p className="text-[13.5px] text-[#5B6570]">{x.measured ? `${number(x.objects)} dosya` : 'ölçülmedi'}</p>
                                </div>
                                <div className="hidden md:block h-2 bg-[#E4E7EB]" aria-hidden>
                                    {e.used > 0 && x.egress > 0 && <div className="h-full bg-[#1B7A43]" style={{ width: `${Math.max(1, x.egress / e.used * 100)}%` }} />}
                                </div>
                                <div className="md:text-right">
                                    {x.requests > 0 ? (
                                        <>
                                            <p className="text-[16px] font-extrabold tabular-nums">{bytesText(x.egress)} çıktı</p>
                                            <p className="text-[13.5px] text-[#5B6570]">{number(x.requests)} kez okundu</p>
                                        </>
                                    ) : <p className="text-[14.5px] text-[#5B6570]">Çıkış yok</p>}
                                </div>
                            </div>
                        ))}
                    </Rows>
                </section>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
                    <Block title="BunnyCDN" hint="Videoyu izleyiciye Bunny gönderir. Bunny bir parçayı bir kez çekip saklar, böylece iDrive'dan tekrar tekrar çıkmaz.">
                        {!data.bunny ? (
                            <div className="bg-[#F3F5F4] px-5 py-4 text-[15px] leading-relaxed text-[#374151]">
                                <p className="font-extrabold text-[#0A2A1A]">Bunny trafiğini de burada görmek istersen</p>
                                <p className="mt-1">Bunny hesabında Account sayfasındaki API anahtarını kopyala. Sunucudaki .env dosyasına <b className="select-all">BUNNY_API_KEY=anahtar</b> satırını ekle ve sunucuyu yeniden başlat.</p>
                            </div>
                        ) : !data.bunny.ok ? <ErrorBox message={`Bunny bilgisi alınamadı: ${data.bunny.error}`} onRetry={reload} /> : (
                            <Figures items={[
                                { label: 'izleyicilere giden', value: bytesText(data.bunny.bandwidth), sub: `${number(data.bunny.requests)} istek` },
                                { label: 'Bunny’nin bizden çektiği', value: bytesText(data.bunny.origin) },
                                { label: 'Bunny’de hazır bulunan', value: `%${Math.round(data.bunny.hitRate)}` },
                            ]} />
                        )}
                    </Block>
                    {data.disk && (
                        <Block title="Hetzner sunucusunun diski" hint={`${gigabytes(data.disk.total)} diskin ${gigabytes(data.disk.free)} kadarı boş.`}>
                            <Meter value={(1 - data.disk.free / data.disk.total) * 100} tone={lowDisk ? 'danger' : data.disk.free / data.disk.total < 0.2 ? 'warn' : 'ok'} label="Disk doluluğu" />
                            <p className="mt-3 text-[14px] leading-relaxed text-[#5B6570]">Bu, iDrive'dan ayrı. Videolar burada durmaz; yalnız işlenirken geçici yer kaplar. Site, veritabanı ve geçici dosyalar burada.</p>
                        </Block>
                    )}
                </div>

                <Block
                    title="Sahipsiz video dosyaları"
                    hint="Hiçbir derse ya da kursa bağlı olmayan dosyalar: silinen derslerden, yarıda kalan işlemelerden, değiştirilen tanıtım videolarından kalanlar. Her gün kendiliğinden silinir. Son bir günde yüklenenlere ve işlenmeyi bekleyen videolara dokunulmaz."
                >
                    <Orphans canDelete={can(P.SETTINGS_MANAGE)} onChanged={reload} />
                </Block>

                <Block
                    title="Küçültme ve önbellek"
                    hint="Kapak, profil ve kitap kapağı yüklenirken WebP'ye çevrilip küçültülür. Tanıtım videoları 720p'ye indirilir. Kitap dosyalarına dokunulmaz."
                >
                    <MediaSavings />
                </Block>

                {can(P.SETTINGS_MANAGE) && (
                    <Block title="iDrive kuralı" hint="iDrive'ın sitesinde yazan: duran verinin 3 katına kadar indirme ücretsiz, fazlası GB başına 0,01 dolar. Senin planın farklıysa buradan düzelt.">
                        <Rules key={JSON.stringify(data.rules)} rules={data.rules} onSaved={reload} />
                    </Block>
                )}
            </Body>
        </>
    );
};

export default Storage;
