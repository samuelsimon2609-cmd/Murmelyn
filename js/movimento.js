/* Murmelyn: movimento (CA.mov). Um jeito só de se mexer: chega macio, sai rápido, nunca segura a pessoa.
   Só transform, opacity, filter e clip-path. Com html.calmo tudo vira passagem curta de opacidade ou nada.
   Sem o motor (js/anima.js), cada função põe o estado final na hora e o app segue funcionando.

   Básico
     entrar(el, tipo, {origem, atraso})   tipos em CA.mov.tipos; tipo desconhecido usa 'suave'. origem {x,y} em px da tela
     sair(el, tipo) -> Promise            quem chama tira ou esconde o elemento depois. Se entrar() interromper, a promessa
                                          não termina, porque o elemento voltou a ser usado
     lista(els)                           entrada em sequência, com atraso total limitado
     trocar(antigo, novo) -> novo         põe novo no lugar de antigo, com passagem
     flip(fn, els) -> Promise             fn muda o DOM e os elementos deslizam para o lugar novo
     porItem(el, inserir) / tirarItem(el, remover) -> Promise     item de lista que abre ou fecha espaço
     numero(el, de, ate, {formato, ms})   voar(de, para) -> Promise
     painel(el, abrir, fn, {lado, seguem}) lateral e palco: fn muda o layout de uma vez, o resto desliza

   Momentos
     envio(bolha, {campo, texto})         o texto sobe do campo e assenta como mensagem (automático ao enviar)
     chegada(el)                          a resposta aparece
     fluir(alvo) -> parar()               o texto que chega entra como tinta secando (automático na resposta)
     copiar(botao)                        vira um certo e volta sozinho
     trocarIcone(botao, icone, {volta})   trocar um ícone por outro, com passagem
     votar(botao, ligado)  favoritar(botao, ligado)
     conversa(caixa)                      troca de conversa: só anima o que está à vista
     acordar(botao, sim)                  o botão de enviar desperta quando há texto
     digitar(botao)                       cada tecla empurra de leve o ícone de enviar
     tecla(el)  erro(el)  soltarArquivo(zona, sim)  pousar(el, {x,y})  tema(fn, {x,y})
   O aperto dos botões é automático. data-sem-aperto num elemento desliga nele. */
