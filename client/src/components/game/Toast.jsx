import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

const VARIANTS = {
  success: "bg-success text-white shadow-success/40",
  danger: "bg-danger text-white shadow-danger/40",
  warning: "bg-warning text-white shadow-warning/40",
  info: "bg-info text-white shadow-info/40",
  neutral: "bg-bar-solid border border-edge text-white",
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
  const variantClasses = VARIANTS[variant] ?? VARIANTS.neutral;

  const baseClasses = isFloating
    ? "absolute -top-1 left-1/2 -translate-x-1/2 z-20 pointer-events-none font-black text-base px-6 py-2 rounded-pill shadow-xl whitespace-nowrap"
    : "font-black text-xs sm:text-sm px-4 py-1 rounded-pill shadow-lg whitespace-nowrap truncate max-w-[340px]";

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
