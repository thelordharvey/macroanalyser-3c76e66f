/** Grille de lecture « taux à 10 ans, dette et fuite vers la sécurité », calculée sur les séries FRED. */
import { isStale, type SeriesId } from "./catalog";
import { addDays, asOf, diffN, last, pctN, type Series } from "./series";
import type { Data } from "./risk";

export const THRESHOLD = 5;

export function computeDebt(data: Data, today: string) {
  const get = (id: SeriesId): Series => data[id] ?? [];
  const year = `${today.slice(0, 4)}-01-01`;
  const level = (id: "DGS10" | "DGS30") => {
    const s = get(id);
    const thisYear = s.filter((p) => p[0] >= year);
    const max = thisYear.reduce<[string, number] | null>(
      (a, p) => (!a || p[1] > a[1] ? p : a),
      null,
    );
    return {
      last: last(s),
      closesAbove: thisYear.length ? thisYear.filter((p) => p[1] >= THRESHOLD).length : null,
      max,
    };
  };
  const drawdown = (id: "SP500" | "NASDAQCOM") => {
    const s = get(id);
    const p = last(s);
    if (!p || isStale(data, id, today)) return null;
    const window = s.filter((x) => x[0] >= addDays(p[0], -365));
    const peak = window.reduce((a, x) => (x[1] > a[1] ? x : a));
    const pct = (p[1] / peak[1] - 1) * 100;
    const state =
      pct <= -20
        ? "Marché baissier (-20 % ou plus)"
        : pct <= -10
          ? "Correction (-10 % ou plus)"
          : pct <= -5
            ? "Repli"
            : "Proche du sommet";
    return { date: p[0], pct, peakDate: peak[0], state };
  };
  const flow = (n: number) => {
    if (isStale(data, "SP500", today) || isStale(data, "DGS10", today)) return null;
    const stocks = pctN(get("SP500"), n);
    const y = diffN(get("DGS10"), n);
    if (stocks === null || y === null) return null;
    const bp = y * 100;
    let title = "Pas de flux net";
    let plain = "La Bourse et le taux à 10 ans ont trop peu bougé pour conclure.";
    let tone: "good" | "bad" | "warn" = "warn";
    if (stocks <= -1 && bp <= -5) {
      title = "Fuite vers les obligations (risk-off)";
      plain =
        "La Bourse baisse et le taux à 10 ans aussi : de l'argent quitte les actions et achète la dette de l'État.";
      tone = "bad";
    } else if (stocks <= -1 && bp >= 5) {
      title = "Actions et obligations vendues ensemble";
      plain =
        "La Bourse baisse et le taux monte : pas de refuge dans les obligations, le marché craint l'inflation, la dette ou un manque de liquidité.";
      tone = "bad";
    } else if (stocks >= 1 && bp >= 5) {
      title = "Appétit pour le risque";
      plain =
        "La Bourse et le taux montent : de l'argent quitte les obligations pour les actions, souvent sur un récit de croissance.";
      tone = "good";
    } else if (stocks >= 1 && bp <= -5) {
      title = "Détente";
      plain = "La Bourse monte et le taux baisse : le marché anticipe un argent moins cher.";
      tone = "good";
    }
    return { stocks, bp, title, plain, tone };
  };
  const debt = last(get("GFDEBTN"));
  const interest = last(get("A091RC1Q027SBEA"));
  const yearAgo = debt ? asOf(get("GFDEBTN"), addDays(debt[0], -360)) : null;
  return {
    ten: level("DGS10"),
    thirty: level("DGS30"),
    sp: drawdown("SP500"),
    nasdaq: drawdown("NASDAQCOM"),
    flow5: flow(5),
    flow20: flow(20),
    debt: debt
      ? {
          date: debt[0],
          trillions: debt[1] / 1e6,
          change: yearAgo ? (debt[1] - yearAgo[1]) / 1e6 : null,
        }
      : null,
    interest: interest ? { date: interest[0], billions: interest[1] } : null,
  };
}
export type Debt = ReturnType<typeof computeDebt>;
