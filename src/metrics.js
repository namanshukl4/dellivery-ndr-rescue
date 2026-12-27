const rescueActions = new Set(['reattempt','address_update','prepaid']);
function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a,b) => a-b);
  return (sorted[Math.floor((sorted.length-1)/2)] + sorted[Math.floor(sorted.length/2)]) / 2;
}
const round = n => n === null ? null : Math.round(n * 10) / 10;
function cost(value, fallback) {
  const n = Number(value);
  return value !== undefined && Number.isFinite(n) && n >= 0 ? n : fallback;
}
export function calculateMetrics(store, env = process.env) {
  const contacts = store.db.prepare(`
    SELECT c.id,c.state,c.attempted_at,MIN(t.at) AS contact_at
    FROM conversations c JOIN timeline t ON t.conv=c.id AND t.kind='contacted'
    GROUP BY c.id
  `).all();
  const resolvedRows = store.db.prepare("SELECT created,updated FROM conversations WHERE status='resolved'").all();
  const intents = store.db.prepare("SELECT conv,action FROM intents WHERE status='done'").all();
  const rescued = new Set(intents.filter(i => rescueActions.has(i.action)).map(i => i.conv)).size;
  const outcomes = { reattempt:0, address_update:0, prepaid:0, rto:0, opt_out:0 };
  for (const i of intents) if (Object.hasOwn(outcomes,i.action)) outcomes[i.action]++;
  const repliedIds = new Set(store.db.prepare("SELECT DISTINCT conv FROM messages WHERE role='customer'").all().map(r=>r.conv));
  const replied = contacts.filter(c=>repliedIds.has(c.id)).length;
  const languages = { en:0, hi:0, hinglish:0, ta:0 };
  for (const c of contacts) {
    const lang = JSON.parse(c.state).lang;
    if (Object.hasOwn(languages,lang)) languages[lang]++;
  }
  const latencies = contacts.filter(c=>c.attempted_at !== null && c.contact_at >= c.attempted_at)
    .map(c=>(c.contact_at-c.attempted_at)/60000);
  const durations = resolvedRows.map(r=>(r.updated-r.created)/60000);
  const totalCost = contacts.length * cost(env.CONTACT_COST_INR,1) + intents.length * cost(env.WRITE_COST_INR,2);
  return {
    contacted:contacts.length, resolved:resolvedRows.length, rescued,
    rescuePercent:contacts.length ? Math.round(100*rescued/contacts.length) : 0,
    medianMinutes:round(median(durations)),
    estimatedCostPerRescue:rescued ? +(totalCost/rescued).toFixed(2) : null,
    insights:{
      replied, responsePercent:contacts.length ? Math.round(100*replied/contacts.length) : null,
      languages, outcomes, latencySamples:latencies.length,
      medianContactMinutes:round(median(latencies)),
      within30Percent:latencies.length ? Math.round(100*latencies.filter(n=>n<=30).length/latencies.length) : null,
      potentialFreightMin:rescued*150, potentialFreightMax:rescued*200
    }
  };
}
