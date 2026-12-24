import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { fetchCot, fetchFred } from "@/lib/macro.functions";
import { frDate, iso } from "@/lib/macro/series";
import { buildModel } from "@/components/macro/model";
import { DecisionTab } from "@/components/macro/DecisionTab";
import { RatesTab } from "@/components/macro/RatesTab";
import { FedTab } from "@/components/macro/FedTab";
import { BondsTab } from "@/components/macro/BondsTab";
import { HousingTab } from "@/components/macro/HousingTab";
import { GoldTab } from "@/components/macro/GoldTab";
import { MarketsTab } from "@/components/macro/MarketsTab";
import { VerifyTab } from "@/components/macro/VerifyTab";
import { EstimatesTab } from "@/components/macro/EstimatesTab";
import { ScenariosTab } from "@/components/macro/ScenariosTab";
import { NewsTab } from "@/components/macro/NewsTab";
import { SquawkTV } from "@/components/macro/SquawkTV";
import { Badge, Card } from "@/components/macro/ui";
import { SentimentTab } from "@/components/macro/SentimentTab";
import { RevisionsTab } from "@/components/macro/RevisionsTab";
import { LiveDecision } from "@/components/macro/LiveDecision";

export const Route = createFileRoute("/")({ component: Dashboard });

const TABS = [
  ["decision", "Décision"],
  ["terminal", "Terminal"],
  ["scenarios", "Scénarios"],
  ["taux", "Taux → Bourse"],
  ["estimations", "Estimations"],
  ["fed", "Fed"],
  ["obligations", "Obligations"],
  ["immobilier", "Immobilier"],
  ["marches", "Risk-On / Off"],
  ["or", "Or"],
  ["revisions", "Révisions"],
  ["sentiment", "Sentiment"],
  ["verifier", "Vérifier"],
] as const;
type Tab = (typeof TABS)[number][0];
const REFRESH = 15 * 60 * 1000;

