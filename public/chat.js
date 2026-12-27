const id = location.pathname.split('/').pop();
const $ = name => document.getElementById(name);
async function load() {
  try {
    const res = await fetch('/api/chat/' + id);
    if (!res.ok) throw new Error('Chat unavailable.');
    const d = await res.json();
    $('chatBrand').textContent = d.brand + ' delivery support';
    $('chatStatus').textContent = d.status.replaceAll('_',' ');
    const box = $('chatMessages');
    const signature = JSON.stringify(d.messages);
    if (box.dataset.signature !== signature) {
      box.replaceChildren(...d.messages.map(m => {
        const el = document.createElement('div'); el.className = 'bubble ' + m.role; el.textContent=m.text; return el;
      }));
      box.dataset.signature = signature; box.scrollTop = box.scrollHeight;
    }
    $('chatForm').hidden = ['opted_out','resolved','closed','writing'].includes(d.status);
  } catch (e) { $('chatError').textContent = e.message; }
}
$('chatForm').onsubmit = async e => {
  e.preventDefault();
  const input = $('chatInput'), button = $('chatForm').querySelector('button');
  button.disabled = true;
  try {
    const res = await fetch('/api/chat/' + id + '/messages',{ method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({text:input.value}) });
    if (!res.ok) throw new Error('Message could not be sent.');
    input.value=''; $('chatError').textContent=''; await load();
  } catch (err) { $('chatError').textContent=err.message; }
  finally { button.disabled=false; }
};
void load(); setInterval(load,5000);
