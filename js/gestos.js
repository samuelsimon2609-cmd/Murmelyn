/* Murmelyn: continuidade entre telas e gestos de arrastar (CA.gestos). Completa js/movimento.js, com as mesmas curvas.
   Regras: o que abre vem de onde foi tocado, o que troca sai para o lado certo, o que o dedo puxa acompanha o dedo e volta
   se a pessoa desistir. Só transform e opacity, e um movimento novo assume o anterior no ponto em que ele estava.
     sairTela(col, casa)  entrarTela(col, de, para)  voltarConversa(fio, rodape)     telas do menu lateral
     ramo(conv, paiId, lado)                                                        trocar entre versões de uma mensagem
     tirarDaBandeja(bandeja, li, redesenhar)                                        anexo que sai e os outros encostam
     soltarPara(el, {eixo, limite, aoSair})                                         arrastar para dispensar */
'use strict';
(function (CA) {
  const G = window.Anima || null, doc = document, U = CA.util, M = () => CA.mov, calmo = () => CA.amb.calmo || doc.hidden || !G, rtl = () => CA.idioma.dir === 'rtl' ? -1 : 1;
  const SAI = 'cubic-bezier(.165,.84,.44,1)', VAI = 'cubic-bezier(.4,0,1,1)';

  /* ---------- telas ---------- */
  /* a coluna antiga já foi desligada: aqui ela só termina de sair, por cima e sem receber toque */
  let saindo = null;
  function sairTela(col, casa) {
    saindo?.remove(); saindo = null; if (!col || calmo() || !col.animate || casa.hidden) return; const r = col.getBoundingClientRect(), p = casa.parentElement.getBoundingClientRect(); if (!r.width || col.getElementsByTagName('*').length > 2500) return;
    const capa = CA.util.el('div.ges-saindo', { 'aria-hidden': 'true' }), t = casa.getBoundingClientRect(); capa.inert = true; Object.assign(capa.style, { top: t.top - p.top + 'px', left: t.left - p.left + 'px', width: t.width + 'px', height: t.height + 'px' });
    casa.parentElement.append(capa); capa.append(col); Object.assign(col.style, { position: 'absolute', top: r.top - t.top + 'px', left: r.left - t.left + 'px', width: r.width + 'px', margin: 0 }); saindo = capa;
    const a = capa.animate([{ opacity: 1 }, { opacity: 0, transform: `translateY(${sentido * -8}px)` }], { duration: 130, easing: VAI, fill: 'forwards' }), fim = () => { capa.remove(); if (saindo === capa) saindo = null; }; a.finished?.then?.(fim, fim); setTimeout(fim, 260);
  }
  const ordemDe = id => CA.itensLateral.lista().findIndex(i => i.id === id); let sentido = 1;
  function entrarTela(col, de, para) {
    const a = ordemDe(de), b = ordemDe(para); sentido = a >= 0 && b >= 0 && b < a ? -1 : 1; if (calmo()) return void M()?.entrar?.(col, 'veu');
    /* animação do navegador, e não por JavaScript: segue lisa mesmo se a tela ainda estiver montando alguma coisa */
    col.animate([{ opacity: 0, transform: `translateY(${14 * sentido}px)` }, { opacity: 1, transform: 'none' }], { duration: 320, easing: SAI });
    /* as grades chegam em sequência curta, só o que está à vista */
    requestAnimationFrame(() => setTimeout(() => { const l = [...col.querySelectorAll('.dia-grade>*,.com-grade>*,.age-ul>*,.orgp-grade>*,.ass-grade>*,.crc-grade>*')].filter(n => { const r = n.getBoundingClientRect(); return r.height && r.top < window.innerHeight && r.bottom > 0; }); M()?.lista?.(l, { max: 14 }); }, 40));
  }
  /* a conversa sai por baixo enquanto a tela nova chega: para o app ela já está escondida, só o desenho termina o caminho */
  let indo = 0;
  function sairConversa(fio, rodape) {
    if (calmo() || fio.hidden || !fio.animate) return; const casa = fio.parentElement.getBoundingClientRect(), l = [[fio, 'translateY(-8px)'], [rodape, 'translateY(12px)']]; const rs = l.map(([n]) => n.getBoundingClientRect()); if (!rs[0].width) return; const eu = ++indo;
    l.forEach(([n, t], i) => { n.style.setProperty('--ges-t', rs[i].top - casa.top + 'px'); n.style.setProperty('--ges-l', rs[i].left - casa.left + 'px'); n.style.setProperty('--ges-w', rs[i].width + 'px'); n.style.setProperty('--ges-h', rs[i].height + 'px'); n.classList.add('ges-indo'); n.animate([{ opacity: 1 }, { opacity: 0, transform: t }], { duration: 130, easing: VAI, fill: 'none' }); });
    setTimeout(() => { if (eu === indo) l.forEach(([n]) => n.classList.remove('ges-indo')); }, 125);
  }
  function voltarConversa(fio, rodape) { indo++; for (const n of [fio, rodape]) n.classList.add('ges-voltou');   /* a saudação já se apresentou: na volta ela não repete a entrada */ fio.classList.remove('ges-indo'); rodape.classList.remove('ges-indo'); if (calmo()) return; for (const [n, y] of [[fio.querySelector('.fio-col') || fio, -8], [rodape.querySelector('.cmp-doca') || rodape, 14]]) if (n) n.animate([{ opacity: 0, transform: `translateY(${y}px)` }, { opacity: 1, transform: 'none' }], { duration: 300, easing: SAI }); }

  /* ---------- versões de uma mensagem: a de antes vem da esquerda, a de depois da direita ---------- */
  function ramo(conv, paiId, lado) {
    if (calmo()) return; const cam = CA.conversas.caminho(conv), i = paiId ? cam.findIndex(n => n.id === paiId) + 1 : 0, els = cam.slice(i, i + 5).map(n => CA.mensagens?.elementoDe?.(n.id)).filter(Boolean);
    els.forEach((n, k) => G.fromTo(n, { x: 26 * lado * rtl(), opacity: 0 }, { x: 0, opacity: 1, duration: .36, delay: k * .03, ease: 'power3.out', clearProps: 'transform,opacity', overwrite: true }));
  }

  function tirarDaBandeja(bandeja, li, redesenhar) {
    if (!li || calmo()) return redesenhar(); const antes = [...bandeja.children].filter(n => n !== li).map(n => n.getBoundingClientRect().left); li.style.pointerEvents = 'none';
    G.to(li, { scale: .8, opacity: 0, duration: .12, ease: 'power2.in', onComplete() { redesenhar(); [...bandeja.children].forEach((n, k) => { const d = (antes[k] ?? 0) - n.getBoundingClientRect().left; if (antes[k] !== undefined && Math.abs(d) > 1) G.fromTo(n, { x: d }, { x: 0, duration: .26, ease: 'power3.out', clearProps: 'transform' }); }); } });
  }

  /* ---------- arrastar para dispensar ---------- */
  /* o elemento segue o dedo; soltar longe ou com impulso termina o caminho, soltar perto volta com mola */
  function soltarPara(el, { alca = el, eixo = 'x', sentidos = [-1, 1], limite = 90, quando = () => true, aoSair }) {
    let id = null, x0 = 0, y0 = 0, d = 0, preso = false, passou = false, amostras = []; const pega = e => eixo === 'x' ? e.clientX - x0 : e.clientY - y0, outro = e => eixo === 'x' ? e.clientY - y0 : e.clientX - x0;
    alca.addEventListener('pointerdown', e => { if (id !== null || e.button || e.pointerType === 'mouse' || !quando(e) || e.target.closest('input,textarea,select,[role=slider],.palco-alca')) return; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; d = 0; preso = passou = false; amostras = [[e.timeStamp, 0]]; });
    alca.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return; const v = pega(e); if (!preso) { if (Math.abs(outro(e)) > 9 && Math.abs(v) < 9) { id = null; return; } if (Math.abs(v) < 9) return; if (!sentidos.includes(Math.sign(v))) { id = null; return; } preso = true; G?.killTweensOf(el); try { alca.setPointerCapture(id); } catch (x) { /* já solto */ } }
      d = sentidos.includes(Math.sign(v)) ? v : v / 6; const la = sentidos.includes(Math.sign(d)) && Math.abs(d) > limite; if (la !== passou) { passou = la; CA.casca?.vibrar?.(5); }   /* um toque leve conta que dali já pode soltar */
      amostras.push([e.timeStamp, d]); if (amostras.length > 6) amostras.shift(); el.style.transform = eixo === 'x' ? `translateX(${d}px)` : `translateY(${d}px)`; if (eixo === 'x') el.style.opacity = String(U.limitar(1 - Math.abs(d) / 260, .25, 1));
    });
    const fim = (e, cancelou) => {
      if (e.pointerId !== id) return; id = null; if (!preso) return; const a = amostras[0], z = amostras.at(-1), v = (z[1] - a[1]) / Math.max(1, z[0] - a[0]), vai = !cancelou && sentidos.includes(Math.sign(d)) && (Math.abs(d) > limite || (Math.abs(d) > 18 && Math.abs(v) > .5 && Math.sign(v) === Math.sign(d)));
      const evitarClique = x => { x.stopPropagation(); x.preventDefault(); }; el.addEventListener('click', evitarClique, { capture: true, once: true }); setTimeout(() => el.removeEventListener('click', evitarClique, true), 60);
      const limpa = () => { el.style.transform = el.style.opacity = ''; }; if (vai) { const longe = Math.sign(d) * ((eixo === 'x' ? el.offsetWidth : el.offsetHeight) + 40); if (calmo()) { limpa(); aoSair(); return; } G.to(el, { [eixo]: longe, opacity: eixo === 'x' ? 0 : 1, duration: U.limitar(Math.abs(longe - d) / Math.max(900, Math.abs(v) * 1000), .1, .24), ease: 'power1.in', onComplete: () => { aoSair(); setTimeout(() => G.set(el, { clearProps: 'transform,opacity' }), 30); } }); }
      else if (calmo()) limpa(); else G.to(el, { x: 0, y: 0, opacity: 1, duration: .38, ease: 'back.out(1.5)', clearProps: 'transform,opacity' });
    };
    alca.addEventListener('pointerup', e => fim(e, false)); alca.addEventListener('pointercancel', e => fim(e, true));
  }

  /* ---------- de onde veio o toque: diálogo e painel nascem desse ponto ---------- */
  let toque = null; doc.addEventListener('pointerdown', e => { toque = { x: e.clientX, y: e.clientY, t: performance.now() }; }, { capture: true, passive: true });
  function nascer(dlg) { if (!toque || performance.now() - toque.t > 900 || CA.amb.celular) return; const r = dlg.getBoundingClientRect(); if (r.width) dlg.style.transformOrigin = `${Math.round(U.limitar(toque.x - r.left, -r.width, r.width * 2))}px ${Math.round(U.limitar(toque.y - r.top, -r.height, r.height * 2))}px`; }

  CA.aoIniciar(function gestos() {
    const camadas = doc.getElementById('camadas') || doc.body;
    if (typeof MutationObserver !== 'undefined') new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && n.matches('dialog.dialogo')) nascer(n); }).observe(camadas, { childList: true });
    /* avisos: arrastar para o lado dispensa */
    const aviso = CA.ui.aviso; CA.ui.aviso = (...a) => { const v = aviso(...a); if (v?.el && !v.el._arrasta) { v.el._arrasta = true; soltarPara(v.el, { limite: 70, aoSair: () => { v.el.style.visibility = 'hidden'; v.fechar(); } }); } return v; };
    /* painel que cobre a tela no celular: puxar para baixo pelo topo fecha */
    const palco = doc.getElementById('palco'), topo = palco?.querySelector('.palco-topo'); if (topo) soltarPara(palco, { alca: topo, eixo: 'y', sentidos: [1], limite: 120, quando: e => getComputedStyle(palco).position === 'fixed' && !e.target.closest('button,a'), aoSair: () => CA.casca.palco.fechar() });
    /* cartões e linhas que respondem ao dedo com o mesmo aperto dos botões já vêm do movimento.js */
  }, 215);
  for (const e of ['conversa:abriu', 'modo:trocou']) CA.bus.on(e, () => { for (const n of doc.querySelectorAll('.ges-voltou')) n.classList.remove('ges-voltou'); });
  CA.gestos = { sairTela, sairConversa, entrarTela, voltarConversa, ramo, tirarDaBandeja, soltarPara };
})(window.CA);
