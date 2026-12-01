import { CATALOG, FOMC_DECISIONS, STALE_DAYS, type SeriesId } from "./catalog";
import {
  addMonths,
  ageDays,
  annualised3m,
  avgLast,
  clip,
  diffN,
  fmt,
  last,
  lastValid,
  monthChange,
  monthPct,
  asOf,
  signed,
  type Series,
} from "./series";
import type { Data } from "./risk";

export type Pillar = "Inflation" | "Emploi" | "Activité" | "Marché";
export const PILLAR_WEIGHT: Record<Pillar, number> = {
  Inflation: 40,
  Emploi: 30,
  Activité: 15,
  Marché: 15,
};

export type FedComponent = {
  pillar: Pillar;
  label: string;
  weight: number;
  series: SeriesId[];
  rule: string;
  raw: string;
  date: string | null;
  points: number | null;
};
type Def = Omit<FedComponent, "raw" | "date" | "points"> & {
  calc: (
    d: (id: SeriesId) => Series,
  ) => { value: number; date: string; points: number; raw: string } | null;
};

/** Calcul sur la dernière observation de la série principale ; null si la base de comparaison manque. */
const monthly = (
  s: Series,
  fn: (date: string) => number | null,
  points: (v: number) => number,
  unit: string,
  digits = 1,
) => {
  const p = last(s);
  if (!p) return null;
  const v = fn(p[0]);
  if (v === null) return null;
  return { value: v, date: p[0], points: clip(points(v)), raw: `${fmt(v, digits)}${unit}` };
};

