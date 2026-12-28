/* Murmelyn: sons da interface. Tudo é calculado aqui, sem arquivos: toques curtos de madeira com feltro, baixos e quentes.
   CA.sons.tocar(nome)      nomes em CA.sons.nomes; desconhecido não faz nada
   CA.sons.ctx()            AudioContext compartilhado do app (a voz usa o mesmo); null onde não existe
   CA.sons.destravar()      chamar dentro de um toque ou clique; devolve Promise<bool>
   CA.sons.abaixar(bool)    a voz liga enquanto ouve ou fala: os sons caem 12 dB e os de rotina se calam
   CA.sons.vibrar(nome)     só a vibração (Android, se a preferência deixar)
   Em HTML: <button data-som="abrir"> toca ao clicar. Clique comum não faz barulho, de propósito.
   Preferências: sons, volumeSons (0 a 100), vibrar. */
(function (CA) {
  'use strict';
  /* ---------- receitas ----------
     nota = [hertz, início em s, força 0 a 1, tempo de queda em s]
     feltro = quanto do toque abafado da baqueta entra; brilho = quanto dos parciais de cima aparece
     pico = volume da receita em dBFS; folga = intervalo mínimo entre dois iguais, em ms */
  const RECEITAS = {
    clique:    { notas: [[523, 0, 1, .022]], feltro: .55, brilho: .5, pico: -21, folga: 60, rotina: true },
    tecla:     { notas: [[392, 0, 1, .013]], feltro: .9, brilho: .3, pico: -27, folga: 45, rotina: true },
    enviar:    { notas: [[392, 0, .7, .039], [587.3, .055, 1, .061]], feltro: .5, brilho: .55, pico: -14, folga: 120, vibra: 10 },
    chegou:    { notas: [[587.3, 0, .8, .083], [440, .095, 1, .127]], feltro: .25, brilho: .3, pico: -16, folga: 700 },
    abrir:     { notas: [[329.6, 0, .7, .038], [440, .042, 1, .041]], feltro: .5, brilho: .4, pico: -20, folga: 90, rotina: true },
    fechar:    { notas: [[440, 0, .7, .034], [329.6, .042, 1, .039]], feltro: .5, brilho: .35, pico: -21, folga: 90, rotina: true },
    ok:        { notas: [[440, 0, .75, .050], [659.3, .075, 1, .105]], feltro: .35, brilho: .5, pico: -16, folga: 200, vibra: [8, 45, 12] },
    copiar:    { notas: [[587.3, 0, .8, .026], [880, .048, .7, .041]], feltro: .6, brilho: .35, pico: -20, folga: 120, vibra: 8 },
    favoritar: { notas: [[440, 0, .6, .044], [554.4, .060, .7, .055], [659.3, .120, 1, .110]], feltro: .3, brilho: .45, pico: -17, folga: 200, vibra: 10 },
    erro:      { notas: [[220, 0, 1, .050], [196, .130, .9, .083]], feltro: .75, brilho: .25, pico: -15, folga: 400, vibra: [18, 55, 18] },
    ouvir:     { notas: [[392, 0, .7, .066], [523.3, .090, 1, .132]], feltro: .2, brilho: .3, pico: -16, folga: 250, vibra: 12 },
    parar:     { notas: [[523.3, 0, .8, .050], [392, .085, 1, .094]], feltro: .3, brilho: .3, pico: -17, folga: 250, vibra: 8 },
    ligar:     { notas: [[494, 0, 1, .038]], feltro: .7, brilho: .5, pico: -20, folga: 80, vibra: 6 },
    desligar:  { notas: [[370, 0, 1, .034]], feltro: .75, brilho: .35, pico: -21, folga: 80, vibra: 6 },
    soltar:    { notas: [[262, 0, 1, .039]], feltro: 1, brilho: .3, pico: -18, folga: 120, vibra: 8 }
  };
  /* barra de madeira: parciais fora da série harmônica, e os de cima somem bem antes */
  const PARCIAIS = [[1, 1, 1], [2.005, .10, .7], [3.93, .26, .28], [9.2, .07, .10]];
  const db = v => Math.pow(10, v / 20);
  function sorteio(s) { s = (s * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  /* amostras prontas de uma receita: função pura, a mesma no navegador e no teste */
  function amostras(nome, taxa = 48000, variacao = 0) {
    const r = RECEITAS[nome]; if (!r) return null;
    const acaso = sorteio(variacao * 7 + nome.length * 31 + nome.charCodeAt(0));
    const fim = Math.max(...r.notas.map(n => n[1] + n[3] * 6)) + .012, N = Math.ceil(fim * taxa), y = new Float32Array(N), TAU = Math.PI * 2;
    for (const [hz, ini, forca, queda] of r.notas) {
      const t0 = Math.round((ini + (ini ? (acaso() - .5) * .008 : 0)) * taxa), f = hz * (1 + (acaso() - .5) * .006), g = forca * (1 + (acaso() - .5) * .12);
      PARCIAIS.forEach(([m, a, q], i) => {
        const w = TAU * f * m / taxa; if (f * m > taxa * .42) return;
        const amp = g * a * (i ? r.brilho * 1.6 : 1), k = Math.exp(-1 / (queda * q * taxa)), ataque = Math.max(1, .0022 * taxa * (i ? .6 : 1)); let e = 1;
        for (let s = 0; t0 + s < N; s++) { if (e < 1e-4) break; y[t0 + s] += Math.sin(w * s) * e * amp * (s < ataque ? .5 - .5 * Math.cos(Math.PI * s / ataque) : 1); e *= k; }
      });
      /* feltro: sopro muito curto, filtrado duas vezes, que tira o ar de apito */
      let b1 = 0, b2 = 0; const c = 1 - Math.exp(-TAU * Math.min(1500, hz * 2.4) / taxa), dur = Math.round(.014 * taxa);
      for (let s = 0; s < dur && t0 + s < N; s++) { const env = Math.sin(Math.PI * Math.sqrt(s / dur)); b1 += ((acaso() * 2 - 1) - b1) * c; b2 += (b1 - b2) * c; y[t0 + s] += b2 * env * r.feltro * g * 1.5; }
    }
    /* normaliza no pico pedido e fecha sem estalo */
    let p = 0; for (let i = 0; i < N; i++) { const a = Math.abs(y[i]); if (a > p) p = a; }
    const q = db(r.pico) / (p || 1), cauda = Math.round(.010 * taxa);
    for (let i = 0; i < N; i++) y[i] *= q * (i > N - cauda ? (N - 1 - i) / cauda : 1);
    return y;
  }

  /* ---------- saída: som -> volume -> abaixar -> limitador ---------- */
  let ctx = null, volume, duque, limitador, emprestado = false, baixo = false, vivos = 0, sono = 0;
  const prontos = new Map(), ultimo = {}, VARIACOES = 3, VOZES = 5;
  /* o botão de volume em decibéis: 100 = 0 dB, 50 = -12 dB, 0 = mudo */
  const ganhoDe = v => (v <= 0 ? 0 : db(40 * Math.log10(Math.min(v, 100) / 100)));
  const ligado = () => CA.prefs.get('sons') !== false && CA.prefs.get('volumeSons') > 0;

  function criar() {
    if (ctx && ctx.state !== 'closed') return ctx;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { try { ctx = new AC(); } catch (_) { return (ctx = null); } }
    prontos.clear();
    try {
      volume = ctx.createGain(); duque = ctx.createGain(); limitador = ctx.createDynamicsCompressor();
      const L = limitador; L.threshold.value = -10; L.knee.value = 4; L.ratio.value = 20; L.attack.value = .002; L.release.value = .12;
      volume.gain.value = ganhoDe(CA.prefs.get('volumeSons')); duque.gain.value = baixo ? db(-12) : 1;
      volume.connect(duque); duque.connect(L); L.connect(ctx.destination);
      ctx.addEventListener && ctx.addEventListener('statechange', () => { if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') armar(); });
    } catch (e) { /* contexto capado: a voz ainda pode usar */ volume = null; }
    return ctx;
  }
  /* cochila depois de 30 s sem som, para não gastar bateria. Se a voz pegou o contexto, quem manda é ela */
  function cochilar() { clearTimeout(sono); if (!emprestado) sono = setTimeout(() => { if (ctx && !emprestado && !vivos && ctx.state === 'running') ctx.suspend().catch(() => {}); }, 30000); }

  async function destravar() {
    const c = criar(); if (!c) return false;
    if (c.state !== 'running') { try { const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, c.sampleRate); s.connect(c.destination); s.start(0); } catch (e) { /* ok */ } try { await c.resume(); } catch (e) { return false; } }
    if (c.state === 'running') desarmar();
    cochilar(); return c.state === 'running';
  }
  /* o navegador só libera áudio depois de um gesto; ouve até conseguir e depois para */
  const GESTOS = ['pointerup', 'touchend', 'keydown', 'click']; let armado = false;
  const aoGesto = () => { if (ligado() || ctx) destravar(); };
  function armar() { if (armado) return; armado = true; GESTOS.forEach(g => document.addEventListener(g, aoGesto, { capture: true, passive: true })); }
  function desarmar() { if (!armado) return; armado = false; GESTOS.forEach(g => document.removeEventListener(g, aoGesto, { capture: true })); }

  function buffer(nome) {
    const chave = nome + (Math.random() * VARIACOES | 0); let b = prontos.get(chave);
    if (!b) { const y = amostras(nome, ctx.sampleRate, +chave.slice(-1) + 1); b = ctx.createBuffer(1, y.length, ctx.sampleRate); b.getChannelData(0).set(y); prontos.set(chave, b); }
    return b;
  }
  function soar(nome) {
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buffer(nome);
    s.playbackRate.value = Math.pow(2, (Math.random() - .5) * .5 / 12);      // no máximo um quarto de semitom para cada lado
    g.gain.value = db((Math.random() - .5) * 2.4 - 1.2);
    s.connect(g); g.connect(volume); vivos++;
    s.onended = () => { vivos--; s.disconnect(); g.disconnect(); cochilar(); }; s.start();
  }
  function vibrar(nome) {
    const r = RECEITAS[nome]; if (!r || !r.vibra || !CA.amb.android || CA.prefs.get('vibrar') === false || !navigator.vibrate) return false;
    try { return navigator.vibrate(r.vibra); } catch (e) { return false; }
  }
  function tocar(nome) {
    const r = RECEITAS[nome], agora = performance.now(); if (!r || document.hidden && nome !== 'chegou' && nome !== 'erro') return false;
    if (agora - (ultimo[nome] ?? -1e9) < r.folga) return false; ultimo[nome] = agora;
    vibrar(nome);
    if (!ligado() || vivos >= VOZES || (baixo && r.rotina)) return false;
    if (!criar() || !volume) return false;
    if (ctx.state === 'running') { try { soar(nome); return true; } catch (e) { return false; } }
    /* acordando: só toca se for rápido, porque som atrasado confunde mais do que silêncio */
    ctx.resume().then(() => { if (performance.now() - agora < 180 && ctx.state === 'running') soar(nome); }).catch(() => {});
    return true;
  }
  function suave(par, v, s = .05) { if (!par) return; const t = ctx.currentTime; try { par.gain.cancelScheduledValues(t); par.gain.setTargetAtTime(v, t, s); } catch (e) { par.gain.value = v; } }

  CA.sons = {
    tocar, destravar, vibrar, amostras,
    nomes: Object.keys(RECEITAS), receitas: RECEITAS, ganhoDe,
    ctx() { emprestado = true; clearTimeout(sono); return criar(); },
    devolver() { emprestado = false; cochilar(); },      // a voz terminou: o contexto pode cochilar de novo
    abaixar(sim) { baixo = !!sim; if (ctx) suave(duque, baixo ? db(-12) : 1, baixo ? .04 : .18); },
    get baixo() { return baixo; }
  };

  armar();
  /* aquece no apertar, para o som do soltar sair na hora */
  document.addEventListener('pointerdown', () => { if (ctx && ctx.state === 'suspended' && ligado()) ctx.resume().catch(() => {}); }, { capture: true, passive: true });
  document.addEventListener('click', e => { const b = e.target && e.target.closest && e.target.closest('[data-som]'); if (b && !b.disabled) tocar(b.dataset.som); });
  CA.bus.on('pref:volumeSons', v => { if (ctx) suave(volume, ganhoDe(v)); });
  CA.bus.on('pref:sons', v => { if (ctx) suave(volume, v ? ganhoDe(CA.prefs.get('volumeSons')) : 0); });
})(window.CA);
