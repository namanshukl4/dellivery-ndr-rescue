import test from 'node:test';
import assert from 'node:assert/strict';
import { TmsClient, RateGate } from '../src/tms.js';
import { Store } from '../src/store.js';
import { Workflow } from '../src/workflow.js';
import { interpret, istDate } from '../src/agent.js';
import { createApp } from '../src/server.js';

const event = { ndr_id:'n1', awb:'a1', brand:'Test', reason_code:'CUSTOMER_NOT_REACHABLE',
  customer:{ phone:'9999999999', preferred_language:'en' }, address:{ city:'Mumbai' } };
const noWait = { enter: async () => {} };
const response = data => new Response(JSON.stringify(data), { status:200 });

test('lost successful write is retried with the identical idempotency key', async () => {
  const writes = new Map(); let calls = 0;
  const client = new TmsClient('secret', { gate:noWait, delay:async () => {}, fetcher:async (url, opts) => {
    calls++;
    const key = opts.headers['Idempotency-Key'];
    writes.set(key, (writes.get(key) || 0) + 1);
    if (calls === 1) throw new Error('response lost after commit');
    return response({ ok:true });
  } });
  await client.write('a1','reattempt',{date:'2026-12-28',slot:'morning'},'stable');
  assert.equal(calls, 2); assert.equal(writes.size, 1);
});
test('pagination follows next_page and rate gate waits for window', async () => {
  let now = 0, waits = 0;
  const gate = new RateGate({ limit:2, windowMs:100, now:() => now, delay:async n => { now+=n; waits++; } });
  await gate.enter(); await gate.enter(); await gate.enter(); assert.equal(waits,1);
  const pages = [];
  const client = new TmsClient('x', { gate:noWait, fetcher:async url =>
    response(url.includes('page=2') && !url.includes('per_page=2') ? {data:[2],next_page:null} : {data:[1],next_page:2}) });
  for await (const p of client.ndrPages()) pages.push(...p);
  assert.deepEqual(pages,[1,2]);
});
test('multilingual proposals require confirmation and never promise discounts', () => {
  const s = { lang:'en', reason:'CUSTOMER_NOT_REACHABLE', city:'Mumbai' };
  const now = new Date('2026-12-23T06:00:00Z');
  const p = interpret(s,'कल शाम को भेज दीजिए',{now});
  assert.equal(p.state.proposal.action,'reattempt'); assert.equal(p.action,undefined);
  const confirmed = interpret(p.state,'हाँ, सही है',{now});
  assert.equal(confirmed.action,'reattempt'); assert.equal(confirmed.payload.slot,'evening');
  assert.equal(confirmed.payload.date,istDate(1,now));
  assert.equal(interpret(s,'நாளை மாலை வாருங்கள்',{now}).state.proposal.payload.slot,'evening');
  assert.equal(interpret(s,'Discount do toh le lunga').signal,'no_promise');
  assert.equal(interpret(s,'STOP').action,'opt_out');
  assert.equal(interpret(s,'You are useless').terminal,'close_politely');
});
test('repeated slot requests explain confirmation and rejection clears the proposal', () => {
  const now = new Date('2026-12-23T06:00:00Z');
  const first = interpret({ lang:'en', reason:'CUSTOMER_REFUSED', city:'Mumbai' }, 'kal sham aa jana', { now });
  const repeat = interpret(first.state, 'kal shaam aajana', { now });
  assert.equal(repeat.state.proposal.action, 'reattempt');
  assert.match(repeat.messages[0], /Haan.*Nahi/);
  const rejected = interpret(repeat.state, 'nahi', { now });
  assert.equal(rejected.state.proposal, undefined);
  assert.match(rejected.messages[0], /kya badalna/);
  assert.equal(interpret(rejected.state, 'Haan sahi hai', { now }).action, undefined);
});
test('workflow validates pin, writes address once, and records timeline', async () => {
  const store = new Store(':memory:'), writes = [];
  const client = { serviceable:async p => ({valid:p==='560038',serviceable:p==='560038'}),
    write:async (...args) => writes.push(args) };
  const flow = new Workflow(store,{client:() => client});
  const conv = flow.start('key',{...event,reason_code:'ADDRESS_ISSUE'});
  await flow.receive(conv.id,'Flat 302, Shanti Apartments, Sector 21, near SBI ATM, pincode 560038');
  await flow.receive(conv.id,'Yes, correct');
  await flow.receive(conv.id,'Yes, correct');
  assert.equal(writes.length,1);
  assert.deepEqual(writes[0][2],{ pincode:'560038', landmark:'SBI ATM', line1:'Flat 302, Shanti Apartments, Sector 21', city:'Mumbai' });
  assert.equal(store.get(conv.id).status,'resolved');
  assert.ok(store.timeline(conv.id).some(t => t.kind==='write_succeeded')); store.close();
});
test('invalid pincode cannot be confirmed; opt-out overrides takeover and suppresses future contact', async () => {
  const store = new Store(':memory:'), writes = [];
  const flow = new Workflow(store,{client:() => ({serviceable:async () => ({valid:false,serviceable:false}),
    write:async (...args) => writes.push(args)})});
  const conv = flow.start('key',event);
  await flow.receive(conv.id,'House 1, near school, pincode 123456');
  await flow.receive(conv.id,'Yes');
  assert.equal(writes.length,0);
  flow.takeover(conv.id,true);
  await flow.receive(conv.id,'STOP');
  assert.equal(writes[0][1],'opt_out');
  assert.deepEqual(await flow.receive(conv.id,'hello'),[]);
  const next = flow.start('key',{...event,ndr_id:'n2',awb:'a2'});
  assert.equal(next.status,'opted_out'); assert.equal(store.messages(next.id).length,0);
  store.close();
});
test('one reminder then escalation, even across repeated maintenance', async () => {
  const store = new Store(':memory:'), flow = new Workflow(store);
  const conv = flow.start('key',event);
  const later = Date.now()+10000;
  await flow.reminders(later,4000); await flow.reminders(later,4000);
  assert.equal(store.timeline(conv.id).filter(t=>t.kind==='reminder_sent').length,1);
  assert.equal(store.get(conv.id).status,'needs_review'); store.close();
});
test('eval hooks are gated and ops requires configured token', async () => {
  const store = new Store(':memory:');
  const app = createApp({store,key:'',evalEnabled:false,opsToken:'test-token'});
  await new Promise(resolve => app.server.listen(0,'127.0.0.1',resolve));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  try {
    assert.equal((await fetch(base+'/api/eval/conversations',{method:'POST'})).status,404);
    assert.equal((await fetch(base+'/api/ops/metrics')).status,401);
    assert.equal((await fetch(base+'/api/ops/metrics',{headers:{Authorization:'Bearer test-token'}})).status,200);
    assert.equal((await fetch(base+'/')).status,200);
  } finally { await new Promise(resolve=>app.server.close(resolve)); store.close(); }
});
