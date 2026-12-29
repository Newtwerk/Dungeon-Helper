// Room codes and random tokens, shared by the site and the server.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // no letters or digits that look alike
export function newCode() {
  let s = '';
  while (s.length < 8) { const b = crypto.getRandomValues(new Uint8Array(1))[0]; if (b < 248) s += ALPHABET[b % 31]; }
  return s;
}
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
export const showCode = c => c.slice(0, 4) + '-' + c.slice(4);
export const randomToken = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
