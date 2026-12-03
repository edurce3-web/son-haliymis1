import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { staffApi, PERMISSIONS as P } from '../staffApi';
import { ago, dateTime, duration, money, useDebounced, useLoad, usePanel, INVOICE_STATE, KIND } from '../panel';
import { Button, ErrorBox, Field, Loading, Meter, ReasonBox, Tag, inputClass } from '../ui';

/** "Satın aldı · 899 ₺" gibi: öğrenci kursa nasıl girdi? */
export const KindTag: React.FC<{ e: any }> = ({ e }) => {
    const k = KIND[e.kind] || KIND.free;
    return <Tag tone={k.tone} title={k.means}>{k.label}{e.paid_price != null ? `, ${money(e.paid_price)}` : ''}</Tag>;
};

/** İzleme özeti: 7/10 ders, %70, 1 sa 12 dk, 3 saat önce. */
export const WatchSummary: React.FC<{ e: any; className?: string }> = ({ e, className }) => (
    <div className={cn('min-w-0', className)}>
        <div className="flex items-baseline justify-between gap-3">
            <span className="text-[15px] font-bold">
                {e.lesson_total === 0 ? 'Ders yok' : e.lesson_done === 0 && !e.last_at ? 'Hiç izlemedi' : `${e.lesson_done} / ${e.lesson_total} ders bitti`}
            </span>
            {e.certificate_id && <Tag tone="ok">Sertifika aldı</Tag>}
        </div>
        <Meter className="mt-1.5" value={e.progress} label="İlerleme" tone={e.progress === 0 ? 'neutral' : 'ok'} />
        <p className="text-[13.5px] text-[#5B6570]">
            {e.last_at ? `${duration(e.watched_seconds)} izledi, son izleme ${ago(e.last_at)}` : 'Henüz izleme yok'}
        </p>
    </div>
);

/** Bir öğrencinin bir kurstaki ders ders durumu. */
export const ProgressList: React.FC<{ userId: number; courseId: number; canEdit?: boolean; onChanged?: () => void }> = ({ userId, courseId, canEdit, onChanged }) => {
    const { can } = usePanel();
    const { data, error, reload } = useLoad(() => staffApi.personProgress(userId, courseId), [userId, courseId]);
    const [busy, setBusy] = useState(0);
    const editable = canEdit && can(P.ACCESS_MANAGE);

    const toggle = async (lesson: any) => {
        setBusy(lesson.lesson_id);
        try {
            await staffApi.setProgress(userId, lesson.lesson_id, !lesson.is_completed);
            reload();
            onChanged?.();
        } catch (e: any) {
            toast.error(e.message);
        } finally {
            setBusy(0);
        }
    };

    if (error) return <ErrorBox message={error} onRetry={reload} />;
    if (!data) return <p className="py-3 text-[14.5px] text-[#5B6570]">Dersler getiriliyor</p>;
    if (data.items.length === 0) return <p className="py-3 text-[14.5px] text-[#5B6570]">Bu kursta ders yok.</p>;

    let section: string | null | undefined;
    return (
        <ul className="space-y-[3px]">
            {data.items.map((l: any, i: number) => {
                const head = l.section_title !== section;
                section = l.section_title;
                const ratio = l.duration_seconds > 0 ? Math.min(100, Math.round(l.watch_time_seconds / l.duration_seconds * 100)) : 0;
                return (
                    <React.Fragment key={l.lesson_id}>
                        {head && <li className={cn('text-[14px] font-extrabold text-[#0A2A1A] pb-1', i > 0 && 'pt-4')}>{l.section_title || 'Bölümsüz dersler'}</li>}
                        <li className="bg-white px-4 py-3 grid grid-cols-1 gap-x-5 gap-y-1.5 sm:grid-cols-[minmax(0,1fr)_110px_180px_100px] sm:items-center">
                            <p className={cn('text-[14.5px] font-semibold min-w-0', l.is_taken_down && 'text-[#84190B]')}>
                                {l.title}{l.is_taken_down ? ' (kapalı)' : ''}
                            </p>
                            <div>
                                {l.is_completed ? <Tag tone="ok">Bitirdi</Tag> : l.updated_at ? <Tag tone="warn">Yarım</Tag> : <Tag>Başlamadı</Tag>}
                            </div>
                            <p className="text-[13.5px] text-[#5B6570]">
                                {l.updated_at
                                    ? `${duration(l.watch_time_seconds)}${l.duration_seconds ? ` / ${duration(l.duration_seconds)}` : ''}${!l.is_completed && ratio ? `, %${ratio}` : ''}`
                                    : l.duration_seconds ? duration(l.duration_seconds) : ''}
                                {l.updated_at && <span className="block">{ago(l.completed_at || l.updated_at)}</span>}
                            </p>
                            {editable && !l.is_taken_down
                                ? <Button size="sm" disabled={busy === l.lesson_id} onClick={() => toggle(l)}>{l.is_completed ? 'Geri al' : 'Bitirdi say'}</Button>
                                : <span />}
                        </li>
                    </React.Fragment>
                );
            })}
        </ul>
    );
};

