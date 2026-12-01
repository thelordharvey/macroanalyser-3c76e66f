import { createFileRoute } from "@tanstack/react-router";
import { CATALOG, SERIES_IDS, fredUrl } from "@/lib/macro/catalog";
import { loadCot, loadFred } from "@/lib/macro/load.server";
import { iso } from "@/lib/macro/series";
import { decide, steps, upcomingEvents } from "@/lib/macro/decision";
import { buildModel } from "@/components/macro/model";

/** Liste vérifiable des dernières valeurs lues. Aucune clé ni URL d'API n'est renvoyée. */
export const Route = createFileRoute("/api/status")({
  server: {
    handlers: {
      GET: async () => {
        const [fred, cot] = await Promise.all([loadFred(), loadCot()]);
        const series = SERIES_IDS.map((id) => {
          const s = fred.series[id];
          const p = s?.[s.length - 1];
          return {
            id,
            label: CATALOG[id].label,
            date: p?.[0] ?? null,
            value: p?.[1] ?? null,
            error: fred.errors[id] ?? null,
            source: fredUrl(id),
          };
        });
        const market = (m: Awaited<ReturnType<typeof loadCot>>["gold"]) => ({
          latest: m.rows[m.rows.length - 1] ?? null,
          error: m.error,
        });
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

        return Response.json({
          synthese,
          fetchedAt: fred.fetchedAt,
          errors: fred.errors,
          series,
          upcoming: fred.releases,
          cot: { gold: market(cot.gold), bitcoin: market(cot.bitcoin) },
        });
      },
    },
  },
});
