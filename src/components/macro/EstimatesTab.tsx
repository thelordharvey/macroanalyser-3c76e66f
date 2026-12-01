import { useEffect, useState } from "react";
import { estimate } from "@/lib/macro/forecast";
import type { Forecast } from "@/lib/macro/forecast";
import { fmt, frDate, signed, addMonths, type Series } from "@/lib/macro/series";
import { Badge, Card, Plain, Source, Table } from "./ui";
import type { Model } from "./model";

export const month = (d: string | null) =>
  d
    ? new Date(`${d}T00:00:00Z`).toLocaleDateString("fr-FR", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })
    : "—";
export const show = (f: Forecast, v: number | null | undefined) =>
  f.kind === "level" ? fmt(v, f.digits, f.unit) : signed(v, f.digits, f.unit);

/** Encadré en pointillés : tout ce qui est dedans est une supposition. */
export function Guess({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-violet-300/60 bg-violet-400/10 p-3">
      <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-violet-300">
        Supposition · pas un chiffre réel
      </div>
      {children}
    </div>
  );
}

function EstimateCard({ f, m }: { f: Forecast; m: Model }) {
  const e = f.estimate;
  return (
    <article className="min-w-0 rounded-xl border border-white/10 bg-black/20 p-4">
      <h3 className="text-sm font-bold">{f.label}</h3>
      <div className="mt-3 text-[11px] uppercase tracking-wider text-slate-400">
        Chiffre publié · {f.weekly ? `semaine du ${frDate(f.lastDate)}` : month(f.lastDate)}
      </div>
      <div className="text-2xl font-bold">{show(f, f.lastValue)}</div>
      {f.lastYoY === null ? null : (
        <div className="text-xs text-slate-300">Sur 12 mois : {fmt(f.lastYoY, 1, " %")}</div>
      )}
      <Source data={m.data} ids={[f.series]} today={m.today} />
      <div className="mt-3">
        <Guess>
          {e ? (
            <>
              <div className="mt-1 text-xs text-slate-300">
                {f.weekly ? `Semaine du ${frDate(f.period)}` : month(f.period)}
                {f.nextRelease ? ` · publication prévue le ${frDate(f.nextRelease)}` : ""}
              </div>
              <div className="text-2xl font-bold">≈ {show(f, e.value)}</div>
              <div className="text-xs">
                Fourchette : {show(f, e.value - e.range)} à {show(f, e.value + e.range)}
              </div>
              {f.yoyEstimate === null ? null : (
                <div className="text-xs">
                  Soit environ {fmt(f.yoyEstimate, 1, " %")} sur 12 mois
                </div>
              )}
              <div className="mt-2 flex flex-wrap gap-2">
                <Badge tone="off">
                  {e.direction === "proche"
                    ? "proche du dernier chiffre"
                    : `${e.direction} du dernier chiffre`}
                </Badge>
                <Badge tone={e.reliability === "faible" ? "warn" : "off"}>
                  fiabilité {e.reliability}
                </Badge>
              </div>
              <details className="mt-2 text-xs text-slate-300">
                <summary className="cursor-pointer">Vérifier la méthode</summary>
                <p className="mt-1">
                  Méthode : {e.method}. Erreur moyenne sur {e.tests} essais passés :{" "}
                  {fmt(e.mae, f.digits, f.unit)} (en reprenant le dernier chiffre :{" "}
                  {fmt(e.naiveMae, f.digits, f.unit)}). La fourchette a couvert environ 8 essais sur
                  10.
                </p>
                <table className="mt-2 w-full text-left">
                  <thead className="text-slate-400">
                    <tr>
                      <th>Période</th>
                      <th>Estimé</th>
                      <th>Publié</th>
                    </tr>
                  </thead>
                  <tbody>
                    {e.recent.map((r) => (
                      <tr key={r.date}>
                        <td>{frDate(r.date)}</td>
                        <td>{show(f, r.estimate)}</td>
                        <td>{show(f, r.actual)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </>
          ) : (
            <p className="mt-1 text-xs">
              Pas d'estimation : historique insuffisant, donnée périmée ou mois manquant.
            </p>
          )}
        </Guess>
      </div>
    </article>
  );
}

const MANUAL = [
  [
    "ism-manufacturier",
    "ISM Manufacturier",
    "https://www.ismworld.org/supply-management-news-and-reports/reports/ism-pmi-reports/",
  ],
  [
    "ism-services",
    "ISM Services",
    "https://www.ismworld.org/supply-management-news-and-reports/reports/ism-pmi-reports/",
  ],
  ["pmi-composite", "PMI Composite (S&P Global)", "https://www.pmi.spglobal.com/"],
  ["cesi", "Indice de surprise (CESI)", "https://en.macromicro.me/"],
] as const;

const parse = (text: string) =>
  text
    .split(/[;\s]+/)
    .filter(Boolean)
    .map((x) => Number(x.replace(",", ".")))
    .filter((x) => Number.isFinite(x));

function ManualSeries({ id, label, url }: { id: string; label: string; url: string }) {
  const [text, setText] = useState("");
  const key = `macro:historique:${id}`;
  useEffect(() => {
    try {
      setText(localStorage.getItem(key) ?? "");
    } catch {
      /* stockage indisponible */
    }
  }, [key]);
  const change = (v: string) => {
    setText(v);
    try {
      localStorage.setItem(key, v);
    } catch {
      /* stockage indisponible */
    }
  };
  const values = parse(text);
  // Dates fictives : seul l'ordre compte pour le calcul.
  const series: Series = values.map((v, i) => [addMonths("2000-01-01", i), v]);
  const e = values.length >= 6 ? estimate(series, 3) : null;
  const lastValue = values[values.length - 1];
  return (
    <article className="min-w-0 rounded-xl border border-white/10 bg-black/20 p-4">
      <h3 className="text-sm font-bold">{label}</h3>
      <label className="mt-2 block text-xs text-slate-300">
        Derniers chiffres publiés, du plus ancien au plus récent, séparés par un espace ou « ; » (6
        au minimum)
        <input
          value={text}
          onChange={(ev) => change(ev.target.value)}
          inputMode="decimal"
          placeholder="saisir les chiffres"
          className="mt-1 w-full rounded-md border border-white/10 bg-white/5 px-3 py-2 text-sm outline-none focus:border-primary"
        />
      </label>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-1 block text-[11px] text-slate-400 underline"
      >
        Où trouver ces chiffres
      </a>
      {values.length ? (
        <div className="mt-2 text-xs">
          Dernier saisi : <b>{fmt(lastValue, 1)}</b> ({values.length} valeurs)
        </div>
      ) : null}
      {e ? (
        <div className="mt-2">
          <Guess>
            <div className="text-2xl font-bold">≈ {fmt(e.value, 1)}</div>
            <div className="text-xs">
              Fourchette : {fmt(e.value - e.range, 1)} à {fmt(e.value + e.range, 1)}
            </div>
            <div className="mt-1 text-xs text-slate-300">
              Méthode : {e.method} · {e.tests} essais · fiabilité {e.reliability}
            </div>
          </Guess>
        </div>
      ) : null}
    </article>
  );
}

export function EstimatesTab({ m }: { m: Model }) {
  const gdp = m.publications.find((p) => p.id === "GDPNOW");
  return (
    <div className="space-y-5">
      <Card title="Ce qui pourrait sortir ensuite">
        <Plain>
          Le site prolonge les chiffres passés avec des calculs simples. Il ne connaît ni
          l'actualité ni les événements exceptionnels. Le marché réagit surtout à l'écart avec la{" "}
          <b>prévision des économistes</b> (calendrier{" "}
          <a
            className="underline"
            href="https://www.forexfactory.com/calendar"
            target="_blank"
            rel="noopener noreferrer"
          >
            ForexFactory
          </a>
          ) : comparez les deux.
        </Plain>
        <p className="mt-2 text-xs text-slate-400">
          Ces suppositions n'entrent dans aucun score ni aucune décision. Les essais passés
          utilisent les données révisées et la meilleure des méthodes testées : l'erreur réelle sera
          souvent un peu plus grande.
        </p>
      </Card>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {m.forecasts.map((f) => (
          <EstimateCard key={f.key} f={f} m={m} />
        ))}
      </div>
      <Card title="PIB : estimation de la Fed d'Atlanta">
        <Table
          head={[
            "Indicateur",
            "Trimestre débutant le",
            "Estimation (officielle, pas la nôtre)",
            "Source",
          ]}
          rows={[
            [
              "GDPNow",
              frDate(gdp?.date),
              gdp?.value ?? "Indisponible",
              <Source data={m.data} ids={["GDPNOW"]} today={m.today} />,
            ],
          ]}
        />
      </Card>
      <Card title="ISM et PMI : saisissez l'historique pour obtenir une estimation">
        <p className="mb-3 text-xs text-slate-400">
          Ces indices appartiennent à des organismes privés et ne sont pas fournis automatiquement.
          Vos saisies restent dans ce navigateur.
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          {MANUAL.map(([id, label, url]) => (
            <ManualSeries key={id} id={id} label={label} url={url} />
          ))}
        </div>
      </Card>
    </div>
  );
}
