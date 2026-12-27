import { readFileSync, writeFileSync } from 'node:fs';
const read = file => readFileSync(file,'utf8').trim().split(/\r?\n/).map(JSON.parse);
const events = read('pilot/ndr_events.jsonl');
const conversations = read('pilot/sample_conversations.jsonl');
function counts(rows, key) {
  const result = {};
  for (const row of rows) result[row[key]] = (result[row[key]] || 0) + 1;
  return result;
}
// Aggregate counts only. No shipment identifiers, messages, addresses or phone numbers.
const profile = {
  source:'Dellivery pilot pack v1.1',
  ndrEvents:events.length, sampleConversations:conversations.length,
  reasons:counts(events,'reason_code'), languages:counts(conversations,'language')
};
writeFileSync('public/pilot-profile.json',JSON.stringify(profile,null,2) + '\n');
