/* Murmelyn: apresentações (CA.slides). A IA escreve texto simples e ele vira slide na conversa, em tela cheia e em PowerPoint.
     ```slides
     # Título da apresentação        a capa; as linhas de baixo são o subtítulo
     ---
     ## Título do slide
     - um ponto                      dois títulos ### dividem o slide em duas colunas; tabela em Markdown vira tabela
     Nota: o que falar               só aparece para quem apresenta
   CA.slides = { ler(texto) -> [slide], montar(texto) -> elemento, apresentar(lista, i, tema), pptx(lista, tema) -> Blob } */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el, ui = () => CA.ui, limpo = t => String(t || '').replace(/\*\*|__|`/g, '').trim();
  /* as cores moram aqui porque vão também para o arquivo do PowerPoint */
  const TEMAS = { papel: { nome: T('Papel'), fundo: 'FAF9F5', tinta: '1F2420', apoio: '5F6A62', acento: '2F6B4F', placa: 'EDEBE2' }, mata: { nome: T('Mata'), fundo: '1D4A35', tinta: 'FAF9F5', apoio: 'C3DCCD', acento: 'F0C36A', placa: '285C44' }, noite: { nome: T('Noite'), fundo: '1F1E1D', tinta: 'FAF9F5', apoio: 'BDBBB1', acento: '8CC4A5', placa: '32312E' }, claro: { nome: T('Branco'), fundo: 'FFFFFF', tinta: '141413', apoio: '5B5A55', acento: '3069B8', placa: 'EEF2F8' } };
  function ler(texto) {
    const r = [];
    for (const parte of String(texto).replace(/\r/g, '').split(/^\s*(?:---+|\*\*\*+)\s*$/m)) {
      const x = { titulo: '', sub: [], blocos: [], nota: '', capa: false }; let col = null; const itens = () => { col ||= (x.blocos.push({ titulo: '', itens: [] }), x.blocos.at(-1)); return col.itens; };
      const l = parte.split('\n'); for (let i = 0; i < l.length; i++) {
        const t = l[i].trim(); if (!t) continue; let m;
        if ((m = /^(?:nota|notas|notes?|speaker)\s*:\s*(.*)$/i.exec(t))) { x.nota += (x.nota ? '\n' : '') + limpo(m[1]); continue; }
        if ((m = /^(#{1,2})\s+(.+)$/.exec(t))) { if (!x.titulo) { x.titulo = limpo(m[2]); x.capa = m[1] === '#'; } else { col = { titulo: limpo(m[2]), itens: [] }; x.blocos.push(col); } continue; }
        if ((m = /^#{3,6}\s+(.+)$/.exec(t))) { col = { titulo: limpo(m[1]), itens: [] }; x.blocos.push(col); continue; }
        if (/^\|.*\|$/.test(t)) { const tab = []; while (i < l.length && /^\s*\|.*\|\s*$/.test(l[i])) { if (!/^[\s|:-]+$/.test(l[i])) tab.push(l[i].trim().replace(/^\||\|$/g, '').split('|').map(limpo)); i++; } i--; x.tabela = tab.slice(0, 9).map(r => r.slice(0, 6)); continue; }
        if ((m = /^(\s*)(?:[-*+•]|\d+[.)])\s+(.*)$/.exec(l[i]))) { itens().push({ t: limpo(m[2].replace(/^\[[ x]\]\s*/i, '')), n: m[1].length > 1 ? 1 : 0, ponto: true }); continue; }
        if (x.capa && !x.blocos.length) x.sub.push(limpo(t)); else itens().push({ t: limpo(t.replace(/^>\s?/, '')), n: 0, ponto: false, cita: /^>/.test(t) });
      }
      x.blocos = x.blocos.filter(b => b.titulo || b.itens.length).slice(0, 3); if (x.titulo || x.blocos.length || x.tabela) r.push(x);
    }
    if (r[0] && !r[0].capa && r[0].titulo && !r[0].blocos.some(b => b.itens.length > 2) && !r[0].tabela) { r[0].capa = true; r[0].sub = r[0].blocos.flatMap(b => b.itens.map(i => i.t)); r[0].blocos = []; }
    return r.slice(0, 60);
  }
  const forma = x => x.capa ? 'capa' : x.tabela ? 'tabela' : x.blocos.length > 1 ? 'colunas' : !x.titulo || (x.blocos.length === 1 && x.blocos[0].itens.length === 1 && x.blocos[0].itens[0].t.length < 160) ? 'destaque' : 'pontos';
  const peso = x => x.blocos.reduce((a, b) => a + b.itens.reduce((c, i) => c + 1 + i.t.length / 62, b.titulo ? 1 : 0), 0) / (x.blocos.length || 1);
  const variaveis = t => { const c = TEMAS[t] || TEMAS.papel; return Object.fromEntries(['fundo', 'tinta', 'apoio', 'acento', 'placa'].map(k => ['--s-' + k, '#' + c[k]])); };
  function folha(x, i, n, tema) {
    const f = forma(x), it = b => { const l = b.itens.map((p, k) => p.ponto ? el('li', { class: p.n ? 'sld-sub' : '', style: { '--i': k } }, p.t) : el('li.sld-frase', { class: p.cita ? 'sld-cita' : '', style: { '--i': k } }, p.t)); return l.length ? el('ul', l) : null; };
    return el('div.sld-folha', { class: 'sld-folha--' + f, dataset: { peso: peso(x) > 9 ? 'muito' : peso(x) > 6 ? 'medio' : '' }, style: variaveis(tema) },
      x.titulo ? el(f === 'capa' ? 'h2.sld-titulo' : 'h3.sld-titulo', x.titulo) : null, f === 'capa' && x.sub.length ? el('p.sld-legenda', x.sub.join('\n')) : null,
      x.tabela ? el('table.sld-tab', el('thead', el('tr', x.tabela[0].map(c => el('th', c)))), el('tbody', x.tabela.slice(1).map((l, k) => el('tr', { style: { '--i': k } }, l.map(c => el('td', c)))))) : null,
      x.blocos.length && !(x.tabela && x.blocos.length > 1) ? el('div.sld-corpo', x.blocos.map(b => el('div.sld-bloco', b.titulo ? el('h4', b.titulo) : null, it(b)))) : null, f !== 'capa' && n > 1 ? el('span.sld-num', { 'aria-hidden': 'true' }, i + 1) : null);
  }
  const temaAtual = () => TEMAS[CA.prefs.get('slidesTema')] ? CA.prefs.get('slidesTema') : 'papel', nomeDe = l => l[0]?.titulo || T('Apresentação'), arq = l => (U.semAcento(nomeDe(l)).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 48) || 'apresentacao');

  /* ================= na conversa ================= */
  function trocar(casa, nova, lado) {
    const velha = casa.firstElementChild; casa.querySelectorAll('.sld-velha').forEach(n => n.remove());
    if (!velha || CA.amb.calmo || !velha.animate) { casa.replaceChildren(nova); return; }
    const v = velha.cloneNode(true); v.classList.add('sld-velha'); v.setAttribute('aria-hidden', 'true'); casa.replaceChildren(nova, v); const rtl = CA.idioma.dir === 'rtl' ? -1 : 1, s = lado * rtl, op = { duration: 420, easing: 'cubic-bezier(.32,.72,0,1)' };
    nova.animate([{ transform: `translateX(${s * 100}%)` }, { transform: 'none' }], op); const a = v.animate([{ transform: 'none' }, { transform: `translateX(${s * -28}%)`, opacity: .4 }], op); a.finished.then(() => v.remove(), () => v.remove()); setTimeout(() => v.remove(), 700); nova.classList.add('sld-chega');
  }
  function montar(texto, { inicio = 0 } = {}) {
    const l = ler(texto); if (l.length < 2) return null; let i = Math.min(inicio, l.length - 1), tema = temaAtual();
    const quadro = el('div.sld-quadro', { tabindex: 0, role: 'group', 'aria-roledescription': T('slide') }), conta = el('span.blv-conta', { 'aria-live': 'polite' }), trilha = el('div.sld-trilha', { 'aria-hidden': 'true' }), nota = el('p.sld-nota', { hidden: true }), caixa = el('section.blv.sld', { 'aria-label': nomeDe(l) });
    const ir = (k, lado) => { k = U.limitar(k, 0, l.length - 1); if (k === i && quadro.firstChild) return; const s = lado || (k > i ? 1 : -1); i = k; trocar(quadro, folha(l[i], i, l.length, tema), s); marcar(); };
    const antes = ui().botaoIcone('seta-esquerda', T('Slide anterior'), () => ir(i - 1), { tam: 'p' }), depois = ui().botaoIcone('seta-direita', T('Próximo slide'), () => ir(i + 1), { tam: 'p' });
    const marcar = () => { conta.textContent = T`${i + 1} de ${l.length}`; quadro.setAttribute('aria-label', T`Slide ${i + 1}: ${l[i].titulo}`); antes.disabled = !i; depois.disabled = i === l.length - 1; nota.hidden = !l[i].nota; nota.textContent = l[i].nota ? T('Para falar: ') + l[i].nota : ''; [...trilha.children].forEach((n, k) => n.classList.toggle('aqui', k === i)); };
    trilha.append(...l.map((x, k) => el('i', { onclick: () => ir(k) }))); quadro.append(folha(l[i], i, l.length, tema)); marcar();
    quadro.addEventListener('keydown', e => { const p = { ArrowRight: 1, ArrowLeft: -1, PageDown: 1, PageUp: -1 }[e.key]; if (p) { e.preventDefault(); ir(i + p * (CA.idioma.dir === 'rtl' && /Arrow/.test(e.key) ? -1 : 1)); } else if (e.key === 'Enter') { e.preventDefault(); apresentar(l, i, tema, ir); } }); quadro.addEventListener('dblclick', () => apresentar(l, i, tema, ir)); arrastar(quadro, p => ir(i + p));
    const cor = ui().botaoIcone('pincel', T('Trocar o visual'), () => ui().menu(cor, Object.entries(TEMAS).map(([id, t]) => ({ nome: t.nome, marcado: id === tema, fazer: () => { tema = id; CA.prefs.set('slidesTema', id); quadro.replaceChildren(folha(l[i], i, l.length, tema)); CA.mov?.entrar?.(quadro.firstChild, 'veu'); } }))), { tam: 'p' });
    const mais = ui().botaoIcone('baixar', T('Baixar'), () => ui().menu(mais, [{ nome: 'PowerPoint', descricao: arq(l) + '.pptx', icone: 'arquivo', fazer: () => { U.baixar(arq(l) + '.pptx', pptx(l, tema)); ui().aviso(T`${arq(l) + '.pptx'} foi para a pasta de downloads`, { tipo: 'ok' }); } }, { nome: T('PDF, pela impressão'), icone: 'arquivo', fazer: () => imprimir(l, tema) }, { nome: T('Guardar em Documentos'), icone: 'nota', quando: () => !!CA.documentos, fazer: () => CA.documentos.criar({ titulo: nomeDe(l), texto: '```slides\n' + texto.trim() + '\n```' }, { avisar: true }) }]), { tam: 'p' });
    caixa.append(el('header.blv-topo', CA.icone('apresentar', 18), el('strong.blv-titulo', nomeDe(l)), CA.marcar?.botao(() => CA.marcar.noBloco(quadro, () => `slide ${i + 1} de ${l.length}`)), conta, cor, mais), quadro, trilha, nota, el('footer.blv-pe', antes, depois, el('span.sld-vao'), ui().botao({ texto: T('Apresentar'), icone: 'tocar', tipo: 'principal', tam: 'p', fazer: () => apresentar(l, i, tema, k => ir(k)) }))); return caixa;
  }
  /* arrastar para o lado troca de slide; o dedo carrega a folha e soltar no meio volta */
  function arrastar(n, fn) {
    let x0 = null, y0 = 0, dx = 0, preso = false, t0 = 0; n.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || e.target.closest('button,a')) return; x0 = e.clientX; y0 = e.clientY; dx = 0; preso = false; t0 = e.timeStamp; });
    n.addEventListener('pointermove', e => { if (x0 === null) return; dx = e.clientX - x0; if (!preso) { if (Math.abs(e.clientY - y0) > 10 && Math.abs(dx) < 10) { x0 = null; return; } if (Math.abs(dx) < 10) return; preso = true; try { n.setPointerCapture(e.pointerId); } catch (x) { /* já solto */ } } const f = n.querySelector('.sld-folha'); if (f && !CA.amb.calmo) f.style.transform = `translateX(${dx * .55}px)`; });
    const fim = e => { if (x0 === null) return; x0 = null; const f = n.querySelector('.sld-folha'); if (!preso) return; const vai = Math.abs(dx) > n.clientWidth * .18 || Math.abs(dx) / Math.max(1, e.timeStamp - t0) > .45; if (f) { const de = f.style.transform; f.style.transform = ''; if (!vai && f.animate && !CA.amb.calmo) f.animate([{ transform: de }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.34,1.3,.64,1)' }); } if (vai) fn((dx < 0 ? 1 : -1) * (CA.idioma.dir === 'rtl' ? -1 : 1)); };
    n.addEventListener('pointerup', fim); n.addEventListener('pointercancel', fim);
  }

  /* ================= apresentar ================= */
  function apresentar(l, i = 0, tema = temaAtual(), aoIr) {
    const antesFoco = document.activeElement, casa = el('div.sld-quadro.sld-quadro--cheio'), nota = el('p.sld-fala', { hidden: true }), hora = el('span.sld-hora'), conta = el('span'), inicio = Date.now(); let vendoNota = false, quieto = 0, tique = 0, fechado = false;
    const d = el('dialog.sld-cheio', { 'aria-label': nomeDe(l), style: variaveis(tema) }), ir = k => { if (k < 0 || k >= l.length || k === i) return; const s = k > i ? 1 : -1; i = k; trocar(casa, folha(l[i], i, l.length, tema), s); marcar(); aoIr?.(i); };
    const marcar = () => { conta.textContent = `${i + 1} / ${l.length}`; nota.textContent = l[i].nota || T('Sem anotação neste slide'); nota.hidden = !vendoNota; ui().anunciar(T`Slide ${i + 1}: ${l[i].titulo}`); };
    const b = (ic, n, f) => el('button', { type: 'button', 'aria-label': n, title: n, onclick: f }, CA.icone(ic, 20)), fechar = () => { if (fechado) return; fechado = true; clearInterval(tique); clearTimeout(quieto); document.removeEventListener('fullscreenchange', cheia); if (document.fullscreenElement) document.exitFullscreen?.().catch?.(() => {}); const fim = () => { try { d.close(); } catch (e) { /* já fechada */ } d.remove(); antesFoco?.focus?.({ preventScroll: true }); }; CA.mov ? CA.mov.sair(d, 'veu').then(fim) : fim(); };
    const barra = el('div.sld-barra', b('seta-esquerda', T('Slide anterior'), () => ir(i - 1)), conta, b('seta-direita', T('Próximo slide'), () => ir(i + 1)), b('nota', T('Mostrar as anotações'), e => { vendoNota = !vendoNota; e.currentTarget.setAttribute('aria-pressed', vendoNota); marcar(); }), hora, b('fechar', T('Sair da apresentação'), fechar));
    const acordar = () => { d.classList.remove('sld-quieta'); clearTimeout(quieto); quieto = setTimeout(() => d.classList.add('sld-quieta'), 2600); }, cheia = () => { if (!document.fullscreenElement && entrou) fechar(); }; let entrou = false;
    d.append(casa, nota, barra); (document.getElementById('camadas') || document.body).append(d); casa.append(folha(l[i], i, l.length, tema)); d.showModal(); marcar(); acordar(); arrastar(casa, p => ir(i + p));
    casa.addEventListener('click', e => { if (e.detail > 1) return; ir(i + (e.clientX < window.innerWidth * .25 ? -1 : 1)); }); d.addEventListener('pointermove', acordar); d.addEventListener('cancel', e => { e.preventDefault(); fechar(); });
    d.addEventListener('keydown', e => { const p = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ' ': 1, Enter: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1, Backspace: -1 }[e.key]; if (p && !(e.target.closest?.('button') && (e.key === ' ' || e.key === 'Enter'))) { e.preventDefault(); e.stopPropagation(); ir(i + p); } else if (e.key === 'Home') ir(0); else if (e.key === 'End') ir(l.length - 1); else if (e.key.toLowerCase() === 'n') { vendoNota = !vendoNota; marcar(); } acordar(); });
    const relogio = () => { const s = Math.floor((Date.now() - inicio) / 1000); hora.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }; relogio(); tique = setInterval(relogio, 1000);
    d.requestFullscreen?.().then(() => { entrou = true; }, () => { /* fica cobrindo a página */ }); document.addEventListener('fullscreenchange', cheia); CA.mov?.entrar?.(casa, 'dialogo'); return { fechar, ir };
  }
  function imprimir(l, tema) {
    const v = Object.entries(variaveis(tema)).map(([k, x]) => k + ':' + x).join(';'), esc = U.esc, itens = b => `<ul>${b.itens.map(p => `<li class="${p.ponto ? '' : 'f'}">${esc(p.t)}</li>`).join('')}</ul>`;
    const html = `<!doctype html><html lang="${CA.idioma.local || 'pt-BR'}"><meta charset="utf-8"><title>${esc(nomeDe(l))}</title><style>@page{size:13.333in 7.5in;margin:0}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}body{margin:0;${v}}section{width:13.333in;height:7.49in;padding:.9in 1.1in;background:var(--s-fundo);color:var(--s-tinta);font:24pt/1.45 Georgia,serif;break-after:page;display:flex;flex-direction:column;overflow:hidden}h1,h2{margin:0 0 .35in;font-weight:500;font-size:40pt;line-height:1.15}.c{justify-content:center}.c h2{font-size:60pt}.c p{font-size:26pt;color:var(--s-apoio);margin:0;white-space:pre-line}ul{margin:0;padding-left:.4in}li{margin-bottom:.14in}li.f{list-style:none;margin-left:-.4in}.k{display:flex;gap:.6in}.k>div{flex:1}h4{margin:0 0 .15in;color:var(--s-acento);font-size:24pt}table{border-collapse:collapse;width:100%;font-size:20pt}td,th{padding:.1in .15in;border-bottom:1px solid var(--s-apoio);text-align:left}</style>${l.map(x => `<section class="${x.capa || forma(x) === 'destaque' ? 'c' : ''}">${x.titulo ? `<h2>${esc(x.titulo)}</h2>` : ''}${x.sub.length ? `<p>${esc(x.sub.join('\n'))}</p>` : ''}${x.tabela ? `<table>${x.tabela.map((r, i) => `<tr>${r.map(c => i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`).join('')}</tr>`).join('')}</table>` : ''}<div class="k">${x.blocos.map(b => `<div>${b.titulo ? `<h4>${esc(b.titulo)}</h4>` : ''}${itens(b)}</div>`).join('')}</div></section>`).join('')}</html>`;
    if (CA.amb.ios) { U.baixar(arq(l) + '.html', html, 'text/html'); ui().aviso(T('No iPhone, abra a página baixada e use Compartilhar e depois Imprimir para fazer o PDF.'), { ms: 12000 }); return; }
    CA.dados.imprimir(html, nomeDe(l)).catch(() => ui().aviso(T('A impressão não abriu. Baixe em PowerPoint.'), { tipo: 'erro' }));
  }

  /* ================= PowerPoint: um zip de XML, no tamanho 16:9 ================= */
  const X = t => String(t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), E = n => Math.round(n * 12700), CAB = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', VAZIO = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
  function pptx(l, tema = 'papel') {
    const c = TEMAS[tema] || TEMAS.papel, lang = CA.idioma.local || 'pt-BR';
    const corrida = (t, tam, cor, neg) => `<a:r><a:rPr lang="${lang}" sz="${tam * 100}"${neg ? ' b="1"' : ''} dirty="0"><a:solidFill><a:srgbClr val="${cor}"/></a:solidFill><a:latin typeface="+mn-lt"/></a:rPr><a:t>${X(t)}</a:t></a:r>`;
    const par = (t, tam, cor, { ponto, n = 0, neg, depois = 8 } = {}) => `<a:p><a:pPr marL="${ponto ? E(20 + n * 20) : 0}" indent="${ponto ? -E(16) : 0}"><a:spcAft><a:spcPts val="${depois * 100}"/></a:spcAft>${ponto ? `<a:buClr><a:srgbClr val="${c.acento}"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="•"/>` : '<a:buNone/>'}</a:pPr>${corrida(t, tam, cor, neg)}</a:p>`;
    const caixa = (id, nome, x, y, w, h, ps, ancora = 't', ph = '') => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${nome}"/><p:cNvSpPr${ph ? '' : ' txBox="1"'}/><p:nvPr>${ph}</p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="${E(x)}" y="${E(y)}"/><a:ext cx="${E(w)}" cy="${E(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="${ancora}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${ps || '<a:p><a:endParaRPr/></a:p>'}</p:txBody></p:sp>`;
    const slide = x => {
      const f = forma(x), p = []; let id = 2; const tam = peso(x) > 9 ? 16 : peso(x) > 6 ? 19 : 22;
      if (f === 'capa') { p.push(caixa(id++, 'Título', 72, 150, 816, 130, par(x.titulo, x.titulo.length > 46 ? 40 : 52, c.tinta), 'b', '<p:ph type="title"/>')); if (x.sub.length) p.push(caixa(id++, 'Subtítulo', 72, 296, 816, 110, x.sub.map(t => par(t, 22, c.apoio)).join(''))); }
      else if (f === 'destaque') { const t = x.blocos[0]?.itens[0]?.t || ''; if (x.titulo) p.push(caixa(id++, 'Título', 72, 54, 816, 60, par(x.titulo, 24, c.apoio), 't', '<p:ph type="title"/>')); p.push(caixa(id++, 'Texto', 72, 130, 816, 300, x.blocos.flatMap(b => b.itens).map(i => par(i.t, t.length > 90 ? 34 : 44, c.tinta)).join(''), 'ctr')); }
      else {
        if (x.titulo) p.push(caixa(id++, 'Título', 72, 48, 816, 76, par(x.titulo, x.titulo.length > 52 ? 28 : 34, c.tinta), 'b', '<p:ph type="title"/>'));
        if (x.tabela) { const cols = Math.max(...x.tabela.map(r => r.length)), w = 816 / cols; p.push(`<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id++}" name="Tabela"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${E(72)}" y="${E(150)}"/><a:ext cx="${E(816)}" cy="${E(36 * x.tabela.length)}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"/><a:tblGrid>${Array.from({ length: cols }, () => `<a:gridCol w="${E(w)}"/>`).join('')}</a:tblGrid>${x.tabela.map((r, i) => `<a:tr h="${E(36)}">${Array.from({ length: cols }, (_, k) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p>${corrida(r[k] || '', 16, c.tinta, !i)}</a:p></a:txBody><a:tcPr anchor="ctr">${['L', 'R', 'T'].map(q => `<a:ln${q} w="0"><a:noFill/></a:ln${q}>`).join('')}<a:lnB w="9525"><a:solidFill><a:srgbClr val="${c.placa}"/></a:solidFill></a:lnB><a:solidFill><a:srgbClr val="${i ? c.fundo : c.placa}"/></a:solidFill></a:tcPr></a:tc>`).join('')}</a:tr>`).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`); }
        const n = x.tabela ? 0 : x.blocos.length, vao = 40, w = n ? (816 - vao * (n - 1)) / n : 0; x.blocos.slice(0, n).forEach((b, k) => p.push(caixa(id++, 'Conteúdo ' + (k + 1), 72 + k * (w + vao), 150, w, 330, (b.titulo ? par(b.titulo, tam + 1, tema === 'mata' ? c.acento : c.acento, { neg: true, depois: 10 }) : '') + b.itens.map(i => par(i.t, i.n ? tam - 3 : tam, i.n ? c.apoio : c.tinta, i)).join(''))));
      }
      return `<p:sld ${NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="${c.fundo}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${VAZIO}${p.join('')}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr><p:transition spd="med"><p:push dir="l"/></p:transition></p:sld>`;
    };
    const rel = (...x) => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${x.map(([id, t, a]) => `<Relationship Id="${id}" Type="${t.startsWith('http') ? t : R + '/' + t}" Target="${a}"/>`).join('')}</Relationships>`, corT = (n, v) => `<a:${n}><a:srgbClr val="${v}"/></a:${n}>`, P = 'application/vnd.openxmlformats-officedocument.presentationml.', fonte = f => `<a:latin typeface="${f}"/><a:ea typeface=""/><a:cs typeface=""/>`, fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>', lin = w => `<a:ln w="${w}">${fill}</a:ln>`;
    const o = {
      '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="${P}presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${P}slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="${P}slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${l.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="${P}slide+xml"/>`).join('')}</Types>`,
      '_rels/.rels': rel(['r1', 'officeDocument', 'ppt/presentation.xml']),
      'ppt/presentation.xml': `<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="m1"/></p:sldMasterIdLst><p:sldIdLst>${l.map((_, i) => `<p:sldId id="${256 + i}" r:id="s${i + 1}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${E(960)}" cy="${E(540)}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
      'ppt/_rels/presentation.xml.rels': rel(['m1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['t1', 'theme', 'theme/theme1.xml'], ...l.map((_, i) => ['s' + (i + 1), 'slide', `slides/slide${i + 1}.xml`])),
      'ppt/slideMasters/slideMaster1.xml': `<p:sldMaster ${NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="${c.fundo}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${VAZIO}${caixa(2, 'Título', 72, 48, 816, 76, '', 'b', '<p:ph type="title"/>')}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="r1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`,
      'ppt/slideMasters/_rels/slideMaster1.xml.rels': rel(['r1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['r2', 'theme', '../theme/theme1.xml']),
      'ppt/slideLayouts/slideLayout1.xml': `<p:sldLayout ${NS} type="titleOnly" preserve="1"><p:cSld name="Título"><p:spTree>${VAZIO}${caixa(2, 'Título', 72, 48, 816, 76, '', 'b', '<p:ph type="title"/>')}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`,
      'ppt/slideLayouts/_rels/slideLayout1.xml.rels': rel(['r1', 'slideMaster', '../slideMasters/slideMaster1.xml']),
      'ppt/theme/theme1.xml': `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Murmelyn"><a:themeElements><a:clrScheme name="Murmelyn">${corT('dk1', c.tinta)}${corT('lt1', c.fundo)}${corT('dk2', c.apoio)}${corT('lt2', c.placa)}${corT('accent1', c.acento)}${corT('accent2', 'D9822B')}${corT('accent3', '3069B8')}${corT('accent4', 'B8433F')}${corT('accent5', '7B57B5')}${corT('accent6', '0E93A0')}${corT('hlink', c.acento)}${corT('folHlink', c.apoio)}</a:clrScheme><a:fontScheme name="Murmelyn"><a:majorFont>${fonte('Georgia')}</a:majorFont><a:minorFont>${fonte('Georgia')}</a:minorFont></a:fontScheme><a:fmtScheme name="Murmelyn"><a:fillStyleLst>${fill.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${lin(6350)}${lin(12700)}${lin(19050)}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fill.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`
    };
    l.forEach((x, i) => { o[`ppt/slides/slide${i + 1}.xml`] = slide(x); o[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = rel(['r1', 'slideLayout', '../slideLayouts/slideLayout1.xml']); });
    return new Blob([CA.pastaProjeto.fazerZip(Object.entries(o).map(([nome, t]) => ({ nome, bytes: new TextEncoder().encode(CAB + t) })))], { type: P + 'presentation' });
  }

  for (const n of ['slides', 'apresentacao', 'apresentação', 'deck']) CA.blocosVivos.set(n, c => montar(c));
  CA.ganchos.sistema.push(() => '```slides → apresentação. Separe os slides com uma linha "---". O primeiro tem "# Título" e uma linha de subtítulo. Os outros têm "## Título" e de 2 a 5 pontos curtos com "- "; dois "### " no mesmo slide viram duas colunas. "Nota: ..." guarda o que falar. Use só quando pedirem apresentação ou slides.');
  CA.slides = { ler, montar, apresentar, pptx, TEMAS };
})(window.CA);
