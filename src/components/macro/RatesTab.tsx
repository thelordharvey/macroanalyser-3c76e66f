import { arrow, Card, Plain, Source, Stat, Table, toneOfDir, Badge } from "./ui";
import { Lines } from "./charts";
import { DebtCards } from "./DebtCard";
import { fmt, join, signed } from "@/lib/macro/series";
import type { Model } from "./model";

const link = "underline decoration-dotted underline-offset-2 hover:text-teal-300";

export function RatesTab({ m }: { m: Model }) {
  const t = m.transmission;
  const bp = (v: number | null) => signed(v, 0, " pb");
  const history = join(m.data.DGS10 ?? [], m.data.DFII10 ?? [])
    .slice(-252)
    .map(([date, nominal, real]) => ({ date, nominal, real, infl: null }));
  const be = new Map(m.data.T10YIE ?? []);
  const chart = history.map((h) => ({ ...h, infl: be.get(h.date) ?? null }));
  const sp = (m.data.SP500 ?? []).slice(-252).map(([date, v]) => ({ date, v }));
  return (
    <div className="space-y-5">
      <Card title="1. Le principe, pour débuter">
        <Plain>
          Le rendement obligataire est ce que rapporte un prêt à l'État américain. C'est le « prix
          de l'argent » de référence : quand il monte vite, presque tout le reste doit s'ajuster.
        </Plain>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <Stat
            label="Canal 1 · Emprunt"
            value="Crédit plus cher"
            note="Les entreprises paient plus pour s'endetter : les bénéfices peuvent baisser."
          />
          <Stat
            label="Canal 2 · Valorisation"
            value="Futur moins précieux"
            note="Les bénéfices lointains valent moins aujourd'hui : la technologie et la croissance sont les plus sensibles."
          />
          <Stat
            label="Canal 3 · Concurrence"
            value="Obligations attractives"
            note="Un placement peu risqué qui rapporte davantage détourne de l'argent des actions."
          />
        </div>
        <p className="mt-3 text-xs text-neutral-300">
          Une hausse des taux n'implique pas toujours une baisse des actions : si les taux montent
          grâce à une croissance forte, les deux peuvent monter ensemble. C'est la <b>cause</b> de
          la hausse qui compte.
        </p>
        <p className="mt-2 text-[11px] text-neutral-400">
          Sources :{" "}
          <a
            className={link}
            href="https://www.schwab.com/learn/story/how-do-rising-rates-impact-global-equities"
            target="_blank"
            rel="noopener noreferrer"
          >
            Charles Schwab, 12/10/2026
          </a>{" "}
          ·{" "}
          <a
            className={link}
            href="https://www.frbsf.org/wp-content/uploads/el2026-21.pdf"
            target="_blank"
            rel="noopener noreferrer"
          >
            Fed de San Francisco, Economic Letter 2026-21
          </a>
        </p>
      </Card>

      <Card
        title="2. Ce que les taux disent maintenant (20 séances)"
        tone={t.verdict ? toneOfDir(t.verdict.stocks) : "off"}
      >
        {t.verdict ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-2xl font-bold">{t.verdict.title}</span>
              {t.fast ? <Badge tone="warn">Mouvement rapide</Badge> : null}
            </div>
            <p className="mt-2 text-sm">{t.verdict.plain}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <Stat
                label="Actions"
                value={arrow(t.verdict.stocks)}
                tone={toneOfDir(t.verdict.stocks)}
              />
              <Stat label="Or" value={arrow(t.verdict.gold)} tone={toneOfDir(t.verdict.gold)} />
              <Stat
                label="Dollar"
                value={arrow(t.verdict.dollar)}
                tone={toneOfDir(t.verdict.dollar)}
              />
            </div>
            <p className="mt-2 text-[11px] text-neutral-400">
              Effets habituels déduits de la méthode, pas des variations garanties.
            </p>
          </>
        ) : (
          <p>Indisponible : il manque une des séries nécessaires.</p>
        )}
      </Card>
      <DebtCards m={m} />

      <Card title="3. Les preuves">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Stat label="Taux 10 ans" value={bp(t.ten)}>
            <Source data={m.data} ids={["DGS10"]} today={m.today} />
          </Stat>
          <Stat label="dont taux réel" value={bp(t.real)} note="Rendement après inflation">
            <Source data={m.data} ids={["DFII10"]} today={m.today} />
          </Stat>
          <Stat label="dont inflation attendue" value={bp(t.infl)}>
            <Source data={m.data} ids={["T10YIE"]} today={m.today} />
          </Stat>
          <Stat label="S&P 500" value={signed(t.sp, 2, " %")}>
            <Source data={m.data} ids={["SP500"]} today={m.today} />
          </Stat>
          <Stat label="Écart de crédit High Yield" value={bp(t.hy)} note="En hausse = inquiétude">
            <Source data={m.data} ids={["BAMLH0A0HYM2"]} today={m.today} />
          </Stat>
          <Stat label="Dollar large" value={signed(t.usd, 2, " %")}>
            <Source data={m.data} ids={["DTWEXBGS"]} today={m.today} />
          </Stat>
        </div>
        <div className="mt-4">
          <Plain>
            {t.corrText} {t.corr === null ? "" : `(corrélation ${fmt(t.corr, 2)}, entre -1 et +1)`}
          </Plain>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Taux 10 ans, taux réel et inflation attendue (%)">
          <Lines
            data={chart}
            x="date"
            series={[
              { key: "nominal", label: "10 ans" },
              { key: "real", label: "Réel" },
              { key: "infl", label: "Inflation attendue" },
            ]}
          />
          <Source data={m.data} ids={["DGS10", "DFII10", "T10YIE"]} today={m.today} />
        </Card>
        <Card title="S&P 500 sur la même période">
          <Lines data={sp} x="date" series={[{ key: "v", label: "S&P 500" }]} digits={0} />
          <Source data={m.data} ids={["SP500"]} today={m.today} />
        </Card>
      </div>

      <Card title="Aide-mémoire : taux, Bourse, changes, or">
        <Table
          head={["Situation", "Actions", "Dollar", "Or"]}
          rows={[
            ["Taux réels en hausse", "Pression (surtout croissance)", "Soutien", "Pression"],
            [
              "Inflation attendue en hausse",
              "Pression si la Fed durcit",
              "Dépend de la Fed",
              "Soutien possible",
            ],
            ["Taux en baisse, crédit calme", "Soutien", "Pression", "Soutien"],
            [
              "Taux en baisse par peur",
              "Pression",
              "Souvent refuge",
              "Souvent soutien (peut chuter au début d'une panique)",
            ],
          ]}
        />
      </Card>
    </div>
  );
}
