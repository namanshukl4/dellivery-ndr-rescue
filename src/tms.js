import { setTimeout as sleep } from 'node:timers/promises';

export const DEFAULT_TMS = 'https://d2fx6o52qv8n2b.cloudfront.net';

// Sliding window shared by every client using the same API key in this process.
export class RateGate {
  constructor({ limit = 28, windowMs = 60000, now = Date.now, delay = sleep } = {}) {
    Object.assign(this, { limit, windowMs, now, delay });
    this.times = [];
  }
  async enter(background = false) {
    for (;;) {
      const now = this.now();
      this.times = this.times.filter(t => now - t < this.windowMs);
      const ceiling = background ? Math.max(1, this.limit - 6) : this.limit;
      if (this.times.length < ceiling) { this.times.push(now); return; }
      await this.delay(Math.max(1, this.windowMs - (now - this.times[0]) + 5));
    }
  }
}
const gates = new Map();
export class TmsClient {
  constructor(key, { base = DEFAULT_TMS, fetcher = fetch, delay = sleep, gate, attempts = 6 } = {}) {
    Object.assign(this, { key, base: base.endsWith('/') ? base.slice(0, -1) : base, fetcher, delay, attempts });
    if (!gates.has(key)) gates.set(key, new RateGate());
    this.gate = gate || gates.get(key);
  }
  async request(path, { method = 'GET', body, idempotencyKey, background = false } = {}) {
    if (method !== 'GET' && !idempotencyKey) throw new Error('Write requires an idempotency key');
    for (let attempt = 0; attempt < this.attempts; attempt++) {
      await this.gate.enter(background);
      let wait;
      try {
        const response = await this.fetcher(this.base + path, {
          method, headers: { Authorization: 'Bearer ' + this.key, 'Content-Type': 'application/json',
            ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}) },
          ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
          signal: AbortSignal.timeout(12000)
        });
        if (response.ok) {
          // A broken response body is also ambiguous for a write. Retry with the same key.
          const raw = await response.text();
          return raw ? JSON.parse(raw) : {};
        }
        if (response.status !== 429 && response.status < 500) {
          const error = new Error('TMS rejected request (' + response.status + ')');
          error.permanent = true;
          throw error;
        }
        const retry = response.headers.get('retry-after');
        if (retry) {
          const seconds = Number(retry);
          wait = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(retry) - Date.now();
        }
      } catch (error) {
        if (error.permanent) throw error;
      }
      if (attempt + 1 < this.attempts) await this.delay(Math.max(0, Number.isFinite(wait) ? wait : Math.min(8000, 300 * 2 ** attempt) + Math.random() * 200));
    }
    throw new Error('TMS temporarily unavailable; retry pending');
  }
  async *ndrPages() {
    let page = 1;
    const seen = new Set();
    while (page && !seen.has(page)) {
      seen.add(page);
      const result = await this.request('/v1/ndr?status=open&per_page=50&page=' + page, { background:true });
      yield result.data || [];
      page = result.next_page;
    }
  }
  async ndrFor(awb) {
    const result = await this.request('/v1/ndr?awb=' + encodeURIComponent(awb));
    const event = result.data?.find(x => x.awb === awb);
    if (!event) { const e = new Error('NDR not found'); e.status = 404; throw e; }
    return event;
  }
  serviceable(pin) { return this.request('/v1/pincodes/' + encodeURIComponent(pin)); }
  write(awb, action, body, key) {
    const endpoint = { reattempt: 'reattempt', address_update: 'address', prepaid: 'payment-mode', rto: 'rto', opt_out: 'opt-out' }[action];
    if (!endpoint) throw new Error('Unsupported write');
    return this.request('/v1/shipments/' + encodeURIComponent(awb) + '/' + endpoint,
      { method: 'POST', body, idempotencyKey: key });
  }
}
