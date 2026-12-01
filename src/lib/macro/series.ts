/** Point = [date ISO "YYYY-MM-DD", valeur]. Les séries sont triées par date croissante. */
export type Point = [string, number];
export type Series = Point[];

export const DAY = 86_400_000;
const ts = (d: string) => Date.parse(`${d}T00:00:00Z`);
export const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => iso(ts(d) + n * DAY);
export const ageDays = (from: string, to: string) => Math.round((ts(to) - ts(from)) / DAY);

export function addMonths(d: string, n: number) {
  const x = new Date(ts(d));
  x.setUTCDate(1);
  x.setUTCMonth(x.getUTCMonth() + n);
  return iso(x.getTime());
}

/** Index de la dernière observation <= date, ou -1. */
export function idxAsOf(s: Series, date: string) {
  let lo = 0;
  let hi = s.length - 1;
  let res = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (s[mid][0] <= date) {
      res = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return res;
}
export const upTo = (s: Series, date: string) => s.slice(0, idxAsOf(s, date) + 1);
export const asOf = (s: Series, date: string): Point | null => s[idxAsOf(s, date)] ?? null;
export const last = (s: Series): Point | null => s[s.length - 1] ?? null;
export function exact(s: Series, date: string): number | null {
  const p = asOf(s, date);
  return p && p[0] === date ? p[1] : null;
}

/** Variation sur n observations (différence). */
export function diffN(s: Series, n: number): number | null {
  return s.length > n ? s[s.length - 1][1] - s[s.length - 1 - n][1] : null;
}
export function pctN(s: Series, n: number): number | null {
  return s.length > n ? (s[s.length - 1][1] / s[s.length - 1 - n][1] - 1) * 100 : null;
}
export function mean(a: number[]) {
  return a.reduce((x, y) => x + y, 0) / a.length;
}
export const avgLast = (s: Series, n: number) =>
  s.length >= n ? mean(s.slice(-n).map((p) => p[1])) : null;

/* Calculs mensuels PAR DATE : un mois manquant donne null, jamais un décalage silencieux. */
export function monthChange(s: Series, date: string, months: number): number | null {
  const a = exact(s, date);
  const b = exact(s, addMonths(date, -months));
  return a === null || b === null ? null : a - b;
}
export function monthPct(s: Series, date: string, months: number): number | null {
  const a = exact(s, date);
  const b = exact(s, addMonths(date, -months));
  return a === null || b === null ? null : (a / b - 1) * 100;
}
export function annualised3m(s: Series, date: string): number | null {
  const p = monthPct(s, date, 3);
  return p === null ? null : (Math.pow(1 + p / 100, 4) - 1) * 100;
}
/** Dernière date pour laquelle le calcul est possible. */
export function lastValid(s: Series, fn: (d: string) => number | null): Point | null {
  for (let i = s.length - 1; i >= 0; i--) {
    const v = fn(s[i][0]);
    if (v !== null) return [s[i][0], v];
  }
  return null;
}

export const clip = (x: number, lo = -1, hi = 1) => Math.min(hi, Math.max(lo, x));

/** Valeurs de deux séries aux dates communes. */
export function join(a: Series, b: Series): [string, number, number][] {
  const m = new Map(b);
  const out: [string, number, number][] = [];
  for (const [d, v] of a) {
    const w = m.get(d);
    if (w !== undefined) out.push([d, v, w]);
  }
  return out;
}

export function pearson(x: number[], y: number[]): number | null {
  if (x.length < 20 || x.length !== y.length) return null;
  const mx = mean(x);
  const my = mean(y);
  let n = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < x.length; i++) {
    n += (x[i] - mx) * (y[i] - my);
    dx += (x[i] - mx) ** 2;
    dy += (y[i] - my) ** 2;
  }
  return dx && dy ? n / Math.sqrt(dx * dy) : null;
}

export const fmt = (v: number | null | undefined, d = 2, unit = "") =>
  v === null || v === undefined || !Number.isFinite(v)
    ? "Indisponible"
    : `${(Math.abs(v) < 0.5 / 10 ** d ? 0 : v).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d })}${unit}`;
export const signed = (v: number | null | undefined, d = 2, unit = "") =>
  v === null || v === undefined || !Number.isFinite(v)
    ? "Indisponible"
    : `${v >= 0.5 / 10 ** d ? "+" : ""}${fmt(v, d, unit)}`;
export const frDate = (d: string | null | undefined) =>
  d ? d.split("-").reverse().join("/") : "—";
