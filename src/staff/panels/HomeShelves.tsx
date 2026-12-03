import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { staffApi } from '../staffApi';
import { number, useDebounced, useFilters } from '../panel';
import { Block, Button, Cover, Empty, ErrorBox, Loading, Rows, Tabs, Tag, inputClass } from '../ui';

interface ShelfItem {
    id: number;
    course_id: number;
    title: string;
    image_path: string | null;
    status: string;
    instructor_name: string | null;
    category_name: string | null;
}

interface SearchRow {
    course_id: number;
    title: string;
    instructor_name: string | null;
    category_name: string | null;
    student_count: number | null;
}

const SLOTS = [
    { key: 'featured', label: 'Öne çıkarılan kurslar', where: 'Herkesin gördüğü ana sayfada, "Öne çıkarılan kurslar" başlığı altında.' },
    { key: 'recommended', label: 'Sizin için önerilenler', where: 'Giriş yapmış üyenin ana sayfasında, en üstteki öneri şeridinde.' },
    { key: 'spotlight', label: 'Kayan vitrin', where: 'Giriş yapmamış ziyaretçinin ana sayfasında, kendiliğinden kayan bölümde.' },
];

/** Ana sayfadaki üç şerit. Boş bırakılan şerit kaybolmaz, otomatik dolar. */
const HomeShelves: React.FC = () => {
    const [f, setF] = useFilters({ serit: 'featured' });
    return (
        <>
            <Tabs value={f.serit} onChange={serit => setF({ serit })} options={SLOTS.map(s => ({ value: s.key, label: s.label }))} />
            <ShelfEditor key={f.serit} slot={f.serit} />
        </>
    );
};

const ShelfEditor: React.FC<{ slot: string }> = ({ slot }) => {
    const queryClient = useQueryClient();
    const [term, setTerm] = useState('');
    const typed = useDebounced(term, 250);
    const [picking, setPicking] = useState(false);
    const meta = SLOTS.find(s => s.key === slot) || SLOTS[0];

    const { data, isLoading, error, refetch } = useQuery({ queryKey: ['home-shelves'], queryFn: () => staffApi.homeShelves() });
    const items: ShelfItem[] = data?.[slot]?.items || [];
    const refresh = () => queryClient.invalidateQueries({ queryKey: ['home-shelves'] });
    const fail = (e: Error) => toast.error(e.message);

    const add = useMutation({ mutationFn: (courseId: number) => staffApi.addToShelf(slot, courseId), onSuccess: () => { refresh(); toast.success('Vitrine eklendi'); }, onError: fail });
    const remove = useMutation({ mutationFn: (id: number) => staffApi.removeFromShelf(id), onSuccess: refresh, onError: fail });
    const reorder = useMutation({ mutationFn: (ids: number[]) => staffApi.reorderShelf(slot, ids), onSuccess: refresh, onError: fail });

    /** Bütün sıra birlikte gönderilir; iki kişi aynı anda çalışınca sıra bozulmasın. */
    const move = (index: number, direction: -1 | 1) => {
        const next = [...items];
        const target = index + direction;
        if (target < 0 || target >= next.length) return;
        [next[index], next[target]] = [next[target], next[index]];
        reorder.mutate(next.map(i => i.id));
    };

    const { data: search, isFetching } = useQuery({ queryKey: ['shelf-search', typed], queryFn: () => staffApi.searchShelfCourses(typed), enabled: picking });
    const inShelf = useMemo(() => new Set(items.map(i => i.course_id)), [items]);

    if (isLoading) return <Loading />;
    if (error) return <ErrorBox message={(error as Error).message} onRetry={() => refetch()} />;

    return (
        <>
            <Block
                title={meta.label}
                hint={`${meta.where} ${items.length === 0 ? 'Şu an boş, otomatik liste gösteriliyor.' : `${items.length} kurs seçili.`}`}
                actions={<Button variant={picking ? 'ghost' : 'primary'} onClick={() => setPicking(v => !v)}>{picking ? 'Kapat' : 'Kurs ekle'}</Button>}
            >
                {picking && (
                    <div className="max-w-[760px]">
                        <input autoFocus value={term} onChange={e => setTerm(e.target.value)} placeholder="Kurs adı ya da kategori" aria-label="Kurs ara" className={inputClass} />
                        <ul className="mt-2 max-h-80 overflow-y-auto space-y-[3px]">
                            {(search?.items || []).map((row: SearchRow) => (
                                <li key={row.course_id} className="flex items-center justify-between gap-4 bg-[#F6F7F8] px-4 py-2.5">
                                    <div className="min-w-0">
                                        <p className="text-[15px] font-bold truncate">{row.title}</p>
                                        <p className="text-[13.5px] text-[#5B6570] truncate">{[row.instructor_name, row.category_name, row.student_count ? `${number(row.student_count)} öğrenci` : null].filter(Boolean).join(', ')}</p>
                                    </div>
                                    <Button size="sm" variant="primary" disabled={inShelf.has(row.course_id) || add.isPending} onClick={() => add.mutate(row.course_id)}>{inShelf.has(row.course_id) ? 'Eklendi' : 'Ekle'}</Button>
                                </li>
                            ))}
                        </ul>
                        {!isFetching && (search?.items || []).length === 0 && <p className="mt-3 text-[14.5px] text-[#5B6570]">Yayında böyle bir kurs yok.</p>}
                    </div>
                )}
            </Block>

            {items.length === 0 ? <Empty text="Bu şeritte kurs yok" sub="Kurs ekle düğmesiyle seçebilirsin." /> : (
                <Rows>
                    {items.map((item, index) => (
                        <div key={item.id} className="bg-white px-5 sm:px-6 py-4 flex flex-wrap sm:flex-nowrap items-center gap-x-5 gap-y-3">
                            <span className="w-8 text-[22px] font-extrabold text-[#0A2A1A] tabular-nums">{index + 1}</span>
                            <Cover id={item.course_id} title={item.title} image={item.image_path} className="w-[96px] h-[54px]" />
                            <div className="min-w-0 flex-1">
                                <a href={`#/kurslar/${item.course_id}`} className="block text-[15.5px] font-extrabold truncate hover:underline underline-offset-4">{item.title}</a>
                                <p className="text-[14px] text-[#5B6570] truncate">{[item.instructor_name, item.category_name].filter(Boolean).join(', ')}</p>
                            </div>
                            {item.status !== 'published' && <Tag tone="warn">Yayında değil</Tag>}
                            <div className="flex gap-1.5">
                                <Button size="sm" disabled={index === 0 || reorder.isPending} onClick={() => move(index, -1)}>Yukarı</Button>
                                <Button size="sm" disabled={index === items.length - 1 || reorder.isPending} onClick={() => move(index, 1)}>Aşağı</Button>
                                <Button size="sm" variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(item.id)}>Çıkar</Button>
                            </div>
                        </div>
                    ))}
                </Rows>
            )}
        </>
    );
};

export default HomeShelves;