/** Öğrencinin kursa erişimini kapatma kutusu. */
export const RevokeBox: React.FC<{ e: any; who: string; course: string; onCancel: () => void; onDone: () => void }> = ({ e, who, course, onCancel, onDone }) => (
    <ReasonBox
        danger
        title={`${who}, "${course}" kursuna giremeyecek`}
        note={`${e.kind === 'paid' ? 'Satış kaydı silinmez ve para iadesi yapılmaz; iadeyi PayTR panelinden yaparsın. ' : ''}İzleme geçmişi saklanır. Erişimi sonra geri açarsan kaldığı yerden devam eder. Sebep öğrenciye bildirim olarak gider.`}
        confirmLabel="Erişimi kapat"
        suggestions={['Para iadesi yapıldı.', 'Hesap başkasıyla paylaşılmış.', 'Ödemesi doğrulanmadı.']}
        onCancel={onCancel}
        onConfirm={async note => {
            await staffApi.revokeAccess(e.enrollment_id, note);
            toast.success('Erişim kapatıldı');
            onDone();
        }}
    />
);

/** Erişimi geri açma kutusu. */
export const RestoreBox: React.FC<{ userId: number; courseId: number; who: string; course: string; onCancel: () => void; onDone: () => void }> = ({ userId, courseId, who, course, onCancel, onDone }) => (
    <ReasonBox
        title={`${who} için "${course}" kursunu aç`}
        note="Öğrenciye bildirim gider ve kaldığı yerden devam eder."
        confirmLabel="Kursu aç"
        minLength={5}
        suggestions={['Ödemesi onaylı, kursu açılmamış.', 'Yanlışlıkla kapatılmıştı.']}
        onCancel={onCancel}
        onConfirm={async note => {
            await staffApi.restoreAccess(userId, courseId, note);
            toast.success('Kurs açıldı');
            onDone();
        }}
    />
);

