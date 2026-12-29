/* Murmelyn: o que se vê da voz. A tela cheia (#voz), a legenda ao vivo, a pílula sobre o campo, a barra de ditado,
   a escolha de modo e voz, a seção Voz dos ajustes e os comandos. Quem conversa é conversa.js; aqui só se escuta o bus.

   CA.voz.tela: abrir()  minimizar()  fechar()  aberta()  minimizada()  escolher(ancora)   (modo e voz)
   Teclas na tela: espaço segurado fala, M liga e desliga o microfone, T escreve, Esc interrompe ou volta para o chat. */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el, V = CA.voz = CA.voz || {}, bus = CA.bus, doc = document;
  const G = () => window.Anima, C = () => V.conversa, ui = () => CA.ui, pref = k => CA.prefs.get('voz.' + k), por = (k, v) => CA.prefs.set('voz.' + k, v);
  let Tl = null, aberta = false, mini = false, tl = null, quadro = 0, relogio = 0, focoAntes = null, dicasCorte = 0, frase = '';
  const reduz = () => CA.amb.calmo || !G() || doc.hidden;

  /* ================= legenda =================
     Um texto só, que corre como um rolo. A linha da palavra atual fica parada na mesma altura e o que passou sobe e some. */
  class Legenda {
    constructor(janela) {
      this.janela = janela; this.fita = el('div.voz-fita', { 'aria-hidden': 'true' }); janela.append(this.fita);
      this.blocos = []; this.y = null; this.foco = null;
      if (window.ResizeObserver) { this.ro = new ResizeObserver(() => { this.y = null; this.foco && this.focar(this.foco, true); }); this.ro.observe(janela); }
    }
    bloco(quem, chave) {
      const u = this.blocos[this.blocos.length - 1]; if (u && u.quem === quem && u.chave === chave) return u;
      if (u && u.quem === 'aviso' && quem !== 'aviso') this.tirar(u);
      const b = { quem, chave, el: el('p.voz-fala', { class: 'voz-fala--' + quem }), frases: new Map(), palavras: [] };
      this.blocos.push(b); this.fita.append(b.el); this.podar(); return b;
    }
    tirar(b) { const i = this.blocos.indexOf(b); if (i >= 0) this.blocos.splice(i, 1); b.el.remove(); this.y = null; }
    /* o que a pessoa diz: palavras que mudam no meio do reconhecimento trocam no lugar, sem refazer a linha */
    pessoa(texto, final) {
      let b = this.blocos[this.blocos.length - 1]; if (!b || b.quem !== 'pessoa' || b.fechado) { if (!texto) return; b = this.bloco('pessoa', U.uid()); }
      const ws = texto.split(/\s+/).filter(Boolean);
      ws.forEach((w, i) => { const s = b.palavras[i]; if (s) { if (s.textContent !== w) s.textContent = w; } else { const n = el('span.voz-w.nova', { texto: w }); b.palavras.push(n); b.el.append(n, ' '); } });
      while (b.palavras.length > ws.length) { const s = b.palavras.pop(); s.nextSibling?.remove(); s.remove(); }
      if (!ws.length) return this.tirar(b);
      if (final) { b.fechado = true; b.el.classList.add('assentou'); }
      this.focar(b.palavras[b.palavras.length - 1]);
    }
    /* uma frase da IA entra inteira e apagada; as palavras acendem conforme a voz passa por elas */
    ia(turno, id, texto) {
      const b = this.bloco('ia', turno); let f = b.frases.get(id);
      if (!f) { f = { ws: [], lido: 0, el: el('span.voz-frase') }; b.frases.set(id, f); if (b.el.childNodes.length) b.el.append(' '); b.el.append(f.el); }   // uma linha própria por frase: a que chega não mexe na que está sendo lida
      const re = /\S+/g; re.lastIndex = f.lido; let m;
      while ((m = re.exec(texto))) {
        const u = f.ws[f.ws.length - 1];
        if (u && m.index === f.lido && f.lido > 0 && !/\s/.test(texto[f.lido - 1])) { u.el.textContent += m[0]; u.fim = re.lastIndex; }      // a palavra chegou em dois pedaços
        else { if (f.ws.length) f.el.append(' '); const n = el('span.voz-w.vem', { texto: m[0] }); f.el.append(n); f.ws.push({ el: n, ini: m.index, fim: re.lastIndex }); }
        f.lido = re.lastIndex;
      }
      if (f.ws.length && (!this.foco || !b.el.contains(this.foco))) this.focar(f.ws[0].el);
    }
    palavra(id, ate) {
      for (let i = this.blocos.length - 1; i >= 0 && i >= this.blocos.length - 3; i--) {
        const f = this.blocos[i].frases.get(id); if (!f) continue; let ult = null;
        for (const w of f.ws) { if (w.ini >= ate) break; if (!w.dita) { w.dita = true; w.el.classList.remove('vem'); } ult = w.el; }
        if (ult) this.focar(ult); return;
      }
    }
    /* interrompeu: o que não foi dito some da tela. O texto completo continua no chat. */
    cortar() {
      const b = this.blocos[this.blocos.length - 1]; if (!b || b.quem !== 'ia') return;
      for (const s of U.$$('.vem', b.el)) { s.classList.add('cortada'); }
      setTimeout(() => { for (const s of U.$$('.cortada', b.el)) { const v = s.previousSibling; if (v && v.nodeType === 3) v.remove(); s.remove(); } if (!b.el.textContent.trim()) this.tirar(b); }, CA.amb.calmo ? 0 : 260);
    }
    aviso(texto) { const u = this.blocos[this.blocos.length - 1]; if (u && u.quem === 'aviso') this.tirar(u); if (!texto) return; const b = this.bloco('aviso', U.uid()); b.el.textContent = texto; this.focar(b.el); }
    vazia() { return !this.blocos.some(b => b.quem !== 'aviso'); }
    focar(n, seco) {
      this.foco = n; const topo = n.offsetTop, alt = Math.min(n.offsetHeight, 60), y = Math.round(this.janela.clientHeight * .54 - topo - alt / 2);
      if (y === this.y) return; if (this.y == null || seco) this.semAnimar(y); else this.fita.style.setProperty('--sobe', y + 'px'); this.y = y;
    }
    semAnimar(y) { this.fita.classList.add('sem-anima'); this.fita.style.setProperty('--sobe', y + 'px'); void this.fita.offsetHeight; this.fita.classList.remove('sem-anima'); }
    /* guarda só o que ainda pode estar à vista */
    podar() {
      while (this.blocos.length > 5) { const b = this.blocos.shift(), prox = this.blocos[0], antes = prox.el.offsetTop; b.el.remove(); if (this.y != null) { this.y += antes - prox.el.offsetTop; this.semAnimar(this.y); } }
    }
    limpar() { this.blocos = []; this.foco = null; this.y = null; this.fita.replaceChildren(); }
    destruir() { this.ro?.disconnect(); }
  }

  /* ================= montar a tela ================= */
  function comando(icone, texto, fazer, classe) {
    const i = el('i', { 'aria-hidden': 'true' }, CA.icone(icone, 22)), s = el('span', { texto });
    const b = el('button.voz-cmd', { type: 'button', class: classe || '', onclick: fazer }, i, s); b.icone = n => i.replaceChildren(CA.icone(n, 22)); b.texto = t => { s.textContent = t; }; return b;
  }
  function montar() {
    if (Tl) return Tl; const raiz = U.$('#voz'); if (!raiz) return null; Tl = { raiz };
    raiz.setAttribute('role', 'dialog'); raiz.setAttribute('aria-modal', 'true'); raiz.setAttribute('aria-label', T('Conversa por voz')); raiz.tabIndex = -1;
    Tl.tinta = el('div.voz-tinta', { 'aria-hidden': 'true' }); Tl.papel = el('div.voz-papel', { 'aria-hidden': 'true' });
    Tl.modoNome = el('span'); Tl.modo = el('button.voz-modo', { type: 'button', onclick: () => escolher(Tl.modo) }, Tl.modoNome, CA.icone('seta-baixo', 16));
    Tl.tempo = el('span', { texto: '0:00' }); Tl.custo = el('span.voz-custo', { title: T('Estimativa do que esta conversa já custou') });
    Tl.min = ui().botaoIcone('encolher', T('Ver o chat enquanto fala'), () => { minimizar(); }, { tam: 'g', atalho: 'Esc', lado: 'baixo' });
    Tl.topo = el('header.voz-topo', Tl.modo, el('div.voz-tempo', { role: 'timer', 'aria-label': T('Tempo de conversa') }, Tl.tempo, Tl.custo), el('div.voz-topo-fim', Tl.min));
    Tl.gotaDentro = el('span.voz-gota-dentro'); Tl.gota = el('button.voz-gota', { type: 'button', dataset: { semAperto: '' } }, Tl.gotaDentro);
    Tl.palavra = el('span.voz-estado-palavra'); Tl.dica = el('span.voz-estado-dica'); Tl.estado = el('p.voz-estado', Tl.palavra, Tl.dica);
    Tl.janela = el('div.voz-legenda'); Tl.recado = el('div.voz-recado', { hidden: true, role: 'alert' });
    Tl.palco = el('div.voz-palco', Tl.gota, Tl.estado, Tl.janela, Tl.recado);
    Tl.campo = el('textarea', { rows: 1, placeholder: T('Escreva e eu respondo falando'), 'aria-label': T('Escrever durante a conversa por voz'), enterkeyhint: 'send', onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); mandar(); } } });
    Tl.form = el('form.voz-escrever', { hidden: true, onsubmit: e => { e.preventDefault(); mandar(); } }, Tl.campo, ui().botaoIcone('enviar', T('Enviar'), mandar));
    Tl.bEscrever = comando('teclado', T('Escrever'), () => escrever(Tl.form.hidden)); Tl.bEscrever.setAttribute('aria-pressed', 'false');
    Tl.bMudo = comando('microfone', T('Microfone'), () => { C().info().semMicrofone ? C().tentarDeNovo() : C().mudo(!C().mudo()); }); Tl.bMudo.setAttribute('aria-pressed', 'false');
    Tl.bCorta = comando('parar', T('Interromper'), () => { C().interromper(); }); Tl.bFim = comando('desligar', T('Encerrar'), () => C().encerrar(), 'voz-cmd--fim');
    Tl.cmds = el('nav.voz-comandos', { 'aria-label': T('Controles da voz') }, Tl.bEscrever, Tl.bMudo, Tl.bCorta, Tl.bFim);
    Tl.cena = el('div.voz-cena', Tl.topo, Tl.palco, Tl.form, Tl.cmds); raiz.replaceChildren(Tl.tinta, Tl.papel, Tl.cena);
    Tl.legenda = new Legenda(Tl.janela); ligarGota(); V.sala?.montar(Tl); return Tl;
  }
  function ligarGota() {
    let id = null; const g = Tl.gota;
    g.addEventListener('pointerdown', e => { if (e.button || id != null || !C().info().segurar) return; id = e.pointerId; try { g.setPointerCapture(id); } catch (x) { /* sem captura */ } g.classList.add('segurando'); C().segurar(true); });
    const solta = e => { if (e.pointerId !== id) return; id = null; g.classList.remove('segurando'); C().segurar(false); };
    g.addEventListener('pointerup', solta); g.addEventListener('pointercancel', solta); g.addEventListener('lostpointercapture', solta); g.addEventListener('contextmenu', e => e.preventDefault());
    g.addEventListener('click', () => { const i = C().info(), s = C().estado(); if (/^(falando|pensando)$/.test(s)) C().interromper(); else if (s === 'mudo' && !i.semMicrofone) C().mudo(false); else if (s === 'ouvindo' && !i.segurar) C().enviarJa(); });
  }
  function mandar() { const t = Tl.campo.value.trim(); if (!t) return; if (C().digitar(t) !== false) { Tl.campo.value = ''; CA.sons?.tocar?.('enviar'); } Tl.campo.focus(); }
  function escrever(sim) {
    Tl.form.hidden = !sim; Tl.raiz.classList.toggle('escrevendo', sim); Tl.bEscrever.setAttribute('aria-pressed', String(sim)); V.sala?.pintar(C().estado());
    if (sim) { CA.mov?.entrar?.(Tl.form, 'suave'); Tl.campo.focus(); } else { Tl.campo.value = ''; Tl.raiz.focus({ preventScroll: true }); }
  }

  /* ================= abrir e fechar =================
     A gota sai do botão, sobe para o meio e o papel se espalha atrás dela, com uma beirada de tinta. Fechar faz o caminho de volta. */
  const botaoDeVoz = () => CA.compositor?.elemento?.()?.querySelector('.cmp-agir') || null;
  function centro(n) { const r = n?.getBoundingClientRect?.(); return r && (r.width || r.height) ? { x: r.left + r.width / 2, y: r.top + r.height / 2, t: r.width } : { x: innerWidth / 2, y: innerHeight - 60, t: 36 }; }
  const raio = p => Math.ceil(Math.hypot(Math.max(p.x, innerWidth - p.x), Math.max(p.y, innerHeight - p.y))) + 4;
  function largar() { if (tl) { tl.kill(); tl = null; } if (Tl) G()?.set([Tl.tinta, Tl.papel, Tl.gota, Tl.topo, Tl.estado, Tl.janela, Tl.cmds, Tl.form], { clearProps: 'clipPath,transform,opacity,visibility' }); }
  function trancar(v) { const a = U.$('#app'); if (a) a.inert = v; }
  function abrir(origem) {
    if (!montar()) return; if (aberta) return; aberta = true;
    const p = centro(mini ? P?.gota : origem || botaoDeVoz()); const volta = mini; if (!volta) { focoAntes = doc.activeElement; Tl.legenda.limpar(); frase = ''; escrever(false); }
    largar(); Tl.raiz.hidden = false; trancar(true); tirarPilula(); mini = false;
    if (!Tl.g) Tl.g = new CA.Gota(Tl.gotaDentro, { tam: 0, estado: 'conectando', vivo: false }); pintar(); Tl.legenda.y = null; Tl.legenda.foco && Tl.legenda.focar(Tl.legenda.foco, true);
    Tl.raiz.focus({ preventScroll: true }); doc.addEventListener('keydown', aoTeclar); doc.addEventListener('keyup', aoSoltar); girar();
    if (reduz()) return;
    const R = raio(p), c = centro(Tl.gota), de = `circle(${Math.round(p.t / 2)}px at ${p.x}px ${p.y}px)`, ate = `circle(${R}px at ${p.x}px ${p.y}px)`, sai = CA.mov?.curvas?.sai || 'power3.out';
    tl = G().timeline({ defaults: { ease: sai }, onComplete: largar });
    tl.addLabel('mancha', 0).fromTo(Tl.tinta, { clipPath: de }, { clipPath: ate, duration: .56, ease: 'power2.inOut' }, 'mancha')
      .fromTo(Tl.papel, { clipPath: de }, { clipPath: ate, duration: .56, ease: 'power2.inOut' }, 'mancha+=.08')
      .fromTo(Tl.gota, { x: p.x - c.x, y: p.y - c.y, scale: Math.max(.08, p.t / Math.max(1, c.t)) }, { x: 0, y: 0, scale: 1, duration: .62 }, 'mancha+=.04')
      .addLabel('resto', .3).fromTo([Tl.estado, Tl.janela], { opacity: 0 }, { opacity: 1, duration: .24 }, 'resto')
      .fromTo(Tl.topo, { opacity: 0, y: -6 }, { opacity: 1, y: 0, duration: .28 }, 'resto').fromTo(Tl.cmds, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: .32 }, 'resto');
  }
  function recolher(alvo, fim) {
    const acabou = () => { largar(); Tl.raiz.hidden = true; Tl.g?.destruir(); Tl.g = null; fim?.(); };
    aberta = false; doc.removeEventListener('keydown', aoTeclar); doc.removeEventListener('keyup', aoSoltar); trancar(false); largar();
    if (reduz()) return acabou();
    const p = centro(alvo), c = centro(Tl.gota), R = raio(p), de = `circle(${R}px at ${p.x}px ${p.y}px)`, ate = `circle(0px at ${p.x}px ${p.y}px)`;
    tl = G().timeline({ onComplete: acabou });
    tl.to([Tl.topo, Tl.estado, Tl.janela, Tl.cmds, Tl.form], { opacity: 0, duration: .12, ease: 'none' }, 0)
      .to(Tl.gota, { x: p.x - c.x, y: p.y - c.y, scale: Math.max(.08, (alvo ? p.t : 20) / Math.max(1, c.t)), duration: .38, ease: CA.mov?.curvas?.sai || 'power3.out' }, .03)
      .fromTo(Tl.papel, { clipPath: de }, { clipPath: ate, duration: .36, ease: 'power2.inOut' }, .04).fromTo(Tl.tinta, { clipPath: de }, { clipPath: ate, duration: .36, ease: 'power2.inOut' }, .1);
  }
  function minimizar() {
    if (!aberta || !C().ligada()) return; if (C().estado() === 'erro') return C().encerrar();
    mini = true; porPilula(); recolher(P?.gota || botaoDeVoz()); CA.compositor?.focar && !CA.amb.toque && CA.compositor.focar();
    CA.ui?.anunciar?.(T('A conversa por voz continua. Você está de volta no chat.'));
  }
  function fechar() {
    cancelAnimationFrame(quadro); quadro = 0; clearTimeout(relogio); relogio = 0;
    if (mini) { mini = false; const p = P; P = null; if (p) { p.g?.destruir(); Promise.resolve(CA.mov?.sair?.(p.el, 'suave')).then(() => p.el.remove()); if (CA.amb.calmo) p.el.remove(); } return; }
    if (!aberta) return; const f = focoAntes; focoAntes = null; recolher(botaoDeVoz(), () => { if (f && f !== doc.body && f.isConnected) f.focus({ preventScroll: true }); });
  }

  /* ================= teclas ================= */
  const noTexto = t => t && t.matches?.('input,textarea,select,[contenteditable]');
  let espaco = false;
  function aoTeclar(e) {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || doc.querySelector('dialog[open],[role=menu]:not([hidden]),.menu')) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!Tl.form.hidden) return escrever(false); if (/^(falando|pensando)$/.test(C().estado())) return void C().interromper(); return minimizar(); }
    if (e.key === 'Tab') return girarFoco(e);
    if (noTexto(e.target)) return;
    if (e.key === ' ') {
      let teclado = false; try { teclado = e.target.matches?.('button') && e.target !== Tl.gota && e.target.matches(':focus-visible'); } catch (x) { /* seletor sem suporte */ }
      if (teclado) return; e.preventDefault(); if (e.repeat || espaco || C().modo() !== 'economica') return; espaco = true; Tl.gota.classList.add('segurando'); return C().segurar(true);
    }
    const k = e.key.toLowerCase(); if (e.repeat) return;
    if (k === 'm') { e.preventDefault(); Tl.bMudo.click(); } else if (k === 't') { e.preventDefault(); escrever(true); }
  }
  function aoSoltar(e) { if (e.key === ' ' && espaco) { e.preventDefault(); espaco = false; Tl.gota.classList.remove('segurando'); C().segurar(false); } }
  window.addEventListener('blur', () => { if (espaco) { espaco = false; Tl.gota.classList.remove('segurando'); C().segurar(false); } });
  function girarFoco(e) { const f = U.$$('button:not(:disabled),textarea', Tl.raiz).filter(n => !n.closest('[hidden]') && n.offsetParent !== null); if (!f.length) return; const a = doc.activeElement; if (e.shiftKey && (a === f[0] || a === Tl.raiz)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); } }

  /* ================= pintar o estado ================= */
  function palavraDe(s, motivo, i) {
    switch (s) {
      case 'conectando': return motivo === 'reconectando' ? T('Reconectando') : i.modo === 'tempo-real' ? T('Conectando') : T('Abrindo o microfone');
      case 'ouvindo': return motivo === 'transcrevendo' ? T('Entendendo') : i.segurar ? (i.segurando ? T('Ouvindo, solte para enviar') : T('Esperando você')) : T('Ouvindo');
      case 'pensando': return T('Pensando'); case 'falando': return T('Falando'); case 'interrompida': return T('Pode falar');
      case 'mudo': return i.semMicrofone ? T('Você escreve, eu respondo falando') : T('Microfone desligado'); case 'erro': return i.erro?.titulo || T('Parou'); default: return '';
    }
  }
  const NA_GOTA = { conectando: 'conectando', ouvindo: 'ouvindo', pensando: 'pensando', falando: 'falando', interrompida: 'ouvindo', mudo: 'mudo', erro: 'erro' };
  let motivoAtual = '', anunciado = '';
  function pintar() {
    if (!C()) return; const s = C().estado(), i = C().info(), palavra = palavraDe(s, motivoAtual, i), gota = s === 'ouvindo' && i.segurar && !i.segurando ? 'parada' : NA_GOTA[s] || 'parada';
    if (P) { P.g?.estado(gota); P.estado.textContent = palavra; P.mudo.icone(i.mudo ? 'microfone-mudo' : 'microfone'); P.mudo.rotular(i.mudo ? T('Ligar microfone') : T('Desligar microfone')); P.mudo.marcar(i.mudo); P.mudo.hidden = i.semMicrofone; P.fala.textContent = s === 'erro' ? i.erro?.texto || '' : frase; }
    if (!Tl || !aberta) return;
    Tl.raiz.dataset.estado = s; Tl.raiz.dataset.modo = i.modo; Tl.g?.estado(gota);
    const cortavel = s === 'falando' || s === 'pensando', vaiFalar = s === 'falando';
    if (Tl.palavra.textContent !== palavra) { Tl.palavra.textContent = palavra; CA.mov?.entrar?.(Tl.palavra, 'suave'); }
    Tl.dica.textContent = vaiFalar && dicasCorte < 3 ? (i.porVoz ? T('fale por cima para interromper') : T('toque na gota para interromper')) : '';
    Tl.estado.hidden = s === 'erro';
    Tl.gota.dataset.toque = cortavel || i.segurar || s === 'mudo' && !i.semMicrofone || s === 'ouvindo' ? 'sim' : 'nao';
    Tl.gota.setAttribute('aria-label', cortavel ? T('Interromper') : i.segurar ? T('Segurar para falar') : s === 'mudo' ? T('Ligar microfone') : s === 'ouvindo' ? T('Enviar o que eu falei') : palavra || T('Gota'));
    Tl.bCorta.disabled = !cortavel; Tl.bMudo.disabled = s === 'conectando' || s === 'erro'; Tl.bMudo.setAttribute('aria-pressed', String(!!i.mudo)); Tl.bMudo.icone(i.mudo || i.semMicrofone ? 'microfone-mudo' : 'microfone'); Tl.bMudo.texto(i.semMicrofone ? T('Usar voz') : T('Microfone'));
    Tl.bMudo.setAttribute('aria-label', i.semMicrofone ? T('Usar voz: tentar abrir o microfone') : T('Microfone desligado')); Tl.bEscrever.disabled = s === 'erro' || s === 'conectando' && !i.semMicrofone;
    const m = i.modo === 'tempo-real' ? i.motor?.nome || C().motorAtual()?.nome : CA.motor?.modelo?.()?.info?.nome; Tl.modoNome.textContent = (i.modo === 'tempo-real' ? T('Tempo real') : T('Econômica')) + (m ? ', ' + m : ''); Tl.modo.setAttribute('aria-label', T('Modo e voz: ') + Tl.modoNome.textContent + '. Trocar');
    recado(s === 'erro' ? i.erro : null);
    if (s === 'ouvindo' && Tl.legenda.vazia() && motivoAtual !== 'transcrevendo') { const n = String(CA.prefs.get('nome') || '').trim(); Tl.legenda.aviso(i.segurar ? (CA.amb.toque ? T('Segure a gota e fale.') : T('Segure espaço e fale.')) : n ? T`Pode falar, ${n}.` : T('Pode falar.')); }
    else if (s === 'mudo' && i.semMicrofone && Tl.legenda.vazia()) Tl.legenda.aviso(T('Escreva aqui embaixo. A resposta sai em voz alta.'));
    V.sala?.pintar(s, i);
  }
  const ACOES = {
    tentar: () => ui().botao({ texto: T('Tentar de novo'), tipo: 'principal', fazer: () => { C().tentarDeNovo(); } }), continuar: () => ui().botao({ texto: T('Continuar falando'), fazer: () => { C().continuar(); } }),
    escrever: () => ui().botao({ texto: T('Escrever e ouvir'), fazer: () => { C().soEscrever().then(() => aberta && escrever(true)); } }), fechar: () => ui().botao({ texto: T('Voltar para o chat'), tipo: 'quieto', fazer: () => { C().encerrar(); } }),
    chaves: () => ui().botao({ texto: T('Conectar uma chave'), tipo: 'principal', fazer: () => { C().encerrar(); abrirChaves(); } })
  };
  function abrirChaves() { const l = CA.ajustes.lista(), s = l.find(x => /^(chaves|provedores|conexoes)$/.test(x.id)); CA.casca?.abrirAjustes?.(s?.id); }
  function recado(e) {
    if (Tl.recadoDe === e) return; Tl.recadoDe = e; Tl.recado.hidden = !e; e ? Tl.raiz.dataset.recado = '' : delete Tl.raiz.dataset.recado; if (!e) return Tl.recado.replaceChildren();
    Tl.recado.replaceChildren(el('h2', { texto: e.titulo }), el('p', { texto: e.texto }), el('div.voz-recado-acoes', e.acoes.map(a => ACOES[a]?.())));
    CA.mov?.entrar?.(Tl.recado, 'suave');
  }

  /* um quadro por vez, só com a voz ligada: a gota visível segue o volume de quem está com a palavra */
  function girar() { cancelAnimationFrame(quadro); if (!C()?.ligada()) return; const f = () => { if (!C().ligada()) return void (quadro = 0); const n = C().nivel(); (aberta ? Tl?.g : P?.g)?.nivel(n); if (aberta) V.sala?.quadro(n); quadro = requestAnimationFrame(f); }; quadro = requestAnimationFrame(f); contar(); }
  function contar() {
    clearTimeout(relogio); const i = C().info(); if (!i.desde || !C().ligada()) return; const s = Math.floor((Date.now() - i.desde) / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, d = n => String(n).padStart(2, '0');
    if (Tl) { Tl.tempo.textContent = h ? `${h}:${d(m)}:${d(s % 60)}` : `${m}:${d(s % 60)}`; Tl.custo.textContent = i.usd > 0 ? U.usd(i.usd) : ''; }
    relogio = setTimeout(contar, 1000 - (Date.now() - i.desde) % 1000);
  }

  /* ================= pílula ================= */
  let P = null;
  function porPilula() {
    if (P) return; const g = el('span.voz-pilula-gota'), estado = el('span.voz-pilula-estado'), fala = el('span.voz-pilula-fala');
    P = { gota: g, estado, fala, mudo: ui().botaoIcone('microfone', T('Desligar microfone'), () => { C().mudo(!C().mudo()); }), };
    P.el = el('div.voz-pilula', { role: 'group', 'aria-label': T('Conversa por voz em andamento') }, el('button.voz-pilula-abrir', { type: 'button', 'aria-label': T('Voltar para a tela de voz'), onclick: () => abrir() }, g, el('span.voz-pilula-texto', estado, fala)),
      el('span.voz-pilula-fim', P.mudo, ui().botaoIcone('desligar', T('Encerrar a conversa por voz'), () => { C().encerrar(); })));
    encaixarPilula(); P.g = new CA.Gota(g, { tam: 30, vivo: false }); pintar();
  }
  function encaixarPilula() {
    if (!P) return; const doca = CA.compositor?.elemento?.()?.parentNode, solta = !doca || !!CA.casca?.vistaAtual?.(); P.el.classList.toggle('voz-pilula--solta', solta);
    solta ? (U.$('#principal') || doc.body).append(P.el) : doca.prepend(P.el);
  }
  function tirarPilula() { if (!P) return; P.g?.destruir(); P.el.remove(); P = null; }

  /* ================= ouvir o bus ================= */
  bus.on('voz:estado', e => {
    motivoAtual = e.motivo || '';
    if (e.estado === 'desligada') { fechar(); motivoAtual = ''; return; }
    if (e.estado === 'conectando' && !aberta && !mini) { const a = doc.activeElement; abrir(a && a !== doc.body && a.matches?.('button') && a.getBoundingClientRect().width ? a : null); avisarPermissao(); }
    if (e.estado === 'falando' && e.antes !== 'falando') dicasCorte++;
    pintar(); if (!quadro) girar();
    const fala = { ouvindo: T('Ouvindo'), mudo: T('Microfone desligado'), pensando: T('Pensando') }[e.estado]; if (fala && fala !== anunciado) { anunciado = fala; ui()?.anunciar?.(fala); }     // o texto falado não vai para o leitor de tela: ele falaria por cima
  });
  async function avisarPermissao() { const p = await V.audio?.permissao?.(); if (p === 'prompt' && C().estado() === 'conectando' && aberta && !C().info().semMicrofone) Tl.legenda.aviso(T('O navegador vai pedir o microfone. Escolha Permitir.')); }
  bus.on('voz:mostrar', () => { if (!aberta) abrir(); });
  bus.on('voz:pessoa', e => { frase = e.texto || frase; if (Tl) { if (e.texto && Tl.legenda.blocos.at(-1)?.quem === 'aviso') Tl.legenda.aviso(''); Tl.legenda.pessoa(e.texto, e.final); } if (P && e.texto) P.fala.textContent = e.texto; });
  bus.on('voz:ia', e => { frase = e.texto; Tl?.legenda.ia(e.turno, e.id, e.texto); if (P) P.fala.textContent = e.texto; });
  bus.on('voz:palavra', e => Tl?.legenda.palavra(e.id, e.ate));
  bus.on('voz:cortou', () => Tl?.legenda.cortar());
  bus.on('voz:recado', e => { if (aberta) ui()?.anunciar?.(e.texto); if (aberta && Tl.legenda.vazia()) Tl.legenda.aviso(e.texto); else ui()?.aviso?.(e.texto, { id: 'voz-recado' }); });
  bus.on('vista', () => encaixarPilula()); bus.on('modelo', () => pintar());

  /* ================= barra de ditado ================= */
  let B = null;
  function barraDitado() {
    if (B) return; const caixa = CA.compositor?.elemento?.(); if (!caixa) return;
    const onda = el('canvas.voz-onda', { 'aria-hidden': 'true' }), aviso = el('span.voz-ditado-aviso', { hidden: true }), tempo = el('span.voz-ditado-tempo', { texto: '0:00' }), D = V.ditado;
    B = { el: el('div.voz-ditado', { role: 'group', 'aria-label': T('Ditado') }, ui().botaoIcone('fechar', T('Cancelar ditado'), () => { D.cancelar(); CA.compositor.focar?.(); }), el('div.voz-ditado-meio', onda, aviso), tempo, ui().botaoIcone('certo', T('Usar o texto ditado'), () => { D.parar(); CA.compositor.focar?.(); }, { classe: 'voz-ditado-certo' })), aviso, onda };
    caixa.before(B.el); CA.mov?.entrar?.(B.el, 'suave'); const eu = B, niveis = []; let ult = 0, cor = '';
    const quadroOnda = agora => {
      if (B !== eu) return; eu.raf = requestAnimationFrame(quadroOnda); if (agora - ult < (CA.amb.calmo ? 200 : 50)) return; ult = agora;
      const s = Math.floor((Date.now() - (D.desde() || Date.now())) / 1000), t = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (tempo.textContent !== t) tempo.textContent = t;
      const mede = D.temNivel(); if (!eu.fixo) { const x = !mede && s >= 1; aviso.hidden = !x; onda.style.visibility = x ? 'hidden' : ''; if (x) aviso.textContent = T('Fale. O texto aparece no campo.'); } if (!mede) return;
      const L = onda.clientWidth, H = onda.clientHeight, k = Math.min(devicePixelRatio || 1, 2), x = onda.getContext('2d'); if (!L || !x) return;
      if (onda.width !== Math.round(L * k)) { onda.width = Math.round(L * k); onda.height = Math.round(H * k); } niveis.push(D.nivel()); const n = Math.ceil(L / 5); while (niveis.length > n) niveis.shift();
      cor = cor || getComputedStyle(onda).color; x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, L, H); x.fillStyle = cor;
      for (let i = 0; i < n; i++) { const v = niveis[niveis.length - n + i] || 0, h = Math.max(2, v * H * .92); x.fillRect(L - (n - i) * 5, (H - h) / 2, 2.5, h); }
    };
    B.raf = requestAnimationFrame(quadroOnda);
  }
  bus.on('voz:ditado', e => {
    if (e.ativo) { barraDitado(); if (B && 'transcrevendo' in e) { B.fixo = e.transcrevendo; B.aviso.hidden = !e.transcrevendo; B.onda.style.visibility = e.transcrevendo ? 'hidden' : ''; if (e.transcrevendo) B.aviso.textContent = T('Escrevendo o que você falou'); } return; }
    if (B) { cancelAnimationFrame(B.raf); B.el.remove(); B = null; }
  });

  /* ================= modo, voz e ajustes ================= */
  const usdMin = v => 'US$ ' + v.toLocaleString(CA.idioma.local, { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  const precoMotor = m => T`Perto de ${usdMin(m.precoMinuto)} por minuto` + (m.certeza === 'a confirmar' ? T(', a confirmar.') : '.');
  const MODOS = () => {
    const m = C().motorAtual();
    return [
      { valor: 'economica', nome: T('Econômica'), descricao: T('Responde com o modelo que você escolheu no chat. Ouvir e ler pelo navegador não custa nada.') },
      { valor: 'tempo-real', nome: T('Tempo real'), descricao: !m ? T('Não carregou neste navegador.') : (m.disponivel() ? T`A própria IA ouve e fala, com menos espera. Usa a sua chave do ${m.nome}. ${precoMotor(m)}` : T`A própria IA ouve e fala, com menos espera. Precisa de uma chave do Gemini, que tem cota grátis, ou da OpenAI.`), desligado: !m?.disponivel() }
    ];
  };
  /* Devolve {el, soltar}. Serve à folha rápida e aos ajustes; `vivo` = a conversa está aberta. */
  function painelVoz({ completo }) {
    const u = ui(), caixa = el('div'), soltos = []; let morto = false;
    const linha = (nome, controle, descricao, embaixo) => u.ajuste({ nome, descricao, controle, embaixo });
    const sel = (rotulo, opcoes, valor, aoMudar, extra) => u.selecao({ rotulo, rotuloOculto: true, opcoes, valor, aoMudar, ...extra });
    const tocarBotao = () => { const b = u.botao({ texto: T('Ouvir a voz'), icone: 'alto-falante', fazer: async () => { if (b.tocando) return V.calar(); b.tocando = true; b.texto(T('Parar')); V.audio.destravar(); V.testarVoz({}).then(r => { b.tocando = false; b.texto(T('Ouvir a voz')); if (r.erro && !morto) u.aviso(r.erro.mensagem || T('Esta voz não respondeu. Escolha outra.'), { tipo: 'erro' }); }); } }); return b; };

    /* ----- econômica: quem lê ----- */
    const vozSel = el('div'), leitores = () => V.leitores.lista().map(l => ({ valor: l.id, nome: l.nome, descricao: l.disponivel() ? l.custo : l.falta?.() || T('Precisa de uma chave. ') + (l.custo || ''), desligado: !l.disponivel(), nota: l.cors === 'incerto' ? T('a confirmar') : null }));
    async function pintarVozes() {
      const l = V.leitores.atual(); if (!l) return vozSel.replaceChildren(el('p.voz-dica', { texto: T('Este navegador não tem voz para ler. Conecte o Gemini ou o ElevenLabs.') }));
      let vs = []; try { vs = await l.vozes(); } catch (e) { /* sem lista: usa a padrão */ } if (morto) return;
      const atual = V.vozEscolhida(l.id) || vs[0]?.id;
      vozSel.replaceChildren(vs.length ? sel(T('Voz'), vs.map(v => ({ valor: v.id, nome: v.nome, descricao: v.nota })), atual, v => { V.definirVoz(l.id, v); }) : el('p.voz-dica', { texto: T('Usando a voz padrão.') }));
    }
    const autoLeitor = () => V.leitores.automatico(), autoOuvinte = () => V.ouvintes.automatico();
    const lerCom = () => sel(T('Ler com'), () => [{ valor: 'auto', nome: T('Automático'), descricao: autoLeitor() ? T('Agora: ') + autoLeitor().nome : '' }, ...leitores()], pref('leitor'), v => { por('leitor', v); pintarVozes(); contas(); });
    const ouvirCom = () => sel(T('Ouvir com'), () => [{ valor: 'auto', nome: T('Automático'), descricao: autoOuvinte() ? T('Agora: ') + autoOuvinte().nome : T('Nada disponível') }, ...V.ouvintes.lista().map(o => ({ valor: o.id, nome: o.nome, descricao: o.disponivel() ? o.custo : (o.provChave ? T('Precisa de uma chave. ') : T('Este navegador não tem. ')) + (o.custo || ''), desligado: !o.disponivel(), nota: o.cors === 'incerto' ? T('a confirmar') : null }))], pref('ouvinte'), v => { por('ouvinte', v); contas(); });
    const dl = el('dl.voz-contas');
    function contas() {
      const o = V.ouvintes.atual(), l = V.leitores.atual(), m = CA.motor?.modelo?.(), p = m?.info?.preco;
      dl.replaceChildren(...[[T('Ouvir'), o ? `${o.nome}. ${o.custo || ''}` : T('Nada disponível neste navegador.')], [T('Responder'), m?.info || m?.modelo ? `${m.info?.nome || m.modelo}. ` + (m.info?.gratis ? T('Tem uso grátis.') : p ? T`US$ ${U.num(p.entrada, 2)} por milhão de tokens de entrada e US$ ${U.num(p.saida, 2)} de saída.` : T('Preço não informado.')) : T('Falta escolher um modelo.')], [T('Ler'), l ? `${l.nome}. ${l.custo || ''}` : T('Nada disponível neste navegador.')]].map(([a, b]) => el('div', el('dt', { texto: a }), el('dd', { texto: b.trim() }))));
    }
    const vel = () => u.deslizante({ rotulo: T('Velocidade'), rotuloOculto: true, min: .5, max: 2, passo: .05, padrao: 1, formato: v => U.num(v, 2) + 'x', valor: pref('velocidade'), aoMudar: v => por('velocidade', v) });

    const tom = () => u.deslizante({ rotulo: T('Tom'), rotuloOculto: true, min: .8, max: 1.2, passo: .02, padrao: 1, formato: v => v === 1 ? T('Normal') : (v > 1 ? '+' : '−') + Math.round(Math.abs(v - 1) * 100) + '%', valor: pref('tom'), aoMudar: v => por('tom', v) }), ler = el('div', lerCom());

    /* ----- tempo real ----- */
    const vivoCaixa = el('div.grupo-linhas');
    async function pintarMotor() {
      const l = V.tempoReal?.motores?.() || [], m = C().motorAtual(); if (!m) return vivoCaixa.replaceChildren(el('p.voz-dica', { texto: T('A voz em tempo real não carregou.') })); const e = C().escolhas(m);
      const guarda = (k, id) => por(k, { ...(pref(k) || {}), [m.id]: id }), vozes = vs => sel(T('Voz'), vs.map(v => ({ valor: v.id, nome: v.nome, descricao: v.descricao })), C().escolhas({ ...m, vozes: vs }).voz, v => guarda('motorVoz', v)), vz = el('div', vozes(m.vozes));
      vivoCaixa.replaceChildren(
        linha(T('Serviço'), sel(T('Serviço'), l.map(x => ({ valor: x.id, nome: x.nome, descricao: x.disponivel() ? precoMotor(x) : x.motivo(), desligado: !x.disponivel() })), m.id, v => { por('motor', v); pintarMotor(); }), m.resumo),
        linha(T('Modelo'), sel(T('Modelo'), m.modelos.map(x => ({ valor: x.id, nome: x.nome, descricao: T`US$ ${U.num(x.precos.ouvindo, 3)} por minuto ouvindo, US$ ${U.num(x.precos.falando, 3)} falando` })), e.modelo, v => guarda('motorModelo', v))),
        linha(T('Voz'), vz), el('p.voz-dica', { texto: T('O preço é uma média para uma conversa meio a meio. Conversas longas saem mais caras, porque o histórico vai de novo a cada resposta.') }));
      if (m.disponivel()) { const vs = await V.tempoReal.carregarVozes(m.id).catch(() => null); if (!morto && vs?.length && vs.length !== m.vozes.length) vz.replaceChildren(vozes(vs)); }
    }

    const gEco = u.grupo({ titulo: T('Voz que lê'), filhos: [...(V.neural ? [V.neural.linha(soltos, () => { ler.replaceChildren(lerCom()); pintarVozes(); contas(); })] : []), linha(T('Ler com'), ler), linha(T('Voz'), el('div.voz-par', vozSel, tocarBotao())), linha(T('Velocidade'), vel()), linha(T('Tom'), tom(), T('Mais grave ou mais agudo. Vale para a voz realista e a do navegador.')), ...(completo ? [linha(T('Volume'), u.deslizante({ rotulo: T('Volume'), rotuloOculto: true, min: 0, max: 100, passo: 5, formato: v => v + '%', valor: pref('volume'), aoMudar: v => por('volume', v) }))] : [dl])] });
    const gVivo = u.grupo({ titulo: T('Tempo real'), filhos: [] }); gVivo.querySelector('.grupo-linhas').replaceWith(vivoCaixa);
    const mostrar = () => { if (completo) return; const t = pref('modo') === 'tempo-real' && C().motorAtual()?.disponivel(); gEco.hidden = t; gVivo.hidden = !t; };
    const modo = u.escolha({ rotulo: T('Modo'), rotuloOculto: true, opcoes: MODOS(), valor: C().motorAtual()?.disponivel() ? pref('modo') : 'economica', aoMudar: v => { por('modo', v); mostrar(); } });
    contas(); pintarVozes(); pintarMotor(); mostrar();
    if (!completo) { caixa.append(modo, gEco, gVivo); return { el: caixa, soltar: fim }; }

    /* ----- ajustes completos ----- */
    const s = C().situacao(); if (!s.ok) caixa.append(el('div.voz-situacao', { role: 'note' }, el('b', { texto: s.titulo }), el('p', { texto: s.texto })));
    const mic = testeMicrofone(soltos, sel);
    caixa.append(
      u.grupo({ titulo: T('Conversa'), filhos: [
        linha(T('Modo'), modo, null, true),
        ...(V.estilos ? [linha(T('Jeito da conversa'), sel(T('Jeito da conversa'), V.estilos.lista().map(x => ({ valor: x.id, nome: x.nome, descricao: x.descricao })), V.estilos.atual().id, v => V.estilos.definir(v)), T('Também dá para pedir falando: "modo professor", "mais devagar", "repete".')),
          linha(T('Tamanho das respostas'), u.escolha({ rotulo: T('Tamanho das respostas'), rotuloOculto: true, opcoes: [{ valor: 'curta', nome: T('Curtas') }, { valor: 'normal', nome: T('Normais') }, { valor: 'detalhada', nome: T('Detalhadas') }], valor: pref('tamanho'), aoMudar: v => por('tamanho', v) }), null, true)] : []),
        linha(T('Quando você faz uma pausa'), u.escolha({ rotulo: T('Quando você faz uma pausa'), rotuloOculto: true, opcoes: [{ valor: 'rapido', nome: T('Responder rápido') }, { valor: 'normal', nome: T('Esperar um pouco') }, { valor: 'calmo', nome: T('Esperar mais') }], valor: pref('pausa'), aoMudar: v => por('pausa', v) }), T('Se a frase termina em "e", "mas" ou vírgula, a espera aumenta sozinha.'), true),
        u.interruptor({ rotulo: T('Estou de fone'), descricao: T('Sem o som saindo da caixa, dá para interromper a IA falando mais baixo.'), valor: pref('fone'), aoMudar: v => por('fone', v) }),
        u.interruptor({ rotulo: T('Segurar para falar'), descricao: T('O microfone só ouve enquanto você segura espaço ou a gota. Vale para o modo Econômica.'), valor: pref('segurar'), aoMudar: v => por('segurar', v) }),
        u.interruptor({ rotulo: T('Perguntar se ainda estou aí'), descricao: T('Uma vez, depois de 40 segundos sem fala.'), valor: pref('lembrete'), aoMudar: v => por('lembrete', v) }),
        linha(T('Desligar sozinha'), sel(T('Desligar sozinha'), [{ valor: 2, nome: T('Depois de 2 minutos') }, { valor: 5, nome: T('Depois de 5 minutos') }, { valor: 15, nome: T('Depois de 15 minutos') }, { valor: 0, nome: T('Nunca') }], pref('pararSozinha'), v => por('pararSozinha', v)), T('Fecha o microfone quando ninguém fala.'))] }),
      gEco,
      u.grupo({ titulo: T('Quem ouve você'), filhos: [
        linha(T('Ouvir com'), ouvirCom()),
        linha(T('Idioma'), sel(T('Idioma'), IDIOMAS.map(([valor, nome]) => ({ valor, nome })), pref('idioma'), v => { por('idioma', v); pintarVozes(); })),
        ...mic,
        u.interruptor({ rotulo: T('Pontuação falada no ditado'), descricao: T('Diga "vírgula", "ponto final", "ponto de interrogação" ou "nova linha".'), valor: pref('pontuacao'), aoMudar: v => por('pontuacao', v) })] }),
      gVivo, u.grupo({ titulo: T('O que o modo Econômica usa agora'), filhos: [dl] }));
    soltos.push(bus.on('chaves', () => { contas(); pintarVozes(); pintarMotor(); }));
    function fim() { morto = true; soltos.forEach(f => f()); if (!C().ligada()) V.calar?.(); }
    return { el: caixa, soltar: fim };
  }
  const IDIOMAS = [['pt-BR', T('Português do Brasil')], ['pt-PT', T('Português de Portugal')], ['en-US', T('Inglês (Estados Unidos)')], ['en-GB', T('Inglês (Reino Unido)')], ['es-ES', T('Espanhol (Espanha)')], ['es-419', T('Espanhol (América Latina)')], ['fr-FR', T('Francês')], ['it-IT', T('Italiano')], ['de-DE', T('Alemão')], ['ja-JP', T('Japonês')]];

  function testeMicrofone(soltos, sel) {
    const u = ui(), A = V.audio, lista = el('div'), trilho = el('div.voz-medidor-trilho', { role: 'meter', 'aria-label': T('Volume do microfone'), 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0 }, el('i')), dito = el('p.voz-dica', { hidden: true, role: 'status' }); let raf = 0, desde = 0, maior = 0;
    const listar = async () => { const l = await A.dispositivos(); const nomes = l.length ? l : [{ id: '', nome: T('Padrão do sistema') }]; if (!nomes.some(x => x.id === '')) nomes.unshift({ id: '', nome: T('Padrão do sistema') }); lista.replaceChildren(sel(T('Microfone'), nomes.map(d => ({ valor: d.id, nome: d.nome })), pref('microfone') || '', async v => { try { A.aberto() ? await A.trocar(v) : por('microfone', v); maior = 0; desde = performance.now(); } catch (e) { u.aviso(e.mensagem || T('Este microfone não abriu.'), { tipo: 'erro' }); } })); };
    const parar = () => { if (!raf) return; cancelAnimationFrame(raf); raf = 0; trilho.style.setProperty('--nivel', 0); trilho.setAttribute('aria-valuenow', 0); b.texto(T('Testar')); dito.hidden = true; if (!C().ligada() && !V.ditado.ativo()) A.fechar(); };
    const andar = () => {
      raf = requestAnimationFrame(andar); const n = A.nivel(); maior = Math.max(maior, n); trilho.style.setProperty('--nivel', n.toFixed(3)); const p = String(Math.round(n * 100)); if (Math.abs(p - trilho.getAttribute('aria-valuenow')) > 9) trilho.setAttribute('aria-valuenow', p);
      if (performance.now() - desde > 2500) { const t = maior > .3 ? T('Estou ouvindo você.') : maior > .1 ? T('O som está baixo. Chegue mais perto ou aumente o volume do microfone no sistema.') : T('Não chegou som nenhum. Confira se este é o microfone certo.'); if (dito.textContent !== t) dito.textContent = t; dito.hidden = false; }
    };
    const b = u.botao({ texto: T('Testar'), icone: 'microfone', fazer: async () => { if (raf) return parar(); if (C().ligada()) return u.aviso(T('Encerre a conversa por voz para testar o microfone.')); try { A.destravar(); await A.abrir(); } catch (e) { return void u.aviso(C().descrever(e).texto, { tipo: 'erro', ms: 12000 }); } b.texto(T('Parar')); desde = performance.now(); maior = 0; dito.textContent = T('Fale alguma coisa.'); dito.hidden = false; listar(); andar(); } });
    listar(); soltos.push(parar, bus.on('voz:dispositivos', listar));
    return [u.ajuste({ nome: T('Microfone'), controle: lista }), u.ajuste({ nome: T('Teste do microfone'), descricao: T('O som não é gravado nem enviado.'), controle: el('div.voz-medidor', b, trilho), embaixo: true }), dito];
  }

  /* folha rápida, aberta de dentro da conversa ou pelo comando */
  let folha = null;
  function escolher() {
    if (folha) return; const vivo = C().ligada(), eraMudo = C().mudo(), antes = JSON.stringify(['modo', 'motor', 'motorModelo', 'motorVoz'].map(pref)), modoAntes = C().modo();
    if (vivo && !eraMudo) C().mudo(true); const p = painelVoz({ completo: false });
    folha = ui().dialogo({ titulo: T('Modo e voz'), descricao: vivo && !eraMudo ? T('O microfone fica desligado enquanto você escolhe.') : null, corpo: p.el, largura: 'm', acoes: [{ texto: T('Todos os ajustes de voz'), tipo: 'quieto', fazer: () => { if (C().ligada() && aberta) minimizar(); setTimeout(() => CA.casca?.abrirAjustes?.('voz'), 60); } }, { texto: T('Pronto'), tipo: 'principal' }],
      aoFechar: () => { folha = null; p.soltar(); if (!C().ligada()) return; const novo = pref('modo') === 'tempo-real' && C().motorAtual()?.disponivel() ? 'tempo-real' : 'economica', mudou = JSON.stringify(['modo', 'motor', 'motorModelo', 'motorVoz'].map(pref)) !== antes; V.calar();
        if (mudou && (novo !== modoAntes || novo === 'tempo-real')) { if (!eraMudo) C().mudo(false); C().reabrir(novo); } else if (vivo && !eraMudo) C().mudo(false); if (aberta) Tl.raiz.focus({ preventScroll: true }); } });
  }

  CA.ajustes.registrar({ id: 'voz', nome: T('Voz'), icone: 'onda', ordem: 40, descricao: T('Como o Murmelyn ouve você e lê as respostas.'), montar(caixa) { const p = painelVoz({ completo: true }); caixa.append(p.el); return p.soltar; } });

  /* ================= comandos ================= */
  const cmd = o => CA.comandos.registrar({ grupo: T('Voz'), ...o });
  cmd({ id: 'voz-conversar', nome: T('Conversar por voz'), icone: 'onda', atalho: 'alt+v', quando: () => !C()?.ligada(), fazer: () => C().iniciar() });
  cmd({ id: 'voz-ditar', nome: T('Ditar no campo'), icone: 'microfone', atalho: 'alt+r', quando: () => !C()?.ligada() && !!CA.compositor, fazer: () => { const b = U.$('.cmp-mic'); b ? b.click() : V.ditado.iniciar(e => CA.compositor.definirTexto(e.texto)); } });
  cmd({ id: 'voz-mudo', nome: T('Ligar ou desligar o microfone'), icone: 'microfone-mudo', quando: () => !!C()?.ligada(), fazer: () => C().mudo(!C().mudo()) });
  cmd({ id: 'voz-interromper', nome: T('Interromper a fala'), icone: 'parar', quando: () => /^(falando|pensando)$/.test(C()?.estado()), fazer: () => C().interromper() });
  cmd({ id: 'voz-tela', nome: T('Voltar para a tela de voz'), icone: 'onda', quando: () => mini, fazer: () => abrir() });
  cmd({ id: 'voz-encerrar', nome: T('Encerrar a conversa por voz'), icone: 'desligar', quando: () => !!C()?.ligada(), fazer: () => C().encerrar() });
  cmd({ id: 'voz-modo', nome: 'Trocar modo e voz', icone: 'interruptor', fazer: () => escolher() });
  cmd({ id: 'voz-ajustes', nome: T('Ajustes de voz e microfone'), icone: 'ajustes', fazer: () => CA.casca?.abrirAjustes?.('voz') });

  V.tela = { abrir, minimizar, fechar, escolher, aberta: () => aberta, minimizada: () => mini, _T: () => Tl, _P: () => P, Legenda };
})(window.CA);
