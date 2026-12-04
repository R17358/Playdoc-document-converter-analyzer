const KEY = 'paperlane.recent';
export function getRecent() {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
}
export function pushRecent(id) {
  try {
    const next = [id, ...getRecent().filter((x) => x !== id)].slice(0, 6);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch { /* storage blocked: ignore */ }
}
