const COLOR_MAP = {
  red: "#ef4444",
  green: "#22c55e",
  purple: "#a855f7",
};

const SQUIGGLE_D =
  "M 12 36 C 11 33 9 33 13 26 C 17 21 25 17 35 23 C 45 28 55 30 65 24 C 75 18 76 8 68 5 C 72 11 67 16 64 20 C 58 23 53 24 43 21 C 33 15 23 13 14 19 C 5 25 3 37 12 36 ZM 12 36 C 11 33 9 33 13 26 C 17 21 25 17 35 23 C 45 28 55 30 65 24 C 75 18 76 8 69 7 C 72 11 67 16 64 20 C 58 23 53 24 43 21 C 33 15 23 13 14 19 C 5 25 3 37 12 36 Z";

// Y-positions for horizontal stripes in the 80×40 viewBox
const STRIPE_YS = [5, 10, 15, 20, 25, 30, 35];

// Pure shape geometry — reused for both the clip and the visible element
function ShapeEl({ shape, ...props }) {
  if (shape === "oval")
    return <ellipse cx="40" cy="20" rx="35" ry="16" {...props} />;
  if (shape === "diamond")
    return <polygon points="40,3 77,20 40,37 3,20" {...props} />;
  return <path d={SQUIGGLE_D} {...props} />;
}

function ShapeSymbol({ shape, color, shading, clipId }) {
  const c = COLOR_MAP[color];

  return (
    <svg viewBox="0 0 80 40" className="w-full">
      <defs>
        {/*
          clipPath lives in SVG coordinate space and scales together with
          the element when CSS transform is applied — unlike <pattern
          patternUnits="userSpaceOnUse"> which stays fixed and causes
          misaligned stripe artifacts on scale-105.
        */}
        <clipPath id={clipId}>
          <ShapeEl shape={shape} />
        </clipPath>
      </defs>

      {/* Solid fill */}
      {shading === "solid" && <ShapeEl shape={shape} fill={c} stroke="none" />}

      {/* Stripes clipped to the shape boundary */}
      {shading === "striped" && (
        <g clipPath={`url(#${clipId})`}>
          {STRIPE_YS.map((y) => (
            <line
              key={y}
              x1="0"
              y1={y}
              x2="80"
              y2={y}
              stroke={c}
              strokeWidth="2"
            />
          ))}
        </g>
      )}

      {/* Outline always on top */}
      <ShapeEl shape={shape} fill="none" stroke={c} strokeWidth="2.5" />
    </svg>
  );
}

export default function Card({
  id,
  shape,
  color,
  shading,
  count,
  isSelected,
  isClickable,
  onClick,
}) {
  return (
    <div
      onClick={isClickable && onClick ? onClick : undefined}
      className={[
        // aspect-[2/3] gives every card the same height (column-width × 3/2)
        // regardless of shape count, so all grid rows stay the same height.
        // h-full is removed — the card determines its own height via aspect-ratio.
        "aspect-[2/3] bg-white rounded-xl p-3 flex flex-col justify-evenly items-center select-none",
        "transition-[box-shadow,outline] duration-150",
        isSelected
          ? "ring-4 ring-green-500 shadow-lg shadow-green-500/30"
          : "ring-0 ring-slate-200 shadow-sm",
        isClickable
          ? "cursor-pointer hover:ring-indigo-400 hover:shadow-lg hover:shadow-indigo-200/30 hover:-translate-y-0.5"
          : "cursor-default",
        isClickable && !isSelected && "hover:ring-2",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {Array.from({ length: count }, (_, i) => (
        <ShapeSymbol
          key={i}
          shape={shape}
          color={color}
          shading={shading}
          clipId={`clip-${id}-${i}`}
        />
      ))}
    </div>
  );
}
