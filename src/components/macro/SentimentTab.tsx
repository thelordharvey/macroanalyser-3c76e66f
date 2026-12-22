import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { fetchSentiment } from "@/lib/macro.functions";
import { retailPair } from "@/lib/macro/decision";
import { Card, Plain } from "./ui";

const LABEL: Record<string, string> = {
  XAUUSD: "XAUUSD · Or",
  EURUSD: "EURUSD",
  GBPUSD: "GBPUSD",
  USDJPY: "USDJPY (JPYUSD)",
};
const ORDER = ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY"];
const n = (v?: number) => (v === undefined ? "—" : v.toLocaleString("fr-FR"));

export function useSentiment() {
  const get = useServerFn(fetchSentiment);
  return useQuery({
    queryKey: ["sentiment"],
    queryFn: () => get(),
    refetchInterval: 15 * 60 * 1000,
    staleTime: 5 * 60 * 1000,
  });
}

export function SentimentTab() {
  const q = useSentiment();
  const d = q.data;
  const rows = [...(d?.rows ?? [])].sort((a, b) => ORDER.indexOf(a.symbol) - ORDER.indexOf(b.symbol));
  return (
    <div className="space-y-4">
      <Card title="Sentiment du marché Forex (traders particuliers)">
        <Plain>
          Part des positions ouvertes à l'achat (Long) et à la vente (Short) chez les traders particuliers suivis par
          Myfxbook. C'est une information de positionnement, pas un signal : beaucoup lisent un excès d'un côté comme un
          indicateur contrarien (méthode de la formation : à partir de 80 % d'un côté, la foule est souvent
          du mauvais côté), mais ce n'est jamais une règle ni un signal à suivre seul.
        </Plain>
        {q.isLoading ? (
          <p className="mt-4 text-sm">Lecture de Myfxbook en cours…</p>
        ) : rows.length ? (
          <div className="mt-4 space-y-4">
            {rows.map((r) => (
              <div key={r.symbol}>
                <div className="mb-1 flex items-baseline justify-between text-sm">
                  <span className="font-bold text-white">{LABEL[r.symbol] ?? r.symbol}</span>
                  <span className="text-xs">
                    <b className="text-emerald-400">Long {r.long}%</b> ·{" "}
                    <b className="text-rose-400">Short {r.short}%</b>
                  </span>
                </div>
                <div className="flex h-3 overflow-hidden rounded-full bg-white/10">
                  <div className="bg-emerald-500" style={{ width: `${r.long}%` }} />
                  <div className="bg-rose-500" style={{ width: `${r.short}%` }} />
                </div>
                <div className="mt-1 text-xs">Lecture contrarienne : {retailPair(r).text}.</div>
                <div className="mt-1 text-[11px] opacity-70">
                  Long {n(r.longLots)} lots · {n(r.longPositions)} positions — Short {n(r.shortLots)} lots ·{" "}
                  {n(r.shortPositions)} positions
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-4 text-sm">
            Source indisponible pour le moment{d?.error ? ` (${d.error})` : ""}. Aucune valeur de remplacement n'est
            affichée.
          </p>
        )}
        <p className="mt-4 text-[11px] opacity-70">
          Source :{" "}
          <a className="underline" href="https://www.myfxbook.com/community/outlook" target="_blank" rel="noreferrer">
            Myfxbook Community Outlook
          </a>
          {d?.at && rows.length
            ? ` · mis à jour ${new Date(d.at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })} (rafraîchi toutes les 15 min)`
            : ""}
          . Myfxbook nomme la paire yen « USDJPY ».
        </p>
      </Card>
    </div>
  );
}
