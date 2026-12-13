import { useEffect, useState } from "react";
import { Badge, Card, Gauge, Plain, Source, Table } from "./ui";
import { Lines } from "./charts";
import { fmt, frDate, signed } from "@/lib/macro/series";
import { TradingView } from "./TradingView";
import type { Model } from "./model";
import { ISM, ISM_CHECKED, ismStatus } from "@/lib/macro/ism";
import { month } from "./guess";

/** Heatmap divergente : rouge = opposés, gris = aucun lien, bleu = même sens. */
const heat = (r: number | null) =>
  r === null
    ? "transparent"
    : r >= 0
      ? `rgba(51,140,237,${Math.abs(r) * 0.75})`
      : `rgba(235,98,99,${Math.abs(r) * 0.75})`;

const MANUAL = [
  ["pmi", "PMI Composite", "50 : seuil ; 55 : forte expansion"],
  [
    "cesi",
    "Indice de surprise (CESI)",
    "Au-dessus de 0 : données meilleures que prévu ; ±50 : extrême",
  ],
] as const;
type Entry = { value: string; date: string };

function Manual({ today }: { today: string }) {
  const [v, setV] = useState<Record<string, Entry>>({});
  useEffect(() => {
    try {
      setV(JSON.parse(localStorage.getItem("macro:manuel") ?? "{}") as Record<string, Entry>);
    } catch {
      /* stockage indisponible */
    }
  }, []);
  const set = (k: string, value: string) => {
    const nextV = { ...v, [k]: { value, date: today } };
    setV(nextV);
    try {
      localStorage.setItem("macro:manuel", JSON.stringify(nextV));
    } catch {
      /* stockage indisponible */
    }
  };
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {MANUAL.map(([k, label, hint]) => (
        <label key={k} className="block text-xs">
          <span className="font-bold">{label}</span>
          <input
            type="number"
            step="0.1"
            value={v[k]?.value ?? ""}
            onChange={(e) => set(k, e.target.value)}
            placeholder="à saisir"
            className="mt-1 w-full rounded-md border border-white/10 bg-white/5 px-3 py-2 text-sm outline-none focus:border-primary"
          />
          <span className="mt-1 block text-neutral-400">{hint}</span>
          <span className="block text-neutral-400">
            {v[k]?.value ? `Saisie manuelle du ${frDate(v[k].date)}` : "Non renseigné"}
          </span>
        </label>
      ))}
    </div>
  );
}

