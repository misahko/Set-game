export default function PlayerNameInput({ value, onChange }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-sm font-medium text-indigo-200 tracking-wide">
        Твоє ім'я
      </label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Введи ім'я гравця..."
        maxLength={20}
        className="
          w-full px-4 py-3 rounded-xl
          bg-white/10 border border-white/20
          text-white placeholder-white/40
          focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-transparent
          transition-all duration-200
        "
      />
      {!value.trim() && (
        <p className="text-xs text-indigo-300/70">
          Введи ім'я, щоб продовжити
        </p>
      )}
    </div>
  )
}
