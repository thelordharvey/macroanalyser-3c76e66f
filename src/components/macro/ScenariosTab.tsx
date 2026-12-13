import { useMemo, useState, type ReactNode } from "react";
import { applyShock, NEUTRAL, PRESETS, type Shock } from "@/lib/macro/scenario";
import { ASSET_LABEL, dirWord, steps, type Asset } from "@/lib/macro/decision";
import { fmt, last, signed } from "@/lib/macro/series";
import type { CotMarket, Release } from "@/lib/macro/load.server";
import { buildModel, type Model } from "./model";
import { Badge, Card, Plain, Table } from "./ui";

type Cot = { gold: CotMarket; bitcoin: CotMarket } | undefined;

function Row({
  label,
  value,
  min,
  max,
  step,
  unit,
  digits = 0,
  disabled = false,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  digits?: number;
  disabled?: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <label className={`block ${disabled ? "opacity-40" : ""}`}>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-neutral-300">{label}</span>
        <span className="font-bold tabular-nums">{signed(value, digits, unit)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 w-full accent-teal-400"
      />
    </label>
  );
}

const tsc = (mm: Model, a: Asset) => {
  const { theme, structure } = steps(a, mm.today, mm.data, mm.risk, mm.fed, mm.gold, mm.transmission);
  const t = theme.dir;
  const s = structure.dir;
  const verdict =
    t === null || s === null
      ? "Indisponible"
      : t === 0 || s === 0
        ? "ATTENDRE"
        : t !== s
          ? "ATTENDRE (contradiction)"
          : t > 0
            ? "Biais haussier"
            : "Biais baissier";
  return `Thème ${dirWord(t).toLowerCase()} · structure ${dirWord(s).toLowerCase()} → ${verdict}`;
};
const sc = (v: number | null) => (v === null ? "indisponible" : signed(v, 0));

export function ScenariosTab({ m, releases, cot }: { m: Model; releases: Release[]; cot: Cot }) {
  const [shock, setShock] = useState<Shock>(NEUTRAL);
  const [preset, setPreset] = useState<string | null>(null);
  const set = (p: Partial<Shock>) => {
    setPreset(null);
    setShock((s) => ({ ...s, ...p }));
  };
  const upper = last(m.data.DFEDTARU ?? []);
  const lower = last(m.data.DFEDTARL ?? []);

  const sim = useMemo(
    () => buildModel(applyShock(m.data, shock, m.today), releases, cot, m.today),
    [m.data, m.today, shock, releases, cot],
  );
  const untouched = JSON.stringify(shock) === JSON.stringify(NEUTRAL);

  const rows: [string, string, string][] = [
    [
      "Fed (pression sur les taux)",
      `${m.fed.bias} (${sc(m.fed.score)})`,
      `${sim.fed.bias} (${sc(sim.fed.score)})`,
    ],
    [
      "Marché (Risk-On / Off)",
      `${m.risk.regime} (${sc(m.risk.score)})`,
      `${sim.risk.regime} (${sc(sim.risk.score)})`,
    ],
    ["Or : biais", `${m.gold.bias} (${sc(m.gold.score)})`, `${sim.gold.bias} (${sc(sim.gold.score)})`],
    ["Obligations", m.bonds.regime, sim.bonds.regime],
    [
      "Effet des taux sur la Bourse",
      m.transmission.verdict?.title ?? "Indisponible",
      sim.transmission.verdict?.title ?? "Indisponible",
    ],
    ...(["gold", "stocks", "dollar"] as Asset[]).map(
      (a): [string, string, string] => [`T-S-C · ${ASSET_LABEL[a]}`, tsc(m, a), tsc(sim, a)],
    ),
  ];
  const changed = rows.filter((r) => r[1] !== r[2]);

  const grp = (title: string, children: ReactNode) => (
    <Card title={title}>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </Card>
  );

  return (
    <div className="grid gap-4">
      <Card title="Scénarios : et si… ?" tone="warn">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Badge tone="warn">SIMULATION · pas des données réelles</Badge>
          {untouched ? <Badge tone="off">Aucun choc appliqué</Badge> : <Badge tone="warn">Scénario actif</Badge>}
        </div>
        <Plain>
          Choisis une news (ou règle les curseurs) : le moteur du site recalcule la Fed, le
          sentiment de marché, l'or, la Bourse et le dollar comme si ces chiffres venaient d'être
          publiés. Les données réelles ne sont jamais modifiées.
        </Plain>
        <div className="mt-4 flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              title={p.hint}
              onClick={() => {
                setPreset(p.id);
                setShock({ ...NEUTRAL, ...p.shock });
              }}
              className={`rounded-md border px-3 py-1.5 text-xs font-bold ${preset === p.id ? "border-primary bg-primary text-primary-foreground" : "border-white/15 text-neutral-200 hover:border-primary"}`}
            >
              {p.label}
            </button>
          ))}
          <button
            onClick={() => {
              setPreset(null);
              setShock(NEUTRAL);
            }}
            className="rounded-md border border-white/15 px-3 py-1.5 text-xs text-neutral-300 hover:border-primary"
          >
            Réinitialiser
          </button>
        </div>
        {preset ? (
          <p className="mt-2 text-xs text-neutral-400">
            {PRESETS.find((p) => p.id === preset)?.hint}. Ordres de grandeur typiques : ajuste-les
            ci-dessous.
          </p>
        ) : null}
      </Card>

      <Card title="Résultat : actuel contre scénario">
        <Table
          head={["", "Actuel (données réelles)", "Scénario (simulation)"]}
          rows={rows.map(([k, a, b]) => [
            <span key="k" className="text-neutral-300">
              {k}
            </span>,
            a,
            <span key="b" className={a !== b ? "font-bold text-amber-300" : ""}>
              {b}
            </span>,
          ])}
        />
        <p className="mt-3 text-xs text-neutral-400">
          {untouched
            ? "Aucun choc : les deux colonnes sont identiques."
            : changed.length
              ? `${changed.length} lecture(s) changent avec ce scénario (en jaune).`
              : "Ce scénario ne change aucune lecture : le marché resterait sur le même message."}
        </p>
      </Card>

      {grp(
        "Fed et taux",
        <>
          <label className="block text-xs text-neutral-300">
            Fed funds, borne haute visée (%)
            <input
              type="number"
              step={0.25}
              min={0}
              max={10}
              value={shock.fedUpper ?? ""}
              placeholder={upper ? fmt(upper[1], 2) : "—"}
              onChange={(e) =>
                set({ fedUpper: e.target.value === "" ? null : Number(e.target.value) })
              }
              className="mt-1 w-full rounded-md border border-white/15 bg-black/30 px-2 py-1.5 text-sm"
            />
            <span className="mt-1 block text-[11px] text-neutral-400">
              Lu sur FRED : {upper && lower ? `${fmt(lower[1], 2)} % à ${fmt(upper[1], 2)} %` : "indisponible"}.
              Vide = valeur réelle. Mets 4,25 si FRED n'est pas encore à jour.
            </span>
          </label>
          <Row label="Taux 2 ans" value={shock.d2} min={-50} max={50} step={1} unit=" pb" onChange={(v) => set({ d2: v })} />
          <Row label="Taux 10 ans" value={shock.d10} min={-50} max={50} step={1} unit=" pb" onChange={(v) => set({ d10: v })} />
          <Row label="Taux réel 10 ans" value={shock.dReal} min={-40} max={40} step={1} unit=" pb" onChange={(v) => set({ dReal: v })} />
          <Row label="Inflation anticipée 10 ans" value={shock.dBe} min={-30} max={30} step={1} unit=" pb" onChange={(v) => set({ dBe: v })} />
        </>,
      )}

      {grp(
        "Marchés",
        <>
          <Row label="S&P 500" value={shock.sp} min={-10} max={10} step={0.5} unit=" %" digits={1} onChange={(v) => set({ sp: v })} />
          <Row label="VIX" value={shock.dVix} min={-10} max={30} step={1} unit=" pt" onChange={(v) => set({ dVix: v })} />
          <Row label="Écart de crédit High Yield" value={shock.dHy} min={-50} max={150} step={5} unit=" pb" onChange={(v) => set({ dHy: v })} />
          <Row label="Dollar large" value={shock.usd} min={-3} max={3} step={0.1} unit=" %" digits={1} onChange={(v) => set({ usd: v })} />
        </>,
      )}

      <Card title="Prochaines publications simulées">
        <label className="mb-3 flex items-center gap-2 text-xs text-neutral-300">
          <input
            type="checkbox"
            checked={shock.prints}
            onChange={(e) => set({ prints: e.target.checked })}
            className="accent-teal-400"
          />
          Ajouter un mois hypothétique d'inflation et d'emploi
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <Row label="CPI sous-jacent, 1 mois" value={shock.coreCpi} min={-0.2} max={0.8} step={0.05} unit=" %" digits={2} disabled={!shock.prints} onChange={(v) => set({ coreCpi: v })} />
          <Row label="PCE sous-jacent, 1 mois" value={shock.corePce} min={-0.2} max={0.8} step={0.05} unit=" %" digits={2} disabled={!shock.prints} onChange={(v) => set({ corePce: v })} />
          <Row label="Créations d'emplois" value={shock.payrolls} min={-200} max={400} step={5} unit=" k" disabled={!shock.prints} onChange={(v) => set({ payrolls: v })} />
          <Row label="Variation du chômage" value={shock.dUnrate} min={-0.5} max={0.8} step={0.1} unit=" pt" digits={1} disabled={!shock.prints} onChange={(v) => set({ dUnrate: v })} />
        </div>
        <p className="mt-3 text-xs text-neutral-400">
          Ces mois sont ajoutés après la dernière publication réelle. Le CPI d'ensemble suit le CPI
          sous-jacent, et la règle de Sahm est approchée à partir du chômage.
        </p>
      </Card>

      <Card title="Limites">
        <ul className="list-disc space-y-1 pl-5 text-xs text-neutral-300">
          <li>
            Le scénario est ajouté comme une séance (ou un mois) de plus : les calculs sur 20
            séances en tiennent compte, ce qui est une approximation.
          </li>
          <li>
            Les réactions des presets sont des ordres de grandeur, pas des prévisions. Un même
            chiffre peut faire réagir le marché dans l'autre sens.
          </li>
          <li>Les indices NFCI et STLFSI4 sont approchés à partir de l'écart de crédit.</li>
        </ul>
      </Card>
    </div>
  );
}
