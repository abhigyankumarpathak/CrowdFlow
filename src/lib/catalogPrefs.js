/**
 * Favorite and recently used catalog items, kept in this browser only. They
 * hold catalog keys such as "scenery-tree", never anything about a person.
 */
const KEY = 'crowdflow.catalog';
const MAX_RECENT = 6;

export function loadCatalogPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const keys = (list) => (Array.isArray(list) ? list.filter((k) => typeof k === 'string' && k.length < 64) : []);
    return { recent: keys(saved.recent).slice(0, MAX_RECENT), favorites: keys(saved.favorites).slice(0, 40) };
  } catch {
    return { recent: [], favorites: [] };
  }
}

function save(prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Private windows may refuse storage; the catalog still works without it.
  }
  return prefs;
}

export function rememberUsed(prefs, key) {
  return save({ ...prefs, recent: [key, ...prefs.recent.filter((k) => k !== key)].slice(0, MAX_RECENT) });
}

export function toggleFavorite(prefs, key) {
  const favorites = prefs.favorites.includes(key) ? prefs.favorites.filter((k) => k !== key) : [...prefs.favorites, key];
  return save({ ...prefs, favorites });
}
