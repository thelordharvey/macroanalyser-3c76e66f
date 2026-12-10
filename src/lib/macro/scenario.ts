import type { SeriesId } from "./catalog";
import { addMonths, last, type Series } from "./series";
import type { Data } from "./risk";

/**
 * Scénarios « et si… » : on ajoute une observation hypothétique à la fin des séries réelles,
 * puis le même moteur (Fed, Risk-On/Off, or, taux → Bourse, T-S-C) recalcule tout.
 * Rien n'est écrit dans les données réelles : le résultat est une SIMULATION.
 */
export type Shock = {
  /** Borne haute de la Fed visée, en % (null = valeur réelle inchangée). */
  fedUpper: number | null;
  /** Variations de marché, appliquées à la dernière valeur réelle. */
  d2: number; // taux 2 ans, pb
  d10: number; // taux 10 ans, pb
  dReal: number; // taux réel 10 ans, pb
  dBe: number; // inflation anticipée 10 ans, pb
  dVix: number; // VIX, points
  sp: number; // S&P 500, %
  dHy: number; // écart de crédit High Yield, pb
  usd: number; // dollar large, %
  /** Prochaines publications mensuelles simulées (ignorées si prints = false). */
  prints: boolean;
  coreCpi: number; // CPI sous-jacent, % sur 1 mois
  corePce: number; // PCE sous-jacent, % sur 1 mois
  payrolls: number; // créations d'emplois, en milliers
  dUnrate: number; // variation du chômage, points
};

export const NEUTRAL: Shock = {
  fedUpper: null,
  d2: 0,
  d10: 0,
  dReal: 0,
  dBe: 0,
  dVix: 0,
  sp: 0,
  dHy: 0,
  usd: 0,
  prints: false,
  coreCpi: 0.25,
  corePce: 0.2,
  payrolls: 75,
  dUnrate: 0,
};

export type Preset = { id: string; label: string; hint: string; shock: Partial<Shock> };

/** Ordres de grandeur typiques d'une réaction de marché, à ajuster avec les curseurs. */
export const PRESETS: Preset[] = [
  {
    id: "cpi-hot",
    label: "CPI plus chaud",
    hint: "Inflation sous-jacente bien au-dessus des attentes",
    shock: {
      prints: true,
      coreCpi: 0.5,
      corePce: 0.4,
      d2: 15,
      d10: 12,
      dReal: 10,
      dBe: 3,
      sp: -1.5,
      dVix: 3,
      usd: 0.8,
    },
  },
  {
    id: "cpi-cold",
    label: "CPI plus froid",
    hint: "Inflation sous-jacente sous les attentes",
    shock: {
      prints: true,
      coreCpi: 0.1,
      corePce: 0.1,
      d2: -15,
      d10: -12,
      dReal: -10,
      dBe: -3,
      sp: 1.5,
      dVix: -2,
      usd: -0.8,
    },
  },
  {
    id: "nfp-strong",
    label: "NFP fort",
    hint: "Emploi solide, chômage en baisse",
    shock: { prints: true, payrolls: 250, dUnrate: -0.1, d2: 12, d10: 10, dReal: 8, sp: 0.3, usd: 0.6 },
  },
  {
    id: "nfp-weak",
    label: "NFP faible",
    hint: "Emploi en panne, chômage en hausse",
    shock: {
      prints: true,
      payrolls: -50,
      dUnrate: 0.2,
      d2: -18,
      d10: -12,
      dReal: -8,
      sp: -1,
      dVix: 4,
      usd: -0.5,
    },
  },
  {
    id: "fed-hawk",
    label: "Fed plus dure",
    hint: "Hausse de taux ou ton très ferme",
    shock: { d2: 20, d10: 15, dReal: 12, sp: -2, dVix: 4, dHy: 15, usd: 1 },
  },
  {
    id: "fed-dove",
    label: "Fed plus souple",
    hint: "Pause ou ton conciliant",
    shock: { d2: -20, d10: -15, dReal: -12, sp: 1.5, dVix: -2, dHy: -10, usd: -1 },
  },
  {
    id: "oil",
    label: "Choc pétrolier",
    hint: "Pétrole en forte hausse : inflation attendue plus haute",
    shock: {
      prints: true,
      coreCpi: 0.4,
      corePce: 0.3,
      dBe: 15,
      d10: 10,
      d2: 8,
      sp: -2,
      dVix: 6,
      dHy: 20,
      usd: 0.5,
    },
  },
  {
    id: "stress",
    label: "Panique financière",
    hint: "Fuite vers la sécurité : VIX, crédit et obligations",
    shock: { d2: -30, d10: -25, dReal: -20, dBe: -8, sp: -6, dVix: 18, dHy: 90, usd: 1 },
  },
  {
    id: "calm",
    label: "Détente",
    hint: "Moins de tensions, pétrole et taux en baisse",
    shock: { dBe: -10, d10: -8, d2: -5, sp: 2, dVix: -3, dHy: -10, usd: -0.4 },
  },
];

