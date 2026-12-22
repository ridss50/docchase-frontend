'use client';
import { Table2, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Panel } from '@/components/common/page';
import { Button } from '@/components/ui/button';

export interface Series { key: string; label: string; color: 1 | 2 | 3 }
interface Props { title: string; description?: string; data: Record<string, string | number | null>[]; x: string; xLabel?: (v: string) => string; series: Series[]; kind: 'line' | 'bar' | 'hbar' | 'stack'; unit?: string; empty: string; className?: string }
const axis = { fontSize: 11, fill: 'var(--chart-axis)' };

function Tip({ active, payload, label, xLabel, unit }: { active?: boolean; payload?: { name: string; value: number | null; color: string }[]; label?: string; xLabel: (v: string) => string; unit: string }) {
  if (!active || !payload?.length) return null;
  return <div className="rounded-md border bg-popover px-2.5 py-2 text-xs shadow-md"><p className="mb-1 font-medium">{xLabel(String(label))}</p>{payload.map((p) => <p key={p.name} className="flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: p.color }} aria-hidden /><span className="text-muted-foreground">{p.name}</span><span className="ml-auto pl-3 font-medium tabular-nums">{p.value ?? '—'}{p.value === null ? '' : unit}</span></p>)}</div>;
}
/** One axis per chart, a legend only when there is more than one series, and a table view of the same numbers. */
export function ChartCard({ title, description, data, x, xLabel = (v) => v, series, kind, unit = '', empty, className }: Props) {
  const [table, setTable] = useState(false);
  const has = data.some((d) => series.some((s) => Number(d[s.key]) > 0));
  const tip = <Tooltip content={<Tip xLabel={xLabel} unit={unit} />} cursor={kind === 'line' ? { stroke: 'var(--chart-grid)' } : { fill: 'var(--muted)', opacity: 0.6 }} />;
  const horizontal = kind === 'hbar';
  return (
    <Panel title={title} description={description} className={className} action={<Button variant="ghost" size="icon-xs" aria-pressed={table} aria-label={table ? `Show ${title} as a chart` : `Show ${title} as a table`} onClick={() => setTable(!table)}>{table ? <TrendingUp /> : <Table2 />}</Button>}>
      {series.length > 1 && !table && <ul className="mb-2 flex gap-4 text-xs text-muted-foreground">{series.map((s) => <li key={s.key} className="flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: `var(--chart-${s.color})` }} aria-hidden />{s.label}</li>)}</ul>}
      {!has ? <p className="grid h-48 place-items-center text-center text-muted-foreground">{empty}</p> : table ? (
        <div className="max-h-52 overflow-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-1.5 font-medium">{horizontal ? 'Name' : 'Period'}</th>{series.map((s) => <th key={s.key} className="py-1.5 text-right font-medium">{s.label}</th>)}</tr></thead><tbody>{data.map((d) => <tr key={String(d[x])} className="border-b last:border-0"><td className="py-1.5">{xLabel(String(d[x]))}</td>{series.map((s) => <td key={s.key} className="py-1.5 text-right">{d[s.key] ?? '—'}{d[s.key] === null ? '' : unit}</td>)}</tr>)}</tbody></table></div>
      ) : (
        <div className="h-52" role="img" aria-label={`${title} chart. Use the table button for exact values.`}>
          <ResponsiveContainer width="100%" height="100%">
            {kind === 'line' ? (
              <LineChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" /><XAxis dataKey={x} tickFormatter={xLabel} tick={axis} tickLine={false} axisLine={false} /><YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />{tip}
                {series.map((s) => <Line key={s.key} dataKey={s.key} name={s.label} stroke={`var(--chart-${s.color})`} strokeWidth={2} dot={{ r: 3, strokeWidth: 0, fill: `var(--chart-${s.color})` }} activeDot={{ r: 5, stroke: 'var(--card)', strokeWidth: 2 }} connectNulls isAnimationActive={false} />)}
              </LineChart>
            ) : (
              <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 8, right: 12, left: horizontal ? 8 : -18, bottom: 0 }} barGap={2} barCategoryGap={horizontal ? '30%' : '28%'}>
                <CartesianGrid vertical={horizontal} horizontal={!horizontal} stroke="var(--chart-grid)" />
                {horizontal ? <><XAxis type="number" tick={axis} tickLine={false} axisLine={false} allowDecimals={false} /><YAxis type="category" dataKey={x} tickFormatter={xLabel} tick={axis} tickLine={false} axisLine={false} width={104} /></> : <><XAxis dataKey={x} tickFormatter={xLabel} tick={axis} tickLine={false} axisLine={false} /><YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} /></>}
                {tip}
                {series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={`var(--chart-${s.color})`} maxBarSize={horizontal ? 14 : 28} isAnimationActive={false} stroke="var(--card)" strokeWidth={kind === 'stack' ? 2 : 0} {...(kind === 'stack' ? { stackId: 'a' } : {})} radius={horizontal ? [0, 4, 4, 0] : kind === 'stack' && i < series.length - 1 ? 0 : [4, 4, 0, 0]} />)}
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </Panel>
  );
}
