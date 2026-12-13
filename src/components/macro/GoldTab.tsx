import { Badge, Card, Gauge, Plain, Source, Stat, Table } from "./ui";
import { Bars } from "./charts";
import { fmt, frDate, signed } from "@/lib/macro/series";
import { TradingView } from "./TradingView";
import type { Model } from "./model";

export function GoldTab({ m }: { m: Model }) {
  const g = m.gold;
  const c = m.cot.gold;
  const rule = m.correlations.rules[2];
  return (
    <div className="space-y-5">
      <Card
        title="Biais sur l'or"
        tone={g.bias === "Haussier" ? "good" : g.bias === "Baissier" ? "bad" : "warn"}
      >
        <div className="mb-4 text-2xl font-bold uppercase">
          {g.bias} {g.score === null ? "" : `(${signed(g.score, 0)})`}
        </div>
        <Gauge value={g.score} threshold={25} left="baissier" right="haussier" />
        <div className="mt-4">
          <Plain>
            L'or ne rapporte aucun intérêt. Il souffre quand le taux réel et le dollar montent, et
            profite de la peur ou des baisses de taux. Les réactions aux annonces dépendent de la
            surprise par rapport aux prévisions.
          </Plain>
        </div>
      </Card>
      <Card title="Les moteurs, un par un">
        <Table
          head={["Moteur", "Valeur", "Effet", "Poids", "Règle", "Date"]}
          rows={g.drivers.map((d) => [
            d.label,
            d.raw,
            d.points === null ? (
              <Badge tone="off">exclu</Badge>
            ) : (
              <Badge tone={d.points > 0.2 ? "good" : d.points < -0.2 ? "bad" : "warn"}>
                {d.points > 0.2 ? "soutient" : d.points < -0.2 ? "freine" : "neutre"}
              </Badge>
            ),
            `${d.weight} %`,
            <span className="text-neutral-400">{d.rule}</span>,
            frDate(d.date),
          ])}
        />
        <div className="mt-2">
          <Source data={m.data} ids={["DFII10", "DTWEXBGS", "VIXCLS"]} today={m.today} />
        </div>
        {rule.r !== null ? (
          <p className="mt-3 text-xs text-neutral-400">
            Contrôle lié : corrélation taux réel / dollar sur 60 séances {fmt(rule.r, 2)} (
            {rule.status.toLowerCase()}).
          </p>
        ) : null}
        <p className="mt-1 text-xs text-neutral-400">
          Le prix de l'or n'est pas disponible dans les sources de calcul : il n'entre pas dans ce
          score. Vérifiez-le sur le graphique.
        </p>
      </Card>
      <TradingView symbol="OANDA:XAUUSD" title="Prix de l'or (journalier)" height={420} />
      <Card title="Positionnement des fonds (rapport COT, Managed Money)">
        {c ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat
                label="Contrats acheteurs"
                value={fmt(c.long, 0)}
                note={`${signed(c.dLong, 0)} sur la semaine`}
              />
              <Stat
                label="Contrats vendeurs"
                value={fmt(c.short, 0)}
                note={`${signed(c.dShort, 0)} sur la semaine`}
              />
              <Stat
                label="Position nette"
                value={signed(c.net, 0)}
                note={`${signed(c.dNet, 0)} sur la semaine`}
              />
              <Stat label="Intérêt ouvert" value={fmt(c.openInterest, 0)} />
            </div>
            <p className="my-3 text-sm">{c.reading}</p>
            <Bars data={c.history} x="date" dataKey="net" label="Position nette" />
            <a
              className="text-[11px] text-neutral-400 underline"
              href="https://publicreporting.cftc.gov/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Source : CFTC, contrat COMEX 088691, positions au {frDate(c.date)}
            </a>
          </>
        ) : (
          <p className="text-sm">
            Données COT indisponibles{m.cot.goldError ? ` (${m.cot.goldError})` : ""}.
          </p>
        )}
      </Card>
    </div>
  );
}
