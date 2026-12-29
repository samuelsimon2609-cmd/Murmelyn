/* Murmelyn: o motor do Buildlyn. A IA descreve a peça num bloco ```peca (JSON) e o app constrói o sólido aqui mesmo:
   dá para girar, mudar as medidas e baixar o STL para imprimir. Unidade: milímetros. Z é a altura; z = 0 é a mesa.

     {"nome":"Porta-copo","cor":"#3f7a5a",
      "parametros":[{"id":"d","nome":"Diâmetro do copo","valor":80,"min":50,"max":120,"passo":1}],
      "partes":[{"forma":"cilindro","raio":"d/2+4","altura":12},
                {"op":"tirar","forma":"cilindro","raio":"d/2","altura":12,"pos":[0,0,3]}]}

   formas  caixa {tam:[x,y,z], canto}   cilindro {raio | raio1+raio2, altura}   esfera {raio}   anel {raio, tubo}
           extrusao {pontos:[[x,y]], altura, torcer, escala}   giro {pontos:[[raio,z]]}
           texto {texto, tamanho, altura, negrito}   engrenagem {dentes, modulo, altura, furo}   rosca {diametro, passo, altura}
           caixa e cilindro aceitam chanfro (quinas cortadas); caixa aceita arredondar (quinas redondas nos três sentidos)
   cada parte: op 'somar' (padrão) | 'tirar' | 'cruzar', pos [x,y,z] (centro da base), rot [x,y,z] em graus,
               repetir {vezes, passo:[x,y,z]} ou {vezes, volta:360}
   Toda medida aceita conta com os parâmetros ("d/2+4"). A conta é lida aqui, sem eval.

   CA.pecas.ler(texto) -> spec | null     valores(spec) -> {id: n}     conta(expr, valores) -> n
   parametro com tipo 'texto' guarda uma palavra: a forma texto usa como "{id}", e as contas usam id_l, a largura dela em alturas de letra.
   "pedacos": quantas partes soltas a peça deve ter (um pote com tampa tem 2).
   await construir(spec, valores) -> {pos: Float32Array, tam, min, volume (mm3), area (mm2), apoio, balanco, pedacos, fatia(z), soltar()}
   O desenho, as telas e a conversa com a IA ficam em js/funcoes/buildlyn.js. */
