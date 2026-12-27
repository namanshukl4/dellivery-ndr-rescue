import { readFileSync } from 'node:fs';
import { DEFAULT_TMS, TmsClient } from '../src/tms.js';
import { Store } from '../src/store.js';
import { Workflow } from '../src/workflow.js';
const key = process.env.TMS_API_KEY || JSON.parse(readFileSync('.sandbox-secret.json','utf8').replace(/^\uFEFF/,'')).api_key;
// Creates a fresh sandbox shipment and modifies only that shipment.
const res = await fetch(DEFAULT_TMS + '/v1/sandbox/ndr', { method:'POST',
  headers:{ Authorization:'Bearer '+key, 'Content-Type':'application/json' },
  body:JSON.stringify({ reason_code:'CUSTOMER_NOT_REACHABLE', language:'en', customer_name:'Pilot Test' }) });
if (!res.ok) throw new Error('Sandbox fixture creation failed: ' + res.status);
const created = await res.json();
const awb = created.awb || created.data?.awb;
if (!awb) throw new Error('Sandbox fixture did not return an AWB');
const store = new Store(':memory:'), flow = new Workflow(store);
try {
  const conv = await flow.fromAwb(key,awb);
  await flow.receive(conv.id,'tomorrow evening please');
  await flow.receive(conv.id,'Yes, correct');
  const state = store.get(conv.id);
  const shipment = await new TmsClient(key).request('/v1/shipments/' + encodeURIComponent(awb));
  console.log(JSON.stringify({ status:state.status, shipmentFields:Object.keys(shipment),
    timeline:store.timeline(conv.id).map(x=>x.kind) },null,2));
  if (state.status !== 'resolved') process.exitCode = 1;
} finally { store.close(); }
