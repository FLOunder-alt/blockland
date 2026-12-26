/* Blockland global server: one Durable Object = one shared world for up to 4 players.
   It does not run the game. It checks logins (see accounts.js), relays messages, picks which player's browser is the "host" (runs mobs,
   water, bosses), and saves the world: a snapshot from the host, plus the block and chest changes since. */
import { DurableObject } from 'cloudflare:workers';
import { Accounts } from './accounts.js';

const MAX_PLAYERS = 4;
const PROTO = 2;                // must match public/net.js
const FLUSH_MS = 4000;          // changes are written to storage at most this often (keeps within the free row limit)
const HOST_TIMEOUT = 5000;      // a silent host is replaced after this long
const PART = 1000000;           // snapshot chunk size (one stored value must stay under 2 MB)

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    if (path === '/ws' || path === '/status') return env.WORLD.get(env.WORLD.idFromName('global')).fetch(req);
    return env.ASSETS.fetch(req);
  }
};

export class World extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS ops (seq INTEGER PRIMARY KEY, data TEXT)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS snap (part INTEGER PRIMARY KEY, data BLOB)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT) WITHOUT ROWID')      // one row written per save, not two;
    const last = this.sql.exec('SELECT MAX(seq) AS s FROM ops').one().s;
    this.seq = Math.max(last || 0, this.get('upTo') || 0);
    this.buf = [];                    // changes not yet written
    this.dirty = new Map();           // kv entries not yet written
    this.timer = null;
    this.hostId = null;
    this.seen = new Map();
    this.accounts = new Accounts(env.DB);
    this.entering = new WeakSet();
  }

  get(k) {
    if (this.dirty && this.dirty.has(k)) return this.dirty.get(k);
    const r = this.sql.exec('SELECT v FROM kv WHERE k = ?', k).toArray()[0];
    return r ? JSON.parse(r.v) : null;
  }
  put(k, v) { this.dirty.set(k, v); this.schedule(); }
  schedule() { if (!this.timer) this.timer = setTimeout(() => this.flush(), FLUSH_MS); }
  flush() {
    clearTimeout(this.timer); this.timer = null;
    try {
      if (this.buf.length) { this.sql.exec('INSERT INTO ops (seq, data) VALUES (?, ?)', this.buf[this.buf.length - 1].seq, JSON.stringify(this.buf)); this.buf = []; }
      for (const [k, v] of this.dirty) this.sql.exec('INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)', k, JSON.stringify(v));
      this.dirty.clear();
    } catch (e) {      // out of free-plan allowance: tell everyone instead of silently losing their work
      for (const ws of this.ctx.getWebSockets()) try { ws.close(4008, 'The global server could not save (daily free limit reached?)'); } catch (e2) { /* already closed */ }
    }
  }

  /* ---------- players ---------- */
  players() {
    return this.ctx.getWebSockets().map(ws => ({ ws, a: ws.deserializeAttachment() })).filter(x => x.a && x.a.id && !x.a.gone);
  }
  send(ws, msg) { try { ws.send(typeof msg === 'string' || msg instanceof ArrayBuffer || ArrayBuffer.isView(msg) ? msg : JSON.stringify(msg)); } catch (e) { /* closing */ } }
  others(id, msg) { const s = JSON.stringify(msg); for (const x of this.players()) if (x.a.id !== id && x.a.live) this.send(x.ws, s); }
  electHost(force) {
    const list = this.players();
    const cur = list.find(x => x.a.id === this.hostId);
    if (cur && !cur.a.hidden && !force) return;
    const ready = list.filter(x => x.a.live && !x.a.hidden && x.a.id !== (force ? this.hostId : null)).sort((a, b) => a.a.joined - b.a.joined);
    const next = ready[0] || cur || list.sort((a, b) => a.a.joined - b.a.joined)[0];
    const id = next ? next.a.id : null;
    if (id === this.hostId) return;
    this.hostId = id;
    if (id) { this.seen.set(id, Date.now()); const s = JSON.stringify({ t: 'host', id }); for (const x of list) if (x.a.live) this.send(x.ws, s); }
  }
  restoreHost() {      // after the object has been asleep
    if (this.hostId) return;
    const h = this.players().find(x => x.a.host);
    if (h) this.hostId = h.a.id;
  }
  markHost() { for (const x of this.players()) { const host = x.a.id === this.hostId; if (x.a.host !== host) x.ws.serializeAttachment({ ...x.a, host }); } }

  async fetch(req) {
    const path = new URL(req.url).pathname;
    if (path === '/status') return Response.json({ online: this.players().length, max: MAX_PLAYERS });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const origin = req.headers.get('Origin');
    if (origin && new URL(origin).host !== new URL(req.url).host) return new Response('Wrong origin', { status: 403 });
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async hello(ws, m) {
    if (this.entering.has(ws)) return;      // one log in at a time per connection
    this.entering.add(ws);
    let who = {};
    const refuse = (why, code) => {      // a new login is still sent along, so "server full" doesn't lose a fresh sign up
      this.send(ws, { t: 'refused', why, code, name: who.name, token: who.token }); ws.close(4001, why);
    };
    const full = () => this.players().length >= MAX_PLAYERS && !this.players().some(x => x.a.name.toLowerCase() === String(m.name || '').trim().slice(0, 16).toLowerCase());
    if (m.v !== PROTO) return refuse('Blockland was updated. Reload the page and join again.');
    if (m.mode === 'signup' && full()) return refuse('The server is full (4 of 4)');
    try { who = await this.accounts.enter(m); }
    catch (e) { console.error(e); who = { error: 'Accounts are not working right now. Your own worlds still work.' }; }
    this.entering.delete(ws);
    if (ws.readyState !== 1) return;      // gave up while we were checking
    if (who.error) return refuse(who.error, who.code);
    const name = who.name;
    this.restoreHost();
    for (const x of this.players()) {      // same account already playing: the newest login wins
      if (x.a.name.toLowerCase() !== name.toLowerCase()) continue;
      this.drop(x.ws);
      try { x.ws.close(4002, 'You logged in somewhere else'); } catch (e) { /* already closed */ }
    }
    const list = this.players();
    if (list.length >= MAX_PLAYERS) return refuse('The server is full (4 of 4)');
    const slot = [0, 1, 2, 3].find(i => !list.some(x => x.a.slot === i));
    const id = crypto.randomUUID().slice(0, 8);
    ws.serializeAttachment({ id, name, slot, joined: Date.now(), hidden: false, live: false, host: false });
    this.seen.set(id, Date.now());
    if (!this.players().some(x => x.a.id === this.hostId)) this.hostId = null;
    if (!this.hostId) this.hostId = id;
    this.markHost();
    const hasWorld = !!this.get('upTo') || this.get('upTo') === 0;
    this.send(ws, { t: 'welcome', v: PROTO, id, slot, name, token: who.token, hostId: this.hostId, hasWorld, me: this.get('player:' + name.toLowerCase()) });
    if (hasWorld || this.hostId === id) this.admit(ws, hasWorld);
  }

  admit(ws, hasWorld) {      // send the saved world, then start relaying to this player
    const a = ws.deserializeAttachment();
    if (hasWorld) {
      const parts = this.sql.exec('SELECT data FROM snap ORDER BY part').toArray().map(r => new Uint8Array(r.data));
      const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
      let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
      this.send(ws, out);
      const log = [];
      for (const r of this.sql.exec('SELECT data FROM ops ORDER BY seq')) log.push(...JSON.parse(r.data));
      log.push(...this.buf);
      this.send(ws, { t: 'replay', seq: this.seq, log, meta: this.get('meta') });
    }
    ws.serializeAttachment({ ...a, live: true });
    const peers = this.players().filter(x => x.a.id !== a.id).map(x => ({ id: x.a.id, name: x.a.name, slot: x.a.slot }));
    this.send(ws, { t: 'ready', hostId: this.hostId, peers });
    this.others(a.id, { t: 'join', id: a.id, name: a.name, slot: a.slot });
  }

  snapshot(ws, a, data) {      // [4 bytes: last change included][gzipped world]
    if (a.id !== this.hostId) return;
    const first = this.get('upTo') === null;
    const upTo = new DataView(data).getUint32(0);
    const body = new Uint8Array(data, 4);
    this.flush();
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('DELETE FROM snap');
      for (let i = 0, n = 0; i < body.length; i += PART, n++) this.sql.exec('INSERT INTO snap (part, data) VALUES (?, ?)', n, body.slice(i, i + PART));
      this.sql.exec('DELETE FROM ops WHERE seq <= ?', upTo);
      this.sql.exec('INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)', 'upTo', JSON.stringify(upTo));
    });
    if (first) for (const x of this.players()) if (!x.a.live && x.a.id !== a.id) this.admit(x.ws, true);      // people who joined while the world was being made
  }

  async webSocketMessage(ws, data) {
    const a = ws.deserializeAttachment();
    if (typeof data !== 'string') { if (a && a.id) this.snapshot(ws, a, data); return; }
    let m; try { m = JSON.parse(data); } catch (e) { return; }
    if (!a || !a.id) { if (m.t === 'hello') await this.hello(ws, m); return; }
    if (a.gone) return;
    this.restoreHost();
    const now = Date.now();
    this.seen.set(a.id, now);
    if (m.t === 'vis') {
      ws.serializeAttachment({ ...a, hidden: !!m.hidden });
      this.electHost(); this.markHost(); this.flush();
      return;
    }
    if (m.t !== 'tick') return;
    if (this.hostId !== a.id && !a.hidden) {
      const t = this.seen.get(this.hostId);
      if (t === undefined) this.seen.set(this.hostId, now);
      else if (now - t > HOST_TIMEOUT) { this.electHost(true); this.markHost(); }
    }
    const isHost = a.id === this.hostId;
    if (m.me) { this.put('player:' + a.name.toLowerCase(), m.me); delete m.me; }
    if (m.meta) { if (isHost) this.put('meta', m.meta); delete m.meta; }
    if (m.w && !isHost) delete m.w;
    if (m.ops || m.ch) {
      m.seq = ++this.seq;
      this.buf.push({ seq: m.seq, ops: m.ops, ch: m.ch, gw: m.gw });
      this.schedule();
      this.send(ws, { t: 'ack', n: m.n, seq: m.seq });
    }
    m.t = 'p'; m.id = a.id;
    this.others(a.id, m);
  }

  drop(ws) {
    const a = ws.deserializeAttachment();
    if (!a || !a.id || a.gone) return;
    ws.serializeAttachment({ ...a, gone: true });
    this.seen.delete(a.id);
    this.others(a.id, { t: 'leave', id: a.id });
    if (this.hostId === a.id) { this.hostId = null; this.electHost(); this.markHost(); }
    this.flush();
    if (this.get('upTo') === null) {      // the person making the world left before finishing: the next one makes it
      const next = this.players().find(x => !x.a.live);
      if (next) { this.hostId = next.a.id; this.markHost(); this.send(next.ws, { t: 'host', id: next.a.id }); this.admit(next.ws, false); }
    }
  }
  webSocketClose(ws, code, reason) { this.drop(ws); try { ws.close(1000, 'bye'); } catch (e) { /* already closed */ } }
  webSocketError(ws) { this.drop(ws); }
}
