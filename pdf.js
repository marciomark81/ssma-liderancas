/* PDF dos registros no formato dos formulários impressos do caderno (usa pdf-lib). */
const PDFSSMA = (() => {
  const W = 595.28, H = 841.89, M = 28, CW = W - 2 * M;
  const safe = s => String(s ?? '').replace(/[\u2010-\u2015]/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\u2022/g, '-').replace(/\u2026/g, '...').replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '');
  const fdt = d => d ? String(d).slice(8, 10) + '/' + String(d).slice(5, 7) + '/' + String(d).slice(0, 4) : '';
  function wrap(t, font, size, w) {
    const out = [];
    for (const par of safe(t).split('\n')) {
      let line = '';
      for (const word of par.split(/\s+/)) {
        const tryL = line ? line + ' ' + word : word;
        if (font.widthOfTextAtSize(tryL, size) <= w) line = tryL;
        else { if (line) out.push(line); let wd = word; while (font.widthOfTextAtSize(wd, size) > w) { let k = wd.length; while (k > 1 && font.widthOfTextAtSize(wd.slice(0, k), size) > w) k--; out.push(wd.slice(0, k)); wd = wd.slice(k) } line = wd }
      }
      out.push(line);
    }
    return out;
  }
  async function gerar(lista, ctx) {
    const { PDFDocument, StandardFonts, rgb } = PDFLib;
    const pdf = await PDFDocument.create();
    pdf.setTitle('Registros de SSMA'); pdf.setCreator('SSMA Lideranças'); pdf.setProducer('SSMA Lideranças'); pdf.setAuthor('SSMA');
    const R = await pdf.embedFont(StandardFonts.Helvetica), B = await pdf.embedFont(StandardFonts.HelveticaBold);
    const preto = rgb(0, 0, 0), cinza = rgb(.86, .87, .88), escuro = rgb(.1, .125, .15), verm = rgb(.99, .9, .88), amar = rgb(1, .76, .05), mut = rgb(.35, .38, .42);
    let p, y, paginasReg = [];
    const txt = (s, x, yy, { f = R, sz = 8.5, c = preto } = {}) => p.drawText(safe(s), { x, y: yy, size: sz, font: f, color: c });
    const box = (x, yy, w, h, o = {}) => p.drawRectangle({ x, y: yy, width: w, height: h, borderColor: preto, borderWidth: .6, color: o.fill, opacity: o.fill ? 1 : 0, borderOpacity: 1 });
    const nova = () => { p = pdf.addPage([W, H]); y = H - M; paginasReg.push(p) };
    function cabecalho(titulo, sub, codigo) {
      const h = 50; y -= h;
      box(M, y, 80, h); txt('SSMA', M + 18, y + 20, { f: B, sz: 15 });
      box(M + 80, y, CW - 190, h);
      const tl = wrap(titulo.toUpperCase(), B, 11, CW - 200);
      tl.forEach((l, i) => txt(l, M + 80 + (CW - 190 - B.widthOfTextAtSize(l, 11)) / 2, y + h - 17 - i * 13, { f: B, sz: 11 }));
      txt(sub, M + 80 + (CW - 190 - R.widthOfTextAtSize(safe(sub), 8.5)) / 2, y + 7, { sz: 8.5 });
      box(M + CW - 110, y, 110, h); txt(codigo || '', M + CW - 102, y + h - 16, { f: B, sz: 9 }); p.__pg = [M + CW - 102, y + 8];
      y -= 6;
    }
    function campos(pares) { // [[rótulo, valor],[rótulo, valor]] por linha
      for (const linha of pares) {
        const n = linha.length, w = CW / n, hs = linha.map(([l, v]) => wrap(l + ': ' + (v || ''), R, 8.5, w - 10).length), h = Math.max(...hs) * 10 + 8;
        need(h); y -= h;
        linha.forEach(([l, v], i) => { box(M + i * w, y, w, h); const L = wrap(l + ': ' + (v || ''), R, 8.5, w - 10); L.forEach((s, k) => { if (k === 0) { txt(l + ':', M + i * w + 5, y + h - 12, { f: B }); txt(s.slice(l.length + 1), M + i * w + 5 + B.widthOfTextAtSize(safe(l + ':'), 8.5), y + h - 12) } else txt(s, M + i * w + 5, y + h - 12 - k * 10) }) });
      }
      y -= 6;
    }
    let reCab = null;
    function need(h) { if (y - h < M + 14) { nova(); reCab && reCab() } }
    function titulo(t) { need(18); y -= 16; box(M, y, CW, 16, { fill: escuro }); txt(t, M + 6, y + 5, { f: B, sz: 9, c: rgb(1, 1, 1) }) }
    function bloco(rotulo, texto, minH = 34) {
      const L = wrap(texto || '', R, 8.5, CW - 12), h = Math.max(minH, L.length * 10 + 20);
      if (h > H - 2 * M - 40) { titulo(rotulo); for (const l of L) { need(11); y -= 11; txt(l, M + 6, y + 2) } y -= 6; return }
      need(h); y -= h; box(M, y, CW, h); txt(rotulo, M + 6, y + h - 11, { f: B }); L.forEach((l, i) => txt(l, M + 6, y + h - 23 - i * 10)); y -= 6;
    }
    async function assinatura(r) {
      need(64); y -= 58;
      const w = CW / 2; box(M, y + 29, w, 29); box(M + w, y + 29, w, 29); box(M, y, w, 29); box(M + w, y, w, 29);
      txt('Nome: ', M + 5, y + 40, { f: B }); txt(ctx.nomeCol(r.colaboradorId), M + 33, y + 40);
      txt('Função: ', M + w + 5, y + 40, { f: B }); txt(ctx.funcaoCol(r.colaboradorId), M + w + 40, y + 40);
      txt('Matrícula: ', M + 5, y + 11, { f: B }); txt(ctx.chapaCol(r.colaboradorId), M + 50, y + 11);
      txt('Assinatura: ', M + w + 5, y + 11, { f: B });
      const sb = ctx.assinatura && await ctx.assinatura(r);
      if (sb) { try { const im = await pdf.embedPng(sb); const k = Math.min(110 / im.width, 26 / im.height); p.drawImage(im, { x: M + w + 62, y: y + 1.5, width: im.width * k, height: im.height * k }) } catch (e) { } }
      y -= 6;
    }
    function desviosTxt(r) {
      return (r.achados || []).map((a, i) => `${i + 1}) ${a.texto}${a.desc ? ' - ' + a.desc : ''} | Gravidade: ${a.grav || ''} | Ação: ${a.acao || '-'} | Resp.: ${a.resp || '-'} | Prazo: ${fdt(a.prazo) || '-'} | Situação: ${a.status || 'Aberta'}`).join('\n');
    }
    async function fotos(r, f) {
      const L = ctx.fotos ? await ctx.fotos(r) : []; if (!L.length) return;
      const nomeItem = id => (r.achados || []).find(a => a.id === id)?.texto || 'Foto geral';
      nova(); reCab = null; cabecalho('Registro fotográfico - ' + f.titulo, 'GERENCIAMENTO DE SSMA', f.codigo);
      const cw = (CW - 10) / 2, chh = 230; let col = 0;
      for (const ft of L) {
        if (col === 0) { if (y - chh - 30 < M) { nova(); y -= 4 } }
        const x = M + col * (cw + 10), top = y;
        try {
          const im = await pdf.embedJpg(ft.bytes); const k = Math.min(cw / im.width, (chh - 4) / im.height);
          box(x, top - chh, cw, chh); p.drawImage(im, { x: x + (cw - im.width * k) / 2, y: top - chh + (chh - im.height * k) / 2, width: im.width * k, height: im.height * k });
        } catch (e) { box(x, top - chh, cw, chh); txt('Foto indisponível', x + 10, top - 20) }
        const cap = wrap(nomeItem(ft.desvioId), R, 7.5, cw).slice(0, 2).concat(wrap(ft.arquivo, R, 6.5, cw).slice(0, 1));
        cap.forEach((s, i) => txt(s, x, top - chh - 10 - i * 9, { sz: i === cap.length - 1 ? 6.5 : 7.5, c: i === cap.length - 1 ? mut : preto }));
        col++; if (col === 2) { col = 0; y -= chh + 36 }
      }
    }
    function numerar() { const n = paginasReg.length; paginasReg.forEach((pg, i) => { if (pg.__pg) pg.drawText(`PÁG: ${String(i + 1).padStart(2, '0')} DE ${String(n).padStart(2, '0')}`, { x: pg.__pg[0], y: pg.__pg[1], size: 8, font: R }) }) }

    for (const r of lista) {
      const f = ctx.forms(r.formId) || { titulo: r.formTitulo || 'Registro', codigo: '', tipo: r.tipo, itens: [] };
      paginasReg = []; nova();
      const sub = 'GERENCIAMENTO DE SSMA';
      if (r.tipo === 'checklist') {
        const tit = /^inspe/i.test(f.titulo) ? 'Registro de ' + f.titulo : 'Registro - ' + f.titulo;
        reCab = () => { cabecalho(tit, sub, f.codigo); cabTabela() };
        cabecalho(tit, sub, f.codigo);
        campos([[['Projeto', r.projeto || ctx.projeto], ['Frente de serviço / Setor', r.setor]], [['Responsável pela Inspeção', ctx.nomeCol(r.colaboradorId)], ['Data', fdt(r.data)]], f.campoExtra ? [['Responsável pela Frente de serviço / Setor', r.respSetor], [f.campoExtra, r.extra]] : [['Responsável pela Frente de serviço / Setor', r.respSetor]]]);
        const cN = 24, cA = 42, cNA = 48, cNap = 48, cI = CW - cN - cA - cNA - cNap;
        const xs = [M, M + cN, M + cN + cI, M + cN + cI + cA, M + cN + cI + cA + cNA];
        function cabTabela() { need(22); y -= 22; [cN, cI, cA, cNA, cNap].forEach((w, i) => box(xs[i], y, w, 22, { fill: cinza })); txt('Nº', xs[0] + 6, y + 8, { f: B }); txt('ITENS INSPECIONADOS', xs[1] + 6, y + 8, { f: B }); txt('ATENDE', xs[2] + 5, y + 8, { f: B, sz: 7.5 }); txt('NÃO', xs[3] + 16, y + 12, { f: B, sz: 7.5 }); txt('ATENDE', xs[3] + 9, y + 4, { f: B, sz: 7.5 }); txt('NÃO', xs[4] + 16, y + 12, { f: B, sz: 7.5 }); txt('APLICÁVEL', xs[4] + 4, y + 4, { f: B, sz: 7.5 }) }
        cabTabela();
        let g = null, n = 0;
        for (const it of f.itens) {
          if (it.grupo && it.grupo !== g) { g = it.grupo; need(16); y -= 15; box(M, y, CW, 15, { fill: cinza }); txt(g.toUpperCase(), M + (CW - B.widthOfTextAtSize(safe(g.toUpperCase()), 8.5)) / 2, y + 4.5, { f: B }) }
          n++; const v = (r.respostas || {})[it.id], L = wrap(it.texto, R, 8, cI - 10), h = L.length * 9.5 + 7;
          need(h); y -= h;
          [cN, cI, cA, cNA, cNap].forEach((w, i) => box(xs[i], y, w, h, { fill: v === 'NC' ? verm : undefined }));
          txt(String(n), xs[0] + 7, y + h - 11.5); L.forEach((s, i) => txt(s, xs[1] + 5, y + h - 11.5 - i * 9.5, { sz: 8 }));
          const col = v === 'C' ? 2 : v === 'NC' ? 3 : v === 'NA' ? 4 : -1;
          if (col > 0) txt('X', xs[col] + ([cA, cNA, cNap][col - 2] - B.widthOfTextAtSize('X', 10)) / 2, y + h / 2 - 3.5, { f: B, sz: 10 });
        }
        reCab = () => cabecalho(tit, sub, f.codigo);
        y -= 6;
        bloco('OBSERVAÇÕES', [r.obs, (r.achados || []).length ? 'Desvios e plano de ação:\n' + desviosTxt(r) : ''].filter(Boolean).join('\n\n'), 50);
        need(86); titulo('RESPONSÁVEL PELA INSPEÇÃO'); await assinatura(r);
      } else if (r.tipo === 'relato') {
        const rl = r.relato || {};
        reCab = () => cabecalho(f.titulo, 'SISTEMA DE GESTÃO DE SEGURANÇA, SAÚDE E MEIO AMBIENTE', f.codigo);
        reCab();
        campos([[['Nome (opcional)', ctx.nomeCol(r.colaboradorId)], ['Área', r.setor], ['Data', fdt(r.data)]]]);
        const tipos = f.tipos || [], cols = 3, cw = CW / cols, rows = Math.ceil(tipos.length / cols);
        need(rows * 18 + 6); y -= rows * 18; box(M, y, CW, rows * 18);
        tipos.forEach((t, i) => { const x = M + (i % cols) * cw + 8, yy = y + (rows - 1 - Math.floor(i / cols)) * 18 + 5; box(x, yy - 1, 9, 9); if (t === rl.tipo) txt('X', x + 1.8, yy + .5, { f: B, sz: 8.5 }); txt(t, x + 14, yy, { sz: 9 }) });
        y -= 6;
        campos([[['Local', rl.local]], [['Equipamento', rl.equip]]]);
        bloco('Descrição do problema e sugestão (se houver)', rl.desc, 60);
        const a = (r.achados || [])[0] || {};
        bloco('Causa do problema', rl.causa, 34);
        bloco('Ação corretiva', a.acao || '', 34);
        campos([[['Responsável', a.resp], ['Prazo', fdt(a.prazo)]], [['Categoria de risco', a.cat], ['Gravidade', a.grav]], [['Responsável pelo plano de ação', ctx.nomeCol(r.colaboradorId)]]]);
        if (r.obs) bloco('Observações', r.obs);
        await assinatura(r);
      } else {
        reCab = () => cabecalho('Registro de ' + f.titulo, sub, f.codigo);
        reCab();
        campos([[['Projeto', r.projeto || ctx.projeto], ['Frente de serviço / Setor', r.setor]], [['Responsável', ctx.nomeCol(r.colaboradorId)], ['Data', fdt(r.data)]], [['Tema / pauta', r.tema]], [['Equipe', r.equipe], ['Nº de participantes', String(r.participantes || '')]]]);
        bloco('DESVIOS OBSERVADOS E PLANO DE AÇÃO', desviosTxt(r) || 'Nenhum desvio registrado.', 50);
        bloco('OBSERVAÇÕES', r.obs, 40);
        need(86); titulo('RESPONSÁVEL'); await assinatura(r);
      }
      await fotos(r, f);
      numerar();
    }
    return pdf.save();
  }
  return { gerar };
})();
