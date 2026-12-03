import React, { useState } from 'react';
import { toast } from 'sonner';
import { staffApi } from '../staffApi';
import { dateTime, number, useLoad } from '../panel';
import { Block, Button, Empty, ErrorBox, Field, Loading, Rows, Tag, inputClass, textareaClass } from '../ui';

const AUDIENCES = [
    { value: 'all', label: 'Herkes', to: 'bütün üyelere' },
    { value: 'students', label: 'Öğrenciler', to: 'bütün öğrencilere' },
    { value: 'instructors', label: 'Eğitmenler', to: 'bütün eğitmenlere' },
    { value: 'staff', label: 'Ekip', to: 'ekibe' },
];

/** Toplu duyuru. Site bildirimi olarak gider, mail gitmez. Geri alınamaz. */
const Announcements: React.FC = () => {
    const { data, error, reload } = useLoad(() => staffApi.announcements(), []);
    const [form, setForm] = useState({ title: '', body: '', audience: 'all', actionUrl: '' });
    const [confirming, setConfirming] = useState(false);
    const [sending, setSending] = useState(false);
    const [failed, setFailed] = useState<string | null>(null);
    const set = (k: keyof typeof form, v: string) => setForm(f => ({ ...f, [k]: v }));
    const ready = form.title.trim().length >= 3 && form.body.trim().length >= 10;

    const send = async () => {
        setSending(true);
        setFailed(null);
        try {
            const res: any = await staffApi.sendAnnouncement({ title: form.title.trim(), body: form.body.trim(), audience: form.audience, actionUrl: form.actionUrl.trim() || undefined });
            toast.success(`Duyuru ${number(res.recipients)} kişiye gitti`);
            setForm({ title: '', body: '', audience: 'all', actionUrl: '' });
            setConfirming(false);
            reload();
        } catch (e: any) { setFailed(e.message); } finally { setSending(false); }
    };

    return (
        <>
            <Block title="Yeni duyuru" hint="Site bildirimi olarak gider, mail gitmez.">
                <div className="max-w-[720px] space-y-4">
                    {failed && <ErrorBox message={failed} />}
                    <Field label="Başlık"><input value={form.title} onChange={e => set('title', e.target.value)} maxLength={160} className={inputClass} placeholder="Bakım çalışması" /></Field>
                    <Field label="Yazı"><textarea rows={4} value={form.body} onChange={e => set('body', e.target.value)} className={textareaClass} /></Field>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Field label="Kime?">
                            <select value={form.audience} onChange={e => set('audience', e.target.value)} className={inputClass}>
                                {AUDIENCES.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
                            </select>
                        </Field>
                        <Field label="Tıklayınca açılacak sayfa" hint="Boş bırakabilirsin."><input value={form.actionUrl} onChange={e => set('actionUrl', e.target.value)} className={inputClass} placeholder="/help" /></Field>
                    </div>
                    {confirming ? (
                        <div className="bg-[#FFF1CC] p-5">
                            <p className="text-[16px] font-extrabold">Bu duyuru {AUDIENCES.find(a => a.value === form.audience)?.to} gidecek</p>
                            <p className="mt-1 text-[14.5px] text-[#374151]">Gönderince geri alamazsın.</p>
                            <div className="mt-3 flex gap-2">
                                <Button variant="primary" onClick={send} disabled={sending}>{sending ? 'Gönderiliyor' : 'Evet, gönder'}</Button>
                                <Button onClick={() => setConfirming(false)} disabled={sending}>Vazgeç</Button>
                            </div>
                        </div>
                    ) : <Button variant="primary" disabled={!ready} onClick={() => setConfirming(true)}>Gönder</Button>}
                </div>
            </Block>

            <h2 className="pt-4 text-[19px] font-extrabold text-[#0A2A1A]">Gönderilmiş duyurular</h2>
            {error && <ErrorBox message={error} onRetry={reload} />}
            {!data ? (!error && <Loading rows={2} />) : data.items.length === 0 ? <Empty text="Henüz duyuru gönderilmedi" /> : (
                <Rows>
                    {data.items.map((a: any) => (
                        <div key={a.id} className="bg-white px-5 sm:px-6 py-5">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[16px] font-extrabold">{a.title}</span>
                                <Tag tone="info">{AUDIENCES.find(x => x.value === a.audience)?.label || a.audience}</Tag>
                                <span className="text-[14px] text-[#5B6570]">{number(a.recipients_count)} kişi, {dateTime(a.sent_at || a.created_at)}{a.created_by_name ? `, ${a.created_by_name}` : ''}</span>
                            </div>
                            <p className="mt-2 text-[15.5px] leading-relaxed whitespace-pre-line max-w-[75ch]">{a.body}</p>
                        </div>
                    ))}
                </Rows>
            )}
        </>
    );
};

export default Announcements;
