// a small football drawn in svg, so it stays sharp and costs nothing to load
export function Ball() {
  return (
    <svg viewBox="0 0 64 64" className="ball" aria-hidden="true">
      <defs>
        <radialGradient id="ballShade" cx="38%" cy="32%" r="70%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.7" stopColor="#f1f0ea" />
          <stop offset="1" stopColor="#cfccc3" />
        </radialGradient>
        <clipPath id="ballClip"><circle cx="32" cy="32" r="30" /></clipPath>
      </defs>
      <circle cx="32" cy="32" r="30" fill="url(#ballShade)" />
      <g clipPath="url(#ballClip)" fill="#111110">
        <polygon points="32,22 41.5,29 37.9,40.1 26.1,40.1 22.5,29" />
        <polygon points="32,-2 40,4 32,10 24,4" />
        <polygon points="62,22 66,32 58,38 52,28" />
        <polygon points="2,22 12,28 6,38 -2,32" />
        <polygon points="14,58 20,50 30,56 24,66" />
        <polygon points="50,58 40,56 44,48 52,50" />
      </g>
      <g stroke="#111110" strokeWidth="1.4" fill="none" clipPath="url(#ballClip)" opacity="0.55">
        <path d="M32 22 V10 M41.5 29 L52 28 M37.9 40.1 L44 48 M26.1 40.1 L20 50 M22.5 29 L12 28" />
      </g>
      <circle cx="32" cy="32" r="30" fill="none" stroke="rgba(17,17,16,0.18)" />
    </svg>
  );
}
