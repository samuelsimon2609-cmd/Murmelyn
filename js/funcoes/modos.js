/* Murmelyn: os três modos, Conversa, Codlyn e Buildlyn, e a troca entre eles na tela inicial.
   Conversa vazia troca no lugar, com o que já foi escrito. Com mensagens, vai para a última daquele modo ou abre uma nova.
   CA.modos = { atual(conv), trocar(id), proximo(), montar(cima, baixo), saudacao(), gota() } */
'use strict';
(function (CA) {
  const { el } = CA.util, ui = () => CA.ui, C = () => CA.conversas, bus = CA.bus, conv = () => C()?.atual?.(), P = () => CA.pastaProjeto;
  const MODOS = [
    { id: 'conversa', nome: T('Conversa'), icone: 'conversa' },
    { id: 'codlyn', nome: 'Codlyn', icone: 'codigo', gota: 'cursor', frase: T('Vamos programar o quê?'), dito: T('Codlyn ligado'), liga: c => { c.codlyn = { modo: 'perguntar', tarefas: [], regras: [] }; c.params.voltas = 200; } },
    { id: 'buildlyn', nome: 'Buildlyn', icone: 'caixa', gota: 'camadas', frase: T('Vamos construir o quê?'), dito: T('Buildlyn ligado'), liga: c => { c.buildlyn = { atual: null }; } }
  ], achar = id => MODOS.find(m => m.id === id) || MODOS[0];
  const atual = (c = conv()) => c?.codlyn ? 'codlyn' : c?.buildlyn ? 'buildlyn' : 'conversa', vazia = c => !!c && !Object.keys(c.nos || {}).length, ultima = {}; let veio = null;
  const lembrar = c => { if (c && !vazia(c)) ultima[atual(c)] = c.id; }; bus.on('conversa:abriu', lembrar); bus.on('resposta:inicio', ({ conv: c }) => { if (c?.id === conv()?.id) lembrar(c); });

  async function trocar(para) {
    const c = conv(), m = achar(para); if (atual(c) === m.id) { CA.casca.mostrarConversa(); return; } CA.casca.mostrarConversa();
    const antes = veio?.para === c.id && !CA.compositor.texto().trim() && C().get(veio.de);
    if (vazia(c) && antes && atual(antes) === m.id) await C().abrir(veio.de);
    else if (vazia(c)) { delete c.codlyn; delete c.buildlyn; delete c.params.voltas; m.liga?.(c); }
    else { const id = ultima[m.id], v = id && C().get(id); if (v && atual(v) === m.id) await C().abrir(id); else { if (m.id === 'codlyn') CA.codlyn.novo(); else if (m.id === 'buildlyn') CA.buildlyn.novo(); else CA.casca.novaConversa(); veio = { de: c.id, para: conv()?.id }; } }
    CA.codlyn.pintarFaixa(); bus.emit('modo:trocou'); CA.compositor.atualizar(); if (!CA.amb.toque) CA.compositor.focar(); ui().anunciar(m.dito || T('Conversa comum'));
  }
  const proximo = () => trocar(MODOS[(MODOS.findIndex(m => m.id === atual()) + 1) % MODOS.length].id);

  /* ---------- começos de cada modo ---------- */
  const mandar = t => CA.motor.enviar({ texto: t }), naPasta = async t => { if (!P()?.aberta()) await P().abrir(); if (P()?.aberta()) mandar(t); };
  const COMECOS = [['lista', T('Planejar uma mudança'), () => { CA.codlyn.mudarModo('plano'); CA.compositor.focar(); }], ['arquivo-codigo', T('Conhecer o projeto'), () => naPasta('/iniciar')], ['escudo', T('Revisar o código'), () => naPasta('/revisar')], ['tocar', T('Testar e consertar'), () => naPasta('/testar')]];
  const doCodlyn = () => el('div.md-fichas', { role: 'group', 'aria-label': T('Ideias para começar no Codlyn') }, COMECOS.map(([i, n, f], k) => el('button.inicio-tema', { type: 'button', style: { '--i': k }, onclick: f }, CA.icone(i, 16), el('span', n))));
  function doBuildlyn() {
    const l = CA.pecas.prontas().slice(0, 5), B = CA.buildlyn; return el('div.md-pecas', { role: 'group', 'aria-label': T('Peças prontas') }, l.map((s, k) => { const img = el('img', { alt: '', draggable: 'false' }); queueMicrotask(() => B.mini(s, img)); return el('button.md-peca', { type: 'button', style: { '--i': k }, onclick: () => B.abrirPeca(CA.pecas.ler(JSON.parse(JSON.stringify(B.limpa(s))))) }, el('span', img), s.nome); }), el('button.md-peca.md-todas', { type: 'button', style: { '--i': 5 }, onclick: () => B.abrir() }, el('span', CA.icone('grade', 20)), T('Ver todas')));
  }

  function montar(cima, baixo) {
    const s = ui().escolha({ rotulo: T('Modo da conversa'), rotuloOculto: true, opcoes: MODOS.map(m => ({ valor: m.id, nome: m.nome, icone: m.icone })), valor: atual(), aoMudar: v => trocar(v) });
    const casa = el('div.md-troca', s, el('button.md-estudios', { type: 'button', onclick: () => CA.casca.mostrarVista('estudios') }, CA.icone('camadas', 17), T('Estúdios'))), vao = el('div.md-comecos'); if (!CA.amb.toque) s.querySelector('.escolha').dataset.dica = T('Trocar com Alt+C'); cima.after(casa); baixo.before(vao); let era = null, arte = null, soltaArte = null;
    const pintar = () => {
      const m = atual(); s.valor = m; document.documentElement.dataset.modo = m; if (m === era) return; const primeira = era === null; era = m; baixo.classList.toggle('md-some', m !== 'conversa'); vao.replaceChildren(...(m === 'codlyn' ? [doCodlyn()] : m === 'buildlyn' ? [doBuildlyn()] : [])); if (primeira) vao.firstChild?.classList.add('ja');
      soltaArte?.(); soltaArte = null; const velha = arte; arte = null; if (velha) { velha.classList.add('sai'); setTimeout(() => velha.remove(), 260); }
      const topo = document.getElementById('topo')?.getBoundingClientRect().bottom || 0, cabe = !CA.amb.celular || cima.getBoundingClientRect().top - topo > Math.min(150, innerHeight * .155) + 6;
      if (cabe && !CA.amb.celular && m === 'buildlyn' && CA.buildlyn?.heroi) { const t = el('canvas', { 'aria-hidden': 'true' }); arte = el('div.md-arte', t); cima.prepend(arte); soltaArte = CA.buildlyn.heroi(t); }
      if (cabe && m === 'codlyn') { const t = el('div'); arte = el('div.md-arte.md-arte--codigo', { 'aria-hidden': 'true' }, t); cima.prepend(arte); soltaArte = CA.codlyn.heroi(t, { curta: true }); }
    };
    pintar(); const l = ['modo:trocou', 'conversa:abriu'].map(e => bus.on(e, pintar)); return () => { l.forEach(f => f?.()); soltaArte?.(); arte?.remove(); casa.remove(); vao.remove(); baixo.classList.remove('md-some'); };
  }
  bus.on('conversa:abriu', () => { document.documentElement.dataset.modo = atual(); });
  CA.comandos.registrar({ id: 'codlyn-trocar', nome: T('Trocar de modo: Conversa, Codlyn e Buildlyn'), icone: 'sincronizar', grupo: T('Conversa'), atalho: 'alt+c', fazer: proximo });
  CA.modos = { lista: MODOS, atual, trocar, proximo, montar, saudacao: () => achar(atual()).frase || '', gota: () => achar(atual()).gota || 'parada' };
})(window.CA);
