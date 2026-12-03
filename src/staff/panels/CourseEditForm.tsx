import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import { staffApi } from '../staffApi';
import { LANGUAGE } from '../panel';
import { ErrorBox, Button, Field, inputClass, textareaClass } from '../ui';

const LEVELS = [
    { value: 'beginner', label: 'Başlangıç' },
    { value: 'intermediate', label: 'Orta' },
    { value: 'advanced', label: 'İleri' },
    { value: 'all', label: 'Tüm seviyeler' },
];
/** Eski kayıtlarda seviye Türkçe yazılmış. */
const LEVEL_KEY: Record<string, string> = { 'Başlangıç': 'beginner', 'Orta': 'intermediate', 'İleri': 'advanced', 'Tüm Seviyeler': 'all' };

/**
 * Kurs bilgilerini düzenleme.
 *
 * Yalnız sunucunun izin verdiği alanlar var; eğitmen, onay durumu ve dersler
 * buradan değişmez. Gerekçe zorunlu ve eğitmene bildirim olarak gider.
 */
const CourseEditForm: React.FC<{ course: any; onCancel: () => void; onSaved: () => void }> = ({ course, onCancel, onSaved }) => {
    const initial = {
        title: course.title || '',
        short_description: course.short_description || '',
        description: course.description || '',
        price: String(course.price ?? ''),
        level: LEVEL_KEY[course.level] || course.level || 'all',
        language: course.language || 'tr',
    };
    const [form, setForm] = useState(initial);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const set = (k: keyof typeof form, v: string) => setForm(p => ({ ...p, [k]: v }));
    const changed = (Object.keys(form) as Array<keyof typeof form>).filter(k => form[k] !== initial[k]);
    const field = cn(inputClass, 'bg-[#F1F3F5]');

    const save = async () => {
        setBusy(true);
        setError(null);
        try {
            const payload: Record<string, unknown> = { note: note.trim() };
            for (const k of changed) payload[k] = k === 'price' ? Number(form[k]) : form[k];
            await staffApi.editCourse(course.course_id, payload);
            onSaved();
        } catch (e: any) { setError(e.message); } finally { setBusy(false); }
    };

    return (
        <div className="bg-white p-5 sm:p-6 text-[#111827]">
            <p className="text-[19px] font-extrabold text-[#0A2A1A]">Kurs bilgilerini düzenle</p>
            <div className="mt-4 max-w-[820px] space-y-4">
                {error && <ErrorBox message={error} />}
                <Field label="Kurs adı"><input value={form.title} onChange={e => set('title', e.target.value)} maxLength={120} className={field} /></Field>
                <Field label="Kısa tanıtım" hint="Kartta ve kurs sayfasında adın altında görünür."><input value={form.short_description} onChange={e => set('short_description', e.target.value)} maxLength={255} className={field} /></Field>
                <Field label="Açıklama"><textarea rows={6} value={form.description} onChange={e => set('description', e.target.value)} className={textareaClass} /></Field>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <Field label="Fiyat (₺)"><input type="number" min={0} step="0.01" value={form.price} onChange={e => set('price', e.target.value)} className={field} /></Field>
                    <Field label="Seviye">
                        <select value={form.level} onChange={e => set('level', e.target.value)} className={field}>
                            {LEVELS.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
                        </select>
                    </Field>
                    <Field label="Dil">
                        <select value={form.language} onChange={e => set('language', e.target.value)} className={field}>
                            {!LANGUAGE[form.language] && <option value={form.language}>{form.language}</option>}
                            {Object.entries(LANGUAGE).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                    </Field>
                </div>
                <Field label="Neden değiştiriyorsun?" hint="Eğitmene bildirim olarak gider."><input value={note} onChange={e => setNote(e.target.value)} className={field} /></Field>
                <div className="flex flex-wrap items-center gap-2">
                    <Button variant="primary" disabled={busy || changed.length === 0 || note.trim().length < 5} onClick={save}>{busy ? 'Kaydediliyor' : 'Kaydet'}</Button>
                    <Button onClick={onCancel} disabled={busy}>Vazgeç</Button>
                    <span className="text-[14px] text-[#5B6570]">{changed.length === 0 ? 'Henüz değişiklik yok' : note.trim().length < 5 ? 'Sebebi yazınca kaydedebilirsin' : `${changed.length} alan değişecek`}</span>
                </div>
            </div>
        </div>
    );
};

export default CourseEditForm;
