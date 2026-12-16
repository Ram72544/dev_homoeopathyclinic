export function LandingBackdrop() {
  return (
    <>
      {/* Luminous Ambient Botanical Mesh Backdrop (Light & Dark Mode) */}
      <div
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        aria-hidden="true"
      >
        {/* Top-left botanical teal wash */}
        <div className="ambient-mesh-orb absolute -top-44 -left-40 h-[760px] w-[760px] bg-[radial-gradient(closest-side,rgba(15,118,110,0.09)_0%,rgba(15,118,110,0.03)_48%,transparent_100%)] dark:bg-[radial-gradient(closest-side,rgba(13,148,136,0.14)_0%,rgba(15,118,110,0.04)_52%,transparent_100%)]" />

        {/* Upper-right warm champagne gold aura */}
        <div className="ambient-mesh-orb-delayed absolute top-[8%] -right-40 h-[820px] w-[820px] bg-[radial-gradient(closest-side,rgba(212,175,55,0.09)_0%,rgba(250,248,245,0.35)_45%,transparent_100%)] dark:bg-[radial-gradient(closest-side,rgba(229,197,131,0.08)_0%,rgba(13,148,136,0.03)_50%,transparent_100%)]" />

        {/* Mid-page pearlescent & teal refraction glow */}
        <div className="ambient-mesh-orb absolute top-[42%] left-[12%] h-[880px] w-[880px] bg-[radial-gradient(closest-side,rgba(255,255,255,0.45)_0%,rgba(15,118,110,0.05)_48%,transparent_100%)] dark:bg-[radial-gradient(closest-side,rgba(20,184,166,0.07)_0%,rgba(229,197,131,0.025)_50%,transparent_100%)]" />

        {/* Lower consultation section champagne warmth */}
        <div className="ambient-mesh-orb-delayed absolute -bottom-44 right-[8%] h-[780px] w-[780px] bg-[radial-gradient(closest-side,rgba(212,175,55,0.09)_0%,rgba(15,118,110,0.04)_48%,transparent_100%)] dark:bg-[radial-gradient(closest-side,rgba(229,197,131,0.07)_0%,rgba(13,148,136,0.03)_50%,transparent_100%)]" />
      </div>

      {/* CSP-Safe Inline SVG Mineral-Paper / Linen Grain Overlay */}
      <svg
        className="botanical-grain-overlay"
        aria-hidden="true"
        width="100%"
        height="100%"
        xmlns="http://www.w3.org/2000/svg"
      >
        <filter id="vitalis-mineral-grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.82"
            numOctaves="3"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect
          width="100%"
          height="100%"
          filter="url(#vitalis-mineral-grain)"
        />
      </svg>
    </>
  );
}
