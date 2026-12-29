// Encryption for everything that crosses the relays, using the browser's own WebCrypto.
//   room key   made from the room code. It hides who is at the table and starts the conversation.
//   pair key   one per phone, agreed with the DM's device, so players can't read each other's secrets.
const enc = new TextEncoder(), dec = new TextDecoder();
const S = crypto.subtle;
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function newCode() {
  let s = '';
  while (s.length < 8) { const b = crypto.getRandomValues(new Uint8Array(1))[0]; if (b < 248) s += ALPHABET[b % 31]; }
  return s;
}
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
export const showCode = c => c.slice(0, 4) + '-' + c.slice(4);
export const randomToken = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');

export async function roomFrom(code) {
  const base = await S.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await S.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('dnd-game-helper v1'), iterations: 400000 }, base, 384));
  return { topic: 'dgh1/' + [...bits.slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join(''),
    key: await S.importKey('raw', bits.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt']) };
}

const CURVE = { name: 'ECDH', namedCurve: 'P-256' };
export const newKeyPair = async () => S.exportKey('jwk', (await S.generateKey(CURVE, true, ['deriveBits'])).privateKey);
export const publicPart = ({ kty, crv, x, y }) => ({ kty, crv, x, y });
export async function pairKey(mine, theirs) {
  const priv = await S.importKey('jwk', mine, CURVE, false, ['deriveBits']);
  const pub = await S.importKey('jwk', publicPart(theirs), CURVE, false, []);
  const raw = await S.digest('SHA-256', await S.deriveBits({ name: 'ECDH', public: pub }, priv, 256));
  return S.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
export const canZip = typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
// Packet: 12 bytes IV, then the sealed content, whose first byte says if it is compressed.
export async function seal(key, value, zip = false) {
  let body = enc.encode(JSON.stringify(value)); const z = zip && canZip && body.length > 600;
  if (z) body = await pipe(body, new CompressionStream('gzip'));
  const plain = new Uint8Array(body.length + 1); plain[0] = z ? 1 : 0; plain.set(body, 1);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const box = new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv }, key, plain));
  const out = new Uint8Array(12 + box.length); out.set(iv); out.set(box, 12); return out;
}
// Returns null for anything that wasn't sealed with this key.
export async function open(key, bytes) {
  try {
    const plain = new Uint8Array(await S.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12)));
    let body = plain.slice(1); if (plain[0]) body = await pipe(body, new DecompressionStream('gzip'));
    return JSON.parse(dec.decode(body));
  } catch { return null; }
}
export const toB64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
export const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
