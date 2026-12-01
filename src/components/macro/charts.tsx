import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fmt, frDate } from "@/lib/macro/series";

/* Palette validée sur fond sombre (bleu, orange, turquoise). */
const COLORS = ["#338ced", "#e76624", "#00a888"];
const axis = {
  stroke: "#64748b",
  tick: { fill: "#94a3b8", fontSize: 10 },
  tickLine: false,
} as const;
const tip = {
  contentStyle: {
    background: "#0d1120",
    border: "1px solid rgba(255,255,255,0.15)",
    borderRadius: 8,
    fontSize: 12,
  },
  labelStyle: { color: "#e2e8f0" },
  itemStyle: { color: "#e2e8f0" },
} as const;
const short = (d: string) => (d.length === 10 ? `${d.slice(5, 7)}/${d.slice(2, 4)}` : d);

export function Lines({
  data,
  x,
  series,
  digits = 2,
  refs = [],
  height = 220,
  domain,
}: {
  data: Record<string, string | number | null>[];
  x: string;
  series: { key: string; label: string }[];
  digits?: number;
  refs?: number[];
  height?: number;
  domain?: [number, number];
}) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 18, left: -4, bottom: 0 }}>
          <CartesianGrid stroke="rgba(255,255,255,0.07)" vertical={false} />
          <XAxis dataKey={x} {...axis} tickFormatter={short} minTickGap={32} />
          <YAxis
            {...axis}
            width={52}
            domain={domain ?? ["auto", "auto"]}
            tickFormatter={(v: number) => fmt(v, digits)}
          />
          <Tooltip
            {...tip}
            labelFormatter={(l: string) => (l.length === 10 ? frDate(l) : l)}
            formatter={(v: number, n: string) => [fmt(v, digits), n]}
          />
          {series.length > 1 ? <Legend wrapperStyle={{ fontSize: 11 }} /> : null}
          {refs.map((r) => (
            <ReferenceLine key={r} y={r} stroke="#94a3b8" strokeDasharray="4 4" />
          ))}
          {series.map((s, i) => (
            <Line
              key={s.key}
              dataKey={s.key}
              name={s.label}
              stroke={COLORS[i % 3]}
              strokeWidth={2}
              dot={data.length <= 10 ? { r: 4 } : false}
              isAnimationActive={false}
              connectNulls
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Bars({
  data,
  x,
  dataKey,
  label,
  height = 200,
}: {
  data: Record<string, string | number>[];
  x: string;
  dataKey: string;
  label: string;
  height?: number;
}) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="rgba(255,255,255,0.07)" vertical={false} />
          <XAxis dataKey={x} {...axis} tickFormatter={short} minTickGap={32} />
          <YAxis {...axis} width={56} tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} />
          <Tooltip
            {...tip}
            cursor={{ fill: "rgba(255,255,255,0.06)" }}
            labelFormatter={(l: string) => frDate(l)}
            formatter={(v: number) => [fmt(v, 0), label]}
          />
          <Bar dataKey={dataKey} fill={COLORS[0]} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
