import { createFileRoute } from "@tanstack/react-router";
import { loadCot, loadFred } from "@/lib/macro/load.server";
import { buildSynthese } from "@/lib/macro/synthese";

/** Version courte de /api/status : seulement les conclusions, l'heure de lecture et les erreurs. */
export const Route = createFileRoute("/api/synthese")({
  server: {
    handlers: {
      GET: async () => {
        const [fred, cot] = await Promise.all([loadFred(), loadCot()]);
        return Response.json(
          {
            fetchedAt: fred.fetchedAt,
            errors: fred.errors,
            cotErrors: { gold: cot.gold.error, bitcoin: cot.bitcoin.error },
            synthese: buildSynthese(fred, cot),
          },
          { headers: { "cache-control": "no-store" } },
        );
      },
    },
  },
});
