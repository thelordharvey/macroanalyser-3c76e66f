import { Badge, Card, Gauge, Plain, Source, Stat, Table } from "./ui";
import { show } from "./EstimatesTab";
import { month } from "./guess";
import { FOMC_URL } from "@/lib/macro/catalog";
import { fmt, frDate, signed } from "@/lib/macro/series";
import type { Model } from "./model";

export function FedTab({ m }: { m: Model }) {
  const f = m.fed;
  const i = f.inflation;
  return (
    <div className="space-y-5">
      <Card title="La Banque centrale américaine (Fed)">
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Taux directeur actuel" value={f.range}>
            <Source data={m.data} ids={["DFEDTARU", "DFEDTARL"]} today={m.today} />
          </Stat>
          <Stat
            label="Prochaine décision"
            value={f.meeting ? frDate(f.meeting) : "Indisponible"}
            note={f.daysToMeeting === null ? undefined : `Dans ${f.daysToMeeting} jours`}
          >
            <a
              className="text-[11px] text-neutral-400 underline"
              href={FOMC_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Calendrier officiel (dates 2027 provisoires)
            </a>
          </Stat>
          <Stat
            label="Indice de pression"
            value={f.score === null ? "Indisponible" : signed(f.score, 0)}
            note={f.bias}
          />
        </div>
        <div className="mt-4">
          <Gauge value={f.score} threshold={25} left="baisse" right="hausse" />
        </div>
        <div className="mt-4">
          <Plain>
            La Fed monte ses taux contre l'inflation et les baisse quand l'emploi se dégrade.
            L'indice résume ces forces : ce n'est <b>pas une probabilité</b>. Comparez-le avec ce
            que le marché attend sur{" "}
            <a
              className="underline"
              href="https://www.cmegroup.com/markets/interest-rates/cme-fedwatch-tool.html"
              target="_blank"
              rel="noopener noreferrer"
            >
              CME FedWatch
            </a>
            .
          </Plain>
        </div>
      </Card>

      <Card title="Les quatre piliers">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {f.pillars.map((p) => (
            <Stat
              key={p.name}
              label={`${p.name} · poids ${p.weight} %`}
              value={p.score === null ? "Indisponible" : signed(p.score, 0)}
              note={
                p.score === null
                  ? undefined
                  : p.score > 15
                    ? "Pousse à la hausse"
                    : p.score < -15
                      ? "Pousse à la baisse"
                      : "Équilibré"
              }
            />
          ))}
        </div>
        <p className="mt-3 text-xs text-neutral-400">
          {f.penaltyText}. Couverture des données : {fmt(f.coverage, 0)} %.
        </p>
      </Card>

      <Card title="Inflation : prix à la consommation (CPI)">
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Sur un mois" value={signed(i.cpiMoM, 2, " %")}>
            <Source data={m.data} ids={["CPIAUCSL"]} today={m.today} />
          </Stat>
          <Stat
            label="Sur douze mois"
            value={i.cpiYoY !== null ? fmt(i.cpiYoY, 1, " %") : "Non calculable"}
            note={i.cpiYoY === null ? `Base ${frDate(i.cpiMissingBase)} non publiée.` : undefined}
          />
          {i.cpiYoY === null && i.cpiYoYLast ? (
            <Stat
              label="Dernier glissement annuel calculable"
              value={fmt(i.cpiYoYLast[1], 1, " %")}
              note={`Mois : ${frDate(i.cpiYoYLast[0])}`}
            />
          ) : null}
        </div>
        <p className="mt-3 text-xs text-neutral-400">
          La cible officielle de la Fed (2 %) porte sur l'indice PCE, pas sur le CPI.
        </p>
      </Card>

      <Card title="Détail de chaque indicateur">
        <Table
          head={["Pilier", "Indicateur", "Valeur", "Signal", "Règle", "Source"]}
          rows={f.components.map((c) => [
            c.pillar,
            c.label,
            c.raw,
            c.points === null ? (
              <Badge tone="off">exclu</Badge>
            ) : (
              <Badge tone={c.points > 0.2 ? "bad" : c.points < -0.2 ? "good" : "warn"}>
                {signed(c.points, 2)}
              </Badge>
            ),
            <span className="text-neutral-400">{c.rule}</span>,
            <Source data={m.data} ids={c.series} today={m.today} />,
          ])}
        />
        <p className="mt-2 text-[11px] text-neutral-400">
          Signal entre -1 (plaide pour une baisse des taux) et +1 (plaide pour une hausse).
        </p>
      </Card>

      <Card title="Prochaines annonces (45 jours)">
        {m.events.length ? (
          <Table
            head={["Date", "Annonce", "Importance"]}
            rows={m.events.map((e) => [
              frDate(e.date),
              e.name,
              e.major ? <Badge tone="warn">Majeure</Badge> : "Secondaire",
            ])}
          />
        ) : (
          <p className="text-sm">Calendrier indisponible.</p>
        )}
      </Card>

      <Card title="Dernières publications, avec supposition pour la suivante">
        <Table
          head={[
            "Indicateur",
            "Période",
            "Dernier (réel)",
            "Précédent (réel)",
            "Prochain (supposition)",
            "Source",
          ]}
          rows={m.publications.map((p) => {
            const f = m.forecasts.find((x) => x.series === p.id);
            return [
              p.label,
              frDate(p.date),
              p.value,
              p.before,
              f?.estimate ? (
                <span className="inline-block rounded border border-dashed border-violet-300/60 bg-violet-400/10 px-1.5 py-0.5 text-violet-200">
                  ≈ {show(f, f.estimate.value)}{" "}
                  <span className="text-[10px]">
                    ({f.weekly ? "sem. suivante" : month(f.period)})
                  </span>
                </span>
              ) : (
                "—"
              ),
              <Source data={m.data} ids={[p.id]} today={m.today} />,
            ];
          })}
        />
      </Card>
    </div>
  );
}
