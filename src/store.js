import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';

export const hash = value => createHash('sha256').update(String(value)).digest('hex');
export class Store {
  constructor(path = 'data/rescue.sqlite') {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode=WAL;
      PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS tenants (id TEXT PRIMARY KEY, api_key TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY, tenant TEXT NOT NULL REFERENCES tenants(id), awb TEXT NOT NULL,
        ndr TEXT NOT NULL, brand TEXT NOT NULL, reason TEXT NOT NULL, person TEXT NOT NULL,
        state TEXT NOT NULL, status TEXT NOT NULL, takeover INTEGER NOT NULL DEFAULT 0,
        created INTEGER NOT NULL, updated INTEGER NOT NULL, last_customer INTEGER,
        reminder_sent INTEGER NOT NULL DEFAULT 0, attempted_at INTEGER, UNIQUE(tenant, ndr)
      );
      CREATE INDEX IF NOT EXISTS conv_awb ON conversations(tenant,awb);
      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY, conv TEXT NOT NULL REFERENCES conversations(id),
        role TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS timeline (
        id INTEGER PRIMARY KEY, conv TEXT NOT NULL REFERENCES conversations(id),
        kind TEXT NOT NULL, detail TEXT NOT NULL, at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS optouts (
        tenant TEXT NOT NULL, person TEXT NOT NULL, PRIMARY KEY(tenant,person)
      );
      CREATE TABLE IF NOT EXISTS intents (
        id TEXT PRIMARY KEY, conv TEXT NOT NULL REFERENCES conversations(id),
        action TEXT NOT NULL, payload TEXT NOT NULL, confirmation TEXT NOT NULL,
        status TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, next_try INTEGER NOT NULL,
        UNIQUE(conv,action)
      );
    `);
    if (!this.db.prepare('PRAGMA table_info(conversations)').all().some(c => c.name === 'attempted_at'))
      this.db.exec('ALTER TABLE conversations ADD COLUMN attempted_at INTEGER');
  }
  tenant(key) {
    const id = hash(key);
    this.db.prepare('INSERT OR IGNORE INTO tenants VALUES (?,?)').run(id, key);
    return id;
  }
  transaction(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const value = fn();
      this.db.exec('COMMIT');
      return value;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  key(id) { return this.db.prepare('SELECT api_key FROM tenants WHERE id=?').get(id)?.api_key; }
  get(id) {
    const row = this.db.prepare('SELECT * FROM conversations WHERE id=?').get(id);
    return row ? { ...row, state: JSON.parse(row.state) } : null;
  }
  byNdr(tenant, ndr) {
    const row = this.db.prepare('SELECT id FROM conversations WHERE tenant=? AND ndr=?').get(tenant, ndr);
    return row ? this.get(row.id) : null;
  }
  create(tenant, event, state) {
    const id = randomUUID(), now = Date.now();
    const person = hash(tenant + ':' + (event.customer?.phone || event.awb));
    const attempted = Date.parse(event.attempted_at);
    this.db.prepare('INSERT INTO conversations(id,tenant,awb,ndr,brand,reason,person,state,status,created,updated,attempted_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(id, tenant, event.awb, event.ndr_id, event.brand || 'Unknown', event.reason_code, person, JSON.stringify(state), 'open', now, now,
        Number.isFinite(attempted) ? attempted : null);
    return this.get(id);
  }
  save(id, state, status) {
    this.db.prepare('UPDATE conversations SET state=?,status=?,updated=? WHERE id=?').run(JSON.stringify(state), status, Date.now(), id);
  }
  message(id, role, text) {
    this.db.prepare('INSERT INTO messages(conv,role,text,at) VALUES (?,?,?,?)').run(id, role, text, Date.now());
  }
  event(id, kind, detail = '') {
    // Only application-generated labels and action names belong in this table.
    this.db.prepare('INSERT INTO timeline(conv,kind,detail,at) VALUES (?,?,?,?)').run(id, kind, detail, Date.now());
  }
  messages(id) { return this.db.prepare('SELECT role,text,at FROM messages WHERE conv=? ORDER BY id').all(id); }
  timeline(id) { return this.db.prepare('SELECT kind,detail,at FROM timeline WHERE conv=? ORDER BY id').all(id); }
  opted(tenant, person) { return !!this.db.prepare('SELECT 1 FROM optouts WHERE tenant=? AND person=?').get(tenant, person); }
  optout(tenant, person) { this.db.prepare('INSERT OR IGNORE INTO optouts VALUES (?,?)').run(tenant, person); }
  intent(conv, action, payload, confirmation) {
    const id = hash(conv.ndr + ':' + conv.tenant + ':' + action);
    this.db.prepare('INSERT OR IGNORE INTO intents(id,conv,action,payload,confirmation,status,next_try) VALUES (?,?,?,?,?,?,?)')
      .run(id, conv.id, action, JSON.stringify(payload), confirmation || '', 'pending', Date.now());
    return this.db.prepare('SELECT * FROM intents WHERE id=?').get(id);
  }
  finish(id) { this.db.prepare("UPDATE intents SET status='done' WHERE id=?").run(id); }
  defer(id, attempts, permanent = false) {
    this.db.prepare('UPDATE intents SET status=?,attempts=?,next_try=? WHERE id=?')
      .run(permanent ? 'failed' : 'pending', attempts, Date.now() + Math.min(300000, 5000 * 2 ** Math.min(attempts, 6)), id);
  }
  due() { return this.db.prepare("SELECT * FROM intents WHERE status='pending' AND next_try<=? ORDER BY next_try LIMIT 10").all(Date.now()); }
  close() { this.db.close(); }
}
