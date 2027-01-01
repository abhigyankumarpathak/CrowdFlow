import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { drawThumb } from '../canvas/draw';
import { CATALOG, PLACE_KINDS } from '../sim/places';
import { placesIn } from '../lib/pieces';
import { GROUND_ITEMS, PALETTE, PLACE_ITEMS, SCENERY_ITEMS } from './objects';

/** Every piece that can be added, in sections that are quick to scan. */
const SECTIONS = [
  ...CATALOG.map((group) => ({
    title: `Places · ${group.group}`,
    items: group.items.map((item) => {
      const piece = PLACE_ITEMS.find((p) => p.category === item.category);
      return { ...piece, hint: PLACE_KINDS[item.kind].label };
    }),
  })),
  {
    title: 'Doors and walls',
    items: PALETTE.filter((p) => ['entrance', 'exit', 'wall'].includes(p.type)).map((p) => ({
      ...p,
      hint: p.type === 'wall' ? 'Blocks the way' : 'People walk through it',
    })),
  },
  {
    title: 'Furniture',
    items: PALETTE.filter((p) => ['table', 'booth'].includes(p.type)).map((p) => ({ ...p, hint: 'Blocks the way. Nobody visits it' })),
  },
  {
    title: 'Floors and paths',
    items: GROUND_ITEMS.map((p) => ({
      ...p,
      hint: p.type === 'floor' ? 'A look only, unless you make it slow or closed' : p.oneWay ? 'People walk one way along it' : 'People prefer to walk on it',
    })),
  },
  {
    title: 'Scenery',
    items: SCENERY_ITEMS.map((p) => ({ ...p, hint: p.blocks ? 'Blocks the way' : 'People walk under it' })),
  },
];
const ALL = SECTIONS.flatMap((s) => s.items);

/**
 * The catalog: every place, door, wall, piece of furniture and scenery, with a
 * picture of each, search, favorites and recently used items. It grows from
 * its button as a popover. Choosing an item hands it back to be placed.
 */
export function Catalog({ placesFull, placesLeft = 12, prefs, onFavorite, onChoose, outdoor = false, pieces = [], onRemovePiece }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const box = useRef(null);
  const button = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!open) return undefined;
    const away = (event) => {
      if (!box.current?.contains(event.target)) setOpen(false);
    };
    const key = (event) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  const sections = useMemo(() => {
    const saved = {
      title: 'Saved pieces',
      items: pieces.map((piece) => {
        const places = placesIn(piece);
        return {
          key: `piece-${piece.id}`,
          type: 'piece',
          piece,
          label: piece.name,
          w: piece.w,
          h: piece.h,
          places,
          hint: `${piece.objects.length} ${piece.objects.length === 1 ? 'object' : 'objects'}${places ? `, ${places} ${places === 1 ? 'place' : 'places'}` : ''}`,
        };
      }),
    };
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches = (item, title) => {
      const text = `${item.label} ${item.hint} ${item.about ?? ''} ${title}`.toLowerCase();
      return words.every((w) => text.includes(w));
    };
    if (words.length) {
      const found = [saved, ...SECTIONS].flatMap((s) => s.items.filter((item) => matches(item, s.title)));
      return [{ title: found.length ? `${found.length} found` : 'Nothing found', items: found }];
    }
    const pick = (keys) => keys.map((k) => ALL.find((i) => i.key === k)).filter(Boolean);
    return [
      { title: 'Favorites', items: pick(prefs.favorites) },
      { title: 'Recently used', items: pick(prefs.recent) },
      saved,
      ...SECTIONS,
    ].filter((s) => s.items.length);
  }, [query, prefs, pieces]);

  function choose(item) {
    setOpen(false);
    setQuery('');
    onChoose(item);
  }

  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        className="btn btn-primary"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden="true">+</span> Add to the venue
      </button>
      {open && (
        <div
          id={id}
          role="dialog"
          aria-label="Catalog"
          className="popover absolute top-full left-0 z-30 mt-2 flex max-h-[min(36rem,75vh)] w-[min(46rem,calc(100vw-2.5rem))] flex-col rounded-xl border border-neutral-200 bg-white shadow-xl"
        >
          <div className="border-b border-neutral-200 p-3">
            <label className="sr-only" htmlFor={`${id}-search`}>
              Search the catalog
            </label>
            <input
              id={`${id}-search`}
              type="search"
              className="field w-full"
              placeholder="Search, such as tree, food or wall"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && sections[0]?.items.length === 1) choose(sections[0].items[0]);
              }}
            />
            {placesFull && <p className="mt-2 text-sm text-neutral-600">A plan can have up to 12 places, so places can’t be added.</p>}
          </div>
          <div className="overflow-y-auto p-3">
            {sections.map((section) => (
              <section key={section.title} className="mb-3 last:mb-0">
                <h3 className="px-1 text-xs font-semibold tracking-wide text-neutral-500 uppercase">{section.title}</h3>
                <ul className="mt-1 grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4">
                  {section.items.map((item) => (
                    <li key={item.key} className="relative">
                      <button
                        type="button"
                        className="menu-item flex w-full flex-col gap-1 rounded-lg p-1.5 text-left disabled:opacity-40"
                        disabled={(placesFull && item.type === 'station') || (item.type === 'piece' && item.places > placesLeft)}
                        onClick={() => choose(item)}
                      >
                        <Thumb item={item} outdoor={outdoor} />
                        <span className="text-sm leading-tight font-medium">{item.label}</span>
                        <span className="text-xs leading-tight text-neutral-600">{item.hint}</span>
                      </button>
                      {item.type === 'piece' ? (
                        <button
                          type="button"
                          className="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-white/85 text-base text-neutral-600 shadow-sm"
                          aria-label={`Remove ${item.label} from saved pieces`}
                          onClick={() => onRemovePiece(item.piece.id)}
                        >
                          <span aria-hidden="true">×</span>
                        </button>
                      ) : (
                        <Favorite on={prefs.favorites.includes(item.key)} label={item.label} onToggle={() => onFavorite(item.key)} />
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Thumb({ item, outdoor }) {
  const canvas = useRef(null);
  useEffect(() => {
    const c = canvas.current;
    const ratio = window.devicePixelRatio || 1;
    c.width = Math.round(c.clientWidth * ratio);
    c.height = Math.round(c.clientHeight * ratio);
    drawThumb(c, item, { outdoor });
  }, [item, outdoor]);
  return <canvas ref={canvas} aria-hidden="true" className="h-14 w-full rounded-md" />;
}

function Favorite({ on, label, onToggle }) {
  return (
    <button
      type="button"
      className="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-white/85 text-base shadow-sm"
      aria-pressed={on}
      aria-label={on ? `Remove ${label} from favorites` : `Add ${label} to favorites`}
      onClick={onToggle}
    >
      <span aria-hidden="true" className={on ? 'text-amber-500' : 'text-neutral-400'}>
        {on ? '★' : '☆'}
      </span>
    </button>
  );
}
