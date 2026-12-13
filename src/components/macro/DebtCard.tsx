import { THRESHOLD } from "@/lib/macro/debt";
import { fmt, frDate, signed } from "@/lib/macro/series";
import { Badge, Card, Plain, Source, Stat } from "./ui";
import type { Model } from "./model";

const link = "underline decoration-dotted underline-offset-2 hover:text-teal-300";

export function DebtCards({ m }: { m: Model }) {
  const d = m.debt;
  const ten = d.ten.last?.[1] ?? null;
  const above = ten !== null && ten >= THRESHOLD;
  return (
    <>
      <Card
        title="Le seuil des 5 % sur le 10 ans"
        tone={ten === null ? "off" : above ? "bad" : ten >= THRESHOLD - 0.25 ? "warn" : "off"}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label="10 ans"
            value={fmt(ten, 2, " %")}
            note={
              ten === null
                ? undefined
                : above
                  ? "Au-dessus de 5 %"
                  : `${fmt((THRESHOLD - ten) * 100, 0)} pb sous 5 %`
            }
          >
            <Source data={m.data} ids={["DGS10"]} today={m.today} />
          </Stat>
          <Stat
            label="Clôtures à 5 % ou plus cette année"
            value={d.ten.closesAbove === null ? "Indisponible" : `${d.ten.closesAbove}`}
            note={
              d.ten.max
                ? `Plus haut : ${fmt(d.ten.max[1], 2, " %")} le ${frDate(d.ten.max[0])}`
                : undefined
            }
          />
          <Stat
            label="30 ans"
            value={fmt(d.thirty.last?.[1], 2, " %")}
            note={
              d.thirty.max ? `Plus haut de l'année : ${fmt(d.thirty.max[1], 2, " %")}` : undefined
            }
          >
            <Source data={m.data} ids={["DGS30"]} today={m.today} />
          </Stat>
          <Stat
            label="Dette publique fédérale"
            value={d.debt ? `${fmt(d.debt.trillions, 1)} billions $` : "Indisponible"}
            note={d.debt?.change != null ? `${signed(d.debt.change, 1)} sur un an` : undefined}
          >
            <Source data={m.data} ids={["GFDEBTN"]} today={m.today} />
          </Stat>
          <Stat
            label="Intérêts payés par l'État (rythme annuel)"
            value={d.interest ? `${fmt(d.interest.billions, 0)} Md$` : "Indisponible"}
          >
            <Source data={m.data} ids={["A091RC1Q027SBEA"]} today={m.today} />
          </Stat>
        </div>
        <p className="mt-3 text-sm">
          Exercice budgétaire 2026 : <b>1 142 Md$</b> d'intérêts sur la dette publique contre{" "}
          <b>917 Md$</b> de dépenses militaires du Pentagone (
          <a
            className={link}
            href="https://www.cbo.gov/system/files/2026-11/61986-MBR.pdf"
            target="_blank"
            rel="noopener noreferrer"
          >
            Congressional Budget Office
          </a>
          ).
        </p>
        <div className="mt-3">
          <Plain>
            Plus le taux monte, plus l'État paie cher pour renouveler sa dette. Washington a donc
            intérêt à un taux à 10 ans plus bas. La Fed, indépendante, fixe seulement le taux court.
          </Plain>
        </div>
        <p className="mt-3 text-xs text-neutral-400">
          Cette grille de lecture vient de la vidéo « La Bourse s'effondre… et si c'était voulu ? »
          d'Elliot Hewitt (YoungTraderWealth). L'idée que des acteurs provoquent la peur pour faire
          baisser les taux est <b>son hypothèse, non démontrée</b> ; il précise lui-même ne pas
          affirmer qu'il s'agit d'un complot. Le site ne la prend pas en compte dans ses scores.
        </p>
      </Card>

      <Card title="Où va l'argent ? Peur, actions et obligations">
        <p className="text-sm">
          Peur → vente d'actions → achat d'obligations d'État → leur prix monte → leur rendement
          baisse.
        </p>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {(
            [
              ["5 dernières séances", d.flow5],
              ["20 dernières séances", d.flow20],
            ] as const
          ).map(([label, f]) => (
            <Stat
              key={label}
              label={label}
              value={f ? f.title : "Indisponible"}
              tone={f?.tone ?? "off"}
              note={
                f
                  ? `${f.plain} (S&P 500 ${signed(f.stocks, 1, " %")}, 10 ans ${signed(f.bp, 0, " pb")})`
                  : undefined
              }
            />
          ))}
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {(
            [
              ["S&P 500", d.sp, "SP500"],
              ["Nasdaq", d.nasdaq, "NASDAQCOM"],
            ] as const
          ).map(([label, x, id]) => (
            <Stat
              key={label}
              label={`${label} : écart au plus haut d'un an`}
              value={x ? signed(x.pct, 1, " %") : "Indisponible"}
              note={x ? `Sommet du ${frDate(x.peakDate)}` : undefined}
            >
              <div className="flex flex-wrap items-center gap-2">
                {x ? (
                  <Badge tone={x.pct <= -10 ? "bad" : x.pct <= -5 ? "warn" : "good"}>
                    {x.state}
                  </Badge>
                ) : null}
                <Source data={m.data} ids={[id]} today={m.today} />
              </div>
            </Stat>
          ))}
        </div>
      </Card>
    </>
  );
}
