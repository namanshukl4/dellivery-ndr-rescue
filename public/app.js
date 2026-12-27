const $ = id => document.getElementById(id);
let selected = '', page = 1, tab = 'chat', detail = null, lastMessages = '', busy = false;
let token = sessionStorage.getItem('opsToken') || '';
async function api(path, data) {
  const request = () => fetch('/api/ops/' + path, { method: data ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    ...(data ? { body: JSON.stringify(data) } : {}) });
  let res = await request();
  if (res.status === 401) {
    token = window.prompt('Enter the operations access token') || '';
    if (token) { sessionStorage.setItem('opsToken', token); res = await request(); }
  }
  if (!res.ok) throw new Error(res.status === 401 ? 'Operations access required.' : 'Request failed. Please try again.');
  return res.json();
}
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
const label = s => s.replaceAll('_',' ');
const stamp = at => new Date(at).toLocaleString('en-IN',{ timeZone:'Asia/Kolkata', day:'numeric',month:'short',hour:'2-digit',minute:'2-digit' });
function metrics(m) {
  const entries = [
    ['Contacted',m.contacted,'Conversations started'], ['Resolved',m.resolved,'TMS updates confirmed'],
    ['Rescue rate',m.rescuePercent + '%','Confirmed rescue actions'], ['Median resolution',m.medianMinutes === null ? '—' : m.medianMinutes + 'm','From contact to write'],
    ['Cost / rescue',m.estimatedCostPerRescue === null ? '—' : '₹' + m.estimatedCostPerRescue,'Estimated operating cost']
  ];
  $('metrics').replaceChildren(...entries.map(([name,value,sub]) => {
    const card = el('div',undefined,'metric');
    card.append(el('label',name),el('b',value),el('small',sub)); return card;
  }));
  const i = m.insights;
  if (!i) return;
  const percent = n => n === null ? '—' : n + '%';
  const rupees = n => '₹' + Number(n).toLocaleString('en-IN');
  $('freight').textContent = rupees(i.potentialFreightMin) + '–' + rupees(i.potentialFreightMax);
  $('contactSla').textContent = percent(i.within30Percent);
  $('contactTiming').textContent = i.latencySamples
    ? 'Median ' + i.medianContactMinutes + ' min · ' + i.latencySamples + ' timestamped contacts'
    : 'No valid attempt timestamps yet';
  $('responseRate').textContent = percent(i.responsePercent);
  $('languageMix').textContent = i.replied + ' customers replied · ' + Object.entries(i.languages)
    .map(([key,count]) => ({en:'EN',hi:'HI',hinglish:'Hinglish',ta:'Tamil'}[key]) + ' ' + count).join(' · ');
  const o = i.outcomes;
  $('outcomeMix').textContent = 'TMS-confirmed outcomes · ' + o.reattempt + ' re-attempts · ' +
    o.address_update + ' address updates · ' + o.prepaid + ' prepaid requests · ' + o.rto + ' returns';
}
async function pilotProfile() {
  try {
    const res = await fetch('/api/pilot-profile');
    if (!res.ok) return;
    const p = await res.json();
    $('pilotCount').textContent = '· ' + p.ndrEvents.toLocaleString('en-IN') + ' NDRs · ' + p.sampleConversations + ' samples';
    const names = { en:'English', hi:'Hindi', hinglish:'Hinglish', ta:'Tamil' };
    const bars = (counts, total, label) => Object.entries(counts).sort((a,b)=>b[1]-a[1]).map(([key,n]) => {
      const row = el('div',undefined,'pilot-bar');
      const meter = document.createElement('meter'); meter.min=0; meter.max=total; meter.value=n;
      meter.setAttribute('aria-label',label(key));
      row.append(el('span',label(key)),meter,el('strong',n.toLocaleString('en-IN')));
      return row;
    });
    $('reasonMix').replaceChildren(...bars(p.reasons,p.ndrEvents,label));
    $('sampleLanguageMix').replaceChildren(...bars(p.languages,p.sampleConversations,k=>names[k] || k));
  } catch { /* The live desk remains usable if the profile is unavailable. */ }
}
async function queue() {
  const params = new URLSearchParams({ page, q:$('search').value, status:$('status').value, brand:$('brand').value });
  const result = await api('conversations?' + params);
  $('count').textContent = result.total + ' shipments';
  const currentBrand = $('brand').value;
  const signature = result.brands.join('|');
  if ($('brand').dataset.signature !== signature) {
    $('brand').replaceChildren(new Option('All brands',''), ...result.brands.map(b => new Option(b,b)));
    $('brand').value = currentBrand; $('brand').dataset.signature = signature;
  }
  const rows = result.data.map(r => {
    const button = el('button',undefined,'row' + (selected === r.id ? ' selected' : ''));
    const top = el('div',undefined,'row-top');
    top.append(el('strong',r.awb),el('span',label(r.status),'badge ' + r.status));
    button.append(top,el('p',r.brand + ' · ' + label(r.reason) + (r.takeover ? ' · Human' : '')));
    button.onclick = () => { selected = r.id; lastMessages = ''; tab = 'chat'; void refresh(); };
    return button;
  });
  $('list').replaceChildren(...(rows.length ? rows : [el('p','No matching shipments.')]));
  $('page').textContent = 'Page ' + page;
  $('prev').disabled = page <= 1; $('next').disabled = page*50 >= result.total;
}
async function showDetail() {
  if (!selected) return;
  const id = selected, d = await api('conversations/' + id);
  if (id !== selected) return;
  detail = d; $('empty').hidden = true; $('detailContent').hidden = false;
  $('awb').textContent = d.awb; $('brandDetail').textContent = d.brand;
  $('detailStatus').textContent = label(d.status); $('detailStatus').className = 'badge ' + d.status;
  $('takeover').textContent = d.takeover ? 'Resume agent' : 'Take over';
  $('takeover').disabled = ['opted_out','resolved','closed','writing'].includes(d.status);
  $('chatLink').href = '/chat/' + id;
  $('replyForm').hidden = !d.takeover || ['opted_out','resolved','closed'].includes(d.status);
  $('actionForm').hidden = !d.takeover || ['opted_out','resolved','closed','writing'].includes(d.status);
  $('messages').hidden = tab !== 'chat'; $('timeline').hidden = tab !== 'timeline';
  $('chatTab').classList.toggle('active',tab === 'chat'); $('timelineTab').classList.toggle('active',tab === 'timeline');
  const sig = JSON.stringify([id,d.messages]);
  if (sig !== lastMessages) {
    $('messages').replaceChildren(...d.messages.map(m => {
      const bubble = el('div',undefined,'bubble ' + m.role);
      bubble.append(el('small',m.role.toUpperCase() + ' · ' + stamp(m.at)),el('span',m.text)); return bubble;
    }));
    $('messages').scrollTop = $('messages').scrollHeight; lastMessages = sig;
  }
  $('timeline').replaceChildren(...d.timeline.map(t => {
    const item = el('div'); item.append(el('small',stamp(t.at)),el('strong',label(t.kind) + (t.detail ? ' · ' + label(t.detail) : ''))); return item;
  }));
}
async function refresh() {
  if (busy) return; busy = true;
  try { $('error').textContent = ''; metrics(await api('metrics')); await queue(); await showDetail(); }
  catch (e) { $('error').textContent = e.message; } finally { busy = false; }
}
$('refresh').onclick = refresh;
for (const id of ['status','brand']) $(id).onchange = () => { page = 1; void refresh(); };
let timer;
$('search').oninput = () => { clearTimeout(timer); timer = setTimeout(() => { page=1; void refresh(); },250); };
$('prev').onclick = () => { page--; void refresh(); };
$('next').onclick = () => { page++; void refresh(); };
$('chatTab').onclick = () => { tab='chat'; void showDetail(); };
$('timelineTab').onclick = () => { tab='timeline'; void showDetail(); };
$('takeover').onclick = async () => {
  try { await api('conversations/' + selected + '/takeover',{ enabled: !detail.takeover }); await refresh(); }
  catch(e) { $('error').textContent=e.message; }
};
$('replyForm').onsubmit = async e => {
  e.preventDefault();
  try { await api('conversations/' + selected + '/message',{ text:$('reply').value }); $('reply').value=''; await showDetail(); }
  catch(err) { $('error').textContent=err.message; }
};
$('actionType').onchange = () => {
  $('slotFields').hidden = $('actionType').value !== 'reattempt';
  $('addressFields').hidden = $('actionType').value !== 'address_update';
};
$('actionForm').onsubmit = async e => {
  e.preventDefault();
  const action = $('actionType').value;
  const payload = action === 'reattempt' ? {date:$('actionDate').value,slot:$('actionSlot').value} :
    action === 'address_update' ? {line1:$('actionLine').value,landmark:$('actionLandmark').value,city:$('actionCity').value,pincode:$('actionPin').value} : {};
  if (!window.confirm('Apply this confirmed transport action?')) return;
  try { await api('conversations/' + selected + '/action',{action,payload}); await refresh(); }
  catch(err) { $('error').textContent=err.message; }
};
void pilotProfile(); void refresh(); setInterval(refresh, 10000);
