// Types et règles partagés (client + serveur) pour les révisions des chiffres macro.
import type { Dir, Decision } from "./decision";

export type RevKind = "growth" | "inflation" | "unemp";
export type RevRow = { date: string; prev: number | null; now: number | null; diff: number | null };
export type RevSeries = {
  id: string;
  label: string;
  unit: string;
  kind: RevKind;
  min: number; // seuil à partir duquel une révision est jugée notable
  rows: RevRow[];
  vintageNow?: string;
  vintagePrev?: string;
  error?: string;
};
export type RevResult = { series: RevSeries[]; fetchedAt: string };

/** Effet d'une révision sur l'or, selon la formation : croissance ou inflation plus fortes → or baisse ; chômage plus haut → or monte. */
export function revisionScore(series: RevSeries[]): { dir: -1 | 0 | 1; score: number; facts: string[] } {
  let score = 0;
  const facts: string[] = [];
  for (const s of series) {
    const tot = s.rows.reduce((a, r) => a + (r.diff ?? 0), 0);
    if (!s.rows.length || Math.abs(tot) < s.min) continue;
    const up = tot > 0;
    const gold = s.kind === "unemp" ? (up ? 1 : -1) : up ? -1 : 1;
    score += gold;
    facts.push(
      `${s.label} : révisions ${up ? "à la hausse" : "à la baisse"} (${tot > 0 ? "+" : ""}${Math.round(tot * 100) / 100} ${s.unit}) → ${gold > 0 ? "soutient l'or" : "freine l'or"}`,
    );
  }
  return { dir: score >= 2 ? 1 : score <= -2 ? -1 : 0, score, facts };
}

/** La tendance des révisions confirme ou freine un scénario ; elle ne déclenche jamais seule. Valable pour l'or (dollar : sens inverse). */
export function withRevisions(
  d: Decision,
  theme: Dir | null,
  asset: "gold" | "dollar" | "stocks",
  rev: ReturnType<typeof revisionScore> | null,
): { decision: Decision; note: string } {
  if (!rev || asset === "stocks")
    return { decision: d, note: "" };
  const eff = asset === "gold" ? rev.dir : (-rev.dir as Dir);
  const open = d.tone === "good" || d.tone === "bad";
  if (!open || theme === null || theme === 0 || eff === 0)
    return {
      decision: d,
      note: eff === 0 ? "Révisions des mois précédents : pas de tendance nette." : "Révisions : tendance notable, mais pas de scénario ouvert.",
    };
  if (eff === theme) return { decision: d, note: "Les révisions des mois précédents vont dans le même sens que le scénario." };
  return {
    decision: {
      tone: "warn",
      title: "ATTENDRE : les révisions contredisent le scénario",
      why: `Les chiffres des mois précédents ont été révisés dans le sens ${eff > 0 ? "haussier" : "baissier"}, à l'opposé du scénario ${theme > 0 ? "haussier" : "baissier"}.`,
      next: "Attendre que thème, structure et révisions redeviennent cohérents.",
    },
    note: "Les révisions contredisent le scénario.",
  };
}
