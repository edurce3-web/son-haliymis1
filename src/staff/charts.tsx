import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import { Button } from './ui';

/*
 * Panelin grafikleri. Renk tek: marka yeşili. Çizgi ve ızgara yok; en yüksek
 * gün doğrudan yazılır, kalanı üzerine gelince ya da tabloda görünür.
 */

const SERIES = '#1B7A43';

const dayLabel = (day: string, long = false) => {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('tr-TR', long
        ? { day: 'numeric', month: 'long', weekday: 'long' }
        : { day: 'numeric', month: 'short' });
};

export const ColumnChart: React.FC<{
    /** Grafiğin ne gösterdiği; ekran okuyucu ve tablo başlığı için */
    name: string;
    data: Array<{ day: string; value: number; note?: string }>;
    format: (v: number) => string;
    emptyText: string;
}> = ({ name, data, format, emptyText }) => {
    const [hover, setHover] = useState<number | null>(null);
    const [table, setTable] = useState(false);
    const max = Math.max(0, ...data.map(d => d.value));
    const peak = max > 0 ? data.findIndex(d => d.value === max) : -1;

    if (max === 0) return <p className="py-8 text-[15px] text-[#5B6570]">{emptyText}</p>;

    const shown = hover ?? peak;
    const ticks = [0, Math.floor((data.length - 1) / 2), data.length - 1];

    return (
        <figure>
            {table ? (
                <div className="max-h-[260px] overflow-y-auto">
                    <table className="w-full text-[14px]">
                        <caption className="sr-only">{name}</caption>
                        <thead>
                            <tr className="text-left text-[#5B6570]">
                                <th className="py-1.5 pr-4 font-bold">Gün</th>
                                <th className="py-1.5 text-right font-bold">Değer</th>
                            </tr>
                        </thead>
                        <tbody>
                            {[...data].reverse().map((d, i) => (
                                <tr key={d.day} className={i % 2 ? '' : 'bg-[#F6F7F8]'}>
                                    <td className="py-1.5 px-2">{dayLabel(d.day, true)}</td>
                                    <td className="py-1.5 px-2 text-right font-bold tabular-nums">{format(d.value)}{d.note ? <span className="ml-2 font-medium text-[#5B6570]">{d.note}</span> : null}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <div className="relative pt-11" role="img" aria-label={`${name}. En yüksek gün ${dayLabel(data[peak].day, true)}: ${format(max)}`}>
                    {/* Değer etiketi: üzerine gelinen, yoksa en yüksek gün */}
                    <div
                        className="absolute top-0 pointer-events-none whitespace-nowrap"
                        style={{ left: `${((shown + 0.5) / data.length) * 100}%`, transform: `translateX(${shown < data.length * 0.12 ? '-12%' : shown > data.length * 0.88 ? '-88%' : '-50%'})` }}
                    >
                        <span className="block text-[16px] leading-none font-extrabold text-[#111827]">{format(data[shown].value)}</span>
                        <span className="block mt-1 text-[12.5px] text-[#5B6570]">{dayLabel(data[shown].day, true)}{data[shown].note ? `, ${data[shown].note}` : ''}</span>
                    </div>
                    <div className="flex items-end gap-[2px] h-[150px]" onMouseLeave={() => setHover(null)}>
                        {data.map((d, i) => (
                            <button
                                key={d.day} type="button" aria-label={`${dayLabel(d.day, true)}: ${format(d.value)}`}
                                onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                                className="flex-1 min-w-0 h-full flex items-end justify-center cursor-default focus-visible:outline-none"
                            >
                                <span
                                    className="block w-full max-w-[24px] transition-[background-color] duration-150"
                                    style={{
                                        height: d.value > 0 ? `${Math.max(3, (d.value / max) * 100)}%` : '3px',
                                        background: d.value === 0 ? '#E1E5E3' : shown === i ? SERIES : '#8CC9A4',
                                    }}
                                />
                            </button>
                        ))}
                    </div>
                    <div className="relative h-5 mt-2 text-[12.5px] font-semibold text-[#5B6570]">
                        {ticks.map((t, i) => (
                            <span
                                key={t} className="absolute whitespace-nowrap"
                                style={{ left: `${((t + 0.5) / data.length) * 100}%`, transform: `translateX(${i === 0 ? '0' : i === 2 ? '-100%' : '-50%'})` }}
                            >
                                {dayLabel(data[t].day)}
                            </span>
                        ))}
                    </div>
                </div>
            )}
            <div className="mt-3">
                <Button size="sm" onClick={() => setTable(t => !t)}>{table ? 'Grafik olarak gör' : 'Tablo olarak gör'}</Button>
            </div>
        </figure>
    );
};

/** Bir bütünün parçaları. Her parçanın adı ve sayısı altta yazılır. */
export const SplitBar: React.FC<{
    parts: Array<{ key: string; label: string; value: number; color: string; onClick?: () => void }>;
    thin?: boolean; legend?: boolean; className?: string;
}> = ({ parts, thin, legend = true, className }) => {
    const total = parts.reduce((s, p) => s + p.value, 0);
    const visible = parts.filter(p => p.value > 0);
    return (
        <div className={className}>
            <div className={cn('flex gap-[2px] w-full', thin ? 'h-2' : 'h-4')} role="img" aria-label={visible.map(p => `${p.label}: ${p.value}`).join(', ') || 'Veri yok'}>
                {total === 0
                    ? <span className="flex-1 bg-[#E4E7EB]" />
                    : visible.map(p => <span key={p.key} title={`${p.label}: ${p.value}`} style={{ flexGrow: p.value, flexBasis: 0, minWidth: 4, background: p.color }} />)}
            </div>
            {legend && (
                <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                    {parts.map(p => {
                        const inner = (
                            <>
                                <span className="w-3 h-3 shrink-0" style={{ background: p.color }} aria-hidden />
                                <span className="text-[14px] font-semibold text-[#374151]">{p.label}</span>
                                <span className="text-[14px] font-extrabold text-[#111827] tabular-nums">{p.value}</span>
                            </>
                        );
                        return (
                            <li key={p.key}>
                                {p.onClick
                                    ? <button type="button" onClick={p.onClick} className="inline-flex items-center gap-2 hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7A43]/60">{inner}</button>
                                    : <span className="inline-flex items-center gap-2">{inner}</span>}
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
};
