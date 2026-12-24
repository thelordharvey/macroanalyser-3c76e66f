import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { fetchRevisions } from "@/lib/macro.functions";
import { revisionScore, type RevResult } from "@/lib/macro/revisions";
import { frDate } from "@/lib/macro/series";
import { Badge, Card, Plain } from "./ui";

export function useRevisions() {
  const get = useServerFn(fetchRevisions);
  return useQuery<RevResult>({
    queryKey: ["revisions"],
    queryFn: () => get() as Promise<RevResult>,
    refetchInterval: 30 * 60 * 1000,
    staleTime: 15 * 60 * 1000,
  });
}

const f = (v: number | null, unit: string) => (v === null ? "—" : `${v > 0 && unit !== "%" ? "+" : ""}${v} ${unit}`);
const mois = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

export function RevisionsTab() {
  const q = useRevisions();
  const series = q.data?.series ?? [];
  const sc = revisionScore(series);
  return (
    <div className="space-y-4">
      <Card title="Révisions des chiffres des mois précédents">
        <Plain>
          Les chiffres macro sont souvent corrigés après leur première publication. Une série de révisions à la baisse
          de l'emploi, par exemple, montre une économie plus faible que ce que l'on croyait. On compare ici la version
          actuelle de chaque chiffre à la version précédente (données FRED/ALFRED).
        </Plain>
        {q.isLoading ? (
          <p className="mt-4 text-sm">Lecture de l'historique des versions…</p>
        ) : !series.some((s) => s.rows.length) ? (
          <p className="mt-4 text-sm">
            Historique des révisions indisponible pour le moment{series[0]?.error ? ` (${series[0].error})` : ""}. Aucune
            valeur de remplacement n'est affichée.
          </p>
        ) : (
          <>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              <span className="font-bold">Tendance des révisions pour l'or :</span>
              <Badge tone={sc.dir > 0 ? "good" : sc.dir < 0 ? "bad" : "warn"}>
                {sc.dir > 0 ? "Soutient l'or" : sc.dir < 0 ? "Freine l'or" : "Pas de tendance nette"}
              </Badge>
            </div>
            {sc.facts.length ? (
              <ul className="mt-2 list-inside list-disc text-xs text-neutral-300">
                {sc.facts.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            ) : null}
            <div className="mt-4 space-y-5">
              {series.map((s) => (
                <div key={s.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm font-bold">{s.label}</span>
                    {s.vintageNow && s.vintagePrev ? (
                      <span className="text-[11px] text-neutral-400">
                        version du {frDate(s.vintageNow)} contre version du {frDate(s.vintagePrev)}
                      </span>
                    ) : null}
                  </div>
                  {s.error ? (
                    <p className="mt-1 text-xs text-amber-300">Indisponible : {s.error}.</p>
                  ) : (
                    <div className="mt-1 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-neutral-400">
                          <tr>
                            <th className="py-1 pr-3">Mois</th>
                            <th className="py-1 pr-3">Avant</th>
                            <th className="py-1 pr-3">Maintenant</th>
                            <th className="py-1">Révision</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/10">
                          {s.rows.map((r) => {
                            const big = r.diff !== null && Math.abs(r.diff) >= s.min;
                            return (
                              <tr key={r.date}>
                                <td className="py-1 pr-3 capitalize">{mois(r.date)}</td>
                                <td className="py-1 pr-3">{f(r.prev, s.unit)}</td>
                                <td className="py-1 pr-3">{f(r.now, s.unit)}</td>
                                <td
                                  className={`py-1 font-bold ${r.diff === null || r.diff === 0 ? "" : r.diff > 0 ? "text-emerald-400" : "text-rose-400"}`}
                                >
                                  {r.diff === null ? "—" : r.diff === 0 ? "aucune" : `${r.diff > 0 ? "▲ " : "▼ "}${f(r.diff, s.unit)}`}
                                  {big ? " · notable" : ""}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
        <p className="mt-4 text-[11px] text-neutral-400">
          Source : FRED / ALFRED (Réserve fédérale de Saint-Louis). « Notable » = révision au-dessus d'un seuil choisi par
          nous (ex. 25 000 emplois), pas un seuil officiel. Le CPI est très peu révisé. Lecture éducative : l'effet sur
          l'or suit la logique de la formation (croissance ou inflation plus fortes → or baisse), sans test sur le passé.
        </p>
      </Card>
    </div>
  );
}
