import React, { useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { staffApi, PERMISSIONS as P } from '../staffApi';
import { ago, dateOnly, dateTime, duration, go, money, number, useLoad, usePanel, ACCOUNT, COURSE_STATE, KIND, PAYMENT_STATE, ROLE_LABEL } from '../panel';
import {
    Avatar, Body, Button, Cover, DeleteBox, Empty, ErrorBox, Figures, LinkButton, Loading, Notice, ReasonBox, Rows, Tabs, Tag, inputClass,
} from '../ui';
import { SplitBar } from '../charts';
import { lessonParts, lessonSentence } from './Courses';
import { InvoiceLink, KindTag, PaymentItems, ProgressList, RestoreBox, RevokeBox, WatchSummary } from './shared';

const REASONS = [
    { value: 'spam', label: 'İstenmeyen mesaj' }, { value: 'fraud', label: 'Dolandırıcılık' }, { value: 'copyright', label: 'Telif ihlali' },
    { value: 'harassment', label: 'Taciz' }, { value: 'fake_reviews', label: 'Sahte yorum' }, { value: 'coupon_abuse', label: 'Kupon istismarı' },
    { value: 'policy', label: 'Kural ihlali' }, { value: 'other', label: 'Diğer' },
];
const SANCTION: Record<string, { label: string; tone: string }> = {
    warning: { label: 'Uyarı', tone: 'neutral' }, suspension: { label: 'Askıya alma', tone: 'warn' }, ban: { label: 'Hesap kapatma', tone: 'danger' },
};

type Mode = null | 'warning' | 'suspension' | 'ban' | 'lift' | 'delete';

const PersonDetail: React.FC<{ id: number; tab: string }> = ({ id, tab }) => {
    const { staff, can, refreshCounts } = usePanel();
    const { data, error, reload } = useLoad(() => staffApi.person(id), [id]);
    const [mode, setMode] = useState<Mode>(null);
    const [reason, setReason] = useState('policy');
    const [days, setDays] = useState(7);

    if (error && !data) return <Body><ErrorBox message={error} onRetry={reload} /></Body>;
    if (!data) return <Body><Loading rows={6} /></Body>;

    const { user, stats } = data;
    const name = `${user.first_name} ${user.last_name}`;
    const deleted = Boolean(user.deleted_at);
    const self = user.user_id === staff.user_id;
    const money_ = can(P.FINANCE_VIEW);
    const account = ACCOUNT[user.account_status];

    const changed = () => { setMode(null); reload(); refreshCounts(); };

    const tabs = [
        { value: '', label: 'Kursları ve izleme', count: data.enrollments.length },
        ...(money_ ? [{ value: 'odemeler', label: 'Ödemeleri', count: data.payments.length }] : []),
        ...(data.teaching.length ? [{ value: 'verdigi', label: 'Verdiği kurslar', count: data.teaching.length }] : []),
        { value: 'yorumlar', label: 'Yorumları', count: data.reviews.length },
        { value: 'hesap', label: 'Hesap geçmişi', count: data.sanctions.length + data.reports.length + data.revocations.length },
    ];
    const current = tabs.some(t => t.value === tab) ? tab : '';

    return (
        <>
            <header className="bg-[#B2F0C8] px-4 sm:px-8 lg:px-10 pt-6 pb-8 text-[#0A2A1A]">
                <a href="#/kisiler" className="inline-block text-[14.5px] font-bold hover:underline underline-offset-4">Bütün kişilere dön</a>
                <div className="mt-4 flex flex-col sm:flex-row gap-6">
                    <Avatar id={user.user_id} name={name} image={user.profile_image_path} size={112} />
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <Tag tone={deleted ? 'neutral' : account?.tone}>{deleted ? 'Silinmiş' : `Hesap ${account?.label.toLocaleLowerCase('tr-TR')}`}</Tag>
                            {user.is_instructor ? <Tag tone="info">Eğitmen</Tag> : <Tag tone="dark">Öğrenci</Tag>}
                            {user.staff_role && <Tag tone="violet">{ROLE_LABEL[user.staff_role] || 'Ekip'}</Tag>}
                        </div>
                        <h1 className="mt-2.5 text-[30px] sm:text-[38px] leading-[1.08] font-extrabold tracking-[-0.03em]">{name}</h1>
                        <p className="mt-2 text-[15.5px] font-medium">{deleted ? `${dateOnly(user.deleted_at)} silindi` : `${user.email}, ${dateOnly(user.created_at)} üye oldu`}</p>
                        {user.status_reason && user.account_status !== 'active' && !deleted && (
                            <p className="mt-1 text-[15px] font-bold text-[#84190B]">{user.status_reason}{user.status_until ? ` (${dateOnly(user.status_until)} tarihine kadar)` : ''}</p>
                        )}
                        <div className="mt-5 flex flex-wrap gap-2">
                            {!deleted && !self && can(P.USER_SANCTION) && (user.account_status !== 'active'
                                ? <Button variant="dark" onClick={() => setMode('lift')}>Hesabı yeniden aç</Button>
                                : <>
                                    <Button variant="white" onClick={() => setMode('warning')}>Uyar</Button>
                                    <Button variant="white" onClick={() => setMode('suspension')}>Askıya al</Button>
                                    <Button variant="danger" onClick={() => setMode('ban')}>Hesabı kapat</Button>
                                </>)}
                            {!deleted && user.profile_slug && <LinkButton variant="white" external href={`https://edurce.com/user/${user.profile_slug}`}>Sitede aç</LinkButton>}
                            {!deleted && !self && can(P.USER_DELETE) && <Button variant="danger" onClick={() => setMode('delete')}>Kalıcı sil</Button>}
                        </div>
                    </div>
                </div>

                {['warning', 'suspension', 'ban'].includes(mode || '') && (
                    <div className="mt-5">
                        <div className="flex flex-wrap gap-3">
                            <label className="block">
                                <span className="block text-[14px] font-bold mb-1">Sebep türü</span>
                                <select value={reason} onChange={e => setReason(e.target.value)} className={cn(inputClass, 'bg-white w-56')}>
                                    {REASONS.map(x => <option key={x.value} value={x.value}>{x.label}</option>)}
                                </select>
                            </label>
                            {mode === 'suspension' && (
                                <label className="block">
                                    <span className="block text-[14px] font-bold mb-1">Kaç gün</span>
                                    <input type="number" min={1} max={365} value={days} onChange={e => setDays(Number(e.target.value))} className={cn(inputClass, 'bg-white w-28')} />
                                </label>
                            )}
                        </div>
                        <ReasonBox
                            danger={mode !== 'warning'}
                            title={mode === 'warning' ? `${name} uyarılsın mı?` : mode === 'suspension' ? `${name} ${days} gün askıya alınsın mı?` : `${name} hesabı kapatılsın mı?`}
                            note={mode === 'warning' ? 'Kişi siteyi kullanmaya devam eder, yazdığın sebep bildirim olarak gider.' : mode === 'suspension' ? 'Süre bitene kadar giremez. Süre bitince hesap kendiliğinden açılır.' : 'Sen yeniden açana kadar giremez.'}
                            confirmLabel={mode === 'warning' ? 'Uyarı gönder' : mode === 'suspension' ? 'Askıya al' : 'Hesabı kapat'}
                            onCancel={() => setMode(null)}
                            onConfirm={async note => { await staffApi.sanction(id, { type: mode, reason, note, days }); toast.success('Uygulandı'); changed(); }}
                        />
                    </div>
                )}
                {mode === 'lift' && (
                    <ReasonBox title={`${name} hesabı yeniden açılsın mı?`} confirmLabel="Hesabı aç" minLength={0} onCancel={() => setMode(null)}
                        onConfirm={async note => { await staffApi.liftSanction(id, note); toast.success('Hesap açıldı'); changed(); }} />
                )}
                {mode === 'delete' && (
                    <DeleteBox
                        title={`${name} kalıcı silinsin mi?`}
                        warning="Adı, e-postası, fotoğrafı ve kursları silinir, hesap bir daha açılamaz. Satış kayıtları muhasebe için kalır. Aynı e-postayla yeniden üye olabilir; engellemek istiyorsan bunun yerine hesabı kapat."
                        confirmLabel="Hesabı kalıcı sil" hide={['enrollments', 'books']}
                        loadCheck={() => staffApi.userDeleteCheck(id)} onCancel={() => setMode(null)}
                        onConfirm={async note => { await staffApi.deleteUser(id, note); toast.success('Hesap silindi'); changed(); }}
                    />
                )}
            </header>

            <section className="bg-white px-4 sm:px-8 lg:px-10 py-7 text-[#0A2A1A]">
                <Figures items={[
                    { label: 'kursu var', value: number(stats.enrollments), sub: stats.finished ? `${stats.finished} bitirdi` : undefined },
                    { label: 'ders bitirdi', value: number(stats.lessons_done), sub: stats.certificates ? `${stats.certificates} sertifika` : undefined },
                    { label: 'izledi', value: duration(stats.watched_seconds), sub: stats.last_at ? `son ${ago(stats.last_at)}` : 'hiç izlemedi' },
                    money_ && { label: 'ödedi', value: money(stats.spent), sub: `${number(stats.purchases)} kurs satın aldı` },
                ]} />
            </section>

            <Body>
                {data.missing.length > 0 && data.missing.map((m: any) => <MissingAccess key={m.course_id} m={m} userId={id} name={name} onDone={reload} canManage={can(P.ACCESS_MANAGE)} />)}
                <Tabs value={current} onChange={v => go(`kisiler/${id}${v ? '/' + v : ''}`)} options={tabs} />
                {current === '' && <Enrollments data={data} userId={id} name={name} onChanged={reload} canManage={can(P.ACCESS_MANAGE)} />}
                {current === 'odemeler' && <PaymentsTab items={data.payments} userId={id} name={name} onChanged={reload} />}
                {current === 'verdigi' && <Teaching items={data.teaching} showMoney={money_} />}
                {current === 'yorumlar' && <ReviewsTab items={data.reviews} />}
                {current === 'hesap' && <AccountTab data={data} userId={id} name={name} onChanged={reload} />}
            </Body>
        </>
    );
};

/** Ödemesi onaylı ama kursu açılmamış. */
const MissingAccess: React.FC<{ m: any; userId: number; name: string; onDone: () => void; canManage: boolean }> = ({ m, userId, name, onDone, canManage }) => {
    const [open, setOpen] = useState(false);
    return (
        <div>
            <Notice tone="danger" title={`"${m.title}" kursunu satın almış ama kursu açılmamış`} action={canManage && !open ? <Button variant="primary" onClick={() => setOpen(true)}>Kursu aç</Button> : undefined}>
                {money(m.price)}, {dateTime(m.sold_at)}
            </Notice>
            {open && <RestoreBox userId={userId} courseId={m.course_id} who={name} course={m.title} onCancel={() => setOpen(false)} onDone={() => { setOpen(false); onDone(); }} />}
        </div>
    );
};

const Enrollments: React.FC<{ data: any; userId: number; name: string; onChanged: () => void; canManage: boolean }> = ({ data, userId, name, onChanged, canManage }) => {
    // Erişimi kapatılan kurslar da burada durur; geri açmak için sekme aranmasın
    const closed = data.revocations.filter((v: any, i: number, list: any[]) => !v.restored_at && v.title
        && list.findIndex(x => x.course_id === v.course_id) === i
        && !data.enrollments.some((e: any) => e.course_id === v.course_id));
    if (data.enrollments.length === 0 && closed.length === 0) return <Empty text="Bu kişinin kursu yok" sub="Bir kurs satın alınca, ücretsiz bir kursa girince ya da sen hediye edince burada görünür." />;
    return (
        <Rows>
            {data.enrollments.map((e: any) => <EnrollmentRow key={e.enrollment_id} e={e} name={name} onChanged={onChanged} canManage={canManage} />)}
            {closed.map((v: any) => <ClosedRow key={`k${v.id}`} v={v} userId={userId} name={name} onChanged={onChanged} canManage={canManage} />)}
        </Rows>
    );
};

/** Erişimi ekip tarafından kapatılmış kurs. */
const ClosedRow: React.FC<{ v: any; userId: number; name: string; onChanged: () => void; canManage: boolean }> = ({ v, userId, name, onChanged, canManage }) => {
    const [open, setOpen] = useState(false);
    return (
        <div className="bg-white/60 px-4 sm:px-6 py-5">
            <div className="grid grid-cols-1 gap-x-7 gap-y-4 sm:grid-cols-[132px_minmax(0,1fr)] xl:grid-cols-[132px_minmax(0,1.3fr)_minmax(0,1.1fr)_210px] xl:items-center">
                <Cover id={v.course_id} title={v.title} image={v.image_path} className="w-full sm:w-[132px] aspect-video" />
                <div className="min-w-0">
                    <Tag tone="danger">Erişim kapalı</Tag>
                    <a href={`#/kurslar/${v.course_id}`} className="mt-1.5 block text-[17px] leading-snug font-extrabold text-[#0A2A1A] hover:underline underline-offset-4">{v.title}</a>
                    <p className="mt-0.5 text-[14px] text-[#5B6570]">{dateOnly(v.created_at)} kapatıldı{v.revoked_by_name ? `, ${v.revoked_by_name}` : ''}</p>
                </div>
                <div className="sm:col-start-2 xl:col-start-auto min-w-0">
                    <p className="text-[15px] font-bold">%{v.progress} izlemişti</p>
                    <p className="mt-0.5 text-[14px] text-[#5B6570]">Sebep: {v.note}</p>
                </div>
                <div className="sm:col-start-2 xl:col-start-auto flex xl:justify-end">
                    {canManage && !open && <Button size="sm" variant="primary" onClick={() => setOpen(true)}>Erişimi geri aç</Button>}
                </div>
            </div>
            {open && <RestoreBox userId={userId} courseId={v.course_id} who={name} course={v.title} onCancel={() => setOpen(false)} onDone={() => { setOpen(false); onChanged(); }} />}
        </div>
    );
};

const EnrollmentRow: React.FC<{ e: any; name: string; onChanged: () => void; canManage: boolean }> = ({ e, name, onChanged, canManage }) => {
    const [open, setOpen] = useState(false);
    const [closing, setClosing] = useState(false);
    return (
        <div className="bg-white">
            <div className="px-4 sm:px-6 py-5 grid grid-cols-1 gap-x-7 gap-y-4 sm:grid-cols-[132px_minmax(0,1fr)] xl:grid-cols-[132px_minmax(0,1.3fr)_minmax(0,1.1fr)_210px] xl:items-center">
                <Cover id={e.course_id} title={e.title} image={e.image_path} className="w-full sm:w-[132px] aspect-video" />
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5"><KindTag e={e} />{e.state !== 'live' && <Tag tone={COURSE_STATE[e.state]?.tone}>Kurs: {COURSE_STATE[e.state]?.label}</Tag>}</div>
                    <a href={`#/kurslar/${e.course_id}`} className="mt-1.5 block text-[17px] leading-snug font-extrabold text-[#0A2A1A] hover:underline underline-offset-4">{e.title}</a>
                    <p className="mt-0.5 text-[14px] text-[#5B6570]">{[e.instructor_name, `${dateOnly(e.enrollment_date)} katıldı`, e.kind === 'grant' && e.granted_by_name && `${e.granted_by_name} açtı`].filter(Boolean).join(', ')}</p>
                    {['unverified', 'unpaid'].includes(e.kind) && <p className="mt-0.5 text-[14px] font-semibold text-[#84190B]">{KIND[e.kind].means}</p>}
                </div>
                <WatchSummary e={e} className="sm:col-start-2 xl:col-start-auto" />
                <div className="sm:col-start-2 xl:col-start-auto flex flex-wrap xl:justify-end gap-1.5">
                    <Button size="sm" onClick={() => setOpen(o => !o)}>{open ? 'Gizle' : 'Dersleri gör'}</Button>
                    {canManage && <Button size="sm" variant="danger" onClick={() => setClosing(true)}>Erişimi kapat</Button>}
                </div>
            </div>
            {closing && <div className="px-4 sm:px-6 pb-5"><RevokeBox e={e} who={name} course={e.title} onCancel={() => setClosing(false)} onDone={() => { setClosing(false); onChanged(); }} /></div>}
            {open && <div className="px-4 sm:px-6 py-5 bg-[#E9ECEF]"><ProgressList userId={e.user_id} courseId={e.course_id} canEdit onChanged={onChanged} /></div>}
        </div>
    );
};

const PaymentsTab: React.FC<{ items: any[]; userId: number; name: string; onChanged: () => void }> = ({ items, userId, name, onChanged }) => {
    const [restore, setRestore] = useState<any>(null);
    if (items.length === 0) return <Empty text="Bu kişinin ödeme kaydı yok" />;
    return (
        <Rows>
            {items.map(p => (
                <div key={p.id} className="bg-white px-5 sm:px-6 py-5">
                    <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <Tag tone={PAYMENT_STATE[p.state].tone}>{PAYMENT_STATE[p.state].label}</Tag>
                                <span className="text-[14px] text-[#5B6570]">{dateTime(p.created_at)}, sipariş {p.merchant_oid}</span>
                            </div>
                            <p className="mt-1.5 mb-2.5 text-[14px] text-[#5B6570]">{PAYMENT_STATE[p.state].means}</p>
                            <PaymentItems p={p} onRestore={item => setRestore({ p, item })} />
                            {p.invoice && <div className="mt-2.5"><InvoiceLink p={p} /></div>}
                        </div>
                        <p className="text-[20px] font-extrabold tabular-nums sm:text-right">{money(p.amount)}</p>
                    </div>
                    {restore?.p.id === p.id && (
                        <RestoreBox userId={userId} courseId={restore.item.course_id} who={name} course={restore.item.title} onCancel={() => setRestore(null)} onDone={() => { setRestore(null); onChanged(); }} />
                    )}
                </div>
            ))}
        </Rows>
    );
};

const Teaching: React.FC<{ items: any[]; showMoney: boolean }> = ({ items, showMoney }) => (
    <Rows>
        {items.map(c => (
            <a key={c.course_id} href={`#/kurslar/${c.course_id}`} className="group block bg-white px-4 sm:px-6 py-5 hover:bg-[#EEFBF3] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1B7A43]/60">
                <div className="grid grid-cols-1 gap-x-7 gap-y-3 sm:grid-cols-[132px_minmax(0,1fr)] xl:grid-cols-[132px_minmax(0,1.4fr)_minmax(0,1fr)_120px] xl:items-center">
                    <Cover id={c.course_id} title={c.title} image={c.image_path} className="w-full sm:w-[132px] aspect-video" />
                    <div className="min-w-0">
                        <Tag tone={COURSE_STATE[c.state]?.tone}>{COURSE_STATE[c.state]?.label}</Tag>
                        <p className="mt-1.5 text-[17px] leading-snug font-extrabold text-[#0A2A1A] group-hover:underline underline-offset-4">{c.title}</p>
                        <p className="mt-0.5 text-[14px] text-[#5B6570]">{c.price > 0 ? money(c.price) : 'Ücretsiz'}{c.review_count > 0 ? `, ${c.rating.toLocaleString('tr-TR')} puan (${c.review_count})` : ''}</p>
                    </div>
                    <div className="sm:col-start-2 xl:col-start-auto min-w-0">
                        <SplitBar thin legend={false} className="max-w-[260px]" parts={lessonParts(c)} />
                        <p className="mt-1.5 text-[13.5px] text-[#5B6570]">{lessonSentence(c)}</p>
                    </div>
                    <div className="sm:col-start-2 xl:col-start-auto xl:text-right">
                        <p className="text-[15px] font-bold">{number(c.student_total)} öğrenci</p>
                        {showMoney && <p className="text-[17px] font-extrabold tabular-nums">{money(c.revenue)}</p>}
                    </div>
                </div>
            </a>
        ))}
    </Rows>
);

const ReviewsTab: React.FC<{ items: any[] }> = ({ items }) => items.length === 0 ? <Empty text="Bu kişi yorum yazmamış" /> : (
    <Rows>
        {items.map(v => (
            <div key={v.review_id} className="bg-white px-5 sm:px-6 py-4 flex items-start justify-between gap-5">
                <div className="min-w-0">
                    <a href={`#/kurslar/${v.course_id}/yorumlar`} className="text-[15.5px] font-bold hover:underline underline-offset-4">{v.title}</a>
                    <p className="mt-1 text-[15px] leading-relaxed max-w-[75ch]">{v.comment || 'Yazı yazmamış.'}</p>
                    <p className="mt-1 text-[14px] text-[#5B6570]">{ago(v.created_at)}{v.is_hidden ? ', gizli' : ''}</p>
                </div>
                <p className="text-[24px] leading-none font-extrabold shrink-0">{v.rating}<span className="text-[14px] font-bold text-[#5B6570]"> / 5</span></p>
            </div>
        ))}
    </Rows>
);

const AccountTab: React.FC<{ data: any; userId: number; name: string; onChanged: () => void }> = ({ data, userId, name, onChanged }) => {
    const { can } = usePanel();
    const [restore, setRestore] = useState<any>(null);
    if (!data.sanctions.length && !data.reports.length && !data.revocations.length) return <Empty text="Uyarı, askı ya da şikâyet yok" />;
    return (
        <Rows>
            {data.revocations.map((v: any) => (
                <div key={`e${v.id}`} className="bg-white px-5 sm:px-6 py-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2"><Tag tone={v.restored_at ? 'ok' : 'danger'}>{v.restored_at ? 'Erişim geri açıldı' : 'Erişim kapalı'}</Tag><span className="text-[14px] text-[#5B6570]">{dateTime(v.created_at)}{v.revoked_by_name ? `, ${v.revoked_by_name}` : ''}</span></div>
                            <p className="mt-1.5 text-[15.5px] font-bold">{v.title || 'Silinmiş kurs'} (%{v.progress} izlemişti)</p>
                            <p className="mt-0.5 text-[15px]">{v.note}</p>
                        </div>
                        {!v.restored_at && v.title && can(P.ACCESS_MANAGE) && <Button size="sm" variant="primary" onClick={() => setRestore(v)}>Geri aç</Button>}
                    </div>
                    {restore?.id === v.id && <RestoreBox userId={userId} courseId={v.course_id} who={name} course={v.title} onCancel={() => setRestore(null)} onDone={() => { setRestore(null); onChanged(); }} />}
                </div>
            ))}
            {data.sanctions.map((s: any) => (
                <div key={`s${s.id}`} className="bg-white px-5 sm:px-6 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                        <Tag tone={SANCTION[s.type]?.tone}>{SANCTION[s.type]?.label || s.type}</Tag>
                        {s.lifted_at && <Tag tone="ok">Kaldırıldı</Tag>}
                        <span className="text-[14px] text-[#5B6570]">{dateTime(s.created_at)}{s.issued_by_name ? `, ${s.issued_by_name}` : ''}</span>
                    </div>
                    <p className="mt-1.5 text-[15px]">{REASONS.find(x => x.value === s.reason)?.label || s.reason}: {s.note}</p>
                </div>
            ))}
            {data.reports.map((x: any) => (
                <div key={`r${x.id}`} className="bg-white px-5 sm:px-6 py-4">
                    <div className="flex flex-wrap items-center gap-2"><Tag tone="warn">Şikâyet edildi</Tag><span className="text-[14px] text-[#5B6570]">{dateTime(x.created_at)}</span></div>
                    <p className="mt-1.5 text-[15px]">{x.detail || 'Açıklama yazılmamış.'}</p>
                </div>
            ))}
        </Rows>
    );
};

export default PersonDetail;
