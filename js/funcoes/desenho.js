/* Murmelyn: quadro de desenho (CA.desenho). Rabiscar com o dedo, a caneta ou o mouse e mandar para a conversa, ou anotar por cima de uma imagem.
   O traço é suavizado por pontos médios e respeita a pressão da caneta. Tudo fica em lista, então desfazer é tirar o último.
   CA.desenho = { abrir({fundo: parteImagem}) } */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el, ui = () => CA.ui, L = 1600, A = 1000, CORES = ['#1f2420', '#2f6b4f', '#b8433f', '#3069b8', '#d9822b'];
  const FERR = [['caneta', 'caneta', T('Caneta')], ['marca', 'pincel', T('Marca-texto')], ['seta', 'externo', T('Seta')], ['caixa', 'quadrado', T('Retângulo')], ['borracha', 'borracha', T('Borracha')]];
  function abrir({ fundo = null } = {}) {
    let tracos = [], refeitos = [], atual = null, ferr = 'caneta', cor = CORES[fundo ? 2 : 0], grossura = 6, img = null, W = L, H = A, enviou = false; const u = ui();
    const tela = el('canvas.dsn-tela', { width: W, height: H, 'aria-label': T('Área de desenho'), role: 'img' }), g = tela.getContext('2d'), camada = el('canvas', { width: W, height: H }), gc = camada.getContext('2d');
    const risco = (c, t) => {
      const p = t.pts; if (!p.length) return; c.save(); c.lineCap = c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = t.cor; c.globalAlpha = t.ferr === 'marca' ? .38 : 1; if (t.ferr === 'borracha') c.globalCompositeOperation = 'destination-out'; const w = t.w * (t.ferr === 'marca' ? 4 : t.ferr === 'borracha' ? 5 : 1), a = p[0], z = p.at(-1);
      if (t.ferr === 'caixa') { c.lineWidth = w; c.strokeRect(Math.min(a.x, z.x), Math.min(a.y, z.y), Math.abs(z.x - a.x), Math.abs(z.y - a.y)); } else if (t.ferr === 'seta') { c.lineWidth = w; const an = Math.atan2(z.y - a.y, z.x - a.x), k = 14 + w * 2.4; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(z.x, z.y); for (const d of [-.5, .5]) { c.moveTo(z.x, z.y); c.lineTo(z.x - k * Math.cos(an + d), z.y - k * Math.sin(an + d)); } c.stroke(); }
      else if (p.length === 1) { c.beginPath(); c.arc(a.x, a.y, w / 2, 0, 7); c.fill(); }
      else if (t.ferr === 'caneta' && t.caneta) { for (let i = 1; i < p.length; i++) { c.lineWidth = w * (.35 + p[i].p * 1.3); c.beginPath(); c.moveTo(p[i - 1].x, p[i - 1].y); c.lineTo(p[i].x, p[i].y); c.stroke(); } }
      else { c.lineWidth = w; c.beginPath(); c.moveTo(a.x, a.y); for (let i = 1; i < p.length - 1; i++) c.quadraticCurveTo(p[i].x, p[i].y, (p[i].x + p[i + 1].x) / 2, (p[i].y + p[i + 1].y) / 2); c.lineTo(z.x, z.y); c.stroke(); } c.restore();
    };
    const base = c => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H); if (img) c.drawImage(img, 0, 0, W, H); };
    const compor = () => { gc.clearRect(0, 0, W, H); tracos.forEach(t => risco(gc, t)); }, pintar = () => { base(g); if (atual?.ferr === 'borracha') { compor(); risco(gc, atual); g.drawImage(camada, 0, 0); } else { g.drawImage(camada, 0, 0); if (atual) risco(g, atual); } }; let q = 0; const depois = () => { q ||= requestAnimationFrame(() => { q = 0; pintar(); }); };
    const ponto = e => { const r = tela.getBoundingClientRect(); return { x: (e.clientX - r.left) / (r.width || 1) * W, y: (e.clientY - r.top) / (r.height || 1) * H, p: e.pressure || .5 }; };
    tela.addEventListener('pointerdown', e => { if (e.button > 0 || atual) return; e.preventDefault(); tela.setPointerCapture?.(e.pointerId); atual = { ferr, cor, w: grossura, pts: [ponto(e)], caneta: e.pointerType === 'pen', id: e.pointerId }; depois(); });
    tela.addEventListener('pointermove', e => { if (!atual || e.pointerId !== atual.id) return; for (const x of e.getCoalescedEvents?.() || [e]) atual.pts.push(ponto(x)); if (['seta', 'caixa'].includes(atual.ferr)) atual.pts = [atual.pts[0], atual.pts.at(-1)]; depois(); });
    const fim = e => { if (!atual || e.pointerId !== atual.id) return; tracos.push(atual); refeitos = []; atual = null; compor(); depois(); estado(); }; tela.addEventListener('pointerup', fim); tela.addEventListener('pointercancel', fim);
    const desf = u.botaoIcone('desfazer', T('Desfazer'), () => { const t = tracos.pop(); if (t) refeitos.push(t); compor(); depois(); estado(); }, { tam: 'p' }), refa = u.botaoIcone('refazer', T('Refazer'), () => { const t = refeitos.pop(); if (t) tracos.push(t); compor(); depois(); estado(); }, { tam: 'p' }), limpa = u.botaoIcone('lixo', T('Limpar tudo'), () => { const l = tracos; tracos = []; refeitos = l.slice().reverse(); compor(); depois(); estado(); }, { tam: 'p' });
    const fs = FERR.map(([id, ic, n]) => u.botaoIcone(ic, n, () => { ferr = id; marcar(); }, { tam: 'p' })), cs = CORES.map((c, i) => el('button.dsn-cor', { type: 'button', role: 'radio', 'aria-label': [T('Preto'), T('Verde'), T('Vermelho'), T('Azul'), T('Laranja')][i], style: { '--c': c }, onclick: () => { cor = c; if (ferr === 'borracha') ferr = 'caneta'; marcar(); } }));
    const marcar = () => { fs.forEach((b, i) => b.setAttribute('aria-pressed', FERR[i][0] === ferr)); cs.forEach((b, i) => b.setAttribute('aria-checked', CORES[i] === cor)); }, estado = () => { desf.disabled = limpa.disabled = !tracos.length; refa.disabled = !refeitos.length; };
    const gros = u.deslizante({ rotulo: T('Grossura'), min: 2, max: 24, valor: grossura, formato: v => U.num(v), aoMudar: v => { grossura = v; } });
    const saida = () => { pintar(); return tela.toDataURL('image/png').split(',')[1]; };
    const d = u.dialogo({ titulo: fundo ? T('Anotar na imagem') : T('Desenhar'), largura: 980, classe: 'dsn', fechavel: true, corpo: [el('div.dsn-barra', el('div.dsn-grupo', { role: 'group', 'aria-label': T('Ferramentas') }, fs), el('div.dsn-grupo', { role: 'radiogroup', 'aria-label': T('Cores') }, cs), gros, el('div.dsn-grupo', desf, refa, limpa)), el('div.dsn-caixa', tela)], acoes: [{ texto: T('Baixar'), icone: 'baixar', fazer: () => { pintar(); tela.toBlob(b => U.baixar('desenho.png', b)); return false; } }, { texto: T('Pôr na conversa'), tipo: 'principal', icone: 'certo', fazer: () => { if (!tracos.length && !fundo) { u.aviso(T('Desenhe alguma coisa primeiro.')); return false; } enviou = true; CA.casca.mostrarConversa(); CA.compositor.adicionarParte({ tipo: 'imagem', mime: 'image/png', nome: fundo ? T('Imagem anotada.png') : T('Desenho.png'), dados: saida(), largura: W, altura: H }); CA.compositor.focar(); } }], aoFechar: () => { cancelAnimationFrame(q); } });
    d.el?.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); (e.shiftKey ? refa : desf).click(); } });
    if (fundo) { const i = new Image(); i.onload = () => { const k = Math.min(1, 1800 / Math.max(i.naturalWidth, i.naturalHeight)); W = Math.round(i.naturalWidth * k) || L; H = Math.round(i.naturalHeight * k) || A; tela.width = camada.width = W; tela.height = camada.height = H; img = i; grossura = Math.max(4, Math.round(W / 220)); pintar(); }; i.src = `data:${fundo.mime};base64,${fundo.dados}`; }
    marcar(); estado(); pintar(); return d;
  }
  CA.desenho = { abrir };
  CA.ferramentasCompositor.registrar({ id: 'desenhar', nome: T('Desenhar'), icone: 'desenho', descricao: T('Rabisque e mande para a IA'), ordem: 16, fazer: () => abrir() });
  const anexada = () => { const l = CA.compositor?.partes?.().filter(p => p.tipo === 'imagem' && p.dados) || []; return l.at(-1); };
  CA.ferramentasCompositor.registrar({ id: 'anotar', nome: T('Anotar na imagem anexada'), icone: 'caneta', ordem: 17, quando: () => !!anexada(), fazer: () => { const p = anexada(); if (p) abrir({ fundo: p }); } });
  CA.comandos.registrar({ id: 'desenhar', nome: T('Desenhar e mandar para a IA'), icone: 'desenho', grupo: T('Criar'), termos: 'rabisco quadro caneta', fazer: () => abrir() });
})(window.CA);
