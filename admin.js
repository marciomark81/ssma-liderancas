/* Administração (coordenação de SSMA): relatórios, cadastros, alertas, mensagens, PDF e exportação. */
{
const S = { token: LS.get('admTok'), cats: [], funcoes: [], colaboradores: [], formularios: [], metas: [], regs: [], fotos: [], avisos: [], push: {}, alertas: {}, projeto: '',
  admin: true, canWrite: true, view: 'metas', mes: hoje().slice(0, 7), vis: 'funcao', per: '3m', fFun: '', fMeta: '', dim: 'cat',
  acTab: 'plano', acSt: 'pend', acCat: '', acFun: '', hMes: hoje().slice(0, 7), hCol: '', adm: 'alvos', pend: {}, carregado: false, fotoCache: {} };
const V = $('#v');
const nFun = id => by(S.funcoes, id)?.nome || 'Sem função', nCol = id => by(S.colaboradores, id)?.nome || 'Colaborador removido', nMeta = id => by(S.metas, id)?.titulo || 'Meta removida';
const fm = id => by(S.formularios, id);
const metasOrd = () => [...S.metas].sort((a, b) => (a.ordem ?? 99) - (b.ordem ?? 99) || String(a.titulo).localeCompare(b.titulo));
const funOrd = () => [...S.funcoes].sort((a, b) => String(a.nome).localeCompare(b.nome));
const colOrd = () => [...S.colaboradores].filter(c => c.ativo !== false).sort((a, b) => String(a.nome).localeCompare(b.nome));
const alvo = (c, mid) => alvoDe(c, mid, S.metas);
const isEx = () => false;
const gravParts = list => GRAV.map(g => [list.filter(a => (a.grav || 'Média') === g).length, g === 'Alta' ? 'bad' : g === 'Média' ? 'warn' : 'low']);
const lgGrav = '<div class="lg"><span><i style="background:var(--bad)"></i>Alta</span><span><i style="background:var(--warn)"></i>Média</span><span><i style="background:var(--low)"></i>Baixa</span></div>';
function groupCount(list, key) { const m = new Map(); for (const a of list) { const k = key(a); if (!m.has(k)) m.set(k, []); m.get(k).push(a) } return [...m].sort((a, b) => b[1].length - a[1].length) }

/* ---------- servidor ---------- */
const COLS = { funcoes: 'funcoes', colaboradores: 'colaboradores', metas: 'metas', formularios: 'formularios' };
async function aapi(acao, d = {}) { try { return await api(acao, { token: S.token, ...d }, 90000) } catch (e) { if (e.sessao) { S.token = null; LS.del('admTok'); pinta() } throw e } }
async function carregar() {
  V.innerHTML = '<p class="empty">Carregando os dados da planilha…</p>';
  const d = await aapi('admin_dados');
  Object.assign(S, { cats: d.cats, funcoes: d.funcoes, colaboradores: d.colaboradores, formularios: d.formularios, metas: d.metas, regs: d.registros, fotos: d.fotos, avisos: d.avisos, push: d.push, alertas: d.alertas, edicaoDias: d.edicaoDias, projeto: d.projeto, planilha: d.planilha, pasta: d.pasta, vapid: d.vapid, carregado: true });
}
async function salvarLista(col) {
  try { const r = await aapi('admin_salvar', { entidade: col, lista: S[col] }); if (r.colaboradores) S.colaboradores = r.colaboradores; return true } catch (e) { toast('Não foi possível salvar: ' + e.message, 6000); throw e }
}
async function put(col, o) {
  if (col === 'registros') { const old = by(S.regs, o.id); const i = S.regs.indexOf(old); S.regs[i] = o; return }
  const a = S[col], i = a.findIndex(x => x.id === o.id); if (i >= 0) a[i] = o; else a.push(o); await salvarLista(col);
}
async function del(col, id) {
  if (col === 'registros') { await aapi('admin_excluir', { registroId: id }); S.regs = S.regs.filter(r => r.id !== id); return }
  S[col] = S[col].filter(x => x.id !== id); await salvarLista(col);
}
async function salvarCfg(v) { await aapi('admin_salvar', { entidade: 'config', valor: v }); Object.assign(S, v) }

/* ---------- metas ---------- */
function aderRows(mes){const cnt={};for(const r of S.regs)if((r.data||'').startsWith(mes)){const k=r.colaboradorId+'|'+r.metaId;cnt[k]=(cnt[k]||0)+1}
  const M=metasOrd();return colOrd().map(c=>({c,cells:M.map(m=>{const p=alvo(c,m.id),r=cnt[c.id+'|'+m.id]||0;return{p,r,ok:Math.min(p,r)}})}))}
const sumC=(lists,n)=>Array.from({length:n},(_,i)=>lists.reduce((s,l)=>({p:s.p+l[i].p,r:s.r+l[i].r,ok:s.ok+l[i].ok}),{p:0,r:0,ok:0}));
const tot=cells=>cells.reduce((s,c)=>({p:s.p+c.p,r:s.r+c.r,ok:s.ok+c.ok}),{p:0,r:0,ok:0});
const ad=t=>t.p?t.ok/t.p:0;
function vMetas(){
  const M=metasOrd(),rows=aderRows(S.mes),n=M.length;
  const G=S.vis==='funcao'?funOrd().map(f=>{const rs=rows.filter(r=>r.c.funcaoId===f.id);return{nome:f.nome,s:rs.length+(rs.length===1?' colaborador':' colaboradores'),cells:sumC(rs.map(r=>r.cells),n)}}).filter(g=>g.s[0]!=='0')
    :rows.map(r=>({nome:r.c.nome,s:nFun(r.c.funcaoId),cells:r.cells}));
  const all=tot(G.flatMap(g=>g.cells)),A=ad(all),nreg=S.regs.filter(r=>(r.data||'').startsWith(S.mes)).length;
  const full=G.filter(g=>{const t=tot(g.cells);return t.p&&t.ok>=t.p}).length;
  const perMeta=sumC(G.map(g=>g.cells),n);
  const trend=Array.from({length:6},(_,i)=>{const m=back(S.mes,5-i),t=tot(aderRows(m).flatMap(r=>r.cells));return{m,v:ad(t),r:t.r}});
  const bars=G.map(g=>{const t=tot(g.cells),a=ad(t);return{l:g.nome,s:g.s,v:a,c:cls(a),t:P(a),p:t.p}}).filter(g=>g.p).sort((a,b)=>b.v-a.v);
  return `<div class="bar1"><h2>Aderência de ${fMes(S.mes)}: ${P(A)}</h2>
   <label class="f">Mês<input type="month" id="mes" value="${esc(S.mes)}"></label>
   <label class="f">Estratificar por<select id="vis">${opts([['funcao','Função'],['colab','Colaborador']],S.vis)}</select></label></div>
  <div class="kpis"><div class="k ${cls(A)}"><b>${P(A)}</b><span>aderência à matriz</span></div><div class="k"><b>${all.r} / ${all.p}</b><span>realizado / programado</span></div>
   <div class="k"><b>${full} de ${G.filter(g=>tot(g.cells).p).length}</b><span>${S.vis==='funcao'?'funções':'colaboradores'} com 100%</span></div><div class="k"><b>${nreg}</b><span>registros no mês</span></div></div>
  <div class="grid"><section class="pn"><h3>Aderência por ${S.vis==='funcao'?'função':'colaborador'}</h3><p class="sub">Realizado limitado ao programado de cada meta, dividido pelo programado.</p>${hb(bars,{max:1,goal:1})}
   <div class="lg"><span><i style="background:var(--ok)"></i>100%</span><span><i style="background:var(--warn)"></i>70–99%</span><span><i style="background:var(--bad)"></i>abaixo de 70%</span></div></section>
  <section class="pn"><h3>Aderência por meta</h3><p class="sub">Todas as ${S.vis==='funcao'?'funções':'pessoas'} somadas, em ${fMes(S.mes)}.</p>${hb(M.map((m,i)=>({m,t:perMeta[i]})).filter(x=>x.t.p).map(x=>{const a=ad(x.t);return{l:x.m.titulo,s:x.t.r+' de '+x.t.p,v:a,c:cls(a),t:P(a)}}).sort((a,b)=>a.v-b.v),{max:1,goal:1})}</section>
  <section class="pn wide"><h3>Matriz de comprometimento — ${fMes(S.mes)}</h3><p class="sub">Cada célula: realizado / programado no mês.</p><div class="scroll"><table class="mx"><thead><tr><th>${S.vis==='funcao'?'Função':'Colaborador'}</th>${M.map(m=>`<th>${esc(m.titulo)}</th>`).join('')}<th>% Aderência</th></tr></thead><tbody>
   ${G.map(g=>{const t=tot(g.cells);return `<tr><td>${esc(g.nome)}<br><small style="color:var(--mut)">${esc(g.s)}</small></td>${g.cells.map(c=>c.p?`<td class="c ${cls(c.ok/c.p)}">${c.r}/${c.p}</td>`:`<td class="c" style="color:var(--mut)">${c.r?c.r+'/0':'—'}</td>`).join('')}<td class="c ${t.p?cls(ad(t)):''}"><b>${t.p?P(ad(t)):'—'}</b></td></tr>`}).join('')}</tbody>
   <tfoot><tr><td>Total</td>${perMeta.map(c=>`<td class="c">${c.r}/${c.p}</td>`).join('')}<td class="c ${cls(A)}">${P(A)}</td></tr></tfoot></table></div></section>
  <section class="pn wide"><h3>Evolução da aderência</h3><p class="sub">Últimos 6 meses, com as metas atuais.</p><div class="fig" id="trend" data-d='${esc(JSON.stringify(trend))}'><svg></svg></div></section></div>`}
function drawTrend(){const f=$('#trend');if(!f)return;const s=$('svg',f),d=JSON.parse(f.dataset.d);const draw=()=>{const W=f.clientWidth,H=f.clientHeight,l=40,r=16,t=16,b=30,x=i=>l+(W-l-r)*(i/(d.length-1)),y=v=>t+(H-t-b)*(1-Math.min(1.1,v)/1.1);
  let g='';for(const v of [0,.5,1])g+=`<line x1="${l}" x2="${W-r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${l-6}" y="${y(v)+4}" text-anchor="end" font-size="12" fill="var(--mut)">${v*100}%</text>`;
  const pts=d.map((p,i)=>[x(i),y(p.v)]);g+=`<polyline fill="none" stroke="var(--bar)" stroke-width="2.5" points="${pts.map(p=>p.join(',')).join(' ')}"/>`;
  d.forEach((p,i)=>{g+=`<circle cx="${pts[i][0]}" cy="${pts[i][1]}" r="5" fill="var(--${cls(p.v)})"/><text x="${pts[i][0]}" y="${H-8}" text-anchor="middle" font-size="12" fill="var(--mut)">${fMes(p.m)}</text>`;if(p.r||p.v)g+=`<text x="${pts[i][0]}" y="${pts[i][1]-10}" text-anchor="middle" font-size="13" font-weight="700" fill="var(--ink)">${P(p.v)}</text>`});s.innerHTML=g};
  draw();new ResizeObserver(draw).observe(f)}

/* ---------- fale fácil por mês ---------- */
const COR_TIPO={'Condição insegura':'#e8702a','Ato inseguro':'#c2301c','Risco ambiental':'#d94fa0','Reclamação':'#6a1b9a','Sugestão':'#7e57c2','Elogio':'#1d2e8f','Boa prática':'#1b7d45','Ação corretiva':'#2a8c9a'};
function faleMes(){const R=S.regs.filter(r=>r.tipo==='relato'&&r.relato&&(!S.fFun||r.funcaoId===S.fFun)&&(r.data||'')<=S.mes+'-31');
  const tipos=[...new Set(R.map(r=>r.relato.tipo))].sort((a,b)=>Object.keys(COR_TIPO).indexOf(a)-Object.keys(COR_TIPO).indexOf(b));if(!tipos.length)return '<p class="empty">Nenhum relato registrado.</p>';
  const prim=R.map(r=>r.data.slice(0,7)).sort()[0];let ini=back(S.mes,11);if(prim>ini)ini=prim;const meses=[];for(let m=ini;m<=S.mes;m=back(m,-1))meses.push(m);
  const cnt={};for(const r of R){const k=(r.data||'').slice(0,7)+'|'+r.relato.tipo;cnt[k]=(cnt[k]||0)+1}const mx=Math.max(1,...Object.values(cnt));
  return `<div class="scroll"><div style="display:flex;gap:10px;align-items:flex-end;height:240px;min-width:${meses.length*tipos.length*9}px;padding-top:14px">${meses.map(m=>`<div style="flex:1;display:flex;flex-direction:column;align-items:center;height:100%;justify-content:flex-end;min-width:0"><div style="display:flex;gap:3px;align-items:flex-end;height:200px;width:100%;justify-content:center">${tipos.map(t=>{const v=cnt[m+'|'+t]||0;return `<div title="${esc(t)}: ${v}" style="flex:1;max-width:26px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%"><span style="font-size:11px;color:var(--mut)">${v||''}</span><i style="display:block;width:100%;height:${v/mx*170}px;background:${COR_TIPO[t]||'#2b3640'};border-radius:2px 2px 0 0"></i></div>`}).join('')}</div><span style="font-size:12px;color:var(--mut);margin-top:4px">${fMes(m)}</span></div>`).join('')}</div></div><div class="lg">${tipos.map(t=>`<span><i style="background:${COR_TIPO[t]||'#2b3640'}"></i>${esc(t)}</span>`).join('')}</div>`}

/* ---------- achados ---------- */
function periodo(){const e=S.mes;return S.per==='mes'?[e,e]:S.per==='3m'?[back(e,2),e]:S.per==='12m'?[back(e,11),e]:['0000-00','9999-99']}
function filtRegs(){const [a,b]=periodo();return S.regs.filter(r=>{const m=(r.data||'').slice(0,7);return m>=a&&m<=b&&(!S.fFun||r.funcaoId===S.fFun)&&(!S.fMeta||r.metaId===S.fMeta)})}
const flat=regs=>regs.flatMap(r=>(r.achados||[]).map(a=>({...a,r})));
const is5S=f=>f&&f.tipo==='checklist'&&f.cat==='5S e organização';
const DIMS={cat:['Categoria de risco',a=>a.cat||'Outros'],funcao:['Função',a=>nFun(a.r.funcaoId)],colab:['Colaborador',a=>nCol(a.r.colaboradorId)],setor:['Setor / frente',a=>a.r.setor||'Não informado'],form:['Formulário',a=>a.r.formTitulo||'—'],meta:['Meta',a=>nMeta(a.r.metaId)],grav:['Gravidade',a=>a.grav||'Média'],status:['Status',a=>a.status||'Aberta'],grupo:['Grupo do item',a=>a.grupo||'Desvio livre']};
function vAchados(){
  const regs=filtRegs(),A=flat(regs),hj=hoje();
  const pend=A.filter(a=>a.status!=='Fechada'),venc=pend.filter(a=>a.prazo&&a.prazo<hj),alta=A.filter(a=>a.grav==='Alta');
  let c=0,nc=0;for(const r of regs)if(r.tipo==='checklist')for(const v of Object.values(r.respostas||{})){if(v==='C')c++;else if(v==='NC')nc++}
  const conf=c+nc?c/(c+nc):0;
  const [dn,dk]=DIMS[S.dim];const strat=groupCount(A,dk).map(([k,l])=>({l:k,v:l.length,parts:gravParts(l),t:l.length}));
  const par=groupCount(A,a=>a.texto||'—').slice(0,10);let cum=0;
  // 5S
  const r5=regs.filter(r=>is5S(fm(r.formId)));const grp5={};const lvl=[0,0,0,0,0];
  for(const r of r5){const f=fm(r.formId),gs=[...new Set(f.itens.map(i=>i.grupo))];let L=0,stop=false;
    for(const g of gs){let cc=0,nn=0;for(const it of f.itens.filter(i=>i.grupo===g)){const v=(r.respostas||{})[it.id];if(v==='C')cc++;else if(v==='NC')nn++}
      grp5[g]=grp5[g]||{c:0,n:0};grp5[g].c+=cc;grp5[g].n+=nn;if(!stop&&cc&&!nn)L++;else stop=true}
    lvl[Math.min(4,L)]++}
  const A5=A.filter(a=>a.cat==='5S e organização');
  const AH=A.filter(a=>a.cat==='Trabalho em altura');
  const cats=groupCount(A,a=>a.cat||'Outros').map(x=>x[0]),sets=groupCount(A,a=>a.r.setor||'Não informado').map(x=>x[0]).slice(0,8);
  const hm={};let hmx=1;for(const a of A){const k=(a.cat||'Outros')+'|'+(a.r.setor||'Não informado');hm[k]=(hm[k]||0)+1;hmx=Math.max(hmx,hm[k])}
  const rel=regs.filter(r=>r.tipo==='relato'&&r.relato);
  const months=Array.from({length:6},(_,i)=>back(S.mes,5-i));const byM=months.map(m=>flat(S.regs.filter(r=>(r.data||'').startsWith(m)&&(!S.fFun||r.funcaoId===S.fFun)&&(!S.fMeta||r.metaId===S.fMeta))));const mmx=Math.max(1,...byM.map(l=>l.length));
  const top=strat[0];
  return `<div class="bar1"><h2>${A.length?`${A.length} desvios; ${top?esc(top.l)+' lidera com '+top.v:''}`:'Achados e riscos'}</h2>
   <label class="f">Período<select id="per">${opts([['mes','Mês ('+fMes(S.mes)+')'],['3m','Últimos 3 meses'],['12m','Últimos 12 meses'],['tudo','Tudo']],S.per)}</select></label>
   <label class="f">Mês final<input type="month" id="mes" value="${esc(S.mes)}"></label>
   <label class="f">Função<select id="fFun">${opts(funOrd().map(f=>[f.id,f.nome]),S.fFun,'Todas')}</select></label>
   <label class="f">Meta<select id="fMeta">${opts(metasOrd().map(m=>[m.id,m.titulo]),S.fMeta,'Todas')}</select></label></div>
  <div class="kpis"><div class="k"><b>${A.length}</b><span>desvios em ${regs.length} registros</span></div><div class="k ${pend.length?'warn':'ok'}"><b>${pend.length}</b><span>abertos ou em tratamento</span></div>
   <div class="k ${venc.length?'bad':'ok'}"><b>${venc.length}</b><span>ações vencidas</span></div><div class="k ${conf>=.9?'ok':conf>=.75?'warn':'bad'}"><b>${c+nc?P(conf):'—'}</b><span>conformidade dos checklists</span></div></div>
  <div class="grid"><section class="pn"><h3>Estratificação dos desvios</h3><p class="sub">${alta.length} de gravidade alta no período.</p>
   <label class="f" style="margin-bottom:12px">Estratificar por<select id="dim">${opts(Object.entries(DIMS).map(([k,v])=>[k,v[0]]),S.dim)}</select></label>${hb(strat)}${lgGrav}</section>
  <section class="pn"><h3>Pareto dos itens mais encontrados</h3><p class="sub">Os 10 desvios mais frequentes e o % acumulado sobre o total.</p>${hb(par.map(([k,l])=>{cum+=l.length;return{l:k.length>90?k.slice(0,88)+'…':k,s:(l[0].cat||'')+' · acumulado '+P(cum/A.length),v:l.length,parts:gravParts(l)}}))}</section>
  <section class="pn"><h3>5S — maturidade das áreas</h3><p class="sub">${r5.length} inspeções de 5S. Nível = última maturidade com todos os itens atendidos.</p>
   ${r5.length?hb([0,1,2,3,4].map(i=>({l:'Maturidade '+i,v:lvl[i],t:lvl[i]+' área'+(lvl[i]===1?'':'s'),c:i>=3?'ok':i>=1?'warn':'bad'})),{max:Math.max(1,...lvl)})+'<h3 style="font-size:19px;margin:16px 0 8px">Conformidade por nível</h3>'+hb(Object.entries(grp5).map(([g,x])=>{const v=x.c+x.n?x.c/(x.c+x.n):0;return{l:g,s:x.n+' não atendidos',v,c:cls(v/0.9),t:P(v)}}),{max:1}):'<p class="empty">Nenhuma inspeção de 5S no período.</p>'}
   ${A5.length?'<h3 style="font-size:19px;margin:16px 0 8px">Itens de 5S não atendidos</h3>'+hb(groupCount(A5,a=>a.texto).slice(0,6).map(([k,l])=>({l:k.length>80?k.slice(0,78)+'…':k,s:l[0].grupo,v:l.length,parts:gravParts(l)}))):''}</section>
  <section class="pn"><h3>Trabalho em altura</h3><p class="sub">${AH.length} desvios ligados a queda de altura (checklists, caminhadas e relatos).</p>
   ${AH.length?hb(groupCount(AH,a=>a.texto).slice(0,8).map(([k,l])=>({l:k.length>80?k.slice(0,78)+'…':k,s:(l[0].r.formTitulo||'')+(l[0].grupo?' · '+l[0].grupo:''),v:l.length,parts:gravParts(l)})))+'<h3 style="font-size:19px;margin:16px 0 8px">Por setor</h3>'+hb(groupCount(AH,a=>a.r.setor||'Não informado').map(([k,l])=>({l:k,v:l.length,parts:gravParts(l)}))):'<p class="empty">Nenhum desvio de trabalho em altura no período.</p>'}</section>
  <section class="pn wide"><h3>Demais riscos por setor</h3><p class="sub">Quantidade de desvios por categoria de risco e setor/frente de serviço.</p>${A.length?`<div class="scroll"><table class="mx"><thead><tr><th>Categoria</th>${sets.map(s=>`<th>${esc(s)}</th>`).join('')}<th>Total</th></tr></thead><tbody>${cats.map(c=>`<tr><td>${esc(c)}</td>${sets.map(s=>{const v=hm[c+'|'+s]||0;return `<td class="c" style="background:color-mix(in srgb,var(--bad) ${Math.round(v/hmx*55)}%,transparent)">${v||''}</td>`}).join('')}<td class="c"><b>${A.filter(a=>(a.cat||'Outros')===c).length}</b></td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">Sem desvios no período.</p>'}</section>
  <section class="pn"><h3>Desvios por mês</h3><p class="sub">Seis meses até ${fMes(S.mes)}, por gravidade.</p><div class="cols">${byM.map((l,i)=>`<div><b>${l.length}</b><span class="st" style="height:${l.length/mmx*140}px">${gravParts(l).map(([v,c])=>v?`<i style="height:${v/l.length*100}%;background:var(--${c})"></i>`:'').join('')}</span>${fMes(months[i])}</div>`).join('')}</div>${lgGrav}</section>
  <section class="pn"><h3>Fale Fácil e relatos</h3><p class="sub">${rel.length} relatos no período, por tipo.</p>${hb(groupCount(rel,r=>r.relato.tipo||'—').map(([k,l])=>({l:k,v:l.length,c:/Elogio|Boa|Sugest|corretiva/.test(k)?'ok':'bad'})))}</section>
  <section class="pn wide"><h3>Fale Fácil por mês</h3><p class="sub">Relatos de cada tipo por mês, até ${fMes(S.mes)} (no máximo 12 meses).</p>${faleMes()}</section></div>
  <section class="pn"><h3>Exportar</h3><p class="sub">Planilha Excel com os filtros atuais: registros, desvios e a matriz do mês.</p><button class="btn" data-act="csvA">Baixar Excel (${regs.length} registros, ${A.length} desvios)</button></section>`}


/* ---------- plano de ação / histórico ---------- */
function vAcoes(){const hj=hoje();
  if(S.acTab==='plano'){
    const q=(S.acBusca||'').toLowerCase();
    let A=flat(S.regs).filter(a=>(S.acSt==='pend'?a.status!=='Fechada':S.acSt==='venc'?a.status!=='Fechada'&&a.prazo&&a.prazo<hj:S.acSt==='todas'||a.status===S.acSt)&&(!S.acCat||a.cat===S.acCat)&&(!S.acFun||a.r.funcaoId===S.acFun)&&(!S.acCol||a.r.colaboradorId===S.acCol)&&(!S.acForm||a.r.formId===S.acForm)&&(!S.acMes||(a.r.data||'').startsWith(S.acMes))&&(!q||[a.texto,a.desc,a.acao,a.resp,a.r.setor].join(' ').toLowerCase().includes(q)));
    A.sort((a,b)=>(a.prazo||'9999').localeCompare(b.prazo||'9999'));const shown=A.slice(0,200);S._acLista=A;
    const porPes=groupCount(A,a=>a.r.colaboradorId).map(([k,l])=>({l:nCol(k),s:nFun(by(S.colaboradores,k)?.funcaoId),v:l.length,parts:gravParts(l)}));
    const porItem=groupCount(A,a=>a.texto||'—').slice(0,8).map(([k,l])=>({l:k.length>80?k.slice(0,78)+'…':k,s:l[0].r.formTitulo+' · '+new Set(l.map(x=>x.r.colaboradorId)).size+' pessoa(s)',v:l.length,parts:gravParts(l)}));
    return tabsAc()+`<div class="bar1"><h2>${A.length} ${A.length===1?'não conformidade':'não conformidades'}</h2>
     <label class="f">Situação<select id="acSt">${opts([['pend','Pendentes'],['venc','Vencidas'],['Aberta','Abertas'],['Em tratamento','Em tratamento'],['Fechada','Fechadas'],['todas','Todas']],S.acSt)}</select></label>
     <label class="f">Mês<input type="month" id="acMes" value="${esc(S.acMes||'')}"></label>
     <label class="f">Pessoa<select id="acCol">${opts(colOrd().map(c=>[c.id,c.nome]),S.acCol,'Todas')}</select></label>
     <label class="f">Função<select id="acFun">${opts(funOrd().map(f=>[f.id,f.nome]),S.acFun,'Todas')}</select></label>
     <label class="f">Formulário<select id="acForm">${opts([...S.formularios].sort((a,b)=>a.titulo.localeCompare(b.titulo)).map(f=>[f.id,f.titulo]),S.acForm,'Todos')}</select></label>
     <label class="f">Categoria<select id="acCat">${opts(S.cats.map(c=>[c,c]),S.acCat,'Todas')}</select></label>
     <label class="f">Buscar<input id="acBusca" value="${esc(S.acBusca||'')}" placeholder="item, ação, setor…"></label>
     <button class="btn" data-act="limparAc">Limpar filtros</button><button class="btn p" data-act="xlsxAc" ${A.length?'':'disabled'}>Baixar Excel desta lista</button></div>
     ${A.length?`<div class="grid"><section class="pn"><h3>Quem registrou</h3><p class="sub">Não conformidades por pessoa, com a gravidade.</p>${hb(porPes)}${lgGrav}</section><section class="pn"><h3>Quais itens</h3><p class="sub">Itens que mais aparecem nesta lista.</p>${hb(porItem)}</section></div>`:''}
     ${shown.map(a=>{const v=a.status!=='Fechada'&&a.prazo&&a.prazo<hj;return `<div class="card ac ${v?'venc':''}"><div><div class="t">${esc(a.texto||'Desvio')}</div><div><span class="chip ${esc(a.grav)}">${esc(a.grav||'Média')}</span><span class="chip">${esc(a.cat)}</span>${a.r.setor?`<span class="chip">${esc(a.r.setor)}</span>`:''}</div>
      ${a.desc?`<div class="m">${esc(a.desc)}</div>`:''}<div class="m">Ação: ${esc(a.acao||'não definida')} · Resp.: ${esc(a.resp||'—')} · Prazo: <b style="color:${v?'var(--bad)':'inherit'}">${fData(a.prazo)}</b></div><div class="m"><b>${esc(nCol(a.r.colaboradorId))}</b> · ${esc(a.r.formTitulo)} · ${fData(a.r.data)} · <a href="#" data-act="ver" data-r="${esc(a.r.id)}">abrir registro</a> · <a href="#" data-act="edAcao" data-r="${esc(a.r.id)}" data-a="${esc(a.id)}">editar ação</a></div></div>
      <label class="f">Situação<select data-act="st" data-r="${esc(a.r.id)}" data-a="${esc(a.id)}">${opts(STAT.map(s=>[s,s]),a.status||'Aberta')}</select></label></div>`}).join('')||'<p class="empty">Nenhuma não conformidade com esses filtros.</p>'}${A.length>200?'<p class="empty">Mostrando as 200 primeiras; o Excel traz todas.</p>':''}`}
  const R=S.regs.filter(r=>(r.data||'').startsWith(S.hMes)&&(!S.hCol||r.colaboradorId===S.hCol)).sort((a,b)=>b.data.localeCompare(a.data)||(b.criado||0)-(a.criado||0));
  return tabsAc()+`<div class="bar1"><h2>${R.length} registros em ${fMes(S.hMes)}</h2><label class="f">Mês<input type="month" id="hMes" value="${esc(S.hMes)}"></label><label class="f">Pessoa<select id="hCol">${opts(colOrd().map(c=>[c.id,c.nome]),S.hCol,'Todos')}</select></label><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button class="btn" data-act="pdfLista" ${R.length?'':'disabled'}>PDF dos registros listados</button><label style="display:flex;gap:6px;align-items:center;font-size:14px"><input type="checkbox" id="pdfFotos" checked style="width:20px;min-height:20px">com fotos</label></div></div>
   <div class="pn" style="padding:4px 10px"><table class="lst stack"><thead><tr><th>Data</th><th>Formulário</th><th>Colaborador</th><th>Setor</th><th>Desvios</th></tr></thead><tbody>${R.map(r=>`<tr data-act="ver" data-r="${esc(r.id)}"><td>${fData(r.data)}</td><td>${esc(r.formTitulo)}${r.exemplo?' <span class="chip">exemplo</span>':''}${r.editadoEm?' <span class="chip">editado</span>':''}</td><td>${esc(nCol(r.colaboradorId))}</td><td>${esc(r.setor||'—')}</td><td>${(r.achados||[]).length||''}</td></tr>`).join('')}</tbody></table>${R.length?'':'<p class="empty">Nenhum registro.</p>'}</div>`}
const tabsAc=()=>`<div class="tabs">${[['plano','Não conformidades e plano de ação'],['hist','Histórico de registros']].map(([k,l])=>`<button data-act="acTab" data-v="${k}" class="${S.acTab===k?'on':''}">${l}</button>`).join('')}</div>`;


/* ---------- registro: detalhes, fotos e PDF ---------- */
const fotosReg = id => S.fotos.filter(f => f.registroId === id && f.desvioId !== 'ASSINATURA');
async function fotoBytes(fileId) {
  if (S.fotoCache[fileId]) return S.fotoCache[fileId];
  const r = await aapi('admin_foto', { fileId }); const b = Uint8Array.from(atob(r.base64), c => c.charCodeAt(0)); S.fotoCache[fileId] = b; return b;
}
const ctxPDF = comFotos => ({
  forms: fm, projeto: S.projeto, nomeCol: nCol, funcaoCol: id => nFun(by(S.colaboradores, id)?.funcaoId), chapaCol: id => by(S.colaboradores, id)?.chapa || '',
  assinatura: async r => { const a = S.fotos.filter(f => f.registroId === r.id && f.desvioId === 'ASSINATURA').pop(); return a ? fotoBytes(a.fileId).catch(() => null) : null },
  fotos: async r => { if (!comFotos) return []; const out = []; for (const f of fotosReg(r.id)) { try { out.push({ desvioId: f.desvioId, arquivo: f.arquivo, bytes: await fotoBytes(f.fileId) }) } catch (e) { } } return out }
});
function baixarBlob(nome, blob) { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = nome; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000) }
async function baixarPDF(regs, nome, comFotos = true, btn) {
  if (!regs.length) return toast('Nenhum registro.');
  const t0 = btn?.textContent; if (btn) { btn.disabled = true; btn.textContent = 'Gerando PDF…' }
  try { const b = await PDFSSMA.gerar(regs, ctxPDF(comFotos)); baixarBlob(nome, new Blob([b], { type: 'application/pdf' })) }
  catch (e) { toast('Erro ao gerar o PDF: ' + e.message, 6000) }
  finally { if (btn) { btn.disabled = false; btn.textContent = t0 } }
}
const nomeArq = r => `${r.data} - ${nCol(r.colaboradorId).split(' ').filter((_, i, a) => i === 0 || i === a.length - 1).join(' ')} - ${r.formTitulo}.pdf`.replace(/[\\/:*?"<>|]/g, '-');
function verReg(id) {
  const r = by(S.regs, id); if (!r) return; const f = fm(r.formId);
  let h = `<p style="color:var(--mut);margin-top:0">${esc(nCol(r.colaboradorId))} · ${esc(nFun(r.funcaoId))} · ${fData(r.data)} · ${esc(r.setor || 'sem setor')}${r.respSetor ? ' · resp. ' + esc(r.respSetor) : ''}${r.enviadoEm ? ' · enviado ' + fData(r.enviadoEm) + ' ' + String(r.enviadoEm).slice(11, 16) : ''}${r.editadoEm ? ' · <b>editado ' + (r.editadoPor ? 'pela coordenação' : 'pelo supervisor') + ' em ' + fData(r.editadoEm) + ' ' + String(r.editadoEm).slice(11, 16) + '</b>' : ''}</p>
   <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"><button class="btn p" data-pdf="1">Baixar PDF</button><button class="btn" data-pdf="0">PDF sem fotos</button></div>`;
  const F = fotosReg(r.id); if (F.length) h += `<div class="fotos" id="thumbs">${F.map(x => `<div class="ph" data-f="${esc(x.fileId)}" title="${esc(x.arquivo)}"></div>`).join('')}</div><p style="font-size:12px;color:var(--mut)">${F.length} foto(s) no Drive.</p>`;
  if (r.tipo === 'checklist' && f) { const L = { C: 'Atende', NC: 'Não atende', NA: 'N/A' }; h += `<table class="lst"><tbody>${f.itens.map((it, i) => { const v = (r.respostas || {})[it.id]; return `<tr><td style="width:28px;color:var(--mut)">${i + 1}</td><td>${esc(it.texto)}</td><td style="white-space:nowrap;font-weight:700;color:${v === 'NC' ? 'var(--bad)' : v === 'C' ? 'var(--ok)' : 'var(--mut)'}">${L[v] || '—'}</td></tr>` }).join('')}</tbody></table>` }
  if (r.relato) h += `<p><b>${esc(r.relato.tipo)}</b> — ${esc(r.relato.desc)}${r.relato.causa ? '<br>Causa: ' + esc(r.relato.causa) : ''}</p>`;
  if (r.tema || r.equipe) h += `<p>Tema: <b>${esc(r.tema || '—')}</b> · Equipe: ${esc(r.equipe || '—')} · ${r.participantes || 0} participantes</p>`;
  if ((r.achados || []).length) h += `<h3 style="font-size:20px;margin:14px 0 6px">Desvios</h3>` + r.achados.map(a => `<div class="card"><div class="t">${esc(a.texto)}</div><span class="chip ${esc(a.grav)}">${esc(a.grav)}</span><span class="chip">${esc(a.cat)}</span><span class="chip">${esc(a.status)}</span><div class="m">${esc(a.desc || '')} ${a.acao ? '· Ação: ' + esc(a.acao) : ''} ${a.resp ? '· ' + esc(a.resp) : ''} ${a.prazo ? '· até ' + fData(a.prazo) : ''}</div></div>`).join('');
  if (r.obs) h += `<p>Observações: ${esc(r.obs)}</p>`;
  h += `<div style="display:flex;gap:8px;justify-content:end;flex-wrap:wrap;margin-top:14px"><button class="btn p" data-ed="1">Editar registro</button><button class="btn d" data-del="1">Cancelar registro</button></div>`;
  modal(r.formTitulo || 'Registro', h, async b => {
    b.onclick = async e => {
      const x = e.target.closest('[data-pdf],[data-del],[data-ed]'); if (!x) return;
      if (x.dataset.pdf) return baixarPDF([r], nomeArq(r), x.dataset.pdf === '1', x);
      if (x.dataset.ed) return editarRegAdm(r.id);
      cancelarRegAdm(r);
    };
    for (const el of $$('#thumbs .ph', b)) { try { const by = await fotoBytes(el.dataset.f); const u = URL.createObjectURL(new Blob([by], { type: 'image/jpeg' })); el.innerHTML = `<img src="${u}" alt="">` } catch (e) { el.textContent = '—' } }
  });
}

/* ---------- edição e cancelamento pela coordenação ---------- */
function cancelarRegAdm(r) {
  modal('Cancelar registro', `<p>O registro <b>${esc(r.formTitulo)}</b> de ${esc(nCol(r.colaboradorId))}, ${fData(r.data)}, sai das metas e do plano de ação. Ele fica guardado na aba “Cancelados” da planilha, e as fotos continuam no Drive.</p><label class="f">Motivo<textarea id="motAdm" placeholder="Ex.: registro duplicado"></textarea></label><div style="display:flex;gap:10px;justify-content:end;margin-top:12px"><button class="btn" data-x>Voltar</button><button class="btn d" id="okAdm">Cancelar registro</button></div>`, b => {
    $('#okAdm', b).onclick = async ev => { ev.target.disabled = true; try { await aapi('admin_excluir', { registroId: r.id, motivo: $('#motAdm', b).value.trim() }); S.regs = S.regs.filter(x => x.id !== r.id); closeM(); toast('Registro cancelado'); pinta() } catch (er) { ev.target.disabled = false; toast(er.message, 6000) } };
  });
}
let ER = null;
function editarRegAdm(id) {
  const r0 = by(S.regs, id); if (!r0) return; ER = JSON.parse(JSON.stringify(r0)); ER.achados = ER.achados || [];
  const ov = modal('Editar registro', '<div id="erB"></div>'); drawER($('#erB', ov));
}
function drawER(b) {
  const r = ER, f = fm(r.formId) || { itens: [], tipos: [], problemas: [] }, achI = {}; r.achados.forEach(a => { if (a.itemId) achI[a.itemId] = a });
  const catOpts = sel => opts(S.cats.map(c => [c, c]), sel || '');
  const campos = (a, k) => `<div class="fs" style="margin:8px 0 0"><label class="f">Gravidade<select data-er="${k}|grav">${opts(GRAV.map(g => [g, g]), a.grav || 'Média')}</select></label><label class="f">Categoria de risco<select data-er="${k}|cat">${catOpts(a.cat)}</select></label>
    <label class="f">Descrição<input data-er="${k}|desc" value="${esc(a.desc || '')}"></label><label class="f">Ação corretiva<input data-er="${k}|acao" value="${esc(a.acao || '')}"></label>
    <label class="f">Responsável<input data-er="${k}|resp" value="${esc(a.resp || '')}"></label><label class="f">Prazo<input type="date" data-er="${k}|prazo" value="${esc(a.prazo || '')}"></label>
    <label class="f">Situação<select data-er="${k}|status">${opts(STAT.map(x => [x, x]), a.status || 'Aberta')}</select></label></div>`;
  let corpo = '';
  if (r.tipo === 'checklist') {
    let g = null;
    corpo = f.itens.map((it, i) => { const v = (r.respostas || {})[it.id] || ''; let h = ''; if (it.grupo !== g) { g = it.grupo; h = g ? `<div class="gh" style="font-size:16px">${esc(g)}</div>` : '' }
      return h + `<div class="card" style="${v === 'NC' ? 'border-left:5px solid var(--bad)' : ''}"><div style="display:flex;gap:10px;align-items:flex-start"><span style="color:var(--mut);width:22px;flex:none">${i + 1}</span><span style="flex:1">${esc(it.texto)}</span><select data-er="resp|${esc(it.id)}" style="width:140px;flex:none">${opts([['C', 'Atende'], ['NC', 'Não atende'], ['NA', 'N/A']], v, 'Sem resposta')}</select></div>${v === 'NC' && achI[it.id] ? campos(achI[it.id], 'i|' + it.id) : ''}</div>` }).join('');
  } else if (r.tipo === 'relato') {
    const rl = r.relato = r.relato || {}, prob = (f.problemas || []).includes(rl.tipo), a = r.achados[0];
    corpo = `<div class="fs"><label class="f">Tipo<select data-er="rel|tipo">${opts((f.tipos || []).map(t => [t, t]), rl.tipo || '')}</select></label><label class="f">Local<input data-er="rel|local" value="${esc(rl.local || '')}"></label><label class="f">Equipamento<input data-er="rel|equip" value="${esc(rl.equip || '')}"></label></div>
     <label class="f">Descrição<textarea data-er="rel|desc">${esc(rl.desc || '')}</textarea></label><label class="f" style="margin-top:8px">Causa<textarea data-er="rel|causa">${esc(rl.causa || '')}</textarea></label>${prob && a ? '<h3 style="font-size:18px;margin:12px 0 0">Plano de ação</h3>' + campos(a, 'a|0') : ''}`;
  } else {
    corpo = `<div class="fs"><label class="f">Tema / pauta<input data-er="f|tema" value="${esc(r.tema || '')}"></label><label class="f">Equipe<input data-er="f|equipe" value="${esc(r.equipe || '')}"></label><label class="f">Nº de participantes<input type="number" min="0" data-er="f|participantes" value="${esc(r.participantes || '')}"></label></div>
     <h3 style="font-size:18px;margin:12px 0 4px">Desvios observados</h3>${r.achados.map((a, i) => `<div class="card"><div style="display:flex;justify-content:space-between;align-items:center"><b>Desvio ${i + 1}</b><button class="btn s d" data-erx="rm|${i}">Remover</button></div>${campos(a, 'a|' + i)}</div>`).join('') || '<p style="color:var(--mut)">Nenhum desvio.</p>'}<button class="btn s" data-erx="add|0">Adicionar desvio</button>`;
  }
  b.innerHTML = `<p style="color:var(--mut);margin-top:0">${esc(r.formTitulo)} · ${esc(nCol(r.colaboradorId))}. A meta e o formulário não mudam. A alteração fica marcada como “editado pela coordenação”.</p>
   <div class="fs"><label class="f">Data<input type="date" data-er="f|data" value="${esc(r.data || '')}"></label><label class="f">Projeto<input data-er="f|projeto" value="${esc(r.projeto || '')}"></label>
   <label class="f">Frente de serviço / setor<input data-er="f|setor" value="${esc(r.setor || '')}"></label><label class="f">Responsável pela frente / setor<input data-er="f|respSetor" value="${esc(r.respSetor || '')}"></label>
   ${f.campoExtra ? `<label class="f">${esc(f.campoExtra)}<input data-er="f|extra" value="${esc(r.extra || '')}"></label>` : ''}</div>${corpo}
   <label class="f" style="margin-top:10px">Observações<textarea data-er="f|obs">${esc(r.obs || '')}</textarea></label>
   <div style="display:flex;gap:10px;justify-content:end;margin-top:14px;position:sticky;bottom:-20px;background:var(--card);padding:10px 0"><button class="btn" data-x>Descartar</button><button class="btn p" data-erx="save|0">Salvar alterações</button></div>`;
  b.onchange = b.oninput = e => {
    const t = e.target, k = t.dataset.er; if (!k) return; const p = k.split('|');
    if (p[0] === 'f') r[p[1]] = t.value;
    else if (p[0] === 'rel') { r.relato[p[1]] = t.value; if (p[1] === 'tipo' && e.type === 'change') { if ((f.problemas || []).includes(t.value)) { if (!r.achados[0]) r.achados = [{ id: uid('a'), texto: r.relato.desc || t.value, grupo: t.value, cat: 'Outros', grav: 'Média', status: 'Aberta' }] } else r.achados = []; drawER(b) } }
    else if (p[0] === 'resp' && e.type === 'change') {
      r.respostas = r.respostas || {}; if (t.value) r.respostas[p[1]] = t.value; else delete r.respostas[p[1]];
      if (t.value === 'NC' && !achI[p[1]]) { const it = f.itens.find(x => x.id === p[1]); r.achados.push({ id: uid('a'), itemId: it.id, texto: it.texto, grupo: it.grupo || '', cat: it.cat || f.cat || 'Outros', grav: 'Média', status: 'Aberta' }) }
      if (t.value !== 'NC') r.achados = r.achados.filter(a => a.itemId !== p[1]);
      drawER(b);
    }
    else if (p[0] === 'i') { const a = achI[p[1]]; if (a) a[p[2]] = t.value }
    else if (p[0] === 'a') { const a = r.achados[+p[1]]; if (a) { a[p[2]] = t.value; if (p[2] === 'desc' && r.tipo !== 'checklist') a.texto = t.value.slice(0, 140) } }
  };
  b.onclick = async e => {
    const x = e.target.closest('[data-erx]'); if (!x) return; const [op, i] = x.dataset.erx.split('|');
    if (op === 'rm') { r.achados.splice(+i, 1); drawER(b) }
    else if (op === 'add') { r.achados.push({ id: uid('a'), texto: '', grupo: 'Desvio livre', cat: 'Outros', grav: 'Média', status: 'Aberta' }); drawER(b) }
    else if (op === 'save') {
      if (!String(r.setor || '').trim()) return toast('Informe a frente de serviço / setor.');
      if (r.tipo === 'atividade') r.achados = r.achados.filter(a => (a.desc || '').trim()).map(a => ({ ...a, texto: (a.texto || a.desc).slice(0, 140) }));
      if (r.tipo === 'relato' && r.achados[0]) r.achados[0].texto = (r.relato.desc || r.relato.tipo || '').slice(0, 140);
      x.disabled = true;
      try { const j = await aapi('admin_editar', { registro: r }); const i2 = S.regs.findIndex(q => q.id === r.id); S.regs[i2] = { ...r, ...j.registro }; closeM(); toast('Registro atualizado'); pinta(); verReg(r.id) }
      catch (er) { x.disabled = false; toast(er.message, 6000) }
    }
  };
}
function editarAcao(rid, aid) {
  const r = by(S.regs, rid), a = r && (r.achados || []).find(x => x.id === aid); if (!a) return;
  modal('Editar ação', `<p style="margin-top:0"><b>${esc(a.texto)}</b><br><span style="color:var(--mut)">${esc(nCol(r.colaboradorId))} · ${esc(r.formTitulo)} · ${fData(r.data)}</span></p>
   <div class="fs"><label class="f">Ação corretiva<input id="eaA" value="${esc(a.acao || '')}"></label><label class="f">Responsável<input id="eaR" value="${esc(a.resp || '')}"></label>
   <label class="f">Prazo<input id="eaP" type="date" value="${esc(a.prazo || '')}"></label><label class="f">Situação<select id="eaS">${opts(STAT.map(x => [x, x]), a.status || 'Aberta')}</select></label></div>
   <div style="display:flex;gap:10px;justify-content:end"><button class="btn" data-x>Voltar</button><button class="btn p" id="eaOk">Salvar</button></div>`, b => {
    $('#eaOk', b).onclick = async ev => {
      const v = { acaoCorretiva: $('#eaA', b).value.trim(), responsavel: $('#eaR', b).value.trim(), prazo: $('#eaP', b).value, status: $('#eaS', b).value };
      ev.target.disabled = true;
      try { await aapi('admin_status', { desvioId: aid, ...v }); Object.assign(a, { acao: v.acaoCorretiva, resp: v.responsavel, prazo: v.prazo, status: v.status }); closeM(); toast('Ação atualizada'); pinta() }
      catch (er) { ev.target.disabled = false; toast(er.message, 6000) }
    };
  });
}

/* ---------- avisos e mensagens ---------- */
function vAvisos() {
  const evt = S.avisos.filter(a => a.para === 'ADMIN').slice(0, 40), msg = S.avisos.filter(a => a.para !== 'ADMIN').slice(0, 60);
  const alvoTxt = p => p === 'todos' ? 'Todos' : p.startsWith('F:') ? 'Funções: ' + p.slice(2).split(',').map(nFun).join(', ') : p.startsWith('P:') ? p.slice(2).split(',').map(nCol).join(', ') : p;
  return `<div class="bar1"><h2>Avisos e mensagens</h2></div><div class="grid">
  <section class="pn"><h3>Enviar mensagem</h3><p class="sub">Chega como notificação no celular de quem ativou e fica na tela de Avisos do app.</p>
   <label class="f">Título<input id="avT" maxlength="80" placeholder="Ex.: Auditoria de 5S na sexta"></label><label class="f" style="margin-top:10px">Mensagem<textarea id="avX" rows="4"></textarea></label>
   <label class="f" style="margin-top:10px">Para<select id="avP">${opts([['todos', 'Todos'], ['funcoes', 'Funções escolhidas'], ['pessoas', 'Pessoas escolhidas']], S.avPara || 'todos')}</select></label>
   ${S.avPara === 'funcoes' ? `<div style="margin-top:8px">${funOrd().map(f => `<label style="display:flex;gap:8px;align-items:center;min-height:38px"><input type="checkbox" style="width:22px;min-height:22px" data-avid value="${esc(f.id)}">${esc(f.nome)}</label>`).join('')}</div>` : ''}
   ${S.avPara === 'pessoas' ? `<div style="margin-top:8px">${colOrd().map(c => `<label style="display:flex;gap:8px;align-items:center;min-height:38px"><input type="checkbox" style="width:22px;min-height:22px" data-avid value="${esc(c.id)}">${esc(c.nome)} ${S.push[c.id] ? '' : '<small style="color:var(--mut)">(sem notificação ativa)</small>'}</label>`).join('')}</div>` : ''}
   <button class="btn p" data-act="enviarAviso" style="margin-top:12px">Enviar</button></section>
  <section class="pn"><h3>Notificações para a coordenação</h3><p class="sub">Novos registros e o resumo de pendências chegam aqui${S.alertas.emailAdmin ? ' e no e-mail ' + esc(S.alertas.emailAdmin) : ''}.</p>
   <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"><button class="btn" data-act="notifAdm">Receber notificações neste aparelho</button><button class="btn s" data-act="testePush">Testar</button></div>
   ${evt.map(a => `<div class="card"><div class="t">${esc(a.titulo)}</div><div class="m">${fData(a.data)} ${String(a.data).slice(11, 16)}</div><div style="white-space:pre-line;font-size:14px">${esc(a.texto).slice(0, 600)}</div></div>`).join('') || '<p class="empty">Nada ainda.</p>'}</section>
  <section class="pn wide"><h3>Mensagens e alertas enviados</h3>${msg.map(a => `<div class="card"><div class="t">${esc(a.titulo)} <span class="chip">${a.tipo === 'alerta' ? 'alerta automático' : 'mensagem'}</span></div><div class="m">${fData(a.data)} ${String(a.data).slice(11, 16)} · ${esc(alvoTxt(String(a.para)))}</div><div style="white-space:pre-line;font-size:14px">${esc(a.texto)}</div></div>`).join('') || '<p class="empty">Nenhuma mensagem enviada.</p>'}</section></div>`;
}

/* ---------- administração ---------- */
const ADM = [['alvos', 'Metas por função'], ['metas', 'Metas e formulários'], ['funcoes', 'Funções'], ['colabs', 'Pessoas e PINs'], ['forms', 'Formulários'], ['cats', 'Categorias de risco'], ['alertas', 'Alertas'], ['sistema', 'Sistema']];
function vAdmin() {
  const t = `<div class="bar1"><h2>Administração</h2></div><div class="tabs">${ADM.map(([k, l]) => `<button data-act="adm" data-v="${k}" class="${S.adm === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const M = metasOrd(), FU = funOrd();
  if (S.adm === 'alvos') return t + `<section class="pn"><h3>Programado mensal por função</h3><p class="sub">Quantidade por mês que cada pessoa da função deve realizar. Exceções individuais ficam em Pessoas e PINs.</p>
   <div class="scroll"><table class="mx ag"><thead><tr><th>Função</th>${M.map(m => `<th>${esc(m.titulo)}</th>`).join('')}</tr></thead><tbody>${FU.map(f => `<tr><td>${esc(f.nome)}</td>${M.map(m => { const pv = S.pend[m.id]?.[f.id]; return `<td><input type="number" min="0" inputmode="numeric" data-alvo="${esc(m.id)}|${esc(f.id)}" value="${esc(pv ?? (m.alvos || {})[f.id] ?? 0)}" aria-label="${esc(m.titulo + ' — ' + f.nome)}"></td>` }).join('')}</tr>`).join('')}</tbody></table></div>
   <div style="margin-top:12px;display:flex;gap:10px;align-items:center"><button class="btn p" data-act="saveAlvos">Salvar alterações</button><span id="pendN" style="color:var(--mut);font-size:14px">${Object.keys(S.pend).length ? 'Alterações não salvas' : ''}</span></div></section>`;
  if (S.adm === 'metas') return t + `<div style="margin-bottom:12px"><button class="btn p" data-act="editMeta" data-v="">Nova meta</button></div>` + M.map(m => `<div class="card ac"><div><div class="t">${esc(m.titulo)}</div><div class="m">Formulários: ${(m.formIds || []).map(i => esc(fm(i)?.titulo || '?')).join(', ') || 'nenhum'}</div></div><div style="display:flex;gap:6px;justify-content:end"><button class="btn s" data-act="editMeta" data-v="${esc(m.id)}">Editar</button><button class="btn s d" data-act="delMeta" data-v="${esc(m.id)}">Excluir</button></div></div>`).join('');
  if (S.adm === 'funcoes') return t + `<section class="pn"><h3>Funções</h3><p class="sub">Renomeie e saia do campo para salvar.</p>${FU.map(f => { const n = S.colaboradores.filter(c => c.funcaoId === f.id).length; return `<div style="display:flex;gap:8px;margin-bottom:8px;align-items:center"><input data-fun="${esc(f.id)}" value="${esc(f.nome)}"><span style="font-size:13px;color:var(--mut);white-space:nowrap">${n} pessoa${n === 1 ? '' : 's'}</span><button class="btn s d" data-act="delFun" data-v="${esc(f.id)}" ${n ? 'disabled title="Há pessoas nesta função"' : ''}>Excluir</button></div>` }).join('')}
   <div style="display:flex;gap:8px;margin-top:14px"><input id="novaFun" placeholder="Nova função"><button class="btn p" data-act="addFun">Adicionar</button></div></section>`;
  if (S.adm === 'colabs') return t + `<div class="note info">Cada pessoa entra no app com o nome e o PIN abaixo. Entregue o PIN pessoalmente. Para bloquear o acesso de alguém, desative a pessoa ou gere um PIN novo.</div><div style="margin-bottom:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn p" data-act="editCol" data-v="">Nova pessoa</button><button class="btn" data-act="listaPins">Lista de PINs para impressão</button></div>
   <div class="pn" style="padding:4px 10px"><table class="lst stack"><thead><tr><th>Nome</th><th>Função</th><th>PIN</th><th>Notificações</th><th>Situação</th><th></th></tr></thead><tbody>${[...S.colaboradores].sort((a, b) => a.nome.localeCompare(b.nome)).map(c => `<tr><td>${esc(c.nome)}<br><small style="color:var(--mut)">${esc(c.chapa || '')}${c.email ? ' · ' + esc(c.email) : ''}</small></td><td>${esc(nFun(c.funcaoId))}</td><td style="font-family:'Barlow Condensed',sans-serif;font-size:20px;letter-spacing:2px">${esc(c.pin || '—')}</td><td>${S.push[c.id] ? 'Ativas' : '—'}</td><td>${c.ativo === false ? '<span class="chip Alta">Desativado</span>' : 'Ativo'}</td><td style="text-align:right;white-space:nowrap"><button class="btn s" data-act="editCol" data-v="${esc(c.id)}">Editar</button></td></tr>`).join('')}</tbody></table></div>`;
  if (S.adm === 'forms') return t + `<div style="margin-bottom:12px"><button class="btn p" data-act="editForm" data-v="">Novo formulário</button></div>` + [...S.formularios].sort((a, b) => a.titulo.localeCompare(b.titulo)).map(f => `<div class="card ac"><div><div class="t">${esc(f.titulo)} ${f.codigo ? `<span class="chip">${esc(f.codigo)}</span>` : ''}</div><div class="m">${{ checklist: 'Checklist', relato: 'Relato', atividade: 'Atividade / reunião' }[f.tipo] || f.tipo} · ${f.tipo === 'checklist' ? f.itens.length + ' itens' : f.tipo === 'relato' ? (f.tipos || []).join(', ') : 'tema, equipe, participantes e desvios'} · usado em: ${S.metas.filter(m => (m.formIds || []).includes(f.id)).map(m => esc(m.titulo)).join(', ') || 'nenhuma meta'}</div></div><div style="display:flex;gap:6px;justify-content:end"><button class="btn s" data-act="editForm" data-v="${esc(f.id)}">Editar</button><button class="btn s d" data-act="delForm" data-v="${esc(f.id)}">Excluir</button></div></div>`).join('');
  if (S.adm === 'cats') return t + `<section class="pn"><h3>Categorias de risco</h3><p class="sub">Uma por linha. Usadas para estratificar os desvios (5S, trabalho em altura e demais riscos).</p><textarea id="catsTa" rows="14">${esc(S.cats.join('\n'))}</textarea><button class="btn p" data-act="saveCats" style="margin-top:10px">Salvar categorias</button></section>`;
  if (S.adm === 'alertas') {
    const a = S.alertas;
    return t + `<section class="pn" style="max-width:820px"><h3>Alertas de metas atrasadas</h3><p class="sub">Os alertas saem uma vez por dia, no horário escolhido, só nos dias marcados. Quem estiver em dia não recebe nada.</p>
     <label style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="checkbox" id="alAtivo" style="width:22px;min-height:22px" ${a.ativo ? 'checked' : ''}>Alertas ligados</label>
     <div class="fs"><label class="f">Horário de envio<select id="alHora">${opts(Array.from({ length: 16 }, (_, i) => i + 6).map(h => [String(h), pad(h) + ':00']), String(a.hora))}</select></label>
     <label class="f">Quando alguém está atrasado<select id="alRegra">${opts([['proporcional', 'Ritmo proporcional (ex.: meta 4, no dia 15 deveria ter 2)'], ['total', 'Meta do mês ainda não completa']], a.regra)}</select></label></div>
     <div style="font-size:13px;color:var(--mut);font-weight:600;margin:6px 0">Dias do mês em que os alertas saem</div>
     <div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;max-width:420px">${Array.from({ length: 31 }, (_, i) => i + 1).map(d => `<button type="button" class="btn s ${(a.dias || []).includes(d) ? 'p' : ''}" data-act="dia" data-v="${d}" style="min-height:42px">${d}</button>`).join('')}</div>
     <label style="display:flex;gap:10px;align-items:center;min-height:44px;margin-top:8px"><input type="checkbox" id="alUlt" style="width:22px;min-height:22px" ${a.ultimoDia ? 'checked' : ''}>Também no último dia de cada mês</label>
     <label style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="checkbox" id="alVenc" style="width:22px;min-height:22px" ${a.acoesVencidas ? 'checked' : ''}>Incluir ações do plano de ação com prazo vencido</label>
     <h3 style="font-size:20px;margin:14px 0 4px">Como os alertas chegam</h3>
     <label style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="checkbox" id="alPush" style="width:22px;min-height:22px" ${a.push ? 'checked' : ''}>Notificação no celular (quem ativou no app)</label>
     <label style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="checkbox" id="alEmail" style="width:22px;min-height:22px" ${a.email ? 'checked' : ''}>E-mail para os líderes (quem tem e-mail cadastrado)</label>
     <label style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="checkbox" id="alRes" style="width:22px;min-height:22px" ${a.resumoAdmin ? 'checked' : ''}>Resumo de pendências para a coordenação</label>
     <label class="f" style="max-width:420px">E-mail da coordenação para o resumo<input id="alMail" type="email" value="${esc(a.emailAdmin || '')}" placeholder="opcional"></label>
     <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px"><button class="btn p" data-act="saveAlertas">Salvar alertas</button><button class="btn" data-act="rodarAlertas">Enviar os alertas agora</button></div></section>`;
  }
  return t + `<section class="pn" style="max-width:820px"><h3>Sistema</h3>
   <label class="f" style="max-width:420px">Nome do projeto (aparece nos formulários e no PDF)<input id="projNome" value="${esc(S.projeto)}"></label><button class="btn" data-act="saveProj" style="margin-top:8px">Salvar nome do projeto</button>
   <h3 style="font-size:20px;margin:18px 0 6px">Edição pelos supervisores</h3><p style="font-size:14px;color:var(--mut);margin-top:0">Por quantos dias depois do envio o supervisor pode corrigir um registro dele. Use 0 para não permitir edição. Registros editados aparecem marcados como “editado”.</p>
   <div style="display:flex;gap:8px;align-items:end;flex-wrap:wrap"><label class="f" style="max-width:200px">Dias para editar<input id="edDias" type="number" min="0" max="365" inputmode="numeric" value="${esc(S.edicaoDias ?? 30)}"></label><button class="btn" data-act="saveEd">Salvar</button></div>
   <h3 style="font-size:20px;margin:18px 0 6px">Onde ficam os dados</h3><p><a href="${esc(S.planilha)}" target="_blank" rel="noopener">Abrir a planilha de dados</a> · <a href="${esc(S.pasta)}" target="_blank" rel="noopener">Abrir a pasta de fotos no Drive</a></p>
   <p style="font-size:14px;color:var(--mut)">A senha da administração fica no Apps Script, em Configurações do projeto › Propriedades do script › ADMIN_PASSWORD. Ao trocar, todos os acessos de administração precisam entrar de novo.</p>
   <h3 style="font-size:20px;margin:18px 0 6px">Exportar tudo</h3><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-act="xlsxTudo">Planilha Excel com todos os registros e desvios</button></div>
   <h3 style="font-size:20px;margin:18px 0 6px">Sessão</h3><button class="btn d" data-act="sairAdm">Sair da administração neste aparelho</button></section>`;
}
function editMeta(id) {
  const m = id ? by(S.metas, id) : { id: uid('m'), titulo: '', ordem: S.metas.length, formIds: [], alvos: {} };
  modal(id ? 'Editar meta' : 'Nova meta', `<label class="f">Nome da meta<input id="emT" value="${esc(m.titulo)}"></label><label class="f" style="margin:10px 0;max-width:160px">Ordem<input id="emO" type="number" value="${esc(m.ordem ?? 0)}"></label>
   <div style="font-size:13px;color:var(--mut);font-weight:600">Formulários / itens a fazer</div>${[...S.formularios].sort((a, b) => a.titulo.localeCompare(b.titulo)).map(f => `<label style="display:flex;gap:10px;align-items:center;min-height:40px"><input type="checkbox" style="width:22px;min-height:22px" value="${esc(f.id)}" ${(m.formIds || []).includes(f.id) ? 'checked' : ''}>${esc(f.titulo)}</label>`).join('')}
   <div style="text-align:right;margin-top:12px"><button class="btn p" id="emS">Salvar</button></div>`, b => {
    $('#emS', b).onclick = async () => { const t = $('#emT', b).value.trim(); if (!t) { toast('Informe o nome.'); return } try { await put('metas', { ...m, titulo: t, ordem: +$('#emO', b).value || 0, formIds: $$('input[type=checkbox]:checked', b).map(x => x.value) }); closeM(); pinta(); toast('Meta salva') } catch (e) { } }
  })
}
function editCol(id) {
  const c = id ? by(S.colaboradores, id) : { id: uid('c'), nome: '', chapa: '', funcaoId: '', pin: '', email: '', ativo: true, alvos: {} };
  const rows = () => metasOrd().map(m => { const def = +((m.alvos || {})[c.funcaoId] || 0); const v = (c.alvos || {})[m.id]; return `<tr><td>${esc(m.titulo)}</td><td><input type="number" min="0" data-ov="${esc(m.id)}" placeholder="${def}" value="${v === undefined || v === null ? '' : esc(v)}"></td></tr>` }).join('');
  modal(id ? 'Editar pessoa' : 'Nova pessoa', `<div class="fs"><label class="f">Nome<input id="ecN" value="${esc(c.nome)}"></label><label class="f">Chapa / matrícula<input id="ecC" value="${esc(c.chapa)}"></label>
   <label class="f">Função<select id="ecF">${opts(funOrd().map(f => [f.id, f.nome]), c.funcaoId, 'Selecione')}</select></label><label class="f">E-mail (opcional, para alertas)<input id="ecE" type="email" value="${esc(c.email || '')}"></label>
   <label class="f">PIN de 4 números<input id="ecP" inputmode="numeric" maxlength="4" value="${esc(c.pin || '')}" placeholder="gerado ao salvar"></label>
   <label style="display:flex;gap:10px;align-items:center;min-height:44px;align-self:end"><input type="checkbox" id="ecA" style="width:22px;min-height:22px" ${c.ativo !== false ? 'checked' : ''}>Ativo (pode entrar no app)</label></div>
   <button class="btn s" id="ecNovo">Gerar PIN novo</button>
   <p style="font-size:14px;color:var(--mut)">Metas individuais: deixe vazio para usar o programado da função (mostrado em cinza).</p><table class="lst ag"><tbody>${rows()}</tbody></table><div style="text-align:right;margin-top:12px"><button class="btn p" id="ecS">Salvar</button></div>`, b => {
    $('#ecF', b).onchange = () => { $$('[data-ov]', b).forEach(i => { const m = by(S.metas, i.dataset.ov); i.placeholder = +((m.alvos || {})[$('#ecF', b).value] || 0) }) };
    $('#ecNovo', b).onclick = () => { let p; const us = new Set(S.colaboradores.map(x => x.pin)); do { p = String(1000 + Math.floor(Math.random() * 9000)) } while (us.has(p)); $('#ecP', b).value = p };
    $('#ecS', b).onclick = async () => {
      const n = $('#ecN', b).value.trim(), f = $('#ecF', b).value, pin = $('#ecP', b).value.trim();
      if (!n || !f) { toast('Informe nome e função.'); return }
      if (pin && !/^\d{4}$/.test(pin)) { toast('O PIN deve ter 4 números.'); return }
      if (pin && S.colaboradores.some(x => x.pin === pin && x.id !== c.id)) { toast('Esse PIN já é de outra pessoa.'); return }
      const al = {}; $$('[data-ov]', b).forEach(i => { if (i.value !== '') al[i.dataset.ov] = +i.value });
      try { await put('colaboradores', { ...c, nome: n, chapa: $('#ecC', b).value.trim(), funcaoId: f, email: $('#ecE', b).value.trim(), pin, ativo: $('#ecA', b).checked, alvos: al }); closeM(); pinta(); toast('Pessoa salva' + (pin ? '' : ': PIN gerado')) } catch (e) { }
    };
  })
}
let FD = null;
function editForm(id) { const o = id ? fm(id) : { id: uid('f'), codigo: '', titulo: '', tipo: 'checklist', cat: 'Outros', campoExtra: '', nota: '', itens: [], tipos: [], problemas: [] }; FD = JSON.parse(JSON.stringify(o)); FD.itens = FD.itens || []; const ov = modal(id ? 'Editar formulário' : 'Novo formulário', '<div id="fdB"></div>'); drawFD($('#fdB', ov)) }
function drawFD(b) {
  const f = FD; b.innerHTML = `<div class="fs"><label class="f">Título<input data-fd="titulo" value="${esc(f.titulo)}"></label><label class="f">Código<input data-fd="codigo" value="${esc(f.codigo)}"></label>
  <label class="f">Tipo<select data-fd="tipo" data-re="1">${opts([['checklist', 'Checklist (Atende / Não atende / N/A)'], ['relato', 'Relato (Fale Fácil, elogios)'], ['atividade', 'Atividade / reunião (tema e desvios)']], f.tipo)}</select></label>
  <label class="f">Categoria de risco padrão<select data-fd="cat">${opts(S.cats.map(c => [c, c]), f.cat)}</select></label>
  <label class="f">Campo extra no cabeçalho (opcional)<input data-fd="campoExtra" value="${esc(f.campoExtra || '')}" placeholder="Ex.: Item avaliado"></label></div>
  ${f.tipo === 'checklist' ? `<div style="font-size:13px;color:var(--mut);font-weight:600">Itens (${f.itens.length}) — grupo, pergunta e categoria de risco</div>${f.itens.map((it, i) => `<div class="it"><input data-it="${i}|grupo" value="${esc(it.grupo)}" placeholder="Grupo"><textarea data-it="${i}|texto" rows="2">${esc(it.texto)}</textarea><select data-it="${i}|cat">${opts(S.cats.map(c => [c, c]), it.cat || f.cat)}</select><div style="display:flex;gap:4px"><button class="btn s" data-fi="up|${i}" aria-label="Subir">↑</button><button class="btn s" data-fi="dn|${i}" aria-label="Descer">↓</button><button class="btn s d" data-fi="rm|${i}" aria-label="Remover">✕</button></div></div>`).join('')}<button class="btn" data-fi="add|0" style="margin-top:10px">Adicionar item</button>` : ''}
  ${f.tipo === 'relato' ? `<label class="f">Tipos de relato (um por linha)<textarea data-fd="tiposTxt" rows="6">${esc((f.tipos || []).join('\n'))}</textarea></label><label class="f" style="margin-top:10px">Tipos que geram desvio no plano de ação (um por linha)<textarea data-fd="probTxt" rows="4">${esc((f.problemas || []).join('\n'))}</textarea></label>` : ''}
  <label class="f" style="margin-top:10px">Nota exibida no preenchimento<input data-fd="nota" value="${esc(f.nota || '')}"></label>
  <div style="text-align:right;margin-top:14px"><button class="btn p" data-fi="save|0">Salvar formulário</button></div>`;
  b.oninput = b.onchange = e => { const t = e.target; if (t.dataset.fd) { FD[t.dataset.fd] = t.value; if (t.dataset.re && e.type === 'change') drawFD(b) } else if (t.dataset.it) { const [i, k] = t.dataset.it.split('|'); FD.itens[+i][k] = t.value } };
  b.onclick = async e => {
    const x = e.target.closest('[data-fi]'); if (!x) return; const [a, i] = x.dataset.fi.split('|'), n = +i, I = FD.itens;
    if (a === 'add') I.push({ id: 'i' + uid(''), grupo: I.at(-1)?.grupo || '', texto: '', cat: FD.cat }); else if (a === 'rm') I.splice(n, 1); else if (a === 'up' && n > 0) [I[n - 1], I[n]] = [I[n], I[n - 1]]; else if (a === 'dn' && n < I.length - 1) [I[n + 1], I[n]] = [I[n], I[n + 1]];
    else if (a === 'save') {
      if (!FD.titulo.trim()) { toast('Informe o título.'); return }
      const o = { ...FD, titulo: FD.titulo.trim(), itens: FD.tipo === 'checklist' ? FD.itens.filter(i => i.texto.trim()) : [] };
      if (FD.tiposTxt !== undefined) o.tipos = FD.tiposTxt.split('\n').map(s => s.trim()).filter(Boolean); if (FD.probTxt !== undefined) o.problemas = FD.probTxt.split('\n').map(s => s.trim()).filter(Boolean); delete o.tiposTxt; delete o.probTxt; o.tipos = o.tipos || []; o.problemas = o.problemas || [];
      try { await put('formularios', o); closeM(); pinta(); toast('Formulário salvo') } catch (er) { } return
    }
    drawFD(b)
  }
}

/* ---------- exportar Excel (.xlsx) ---------- */
async function xlsx(abas) {
  const z = new JSZip(), xe = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
  const col = n => { let s = ''; n++; while (n) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26) } return s };
  z.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${abas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`);
  z.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  z.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${abas.map((a, i) => `<sheet name="${xe(a.nome.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`);
  z.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${abas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${abas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  z.file('xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1A2026"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/></cellXfs></styleSheet>`);
  abas.forEach((a, i) => {
    const rows = a.linhas.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => { const ref = col(ci) + (ri + 1), st = ri === 0 ? ' s="1"' : ''; return typeof v === 'number' && isFinite(v) ? `<c r="${ref}"${st}><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${xe(v)}</t></is></c>` }).join('')}</row>`).join('');
    z.file(`xl/worksheets/sheet${i + 1}.xml`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${a.linhas[0].map((_, ci) => `<col min="${ci + 1}" max="${ci + 1}" width="${a.larg?.[ci] || 18}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData><autoFilter ref="A1:${col(a.linhas[0].length - 1)}${a.linhas.length}"/></worksheet>`);
  });
  return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
function abasExport(regs) {
  const A = flat(regs);
  const R = [['Data', 'Pessoa', 'Função', 'Meta', 'Formulário', 'Projeto', 'Setor', 'Resp. setor', 'Atende', 'Não atende', 'N/A', 'Desvios', 'Fotos', 'Tema', 'Participantes', 'Tipo de relato', 'Observações', 'Enviado em', 'Editado em'],
    ...regs.map(r => { const v = Object.values(r.respostas || {}); return [r.data, nCol(r.colaboradorId), nFun(r.funcaoId), nMeta(r.metaId), r.formTitulo, r.projeto || '', r.setor || '', r.respSetor || '', v.filter(x => x === 'C').length, v.filter(x => x === 'NC').length, v.filter(x => x === 'NA').length, (r.achados || []).length, fotosReg(r.id).length, r.tema || '', r.participantes || '', r.relato?.tipo || '', r.obs || '', String(r.enviadoEm || '').replace('T', ' '), String(r.editadoEm || '').replace('T', ' ')] })];
  const D = [['Data', 'Pessoa', 'Função', 'Meta', 'Formulário', 'Setor', 'Grupo', 'Item / desvio', 'Categoria de risco', 'Gravidade', 'Descrição', 'Ação', 'Responsável', 'Prazo', 'Situação', 'Fotos (links)'],
    ...A.map(a => [a.r.data, nCol(a.r.colaboradorId), nFun(a.r.funcaoId), nMeta(a.r.metaId), a.r.formTitulo, a.r.setor || '', a.grupo || '', a.texto, a.cat, a.grav, a.desc || '', a.acao || '', a.resp || '', a.prazo || '', a.status || 'Aberta', S.fotos.filter(f => f.desvioId === a.id).map(f => f.link).join(' ')])];
  const M = metasOrd(), rows = aderRows(S.mes);
  const X = [['Pessoa', 'Função', ...M.flatMap(m => [m.titulo + ' (prog)', m.titulo + ' (real)']), '% aderência'], ...rows.map(r => { const t = tot(r.cells); return [r.c.nome, nFun(r.c.funcaoId), ...r.cells.flatMap(c => [c.p, c.r]), t.p ? Math.round(ad(t) * 100) / 100 : ''] })];
  const FF = [['Data', 'Nome', 'Função', 'Formulário', 'Área / setor', 'Tipo', 'Local', 'Equipamento', 'Descrição', 'Causa do problema', 'Categoria de risco', 'Gravidade', 'Ação corretiva', 'Responsável', 'Prazo', 'Situação'],
    ...regs.filter(r => r.tipo === 'relato' && r.relato).map(r => { const a = (r.achados || [])[0] || {}; return [r.data, nCol(r.colaboradorId), nFun(r.funcaoId), r.formTitulo, r.setor || '', r.relato.tipo, r.relato.local || '', r.relato.equip || '', r.relato.desc || '', r.relato.causa || '', a.cat || '', a.grav || '', a.acao || '', a.resp || '', a.prazo || '', a.id ? (a.status || 'Aberta') : ''] })];
  return [{ nome: 'Registros', linhas: R, larg: [11, 28, 26, 30, 30, 14, 20, 20, 8, 10, 6, 8, 6, 24, 12, 16, 40, 18] }, { nome: 'Desvios', linhas: D, larg: [11, 28, 26, 28, 28, 20, 16, 60, 26, 10, 40, 36, 20, 11, 14, 40] }, { nome: 'Fale Fácil', linhas: FF, larg: [11, 28, 26, 26, 20, 18, 18, 18, 50, 36, 24, 10, 36, 20, 11, 14] }, { nome: 'Matriz ' + fMes(S.mes).replace('/', '-'), linhas: X, larg: [30, 28] }];
}

/* ---------- desenho ---------- */
const VIEWS = { metas: vMetas, achados: vAchados, acoes: vAcoes, avisos: vAvisos, admin: vAdmin };
const NAV = [['metas', 'Metas por função'], ['achados', 'Achados e riscos'], ['acoes', 'Plano de ação e registros'], ['avisos', 'Avisos'], ['admin', 'Administração']];
function vLoginAdm() {
  return `<div class="form" style="max-width:420px"><div class="pn"><h3>Administração</h3><p class="sub">Acesso da coordenação de SSMA.</p><form id="fLogin"><label class="f">Senha<input type="password" id="senha" autocomplete="current-password" required></label><button class="btn p big" style="margin-top:12px">Entrar</button></form></div><p style="text-align:center"><a href="${esc(window.APP_BASE || './')}">Ir para o app dos líderes</a></p></div>`;
}
function pinta() {
  $('#topActs').innerHTML = S.token ? '<button class="ib" data-act="recarregar">Atualizar</button>' : ''; $('#sub').textContent = 'Administração · coordenação de SSMA';
  if (!S.token) { $('#nav').hidden = true; V.innerHTML = vLoginAdm(); $('#fLogin').onsubmit = async e => { e.preventDefault(); try { const r = await api('admin_login', { senha: $('#senha').value }); S.token = r.token; LS.set('admTok', r.token); await carregar(); pinta() } catch (er) { toast(er.message, 5000) } }; return }
  if (!S.carregado) return;
  $('#nav').hidden = false; $('#navIn').innerHTML = NAV.map(([k, l]) => `<a data-nav="${k}" class="${S.view === k ? 'on' : ''}">${l}</a>`).join('');
  V.innerHTML = VIEWS[S.view](); if (S.view === 'metas') drawTrend();
}
const render = pinta;
$('#navIn').addEventListener('click', e => { const a = e.target.closest('[data-nav]'); if (a) { S.view = a.dataset.nav; pinta(); scrollTo(0, 0) } });

/* ---------- eventos ---------- */
V.addEventListener('change', async e => {
  const t = e.target, id = t.id;
  if (['mes', 'vis', 'per', 'fFun', 'fMeta', 'dim', 'acSt', 'acCat', 'acFun', 'acCol', 'acForm', 'acMes', 'hMes', 'hCol'].includes(id)) { S[id] = t.value || (id === 'mes' || id === 'hMes' ? hoje().slice(0, 7) : ''); pinta(); return }
  if (id === 'avP') { S.avPara = t.value; const tt = $('#avT').value, xx = $('#avX').value; pinta(); $('#avT').value = tt; $('#avX').value = xx; return }
  if (t.dataset.act === 'st') { const r = by(S.regs, t.dataset.r); if (!r) return; try { await aapi('admin_status', { desvioId: t.dataset.a, status: t.value }); r.achados = r.achados.map(a => a.id === t.dataset.a ? { ...a, status: t.value } : a); toast('Situação atualizada'); pinta() } catch (er) { toast(er.message) } return }
  if (t.dataset.fun) { const f = by(S.funcoes, t.dataset.fun); if (f && t.value.trim() && t.value.trim() !== f.nome) { try { await put('funcoes', { ...f, nome: t.value.trim() }); toast('Função renomeada') } catch (er) { } } return }
});
V.addEventListener('input', e => { const t = e.target; if (t.id === 'acBusca') { clearTimeout(S._bt); S._bt = setTimeout(() => { S.acBusca = t.value; const p = t.selectionStart; pinta(); const n = $('#acBusca'); if (n) { n.focus(); n.setSelectionRange(p, p) } }, 350); return } if (t.dataset.alvo) { const [m, f] = t.dataset.alvo.split('|'); (S.pend[m] = S.pend[m] || {})[f] = t.value === '' ? 0 : +t.value; const s = $('#pendN'); if (s) s.textContent = 'Alterações não salvas' } });
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b || b.tagName === 'SELECT' || b.closest('.ov')) return; const a = b.dataset.act, v = b.dataset.v;
  const ocupado = async f => { b.disabled = true; try { await f() } catch (er) { toast(er.message, 6000) } finally { b.disabled = false } };
  if (a === 'recarregar') return ocupado(async () => { await carregar(); pinta(); toast('Dados atualizados') });
  if (a === 'acTab') { S.acTab = v; pinta(); return }
  if (a === 'ver') { e.preventDefault(); verReg(b.dataset.r); return }
  if (a === 'edAcao') { e.preventDefault(); editarAcao(b.dataset.r, b.dataset.a); return }
  if (a === 'limparAc') { Object.assign(S, { acSt: 'pend', acCat: '', acFun: '', acCol: '', acForm: '', acMes: '', acBusca: '' }); pinta(); return }
  if (a === 'xlsxAc') return ocupado(async () => { const A = S._acLista || []; const L = [['Data', 'Quem registrou', 'Função', 'Meta', 'Formulário', 'Setor', 'Grupo', 'Item não conforme', 'Categoria de risco', 'Gravidade', 'Descrição', 'Ação', 'Responsável', 'Prazo', 'Situação'], ...A.map(x => [x.r.data, nCol(x.r.colaboradorId), nFun(x.r.funcaoId), nMeta(x.r.metaId), x.r.formTitulo, x.r.setor || '', x.grupo || '', x.texto, x.cat, x.grav, x.desc || '', x.acao || '', x.resp || '', x.prazo || '', x.status || 'Aberta'])]; baixarBlob(`SSMA - nao conformidades - ${hoje()}.xlsx`, await xlsx([{ nome: 'Não conformidades', linhas: L, larg: [11, 28, 26, 28, 28, 20, 16, 60, 24, 10, 40, 36, 20, 11, 14] }])) });
  if (a === 'adm') { S.adm = v; pinta(); return }
  if (a === 'saveAlvos') return ocupado(async () => { const ids = Object.keys(S.pend); for (const id of ids) { const m = by(S.metas, id); if (m) m.alvos = { ...(m.alvos || {}), ...S.pend[id] } } if (ids.length) await salvarLista('metas'); S.pend = {}; toast(ids.length ? 'Metas salvas' : 'Nada a salvar'); pinta() });
  if (a === 'editMeta') return editMeta(v);
  if (a === 'delMeta') { const n = S.regs.filter(r => r.metaId === v).length; if (await ask(`Excluir a meta “${nMeta(v)}”?${n ? ` ${n} registros continuam guardados, mas sem meta.` : ''}`, 'Excluir')) return ocupado(async () => { await del('metas', v); pinta() }); return }
  if (a === 'addFun') { const n = $('#novaFun').value.trim(); if (!n) return; return ocupado(async () => { await put('funcoes', { id: uid('fn'), nome: n }); pinta() }) }
  if (a === 'delFun') { if (await ask(`Excluir a função “${nFun(v)}”?`, 'Excluir')) return ocupado(async () => { await del('funcoes', v); pinta() }); return }
  if (a === 'editCol') return editCol(v);
  if (a === 'listaPins') { modal('PINs de acesso', `<table class="lst"><thead><tr><th>Nome</th><th>Função</th><th>PIN</th></tr></thead><tbody>${colOrd().map(c => `<tr><td>${esc(c.nome)}</td><td>${esc(nFun(c.funcaoId))}</td><td><b>${esc(c.pin)}</b></td></tr>`).join('')}</tbody></table><p style="font-size:13px;color:var(--mut)">Recorte e entregue a cada pessoa. Link do app: ${esc(new URL(window.APP_BASE || './', location.href).href)}</p><button class="btn" onclick="window.print()">Imprimir</button>`); return }
  if (a === 'editForm') return editForm(v);
  if (a === 'delForm') { if (await ask(`Excluir o formulário “${fm(v)?.titulo}”? Ele sai das metas que o usam.`, 'Excluir')) return ocupado(async () => { S.metas = S.metas.map(m => ({ ...m, formIds: (m.formIds || []).filter(x => x !== v) })); await salvarLista('metas'); await del('formularios', v); pinta() }); return }
  if (a === 'saveCats') { const c = $('#catsTa').value.split('\n').map(s => s.trim()).filter(Boolean); if (c.length) return ocupado(async () => { await salvarCfg({ cats: c }); toast('Categorias salvas') }); return }
  if (a === 'dia') { const d = +v, L = new Set(S.alertas.dias || []); L.has(d) ? L.delete(d) : L.add(d); S.alertas.dias = [...L].sort((x, y) => x - y); b.classList.toggle('p'); return }
  if (a === 'saveAlertas') return ocupado(async () => { const al = { ...S.alertas, ativo: $('#alAtivo').checked, hora: +$('#alHora').value, regra: $('#alRegra').value, ultimoDia: $('#alUlt').checked, acoesVencidas: $('#alVenc').checked, push: $('#alPush').checked, email: $('#alEmail').checked, resumoAdmin: $('#alRes').checked, emailAdmin: $('#alMail').value.trim() }; await salvarCfg({ alertas: al }); toast('Alertas salvos') });
  if (a === 'rodarAlertas') { if (await ask('Enviar agora os alertas para quem está com metas atrasadas?', 'Enviar')) return ocupado(async () => { const r = await aapi('admin_rodar_alertas'); toast(`${r.alertados} pessoa(s) alertada(s).`); await carregar(); pinta() }); return }
  if (a === 'saveProj') return ocupado(async () => { await salvarCfg({ projeto: $('#projNome').value.trim() }); toast('Projeto salvo') });
  if (a === 'saveEd') { const n = Math.max(0, Math.min(365, parseInt($('#edDias').value, 10) || 0)); return ocupado(async () => { await salvarCfg({ edicaoDias: n }); toast(n ? `Supervisores podem editar até ${n} dias depois do envio.` : 'Edição pelos supervisores desligada.') }) }
  if (a === 'sairAdm') { S.token = null; LS.del('admTok'); pinta(); return }
  if (a === 'enviarAviso') {
    const t = $('#avT').value.trim(), x = $('#avX').value.trim(), tipo = $('#avP').value, ids = $$('[data-avid]:checked').map(i => i.value);
    if (!t || !x) return toast('Escreva o título e a mensagem.'); if (tipo !== 'todos' && !ids.length) return toast('Escolha para quem enviar.');
    return ocupado(async () => { const r = await aapi('admin_aviso', { titulo: t, texto: x, para: { tipo, ids } }); toast(`Mensagem enviada. ${r.enviados} notificação(ões) entregue(s) agora.`); await carregar(); pinta() });
  }
  if (a === 'notifAdm') return ocupado(async () => { await ativarNotificacoes(S.vapid, { admin: true, token: S.token }); toast('Notificações ativadas neste aparelho.') });
  if (a === 'testePush') return ocupado(async () => { const r = await aapi('admin_teste_push'); toast(r.enviados ? 'Notificação enviada.' : 'Nenhum aparelho da coordenação com notificação ativa.') });
  if (a === 'csvA' || a === 'csvR') return ocupado(async () => { baixarBlob(`SSMA - ${S.per === 'mes' ? fMes(S.mes).replace('/', '-') : 'periodo'}.xlsx`, await xlsx(abasExport(filtRegs()))) });
  if (a === 'xlsxTudo') return ocupado(async () => { baixarBlob(`SSMA - todos os registros - ${hoje()}.xlsx`, await xlsx(abasExport(S.regs))) });
  if (a === 'pdfLista') { const R = S.regs.filter(r => (r.data || '').startsWith(S.hMes) && (!S.hCol || r.colaboradorId === S.hCol)).sort((x, y) => x.data.localeCompare(y.data)); if (R.length > 40 && !await ask(`São ${R.length} registros. O PDF pode demorar. Continuar?`, 'Gerar')) return; return baixarPDF(R, `SSMA - registros ${fMes(S.hMes).replace('/', '-')}${S.hCol ? ' - ' + nCol(S.hCol) : ''}.pdf`, $('#pdfFotos')?.checked, b) }
});

/* ---------- início ---------- */
(async () => {
  registrarSW();
  if (!servidorOk()) { V.innerHTML = '<div class="form"><div class="note bad">O endereço do servidor ainda não foi configurado no arquivo config.js.</div></div>'; return }
  pinta();
  if (S.token) { try { await carregar(); pinta() } catch (e) { V.innerHTML = `<div class="form"><div class="note bad">${esc(e.message)}</div><button class="btn" onclick="location.reload()">Tentar de novo</button></div>`; if (!S.token) pinta() } }
})();
}
