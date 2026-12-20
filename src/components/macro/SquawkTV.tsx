import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { fetchApVideos } from "@/lib/macro.functions";
import type { YtVideo } from "@/lib/macro/videos.server";

// Squawk télé : flux d'information en direct publiés par les chaînes elles-mêmes sur YouTube.
// Rien n'est copié ni enregistré : on affiche leur lecteur officiel.
type Ch = { id: string; name: string; yt: string; note?: string };
const CHANNELS: Ch[] = [
  { id: "bloomberg", name: "Bloomberg TV", yt: "UCIALMKvObZNtJ6AmdCLP7Lg", note: "marchés / finance" },
  { id: "ap", name: "AP News", yt: "UC52X5wxOL_s5yw0dQk7NtgA", note: "Associated Press : conférences de presse de la Fed (FOMC) et direct d'actualité" },
  { id: "cnbc", name: "CNBC", yt: "UCrp_UI8XtuYfpiqluWLD1Lw", note: "marchés US" },
  { id: "yahoo", name: "Yahoo Finance", yt: "UCEAZeUIeJs0IjQiqTCdVSIg", note: "marchés US" },
  { id: "bbc", name: "BBC News", yt: "UC16niRr50-MSBwiO3YDb3RA", note: "selon le pays" },
  { id: "sky", name: "Sky News", yt: "UCoMdktPbSTixAyNGwb-UYkQ" },
  { id: "aje", name: "Al Jazeera EN", yt: "UCNye-wNBqNL5ZzHSJj3l8Bg" },
  { id: "f24en", name: "France 24 EN", yt: "UCQfwfsi5VrQ8yKZ-UWmAEFg" },
  { id: "f24fr", name: "France 24 FR", yt: "UCCCPCZNChQdGa9EkATeye4g" },
  { id: "dw", name: "DW News", yt: "UCknLrEdhRCp1aegoMqRaCZg" },
];

function videoId(input: string): string | null {
  const t = input.trim();
  if (/^[\w-]{11}$/.test(t)) return t;
  const m = t.match(/(?:v=|youtu\.be\/|\/live\/|\/embed\/)([\w-]{11})/);
  return m ? m[1] : null;
}

