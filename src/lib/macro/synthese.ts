import { buildModel } from "@/components/macro/model";
import { decide, steps, upcomingEvents } from "./decision";
import type { loadCot, loadFred } from "./load.server";
import { iso } from "./series";

type Fred = Awaited<ReturnType<typeof loadFred>>;
type Cot = Awaited<ReturnType<typeof loadCot>>;

/** Résumé des conclusions du site, avec les mêmes calculs que les pages. */
export function buildSynthese(fred: Fred, cot: Cot) {
  const today = iso(Date.now());
  const model = buildModel(fred.series, fred.releases, cot, today);
  // Mêmes calculs que les pages, pour contrôle. La lecture du graphique (étape 2) n'est pas incluse.
  const tsc = (["gold", "stocks", "dollar"] as const).map((asset) => {
    const s = steps(
      asset,
      today,
      model.data,
      model.risk,
      model.fed,
      model.gold,
      model.transmission,
    );
    const events = upcomingEvents(fred.releases, today);
    const d = decide(s.theme.dir, s.structure.dir, null, events, model.calendarOk);
    return { asset, theme: s.theme, structure: s.structure, conclusion: d.title, why: d.why };
  });
  const synthese = {
    lines: model.story.lines,
    risk: {
      regime: model.risk.regime,
      score: model.risk.score,
      components: model.risk.components.map((c) => ({
        label: c.label,
        value: c.raw,
        points: c.contribution,
      })),
    },
    fed: { bias: model.fed.bias, score: model.fed.score, pillars: model.fed.pillars },
    gold: { bias: model.gold.bias, score: model.gold.score },
    rates: model.transmission.verdict?.title ?? null,
    debt: model.debt,
    tsc,
    alerts: model.alerts.slice(0, 8).map((a) => `${a.date} ${a.title}`),
    estimationsSupposees: model.forecasts.map((f) => ({
      label: f.label,
      dernierReel: f.lastValue,
      dateReelle: f.lastDate,
      supposition: f.estimate?.value ?? null,
      fourchette: f.estimate?.range ?? null,
      erreurMoyenne: f.estimate?.mae ?? null,
      sur12mois: f.yoyEstimate,
      publication: f.nextRelease,
    })),
  };

  return synthese;
}
