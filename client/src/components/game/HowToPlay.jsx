export default function HowToPlay({
  items = [],
  title = "Як грати",
  className = "",
}) {
  if (!Array.isArray(items) || items.length === 0) return null;

  return (
    <section className={className}>
      <h2 className="text-white/50 text-xs uppercase tracking-widest mb-3 font-medium">
        {title}
      </h2>
      <div className="flex flex-col gap-3">
        {items.map(({ icon, title: itemTitle, text }) => (
          <div key={itemTitle} className="flex gap-3">
            <span className="text-lg leading-tight shrink-0 mt-0.5" aria-hidden>
              {icon}
            </span>
            <div>
              <p className="text-white/75 text-sm font-semibold leading-tight">
                {itemTitle}
              </p>
              <p className="text-white/45 text-xs mt-0.5 leading-relaxed">
                {text}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
