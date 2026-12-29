// Passes sealed packets between devices through free public MQTT relays.
// Each packet goes through every relay that is up, and the first copy to arrive counts,
// so one relay going down doesn't stop the game.
import mqtt from './vendor/mqtt.js';

const RELAYS = globalThis.DGH_RELAYS || [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];

export class Relay {
  constructor(topics, onPacket, onStatus) {
    this.seen = new Set(); this.up = 0;
    const status = () => { const n = this.clients.filter(c => c.connected).length; if (n !== this.up) { const was = this.up; this.up = n; onStatus(n, was); } };
    this.clients = RELAYS.map(url => {
      const c = mqtt.connect(url, { clientId: 'dgh' + Math.random().toString(16).slice(2, 14), reconnectPeriod: 3000, connectTimeout: 9000, keepalive: 30, queueQoSZero: false });
      c.on('connect', () => c.subscribe(topics, () => status()));
      c.on('close', status); c.on('error', () => {});
      c.on('message', (topic, data) => {
        const id = data.subarray(0, 12).join();   // the IV is unique per packet
        if (this.seen.has(id)) return;
        this.seen.add(id); if (this.seen.size > 3000) this.seen.delete(this.seen.values().next().value);
        onPacket(topic, new Uint8Array(data));
      });
      return c;
    });
    this.wake = () => { if (document.visibilityState === 'visible') for (const c of this.clients) if (!c.connected) c.reconnect(); };
    document.addEventListener('visibilitychange', this.wake);
  }
  send(topic, bytes) { for (const c of this.clients) if (c.connected) c.publish(topic, bytes); }
  close() { document.removeEventListener('visibilitychange', this.wake); for (const c of this.clients) c.end(true); }
}