export const FED_DEFS: Def[] = [
  {
    pillar: "Inflation",
    label: "PCE sous-jacent sur 12 mois",
    weight: 2,
    series: ["PCEPILFE"],
    rule: "(x - 2) / 1 : cible Fed 2 % = 0, 3 % = +1",
    calc: (d) =>
      monthly(
        d("PCEPILFE"),
        (t) => monthPct(d("PCEPILFE"), t, 12),
        (v) => v - 2,
        " %",
      ),
  },
  {
    pillar: "Inflation",
    label: "PCE sous-jacent, 3 mois annualisé",
    weight: 1,
    series: ["PCEPILFE"],
    rule: "(x - 2) / 1,5",
    calc: (d) =>
      monthly(
        d("PCEPILFE"),
        (t) => annualised3m(d("PCEPILFE"), t),
        (v) => (v - 2) / 1.5,
        " %",
      ),
  },
  {
    pillar: "Inflation",
    label: "CPI sous-jacent sur 1 mois",
    weight: 1,
    series: ["CPILFESL"],
    rule: "(x - 0,2) / 0,2",
    calc: (d) =>
      monthly(
        d("CPILFESL"),
        (t) => monthPct(d("CPILFESL"), t, 1),
        (v) => (v - 0.2) / 0.2,
        " %",
        2,
      ),
  },
  {
    pillar: "Inflation",
    label: "PPI sur 12 mois",
    weight: 0.5,
    series: ["PPIFIS"],
    rule: "(x - 2) / 2",
    calc: (d) =>
      monthly(
        d("PPIFIS"),
        (t) => monthPct(d("PPIFIS"), t, 12),
        (v) => (v - 2) / 2,
        " %",
      ),
  },
  {
    pillar: "Inflation",
    label: "Anticipations 5 ans dans 5 ans",
    weight: 0.5,
    series: ["T5YIFR"],
    rule: "(x - 2,25) / 0,5",
    calc: (d) =>
      monthly(
        d("T5YIFR"),
        (t) => asOf(d("T5YIFR"), t)?.[1] ?? null,
        (v) => (v - 2.25) / 0.5,
        " %",
        2,
      ),
  },
  {
    pillar: "Inflation",
    label: "Anticipations Michigan 1 an",
    weight: 0.5,
    series: ["MICH"],
    rule: "(x - 3) / 1,5",
    calc: (d) =>
      monthly(
        d("MICH"),
        (t) => asOf(d("MICH"), t)?.[1] ?? null,
        (v) => (v - 3) / 1.5,
        " %",
      ),
  },
  {
    pillar: "Emploi",
    label: "Règle de Sahm",
    weight: 1.5,
    series: ["SAHMREALTIME"],
    rule: "(0,2 - x) / 0,3 : >= 0,5 signale une récession (-1)",
    calc: (d) =>
      monthly(
        d("SAHMREALTIME"),
        (t) => asOf(d("SAHMREALTIME"), t)?.[1] ?? null,
        (v) => (0.2 - v) / 0.3,
        " pt",
        2,
      ),
  },
  {
    pillar: "Emploi",
    label: "Chômage, variation sur 3 mois",
    weight: 1,
    series: ["UNRATE"],
    rule: "-x / 0,3",
    calc: (d) =>
      monthly(
        d("UNRATE"),
        (t) => monthChange(d("UNRATE"), t, 3),
        (v) => -v / 0.3,
        " pt",
      ),
  },
  {
    pillar: "Emploi",
    label: "Créations d'emplois, moyenne 3 mois",
    weight: 1.5,
    series: ["PAYEMS"],
    rule: "(x - 75) / 100, en milliers",
    calc: (d) =>
      monthly(
        d("PAYEMS"),
        (t) => {
          const c = monthChange(d("PAYEMS"), t, 3);
          return c === null ? null : c / 3;
        },
        (v) => (v - 75) / 100,
        " k",
        0,
      ),
  },
  {
    pillar: "Emploi",
    label: "Inscriptions au chômage, 4 sem. vs 13 sem.",
    weight: 1,
    series: ["ICSA"],
    rule: "-x / 10 (%)",
    calc: (d) =>
      monthly(
        d("ICSA"),
        () => {
          const a = avgLast(d("ICSA"), 4);
          const b = avgLast(d("ICSA"), 13);
          return a === null || b === null ? null : (a / b - 1) * 100;
        },
        (v) => -v / 10,
        " %",
      ),
  },
  {
    pillar: "Emploi",
    label: "Salaires sur 12 mois",
    weight: 1,
    series: ["CES0500000003"],
    rule: "(x - 3,5) / 1",
    calc: (d) =>
      monthly(
        d("CES0500000003"),
        (t) => monthPct(d("CES0500000003"), t, 12),
        (v) => v - 3.5,
        " %",
      ),
  },
  {
    pillar: "Activité",
    label: "Ventes au détail sur 3 mois",
    weight: 1,
    series: ["RSAFS"],
    rule: "(x - 0,75) / 1",
    calc: (d) =>
      monthly(
        d("RSAFS"),
        (t) => monthPct(d("RSAFS"), t, 3),
        (v) => v - 0.75,
        " %",
      ),
  },
  {
    pillar: "Activité",
    label: "PIB GDPNow",
    weight: 1,
    series: ["GDPNOW"],
    rule: "(x - 2) / 2",
    calc: (d) =>
      monthly(
        d("GDPNOW"),
        (t) => asOf(d("GDPNOW"), t)?.[1] ?? null,
        (v) => (v - 2) / 2,
        " %",
      ),
  },
  {
    pillar: "Activité",
    label: "Production industrielle sur 3 mois",
    weight: 0.5,
    series: ["INDPRO"],
    rule: "x / 1",
    calc: (d) =>
      monthly(
        d("INDPRO"),
        (t) => monthPct(d("INDPRO"), t, 3),
        (v) => v,
        " %",
      ),
  },
  {
    pillar: "Activité",
    label: "Mises en chantier sur 3 mois",
    weight: 0.5,
    series: ["HOUST"],
    rule: "x / 10",
    calc: (d) =>
      monthly(
        d("HOUST"),
        (t) => monthPct(d("HOUST"), t, 3),
        (v) => v / 10,
        " %",
      ),
  },
  {
    pillar: "Marché",
    label: "Taux 2 ans moins Fed funds effectif",
    weight: 2,
    series: ["DGS2", "DFF"],
    rule: "x / 0,5 pt : positif = hausses anticipées",
    calc: (d) =>
      monthly(
        d("DGS2"),
        (t) => {
          const a = asOf(d("DGS2"), t);
          const b = asOf(d("DFF"), t);
          return a && b ? a[1] - b[1] : null;
        },
        (v) => v / 0.5,
        " pt",
        2,
      ),
  },
  {
    pillar: "Marché",
    label: "Taux 2 ans, variation 20 séances",
    weight: 1,
    series: ["DGS2"],
    rule: "x / 0,25 pt",
    calc: (d) =>
      monthly(
        d("DGS2"),
        () => diffN(d("DGS2"), 20),
        (v) => v / 0.25,
        " pt",
        2,
      ),
  },
];

