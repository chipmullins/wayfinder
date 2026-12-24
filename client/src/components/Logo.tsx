/** An M made of compass needles, with north picked out in gold. */
export const Logo = () => (
  <span className="logo">
    <svg width="38" height="38" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M14 10 22 36 6 62 5 36Z" fill="#8e2a1e" />
      <path d="M14 10 22 36 6 62Z" fill="#c8553d" />
      <path d="M14 10 32 40 32 62 22 36Z" fill="#8e2a1e" />
      <path d="M50 10 42 36 58 62 59 36Z" fill="#8e2a1e" />
      <path d="M50 10 42 36 58 62Z" fill="#c8553d" />
      <path d="M50 10 32 40 32 62 42 36Z" fill="#8e2a1e" />
      <path d="M32 2 39 20 32 36 25 20Z" fill="#e0a458" />
      <path d="M32 2 39 20 32 36Z" fill="#a8690f" />
    </svg>
    <span>
      Mistlog <small>for Guild Wars 2</small>
    </span>
  </span>
);

/** A compass being painted while its needle looks for north. */
export const Loading = () => (
  <div className="loading" role="status">
    <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true">
      <circle className="loading-track" cx="36" cy="36" r="29" />
      <circle className="loading-paint" cx="36" cy="36" r="29" pathLength="100" />
      <g className="loading-needle">
        <path d="M36 13 43 36H29Z" fill="#e0a458" />
        <path d="M36 13 43 36H36Z" fill="#a8690f" />
        <path d="M36 59 43 36H29Z" fill="#c8553d" />
        <path d="M36 59 43 36H36Z" fill="#8e2a1e" />
      </g>
    </svg>
    <span>Loading</span>
  </div>
);
