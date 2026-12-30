// Small building blocks shared by the player and DM screens.
import { html, useState, useEffect, useRef } from './vendor/preact.js';
import { signed } from './engine.js';
export * from './vendor/preact.js';
export { signed };

const listeners = new Set();
export const toast = (text, bad) => listeners.forEach(f => f({ text, bad, id: Math.random() }));
export function Toasts() {
  const [t, set] = useState(null), box = useRef();
  useEffect(() => { listeners.add(set); return () => listeners.delete(set); }, []);
  // Reopening it lifts it above any dialog that opened since.
  useEffect(() => { const b = box.current; if (b.showPopover) { if (b.matches(':popover-open')) b.hidePopover(); if (t) b.showPopover(); } }, [t]);
  useEffect(() => { if (!t) return; const k = setTimeout(() => set(null), t.bad ? 6000 : 3200); return () => clearTimeout(k); }, [t]);
  return html`<div class="toasts" role="status" popover="manual" ref=${box}>${t && html`<p key=${t.id} class=${t.bad ? 'bad' : ''}>${t.text}</p>`}</div>`;
}
// Runs a change and shows a refusal to the person. Resolves to true if it worked.
export const tryTo = async (f, done) => { try { await f(); if (done) toast(done); return true; } catch (e) { toast(e.message, true); return false; } };

// Saves when the person leaves the field, and shows what they typed until it is saved.
// While they type, updates from others don't overwrite it.
export function Field({ label, value, onSave, type = 'text', area, hideLabel, ...rest }) {
  const [draft, set] = useState(null), shown = draft ?? value ?? '';
  const save = async () => { if (draft !== null && draft !== String(value ?? '')) await onSave(draft); set(d => (d === draft ? null : d)); };
  const p = { value: shown, onInput: e => set(e.target.value), onBlur: save, 'aria-label': hideLabel ? label : undefined, ...rest };
  if (type === 'number') { p.inputmode = 'numeric'; p.type = 'text'; p.pattern = '-?[0-9]*'; } else p.type = type;
  if (!area) p.onKeyDown = e => { if (e.key === 'Enter') e.target.blur(); };
  const el = area ? html`<textarea rows="4" ...${p}></textarea>` : html`<input ...${p} />`;
  return hideLabel ? el : html`<label class=${'field' + (type === 'number' ? ' num' : '')}><span>${label}</span>${el}</label>`;
}
// A plain controlled input, for forms with their own button.
export const Input = ({ label, value, set, type = 'text', area, ...rest }) => html`<label class=${'field' + (type === 'number' ? ' num' : '')}><span>${label}</span>${area
  ? html`<textarea rows="3" value=${value} onInput=${e => set(e.target.value)} ...${rest}></textarea>`
  : html`<input type=${type === 'number' ? 'text' : type} inputmode=${type === 'number' ? 'numeric' : undefined} value=${value} onInput=${e => set(e.target.value)} ...${rest} />`}</label>`;
export const Select = ({ label, value, set, options, children }) => html`<label class="field"><span>${label}</span><select aria-label=${label} value=${value} onChange=${e => set(e.target.value)}>${children || options.map(([v, t]) => html`<option value=${v} selected=${v === value}>${t}</option>`)}</select></label>`;
export const Check = ({ label, on, set }) => html`<label class="check"><input type="checkbox" checked=${on} onChange=${e => set(e.target.checked)} /><span>${label}</span></label>`;
// max: once that many are picked, the rest can't be.
export const Chips = ({ options, value, toggle, label, max = Infinity }) => html`<div class="chips" role="group" aria-label=${label}>${options.map(([v, t]) => html`<button type="button" key=${v} aria-pressed=${value.includes(v)} disabled=${!value.includes(v) && value.length >= max} onClick=${() => toggle(v)}>${t}</button>`)}</div>`;
export const flip = (list, v) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v]);

