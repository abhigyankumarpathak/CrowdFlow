export function CheckField({ label, checked, onChange }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm active:opacity-60">
      <input
        type="checkbox"
        className="size-5 shrink-0 accent-blue-700"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}