export function SquawkTV({
  open,
  onClose,
  stopKey = 0,
  onPlayingChange,
}: {
  open: boolean;
  onClose: () => void;
  stopKey?: number;
  onPlayingChange?: (playing: boolean) => void;
}) {
  const [src, setSrc] = useState<string | null>(null); // embed URL (monté seulement après un clic : le son est alors autorisé)
  const [current, setCurrent] = useState<Ch | null>(null);
  const [custom, setCustom] = useState("");
  const [bad, setBad] = useState(false);
  const [min, setMin] = useState(false);

  const getAp = useServerFn(fetchApVideos);
  const [apList, setApList] = useState<YtVideo[] | null>(null);
  const [apErr, setApErr] = useState<string | null>(null);
  const playVideo = (c: Ch, v: string) => {
    setCurrent(c);
    setBad(false);
    setSrc(`https://www.youtube-nocookie.com/embed/${v}?autoplay=1&rel=0`);
  };
  const playAp = async (c: Ch) => {
    setCurrent(c);
    setApErr(null);
    try {
      const r = (await getAp()) as { videos: YtVideo[]; error?: string };
      if (!r.videos.length) throw new Error(r.error ?? "aucune vidéo");
      setApList(r.videos);
      // direct annoncé en priorité, sinon la vidéo la plus récente
      playVideo(c, (r.videos.find((v) => v.live) ?? r.videos[0]).id);
    } catch (e) {
      setApList(null);
      setApErr(e instanceof Error ? e.message : String(e));
    }
  };
  const play = (c: Ch) => {
    if (c.id === "ap") {
      void playAp(c);
      return;
    }
    setApList(null);
    setApErr(null);
    setCurrent(c);
    setBad(false);
    setSrc(`https://www.youtube-nocookie.com/embed/live_stream?channel=${c.yt}&autoplay=1&rel=0`);
  };
  const playCustom = () => {
    const v = videoId(custom);
    if (!v) {
      setBad(true);
      return;
    }
    setBad(false);
    setCurrent({ id: "custom", name: "Lien perso", yt: "" });
    setSrc(`https://www.youtube-nocookie.com/embed/${v}?autoplay=1&rel=0`);
  };

  // Éteindre : on retire l'iframe (le son s'arrête vraiment) et on masque le lecteur.
  const stop = () => {
    setSrc(null);
    setCurrent(null);
    setApList(null);
    setApErr(null);
    setBad(false);
    onClose();
  };
  useEffect(() => {
    onPlayingChange?.(!!src);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);
  useEffect(() => {
    if (stopKey > 0) stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopKey]);

  // À l'ouverture (clic de l'utilisateur), Bloomberg TV démarre tout de suite.
  useEffect(() => {
    if (open && !src) play(CHANNELS[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Le lecteur reste monté (juste masqué) pour que le son continue quand on change d'onglet.
  return (
    <div
      className="fixed bottom-3 right-3 z-50 w-[min(92vw,22rem)] overflow-hidden rounded-2xl border border-primary/40 bg-[#06140f] shadow-2xl"
      style={{ display: open || src ? undefined : "none", visibility: open ? "visible" : "hidden", height: open ? undefined : 0, border: open ? undefined : 0 }}
      aria-hidden={!open}
    >
      <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
        <span className="rounded bg-rose-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white">LIVE</span>
        <span className="truncate text-xs font-bold text-white">{current ? current.name : "Squawk TV"}</span>
        <button onClick={() => setMin(!min)} className="ml-auto text-xs text-neutral-300 hover:text-white" aria-label={min ? "Agrandir" : "Réduire"}>
          {min ? "▲" : "▼"}
        </button>
        {src ? (
          <button
            onClick={stop}
            className="rounded bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white hover:bg-rose-500"
            aria-label="Éteindre le Squawk TV"
          >
            ■ ÉTEINDRE
          </button>
        ) : null}
        <button onClick={onClose} className="text-xs text-neutral-300 hover:text-white" aria-label="Masquer le lecteur (le son continue)">
          ✕
        </button>
      </div>
      {src ? (
        <div className={min ? "h-px overflow-hidden" : ""}>
          <iframe
            key={src}
            src={src}
            title={current?.name ?? "Squawk TV"}
            className="aspect-video w-full"
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      ) : null}
      <div className={min ? "hidden" : "space-y-2 p-3"}>
        <div className="flex flex-wrap gap-1.5">
          {CHANNELS.map((c) => (
            <button
              key={c.id}
              onClick={() => play(c)}
              title={c.note}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold ${current?.id === c.id ? "bg-primary text-primary-foreground" : "border border-white/15 text-neutral-200 hover:bg-white/10"}`}
            >
              {c.name}
            </button>
          ))}
        </div>
        {current?.id === "ap" ? (
          <div className="space-y-1">
            {apErr ? (
              <p className="text-[11px] text-rose-300">
                Flux AP indisponible ({apErr}).{" "}
                <a className="text-primary underline" href="https://www.youtube.com/@AssociatedPress/streams" target="_blank" rel="noreferrer noopener">
                  Ouvrir les directs AP
                </a>{" "}
                puis collez le lien ci-dessous.
              </p>
            ) : null}
            {apList?.map((v) => (
              <button
                key={v.id}
                onClick={() => playVideo(current, v.id)}
                className="block w-full truncate rounded-md border border-white/10 px-2 py-1 text-left text-[11px] text-neutral-200 hover:bg-white/10"
                title={v.title}
              >
                {v.live ? "● " : ""}
                {v.title}
              </button>
            ))}
            <p className="text-[11px] text-neutral-500">
              Dernières vidéos de l'AP (direct FOMC en tête s'il est annoncé).
            </p>
          </div>
        ) : current && current.yt ? (
          <p className="text-[11px] leading-relaxed text-neutral-400">
            Pas d'image ou « indisponible » ? La chaîne n'est peut-être pas en direct, ou bloquée dans votre pays.{" "}
            <a
              className="text-primary underline"
              href={`https://www.youtube.com/channel/${current.yt}/live`}
              target="_blank"
              rel="noreferrer noopener"
            >
              Ouvrir sur YouTube
            </a>
            {current.id === "ap" ? (
              <> Pendant un FOMC, si le direct n'est pas sur la chaîne, collez le lien de la conférence de presse dans le champ ci-dessous.</>
            ) : null}
            {current.id === "bloomberg" ? (
              <>
                {" "}·{" "}
                <a className="text-primary underline" href="https://www.bloomberg.com/live" target="_blank" rel="noreferrer noopener">
                  bloomberg.com/live
                </a>
              </>
            ) : null}
          </p>
        ) : !current ? (
          <p className="text-[11px] text-neutral-400">Choisissez une chaîne : le direct démarre avec le son.</p>
        ) : null}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            playCustom();
          }}
          className="flex gap-1.5"
        >
          <input
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            placeholder="Coller un lien YouTube live"
            aria-label="Lien YouTube"
            className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-2 py-1 text-xs text-white placeholder:text-neutral-500"
          />
          <button className="rounded-lg border border-white/15 px-2 py-1 text-xs font-bold text-neutral-200 hover:bg-white/10">OK</button>
        </form>
        {bad ? <p className="text-[11px] text-rose-300">Lien non reconnu.</p> : null}
      </div>
    </div>
  );
}
