"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];
/** Line styles, so series differ by more than their colour. */
const DASHES = [undefined, "6 3", "2 3", "8 3 2 3", "1 4"];
const nf = new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 });

/** Multi-series line chart (series keys other than `x`). */
export function SeriesChart({ data, series, height = 260, xLabel }: { data: Record<string, number | string | null>[]; series: { key: string; label: string }[]; height?: number; xLabel?: string }) {
  if (data.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">Pas encore de données.</p>;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
        <XAxis dataKey="x" fontSize={11} tickLine={false} minTickGap={24} label={xLabel ? { value: xLabel, position: "insideBottom", offset: -4, fontSize: 11 } : undefined} />
        <YAxis fontSize={11} tickLine={false} tickFormatter={(v: number) => nf.format(v)} width={48} />
        <Tooltip formatter={(v) => (typeof v === "number" ? new Intl.NumberFormat("fr-FR").format(v) : String(v))} />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {series.map((s, i) => (
          <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={COLORS[i % COLORS.length]} strokeDasharray={DASHES[i % DASHES.length]} dot={false} strokeWidth={2} connectNulls />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Retention curve with script blocks as shaded areas and detected events. */
export function RetentionChart({
  curve,
  relative,
  spans,
  events,
}: {
  curve: number[];
  relative?: number[] | null;
  spans: { blockId: string; label: string; start: number; end: number }[];
  events: { kind: "drop" | "rewatch"; index: number }[];
}) {
  const data = curve.map((v, i) => ({ x: i, retention: Math.round(v * 1000) / 10, relative: relative?.[i] != null ? Math.round(relative[i]! * 100) / 100 : null }));
  return (
    <ResponsiveContainer width="100%" height={280}>
      <LineChart data={data} margin={{ top: 16, right: 16, bottom: 8, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
        {spans.map((s, i) => (
          <ReferenceArea
            key={s.blockId}
            x1={Math.round(s.start * 99)}
            x2={Math.round(s.end * 99)}
            fill={i % 2 ? "var(--chart-2)" : "var(--chart-4)"}
            fillOpacity={0.08}
            label={{ value: s.label, position: "insideTop", fontSize: 10 }}
          />
        ))}
        <XAxis dataKey="x" fontSize={11} tickFormatter={(v: number) => `${v}%`} />
        <YAxis fontSize={11} unit="%" width={44} />
        <Tooltip formatter={(v) => (typeof v === "number" ? new Intl.NumberFormat("fr-FR").format(v) : String(v))} labelFormatter={(x) => `À ${x} % de la vidéo`} />
        <Line type="monotone" dataKey="retention" name="Rétention (%)" stroke="var(--chart-1)" dot={false} strokeWidth={2} />
        {events.map((e) => (
          <ReferenceDot key={`${e.kind}${e.index}`} x={e.index} y={data[e.index]?.retention ?? 0} r={4} fill={e.kind === "drop" ? "var(--danger)" : "var(--success)"} stroke="none" />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