export function MarketsTab({ m }: { m: Model }) {
  const r = m.risk;
  const c = m.correlations;
  return (
    <div className="space-y-5">
      <Card
        title="Sentiment : risk-on ou risk-off ?"
        tone={r.regime === "Risk-On" ? "good" : r.regime === "Risk-Off" ? "bad" : "warn"}
      >
        <div className="mb-4 text-2xl font-bold uppercase">
          {r.regime} {r.score === null ? "" : `(${signed(r.score, 0)})`}
        </div>
        <Gauge value={r.score} threshold={30} left="risk-off" right="risk-on" />
        <p className="mt-3 text-sm">
          <span className="font-bold">Ce qui ferait changer : </span>
          {r.flip}
        </p>
        <p className="mt-1 text-xs text-neutral-400">
          Données du score disponibles : {r.available} %.
        </p>
        <div className="mt-4">
          <Table
            head={[
              "Composant",
              "Maintenant",
              "Il y a 7 jours",
              "Points",
              "Poids",
              "Règle",
              "Source",
            ]}
            rows={r.components.map((x, i) => [
              x.label,
              x.raw,
              <span className="text-neutral-400">{r.weekAgo.components[i].raw}</span>,
              x.contribution === null ? (
                <Badge tone="off">exclu</Badge>
              ) : (
                <Badge tone={x.contribution > 0 ? "good" : x.contribution < 0 ? "bad" : "warn"}>
                  {signed(x.contribution, 0)}
                </Badge>
              ),
              `${x.weight} %`,
              <span className="text-neutral-400">{x.rule}</span>,
              <Source data={m.data} ids={x.series} today={m.today} />,
            ])}
          />
        </div>
      </Card>
      <Card title="Historique du score (environ un an, reconstitué)">
        <Lines
          data={r.history.map((h) => ({ date: h.date, score: h.score }))}
          x="date"
          series={[{ key: "score", label: "Score" }]}
          digits={0}
          refs={[30, 0, -30]}
          domain={[-100, 100]}
        />
        <p className="mt-2 text-[11px] text-neutral-400">
          Recalculé avec les données actuelles de FRED (certaines ont été révisées depuis) et les
          délais de publication approximatifs.
        </p>
        <div className="mt-3">
          {r.changes.length ? (
            <Table
              head={["Date", "Passage", "Score", "Causes"]}
              rows={r.changes
                .slice(0, 12)
                .map((x) => [
                  frDate(x.date),
                  `${x.from} → ${x.to}`,
                  signed(x.score, 0),
                  x.drivers.join(" · ") || "Seuil franchi",
                ])}
            />
          ) : (
            <p className="text-sm">Aucun changement de régime sur la période.</p>
          )}
        </div>
      </Card>
      <Card title={`Qui bouge avec qui ? Corrélations sur ${c.n} séances`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[460px] text-center text-xs">
            <thead>
              <tr>
                <th />
                {c.labels.map((l) => (
                  <th key={l} className="px-1 py-2 font-medium text-neutral-400">
                    {l}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {c.matrix.map((row, i) => (
                <tr key={c.labels[i]}>
                  <th className="py-2 pr-2 text-left font-medium text-neutral-400">{c.labels[i]}</th>
                  {row.map((v, j) => (
                    <td
                      key={j}
                      className="border border-background px-1 py-2"
                      style={{ background: heat(v) }}
                    >
                      {v === null ? "—" : fmt(v, 2)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-neutral-400">
          Du {frDate(c.from)} au {frDate(c.to)}. +1 : même sens ; -1 : sens opposés ; 0 : aucun
          lien. Une corrélation n'est pas une cause.
        </p>
        <div className="mt-3">
          <Table
            head={["Règle classique", "Attendue", "Mesurée", "État"]}
            rows={c.rules.map((x) => [
              x.text,
              x.expected,
              x.r === null ? "—" : fmt(x.r, 2),
              <Badge
                tone={x.status === "Respectée" ? "good" : x.status === "Inversée" ? "bad" : "warn"}
              >
                {x.status}
              </Badge>,
            ])}
          />
        </div>
      </Card>
      <Card title="À vérifier à l'œil (hors score)">
        <Plain>
          XLY (consommation discrétionnaire) qui monte plus que XLP (produits de base) signale
          l'appétit pour le risque ; l'inverse signale la défense.
        </Plain>
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <TradingView symbol="AMEX:XLY" title="XLY, consommation discrétionnaire" height={280} />
          <TradingView symbol="AMEX:XLP" title="XLP, consommation de base" height={280} />
        </div>
      </Card>
      <Card title="Positionnement Bitcoin (COT, fonds à effet de levier)">
        {m.cot.bitcoin ? (
          <>
            <p className="text-sm">
              Longs {fmt(m.cot.bitcoin.long, 0)} ({signed(m.cot.bitcoin.dLong, 0)}) · Shorts{" "}
              {fmt(m.cot.bitcoin.short, 0)} ({signed(m.cot.bitcoin.dShort, 0)}) · Net{" "}
              {signed(m.cot.bitcoin.net, 0)}, au {frDate(m.cot.bitcoin.date)}.{" "}
              {m.cot.bitcoin.reading}
            </p>
            <a
              className="text-[11px] text-neutral-400 underline"
              href="https://publicreporting.cftc.gov/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Source : CFTC, rapport TFF, contrat CME 133741. Les positions courtes de ces fonds
              servent souvent à couvrir un achat au comptant.
            </a>
          </>
        ) : (
          <p className="text-sm">
            Indisponible{m.cot.bitcoinError ? ` (${m.cot.bitcoinError})` : ""}.
          </p>
        )}
      </Card>
      <Card title="ISM : derniers chiffres publiés (hors score)">
        <Table
          head={["Indice", "Mois", "Chiffre", "Précédent", "État", "Suivant"]}
          rows={ISM.map((i) => {
            const [date, value] = i.history[i.history.length - 1];
            return [
              <a className="underline" href={i.source} target="_blank" rel="noopener noreferrer">
                {i.label}
              </a>,
              month(date),
              fmt(value, 1),
              fmt(i.history[i.history.length - 2][1], 1),
              ismStatus(i, m.today),
              i.nextText,
            ];
          })}
        />
        <p className="mt-2 text-xs text-neutral-400">
          Relevé à la main le {frDate(ISM_CHECKED)}. Au-dessus de 50 : activité en hausse.
        </p>
      </Card>
      <Card title="Indicateurs sans source gratuite (saisie manuelle, hors score)">
        <Manual today={m.today} />
      </Card>
    </div>
  );
}
