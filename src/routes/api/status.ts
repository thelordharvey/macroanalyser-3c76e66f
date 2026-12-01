import { createFileRoute } from "@tanstack/react-router";
import { CATALOG, SERIES_IDS, fredUrl } from "@/lib/macro/catalog";
import { loadCot, loadFred } from "@/lib/macro/load.server";
import { buildSynthese } from "@/lib/macro/synthese";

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
        const synthese = buildSynthese(fred, cot);

        return Response.json(
          {
            synthese,
            fetchedAt: fred.fetchedAt,
            errors: fred.errors,
            series,
            upcoming: fred.releases,
            cot: { gold: market(cot.gold), bitcoin: market(cot.bitcoin) },
          },
          { headers: { "cache-control": "no-store" } },
        );
      },
    },
  },
});
