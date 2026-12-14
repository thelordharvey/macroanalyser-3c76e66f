// Dernières vidéos d'une chaîne YouTube via son flux RSS public (titres + identifiants, rien d'autre).
export type YtVideo = { id: string; title: string; ts: number; live: boolean };
export type YtResult = { videos: YtVideo[]; error?: string };

const AP_CHANNEL = "UC52X5wxOL_s5yw0dQk7NtgA";
let cache: { at: number; data: YtResult } | null = null;

export async function loadApVideos(): Promise<YtResult> {
  if (cache && Date.now() - cache.at < 60_000) return cache.data;
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 10000);
  try {
    const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${AP_CHANNEL}`, {
      signal: c.signal,
      headers: { "user-agent": "Mozilla/5.0 (compatible; MacroAnalyser/1.0)" },
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const xml = await r.text();
    const videos: YtVideo[] = [];
    for (const m of xml.matchAll(/<entry>[\s\S]*?<\/entry>/g)) {
      const b = m[0];
      const id = b.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/)?.[1];
      const title = (b.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "")
        .replace(/&amp;/g, "&")
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .trim();
      const ts = Date.parse(b.match(/<published>(.*?)<\/published>/)?.[1] ?? "");
      if (id && title && Number.isFinite(ts)) {
        videos.push({ id, title, ts, live: /\blive\b|\bfomc\b.*press|livestream/i.test(title) });
      }
    }
    const data: YtResult = { videos: videos.slice(0, 8) };
    if (!videos.length) data.error = "flux vide";
    cache = { at: Date.now(), data };
    return data;
  } catch (e) {
    return { videos: [], error: e instanceof Error ? e.message : String(e) };
  } finally {
    clearTimeout(t);
  }
}
