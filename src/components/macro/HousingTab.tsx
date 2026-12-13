import { Card, Plain, Source, Stat, Table } from "./ui";
import { Lines } from "./charts";
import { fmt, signed } from "@/lib/macro/series";
import type { Model } from "./model";

export function HousingTab({ m }: { m: Model }) {
  const h = m.housing;
  return (
    <div className="space-y-5">
      <Card title="Crédit immobilier">
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Taux hypothécaire 30 ans" value={fmt(h.mortgage?.[1], 2, " %")}>
            <Source data={m.data} ids={["MORTGAGE30US"]} today={m.today} />
          </Stat>
          <Stat
            label="Variation sur 4 semaines"
            value={signed(h.mortgage4w === null ? null : h.mortgage4w * 100, 0, " pb")}
          />
          <Stat label="Écart avec le Trésor 10 ans" value={fmt(h.spread, 2, " pt")}>
            <Source data={m.data} ids={["DGS10"]} today={m.today} />
          </Stat>
        </div>
        <div className="mt-4">
          <Lines
            data={h.history.map(([date, v]) => ({ date, v }))}
            x="date"
            series={[{ key: "v", label: "Taux 30 ans (%)" }]}
          />
        </div>
        <div className="mt-3">
          <Plain>
            L'immobilier est le secteur qui réagit le plus tôt aux taux. Quand permis et ventes
            chutent, la Fed a une raison d'être prudente.
          </Plain>
        </div>
      </Card>
      <Card title="Construction, ventes et prix">
        <Table
          head={["Indicateur", "Valeur brute", "Sur 1 mois", "Sur 12 mois", "Source"]}
          rows={h.rows.map((r) => [
            r.label,
            fmt(r.value, r.id === "CSUSHPINSA" || r.id === "MSACSR" ? 1 : 0),
            signed(r.mom, 1, " %"),
            signed(r.yoy, 1, " %"),
            <Source data={m.data} ids={[r.id]} today={m.today} />,
          ])}
        />
        <p className="mt-2 text-[11px] text-neutral-400">
          Unités FRED : permis, mises en chantier et ventes neuves en milliers (rythme annuel) ;
          ventes anciennes en unités (rythme annuel, historique FRED court) ; Case-Shiller en
          indice, publié avec environ deux mois de retard.
        </p>
      </Card>
    </div>
  );
}
