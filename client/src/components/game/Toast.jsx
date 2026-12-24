import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

const FLOATING_VARIANTS = {
  success: "bg-success text-white shadow-success/40",
  danger: "bg-danger text-white shadow-danger/40",
  warning: "bg-warning text-white shadow-warning/40",
  info: "bg-info text-white shadow-info/40",
  neutral: "bg-bar-solid border border-edge text-white",
};

const INLINE_VARIANTS = {
  success: "bg-emerald-500/20 border-emerald-400/40 text-emerald-200",
  danger: "bg-danger/25 border-danger/50 text-red-200",
  warning: "bg-warning/20 border-warning/40 text-amber-200",
  info: "bg-info/20 border-info/40 text-sky-200",
  neutral: "bg-surface-elevated border-edge text-white/80",
};

export default function Toast({
  toastKey,
  message,
  variant = "neutral",
  position = "floating",
  className = "",
}) {
  const prefersReducedMotion = useReducedMotion();

  const isFloating = position === "floating";
  const variantClasses = isFloating
    ? (FLOATING_VARIANTS[variant] ?? FLOATING_VARIANTS.neutral)
    : (INLINE_VARIANTS[variant] ?? INLINE_VARIANTS.neutral);

  const baseClasses = isFloating
    ? "absolute -top-1 left-1/2 -translate-x-1/2 z-20 pointer-events-none font-black text-base px-6 py-2 rounded-pill shadow-xl whitespace-nowrap"
    : "px-3 py-0.5 rounded-pill text-xs font-semibold truncate max-w-[340px] border";

  return (
    <AnimatePresence mode="wait">
      {message && (
        <motion.div
          key={toastKey ?? String(message)}
          role="status"
          aria-live="polite"
          initial={
            prefersReducedMotion
              ? { opacity: 0 }
              : isFloating
                ? { opacity: 0, y: 16, scale: 0.8 }
                : { opacity: 0, y: 4, scale: 0.96 }
          }
          animate={
            prefersReducedMotion
              ? { opacity: 1 }
              : { opacity: 1, y: 0, scale: 1 }
          }
          exit={
            prefersReducedMotion
              ? { opacity: 0 }
              : isFloating
                ? { opacity: 0, y: -16, scale: 0.9 }
                : { opacity: 0, y: -4, scale: 0.96 }
          }
          transition={
            prefersReducedMotion
              ? { duration: 0.08 }
              : isFloating
                ? { type: "spring", stiffness: 400, damping: 22 }
                : { duration: 0.15 }
          }
          className={`${baseClasses} ${variantClasses} ${className}`}
        >
          {message}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
