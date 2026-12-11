/* App de campo: líderes registram inspeções, relatos e atividades. Funciona sem internet. */
{
const A = { rasc: {}, init: LS.get('init'), user: LS.get('user'), meus: LS.get('meus'), locais: LS.get('locais', []), fila: [], view: 'home', draft: null, saved: null, sync: false, erroSync: '', pin: '', loginId: null, busca: '', deferred: null, lidos: LS.get('lidos', []) };
const V = $('#v');
const metasOrd = () => [...(A.init?.metas || [])].sort((a, b) => (a.ordem ?? 99) - (b.ordem ?? 99));
const fm = id => by(A.init?.formularios, id);
const eu = () => by(A.init?.colaboradores, A.user?.id) || { id: A.user?.id, nome: A.user?.nome || '', funcaoId: '', alvos: {} };
const nFun = id => by(A.init?.funcoes, id)?.nome || '';
const mesAtual = () => hoje().slice(0, 7);
const alvo = mid => alvoDe(eu(), mid, A.init?.metas);
const cred = () => ({ colab: A.user.id, token: A.user.token });

/* ---------- contagens (servidor + o que ainda não subiu) ---------- */
function contagem(mes = mesAtual()) {
  const c = { ...(mes === (A.meus?.mes || mesAtual()) ? A.meus?.contagem || {} : {}) }, ids = new Set(A.meus?.ids || []);
  for (const r of A.locais) if (!ids.has(r.id) && r.data.startsWith(mes) && r.colab === A.user?.id) c[r.metaId] = (c[r.metaId] || 0) + 1;
  for (const id of cancelados()) { const r = (A.meus?.registros || []).find(x => x.id === id); if (r && String(r.data).startsWith(mes) && c[r.metaId] > 0) c[r.metaId]-- }
  return c;
}
function meusDesvios() {
  const ids = new Set(A.meus?.ids || []), st = LS.get('stLocal', {});
  const loc = A.locais.filter(r => !ids.has(r.id) && r.colab === A.user?.id).flatMap(r => r.achados.map(a => ({ id: a.id, data: r.data, formulario: r.formTitulo, setor: r.setor, item: a.texto, categoria: a.cat, gravidade: a.grav, acao: a.acao, responsavel: a.resp, prazo: a.prazo, status: 'Aberta', local: true })));
  const cx = cancelados();
  return [...loc, ...(A.meus?.desvios || []).filter(d => !cx.has(d.registroId))].map(d => st[d.id] ? { ...d, status: st[d.id] } : d).filter(d => d.status !== 'Fechada');
}
function situacao() {
  const s = A.meus?.situacao; if (!s) return { atrasos: [], vencidas: [] }; const c = contagem(), h = hoje();
  return { atrasos: s.atrasos.map(a => ({ ...a, real: c[a.metaId] || 0 })).filter(a => a.real < a.esperado), vencidas: meusDesvios().filter(d => d.prazo && d.prazo < h) };
}
const naoLidos = () => (A.meus?.avisos || []).filter(a => !A.lidos.includes(a.id)).length;

/* ---------- servidor e fila ---------- */
async function carregarInit() { try { const r = await api('init'); delete r.ok; A.init = r; LS.set('init', r) } catch (e) { if (!A.init) throw e } }
async function carregarMeus() { if (!A.user) return; try { const r = await api('meus', { ...cred(), mes: mesAtual() }); r.mes = mesAtual(); A.meus = r; LS.set('meus', r); const ids = new Set(r.ids); LS.set('cancLocal', LS.get('cancLocal', []).filter(x => ids.has(x))); A.locais = A.locais.filter(x => !ids.has(x.id)); LS.set('locais', A.locais); const st = LS.get('stLocal', {}); for (const d of r.desvios) if (st[d.id] && st[d.id] === d.status) delete st[d.id]; LS.set('stLocal', st) } catch (e) { if (e.sessao) sair(true) } }
async function enfileirar(acao, dados) { await IDB.add({ acao, dados, colab: A.user.id, token: A.user.token, quando: Date.now() }); A.fila = await IDB.all() }
async function sincronizar() {
  if (A.sync || !A.user || !servidorOk()) return; A.sync = true; A.erroSync = ''; pinta();
  try {
    const fila = (await IDB.all()).sort((a, b) => a.qid - b.qid);
    for (const it of fila) {
      try { await api(it.acao, { ...it.dados, colab: it.colab, token: it.token }, 60000); await IDB.del(it.qid) }
      catch (e) { if (e.rede) break; if (e.sessao) { A.erroSync = 'Sessão expirada: entre de novo com o seu PIN para enviar.'; break } it.erro = e.message; await IDB.put(it); A.erroSync = e.message; break }
    }
    A.fila = await IDB.all(); await carregarMeus();
  } finally { A.sync = false; pinta() }
}
addEventListener('online', sincronizar); setInterval(() => { if (navigator.onLine && A.fila.length) sincronizar() }, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && navigator.onLine) sincronizar() });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); A.deferred = e });

/* ---------- topo ---------- */
function topo() {
  const t = $('#topActs');
  if (!A.user) { t.innerHTML = ''; $('#sub').textContent = 'Metas, inspeções e plano de ação'; return }
  const n = naoLidos();
  t.innerHTML = `<button class="ib" data-act="avisos" aria-label="Avisos">Avisos${n ? `<span class="bd">${n}</span>` : ''}</button><button class="ib" data-act="menu" aria-label="Menu">Menu</button>`;
  $('#sub').textContent = eu().nome + (nFun(eu().funcaoId) ? ' · ' + nFun(eu().funcaoId) : '');
}
function barraStatus() {
  const on = navigator.onLine, n = A.fila.length;
  return `<div class="status"><span class="dot ${on ? '' : 'off'}"></span><span>${on ? 'Conectado' : 'Sem internet — os registros ficam guardados no celular'}</span>${n ? `<b style="margin-left:auto">${n} envio${n > 1 ? 's' : ''} pendente${n > 1 ? 's' : ''}</b>${on ? `<button class="btn s" data-act="sync">${A.sync ? 'Enviando…' : 'Enviar agora'}</button>` : ''}` : ''}</div>${A.erroSync ? `<div class="note bad"><div class="r"><span>Não foi possível enviar: ${esc(A.erroSync)}</span>${/PIN/.test(A.erroSync) ? '<button class="btn s" data-act="relogin">Entrar de novo</button>' : '<button class="btn s" data-act="descartar">Descartar o item com erro</button>'}</div></div>` : ''}`;
}

