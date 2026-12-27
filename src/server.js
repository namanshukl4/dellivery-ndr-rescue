import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { Store } from './store.js';
import { Workflow } from './workflow.js';

const root = new URL('../public/', import.meta.url);
const assets = { '/': ['index.html','text/html'], '/app.js': ['app.js','text/javascript'],
  '/style.css': ['style.css','text/css'], '/chat.js': ['chat.js','text/javascript'] };
function safeEqual(a, b) {
  const x = Buffer.from(a || ''), y = Buffer.from(b || '');
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}
function send(res, status, data, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'" });
  res.end(type === 'application/json' ? JSON.stringify(data) : data);
}
async function body(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (Buffer.byteLength(raw) > 20000) { const e = new Error('Body too large'); e.status = 413; throw e; }
  }
  try { return raw ? JSON.parse(raw) : {}; }
  catch { const e = new Error('Invalid JSON'); e.status = 400; throw e; }
}
function requireText(value, max = 2000) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) {
    const e = new Error('Invalid input'); e.status = 400; throw e;
  }
  return value.trim();
}
function localKey() {
  if (process.env.TMS_API_KEY) return process.env.TMS_API_KEY;
  if (existsSync('.sandbox-secret.json')) return JSON.parse(readFileSync('.sandbox-secret.json','utf8').replace(/^\uFEFF/, '')).api_key;
  return '';
}
function brandConfig() {
  return process.env.BRAND_CONFIG_PATH ? JSON.parse(readFileSync(process.env.BRAND_CONFIG_PATH,'utf8')) : {};
}
export function createApp({ store = new Store(process.env.DB_PATH || 'data/rescue.sqlite'), workflow,
  key = localKey(), evalEnabled = process.env.ENABLE_EVAL === 'true',
  opsToken = process.env.OPS_TOKEN || '', webhookSecret = process.env.WEBHOOK_SECRET || '' } = {}) {
  if (process.env.NODE_ENV === 'production' && !opsToken) throw new Error('OPS_TOKEN is required in production');
  workflow ||= new Workflow(store, { brands: brandConfig() });
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const path = url.pathname, method = req.method;
      if (method === 'GET' && assets[path]) {
        const [file, type] = assets[path]; return send(res, 200, readFileSync(new URL(file, root)), type);
      }
      if (method === 'GET' && /^\/chat\/[a-f0-9-]{36}$/.test(path))
        return send(res, 200, readFileSync(new URL('chat.html', root)), 'text/html');
      if (method === 'GET' && path === '/health') return send(res, 200, { ok: true });
      if (path.startsWith('/api/eval/')) {
        if (!evalEnabled) return send(res, 404, { error: 'Not found' });
        if (method === 'POST' && path === '/api/eval/conversations') {
          const input = await body(req);
          const conv = await workflow.fromAwb(requireText(input.tms_api_key, 300), requireText(input.awb, 100));
          return send(res, 200, { conversation_id: conv.id, messages: workflow.messages(conv.id) });
        }
        const match = path.match(/^\/api\/eval\/conversations\/([a-f0-9-]{36})\/messages$/);
        if (method === 'POST' && match) {
          const input = await body(req);
          return send(res, 200, { messages: await workflow.receive(match[1], requireText(input.text)) });
        }
        return send(res, 404, { error: 'Not found' });
      }
      if (method === 'POST' && path === '/api/webhooks/ndr') {
        if (!webhookSecret || !safeEqual(req.headers['x-webhook-secret'], webhookSecret)) return send(res, 401, { error: 'Unauthorized' });
        if (!key) return send(res, 503, { error: 'TMS not configured' });
        const input = await body(req);
        const conv = await workflow.fromAwb(key, requireText(input.awb, 100));
        return send(res, 202, { conversation_id: conv.id });
      }
      const chat = path.match(/^\/api\/chat\/([a-f0-9-]{36})(\/messages)?$/);
      if (chat) {
        const conv = store.get(chat[1]);
        if (!conv) return send(res, 404, { error: 'Not found' });
        if (method === 'GET' && !chat[2]) return send(res, 200, {
          brand: conv.brand, status: conv.status,
          messages: store.messages(conv.id).map(({ role, text }) => ({ role, text }))
        });
        if (method === 'POST' && chat[2]) {
          const input = await body(req);
          await workflow.receive(conv.id, requireText(input.text));
          return send(res, 200, { ok: true });
        }
      }
      if (path.startsWith('/api/ops/')) {
        if (opsToken && !safeEqual(req.headers.authorization, 'Bearer ' + opsToken))
          return send(res, 401, { error: 'Unauthorized' });
        if (method === 'GET' && path === '/api/ops/metrics') {
          const rows = store.db.prepare('SELECT * FROM conversations').all();
          const intents = store.db.prepare("SELECT * FROM intents WHERE status='done'").all();
          const rescued = new Set(intents.filter(i => ['reattempt','address_update','prepaid'].includes(i.action)).map(i => i.conv)).size;
          const resolved = rows.filter(r => r.status === 'resolved').length;
          const durations = rows.filter(r => r.status === 'resolved').map(r => (r.updated-r.created)/60000).sort((a,b) => a-b);
          const median = durations.length ? (durations[Math.floor((durations.length-1)/2)] + durations[Math.floor(durations.length/2)])/2 : null;
          const contacted = store.db.prepare("SELECT COUNT(DISTINCT conv) AS n FROM timeline WHERE kind='contacted'").get().n;
          const cost = contacted * Number(process.env.CONTACT_COST_INR || 1) + intents.length * Number(process.env.WRITE_COST_INR || 2);
          return send(res, 200, { contacted, resolved, rescued, rescuePercent: contacted ? Math.round(100*rescued/contacted) : 0,
            medianMinutes: median === null ? null : Math.round(median), estimatedCostPerRescue: rescued ? +(cost/rescued).toFixed(2) : null });
        }
        if (method === 'GET' && path === '/api/ops/conversations') {
          const status = url.searchParams.get('status') || '', brand = url.searchParams.get('brand') || '';
          const search = (url.searchParams.get('q') || '').toLowerCase();
          const all = store.db.prepare('SELECT id,awb,brand,reason,status,takeover,created,updated FROM conversations ORDER BY updated DESC').all();
          const filtered = all.filter(r => (!status || r.status === status) && (!brand || r.brand === brand) &&
            (!search || [r.awb,r.brand,r.reason].some(x => x.toLowerCase().includes(search))));
          const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
          return send(res, 200, { data: filtered.slice((page-1)*50,page*50), total: filtered.length,
            brands: [...new Set(all.map(r => r.brand))].sort() });
        }
        const match = path.match(/^\/api\/ops\/conversations\/([a-f0-9-]{36})(?:\/(takeover|message|action))?$/);
        if (match) {
          const conv = store.get(match[1]);
          if (!conv) return send(res, 404, { error: 'Not found' });
          if (method === 'GET' && !match[2]) return send(res, 200, { id: conv.id, awb: conv.awb, brand: conv.brand,
            status: conv.status, takeover: !!conv.takeover, messages: store.messages(conv.id), timeline: store.timeline(conv.id) });
          if (method === 'POST' && match[2] === 'takeover') {
            const input = await body(req);
            if (typeof input.enabled !== 'boolean') return send(res, 400, { error: 'Invalid takeover setting' });
            await workflow.serial(conv.id, () => workflow.takeover(conv.id, input.enabled));
            return send(res, 200, { ok: true });
          }
          if (method === 'POST' && match[2] === 'message') {
            const input = await body(req), text = requireText(input.text);
            await workflow.serial(conv.id, () => {
              const fresh = store.get(conv.id);
              if (!fresh.takeover || store.opted(fresh.tenant, fresh.person)) { const e = new Error('Takeover required'); e.status = 409; throw e; }
              store.message(conv.id, 'operator', text); store.event(conv.id, 'operator_message');
            });
            return send(res, 200, { ok: true });
          }
          if (method === 'POST' && match[2] === 'action') {
            const input = await body(req);
            await workflow.operatorAction(conv.id, input.action, input.payload);
            return send(res, 200, { ok: true });
          }
        }
      }
      return send(res, 404, { error: 'Not found' });
    } catch (error) {
      return send(res, error.status || 503, { error: error.status ? error.message : 'Request could not be completed' });
    }
  });
  let polling = false, maintenance = false;
  const poll = async () => {
    if (!key || polling) return;
    polling = true;
    try { await workflow.poll(key); } catch { /* next poll retries */ } finally { polling = false; }
  };
  const maintain = async () => {
    if (maintenance) return;
    maintenance = true;
    try { await workflow.retryDue(); await workflow.reminders(); } catch { /* next cycle retries */ }
    finally { maintenance = false; }
  };
  let timers = [];
  function startJobs() {
    void poll(); void maintain();
    timers = [setInterval(poll, 5*60000), setInterval(maintain, 15000)];
    for (const timer of timers) timer.unref();
  }
  function stopJobs() { for (const timer of timers) clearInterval(timer); }
  return { server, store, workflow, startJobs, stopJobs };
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const app = createApp();
  const port = Number(process.env.PORT || 3000);
  app.server.listen(port, process.env.HOST || '127.0.0.1', () => {
    console.log('Dellivery Rescue listening on port ' + port);
    app.startJobs();
  });
  for (const signal of ['SIGINT','SIGTERM']) process.on(signal, () => {
    app.stopJobs(); app.server.close(() => { app.store.close(); process.exit(0); });
  });
}
