import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { fetchNews } from "@/lib/macro.functions";
import type { NewsCat, NewsItem, NewsResult } from "@/lib/macro/news.server";
import { Badge } from "./ui";

const CATS: [NewsCat | "all", string][] = [
  ["all", "Tout"],
  ["fed", "Fed"],
  ["inflation", "Inflation"],
  ["emploi", "Emploi"],
  ["chine", "Chine · commerce"],
  ["geo", "Géopolitique"],
  ["marches", "Marchés"],
];
const CAT_STYLE: Record<NewsCat, string> = {
  fed: "border-primary/50 bg-primary/15 text-primary",
  inflation: "border-amber-400/40 bg-amber-400/10 text-amber-300",
  emploi: "border-teal-400/40 bg-teal-400/10 text-teal-300",
  chine: "border-rose-400/40 bg-rose-400/10 text-rose-300",
  geo: "border-orange-400/40 bg-orange-400/10 text-orange-300",
  marches: "border-white/20 bg-white/5 text-neutral-300",
};
const CAT_LABEL: Record<NewsCat, string> = {
  fed: "FED",
  inflation: "INFLATION",
  emploi: "EMPLOI",
  chine: "CHINE",
  geo: "GÉO",
  marches: "MARCHÉS",
};
const IMPACT_LABEL = ["", "Faible", "Moyen", "Fort"];
const hhmm = (ts: number) =>
  new Date(ts).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
const ago = (ts: number, now: number) => {
  const m = Math.max(0, Math.round((now - ts) / 60000));
  return m < 1 ? "à l'instant" : m < 60 ? `il y a ${m} min` : `il y a ${Math.floor(m / 60)} h`;
};
const day = (ts: number) =>
  new Date(ts).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });

