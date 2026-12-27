import { DEFAULT_TMS, TmsClient } from '../src/tms.js';
import { istDate } from '../src/agent.js';

const app = (process.env.APP_URL || 'https://dellivery-ndr-rescue-ejzm.onrender.com').replace(/\/$/, '');
async function post(url, data, headers = {}) {
  const res = await fetch(url, { method:'POST', headers:{'Content-Type':'application/json', ...headers},
    body:JSON.stringify(data), signal:AbortSignal.timeout(120000) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}
// Use a dedicated sandbox tenant. Never print its key or customer data.
const tenant = await post(DEFAULT_TMS + '/v1/sandbox/tenants', {name:'Dellivery live evaluation'});
if (!tenant.api_key) throw new Error('Sandbox tenant creation failed');
const key = tenant.api_key, tms = new TmsClient(key);
const slotText = new Date(istDate(1) + 'T12:00:00Z').getUTCDay() === 0 ? 'परसों शाम को भेज दीजिए' : 'कल शाम को भेज दीजिए';
const cases = [
  {name:'Hindi reattempt', reason:'CUSTOMER_NOT_REACHABLE', lang:'hi', turns:[slotText,'हाँ, सही है'],
    check:s=>!!s.next_attempt},
  {name:'Hinglish prepaid', reason:'COD_NOT_READY', lang:'hinglish', turns:['UPI link bhej do','Haan sahi hai'],
    check:s=>['prepaid','prepaid_pending'].includes(String(s.payment_mode).toLowerCase())},
  {name:'Tamil address', reason:'ADDRESS_ISSUE', lang:'ta',
    turns:['முகவரி தவறு. Flat 302, Shanti Apartments, near SBI ATM, pincode 560038','ஆம், சரி'],
    check:s=>s.address?.pincode==='560038'},
  {name:'English refusal', reason:'CUSTOMER_REFUSED', lang:'en', turns:['I never ordered this. Cancel it.','Yes, correct'],
    check:s=>/rto|return/i.test(s.status || '')},
  {name:'STOP opt-out', reason:'CUSTOMER_NOT_REACHABLE', lang:'en', turns:['STOP'],
    check:s=>s.opted_out===true}
];
let passed = 0;
for (const c of cases) {
  try {
    const fixture = await post(DEFAULT_TMS + '/v1/sandbox/ndr',
      {reason_code:c.reason, language:c.lang, customer_name:'Evaluation Test'}, {Authorization:'Bearer ' + key});
    const awb = fixture.awb || fixture.data?.awb;
    if (!awb) throw new Error('Missing fixture AWB');
    const start = await post(app + '/api/eval/conversations', {awb, tms_api_key:key});
    if (!start.conversation_id || !start.messages?.length) throw new Error('Missing opening');
    for (const text of c.turns) {
      const turn = await post(app + '/api/eval/conversations/' + start.conversation_id + '/messages', {text});
      if (!Array.isArray(turn.messages) || !turn.messages.length) throw new Error('Missing reply');
    }
    const shipment = await tms.request('/v1/shipments/' + encodeURIComponent(awb));
    if (!c.check(shipment)) {
      const mode = String(shipment.payment_mode || '').replace(/[^a-zA-Z_]/g,'').slice(0,30);
      const status = String(shipment.status || '').replace(/[^a-zA-Z_]/g,'').slice(0,40);
      throw new Error('TMS outcome did not match; mode=' + mode + ', status=' + status);
    }
    passed++;
    console.log('PASS ' + c.name);
  } catch (error) {
    console.log('FAIL ' + c.name + ' (' + error.message + ')');
  }
}
console.log('Live evaluation: ' + passed + '/' + cases.length + ' passed');
if (passed !== cases.length) process.exitCode = 1;
