// What this device remembers: a player's seats and characters, and games from before saves moved online.
const db = () => new Promise((ok, no) => {
  const r = indexedDB.open('dnd-game-helper', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('games'); r.result.createObjectStore('audio'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const run = async (store, mode, f) => { const d = await db(); try { return await new Promise((ok, no) => { const tx = d.transaction(store, mode), r = f(tx.objectStore(store)); tx.oncomplete = () => ok(r?.result); tx.onerror = tx.onabort = () => no(tx.error); }); } finally { d.close(); } };
// Games moved online stay here as a spare copy, marked so they aren't offered again.
export const oldGames = {
  all: async () => (await run('games', 'readonly', s => s.getAll())).filter(g => !g.movedOnline),
  moved: g => run('games', 'readwrite', s => s.put({ ...g, movedOnline: Date.now() }, g.state.code)),
  clip: id => run('audio', 'readonly', s => s.get(id)),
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
