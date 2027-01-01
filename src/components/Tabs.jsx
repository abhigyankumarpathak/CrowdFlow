import { useId, useRef } from 'react';

/**
 * A row of tabs that shows one part at a time, so a long screen becomes a few
 * short ones. Arrow keys, Home and End move between tabs, as in any tab list.
 * `tabs` is a list of { id, label, alert }; `alert` marks a tab with a problem.
 */
export function Tabs({ label, tabs, value, onChange, children, className = '', panelClassName = '' }) {
  const id = useId();
  const refs = useRef({});

  function key(event, index) {
    const last = tabs.length - 1;
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const tab = tabs[(next + tabs.length) % tabs.length];
    onChange(tab.id);
    refs.current[tab.id]?.focus();
  }

  return (
    <div className={className}>
      <div role="tablist" aria-label={label} className="tabs flex flex-wrap gap-1 rounded-xl bg-neutral-200 p-1">
        {tabs.map((tab, index) => {
          const on = tab.id === value;
          return (
            <button
              key={tab.id}
              ref={(node) => (refs.current[tab.id] = node)}
              type="button"
              role="tab"
              id={`${id}-${tab.id}-tab`}
              aria-selected={on}
              aria-controls={`${id}-${tab.id}-panel`}
              tabIndex={on ? 0 : -1}
              className={`tab relative flex min-h-10 flex-auto items-center justify-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold whitespace-nowrap ${on ? 'tab-on' : ''}`}
              onClick={() => onChange(tab.id)}
              onKeyDown={(event) => key(event, index)}
            >
              {tab.label}
              {tab.alert && <span className="size-2 rounded-full bg-red-600" aria-label="has a problem" role="img" />}
            </button>
          );
        })}
      </div>
      <div
        role="tabpanel"
        id={`${id}-${value}-panel`}
        aria-labelledby={`${id}-${value}-tab`}
        className={`mt-4 ${panelClassName}`}
      >
        {children}
      </div>
    </div>
  );
}
