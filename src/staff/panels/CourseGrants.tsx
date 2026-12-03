import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { staffApi } from '../staffApi';
import { dateOnly, money, useDebounced, useLoad } from '../panel';
import { Block, Button, Empty, ErrorBox, Field, Loading, Meter, Person, Rows, inputClass } from '../ui';
import { GiftBox } from './shared';

/** Kurs hediyeleri: kime, hangi kurs, neden ve ne kadar izlemiş. */
const CourseGrants: React.FC = () => {
    const { data, error, reload } = useLoad(() => staffApi.grants({ limit: 100 }), []);
    const [course, setCourse] = useState<any>(null);
    const [picking, setPicking] = useState(false);
    const [removing, setRemoving] = useState(0);
    const close = () => { setCourse(null); setPicking(false); };

    const revoke = async (g: any) => {
        try {
            await staffApi.revokeGrant(g.enrollment_id);
            toast.success('Hediye geri alındı');
            setRemoving(0); reload();
        } catch (e: any) { toast.error(e.message); }
    };

    return (
        <>
            {course ? <GiftBox courseId={course.course_id} courseTitle={course.title} onCancel={close} onDone={() => { close(); reload(); }} />
                : picking ? <CoursePicker onPick={setCourse} onCancel={close} />
                    : <Button variant="primary" onClick={() => setPicking(true)}>Kurs hediye et</Button>}

            {error && <ErrorBox message={error} onRetry={reload} />}
            {!data ? (!error && <Loading />) : data.items.length === 0 ? <Empty text="Henüz kurs hediye edilmedi" /> : (
                <Rows>
                    {data.items.map((g: any) => (
                        <div key={g.enrollment_id} className="bg-white px-5 sm:px-6 py-5">
                            <div className="grid grid-cols-1 gap-x-7 gap-y-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,0.8fr)_190px] lg:items-center">
                                <Person id={g.user_id} name={g.user_name} sub={g.email} />
                                <div className="min-w-0">
                                    <a href={`#/kurslar/${g.course_id}`} className="text-[15.5px] font-extrabold hover:underline underline-offset-4">{g.course_title}</a>
                                    <p className="text-[14px] text-[#5B6570]">{[dateOnly(g.enrollment_date), g.granted_by_name, g.grant_note].filter(Boolean).join(', ')}</p>
                                </div>
                                <Meter value={Number(g.progress_percentage) || 0} label="İlerleme" />
                                {removing === g.enrollment_id
                                    ? <div className="flex lg:justify-end gap-1.5"><Button size="sm" variant="dangerSolid" onClick={() => revoke(g)}>Evet, geri al</Button><Button size="sm" onClick={() => setRemoving(0)}>Vazgeç</Button></div>
                                    : <div className="flex lg:justify-end"><Button size="sm" variant="danger" onClick={() => setRemoving(g.enrollment_id)}>Geri al</Button></div>}
                            </div>
                        </div>
                    ))}
                </Rows>
            )}
        </>
    );
};

const CoursePicker: React.FC<{ onPick: (c: any) => void; onCancel: () => void }> = ({ onPick, onCancel }) => {
    const [q, setQ] = useState('');
    const [items, setItems] = useState<any[] | null>(null);
    const term = useDebounced(q.trim(), 300);
    useEffect(() => {
        if (term.length < 2) { setItems(null); return; }
        let live = true;
        staffApi.searchGrantCourses(term).then(d => { if (live) setItems(d.items); }).catch(() => { if (live) setItems([]); });
        return () => { live = false; };
    }, [term]);
    return (
        <Block title="Hangi kurs?">
            <div className="max-w-[640px]">
                <Field label="Kurs adı" hint="Yalnız yayındaki kurslar çıkar."><input value={q} onChange={e => setQ(e.target.value)} className={inputClass} autoFocus /></Field>
                {items && items.length === 0 && <p className="mt-2 text-[14.5px] text-[#5B6570]">Yayında böyle bir kurs yok.</p>}
                {items && items.length > 0 && (
                    <ul className="mt-2 max-h-72 overflow-y-auto space-y-[3px]">
                        {items.map(c => (
                            <li key={c.course_id}>
                                <button type="button" onClick={() => onPick(c)} className={cn('w-full bg-[#F6F7F8] px-4 py-2.5 text-left hover:bg-[#E1F8EA]', 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1B7A43]/60')}>
                                    <span className="block text-[15px] font-bold">{c.title}</span>
                                    <span className="block text-[13.5px] text-[#5B6570]">{c.instructor_name || 'Eğitmeni yok'}, {Number(c.price) > 0 ? money(c.price) : 'ücretsiz'}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                <div className="mt-4"><Button onClick={onCancel}>Vazgeç</Button></div>
            </div>
        </Block>
    );
};

export default CourseGrants;