(function (CA) {
  'use strict';
  const G = window.Anima || null;
  const U = CA.util, doc = document, raiz = doc.documentElement;
  const calmo = () => CA.amb.calmo;
  const parado = () => !G || doc.hidden;                         // aba escondida não tem quadros: vai direto ao fim
  const vale = el => !!(el && el.nodeType === 1);

  /* ---------- curvas: as mesmas de tokens.css, resolvidas aqui para o motor ---------- */
  function curva(x1, y1, x2, y2) {
    const f = (a, b, t) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;
    return x => { if (x <= 0) return 0; if (x >= 1) return 1; let a = 0, b = 1, t = x; for (let i = 0; i < 18; i++) { const v = f(x1, x2, t); if (Math.abs(v - x) < 1e-4) break; v < x ? (a = t) : (b = t); t = (a + b) / 2; } return f(y1, y2, t); };
  }
  const SAI = curva(.165, .84, .44, 1), MOLA = curva(.34, 1.3, .64, 1), ENCAIXA = curva(.32, .72, 0, 1), VAI = curva(.4, 0, 1, 1);
  const LIMPAR = 'transform,transformOrigin,opacity,filter,clipPath,willChange,translate,rotate,scale';

  /* ---------- motor: um movimento por vez em cada elemento, sempre interrompível ---------- */
  const emCurso = new WeakMap(), vivos = new Set();
  /* fim(true) quando terminou, fim(false) quando outro movimento assumiu; solta: null deixa a promessa em aberto */
  function assumir(el) { const t = emCurso.get(el); if (!t) return false; t.kill(); emCurso.delete(el); vivos.delete(t); t._solta && t._solta(false); return true; }
  function animar(el, de, para, { dur = .24, ease = SAI, atraso = 0, limpar = true, fim, solta } = {}) {
    const segue = assumir(el); el.style.willChange = 'transform, opacity';
    const vars = { ...para, duration: dur, ease, delay: atraso, overwrite: 'auto', onComplete() { emCurso.delete(el); vivos.delete(t); if (limpar) G.set(el, { clearProps: LIMPAR }); else el.style.willChange = ''; fim && fim(true); } };
    const t = segue ? G.to(el, vars) : G.fromTo(el, de, { ...vars, immediateRender: true });    // no meio do caminho: continua de onde está
    t._solta = solta === undefined ? fim : solta; emCurso.set(el, t); vivos.add(t); return t;
  }
  function largar(el) { if (assumir(el)) G.set(el, { clearProps: LIMPAR }); }
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) for (const t of [...vivos]) { try { t.progress(1); } catch (e) { vivos.delete(t); } } });

  /* de: como começa (e como termina a saída, com ate se for diferente) */
  const TIPOS = {
    suave:    { de: { opacity: 0, y: 6 }, dur: .28, vai: .15 },
    surgir:   { de: { opacity: 0, scale: .92 }, dur: .32, vai: .16, ease: MOLA },
    resposta: { de: { opacity: 0, y: 10 }, dur: .36, vai: .16 },
    mensagem: { de: { opacity: 0, y: 6, scale: .92 }, dur: .45, vai: .12, ease: MOLA, origem: '100% 100%' },
    menu:     { de: { opacity: 0, scale: .95 }, dur: .24, vai: .15, origem: '0 0' },
    dica:     { de: { opacity: 0, y: 3 }, dur: .18, vai: .12 },
    dialogo:  { de: { opacity: 0, scale: .96, y: 8 }, dur: .3, vai: .18 },
    folha:    { de: { yPercent: 100 }, dur: .42, vai: .26, ease: ENCAIXA },
    gaveta:   { de: { xPercent: -100 }, dur: .38, vai: .26 },
    palco:    { de: { opacity: 0, x: 32 }, dur: .38, vai: .24 },
    lateral:  { de: { opacity: 0, x: -32 }, dur: .38, vai: .24 },
    aviso:    { de: { opacity: 0, y: -10 }, dur: .32, vai: .2 },
    vista:    { de: { opacity: 0, y: 8 }, dur: .34, vai: .16 },
    zona:     { de: { opacity: 0, scale: .985 }, dur: .2, vai: .14 },
    veu:      { de: { opacity: 0 }, dur: .28, vai: .2 },
    desfocar: { de: { opacity: 0, filter: 'blur(4px)' }, dur: .26, vai: .14 },
    revelar:  { de: { opacity: .2, clipPath: 'inset(-20% 100% -20% 0%)' }, para: { opacity: 1, clipPath: 'inset(-20% -2% -20% 0%)' }, dur: .42, vai: .16 }
  };
  const APELIDOS = { fade: 'veu', modal: 'dialogo', popover: 'menu', toast: 'aviso', item: 'suave', bolha: 'mensagem', tela: 'vista' };
  const receita = t => TIPOS[t] || TIPOS[APELIDOS[t]] || TIPOS.suave;
  const repouso = de => { const p = {}; for (const k in de) p[k] = k === 'opacity' || k === 'scale' ? 1 : k === 'filter' ? 'blur(0px)' : 0; return p; };
  function origemDe(el, o) { if (!o) return null; const r = el.getBoundingClientRect(); return r.width ? `${o.x - r.left}px ${o.y - r.top}px` : null; }

  const saindo = new WeakMap();
  function entrar(el, tipo, { origem, atraso = 0, dur } = {}) {
    if (!vale(el)) return Promise.resolve(false);
    saindo.delete(el);
    if (parado()) { if (G) largar(el); el.style.opacity === '0' && (el.style.opacity = ''); return Promise.resolve(true); }
    const r = receita(tipo);
    return new Promise(ok => {
      if (calmo()) return void animar(el, { opacity: 0 }, { opacity: 1 }, { dur: .12, fim: ok });
      const og = origemDe(el, origem) || r.origem, de = og ? { ...r.de, transformOrigin: og } : r.de;
      animar(el, de, r.para || repouso(r.de), { dur: dur || r.dur, ease: r.ease || SAI, atraso, fim: ok });
    });
  }
  function sair(el, tipo, { origem } = {}) {
    if (!vale(el) || !el.isConnected) return Promise.resolve(true);
    if (saindo.has(el)) return saindo.get(el);
    if (parado()) { if (G) largar(el); return Promise.resolve(true); }
    const r = receita(tipo), p = new Promise(ok => {
      /* depois do fim, solta os estilos só se o elemento foi mesmo escondido ou tirado */
      const fim = () => { saindo.delete(el); ok(true); setTimeout(() => { if (!emCurso.has(el) && (!el.isConnected || el.hidden || !el.getClientRects().length)) G.set(el, { clearProps: LIMPAR }); }, 60); };
      if (calmo()) return void animar(el, {}, { opacity: 0 }, { dur: .09, ease: 'none', limpar: false, fim, solta: null });
      const og = origemDe(el, origem) || r.origem; if (og && !emCurso.has(el)) G.set(el, { transformOrigin: og });
      const para = { ...r.de }; if (typeof para.y === 'number' && !['aviso', 'menu'].includes(tipo)) para.y *= .5;
      animar(el, {}, para, { dur: r.vai, ease: VAI, limpar: false, fim, solta: null });
    });
    saindo.set(el, p); return p;
  }

  /* até 12 itens em sequência; os outros já nascem no lugar */
  function lista(els, { tipo = 'suave', passo = .024, max = 12 } = {}) {
    const l = [...(els || [])].filter(vale); if (parado() || !l.length) return Promise.resolve(true);
    if (calmo()) return Promise.resolve(true);
    const n = Math.min(l.length, max), p = Math.min(passo, .2 / n);
    return Promise.all(l.slice(0, n).map((e, i) => entrar(e, tipo, { atraso: i * p })));
  }

  /* ---------- trocar um elemento por outro ---------- */
  function trocar(antigo, novo) {
    if (!vale(novo)) return novo;
    if (!vale(antigo) || !antigo.isConnected) { entrar(novo, 'surgir'); return novo; }
    const pequeno = antigo.offsetWidth < 400 && antigo.offsetHeight < 160, pai = antigo.parentElement;
    if (parado() || calmo() || !pai) { if (!novo.isConnected) antigo.replaceWith(novo); else antigo.hidden = true; if (!parado() && pai) entrar(novo, 'veu'); return novo; }
    const x = antigo.offsetLeft, y = antigo.offsetTop, l = antigo.offsetWidth, a = antigo.offsetHeight, jaEsta = novo.isConnected;
    if (!jaEsta) antigo.before(novo);
    if (pequeno && !jaEsta && getComputedStyle(pai).position !== 'static') {
      antigo.setAttribute('aria-hidden', 'true'); antigo.inert = true;
      G.set(antigo, { position: 'absolute', left: x, top: y, width: l, height: a, margin: 0, pointerEvents: 'none' });
      sair(antigo, 'desfocar').then(() => antigo.remove());
    } else if (jaEsta) antigo.hidden = true; else antigo.remove();
    entrar(novo, 'desfocar'); return novo;
  }

  /* ---------- listas que se rearrumam ---------- */
  function flip(fn, els, { dur = .32, ease = SAI } = {}) {
    const l = els ? [...(vale(els) ? els.children : els)].filter(vale) : [];
    if (parado() || calmo() || !l.length) { fn && fn(); return Promise.resolve(true); }
    /* só quem está perto da tela: medir uma lista de centenas trava */
    const alt = window.innerHeight, perto = l.length < 60 ? l : l.filter(e => { const r = e.getBoundingClientRect(); return r.bottom > -200 && r.top < alt + 200; });
    const antes = new Map(perto.map(e => [e, e.getBoundingClientRect()])); fn && fn();
    const ficou = perto.filter(e => e.isConnected); ficou.forEach(largar);                // solta quem ainda deslizava, para medir o lugar de verdade
    const depois = ficou.map(e => e.getBoundingClientRect());
    return Promise.all(ficou.map((e, i) => { const a = antes.get(e), d = depois[i], x = a.left - d.left, y = a.top - d.top; return !x && !y ? true : new Promise(ok => animar(e, { x, y }, { x: 0, y: 0 }, { dur, ease, fim: ok })); }));
  }
  const irmaosDe = el => (el.parentElement ? [...el.parentElement.children].filter(e => e !== el) : []);
  function porItem(el, inserir) {
    if (inserir && !el.isConnected) { inserir(); if (!parado() && !calmo()) { const irm = irmaosDe(el), h = el.offsetHeight; irm.filter(e => el.compareDocumentPosition(e) & 4).slice(0, 30).forEach(e => animar(e, { y: -h }, { y: 0 }, { dur: .3 })); } }
    return entrar(el, 'suave');
  }
  async function tirarItem(el, remover = () => el.remove()) {
    if (!vale(el) || !el.isConnected) { remover(); return true; }
    if (parado() || calmo()) { remover(); return true; }
    await new Promise(ok => animar(el, {}, { opacity: 0, x: -14 }, { dur: .15, ease: VAI, limpar: false, fim: ok }));
    const irm = irmaosDe(el); return flip(remover, irm, { dur: .28 });
  }

  /* ---------- número que conta ---------- */
  function numero(el, de, ate, { formato = v => U.num(Math.round(v)), ms = 420 } = {}) {
    if (!vale(el)) return Promise.resolve(false);
    if (el._mov_num) { el._mov_num.kill(); el._mov_num = null; }
    de = Number(de) || 0; ate = Number(ate) || 0;
    if (parado() || calmo() || de === ate) { el.textContent = formato(ate); return Promise.resolve(true); }
    return new Promise(ok => { const o = { v: de }; let dito = '';
      const t = el._mov_num = G.to(o, { v: ate, duration: ms / 1000, ease: SAI, onUpdate() { const s = formato(o.v); if (s !== dito) el.textContent = dito = s; }, onComplete() { el.textContent = formato(ate); el._mov_num = null; vivos.delete(t); ok(true); } }); vivos.add(t); });
  }

  /* ---------- fantasma: cópia solta que voa por cima de tudo ---------- */
  const PROPS = ['font', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'color', 'background', 'backgroundColor', 'border', 'borderRadius', 'padding', 'margin', 'display', 'gap', 'alignItems', 'justifyContent', 'flexDirection', 'gridTemplateColumns', 'textAlign', 'whiteSpace', 'overflowWrap', 'wordBreak', 'lineHeight', 'opacity', 'fill', 'stroke', 'strokeWidth', 'strokeLinecap', 'strokeLinejoin', 'width', 'height', 'maxWidth', 'objectFit', 'boxSizing', 'listStyle', 'textDecoration'];
  function fantasma(el, r) {
    const orig = [el, ...el.querySelectorAll('*')]; if (orig.length > 40) return null;
    const c = el.cloneNode(true), copias = [c, ...c.querySelectorAll('*')];
    const estilos = orig.map(n => { const s = getComputedStyle(n), o = {}; PROPS.forEach(p => (o[p] = s[p])); return o; });     // lê tudo antes de escrever
    copias.forEach((n, i) => { n.removeAttribute('id'); n.removeAttribute('name'); n.style && Object.assign(n.style, estilos[i], { transition: 'none', animation: 'none' }); });
    c.classList.add('mov-fantasma'); c.setAttribute('aria-hidden', 'true'); c.inert = true;
    Object.assign(c.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', margin: 0, maxWidth: 'none', pointerEvents: 'none', zIndex: 60, opacity: 1 });
    (doc.getElementById('camadas') || doc.body).append(c); return c;
  }
  const ret = x => (vale(x) ? x.getBoundingClientRect() : { left: x.x, top: x.y, width: x.width || 0, height: x.height || 0 });

  function voar(de, para, { dur = .42 } = {}) {
    if (parado() || calmo() || !vale(de) || !para) return Promise.resolve(true);
    const a = ret(de), c = fantasma(de, a); if (!c) return Promise.resolve(true);
    return new Promise(ok => {
      const o = { p: 0 }, ux = SAI, uy = curva(.3, .1, .3, 1);      // x e y em ritmos diferentes: a linha vira arco
      const t = G.to(o, { p: 1, duration: dur, ease: 'none', onUpdate() {
        const b = ret(para), dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2, s = 1 - .55 * SAI(o.p);
        c.style.transform = `translate3d(${dx * ux(o.p)}px,${dy * uy(o.p)}px,0) scale(${s})`; c.style.opacity = o.p > .7 ? (1 - o.p) / .3 : 1;
      }, onComplete() { c.remove(); vivos.delete(t); if (vale(para)) toque(para); ok(true); } }); vivos.add(t);
    });
  }

  /* ---------- envio ---------- */
  /* O campo já foi limpo quando a mensagem nasce, mas a última linha do texto estava onde o campo está agora.
     Então a cópia parte com o texto alinhado ao campo e persegue a mensagem de verdade, mesmo com a conversa rolando. */
  function envio(bolha, { campo = doc.getElementById('campo'), dur = .4 } = {}) {
    if (!vale(bolha) || !bolha.isConnected || bolha._mov_envio) return Promise.resolve(false);
    bolha._mov_envio = true;
    if (parado()) return Promise.resolve(true);
    if (calmo()) return entrar(bolha, 'mensagem');
    const b = bolha.getBoundingClientRect(), f = campo && campo.getBoundingClientRect();
    /* texto muito longo, com muita coisa dentro, ou campo fora da tela: sobe simples */
    if (!f || !f.width || !b.width || b.height > window.innerHeight * .4) return entrar(bolha, 'mensagem');
    const c = fantasma(bolha, b); if (!c) return entrar(bolha, 'mensagem');
    const cb = getComputedStyle(bolha), cf = getComputedStyle(campo), n = v => parseFloat(v) || 0;
    const x0 = f.left + n(cf.paddingLeft) - b.left - n(cb.paddingLeft), y0 = f.bottom - n(cf.paddingBottom) - (b.bottom - n(cb.paddingBottom));
    const pad = [cb.paddingTop, cb.paddingRight, cb.paddingBottom, cb.paddingLeft].map(n), raio = n(cb.borderTopLeftRadius);
    bolha.style.opacity = '0';
    return new Promise(ok => {
      const o = { p: 0 }, ux = curva(.45, .05, .25, 1), uy = curva(.2, .9, .3, 1.04); let feito = false;
      const fim = () => { if (feito) return; feito = true; bolha.style.opacity = ''; c.remove(); vivos.delete(t); ok(true); };
      const por = () => {
        if (!bolha.isConnected) { t.kill(); return fim(); }
        const v = bolha.getBoundingClientRect(), p = o.p, dx = v.left - b.left + x0 * (1 - ux(p)), dy = v.top - b.top + y0 * (1 - uy(p));
        const s = 1 + .012 * Math.sin(Math.PI * Math.min(p * 1.15, 1)), q = 1 - SAI(Math.min(p * 1.5, 1));       // levanta um tiquinho e assenta
        c.style.transform = `translate3d(${dx}px,${dy}px,0) scale(${s})`;
        c.style.clipPath = q > .001 ? `inset(${pad.map(x => (x * .82 * q).toFixed(1) + 'px').join(' ')} round ${raio}px)` : 'none';   // o fundo nasce em volta do texto
      };
      const t = G.to(o, { p: 1, duration: dur, ease: 'none', onUpdate: por, onComplete: fim }); vivos.add(t); por();
    });
  }
  const BOLHAS = '[data-bolha],.msg-bolha,.msg-balao,.bolha,.balao';
  const DA_PESSOA = '[data-papel=user],[data-papel="pessoa"],.msg--user,.msg--pessoa,.msg-user,.msg-pessoa,.pessoa';
  /* espera a mensagem nascer no fio e a pega antes de ser pintada */
  CA.bus.on('compositor:enviou', () => {
    const fio = doc.getElementById('fio'); if (!fio || parado() || typeof MutationObserver === 'undefined') return;
    const jaTinha = new Set(fio.querySelectorAll(DA_PESSOA));
    const ver = () => {
      const nova = [...fio.querySelectorAll(DA_PESSOA)].filter(n => !jaTinha.has(n)).pop(); if (!nova) return;
      soltar(); envio(nova.matches(BOLHAS) ? nova : nova.querySelector(BOLHAS) || nova);
    };
    const mo = new MutationObserver(ver), t = setTimeout(() => soltar(), 1800), soltar = () => { mo.disconnect(); clearTimeout(t); };
    mo.observe(fio, { childList: true, subtree: true });
  });

  const chegada = el => entrar(el, 'resposta');

  /* ---------- texto fluindo ----------
     Nada de um elemento por palavra. O navegador pinta trechos do texto por cima (CSS Custom Highlight):
     as últimas letras entram claras e escurecem em quatro degraus, como tinta secando. Zero mudança no DOM e zero
     mudança de layout. Onde não existe, o texto aparece direto. */
  const DEGRAUS = 4, MAX = 180; let tintas = null;
  function prepararTintas() {
    if (tintas !== null) return tintas; tintas = false;
    if (typeof window.Highlight === 'function' && window.CSS && CSS.highlights) { tintas = Array.from({ length: DEGRAUS }, (_, i) => { const h = new window.Highlight(); CSS.highlights.set('mov-tinta-' + (i + 1), h); return h; }); }
    return tintas;
  }
  const fluindo = new Set(); let quadroF = 0, antesF = 0;
  function secar(agora) {
    quadroF = 0; const dt = Math.min((agora - antesF) / 1000, .05); antesF = agora; let mais = false;
    tintas.forEach(h => h.clear()); if (CA.leveza?.leve) { for (const f of fluindo) { f.mudou = true; f.seco = 1e9; if (f.acabou) fluindo.delete(f); } return; }
    for (const f of fluindo) {
      const alvo = f.alvo(); if (!alvo || !alvo.isConnected) { if (f.acabou) fluindo.delete(f); continue; }
      if (f.mudou) { f.total = alvo.textContent.length; f.mudou = false; if (f.seco > f.total) f.seco = f.total; }
      f.seco = Math.max(f.seco, f.total - MAX); f.seco = Math.min(f.total, f.seco + Math.max(60, (f.total - f.seco) * 6) * dt);
      const molhado = f.total - f.seco; if (molhado < .5) { if (f.acabou) fluindo.delete(f); continue; }
      mais = true; pintar(alvo, molhado);
    }
    if (mais) quadroF = requestAnimationFrame(secar);
  }
  function pintar(alvo, molhado) {
    const w = doc.createTreeWalker(alvo, 4); let n = alvo; while (n.lastChild) n = n.lastChild; w.currentNode = n;
    let resta = Math.ceil(molhado), t = n.nodeType === 3 ? n : w.previousNode(), feito = 0; const passo = molhado / DEGRAUS;
    while (t && resta > 0) {
      let fim = t.length;
      while (fim > 0 && resta > 0) {
        const d = Math.min(DEGRAUS - 1, Math.floor(feito / passo)), cabe = Math.max(1, Math.ceil((d + 1) * passo - feito)), q = Math.min(fim, resta, cabe);
        try { tintas[d].add(new StaticRange({ startContainer: t, startOffset: fim - q, endContainer: t, endOffset: fim })); } catch (e) { return; }
        fim -= q; resta -= q; feito += q;
      }
      t = w.previousNode();
    }
  }
  function correrF() { if (!quadroF && fluindo.size && !doc.hidden) { antesF = performance.now(); quadroF = requestAnimationFrame(secar); } }
  function fluir(alvo, { dentro } = {}) {
    if (!alvo || calmo() || typeof MutationObserver === 'undefined' || typeof StaticRange === 'undefined' || !prepararTintas()) return () => {};
    const f = { alvo: () => { const d = dentro && alvo.querySelectorAll(dentro); return dentro ? d[d.length - 1] || null : alvo; }, mudou: true, total: 0, seco: 0, acabou: false };
    f.seco = f.total = ((f.alvo() || {}).textContent || '').length; fluindo.add(f);
    const mo = new MutationObserver(() => { f.mudou = true; correrF(); }); mo.observe(alvo, { childList: true, characterData: true, subtree: true });
    return () => { if (f.acabou) return; f.acabou = true; mo.disconnect(); correrF(); };
  }
  const fluxos = new Map();
  CA.bus.on('resposta:inicio', ({ no } = {}) => {
    if (!no || calmo()) return;
    requestAnimationFrame(() => { let el = null; try { el = CA.mensagens && CA.mensagens.elementoDe && CA.mensagens.elementoDe(no.id); } catch (e) { /* ainda não desenhada */ } if (vale(el) && no.estado === 'gerando') { fluxos.get(no.id)?.(); fluxos.set(no.id, fluir(el, { dentro: '.msg-texto,[data-texto]' })); } });
  });
  const acabou = ({ no } = {}) => { const p = no && fluxos.get(no.id); if (p) { fluxos.delete(no.id); p(); } };
  CA.bus.on('resposta:fim', acabou); CA.bus.on('resposta:erro', acabou);

  /* ---------- ícones ---------- */
  const voltas = new WeakMap();
  function trocarIcone(bt, icone, { tam, volta = 0, extra = '' } = {}) {
    if (!vale(bt)) return null;
    const velho = bt.matches('svg') ? bt : bt.querySelector('svg.ic:not(.mov-velho)') || bt.querySelector('svg:not(.mov-velho)');
    clearTimeout(voltas.get(bt));
    const nome = velho && (/(?:^| )ic-([\w-]+)/.exec(velho.getAttribute('class') || '') || [])[1];
    const novo = typeof icone === 'string' ? CA.icone(icone, tam || (velho && +velho.getAttribute('width')) || 18, extra) : icone;
    if (volta && nome) voltas.set(bt, setTimeout(() => trocarIcone(bt, nome), volta));
    if (!velho) { bt.prepend(novo); return novo; }
    if (nome === icone) return velho;
    const casa = velho.parentElement; if (!casa) return novo;
    casa.querySelectorAll(':scope > .mov-velho').forEach(n => n.remove());
    if (parado() || calmo()) { velho.replaceWith(novo); if (!parado()) entrar(novo, 'veu'); return novo; }
    const a = velho.getBoundingClientRect(), c = casa.getBoundingClientRect(); largar(velho);
    velho.replaceWith(novo); velho.classList.add('mov-velho');
    Object.assign(velho.style, { position: 'absolute', left: a.left - c.left - casa.clientLeft + 'px', top: a.top - c.top - casa.clientTop + 'px', margin: 0, pointerEvents: 'none' });
    if (getComputedStyle(casa).position === 'static') casa.style.position = 'relative';
    casa.append(velho);
    G.to(velho, { opacity: 0, scale: .6, rotation: 18, filter: 'blur(2px)', duration: .14, ease: VAI, onComplete: () => velho.remove(), onInterrupt: () => velho.remove() });
    /* o certo se desenha da esquerda para a direita; os outros crescem no lugar */
    if (icone === 'certo') animar(novo, { opacity: 1, scale: .9, clipPath: 'inset(0% 100% 0% 0%)' }, { scale: 1, clipPath: 'inset(0% 0% 0% 0%)' }, { dur: .3, atraso: .04 });
    else animar(novo, { opacity: 0, scale: .6, rotation: -18 }, { opacity: 1, scale: 1, rotation: 0 }, { dur: .26, ease: MOLA, atraso: .03 });
    return novo;
  }
  const copiar = (bt, { volta = 1600 } = {}) => trocarIcone(bt, 'certo', { volta });

  const iconeDe = bt => (vale(bt) ? bt.querySelector('svg') || bt : null);
  function quadros(el, ks, dur) {
    if (!vale(el) || parado() || calmo()) return Promise.resolve(true); largar(el);
    return new Promise(ok => { const t = G.timeline({ onComplete() { vivos.delete(t); emCurso.delete(el); G.set(el, { clearProps: LIMPAR }); ok(true); } }); t._solta = ok; emCurso.set(el, t); vivos.add(t); ks.forEach(([v, d, e]) => t.to(el, { ...v, duration: dur * d, ease: e || SAI })); });
  }
  /* toque: encolhe e volta, para "isto mudou" */
  const toque = el => quadros(el, [[{ scale: .9 }, .3, VAI], [{ scale: 1 }, .7, MOLA]], .3);
  function votar(bt, ligado = true) {
    const i = iconeDe(bt); if (!ligado) return quadros(i, [[{ scale: .9 }, .4, VAI], [{ scale: 1 }, .6]], .22);
    const lado = /desjoinha/.test(i ? i.getAttribute('class') || '' : '') ? 1 : -1;
    return quadros(i, [[{ rotation: 14 * -lado, y: 1, scale: .94 }, .28, VAI], [{ rotation: 16 * lado, y: 2 * lado, scale: 1.08 }, .32], [{ rotation: 0, y: 0, scale: 1 }, .4, MOLA]], .42);
  }
  function favoritar(bt, ligado = true) {
    const i = iconeDe(bt);
    return ligado ? quadros(i, [[{ scale: .72, rotation: -24 }, .26, VAI], [{ scale: 1.14, rotation: 10 }, .34], [{ scale: 1, rotation: 0 }, .4, MOLA]], .42) : quadros(i, [[{ scale: .84, rotation: -10 }, .4, VAI], [{ scale: 1, rotation: 0 }, .6]], .24);
  }

  /* ---------- botão de enviar e digitação ---------- */
  const despertos = new WeakMap();
  function acordar(bt, sim = true) {
    if (!vale(bt) || despertos.get(bt) === !!sim) return; const primeira = !despertos.has(bt); despertos.set(bt, !!sim);
    bt.classList.toggle('mov-desperto', !!sim); if (primeira && !sim) return;
    const i = iconeDe(bt); if (sim) quadros(i, [[{ y: 5, opacity: .3 }, .01, 'none'], [{ y: 0, opacity: 1 }, 1, MOLA]], .3); else quadros(i, [[{ scale: .88 }, .4, VAI], [{ scale: 1 }, .6]], .2);
  }
  let empurra = null, empurraDe = null, voltaT = 0;
  function digitar(bt) {
    const i = iconeDe(bt); if (!i || parado() || calmo() || emCurso.has(i)) return;
    if (empurraDe !== i) { empurraDe = i; empurra = G.quickTo(i, 'y', { duration: .16, ease: SAI }); }
    empurra(-1.6); clearTimeout(voltaT); voltaT = setTimeout(() => { if (empurraDe === i) empurra(0); }, 90);
  }

  /* ---------- painéis que mudam o layout ---------- */
  /* fn troca as classes de uma vez. O painel entra ou sai por cima, e quem estava ao lado desliza da posição antiga */
  function painel(el, abrir, fn, { lado = 'esquerda', seguem = [], dur = .36 } = {}) {
    if (parado() || calmo() || !vale(el)) { fn && fn(); if (!parado() && abrir) return entrar(el, 'veu'); return Promise.resolve(true); }
    const s = [...seguem].filter(vale), meio = e => { const r = e.getBoundingClientRect(); return r.width ? r.left + r.width / 2 : null; };
    const antes = s.map(meio), r0 = el.getBoundingClientRect(), sinal = lado === 'direita' ? 1 : -1;
    const c = !abrir && r0.width ? fantasma(el, r0) : null; fn && fn(); const depois = s.map(meio);
    s.forEach((e, i) => { const d = antes[i] == null || depois[i] == null ? 0 : antes[i] - depois[i]; if (Math.abs(d) > 1) animar(e, { x: d }, { x: 0 }, { dur }); });
    if (abrir) return new Promise(ok => animar(el, { x: sinal * Math.min(el.offsetWidth || 280, 320) * .6, opacity: 0 }, { x: 0, opacity: 1 }, { dur, fim: ok }));
    if (!c) return Promise.resolve(true);
    return new Promise(ok => animar(c, { x: 0, opacity: 1 }, { x: sinal * r0.width * .5, opacity: 0 }, { dur: .22, ease: VAI, limpar: false, fim: () => { c.remove(); ok(true); } }));
  }
  const lateral = (el, abrir, fn, op) => painel(el, abrir, fn, { lado: 'esquerda', ...op });
  const palco = (el, abrir, fn, op) => painel(el, abrir, fn, { lado: 'direita', ...op });

  let trocouEm = 0;
  /* troca de conversa: só o que está à vista, de baixo para cima, porque é embaixo que a pessoa olha */
  function conversa(caixa) {
    trocouEm = performance.now(); if (!vale(caixa) || parado()) return Promise.resolve(true); if (calmo()) return entrar(caixa, 'veu');
    const alt = window.innerHeight, l = [...caixa.children].filter(e => { const r = e.getBoundingClientRect(); return r.height && r.bottom > 0 && r.top < alt; }).slice(-8).reverse();
    return Promise.all(l.map((e, i) => entrar(e, 'vista', { atraso: i * .022 })));
  }

  /* ---------- pequenos ---------- */
  function tecla(el) { return quadros(el, [[{ y: 1.5, scale: .96 }, .3, VAI], [{ y: 0, scale: 1 }, .7, MOLA]], .22); }
  function erro(el) {
    if (!vale(el)) return Promise.resolve(false);
    el.classList.add('mov-erro'); clearTimeout(el._mov_erro); el._mov_erro = setTimeout(() => el.classList.remove('mov-erro'), 900);
    return quadros(el, [[{ x: -6 }, .16, VAI], [{ x: 5 }, .22], [{ x: -3 }, .22], [{ x: 0 }, .4]], .36);
  }
  const zonas = new WeakMap();
  function soltarArquivo(zona, sim = true) { if (!vale(zona) || !!zonas.get(zona) === !!sim) return Promise.resolve(false); zonas.set(zona, !!sim); if (sim) { zona.hidden = false; return entrar(zona, 'zona'); } return sair(zona, 'zona').then(() => { zona.hidden = true; return true; }); }
  /* o arquivo solto em {x,y} vai até o lugar dele na bandeja */
  function pousar(el, ponto) {
    if (!vale(el) || parado() || calmo() || !ponto) return entrar(el, 'surgir'); const r = el.getBoundingClientRect(); if (!r.width) return Promise.resolve(true);
    return new Promise(ok => animar(el, { x: ponto.x - r.left - r.width / 2, y: ponto.y - r.top - r.height / 2, scale: 1.12, opacity: .5 }, { x: 0, y: 0, scale: 1, opacity: 1 }, { dur: .42, fim: ok }));
  }

  /* ---------- tema ---------- */
  let ponto = null, vt = null, trocando = false;
  doc.addEventListener('pointerdown', e => { ponto = { x: e.clientX, y: e.clientY, t: performance.now() }; if (vt) { try { vt.skipTransition(); } catch (x) { /* já acabou */ } } }, { capture: true, passive: true });
  /* clique dado no meio da troca cai na página, e não no botão: entrega a quem estava embaixo */
  doc.addEventListener('click', e => { if (e.target !== raiz || !e.isTrusted || !ponto || performance.now() - ponto.t > 800) return; const b = doc.elementFromPoint(e.clientX, e.clientY)?.closest?.('button,a,label,summary,[role=tab]'); if (b) { e.stopPropagation(); b.click(); } }, true);
  function tema(mexer, { x, y } = {}) {
    const fn = () => { trocando = true; try { mexer(); } finally { trocando = false; } };      // quem está dentro da troca não abre outra
    if (calmo() || doc.hidden || !doc.startViewTransition || !CA.pronto) { fn(); return Promise.resolve(true); }
    if (vt) { try { vt.skipTransition(); } catch (e) { /* ok */ } }
    if (x == null) { const perto = ponto && performance.now() - ponto.t < 1500; x = perto ? ponto.x : window.innerWidth / 2; y = perto ? ponto.y : 0; }
    const raio = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    raiz.classList.add('mov-tema'); let t; let feito = false; const mudar = () => { if (!feito) { feito = true; fn(); } };
    try { t = vt = doc.startViewTransition(mudar); } catch (e) { raiz.classList.remove('mov-tema'); mudar(); return Promise.resolve(true); }
    t.ready.then(() => raiz.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${raio}px at ${x}px ${y}px)`] }, { duration: 420, easing: 'cubic-bezier(.32,.72,0,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
    const solta = setTimeout(() => { try { t.skipTransition(); } catch (e) { /* já acabou */ } }, 1200);      // a tela não ouve cliques durante a troca: se ela emperrar, sai
    return t.finished.catch(() => {}).then(() => { clearTimeout(solta); if (vt === t) { vt = null; raiz.classList.remove('mov-tema'); } return true; });
  }
  /* claro e escuro trocam com o círculo que sai do dedo, sem ninguém precisar pedir */
  const aplicar = CA.aplicarTema;
  if (aplicar) CA.aplicarTema = () => {
    const t = CA.prefs.get('tema'), vai = t === 'auto' ? (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro') : t;
    if (!trocando && raiz.dataset.tema && vai !== raiz.dataset.tema) tema(aplicar); else aplicar();
  };

  /* ---------- aperto: um ouvinte só, na página inteira ----------
     Usa as propriedades soltas scale e translate, então não briga com o transform de ninguém.
     O botão cede 2,5% em volta do dedo (1,5% nos largos) e volta com uma mola que passa um tiquinho do ponto.
     O ponto tocado não sai do lugar, então apertar na beirada nunca perde o clique. */
  const APERTA = 'button,a.btn,[role=button],[role=switch],[role=tab],[role=menuitem],[role=menuitemradio],[role=menuitemcheckbox],[role=option],summary,.chip--botao,[data-aperto]';
  const SOLTA = window.CSS && CSS.supports && CSS.supports('transition-timing-function', 'linear(0, 1)') ? 'linear(0,.246,.653,.947,1.076,1.09,1.058,1.02,1,.991,.996,1)' : 'cubic-bezier(.34,1.3,.64,1)';
  let preso = null; const podeAperto = typeof HTMLElement.prototype.animate === 'function'; if (podeAperto) raiz.classList.add('mov-js');
  function apertar(alvo, cx, cy) {
    if (!podeAperto || calmo() || !vale(alvo) || alvo.disabled || alvo.getAttribute('aria-disabled') === 'true' || alvo.closest('[data-sem-aperto]')) return null;
    const r = alvo.getBoundingClientRect(); if (!r.width || r.height > 220) return null;
    const s = r.width > 200 ? .985 : r.width < 48 ? .94 : .975, meio = (c, a, l) => (c == null ? 0 : U.limitar(c - a - l / 2, -l / 2, l / 2) * (1 - s)).toFixed(2) + 'px';
    const fim = { scale: String(s), translate: meio(cx, r.left, r.width) + ' ' + meio(cy, r.top, r.height) };
    try { const a = alvo.animate([{ scale: '1', translate: '0px 0px' }, fim], { duration: 60, easing: 'ease-out', fill: 'forwards' }); return { alvo, a, fim, t: performance.now() }; } catch (e) { return null; }
  }
  function desapertar(p) {
    if (!p) return; const falta = Math.max(0, 80 - (performance.now() - p.t));     // toque rápido ainda precisa ser visto
    setTimeout(() => {
      try { const b = p.alvo.animate([p.fim, { scale: '1', translate: '0px 0px' }], { duration: 450, easing: SOLTA }); p.a.cancel(); b.onfinish = () => b.cancel(); } catch (e) { try { p.a.cancel(); } catch (x) { /* ok */ } }
    }, falta);
  }
  const largarPreso = () => { const p = preso; preso = null; desapertar(p); };
  doc.addEventListener('pointerdown', e => {
    if (e.button || !e.isPrimary && e.isPrimary !== undefined) return; if (preso) largarPreso();
    const alvo = e.target && e.target.closest && e.target.closest(APERTA); if (alvo) preso = apertar(alvo, e.clientX, e.clientY);
  }, { passive: true });
  ['pointerup', 'pointercancel', 'dragstart'].forEach(n => doc.addEventListener(n, largarPreso, { passive: true, capture: true }));
  window.addEventListener('blur', largarPreso);
  /* teclado: Enter e espaço também afundam o botão */
  doc.addEventListener('keydown', e => { if (e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return; const a = doc.activeElement; if (a && a.matches && a.matches(APERTA)) { if (preso) largarPreso(); preso = apertar(a); } });
  doc.addEventListener('keyup', () => { if (preso) largarPreso(); });

  CA.mov = {
    entrar, sair, lista, trocar, flip, porItem, tirarItem, numero, voar, painel, lateral, palco,
    envio, chegada, fluir, copiar, trocarIcone, votar, favoritar, conversa, acordar, digitar, tecla, erro, toque, soltarArquivo, pousar, tema,
    tipos: Object.keys(TIPOS), curvas: { sai: SAI, mola: MOLA, encaixa: ENCAIXA, vai: VAI },
    get calmo() { return calmo(); }
  };
})(window.CA);
