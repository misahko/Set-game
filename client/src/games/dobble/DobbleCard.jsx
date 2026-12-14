import { useMemo } from "react";
import {
  computeCardLayout,
  getSymbolName,
  getSymbolUrl,
} from "@shared/games/dobble/index.js";

export default function DobbleCard({
  card,
  layoutSeed,
  interactive = false,
  disabled = false,
  flashState = null,
  onSymbolClick,
  sizeClassName,
  testId,
}) {
  const items = useMemo(
    () => (card ? computeCardLayout(layoutSeed, card) : []),
    [layoutSeed, card],
  );

  const ringClass =
    flashState === "wrong"
      ? "ring-4 ring-red-400 shadow-red-500/30"
      : flashState === "claimed"
        ? "ring-4 ring-emerald-400 shadow-emerald-400/30"
        : interactive
          ? "ring-4 ring-amber-200/90"
          : "ring-4 ring-amber-200/80";

  return (
    <div
      data-testid={testId}
      data-card-id={card?.id ?? ""}
      className={`relative rounded-full bg-amber-50 shadow-2xl select-none shrink-0 transition-all duration-150 ${ringClass} ${sizeClassName}`}
    >
      {items.map((item) => {
        const left = `${(1 + item.x) * 50}%`;
        const top = `${(1 + item.y) * 50}%`;
        const url = getSymbolUrl(item.symbolId);
        const name = getSymbolName(item.symbolId) ?? `symbol-${item.symbolId}`;

        if (interactive) {
          const btnPct = `${item.hitSizeRatio * 100}%`;
          const imgPct = `${(item.iconSizeRatio / item.hitSizeRatio) * 100}%`;

          return (
            <button
              key={item.symbolId}
              type="button"
              disabled={disabled}
              data-symbol-id={item.symbolId}
              aria-label={name}
              onClick={() => onSymbolClick?.(item.symbolId)}
              style={{
                left,
                top,
                width: btnPct,
                height: btnPct,
                transform: "translate(-50%, -50%)",
              }}
              className="absolute rounded-full flex items-center justify-center transition-transform active:scale-90 hover:bg-indigo-500/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed cursor-pointer"
            >
              <img
                src={url}
                alt=""
                draggable={false}
                className="pointer-events-none select-none object-contain"
                style={{
                  width: imgPct,
                  height: imgPct,
                  transform: `rotate(${item.rotationDeg}deg)`,
                }}
              />
            </button>
          );
        }

        const iconPct = `${item.iconSizeRatio * 100}%`;

        return (
          <div
            key={item.symbolId}
            data-symbol-id={item.symbolId}
            style={{
              left,
              top,
              width: iconPct,
              height: iconPct,
              transform: "translate(-50%, -50%)",
            }}
            className="absolute pointer-events-none flex items-center justify-center"
          >
            <img
              src={url}
              alt=""
              draggable={false}
              className="w-full h-full select-none object-contain"
              style={{
                transform: `rotate(${item.rotationDeg}deg)`,
              }}
            />
          </div>
        );
      })}
    </div>
  );
}
