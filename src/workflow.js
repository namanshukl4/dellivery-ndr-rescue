import { TmsClient } from './tms.js';
import { interpret, opening, reminder, istDate, styled } from './agent.js';

export class Workflow {
  constructor(store, { client = key => new TmsClient(key), brands = {} } = {}) {
    Object.assign(this, { store, client, brands });
    this.locks = new Map();
  }
  async serial(id, fn) {
    const previous = this.locks.get(id) || Promise.resolve();
    const work = previous.catch(() => {}).then(fn);
    this.locks.set(id, work);
    try { return await work; }
    finally { if (this.locks.get(id) === work) this.locks.delete(id); }
  }
  start(key, event) {
    const tenant = this.store.tenant(key);
    const existing = this.store.byNdr(tenant, event.ndr_id);
    if (existing) {
      const attempted = Date.parse(event.attempted_at);
      if (existing.attempted_at == null && Number.isFinite(attempted))
        this.store.db.prepare('UPDATE conversations SET attempted_at=? WHERE id=?').run(attempted, existing.id);
      return existing;
    }
    const config = this.brands[event.brand] || {};
    const preferred = event.customer?.preferred_language || config.language || 'en';
    const supported = config.languages || ['en','hi','hinglish','ta'];
    const lang = supported.includes(preferred) ? preferred : (supported[0] || 'en');
    const conv = this.store.create(tenant, event, { lang, reason: event.reason_code, city: event.address?.city || '' });
    this.store.event(conv.id, 'ndr_received');
    if (this.store.opted(tenant, conv.person)) {
      this.store.save(conv.id, conv.state, 'opted_out');
      this.store.event(conv.id, 'contact_suppressed');
    } else {
      this.store.message(conv.id, 'agent', styled(opening(conv.reason, lang), lang, config.tone));
      this.store.event(conv.id, 'contacted');
    }
    return this.store.get(conv.id);
  }
  async fromAwb(key, awb) {
    const event = await this.client(key).ndrFor(awb);
    return this.start(key, event);
  }
  messages(id) {
    return this.store.messages(id).filter(x => x.role !== 'customer').map(x => ({ text: x.text }));
  }
  async receive(id, text, role = 'customer') {
    return this.serial(id, async () => {
      let conv = this.store.get(id);
      if (!conv) { const e = new Error('Conversation not found'); e.status = 404; throw e; }
      if (this.store.opted(conv.tenant, conv.person)) return [];
      const isStop = role === 'customer' && interpret(conv.state, text).action === 'opt_out';
      if (!isStop && ['resolved','closed','opted_out','needs_review','writing'].includes(conv.status)) return [];
      const before = this.store.messages(id).length;
      this.store.message(id, role, text);
      this.store.event(id, role === 'customer' ? 'customer_message' : 'operator_message');
      if (role !== 'customer' || (conv.takeover && !isStop)) return [];
      const config = this.brands[conv.brand] || {};
      const result = interpret(conv.state, text, { allowed: config.allowedActions });
      if (config.languages && !config.languages.includes(result.state.lang) && result.action !== 'opt_out') {
        this.store.save(id, conv.state, 'needs_review');
        this.store.event(id, 'language_escalated');
        this.store.message(id, 'agent', 'The delivery desk will help with your request.');
        return this.store.messages(id).slice(before).filter(x => x.role === 'agent').map(x => ({ text:x.text }));
      }
      // Never persist an unverified address proposal.
      if (result.validatePin) {
        let check;
        try { check = await this.client(this.store.key(conv.tenant)).serviceable(result.validatePin); }
        catch { check = null; }
        if (!check?.serviceable || !check?.valid) {
          delete result.state.proposal;
          delete result.state.address?.pincode;
          result.messages = [({
            en: 'That pincode could not be verified. Please share a valid serviceable six-digit pincode.',
            hi: 'इस पिनकोड की पुष्टि नहीं हो सकी। कृपया सही छह अंकों का पिनकोड बताइए।',
            hinglish: 'Pincode verify nahi hua. Please valid 6 digit pincode bhejiye.',
            ta: 'பின்கோடை சரிபார்க்க முடியவில்லை. சரியான ஆறு இலக்க பின்கோடு சொல்லுங்கள்.'
          })[result.state.lang]];
        } else this.store.event(id, 'pincode_verified');
      }
      if (result.action === 'reattempt') {
        const date = result.payload.date;
        if (date < istDate() || date > istDate(3) || new Date(date + 'T12:00:00Z').getUTCDay() === 0) {
          result.action = null;
          result.messages = ['That slot is no longer available. Please choose another day and time.'];
        }
      }
      const intent = this.store.transaction(() => {
        if (result.action === 'opt_out') {
          this.store.optout(conv.tenant, conv.person);
          this.store.event(id, 'opt_out_requested');
        }
        this.store.save(id, result.state, result.terminal ? 'closed' : 'open');
        if (result.terminal) this.store.event(id, 'closed_politely');
        for (const message of result.messages) this.store.message(id, 'agent', styled(message, result.state.lang, config.tone));
        if (!result.action) return null;
        const queued = this.store.intent(conv, result.action, result.payload, result.confirmMessage);
        this.store.save(id, result.state, result.action === 'opt_out' ? 'opted_out' : 'writing');
        this.store.event(id, 'write_queued', result.action);
        return queued;
      });
      if (intent) await this.apply(intent);
      return this.store.messages(id).slice(before).filter(x => x.role === 'agent').map(x => ({ text: x.text }));
    });
  }
  // The persisted intent ID is reused after timeouts, restarts and lost responses.
  async apply(intent) {
    const conv = this.store.get(intent.conv);
    try {
      await this.client(this.store.key(conv.tenant)).write(conv.awb, intent.action, JSON.parse(intent.payload), intent.id);
      this.store.transaction(() => {
        this.store.finish(intent.id);
        this.store.event(conv.id, 'write_succeeded', intent.action);
        const status = intent.action === 'opt_out' || this.store.opted(conv.tenant, conv.person) ? 'opted_out' : 'resolved';
        this.store.save(conv.id, conv.state, status);
        if (intent.confirmation && !this.store.opted(conv.tenant, conv.person) && !conv.takeover)
          this.store.message(conv.id, 'agent', intent.confirmation);
      });
    } catch (error) {
      const permanent = !!error.permanent;
      this.store.defer(intent.id, intent.attempts + 1, permanent);
      this.store.event(conv.id, permanent ? 'write_rejected' : 'write_retry_scheduled', intent.action);
      if (permanent && intent.action !== 'opt_out') this.store.save(conv.id, conv.state, 'needs_review');
    }
  }
  async retryDue() {
    for (const intent of this.store.due()) {
      await this.serial(intent.conv, async () => {
        const fresh = this.store.db.prepare('SELECT * FROM intents WHERE id=?').get(intent.id);
        if (fresh.status === 'pending') await this.apply(fresh);
      });
    }
  }
  async reminders(now = Date.now(), wait = 30 * 60000) {
    const rows = this.store.db.prepare("SELECT id FROM conversations WHERE status='open' AND takeover=0 AND reminder_sent=0 AND created<=? AND id NOT IN (SELECT conv FROM messages WHERE role='customer')").all(now - wait);
    for (const { id } of rows) await this.serial(id, async () => {
      const conv = this.store.get(id);
      if (conv.status !== 'open' || conv.takeover || this.store.opted(conv.tenant, conv.person) || this.store.messages(id).some(m => m.role === 'customer')) return;
      if (!conv.reminder_sent) {
        this.store.db.prepare('UPDATE conversations SET reminder_sent=1 WHERE id=?').run(id);
        this.store.message(id, 'agent', reminder(conv.state.lang));
        this.store.event(id, 'reminder_sent');
      }
    });
    const escalations = this.store.db.prepare("SELECT id FROM conversations WHERE status='open' AND takeover=0 AND reminder_sent=1 AND created<=? AND id NOT IN (SELECT conv FROM messages WHERE role='customer')").all(now - 2 * wait);
    for (const { id } of escalations) {
      this.store.save(id, this.store.get(id).state, 'needs_review');
      this.store.event(id, 'escalated_no_reply');
    }
  }
  takeover(id, enabled) {
    const conv = this.store.get(id);
    if (!conv) { const e = new Error('Conversation not found'); e.status = 404; throw e; }
    if (this.store.opted(conv.tenant, conv.person)) { const e = new Error('Customer opted out'); e.status = 409; throw e; }
    this.store.db.prepare('UPDATE conversations SET takeover=?,updated=? WHERE id=?').run(enabled ? 1 : 0, Date.now(), id);
    this.store.event(id, enabled ? 'human_takeover' : 'agent_resumed');
  }
  async operatorAction(id, action, payload) {
    return this.serial(id, async () => {
      const conv = this.store.get(id);
      const reject = message => { const e = new Error(message); e.status = 400; throw e; };
      if (!conv || !conv.takeover || this.store.opted(conv.tenant, conv.person) ||
          ['resolved','writing','opted_out','closed'].includes(conv.status)) reject('Active takeover required');
      const allowed = this.brands[conv.brand]?.allowedActions || ['reattempt','address_update','prepaid','rto'];
      if (!allowed.includes(action)) reject('Action not allowed');
      let clean;
      if (action === 'reattempt') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(payload?.date || '') || payload.date < istDate() ||
            payload.date > istDate(3) || !['morning','afternoon','evening'].includes(payload.slot) ||
            Number.isNaN(Date.parse(payload.date)) || new Date(payload.date+'T12:00:00Z').getUTCDay() === 0) reject('Invalid slot');
        clean = { date:payload.date, slot:payload.slot, note:'Scheduled by delivery desk' };
      } else if (action === 'address_update') {
        if (!payload || !['line1','landmark','city'].every(k => typeof payload[k] === 'string' && payload[k].trim() && payload[k].length <= 200)
            || !/^\d{6}$/.test(payload.pincode || '')) reject('Complete address required');
        const pin = await this.client(this.store.key(conv.tenant)).serviceable(payload.pincode);
        if (!pin.valid || !pin.serviceable) reject('Pincode not serviceable');
        clean = Object.fromEntries(['line1','landmark','city','pincode'].map(k=>[k,payload[k].trim()]));
      } else if (action === 'prepaid') clean = { mode:'prepaid' };
      else if (action === 'rto') clean = { reason:'Customer refusal confirmed by delivery desk' };
      else reject('Invalid action');
      const intent = this.store.intent(conv, action, clean, '');
      this.store.save(id, conv.state, 'writing');
      this.store.event(id, 'operator_write_queued', action);
      await this.apply(intent);
    });
  }
  async poll(key) {
    const client = this.client(key);
    for await (const page of client.ndrPages()) {
      for (const event of page) this.start(key, event);
    }
  }
}