/** Yazdıkça kişi bulan seçim kutusu. */
export const UserPicker: React.FC<{ onPick: (u: any) => void }> = ({ onPick }) => {
    const [q, setQ] = useState('');
    const [items, setItems] = useState<any[] | null>(null);
    const term = useDebounced(q.trim(), 300);

    useEffect(() => {
        if (term.length < 3) { setItems(null); return; }
        let live = true;
        staffApi.searchGrantUsers(term).then(d => { if (live) setItems(d.items); }).catch(() => { if (live) setItems([]); });
        return () => { live = false; };
    }, [term]);

    return (
        <div>
            <Field label="Kime?" hint="Adını ya da e-postasını yazmaya başla.">
                <input value={q} onChange={e => setQ(e.target.value)} className={cn(inputClass, 'bg-white')} placeholder="ornek@mail.com" />
            </Field>
            {items && items.length === 0 && <p className="mt-2 text-[14.5px] text-[#5B6570]">Kimse bulunamadı.</p>}
            {items && items.length > 0 && (
                <ul className="mt-2 max-h-64 overflow-y-auto space-y-[3px]">
                    {items.map(u => (
                        <li key={u.user_id}>
                            <button type="button" onClick={() => onPick(u)} className="w-full bg-white px-4 py-2.5 text-left hover:bg-[#E1F8EA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1B7A43]/60">
                                <span className="block text-[15px] font-bold">{u.name}</span>
                                <span className="block text-[13.5px] text-[#5B6570]">{u.email}{u.account_status !== 'active' ? ', hesabı kısıtlı' : ''}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};

/** Bir kursu birine hediye etme formu. */
export const GiftBox: React.FC<{ courseId: number; courseTitle: string; onCancel: () => void; onDone: () => void }> = ({ courseId, courseTitle, onCancel, onDone }) => {
    const [user, setUser] = useState<any>(null);
    if (!user) {
        return (
            <div className="mt-3 p-5 bg-[#EAF6EF]">
                <p className="text-[16px] font-extrabold mb-3">"{courseTitle}" kursunu birine hediye et</p>
                <UserPicker onPick={setUser} />
                <div className="mt-3"><Button onClick={onCancel}>Vazgeç</Button></div>
            </div>
        );
    }
    return (
        <ReasonBox
            title={`${user.name} kişisine "${courseTitle}" kursunu hediye et`}
            note="Satış sayılmaz ve gelire eklenmez. Kişi dersleri izler; soru soramaz ve yorum yazamaz."
            confirmLabel="Hediye et" minLength={5}
            suggestions={['Yarışma ödülü.', 'İade sonrası telafi.', 'İş birliği.']}
            onCancel={() => setUser(null)}
            onConfirm={async note => {
                await staffApi.createGrant(courseId, user.user_id, note);
                toast.success('Kurs hediye edildi');
                onDone();
            }}
        />
    );
};

/** Ödeme satırındaki ürünler ve her birinin erişim durumu. */
export const PaymentItems: React.FC<{ p: any; onRestore?: (item: any) => void }> = ({ p, onRestore }) => (
    <ul className="space-y-1.5">
        {p.items.map((i: any) => (
            <li key={i.course_id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14.5px]">
                {i.exists
                    ? <a href={`#/kurslar/${i.course_id}`} className="font-bold hover:underline underline-offset-4">{i.title}</a>
                    : <span className="font-bold text-[#5B6570]">{i.title}</span>}
                <span className="tabular-nums text-[#5B6570]">{money(i.price)}</span>
                {['paid', 'unverified'].includes(p.state) && i.exists && (
                    i.has_access ? <Tag tone="ok">Kursu açık</Tag>
                        : i.access_closed ? <Tag tone="dark">Erişimi kapatıldı</Tag>
                            : <><Tag tone="danger">Kursu açılmamış</Tag>{p.state === 'paid' && onRestore && <Button size="sm" variant="primary" onClick={() => onRestore(i)}>Kursu aç</Button>}</>
                )}
            </li>
        ))}
    </ul>
);

/** Ödemenin belgesi: numarası ve durumu, tıklayınca belge sayfası açılır. */
export const InvoiceLink: React.FC<{ p: any }> = ({ p }) => {
    if (!p.invoice) return null;
    const state = p.invoice.status === 'cancelled' ? 'cancelled' : p.is_test ? 'test' : p.invoice.status;
    return (
        <a href={`#/faturalar/${p.invoice.invoice_id}`} className="inline-flex flex-wrap items-center gap-2 text-[14px] font-bold text-[#16613A] hover:underline underline-offset-4">
            {p.invoice.official_no ? `Fatura ${p.invoice.official_no}` : `Belge ${p.invoice.doc_no}`}
            {state !== 'issued' && <Tag tone={INVOICE_STATE[state].tone}>{INVOICE_STATE[state].label}</Tag>}
        </a>
    );
};

export { Loading, dateTime };

/** Şikâyetin, itirazın ya da telif bildiriminin konusu. */
export const TargetBox: React.FC<{ label: string; target: { title: string; sub: string | null; path: string | null } | null }> = ({ label, target }) => {
    if (!target) return null;
    const body = (
        <>
            <span className="block text-[13.5px] text-[#5B6570]">{label}</span>
            <span className="block text-[15px] font-bold break-words">{target.title || 'Yazısız'}</span>
            {target.sub && <span className="block text-[14px] text-[#5B6570]">{target.sub}</span>}
        </>
    );
    const cls = 'mt-3 block max-w-[75ch] bg-[#F6F7F8] px-4 py-3';
    return target.path
        ? <a href={`#/${target.path}`} className={cn(cls, 'hover:bg-[#EAF6EF] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7A43]/60')}>{body}</a>
        : <div className={cls}>{body}</div>;
};
