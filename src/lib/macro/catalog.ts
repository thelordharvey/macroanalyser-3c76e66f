export type Freq = "D" | "Dw" | "W" | "M" | "Ml" | "Q" | "Ql";

/** Âge maximal (jours depuis la date d'observation) avant le badge « Périmé ». */
export const STALE_DAYS: Record<Freq, number> = {
  D: 8,
  Dw: 14,
  W: 16,
  M: 100,
  Ml: 130,
  Q: 220,
  Ql: 300,
};

type Meta = { label: string; freq: Freq; years: number };
const m = (
  label: string,
  freq: Freq,
  years = freq === "D" || freq === "Dw" || freq === "W" ? 3 : 5,
): Meta => ({ label, freq, years });

export const CATALOG = {
  DFEDTARU: m("Fed funds, borne haute", "D"),
  DFEDTARL: m("Fed funds, borne basse", "D"),
  DFF: m("Fed funds effectif", "D"),
  DGS3MO: m("Trésor US 3 mois", "D"),
  DGS2: m("Trésor US 2 ans", "D"),
  DGS5: m("Trésor US 5 ans", "D"),
  DGS10: m("Trésor US 10 ans", "D"),
  DGS30: m("Trésor US 30 ans", "D"),
  DFII10: m("Taux réel 10 ans (TIPS)", "D"),
  T10YIE: m("Inflation anticipée 10 ans", "D"),
  T5YIFR: m("Inflation anticipée 5 ans dans 5 ans", "D"),
  THREEFYTP10: m("Prime de terme 10 ans (Kim-Wright)", "Dw"),
  BAMLH0A0HYM2: m("Écart de crédit High Yield", "D"),
  BAMLC0A0CM: m("Écart de crédit Investment Grade", "D"),
  VIXCLS: m("VIX", "D"),
  VXVCLS: m("VIX 3 mois", "D"),
  SP500: m("S&P 500", "D"),
  NFCI: m("Conditions financières (Chicago Fed)", "W"),
  STLFSI4: m("Stress financier (St. Louis Fed)", "W"),
  DTWEXBGS: m("Dollar large (indice Fed)", "Dw"),
  CPIAUCSL: m("CPI", "M"),
  CPILFESL: m("CPI sous-jacent", "M"),
  PCEPILFE: m("PCE sous-jacent", "M"),
  PPIFIS: m("PPI demande finale", "M"),
  MICH: m("Inflation anticipée (Michigan)", "M"),
  UNRATE: m("Taux de chômage", "M"),
  PAYEMS: m("Emplois non agricoles", "M"),
  ICSA: m("Inscriptions au chômage", "W"),
  SAHMREALTIME: m("Règle de Sahm", "M"),
  CES0500000003: m("Salaire horaire moyen", "M"),
  GDPNOW: m("PIB en temps réel (Atlanta Fed)", "Q"),
  A191RL1Q225SBEA: m("PIB réel (t/t annualisé)", "Q"),
  RSAFS: m("Ventes au détail", "M"),
  INDPRO: m("Production industrielle", "M"),
  MORTGAGE30US: m("Taux hypothécaire 30 ans", "W"),
  PERMIT: m("Permis de construire", "M"),
  HOUST: m("Mises en chantier", "M"),
  EXHOSLUSM495S: m("Ventes de logements anciens", "M"),
  HSN1F: m("Ventes de logements neufs", "M"),
  MSACSR: m("Stock de logements neufs (mois)", "M"),
  CSUSHPINSA: m("Prix immobiliers Case-Shiller", "Ml"),
  NASDAQCOM: m("Nasdaq Composite", "D"),
  GFDEBTN: m("Dette publique fédérale (millions $)", "Ql"),
  A091RC1Q027SBEA: m("Intérêts payés par l'État (Md$, rythme annuel)", "Ql"),
} satisfies Record<string, Meta>;

export type SeriesId = keyof typeof CATALOG;
export const SERIES_IDS = Object.keys(CATALOG) as SeriesId[];
/** Vrai si la série est absente ou trop ancienne pour être utilisée. */
export function isStale(
  data: Partial<Record<SeriesId, [string, number][]>>,
  id: SeriesId,
  today: string,
) {
  const s = data[id];
  const date = s?.[s.length - 1]?.[0];
  return (
    !date || (Date.parse(today) - Date.parse(date)) / 86_400_000 > STALE_DAYS[CATALOG[id].freq]
  );
}

export const fredUrl = (id: string) => `https://fred.stlouisfed.org/series/${id}`;

/** Réunions du FOMC (jour de la décision). Source : federalreserve.gov. 2027 : dates provisoires. */
export const FOMC_DECISIONS = [
  "2026-12-09",
  "2027-01-27",
  "2027-03-17",
  "2027-04-28",
  "2027-06-09",
  "2027-07-28",
  "2027-09-15",
  "2027-10-27",
  "2027-11-17",
];
export const FOMC_URL = "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm";

/** Publications suivies dans le calendrier, reconnues par leur nom officiel sur FRED. */
export const RELEASES: [RegExp, string][] = [
  [/^Consumer Price Index$/i, "Inflation CPI"],
  [/^Producer Price Index$/i, "Prix à la production (PPI)"],
  [/^Employment Situation$/i, "Rapport emploi (NFP)"],
  [/^Personal Income and Outlays$/i, "Revenus et inflation PCE"],
  [/^Gross Domestic Product$/i, "PIB"],
  [/Advance Monthly Sales for Retail/i, "Ventes au détail"],
  [/^Unemployment Insurance Weekly Claims Report$/i, "Inscriptions au chômage"],
  [/Industrial Production and Capacity Utilization/i, "Production industrielle"],
  [/^New Residential Construction$/i, "Mises en chantier et permis"],
  [/^New Residential Sales$/i, "Ventes de logements neufs"],
  [/^Existing Home Sales$/i, "Ventes de logements anciens"],
  [/Case-Shiller Home Price/i, "Prix immobiliers Case-Shiller"],
  [/^Surveys of Consumers$/i, "Confiance des consommateurs (Michigan)"],
  [/^Job Openings and Labor Turnover Survey$/i, "Offres d'emploi (JOLTS)"],
];