export function computeFed(data: Data, today: string) {
  const get = (id: SeriesId) => data[id] ?? [];
  const components: FedComponent[] = FED_DEFS.map(({ calc, ...def }) => {
    const out = calc(get);
    if (!out) return { ...def, raw: "Indisponible", date: null, points: null };
    const stale = ageDays(out.date, today) > STALE_DAYS[CATALOG[def.series[0]].freq];
    return {
      ...def,
      raw: stale ? `${out.raw} · périmé, exclu` : out.raw,
      date: out.date,
      points: stale ? null : out.points,
    };
  });
  let sum = 0;
  let used = 0;
  let coverage = 0;
  const pillars = (Object.keys(PILLAR_WEIGHT) as Pillar[]).map((name) => {
    const all = components.filter((c) => c.pillar === name);
    const ok = all.filter((c) => c.points !== null);
    const wOk = ok.reduce((a, c) => a + c.weight, 0);
    const wAll = all.reduce((a, c) => a + c.weight, 0);
    const value = wOk ? ok.reduce((a, c) => a + c.weight * (c.points as number), 0) / wOk : null;
    if (value !== null) {
      sum += value * PILLAR_WEIGHT[name];
      used += PILLAR_WEIGHT[name];
    }
    coverage += (PILLAR_WEIGHT[name] * wOk) / wAll;
    return { name, weight: PILLAR_WEIGHT[name], score: value === null ? null : value * 100 };
  });
  const hy = diffN(get("BAMLH0A0HYM2"), 20);
  const stress = last(get("STLFSI4"));
  const penalty =
    15 * Math.max(hy === null ? 0 : clip(hy / 0.75, 0, 1), stress ? clip(stress[1], 0, 1) : 0);
  // Sans la mesure d'inflation visée par la Fed (PCE sous-jacent), aucun biais n'est affiché.
  const hasPce = components[0].points !== null;
  const score =
    used && coverage >= 60 && hasPce ? clip((sum / used) * 100 - penalty, -100, 100) : null;
  const bias =
    score === null
      ? "Indéterminé"
      : score >= 25
        ? "Biais hausse"
        : score <= -25
          ? "Biais baisse"
          : "Biais maintien";
  const upper = last(get("DFEDTARU"));
  const lower = last(get("DFEDTARL"));
  const meeting = FOMC_DECISIONS.find((d) => d >= today) ?? null;
  const cpi = get("CPIAUCSL");
  const cpiLast = last(cpi);
  const inflation = {
    cpiDate: cpiLast?.[0] ?? null,
    cpiYoY: cpiLast ? monthPct(cpi, cpiLast[0], 12) : null,
    cpiYoYLast: lastValid(cpi, (t) => monthPct(cpi, t, 12)),
    cpiMoM: cpiLast ? monthPct(cpi, cpiLast[0], 1) : null,
    cpiMissingBase: cpiLast ? addMonths(cpiLast[0], -12) : null,
  };
  return {
    score,
    bias,
    coverage,
    penalty,
    components,
    pillars,
    inflation,
    range: upper && lower ? `${fmt(lower[1], 2)} % à ${fmt(upper[1], 2)} %` : "Indisponible",
    rangeDate: upper?.[0] ?? null,
    meeting,
    daysToMeeting: meeting ? ageDays(today, meeting) : null,
    penaltyText: `Stress financier : ${signed(-penalty, 1)} pt (écart HY 20 séances et STLFSI4, maximum -15)`,
  };
}
export type Fed = ReturnType<typeof computeFed>;
