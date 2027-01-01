const VIEWS = [
  {
    key: '2d',
    label: 'Top view',
    icon: (
      <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <rect x="3" y="3" width="14" height="14" rx="2" />
        <path d="M10 3v14M3 10h14" />
      </svg>
    ),
  },
  {
    key: '3d',
    label: '3D view',
    icon: (
      <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M10 2.5 17 6.5v7L10 17.5 3 13.5v-7z" strokeLinejoin="round" />
        <path d="M3 6.5 10 10.5l7-4M10 10.5v7" strokeLinejoin="round" />
      </svg>
    ),
  },
];

/** A large two-way switch between the floor plan seen from above and the 3D view. */
export function ViewSwitch({ view, onChange }) {
  const index = VIEWS.findIndex((v) => v.key === view);
  return (
    <div role="group" aria-label="View" className="view-switch relative grid grid-cols-2 rounded-xl bg-neutral-200 p-1">
      <span
        aria-hidden="true"
        className="view-switch-thumb absolute inset-y-1 left-1 rounded-lg bg-white shadow-sm"
        style={{ width: 'calc(50% - 0.25rem)', transform: `translateX(${index * 100}%)` }}
      />
      {VIEWS.map(({ key, label, icon }) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === view}
          className={`view-switch-option relative z-10 flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 text-base sm:px-4 font-semibold ${
            key === view ? 'text-neutral-900' : 'text-neutral-600'
          }`}
          onClick={() => onChange(key)}
        >
          {icon}
          {label}
        </button>
      ))}
    </div>
  );
}
