import { Preferences } from "./Experience";
export default function Footer({ home = false }: { home?: boolean }) {
  return (
    <footer className="nupix-footer" id={home ? "home-settings" : undefined} popover={home ? "auto" : undefined}>
      <a className="nupix-brand" href="#home">
        <img src="/nupix-icon.webp" width="32" height="32" alt="" />
        Nupix
      </a>
      <Preferences />
      <a href="#hub?tab=overview">Change player</a>
      <a href="#steam-setup">Steam match sync</a>
      <small>
        Minimaps by <a href="https://setpos.gg">setpos.gg</a>
      </small>
      <a
        href="#content"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("content")?.focus({ preventScroll: true });
          window.scrollTo({ top: 0, behavior: "instant" });
        }}
      >
        Back to top ↑
      </a>
    </footer>
  );
}
