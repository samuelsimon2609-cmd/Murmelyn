/* Murmelyn: gráficos e diagramas desenhados dentro da resposta (CA.graficos). Sem biblioteca: tudo é SVG feito aqui.
     ```grafico    tipo: barras | deitadas | empilhadas | linha | area | pizza;  titulo:, unidade:, e uma tabela com vírgulas
     ```diagrama ou ```mermaid   flowchart, stateDiagram, sequenceDiagram, mindmap, timeline e pie
   O que não dá para desenhar volta null, e a pessoa vê o texto do bloco, como antes.
   CA.graficos = { ler(texto), montar(dados) -> elemento, desenhar(d, largura) -> svg, diagrama(texto) -> svg|null, deTabela(linhas, titulo), abrir(dados) } */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el, ui = () => CA.ui, NS = 'http://www.w3.org/2000/svg';
  const s = (tag, at = {}, ...f) => { const n = document.createElementNS(NS, tag); for (const k in at) if (at[k] != null && at[k] !== false) n.setAttribute(k, at[k]); n.append(...f.flat().filter(x => x != null && x !== false)); return n; };
  const CORES = 6, cor = i => `var(--g${i % CORES + 1})`, r1 = n => Math.round(n * 10) / 10;
  const semTema = t => String(t ?? '').replace(/\*\*|__|`/g, '').replace(/<br\s*\/?>/gi, '\n').trim();
  /* largura de um texto sem medir na tela: serve para o jsdom, para a exportação e para antes de a fonte chegar */
  const larg = (t, tam = 13) => { let n = 0; for (const c of String(t)) n += /[\u1100-\uffdc]/.test(c) ? 1 : /[MWmw@%]/.test(c) ? .86 : /[A-Z0-9]/.test(c) ? .64 : /[iljtf.,:;'|! ]/.test(c) ? .32 : .54; return n * tam; };
  const cabe = (t, max, tam) => { t = String(t); if (larg(t, tam) <= max) return t; while (t.length > 1 && larg(t + '…', tam) > max) t = t.slice(0, -1); return t.trimEnd() + '…'; };
  function quebrar(t, max, tam = 13, linhas = 4) {
    const r = []; for (const p of String(t).split('\n')) { let l = ''; for (const w of p.split(/\s+/)) { const x = l ? l + ' ' + w : w; if (l && larg(x, tam) > max) { r.push(l); l = w; } else l = x; } r.push(l); }
    const c = r.slice(0, linhas).map(x => cabe(x, max + tam, tam)); if (r.length > linhas) c[linhas - 1] = cabe(c[linhas - 1] + '…', max, tam); return c.length ? c : [''];
  }

  /* ================= ler ================= */
  const numero = v => { let t = String(v ?? '').replace(/[^\d.,()\-−]/g, '').replace('−', '-'); if (!/\d/.test(t)) return null; const neg = /^\(.*\)$/.test(t); t = t.replace(/[()]/g, ''); if (/,\d{1,2}$/.test(t) || (/,/.test(t) && !/\./.test(t) && !/,\d{3}(?:,|$)/.test(t))) t = t.replace(/\./g, '').replace(',', '.'); else if (/^\-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ''); else t = t.replace(/,/g, ''); const n = parseFloat(t); return Number.isFinite(n) ? (neg ? -n : n) : null; };
  const TIPOS = { barras: 'barras', barra: 'barras', bar: 'barras', bars: 'barras', colunas: 'barras', column: 'barras', deitadas: 'deitadas', horizontal: 'deitadas', empilhadas: 'empilhadas', stacked: 'empilhadas', linha: 'linha', linhas: 'linha', line: 'linha', area: 'area', 'área': 'area', pizza: 'pizza', pie: 'pizza', rosca: 'pizza', donut: 'pizza', torta: 'pizza' };
  function ler(texto) {
    const d = { tipo: '', titulo: '', unidade: '', series: [], rotulos: [], valores: [] }, linhas = [];
    if (/^\s*\{/.test(texto)) try { const j = JSON.parse(texto), a = j.dados || j.data || []; Object.assign(d, { tipo: TIPOS[String(j.tipo || j.type || '').toLowerCase()] || '', titulo: semTema(j.titulo || j.title), unidade: String(j.unidade || j.unit || '') }); const ks = Object.keys(a[0] || {}); linhas.push(ks, ...a.map(o => ks.map(k => o[k]))); } catch (e) { return null; }
    else for (const l of String(texto).split('\n')) {
      const t = l.trim(); if (!t || /^\|?[\s:|-]+\|?$/.test(t)) continue; const m = /^(tipo|type|titulo|título|title|unidade|unit)\s*[:：]\s*(.*)$/i.exec(t);
      if (m) { const k = m[1].toLowerCase(); if (/^t[iy]p/.test(k)) d.tipo = TIPOS[m[2].toLowerCase().trim()] || ''; else if (/^un/.test(k)) d.unidade = m[2].trim(); else d.titulo = semTema(m[2]); continue; }
      const sep = t.includes('|') ? '|' : t.includes(';') ? ';' : t.includes('\t') ? '\t' : ','; linhas.push(t.replace(/^\||\|$/g, '').split(sep).map(semTema));
    }
    if (linhas.length < 2) return null; const n = linhas[1].length; if (n < 2) return null;
    const temCab = linhas[0].slice(1).every(x => numero(x) === null) || /^\s*$/.test(linhas[0][0]); d.series = temCab ? linhas[0].slice(1) : linhas[0].slice(1).map(() => '');
    for (const l of temCab ? linhas.slice(1) : linhas) { if (l.length < 2) continue; d.rotulos.push(String(l[0])); d.valores.push(d.series.map((_, i) => numero(l[i + 1]))); }
    /* coluna sem nenhum número não é série */
    const boas = d.series.map((_, i) => d.valores.some(v => v[i] !== null)); d.series = d.series.filter((_, i) => boas[i]).slice(0, CORES); d.valores = d.valores.map(v => v.filter((_, i) => boas[i]).slice(0, CORES));
    d.rotulos = d.rotulos.slice(0, 200); d.valores = d.valores.slice(0, 200); if (!d.series.length || !d.rotulos.length) return null;
    d.tipo ||= d.rotulos.length > 12 || /^\d{4}$|^\d{1,2}\/\d/.test(d.rotulos[0]) ? 'linha' : 'barras';
    if (d.tipo === 'pizza' && (d.series.length > 1 || d.valores.some(v => v[0] < 0))) d.tipo = 'barras';
    if (d.tipo === 'pizza' && d.rotulos.length > CORES) { const o = d.rotulos.map((r, i) => [r, d.valores[i][0] || 0]).sort((a, b) => b[1] - a[1]), resto = o.slice(CORES - 1); d.rotulos = [...o.slice(0, CORES - 1).map(x => x[0]), T('Outros')]; d.valores = [...o.slice(0, CORES - 1).map(x => [x[1]]), [resto.reduce((t, x) => t + x[1], 0)]]; }
    if (d.tipo === 'empilhadas' && d.valores.some(v => v.some(x => x < 0))) d.tipo = 'barras'; if (d.tipo === 'empilhadas' && d.series.length < 2) d.tipo = 'barras';
    if (d.tipo === 'barras' && d.series.length === 1 && d.rotulos.some(x => x.length > 14) && d.rotulos.length > 3) d.tipo = 'deitadas';
    return d;
  }
  const antes = u => /^(R\$|US\$|\$|€|£|¥)$/.test(u);
  const comUnidade = (v, d) => { if (v === null || v === undefined) return '–'; const t = U.num(v, Math.abs(v) < 100 && v % 1 ? 2 : Math.abs(v) < 1000 && v % 1 ? 1 : 0); return !d.unidade ? t : antes(d.unidade) ? d.unidade + ' ' + t : t + (d.unidade === '%' ? '' : ' ') + d.unidade; };
  const curto = v => { const a = Math.abs(v); return a >= 1e4 ? U.curto(v) : U.num(v, a < 10 && v % 1 ? 1 : 0); };
  function escala(min, max, n = 4) { if (min === max) { max = max || 1; min = Math.min(0, min); if (min === max) max = min + 1; } const p0 = (max - min) / n, e = 10 ** Math.floor(Math.log10(p0)), f = p0 / e, p = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * e, a = Math.floor(min / p) * p, b = Math.ceil(max / p) * p, r = []; for (let v = a; v <= b + p / 2; v += p) r.push(+v.toFixed(10)); return r; }

  /* ================= desenhar ================= */
  /* barra com a ponta redonda e a base reta */
  function barra(x, y, w, h, sobe, deitada) { const r = Math.min(4, w / 2, h / 2); if (h <= 0 || w <= 0) return ''; if (deitada) return `M${r1(x)} ${r1(y)}h${r1(w - r)}q${r} 0 ${r} ${r}v${r1(h - 2 * r)}q0 ${r} ${-r} ${r}h${r1(-(w - r))}z`; return sobe ? `M${r1(x)} ${r1(y + h)}v${r1(-(h - r))}q0 ${-r} ${r} ${-r}h${r1(w - 2 * r)}q${r} 0 ${r} ${r}v${r1(h - r)}z` : `M${r1(x)} ${r1(y)}v${r1(h - r)}q0 ${r} ${r} ${r}h${r1(w - 2 * r)}q${r} 0 ${r} ${-r}v${r1(-(h - r))}z`; }
  const txt = (t, x, y, at = {}) => s('text', { x: r1(x), y: r1(y), class: 'gf-t', ...at }, String(t));
  function desenhar(d, W = 640) {
    W = Math.max(280, Math.round(W)); if (d.tipo === 'pizza') return pizza(d, W); if (d.tipo === 'deitadas') return deitadas(d, W);
    const H = W < 420 ? 240 : 300, linhaTipo = d.tipo === 'linha' || d.tipo === 'area', emp = d.tipo === 'empilhadas', n = d.rotulos.length, m = d.series.length;
    const tudo = emp ? d.valores.map(v => v.reduce((a, b) => a + (b || 0), 0)) : d.valores.flat().filter(v => v !== null); let mn = Math.min(...tudo), mx = Math.max(...tudo);
    if (!linhaTipo || mn >= 0 && mn < (mx - mn) * 1.5 || d.tipo === 'area') mn = Math.min(0, mn); if (!linhaTipo) mx = Math.max(0, mx); const marcas = escala(mn, mx), v0 = marcas[0], v1 = marcas.at(-1);
    const esq = Math.max(...marcas.map(v => larg(curto(v), 12))) + 14, pontas = linhaTipo && m > 1 && W > 460 && m <= 4 ? Math.min(110, Math.max(...d.series.map(x => larg(x, 12))) + 12) : 10, topo = 16, base = 30, w = W - esq - pontas, h = H - topo - base;
    const y = v => topo + h - (v - v0) / (v1 - v0) * h, passo = w / (linhaTipo ? Math.max(1, n - 1) : n), x = i => esq + (linhaTipo ? (n === 1 ? w / 2 : i * passo) : (i + .5) * passo), g = s('g'), alvos = s('g');
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'gf-svg', role: 'img' });
    for (const v of marcas) g.append(s('line', { x1: esq, x2: W - pontas, y1: r1(y(v)), y2: r1(y(v)), class: v === 0 ? 'gf-zero' : 'gf-grade' }), txt(curto(v), esq - 8, y(v) + 4, { 'text-anchor': 'end' }));
    const maior = Math.max(...d.rotulos.map(t => larg(t, 12))), pulo = Math.max(1, Math.ceil((Math.min(maior, 90) + 10) / passo));
    d.rotulos.forEach((t, i) => { if (i % pulo === 0) g.append(txt(cabe(t, Math.max(passo * pulo - 6, 26), 12), x(i), H - 10, { 'text-anchor': linhaTipo && n > 1 ? (i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle') : 'middle' })); });
    const dados = s('g', { class: 'gf-dados' });
    if (linhaTipo) {
      d.series.forEach((nome, k) => {
        const seg = []; let at = []; d.valores.forEach((v, i) => { if (v[k] === null || v[k] === undefined) { if (at.length) seg.push(at); at = []; } else at.push([x(i), y(v[k])]); }); if (at.length) seg.push(at);
        for (const p of seg) { const c = 'M' + p.map(q => r1(q[0]) + ' ' + r1(q[1])).join('L'); if (d.tipo === 'area' && m === 1) dados.append(s('path', { d: `${c}L${r1(p.at(-1)[0])} ${r1(y(Math.max(v0, 0)))}L${r1(p[0][0])} ${r1(y(Math.max(v0, 0)))}z`, class: 'gf-area', style: `fill:${cor(k)}` })); dados.append(s('path', { d: c, class: 'gf-linha', pathLength: 1, style: `stroke:${cor(k)};--i:${k}` })); }
        const f = seg.at(-1)?.at(-1); if (f) dados.append(s('circle', { cx: r1(f[0]), cy: r1(f[1]), r: 4, class: 'gf-ponto', style: `fill:${cor(k)}` }));
      });
      if (pontas > 10) { const l = d.series.map((nome, k) => ({ nome, k, y: y([...d.valores].reverse().find(v => v[k] !== null)?.[k] ?? v0) })).sort((a, b) => a.y - b.y); l.forEach((o, i) => { if (i && o.y - l[i - 1].y < 15) o.y = l[i - 1].y + 15; }); l.forEach(o => dados.append(txt(cabe(o.nome, pontas - 10, 12), W - pontas + 9, o.y + 4, { class: 'gf-t gf-t--forte' }))); }
    } else {
      const larga = Math.min(emp ? 44 : 44 * m, passo * .72), cada = emp ? larga : (larga - 2 * (m - 1)) / m;
      d.valores.forEach((v, i) => { let soma = 0; v.forEach((q, k) => {
        if (!q) return; const a = emp ? y(soma + q) : y(Math.max(q, 0)), b = emp ? y(soma) : y(Math.min(q, 0)), ult = emp && !v.slice(k + 1).some(Boolean), x0 = x(i) - larga / 2 + (emp ? 0 : k * (cada + 2)), alt = b - a - (emp && k && soma ? 2 : 0); soma += emp ? q : 0;
        dados.append(s('path', { d: emp && !ult ? `M${r1(x0)} ${r1(a)}h${r1(cada)}v${r1(Math.max(alt, .5))}h${r1(-cada)}z` : barra(x0, a, cada, Math.max(alt, 1), q > 0), class: 'gf-barra' + (q < 0 ? ' gf-barra--desce' : ''), style: `fill:${cor(k)};--i:${i}` }));
      }); if (m === 1 && n <= 8 && passo > 44 && v[0] !== null) dados.append(txt(curto(v[0]), x(i), v[0] >= 0 ? y(v[0]) - 6 : y(v[0]) + 15, { 'text-anchor': 'middle', class: 'gf-t gf-t--forte' })); });
    }
    const mira = s('line', { y1: topo, y2: topo + h, class: 'gf-mira' }), bolas = s('g', { class: 'gf-bolas' }); if (linhaTipo) dados.append(mira, bolas);
    d.rotulos.forEach((_, i) => { const l = linhaTipo ? passo : passo, x0 = linhaTipo ? x(i) - (n === 1 ? w : passo) / 2 : esq + i * passo; alvos.append(s('rect', { x: r1(Math.max(x0, 0)), y: topo, width: r1(n === 1 ? w : l), height: h + 14, class: 'gf-alvo', 'data-i': i })); });
    svg._onde = i => ({ x: x(i), y: Math.min(...d.valores[i].filter(v => v !== null).map(v => emp ? y(d.valores[i].reduce((a, b) => a + (b || 0), 0)) : y(Math.max(v, 0)))) });
    svg._marcar = i => { mira.classList.toggle('vendo', i !== null); if (linhaTipo) { if (i !== null) { mira.setAttribute('x1', x(i)); mira.setAttribute('x2', x(i)); } bolas.replaceChildren(...(i === null ? [] : d.valores[i].map((v, k) => v === null ? null : s('circle', { cx: r1(x(i)), cy: r1(y(v)), r: 5, class: 'gf-ponto', style: `fill:${cor(k)}` })).filter(Boolean))); } else dados.classList.toggle('escolhendo', i !== null), dados.querySelectorAll('.gf-barra').forEach(b => b.classList.toggle('vendo', +b.style.getPropertyValue('--i') === i)); };
    svg.append(g, dados, alvos); return svg;
  }
  function deitadas(d, W) {
    const n = d.rotulos.length, m = d.series.length, alto = m > 1 ? 14 * m + 14 : 34, topo = 4, H = topo + n * alto + 6, mx = Math.max(0, ...d.valores.flat()), mn = Math.min(0, ...d.valores.flat()), esq = Math.min(W * .4, Math.max(...d.rotulos.map(t => larg(t, 12.5))) + 12), dir = Math.max(...d.valores.flat().map(v => larg(curto(v ?? 0), 12))) + 14, w = W - esq - dir, x = v => esq + (v - mn) / (mx - mn || 1) * w;
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'gf-svg', role: 'img' }), dados = s('g', { class: 'gf-dados' }), alvos = s('g');
    d.rotulos.forEach((t, i) => { const y0 = topo + i * alto; dados.append(txt(cabe(t, esq - 10, 12.5), esq - 10, y0 + alto / 2 + 4, { 'text-anchor': 'end', class: 'gf-t gf-t--nome' })); d.valores[i].forEach((v, k) => { if (v === null) return; const h = m > 1 ? 12 : 18, y = y0 + (alto - (h + 2) * m + 2) / 2 + k * (h + 2); dados.append(s('path', { d: barra(Math.min(x(v), x(0)), y, Math.max(Math.abs(x(v) - x(0)), 1), h, true, true), class: 'gf-barra gf-barra--lado', style: `fill:${cor(k)};--i:${i}` }), txt(curto(v), Math.max(x(v), x(0)) + 7, y + h / 2 + 4, { class: 'gf-t gf-t--forte' })); }); alvos.append(s('rect', { x: 0, y: y0, width: W, height: alto, class: 'gf-alvo', 'data-i': i })); });
    dados.append(s('line', { x1: r1(x(0)), x2: r1(x(0)), y1: topo, y2: H - 6, class: 'gf-zero' })); svg._onde = i => ({ x: Math.max(x(d.valores[i][0] || 0), x(0)), y: topo + i * alto }); svg._marcar = i => { dados.classList.toggle('escolhendo', i !== null); dados.querySelectorAll('.gf-barra').forEach(b => b.classList.toggle('vendo', +b.style.getPropertyValue('--i') === i)); };
    svg.append(dados, alvos); return svg;
  }
  function pizza(d, W) {
    const L = Math.min(W, 260), R = L / 2 - 6, r0 = R * .6, c = L / 2, total = d.valores.reduce((a, v) => a + (v[0] || 0), 0) || 1, svg = s('svg', { viewBox: `0 0 ${L} ${L}`, class: 'gf-svg gf-svg--pizza', role: 'img' }), g = s('g', { class: 'gf-dados' }); let a = -Math.PI / 2;
    const p = (ang, r) => `${r1(c + r * Math.cos(ang))} ${r1(c + r * Math.sin(ang))}`;
    d.valores.forEach((v, i) => { const f = (v[0] || 0) / total, b = a + Math.min(f, .9999) * Math.PI * 2, gr = b - a > Math.PI ? 1 : 0; if (f > 0) g.append(s('path', { d: `M${p(a, R)}A${r1(R)} ${r1(R)} 0 ${gr} 1 ${p(b, R)}L${p(b, r0)}A${r1(r0)} ${r1(r0)} 0 ${gr} 0 ${p(a, r0)}z`, class: 'gf-fatia', 'data-i': i, style: `fill:${cor(i)};--i:${i}` })); a = b; });
    const meio = txt(comUnidade(total, d), c, c + 1, { 'text-anchor': 'middle', class: 'gf-t gf-t--total' }), em = txt(T('Total'), c, c + 20, { 'text-anchor': 'middle' }); g.append(meio, em);
    svg._onde = i => ({ x: c, y: 0 }); svg._marcar = i => { g.classList.toggle('escolhendo', i !== null); g.querySelectorAll('.gf-fatia').forEach(b => b.classList.toggle('vendo', +b.dataset.i === i)); meio.textContent = i === null ? comUnidade(total, d) : U.num((d.valores[i][0] || 0) / total * 100, 1) + '%'; em.textContent = i === null ? T('Total') : cabe(d.rotulos[i], r0 * 1.7, 12); };
    svg.append(g); return svg;
  }

  /* ================= diagramas ================= */
  const FORMAS = [[/^\(\[(.*)\]\)$/s, 'pilula'], [/^\(\((.*)\)\)$/s, 'circulo'], [/^\[\((.*)\)\]$/s, 'banco'], [/^\{\{(.*)\}\}$/s, 'caixa'], [/^\[\[(.*)\]\]$/s, 'caixa'], [/^\[[/\\](.*)[/\\]\]$/s, 'caixa'], [/^\[(.*)\]$/s, 'caixa'], [/^\((.*)\)$/s, 'redonda'], [/^\{(.*)\}$/s, 'losango'], [/^>(.*)\]$/s, 'caixa']];
  const aspas = t => semTema(t.trim().replace(/^"([\s\S]*)"$/, '$1')).replace(/#quot;/g, '"').replace(/&(lt|gt|amp);/g, (_, e) => ({ lt: '<', gt: '>', amp: '&' })[e]);
  function lerFluxo(l, estados) {
    const nos = new Map(), arcos = []; let deitado = false;
    const no = (id, t, forma) => { if (id === '[*]') id = arcos.length || nos.size ? '[*]f' : '[*]i'; let n = nos.get(id); if (!n) nos.set(id, n = { id, texto: /^\[\*\]/.test(id) ? '' : id, forma: /^\[\*\]/.test(id) ? 'ponto' : estados ? 'redonda' : 'caixa' }); if (t != null) { n.texto = t; n.forma = forma; } return id; };
    if (estados) {
      for (const t of l) { let m = /^direction\s+(LR|RL)/i.exec(t); if (m) { deitado = true; continue; } m = /^state\s+"([^"]+)"\s+as\s+(\S+)/i.exec(t); if (m) { no(m[2], m[1], 'redonda'); continue; } m = /^(\S+)\s*-->\s*([^\s:]+)\s*(?::\s*(.*))?$/.exec(t); if (m) { const a = m[1] === '[*]' ? '[*]i' : m[1], b = m[2] === '[*]' ? '[*]f' : m[2]; for (const x of [a, b]) no(x); arcos.push({ de: a, para: b, texto: aspas(m[3] || '') }); continue; } m = /^(\w+)\s*:\s*(.+)$/.exec(t); if (m) no(m[1], aspas(m[2]), 'redonda'); }
      return { nos, arcos, deitado };
    }
    const NO = /^\s*([\p{L}\p{N}_.-]*[\p{L}\p{N}_])\s*/u, SETA = /^\s*(?:(<?)(--|==|-\.)\s*([^\s>|=.-][^|>]*?)\s*(--+>|--+|==+>|==+|\.-+>|\.-+)|(<?)(--+[>xo]?|==+>?|-\.+-+>?|~~~))\s*(?:\|([^|]*)\|)?/;
    for (let t of l) {
      if (/^(subgraph|end\b|style|classDef|class|click|linkStyle|direction|accTitle|accDescr)/.test(t)) continue; t = t.replace(/;$/, ''); let antes = null, arco = null, volta = 0;
      while (t.trim() && volta++ < 60) {
        const grupo = []; for (;;) { const m = NO.exec(t); if (!m) return null; let id = m[1].replace(/-+$/, ''); t = t.slice(m[0].length - (m[1].length - id.length) - (m[1] === id ? 0 : /\s*$/.exec(m[0])[0].length)); const ab = { '[': ']', '(': ')', '{': '}', '>': ']' }[t[0]];
          if (ab) { let p = 0, i = 0, asp = false; for (; i < t.length; i++) { const c = t[i]; if (c === '"') asp = !asp; if (asp) continue; if ('[({'.includes(c)) p++; if ('])}'.includes(c) && --p <= 0) break; } if (i >= t.length) return null; const cru = t.slice(0, i + 1); t = t.slice(i + 1); const f = FORMAS.find(([re]) => re.test(cru)); no(id, aspas(f ? f[0].exec(cru)[1] : cru.slice(1, -1)), f ? f[1] : 'caixa'); } else no(id);
          t = t.replace(/^:::\w+/, ''); grupo.push(id); const e = /^\s*&\s*/.exec(t); if (!e) break; t = t.slice(e[0].length); }
        if (antes && arco) for (const a of antes) for (const b of grupo) arcos.push({ de: a, para: b, ...arco });
        if (!t.trim()) break; const m = SETA.exec(t); if (!m) return null; const corpo = m[6] || m[4]; arco = { texto: aspas(m[7] || m[3] || ''), tracejada: /\./.test((m[2] || '') + corpo), forte: /=/.test(corpo), seta: />/.test(corpo), some: corpo === '~~~' }; t = t.slice(m[0].length); antes = grupo;
      }
    }
    return { nos, arcos, deitado };
  }
  /* camadas por caminho mais longo, ordem por baricentro e nós de passagem para as linhas compridas */
  function arrumar({ nos, arcos, deitado }) {
    const N = [...nos.values()].slice(0, 80), id = new Map(N.map((n, i) => [n.id, i])); arcos = arcos.filter(a => id.has(a.de) && id.has(a.para)).slice(0, 160);
    for (const n of N) { const los = n.forma === 'losango', max = los ? 110 : 168; n.linhas = n.forma === 'ponto' ? [] : quebrar(n.texto, max, 13); const lw = Math.max(0, ...n.linhas.map(t => larg(t, 13))), lh = n.linhas.length * 18; n.w = n.forma === 'ponto' ? 16 : los ? lw * 1.35 + 44 : n.forma === 'circulo' ? Math.max(lw, lh) + 30 : Math.max(56, lw + 30); n.h = n.forma === 'ponto' ? 16 : los ? lh * 1.6 + 30 : n.forma === 'circulo' ? n.w : lh + 20; }
    const sai = N.map(() => []), estado = N.map(() => 0), volta = new Set(); arcos.forEach((a, i) => sai[id.get(a.de)].push(i));
    const visitar = v => { estado[v] = 1; for (const i of sai[v]) { const u = id.get(arcos[i].para); if (estado[u] === 1) volta.add(i); else if (!estado[u]) visitar(u); } estado[v] = 2; }; const entra = N.map(() => 0); arcos.forEach(a => { if (a.de !== a.para) entra[id.get(a.para)]++; }); N.forEach((_, i) => { if (!entra[i] && !estado[i]) visitar(i); }); N.forEach((_, i) => { if (!estado[i]) visitar(i); });
    const cam = N.map(() => 0); for (let k = 0; k < N.length; k++) { let mudou = false; arcos.forEach((a, i) => { if (volta.has(i)) return; const u = id.get(a.de), v = id.get(a.para); if (cam[v] < cam[u] + 1) { cam[v] = cam[u] + 1; mudou = true; } }); if (!mudou) break; }
    const camadas = Array.from({ length: Math.max(0, ...cam) + 1 }, () => []), P = N.map((n, i) => ({ n, w: n.w, h: n.h, viz: [], c: cam[i] })); P.forEach(p => camadas[p.c].push(p));
    const rotas = arcos.map((a, i) => { let u = P[id.get(a.de)], v = P[id.get(a.para)]; if (a.de === a.para) return { a, laco: u }; if (volta.has(i)) [u, v] = [v, u]; const c = [u]; for (let k = u.c + 1; k < v.c; k++) { const q = { w: 14, h: 14, viz: [], c: k }; camadas[k].push(q); c.push(q); } c.push(v); for (let k = 1; k < c.length; k++) { c[k - 1].viz.push(c[k]); c[k].viz.push(c[k - 1]); } return { a, c: volta.has(i) ? c.reverse() : c }; });
    const A = deitado ? 'h' : 'w', B = deitado ? 'w' : 'h', FA = deitado ? 22 : 30, FB = arcos.some(a => a.texto) ? (deitado ? 90 : 62) : (deitado ? 62 : 46);
    camadas.forEach(l => l.forEach((p, i) => { p.o = i; })); for (let k = 0; k < 8; k++) (k % 2 ? [...camadas].reverse() : camadas).forEach(l => { l.forEach(p => { const v = p.viz.filter(q => k % 2 ? q.c > p.c : q.c < p.c); p.b = v.length ? v.reduce((t, q) => t + q.o / Math.max(1, camadas[q.c].length - 1 || 1), 0) / v.length : p.o / Math.max(1, l.length - 1 || 1); }); l.sort((x, y) => x.b - y.b); l.forEach((p, i) => { p.o = i; }); });
    camadas.forEach(l => { let x = 0; l.forEach(p => { p.x = x + p[A] / 2; x += p[A] + FA; }); });
    /* puxa cada nó para o meio dos vizinhos, sem deixar um passar por cima do outro */
    for (let k = 0; k < 24; k++) (k % 2 ? [...camadas].reverse() : camadas).forEach(l => { l.forEach(p => { const v = k > 20 ? p.viz : p.viz.filter(q => k % 2 ? q.c > p.c : q.c < p.c); p.q = v.length ? v.reduce((t, q) => t + q.x, 0) / v.length : p.x; }); for (let i = 0; i < l.length; i++) { const p = l[i], a = l[i - 1]; p.x = a ? Math.max(p.q, a.x + (a[A] + p[A]) / 2 + FA) : p.q; } let sobra = 0; for (const p of l) sobra += p.q - p.x; sobra /= l.length || 1; for (const p of l) p.x += sobra; });
    let y = 0; camadas.forEach(l => { const h = Math.max(...l.map(p => p[B])); l.forEach(p => { p.y = y + h / 2; }); y += h + FB; });
    const minX = Math.min(...camadas.flat().map(p => p.x - p[A] / 2)), maxX = Math.max(...camadas.flat().map(p => p.x + p[A] / 2)); for (const p of camadas.flat()) { p.x -= minX - 12; p.y += 12; if (deitado) [p.x, p.y] = [p.y, p.x]; }
    const ca = maxX - minX + 24, cb = y - FB + 24; return { P, rotas, W: deitado ? cb : ca, H: deitado ? ca : cb, deitado };
  }
  function pintarFluxo(m) {
    const { P, rotas, deitado } = m; let W = m.W, H = m.H; const g = s('g'), linhas = s('g'), textos = s('g'), id = U.uid('gf');
    const defs = s('defs', {}, s('marker', { id, viewBox: '0 0 10 10', refX: 8.5, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, s('path', { d: 'M1 1.5L8.5 5L1 8.5', class: 'gf-seta' })));
    const borda = (p, fim) => { const d = deitado ? p.w / 2 : p.h / 2; return deitado ? [p.x + (fim ? -d : d), p.y] : [p.x, p.y + (fim ? -d : d)]; };
    rotas.forEach((r, i) => {
      if (r.a.some) return; let c, meio;
      if (r.laco) { const p = r.laco, x = p.x + p.w / 2, y = p.y; c = `M${r1(x)} ${r1(y - 7)}c26 -16 26 30 0 14`; meio = [x + 26, y]; W = Math.max(W, x + 40 + larg(r.a.texto, 12)); }
      else { const l = r.c, desce = l[0].c < l.at(-1).c, pts = [borda(l[0], !desce), ...l.slice(1, -1).map(p => [p.x, p.y]), borda(l.at(-1), desce)]; c = `M${pts[0].map(r1).join(' ')}`; for (let k = 1; k < pts.length; k++) { const [x0, y0] = pts[k - 1], [x1, y1] = pts[k]; c += deitado ? `C${r1((x0 + x1) / 2)} ${r1(y0)} ${r1((x0 + x1) / 2)} ${r1(y1)} ${r1(x1)} ${r1(y1)}` : `C${r1(x0)} ${r1((y0 + y1) / 2)} ${r1(x1)} ${r1((y0 + y1) / 2)} ${r1(x1)} ${r1(y1)}`; } const k = Math.max(1, Math.round((pts.length - 1) / 2)); meio = [(pts[k - 1][0] + pts[k][0]) / 2, (pts[k - 1][1] + pts[k][1]) / 2]; }
      linhas.append(s('path', { d: c, class: 'gf-fio' + (r.a.forte ? ' gf-fio--forte' : '') + (r.a.tracejada ? ' gf-fio--ponto' : ''), 'marker-end': r.a.seta === false ? null : `url(#${id})`, style: `--i:${Math.min(i, 24)}` }));
      if (r.a.texto) { const t = cabe(r.a.texto, 130, 12), w = larg(t, 12) + 12; textos.append(s('rect', { x: r1(meio[0] - w / 2), y: r1(meio[1] - 10), width: r1(w), height: 20, rx: 5, class: 'gf-placa' }), txt(t, meio[0], meio[1] + 4, { 'text-anchor': 'middle' })); }
    });
    P.forEach((p, i) => { const n = p.n, x = p.x - p.w / 2, y = p.y - p.h / 2, at = { class: 'gf-no gf-no--' + n.forma }; let f;
      if (n.forma === 'ponto') f = s('circle', { cx: r1(p.x), cy: r1(p.y), r: 7, ...at }); else if (n.forma === 'losango') f = s('path', { d: `M${r1(p.x)} ${r1(y)}L${r1(x + p.w)} ${r1(p.y)}L${r1(p.x)} ${r1(y + p.h)}L${r1(x)} ${r1(p.y)}z`, ...at }); else f = s('rect', { x: r1(x), y: r1(y), width: r1(p.w), height: r1(p.h), rx: { pilula: p.h / 2, redonda: 12, circulo: p.w / 2 }[n.forma] ?? 5, ...at });
      g.append(s('g', { class: 'gf-peca', style: `--i:${Math.min(i, 24)}` }, f, n.linhas.map((t, k) => txt(t, p.x, p.y + 4.5 + (k - (n.linhas.length - 1) / 2) * 18, { 'text-anchor': 'middle', class: 'gf-t gf-t--no' })))); });
    return s('svg', { viewBox: `0 0 ${Math.ceil(W)} ${Math.ceil(H)}`, class: 'gf-svg gf-svg--dia', role: 'img', 'data-w': Math.ceil(W) }, defs, linhas, textos, g);
  }
  function sequencia(l) {
    const gente = [], nome = new Map(), passos = [], quem = id => { id = id.trim(); if (!nome.has(id)) { nome.set(id, id); gente.push(id); } return id; };
    for (const t of l) { let m = /^(?:participant|actor)\s+(.+?)(?:\s+as\s+(.+))?$/i.exec(t); if (m) { quem(m[1]); if (m[2]) nome.set(m[1].trim(), aspas(m[2])); continue; } m = /^(.+?)\s*(--?>>?|--?x|--?\))\s*([+-]?)(.+?)\s*:\s*(.*)$/.exec(t); if (m) { passos.push({ de: quem(m[1]), para: quem(m[4]), texto: aspas(m[5]), resposta: /^--/.test(m[2]) }); continue; } m = /^note\s+(?:over|left of|right of)\s+([^:]+):\s*(.*)$/i.exec(t); if (m) { passos.push({ nota: aspas(m[2]), de: quem(m[1].split(',')[0]), para: quem(m[1].split(',').at(-1)) }); continue; } m = /^(alt|opt|loop|par|else|and|critical)\b\s*(.*)$/i.exec(t); if (m) passos.push({ faixa: aspas(m[2]) || m[1] }); }
    if (!passos.length || gente.length > 10) return null; const cx = [], w = gente.map(g => Math.max(76, larg(cabe(nome.get(g), 150, 13), 13) + 26)); let x = 14; gente.forEach((g, i) => { const prox = Math.max(0, ...passos.filter(p => p.para !== undefined && Math.abs(gente.indexOf(p.de) - gente.indexOf(p.para)) === 1 && Math.min(gente.indexOf(p.de), gente.indexOf(p.para)) === i).map(p => Math.min(230, larg(p.texto || p.nota || '', 12.5)) + 28)); cx[i] = x + w[i] / 2; x += Math.max(w[i] + 26, prox); }); const W = cx.at(-1) + w.at(-1) / 2 + 40;
    const g = s('g'), id = U.uid('gf'); let y = 62; passos.forEach((p, i) => { const pc = s('g', { class: 'gf-peca', style: `--i:${Math.min(i, 24)}` }); if (p.faixa) { pc.append(s('line', { x1: 8, x2: W - 8, y1: y + 2, y2: y + 2, class: 'gf-grade' }), txt(cabe(p.faixa, W - 30, 12), 12, y + 18, { class: 'gf-t gf-t--forte' })); y += 32; g.append(pc); return; }
      const a = cx[gente.indexOf(p.de)], b = cx[gente.indexOf(p.para)]; if (p.nota) { const l2 = quebrar(p.nota, 190, 12.5, 5), lw = Math.max(...l2.map(t => larg(t, 12.5))) + 20, h = l2.length * 17 + 12, m = Math.max(lw / 2 + 4, (a + b) / 2); pc.append(s('rect', { x: r1(m - lw / 2), y, width: r1(lw), height: h, rx: 5, class: 'gf-nota' }), ...l2.map((t, k) => txt(t, m, y + 18 + k * 17, { 'text-anchor': 'middle' }))); y += h + 16; g.append(pc); return; }
      const lo = a === b, l2 = quebrar(p.texto, lo ? 180 : Math.max(120, Math.abs(b - a) - 24), 12.5, 3); l2.forEach((t, k) => pc.append(txt(t, lo ? a + 34 : (a + b) / 2, y + 10 + k * 16, { 'text-anchor': lo ? 'start' : 'middle', class: 'gf-t gf-t--no' }))); y += l2.length * 16 + 4; pc.append(s('path', { d: lo ? `M${r1(a)} ${y - 8}h24v18h-22` : `M${r1(a)} ${y}H${r1(b + (b > a ? -2 : 2))}`, class: 'gf-fio' + (p.resposta ? ' gf-fio--ponto' : ''), 'marker-end': `url(#${id})` })); y += lo ? 26 : 20; g.append(pc); });
    const H = y + 14, cab = s('g'); gente.forEach((p, i) => cab.append(s('line', { x1: r1(cx[i]), x2: r1(cx[i]), y1: 44, y2: H - 8, class: 'gf-vida' }), s('rect', { x: r1(cx[i] - w[i] / 2), y: 10, width: r1(w[i]), height: 34, rx: 8, class: 'gf-no' }), txt(cabe(nome.get(p), 150, 13), cx[i], 32, { 'text-anchor': 'middle', class: 'gf-t gf-t--no' })));
    return s('svg', { viewBox: `0 0 ${Math.ceil(W)} ${Math.ceil(H)}`, class: 'gf-svg gf-svg--dia', role: 'img', 'data-w': Math.ceil(W) }, s('defs', {}, s('marker', { id, viewBox: '0 0 10 10', refX: 8.5, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' }, s('path', { d: 'M1 1.5L8.5 5L1 8.5', class: 'gf-seta' }))), cab, g);
  }
  function mapa(cru) {
    const l = cru.filter(t => t.trim() && !/^\s*(mindmap|%%|:::|::icon)/.test(t)); if (!l.length) return null; let raiz = null; const pilha = [];
    for (const t of l) { const nv = /^\s*/.exec(t)[0].replace(/\t/g, '    ').length; let x = t.trim().replace(/^[-*]\s+/, ''); const m = /^[\w-]*(\(\(.*\)\)|\(.*\)|\[.*\]|\{\{.*\}\})$/.exec(x); if (m) { const f = FORMAS.find(([re]) => re.test(m[1])); x = f ? f[0].exec(m[1])[1] : x; } const n = { t: aspas(x), nv, f: [] }; while (pilha.length && pilha.at(-1).nv >= nv) pilha.pop(); if (pilha.length) pilha.at(-1).f.push(n); else if (!raiz) raiz = n; else raiz.f.push(n); pilha.push(n); if (!raiz) raiz = n; }
    let total = 0; const medir = (n, p) => { total++; n.p = p; n.l = quebrar(n.t, p ? 150 : 170, 13, 3); n.w = Math.max(...n.l.map(t => larg(t, 13))) + (p ? 20 : 34); n.h = n.l.length * 17 + (p ? 12 : 22); n.f.forEach(q => medir(q, p + 1)); n.a = Math.max(n.h, n.f.reduce((t, q) => t + q.a + 8, -8)); }; medir(raiz, 0); if (total > 120) return null;
    const cols = []; const col = n => { cols[n.p] = Math.max(cols[n.p] || 0, n.w); n.f.forEach(col); }; col(raiz); const xs = [12]; cols.forEach((w, i) => { xs[i + 1] = xs[i] + w + 42; });
    const g = s('g'), li = s('g'); let k = 0; const por = (n, y0, c) => { n.x = xs[n.p]; n.y = y0 + n.a / 2; let y = y0 + (n.a - n.f.reduce((t, q) => t + q.a + 8, -8)) / 2; n.f.forEach((q, i) => { const cc = n.p ? c : i; por(q, y, cc); y += q.a + 8; const x0 = n.x + n.w, x1 = q.x; li.append(s('path', { d: `M${r1(x0)} ${r1(n.y)}C${r1((x0 + x1) / 2)} ${r1(n.y)} ${r1((x0 + x1) / 2)} ${r1(q.y)} ${r1(x1)} ${r1(q.y)}`, class: 'gf-ramo', style: `stroke:${cor(cc)};--i:${Math.min(k, 24)}` })); }); g.append(s('g', { class: 'gf-peca', style: `--i:${Math.min(k++, 24)}` }, s('rect', { x: r1(n.x), y: r1(n.y - n.h / 2), width: r1(n.w), height: n.h, rx: n.p ? 7 : 14, class: 'gf-no' + (n.p ? '' : ' gf-no--raiz') }), n.l.map((t, i) => txt(t, n.x + n.w / 2, n.y + 4.5 + (i - (n.l.length - 1) / 2) * 17, { 'text-anchor': 'middle', class: 'gf-t ' + (n.p ? 'gf-t--no' : 'gf-t--raiz') })))); }; por(raiz, 12, 0);
    const W = xs.at(-1) - 30, H = raiz.a + 24; return s('svg', { viewBox: `0 0 ${Math.ceil(W)} ${Math.ceil(H)}`, class: 'gf-svg gf-svg--dia', role: 'img', 'data-w': Math.ceil(W) }, li, g);
  }
  function linhaDoTempo(l) {
    const it = []; let tit = ''; for (const t of l) { const m = /^title\s+(.*)$/i.exec(t); if (m) { tit = aspas(m[1]); continue; } if (/^section\b/i.test(t)) { it.push({ secao: aspas(t.slice(7)) }); continue; } const p = t.split(/\s+:\s+|\s*:\s*(?=\D)/).map(aspas).filter(Boolean); if (/^\s*:/.test(t) && it.length) it.at(-1).e.push(...p); else if (p.length) it.push({ q: p[0], e: p.slice(1) }); }
    if (!it.some(i => i.q)) return null; const esq = Math.min(130, Math.max(...it.map(i => larg(i.q || '', 13))) + 18), W = 560, g = s('g'); let y = 16; it.forEach((i, k) => { const pc = s('g', { class: 'gf-peca', style: `--i:${Math.min(k, 24)}` }); if (!i.q) { pc.append(txt(i.secao, esq + 26, y + 12, { class: 'gf-t gf-t--forte' })); y += 30; g.append(pc); return; } pc.append(txt(cabe(i.q, esq, 13), esq, y + 14, { 'text-anchor': 'end', class: 'gf-t gf-t--forte' }), s('circle', { cx: esq + 16, cy: y + 10, r: 5, class: 'gf-ponto', style: 'fill:var(--g1)' })); const y0 = y; for (const e of i.e.length ? i.e : ['']) for (const [n, t] of quebrar(e, W - esq - 50, 13, 5).entries()) { pc.append(txt(t, esq + 34, y + 14, { class: 'gf-t gf-t--no' })); y += n ? 18 : 18; } y = Math.max(y, y0 + 18) + 14; g.append(pc); });
    const svg = s('svg', { viewBox: `0 0 ${W} ${y + 4}`, class: 'gf-svg gf-svg--dia', role: 'img', 'data-w': W }, s('line', { x1: esq + 16, x2: esq + 16, y1: 20, y2: y - 14, class: 'gf-vida' }), g); svg._titulo = tit; return svg;
  }
  function diagrama(texto) {
    const cru = String(texto).replace(/\r/g, '').replace(/^---\n[\s\S]*?\n---\n/, '').split('\n').filter(t => !/^\s*%%/.test(t)), i = cru.findIndex(t => t.trim()); if (i < 0) return null; const cab = cru[i].trim(), l = cru.slice(i + 1).map(t => t.trim()).filter(Boolean); let m;
    if ((m = /^(?:graph|flowchart)\s*(TD|TB|BT|LR|RL)?/i.exec(cab))) { const f = lerFluxo(l, false); if (!f?.nos.size) return null; f.deitado = /LR|RL/i.test(m[1] || ''); return pintarFluxo(arrumar(f)); }
    if (/^stateDiagram/i.test(cab)) { const f = lerFluxo(l, true); return f.nos.size ? pintarFluxo(arrumar(f)) : null; }
    if (/^sequenceDiagram/i.test(cab)) return sequencia(l); if (/^mindmap/i.test(cab)) return mapa(cru.slice(i + 1)); if (/^timeline/i.test(cab)) return linhaDoTempo(cru.slice(i + 1).map(t => t.trim()).filter(Boolean));
    if (/-->|---|==>/.test(texto) && !/^(classDiagram|erDiagram|gantt|gitGraph|journey|quadrant|sankey|xychart|block|C4)/i.test(cab)) { const f = lerFluxo(cru.slice(i).map(t => t.trim()).filter(Boolean), false); return f?.nos.size ? pintarFluxo(arrumar(f)) : null; }
    return null;
  }

  /* ================= na tela ================= */
  const nomeArq = t => (U.semAcento(t || 'grafico').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40) || 'grafico');
  /* o arquivo sai com as cores resolvidas e as regras dentro, para abrir igual em qualquer lugar */
  function solto(svg, titulo) {
    const c = svg.cloneNode(true), cs = getComputedStyle(svg), vb = svg.getAttribute('viewBox').split(' ').map(Number), alto = titulo ? 34 : 0; c.querySelectorAll('.gf-alvo,.gf-mira,.gf-bolas').forEach(n => n.remove()); c.querySelectorAll('.gf-peca,.gf-barra,.gf-linha,.gf-fatia').forEach(n => { n.style.animation = 'none'; });
    const v = n => cs.getPropertyValue(n).trim() || '#333'; c.setAttribute('viewBox', `0 ${-alto} ${vb[2]} ${vb[3] + alto}`); c.setAttribute('width', vb[2]); c.setAttribute('height', vb[3] + alto);
    const regras = `.gf-t{font-family:sans-serif;font-size:12px;fill:${v('--tinta-3')}}.gf-t--no,.gf-t--forte,.gf-t--nome{fill:${v('--tinta')}}.gf-t--no{font-size:13px}.gf-t--forte{font-weight:600}.gf-t--total{font-size:22px;font-weight:600;fill:${v('--tinta')}}.gf-t--raiz{font-size:13px;font-weight:600;fill:${v('--sobre-botao')}}.gf-grade,.gf-vida{stroke:${v('--tinta-3')};stroke-opacity:.28;stroke-width:1}.gf-vida{stroke-dasharray:4 4}.gf-zero{stroke:${v('--linha-campo')};stroke-width:1}.gf-linha{fill:none;stroke-width:2;stroke-linejoin:round}.gf-area{opacity:.14}.gf-ponto{stroke:${v('--sup')};stroke-width:2}.gf-no{fill:${v('--sup-2')};stroke:${v('--linha-campo')}}.gf-no--losango{fill:${v('--acento-suave')};stroke:${v('--acento')}}.gf-no--ponto{fill:${v('--tinta')}}.gf-no--raiz{fill:${v('--acento-botao')};stroke:none}.gf-nota{fill:${v('--alerta-suave')}}.gf-fio,.gf-ramo,.gf-seta{fill:none;stroke:${v('--tinta-3')};stroke-width:1.5}.gf-ramo{stroke-width:2}.gf-fio--forte{stroke-width:2.5}.gf-fio--ponto{stroke-dasharray:5 4}.gf-placa{fill:${v('--sup')}}`;
    c.prepend(s('style', {}, regras), s('rect', { x: 0, y: -alto, width: vb[2], height: vb[3] + alto, style: `fill:${v('--sup')}` })); if (titulo) c.append(s('text', { x: 12, y: -12, style: `font-family:sans-serif;font-size:15px;font-weight:600;fill:${v('--tinta')}` }, titulo));
    return new XMLSerializer().serializeToString(c).replace(/var\((--[\w-]+)\)/g, (_, n) => v(n));
  }
  const baixarSvg = (svg, t) => U.baixar(nomeArq(t) + '.svg', new Blob([solto(svg, t)], { type: 'image/svg+xml' }));
  async function png(svg, t) { const x = solto(svg, t), vb = svg.getAttribute('viewBox').split(' ').map(Number), k = Math.min(3, 4096 / Math.max(vb[2], vb[3])), i = new Image(); const url = URL.createObjectURL(new Blob([x], { type: 'image/svg+xml' })); try { i.src = url; await i.decode(); const c = el('canvas', { width: Math.round(vb[2] * k), height: Math.round((vb[3] + (t ? 34 : 0)) * k) }); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return await new Promise(ok => c.toBlob(ok, 'image/png')); } finally { URL.revokeObjectURL(url); } }
  const baixarPng = async (svg, t) => { try { U.baixar(nomeArq(t) + '.png', await png(svg, t)); } catch (e) { ui().aviso(T('Não consegui gerar a imagem. Baixe em SVG.'), { tipo: 'erro' }); } };
  const resumo = d => `${d.titulo ? d.titulo + '. ' : ''}${d.rotulos.slice(0, 12).map((r, i) => r + ': ' + d.valores[i].map((v, k) => (d.series[k] && d.series.length > 1 ? d.series[k] + ' ' : '') + comUnidade(v, d)).join(', ')).join('; ')}`;
  function montar(d) {
    const tela = el('div.gf-tela'), dica = el('div.gf-dica', { hidden: true, 'aria-hidden': 'true' }), caixa = el('section.blv.gf', { 'aria-label': d.titulo || T('Gráfico') }); let svg = null, tabela = false, escolhido = null, ultima = 0;
    const legenda = el('div.gf-legenda'), nomes = d.tipo === 'pizza' ? d.rotulos : d.series, total = d.tipo === 'pizza' ? d.valores.reduce((a, v) => a + (v[0] || 0), 0) || 1 : 0; if (nomes.filter(Boolean).length > 1) legenda.append(...nomes.map((n, i) => el('span.gf-chave', d.tipo === 'pizza' ? { onpointerenter: () => mostrar(i), onpointerleave: () => mostrar(null) } : {}, el('i', { style: { background: cor(i) } }), el('span', n), d.tipo === 'pizza' ? el('b', U.num((d.valores[i][0] || 0) / total * 100, 1) + '%') : null)));
    function mostrar(i) {
      if (i === escolhido || !svg) return; escolhido = i; svg._marcar(i); if (i === null || d.tipo === 'pizza') { dica.hidden = true; return; }
      dica.replaceChildren(el('strong', d.rotulos[i]), ...d.valores[i].map((v, k) => el('span', el('i', { style: { background: cor(k) } }), d.series[k] && d.series.length > 1 ? d.series[k] + ' ' : '', el('b', comUnidade(v, d)))));
      dica.hidden = false; const o = svg._onde(i), k = (svg.clientWidth || 1) / (+svg.getAttribute('viewBox').split(' ')[2] || 1), x = U.limitar(o.x * k, 60, Math.max(60, tela.clientWidth - 60)); dica.style.transform = `translate(calc(${Math.round(x)}px - 50%),calc(${Math.round(Math.max(o.y * k, 46))}px - 100% - 10px))`;
    }
    function pintar(primeira) {
      if (tabela) { tela.replaceChildren(ui().tabela({ rotulo: d.titulo || T('Tabela'), colunas: ['', ...d.series.map(x => x || T('Valor'))], linhas: d.rotulos.map((r, i) => [r, ...d.valores[i].map(v => comUnidade(v, d))]) })); return; }
      svg = desenhar(d, ultima = tela.clientWidth || 640); svg.setAttribute('aria-label', resumo(d)); svg.setAttribute('tabindex', '0'); if (primeira) svg.classList.add('gf-entra'); escolhido = null;
      const de = e => { const i = e.target.dataset?.i; mostrar(i === undefined ? null : +i); }; svg.addEventListener('pointermove', de); svg.addEventListener('pointerdown', de); svg.addEventListener('pointerleave', () => mostrar(null)); svg.addEventListener('blur', () => mostrar(null));
      svg.addEventListener('keydown', e => { const p = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!p) return; e.preventDefault(); const i = U.limitar((escolhido ?? (p > 0 ? -1 : d.rotulos.length)) + p, 0, d.rotulos.length - 1); mostrar(i); ui().anunciar(d.rotulos[i] + ': ' + d.valores[i].map(v => comUnidade(v, d)).join(', ')); }); tela.replaceChildren(svg, dica);
    }
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { const w = tela.clientWidth; if (w && !tabela && Math.abs(w - ultima) > 12) pintar(); }).observe(tela);
    const troca = ui().botaoIcone('planilha', T('Ver em tabela'), () => { tabela = !tabela; troca.setAttribute('aria-pressed', tabela); pintar(); CA.mov?.entrar?.(tela.firstChild, 'veu'); }, { tam: 'p' }), t = d.titulo || T('Gráfico');
    const mais = ui().botaoIcone('baixar', T('Baixar'), () => ui().menu(mais, [{ nome: T('Imagem PNG'), icone: 'imagem', fazer: () => { if (tabela) { tabela = false; pintar(); } baixarPng(svg, t); } }, { nome: T('Desenho SVG'), icone: 'arquivo-codigo', fazer: () => { if (tabela) { tabela = false; pintar(); } baixarSvg(svg, t); } }, { nome: T('Planilha do Excel'), icone: 'planilha', fazer: () => U.baixar(nomeArq(t) + '.xlsx', CA.entrega.xlsx([{ nome: t, linhas: [['', ...d.series], ...d.rotulos.map((r, i) => [r, ...d.valores[i]])] }])) }]), { tam: 'p' });
    const formas = ui().botaoIcone('grafico', T('Trocar o tipo de gráfico'), () => { const pode = [['barras', T('Barras')], ['deitadas', T('Barras deitadas')], ['linha', T('Linha')], ['area', T('Área')], d.series.length > 1 && ['empilhadas', T('Barras empilhadas')], d.series.length === 1 && d.rotulos.length <= CORES && d.valores.every(v => v[0] >= 0) && ['pizza', T('Rosca')]].filter(Boolean); ui().menu(formas, pode.map(([v, n]) => ({ nome: n, marcado: d.tipo === v, fazer: () => { const nova = montar({ ...d, tipo: v }); caixa.replaceWith(nova); CA.mov?.entrar?.(nova.querySelector('.gf-tela'), 'veu'); } }))); }, { tam: 'p' });
    caixa.append(el('header.blv-topo', el('strong.blv-titulo', t), formas, troca, CA.marcar?.botao(() => CA.marcar.noBloco(tela, 'no gráfico')), mais), legenda, tela); pintar(true); requestAnimationFrame(() => { if (tela.clientWidth && Math.abs(tela.clientWidth - ultima) > 12 && !tabela) pintar(true); }); return caixa;
  }
  function ampliar(svg, titulo) {
    const c = svg.cloneNode(true), folha = el('div.gf-folha', c), v = { x: 0, y: 0, k: 1 }; c.classList.remove('gf-entra'); let ant = null; const dedos = new Map();
    const por = (macio) => { c.style.transition = macio && !CA.amb.calmo ? 'transform var(--lento) var(--sai)' : 'none'; c.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.k})`; }, zoom = (f, x, y, m) => { const k = U.limitar(v.k * f, .4, 8), r = folha.getBoundingClientRect(), px = (x ?? r.left + r.width / 2) - r.left - r.width / 2, py = (y ?? r.top + r.height / 2) - r.top - r.height / 2; v.x = px - (px - v.x) * k / v.k; v.y = py - (py - v.y) * k / v.k; v.k = k; por(m); };
    folha.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0016), e.clientX, e.clientY); }, { passive: false }); folha.addEventListener('pointerdown', e => { folha.setPointerCapture?.(e.pointerId); dedos.set(e.pointerId, e); ant = null; }); folha.addEventListener('pointermove', e => { if (!dedos.has(e.pointerId)) return; const a = dedos.get(e.pointerId); dedos.set(e.pointerId, e); if (dedos.size === 1) { v.x += e.clientX - a.clientX; v.y += e.clientY - a.clientY; por(); return; } const [p, q] = [...dedos.values()], d = Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY); if (ant) zoom(d / ant, (p.clientX + q.clientX) / 2, (p.clientY + q.clientY) / 2); ant = d; }); const solta = e => { dedos.delete(e.pointerId); ant = null; }; folha.addEventListener('pointerup', solta); folha.addEventListener('pointercancel', solta); folha.addEventListener('dblclick', e => zoom(v.k > 1.4 ? 1 / v.k : 2, e.clientX, e.clientY, true));
    ui().dialogo({ titulo: titulo || T('Diagrama'), largura: 1100, classe: 'gf-dlg', corpo: [folha, el('div.gf-zoom', ui().botaoIcone('menos', T('Diminuir'), () => zoom(.75, null, null, true)), ui().botao({ texto: T('Ajustar à tela'), tam: 'p', tipo: 'quieto', fazer: () => { Object.assign(v, { x: 0, y: 0, k: 1 }); por(true); } }), ui().botaoIcone('mais', T('Aumentar'), () => zoom(1.33, null, null, true)))] });
  }
  function blocoDiagrama(codigo) {
    const p = /^\s*pie\b/i.test(codigo) && codigo.match(/"([^"]+)"\s*:\s*([\d.]+)/g); if (p) return montar({ tipo: 'pizza', titulo: semTema((/title\s+(.+)/i.exec(codigo) || [])[1] || ''), unidade: '', series: [''], rotulos: p.map(x => /"([^"]+)"/.exec(x)[1]), valores: p.map(x => [parseFloat(/([\d.]+)$/.exec(x)[1])]) });
    const svg = diagrama(codigo); if (!svg) return null; const t = svg._titulo || T('Diagrama'), W = +svg.dataset.w; svg.classList.add('gf-entra'); svg.setAttribute('aria-label', T('Diagrama: ') + [...svg.querySelectorAll('.gf-t--no,.gf-t--raiz')].map(n => n.textContent).join(', ').slice(0, 400)); svg.style.maxWidth = Math.round(W * 1.15) + 'px';
    if (W > 760) svg.style.minWidth = Math.min(W, 1400) * .72 + 'px';
    const mais = ui().botaoIcone('baixar', T('Baixar'), () => ui().menu(mais, [{ nome: T('Imagem PNG'), icone: 'imagem', fazer: () => baixarPng(svg, svg._titulo) }, { nome: T('Desenho SVG'), icone: 'arquivo-codigo', fazer: () => baixarSvg(svg, svg._titulo) }, { nome: T('Copiar o texto do diagrama'), icone: 'copiar', fazer: () => ui().copiar(codigo) }]), { tam: 'p' });
    return el('section.blv.gf', { 'aria-label': t }, el('header.blv-topo', el('strong.blv-titulo', t), CA.marcar?.botao((e, b) => CA.marcar.noBloco((b || e.currentTarget).closest('.gf').querySelector('.gf-tela'), 'no diagrama')), ui().botaoIcone('tela-cheia', T('Ampliar'), () => ampliar(svg, svg._titulo), { tam: 'p' }), mais), el('div.gf-tela.gf-tela--dia', { tabindex: W > 760 ? 0 : null }, svg));
  }
  const blocoGrafico = c => { const d = ler(c); return d && montar(d); };
  for (const n of ['grafico', 'gráfico', 'chart']) CA.blocosVivos.set(n, blocoGrafico); for (const n of ['diagrama', 'mermaid']) CA.blocosVivos.set(n, blocoDiagrama);
  function deTabela(linhas, titulo = '') { const d = ler(linhas.map(l => l.map(c => String(c).replace(/\|/g, '/')).join('|')).join('\n')); return d ? { ...d, titulo } : null; }
  const abrir = d => ui().dialogo({ titulo: d.titulo || T('Gráfico'), largura: 760, classe: 'gf-dlg', corpo: montar(d) });
  /* junto com os outros blocos: perto de 170 tokens */
  CA.ganchos.sistema.push(() => ['Números que se comparam e processos com etapas viram desenho aqui. Use quando ajudar a entender, no máximo dois por resposta:',
    '```grafico → linhas "tipo: barras|deitadas|empilhadas|linha|area|pizza", "titulo: ...", "unidade: R$" e depois a tabela com ponto e vírgula, primeira linha com os nomes ("Mês; Vendas; Custos"). Só números que a pessoa deu ou que você conferiu.',
    '```diagrama → sintaxe Mermaid simples: flowchart TD ou LR, sequenceDiagram, mindmap ou timeline, com textos curtos.'].join('\n'));
  CA.graficos = { _svg: baixarSvg, ler, montar, desenhar, diagrama, deTabela, abrir, png, blocoGrafico, blocoDiagrama };
})(window.CA);
