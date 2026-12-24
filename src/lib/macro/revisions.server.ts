// Révisions des chiffres macro : compare la version actuelle d'une série (FRED/ALFRED) à la version précédente.
// Aucune valeur inventée : si une série ou son historique manque, on le dit.
import type { RevKind, RevResult, RevRow, RevSeries } from "./revisions";
type Def = { id: string; label: string; unit: string; kind: RevKind; min: number; tf: "diff" | "mom" | "level" | "qoq" };
const DEFS: Def[] = [
  { id: "PAYEMS", label: "Emploi non agricole (variation mensuelle)", unit: "k", kind: "growth", min: 25, tf: "diff" },
  { id: "UNRATE", label: "Taux de chômage", unit: "%", kind: "unemp", min: 0.1, tf: "level" },
  { id: "RSAFS", label: "Ventes au détail (variation mensuelle)", unit: "%", kind: "growth", min: 0.2, tf: "mom" },
  { id: "GDPC1", label: "PIB réel (variation trimestrielle annualisée)", unit: "%", kind: "growth", min: 0.3, tf: "qoq" },
  { id: "CPIAUCSL", label: "CPI (variation mensuelle)", unit: "%", kind: "inflation", min: 0.05, tf: "mom" },
  { id: "PCEPILFE", label: "PCE sous-jacent (variation mensuelle)", unit: "%", kind: "inflation", min: 0.05, tf: "mom" },
];

let cache: { at: number; data: RevResult } | null = null;
const TTL = 60 * 60 * 1000;

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url, { signal: AbortSignal.timeout(12_000), headers: { accept: "application/json" } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`); // jamais l'URL : elle contient la clé
  return (await r.json()) as T;
}

type Obs = [string, number][];
async function obsAt(key: string, id: string, vintage: string, start: string): Promise<Obs> {
  const j = await getJson<{ observations: { date: string; value: string }[] }>(
    `https://api.stlouisfed.org/fred/series/observations?series_id=${id}&realtime_start=${vintage}&realtime_end=${vintage}&observation_start=${start}&api_key=${key}&file_type=json&sort_order=asc`,
  );
  return j.observations.filter((o) => o.value !== "." && o.value !== "").map((o) => [o.date, Number(o.value)]);
}

function transform(tf: Def["tf"], s: Obs): Map<string, number> {
  const m = new Map<string, number>();
  for (let i = 0; i < s.length; i++) {
    const [d, v] = s[i];
    if (tf === "level") m.set(d, v);
    else if (i > 0) {
      const p = s[i - 1][1];
      if (tf === "diff") m.set(d, v - p);
      else if (tf === "mom" && p) m.set(d, (v / p - 1) * 100);
      else if (tf === "qoq" && p) m.set(d, ((v / p) ** 4 - 1) * 100);
    }
  }
  return m;
}

const round = (v: number, tf: Def["tf"]) => (tf === "diff" ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100);

async function one(key: string, d: Def, since: string): Promise<RevSeries> {
  const base = { id: d.id, label: d.label, unit: d.unit, kind: d.kind, min: d.min, rows: [] as RevRow[] };
  try {
    const v = await getJson<{ vintage_dates: string[] }>(
      `https://api.stlouisfed.org/fred/series/vintagedates?series_id=${d.id}&realtime_start=${since}&api_key=${key}&file_type=json&sort_order=desc&limit=6`,
    );
    const dates = v.vintage_dates ?? [];
    if (dates.length < 2) return { ...base, error: "historique des versions insuffisant" };
    const [now, prev] = dates;
    const start = new Date(Date.parse(now) - 400 * 86400_000).toISOString().slice(0, 10);
    const [a, b] = await Promise.all([obsAt(key, d.id, now, start), obsAt(key, d.id, prev, start)]);
    const A = transform(d.tf, a);
    const B = transform(d.tf, b);
    const dts = [...A.keys()].slice(-3);
    const rows: RevRow[] = dts.map((date) => {
      const n = A.get(date) ?? null;
      const p = B.get(date) ?? null;
      return {
        date,
        now: n === null ? null : round(n, d.tf),
        prev: p === null ? null : round(p, d.tf),
        diff: n === null || p === null ? null : round(n - p, d.tf),
      };
    });
    return { ...base, rows, vintageNow: now, vintagePrev: prev };
  } catch (e) {
    return { ...base, error: e instanceof Error ? e.message : "erreur" };
  }
}

export async function loadRevisions(): Promise<RevResult> {
  if (cache && Date.now() - cache.at < TTL) return cache.data;
  const key = process.env["FRED_API_KEY"];
  if (!key)
    return {
      series: DEFS.map((d) => ({ ...d, rows: [], error: "FRED_API_KEY manquante" })),
      fetchedAt: new Date().toISOString(),
    };
  const since = new Date(Date.now() - 800 * 86400_000).toISOString().slice(0, 10);
  const series = await Promise.all(DEFS.map((d) => one(key, d, since)));
  const data = { series, fetchedAt: new Date().toISOString() };
  if (series.some((s) => s.rows.length)) cache = { at: Date.now(), data };
  return data;
}
