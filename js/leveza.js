/* Murmelyn: leveza (CA.leveza). Mede os quadros enquanto uma resposta chega. Se o aparelho não dá conta, desliga o enfeite antes de travar:
   a tinta que seca, a sombra e metade dos quadros da gota. Volta tudo ao normal quando sobra folga.
   CA.leveza = { leve: bool, ocioso(fn) }   html[data-leve] serve para o CSS. */
'use strict';
(function (CA) {
  const L = CA.leveza = { leve: false, ocioso: fn => window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(() => fn({ timeRemaining: () => 6 }), 60) };
  let antes = 0, media = 16, ruins = 0, bons = 0, quadro = 0, base = 16.7;
  const vivos = new Set();
  function por(v) { if (L.leve === v) return; L.leve = v; document.documentElement.toggleAttribute('data-leve', v); }
  function medir(t) {
    quadro = 0; if (!vivos.size || document.hidden) { antes = 0; return; }
    if (antes) { const d = Math.min(200, t - antes); if (d > 3) { base = Math.min(base, Math.max(d, 7)); media += (d - media) * .1; if (media > 24) { bons = 0; if (++ruins > 12) por(true); } else if (media < 18.5) { ruins = 0; if (++bons > 240) por(false); } } }
    antes = t; quadro = requestAnimationFrame(medir);
  }
  CA.bus.on('resposta:inicio', ({ no } = {}) => { if (!no) return; vivos.add(no.id); media = 16; ruins = 0; if (!quadro) quadro = requestAnimationFrame(medir); });
  const fim = ({ no } = {}) => { if (no) vivos.delete(no.id); };
  CA.bus.on('resposta:fim', fim); CA.bus.on('resposta:erro', fim);
})(window.CA);
