import "./Hero.css";

export default function Hero() {
  return (
    <section id="home" className="hero">
      <div className="hero__content">
        <p className="hero__label">
          <span /> Counter-Strike 2 · Norway
        </p>
        <h1>
          See how the round <em>really</em> went.
        </h1>
        <p>Match stats, round-by-round replays, and the occasional reminder that we should’ve traded that.</p>
        <a className="nupix-action" href="#match-list">
          Browse matches <span aria-hidden="true">↓</span>
        </a>
      </div>
      <div className="hero__art" aria-hidden="true">
        <img src="/replay-maps/mirage.png" alt="" />
        <i className="hero__dot hero__dot--ct" />
        <i className="hero__dot hero__dot--t" />
        <span className="hero__map">de_mirage</span>
      </div>
    </section>
  );
}