export function applyShock(data: Data, s: Shock, today: string): Data {
  const out: Data = { ...data };

  /** Séries journalières ou hebdomadaires : nouvelle séance à la date du jour. */
  const daily = (id: SeriesId, fn: (v: number) => number) => {
    const base: Series | undefined = out[id];
    const p = base ? last(base) : null;
    if (!base || !p) return;
    const at = p[0] > today ? p[0] : today;
    const point: [string, number] = [at, fn(p[1])];
    out[id] = p[0] === at ? [...base.slice(0, -1), point] : [...base, point];
  };
  /** Séries mensuelles : le mois suivant la dernière publication. */
  const monthly = (id: SeriesId, fn: (v: number) => number) => {
    const base: Series | undefined = out[id];
    const p = base ? last(base) : null;
    if (!base || !p) return;
    out[id] = [...base, [addMonths(p[0], 1), fn(p[1])] as [string, number]];
  };

  if (s.fedUpper !== null) {
    const u = s.fedUpper;
    daily("DFEDTARU", () => u);
    daily("DFEDTARL", () => u - 0.25);
    daily("DFF", () => u - 0.12);
  }
  daily("DGS2", (v) => Math.max(0, v + s.d2 / 100));
  daily("DGS10", (v) => Math.max(0, v + s.d10 / 100));
  daily("DFII10", (v) => v + s.dReal / 100);
  daily("T10YIE", (v) => v + s.dBe / 100);
  daily("T5YIFR", (v) => v + s.dBe / 200);
  daily("VIXCLS", (v) => Math.max(9, v + s.dVix));
  daily("VXVCLS", (v) => Math.max(9, v + s.dVix * 0.6));
  daily("SP500", (v) => v * (1 + s.sp / 100));
  daily("NASDAQCOM", (v) => v * (1 + (s.sp * 1.3) / 100));
  daily("BAMLH0A0HYM2", (v) => Math.max(1, v + s.dHy / 100));
  daily("BAMLC0A0CM", (v) => Math.max(0.3, v + s.dHy / 300));
  daily("DTWEXBGS", (v) => v * (1 + s.usd / 100));
  // Approximation : un écart de crédit +100 pb ≈ +0,4 sur le NFCI et +1 sur le STLFSI4.
  daily("NFCI", (v) => v + s.dHy * 0.004);
  daily("STLFSI4", (v) => v + s.dHy * 0.01);

  if (s.prints) {
    monthly("CPILFESL", (v) => v * (1 + s.coreCpi / 100));
    monthly("CPIAUCSL", (v) => v * (1 + s.coreCpi / 100));
    monthly("PCEPILFE", (v) => v * (1 + s.corePce / 100));
    monthly("UNRATE", (v) => v + s.dUnrate);
    monthly("PAYEMS", (v) => v + s.payrolls);
    // Approximation de la règle de Sahm : la moyenne 3 mois du chômage bouge d'un tiers de la variation.
    monthly("SAHMREALTIME", (v) => Math.max(0, v + s.dUnrate / 3));
  }
  return out;
}
