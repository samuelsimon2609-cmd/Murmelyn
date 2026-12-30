/* Murmelyn: a forma grande atrás da tela inicial. Uma só forma que se refaz em cada modo:
   Conversa é a folha, Codlyn é o sinal de comando com o cursor, Buildlyn é um bloco com medidas.
   O contorno passa de um para o outro ponto a ponto; os detalhes (cursor, faces, cotas) entram depois, por CSS, a partir de data-forma.
   Quem escreve mexe nela: a folha balança (js/folha.js), o cursor anda e o bloco abre, pelas variáveis --giro e --sopro. */
'use strict';
(function (CA) {
  const FORMAS = {
    conversa: 'M20.3 38.5C22.3 21.6 35.6 8.3 52.5 6.3C69.4 4.2 85.5 13.9 91.5 29.7C97.6 45.6 92.1 63.6 78.2 73.3C54.5 89.9 38 92 7 94C18 82 16.6 68.3 20.3 38.5Z',
    codlyn: 'M30.7 14.8L70.4 49L30.7 83.2L21.3 72.8L49.6 49L21.3 25.2Z',
    buildlyn: 'M52 9L86 28.5L86 67.5L52 87L18 67.5L18 28.5Z'
  }, N = 144, DURA = 820, contornos = {};
  const MOLDE = `<svg viewBox="0 0 100 100" focusable="false"><path class="fundo-forma" d="${FORMAS.conversa}"/><rect class="fundo-cursor" x="70" y="72" width="21" height="9.5" rx="3"/><g class="fundo-bloco"><path class="fb-topo" d="M52 9L86 28.5L52 48L18 28.5Z"/><path class="fb-esq" d="M18 28.5L52 48L52 87L18 67.5Z"/><path class="fb-dir" d="M86 28.5L52 48L52 87L86 67.5Z"/></g><g class="fundo-cotas"><path pathLength="1" d="M92 30L92 68M89.8 30L94.2 30M89.8 68L94.2 68"/><path pathLength="1" d="M55 91.5L88 72.6M53.9 89.6L56.1 93.4M86.9 70.7L89.1 74.5"/></g></svg>`;
  let casa = null, forma = null, atual = null, quadro = 0, pontos = null;

  /* pontos à mesma distância uns dos outros, em volta do contorno */
  function contorno(id) {
    if (contornos[id]) return contornos[id];
    const p = forma.cloneNode(); p.setAttribute('d', FORMAS[id]); if (!p.getPointAtLength) return null;
    const L = p.getTotalLength(); return (contornos[id] = Array.from({ length: N }, (_, i) => { const q = p.getPointAtLength(L * i / N); return [q.x, q.y]; }));
  }
  /* começa o contorno novo no ponto que faz cada um andar menos: a forma se dobra em vez de girar */
  function alinhar(a, b) {
    let melhor = Infinity, k = 0;
    for (let s = 0; s < N; s += 2) { let d = 0; for (let i = 0; i < N; i += 4) { const p = a[i], q = b[(i + s) % N]; d += (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; } if (d < melhor) { melhor = d; k = s; } }
    return b.map((_, i) => b[(i + k) % N]);
  }
  const suave = t => { const c = 1.15; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };      // passa um tico do ponto e assenta
  function mudar(id) {
    if (!FORMAS[id]) id = 'conversa'; if (id === atual) return; const antes = atual; atual = id; cancelAnimationFrame(quadro); casa.dataset.forma = id;
    const fim = () => { quadro = 0; pontos = null; forma.setAttribute('d', FORMAS[id]); casa.classList.remove('mudando'); };
    const de = antes && !CA.amb.calmo && casa.getClientRects().length ? pontos || contorno(antes) : null, para = de && contorno(id); if (!para) { fim(); return; }
    const alvo = alinhar(de, para), t0 = performance.now(); casa.classList.add('mudando');
    const passo = agora => {
      const t = Math.min(1, Math.max(0, (agora - t0) / DURA)); if (t >= 1) { fim(); return; } const k = suave(t);
      pontos = de.map((p, i) => [p[0] + (alvo[i][0] - p[0]) * k, p[1] + (alvo[i][1] - p[1]) * k]);
      forma.setAttribute('d', 'M' + pontos.map(p => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L') + 'Z'); quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
  }
  CA.aoIniciar(() => {
    const p = document.getElementById('principal'); if (!p) return;
    casa = CA.util.el('div.fundo-vivo', { 'aria-hidden': 'true' }); casa.innerHTML = MOLDE; forma = casa.querySelector('.fundo-forma'); p.append(casa);
    const ver = () => mudar(CA.modos?.atual() || 'conversa'); ver(); CA.bus.on('modo:trocou', ver); CA.bus.on('conversa:abriu', ver);
  }, 340);
  CA.fundo = { mudar, get atual() { return atual; } };
})(window.CA);
