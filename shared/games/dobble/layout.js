export const CENTER_CARD_DIAMETER_360 = 288
export const MIN_HIT_ZONE_PX = 44

// 2 large, 3 medium, 3 small symbol bounding-disk radii (normalized to card radius R = 1.0).
// Ratio max / min = 0.314 / 0.157 = 2.00 exact.
export const SYMBOL_RADII = Object.freeze([
  0.314,
  0.278,
  0.228,
  0.212,
  0.196,
  0.163,
  0.16,
  0.157,
])

// 45 px safety floor on a 288 px central card (guarantees >= 44x44 px even with subpixel rounding).
const MIN_HIT_RATIO = 45 / CENTER_CARD_DIAMETER_360

function mulberry32(seed) {
  let a = seed >>> 0
  return function next() {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function mixCardSeed(layoutSeed, cardId) {
  const s = (Number(layoutSeed) >>> 0) || 1
  const c = (Number(cardId) >>> 0) + 1
  return (
    Math.imul(s ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(c, 0xc2b2ae35)
  ) >>> 0
}

function shuffleWithRng(items, rng) {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function isLayoutValid(points) {
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    if (Math.hypot(a.x, a.y) + a.r > 0.98) return false

    for (let j = i + 1; j < points.length; j++) {
      const b = points[j]
      const dx = b.x - a.x
      const dy = b.y - a.y

      if (Math.hypot(dx, dy) < a.r + b.r + 0.012) return false

      const minBox = a.hitHalf + b.hitHalf + 0.004
      if (Math.abs(dx) < minBox && Math.abs(dy) < minBox) return false
    }
  }
  return true
}

/**
 * Pure deterministic layout function of (layoutSeed, card).
 * Places all 8 symbols inside the unit circle with varied sizes (max/min = 2.0),
 * random rotations, no visual overlap, and non-overlapping >= 44x44 px hit zones
 * at CENTER_CARD_DIAMETER_360 (288 px on a 360 px screen).
 */
export function computeCardLayout(layoutSeed, card) {
  if (!card || !Array.isArray(card.symbols) || card.symbols.length === 0) {
    return []
  }

  const baseSeed = mixCardSeed(layoutSeed, card.id)

  // Permute card symbols before assigning size tiers so size never depends on symbolId
  const orderRng = mulberry32((baseSeed ^ 0xa5a5a5a5) >>> 0)
  const orderedSymbols = shuffleWithRng(card.symbols, orderRng)
  const rotations = orderedSymbols.map(() => orderRng() * 360)

  const radii = orderedSymbols.map(
    (_, idx) => SYMBOL_RADII[idx] ?? SYMBOL_RADII[SYMBOL_RADII.length - 1],
  )

  let solvedPoints = null

  for (let attempt = 0; attempt < 40; attempt++) {
    const rng = mulberry32((baseSeed + Math.imul(attempt, 0x27d4eb2d)) >>> 0)

    const points = radii.map((r) => {
      const iconSizeRatio = r * Math.SQRT1_2
      const hitSizeRatio = Math.max(MIN_HIT_RATIO, iconSizeRatio)
      const maxDist = Math.max(0.05, 0.96 - r)
      const angle = rng() * Math.PI * 2
      const dist = Math.sqrt(rng()) * maxDist * 0.85

      return {
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist,
        r,
        iconSizeRatio,
        hitSizeRatio,
        // In card-radius (R=1) units, half-width of a box with width hitSizeRatio * D is hitSizeRatio
        hitHalf: hitSizeRatio,
      }
    })

    for (let iter = 0; iter < 150; iter++) {
      let moved = false

      for (let i = 0; i < points.length; i++) {
        for (let j = i + 1; j < points.length; j++) {
          const a = points[i]
          const b = points[j]
          let dx = b.x - a.x
          let dy = b.y - a.y
          let d = Math.hypot(dx, dy)

          // 1. Separate visual bounding disks
          const minDisk = a.r + b.r + 0.025
          if (d < minDisk) {
            if (d < 1e-6) {
              dx = 1
              dy = 0
              d = 1
            }
            const push = (minDisk - d) * 0.55
            const ux = dx / d
            const uy = dy / d
            a.x -= ux * push
            a.y -= uy * push
            b.x += ux * push
            b.y += uy * push
            moved = true
          }

          // 2. Separate axis-aligned hit boxes (guarantees non-overlapping >= 44x44 px targets)
          const minBox = a.hitHalf + b.hitHalf + 0.015
          const ox = minBox - Math.abs(b.x - a.x)
          const oy = minBox - Math.abs(b.y - a.y)
          if (ox > 0 && oy > 0) {
            if (ox < oy) {
              const sign = b.x >= a.x ? 1 : -1
              a.x -= sign * ox * 0.55
              b.x += sign * ox * 0.55
            } else {
              const sign = b.y >= a.y ? 1 : -1
              a.y -= sign * oy * 0.55
              b.y += sign * oy * 0.55
            }
            moved = true
          }
        }
      }

      // 3. Keep every disk strictly inside the circular card border
      for (const p of points) {
        const maxD = 0.965 - p.r
        const d = Math.hypot(p.x, p.y)
        if (d > maxD && d > 0) {
          p.x = (p.x / d) * maxD
          p.y = (p.y / d) * maxD
          moved = true
        }
      }

      if (!moved) break
    }

    if (isLayoutValid(points)) {
      solvedPoints = points
      break
    }
  }

  if (!solvedPoints) {
    throw new Error(
      `Failed to compute non-overlapping Dobble layout for seed=${layoutSeed}, cardId=${card.id}`,
    )
  }

  return solvedPoints.map((p, idx) => ({
    symbolId: orderedSymbols[idx],
    x: p.x,
    y: p.y,
    r: p.r,
    iconSizeRatio: p.iconSizeRatio,
    hitSizeRatio: p.hitSizeRatio,
    rotationDeg: rotations[idx],
  }))
}