export function Sure({ children, onYes, cls = 'quiet' }) {
  const [armed, set] = useState(false);
  useEffect(() => { if (armed) { const k = setTimeout(() => set(false), 4000); return () => clearTimeout(k); } }, [armed]);
  return html`<button type="button" class=${armed ? 'danger' : cls} onClick=${() => { if (armed) { set(false); onYes(); } else set(true); }}>${armed ? 'Tap again to confirm' : children}</button>`;
}
export function Dialog({ title, onClose, children, cls = '' }) {
  const ref = useRef();
  useEffect(() => { ref.current.showModal(); }, []);
  return html`<dialog ref=${ref} class=${cls} onCancel=${e => { e.preventDefault(); onClose?.(); }} onClick=${e => { if (e.target === ref.current) onClose?.(); }}>
    <div class="slip"><header><h2>${title}</h2>${onClose && html`<button type="button" class="quiet" onClick=${onClose}>Close</button>`}</header>${children}</div></dialog>`;
}
export function Fold({ title, side, children, start = false }) {
  const [on, set] = useState(start);
  return html`<div class=${'fold' + (on ? ' open' : '')}><button type="button" class="foldhead" aria-expanded=${on} onClick=${() => set(!on)}><span>${title}</span>${side}</button>${on && html`<div class="foldbody">${children}</div>`}</div>`;
}
export const Tabs = ({ tabs, tab, set, bottom }) => html`<nav class=${'tabs' + (bottom ? ' bottom' : '')}>${tabs.map(([id, name, dot]) => html`<button type="button" key=${id} aria-current=${tab === id ? 'page' : undefined} onClick=${() => { set(id); scrollTo(0, 0); }}>${name}${dot ? html`<i class="dot"><span class="sr">, something new</span></i>` : ''}</button>`)}</nav>`;
export const D20 = ({ children }) => html`<div class="d20"><svg viewBox="0 0 200 220" aria-hidden="true"><path class="face" d="M100 6 190 58v104l-90 52-90-52V58z"/><path class="edge" d="M100 6 190 58v104l-90 52-90-52V58zM100 6 48 142h104zM10 58l38 84-38 20M190 58l-38 84 38 20M48 142l52 72 52-72M10 58 100 6l90 52"/></svg><div>${children}</div></div>`;
export const Bar = ({ hp, max }) => html`<span class="bar" aria-hidden="true"><i style=${{ width: Math.max(0, Math.min(100, 100 * hp / max)) + '%' }}></i></span>`;
export const Parts = ({ roll, plain }) => roll.parts.length ? html`<p class="parts">${roll.parts.map(([w, n]) => html`<span key=${w}>${w} <b>${plain && w === roll.parts[0][0] ? n : signed(n)}</b></span>`)}</p>` : null;

// Damage or healing, by a typed amount.
export function HpEdit({ onChange, name }) {
  const [n, set] = useState(''); const v = Math.abs(parseInt(n, 10)) || 0;
  const go = s => { if (v) { onChange(s * v); set(''); } };
  return html`<div class="hpedit"><input inputmode="numeric" aria-label=${'Amount for ' + name} placeholder="0" value=${n} onInput=${e => set(e.target.value.replace(/\D/g, '').slice(0, 4))} />
    <button type="button" class="hurt" disabled=${!v} onClick=${() => go(-1)}>Damage</button><button type="button" class="heal" disabled=${!v} onClick=${() => go(1)}>Heal</button></div>`;
}
let audioCtx;
addEventListener('pointerdown', () => { try { audioCtx ||= new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); } catch {} }, { passive: true });
export function chime() {
  try { navigator.vibrate?.([200, 80, 200]); } catch {}
  if (!audioCtx || audioCtx.state !== 'running') return;
  [392, 523.25, 659.25].forEach((f, i) => { const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime + i * 0.14; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9); o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + 1); });
}
export function useAwake() {
  useEffect(() => {
    let lock; const get = async () => { if (document.visibilityState === 'visible' && (!lock || lock.released)) try { lock = await navigator.wakeLock?.request('screen'); } catch {} };
    get(); document.addEventListener('visibilitychange', get); addEventListener('pointerdown', get);
    return () => { document.removeEventListener('visibilitychange', get); removeEventListener('pointerdown', get); lock?.release?.(); };
  }, []);
}
export const today = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); };
export const niceDate = s => { const [y, m, d] = (s || '').split('-').map(Number); return y ? new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'No date'; };
export const ago = at => { const m = Math.round((Date.now() - at) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };
export const TARGETS = rules => [['all', 'Every d20 roll'], ['attack', 'Attack rolls'], ['damage', 'Weapon damage'], ['ac', 'Armor class'], ['save', 'All saves'], ['check', 'All checks'], ['initiative', 'Initiative'],
  ...rules.abilities.map(a => ['save:' + a.id, a.name + ' saves']), ...rules.skills.map(s => ['skill:' + s.id, s.name])];
