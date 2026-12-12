export default function CreateRoomSection({ disabled, loading, onCreate }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-white/90">Нова гра</h2>
      <button
        onClick={onCreate}
        disabled={disabled || loading}
        className="
          w-full py-4 px-6 rounded-xl font-bold text-lg tracking-wide
          bg-gradient-to-r from-indigo-500 to-violet-500
          text-white shadow-lg shadow-indigo-500/30
          hover:from-indigo-400 hover:to-violet-400 hover:shadow-indigo-400/40 hover:-translate-y-0.5
          disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0
          active:scale-[0.98] transition-all duration-200
        "
      >
        {loading ? 'Створення…' : 'Створити кімнату'}
      </button>
    </div>
  )
}
