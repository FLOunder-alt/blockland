/* Blockland accounts, kept in the D1 database bound as DB.
   Passwords are never stored, only a salted hash. Staying signed in uses a random token (also stored hashed). */
const ITERATIONS = 100000;       // the most Cloudflare Workers allows for PBKDF2
const MAX_ACCOUNTS = 50;         // stops a stranger filling the database
const MIN_PASSWORD = 6;
const MAX_TRIES = 5;             // wrong passwords for one name before it pauses for a minute

const enc = new TextEncoder();
const hex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
const random = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
async function hashPassword(pass, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: ITERATIONS }, key, 256));
}

export class Accounts {
  constructor(db) { this.db = db; this.made = false; this.tries = new Map(); }

  async table() {      // made on first use, so there is no SQL to run by hand
    if (this.made) return;
    await this.db.prepare('CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, token TEXT)').run();
    this.made = true;
  }

  // m = { mode: 'signup' | 'login' | 'token', name, pass, token }. Gives { name, token } or { error, code }.
  async enter(m) {
    const name = String(m.name || '').trim().slice(0, 16), id = name.toLowerCase(), pass = String(m.pass || '');
    if (!name) return { error: 'Enter a username' };
    if (!this.db) return { error: 'The server has no account database yet. See the setup steps.' };
    await this.table();
    const find = () => this.db.prepare('SELECT name, salt, hash, token FROM users WHERE id = ?').bind(id).first();

    if (m.mode === 'token') {
      const user = await find(), token = String(m.token || '');
      if (!user || !token || user.token !== await sha(token)) return { error: 'Please log in again', code: 'token' };
      return { name: user.name, token };
    }

    if (m.mode === 'signup') {
      if (pass.length < MIN_PASSWORD || pass.length > 100) return { error: 'Use a password of at least ' + MIN_PASSWORD + ' characters' };
      if (await find()) return { error: 'That username is taken' };
      const { n } = await this.db.prepare('SELECT COUNT(*) AS n FROM users').first();
      if (n >= MAX_ACCOUNTS) return { error: 'No more accounts can be made on this server' };
      const salt = random(16), token = random(24);
      const r = await this.db.prepare('INSERT OR IGNORE INTO users (id, name, salt, hash, token) VALUES (?, ?, ?, ?, ?)')
        .bind(id, name, salt, await hashPassword(pass, salt), await sha(token)).run();
      return r.meta.changes ? { name, token } : { error: 'That username is taken' };
    }

    const now = Date.now();
    let t = this.tries.get(id);
    if (!t || now > t.until) this.tries.set(id, t = { n: 0, until: now + 60000 });
    if (++t.n > MAX_TRIES) return { error: 'Too many wrong passwords. Wait a minute.' };
    const user = await find();
    if (!user || user.hash !== await hashPassword(pass, user.salt)) return { error: 'Wrong username or password' };
    this.tries.delete(id);
    const token = random(24);
    await this.db.prepare('UPDATE users SET token = ? WHERE id = ?').bind(await sha(token), id).run();
    return { name: user.name, token };
  }
}