'use strict';
(function (CA) {
  const U = CA.util;
  const MAXP = 200, MAXR = 100, lim = (v, a, b) => Math.min(b, Math.max(a, v));
  class Aviso extends Error {}

  /* ---------- contas com parâmetros ---------- */
  const FN = { min: Math.min, max: Math.max, abs: Math.abs, raiz: Math.sqrt, sqrt: Math.sqrt, sin: g => Math.sin(g * Math.PI / 180), cos: g => Math.cos(g * Math.PI / 180), tan: g => Math.tan(g * Math.PI / 180), arred: Math.round, round: Math.round, floor: Math.floor, ceil: Math.ceil };
  function conta(e, v = {}) {
    if (typeof e === 'number') { if (Number.isFinite(e)) return e; throw new Aviso(T('Há uma medida que não é um número.')); }
    const s = String(e); if (s.length > 200) throw new Aviso(T('Há uma conta comprida demais na peça.'));
    const t = s.match(/\d+(?:\.\d+)?|\.\d+|[A-Za-z_À-ÿ][\wÀ-ÿ]*|\S/g) || []; let i = 0;
    const ruim = () => new Aviso(T`Não entendi a medida "${s}".`), pega = x => t[i] === x && ++i;
    const soma = () => { let a = vezes(); for (;;) if (pega('+')) a += vezes(); else if (pega('-')) a -= vezes(); else return a; };
    const vezes = () => { let a = um(); for (;;) if (pega('*')) a *= um(); else if (pega('/')) a /= um(); else return a; };
    const um = () => {
      if (pega('-')) return -um(); if (pega('+')) return um();
      if (pega('(')) { const a = soma(); if (!pega(')')) throw ruim(); return a; }
      const x = t[i++]; if (x === undefined) throw ruim(); if (/^[\d.]/.test(x)) return Number(x);
      if (Object.hasOwn(FN, x) && pega('(')) { const args = [soma()]; while (pega(',')) args.push(soma()); if (!pega(')')) throw ruim(); return FN[x](...args); }
      if (Object.hasOwn(v, x) && typeof v[x] === 'number') return v[x]; throw ruim();
    };
    const r = soma(); if (i < t.length || !Number.isFinite(r)) throw ruim(); return r;
  }

  function ler(texto) {
    let o; try { o = typeof texto === 'string' ? JSON.parse(texto) : texto; } catch (e) { return null; }
    if (!o || !Array.isArray(o.partes) || !o.partes.length || !o.partes.every(p => p && typeof p === 'object')) return null;
    const parametros = (Array.isArray(o.parametros) ? o.parametros : []).filter(p => p && typeof p.id === 'string' && (p.tipo === 'texto' || Number.isFinite(+p.valor))).slice(0, 16).map(p => {
      if (p.tipo === 'texto') return { id: p.id, tipo: 'texto', nome: String(p.nome || p.id).slice(0, 60), valor: String(p.valor ?? '').slice(0, 40) };
      const valor = +p.valor, min = Number.isFinite(+p.min) ? +p.min : Math.min(valor, valor * .5), max = Number.isFinite(+p.max) ? +p.max : Math.max(valor * 2, valor + 1);
      return { id: p.id, nome: String(p.nome || p.id).slice(0, 60), valor, min: Math.min(min, valor), max: Math.max(max, valor), passo: +p.passo > 0 ? +p.passo : 1 };
    });
    return { nome: String(o.nome || T('Peça')).slice(0, 80), cor: /^#[0-9a-f]{6}$/i.test(o.cor) ? o.cor : '#4d8a68', parametros, pedacos: lim(Math.round(+o.pedacos) || 1, 1, 50), partes: o.partes.slice(0, MAXP) };
  }
  /* quais partes da descrição encostam em cada ponto: um cubinho no lugar, cruzado com cada parte */
  async function partesEm(spec, v, pontos) {
    const w = await carregar(), lixo = [], guardar = x => (lixo.push(x), x), r = pontos.map(() => new Set()); v = comLargura(spec, v);
    try { const cubos = pontos.map(p => guardar(guardar(w.Manifold.cube([.9, .9, .9], true)).translate(p))); spec.partes.forEach((p, i) => { let s; try { s = posta(w, p, v, guardar); } catch (e) { return; } cubos.forEach((c, k) => { const q = guardar(c.intersect(s)); if (!q.isEmpty() && (p.op !== 'tirar' || q.volume() < .728)) r[k].add(i + 1); }); }); } finally { for (const x of lixo) try { x.delete(); } catch (e) { /* já liberado */ } }
    return r.map(x => [...x]);
  }
  const valores = s => Object.fromEntries(s.parametros.map(p => [p.id, p.valor]));

  /* ---------- o motor de sólidos (manifold): só é lido quando aparece a primeira peça ---------- */
  let motor = null;
  function carregar() {
    if (motor) return motor;
    motor = new Promise((ok, no) => {
      if (window.MANIFOLD) return ok(); const g = document.getElementById('lib-manifold'), s = document.createElement('script'), fim = () => window.MANIFOLD ? ok() : no(new Error('manifold'));
      if (g) { s.textContent = g.textContent + '\n;window.MANIFOLD=MANIFOLD;'; document.head.append(s); fim(); } else { s.src = 'js/lib/manifold.min.js'; s.onload = fim; s.onerror = no; document.head.append(s); }
    }).then(async () => { const t = atob(window.MANIFOLD.wasm), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); const w = await window.MANIFOLD.modulo({ wasmBinary: b }); w.setup(); return w; });
    motor.catch(() => { motor = null; }); return motor;
  }

  /* ---------- letra vira contorno: desenha grande, segue a borda com meio-tom e simplifica ---------- */
  const letras = new Map();
  function contornoTexto(t, negrito) {
    const id = (negrito ? 'b' : '') + t; if (letras.has(id)) return letras.get(id);
    const T0 = 128, c = document.createElement('canvas'), x = c.getContext?.('2d', { willReadFrequently: true }); if (!x) throw new Aviso(T('Este navegador não desenha texto em 3D.'));
    const fonte = `${negrito ? 800 : 600} ${T0}px "Hanken Grotesk",system-ui,sans-serif`; x.font = fonte; const L = Math.min(8000, Math.ceil(x.measureText(t).width) + 24), A = Math.ceil(T0 * 1.6); c.width = L; c.height = A;
    x.font = fonte; x.textBaseline = 'alphabetic'; x.fillText(t, 12, T0 * 1.15); const d = x.getImageData(0, 0, L, A).data, g = (i, j) => d[(j * L + i) * 4 + 3] / 255, liga = new Map();
    const q = (a, b) => (.5 - a) / (b - a), junta = (a, b) => liga.set(a.join(), { b, a });
    for (let j = 0; j < A - 1; j++) for (let i = 0; i < L - 1; i++) {
      const a = g(i, j), b = g(i + 1, j), e = g(i + 1, j + 1), f = g(i, j + 1), k = (a > .5 ? 8 : 0) | (b > .5 ? 4 : 0) | (e > .5 ? 2 : 0) | (f > .5 ? 1 : 0); if (!k || k === 15) continue;
      const C = () => [i + q(a, b), j], D = () => [i + 1, j + q(b, e)], B = () => [i + q(f, e), j + 1], E = () => [i, j + q(a, f)];
      for (const [u, v] of { 1: [[E, B]], 2: [[B, D]], 3: [[E, D]], 4: [[D, C]], 5: [[E, C], [D, B]], 6: [[B, C]], 7: [[E, C]], 8: [[C, E]], 9: [[C, B]], 10: [[C, D], [B, E]], 11: [[C, D]], 12: [[D, E]], 13: [[D, B]], 14: [[B, E]] }[k]) junta(u(), v());
    }
    const l = []; while (liga.size) { const [k0, p0] = liga.entries().next().value, poli = []; let k = k0, o = p0; while (o) { poli.push(o.a); liga.delete(k); k = o.b.join(); o = liga.get(k); } if (poli.length > 5) l.push(poli.map(([px, py]) => [(px - 12) / T0, (T0 * 1.15 - py) / T0])); }
    if (letras.size > 60) letras.clear(); letras.set(id, l); return l;
  }
  /* dente de verdade (evolvente, ângulo de pressão de 20 graus), para duas engrenagens rodarem juntas */
  function contornoEngrenagem(N, m) {
    const fi0 = Math.PI / 9, inv = f => Math.tan(f) - f, rp = N * m / 2, rb = rp * Math.cos(fi0), ra = rp + m, rf = Math.max(rp - 1.25 * m, rp * .3), meio = Math.PI / (2 * N) + inv(fi0) - .03 / N, lado = [], r0 = Math.max(rb, rf);
    if (rf < rb) lado.push([rf, meio]); for (let i = 0; i <= 8; i++) { const ro = r0 + (ra - r0) * i / 8; lado.push([ro, Math.max(.004, meio - inv(Math.acos(Math.min(1, rb / ro))))]); }
    const l = []; for (let k = 0; k < N; k++) { const c = 2 * Math.PI * k / N; for (const [ro, h] of lado) l.push([ro * Math.cos(c - h), ro * Math.sin(c - h)]); for (const [ro, h] of lado.slice().reverse()) l.push([ro * Math.cos(c + h), ro * Math.sin(c + h)]); } return l;
  }

  function forma(w, p, v, guardar) {
    const { Manifold: M, CrossSection: C } = w, n = (x, d) => x === undefined ? d : conta(x, v);
    const pos = (x, nome) => { const r = n(x, undefined); if (!(r > 0)) throw new Aviso(T`A medida "${nome}" precisa ser maior que zero.`); return Math.min(r, 2000); };
    const pontos = () => { if (!Array.isArray(p.pontos) || p.pontos.length < 3 || p.pontos.length > 500) throw new Aviso(T('Um contorno precisa de pelo menos três pontos.')); return p.pontos.map(q => [n(q?.[0], 0), n(q?.[1], 0)]); };
    const tipo = U.semAcento(String(p.forma || '')).toLowerCase();
    if (tipo === 'caixa') {
      const x = pos(p.tam?.[0], 'x'), y = pos(p.tam?.[1], 'y'), z = pos(p.tam?.[2], 'z'), c = Math.min(Math.max(n(p.canto, 0), 0), Math.min(x, y) / 2 - .01), ch = Math.min(Math.max(n(p.chanfro, 0), 0), Math.min(x, y, z) / 2 - .01), ar = Math.min(Math.max(n(p.arredondar, 0), 0), Math.min(x, y, z) / 2 - .01);
      if (ar > .05) { const b = guardar(M.sphere(ar, 48)), l = []; for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [ar, z - ar]) l.push(guardar(b.translate([i * (x / 2 - ar), j * (y / 2 - ar), k]))); return guardar(M.hull(l)); }
      if (ch > .05) { const base = (a, b, r) => r > .05 ? guardar(guardar(C.square([a - 2 * r, b - 2 * r], true)).offset(r, 'Round', 2, 64)) : guardar(C.square([a, b], true)); return guardar(M.hull([guardar(base(x - 2 * ch, y - 2 * ch, Math.max(0, c - ch)).extrude(z)), guardar(guardar(base(x, y, c).extrude(z - 2 * ch)).translate([0, 0, ch]))])); }
      if (c > .05) return guardar(guardar(guardar(C.square([x - 2 * c, y - 2 * c], true)).offset(c, 'Round', 2, 64)).extrude(z));
      return guardar(guardar(M.cube([x, y, z], true)).translate([0, 0, z / 2]));
    }
    if (tipo === 'cilindro' || tipo === 'cone') { const a = pos(p.raio1 ?? p.raio, 'raio'), b = Math.max(0, n(p.raio2, tipo === 'cone' ? 0 : a)), ch = Math.max(n(p.chanfro, 0), 0);
      if (ch > .05 && tipo === 'cilindro') { const h = pos(p.altura, 'altura'), q = Math.min(ch, h / 2 - .01, Math.min(a, b) - .01), ld = lim(Math.round(n(p.lados, 96)), 3, 128); if (q > .05) return guardar(M.hull([guardar(M.cylinder(h, a - q, Math.max(.01, b - q), ld)), guardar(guardar(M.cylinder(h - 2 * q, a, b, ld)).translate([0, 0, q]))])); }
      return guardar(M.cylinder(pos(p.altura, 'altura'), a, Math.min(b, 2000), lim(Math.round(n(p.lados, 96)), 3, 128))); }
    if (tipo === 'esfera') { const r = pos(p.raio, 'raio'); return guardar(guardar(M.sphere(r, 96)).translate([0, 0, r])); }
    if (tipo === 'anel') { const t = pos(p.tubo, 'tubo'), r = Math.max(pos(p.raio, 'raio'), t); return guardar(guardar(guardar(guardar(C.circle(t, 48)).translate([r, 0])).revolve(96)).translate([0, 0, t])); }
    if (tipo === 'extrusao') { const c = guardar(new C([pontos()], 'EvenOdd')), h = pos(p.altura, 'altura'), tor = n(p.torcer, 0), esc = Math.max(0, n(p.escala, 1)); return guardar(c.extrude(h, tor ? lim(Math.ceil(Math.abs(tor) / 2), 8, 120) : 0, tor, [esc, esc])); }
    if (tipo === 'giro') return guardar(guardar(new C([pontos()], 'EvenOdd')).revolve(96));
    if (tipo === 'texto') {
      const t = String(p.texto ?? '').replace(/\{([\w]+)\}/g, (x, id) => Object.hasOwn(v, id) ? String(v[id]) : x).trim().slice(0, 60) || ' ', l = contornoTexto(t, p.negrito !== false); if (!l.length) throw new Aviso(T('O texto da peça está vazio.'));
      const k = pos(p.tamanho ?? 10, 'tamanho') / .7, c = guardar(guardar(new C(l, 'EvenOdd')).simplify(.004)), bb = c.bounds(), s2 = guardar(guardar(c.translate([-(bb.min[0] + bb.max[0]) / 2, -.35])).scale([k, k])); return guardar(s2.extrude(pos(p.altura ?? 2, 'altura')));
    }
    if (tipo === 'engrenagem') { const N = lim(Math.round(n(p.dentes, 20)), 6, 200), c = guardar(new C([contornoEngrenagem(N, pos(p.modulo ?? 1.5, 'modulo'))], 'NonZero')), h = pos(p.altura, 'altura'), f = Math.max(0, n(p.furo, 0)), g = guardar(c.extrude(h)); return f ? guardar(g.subtract(guardar(guardar(M.cylinder(h + 2, f / 2, f / 2, 64)).translate([0, 0, -1])))) : g; }
    /* um círculo fora do centro que sobe girando desenha a rosca; a tampa usa a mesma forma, com folga, para tirar */
    if (tipo === 'rosca') { const D = pos(p.diametro, 'diametro') / 2, ps = pos(p.passo ?? 3, 'passo'), h = pos(p.altura, 'altura'), fundo = ps * .3, c = guardar(guardar(C.circle(D - fundo, 96)).translate([fundo, 0])); return guardar(c.extrude(h, lim(Math.ceil(h / ps * 36), 8, 900), 360 * h / ps)); }
    throw new Aviso(T`Não conheço a forma "${String(p.forma)}".`);
  }

  /* a forma no lugar: girada, posta e repetida */
  function posta(w, p, v, guardar, contar) {
    let s = forma(w, p, v, guardar);
    if (Array.isArray(p.rot)) s = guardar(s.rotate(p.rot.map(x => conta(x, v))));
    const em = Array.isArray(p.pos) ? [0, 1, 2].map(i => conta(p.pos[i] ?? 0, v)) : [0, 0, 0]; s = guardar(s.translate(em));
    const r = p.repetir, k = r ? lim(Math.round(conta(r.vezes ?? 1, v)), 1, MAXR) : 1; contar?.(k);
    if (k > 1) {
      const um = s, volta = r.volta !== undefined ? conta(r.volta, v) : null, passo = [0, 1, 2].map(i => conta(r.passo?.[i] ?? 0, v));
      const lista = Array.from({ length: k }, (_, i) => guardar(volta !== null ? um.rotate([0, 0, i * volta / (Math.abs(volta) >= 360 ? k : k - 1)]) : um.translate(passo.map(d => d * i))));
      s = guardar(w.Manifold.union(lista));
    }
    return s;
  }
  function comLargura(spec, v) {
    /* largura de cada palavra, em alturas de letra: a peça cresce com o nome ("t_l*g+24") */
    v = { ...v }; for (const p of spec.parametros) if (p.tipo === 'texto') { let a = 0, b = 0; try { const xs = contornoTexto(String(v[p.id] ?? '').trim().slice(0, 60) || ' ', true).flat().map(q => q[0]); if (xs.length) { a = xs.reduce((m, x) => Math.min(m, x)); b = xs.reduce((m, x) => Math.max(m, x)); } } catch (e) { b = .4 * String(v[p.id] || '').length; } v[p.id + '_l'] = Math.max(.3, (b - a) / .7); }
    return v;
  }

  async function construir(spec, v = valores(spec)) {
    const w = await carregar(), lixo = []; if (spec.partes.some(p => /^texto$/i.test(p.forma))) await document.fonts?.load?.('800 40px "Hanken Grotesk"').catch(() => {}); let fica = null;
    v = comLargura(spec, v);
    const guardar = x => (lixo.push(x), x);
    try {
      let total = null, copias = 0;
      for (const p of spec.partes) {
        const s = posta(w, p, v, guardar, k => { if ((copias += k) > 600) throw new Aviso(T('A peça tem repetições demais.')); });
        const op = p.op || 'somar';
        total = !total ? (op === 'somar' ? s : null) : guardar(op === 'tirar' ? total.subtract(s) : op === 'cruzar' ? total.intersect(s) : total.add(s));
        if (!total) throw new Aviso(T('A primeira parte da peça precisa somar, não tirar.'));
      }
      if (total.isEmpty()) throw new Aviso(T('Com essas medidas não sobra nada da peça.'));
      const m = total.getMesh(), np = m.numProp, vp = m.vertProperties, tv = m.triVerts, pos = new Float32Array(tv.length * 3);
      for (let i = 0; i < tv.length; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = vp[tv[i] * np + k];
      const bb = total.boundingBox(), partes = total.decompose(); partes.forEach(guardar);
      /* o que interessa para imprimir: quanto encosta na mesa e quanto fica no ar, virado para baixo a mais de 45 graus */
      let apoio = 0, balanco = 0; const z0 = bb.min[2]; for (let i = 0; i < pos.length; i += 9) { const ax = pos[i + 3] - pos[i], ay = pos[i + 4] - pos[i + 1], az = pos[i + 5] - pos[i + 2], bx = pos[i + 6] - pos[i], by = pos[i + 7] - pos[i + 1], bz = pos[i + 8] - pos[i + 2], nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, a = Math.hypot(nx, ny, nz); /* degrau de rosca e chanfro pequeno não cai: a camada de cima passa menos de 1,6 mm da de baixo */ const hh = Math.hypot(nx, ny), q = [0, 3, 6].map(k => (pos[i + k] * nx + pos[i + k + 1] * ny) / (hh || 1)); if (a && nz / a < -.72 && !(nz / a > -.97 && Math.max(...q) - Math.min(...q) < 1.6)) Math.max(pos[i + 2], pos[i + 5], pos[i + 8]) - z0 < .05 ? (apoio += a / 2) : (balanco += a / 2); }
      const solido = fica = total; let vivo = true;
      return { pos, tam: [0, 1, 2].map(i => bb.max[i] - bb.min[i]), min: [...bb.min], volume: total.volume(), area: total.surfaceArea(), apoio, balanco, pedacos: partes.length,
        fatia(z) { if (!vivo) return []; const c = solido.slice(z), l = c.toPolygons(); c.delete(); return l; }, soltar() { if (vivo) { vivo = false; try { solido.delete(); } catch (e) { /* já liberado */ } } } };
    } finally { for (const x of lixo) if (x !== fica) try { x.delete(); } catch (e) { /* já liberado */ } }
  }

  /* ---------- peças prontas, que funcionam sem IA ---------- */
  const P = (id, nome, valor, min, max, passo = 1) => ({ id, nome, valor, min, max, passo }), PT = (id, nome, valor) => ({ id, nome, tipo: 'texto', valor });
  const HEX = f => [['r', 0], ['r*0.5', 'r*0.866'], ['-r*0.5', 'r*0.866'], ['-r', 0], ['-r*0.5', '-r*0.866'], ['r*0.5', '-r*0.866']].map(q => q.map(x => typeof x === 'string' && f ? x.replace('r', '(r-2.4)') : x));
  let feitas = null;
  const prontas = () => feitas ||= [
    { id: 'chaveiro', grupo: 'pessoal', nome: T('Chaveiro com nome'), cor: '#3f8f6b', parametros: [PT('t', T('O que escrever'), 'Murmelyn'), P('g', T('Tamanho da letra (mm)'), 11, 7, 20), P('e', T('Espessura (mm)'), 3, 2, 6, .5)],
      partes: [{ forma: 'caixa', tam: ['t_l*g+26', 'g+10', 'e'], canto: '(g+10)/2', chanfro: .6 }, { op: 'tirar', forma: 'cilindro', raio: 2.5, altura: 'e+2', pos: ['-(t_l*g+26)/2+7', 0, -1] }, { forma: 'texto', texto: '{t}', tamanho: 'g', altura: 1.6, pos: [5, 0, 'e-0.3'] }] },
    { id: 'pote', grupo: 'casa', nome: T('Pote com tampa de rosca'), pedacos: 2, cor: '#4d8a68', parametros: [P('d', T('Diâmetro (mm)'), 50, 30, 100), P('h', T('Altura (mm)'), 45, 25, 120), P('f', T('Folga da rosca (mm)'), .4, .2, .8, .05)],
      partes: [{ forma: 'cilindro', raio: 'd/2+3', altura: 'h-12', chanfro: 1, pos: ['-d/2-6', 0, 0] }, { forma: 'rosca', diametro: 'd', passo: 3.5, altura: 11, pos: ['-d/2-6', 0, 'h-12.5'] }, { op: 'tirar', forma: 'cilindro', raio: 'd/2-3.5', altura: 'h', pos: ['-d/2-6', 0, 2.4] },
        { forma: 'cilindro', raio: 'd/2+3', altura: 14, lados: 24, chanfro: 1, pos: ['d/2+6', 0, 0] }, { op: 'tirar', forma: 'rosca', diametro: 'd+2*f', passo: 3.5, altura: 14, pos: ['d/2+6', 0, 2.4] }] },
    { id: 'celular', grupo: 'mesa', nome: T('Suporte de celular'), parametros: [P('l', T('Largura (mm)'), 70, 40, 120), P('e', T('Espessura do celular (mm)'), 12, 7, 20, .5), P('a', T('Inclinação (graus)'), 18, 5, 35)],
      partes: [{ forma: 'caixa', tam: ['l', 85, 8], canto: 5 }, { forma: 'caixa', tam: ['l', 7, 95], pos: [0, 8, 3], rot: ['-a', 0, 0] }, { forma: 'caixa', tam: ['l', 6, 20], pos: [0, '1.5-e', 3] }, { op: 'cruzar', forma: 'caixa', tam: ['l+2', 300, 200] }, { op: 'tirar', forma: 'caixa', tam: [16, 40, 40], pos: [0, '-16-e', 8] }] },
    { id: 'vaso', grupo: 'casa', nome: T('Vaso torcido'), cor: '#b9775a', parametros: [P('r', T('Raio (mm)'), 35, 20, 70), P('h', T('Altura (mm)'), 90, 40, 180), P('t', T('Torção (graus)'), 60, 0, 180, 5)],
      partes: [{ forma: 'extrusao', altura: 'h', torcer: 't', escala: 1.2, pontos: HEX() }, { op: 'tirar', forma: 'extrusao', altura: 'h', torcer: 't', escala: 1.2, pos: [0, 0, 3], pontos: HEX(true) }] },
    { id: 'engrenagem', grupo: 'mecanica', nome: T('Engrenagem'), cor: '#8a8f94', parametros: [P('n', T('Dentes'), 24, 8, 60), P('m', T('Módulo'), 2, 1, 5, .25), P('h', T('Altura (mm)'), 10, 4, 30), P('f', T('Furo do eixo (mm)'), 8, 0, 14, .5)],
      partes: [{ forma: 'engrenagem', dentes: 'n', modulo: 'm', altura: 'h', furo: 'f' }, { forma: 'cilindro', raio: 'f/2+3', altura: 'h+4' }, { op: 'tirar', forma: 'cilindro', raio: 'max(f/2,0.5)', altura: 'h+8', pos: [0, 0, -2] }] },
    { id: 'organizadora', grupo: 'mesa', nome: T('Caixa organizadora'), parametros: [P('l', T('Largura (mm)'), 120, 50, 220), P('f', T('Fundo (mm)'), 80, 40, 200), P('h', T('Altura (mm)'), 40, 15, 120), P('n', T('Divisões'), 3, 1, 8)],
      partes: [{ forma: 'caixa', tam: ['l', 'f', 'h'], canto: 6 }, { op: 'tirar', forma: 'caixa', tam: ['l-4', 'f-4', 'h'], canto: 4, pos: [0, 0, 2] }, { forma: 'caixa', tam: [2, 'f-3', 'h-3'], pos: ['-l/2+l/n', 0, 1], repetir: { vezes: 'max(1,n-1)', passo: ['l/n', 0, 0] } }] },
    { id: 'canetas', grupo: 'mesa', nome: T('Porta-canetas'), cor: '#5b7fa6', parametros: [P('d', T('Diâmetro (mm)'), 76, 50, 120), P('h', T('Altura (mm)'), 95, 50, 150), P('n', T('Recortes'), 14, 6, 24)],
      partes: [{ forma: 'cilindro', raio: 'd/2', altura: 'h', chanfro: 1 }, { op: 'tirar', forma: 'cilindro', raio: 'd/2-2.4', altura: 'h', pos: [0, 0, 3] }, { op: 'tirar', forma: 'caixa', tam: [8, 'd*3.1416/n*0.45', 'h-28'], canto: 1.5, pos: ['d/2-1', 0, 14], repetir: { vezes: 'n', volta: 360 } }] },
    { id: 'gancho', grupo: 'casa', nome: T('Gancho de parede'), cor: '#c08a4a', parametros: [P('l', T('Largura (mm)'), 24, 14, 60), P('h', T('Altura (mm)'), 70, 45, 120), P('p', T('Profundidade (mm)'), 34, 18, 60), P('f', T('Furo do parafuso (mm)'), 4.5, 3, 8, .5)],
      partes: [{ forma: 'caixa', tam: ['h', 6, 'l'], canto: 2.5 }, { forma: 'caixa', tam: [8, 'p+6', 'l'], canto: 3, pos: ['h/2-4', 'p/2', 0] }, { forma: 'caixa', tam: [22, 8, 'l'], canto: 3.5, pos: ['h/2-11', 'p+1', 0] }, { op: 'tirar', forma: 'cilindro', raio: 'f/2', altura: 40, rot: [90, 0, 0], pos: ['-h/2+9', 20, 'l/2'] }, { op: 'tirar', forma: 'cilindro', raio1: 'f/2', raio2: 'f', altura: 3.1, rot: [-90, 0, 0], pos: ['-h/2+9', 0, 'l/2'] }] },
    { id: 'placa', grupo: 'pessoal', nome: T('Placa de porta'), cor: '#97501f', parametros: [PT('t', T('O que escrever'), T('Bem-vindo')), P('l', T('Largura (mm)'), 150, 80, 220), P('a', T('Altura (mm)'), 50, 30, 100), P('g', T('Tamanho da letra (mm)'), 20, 8, 45)],
      partes: [{ forma: 'caixa', tam: ['l', 'a', 4], canto: 6, chanfro: .8 }, { op: 'tirar', forma: 'caixa', tam: ['l-6', 'a-6', 2], canto: 4, pos: [0, 0, 3] }, { forma: 'texto', texto: '{t}', tamanho: 'min(g,(l-34)/t_l)', altura: 2.4, pos: [0, 0, 2.6] }, { op: 'tirar', forma: 'cilindro', raio: 2.2, altura: 10, pos: ['-l/2+9', 0, -1], repetir: { vezes: 2, passo: ['l-18', 0, 0] } }] },
    { id: 'copo', grupo: 'mesa', nome: T('Porta-copo'), parametros: [P('d', T('Diâmetro do copo (mm)'), 80, 50, 120), P('h', T('Altura (mm)'), 14, 8, 60), P('p', T('Parede (mm)'), 4, 2, 10, .5)],
      partes: [{ forma: 'cilindro', raio: 'd/2+p', altura: 'h', chanfro: 1 }, { op: 'tirar', forma: 'cilindro', raio: 'd/2', altura: 'h', pos: [0, 0, 3] }, { op: 'tirar', forma: 'caixa', tam: ['d/3', 'd+2*p+4', 'h'], pos: [0, 0, 5] }] },
    { id: 'cabos', grupo: 'mesa', nome: T('Organizador de cabos'), cor: '#5b7fa6', parametros: [P('n', T('Cabos'), 5, 2, 10), P('d', T('Grossura do cabo (mm)'), 5, 3, 10, .5), P('l', T('Fundo (mm)'), 22, 14, 40)],
      partes: [{ forma: 'caixa', tam: ['n*(d+7)+5', 'l', 'd+7'], canto: 3, chanfro: 1 }, { op: 'tirar', forma: 'cilindro', raio: 'd/2+0.3', altura: 60, rot: [90, 0, 0], pos: ['-(n-1)*(d+7)/2', 30, 'd/2+3.5'], repetir: { vezes: 'n', passo: ['d+7', 0, 0] } }, { op: 'tirar', forma: 'caixa', tam: ['d*0.62', 80, 'd+7'], pos: ['-(n-1)*(d+7)/2', 0, 'd/2+3.5'], repetir: { vezes: 'n', passo: ['d+7', 0, 0] } }] },
    { id: 'espacador', grupo: 'mecanica', nome: T('Espaçador para parafuso'), cor: '#8a8f94', parametros: [P('f', T('Furo (mm)'), 5.3, 2, 20, .1), P('d', T('Diâmetro de fora (mm)'), 26, 24, 60), P('h', T('Altura (mm)'), 12, 2, 60, .5)],
      partes: [{ forma: 'cilindro', raio: 'd/2', altura: 'h', chanfro: .8 }, { op: 'tirar', forma: 'cilindro', raio: 'f/2', altura: 'h+2', pos: [0, 0, -1] }] }
  ].map(p => ({ ...ler(p), id: p.id, grupo: p.grupo }));

  CA.pecas = { ler, valores, conta, construir, partesEm, prontas, Aviso };
})(window.CA);
