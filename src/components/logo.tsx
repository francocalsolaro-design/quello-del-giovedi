// Logo originale "Quelli del Giovedì": pallone stilizzato + scritta.

function pentagon(cx: number, cy: number, rad: number, rotDeg: number): [number, number][] {
  return Array.from({ length: 5 }, (_, i) => {
    const a = ((rotDeg + i * 72) * Math.PI) / 180;
    return [cx + rad * Math.cos(a), cy + rad * Math.sin(a)];
  });
}
const fmt = (pts: [number, number][]) => pts.map((p) => p.map((v) => v.toFixed(2)).join(",")).join(" ");

const R = 42;
const PR = R * 0.3;
const CENTER = pentagon(50, 50, PR, -90);
const OUTER = Array.from({ length: 5 }, (_, i) => {
  const a = ((-90 + i * 72) * Math.PI) / 180;
  return pentagon(50 + R * 1.02 * Math.cos(a), 50 + R * 1.02 * Math.sin(a), PR * 0.95, -90 + i * 72 + 180);
});

export function BallMark({ className = "h-10 w-10", color = "var(--color-lime)" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <defs>
        <clipPath id="qdg-ball">
          <circle cx="50" cy="50" r={R} />
        </clipPath>
      </defs>
      <g clipPath="url(#qdg-ball)" fill={color}>
        {OUTER.map((p, i) => (
          <polygon key={i} points={fmt(p)} />
        ))}
        {OUTER.map((p, i) => (
          <line key={`l${i}`} x1={CENTER[i][0]} y1={CENTER[i][1]} x2={p[0][0]} y2={p[0][1]} stroke={color} strokeWidth="3.2" />
        ))}
      </g>
      <polygon points={fmt(CENTER)} fill={color} />
      <circle cx="50" cy="50" r={R} fill="none" stroke={color} strokeWidth="6.5" />
    </svg>
  );
}

export function Logo({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const mark = size === "lg" ? "h-20 w-20" : size === "md" ? "h-10 w-10" : "h-8 w-8";
  const top = size === "lg" ? "text-base" : "text-[10px]";
  const main = size === "lg" ? "text-5xl" : size === "md" ? "text-2xl" : "text-xl";
  return (
    <div className={`flex items-center ${size === "lg" ? "flex-col gap-4 text-center" : "gap-2.5"}`}>
      <BallMark className={mark} />
      <div className="leading-none">
        <div className={`font-display font-bold uppercase tracking-[0.3em] text-muted ${top}`}>Quelli del</div>
        <div className={`font-display font-extrabold uppercase tracking-wide text-fg ${main}`}>Giovedì</div>
      </div>
    </div>
  );
}
