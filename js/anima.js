/* Motor de animação próprio (window.Anima). Um relógio só para tudo o que se mexe na tela.
   Feito para este app, sem biblioteca de fora. Quem usa é js/movimento.js (CA.mov), js/gestos.js, a equipe e a tela de voz.

     Anima.to(alvo, { x, y, scale, opacity, duration, ease, delay, stagger, onUpdate, onComplete, onInterrupt, clearProps, overwrite })
     Anima.fromTo(alvo, de, para)     põe o começo na hora e vai até o fim
     Anima.set(alvo, vars)            muda sem animar. clearProps: 'transform,opacity' devolve o elemento ao CSS
     Anima.timeline({ defaults, onComplete })  .to  .fromTo  .addLabel  com posição: segundos, 'nome' ou 'nome+=.1'
     Anima.quickTo(alvo, prop, vars)  uma função para valores que mudam a toda hora
     Anima.killTweensOf(alvo)

   alvo: elemento, lista ou objeto comum com números. Tempo em segundos.
   ease: função de 0 a 1, ou 'none', 'power1' a 'power4' com .in, .out ou .inOut, e 'back.out(1.5)'. */
(function (w) {
  'use strict';
  const doc = w.document, MEDIDAS = { x: 0, y: 0, xPercent: 0, yPercent: 0, rotation: 0, scale: 1 };
  const REGRAS = new Set(['duration', 'ease', 'delay', 'stagger', 'overwrite', 'onUpdate', 'onComplete', 'onInterrupt', 'clearProps', 'immediateRender', 'defaults']);
  const SEM_PX = new Set(['opacity', 'zIndex', 'fontWeight', 'lineHeight', 'flexGrow', 'flexShrink', 'order']);
  const ehEl = o => !!(o && o.nodeType === 1 && o.style), lista = a => (a == null ? [] : ehEl(a) ? [a] : typeof a.length === 'number' && typeof a !== 'string' ? [...a].filter(Boolean) : [a]);

  /* ---------- curvas ---------- */
  const guardadas = new Map();
  function curva(e) {
    if (typeof e === 'function') return e; if (guardadas.has(e)) return guardadas.get(e);
    let f = t => 1 - (1 - t) ** 2, m;
    if (e === 'none' || e === 'linear') f = t => t;
    else if ((m = /^power(\d)(?:\.(in|out|inOut))?$/.exec(e || ''))) { const g = +m[1] + 1, j = m[2] || 'out'; f = j === 'in' ? t => t ** g : j === 'out' ? t => 1 - (1 - t) ** g : t => (t < .5 ? (2 * t) ** g / 2 : 1 - (2 * (1 - t)) ** g / 2); }
    else if ((m = /^back\.out(?:\(([\d.]+)\))?$/.exec(e || ''))) { const s = +(m[1] || 1.7); f = t => { const u = t - 1; return u * u * ((s + 1) * u + s) + 1; }; }
    guardadas.set(e, f); return f;
  }

  /* ---------- transform: guarda cada medida e escreve tudo de uma vez ---------- */
  const formas = new WeakMap();
  function lerForma(el) {
    const agora = el.style.transform || '', g = formas.get(el); if (g && g.escrito === agora) return g;
    const f = { ...MEDIDAS, escrito: agora }; let m, t = agora;
    if (!t || t === 'none') { try { t = w.getComputedStyle(el).transform || ''; } catch (e) { t = ''; } }
    if ((m = /matrix\(([^)]+)\)/.exec(t))) { const [a, b, , , x, y] = m[1].split(',').map(Number); f.x = x || 0; f.y = y || 0; f.scale = Math.hypot(a, b) || 1; f.rotation = Math.atan2(b, a) * 180 / Math.PI; }
    else {
      const n = r => { const k = r.exec(t); return k ? parseFloat(k[1]) || 0 : null; };
      if ((m = /translate(?:3d)?\((-?[\d.]+)px(?:, *(-?[\d.]+)px)?/.exec(t))) { f.x = +m[1]; f.y = +(m[2] || 0); }
      f.x = n(/translateX\((-?[\d.]+)px/) ?? f.x; f.y = n(/translateY\((-?[\d.]+)px/) ?? f.y; f.scale = n(/scale\((-?[\d.]+)/) ?? 1; f.rotation = n(/rotate\((-?[\d.]+)deg/) ?? 0;
    }
    formas.set(el, f); return f;
  }
  const r3 = v => Math.round(v * 1000) / 1000;
  function escreverForma(el, f) {
    const p = []; if (f.xPercent || f.yPercent) p.push(`translate(${r3(f.xPercent)}%, ${r3(f.yPercent)}%)`);
    if (f.x || f.y) p.push(`translate3d(${r3(f.x)}px, ${r3(f.y)}px, 0px)`); if (f.rotation) p.push(`rotate(${r3(f.rotation)}deg)`); if (f.scale !== 1) p.push(`scale(${r3(f.scale)})`);
    el.style.transform = p.length ? p.join(' ') : 'none'; f.escrito = el.style.transform;
  }

  /* ---------- ler, misturar e escrever um valor ---------- */
  const NUM = /-?\d*\.?\d+/g;
  function ler(o, k) {
    if (!ehEl(o)) return o[k]; if (k in MEDIDAS) return lerForma(o)[k];
    let v = o.style[k]; if (v === '' || v == null) { try { v = w.getComputedStyle(o)[k]; } catch (e) { v = ''; } }
    if (k === 'opacity') { const n = parseFloat(v); return Number.isFinite(n) ? n : 1; } return v || 'none';
  }
  function mistura(a, b) {
    if (typeof a === 'number' && typeof b === 'number') return p => a + (b - a) * p;
    const tb = String(b), nb = (tb.match(NUM) || []).map(Number), ta = String(a), na = (ta.match(NUM) || []).map(Number);
    if (!nb.length) return p => (p < 1 ? a : b);
    if (/^inset/.test(ta) && nb.length === 4 && na.length < 4) { const [t = 0, r = t, b2 = t, l = r] = na; na.splice(0, 4, t, r, b2, l); }      // o navegador encurta inset(0% 0% 0% 0%)
    const casa = na.length === nb.length ? na : nb.map(() => 0);
    return p => { if (p === 1) return b; let i = 0; return tb.replace(NUM, () => { const v = r3(casa[i] + (nb[i] - casa[i]) * p); i++; return String(v); }); };
  }
  function escrever(o, k, v, mudou) {
    if (!ehEl(o)) { o[k] = v; return; } if (k in MEDIDAS) { lerForma(o)[k] = v; mudou.add(o); return; }
    o.style[k] = typeof v === 'number' && !SEM_PX.has(k) ? v + 'px' : String(v);
  }
  function limpar(o, props) {
    if (!ehEl(o)) return; for (let k of String(props).split(',')) { k = k.trim(); if (!k) continue; if (k === 'transform' || k in MEDIDAS) { formas.delete(o); k = 'transform'; } if (k === 'all') { formas.delete(o); o.removeAttribute('style'); return; } o.style[k] = ''; }
    if (!o.getAttribute('style')) o.removeAttribute('style');
  }
  function por(o, vars) { const m = new Set(); for (const k in vars) if (!REGRAS.has(k)) escrever(o, k, vars[k], m); m.forEach(e => escreverForma(e, lerForma(e))); if (vars.clearProps) limpar(o, vars.clearProps); }

  /* ---------- relógio ---------- */
  const vivos = new Set(); let quadro = 0, antes = 0;
  const pedir = () => { if (!quadro && vivos.size) quadro = w.requestAnimationFrame(bater); };
  function bater(agora) {
    quadro = 0; let dt = (agora - antes) / 1000; antes = agora; if (!(dt >= 0)) dt = 0; if (dt > .5) dt = .033;    // voltou de uma pausa: segue de onde estava
    for (const v of [...vivos]) { if (!vivos.has(v)) continue; try { v._andar(v.novo ? 0 : dt); v.novo = false; } catch (e) { vivos.delete(v); w.setTimeout(() => { throw e; }); } }
    pedir();
  }
  function ligar(v) { if (!vivos.size && !quadro) antes = w.performance.now(); v.novo = !!quadro; vivos.add(v); pedir(); }

  /* ---------- um movimento ---------- */
  const doAlvo = new WeakMap();      // alvo -> movimentos em curso
  const lembrar = (o, t) => { let s = doAlvo.get(o); if (!s) doAlvo.set(o, s = new Set()); s.add(t); };
  class Passo {
    constructor(alvos, de, para, dono) {
      this.alvos = lista(alvos); this.vars = para; this.de = de; this.dono = dono || null; this.t = 0; this.fim = false; this.ease = curva(para.ease);
      this.dur = Math.max(0, para.duration ?? .5); this.atraso = para.delay || 0; this.passo = para.stagger || 0; this.props = Object.keys(para).filter(k => !REGRAS.has(k)); this.trilhos = new Map();
      this.total = this.atraso + this.dur + this.passo * Math.max(0, this.alvos.length - 1); this.alvos.forEach(o => lembrar(o, this));
      if (para.overwrite) this._assumir(para.overwrite === true);
      if (de) this.alvos.forEach(o => por(o, de));
    }
    /* quem chega assume as propriedades de quem já estava mexendo nelas */
    _assumir(tudo) { for (const o of this.alvos) for (const t of [...(doAlvo.get(o) || [])]) if (t !== this && t.dono !== (this.dono || 0) && !t.fim && (tudo || t.props.some(k => this.props.includes(k)))) t._soltar(o); }
    _soltar(o) { doAlvo.get(o)?.delete(this); this.alvos = this.alvos.filter(x => x !== o); if (!this.alvos.length) this.kill(); }
    _por(t) {
      const mudou = new Set();
      this.alvos.forEach((o, i) => {
        const p0 = t - this.atraso - i * this.passo; if (p0 < 0) return; const p = this.dur ? Math.min(1, p0 / this.dur) : 1; let tr = this.trilhos.get(o);
        if (!tr) this.trilhos.set(o, tr = this.props.map(k => [k, mistura(this.de && k in this.de ? this.de[k] : ler(o, k), this.vars[k])]));
        const e = p === 1 ? 1 : this.ease(p); for (const [k, f] of tr) escrever(o, k, f(e), mudou);
      });
      mudou.forEach(o => escreverForma(o, lerForma(o))); this.vars.onUpdate?.();
    }
    _ate(t) { if (this.fim) return; this.t = t; this._por(t); if (t >= this.total - 1e-6) this._acabar(); }
    _andar(dt) { this._ate(this.t + dt); }
    _largar() { this.fim = true; vivos.delete(this); this.alvos.forEach(o => doAlvo.get(o)?.delete(this)); }
    _acabar() { this._largar(); if (this.vars.clearProps) this.alvos.forEach(o => limpar(o, this.vars.clearProps)); this.vars.onComplete?.(); }
    kill() { if (this.fim) return this; this._largar(); this.vars.onInterrupt?.(); return this; }
    progress(p) { if (p === undefined) return this.total ? Math.min(1, this.t / this.total) : 1; this._ate(p * this.total); return this; }
  }

  /* ---------- sequência ---------- */
  class Sequencia {
    constructor(vars = {}) { this.vars = vars; this.filhos = []; this.nomes = {}; this.t = 0; this.total = 0; this.fim = false; ligar(this); }
    _quando(pos) { if (pos === undefined) return this.total; if (typeof pos === 'number') return pos; const m = /^([^+]+?)(?:\+=([\d.]+))?$/.exec(pos), n = m && this.nomes[m[1]]; return (n ?? this.total) + +(m && m[2] || 0); }
    _por(alvos, de, para, pos) { const ini = this._quando(pos), p = new Passo(alvos, de, { ...this.vars.defaults, ...para }, this); this.filhos.push({ ini, p }); this.total = Math.max(this.total, ini + p.total); return this; }
    to(a, para, pos) { return this._por(a, null, para, pos); }
    fromTo(a, de, para, pos) { return this._por(a, de, para, pos); }
    addLabel(nome, pos) { this.nomes[nome] = this._quando(pos); return this; }
    _ate(t) { if (this.fim) return; this.t = t; for (const { ini, p } of this.filhos) if (!p.fim && t >= ini) p._ate(t - ini); if (t >= this.total - 1e-6) { this.fim = true; vivos.delete(this); this.vars.onComplete?.(); } }
    _andar(dt) { this._ate(this.t + dt); }
    kill() { if (this.fim) return this; this.fim = true; vivos.delete(this); this.filhos.forEach(f => f.p.kill()); this.vars.onInterrupt?.(); return this; }
    progress(p) { if (p === undefined) return this.total ? Math.min(1, this.t / this.total) : 1; this._ate(p * this.total); return this; }
  }

  const solto = p => { ligar(p); return p; };
  w.Anima = {
    to: (a, para) => solto(new Passo(a, null, para)), fromTo: (a, de, para) => solto(new Passo(a, de, para)),
    set: (a, vars) => { lista(a).forEach(o => por(o, vars)); }, timeline: v => new Sequencia(v),
    quickTo(a, k, vars) { let t = null; return v => { t?.kill(); t = solto(new Passo(a, null, { ...vars, [k]: v })); return t; }; },
    killTweensOf(a) { lista(a).forEach(o => [...(doAlvo.get(o) || [])].forEach(t => t._soltar(o))); },
    get vivos() { return vivos.size; }
  };
})(window);