/* ---------- login ---------- */
function vLogin() {
  if (!A.init && A.carregando) return '<p class="empty">Carregando a lista de pessoas…<br><small>No primeiro acesso do dia pode levar alguns segundos.</small></p>';
  if (!A.init) return `<div class="form"><div class="pn"><h3>Primeiro acesso</h3><p>Conecte o celular à internet para baixar a lista de pessoas e os formulários. Depois o app funciona mesmo sem sinal.</p><button class="btn p" data-act="recarregar">Tentar de novo</button></div></div>`;
  if (A.loginId) {
    const c = by(A.init.colaboradores, A.loginId);
    return `<div class="form" style="max-width:420px"><button class="btn s" data-act="voltarLogin">‹ Trocar nome</button><h2 style="font-size:32px;margin:14px 0 4px">${esc(c?.nome)}</h2><p style="color:var(--mut);margin:0">Digite o seu PIN de 4 números. Quem entrega o PIN é a coordenação de SSMA.</p>
      <div class="pin">${[0, 1, 2, 3].map(i => `<i class="${i < A.pin.length ? 'f' : ''}"></i>`).join('')}</div>
      <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(k => k === '' ? '<span></span>' : `<button data-act="pin" data-v="${k}" aria-label="${k === '⌫' ? 'Apagar' : k}">${k}</button>`).join('')}</div></div>`;
  }
  const lista = [...A.init.colaboradores].sort((a, b) => a.nome.localeCompare(b.nome)).filter(c => !A.busca || c.nome.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').includes(A.busca));
  return `<div class="form" style="max-width:520px"><h2 style="font-size:34px;margin-bottom:6px">Quem é você?</h2><p style="color:var(--mut);margin:0 0 12px">Toque no seu nome.</p>
    <input id="busca" placeholder="Buscar nome" value="${esc(A.busca)}" style="margin-bottom:12px" autocomplete="off">
    <div class="names">${lista.map(c => `<button data-act="escolher" data-v="${esc(c.id)}">${esc(c.nome)}<small>${esc(nFun(c.funcaoId))}</small></button>`).join('') || '<p class="empty">Nenhum nome encontrado.</p>'}</div></div>`;
}
async function digitarPin(k) {
  if (k === '⌫') A.pin = A.pin.slice(0, -1); else if (A.pin.length < 4) A.pin += k;
  pinta();
  if (A.pin.length === 4) {
    try { const r = await api('login', { colab: A.loginId, pin: A.pin }); A.user = { id: A.loginId, nome: r.nome, token: r.token }; LS.set('user', A.user); A.pin = ''; A.loginId = null; A.view = 'home'; pinta(); await guardarCredSW(cred()); await carregarMeus(); pinta(); sincronizar(); if (!LS.get('tourVisto')) tour(0) }
    catch (e) { A.pin = ''; pinta(); toast(e.rede ? 'Sem internet: o primeiro acesso precisa de conexão.' : e.message) }
  }
}
function sair(expirou) { A.user = null; LS.del('user'); LS.del('meus'); A.meus = null; A.view = 'home'; pinta(); if (expirou) toast('Entre de novo com o seu PIN.') }

/* ---------- início ---------- */
function vHome() {
  const c = contagem(), M = metasOrd(), mine = M.filter(m => alvo(m.id) > 0), s = situacao(), d = meusDesvios(), mes = mesAtual();
  const tot = mine.reduce((t, m) => ({ p: t.p + alvo(m.id), r: t.r + Math.min(alvo(m.id), c[m.id] || 0) }), { p: 0, r: 0 });
  const late = new Set(s.atrasos.map(a => a.metaId));
  return barraStatus() + (s.atrasos.length ? `<div class="note bad"><b>Atenção:</b> ${s.atrasos.length === 1 ? 'uma meta está' : s.atrasos.length + ' metas estão'} abaixo do esperado até hoje: ${s.atrasos.map(a => esc(a.meta) + ` (${a.real} de ${a.esperado})`).join('; ')}.</div>` : '')
    + (s.vencidas.length ? `<div class="note bad"><div class="r"><span><b>${s.vencidas.length}</b> ${s.vencidas.length === 1 ? 'ação vencida' : 'ações vencidas'} no plano de ação.</span><button class="btn s" data-act="ir" data-v="acoes">Ver</button></div></div>` : '')
    + (meusRasc().length ? `<div class="note"><div class="r"><span><b>${meusRasc().length}</b> ${meusRasc().length === 1 ? 'rascunho ainda não enviado' : 'rascunhos ainda não enviados'}.</span><button class="btn s" data-act="meus">Ver</button></div></div>` : '')
    + `<div class="form"><button class="btn p big" data-act="novo">+ Novo registro</button><button class="btn big" data-act="meus" style="margin-top:10px">Meus registros (${todosMeus().length}${meusRasc().length ? ' + ' + meusRasc().length + ' rascunho' + (meusRasc().length > 1 ? 's' : '') : ''})</button>
    <div class="bar1" style="margin:22px 0 10px"><h2>Minhas metas de ${MESES_L[+mes.slice(5) - 1]}</h2><span class="num" style="font-size:30px">${tot.p ? P(tot.r / tot.p) : '—'}</span></div>
    ${mine.map(m => { const a = alvo(m.id), r = c[m.id] || 0; return `<button class="meta ${r >= a ? 'done' : late.has(m.id) ? 'late' : ''}" data-act="novo" data-v="${esc(m.id)}"><span>${esc(m.titulo)}</span><b>${r} de ${a}</b><span class="ht"><i class="${r >= a ? 'ok' : late.has(m.id) ? 'bad' : ''}" style="width:${Math.min(1, r / a) * 100}%"></i></span></button>` }).join('') || '<p class="empty">Você não tem metas cadastradas. Fale com a coordenação de SSMA.</p>'}
    <div class="bar1" style="margin:22px 0 10px"><h2>Plano de ação</h2><button class="btn s" data-act="ir" data-v="acoes">Ver tudo (${d.length})</button></div>
    ${d.slice(0, 3).map(cardDesvio).join('') || '<p class="empty">Nenhuma ação pendente dos seus registros.</p>'}</div>`;
}
function cardDesvio(d) {
  const v = d.prazo && d.prazo < hoje();
  return `<div class="card ${v ? 'venc' : ''}"><div class="t">${esc(d.item || 'Desvio')}</div><div><span class="chip ${esc(d.gravidade)}">${esc(d.gravidade || 'Média')}</span><span class="chip">${esc(d.categoria || '')}</span>${d.setor ? `<span class="chip">${esc(d.setor)}</span>` : ''}</div>
  <div class="m">Ação: ${esc(d.acao || 'não definida')} · Resp.: ${esc(d.responsavel || '—')} · Prazo: <b style="color:${v ? 'var(--bad)' : 'inherit'}">${fData(d.prazo)}</b></div><div class="m">${esc(d.formulario || '')} · ${fData(d.data)}${d.local ? ' · aguardando envio' : ''}</div>
  <label class="f" style="margin-top:8px">Situação<select data-act="st" data-v="${esc(d.id)}" ${d.local ? 'disabled' : ''}>${opts(STAT.map(s => [s, s]), d.status || 'Aberta')}</select></label></div>`;
}
function vAcoes() { const d = meusDesvios().sort((a, b) => (a.prazo || '9').localeCompare(b.prazo || '9')); return barraStatus() + `<div class="form"><button class="btn s" data-act="ir" data-v="home">‹ Início</button><h2 style="font-size:34px;margin:12px 0">Plano de ação (${d.length})</h2><p style="color:var(--mut);margin-top:0">Desvios dos seus registros que ainda não foram fechados. Ao corrigir, mude para “Fechada”.</p>${d.map(cardDesvio).join('') || '<p class="empty">Nada pendente.</p>'}</div>` }
function vAvisos() {
  const L = [...(A.meus?.avisos || [])].reverse(); A.lidos = [...new Set([...A.lidos, ...L.map(a => a.id)])].slice(-300); LS.set('lidos', A.lidos);
  return `<div class="form"><button class="btn s" data-act="ir" data-v="home">‹ Início</button><h2 style="font-size:34px;margin:12px 0">Avisos</h2>${L.map(a => `<div class="card"><div class="t">${esc(a.titulo)}</div><div class="m">${fData(a.data)} ${String(a.data).slice(11, 16)}${a.tipo === 'alerta' ? ' · alerta automático' : ''}</div><p style="white-space:pre-line;margin:6px 0 0">${esc(a.texto)}</p></div>`).join('') || '<p class="empty">Nenhum aviso nos últimos 45 dias.</p>'}</div>`
}

/* ---------- meus registros ---------- */
const cancelados = () => new Set(LS.get('cancLocal', []));
function todosMeus() {
  const cx = cancelados(), srv = (A.meus?.registros || []).filter(r => !cx.has(r.id)), ids = new Set(srv.map(r => r.id)), ok = new Set(A.meus?.ids || []);
  const loc = A.locais.filter(r => r.colab === A.user?.id && !ids.has(r.id) && !ok.has(r.id) && r.formId).map(r => ({ ...r, local: true }));
  return [...loc, ...srv].sort((a, b) => String(b.data).localeCompare(String(a.data)) || (b.criado || 0) - (a.criado || 0));
}
const diasEdicao = () => { const v = A.meus?.edicaoDias ?? A.init?.edicaoDias; return v === undefined || v === null ? 30 : +v };
function podeEditar(r) {
  if (r.local) return true; const dias = diasEdicao(); if (!(dias > 0)) return false;
  const d = new Date(Date.now() - dias * 864e5), lim = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  return String(r.enviadoEm || '').slice(0, 10) >= lim;
}
function vMeus() {
  const L = todosMeus(), g = new Map();
  for (const r of L) { const m = String(r.data).slice(0, 7); if (!g.has(m)) g.set(m, []); g.get(m).push(r) }
  const dias = diasEdicao();
  return barraStatus() + `<div class="form"><button class="btn s" data-act="ir" data-v="home">‹ Início</button><h2 style="font-size:34px;margin:12px 0 4px">Meus registros</h2>
   ${meusRasc().length ? `<div class="gh" style="background:var(--warn)">Rascunhos não enviados · ${meusRasc().length}</div>` + meusRasc().map(d => { const m = by(A.init.metas, d.metaId), f = fm(d.formId), at = new Date(d.atualizado || Date.now());
     return `<div class="card" style="border-left:5px solid var(--warn)"><div class="t">${d.editId ? 'Edição: ' : ''}${esc(f?.titulo || m?.titulo || 'Registro')}</div><div class="m">${fData(d.data)} · ${esc(d.setor || 'sem setor')} · salvo ${pad(at.getDate())}/${pad(at.getMonth() + 1)} ${pad(at.getHours())}:${pad(at.getMinutes())}</div>
       <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><button class="btn p s" data-act="abrirRasc" data-v="${esc(d.rid)}">Continuar e enviar</button><button class="btn s d" data-act="delRasc" data-v="${esc(d.rid)}">Excluir rascunho</button></div></div>` }).join('') : ''}
   <p style="color:var(--mut);margin:12px 0">Tudo o que você enviou nos últimos 3 meses. Toque para ver os detalhes${dias > 0 ? `, corrigir ou cancelar (até ${dias} dias depois do envio)` : ''}.</p>
   ${[...g].map(([m, rs]) => `<div class="gh">${MESES_L[+m.slice(5) - 1]} de ${m.slice(0, 4)} · ${rs.length}</div>` + rs.map(r => { const nc = (r.achados || []).length, ab = (r.achados || []).filter(a => a.status !== 'Fechada').length;
     return `<button class="meta" data-act="verReg" data-v="${esc(r.id)}"><span><b style="font-family:inherit;font-size:16px;white-space:normal">${esc(r.formTitulo || 'Registro')}</b><br><small style="color:var(--mut)">${fData(r.data)} · ${esc(r.setor || 'sem setor')}</small></span>
       <span style="text-align:right;font-size:13px">${r.local ? '<span class="chip Média">aguardando envio</span>' : ''}${r.editadoEm ? '<span class="chip">editado</span>' : ''}${nc ? `<span class="chip ${ab ? 'Alta' : 'ok'}">${nc} desvio${nc > 1 ? 's' : ''}</span>` : '<span class="chip ok">sem desvios</span>'}</span></button>` }).join('')).join('') || '<p class="empty">Nenhum registro enviado nos últimos 3 meses.</p>'}</div>`;
}
function vVer() {
  const r = todosMeus().find(x => x.id === A.regSel); if (!r) return `<div class="form"><button class="btn s" data-act="meus">‹ Meus registros</button><p class="empty">Registro não encontrado.</p></div>`;
  const f = fm(r.formId), m = by(A.init.metas, r.metaId), achI = {}; for (const a of r.achados || []) if (a.itemId) achI[a.itemId] = a;
  const L = { C: ['Atende', 'var(--ok)'], NC: ['Não atende', 'var(--bad)'], NA: ['N/A', 'var(--mut)'] };
  const desv = (a, semDesc) => `<div class="acf" style="margin-top:8px;padding-top:8px"><div><span class="chip ${esc(a.grav)}">${esc(a.grav || 'Média')}</span><span class="chip">${esc(a.cat || '')}</span><span class="chip ${a.status === 'Fechada' ? 'ok' : ''}">${esc(a.status || 'Aberta')}</span></div>${a.desc && !semDesc ? `<div>${esc(a.desc)}</div>` : ''}<div class="m" style="font-size:13px;color:var(--mut)">Ação: ${esc(a.acao || '—')} · Resp.: ${esc(a.resp || '—')} · Prazo: ${fData(a.prazo)}</div></div>`;
  let corpo = '';
  if (r.tipo === 'checklist' && f) { let g = null; corpo = f.itens.map((it, i) => { const v = (r.respostas || {})[it.id], l = L[v] || ['Sem resposta', 'var(--mut)']; let h = ''; if (it.grupo !== g) { g = it.grupo; h = g ? `<div class="gh">${esc(g)}</div>` : '' }
    return h + `<div class="q ${v === 'NC' ? 'nc' : v === 'C' ? 'cc' : ''}"><p style="margin:0"><span class="n">${i + 1}</span><span style="flex:1">${esc(it.texto)}</span><b style="color:${l[1]};white-space:nowrap">${l[0]}</b></p>${v === 'NC' && achI[it.id] ? desv(achI[it.id]) : ''}</div>` }).join('') }
  else if (r.relato) corpo = `<div class="q"><p style="margin:0 0 6px"><b>${esc(r.relato.tipo)}</b></p>${r.relato.local ? `<div>Local: ${esc(r.relato.local)}</div>` : ''}${r.relato.equip ? `<div>Equipamento: ${esc(r.relato.equip)}</div>` : ''}<div style="margin-top:6px">${esc(r.relato.desc || '')}</div>${r.relato.causa ? `<div style="margin-top:6px">Causa: ${esc(r.relato.causa)}</div>` : ''}${(r.achados || [])[0] ? desv(r.achados[0], true) : ''}</div>`;
  else corpo = `<div class="q"><div>Tema: <b>${esc(r.tema || '—')}</b></div><div>Equipe: ${esc(r.equipe || '—')} · ${r.participantes || 0} participantes</div></div>` + ((r.achados || []).length ? `<div class="gh">Desvios observados</div>` + r.achados.map(a => `<div class="q nc"><b>${esc(a.texto)}</b>${desv(a)}</div>`).join('') : '');
  const F = r.fotos || [], pode = podeEditar(r);
  return barraStatus() + `<div class="form"><button class="btn s" data-act="meus">‹ Meus registros</button><h2 style="font-size:32px;margin:12px 0 4px">${esc(r.formTitulo || f?.titulo || 'Registro')}</h2>
   <p style="color:var(--mut);margin:0 0 10px">${esc(m?.titulo || '')} · ${fData(r.data)} · ${esc(r.setor || 'sem setor')}${r.respSetor ? ' · resp. ' + esc(r.respSetor) : ''}<br>${r.local ? '<b>Aguardando envio</b> (guardado no celular)' : 'Enviado em ' + fData(r.enviadoEm) + ' ' + String(r.enviadoEm || '').slice(11, 16)}${r.editadoEm ? ' · editado ' + (/^\d/.test(r.editadoEm) ? 'em ' + fData(r.editadoEm) + ' ' + String(r.editadoEm).slice(11, 16) : '(' + esc(r.editadoEm) + ')') : ''}</p>
   ${pode ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"><button class="btn p" data-act="editarReg" data-v="${esc(r.id)}">Editar este registro</button><button class="btn d" data-act="cancelarReg" data-v="${esc(r.id)}">Cancelar envio</button></div>` : `<div class="note">O prazo para editar ou cancelar este registro terminou. Para corrigir, fale com a coordenação de SSMA.</div>`}
   ${corpo}${r.obs ? `<div class="q"><b>Observações:</b> ${esc(r.obs)}</div>` : ''}
   ${F.length ? `<div class="gh">Fotos enviadas (${F.length})</div><div class="fotos" id="minhasFotos">${F.map(x => `<div class="ph" data-f="${esc(x.fileId)}" title="${esc(x.arquivo)}"></div>`).join('')}</div><p style="font-size:12px;color:var(--mut)">${navigator.onLine ? '' : 'As fotos aparecem quando houver internet.'}</p>` : ''}</div>`;
}
const _fotos = {};
async function carregaFotos() {
  for (const el of $$('#minhasFotos .ph')) {
    const id = el.dataset.f;
    try { if (!_fotos[id]) { const j = await api('minha_foto', { ...cred(), fileId: id }); _fotos[id] = 'data:image/jpeg;base64,' + j.base64 } if (el.isConnected) el.innerHTML = `<img src="${_fotos[id]}" alt="">` } catch (e) { if (el.isConnected) el.textContent = '—' }
  }
}
function cancelarReg(r) {
  modal('Cancelar envio', `<p>O registro <b>${esc(r.formTitulo)}</b> de ${fData(r.data)} (${esc(r.setor || 'sem setor')}) será retirado: deixa de contar na meta e os desvios dele saem do plano de ação. A coordenação de SSMA é avisada.</p><label class="f">Motivo (opcional)<textarea id="motCanc" placeholder="Ex.: preenchido no formulário errado"></textarea></label><div style="display:flex;gap:10px;justify-content:end;flex-wrap:wrap;margin-top:12px"><button class="btn" data-x>Voltar</button><button class="btn d" id="okCanc">Cancelar envio</button></div>`, b => {
    $('#okCanc', b).onclick = async () => {
      const motivo = $('#motCanc', b).value.trim(); closeM();
      const fila = await IDB.all(), pend = fila.find(x => x.acao === 'enviar' && x.dados.registro.id === r.id);
      for (const it of fila) if ((it.dados.registro && it.dados.registro.id === r.id) || it.dados.registroId === r.id) await IDB.del(it.qid);
      if (!pend) { await enfileirar('cancelar', { registroId: r.id, motivo }); LS.set('cancLocal', [...new Set([...LS.get('cancLocal', []), r.id])]) }
      A.locais = A.locais.filter(x => x.id !== r.id); LS.set('locais', A.locais);
      A.fila = await IDB.all(); A.view = 'meus'; pinta(); scrollTo(0, 0);
      toast(pend ? 'Registro cancelado antes de ser enviado.' : 'Envio cancelado.'); sincronizar();
    };
  });
}
async function editarReg(r) {
  const d = novoDraft(r.metaId);
  Object.assign(d, { editId: r.id, criado: r.criado, metaId: r.metaId, formId: r.formId, data: r.data, projeto: r.projeto || '', setor: r.setor || '', respSetor: r.respSetor || '', extra: r.extra || '', obs: r.obs || '', respostas: { ...(r.respostas || {}) }, achIds: {}, achStatus: {} });
  for (const a of r.achados || []) { d.achStatus[a.id] = a.status || 'Aberta'; if (a.itemId) { d.ach[a.itemId] = { grav: a.grav, desc: a.desc, acao: a.acao, resp: a.resp, prazo: a.prazo, cat: a.cat }; d.achIds['ach|' + a.itemId] = a.id } }
  if (r.relato) { const a = (r.achados || [])[0] || {}; d.relato = { ...r.relato, cat: a.cat || '', grav: a.grav || 'Média', acao: a.acao || '', resp: a.resp || '', prazo: a.prazo || '' }; if (a.id) d.achIds.rel = a.id }
  if (r.tipo === 'atividade') { d.tema = r.tema || ''; d.equipe = r.equipe || ''; d.participantes = r.participantes ? String(r.participantes) : ''; d.desvios = (r.achados || []).map(a => ({ _id: a.id, cat: a.cat, grav: a.grav, desc: a.desc || a.texto, acao: a.acao, resp: a.resp, prazo: a.prazo })) }
  const naFila = (await IDB.all()).filter(x => x.acao === 'foto' && x.dados.registroId === r.id).map(x => x.dados.idx);
  d.fotoBase = Math.max((r.fotos || []).length, ...naFila, 0);
  d.rid = 'e-' + r.id;
  if (A.rasc[d.rid]) { A.draft = JSON.parse(JSON.stringify(A.rasc[d.rid])); toast('Continuando a edição que você não tinha enviado.') } else A.draft = d;
  A.saved = null; A.view = 'reg'; pinta(); scrollTo(0, 0);
}

/* ---------- registrar ---------- */
function novoDraft(metaId = '') { return { rid: uid('d'), colab: A.user.id, metaId, formId: '', data: hoje(), projeto: A.init?.projeto || '', setor: LS.get('ultSetor', ''), respSetor: '', extra: '', obs: '', respostas: {}, ach: {}, relato: { tipo: '', cat: '', grav: 'Média' }, tema: '', equipe: '', participantes: '', desvios: [], fotos: {}, assinatura: '' } }
let _sv; function salvaDraft() { clearTimeout(_sv); _sv = setTimeout(salvaRascAgora, 600) }
function salvaRascAgora() { clearTimeout(_sv); const d = A.draft; if (!d || !d.metaId) return; d.rid = d.rid || uid('d'); A.rasc[d.rid] = JSON.parse(JSON.stringify({ ...d, atualizado: Date.now() })); IDB.set('rasc', A.rasc).catch(() => { }) }
function apagaRasc(rid) { if (!rid || !A.rasc[rid]) return; delete A.rasc[rid]; IDB.set('rasc', A.rasc).catch(() => { }) }
const meusRasc = () => Object.values(A.rasc).filter(d => d.colab === A.user?.id && d.metaId).sort((a, b) => (b.atualizado || 0) - (a.atualizado || 0));
function fotosHTML(key) {
  const L = A.draft.fotos[key] || [];
  return `<div class="fotos">${L.map((u, i) => `<div class="ph"><img src="${u}" alt="Foto ${i + 1}"><button data-act="rmFoto" data-k="${esc(key)}" data-i="${i}" aria-label="Remover foto">✕</button></div>`).join('')}</div>
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><label class="btn s">Tirar foto<input type="file" accept="image/*" capture="environment" hidden data-foto="${esc(key)}"></label><label class="btn s">Da galeria<input type="file" accept="image/*" multiple hidden data-foto="${esc(key)}"></label></div>`;
}
function achFields(path, a, cats = true, desc = true) {
  return `<div class="acf">${cats ? `<label class="f">Categoria de risco<select data-b="${path}|cat">${opts((A.init.cats || []).map(c => [c, c]), a.cat || '', 'Selecione')}</select></label>` : ''}
  <div><div style="font-size:13px;color:var(--mut);font-weight:600;margin-bottom:4px">Gravidade</div><div class="seg">${GRAV.map(g => `<button type="button" data-act="grav" data-p="${path}" data-v="${g}" class="${(a.grav || 'Média') === g ? 'on ' + g : ''}">${g}</button>`).join('')}</div></div>
  ${desc ? `<label class="f">O que foi encontrado<textarea data-b="${path}|desc" placeholder="Descreva o desvio">${esc(a.desc)}</textarea></label>` : ''}
  <div class="fs" style="margin:0"><label class="f">Ação corretiva<input data-b="${path}|acao" value="${esc(a.acao)}"></label><label class="f">Responsável<input data-b="${path}|resp" value="${esc(a.resp)}"></label></div>
  <label class="f" style="max-width:220px">Prazo<input type="date" data-b="${path}|prazo" value="${esc(a.prazo)}"></label>
  <div><div style="font-size:13px;color:var(--mut);font-weight:600">Fotos (evidência)</div>${fotosHTML(path)}</div></div>`
}
function vReg() {
  if (A.saved) { const s = A.saved; return `<div class="form"><div class="pn" style="border-left:6px solid var(--ok)"><h2 style="font-size:32px">${s.editado ? 'Alterações enviadas' : 'Registro enviado'}</h2><p>${esc(s.form)} — ${fData(s.data)}. ${s.n ? `<b>${s.n} desvio${s.n > 1 ? 's' : ''}</b> no plano de ação.` : 'Nenhum desvio.'} ${s.f ? s.f + ' foto(s).' : ''}</p><p>${navigator.onLine ? 'Enviando para o servidor…' : '<b>Sem internet:</b> ele está guardado no celular e será enviado sozinho quando houver conexão.'}</p><p>Meta “${esc(s.meta)}”: <b>${s.r} de ${s.p}</b> no mês.</p><div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn p" data-act="novo">Novo registro</button><button class="btn" data-act="verReg" data-v="${esc(s.id)}">Ver o registro</button><button class="btn" data-act="ir" data-v="home">Início</button></div></div></div>` }
  const d = A.draft, M = metasOrd(), mine = M.filter(m => alvo(m.id) > 0), other = M.filter(m => !alvo(m.id));
  const m = by(A.init.metas, d.metaId), fids = (m?.formIds || []).filter(fm);
  if (m && fids.length === 1) d.formId = fids[0]; if (d.formId && !fids.includes(d.formId)) d.formId = '';
  const f = fm(d.formId), cont = contagem(d.data.slice(0, 7));
  let body = '';
  if (f && f.tipo === 'checklist') {
    let k = 0, g = null;
    body = f.itens.map(it => { const v = d.respostas[it.id]; let h = ''; if (it.grupo !== g) { g = it.grupo; h = g ? `<div class="gh">${esc(g)}</div>` : '' } k++;
      return h + `<div class="q ${v === 'NC' ? 'nc' : v === 'C' ? 'cc' : ''}" id="q-${esc(it.id)}"><p><span class="n">${k}</span><span>${esc(it.texto)}</span></p><div class="seg">${[['C', 'Atende'], ['NC', 'Não atende'], ['NA', 'N/A']].map(([x, l]) => `<button type="button" data-act="ans" data-i="${esc(it.id)}" data-v="${x}" class="${v === x ? 'on ' + x : ''}">${l}</button>`).join('')}</div>${v === 'NC' ? achFields('ach|' + it.id, d.ach[it.id] || {}, false) : ''}</div>` }).join('')
      + `<button class="btn" data-act="allC" style="margin:6px 0 14px">Marcar os itens sem resposta como Atende</button>`;
  } else if (f && f.tipo === 'relato') {
    const R = d.relato, prob = (f.problemas || []).includes(R.tipo);
    body = `<div class="gh">${esc(f.titulo)}</div><div class="q"><div style="font-size:13px;color:var(--mut);font-weight:600;margin-bottom:6px">Tipo</div><div class="seg">${(f.tipos || []).map(t => `<button type="button" data-act="rtipo" data-v="${esc(t)}" class="${R.tipo === t ? 'on' : ''}">${esc(t)}</button>`).join('')}</div>
      <div class="fs" style="margin-top:12px"><label class="f">Local<input data-b="rel|local" value="${esc(R.local)}"></label><label class="f">Equipamento<input data-b="rel|equip" value="${esc(R.equip)}"></label></div>
      <label class="f">Descrição${prob ? ' do problema' : ''}<textarea data-b="rel|desc">${esc(R.desc)}</textarea></label>
      ${prob ? `<label class="f" style="margin-top:10px">Causa do problema<textarea data-b="rel|causa">${esc(R.causa)}</textarea></label>${achFields('rel', R, true, false)}` : `<div style="margin-top:10px"><div style="font-size:13px;color:var(--mut);font-weight:600">Fotos</div>${fotosHTML('rel')}</div>`}</div>`;
  } else if (f) {
    body = `<div class="gh">${esc(f.titulo)}</div><div class="q"><div class="fs"><label class="f">Tema / pauta<input data-b="f|tema" value="${esc(d.tema)}"></label><label class="f">Equipe<input data-b="f|equipe" value="${esc(d.equipe)}"></label></div><label class="f" style="max-width:220px">Nº de participantes<input type="number" min="0" inputmode="numeric" data-b="f|participantes" value="${esc(d.participantes)}"></label></div>
      <div class="gh">Desvios observados</div>${d.desvios.map((x, i) => `<div class="q nc"><div style="display:flex;justify-content:space-between;align-items:center"><b>Desvio ${i + 1}</b><button class="btn s d" data-act="rmDv" data-i="${i}">Remover</button></div>${achFields('dv|' + i, x)}</div>`).join('') || '<p style="color:var(--mut);margin:4px 0 10px">Nenhum desvio adicionado.</p>'}<button class="btn" data-act="addDv" style="margin-bottom:14px">Adicionar desvio</button>`;
  }
  const ans = f?.tipo === 'checklist' ? Object.keys(d.respostas).length : 0, nNC = f?.tipo === 'checklist' ? Object.values(d.respostas).filter(v => v === 'NC').length : 0;
  const E = d.editId;
  return barraStatus() + `<div class="form"><button class="btn s" data-act="sairReg">${E ? '‹ Cancelar edição' : '‹ Início'}</button><h2 style="font-size:34px;margin:12px 0">${E ? 'Editar registro' : 'Novo registro'}</h2>
  ${E ? `<div class="note info">Você está corrigindo um registro já enviado. A meta e o formulário não mudam. As fotos já enviadas continuam; adicione novas se precisar. Assine de novo só se quiser trocar a assinatura.</div>` : ''}
  <div class="fs"><label class="f">Meta / atividade<select id="dMeta" ${E ? 'disabled' : ''}><option value="">Selecione</option>${mine.length ? `<optgroup label="Minhas metas">${mine.map(x => `<option value="${esc(x.id)}"${x.id === d.metaId ? ' selected' : ''}>${esc(x.titulo)} (${cont[x.id] || 0} de ${alvo(x.id)})</option>`).join('')}</optgroup>` : ''}${other.length ? `<optgroup label="Outras">${other.map(x => `<option value="${esc(x.id)}"${x.id === d.metaId ? ' selected' : ''}>${esc(x.titulo)}</option>`).join('')}</optgroup>` : ''}</select></label>
   <label class="f">Formulário<select id="dForm" ${fids.length > 1 && !E ? '' : 'disabled'}>${opts(fids.map(i => [i, fm(i).titulo + (fm(i).codigo ? ' · ' + fm(i).codigo : '')]), d.formId, fids.length ? 'Selecione' : '—')}</select></label>
   <label class="f">Data<input type="date" id="dData" value="${esc(d.data)}" max="${hoje()}"></label>
   <label class="f">Projeto<input data-b="f|projeto" value="${esc(d.projeto)}"></label>
   <label class="f">Frente de serviço / setor<input data-b="f|setor" value="${esc(d.setor)}" list="setores"></label>
   <label class="f">Responsável pela frente / setor<input data-b="f|respSetor" value="${esc(d.respSetor)}"></label>
   ${f?.campoExtra ? `<label class="f">${esc(f.campoExtra)}<input data-b="f|extra" value="${esc(d.extra)}"></label>` : ''}</div>
  <datalist id="setores">${(LS.get('setores', [])).map(s => `<option value="${esc(s)}">`).join('')}</datalist>
  ${f?.nota ? `<div class="note">${esc(f.nota)}</div>` : ''}${body}
  ${f ? `<label class="f">Observações<textarea data-b="f|obs">${esc(d.obs)}</textarea></label>
   ${f.tipo === 'checklist' ? `<div style="margin-top:12px"><div style="font-size:13px;color:var(--mut);font-weight:600">Fotos gerais (opcional)</div>${fotosHTML('geral')}</div>` : ''}
   <div class="gh">Assinatura do responsável pela inspeção</div><canvas class="sig" id="sig" aria-label="Área para assinar com o dedo"></canvas><div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px"><span style="font-size:13px;color:var(--mut)">${d.assinatura ? 'Assinado.' : 'Assine com o dedo (opcional).'}</span><button class="btn s" data-act="limpaSig">Limpar</button></div>`
      : '<p class="empty" style="margin-top:12px">Escolha a meta e o formulário para abrir os itens.</p>'}</div>
  ${f ? `<div class="foot"><div class="pg">${f.tipo === 'checklist' ? `<b>${ans} de ${f.itens.length}</b> respondidos · <b style="color:var(--bad)">${nNC}</b> não atende` : esc(f.titulo)}</div><button class="btn" data-act="salvarRasc">Salvar rascunho</button><button class="btn p" data-act="salvar">${E ? 'Enviar alterações' : 'Enviar'}</button></div>` : ''}`;
}
function montaSig() { const c = $('#sig'); if (!c) return; const p = padAssinatura(c, v => { A.draft.assinatura = v; salvaDraft() }); A._sig = p; if (A.draft.assinatura) { const i = new Image(); i.onload = () => { const r = c.getBoundingClientRect(); c.getContext('2d').drawImage(i, 0, 0, r.width, r.height) }; i.src = A.draft.assinatura } }
function bindDraft(path, val) { const d = A.draft, p = path.split('|'); if (p[0] === 'f') d[p[1]] = val; else if (p[0] === 'rel') d.relato[p[1]] = val; else if (p[0] === 'ach') (d.ach[p[1]] = d.ach[p[1]] || {})[p[2]] = val; else if (p[0] === 'dv') d.desvios[+p[1]][p[2]] = val; salvaDraft() }
function getAch(path) { const d = A.draft, p = path.split('|'); if (p[0] === 'rel') return d.relato; if (p[0] === 'ach') return d.ach[p[1]] = d.ach[p[1]] || {}; return d.desvios[+p[1]] }
async function salvar() {
  const d = A.draft, m = by(A.init.metas, d.metaId), f = fm(d.formId);
  if (!m || !f || !d.data) { toast('Escolha a meta, o formulário e a data.'); return }
  if (!d.setor.trim()) { toast('Informe a frente de serviço / setor.'); return }
  const ed = d.editId, ids = d.achIds || {}, sts = d.achStatus || {};
  const mk = (o, extra, ant) => ({ id: ant || uid('a'), texto: '', grupo: '', cat: 'Outros', grav: o.grav || 'Média', desc: o.desc || '', acao: o.acao || '', resp: o.resp || '', prazo: o.prazo || '', status: (ant && sts[ant]) || 'Aberta', ...extra });
  let ach = []; const fotoDe = {};
  const r = { id: ed || uid('r'), metaId: m.id, formId: f.id, formTitulo: f.titulo, tipo: f.tipo, data: d.data, projeto: d.projeto.trim(), setor: d.setor.trim(), respSetor: d.respSetor.trim(), extra: d.extra.trim(), obs: d.obs.trim(), criado: ed ? (d.criado || Date.now()) : Date.now() };
  if (f.tipo === 'checklist') {
    const miss = f.itens.filter(i => !d.respostas[i.id]).length;
    if (miss && !await ask(`${miss} ${miss === 1 ? 'item está' : 'itens estão'} sem resposta. Salvar assim mesmo?`, 'Salvar')) return;
    r.respostas = { ...d.respostas };
    ach = f.itens.filter(i => d.respostas[i.id] === 'NC').map(i => { const a = mk(d.ach[i.id] || {}, { itemId: i.id, texto: i.texto, grupo: i.grupo || '', cat: i.cat || f.cat || 'Outros' }, ids['ach|' + i.id]); fotoDe['ach|' + i.id] = a.id; return a });
  } else if (f.tipo === 'relato') {
    const R = d.relato; if (!R.tipo) { toast('Escolha o tipo do relato.'); return }
    r.relato = { tipo: R.tipo, local: R.local || '', equip: R.equip || '', desc: R.desc || '', causa: R.causa || '' };
    if ((f.problemas || []).includes(R.tipo)) { const a = mk(R, { texto: (R.desc || R.tipo).trim().slice(0, 140), grupo: R.tipo, cat: R.cat || 'Outros' }, ids.rel); fotoDe.rel = a.id; ach = [a] }
  } else {
    r.tema = d.tema; r.equipe = d.equipe; r.participantes = +d.participantes || 0;
    d.desvios.forEach((x, i) => { if ((x.desc || '').trim()) { const a = mk(x, { texto: x.desc.trim().slice(0, 140), grupo: 'Desvio livre', cat: x.cat || 'Outros' }, x._id); fotoDe['dv|' + i] = a.id; ach.push(a) } });
  }
  r.achados = ach; if (d.assinatura) r.assinatura = d.assinatura;
  const pend = ed ? (await IDB.all()).find(x => x.acao === 'enviar' && x.dados.registro.id === ed) : null;
  if (pend) { pend.dados.registro = { ...r, assinatura: r.assinatura || pend.dados.registro.assinatura }; delete pend.erro; await IDB.put(pend); A.fila = await IDB.all() }
  else await enfileirar(ed ? 'editar' : 'enviar', { registro: r });
  let idx = ed ? (d.fotoBase || 0) : 0, nf = 0; for (const [k, L] of Object.entries(d.fotos)) for (const u of L) { idx++; nf++; await enfileirar('foto', { registroId: r.id, desvioId: fotoDe[k] || '', idx, base64: u.split(',')[1] }) }
  const copia = { ...r, colab: A.user.id }; delete copia.assinatura;
  const li = A.locais.findIndex(x => x.id === r.id);
  if (li >= 0) A.locais[li] = { ...A.locais[li], ...copia }; else if (!ed) A.locais.push(copia);
  LS.set('locais', A.locais);
  if (ed && A.meus?.registros) { const k = A.meus.registros.findIndex(x => x.id === r.id); if (k >= 0) { A.meus.registros[k] = { ...A.meus.registros[k], ...copia, editadoEm: 'aguardando envio' }; LS.set('meus', A.meus) } }
  LS.set('ultSetor', r.setor); LS.set('setores', [...new Set([r.setor, ...LS.get('setores', [])])].slice(0, 30));
  A.saved = { form: f.titulo, data: r.data, n: ach.length, f: nf, meta: m.titulo, r: contagem(r.data.slice(0, 7))[m.id] || 0, p: alvo(m.id), editado: !!ed, id: r.id };
  apagaRasc(d.rid); A.draft = null; pinta(); scrollTo(0, 0); sincronizar();
}

/* ---------- ajuda / instalar / notificações ---------- */
const PASSOS = [
  ['Bem-vindo', 'Este app registra as atividades de SSMA da sua matriz de comprometimento: inspeções, DDS, Fale Fácil, caminhadas e reuniões. A coordenação acompanha tudo em tempo real.'],
  ['Suas metas', 'Na tela inicial aparecem as metas do mês com quanto você já fez. Toque numa meta para registrar. Vermelho é atraso em relação ao esperado até hoje.'],
  ['Preenchendo', 'Em cada item marque Atende, Não atende ou N/A. Ao marcar “Não atende”, informe a gravidade, a ação, o responsável e o prazo, e tire uma foto como evidência. A foto recebe data e hora.'],
  ['Salvar e enviar', '“Salvar rascunho” guarda no celular sem enviar: continue depois em Meus registros. “Enviar” manda para a coordenação. Sem internet, o envio fica na fila e sobe sozinho quando o sinal voltar. Não apague os dados do navegador com rascunhos ou envios pendentes.'],
  ['Plano de ação', 'Os desvios encontrados viram ações. Acompanhe em “Plano de ação” e mude para “Fechada” quando forem corrigidos.'],
  ['Avisos', 'Ative as notificações para receber os alertas de metas atrasadas e as mensagens da coordenação. No iPhone, instale o app na tela de início antes.', true]
];
function tour(i) {
  $('.tour')?.remove(); if (i >= PASSOS.length) { LS.set('tourVisto', true); return }
  const [t, x, extra] = PASSOS[i], o = document.createElement('div'); o.className = 'tour';
  o.innerHTML = `<div class="md" role="dialog" aria-modal="true"><p style="color:var(--mut);margin:0">Passo ${i + 1} de ${PASSOS.length}</p><h3 style="padding:0;margin:4px 0 8px"></h3><p class="tx" style="margin:0"></p>
   ${extra ? `<div style="display:grid;gap:8px;margin-top:14px"><button class="btn p" data-t="notif">Ativar notificações</button><button class="btn" data-t="inst">Instalar no celular</button></div>` : ''}
   <div class="dots">${PASSOS.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div><div style="display:flex;gap:10px;justify-content:space-between"><button class="btn" data-t="fim">Pular</button><button class="btn p" data-t="prox">${i === PASSOS.length - 1 ? 'Começar' : 'Próximo'}</button></div></div>`;
  $('h3', o).textContent = t; $('.tx', o).textContent = x; document.body.append(o);
  o.onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; const a = b.dataset.t; if (a === 'prox') tour(i + 1); else if (a === 'fim') { o.remove(); LS.set('tourVisto', true) } else if (a === 'notif') notif(); else if (a === 'inst') instalar() };
}
async function notif() { try { await ativarNotificacoes(A.init?.vapid, cred()); toast('Notificações ativadas.') } catch (e) { toast(e.message, 6000) } }
async function instalar() {
  if (A.deferred) { A.deferred.prompt(); await A.deferred.userChoice; A.deferred = null; return }
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  modal('Instalar no celular', ios ? '<ol><li>Abra este link no <b>Safari</b>.</li><li>Toque em <b>Compartilhar</b> (quadrado com seta para cima).</li><li>Toque em <b>Adicionar à Tela de Início</b> e depois em <b>Adicionar</b>.</li></ol><p>O ícone do app aparece na tela do iPhone e abre mesmo sem internet.</p>'
    : '<ol><li>No Chrome, toque nos <b>três pontinhos</b> no canto de cima.</li><li>Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</li></ol><p>Se o app já estiver instalado, a opção não aparece.</p>');
}
function menu() {
  modal('Menu', `<div style="display:grid;gap:8px"><button class="btn" data-m="ajuda">Ajuda: como usar</button><button class="btn" data-m="notif">Ativar notificações</button><button class="btn" data-m="inst">Instalar no celular</button><button class="btn" data-m="sync">Atualizar dados</button><button class="btn d" data-m="sair">Trocar de usuário</button></div><p style="font-size:13px;color:var(--mut);margin-bottom:0">Envios pendentes: ${A.fila.length}. Esqueceu o PIN? Fale com a coordenação de SSMA.</p>`, b => {
    b.onclick = async e => { const x = e.target.closest('[data-m]'); if (!x) return; const a = x.dataset.m; closeM(); if (a === 'ajuda') tour(0); if (a === 'notif') notif(); if (a === 'inst') instalar(); if (a === 'sync') { await carregarInit(); await sincronizar(); toast('Dados atualizados.') } if (a === 'sair') { if (A.fila.length && !await ask('Há envios pendentes deste usuário. Eles serão enviados com o login dele. Trocar mesmo assim?', 'Trocar')) return; sair() } }
  })
}

/* ---------- desenho e eventos ---------- */
function pinta() {
  topo();
  if (!A.user) { V.innerHTML = vLogin(); $('#busca')?.addEventListener('input', e => { A.busca = e.target.value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, ''); const p = e.target.selectionStart; pinta(); const b = $('#busca'); b.focus(); b.setSelectionRange(p, p) }); return }
  V.innerHTML = A.view === 'reg' ? vReg() : A.view === 'acoes' ? vAcoes() : A.view === 'avisos' ? vAvisos() : A.view === 'meus' ? vMeus() : A.view === 'ver' ? vVer() : vHome();
  if (A.view === 'reg') montaSig();
  if (A.view === 'ver' && navigator.onLine) carregaFotos();
}
function repinta() { const y = scrollY; pinta(); scrollTo(0, y) }
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b || b.tagName === 'SELECT' || b.closest('.ov,.tour')) return; const a = b.dataset.act, v = b.dataset.v, d = A.draft;
  if (a === 'escolher') { A.loginId = v; A.pin = ''; pinta() }
  else if (a === 'voltarLogin') { A.loginId = null; pinta() }
  else if (a === 'pin') digitarPin(v);
  else if (a === 'recarregar') { A.carregando = true; pinta(); try { await carregarInit() } catch (er) { toast(er.message) } A.carregando = false; pinta() }
  else if (a === 'menu') menu();
  else if (a === 'avisos') { A.view = 'avisos'; pinta(); scrollTo(0, 0) }
  else if (a === 'ir') { A.view = v; A.saved = null; pinta(); scrollTo(0, 0) }
  else if (a === 'sync') sincronizar();
  else if (a === 'relogin') { const id = A.user.id; sair(); A.loginId = id; pinta() }
  else if (a === 'descartar') { const L = (await IDB.all()).sort((x, y) => x.qid - y.qid), it = L.find(x => x.erro); if (it && await ask(`Descartar o envio com erro (${it.acao === 'foto' ? 'uma foto' : 'um registro'})?\nErro: ${it.erro}`, 'Descartar')) { await IDB.del(it.qid); A.fila = await IDB.all(); A.erroSync = ''; sincronizar() } }
  else if (a === 'novo') { A.saved = null; salvaRascAgora(); A.draft = novoDraft(v || ''); A.view = 'reg'; pinta(); scrollTo(0, 0) }
  else if (a === 'sairReg') { const d = A.draft; if (d?.metaId) { salvaRascAgora(); toast('Guardado como rascunho em Meus registros. Ainda não foi enviado.', 4500) } A.draft = null; if (d?.editId) { A.regSel = d.editId; A.view = 'ver' } else A.view = 'home'; pinta(); scrollTo(0, 0) }
  else if (a === 'salvarRasc') { if (!A.draft?.metaId) { toast('Escolha a meta antes de salvar.'); return } salvaRascAgora(); A.draft = null; A.view = 'meus'; pinta(); scrollTo(0, 0); toast('Rascunho salvo no celular. Toque em Enviar quando terminar.', 4500) }
  else if (a === 'abrirRasc') { const r = A.rasc[v]; if (!r) return; salvaRascAgora(); A.draft = JSON.parse(JSON.stringify(r)); A.saved = null; A.view = 'reg'; pinta(); scrollTo(0, 0) }
  else if (a === 'delRasc') { if (await ask('Excluir este rascunho? O que foi preenchido nele será perdido.', 'Excluir')) { apagaRasc(v); pinta() } }
  else if (a === 'meus') { A.view = 'meus'; A.saved = null; pinta(); scrollTo(0, 0) }
  else if (a === 'verReg') { A.regSel = v; A.view = 'ver'; A.saved = null; pinta(); scrollTo(0, 0) }
  else if (a === 'cancelarReg') { const r = todosMeus().find(x => x.id === v); if (r) cancelarReg(r) }
  else if (a === 'editarReg') { const r = todosMeus().find(x => x.id === v); if (!r) return; salvaRascAgora(); editarReg(r) }
  else if (a === 'ans') { d.respostas[b.dataset.i] = v; salvaDraft(); repinta() }
  else if (a === 'allC') { fm(d.formId).itens.forEach(i => { if (!d.respostas[i.id]) d.respostas[i.id] = 'C' }); salvaDraft(); repinta() }
  else if (a === 'grav') { getAch(b.dataset.p).grav = v; salvaDraft(); $$(`[data-act=grav][data-p="${b.dataset.p}"]`).forEach(x => x.className = x.dataset.v === v ? 'on ' + v : '') }
  else if (a === 'rtipo') { d.relato.tipo = v; salvaDraft(); repinta() }
  else if (a === 'addDv') { d.desvios.push({ cat: '', grav: 'Média', desc: '', acao: '', resp: '', prazo: '' }); salvaDraft(); repinta() }
  else if (a === 'rmDv') { const i = +b.dataset.i; d.desvios.splice(i, 1); const F = {}; for (const [k, L] of Object.entries(d.fotos)) { const m = k.match(/^dv\|(\d+)$/); if (!m) F[k] = L; else if (+m[1] < i) F[k] = L; else if (+m[1] > i) F['dv|' + (m[1] - 1)] = L } d.fotos = F; salvaDraft(); repinta() }
  else if (a === 'rmFoto') { d.fotos[b.dataset.k].splice(+b.dataset.i, 1); salvaDraft(); repinta() }
  else if (a === 'limpaSig') { A._sig?.limpar(); repinta() }
  else if (a === 'salvar') { b.disabled = true; try { await salvar() } finally { b.disabled = false } }
});
document.addEventListener('change', async e => {
  const t = e.target; if (t.closest('.ov')) return;
  if (t.id === 'dMeta') { Object.assign(A.draft, { metaId: t.value, formId: '', respostas: {}, ach: {}, fotos: {}, desvios: [] }); salvaDraft(); pinta() }
  else if (t.id === 'dForm') { Object.assign(A.draft, { formId: t.value, respostas: {}, ach: {}, fotos: {} }); salvaDraft(); pinta() }
  else if (t.id === 'dData') { A.draft.data = t.value || hoje(); salvaDraft(); repinta() }
  else if (t.dataset.act === 'st') { const st = LS.get('stLocal', {}); st[t.dataset.v] = t.value; LS.set('stLocal', st); await enfileirar('status', { desvioId: t.dataset.v, status: t.value }); toast('Situação atualizada.'); pinta(); sincronizar() }
  else if (t.dataset.foto) { const k = t.dataset.foto, L = A.draft.fotos[k] = A.draft.fotos[k] || []; for (const f of t.files) { try { L.push(await prepararFoto(f)) } catch (er) { toast('Não foi possível ler a foto.') } } salvaDraft(); repinta() }
  else if (t.dataset.b) bindDraft(t.dataset.b, t.value);
});
document.addEventListener('input', e => { const t = e.target; if (t.dataset.b && t.type !== 'date' && !t.closest('.ov')) bindDraft(t.dataset.b, t.value) });

/* ---------- início ---------- */
(async () => {
  registrarSW();
  try { A.fila = await IDB.all() } catch (e) { }
  try { A.rasc = (await IDB.get('rasc')) || {}; const velho = await IDB.get('draft'); if (velho && velho.metaId) { velho.rid = velho.rid || (velho.editId ? 'e-' + velho.editId : uid('d')); velho.atualizado = Date.now(); A.rasc[velho.rid] = velho; await IDB.set('rasc', A.rasc) } if (velho) await IDB.set('draft', null) } catch (e) { }
  pinta();
  if (!servidorOk()) { V.innerHTML = '<div class="form"><div class="note bad">O endereço do servidor ainda não foi configurado no arquivo config.js.</div></div>'; return }
  if (navigator.onLine) { A.carregando = true; pinta(); try { await carregarInit() } catch (e) { } A.carregando = false }
  pinta();
  if (A.user) { await carregarMeus(); pinta(); sincronizar() }
})();
}
