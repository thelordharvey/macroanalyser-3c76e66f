import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { fetchNews } from "@/lib/macro.functions";
import type { NewsItem, NewsResult } from "@/lib/macro/news.server";
import {
  ASSET_LABEL,
  decide,
  retailForAsset,
  steps,
  withRetail,
  type Asset,
  type Decision,
} from "@/lib/macro/decision";
import { frDate } from "@/lib/macro/series";
import { Badge, RING, type Tone } from "./ui";
import { usePriceView } from "./DecisionTab";
import { useSentiment } from "./SentimentTab";
import { useRevisions } from "./RevisionsTab";
import { revisionScore, withRevisions, type RevSeries } from "@/lib/macro/revisions";
import type { Model } from "./model";

const ASSETS: Asset[] = ["gold", "dollar", "stocks"];
const LOG_KEY = "macro:live:log";
const LAST_KEY = "macro:live:last";
const CATALYST_MIN = 90; // une news majeure de moins de 90 min = catalyseur en cours
const CAT_FOR: Record<Asset, string[]> = {
  gold: ["fed", "inflation", "emploi", "geo"],
  dollar: ["fed", "inflation", "emploi"],
  stocks: ["fed", "inflation", "emploi", "geo"],
};
type Change = { t: number; asset: Asset; from: string; to: string };

