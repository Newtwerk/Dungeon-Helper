// What this device remembers. Games the DM runs live in IndexedDB; the seats a player has taken in localStorage.
let dbp;
const db = () => dbp ||= new Promise((ok, no) => {
  const r = indexedDB.open('dnd-game-helper', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('games'); r.result.createObjectStore('audio'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const run = async (store, mode, f) => { const d = await db(); return new Promise((ok, no) => { const tx = d.transaction(store, mode), r = f(tx.objectStore(store)); tx.oncomplete = () => ok(r?.result); tx.onerror = tx.onabort = () => no(tx.error); }); };

export const games = {
  all: () => run('games', 'readonly', s => s.getAll()),
  get: code => run('games', 'readonly', s => s.get(code)),
  put: rec => run('games', 'readwrite', s => s.put(rec, rec.state.code)),
  remove: code => run('games', 'readwrite', s => s.delete(code)),
};
export const audio = {
  get: id => run('audio', 'readonly', s => s.get(id)),
  put: (id, x) => run('audio', 'readwrite', s => s.put(x, id)),   // {mime, bytes}
  remove: id => run('audio', 'readwrite', s => s.delete(id)),
};
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
export const seats = {
  all: () => Object.values(read('seats', {})).sort((a, b) => (b.at || 0) - (a.at || 0)),
  get: code => read('seats', {})[code],
  put: seat => write('seats', { ...read('seats', {}), [seat.code]: seat }),
  remove: code => { const s = read('seats', {}); delete s[code]; write('seats', s); },
};
export const sheets = {   // the last copy of each of this player's characters, to bring into another game
  all: () => Object.values(read('sheets', {})),
  put: (code, c) => write('sheets', { ...read('sheets', {}), [code]: { ...c, from: code } }),
};
export const askToKeep = () => navigator.storage?.persist?.().catch(() => {});
