import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { staffApi, PERMISSIONS as P } from '../staffApi';
import { money, useDebounced, usePanel } from '../panel';
import { Block, Button, Empty, ErrorBox, Field, Loading, Rows, Tag, inputClass, textareaClass } from '../ui';

interface BundleCourse { id: number; title: string; price: number; status?: string; instructor_name?: string | null }
interface Bundle {
    id: number; title: string; description: string | null; price: number; is_active: boolean;
    list_total: number; savings_percent: number; courses: BundleCourse[];
}

const MIN = 2;
const MAX = 5;

/** Birkaç kursu tek fiyata satmak. Fiyat sunucuda ayrıca doğrulanır. */
const Bundles: React.FC = () => {
    const { can } = usePanel();
    const queryClient = useQueryClient();
    const [editing, setEditing] = useState<Bundle | 'new' | null>(null);
    const [removing, setRemoving] = useState(0);
    const { data, isLoading, error, refetch } = useQuery({ queryKey: ['staff-bundles'], queryFn: () => staffApi.bundles() });
    const refresh = () => queryClient.invalidateQueries({ queryKey: ['staff-bundles'] });
    const remove = useMutation({ mutationFn: (id: number) => staffApi.deleteBundle(id), onSuccess: () => { toast.success('Paket silindi'); setRemoving(0); refresh(); }, onError: (e: Error) => toast.error(e.message) });
    const items: Bundle[] = data?.items || [];
    const canEdit = can(P.FINANCE_ACT);

    if (isLoading) return <Loading />;
    if (error) return <ErrorBox message={(error as Error).message} onRetry={() => refetch()} />;

    return (
        <>
            {canEdit && !editing && <Button variant="primary" onClick={() => setEditing('new')}>Yeni paket</Button>}
            {editing && <BundleForm initial={editing === 'new' ? null : editing} onDone={() => { setEditing(null); refresh(); toast.success('Paket kaydedildi'); }} onCancel={() => setEditing(null)} />}

            {items.length === 0 ? <Empty text="Henüz paket yok" sub={`${MIN} ile ${MAX} arası yayındaki kursu tek fiyata satabilirsin.`} /> : (
                <Rows>
                    {items.map(b => {
                        const offline = b.courses.some(c => c.status && c.status !== 'published');
                        return (
                            <div key={b.id} className="bg-white px-5 sm:px-6 py-6 grid grid-cols-1 gap-x-8 gap-y-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_190px] lg:items-start">
                                <div className="min-w-0">
                                    <div className="flex flex-wrap gap-1.5">
                                        {!b.is_active ? <Tag>Kapalı</Tag> : offline ? <Tag tone="warn">Bir kursu yayında değil</Tag> : <Tag tone="ok">Satışta</Tag>}
                                    </div>
                                    <p className="mt-2 text-[18px] font-extrabold text-[#0A2A1A]">{b.title}</p>
                                    {b.description && <p className="mt-1 text-[14.5px] text-[#5B6570]">{b.description}</p>}
                                </div>
                                <ol className="space-y-[3px]">
                                    {b.courses.map(c => (
                                        <li key={c.id} className="flex justify-between gap-4 bg-[#F6F7F8] px-4 py-2 text-[14.5px]">
                                            <a href={`#/kurslar/${c.id}`} className="font-semibold truncate hover:underline underline-offset-4">{c.title}</a>
                                            <span className="text-[#5B6570] tabular-nums shrink-0">{money(c.price)}</span>
                                        </li>
                                    ))}
                                </ol>
                                <div className="lg:text-right">
                                    <p className="text-[24px] leading-none font-extrabold tabular-nums">{money(b.price)}</p>
                                    <p className="mt-1.5 text-[14px] text-[#5B6570]">ayrı ayrı {money(b.list_total)}</p>
                                    <p className="text-[14px] font-bold text-[#16613A]">%{b.savings_percent} indirim</p>
                                    {canEdit && (
                                        <div className="mt-3 flex lg:justify-end gap-1.5">
                                            {removing === b.id ? (
                                                <><Button size="sm" variant="dangerSolid" disabled={remove.isPending} onClick={() => remove.mutate(b.id)}>Evet, sil</Button><Button size="sm" onClick={() => setRemoving(0)}>Vazgeç</Button></>
                                            ) : (
                                                <><Button size="sm" onClick={() => setEditing(b)}>Düzenle</Button><Button size="sm" variant="danger" onClick={() => setRemoving(b.id)}>Sil</Button></>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </Rows>
            )}
        </>
    );
};

const BundleForm: React.FC<{ initial: Bundle | null; onDone: () => void; onCancel: () => void }> = ({ initial, onDone, onCancel }) => {
    const [title, setTitle] = useState(initial?.title || '');
    const [description, setDescription] = useState(initial?.description || '');
    const [price, setPrice] = useState(initial ? String(initial.price) : '');
    const [isActive, setIsActive] = useState(initial ? initial.is_active : true);
    const [courses, setCourses] = useState<BundleCourse[]>(initial?.courses || []);
    const [term, setTerm] = useState('');
    const typed = useDebounced(term, 250);

    const { data: search } = useQuery({ queryKey: ['bundle-course-search', typed], queryFn: () => staffApi.searchShelfCourses(typed) });
    const listTotal = useMemo(() => courses.reduce((s, c) => s + (Number(c.price) || 0), 0), [courses]);
    const numericPrice = Number(String(price).replace(',', '.')) || 0;
    const savings = listTotal > 0 && numericPrice > 0 ? Math.round((1 - numericPrice / listTotal) * 100) : 0;

    const save = useMutation({
        mutationFn: () => {
            const body = { title, description, price: numericPrice, isActive, courseIds: courses.map(c => c.id) };
            return initial ? staffApi.updateBundle(initial.id, body) : staffApi.createBundle(body);
        },
        onSuccess: onDone,
    });

    const add = (row: any) => {
        if (courses.length >= MAX || courses.some(c => c.id === row.course_id)) return;
        setCourses([...courses, { id: row.course_id, title: row.title, price: Number(row.price) || 0, instructor_name: row.instructor_name }]);
    };
    const move = (i: number, d: -1 | 1) => {
        const j = i + d;
        if (j < 0 || j >= courses.length) return;
        const next = [...courses];
        [next[i], next[j]] = [next[j], next[i]];
        setCourses(next);
    };

    const problem = title.trim().length < 3 ? 'Paketin adını yaz'
        : courses.length < MIN ? `En az ${MIN} kurs seç`
            : !(numericPrice > 0) ? 'Fiyatını yaz'
                : numericPrice >= listTotal ? 'Fiyat, kursların toplamından düşük olmalı' : null;

    return (
        <Block title={initial ? 'Paketi düzenle' : 'Yeni paket'}>
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
                <div className="space-y-4">
                    <Field label="Paketin adı"><input value={title} onChange={e => setTitle(e.target.value)} maxLength={160} placeholder="Web Geliştirici Paketi" className={inputClass} /></Field>
                    <Field label="Kısa açıklama"><textarea value={description} onChange={e => setDescription(e.target.value)} maxLength={500} rows={3} placeholder="Paketin kime ne kazandırdığını iki cümlede anlat." className={textareaClass} /></Field>
                    <Field label="Fiyatı (₺)"><input value={price} onChange={e => setPrice(e.target.value)} inputMode="decimal" placeholder="899" className={inputClass} /></Field>
                    <label className="flex items-center gap-2.5 text-[15px] font-semibold"><input type="checkbox" className="w-5 h-5 accent-[#1B7A43]" checked={isActive} onChange={e => setIsActive(e.target.checked)} />Satışta olsun</label>
                    <p className="bg-[#E1F8EA] px-4 py-3 text-[15px]">Kursların toplamı <b>{money(listTotal)}</b>{savings > 0 && <>, pakette <b>%{savings} indirim</b></>}</p>
                </div>
                <div>
                    <p className="text-[14px] font-bold mb-1.5">Paketteki kurslar ({courses.length} / {MAX})</p>
                    {courses.length === 0 ? <p className="mb-3 text-[14.5px] text-[#5B6570]">Aşağıdan en az {MIN} kurs ekle. İlk sıradaki önde görünür.</p> : (
                        <ol className="mb-4 space-y-[3px]">
                            {courses.map((c, i) => (
                                <li key={c.id} className="flex flex-wrap items-center gap-2 bg-[#F6F7F8] px-4 py-2">
                                    <span className="text-[15px] font-extrabold w-5">{i + 1}</span>
                                    <span className="flex-1 min-w-[140px] text-[14.5px] font-semibold truncate">{c.title}</span>
                                    <span className="text-[14px] text-[#5B6570] tabular-nums">{money(c.price)}</span>
                                    <Button size="sm" onClick={() => move(i, -1)} disabled={i === 0}>Yukarı</Button>
                                    <Button size="sm" variant="danger" onClick={() => setCourses(courses.filter(x => x.id !== c.id))}>Çıkar</Button>
                                </li>
                            ))}
                        </ol>
                    )}
                    <input value={term} onChange={e => setTerm(e.target.value)} placeholder="Yayındaki kurslarda ara" aria-label="Kurs ara" className={inputClass} />
                    <ul className="mt-2 max-h-72 overflow-y-auto space-y-[3px]">
                        {(search?.items || []).map((row: any) => {
                            const added = courses.some(c => c.id === row.course_id);
                            return (
                                <li key={row.course_id} className="flex items-center justify-between gap-3 bg-[#F6F7F8] px-4 py-2.5">
                                    <div className="min-w-0">
                                        <p className="text-[14.5px] font-bold truncate">{row.title}</p>
                                        <p className="text-[13.5px] text-[#5B6570] truncate">{row.instructor_name}, {money(row.price)}</p>
                                    </div>
                                    <Button size="sm" variant="primary" disabled={added || courses.length >= MAX} onClick={() => add(row)}>{added ? 'Eklendi' : 'Ekle'}</Button>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            </div>
            {save.isError && <div className="mt-4"><ErrorBox message={(save.error as Error).message} /></div>}
            <div className="mt-6 flex flex-wrap items-center gap-2">
                <Button variant="primary" disabled={Boolean(problem) || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Kaydediliyor' : 'Kaydet'}</Button>
                <Button onClick={onCancel}>Vazgeç</Button>
                {problem && <span className="text-[14px] text-[#5B6570]">{problem}</span>}
            </div>
        </Block>
    );
};

export default Bundles;
