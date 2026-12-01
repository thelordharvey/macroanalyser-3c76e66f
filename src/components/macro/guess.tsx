export const month = (d: string | null) =>
  d
    ? new Date(`${d}T00:00:00Z`).toLocaleDateString("fr-FR", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })
    : "—";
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

export const parse = (text: string) =>
  text
    .split(/[;\s]+/)
    .filter(Boolean)
    .map((x) => Number(x.replace(",", ".")))
    .filter((x) => Number.isFinite(x));
