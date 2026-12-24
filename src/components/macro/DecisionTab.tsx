import { useEffect, useState } from "react";
import {
  ASSET_LABEL,
  SCENARIOS,
  decide,
  retailForAsset,
  withRetail,
  dirWord,
  steps,
  type Asset,
  type PriceView,
} from "@/lib/macro/decision";
import { fmt, frDate, signed } from "@/lib/macro/series";
import { Badge, Card, Gauge, Plain, RING, toneOfDir, type Tone } from "./ui";
import { TradingView } from "./TradingView";
import { show } from "./EstimatesTab";
import type { Model } from "./model";
import { useSentiment } from "./SentimentTab";
import { useRevisions } from "./RevisionsTab";
import { revisionScore, withRevisions } from "@/lib/macro/revisions";

const regimeTone = (r: string): Tone =>
  r === "Risk-On" ? "good" : r === "Risk-Off" ? "bad" : r === "Neutre" ? "warn" : "off";
const REGIME_PLAIN: Record<string, string> = {
  "Risk-On":
    "les investisseurs acceptent de prendre des risques : climat plutôt favorable aux actions.",
  "Risk-Off":
    "les investisseurs se protègent : prudence sur les actions, intérêt pour les refuges.",
  Neutre: "pas de camp dominant : le marché hésite.",
  Indéterminé: "il manque trop de données pour conclure.",
};
const BIAS_PLAIN: Record<string, string> = {
  "Biais hausse": "les données poussent la Fed vers des taux plus élevés.",
  "Biais baisse": "les données poussent la Fed vers des taux plus bas.",
  "Biais maintien": "les données ne forcent pas la Fed à bouger.",
  Indéterminé: "il manque trop de données pour conclure.",
};

const CHART: Record<Asset, { symbol: string; title: string } | null> = {
  gold: { symbol: "OANDA:XAUUSD", title: "Prix de l'or (journalier)" },
  stocks: { symbol: "OANDA:SPX500USD", title: "S&P 500 (journalier)" },
  dollar: { symbol: "CAPITALCOM:DXY", title: "Indice dollar (journalier)" },
};

/** Lecture du graphique saisie par l'utilisateur : conservée dans ce navigateur, valable le jour même. */
export function usePriceView(asset: Asset, today: string) {
  const [view, setView] = useState<PriceView>(null);
  const key = `macro:prix:${asset}`;
  useEffect(() => {
    let v: PriceView = null;
    try {
      const s = JSON.parse(localStorage.getItem(key) ?? "null") as {
        date: string;
        view: PriceView;
      } | null;
      if (s?.date === today) v = s.view;
    } catch {
      /* stockage indisponible */
    }
    setView(v);
  }, [key, today]);
  const save = (v: PriceView) => {
    setView(v);
    try {
      localStorage.setItem(key, JSON.stringify({ date: today, view: v }));
    } catch {
      /* stockage indisponible */
    }
  };
  return [view, save] as const;
}

