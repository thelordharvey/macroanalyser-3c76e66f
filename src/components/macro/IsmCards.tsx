import { useEffect, useState } from "react";
import { ISM, ISM_CHECKED, ismStatus, type IsmIndex } from "@/lib/macro/ism";
import { estimate } from "@/lib/macro/forecast";
import { addMonths, fmt, frDate, signed, type Series } from "@/lib/macro/series";
import { Badge } from "./ui";
import { Guess, month, parse } from "./guess";

/** Chiffre ISM publié, avec la supposition pour le mois suivant à côté. */
function IsmCard({ index, today }: { index: IsmIndex; today: string }) {
  const [text, setText] = useState("");
  const key = `macro:ism-ajouts:${index.id}:${index.released}`;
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

  const official = index.history;
  const lastDate = official[official.length - 1][0];
  const added = parse(text).filter((x) => x > 0 && x < 100);
  const series: Series = [
    ...official,
    ...added.map((v, i): Series[number] => [addMonths(lastDate, i + 1), v]),
  ];
  const [date, value] = series[series.length - 1];
  const previous = series[series.length - 2][1];
  const status = ismStatus(index, today);
  const outdated = status === "à vérifier" && !added.length;
  const e = outdated ? null : estimate(series, 3);

  return (
    <article className="min-w-0 rounded-xl border border-white/10 bg-black/20 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold">{index.label}</h3>
        <Badge tone={status === "à jour" ? "good" : "warn"}>
          {added.length ? "avec votre saisie" : status}
        </Badge>
      </div>
      <div className="mt-3 text-[11px] uppercase tracking-wider text-neutral-400">
        {added.length ? "Dernier chiffre saisi" : "Chiffre publié"} · {month(date)}
      </div>
      <div className="text-2xl font-bold">{fmt(value, 1)}</div>
      <div className="text-xs text-neutral-300">
        Précédent : {fmt(previous, 1)} ({signed(value - previous, 1)}) ·{" "}
        {value >= 50 ? "au-dessus de 50 : activité en hausse" : "sous 50 : activité en baisse"}
      </div>
      <a
        href={index.source}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-1 block text-[11px] text-neutral-400 underline"
      >
        Source : {index.sourceLabel}, relevé à la main le {frDate(ISM_CHECKED)}
      </a>
      <p className="mt-1 text-[11px] text-neutral-400">Chiffre suivant : {index.nextText}.</p>
      <div className="mt-3">
        <Guess>
          {e ? (
            <>
              <div className="mt-1 text-xs text-neutral-300">{month(addMonths(date, 1))}</div>
              <div className="text-2xl font-bold">≈ {fmt(e.value, 1)}</div>
              <div className="text-xs">
                Fourchette : {fmt(e.value - e.range, 1)} à {fmt(e.value + e.range, 1)}
              </div>
              <div className="mt-1 text-xs text-neutral-300">
                Méthode : {e.method} · {e.tests} essais · erreur moyenne {fmt(e.mae, 1)} · fiabilité{" "}
                {e.reliability}
              </div>
            </>
          ) : (
            <p className="mt-1 text-xs">
              Pas d'estimation : un chiffre plus récent est sorti. Ajoutez-le ci-dessous.
            </p>
          )}
        </Guess>
      </div>
      <label className="mt-3 block text-xs text-neutral-300">
        Nouveaux chiffres sortis après {month(lastDate)} (facultatif, du plus ancien au plus récent)
        <input
          value={text}
          onChange={(ev) => change(ev.target.value)}
          inputMode="decimal"
          placeholder="à saisir après la publication"
          className="mt-1 w-full rounded-md border border-white/10 bg-white/5 px-3 py-2 text-sm outline-none focus:border-primary"
        />
      </label>
    </article>
  );
}

export function IsmCards({ today }: { today: string }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {ISM.map((index) => (
        <IsmCard key={index.id} index={index} today={today} />
      ))}
    </div>
  );
}
