import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDate } from '../lib/dates';
import { fmtNumber } from '../lib/units';

/* Charts share one quiet style: no heavy grid, soft fills, tabular tooltips. */

const axis = { fontSize: 11, fill: 'var(--ink-3)' };

interface TooltipPayload {
  name?: string;
  value?: number;
  color?: string;
  dataKey?: string | number;
  payload?: Record<string, unknown>;
}

function ChartTooltip({ active, payload, label, unit, labelFormat }: { active?: boolean; payload?: TooltipPayload[]; label?: string; unit?: string; labelFormat?: (l: string) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-[12px] bg-card3 px-3 py-2 text-[13px] shadow-lg">
      <p className="mb-0.5 font-semibold">{label ? (labelFormat ? labelFormat(label) : formatDate(label, { day: 'numeric', month: 'short', year: 'numeric' })) : ''}</p>
      {payload
        .filter((p) => p.value != null)
        .map((p) => (
          <p key={String(p.dataKey)} className="tabular flex items-center gap-1.5 text-ink2">
            <span className="size-2 rounded-full" style={{ background: p.color }} />
            {p.name}: <span className="font-semibold text-ink">{fmtNumber(p.value, 1)}{unit ? ` ${unit}` : ''}</span>
          </p>
        ))}
    </div>
  );
}

export interface TrendRow {
  date: string;
  value?: number;
  avg?: number;
}

export function TrendChart({ data, unit, target, color = 'var(--accent)', name = 'Value', height = 220 }: { data: TrendRow[]; unit: string; target?: number; color?: string; name?: string; height?: number }) {
  const values = data.flatMap((d) => [d.value, d.avg]).filter((v): v is number => v != null);
  if (target != null) values.push(target);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = Math.max(0.5, (max - min) * 0.15);
  const gid = `g-${name.replace(/\W/g, '')}`;
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.22} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="date" tick={axis} tickLine={false} axisLine={false} minTickGap={28} tickFormatter={(d: string) => formatDate(d)} />
          <YAxis tick={axis} tickLine={false} axisLine={false} width={44} domain={[Math.floor((min - pad) * 10) / 10, Math.ceil((max + pad) * 10) / 10]} tickFormatter={(v: number) => fmtNumber(v, 1)} />
          <Tooltip content={<ChartTooltip unit={unit} />} cursor={{ stroke: 'var(--line)', strokeWidth: 2 }} />
          {target != null && <ReferenceLine y={target} stroke="var(--purple)" strokeDasharray="5 5" label={{ value: 'Target', position: 'insideTopRight', fill: 'var(--purple)', fontSize: 11 }} />}
          <Area type="monotone" dataKey="avg" name="7-day average" stroke={color} strokeWidth={2.5} fill={`url(#${gid})`} connectNulls dot={false} isAnimationActive={false} />
          <Line type="monotone" dataKey="value" name={name} stroke="var(--ink-3)" strokeWidth={0} dot={{ r: 3, fill: 'var(--ink-2)', strokeWidth: 0 }} activeDot={{ r: 5 }} connectNulls isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BarsChart({
  data,
  unit,
  target,
  color = 'var(--blue)',
  name = 'Value',
  height = 200,
  labelFormat,
  tickFormat,
}: {
  data: { label: string; value: number }[];
  unit?: string;
  target?: number;
  color?: string;
  name?: string;
  height?: number;
  labelFormat?: (l: string) => string;
  tickFormat?: (l: string) => string;
}) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} minTickGap={16} tickFormatter={tickFormat ?? ((d: string) => formatDate(d))} />
          <YAxis tick={axis} tickLine={false} axisLine={false} width={44} allowDecimals={false} tickFormatter={(v: number) => (v >= 10000 ? `${Math.round(v / 1000)}k` : fmtNumber(v))} />
          <Tooltip content={<ChartTooltip unit={unit} labelFormat={labelFormat} />} cursor={{ fill: 'var(--line)' }} />
          {target != null && target > 0 && <ReferenceLine y={target} stroke="var(--accent)" strokeDasharray="5 5" />}
          <Bar dataKey="value" name={name} fill={color} radius={[6, 6, 2, 2]} maxBarSize={28} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