function useCatalysts(now: number) {
  const getNews = useServerFn(fetchNews);
  const q = useQuery<NewsResult>({
    queryKey: ["news", "en"],
    queryFn: () => getNews({ data: { lang: "en" } }) as Promise<NewsResult>,
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
  const recent = (q.data?.items ?? []).filter(
    (i) => i.impact === 3 && now - i.ts <= CATALYST_MIN * 60_000 && now - i.ts >= -5 * 60_000,
  );
  return { recent, ok: !!q.data && !q.error, at: q.data?.fetchedAt };
}

function Row({
  asset,
  m,
  sent,
  news,
  rev,
  onChange,
}: {
  asset: Asset;
  m: Model;
  sent: { rows: { symbol: string; long: number; short: number }[] } | undefined;
  news: NewsItem[];
  rev: RevSeries[] | undefined;
  onChange: (c: Change) => void;
}) {
  const [view] = usePriceView(asset, m.today);
  const { theme, structure } = steps(asset, m.today, m.data, m.risk, m.fed, m.gold, m.transmission);
  const withR = withRetail(
    decide(theme.dir, structure.dir, view, m.events, m.calendarOk),
    theme.dir,
    retailForAsset(asset, sent?.rows ?? []),
  );
  let { decision: d } = withRevisions(
    withR.decision,
    theme.dir,
    asset,
    rev?.some((x) => x.rows.length) ? revisionScore(rev) : null,
  );
  const hot = news.filter((n) => CAT_FOR[asset].includes(n.cat));
  if ((d.tone === "good" || d.tone === "bad") && hot.length) {
    const dec: Decision = {
      tone: "warn",
      title: "ATTENDRE : catalyseur en cours",
      why: `Une news majeure vient de tomber (« ${hot[0].title.slice(0, 90)} »). Elle peut renverser le scénario.`,
      next: "Laisser le marché digérer l'annonce, puis relire thème et structure.",
    };
    d = dec;
  }
  const sig = d.title;
  const sigRef = useRef<string | null>(null);
  useEffect(() => {
    // détecte un changement par rapport à la dernière valeur vue (mémorisée dans ce navigateur)
    let prev: string | null = sigRef.current;
    if (prev === null) {
      try {
        prev = (JSON.parse(localStorage.getItem(LAST_KEY) ?? "{}") as Record<string, string>)[asset] ?? null;
      } catch {
        prev = null;
      }
    }
    if (prev !== null && prev !== sig) onChange({ t: Date.now(), asset, from: prev, to: sig });
    sigRef.current = sig;
    try {
      const all = JSON.parse(localStorage.getItem(LAST_KEY) ?? "{}") as Record<string, string>;
      all[asset] = sig;
      localStorage.setItem(LAST_KEY, JSON.stringify(all));
    } catch {
      /* stockage indisponible */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, asset]);

  const tone: Tone = d.tone;
  return (
    <li className={`min-w-0 rounded-xl border bg-white/5 p-3 ${RING[tone]}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-neutral-400">{ASSET_LABEL[asset]}</span>
        <Badge tone={tone}>{d.tone === "good" ? "ACHAT" : d.tone === "bad" ? "VENTE" : d.tone === "off" ? "—" : "ATTENDRE"}</Badge>
      </div>
      <div className="mt-1 text-sm font-bold leading-snug">{d.title}</div>
      <p className="mt-1 text-xs text-neutral-300">{d.why}</p>
    </li>
  );
}

export function LiveDecision({ m, fetchedAt }: { m: Model; fetchedAt?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const sent = useSentiment();
  const cat = useCatalysts(now);
  const rev = useRevisions();
  const [log, setLog] = useState<Change[]>([]);
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(LOG_KEY) ?? "[]");
      if (Array.isArray(v)) setLog(v.slice(0, 10));
    } catch {
      /* stockage indisponible */
    }
  }, []);
  const push = (c: Change) =>
    setLog((l) => {
      const n = [c, ...l].slice(0, 10);
      try {
        localStorage.setItem(LOG_KEY, JSON.stringify(n));
      } catch {
        /* stockage indisponible */
      }
      return n;
    });
  const hhmm = (t: number) =>
    new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const nextMajor = m.events.find((e) => e.major && e.days <= 1);

  return (
    <section aria-label="Décision en direct" className="mb-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-white">Décision en direct</h2>
        <span className="text-[11px] text-neutral-400">
          Données {fetchedAt ? `lues à ${hhmm(Date.parse(fetchedAt))}` : "—"} · news {cat.ok ? "connectées (chaque minute)" : "indisponibles"} · sentiment{" "}
          {sent.data?.rows.length ? "connecté" : "indisponible"}
        </span>
      </div>
      <ul className="mt-3 grid gap-3 md:grid-cols-3">
        {ASSETS.map((a) => (
          <Row key={a} asset={a} m={m} sent={sent.data} news={cat.recent} rev={rev.data?.series} onChange={push} />
        ))}
      </ul>
      {nextMajor ? (
        <p className="mt-3 text-xs text-amber-300">
          Publication majeure {nextMajor.days === 0 ? "aujourd'hui" : "demain"} : {nextMajor.name} ({frDate(nextMajor.date)}). Le site
          s'actualise plus souvent ce jour-là.
        </p>
      ) : null}
      {cat.recent.length ? (
        <div className="mt-3 text-xs">
          <div className="font-bold text-amber-300">Catalyseurs des {CATALYST_MIN} dernières minutes</div>
          <ul className="mt-1 space-y-1 text-neutral-300">
            {cat.recent.slice(0, 4).map((n) => (
              <li key={n.id}>
                {hhmm(n.ts)} · {n.source} · {n.title}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {log.length ? (
        <div className="mt-3 border-t border-white/10 pt-3 text-xs">
          <div className="font-bold">Changements de décision (dans ce navigateur)</div>
          <ul className="mt-1 space-y-1 text-neutral-300">
            {log.map((c) => (
              <li key={c.t + c.asset}>
                {hhmm(c.t)} · {ASSET_LABEL[c.asset]} : {c.from} → <b>{c.to}</b>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="mt-3 text-[11px] text-neutral-400">
        Recalculée automatiquement à chaque nouvelle donnée (FRED, news, sentiment). Les données officielles FRED sont publiées avec un
        délai ; les news donnent le catalyseur, pas le chiffre. Outil éducatif, pas un conseil financier.
      </p>
    </section>
  );
}
