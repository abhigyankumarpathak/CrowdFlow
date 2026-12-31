import { Link } from './Link';

/** CrowdFlow's mark: three people moving through, the last one still on the way. */
export function BrandMark({ className = 'size-7' }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--color-accent)" />
      <path d="M5 21c4-6 8-6 11-3s7 3 11-3" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.5" strokeLinecap="round" />
      <g>
        <circle className="brand-dot" cx="9" cy="16.5" r="3" fill="#fff" />
        <circle className="brand-dot" cx="16" cy="17.5" r="3" fill="#fff" />
        <circle className="brand-dot" cx="23" cy="14.5" r="3" fill="#93c5fd" />
      </g>
    </svg>
  );
}

/** The mark and name, linking to the list of plans. */
export function Brand({ compact = false }) {
  return (
    <Link to="/" className="flex shrink-0 items-center gap-2 rounded-lg font-semibold tracking-tight" aria-label="CrowdFlow, all plans">
      <BrandMark />
      {!compact && <span className="text-lg">CrowdFlow</span>}
    </Link>
  );
}
