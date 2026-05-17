const COLOR_MAP = {
  red: '#ef4444',
  green: '#22c55e',
  purple: '#a855f7',
}

// Each shape is drawn in a normalized 80×40 viewBox so scaling is trivial.
function ShapeSymbol({ shape, color, shading, patternId }) {
  const c = COLOR_MAP[color]
  const fill =
    shading === 'solid'   ? c :
    shading === 'striped' ? `url(#${patternId})` :
    'none'

  const element = {
    oval: (
      <ellipse cx="40" cy="20" rx="35" ry="16"
        fill={fill} stroke={c} strokeWidth="2.5" />
    ),
    diamond: (
      <polygon points="40,3 77,20 40,37 3,20"
        fill={fill} stroke={c} strokeWidth="2.5" />
    ),
    // S-shaped closed path that approximates the original Set card squiggle
    squiggle: (
      <path
        d="M 12,36 C 1,36 1,26 8,20 C 15,14 25,16 35,22 C 45,28 55,30 65,24
           C 75,18 76,8 68,5 C 76,6 79,17 71,23 C 63,29 53,27 43,21
           C 33,15 23,13 14,19 C 5,25 3,37 12,36 Z"
        fill={fill} stroke={c} strokeWidth="2.5"
      />
    ),
  }[shape]

  return (
    <svg viewBox="0 0 80 40" className="w-full">
      {shading === 'striped' && (
        <defs>
          {/* Horizontal stripes clipped naturally by the shape's fill boundary */}
          <pattern id={patternId} patternUnits="userSpaceOnUse" width="6" height="6">
            <line x1="0" y1="3" x2="6" y2="3" stroke={c} strokeWidth="1.5" />
          </pattern>
        </defs>
      )}
      {element}
    </svg>
  )
}

/**
 * Props:
 *  id          – unique card identifier (used for stable SVG pattern IDs)
 *  shape       – 'oval' | 'diamond' | 'squiggle'
 *  color       – 'red' | 'green' | 'purple'
 *  shading     – 'solid' | 'striped' | 'empty'
 *  count       – 1 | 2 | 3
 *  isSelected  – shows green ring + slight scale
 *  isClickable – enables pointer cursor and hover ring; false for spectators
 *  onClick     – called when a clickable card is clicked
 */
export default function Card({ id, shape, color, shading, count, isSelected, isClickable, onClick }) {
  return (
    <div
      onClick={isClickable && onClick ? onClick : undefined}
      className={[
        // h-full stretches the card to fill the grid cell height (align-items:stretch default)
        // justify-evenly distributes 1-3 shapes evenly so all cards look the same height
        'h-full bg-white rounded-xl p-3 flex flex-col justify-evenly items-center select-none',
        'transition-all duration-150',
        isSelected
          ? 'ring-4 ring-green-500 scale-105 shadow-lg shadow-green-500/30'
          : 'ring-1 ring-slate-200 shadow-sm',
        isClickable
          ? 'cursor-pointer hover:ring-2 hover:ring-indigo-400 hover:shadow-md'
          : 'cursor-default',
      ].join(' ')}
    >
      {Array.from({ length: count }, (_, i) => (
        <ShapeSymbol
          key={i}
          shape={shape}
          color={color}
          shading={shading}
          patternId={`stripe-${id}-${i}`}
        />
      ))}
    </div>
  )
}
