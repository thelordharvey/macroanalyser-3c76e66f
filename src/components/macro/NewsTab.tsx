import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { fetchNews } from "@/lib/macro.functions";
import type { NewsCat, NewsItem, NewsResult } from "@/lib/macro/news.server";
import { Badge } from "./ui";
import type { Data } from "@/lib/macro/risk";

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


const TAPE: [string, string, string, number][] = [
  ["DFEDTARU", "FED FUNDS HAUT", "%", 2],
  ["DGS2", "UST 2A", "%", 2],
  ["DGS10", "UST 10A", "%", 2],
  ["DGS30", "UST 30A", "%", 2],
  ["DFII10", "TAUX RÉEL 10A", "%", 2],
  ["T10YIE", "INFL. ANTICIPÉE 10A", "%", 2],
  ["VIXCLS", "VIX", "", 2],
  ["SP500", "S&P 500", "", 0],
  ["DTWEXBGS", "DOLLAR LARGE", "", 2],
  ["BAMLH0A0HYM2", "SPREAD HY", "%", 2],
];
function Tape({ data, items }: { data?: Data; items: NewsItem[] }) {
  const quotes = (data ? TAPE : []).flatMap(([id, label, unit, dec]) => {
    const s = (data as Record<string, [string, number][] | undefined>)[id];
    if (!s || s.length < 2) return [];
    const [, v] = s[s.length - 1];
    const [, p] = s[s.length - 2];
    return [{ label, v, d: v - p, unit, dec }];
  });
  const heads = items.filter((i) => i.impact === 3).slice(0, 5);
  if (!quotes.length && !heads.length) return null;
  const cells = (
    <>
      {quotes.map((q) => (
        <span key={q.label} className="font-data flex items-center gap-2 px-4 text-xs">
          <span className="text-neutral-400">{q.label}</span>
          <span className="font-bold text-white">
            {q.v.toLocaleString("fr-FR", { minimumFractionDigits: q.dec, maximumFractionDigits: q.dec })}
            {q.unit}
          </span>
          <span className={q.d > 0 ? "text-primary" : q.d < 0 ? "text-rose-400" : "text-neutral-400"}>
            {q.d > 0 ? "▲" : q.d < 0 ? "▼" : "•"}{" "}
            {Math.abs(q.d).toLocaleString("fr-FR", { minimumFractionDigits: q.dec, maximumFractionDigits: q.dec })}
          </span>
        </span>
      ))}
      {heads.map((h) => (
        <span key={h.id} className="flex items-center gap-2 px-4 text-xs text-amber-300">
          <span className="rounded bg-rose-500/80 px-1.5 py-0.5 text-[10px] font-extrabold text-white">URGENT</span>
          {h.title}
        </span>
      ))}
    </>
  );
  return (
    <div
      className="ticker-wrap overflow-hidden rounded-xl border border-white/10 bg-black/40 py-2"
      aria-label="Bandeau des marchés et des titres forts"
    >
      <div className="ticker-track">
        <div className="flex shrink-0 items-center divide-x divide-white/10">{cells}</div>
        <div className="flex shrink-0 items-center divide-x divide-white/10" aria-hidden="true">
          {cells}
        </div>
      </div>
    </div>
  );
}

const FR_HINT = /\b(le|la|les|des|du|une|un|et|est|pour|sur|dans|aux|après|avec|chez|taux|états-unis|chine)\b/i;
const CMD_HELP =
  "Codes : FED · INFLATION · EMPLOI · CHINE · GEO · MARCHES · TOUT · US · FORT · EN · FR · SQUAWK · ou tapez un mot à chercher";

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

