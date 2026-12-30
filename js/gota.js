/* Murmelyn: a gota, símbolo vivo da marca. Uma gota que também é balão de fala.
   Uso:  const g = new CA.Gota(caixa, {tam: 28, estado: 'pensando'});
         g.estado('falando'); g.nivel(0.6); g.destruir();
         CA.Gota.caminho()  -> "d" do desenho parado, em viewBox 0 0 100 100 (para logo e ícone)
         CA.Gota.svg(tam)   -> <svg> parado, sem canvas nem quadro de animação
   Opções: tam (px, ou 0 para seguir a largura da caixa), estado, cor ('--acento' por padrão),
           vivo (false desliga o respiro ao passar o mouse), rotulo (texto para leitor de tela; sem ele fica decorativa).

   Como é desenhada: a forma é um campo de distância (três bolhas e uma cauda) e o contorno é tirado
   dele a cada quadro. Por isso os pescoços entre as gotas são lisos e qualquer estado vira outro sem corte. */
(function (CA) {
  'use strict';
  const ESTADOS = ['parada', 'pensando', 'ouvindo', 'falando', 'conectando', 'mudo', 'erro', 'cursor', 'camadas'];
  const TAU = Math.PI * 2;
  const CX = 57, CY = 43, R = 37;               // corpo parado, numa folha de 0 a 100
  /* cauda: um cone de pontas redondas, de dentro do corpo até a ponta. Um tiquinho fora do eixo, para não ficar dura */
  const CAUDA = [[41.4, 67.5, 22.2], [12.3, 92.2, 2.1]], EMENDA = 14;

  const lim = (v, a, b) => (v < a ? a : v > b ? b : v);
  const mix = (a, b, p) => a + (b - a) * p;
  const passo = (a, b, x) => { x = lim((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const vaiVem = x => .5 - .5 * Math.cos(Math.PI * lim(x, 0, 1));

  /* ---------- poses: cada estado devolve a mesma lista de medidas, então dá para misturar ---------- */
  const CAMPOS = ['x1', 'y1', 'r1', 'x2', 'y2', 'r2', 'x3', 'y3', 'r3', 'liga', 'cauda', 'sx', 'sy', 'ox', 'oy', 'cheio', 'bocaL', 'bocaA', 'onda', 'anelD', 'anelF', 'dentroR', 'dentroX', 'dentroY', 'neutra', 'perigo'];
  const base = () => ({ x1: CX, y1: CY, r1: R, x2: CX, y2: CY, r2: R, x3: CX, y3: CY, r3: R, liga: 0, cauda: 1, sx: 1, sy: 1, ox: 0, oy: 0, cheio: 1, bocaL: 0, bocaA: 0, onda: 0, anelD: 0, anelF: 0, dentroR: 0, dentroX: 50, dentroY: 46, neutra: 0, perigo: 0 });

  const POSES = {
    parada(t, n, hover) {
      const p = base(), s = hover * Math.sin(t * 2.6);
      p.sx = 1 + .012 * s; p.sy = 1 - .016 * s + .012 * hover; p.cauda = 1 + .05 * s; return p;
    },
    /* parte em três gotinhas lado a lado, e uma onda calma passa por elas */
    pensando(t) {
      const p = base(), D = 1.9;
      for (let i = 0; i < 3; i++) {
        const u = (((t - .25 - i * .15) / D) % 1 + 1) % 1, sobe = t < .25 + i * .15 ? 0 : u < .55 ? Math.pow(Math.sin(Math.PI * u / .55), 2) : 0;
        p['x' + (i + 1)] = 20 + i * 30; p['y' + (i + 1)] = 54 - 10.5 * sobe; p['r' + (i + 1)] = 10.6 + 1.1 * sobe;
      }
      p.cauda = 0; p.liga = 16 * (1 - passo(0, .35, t)); return p;
    },
    /* o corpo recolhe e a voz de quem fala chega como um contorno em volta, igual onda na água */
    ouvindo(t, n) {
      const p = base(), r = 26 + 1.2 * n + .4 * Math.sin(t * 1.9);
      p.x1 = p.x2 = p.x3 = 54; p.y1 = p.y2 = p.y3 = 44.5; p.r1 = p.r2 = p.r3 = r; p.onda = .5 + 1.5 * n;
      p.anelD = 5.4 + 3.6 * n; p.anelF = 3 + 3.4 * n; return p;
    },
    /* abre por dentro: uma fresta que vira boca redonda conforme o som */
    falando(t, n) {
      const p = base();
      p.sy = .98 + .07 * n; p.sx = 1.01 - .03 * n; p.cauda = 1 + .08 * n;
      p.bocaL = 17 - 2.5 * n; p.bocaA = 3 + 11.5 * n; return p;
    },
    /* balão vazio com uma gotinha procurando lugar; quando conecta, ele se enche */
    conectando(t) {
      const p = base(), a = t * 3.1, d = 14.5 + 1.5 * Math.sin(t * 2.3);
      p.cheio = 0; p.dentroR = 9.5; p.dentroX = CX + Math.cos(a) * d; p.dentroY = CY + Math.sin(a) * d; return p;
    },
    mudo() { const p = base(); p.cheio = 0; p.neutra = 1; return p; },
    /* Codlyn: a gota estica e vira o cursor de quem escreve código, piscando devagar e parando depois de um tempo */
    cursor(t) {
      const p = base(), pisca = t > 1 && t < 14 ? .5 + .5 * Math.cos((t - 1) * 3.4) : 1; p.x1 = p.x2 = p.x3 = 50; p.y1 = 20; p.y2 = 50; p.y3 = 80; p.r1 = p.r2 = p.r3 = 9.5 + 1.5 * pisca; p.liga = 26; p.cauda = 0; p.sy = .94 + .06 * pisca; return p;
    },
    /* Buildlyn: três camadas, uma em cima da outra, como a impressora faz */
    camadas(t) {
      const p = base(); p.cauda = 0; p.sx = 1.85; p.sy = .92; p.liga = 5; for (let i = 0; i < 3; i++) { const cai = Math.max(0, 1 - Math.max(0, t - i * .16) / .34); p['x' + (i + 1)] = 50; p['y' + (i + 1)] = 80 - i * 29 - 13 * cai * cai; p['r' + (i + 1)] = 13.4 * (1 - .5 * cai); } return p;
    },
    /* murcha um pouco e assenta; o tremor é curto e só na chegada */
    erro(t) {
      const p = base(); p.sx = 1.05; p.sy = .87; p.oy = 6; p.cauda = .96; p.perigo = 1;
      p.ox = 4.5 * Math.sin(t * 38) * Math.exp(-t * 7.5); return p;
    }
  };

  /* ---------- campo de distância ---------- */
  const juntar = (a, b, k) => { if (k < .01) return a < b ? a : b; const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
  /* cone de pontas redondas entre dois círculos (fórmula de Inigo Quilez) */
  function cone(px, py, ax, ay, bx, by, r1, r2) {
    const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy;
    if (l2 < .01) return Math.sqrt((px - ax) ** 2 + (py - ay) ** 2) - Math.max(r1, r2);
    const rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2, qx = px - ax, qy = py - ay;
    const y = qx * vx + qy * vy, z = y - l2, cx = qx * l2 - vx * y, cy = qy * l2 - vy * y;
    const x2 = cx * cx + cy * cy, y2 = y * y * l2, z2 = z * z * l2, k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
  }
  function campo(p, tempo) {
    const [A, T] = CAUDA, c = Math.max(p.cauda, 0), f = lim(p.r1 / R, 0, 1.2);
    /* a cauda acompanha o corpo quando ele cresce, encolhe ou anda */
    const rel = (P, q) => [p.x1 + (P[0] - CX) * f * q, p.y1 + (P[1] - CY) * f * q];
    const a = rel(A, 1), z = rel(T, mix(.3, 1, c)), rA = Math.min(A[2] * f, p.r1 * .7), rT = T[2] * mix(1.6, 1, Math.min(c, 1)) * mix(.7, 1, Math.min(f, 1)), emenda = EMENDA * Math.min(c * 2, 1) * f;
    const temCauda = c > .02, onda = p.onda;
    const menor = Math.min(p.sx, p.sy), igual = p.liga < .01 && p.r1 === p.r2 && p.r2 === p.r3 && p.x1 === p.x2 && p.x2 === p.x3 && p.y1 === p.y2 && p.y2 === p.y3;
    return (x, y) => {
      x = (x - 50 - p.ox) / p.sx + 50; y = (y - 50 - p.oy) / p.sy + 50;
      const X1 = x - p.x1, Y1 = y - p.y1; let d = Math.sqrt(X1 * X1 + Y1 * Y1) - p.r1;
      if (!igual) {
        const X2 = x - p.x2, Y2 = y - p.y2, X3 = x - p.x3, Y3 = y - p.y3;
        d = juntar(juntar(d, Math.sqrt(X2 * X2 + Y2 * Y2) - p.r2, p.liga), Math.sqrt(X3 * X3 + Y3 * Y3) - p.r3, p.liga);
      }
      if (onda > .01 && d > -9 && d < 20) {
        const g = Math.atan2(Y1, X1), firme = 1 - passo(.45, .95, Math.cos(g - 2.32));   // a ponta não ondula
        d -= onda * firme * (.6 * Math.sin(3 * g - 2.6 * tempo) + .55 * Math.sin(2 * g + 1.7 * tempo + 1)) * passo(-9, -4, d);
      }
      if (temCauda) d = juntar(d, cone(x, y, a[0], a[1], z[0], z[1], rA, rT), emenda);
      return menor * d;
    };
  }

  /* ---------- contorno (quadrados marchantes) ---------- */
  const DE = -6, ATE = 106;
  const grades = new Map();
  function grade(n) { let g = grades.get(n); if (!g) { g = { v: new Float32Array(n * n), prox: new Int32Array(n * n * 2), px: new Float32Array(n * n * 2), py: new Float32Array(n * n * 2) }; grades.set(n, g); } return g; }
  /* arestas de cada caso, sempre com o lado de dentro à esquerda; 0 cima, 1 direita, 2 baixo, 3 esquerda */
  const CASOS = [[], [3, 0], [0, 1], [3, 1], [1, 2], [3, 0, 1, 2], [0, 2], [3, 2], [2, 3], [2, 0], [0, 1, 2, 3], [2, 1], [1, 3], [1, 0], [0, 3], []];
  function amostrar(f, n) { const g = grade(n), h = (ATE - DE) / (n - 1); for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) g.v[k] = f(DE + i * h, DE + j * h); return g; }
  function lacos(g, n, nivel) {
    const { v, prox, px, py } = g, h = (ATE - DE) / (n - 1), usadas = []; prox.fill(-1);
    const aresta = (i, j, lado) => {
      const hor = lado === 0 || lado === 2, a = lado === 2 ? (j + 1) * n + i : lado === 1 ? j * n + i + 1 : j * n + i, b = hor ? a + 1 : a + n, id = a * 2 + (hor ? 0 : 1);
      const q = lim((nivel - v[a]) / (v[b] - v[a] || 1e-6), 0, 1), ai = a % n, aj = (a / n) | 0;
      px[id] = DE + (ai + (hor ? q : 0)) * h; py[id] = DE + (aj + (hor ? 0 : q)) * h; return id;
    };
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const k = j * n + i, c = (v[k] < nivel ? 1 : 0) | (v[k + 1] < nivel ? 2 : 0) | (v[k + n + 1] < nivel ? 4 : 0) | (v[k + n] < nivel ? 8 : 0);
      const s = CASOS[c]; for (let q = 0; q < s.length; q += 2) { const a = aresta(i, j, s[q]); prox[a] = aresta(i, j, s[q + 1]); usadas.push(a); }
    }
    const saida = [];
    for (const ini of usadas) {
      if (prox[ini] < 0) continue;
      const l = []; let a = ini, guarda = usadas.length + 2;
      while (a >= 0 && prox[a] >= 0 && guarda-- > 0) { l.push(px[a], py[a]); const b = prox[a]; prox[a] = -1; a = b; }
      if (l.length > 6) saida.push(l);
    }
    return saida;
  }
  function tracar(ctx, l) {
    const m = l.length; ctx.moveTo((l[m - 2] + l[0]) / 2, (l[m - 1] + l[1]) / 2);
    for (let i = 0; i < m; i += 2) { const j = (i + 2) % m; ctx.quadraticCurveTo(l[i], l[i + 1], (l[i] + l[j]) / 2, (l[i + 1] + l[j + 1]) / 2); }
    ctx.closePath();
  }
  /* desenha uma pose; ctx já limpo. lado = tamanho em pixels reais */
  function pintar(ctx, lado, p, tempo, cor, fio) {
    const n = lado < 90 ? 40 : lado < 300 ? 68 : 96, g = amostrar(campo(p, tempo), n), e = lado / 100;
    ctx.save(); ctx.scale(e, e); ctx.fillStyle = cor; ctx.beginPath();
    lacos(g, n, 0).forEach(l => tracar(ctx, l));
    if (p.cheio < .985) lacos(g, n, -mix(fio, R + 4, Math.pow(p.cheio, 1.6))).forEach(l => tracar(ctx, l));
    if (p.anelF > .3) {
      /* em tamanho pequeno a onda precisa de pelo menos um pixel de linha e um de vão */
      const min = fio * .62 * lim(p.anelF / 2.4, 0, 1), F = Math.max(p.anelF, min), D = Math.max(p.anelD, min);
      lacos(g, n, D).forEach(l => tracar(ctx, l)); lacos(g, n, D + F).forEach(l => tracar(ctx, l));
    }
    ctx.fill('evenodd');
    ctx.translate(50 + p.ox, 50 + p.oy); ctx.scale(p.sx, p.sy); ctx.translate(-50, -50);
    if (p.bocaA > .3) {
      /* boca: fresta de pontas redondas, recortada do corpo; some sozinha quando o corpo está vazio */
      const h = p.bocaA, l = Math.max(p.bocaL - h, 0), q = Math.PI / 2;
      ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.arc(p.x1 - l, p.y1, h, q, -q); ctx.arc(p.x1 + l, p.y1, h, -q, q); ctx.closePath(); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    }
    if (p.dentroR > .3) { ctx.beginPath(); ctx.arc(p.dentroX, p.dentroY, p.dentroR, 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  /* ---------- cores ---------- */
  let sonda;
  function rgb(v) {
    v = String(v || '').trim(); let m;
    if (!/^(#|rgb)/i.test(v) && v) { try { sonda = sonda || document.createElement('canvas').getContext('2d'); sonda.fillStyle = v; v = String(sonda.fillStyle); } catch (e) { /* segue com a reserva */ } }
    if ((m = /^#([\da-f]{3,8})$/i.exec(v))) { let h = m[1]; if (h.length < 6) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); }
    if ((m = /rgba?\(([^)]+)\)/i.exec(v))) return m[1].split(/[\s,/]+/).slice(0, 3).map(Number);
    return [180, 83, 47];
  }
  const misturarCor = (a, b, p) => a.map((x, i) => x + (b[i] - x) * p);

  /* ---------- relógio único para todas as gotas ---------- */
  const ativas = new Set(), todas = new Set(); let quadro = 0, antes = 0;
  function rodar(agora) {
    quadro = 0; const dt = Math.min((agora - antes) / 1000 || .016, .05); antes = agora;
    for (const g of [...ativas]) if (!g._quadro(dt)) ativas.delete(g);
    if (ativas.size && !document.hidden) quadro = requestAnimationFrame(rodar);
  }
  function acordar(g) { ativas.add(g); if (!quadro && !document.hidden) { antes = performance.now(); quadro = requestAnimationFrame(rodar); } }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(quadro); quadro = 0; } else if (ativas.size) { antes = performance.now(); if (!quadro) quadro = requestAnimationFrame(rodar); } });
  CA.bus.on('tema', () => { for (const r of [...todas]) { const g = r.deref(); g ? g._cores() : todas.delete(r); } });
  const semRef = typeof WeakRef === 'undefined';

  class Gota {
    constructor(caixa, { tam = 28, estado = 'parada', cor = '--acento', vivo = true, rotulo = '' } = {}) {
      this.caixa = caixa; this.corNome = cor; this.n = 0; this.alvoN = 0; this.hover = 0; this.alvoHover = 0;
      this.t = 0; this.nome = ''; this.visivel = true; this.morta = false;
      /* pesos com dupla suavização: a passagem começa e termina macia e pode mudar de ideia no meio */
      this.peso = {}; this.meio = {}; this.idade = {}; ESTADOS.forEach(s => { this.peso[s] = this.meio[s] = this.idade[s] = 0; });
      const c = this.tela = document.createElement('canvas'); c.className = 'gota';
      if (rotulo) { c.setAttribute('role', 'img'); c.setAttribute('aria-label', rotulo); } else c.setAttribute('aria-hidden', 'true');
      this.ctx = c.getContext('2d'); caixa.append(c);
      this.segue = !tam; this._medir(tam || caixa.clientWidth || 120);
      if (vivo) {
        this._entra = () => { this.alvoHover = 1; if (!CA.amb.calmo) acordar(this); }; this._sai = () => { this.alvoHover = 0; };
        caixa.addEventListener('pointerenter', this._entra); caixa.addEventListener('pointerleave', this._sai);
      }
      if (this.segue && window.ResizeObserver) { this.ro = new ResizeObserver(() => { const l = caixa.clientWidth; if (l && Math.abs(l - this.tam) > .5) { this._medir(l); this._pintar(); } }); this.ro.observe(caixa); }
      if (window.IntersectionObserver) { this.io = new IntersectionObserver(es => { this.visivel = es[es.length - 1].isIntersecting; if (this.visivel) acordar(this); }, { rootMargin: '40px' }); this.io.observe(c); }
      this.ref = semRef ? { deref: () => this } : new WeakRef(this); todas.add(this.ref);
      this._cores(); this.estado(ESTADOS.includes(estado) ? estado : 'parada', true);
    }
    /* troca o estado; sem argumento, devolve o atual */
    estado(nome, seco) {
      if (nome === undefined) return this.nome;
      if (this.morta || !ESTADOS.includes(nome) || nome === this.nome) return this;
      this.nome = nome; this.tela.dataset.estado = nome;
      if (this.peso[nome] < .05) this.idade[nome] = 0;     // voltou logo depois: continua de onde estava
      if (nome !== 'ouvindo' && nome !== 'falando') this.alvoN = 0;
      if (seco || CA.amb.calmo) { ESTADOS.forEach(s => { this.peso[s] = this.meio[s] = s === nome ? 1 : 0; }); this._pintar(); }
      if (!CA.amb.calmo) acordar(this);
      return this;
    }
    nivel(v) {
      if (v === undefined) return this.n;
      this.alvoN = lim(+v || 0, 0, 1); if (this.morta) return this;
      if (CA.amb.calmo) { if (Math.abs(this.alvoN - this.n) > .06) { this.n = this.alvoN; this._pintar(); } } else acordar(this);
      return this;
    }
    destruir() {
      if (this.morta) return; this.morta = true; ativas.delete(this); todas.delete(this.ref);
      this.io && this.io.disconnect(); this.ro && this.ro.disconnect();
      if (this._entra) { this.caixa.removeEventListener('pointerenter', this._entra); this.caixa.removeEventListener('pointerleave', this._sai); }
      this.tela.remove(); this.tela.width = this.tela.height = 0;
    }
    _medir(tam) {
      this.tam = tam; const dpr = Math.min(window.devicePixelRatio || 1, 2), l = Math.max(1, Math.round(tam * dpr));
      this.lado = l; this.tela.width = this.tela.height = l; this.tela.style.width = this.tela.style.height = tam + 'px';
      this.fio = Math.max(6.5, 160 / tam);                // contorno nunca mais fino que 1,6 px
    }
    _cores() {
      const cs = getComputedStyle(this.tela), v = n => cs.getPropertyValue(n) || getComputedStyle(document.documentElement).getPropertyValue(n);
      this.cor = { a: rgb(this.corNome.startsWith('--') ? v(this.corNome) : this.corNome), n: rgb(v('--tinta-3')), p: rgb(v('--perigo')) }; this._pintar();
    }
    _pose() {
      const p = {}; let soma = 0; CAMPOS.forEach(c => (p[c] = 0));
      const calmo = CA.amb.calmo;
      for (const s of ESTADOS) {
        const w = this.peso[s]; if (w < .002) continue; soma += w;
        const q = POSES[s](calmo ? PARADO[s] : this.idade[s], this.n, calmo ? 0 : this.hover);
        for (const c of CAMPOS) p[c] += q[c] * w;
      }
      if (!soma) return base();
      for (const c of CAMPOS) p[c] /= soma; if (calmo) p.onda = 0; return p;
    }
    _pintar() {
      if (this.morta || !this.ctx) return; const p = this._pose(), c = this.cor || { a: [180, 83, 47], n: [120, 115, 103], p: [179, 52, 43] };
      const cor = misturarCor(misturarCor(c.a, c.n, p.neutra), c.p, p.perigo).map(Math.round);
      this.ctx.clearRect(0, 0, this.lado, this.lado); pintar(this.ctx, this.lado, p, this.t, 'rgb(' + cor.join(',') + ')', this.fio);
    }
    /* devolve false quando não há mais o que mexer, e aí o relógio larga esta gota */
    _quadro(dt) {
      if (this.morta) return false;
      if (!this.tela.isConnected || !this.visivel) return false;     // o observador acorda de novo quando ela aparecer
      const f = 1 - Math.exp(-dt / .075), fn = 1 - Math.exp(-dt / (this.alvoN > this.n ? .045 : .15)); let mexe = false;
      this.t += dt; this.n += (this.alvoN - this.n) * fn; this.hover += (this.alvoHover - this.hover) * (1 - Math.exp(-dt / .25));
      for (const s of ESTADOS) {
        const alvo = s === this.nome ? 1 : 0; this.meio[s] += (alvo - this.meio[s]) * f; this.peso[s] += (this.meio[s] - this.peso[s]) * f;
        if (Math.abs(alvo - this.peso[s]) < .002 && Math.abs(alvo - this.meio[s]) < .002) this.peso[s] = this.meio[s] = alvo; else mexe = true;
        if (this.peso[s] > 0) this.idade[s] += dt;
      }
      const seguido = ['pensando', 'falando', 'ouvindo', 'conectando'].includes(this.nome) && this.lado < 130; this.vez = (this.vez || 0) + 1;
      if (!seguido || !(this.vez % (CA.leveza?.leve ? 4 : 2))) this._pintar();
      if (['pensando', 'ouvindo', 'falando', 'conectando'].includes(this.nome)) return true;
      if (this.nome === 'erro' && this.idade.erro < 1) return true;
      if (this.nome === 'parada' && (this.alvoHover || this.hover > .01)) return true;
      this.hover = 0; return mexe;
    }
  }
  /* instante que melhor representa cada estado quando não há movimento */
  const PARADO = { parada: 0, pensando: 1.1, ouvindo: 0, falando: 0, conectando: .6, mudo: 0, erro: 9, cursor: 0, camadas: 3 };

  /* o mesmo contorno do estado parado, ajustado em curvas; o teste confere que os dois batem */
  const CAMINHO = 'M20.3 38.5C22.3 21.6 35.6 8.3 52.5 6.3C69.4 4.2 85.5 13.9 91.5 29.7C97.6 45.6 92.1 63.6 78.2 73.3C54.5 89.9 38 92 7 94C18 82 16.6 68.3 20.3 38.5Z';
  Gota.caminho = () => CAMINHO;
  Gota.svg = (tam = 28, classe = '') => {
    const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
    s.setAttribute('viewBox', '0 0 100 100'); s.setAttribute('width', tam); s.setAttribute('height', tam); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'gota-svg' + (classe ? ' ' + classe : ''));
    p.setAttribute('d', CAMINHO); p.setAttribute('fill', 'currentColor'); s.append(p); return s;
  };
  Gota.estados = ESTADOS.slice();
  Gota._nucleo = { POSES, PARADO, base, campo, amostrar, lacos, pintar };   // para os testes desenharem quadros fora do navegador
  CA.Gota = Gota;
})(window.CA);
