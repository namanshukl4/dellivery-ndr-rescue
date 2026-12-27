import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../src/store.js';
import { Workflow } from '../src/workflow.js';
import { calculateMetrics } from '../src/metrics.js';
import { readFileSync } from 'node:fs';

test('impact metrics distinguish confirmed actions from actual freight savings', () => {
  const store = new Store(':memory:');
  try {
    const flow = new Workflow(store);
    const base = {brand:'Test', reason_code:'CUSTOMER_NOT_REACHABLE', customer:{preferred_language:'hi'}};
    const at = Date.now();
    const a = flow.start('key',{...base,ndr_id:'a',awb:'a',attempted_at:new Date(at-20*60000).toISOString()});
    const b = flow.start('key',{...base,ndr_id:'b',awb:'b',attempted_at:new Date(at-60*60000).toISOString()});
    store.db.prepare("UPDATE timeline SET at=? WHERE kind='contacted'").run(at);
    store.message(a.id,'customer','Confirmed');
    const rescue = store.intent(a,'reattempt',{},''); store.finish(rescue.id);
    const refusal = store.intent(b,'rto',{},''); store.finish(refusal.id);
    const m = calculateMetrics(store,{CONTACT_COST_INR:'1',WRITE_COST_INR:'2'});
    assert.equal(m.contacted,2); assert.equal(m.rescued,1); assert.equal(m.rescuePercent,50);
    assert.equal(m.insights.within30Percent,50); assert.equal(m.insights.medianContactMinutes,40);
    assert.equal(m.insights.responsePercent,50); assert.equal(m.insights.languages.hi,2);
    assert.equal(m.insights.potentialFreightMin,150); assert.equal(m.insights.potentialFreightMax,200);
    assert.equal(m.insights.outcomes.rto,1);
  } finally { store.close(); }
});
test('published pilot profile contains consistent aggregate counts', () => {
  const p = JSON.parse(readFileSync(new URL('../public/pilot-profile.json',import.meta.url),'utf8'));
  const sum = counts => Object.values(counts).reduce((a,b)=>a+b,0);
  assert.equal(sum(p.reasons),p.ndrEvents);
  assert.equal(sum(p.languages),p.sampleConversations);
});
