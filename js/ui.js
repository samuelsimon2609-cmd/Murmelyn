/* Murmelyn: componentes da interface (CA.ui). O visual mora em css/ui.css e as decisões em DESIGN.md.
   Todo controle devolvido é um elemento comum do DOM com alguns extras:
     .valor (ler e gravar; gravar não dispara aoMudar), .desligar(bool), .entrada (o input de verdade), .erro(texto) nos campos.
   Texto entra sempre por textContent. Quem precisa de conteúdo rico passa elementos. */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el;
  const ui = CA.ui = {};
  const doc = document;
  const TEM_POPOVER = typeof HTMLElement !== 'undefined' && typeof HTMLElement.prototype.showPopover === 'function';
  const FOCAVEIS = 'a[href],button,input,select,textarea,summary,audio[controls],video[controls],[contenteditable]:not([contenteditable="false"]),[tabindex]';
  const som = n => { try { CA.sons?.tocar?.(n); } catch (e) { /* som é acessório */ } };
  const ic = (i, tam = 18) => !i ? null : i.nodeType ? i : CA.icone(i, tam);
  const nos = c => c == null || c === false ? [] : Array.isArray(c) ? c : [c];
  const quadro = fn => (window.requestAnimationFrame || (f => setTimeout(f, 16)))(fn);

  /* some com a animação de saída (classe .saindo) e chama `depois`; sem animação, chama na hora */
  function sumir(n, depois) {
    if (CA.amb.calmo || !n.isConnected) { depois(); return Promise.resolve(); }
    return new Promise(ok => {
      let feito = false; const fim = e => { if (feito || (e && e.target !== n)) return; feito = true; clearTimeout(t); n.removeEventListener('animationend', fim); depois(); ok(); };
      const t = setTimeout(fim, 280); n.addEventListener('animationend', fim); n.classList.add('saindo');
    });
  }
  const visivel = n => !n.closest('[hidden],[inert]') && (!n.checkVisibility || n.checkVisibility());
  const focaveis = base => U.$$(FOCAVEIS, base).filter(n => !n.disabled && n.tabIndex >= 0 && n.type !== 'hidden' && visivel(n));
  const focar = n => { try { n?.focus({ preventScroll: true }); } catch (e) { /* sumiu */ } };

  /* ---------- leitor de tela ---------- */
  /* Dentro de um diálogo modal o resto da página fica mudo para o leitor, então cada diálogo tem a sua região. */
  function regiao(urgente) {
    const casa = modais[modais.length - 1]?.dlg || doc.body, id = urgente ? 'leitor-urgente' : 'leitor-calmo';
    if (casa === doc.body && !urgente && doc.getElementById('estado-leitor')) return doc.getElementById('estado-leitor');
    let r = [...casa.children].find(n => n.dataset.papel === id);
    if (!r) { r = el('div.so-leitor', { role: urgente ? 'alert' : 'status', 'aria-live': urgente ? 'assertive' : 'polite', dataset: { papel: id } }); casa.append(r); }
    return r;
  }
  ui.anunciar = (texto, { urgente = false } = {}) => { const r = regiao(urgente); r.textContent = ''; setTimeout(() => { r.textContent = texto; }, 60); };

  /* ---------- botões ---------- */
  ui.girando = (tam = 16) => el('span.girando', { 'aria-hidden': 'true', style: { '--tam': tam + 'px' } });
  ui.ocupar = (b, sim = true) => {
    if (sim === (b.getAttribute('aria-busy') === 'true')) return;
    if (sim) { b.setAttribute('aria-busy', 'true'); b.append(ui.girando()); } else { b.removeAttribute('aria-busy'); b.querySelector(':scope > .girando')?.remove(); }
  };
  const recado = e => (CA.ErroIA && e instanceof CA.ErroIA && e.message) || T('Não deu certo. Tente de novo.');
  /* Se a ação devolve uma promessa, o botão mostra que está trabalhando e não aceita segundo clique. */
  async function rodar(b, fn) {
    if (b.rodando || b.getAttribute('aria-disabled') === 'true') return false;
    const r = fn(); if (!r || typeof r.then !== 'function') return r;
    b.rodando = true; const t = setTimeout(() => ui.ocupar(b, true), 140);
    try { return await r; } catch (e) { if (e?.name !== 'AbortError' && e?.codigo !== 'cancelado') { console.error(e); ui.aviso(recado(e), { tipo: 'erro' }); } return false; } finally { b.rodando = false; clearTimeout(t); ui.ocupar(b, false); }
  }
  ui.botao = ({ texto, icone, iconeFim, tipo = 'padrao', tam = 'm', fazer, titulo, desligado, largo, classe, atributos } = {}) => {
    const rot = el('span.btn-texto', { texto });
    const b = el('button.btn', { type: 'button', class: ['btn--' + tipo, tam !== 'm' && 'btn--' + tam, largo && 'btn--largo', icone && 'com-ic', iconeFim && 'com-ic-fim', classe].filter(Boolean).join(' '), disabled: !!desligado, 'data-dica': titulo, ...atributos }, ic(icone, tam === 'p' ? 16 : 18), rot, ic(iconeFim, 16));
    if (fazer) b.addEventListener('click', e => rodar(b, () => fazer(e, b)));
    b.texto = t => { rot.textContent = t; }; b.desligar = d => { b.disabled = d; };
    return b;
  };
  ui.botaoIcone = (icone, rotulo, fazer, { tam = 'm', atalho, lado, marcado, classe, dica = true, desligado } = {}) => {
    const b = el('button.btn-ic', { type: 'button', class: [tam !== 'm' && 'btn-ic--' + tam, classe].filter(Boolean).join(' '), 'aria-label': rotulo, 'data-dica': dica ? rotulo : null, 'data-dica-atalho': atalho, 'data-dica-lado': lado, 'aria-pressed': marcado == null ? null : String(!!marcado), disabled: !!desligado }, ic(icone, tam === 'p' ? 16 : tam === 'g' ? 20 : 18));
    if (fazer) b.addEventListener('click', e => rodar(b, () => fazer(e, b)));
    b.marcar = m => b.setAttribute('aria-pressed', String(!!m)); b.icone = n => ui.trocarIcone(b, n); b.desligar = d => { b.disabled = d; };
    b.rotular = r => { b.setAttribute('aria-label', r); if (dica) b.dataset.dica = r; };
    return b;
  };
  /* troca o desenho com um pulinho curto, para o olho notar que mudou */
  ui.trocarIcone = (b, nome) => {
    if (CA.mov?.trocarIcone) return CA.mov.trocarIcone(b, nome);
    const velho = b.querySelector('svg.ic'), novo = CA.icone(nome, velho ? +velho.getAttribute('width') || 18 : 18, 'ic-troca');
    velho ? velho.replaceWith(novo) : b.prepend(novo); return novo;
  };
  ui.copiar = async (texto, b, { ok = T('Copiado') } = {}) => {
    const certo = await U.copiar(typeof texto === 'function' ? await texto() : texto);
    if (!certo) { ui.aviso(T('O navegador não deixou copiar. Selecione o texto e use Ctrl+C.'), { tipo: 'erro' }); return false; }
    som('ok'); ui.anunciar(ok);
    if (b) { clearTimeout(b.voltaCopia); ui.trocarIcone(b, 'certo'); b.classList.add('copiou'); b.voltaCopia = setTimeout(() => { ui.trocarIcone(b, 'copiar'); b.classList.remove('copiou'); }, 1600); } else ui.aviso(ok, { tipo: 'ok' });
    return true;
  };
  ui.botaoCopiar = (texto, { rotulo = T('Copiar'), tam = 'm' } = {}) => ui.botaoIcone('copiar', rotulo, (e, b) => { ui.copiar(texto, b); }, { tam });

  /* ---------- teclas: 'mod+shift+k' ---------- */
  const NOMES = { mod: () => CA.amb.mac ? '⌘' : T('Ctrl'), ctrl: () => T('Ctrl'), shift: () => CA.amb.mac ? '⇧' : 'Shift', alt: () => CA.amb.mac ? '⌥' : 'Alt', enter: () => 'Enter', esc: () => 'Esc', escape: () => 'Esc', space: () => T('Espaço'), espaco: () => T('Espaço'), up: () => '↑', down: () => '↓', left: () => '←', right: () => '→', backspace: () => T('Apagar'), delete: () => 'Del' };
  const partesTecla = s => String(s).split('+').map(p => p.trim() || '+').map(p => (NOMES[p.toLowerCase()] || (() => p.length === 1 ? p.toUpperCase() : p[0].toUpperCase() + p.slice(1)))());
  ui.atalhoTexto = s => partesTecla(s).join(CA.amb.mac ? ' ' : '+');
  ui.teclas = s => el('span.teclas', partesTecla(s).map(p => el('kbd', { texto: p })));

  /* ---------- posição de coisas flutuantes ---------- */
  /* âncora que sumiu ou está escondida não tem lugar: usa o último lugar dela, ou o campo de mensagem. Nunca o canto da tela */
  const lugares = new WeakMap();
  function retanguloDe(a) { const r = a.getBoundingClientRect(); if (r.width || r.height) { lugares.set(a, r); return r; } const u = lugares.get(a) || doc.getElementById('campo')?.closest('.cmp')?.getBoundingClientRect(); if (u?.width) return u; const x = window.innerWidth / 2, y = window.innerHeight / 3; return { left: x, right: x, top: y, bottom: y, width: 0, height: 0 }; }
  const retangulo = a => a.nodeType ? retanguloDe(a) : { left: a.x, right: a.x + (a.w || 0), top: a.y, bottom: a.y + (a.h || 0), width: a.w || 0, height: a.h || 0 };
  /* Encosta `caixa` na âncora, vira de lado se não couber e nunca sai da tela.
     data-canto marca a quina que toca a âncora: ela fica quase reta, como o bico da gota da marca. */
  ui.colocar = (caixa, ancora, { lado = 'baixo', alinhar = 'inicio', folga = 6, margem = 8 } = {}) => {
    const r = retangulo(ancora), vv = window.visualViewport, W = window.innerWidth, H = vv ? Math.min(window.innerHeight, vv.height + vv.offsetTop) : window.innerHeight;
    caixa.style.maxHeight = ''; caixa.style.left = '0px'; caixa.style.top = '0px';
    const w = caixa.offsetWidth, h = caixa.offsetHeight, topo = margem + (vv?.offsetTop || 0);
    const sobra = { baixo: H - r.bottom - folga - margem, cima: r.top - folga - topo, direita: W - r.right - folga - margem, esquerda: r.left - folga - margem };
    const oposto = { baixo: 'cima', cima: 'baixo', direita: 'esquerda', esquerda: 'direita' }, vertical = lado === 'baixo' || lado === 'cima';
    if ((vertical ? h : w) > sobra[lado] && sobra[oposto[lado]] > sobra[lado]) lado = oposto[lado];
    let x, y, encaixou, altura = h;
    if (vertical) {
      altura = Math.min(h, Math.max(120, sobra[lado]));
      const ideal = alinhar === 'fim' ? r.right - w : alinhar === 'centro' ? r.left + (r.width - w) / 2 : r.left;
      x = U.limitar(ideal, margem, Math.max(margem, W - w - margem)); encaixou = Math.abs(x - ideal) < 1 && alinhar !== 'centro';
      y = lado === 'baixo' ? r.bottom + folga : r.top - folga - altura;
    } else {
      altura = Math.min(h, H - topo - margem);
      const ideal = alinhar === 'fim' ? r.bottom - altura : alinhar === 'centro' ? r.top + (r.height - altura) / 2 : r.top;
      y = U.limitar(ideal, topo, Math.max(topo, H - altura - margem)); encaixou = Math.abs(y - ideal) < 1 && alinhar !== 'centro';
      x = U.limitar(lado === 'direita' ? r.right + folga : r.left - folga - w, margem, Math.max(margem, W - w - margem));
    }
    y = U.limitar(y, topo, Math.max(topo, H - altura - margem));
    Object.assign(caixa.style, { left: Math.round(x) + 'px', top: Math.round(y) + 'px' });
    if (altura < h) caixa.style.maxHeight = Math.floor(altura) + 'px';
    const cx = U.limitar(r.left + r.width / 2 - x, 0, w), cy = U.limitar(r.top + r.height / 2 - y, 0, altura);
    caixa.style.transformOrigin = vertical ? `${cx}px ${lado === 'baixo' ? 0 : 100}%` : `${lado === 'direita' ? 0 : 100}% ${cy}px`;
    caixa.dataset.lado = lado;
    if (encaixou) caixa.dataset.canto = vertical ? (lado === 'baixo' ? 'c' : 'b') + (alinhar === 'fim' ? 'd' : 'e') : (alinhar === 'fim' ? 'b' : 'c') + (lado === 'direita' ? 'e' : 'd'); else delete caixa.dataset.canto;
    return lado;
  };

  /* ---------- camadas flutuantes (menu, popover) ---------- */
  const modais = [], pilha = [];
  const hospedeiro = a => (a?.nodeType && a.closest?.('dialog[open]')) || modais[modais.length - 1]?.dlg || doc.getElementById('camadas') || doc.body;
  const porCima = n => { if (!TEM_POPOVER) return; n.setAttribute('popover', 'manual'); try { n.showPopover(); } catch (e) { /* já aberto */ } if (getComputedStyle(n).display === 'none') n.removeAttribute('popover'); };

  let pedido = 0;
  /* com a resposta chegando o fio rola sem parar: só remede quando a âncora saiu do lugar */
  const onde = a => { const r = retangulo(a); return [r.left, r.top, r.width, r.height, window.innerWidth, window.innerHeight].map(Math.round).join(); };
  const aoFora = e => { if (!pilha.some(c => c.el.contains(e.target)) && !pilha.some(c => c.ancora.nodeType && c.ancora.contains(e.target))) pilha[0]?.fechar(false); };
  const aoEsc = e => { if (e.key !== 'Escape' || e.isComposing || !pilha.length) return; if (modais.length && !modais[modais.length - 1].dlg.contains(pilha[pilha.length - 1].el)) return; e.preventDefault(); e.stopPropagation(); pilha[pilha.length - 1].fechar(true); };
  const aoMexer = e => {
    if (pilha.some(c => e.target !== doc && c.el.contains(e.target))) return;
    if (!pedido) pedido = quadro(() => { pedido = 0; for (const c of [...pilha]) { if (!c.ancora.nodeType) continue; if (!c.ancora.isConnected) continue; const r = c.ancora.getBoundingClientRect(); if (r.bottom < 0 || r.top > window.innerHeight) c.fechar(false); else if (c.onde !== onde(c.ancora)) c.colocar(); } });
  };
  function vigiar(liga) {
    const f = liga ? 'addEventListener' : 'removeEventListener';
    doc[f]('pointerdown', aoFora, true); doc[f]('keydown', aoEsc, true); window[f]('scroll', aoMexer, { capture: true, passive: true }); window[f]('resize', aoMexer); window.visualViewport?.[f]('resize', aoMexer);
  }
  /* abre `caixa` presa à âncora; fechar(devolverFoco) fecha também o que nasceu dela */
  function flutuar(ancora, caixa, { lado, alinhar, folga, aoFechar, tipo = 'popover', filho = false } = {}) {
    const antes = doc.activeElement;
    if (!filho) pilha[0]?.fechar(false);
    hospedeiro(ancora).append(caixa); porCima(caixa);
    const camada = {
      el: caixa, ancora, tipo, aberta: true,
      colocar: () => { camada.onde = onde(ancora); return ui.colocar(caixa, ancora, { lado, alinhar, folga }); },
      fechar(devolver = true) {
        if (!camada.aberta) return Promise.resolve(); camada.aberta = false;
        const i = pilha.indexOf(camada); pilha.slice(i + 1).reverse().forEach(c => c.fechar(false)); pilha.splice(i, 1); if (!pilha.length) vigiar(false);
        if (ancora.nodeType && !filho) ancora.removeAttribute('data-aberto');
        if (ancora.nodeType && ancora.hasAttribute('aria-expanded')) ancora.setAttribute('aria-expanded', 'false');
        const dentro = caixa.contains(doc.activeElement); caixa.inert = true;
        if (devolver || dentro) focar(ancora.nodeType && ancora.isConnected && ancora.matches(FOCAVEIS) ? ancora : antes);
        aoFechar?.();
        return sumir(caixa, () => caixa.remove());
      }
    };
    if (!pilha.length) vigiar(true);
    pilha.push(camada); camada.colocar();
    if (ancora.nodeType) { if (!filho) ancora.setAttribute('data-aberto', ''); ancora.setAttribute('aria-expanded', 'true'); }
    return camada;
  }
  ui.fecharCamadas = () => pilha[0]?.fechar(false);

  /* ---------- modal: diálogo no computador, folha de baixo no celular ---------- */
  function abrirModal(dlg, { fechavel = true, aoFechar, foco, puxador, ancora } = {}) {
    pilha[0]?.fechar(true);
    const antes = doc.activeElement; let acabou = null;
    (doc.getElementById('camadas') || doc.body).append(dlg);
    const m = { dlg, fechar };
    function limpar(v) {
      const i = modais.indexOf(m); if (i < 0) return; modais.splice(i, 1);
      if (dlg.open) dlg.close(); hospedarAvisos(); dlg.remove(); vv?.removeEventListener('resize', teclado);
      if (!modais.length) doc.documentElement.classList.remove('com-modal');
      focar(antes?.isConnected && antes !== doc.body ? antes : ancora?.isConnected ? ancora : null);
      aoFechar?.(v);
    }
    function fechar(v) { if (!acabou) { pilha[0]?.fechar(false); som('fechar'); acabou = Promise.resolve(); acabou = sumir(dlg, () => limpar(v)); } return acabou; }
    /* No iPhone o teclado cobre a folha em vez de encolher a página. */
    const vv = window.visualViewport, teclado = () => { const k = vv.scale > 1.05 ? 0 : window.innerHeight - vv.height - vv.offsetTop; dlg.style.setProperty('--teclado', (k > 80 ? Math.round(k) : 0) + 'px'); };
    vv?.addEventListener('resize', teclado);
    dlg.addEventListener('cancel', e => { if (e.target !== dlg) return; e.preventDefault(); if (fechavel) fechar(); });
    dlg.addEventListener('close', e => { if (e.target === dlg && !acabou) { acabou = Promise.resolve(); limpar(); } }); // fechado por fora (botão voltar do Android)
    dlg.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !e.isComposing && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); if (fechavel) fechar(); return; }
      if (e.key !== 'Tab' || e.defaultPrevented) return;
      const f = focaveis(dlg).filter(n => !n.closest('#avisos')); if (!f.length) return e.preventDefault();
      const a = doc.activeElement, pri = f[0], ult = f[f.length - 1];
      if (e.shiftKey ? a === pri || a === dlg || !dlg.contains(a) : a === ult || !dlg.contains(a)) { e.preventDefault(); focar(e.shiftKey ? ult : pri); }
    });
    let comecouFora = false;
    dlg.addEventListener('pointerdown', e => { comecouFora = e.target === dlg; });
    dlg.addEventListener('click', e => { if (e.target === dlg && comecouFora && fechavel) fechar(); comecouFora = false; });
    if (puxador && fechavel) puxar(dlg, puxador, () => fechar());
    dlg.tabIndex = -1; dlg.showModal(); modais.push(m); doc.documentElement.classList.add('com-modal'); hospedarAvisos(); som('abrir');
    const alvo = foco === false ? dlg : foco?.nodeType ? foco : dlg.querySelector('[data-foco],[autofocus]') || (!CA.amb.toque && focaveis(dlg).find(n => /^(INPUT|TEXTAREA)$/.test(n.tagName) && !/^(checkbox|radio|range|file)$/.test(n.type))) || dlg;
    focar(alvo); if (alvo.select && alvo.dataset.selecionar != null) alvo.select();
    return m;
  }
  /* arrastar a folha para baixo pela alça ou pelo topo */
  function puxar(dlg, alca, fechar) {
    let id = null, y0 = 0, t0 = 0, dy = 0;
    const soltar = cancelou => {
      if (id == null) return; const v = dy / Math.max(1, performance.now() - t0); try { alca.releasePointerCapture(id); } catch (e) { /* já solto */ } id = null; dlg.classList.remove('puxando');
      if (!cancelou && (dy > 110 || (dy > 24 && v > .55))) { dlg.style.setProperty('--de', dy + 'px'); dlg.style.transform = ''; fechar(); } else dlg.style.transform = '';
      dy = 0;
    };
    alca.addEventListener('pointerdown', e => { if (id != null || !CA.amb.celular || e.button || e.target.closest('button,a,input')) return; id = e.pointerId; y0 = e.clientY; t0 = performance.now(); dy = 0; try { alca.setPointerCapture(id); } catch (x) { /* sem captura */ } dlg.classList.add('puxando'); });
    alca.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const d = e.clientY - y0; dy = d > 0 ? d : d / 6; dlg.style.transform = `translateY(${dy}px)`; });
    alca.addEventListener('pointerup', e => { if (e.pointerId === id) soltar(false); });
    alca.addEventListener('pointercancel', e => { if (e.pointerId === id) soltar(true); }); alca.addEventListener('lostpointercapture', e => { if (e.pointerId === id) soltar(true); });
  }
  const LARGURAS = { p: 400, m: 520, g: 720, gg: 960 };
  ui.dialogo = ({ titulo, descricao, corpo, acoes = [], largura = 'm', classe, aoFechar, fechavel = true, foco, rotulo, ancora, papel } = {}) => {
    const idT = U.uid('d'), idD = U.uid('d'), ctx = {};
    const h = titulo ? el('h2.dialogo-titulo', { id: idT, texto: titulo }) : null, d = descricao ? el('p.dialogo-descricao', { id: idD, texto: descricao }) : null;
    const x = fechavel && papel !== 'alertdialog' ? ui.botaoIcone('fechar', T('Fechar'), () => { ctx.fechar(); }, { classe: 'dialogo-x', dica: false }) : null;
    const topo = el('div.dialogo-topo', el('span.puxador', { 'aria-hidden': 'true' }), h, d, x);
    const meio = el('div.dialogo-corpo'), pe = el('div.dialogo-pe');
    const dlg = el('dialog.dialogo', { class: classe, role: papel, 'aria-labelledby': h ? idT : null, 'aria-describedby': d ? idD : null, 'aria-label': h ? null : rotulo, style: { '--larg': typeof largura === 'number' ? largura + 'px' : LARGURAS[largura] + 'px' } }, el('div.dialogo-caixa', { class: h ? '' : 'sem-titulo' }, topo, meio, pe));
    Object.assign(ctx, {
      el: dlg, corpo: meio, pe, titulo: t => { if (h) h.textContent = t; }, fechar: v => m.fechar(v),
      acoes(lista) {
        pe.replaceChildren(...lista.map(a => {
          const b = ui.botao({ texto: a.texto, icone: a.icone, tipo: a.tipo || 'padrao', desligado: a.desligado, atributos: a.foco ? { 'data-foco': '' } : null });
          b.addEventListener('click', async () => { if (await rodar(b, () => a.fazer?.(ctx, b)) !== false && b.isConnected) ctx.fechar(a.valor); }); return b;
        })); pe.hidden = !lista.length;
      }
    });
    ctx.acoes(acoes); let m = { fechar: () => {} };
    for (const c of nos(typeof corpo === 'function' ? corpo(ctx) : corpo)) meio.append(typeof c === 'string' ? el('p', { texto: c }) : c);
    meio.hidden = !meio.childNodes.length;
    m = abrirModal(dlg, { fechavel, aoFechar, foco, puxador: topo, ancora });
    return ctx;
  };
  ui.confirmar = ({ titulo, texto, sim = T('Confirmar'), nao = T('Cancelar'), perigo = false, corpo } = {}) => new Promise(ok => {
    let r = false;
    ui.dialogo({ titulo, descricao: texto, corpo, largura: 'p', papel: 'alertdialog', classe: 'dialogo--curto', aoFechar: () => ok(r), acoes: [{ texto: nao, foco: perigo }, { texto: sim, tipo: perigo ? 'perigo' : 'principal', foco: !perigo, fazer: () => { r = true; } }] });
  });
  ui.perguntar = ({ titulo, texto, rotulo, valor = '', dica, sim = T('Salvar'), nao = T('Cancelar'), lugar, linhas, tipo, obrigatorio = true, validar, max } = {}) => new Promise(ok => {
    let r = null;
    const c = ui.campo({ rotulo: rotulo || titulo, rotuloOculto: !rotulo, valor, dica, lugar, linhas, tipo, max });
    c.entrada.dataset.foco = ''; c.entrada.dataset.selecionar = '';
    const aceitar = () => {
      const v = tipo === 'password' ? c.valor : c.valor.trim(), ruim = obrigatorio && !v ? T('Preencha para continuar.') : validar?.(v) || '';
      if (ruim) { c.erro(ruim); CA.mov?.erro?.(c.querySelector('.campo-caixa')); focar(c.entrada); return false; } r = v; return true;
    };
    const d = ui.dialogo({ titulo, descricao: texto, corpo: c, largura: linhas ? 'm' : 'p', aoFechar: () => ok(r), acoes: [{ texto: nao }, { texto: sim, tipo: 'principal', fazer: aceitar }] });
    c.entrada.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && (!linhas || e.ctrlKey || e.metaKey)) { e.preventDefault(); if (aceitar()) d.fechar(); } });
  });

  /* ---------- menu ---------- */
  /* item: {nome,icone,descricao,nota,atalho,perigo,marcado,desligado,manter,sub,fazer} | '-' | {titulo} */
  function lista(itens, { escolher, busca, papel = 'menu', rotulo, lugar = T('Buscar'), vazio = T('Nada encontrado') }) {
    const id = U.uid('m'), linhas = []; let ativo = -1, letras = '', tLetras;
    const rol = el('div.menu-rol', { id, role: papel, 'aria-label': rotulo, tabindex: '-1' });
    const campo = busca ? el('input.menu-busca', { type: 'text', role: 'combobox', placeholder: lugar, 'aria-label': lugar, 'aria-controls': id, 'aria-expanded': 'true', 'aria-autocomplete': 'list', autocomplete: 'off', spellcheck: 'false', 'data-foco': '' }) : null;
    const nada = el('p.menu-nada', { hidden: true, texto: vazio });
    const comIcone = itens.some(i => i && i.icone);
    for (const it of itens) {
      if (!it) continue;
      if (it === '-') { rol.append(el('div.menu-linha', { role: 'separator' })); continue; }
      if (it.titulo && !it.nome) { rol.append(el('div.menu-titulo', { role: papel === 'listbox' ? 'presentation' : 'none', texto: it.titulo })); continue; }
      const marca = it.marcado != null;
      const b = el('button.menu-item', {
        type: 'button', id: U.uid('i'), tabindex: '-1', role: papel === 'listbox' ? 'option' : marca ? 'menuitemcheckbox' : 'menuitem', class: [it.perigo && 'perigo', it.descricao && 'alto'].filter(Boolean).join(' ') || null,
        'aria-disabled': it.desligado ? 'true' : null, 'aria-haspopup': it.sub ? 'menu' : null, 'aria-expanded': it.sub ? 'false' : null, [papel === 'listbox' ? 'aria-selected' : 'aria-checked']: marca || papel === 'listbox' ? String(!!it.marcado) : null
      }, comIcone ? el('span.menu-ic', ic(it.icone, 18)) : null,
        el('span.menu-texto', el('span.menu-nome', { texto: it.nome }), it.descricao ? el('span.menu-desc', { texto: it.descricao }) : null),
        it.nota ? el('span.menu-nota', { texto: it.nota }) : null, it.atalho && !CA.amb.toque ? el('span.menu-atalho', { texto: ui.atalhoTexto(it.atalho) }) : null,
        it.sub ? ic('seta-direita', 16) : it.marcado ? CA.icone('certo', 16, 'menu-certo') : null);
      const i = linhas.push({ it, b, chave: U.semAcento([it.nome, it.descricao, it.nota, it.termos].filter(Boolean).join(' ')) }) - 1;
      b.addEventListener('click', e => { e.stopPropagation(); if (!it.desligado) escolher(it, b); });
      b.addEventListener('pointermove', e => { if (e.pointerType !== 'touch' && ativo !== i) api.ativar(i); });
      rol.append(b);
    }
    const da = i => !linhas[i].b.hidden && !linhas[i].it.desligado;
    const api = {
      caixa: el('div.menu-dentro', campo ? el('div.menu-topo', ic('buscar', 16), campo) : null, rol, nada), rol, campo, linhas, aoAtivar: null,
      ativar(i, silencioso) {
        if (linhas[ativo]) linhas[ativo].b.classList.remove('ativo');
        ativo = i; const l = linhas[i]; if (!l) { campo?.removeAttribute('aria-activedescendant'); return; }
        l.b.classList.add('ativo');
        if (campo) campo.setAttribute('aria-activedescendant', l.b.id); else focar(l.b);
        if (!silencioso) api.aoAtivar?.(l.it, l.b);
      },
      andar(passo, de = ativo) { const n = linhas.length; for (let k = 1; k <= n; k++) { const i = (((de < 0 && passo < 0 ? 0 : de) + passo * k) % n + n) % n; if (da(i)) { api.ativar(i); linhas[i].b.scrollIntoView?.({ block: 'nearest' }); return; } } },
      comecar(ultimo) { const m = linhas.findIndex((l, i) => l.it.marcado && da(i)); if (m >= 0) { api.ativar(m, true); linhas[m].b.scrollIntoView?.({ block: 'center' }); } else ultimo ? api.andar(-1, linhas.length) : api.andar(1, -1); },
      teclas(e) {
        if (e.isComposing) return false; const k = e.key, l = linhas[ativo];
        if (k === 'ArrowDown') api.andar(1); else if (k === 'ArrowUp') api.andar(-1);
        else if ((k === 'Home' && !campo) || k === 'PageUp') api.andar(1, -1); else if ((k === 'End' && !campo) || k === 'PageDown') api.andar(-1, linhas.length);
        else if (k === 'Enter' || (k === ' ' && !campo && !letras)) { if (l && da(ativo)) escolher(l.it, l.b); }
        else if (k === 'ArrowRight' && l?.it.sub && !campo) escolher(l.it, l.b);
        else if (!campo && k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          clearTimeout(tLetras); letras += U.semAcento(k); tLetras = setTimeout(() => { letras = ''; }, 600);
          const mesma = [...letras].every(c => c === letras[0]), q = mesma ? letras[0] : letras, n = linhas.length, de = mesma ? ativo + 1 : Math.max(0, ativo);
          for (let j = 0; j < n; j++) { const i = (de + j) % n; if (da(i) && U.semAcento(linhas[i].it.nome).startsWith(q)) { api.ativar(i); linhas[i].b.scrollIntoView?.({ block: 'nearest' }); break; } }
        } else return false;
        e.preventDefault(); e.stopPropagation(); return true;
      }
    };
    campo?.addEventListener('input', () => {
      const ps = U.semAcento(campo.value).split(/\s+/).filter(Boolean); let n = 0;
      for (const l of linhas) { l.b.hidden = !ps.every(p => l.chave.includes(p)); if (!l.b.hidden) n++; }
      /* esconde títulos e linhas que ficaram sem itens embaixo */
      let titulo = null; for (const c of rol.children) { if (c.classList.contains('menu-titulo')) { titulo = c; c.hidden = true; } else if (c.classList.contains('menu-linha')) c.hidden = !!ps.length; else if (!c.hidden && titulo) titulo.hidden = false; }
      nada.hidden = !!n; ativo = -1; api.andar(1, -1); if (!n) api.ativar(-1); api.aoFiltrar?.();
      if (ps.length) ui.anunciar(n ? n + (n === 1 ? ' resultado' : ' resultados') : vazio);
    });
    return api;
  }
  const resolver = i => (typeof i === 'function' ? i() : i || []).filter(Boolean);

  ui.menu = (ancora, itens, op = {}) => {
    const aberto = ancora.nodeType && pilha.find(c => c.ancora === ancora); if (aberto) { aberto.fechar(true); return null; }
    if (ancora.nodeType && !ancora.hasAttribute('aria-haspopup')) ancora.setAttribute('aria-haspopup', op.papel === 'listbox' ? 'listbox' : 'menu');
    return CA.amb.celular && op.folha !== false ? menuFolha(ancora, itens, op) : menuSolto(ancora, itens, op);
  };
  function menuSolto(ancora, itens, op, pai) {
    let L, camada, sub = null, subDe = null, espera;
    const caixa = el('div.menu', { class: op.classe, style: op.largura ? { '--larg': typeof op.largura === 'number' ? op.largura + 'px' : op.largura } : null });
    const raiz = pai ? pai.raiz : { fechar: d => camada.fechar(d) };
    const nivel = { raiz, ficar: () => clearTimeout(espera) };
    function escolher(it, b) {
      if (it.sub) { abrirSub(it, b, true); return; }
      if (it.manter) { Promise.resolve(it.fazer?.(b)).then(() => camada.aberta && desenhar(b)); return; }
      raiz.fechar(true); it.fazer?.(ancora);
    }
    function abrirSub(it, b, comFoco) {
      clearTimeout(espera);
      if (subDe === b && sub?.aberta) { if (comFoco) sub.lista().comecar(); return; }
      sub?.fechar(false); subDe = b; sub = menuSolto(b, it.sub, { lado: 'direita', folga: 4, rotulo: it.nome, foco: comFoco }, nivel);
    }
    function desenhar(focoEm) {
      const pos = focoEm && L ? L.linhas.findIndex(l => l.b === focoEm) : -1;
      L = lista(resolver(itens), { escolher, busca: op.busca, papel: op.papel, rotulo: op.rotulo || (ancora.nodeType && (ancora.getAttribute('aria-label') || ancora.textContent.trim())) || 'Menu', lugar: op.lugar });
      L.aoAtivar = (it, b) => { clearTimeout(espera); if (it.sub) { if (subDe !== b || !sub?.aberta) espera = setTimeout(() => abrirSub(it, b, false), 130); } else if (sub?.aberta) espera = setTimeout(() => { sub?.fechar(false); }, 240); };
      caixa.replaceChildren(L.caixa); if (pos >= 0) L.ativar(pos, true);
    }
    desenhar();
    caixa.addEventListener('pointerenter', () => pai?.ficar());
    caixa.addEventListener('contextmenu', e => e.preventDefault());
    caixa.addEventListener('keydown', e => {
      if (e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); raiz.fechar(true); return; }
      if (e.key === 'ArrowLeft' && pai) { e.preventDefault(); e.stopPropagation(); camada.fechar(true); return; }
      L.teclas(e);
    });
    camada = flutuar(ancora, caixa, { lado: op.lado || 'baixo', alinhar: op.alinhar || 'inicio', folga: op.folga ?? (ancora.nodeType ? 6 : 2), tipo: 'menu', filho: !!pai, aoFechar: () => { clearTimeout(espera); op.aoFechar?.(); } });
    camada.lista = () => L; camada.atualizar = () => { desenhar(); camada.colocar(); };
    if (op.foco !== false) { if (L.campo) focar(L.campo); L.comecar(op.ultimo); }
    return camada;
  }
  function menuFolha(ancora, itens, op) {
    const trilha = [{ itens, titulo: op.titulo || op.rotulo || '' }]; let L;
    const corpo = el('div.menu-folha');
    const d = ui.dialogo({ titulo: trilha[0].titulo, rotulo: T('Opções'), corpo, classe: 'dialogo--menu', foco: false, ancora: ancora.nodeType ? ancora : null, aoFechar: () => op.aoFechar?.() });
    function desenhar(entrou) {
      const agora = trilha[trilha.length - 1];
      L = lista(resolver(agora.itens), { escolher, busca: op.busca && trilha.length === 1, papel: op.papel, rotulo: agora.titulo || T('Opções'), lugar: op.lugar });
      if (L.campo) delete L.campo.dataset.foco; // no toque o teclado só sobe se a pessoa pedir
      corpo.replaceChildren(...[trilha.length > 1 && ui.botao({ texto: agora.titulo, icone: 'seta-esquerda', tipo: 'quieto', classe: 'menu-volta', fazer: () => { trilha.pop(); desenhar('volta'); } }), L.caixa].filter(Boolean));
      if (entrou) { L.caixa.classList.add(entrou === 'volta' ? 'entra-esq' : 'entra-dir'); focar(corpo.querySelector('.menu-volta') || d.el); }
    }
    function escolher(it, b) {
      if (it.sub) { trilha.push({ itens: it.sub, titulo: it.nome }); desenhar('vai'); return; }
      if (it.manter) { Promise.resolve(it.fazer?.(b)).then(() => desenhar()); return; }
      d.fechar().then(() => it.fazer?.(ancora));
    }
    d.el.addEventListener('keydown', e => L.teclas(e)); desenhar(); if (!CA.amb.toque) { if (L.campo) focar(L.campo); L.comecar(op.ultimo); }
    return { el: d.el, fechar: () => d.fechar(), atualizar: () => desenhar() };
  }
  /* abre o menu no ponto do clique direito (ou do toque longo) */
  ui.menuContexto = (e, itens, op = {}) => { e.preventDefault(); return ui.menu({ x: e.clientX, y: e.clientY }, itens, op); };

  ui.popover = (ancora, conteudo, { lado, alinhar, largura, classe, titulo, rotulo, foco, aoFechar, folha = true } = {}) => {
    const aberto = ancora.nodeType && pilha.find(c => c.ancora === ancora); if (aberto) { aberto.fechar(true); return null; }
    let api; const fechar = v => api.fechar(v);
    const c = typeof conteudo === 'function' ? conteudo(fechar) : conteudo;
    if (CA.amb.celular && folha) return (api = ui.dialogo({ titulo, rotulo: rotulo || T('Detalhes'), corpo: c, classe, foco, aoFechar, ancora: ancora.nodeType ? ancora : null }));
    const caixa = el('div.popover', { role: 'dialog', 'aria-label': rotulo || titulo, tabindex: '-1', class: classe, style: largura ? { '--larg': typeof largura === 'number' ? largura + 'px' : largura } : null }, titulo ? el('h2.popover-titulo', { texto: titulo }) : null, nos(c).map(x => typeof x === 'string' ? el('p', { texto: x }) : x));
    api = flutuar(ancora, caixa, { lado: lado || 'baixo', alinhar, aoFechar });
    caixa.addEventListener('keydown', e => { if (e.key !== 'Tab') return; const f = focaveis(caixa); if (!f.length || doc.activeElement === (e.shiftKey ? f[0] : f[f.length - 1])) { e.preventDefault(); api.fechar(true); } });
    if (foco !== false) focar(foco?.nodeType ? foco : caixa.querySelector('[data-foco]') || caixa);
    return api;
  };

  /* ---------- avisos ---------- */
  const avisos = []; let casaAvisos;
  function caixaAvisos() { let a = doc.getElementById('avisos'); if (!a) { a = el('div#avisos', { role: 'region', 'aria-label': T('Avisos') }); doc.body.append(a); } casaAvisos ||= a.parentNode; return a; }
  /* os avisos moram dentro do modal aberto: fora dele não dariam para clicar */
  function hospedarAvisos() {
    const a = caixaAvisos(), casa = modais[modais.length - 1]?.dlg || (casaAvisos.isConnected ? casaAvisos : doc.body);
    if (a.parentNode !== casa) casa.append(a);
    if (TEM_POPOVER) { if (avisos.length) porCima(a); else { try { a.hidePopover(); } catch (e) { /* já fechado */ } a.removeAttribute('popover'); } }
  }
  /* quem ficou desliza para o lugar novo */
  function reacomodar(muda) {
    const antes = avisos.map(x => [x.el, x.el.getBoundingClientRect().top]); muda(); if (CA.amb.calmo) return;
    for (const [n, y] of antes) { if (!n.isConnected) continue; const d = y - n.getBoundingClientRect().top; if (d) n.animate?.([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.165,.84,.44,1)' }); }
  }
  ui.aviso = (texto, { tipo = 'info', acao, ms, id } = {}) => {
    const igual = avisos.find(x => id ? x.id === id : x.texto === texto && x.tipo === tipo && !acao && !x.acao); if (igual) { if (igual.texto === texto) { igual.recomecar(); return igual; } igual.fechar(); }
    ms ??= acao ? 8000 : tipo === 'erro' ? 8000 : Math.max(3200, Math.min(7000, String(texto).length * 60));
    let resta = ms, t = null, desde = 0;
    const av = {
      id, texto, tipo, acao, aberto: true,
      pausar() { if (t) { clearTimeout(t); t = null; resta -= Date.now() - desde; } }, seguir() { if (!t && av.aberto && ms !== Infinity) { desde = Date.now(); t = setTimeout(() => av.fechar(), Math.max(900, resta)); } },
      recomecar() { av.pausar(); resta = ms; av.seguir(); },
      fechar() { if (!av.aberto) return Promise.resolve(); av.aberto = false; av.pausar(); doc.removeEventListener('visibilitychange', visto); return sumir(av.el, () => { reacomodar(() => { avisos.splice(avisos.indexOf(av), 1); av.el.remove(); }); hospedarAvisos(); }); }
    };
    const visto = () => doc.hidden ? av.pausar() : av.seguir();
    av.el = el('div.aviso', { class: 'aviso--' + tipo }, ic({ ok: 'ok', erro: 'alerta', info: 'info' }[tipo] || tipo, 18), el('span.aviso-texto', { texto }),
      acao ? el('button.aviso-acao', { type: 'button', texto: acao.texto, onclick: () => { av.fechar(); acao.fazer?.(); } }) : null,
      ui.botaoIcone('fechar', T('Fechar aviso'), () => { av.fechar(); }, { tam: 'p', dica: false }));
    av.el.addEventListener('pointerenter', () => av.pausar()); av.el.addEventListener('pointerleave', () => { if (!av.el.contains(doc.activeElement)) av.seguir(); });
    av.el.addEventListener('focusin', () => av.pausar()); av.el.addEventListener('focusout', e => { if (!av.el.contains(e.relatedTarget)) av.seguir(); });
    doc.addEventListener('visibilitychange', visto);
    av.el.addEventListener('animationend', e => { if (e.target === av.el) av.el.classList.add('posto'); }); // não repete a entrada ao mudar de casa
    const a = caixaAvisos(); reacomodar(() => { a.prepend(av.el); }); avisos.unshift(av); hospedarAvisos();
    avisos.filter(x => x.aberto).slice(3).forEach(x => x.fechar());
    av.seguir(); if (tipo === 'erro') som('erro'); ui.anunciar(texto + (acao ? '. ' + acao.texto + T(' disponível no aviso.') : ''), { urgente: tipo === 'erro' });
    return av;
  };

  /* ---------- controles de formulário ---------- */
  const rotuloDe = (rotulo, oculto, para) => rotulo ? el(para ? 'label' : 'span', { class: oculto ? 'so-leitor' : 'campo-rotulo', for: para, texto: rotulo }) : null;
  const comValor = (n, ler, por) => { Object.defineProperty(n, 'valor', { configurable: true, get: ler, set: por }); return n; };

  ui.campo = ({ rotulo, rotuloOculto, dica, tipo = 'text', valor = '', lugar, linhas, aoMudar, aoTerminar, aoEnter, validar, icone, sufixo, max, desligado, codigo, classe, completar = 'off', atributos } = {}) => {
    const id = U.uid('c'), area = tipo === 'area' || !!linhas, segredo = tipo === 'password';
    const i = el(area ? 'textarea.entrada' : 'input.entrada', { id, type: area ? null : tipo, rows: area ? linhas || 3 : null, value: valor ?? '', placeholder: lugar, maxlength: max, disabled: !!desligado, autocomplete: completar, spellcheck: segredo || codigo || /url|email/.test(tipo) ? 'false' : null, autocapitalize: segredo || codigo ? 'none' : null, class: codigo || segredo ? 'entrada--codigo' : '', ...atributos });
    const pDica = el('p.campo-dica', { id: id + 'd', texto: typeof dica === 'string' ? dica : '', hidden: !dica }); if (dica && typeof dica !== 'string') pDica.append(dica);
    const tErro = el('span'), pErro = el('p.campo-erro', { id: id + 'e', hidden: true }, ic('alerta', 14), tErro);
    const olho = segredo ? ui.botaoIcone('olho', T('Mostrar'), () => { const v = i.type === 'password'; i.type = v ? 'text' : 'password'; olho.icone(v ? 'olho-fechado' : 'olho'); olho.rotular(v ? T('Esconder') : T('Mostrar')); }, { tam: 'p' }) : null;
    const limpar = tipo === 'search' ? ui.botaoIcone('fechar', T('Limpar'), () => { i.value = ''; mudou(); focar(i); }, { tam: 'p', dica: false }) : null;
    const n = el('div.campo', { class: classe }, rotuloDe(rotulo, rotuloOculto, id), el('div.campo-caixa', { class: area ? 'campo-caixa--area' : '' }, ic(icone || (tipo === 'search' ? 'buscar' : null), 16), i, limpar, olho, sufixo ? (sufixo.nodeType ? sufixo : el('span.campo-sufixo', { texto: sufixo })) : null), pErro, pDica);
    const crescer = () => { if (area && !window.CSS?.supports?.('field-sizing', 'content')) { i.style.height = 'auto'; if (i.scrollHeight) i.style.height = i.scrollHeight + 2 + 'px'; } };
    const descrever = () => { const ids = [!pErro.hidden && pErro.id, !pDica.hidden && pDica.id].filter(Boolean).join(' '); ids ? i.setAttribute('aria-describedby', ids) : i.removeAttribute('aria-describedby'); };
    n.entrada = i;
    n.erro = m => { tErro.textContent = m || ''; pErro.hidden = !m; m ? i.setAttribute('aria-invalid', 'true') : i.removeAttribute('aria-invalid'); descrever(); if (m) ui.anunciar(m, { urgente: true }); };
    n.dica = t => { pDica.textContent = t || ''; pDica.hidden = !t; descrever(); };
    n.desligar = d => { i.disabled = d; };
    const mudou = e => { crescer(); if (limpar) limpar.hidden = !i.value; if (!pErro.hidden) n.erro(validar?.(i.value) || ''); if (e !== 0) aoMudar?.(i.value, e); };
    i.addEventListener('input', mudou); i.addEventListener('change', e => { const r = validar?.(i.value) || ''; if (r) n.erro(r); aoTerminar?.(i.value, e); });
    if (aoEnter) i.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && !e.shiftKey) { e.preventDefault(); aoEnter(i.value, e); } });
    comValor(n, () => i.value, v => { i.value = v ?? ''; mudou(0); }); descrever(); if (limpar) limpar.hidden = !i.value; if (area) quadro(crescer);
    return n;
  };
  function marcavel(tipo, { rotulo, descricao, valor = false, aoMudar, desligado, icone, rotuloOculto }) {
    const id = U.uid('s'), i = el('input', { type: 'checkbox', id, role: tipo === 'interruptor' ? 'switch' : null, checked: !!valor, disabled: !!desligado, 'aria-describedby': descricao ? id + 'd' : null });
    const marca = tipo === 'interruptor' ? el('span.interruptor-trilho', { 'aria-hidden': 'true' }, el('span.interruptor-pino')) : el('span.caixa-marca', { 'aria-hidden': 'true' }, ic('certo', 14));
    const texto = el('span.marcavel-texto', { class: rotuloOculto ? 'so-leitor' : '' }, el('span.marcavel-nome', { texto: rotulo }), descricao ? el('span.marcavel-desc', { id: id + 'd', texto: descricao }) : null);
    const n = el('label.' + tipo, i, ...(tipo === 'interruptor' ? [ic(icone), texto, marca] : [marca, texto]));
    i.addEventListener('change', e => { if (tipo === 'interruptor') som(i.checked ? 'ligar' : 'desligar'); aoMudar?.(i.checked, e); });
    n.entrada = i; n.desligar = d => { i.disabled = d; }; n.parcial = p => { i.indeterminate = p; };
    return comValor(n, () => i.checked, v => { i.checked = !!v; });
  }
  ui.interruptor = o => marcavel('interruptor', o);
  ui.caixa = o => marcavel('caixa', o);

  /* poucas opções curtas: segmentado. Com descrição ou mais de 5: lista de opções. */
  ui.escolha = ({ rotulo, rotuloOculto, opcoes = [], valor, aoMudar, dica, tam, desligado } = {}) => {
    const nome = U.uid('e'), longa = opcoes.length > 5 || opcoes.some(o => o.descricao); let atual = valor;
    const idx = () => opcoes.findIndex(o => o.valor === atual);
    const radios = opcoes.map((o, k) => el('input', { type: 'radio', name: nome, value: String(k), disabled: !!(desligado || o.desligado), 'aria-label': o.nome ? null : o.rotulo }));
    const grupo = el('div', { class: longa ? 'opcoes' : 'escolha' + (tam === 'p' ? ' escolha--p' : ''), style: { '--n': String(opcoes.length) } }, longa ? null : el('span.escolha-pino', { 'aria-hidden': 'true' }),
      opcoes.map((o, k) => el('label', { class: longa ? 'opcao' : 'escolha-op', 'data-dica': !o.nome ? o.rotulo : null }, radios[k], longa ? el('span.opcao-marca', { 'aria-hidden': 'true' }) : null, ic(o.icone, longa ? 18 : 16), el('span', { class: longa ? 'opcao-texto' : 'escolha-nome' }, o.nome ? el('span', { texto: o.nome }) : null, longa && o.descricao ? el('span.opcao-desc', { texto: o.descricao }) : null))));
    const pintar = () => { const i = idx(); radios.forEach((r, k) => { r.checked = k === i; }); grupo.style.setProperty('--i', String(Math.max(0, i))); grupo.classList.toggle('sem-valor', i < 0); medir(); };
    /* cada opção tem a largura do próprio texto, então o fundo que desliza mede a escolhida; no aperto, a fila rola */
    let pronta = false;   /* na primeira medida o fundo já nasce no lugar; só desliza quando a pessoa troca */
    const medir = () => { if (longa) return; const op = radios[idx()]?.closest('.escolha-op'); if (!op?.offsetWidth) return; grupo.style.setProperty('--x', op.offsetLeft + 'px'); grupo.style.setProperty('--w', op.offsetWidth + 'px'); if (!pronta) { pronta = true; setTimeout(() => grupo.classList.add('pronta'), 60); } if (grupo.scrollWidth > grupo.clientWidth + 1) grupo.scrollTo({ left: op.offsetLeft - (grupo.clientWidth - op.offsetWidth) / 2, behavior: CA.amb.calmo || !grupo.classList.contains('pronta') ? 'auto' : 'smooth' }); };
    if (!longa && typeof ResizeObserver === 'function') new ResizeObserver(medir).observe(grupo);
    grupo.addEventListener('change', e => { atual = opcoes[+e.target.value].valor; pintar(); aoMudar?.(atual, e); });
    const id = U.uid('r'), rot = rotuloDe(rotulo, rotuloOculto); if (rot) rot.id = id;
    const n = el('div.campo', { role: 'radiogroup', 'aria-labelledby': rot ? id : null }, rot, grupo, dica ? el('p.campo-dica', { texto: dica }) : null);
    n.desligar = d => radios.forEach(r => { r.disabled = d; }); pintar();
    return comValor(n, () => atual, v => { atual = v; pintar(); });
  };

  /* opcoes: [{valor,nome,descricao,icone,nota,grupo,desligado}] ou função */
  ui.selecao = ({ rotulo, rotuloOculto, opcoes = [], valor, aoMudar, busca, lugar = T('Escolha'), dica, largura, desligado, classe } = {}) => {
    const id = U.uid('x'), ops = () => typeof opcoes === 'function' ? opcoes() : opcoes; let atual = valor;
    const icone = el('span.selecao-ic'), nome = el('span.selecao-nome', { id: id + 'v' }), rot = rotuloDe(rotulo, rotuloOculto); if (rot) rot.id = id + 'r';
    const b = el('button.selecao', { type: 'button', id, 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-labelledby': rot ? `${id}r ${id}v` : null, disabled: !!desligado }, icone, nome, ic('seta-baixo', 16));
    const pintar = () => { const o = ops().find(x => x.valor === atual); icone.replaceChildren(...nos(ic(o?.icone))); icone.hidden = !o?.icone; nome.textContent = o ? o.nome : lugar; b.classList.toggle('sem-valor', !o); };
    const abrir = ultimo => {
      const itens = () => { let g; const r = []; for (const o of ops()) { if (o.grupo !== g) { g = o.grupo; if (g) r.push({ titulo: g }); } r.push({ nome: o.nome, descricao: o.descricao, icone: o.icone, nota: o.nota, desligado: o.desligado, termos: o.grupo, marcado: o.valor === atual, fazer: () => { if (o.valor === atual) return; atual = o.valor; pintar(); aoMudar?.(atual, o); } }); } return r; };
      ui.menu(b, itens, { papel: 'listbox', busca: busca ?? ops().length > 8, rotulo: rotulo || lugar, titulo: rotulo, ultimo, classe: 'menu--selecao', largura: largura || Math.max(b.offsetWidth, 180) });
    };
    b.addEventListener('click', () => abrir()); b.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (b.getAttribute('aria-expanded') !== 'true') abrir(e.key === 'ArrowUp'); } });
    const n = el('div.campo', { class: classe }, rot, b, dica ? el('p.campo-dica', { texto: dica }) : null); if (rot) rot.addEventListener('click', () => focar(b));
    n.entrada = b; n.desligar = d => { b.disabled = d; }; n.atualizar = pintar; pintar();
    return comValor(n, () => atual, v => { atual = v; pintar(); });
  };

  ui.deslizante = ({ rotulo, rotuloOculto, min = 0, max = 100, passo = 1, valor = min, formato = v => U.num(v, 2), aoMudar, aoTerminar, pontas, dica, desligado, padrao } = {}) => {
    const id = U.uid('z'), i = el('input.trilho', { type: 'range', id, min, max, step: passo, disabled: !!desligado }), saida = el('output.deslizante-valor', { for: id }); i.value = valor;
    const pintar = () => { const v = +i.value; saida.textContent = formato(v); i.setAttribute('aria-valuetext', formato(v)); i.style.setProperty('--p', (max === min ? 0 : (v - min) / (max - min)).toFixed(4)); };
    i.addEventListener('input', e => { pintar(); aoMudar?.(+i.value, e); }); i.addEventListener('change', e => aoTerminar?.(+i.value, e));
    if (padrao != null) i.addEventListener('dblclick', e => { i.value = padrao; pintar(); aoMudar?.(+i.value, e); aoTerminar?.(+i.value, e); });
    const n = el('div.campo.deslizante', el('div.deslizante-topo', rotuloDe(rotulo, rotuloOculto, id), saida), i, pontas ? el('div.deslizante-pontas', { 'aria-hidden': 'true' }, pontas.map(p => el('span', { texto: p }))) : null, dica ? el('p.campo-dica', { texto: dica }) : null);
    n.entrada = i; n.desligar = d => { i.disabled = d; }; pintar();
    return comValor(n, () => +i.value, v => { i.value = v; pintar(); });
  };

  ui.numero = ({ rotulo, rotuloOculto, valor = null, min = -Infinity, max = Infinity, passo = 1, casas = passo % 1 ? 2 : 0, sufixo, vazioOk = false, lugar, aoMudar, dica, desligado } = {}) => {
    const id = U.uid('n'); let atual = valor;
    const fmt = v => v == null ? '' : v.toLocaleString(CA.idioma.local, { useGrouping: false, maximumFractionDigits: casas }), arred = v => +v.toFixed(casas);
    const ponto = (1.1).toLocaleString(CA.idioma.local).includes('.'), ler = s => { s = s.trim(); if (!s) return null; if (ponto) s = s.replace(/,/g, ''); else if (/,/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(s) && !casas) s = s.replace(/\./g, ''); const v = Number(s); return Number.isFinite(v) ? v : undefined; };
    const i = el('input.entrada', { id, type: 'text', inputmode: casas ? 'decimal' : 'numeric', role: 'spinbutton', autocomplete: 'off', placeholder: lugar, disabled: !!desligado, 'aria-valuemin': Number.isFinite(min) ? min : null, 'aria-valuemax': Number.isFinite(max) ? max : null });
    const pintar = () => { i.value = fmt(atual); atual == null ? i.removeAttribute('aria-valuenow') : i.setAttribute('aria-valuenow', atual); menos.disabled = i.disabled || (atual != null && atual <= min); mais.disabled = i.disabled || (atual != null && atual >= max); };
    const por = v => { const novo = v == null ? (vazioOk ? null : atual) : arred(U.limitar(v, min, max)), mudou = novo !== atual; atual = novo; pintar(); if (mudou) aoMudar?.(atual); };
    const andar = d => por((atual ?? (Number.isFinite(min) ? min : 0)) + d * passo);
    const bt = (d, icone, rot) => { const b = ui.botaoIcone(icone, rot, () => { andar(d); }, { tam: 'p', dica: false }); b.tabIndex = -1; return b; };
    const menos = bt(-1, 'menos', T('Diminuir')), mais = bt(1, 'mais', T('Aumentar'));
    i.addEventListener('change', () => { const v = ler(i.value); v === undefined ? pintar() : por(v); });
    i.addEventListener('keydown', e => { const d = { ArrowUp: 1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key]; if (d) { e.preventDefault(); andar(d); } });
    const n = el('div.campo', rotuloDe(rotulo, rotuloOculto, id), el('div.campo-caixa.numero', menos, i, sufixo ? el('span.campo-sufixo', { texto: sufixo }) : null, mais), dica ? el('p.campo-dica', { texto: dica }) : null);
    n.entrada = i; n.desligar = d => { i.disabled = d; pintar(); }; pintar();
    return comValor(n, () => atual, v => { atual = v; pintar(); });
  };

  /* ---------- abas ---------- */
  /* itens: [{id,nome,icone,conta,montar(caixa) -> desmontar?}] */
  ui.abas = (itens, { valor = itens[0]?.id, aoMudar, rotulo } = {}) => {
    const base = U.uid('a'); let atual = null, desmontar = null;
    const risco = el('span.abas-risco', { 'aria-hidden': 'true' }), painel = itens.some(i => i.montar) ? el('div.abas-painel', { role: 'tabpanel', id: base + 'p', tabindex: '-1' }) : null;
    const bs = itens.map(i => el('button.aba', { type: 'button', role: 'tab', id: base + i.id, 'aria-controls': painel ? base + 'p' : null, onclick: () => ir(i.id) }, ic(i.icone, 16), el('span', { texto: i.nome }), i.conta != null ? el('span.aba-conta', { texto: U.num(i.conta) }) : null));
    const rol = el('div.abas-rol', { role: 'tablist', 'aria-label': rotulo }, bs, risco), n = el('div.abas', rol, painel);
    const medir = () => { const b = bs[itens.findIndex(i => i.id === atual)]; if (b?.offsetWidth) { risco.style.transform = `translateX(${b.offsetLeft}px) scaleX(${b.offsetWidth / 100})`; } };
    function ir(id, calado) {
      const k = itens.findIndex(i => i.id === id); if (k < 0 || id === atual) return; atual = id;
      bs.forEach((b, j) => { b.setAttribute('aria-selected', String(j === k)); b.tabIndex = j === k ? 0 : -1; }); medir(); if (!calado) bs[k].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      if (painel) { try { desmontar?.(); } catch (e) { console.error(e); } const c = el('div.abas-conteudo'); painel.replaceChildren(c); painel.setAttribute('aria-labelledby', base + id); desmontar = itens[k].montar?.(c) || null; if (typeof desmontar !== 'function') desmontar = null; }
      if (!calado) aoMudar?.(id);
    }
    rol.addEventListener('keydown', e => { const k = itens.findIndex(i => i.id === atual), m = itens.length, j = { ArrowRight: (k + 1) % m, ArrowLeft: (k - 1 + m) % m, Home: 0, End: m - 1 }[e.key]; if (j == null) return; e.preventDefault(); ir(itens[j].id); focar(bs[j]); });
    let ro = null; if (window.ResizeObserver) { ro = new ResizeObserver(() => { medir(); quadro(() => rol.classList.add('medida')); }); ro.observe(rol); }
    n.ir = id => ir(id, true); n.desmontar = () => { ro?.disconnect(); desmontar?.(); desmontar = null; }; ir(valor, true);
    return comValor(n, () => atual, v => ir(v, true));
  };

  /* ---------- dicas em [data-dica] ---------- */
  let dica = null, dicaDe = null, tDica = 0, sumiuEm = 0;
  function mostrarDica(alvo) {
    esconderDica(); const texto = alvo.dataset.dica; if (!texto || !alvo.isConnected || alvo.hasAttribute('data-aberto')) return;
    dica = el('div.dica', { role: 'tooltip', id: 'dica-atual' }, el('span', { texto }), alvo.dataset.dicaAtalho ? el('span.dica-atalho', { texto: ui.atalhoTexto(alvo.dataset.dicaAtalho) }) : null);
    hospedeiro(alvo).append(dica); porCima(dica); ui.colocar(dica, alvo, { lado: alvo.dataset.dicaLado || 'baixo', alinhar: 'centro', folga: 7 }); dicaDe = alvo;
    if (alvo.getAttribute('aria-label') !== texto && !alvo.hasAttribute('aria-describedby')) alvo.setAttribute('aria-describedby', 'dica-atual');
    doc.addEventListener('scroll', rolou, { capture: true, passive: true });
  }
  const rolou = e => { if (!dicaDe || e.target.contains?.(dicaDe)) esconderDica(); };
  function esconderDica() { clearTimeout(tDica); if (!dica) return; doc.removeEventListener('scroll', rolou, true); if (dicaDe.getAttribute('aria-describedby') === 'dica-atual') dicaDe.removeAttribute('aria-describedby'); dica.remove(); dica = dicaDe = null; sumiuEm = Date.now(); }
  const alvoDica = e => e.target.closest?.('[data-dica]');
  doc.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const a = alvoDica(e); if (a === dicaDe && a) return; if (!a) { if (dica || tDica) esconderDica(); return; } clearTimeout(tDica); if (Date.now() - sumiuEm < 300 || dica) mostrarDica(a); else tDica = setTimeout(() => mostrarDica(a), 480); });
  doc.addEventListener('pointerout', e => { const a = alvoDica(e); if (a && !a.contains(e.relatedTarget)) esconderDica(); });
  doc.addEventListener('pointerdown', esconderDica, true);
  doc.addEventListener('focusin', e => { const a = alvoDica(e); if (!a) return esconderDica(); let v = false; try { v = a.matches(':focus-visible'); } catch (x) { /* navegador antigo */ } if (v && !CA.amb.toque) { clearTimeout(tDica); tDica = setTimeout(() => mostrarDica(a), 250); } });
  doc.addEventListener('focusout', esconderDica);
  doc.addEventListener('keydown', e => { if (dica && e.key !== 'Tab' && e.key !== 'Shift') esconderDica(); }, true);

  /* ---------- peças de leitura ---------- */
  ui.vazio = ({ icone, arte, titulo, texto, acao } = {}) => el('div.vazio', arte ? el('div.vazio-arte', arte) : icone ? el('div.vazio-ic', ic(icone, 24)) : null, titulo ? el('h2.vazio-titulo', { texto: titulo }) : null, texto ? el('p.vazio-texto', { texto }) : null, acao ? (acao.nodeType ? acao : ui.botao({ tipo: 'principal', ...acao })) : null);
  ui.esqueleto = (linhas = 3, { titulo = false } = {}) => el('div.esqueleto', { 'aria-hidden': 'true' }, titulo ? el('span.esqueleto-titulo') : null, Array.from({ length: linhas }, (_, i) => el('span', { style: { width: (i === linhas - 1 ? 58 : [100, 94, 97, 90][i % 4]) + '%' } })));
  ui.progresso = ({ valor = null, rotulo = T('Andamento'), max = 100 } = {}) => {
    const barra = el('span.progresso-barra'), n = el('div.progresso', { role: 'progressbar', 'aria-label': rotulo, 'aria-valuemin': 0, 'aria-valuemax': max }, barra); let atual;
    comValor(n, () => atual, v => { atual = v; n.classList.toggle('sem-fim', v == null); if (v == null) n.removeAttribute('aria-valuenow'); else { n.setAttribute('aria-valuenow', Math.round(v)); barra.style.transform = `scaleX(${U.limitar(v / max, 0, 1)})`; } }); n.valor = valor; return n;
  };
  ui.chip = ({ texto, icone, marcado, fazer, aoTirar, titulo } = {}) => {
    const dentro = [ic(icone, 14), el('span.chip-texto', { texto })], tirar = aoTirar ? el('button.chip-x', { type: 'button', 'aria-label': T('Tirar ') + texto, onclick: e => { e.stopPropagation(); aoTirar(e); } }, ic('fechar', 14)) : null;
    if (!fazer) return el('span.chip', { class: tirar ? 'com-x' : '', 'data-dica': titulo }, dentro, tirar);
    const b = el(tirar ? 'button.chip-alvo' : 'button.chip.chip--botao', { type: 'button', 'aria-pressed': marcado == null ? null : String(!!marcado), 'data-dica': titulo, onclick: e => fazer(e, b) }, dentro); b.marcar = m => b.setAttribute('aria-pressed', String(!!m));
    return tirar ? el('span.chip.chip--botao.com-x', b, tirar) : b;
  };
  ui.selo = (texto, tipo = 'neutro') => el('span.selo', { class: 'selo--' + tipo, texto });
  /* itens: [{nome,descricao,icone|inicio,nota,fim,marcado,fazer}] ; fim: elemento ou lista (botões ficam fora do alvo da linha) */
  ui.lista = (itens, { rotulo, vazio } = {}) => !itens.length && vazio ? (vazio.nodeType ? vazio : ui.vazio(vazio)) : el('ul.lista', { role: 'list', 'aria-label': rotulo }, itens.map(i => el('li.lista-item', { class: i.marcado ? 'marcado' : '' }, el(i.fazer ? 'button.lista-alvo' : 'div.lista-alvo', { type: i.fazer ? 'button' : null, 'aria-current': i.marcado ? 'true' : null, onclick: i.fazer ? e => i.fazer(e) : null }, i.inicio || (i.icone ? el('span.lista-ic', ic(i.icone)) : null), el('span.lista-texto', el('span.lista-nome', { texto: i.nome }), i.descricao ? el('span.lista-desc', { texto: i.descricao }) : null), i.nota ? el('span.lista-nota', { texto: i.nota }) : null), i.fim ? el('span.lista-fim', i.fim) : null)));
  /* linha de ajuste: nome e explicação à esquerda, controle à direita (embaixo: true põe o controle na linha de baixo) */
  ui.ajuste = ({ nome, descricao, controle, embaixo } = {}) => el('div.ajuste', { class: embaixo ? 'ajuste--embaixo' : '' }, el('div.ajuste-texto', el('div.ajuste-nome', { texto: nome }), descricao ? el('div.ajuste-desc', typeof descricao === 'string' ? { texto: descricao } : null, typeof descricao === 'string' ? null : descricao) : null), controle ? el('div.ajuste-controle', controle) : null);
  ui.grupo = ({ titulo, descricao, filhos } = {}) => el('section.grupo', titulo ? el('h3.grupo-titulo', { texto: titulo }) : null, descricao ? el('p.grupo-desc', { texto: descricao }) : null, el('div.grupo-linhas', filhos));
  /* colunas: [{id,nome,num,formato}] ; linhas: objetos ou elementos por célula */
  ui.tabela = ({ colunas, linhas, rotulo }) => el('div.tabela-caixa', { tabindex: '0', role: 'region', 'aria-label': rotulo || T('Tabela') }, el('table.tabela', el('thead', el('tr', colunas.map(c => el('th', { scope: 'col', class: c.num ? 'num' : '', texto: c.nome })))), el('tbody', linhas.map(l => el('tr', colunas.map(c => { const v = !c.formato ? l[c.id] : c.formato.length > 1 ? c.formato(l[c.id], l) : c.formato(l[c.id]); return el('td', { class: c.num ? 'num' : '' }, v == null ? '' : v.nodeType ? v : String(v)); }))))));
})(window.CA);