export function DecisionTab({ m, go }: { m: Model; go: (tab: string) => void }) {
  const [asset, setAsset] = useState<Asset>("gold");
  const [view, setView] = usePriceView(asset, m.today);
  const { theme, structure } = steps(asset, m.today, m.data, m.risk, m.fed, m.gold, m.transmission);
  const sent = useSentiment();
  const retail = retailForAsset(asset, sent.data?.rows ?? []);
  const rev = useRevisions();
  const revS = rev.data?.series.some((x) => x.rows.length) ? revisionScore(rev.data.series) : null;
  const afterRetail = withRetail(
    decide(theme.dir, structure.dir, view, m.events, m.calendarOk),
    theme.dir,
    retail,
  );
  const { decision: d, note: revNote } = withRevisions(afterRetail.decision, theme.dir, asset, revS);
  const retailNote = afterRetail.note;
  const next = m.events.filter((e) => e.major).slice(0, 4);
  const chart = CHART[asset]!;
  const tr = m.transmission;

  const tiles: {
    q: string;
    a: string;
    tone: Tone;
    plain: string;
    score: number | null;
    t: number;
    l: string;
    r: string;
    tab: string;
  }[] = [
    {
      q: "Le marché prend-il des risques ?",
      a: m.risk.regime,
      tone: regimeTone(m.risk.regime),
      plain: REGIME_PLAIN[m.risk.regime],
      score: m.risk.score,
      t: 30,
      l: "peur",
      r: "appétit",
      tab: "marches",
    },
    {
      q: "Que peut faire la Fed ?",
      a: m.fed.bias,
      tone:
        m.fed.bias === "Biais maintien"
          ? "warn"
          : m.fed.score === null
            ? "off"
            : m.fed.score > 0
              ? "bad"
              : "good",
      plain: BIAS_PLAIN[m.fed.bias],
      score: m.fed.score,
      t: 25,
      l: "baisse",
      r: "hausse",
      tab: "fed",
    },
    {
      q: "Où penche l'or ?",
      a: m.gold.bias,
      tone:
        m.gold.bias === "Haussier"
          ? "good"
          : m.gold.bias === "Baissier"
            ? "bad"
            : m.gold.score === null
              ? "off"
              : "warn",
      plain:
        m.gold.bias === "Haussier"
          ? "le contexte macro soutient l'or."
          : m.gold.bias === "Baissier"
            ? "le contexte macro freine l'or."
            : m.gold.score === null
              ? "données insuffisantes."
              : "les forces se compensent.",
      score: m.gold.score,
      t: 25,
      l: "baissier",
      r: "haussier",
      tab: "or",
    },
  ];

  return (
    <div className="space-y-5">
      <p className="text-sm text-neutral-300">
        Comment lire cette page : <b>1.</b> regardez les trois cartes, <b>2.</b> choisissez un
        actif, <b>3.</b> suivez Thème → Structure → Catalyseur jusqu'à la conclusion.
      </p>
      <div className="grid gap-4 md:grid-cols-3">
        {tiles.map((t) => (
          <div key={t.q} className={`rounded-2xl border bg-white/5 p-5 ${RING[t.tone]}`}>
            <div className="text-xs text-neutral-400">{t.q}</div>
            <div className="mt-2 text-2xl font-bold uppercase">{t.a}</div>
            <p className="mb-4 mt-1 text-sm text-neutral-300">En clair : {t.plain}</p>
            <Gauge value={t.score} threshold={t.t} left={t.l} right={t.r} />
            <div className="mt-3 flex items-center justify-between text-xs">
              <span className="text-neutral-400">
                Score {t.score === null ? "indisponible" : signed(t.score, 0)}
              </span>
              <button
                onClick={() => go(t.tab)}
                className="underline decoration-dotted underline-offset-4 hover:text-teal-300"
              >
                Voir les preuves
              </button>
            </div>
          </div>
        ))}
      </div>

      <Card title="Prendre une décision : méthode T-S-C (Thème, Structure, Catalyseur)">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Actif">
          {(Object.keys(ASSET_LABEL) as Asset[]).map((a) => (
            <button
              key={a}
              onClick={() => setAsset(a)}
              aria-pressed={a === asset}
              className={`rounded-lg border px-3 py-2 text-sm font-bold ${a === asset ? "border-primary bg-primary text-primary-foreground" : "border-white/10 bg-white/5"}`}
            >
              {ASSET_LABEL[a]}
            </button>
          ))}
        </div>

        <ol className="mt-4 grid gap-3 lg:grid-cols-3">
          <li className="rounded-xl border border-white/10 bg-black/20 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold">1. Thème</span>
              <Badge tone={toneOfDir(theme.dir)}>{dirWord(theme.dir)}</Badge>
            </div>
            <p className="mt-1 text-xs text-neutral-400">
              Quelle est la grande histoire économique ?
            </p>
            <ul className="mt-3 space-y-2 text-xs text-neutral-300">
              {theme.facts.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </li>
          <li className="rounded-xl border border-white/10 bg-black/20 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold">2. Structure</span>
              <Badge tone={toneOfDir(structure.dir)}>{dirWord(structure.dir)}</Badge>
            </div>
            <p className="mt-1 text-xs text-neutral-400">Les flux et le prix confirment-ils ?</p>
            <ul className="mt-3 space-y-2 text-xs text-neutral-300">
              {structure.facts.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <div className="mt-3 border-t border-white/10 pt-3">
              <div className="text-xs font-bold">
                Sur le graphique ci-dessous, depuis quelques semaines, le prix :
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {(
                  [
                    ["up", "monte"],
                    ["down", "baisse"],
                    ["flat", "hésite"],
                  ] as const
                ).map(([v, label]) => (
                  <button
                    key={v}
                    onClick={() => setView(view === v ? null : v)}
                    aria-pressed={view === v}
                    className={`rounded-md border px-3 py-1.5 text-xs ${view === v ? "border-primary bg-primary text-primary-foreground" : "border-white/15"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </li>
          <li className="rounded-xl border border-white/10 bg-black/20 p-4">
            <div className="font-bold">3. Catalyseur</div>
            <p className="mt-1 text-xs text-neutral-400">
              Quelle annonce peut déclencher ou annuler le mouvement ?
            </p>
            {!m.calendarOk ? (
              <p className="mt-3 text-xs text-amber-300">
                Calendrier des publications indisponible : seules les dates de la Fed sont
                affichées.
              </p>
            ) : null}
            {next.length ? (
              <ul className="mt-3 space-y-2 text-xs">
                {next.map((e) => (
                  <li key={e.date + e.name}>
                    <div className="flex justify-between gap-2">
                      <span>{e.name}</span>
                      <span className="whitespace-nowrap text-neutral-400">
                        {frDate(e.date)} · {e.days === 0 ? "aujourd'hui" : `J-${e.days}`}
                      </span>
                    </div>
                    {m.forecasts
                      .filter((f) => f.release === e.name && f.nextRelease === e.date && f.estimate)
                      .slice(0, 3)
                      .map((f) => (
                        <div
                          key={f.key}
                          className="mt-1 rounded border border-dashed border-violet-300/50 bg-violet-400/10 px-1.5 py-0.5 text-violet-200"
                        >
                          Supposition · {f.label} ≈ {show(f, f.estimate!.value)} (dernier réel{" "}
                          {show(f, f.lastValue)})
                        </div>
                      ))}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-xs">Calendrier indisponible.</p>
            )}
          </li>
        </ol>

        <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold">Filtre : sentiment des particuliers (retail)</span>
            <Badge tone={retail?.dir === null || !retail ? "off" : retail.extreme ? toneOfDir(retail.dir) : "warn"}>
              {!retail || retail.dir === null
                ? "Indisponible"
                : retail.extreme
                  ? `Contrarien ${dirWord(retail.dir).toLowerCase()}`
                  : "Pas de signal"}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-neutral-400">
            Règle de la formation : la foule est souvent du mauvais côté ; à 80 % ou plus d'un côté, on
            cherche l'inverse. Ce filtre confirme ou freine, il ne déclenche jamais seul.
          </p>
          {retail ? (
            <ul className="mt-2 space-y-1 text-xs text-neutral-300">
              {retail.facts.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-neutral-300">
              {asset === "stocks"
                ? "Pas de sentiment retail Myfxbook pour la Bourse US."
                : "Source Myfxbook indisponible pour le moment (voir l'onglet Sentiment)."}
            </p>
          )}
          <p className="mt-2 text-xs font-bold">{retailNote}</p>
          {revNote ? (
            <p className="mt-2 border-t border-white/10 pt-2 text-xs">
              <span className="font-bold">Révisions des chiffres précédents : </span>
              {revNote}
            </p>
          ) : null}
        </div>

        <div className={`mt-4 rounded-xl border-2 p-4 ${RING[d.tone]}`} aria-live="polite">
          <div className="text-[11px] uppercase tracking-[0.25em] text-neutral-400">
            Conclusion · {ASSET_LABEL[asset]}
          </div>
          <div className="mt-1 text-2xl font-bold">{d.title}</div>
          <p className="mt-1 text-sm">{d.why}</p>
          <p className="mt-1 text-sm text-neutral-300">
            <span className="font-bold">À faire : </span>
            {d.next}
          </p>
          <p className="mt-3 text-[11px] text-neutral-400">
            Un biais n'est pas une prévision certaine : ces règles ne sont pas testées sur le passé.
            Outil éducatif, pas un conseil financier. La décision reste la vôtre.
          </p>
        </div>

        <div className="mt-4">
          <TradingView symbol={chart.symbol} title={chart.title} />
        </div>

        <div className="mt-4 overflow-x-auto">
          <div className="mb-2 text-xs font-bold">
            Quand l'annonce tombe, comparez le chiffre à la prévision (réaction habituelle, non
            garantie)
          </div>
          <table className="w-full text-left text-xs">
            <thead className="text-neutral-400">
              <tr>
                <th className="py-2 pr-3">Annonce</th>
                <th className="py-2 pr-3">Plus forte que prévu</th>
                <th className="py-2">Plus faible que prévu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {SCENARIOS[asset].map(([e, a, b]) => (
                <tr key={e}>
                  <td className="py-2 pr-3 font-medium">{e}</td>
                  <td className="py-2 pr-3">{a}</td>
                  <td className="py-2">{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-[11px] text-neutral-400">
            Les prévisions des économistes ne viennent pas de FRED : consultez un calendrier comme{" "}
            <a
              className="underline"
              href="https://www.forexfactory.com/calendar"
              target="_blank"
              rel="noopener noreferrer"
            >
              ForexFactory
            </a>
            .
          </p>
        </div>
      </Card>

      <Card title="Le résumé en 5 lignes">
        <ul className="space-y-2 text-sm">
          {m.story.lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        {tr.verdict ? (
          <div className="mt-4">
            <Plain>{tr.verdict.plain}</Plain>
          </div>
        ) : null}
        {m.story.contradictions.length ? (
          <div className="mt-4">
            <div className="text-xs font-bold text-amber-300">Signaux contradictoires</div>
            <ul className="mt-1 list-inside list-disc text-xs text-neutral-300">
              {m.story.contradictions.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {m.story.drivers.length ? (
          <p className="mt-3 text-xs text-neutral-400">
            Moteurs principaux du sentiment :{" "}
            {m.story.drivers
              .map((x) => `${x.label} (${signed(x.contribution, 0)} pts)`)
              .join(" · ")}
          </p>
        ) : null}
        <p className="mt-1 text-xs text-neutral-400">
          Couverture des données : sentiment {m.risk.available} %, Fed {fmt(m.fed.coverage, 0)} %.
        </p>
      </Card>

      <Card title="Ce qui vient de changer">
        {m.alerts.length ? (
          <ul className="space-y-3">
            {m.alerts.slice(0, 8).map((a) => (
              <li key={a.date + a.title} className="text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={a.level === "haute" ? "bad" : "warn"}>{a.area}</Badge>
                  <span className="font-bold">{a.title}</span>
                  <span className="text-xs text-neutral-400">{frDate(a.date)}</span>
                </div>
                <p className="mt-1 text-xs text-neutral-300">{a.why}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-neutral-300">
            Aucun changement important détecté sur la période récente.
          </p>
        )}
      </Card>
    </div>
  );
}
