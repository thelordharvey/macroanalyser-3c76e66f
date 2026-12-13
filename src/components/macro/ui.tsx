import type { ReactNode } from "react";
import { CATALOG, STALE_DAYS, fredUrl, type SeriesId } from "@/lib/macro/catalog";
import { ageDays, frDate, last } from "@/lib/macro/series";
import type { Data } from "@/lib/macro/risk";
import type { Dir } from "@/lib/macro/decision";

export type Tone = "good" | "warn" | "bad" | "off";
export const RING: Record<Tone, string> = {
  good: "border-emerald-400/40",
  warn: "border-amber-400/40",
  bad: "border-rose-400/40",
  off: "border-white/10",
};
const BADGE: Record<Tone, string> = {
  good: "border-emerald-400/40 bg-emerald-400/10 text-emerald-300",
  warn: "border-amber-400/40 bg-amber-400/10 text-amber-300",
  bad: "border-rose-400/40 bg-rose-400/10 text-rose-300",
  off: "border-white/15 bg-white/5 text-neutral-300",
};
export const toneOfDir = (d: Dir | null): Tone =>
  d === null ? "off" : d > 0 ? "good" : d < 0 ? "bad" : "warn";
export const arrow = (d: Dir) => (d > 0 ? "▲ soutien" : d < 0 ? "▼ pression" : "● pas d'effet net");

export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-[11px] font-bold ${BADGE[tone]}`}
    >
      {children}
    </span>
  );
}

export function Card({
  title,
  tone = "off",
  children,
  className = "",
}: {
  title?: string;
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`min-w-0 rounded-2xl border bg-white/[0.03] p-4 sm:p-6 ${RING[tone]} ${className}`}
    >
      {title ? (
        <h2 className="mb-4 text-lg font-bold tracking-tight text-white">
          {title}
        </h2>
      ) : null}
      {children}
    </section>
  );
}

export function Plain({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-primary/25 bg-primary/10 px-3 py-2 text-sm leading-relaxed text-neutral-200">
      <span className="font-bold text-primary">En clair : </span>
      {children}
    </p>
  );
}

/** Origine vérifiable d'un chiffre : lien FRED, date d'observation, badge « Périmé ». */
export function Source({ data, ids, today }: { data: Data; ids: SeriesId[]; today: string }) {
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-neutral-400">
      {ids.map((id) => {
        const p = last(data[id] ?? []);
        const stale = p ? ageDays(p[0], today) > STALE_DAYS[CATALOG[id].freq] : false;
        return (
          <span key={id} className="inline-flex items-center gap-1">
            <a
              href={fredUrl(id)}
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-dotted underline-offset-2 hover:text-teal-300"
            >
              FRED {id}
            </a>
            <span>{p ? frDate(p[0]) : "indisponible"}</span>
            {stale ? <Badge tone="warn">Périmé</Badge> : null}
          </span>
        );
      })}
    </span>
  );
}

export function Stat({
  label,
  value,
  note,
  children,
  tone = "off",
}: {
  label: string;
  value: string;
  note?: string;
  children?: ReactNode;
  tone?: Tone;
}) {
  return (
    <div className={`min-w-0 rounded-xl border bg-black/20 p-3 ${RING[tone]}`}>
      <div className="text-[11px] uppercase tracking-wider text-neutral-400">{label}</div>
      <div className="mt-1 break-words text-xl font-bold">{value}</div>
      {note ? <div className="mt-1 text-xs text-neutral-300">{note}</div> : null}
      {children ? <div className="mt-2">{children}</div> : null}
    </div>
  );
}

/** Jauge de -100 à +100 avec le repère des seuils. */
export function Gauge({
  value,
  threshold,
  left,
  right,
}: {
  value: number | null;
  threshold: number;
  left: string;
  right: string;
}) {
  const pos = value === null ? null : ((Math.max(-100, Math.min(100, value)) + 100) / 200) * 100;
  return (
    <div>
      <div className="relative h-2.5 rounded-full bg-white/10">
        {[-threshold, threshold].map((t) => (
          <span
            key={t}
            className="absolute top-0 h-full w-px bg-white/40"
            style={{ left: `${(t + 100) / 2}%` }}
          />
        ))}
        {pos === null ? null : (
          <span
            className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-white"
            style={{ left: `${pos}%` }}
          />
        )}
      </div>
      <div className="mt-1 flex justify-between text-[10px] uppercase tracking-wider text-neutral-400">
        <span>-100 {left}</span>
        <span>{right} +100</span>
      </div>
    </div>
  );
}

export function Table({ head, rows }: { head: ReactNode[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-left text-xs">
        <thead className="uppercase tracking-wider text-neutral-400">
          <tr>
            {head.map((h, i) => (
              <th key={i} className="py-2 pr-3 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/10">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className="py-2 pr-3 align-top">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
