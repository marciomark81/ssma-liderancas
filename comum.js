/* Funções compartilhadas entre o app de campo e a administração. */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const EM = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => EM[c]);
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const hoje = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) };
const agoraTxt = () => { const d = new Date(); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) };
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESES_L = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const fMes = m => MESES[+m.slice(5, 7) - 1] + '/' + m.slice(2, 4);
const fData = d => d ? String(d).slice(8, 10) + '/' + String(d).slice(5, 7) + '/' + String(d).slice(2, 4) : '—';
const P = x => Math.round(x * 100) + '%';
const cls = x => x >= 1 ? 'ok' : x >= .7 ? 'warn' : 'bad';
const back = (m, n) => { let y = +m.slice(0, 4), o = +m.slice(5, 7) - n; while (o < 1) { o += 12; y-- } while (o > 12) { o -= 12; y++ } return y + '-' + pad(o) };
const GRAV = ['Alta', 'Média', 'Baixa'], STAT = ['Aberta', 'Em tratamento', 'Fechada'];
const LS = {
  get(k, d = null) { try { const v = localStorage.getItem('ssma.' + k); return v === null ? d : JSON.parse(v) } catch (e) { return d } },
  set(k, v) { try { localStorage.setItem('ssma.' + k, JSON.stringify(v)) } catch (e) { } },
  del(k) { try { localStorage.removeItem('ssma.' + k) } catch (e) { } }
};
const by = (a, id) => (a || []).find(x => x.id === id);
const opts = (arr, sel, blank) => (blank !== undefined ? `<option value="">${esc(blank)}</option>` : '') + arr.map(([v, l]) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(l)}</option>`).join('');
function alvoDe(c, mid, metas) { const o = c.alvos || {}; if (o[mid] !== undefined && o[mid] !== '' && o[mid] !== null) return +o[mid] || 0; return +((by(metas, mid) || {}).alvos || {})[c.funcaoId] || 0 }

/* ---------- servidor ---------- */
const servidorOk = () => !!(window.CONFIG && CONFIG.API_URL && !/COLE_AQUI/.test(CONFIG.API_URL));
async function api(acao, dados = {}, timeout = 30000) {
  if (!servidorOk()) throw Object.assign(new Error('O endereço do servidor ainda não foi configurado (config.js).'), { rede: false });
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeout);
  let r;
  try { r = await fetch(CONFIG.API_URL, { method: 'POST', body: JSON.stringify({ acao, ...dados }), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: ctl.signal, redirect: 'follow' }) }
  catch (e) { throw Object.assign(new Error('Sem conexão com o servidor.'), { rede: true }) }
  finally { clearTimeout(t) }
  let j; try { j = await r.json() } catch (e) { throw Object.assign(new Error('Resposta inválida do servidor.'), { rede: true }) }
  if (!j.ok) throw Object.assign(new Error(j.erro || 'Erro no servidor'), { servidor: true, sessao: /^SESSAO/.test(j.erro || '') });
  return j;
}

/* ---------- banco local (fila offline) ---------- */
const IDB = {
  _db: null,
  open() { return this._db || (this._db = new Promise((ok, er) => { const r = indexedDB.open('ssma', 1); r.onupgradeneeded = () => { r.result.createObjectStore('fila', { keyPath: 'qid', autoIncrement: true }); r.result.createObjectStore('kv') }; r.onsuccess = () => ok(r.result); r.onerror = () => er(r.error) })) },
  async tx(st, modo, f) { const db = await this.open(); return new Promise((ok, er) => { const t = db.transaction(st, modo), s = t.objectStore(st); const req = f(s); t.oncomplete = () => ok(req && req.result); t.onerror = () => er(t.error) }) },
  add(o) { return this.tx('fila', 'readwrite', s => s.add(o)) },
  all() { return this.tx('fila', 'readonly', s => s.getAll()) },
  del(k) { return this.tx('fila', 'readwrite', s => s.delete(k)) },
  put(o) { return this.tx('fila', 'readwrite', s => s.put(o)) },
  get(k) { return this.tx('kv', 'readonly', s => s.get(k)) },
  set(k, v) { return this.tx('kv', 'readwrite', s => s.put(v, k)) }
};

/* ---------- interface ---------- */
let _tt; function toast(m, ms = 3400) { $('.toast')?.remove(); const d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = m; document.body.append(d); clearTimeout(_tt); _tt = setTimeout(() => d.remove(), ms) }
function modal(title, html, mount) {
  closeM(); const o = document.createElement('div'); o.className = 'ov';
  o.innerHTML = `<div class="md" role="dialog" aria-modal="true"><button class="btn s x" data-x>Fechar</button><h3></h3><div class="mb">${html}</div></div>`;
  $('h3', o).textContent = title;
  o.addEventListener('click', e => { if (e.target === o || e.target.closest('[data-x]')) closeM() });
  document.body.append(o); document.body.style.overflow = 'hidden'; mount && mount($('.mb', o)); return o
}
function closeM() { $('.ov')?.remove(); document.body.style.overflow = '' }
function ask(msg, ok = 'Confirmar') {
  return new Promise(res => {
    const o = modal('Confirmar', `<p style="white-space:pre-line"></p><div style="display:flex;gap:10px;justify-content:end;flex-wrap:wrap"><button class="btn" data-n>Cancelar</button><button class="btn p" data-y>${esc(ok)}</button></div>`);
    $('p', o).textContent = msg; $('[data-n]', o).onclick = () => { closeM(); res(false) }; $('[data-y]', o).onclick = () => { closeM(); res(true) }
  })
}
function hb(rows, { max, goal } = {}) {
  if (!rows.length) return '<p class="empty">Sem dados no período.</p>'; const mx = max || Math.max(1, ...rows.map(r => r.v));
  return '<div class="hb">' + rows.map(r => `<div class="hr"><div class="hl">${esc(r.l)}${r.s ? `<small>${esc(r.s)}</small>` : ''}</div><div class="ht${goal ? ' goal' : ''}">${r.parts ? r.parts.map(([v, c]) => v ? `<i class="${c}" style="width:${v / mx * 100}%"></i>` : '').join('') : `<i class="${r.c || ''}" style="width:${Math.min(1, r.v / mx) * 100}%"></i>`}</div><b class="hv">${esc(r.t ?? r.v)}</b></div>`).join('') + '</div>'
}

/* ---------- fotos: reduz, carimba data e hora ---------- */
async function prepararFoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, er) => { const i = new Image(); i.onload = () => ok(i); i.onerror = er; i.src = url });
    const M = 1600, k = Math.min(1, M / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    g.drawImage(img, 0, 0, w, h);
    const txt = agoraTxt(), fs = Math.max(18, Math.round(w / 26));
    g.font = `700 ${fs}px Arial, sans-serif`; const tw = g.measureText(txt).width, pd = Math.round(fs * .45);
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(w - tw - pd * 3, h - fs - pd * 3, tw + pd * 2, fs + pd * 2);
    g.fillStyle = '#ffc20e'; g.textBaseline = 'bottom'; g.fillText(txt, w - tw - pd * 2, h - pd * 2);
    return c.toDataURL('image/jpeg', .72);
  } finally { URL.revokeObjectURL(url) }
}

/* ---------- assinatura desenhada ---------- */
function padAssinatura(canvas, onChange) {
  const g = canvas.getContext('2d'); let des = false, vazio = true, ult = null;
  const ajusta = () => { const r = canvas.getBoundingClientRect(), d = window.devicePixelRatio || 1; const img = vazio ? null : canvas.toDataURL(); canvas.width = r.width * d; canvas.height = r.height * d; g.scale(d, d); g.lineWidth = 2.4; g.lineCap = 'round'; g.strokeStyle = '#111'; if (img) { const i = new Image(); i.onload = () => g.drawImage(i, 0, 0, r.width, r.height); i.src = img } };
  ajusta();
  const pt = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] };
  canvas.onpointerdown = e => { des = true; ult = pt(e); canvas.setPointerCapture(e.pointerId) };
  canvas.onpointermove = e => { if (!des) return; const p = pt(e); g.beginPath(); g.moveTo(...ult); g.lineTo(...p); g.stroke(); ult = p; vazio = false };
  canvas.onpointerup = canvas.onpointercancel = () => { if (des) { des = false; onChange && onChange(vazio ? '' : exporta()) } };
  function exporta() { const c = document.createElement('canvas'); c.width = 480; c.height = 160; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 480, 160); x.drawImage(canvas, 0, 0, 480, 160); return c.toDataURL('image/png') }
  return { limpar() { g.clearRect(0, 0, canvas.width, canvas.height); vazio = true; onChange && onChange('') } };
}

/* ---------- notificações ---------- */
function b64ToU8(b) { const p = '='.repeat((4 - b.length % 4) % 4), s = atob((b + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, c => c.charCodeAt(0)) }
async function ativarNotificacoes(vapid, dados) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error(/iPhone|iPad/.test(navigator.userAgent) ? 'No iPhone, instale o app na tela de início primeiro (Compartilhar › Adicionar à Tela de Início) e ative por lá.' : 'Este navegador não aceita notificações.');
  if (!vapid) throw new Error('O servidor ainda não tem a chave de notificações. Rode a função "configurar" no Apps Script.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('As notificações foram bloqueadas. Libere nas configurações do navegador.');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(vapid) });
  await api('inscrever', { ...dados, sub: sub.toJSON() });
  await guardarCredSW(dados);
  return true;
}
async function guardarCredSW(dados) { try { const c = await caches.open('ssma-cred'); await c.put('/cred', new Response(JSON.stringify({ api: CONFIG.API_URL, ...dados }))) } catch (e) { } }
function registrarSW() { if ('serviceWorker' in navigator) navigator.serviceWorker.register(window.SW_PATH || 'sw.js').catch(() => { }) }