function Pill({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${on ? "bg-primary text-primary-foreground" : "border border-white/15 text-neutral-300 hover:bg-white/10"}`}
    >
      {children}
    </button>
  );
}

export function NewsTab() {
  const getNews = useServerFn(fetchNews);
  const [lang, setLang] = useState<"en" | "fr">("en");
  const [cat, setCat] = useState<NewsCat | "all">("all");
  const [region, setRegion] = useState<"all" | "us" | "chine">("all");
  const [strong, setStrong] = useState(false);
  const q = useQuery<NewsResult>({
    queryKey: ["news", lang],
    queryFn: () => getNews({ data: { lang } }) as Promise<NewsResult>,
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  // repère les titres arrivés depuis la dernière lecture
  const known = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!q.data) return;
    const ids = new Set(q.data.items.map((i) => i.id));
    if (known.current) setFresh(new Set([...ids].filter((i) => !known.current!.has(i))));
    known.current = ids;
  }, [q.data]);

  const items = useMemo(() => {
    const all = q.data?.items ?? [];
    return all.filter(
      (i: NewsItem) =>
        (cat === "all" || i.cat === cat) &&
        (region === "all" || i.region === region) &&
        (!strong || i.impact === 3),
    );
  }, [q.data, cat, region, strong]);

  const okCount = q.data?.sources.filter((s) => s.ok).length ?? 0;
  const total = q.data?.sources.length ?? 0;
  let lastDay = "";

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="inline-flex items-center gap-2 rounded-lg bg-primary px-2.5 py-1 text-xs font-extrabold tracking-widest text-primary-foreground">
            <span className="h-2 w-2 animate-pulse rounded-full bg-primary-foreground" />
            LIVE
          </span>
          <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
            Terminal · Fed, États-Unis, Chine
          </h2>
          <span className="font-data text-xs text-neutral-400">
            {new Date(now).toLocaleTimeString("fr-FR")}
          </span>
        </div>
        <p className="mt-2 max-w-3xl text-sm text-neutral-400">
          Les titres qui peuvent peser sur les décisions de la Fed : politique monétaire, inflation,
          emploi, commerce américano-chinois et géopolitique. Actualisation automatique chaque minute.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-neutral-400">
          {q.isLoading ? (
            <Badge tone="off">Chargement des sources…</Badge>
          ) : q.error || !q.data ? (
            <Badge tone="bad">Flux indisponible</Badge>
          ) : okCount === total ? (
            <Badge tone="good">
              {okCount}/{total} sources en ligne
            </Badge>
          ) : (
            <Badge tone={okCount ? "warn" : "bad"}>
              {okCount}/{total} sources en ligne
            </Badge>
          )}
          {q.data ? (
            <span>
              Lu à {hhmm(Date.parse(q.data.fetchedAt))} · {items.length} titre(s)
            </span>
          ) : null}
          <button
            onClick={() => void q.refetch()}
            className="rounded-lg border border-white/15 px-2.5 py-1 hover:border-primary"
          >
            {q.isFetching ? "Actualisation…" : "Actualiser"}
          </button>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        {CATS.map(([k, label]) => (
          <Pill key={k} on={cat === k} onClick={() => setCat(k)}>
            {label}
          </Pill>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] uppercase tracking-widest text-neutral-500">Zone</span>
        <Pill on={region === "all"} onClick={() => setRegion("all")}>Toutes</Pill>
        <Pill on={region === "us"} onClick={() => setRegion("us")}>États-Unis</Pill>
        <Pill on={region === "chine"} onClick={() => setRegion("chine")}>Chine</Pill>
        <span className="ml-2 text-[11px] uppercase tracking-widest text-neutral-500">Impact</span>
        <Pill on={!strong} onClick={() => setStrong(false)}>Tous</Pill>
        <Pill on={strong} onClick={() => setStrong(true)}>Fort</Pill>
        <span className="ml-2 text-[11px] uppercase tracking-widest text-neutral-500">Titres</span>
        <Pill on={lang === "en"} onClick={() => setLang("en")}>EN</Pill>
        <Pill on={lang === "fr"} onClick={() => setLang("fr")}>FR</Pill>
      </div>

      <section className="overflow-hidden rounded-2xl border border-white/10 bg-black/30">
        {q.isLoading ? (
          <p className="p-5 text-sm text-neutral-300">
            Lecture des sources en cours (une dizaine de secondes).
          </p>
        ) : !items.length ? (
          <p className="p-5 text-sm text-neutral-300">
            {q.data && okCount > 0
              ? "Aucun titre ne correspond à ces filtres pour le moment."
              : "Impossible de lire les flux pour le moment. Aucune actualité de remplacement n'est affichée."}
          </p>
        ) : (
          <ul className="divide-y divide-white/5">
            {items.map((i) => {
              const d = day(i.ts);
              const head = d !== lastDay;
              lastDay = d;
              return (
                <li key={i.id}>
                  {head ? (
                    <div className="border-b border-white/5 bg-white/[0.04] px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest text-neutral-400">
                      {d}
                    </div>
                  ) : null}
                  <a
                    href={i.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 px-4 py-3 transition-colors hover:bg-white/[0.06] sm:grid-cols-[92px_88px_1fr_auto] sm:items-center ${fresh.has(i.id) ? "bg-primary/10" : ""}`}
                  >
                    <div className="font-data whitespace-nowrap text-xs text-neutral-300">
                      {hhmm(i.ts)}
                      <div className="text-[10px] text-neutral-500">{ago(i.ts, now)}</div>
                    </div>
                    <div className="flex items-center gap-2 sm:order-none">
                      <span
                        className={`rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold tracking-wider ${CAT_STYLE[i.cat]}`}
                      >
                        {CAT_LABEL[i.cat]}
                      </span>
                    </div>
                    <div className="col-span-2 text-sm font-medium leading-snug text-neutral-100 sm:col-span-1">
                      {i.title}
                    </div>
                    <div className="col-span-2 flex items-center gap-3 text-[11px] text-neutral-400 sm:col-span-1 sm:justify-end">
                      <span
                        title={`Impact ${IMPACT_LABEL[i.impact]}`}
                        aria-label={`Impact ${IMPACT_LABEL[i.impact]}`}
                        className="flex items-end gap-0.5"
                      >
                        {[1, 2, 3].map((n) => (
                          <span
                            key={n}
                            className={`w-1 rounded-sm ${n <= i.impact ? (i.impact === 3 ? "bg-rose-400" : "bg-primary") : "bg-white/15"}`}
                            style={{ height: 4 + n * 4 }}
                          />
                        ))}
                      </span>
                      <span className="max-w-[10rem] truncate">{i.source}</span>
                    </div>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-xs text-neutral-400">
        <div className="mb-2 font-bold text-neutral-300">Sources</div>
        <ul className="grid gap-1 sm:grid-cols-2">
          {(q.data?.sources ?? []).map((s) => (
            <li key={s.name} className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${s.ok ? "bg-primary" : "bg-rose-400"}`} />
              <span>
                {s.name} · {s.ok ? `${s.count} titres` : (s.error ?? "erreur")}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 leading-relaxed">
          Titres bruts publiés par les sources, non vérifiés par ce site. Le thème et le niveau
          d'impact sont classés par mots-clés : un repère pour trier, pas une analyse. Ouvrez le
          lien pour lire l'article. Usage éducatif, pas un conseil financier.
        </p>
      </section>
    </div>
  );
}
