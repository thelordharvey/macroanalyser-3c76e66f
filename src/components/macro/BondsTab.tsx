import { Card, Plain, Source, Stat, Table } from "./ui";
import { Lines } from "./charts";
import { fmt, last, signed, join } from "@/lib/macro/series";
import type { Model } from "./model";

export function BondsTab({ m }: { m: Model }) {
  const b = m.bonds;
  const spreads = join(b.t10y2y, b.t10y3m)
    .slice(-504)
    .map(([date, a, c]) => ({ date, a, c }));
  const s1 = last(b.t10y2y);
  const s2 = last(b.t10y3m);
  const val = (id: "DFII10" | "T10YIE" | "THREEFYTP10" | "BAMLC0A0CM" | "BAMLH0A0HYM2") =>
    fmt(last(m.data[id] ?? [])?.[1], 2, " %");
  return (
    <div className="space-y-5">
      <Card title="Mouvement actuel (20 séances)">
        <div className="text-2xl font-bold">{b.regime}</div>
        <p className="mt-1 text-sm">{b.meaning}</p>
        <p className="mt-2 text-xs text-neutral-400">
          2 ans : {signed(b.d2 === null ? null : b.d2 * 100, 0, " pb")} · 10 ans :{" "}
          {signed(b.d10 === null ? null : b.d10 * 100, 0, " pb")} (100 pb = 1 point de pourcentage)
        </p>
      </Card>
      <Card title="Courbe des taux (%)">
        <Lines
          data={b.curve.map((c) => ({ t: c.label, now: c.now, week: c.week, month: c.month }))}
          x="t"
          series={[
            { key: "now", label: "Aujourd'hui" },
            { key: "week", label: "Il y a 1 semaine" },
            { key: "month", label: "Il y a 1 mois" },
          ]}
        />
        <Table
          head={["Échéance", "Dernier", "1 semaine", "1 mois"]}
          rows={b.curve.map((c) => [
            c.label,
            fmt(c.now, 2, " %"),
            fmt(c.week, 2, " %"),
            fmt(c.month, 2, " %"),
          ])}
        />
        <Source data={m.data} ids={["DGS3MO", "DGS2", "DGS5", "DGS10", "DGS30"]} today={m.today} />
      </Card>
      <Card title="Écarts de la courbe (points de pourcentage)">
        <div className="mb-3 grid gap-3 sm:grid-cols-2">
          <Stat
            label="10 ans moins 2 ans"
            value={signed(s1?.[1], 2)}
            tone={s1 && s1[1] < 0 ? "bad" : "off"}
            note={s1 ? (s1[1] < 0 ? "Courbe inversée" : "Courbe positive") : undefined}
          />
          <Stat
            label="10 ans moins 3 mois"
            value={signed(s2?.[1], 2)}
            tone={s2 && s2[1] < 0 ? "bad" : "off"}
            note={s2 ? (s2[1] < 0 ? "Courbe inversée" : "Courbe positive") : undefined}
          />
        </div>
        <Lines
          data={spreads}
          x="date"
          series={[
            { key: "a", label: "10A - 2A" },
            { key: "c", label: "10A - 3M" },
          ]}
          refs={[0]}
        />
        <div className="mt-3">
          <Plain>
            Normalement, prêter longtemps rapporte plus. Quand la courbe s'inverse (sous zéro), le
            marché attend souvent un ralentissement. C'est un signal d'alerte, pas une date.
          </Plain>
        </div>
      </Card>
      <Card title="Ce qui compose et entoure le taux long">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Stat label="Taux réel 10 ans" value={val("DFII10")}>
            <Source data={m.data} ids={["DFII10"]} today={m.today} />
          </Stat>
          <Stat
            label="Inflation attendue 10 ans"
            value={val("T10YIE")}
            note="Taux réel + inflation attendue ≈ taux 10 ans"
          >
            <Source data={m.data} ids={["T10YIE"]} today={m.today} />
          </Stat>
          <Stat
            label="Prime de terme 10 ans"
            value={val("THREEFYTP10")}
            note="Estimation d'un modèle, à part (ne s'additionne pas aux deux précédents)"
          >
            <Source data={m.data} ids={["THREEFYTP10"]} today={m.today} />
          </Stat>
          <Stat label="Écart Investment Grade" value={val("BAMLC0A0CM")}>
            <Source data={m.data} ids={["BAMLC0A0CM"]} today={m.today} />
          </Stat>
          <Stat label="Écart High Yield" value={val("BAMLH0A0HYM2")}>
            <Source data={m.data} ids={["BAMLH0A0HYM2"]} today={m.today} />
          </Stat>
        </div>
      </Card>
    </div>
  );
}
