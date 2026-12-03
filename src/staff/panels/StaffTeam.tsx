import React, { useState } from 'react';
import { toast } from 'sonner';
import { staffApi } from '../staffApi';
import { dateTime, useLoad, usePanel } from '../panel';
import { Block, Button, ErrorBox, Field, Loading, Person, Rows, Tag, inputClass } from '../ui';

/** Yetkilerin günlük dildeki karşılığı. */
const CAN: Record<string, string> = {
    'content.review': 'Kursları onaylar', 'content.takedown': 'Yayından kaldırır', 'content.delete': 'Kurs siler', 'category.manage': 'Kategori düzenler',
    'user.view': 'Kişileri görür', 'user.sanction': 'Hesap kısıtlar', 'user.delete': 'Hesap siler', 'instructor.verify': 'Eğitmen onaylar',
    'report.handle': 'Şikâyetlere bakar', 'appeal.handle': 'İtirazlara bakar', 'dmca.handle': 'Telife bakar', 'announce.send': 'Duyuru gönderir',
    'finance.view': 'Satışları görür', 'finance.act': 'Paketleri yönetir', 'access.manage': 'Kurs erişimini açıp kapatır',
    'sales.purge': 'Deneme satışlarını siler', 'settings.manage': 'Şirket bilgisini değiştirir', 'system.view': 'Depolamayı görür', 'staff.manage': 'Ekibi yönetir', 'audit.view': 'İşlem geçmişini görür',
};

/**
 * Ekip yönetimi.
 *
 * Sahip rolü buradan verilemez, sunucu da reddeder: panelden sahiplik
 * dağıtılabilseydi tek bir hesabın çalınması her şeyin çalınması olurdu.
 */
const StaffTeam: React.FC = () => {
    const { staff } = usePanel();
    const { data, error, reload } = useLoad(() => staffApi.staffList(), []);
    const [form, setForm] = useState({ email: '', role: 'content_moderator', note: '' });
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState<string | null>(null);
    const [removing, setRemoving] = useState(0);
    const roles = (data?.roles || []).filter((r: any) => r.key !== 'owner');
    const role = roles.find((r: any) => r.key === form.role);

    const add = async () => {
        setBusy(true);
        setFailed(null);
        try {
            await staffApi.addStaff(form.email.trim(), form.role, form.note.trim());
            toast.success('Ekibe eklendi');
            setForm({ email: '', role: form.role, note: '' });
            reload();
        } catch (e: any) { setFailed(e.message); } finally { setBusy(false); }
    };

    return (
        <>
            {error && <ErrorBox message={error} onRetry={reload} />}
            {!data ? (!error && <Loading />) : (
                <Rows>
                    {data.items.map((m: any) => (
                        <div key={m.id} className="bg-white px-5 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="min-w-0 flex flex-col sm:flex-row sm:items-center gap-x-6 gap-y-2">
                                <Person id={m.user_id} name={m.name} sub={m.email} size={52} />
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <Tag tone={m.role === 'owner' ? 'dark' : 'violet'}>{m.roleLabel}</Tag>
                                    {m.user_id === staff.user_id && <Tag tone="ok">Sen</Tag>}
                                    {!m.is_active && <Tag>Yetkisi kapalı</Tag>}
                                    {!m.totp_enabled && <Tag tone="warn">Telefon doğrulaması kurulmamış</Tag>}
                                    <span className="text-[14px] text-[#5B6570]">{m.last_seen_at ? `son giriş ${dateTime(m.last_seen_at)}` : 'hiç girmedi'}</span>
                                </div>
                            </div>
                            {Boolean(m.is_active) && m.role !== 'owner' && m.user_id !== staff.user_id && (removing === m.user_id
                                ? (
                                    <div className="flex gap-1.5 shrink-0">
                                        <Button size="sm" variant="dangerSolid" onClick={async () => {
                                            try { await staffApi.disableStaff(m.user_id); toast.success('Yetki kaldırıldı'); setRemoving(0); reload(); } catch (e: any) { toast.error(e.message); }
                                        }}>Evet, kaldır</Button>
                                        <Button size="sm" onClick={() => setRemoving(0)}>Vazgeç</Button>
                                    </div>
                                )
                                : <Button size="sm" variant="danger" onClick={() => setRemoving(m.user_id)}>Yetkisini kaldır</Button>)}
                        </div>
                    ))}
                </Rows>
            )}

            <Block title="Ekibe kişi ekle" hint="Kişinin sitede hesabı olmalı. Panele ilk girişinde telefonuna doğrulama kurar.">
                <div className="max-w-[720px] space-y-4">
                    {failed && <ErrorBox message={failed} />}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Field label="E-postası"><input value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} className={inputClass} placeholder="ornek@mail.com" /></Field>
                        <Field label="Görevi">
                            <select value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))} className={inputClass}>
                                {roles.map((r: any) => <option key={r.key} value={r.key}>{r.label}</option>)}
                            </select>
                        </Field>
                    </div>
                    {role && <div className="flex flex-wrap gap-1.5">{role.permissions.map((p: string) => <Tag key={p} tone="ok">{CAN[p] || p}</Tag>)}</div>}
                    <Field label="Not" hint="Boş bırakabilirsin."><input value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} className={inputClass} /></Field>
                    <Button variant="primary" disabled={!form.email.trim() || busy} onClick={add}>{busy ? 'Ekleniyor' : 'Ekle'}</Button>
                </div>
            </Block>
        </>
    );
};

export default StaffTeam;
