import { createFileRoute } from "@tanstack/react-router";
import headerAsset from "@/assets/harvey-header.jpg.asset.json";

export const Route = createFileRoute("/")({
  component: Index,
});

const links = [
  {
    label: "Instagram",
    handle: "@thelordharvey",
    href: "https://www.instagram.com/thelordharvey?igsh=MXd3d2cwdGMwbHE5aQ%3D%3D&utm_source=qr",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" />
      </svg>
    ),
  },
  {
    label: "TikTok",
    handle: "@thelordharvey",
    href: "https://www.tiktok.com/@thelordharvey?_r=1&_t=ZS-97wuPuNbHPw",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
        <path d="M16.5 3c.3 2.2 1.6 3.6 3.7 3.9v2.4c-1.4.1-2.6-.3-3.7-1v6.6a5.6 5.6 0 1 1-5.6-5.6c.3 0 .6 0 .9.1v2.5a3.2 3.2 0 1 0 2.3 3V3h2.4z" />
      </svg>
    ),
  },
  {
    label: "Snapchat",
    handle: "lord_harvey08",
    href: "https://www.snapchat.com/add/lord_harvey08?share_id=5uKbVtgXSt2ujqNCYpjIJw&locale=en_US",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
        <path d="M12 2c3.3 0 5.3 2.5 5.3 5.6 0 1.1-.1 2.4-.2 3 .3.2.9.3 1.5 0 .8-.4 1.5.7.6 1.2-.6.3-1.4.6-1.9.7-.3.1-.3.4-.2.7.2.8 2 3.1 4 3.4.5 0 .6.6.2.9-.7.5-2 .8-2.9.9-.3 0-.4.3-.4.6-.1.4-.2.8-.9.7-.9-.2-1.9-.2-3 .1-.9.2-1.7 1.5-3.2 1.5-1.5 0-2.2-1.3-3.2-1.5-1.1-.2-2.1-.2-3-.1-.7.1-.8-.3-.9-.7 0-.3-.1-.5-.4-.6-.9-.1-2.2-.4-2.9-.9-.4-.3-.3-.9.2-.9 2-.3 3.8-2.6 4-3.4.1-.3.1-.6-.2-.7-.5-.1-1.3-.4-1.9-.7-.9-.5-.2-1.6.6-1.2.6.3 1.2.2 1.5 0-.1-.6-.2-1.9-.2-3C6.7 4.5 8.7 2 12 2z"/>
      </svg>
    ),
  },
];

function Index() {
  return (
    <main
      className="relative min-h-screen overflow-hidden bg-background text-foreground"
      style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          background:
            "radial-gradient(600px circle at 20% 0%, oklch(0.35 0.18 265 / 0.6), transparent 60%), radial-gradient(500px circle at 80% 100%, oklch(0.4 0.2 300 / 0.4), transparent 60%)",
        }}
      />

      <div className="relative mx-auto flex min-h-screen w-full max-w-md flex-col items-center px-6 py-14">
        <div className="relative mb-6 w-full overflow-hidden rounded-3xl border border-white/10 shadow-2xl">
          <img
            src={headerAsset.url}
            alt="thelordharvey"
            className="h-56 w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-background via-background/30 to-transparent" />
        </div>

        <div className="-mt-16 mb-4 h-24 w-24 rounded-full p-[2px]" style={{ background: "linear-gradient(135deg, oklch(0.7 0.22 265), oklch(0.65 0.25 320))" }}>
          <div className="h-full w-full overflow-hidden rounded-full border-4 border-background">
            <img src={headerAsset.url} alt="" className="h-full w-full object-cover" />
          </div>
        </div>

        <h1 className="text-lg font-bold uppercase tracking-[0.35em]">thelordharvey</h1>
        <p className="mt-3 text-center text-xs uppercase tracking-[0.2em] text-muted-foreground">
          Follow the movement · link in bio
        </p>

        <div className="mt-10 flex w-full flex-col gap-3">
          {links.map((l) => (
            <a
              key={l.label}
              href={l.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-5 py-4 backdrop-blur transition hover:-translate-y-0.5 hover:border-primary/60 hover:bg-white/10"
            >
              <span className="flex items-center gap-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary transition group-hover:bg-primary group-hover:text-primary-foreground">
                  {l.icon}
                </span>
                <span className="flex flex-col text-left">
                  <span className="text-xs uppercase tracking-[0.25em] text-muted-foreground">{l.label}</span>
                  <span className="text-sm font-medium">{l.handle}</span>
                </span>
              </span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-foreground">
                <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </a>
          ))}
        </div>

        <footer className="mt-auto pt-12 text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
          © {new Date().getFullYear()} thelordharvey
        </footer>
      </div>
    </main>
  );
}
