/* Murmelyn: marcar. Tocar num ponto ou circular uma área do que está na tela e pedir a mudança ali.
   A IA recebe a foto com as marcas e, em texto, onde cada uma está: milímetros na peça, elemento na página, lugar na imagem.

   CA.marcar.ligar(alvo, {
     foto: async () => canvas | null      o que está embaixo das marcas, sem elas
     explicar: async marcas => [texto]    uma linha por marca; marca = {n, tipo:'ponto'|'area', pts:[[x,y]] em px do alvo, ancoras}
     enviar: async ({texto, partes})      padrão: manda na conversa atual
     fixar(x, y, solta) -> âncora | null (com solta, ponto fora do objeto volta com fora: true, só para o traço ficar inteiro), onde(âncora) -> [x, y]     a marca gruda no objeto e acompanha quando ele gira
     realce: async (x, y) -> {x, y, l, a, nome} | null        mostra o que está sob o dedo antes de marcar
     girar: true, lugar, aoSair })  -> {sair(), repintar()} */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el, ui = () => CA.ui; let ligado = null;
  const fechadoEm = pts => { let a = 0; for (let i = 0; i < pts.length; i++) { const [x, y] = pts[i], [p, q] = pts[(i + 1) % pts.length]; a += x * q - p * y; } return Math.abs(a / 2); };
  const meio = pts => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]; };
  const dentro = (x, y, l) => { let d = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const [a, b] = l[i], [p, q] = l[j]; if ((b > y) !== (q > y) && x < (p - a) * (y - b) / (q - b) + a) d = !d; } return d; };
  const cor = () => getComputedStyle(document.documentElement).getPropertyValue('--marca').trim() || '#d9572b';

  function ligar(alvo, op = {}) {
    ligado?.sair(); const marcas = []; let traco = null, n = 0, girando = false, rq = 0, enviando = false, vRealce = 0;
    const tela = el('canvas.mk-tela'), pinos = el('div.mk-pinos', { 'aria-hidden': 'true' }), sombra = el('div.mk-realce', { hidden: true }, el('span')), chapa = el('div.mk-chapa', { tabindex: 0, role: 'application', 'aria-label': T('Toque num ponto ou circule uma área') }, tela, sombra, pinos), x = tela.getContext('2d');
    const campo = ui().campo({ rotulo: T('O que mudar aqui'), rotuloOculto: true, lugar: op.lugar || T('O que mudar aqui?'), aoEnter: () => mandar() }), btV = ui().botaoIcone('desfazer', T('Tirar a última marca'), () => { const m = marcas.pop(); m?.pino.remove(); estado(); pintar(); }, { tam: 'p' }), btG = op.girar ? ui().botaoIcone('sincronizar', T('Girar sem perder as marcas'), () => { girando = !girando; btG.setAttribute('aria-pressed', String(girando)); raiz.classList.toggle('girando', girando); }, { tam: 'p' }) : null, btE = ui().botao({ texto: T('Pedir'), icone: 'enviar', tipo: 'principal', tam: 'p', fazer: () => mandar() }), dica = el('span.mk-dica', { role: 'status' });
    const barra = el('div.mk-barra', el('div.mk-linha', dica, btG, btV, ui().botaoIcone('fechar', T('Parar de marcar'), () => sair(), { tam: 'p' })), el('div.mk-linha.mk-pede', campo, btE)), raiz = el('div.mk', chapa, barra); alvo.append(raiz); if (getComputedStyle(alvo).position === 'static') alvo.classList.add('mk-solto'); alvo.classList.add('mk-dono');
    const onde = m => m.ancoras && op.onde ? m.ancoras.map(a => a && op.onde(a)).filter(Boolean) : m.pts, lugar = e => { const r = chapa.getBoundingClientRect(), k = r.width / (chapa.offsetWidth || 1) || 1; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
    const estado = () => { btV.disabled = !marcas.length; btE.disabled = !marcas.length || enviando; barra.classList.toggle('tem', marcas.length > 0); dica.textContent = marcas.length ? (marcas.length === 1 ? T('1 marca. Marque mais ou peça a mudança.') : T`${marcas.length} marcas. Use os números no pedido.`) : T('Toque num ponto ou circule uma área'); };

    function risco(c, pts, w, fim) { if (pts.length < 2) return; c.beginPath(); c.moveTo(...pts[0]); for (let i = 1; i < pts.length - 1; i++) c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); c.lineTo(...pts.at(-1)); if (fim) { c.closePath(); c.globalAlpha = .14; c.fill(); c.globalAlpha = 1; } c.lineWidth = w + 3; c.strokeStyle = 'rgba(255,255,255,.85)'; c.stroke(); c.lineWidth = w; c.strokeStyle = c.fillStyle; c.stroke(); }
    function desenhar(c, comPino) {
      c.lineCap = c.lineJoin = 'round'; c.fillStyle = cor(); for (const m of marcas) { const p = onde(m); if (!p.length) continue; if (m.tipo === 'area') risco(c, p, 2.5, true); if (comPino) { const [a, b] = m.tipo === 'ponto' ? p[0] : m.canto(p); c.beginPath(); c.arc(a, b, 12, 0, 7); c.fillStyle = '#fff'; c.fill(); c.beginPath(); c.arc(a, b, 10, 0, 7); c.fillStyle = cor(); c.fill(); c.fillStyle = '#fff'; c.font = '700 12px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(m.n), a, b + .5); c.fillStyle = cor(); } }
      if (traco && !comPino) risco(c, traco, 2.5, false);
    }
    function pintar() { rq = 0; const d = Math.min(window.devicePixelRatio || 1, 2), l = chapa.clientWidth, a = chapa.clientHeight; if (!l) return; if (tela.width !== Math.round(l * d) || tela.height !== Math.round(a * d)) { tela.width = Math.round(l * d); tela.height = Math.round(a * d); } x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, l, a); desenhar(x, false); for (const m of marcas) { const p = onde(m), q = p.length && (m.tipo === 'ponto' ? p[0] : m.canto(p)); m.pino.hidden = !q; if (q) m.pino.style.translate = `${q[0]}px ${q[1]}px`; } }
    const pedir = () => { rq ||= requestAnimationFrame(pintar); };

    function marcar(tipo, pts) {
      const m = { n: marcas.length + 1, tipo, pts, canto: p => p.reduce((q, k) => k[1] - k[0] * .2 < q[1] - q[0] * .2 ? k : q) }; if (op.fixar) { const l = tipo === 'ponto' ? pts : pts.filter((_, i) => i % Math.max(1, Math.floor(pts.length / 48)) === 0); m.ancoras = l.map(([a, b]) => op.fixar(a, b, tipo === 'area')); if (!m.ancoras.some(a => a && !a.fora)) { dica.textContent = T('Aí não tem nada. Marque em cima do objeto.'); CA.mov?.erro?.(barra); return; } if (tipo === 'ponto') m.ancoras = [m.ancoras[0]]; }
      m.pino = el('span.mk-pino', String(m.n)); pinos.append(m.pino); marcas.push(m); CA.casca?.vibrar?.(8); estado(); pintar(); if (!CA.amb.toque) campo.entrada.focus({ preventScroll: true });
    }
    chapa.addEventListener('pointerdown', e => { if (e.button > 0 || traco || girando) return; e.preventDefault(); chapa.setPointerCapture?.(e.pointerId); traco = [lugar(e)]; traco.id = e.pointerId; sombra.hidden = true; });
    chapa.addEventListener('pointermove', e => {
      if (traco && e.pointerId === traco.id) { for (const q of e.getCoalescedEvents?.() || [e]) { const p = lugar(q), u = traco.at(-1); if (Math.hypot(p[0] - u[0], p[1] - u[1]) > 2) traco.push(p); } return pedir(); }
      if (op.realce && !traco && e.pointerType === 'mouse' && !girando) { const eu = ++vRealce, [a, b] = lugar(e); Promise.resolve(op.realce(a, b)).then(r => { if (eu !== vRealce || traco || !ligado) return; sombra.hidden = !r; if (r) { Object.assign(sombra.style, { translate: `${r.x}px ${r.y}px`, width: r.l + 'px', height: r.a + 'px' }); sombra.firstChild.textContent = r.nome || ''; } }).catch(() => {}); }
    });
    const solta = e => { if (!traco || e.pointerId !== traco.id) return; const p = traco; traco = null; if (e.type === 'pointercancel') return pedir(); const xs = p.map(q => q[0]), ys = p.map(q => q[1]), tam = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)); tam < 9 || p.length < 5 ? marcar('ponto', [p[0]]) : marcar('area', p); pedir(); };
    chapa.addEventListener('pointerup', solta); chapa.addEventListener('pointercancel', solta); chapa.addEventListener('pointerleave', () => { vRealce++; sombra.hidden = true; });
    /* sem mouse nem dedo: as setas andam com a mira e Enter marca */
    let mira = null; chapa.addEventListener('keydown', e => { const d = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key]; if (d) { mira ||= [chapa.clientWidth / 2, chapa.clientHeight / 2]; mira = [U.limitar(mira[0] + d[0], 0, chapa.clientWidth), U.limitar(mira[1] + d[1], 0, chapa.clientHeight)]; pintar(); x.beginPath(); x.arc(...mira, 9, 0, 7); x.lineWidth = 2; x.strokeStyle = cor(); x.stroke(); e.preventDefault(); } else if (e.key === 'Enter' && mira) { marcar('ponto', [mira.slice()]); e.preventDefault(); } });
    raiz.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); sair(); } });

    async function mandar() {
      if (enviando || !marcas.length) return; const t = campo.valor.trim(); if (!t) { campo.entrada.focus(); return CA.mov?.erro?.(campo); } if (CA.motor.gerando()) return ui().aviso(T('Espere a resposta terminar ou pare antes de pedir outra mudança.')); enviando = true; estado();
      try {
        const linhas = await op.explicar?.(marcas.map(m => ({ ...m, vista: onde(m) }))) || [], partes = []; const base = op.foto ? await op.foto() : null;
        if (base) { const k = Math.min(1.6, 1500 / Math.max(chapa.clientWidth, chapa.clientHeight)), c = document.createElement('canvas'); c.width = Math.round(chapa.clientWidth * k); c.height = Math.round(chapa.clientHeight * k); const g = c.getContext('2d'); g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--fundo').trim() || '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(base, 0, 0, c.width, c.height); g.scale(k, k); desenhar(g, true); partes.push({ tipo: 'imagem', mime: 'image/jpeg', nome: T('Marcas') + '.jpg', dados: c.toDataURL('image/jpeg', .9).split(',')[1], largura: c.width, altura: c.height }); }
        const texto = `A pessoa marcou ${marcas.length === 1 ? 'um lugar' : marcas.length + ' lugares'} na tela para mostrar onde quer a mudança. Os números são os das marcas${base ? ' na imagem' : ''}. Mude só o que ela pediu nesses lugares.\n\n` + marcas.map((m, i) => `Marca ${m.n} (${m.tipo === 'ponto' ? 'um ponto' : 'uma área circulada'}): ${linhas[i] || 'sem descrição'}`).join('\n'); partes.push({ tipo: 'arquivo', mime: 'text/plain', nome: T('Onde marquei') + '.txt', texto, tamanho: texto.length });
        const pedido = { texto: t, partes }; sair(); await (op.enviar ? op.enviar(pedido) : (CA.casca.mostrarConversa(), CA.motor.enviar(pedido)));
      } catch (e) { console.warn('[marcar]', e); ui().aviso(T('Não consegui preparar as marcas. Tente de novo.'), { tipo: 'erro' }); enviando = false; estado(); }
    }
    function sair() { if (ligado !== eu) return; ligado = null; cancelAnimationFrame(rq); ob.disconnect(); alvo.classList.remove('mk-dono', 'mk-solto'); raiz.classList.add('sai'); setTimeout(() => raiz.remove(), CA.amb.calmo ? 0 : 160); op.aoSair?.(); }
    const ob = new ResizeObserver(pedir); ob.observe(chapa); const eu = ligado = { sair, repintar: pedir, marcas, marcar, campo, mandar }; estado(); CA.mov?.entrar?.(barra, 'suave'); ui().anunciar(T('Toque num ponto ou circule uma área')); return eu;
  }

  /* imagem: lugar em porcentagem, que vale para qualquer tamanho */
  function naImagem(src, { enviar } = {}) {
    const img = el('img', { src, alt: '', draggable: 'false' }), caixa = el('div.mk-imagem', img); let d = null, m = null;
    d = ui().dialogo({ titulo: T('Marcar na imagem'), largura: 'gg', classe: 'mk-dialogo', corpo: caixa, aoFechar: () => m?.sair() });
    const liga = () => { m = ligar(caixa, { lugar: T('Ex.: troque a cor desta parte'), foto: async () => img, aoSair: () => d.fechar(), enviar: enviar || (async p => { CA.casca.mostrarConversa(); await CA.motor.enviar(p); }), explicar: async l => l.map(q => { const W = caixa.clientWidth, H = caixa.clientHeight, pc = (v, t) => Math.round(v / t * 100) + '%'; if (q.tipo === 'ponto') return `a ${pc(q.pts[0][0], W)} da esquerda e ${pc(q.pts[0][1], H)} do topo da imagem.`; const xs = q.pts.map(p => p[0]), ys = q.pts.map(p => p[1]); return `da esquerda, de ${pc(Math.min(...xs), W)} a ${pc(Math.max(...xs), W)}; do topo, de ${pc(Math.min(...ys), H)} a ${pc(Math.max(...ys), H)}.`; }) }); }; img.complete && img.naturalWidth ? setTimeout(liga, 60) : img.addEventListener('load', () => setTimeout(liga, 60), { once: true }); return d;
  }

  /* o que está na própria página do app, como slide, gráfico e diagrama: diz o texto que há embaixo de cada marca */
  function noBloco(alvo, oque) {
    return ligar(alvo, { enviar: async p => { CA.casca.mostrarConversa(); await CA.motor.enviar(p); }, explicar: async l => { const camada = alvo.querySelector('.mk'); camada.style.display = 'none'; try { const r = alvo.getBoundingClientRect(), k = r.width / (alvo.offsetWidth || 1) || 1; return l.map(m => { const pts = m.tipo === 'ponto' ? m.pts : amostra(m.pts), achou = new Set(); for (const [a, b] of pts) { let n = document.elementFromPoint(r.left + a * k, r.top + b * k); if (!n || !alvo.contains(n)) continue; let t = ''; while (n && n !== alvo && !(t = (n.getAttribute?.('aria-label') || n.querySelector?.('title')?.textContent || n.textContent || '').replace(/\s+/g, ' ').trim())) n = n.parentElement; if (t) achou.add(t.slice(0, 160)); } const [cx, cy] = meio(m.pts); return `${typeof oque === 'function' ? oque() : oque}, a ${Math.round(cx / alvo.offsetWidth * 100)}% da esquerda e ${Math.round(cy / alvo.offsetHeight * 100)}% do topo. ${achou.size ? 'O que está ali: ' + [...achou].slice(0, 8).map(t => `"${t}"`).join(', ') + '.' : 'Ali não há texto.'}`; }); } finally { camada.style.display = ''; } } });
  }
  /* pontos espalhados dentro do que foi circulado */
  function amostra(pts, por = 7) { if (fechadoEm(pts) < 60) return pts.filter((_, i) => i % Math.max(1, Math.floor(pts.length / 12)) === 0); const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys), l = []; for (let i = 0; i < por; i++) for (let j = 0; j < por; j++) { const x = a + (b - a) * (i + .5) / por, y = c + (d - c) * (j + .5) / por; if (dentro(x, y, pts)) l.push([x, y]); } return l.length ? l : [meio(pts)]; }
  const botao = (fazer, op) => ui().botaoIcone('alvo', T('Marcar para mudar'), fazer, { tam: 'p', ...op });
  CA.marcar = { ligar, naImagem, noBloco, amostra, botao, get ligado() { return ligado; }, sair: () => ligado?.sair() };
})(window.CA);