export function NewsTab({ data }: { data?: Data }) {
  const getNews = useServerFn(fetchNews);
  const [lang, setLang] = useState<"en" | "fr">("en");
  const [cat, setCat] = useState<NewsCat | "all">("all");
  const [region, setRegion] = useState<"all" | "us" | "chine">("all");
  const [strong, setStrong] = useState(false);
  const [search, setSearch] = useState("");
  const [cmd, setCmd] = useState("");
  const [note, setNote] = useState<string | null>(null);
  // Squawk : lecture vocale des titres qui tombent (voix du navigateur, aucun service externe)
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;
  const [squawk, setSquawk] = useState(false);
  const [minImpact, setMinImpact] = useState<2 | 3>(2);
  const [volume, setVolume] = useState(0.9);
  const [speaking, setSpeaking] = useState<string | null>(null);
  const sq = useRef({ on: false, min: 2, vol: 0.9 });
  sq.current = { on: squawk, min: minImpact, vol: volume };
  const queue = useRef<NewsItem[]>([]);
  const busy = useRef(false);
  const audioCtx = useRef<AudioContext | null>(null);

  const beep = useCallback(() => {
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtx.current ??= new Ctx();
      const c = audioCtx.current;
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.value = 880;
      g.gain.value = 0.05 * sq.current.vol;
      o.connect(g).connect(c.destination);
      o.start();
      o.stop(c.currentTime + 0.12);
    } catch {
      /* son indisponible : on lit quand même */
    }
  }, []);
  const next = useCallback(() => {
    if (!canSpeak || busy.current) return;
    const it = queue.current.shift();
    if (!it) {
      setSpeaking(null);
      return;
    }
    busy.current = true;
    beep();
    const label = CAT_LABEL[it.cat].toLowerCase();
    const u = new SpeechSynthesisUtterance(`${label}. ${it.title}`);
    u.lang = FR_HINT.test(it.title) && !/\b(the|of|and|as|to|in)\b/i.test(it.title) ? "fr-FR" : "en-US";
    u.volume = sq.current.vol;
    u.rate = 1.05;
    const done = () => {
      busy.current = false;
      next();
    };
    u.onend = done;
    u.onerror = done;
    setSpeaking(it.title);
    window.setTimeout(() => window.speechSynthesis.speak(u), 180);
  }, [canSpeak, beep]);
  const enqueue = useCallback(
    (list: NewsItem[]) => {
      if (!sq.current.on || !canSpeak) return;
      const pick = list.filter((i) => i.impact >= sq.current.min).sort((a, b) => a.ts - b.ts);
      queue.current.push(...pick);
      if (queue.current.length > 5) queue.current.splice(0, queue.current.length - 5);
      next();
    },
    [canSpeak, next],
  );
  const toggleSquawk = (on: boolean) => {
    if (!canSpeak) return;
    setSquawk(on);
    sq.current.on = on;
    queue.current = [];
    busy.current = false;
    window.speechSynthesis.cancel();
    setSpeaking(null);
    if (on) {
      const u = new SpeechSynthesisUtterance("Squawk activé");
      u.lang = "fr-FR";
      u.volume = volume;
      window.speechSynthesis.speak(u);
      // On lit tout de suite les derniers titres importants pour que le squawk parle dès l'activation.
      const all = q.data?.items ?? [];
      const recent = all.filter((i) => i.impact >= minImpact).slice(0, 3);
      const latest = (recent.length ? recent : all.slice(0, 3)).slice().reverse();
      queue.current.push(...latest);
      next();
    }
  };
  useEffect(
    () => () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    },
    [],
  );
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
    if (known.current) {
      const prev = known.current;
      setFresh(new Set([...ids].filter((i) => !prev.has(i))));
      enqueue(q.data.items.filter((i) => !prev.has(i.id)));
    }
    known.current = ids;
  }, [q.data, enqueue]);

  const items = useMemo(() => {
    const all = q.data?.items ?? [];
    return all.filter(
      (i: NewsItem) =>
        (cat === "all" || i.cat === cat) &&
        (region === "all" || i.region === region) &&
        (!strong || i.impact === 3) &&
        (!search || `${i.title} ${i.source}`.toLowerCase().includes(search.toLowerCase())),
    );
  }, [q.data, cat, region, strong, search]);

  const run = (raw: string) => {
    const c = raw.trim().toLowerCase();
    if (!c) return;
    const map: Record<string, () => void> = {
      fed: () => setCat("fed"),
      inflation: () => setCat("inflation"),
      cpi: () => setCat("inflation"),
      emploi: () => setCat("emploi"),
      jobs: () => setCat("emploi"),
      chine: () => setCat("chine"),
      china: () => setCat("chine"),
      geo: () => setCat("geo"),
      marches: () => setCat("marches"),
      marchés: () => setCat("marches"),
      tout: () => {
        setCat("all");
        setRegion("all");
        setStrong(false);
        setSearch("");
      },
      all: () => {
        setCat("all");
        setRegion("all");
        setStrong(false);
        setSearch("");
      },
      us: () => setRegion("us"),
      fort: () => setStrong(true),
      high: () => setStrong(true),
      en: () => setLang("en"),
      fr: () => setLang("fr"),
      squawk: () => toggleSquawk(!squawk),
      "squawk on": () => toggleSquawk(true),
      "squawk off": () => toggleSquawk(false),
    };
    if (c === "aide" || c === "help" || c === "?") setNote(CMD_HELP);
    else if (map[c]) {
      map[c]();
      setNote(null);
    } else {
      setSearch(raw.trim());
      setNote(null);
    }
    setCmd("");
  };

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

      <Tape data={data} items={q.data?.items ?? []} />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(cmd);
        }}
        className="flex items-center gap-2 rounded-xl border border-primary/40 bg-black/50 px-3 py-2"
      >
        <span className="font-data text-sm font-bold text-primary">&gt;</span>
        <input
          value={cmd}
          onChange={(e) => setCmd(e.target.value)}
          placeholder="Commande : FED, CHINE, FORT, SQUAWK, AIDE… ou un mot à chercher"
          aria-label="Ligne de commande"
          className="font-data min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-neutral-500"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
        <button type="submit" className="rounded-lg bg-primary px-3 py-1 text-xs font-bold text-primary-foreground">
          Entrée
        </button>
      </form>
      {note ? <p className="font-data text-xs text-neutral-400">{note}</p> : null}
      {search ? (
        <button
          onClick={() => setSearch("")}
          className="rounded-lg border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-bold text-primary"
        >
          Recherche : « {search} » ✕
        </button>
      ) : null}

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => toggleSquawk(!squawk)}
            disabled={!canSpeak}
            aria-pressed={squawk}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-extrabold tracking-wide transition-colors ${squawk ? "bg-rose-500 text-white" : "bg-primary text-primary-foreground"} disabled:opacity-40`}
          >
            <span aria-hidden="true">{squawk ? "■" : "▶"}</span>
            SQUAWK {squawk ? "ACTIF" : "COUPÉ"}
          </button>
          <span className="text-xs text-neutral-400">Lire à voix haute</span>
          <Pill on={minImpact === 3} onClick={() => setMinImpact(3)}>Fort seulement</Pill>
          <Pill on={minImpact === 2} onClick={() => setMinImpact(2)}>Moyen et fort</Pill>
          <label className="flex items-center gap-2 text-xs text-neutral-400">
            Volume
            <input
              type="range"
              min={0.2}
              max={1}
              step={0.1}
              value={volume}
              onChange={(e) => setVolume(+e.target.value)}
              className="accent-teal-400"
            />
          </label>
        </div>
        {squawk ? (
          <div className="mt-3 flex items-center gap-3 rounded-lg border border-primary/30 bg-black/40 px-3 py-2 text-sm">
            <span className="flex h-4 items-end gap-0.5" aria-hidden="true">
              {[0, 1, 2, 3].map((n) => (
                <span
                  key={n}
                  className="w-1 origin-bottom rounded-sm bg-primary"
                  style={{
                    height: 16,
                    animation: speaking ? `eq ${0.6 + n * 0.15}s ease-in-out infinite` : undefined,
                    transform: speaking ? undefined : "scaleY(0.3)",
                  }}
                />
              ))}
            </span>
            <span className="truncate text-neutral-200">
              {speaking ?? "En écoute : les nouveaux titres forts seront lus dès leur arrivée."}
            </span>
          </div>
        ) : null}
        <p className="mt-2 text-[11px] leading-relaxed text-neutral-500">
          {canSpeak
            ? "La voix vient de votre navigateur (aucun service externe). Gardez cet onglet ouvert : le navigateur coupe le son d'un onglet fermé ou en veille. Seuls les nouveaux titres sont lus, pas ceux déjà affichés."
            : "Votre navigateur ne sait pas lire à voix haute."}
        </p>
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
