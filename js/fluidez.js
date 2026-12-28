/* Murmelyn: fluidez. O destaque do item ativo desliza de um para o outro, e a tela que abre chega em sequência.
   O deslize é uma animação no ::before do item novo, partindo de onde o antigo estava: nada a mais no DOM e nada a refazer
   quando a lista é redesenhada. Respeita "menos movimento" (CA.amb.calmo). */
'use strict';
(function (CA) {
  const CURVA = 'cubic-bezier(.32,.72,0,1)';
  function deslizar(raiz, seletor) {
    let antes = null, quem = null, pedido = 0; const medir = n => { const r = n.getBoundingClientRect(), c = raiz.getBoundingClientRect(); return { y: r.top - c.top + raiz.scrollTop, a: r.height }; };
    const ver = () => {
      pedido = 0; const n = raiz.querySelector(seletor); if (!n) { antes = null; quem = null; return; } const id = n.dataset.id || n.textContent, agora = medir(n); if (!agora.a) return;
      if (antes && id !== quem && !CA.amb.calmo && n.animate) { const d = antes.y - agora.y; if (d && Math.abs(d) < 900) try { n.animate([{ transform: `translateY(${d}px) scaleY(${antes.a / agora.a})` }, { transform: 'none' }], { duration: Math.min(420, 240 + Math.abs(d) * .35), easing: CURVA, pseudoElement: '::before' }); } catch (e) { /* sem animação em pseudoelemento */ } }
      antes = agora; quem = id;
    };
    const o = new MutationObserver(() => { if (!pedido) pedido = requestAnimationFrame(ver); }); o.observe(raiz, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] }); ver(); return () => o.disconnect();
  }
  function chegar(n) { if (!n || CA.amb.calmo) return; n.classList.add('chegando'); setTimeout(() => n.classList.remove('chegando'), 700); }
  CA.aoIniciar(function fluidez() {
    const l = document.querySelector('#lateral'); for (const [s, a] of [['.lat-itens', '.lat-item.ativo'], ['.lat-lista', '.lat-conv.ativa']]) { const n = l?.querySelector(s); if (n) deslizar(n, a); }
    CA.bus.on('vista', ({ id }) => { if (id) chegar(document.querySelector('#vista .vista-col')); });
    /* o diálogo de ajustes nasce a cada abertura */
    new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) { const nav = n.nodeType === 1 && n.querySelector?.('.aj-nav'); if (nav && !nav.dataset.desliza) { nav.dataset.desliza = '1'; deslizar(nav, '.aj-item.ativo'); } } }).observe(document.body, { childList: true });
  }, 200);
  CA.fluidez = { deslizar, chegar };
})(window.CA);
