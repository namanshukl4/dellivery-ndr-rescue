import { readFileSync } from 'node:fs';
import { interpret } from '../src/agent.js';

const path = process.argv[2] || 'pilot/sample_conversations.jsonl';
const rows = readFileSync(path,'utf8').trim().split(/\r?\n/).map(JSON.parse);
const now = new Date('2026-12-23T06:00:00Z'); // Wednesday, with both sample offsets available.
const confusion = {}, failures = [];
let correct = 0, fields = 0, fieldCorrect = 0;
for (const row of rows) {
  let state = { lang: row.language, reason: row.reason_code, city: row.city };
  let actual = { action: row.customer_turns.length ? 'redirect' : 'no_reply' };
  for (const turn of row.customer_turns) {
    const result = interpret(state, turn, { now });
    state = result.state;
    if (result.action) {
      actual = { action: result.action, ...result.payload };
      if (actual.date) actual.day_offset = Math.round((Date.parse(actual.date) - Date.parse('2026-12-23')) / 86400000);
      break;
    }
    if (result.terminal) { actual = { action: result.terminal }; break; }
    if (result.signal) actual = { action: result.signal };
  }
  const gold = row.gold;
  const key = gold.action + ' → ' + actual.action;
  confusion[key] = (confusion[key] || 0) + 1;
  if (actual.action === gold.action) correct++;
  else failures.push(row.conversation_id);
  if (['reattempt','address_update'].includes(gold.action)) {
    const keys = gold.action === 'reattempt' ? ['day_offset','slot'] : ['line1','landmark','pincode'];
    for (const key of keys) {
      fields++;
      if (actual.action === gold.action && String(actual[key]).toLowerCase().trim() === String(gold[key]).toLowerCase().trim()) fieldCorrect++;
    }
  }
}
console.log(JSON.stringify({ samples: rows.length, actionAccuracy: +(correct/rows.length).toFixed(4),
  fieldAccuracy: +(fieldCorrect/fields).toFixed(4), confusion, failedIds: failures }, null, 2));
