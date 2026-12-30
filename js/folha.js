/* Murmelyn: a folha (CA.folha). A tela inicial é mata; ao começar a conversa, uma folha de papel nasce no lugar do campo e cobre tudo.
   Numa conversa nova ela volta para dentro do campo. Enquanto a pessoa escreve no início, a gota do fundo balança.
   Só clip-path e transform. Com pouco movimento, alto contraste ou aba escondida, a troca é direta. */
'use strict';
(function (CA) {
  CA.aoIniciar(function folha() {
    const p = document.getElementById('principal'), v = document.getElementById('vista'); if (!p || !v || !p.animate) return;
    const raiz = document.documentElement, naMata = () => p.classList.contains('vazia') && v.hidden;
    const livre = () => !CA.amb.calmo && !document.hidden && raiz.dataset.contraste !== 'alto';
    let antes = naMata(), campo = null, viva = null, letras = 0;
    const medir = () => { const c = p.querySelector('.cmp'); if (!c) return null; const r = c.getBoundingClientRect(), b = p.getBoundingClientRect(); return r.width ? [r.top - b.top, b.right - r.right, b.bottom - r.bottom, r.left - b.left].map(x => Math.max(0, x)) : null; };
    const guardar = () => { if (naMata() && !viva) campo = medir() || campo; };
    const corte = (l, raio) => `inset(${l.map(x => x.toFixed(1) + 'px').join(' ')} round ${raio})`;
    const limpar = () => { viva?.no.remove(); viva = null; p.classList.remove('folha-indo'); };
    function correr(paraMata) {
      const cheio = corte([0, 0, 0, 0], CA.amb.celular ? '0px' : raiz.dir === 'rtl' ? '0px 22px 22px 0px' : '22px 0px 0px 22px');
      const lugar = paraMata ? medir() : campo; if (!lugar) return; const pequeno = corte(lugar, '26px'), veio = viva && getComputedStyle(viva.no).clipPath;
      if (viva) { viva.a.cancel(); viva.no.remove(); }
      const no = CA.util.el('div.folha-viva', { 'aria-hidden': 'true' }); p.classList.toggle('folha-indo', !paraMata); p.append(no);
      const a = no.animate([{ clipPath: veio || (paraMata ? cheio : pequeno) }, { clipPath: paraMata ? pequeno : cheio }], { duration: paraMata ? 460 : 620, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'both' });
      const eu = viva = { no, a }; a.finished.then(() => { if (viva === eu) limpar(); }, () => {});
    }
    const olhar = () => {
      const agora = naMata(); if (agora === antes) return; antes = agora; p.style.removeProperty('--giro'); letras = 0;
      if (!livre() || (CA.amb.celular && !v.hidden)) return limpar();
      correr(agora);
    };
    const o = new MutationObserver(olhar); o.observe(p, { attributes: true, attributeFilter: ['class'] }); o.observe(v, { attributes: true, attributeFilter: ['hidden'] });
    for (const e of ['pointerdown', 'keydown', 'input']) document.addEventListener(e, guardar, { capture: true, passive: true });
    window.addEventListener('resize', () => { limpar(); guardar(); }); CA.bus.on('pronto', () => requestAnimationFrame(guardar));
    p.addEventListener('input', e => { if (!naMata() || !livre() || !e.target.closest?.('.cmp')) return; letras++; p.style.setProperty('--giro', (letras % 2 ? -1.6 : 1.1) + 'deg'); p.style.setProperty('--sopro', String(1 + Math.min(e.target.value?.length || 0, 80) / 1600)); });
    CA.folha = { medir, limpar };
  }, 895);
})(window.CA);