function Dashboard() {
  const [tab, setTab] = useState<Tab>("decision");
  const [tv, setTv] = useState(false);
  const [tvOn, setTvOn] = useState(false);
  const [stopKey, setStopKey] = useState(0);
  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1);
      if (TABS.some(([k]) => k === h)) setTab(h as Tab);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const go = (t: string) => {
    setTab(t as Tab);
    window.history.replaceState(null, "", `#${t}`);
    window.scrollTo({ top: 0 });
  };

  const getFred = useServerFn(fetchFred);
  // Plus fréquent le jour d'une publication majeure (FOMC, CPI, NFP, PCE) : 2 min au lieu de 15.
  const [fast, setFast] = useState(false);
  const getCot = useServerFn(fetchCot);
  const fred = useQuery({
    queryKey: ["fred"],
    queryFn: () => getFred(),
    refetchInterval: fast ? 2 * 60 * 1000 : REFRESH,
    staleTime: fast ? 60 * 1000 : REFRESH / 3,
  });
  const cot = useQuery({
    queryKey: ["cot"],
    queryFn: () => getCot(),
    refetchInterval: REFRESH * 4,
    staleTime: REFRESH,
  });

  const today = iso(Date.now());
  const model = useMemo(
    () =>
      fred.data && Object.keys(fred.data.series).length
        ? buildModel(fred.data.series, fred.data.releases, cot.data, today)
        : null,
    [fred.data, cot.data, today],
  );
  useEffect(() => {
    setFast(!!model?.events.some((e) => e.major && e.days === 0));
  }, [model]);
  const failed = fred.data ? Object.keys(fred.data.errors).length : 0;

  return (
    <main
      className="min-h-screen bg-background text-foreground"
    >
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <header className="border-b border-white/10 pb-4">
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            Macro Analyser
          </h1>
          <p className="mt-1 text-sm text-neutral-400 sm:text-base">
            Marché américain · vue simple et vérifiable
          </p>
          <div
            className="mt-3 flex flex-wrap items-center gap-2 text-xs text-neutral-400"
            aria-live="polite"
          >
            {fred.isLoading ? (
              <Badge tone="off">Chargement des données…</Badge>
            ) : fred.error || !model ? (
              <Badge tone="bad">Données indisponibles</Badge>
            ) : failed ? (
              <button onClick={() => go("verifier")}>
                <Badge tone="warn">{failed} source(s) en erreur</Badge>
              </button>
            ) : (
              <Badge tone="good">Sources FRED connectées</Badge>
            )}
            {fred.data?.fetchedAt ? (
              <span>
                Lues le {frDate(fred.data.fetchedAt.slice(0, 10))} à{" "}
                {new Date(fred.data.fetchedAt).toLocaleTimeString("fr-FR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            ) : null}
            <button
              onClick={() => setTv(true)}
              className="rounded-lg bg-primary px-3 py-1 text-xs font-extrabold tracking-wide text-primary-foreground"
            >
              ▶ SQUAWK TV
            </button>
            {tvOn ? (
              <button
                onClick={() => setStopKey((k) => k + 1)}
                className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-extrabold tracking-wide text-white hover:bg-rose-500"
              >
                ■ ÉTEINDRE
              </button>
            ) : null}
            <button
              onClick={() => {
                void fred.refetch();
                void cot.refetch();
              }}
              className="rounded-md border border-white/15 px-2 py-1 hover:border-primary"
            >
              {fred.isFetching ? "Actualisation…" : "Actualiser"}
            </button>
          </div>
        </header>

        {model ? <LiveDecision m={model} fetchedAt={fred.data?.fetchedAt ?? undefined} /> : null}

        <nav className="sticky top-0 z-10 -mx-4 mb-5 overflow-x-auto border-b border-white/10 bg-background px-4 py-2 sm:-mx-6 sm:px-6">
          <div className="flex gap-1">
            {TABS.map(([k, label]) => (
              <button
                key={k}
                onClick={() => go(k)}
                aria-current={tab === k ? "page" : undefined}
                className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-bold transition-colors ${tab === k ? "bg-primary text-primary-foreground" : "text-neutral-300 hover:bg-white/10"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </nav>

        <div hidden={tab !== "terminal"}>
          <NewsTab data={model?.data} onSquawk={() => setTv(true)} />
        </div>
        {tab === "sentiment" && <SentimentTab />}
        {tab === "revisions" && <RevisionsTab />}
        {tab === "terminal" || tab === "sentiment" || tab === "revisions" ? null : model ? (
          <>
            {tab === "decision" && <DecisionTab m={model} go={go} />}
            {tab === "scenarios" && fred.data && (
              <ScenariosTab m={model} releases={fred.data.releases} cot={cot.data} />
            )}
            {tab === "taux" && <RatesTab m={model} />}
            {tab === "estimations" && <EstimatesTab m={model} />}
            {tab === "fed" && <FedTab m={model} />}
            {tab === "obligations" && <BondsTab m={model} />}
            {tab === "immobilier" && <HousingTab m={model} />}
            {tab === "marches" && <MarketsTab m={model} />}
            {tab === "or" && <GoldTab m={model} />}
            {tab === "verifier" && <VerifyTab m={model} errors={fred.data?.errors ?? {}} />}
          </>
        ) : (
          <Card>
            <p className="text-sm">
              {fred.isLoading
                ? "Lecture des séries officielles en cours (quelques secondes)."
                : "Impossible de lire les données pour le moment. Aucune valeur de remplacement n'est affichée."}
            </p>
            {fred.data ? (
              <ul className="mt-3 text-xs text-neutral-400">
                {Object.entries(fred.data.errors)
                  .slice(0, 5)
                  .map(([k, v]) => (
                    <li key={k}>
                      {k} : {v}
                    </li>
                  ))}
              </ul>
            ) : null}
          </Card>
        )}

        <footer className="mt-10 border-t border-white/10 pt-4 text-xs text-neutral-400">
          Usage éducatif · pas un conseil financier · sources : FRED, CFTC, Réserve fédérale, Bloomberg, CNN, BBC, CNBC, GDELT
        </footer>
      </div>
      <SquawkTV open={tv} onClose={() => setTv(false)} stopKey={stopKey} onPlayingChange={setTvOn} />
    </main>
  );
}
