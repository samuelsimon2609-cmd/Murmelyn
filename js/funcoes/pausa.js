/* Murmelyn: pausa. Quem sai do app no meio de um trabalho encontra ele parado no mesmo ponto quando volta.
   Nada segue sozinho nem gasta: a pessoa toca em Continuar, ou escreve "continue de onde parou".

   CA.pausa.lista() -> [{conv, no}]   continuar(conv, no)   cartao(no, conv) -> elemento da mensagem   dispensar(conv, no) */
'use strict';
(function (CA) {
  const { el } = CA.util, ui = () => CA.ui, C = () => CA.conversas, SEMANA = 7 * 864e5;
  const parada = c => { const n = c?.nos?.[c.folha]; return n && n.papel === 'assistant' && n.estado === 'parado' && n.extra?.interrompida && !n.extra.dispensada ? n : null; };
  const lista = () => (C()?.lista?.() || []).filter(c => !c.arquivada && Date.now() - c.mudada < SEMANA).map(conv => ({ conv, no: parada(conv) })).filter(x => x.no);

  /* onde parou, em uma linha: o passo que ia fazer, ou o último que fez */
  function onde(no, conv) {
    const p = no.extra?.pausa, u = (no.partes || []).filter(x => x.tipo === 'ferramenta' && !/__tarefas$/.test(x.nome)).at(-1), t = conv?.codlyn?.tarefas || [], agora = t.find(x => x.estado === 'fazendo');
    const passo = p ? T('Ia fazer: ') + p.passo + (p.em ? ' ' + p.em : '') : u ? T('Último passo: ') + u.titulo + (CA.ferramentas?.resumo?.(u) ? ' ' + CA.ferramentas.resumo(u) : '') : '';
    return { passo: agora ? agora.texto : passo, conta: t.length ? [t.filter(x => x.estado === 'feita').length, t.length] : null };
  }
  async function continuar(conv, no) {
    if (CA.motor.gerando(conv.id)) return false; CA.casca?.mostrarConversa?.(); if (C().atual().id !== conv.id) await C().abrir(conv.id);
    const P = CA.pastaProjeto; if (conv.codlyn?.pasta && P && !P.aberta() && !await P.reabrir() && !await P.abrir()) return false;      // o navegador só devolve a pasta num toque, e este é um
    CA.sons?.tocar?.('clique'); return CA.motor.continuar(no.id);
  }
  function dispensar(conv, no) { no.extra.dispensada = true; C().salvar(conv); CA.mensagens?.redesenhar?.(no.id); CA.bus.emit('conversas'); }

  function cartao(no, conv) {
    const o = onde(no, conv), n = el('div.pausa', { role: 'group', 'aria-label': T('Trabalho em pausa') });
    const bt = ui().botao({ texto: T('Continuar de onde parou'), icone: 'tocar', tipo: 'principal', tam: 'p', fazer: async () => { bt.disabled = true; if (!await continuar(conv, no)) bt.disabled = false; } });
    n.append(el('span.pausa-sinal', { 'aria-hidden': 'true' }, el('i'), el('i')), el('div.pausa-txt', el('strong', T('Pausado quando você saiu')), el('span', o.passo || T('O que já chegou está guardado.')), o.conta ? el('span.pausa-barra', { role: 'img', 'aria-label': T`${o.conta[0]} de ${o.conta[1]} tarefas prontas`, style: { '--p': o.conta[0] / o.conta[1] } }) : null), bt);
    return n;
  }

  /* tela inicial: o trabalho parado mais novo, logo abaixo do campo */
  function naInicial(antes) {
    const casa = el('div.pausa-casa'); antes.before(casa);
    const pintar = () => { const l = lista(); if (!l.length) return casa.replaceChildren(); const { conv, no } = l[0], o = onde(no, conv), id = conv.id + no.id; if (casa.firstChild?.dataset.id === id) return;
      casa.replaceChildren(el('div.pausa.pausa--casa', { dataset: { id } }, el('span.pausa-sinal', { 'aria-hidden': 'true' }, el('i'), el('i')), el('button.pausa-txt', { type: 'button', onclick: () => { CA.casca.mostrarConversa(); C().abrir(conv.id); } }, el('strong', conv.titulo || T('Sem título')), el('span', T('Em pausa. ') + (o.passo || T('O que já chegou está guardado.')))), ui().botao({ texto: T('Continuar'), icone: 'tocar', tam: 'p', fazer: () => continuar(conv, no) }), ui().botaoIcone('fechar', T('Deixar para lá'), () => dispensar(conv, no), { tam: 'p' })),
        ...(l.length > 1 ? [ui().botao({ texto: T`Mais ${l.length - 1} em pausa`, tipo: 'quieto', tam: 'p', fazer: (e, b) => ui().menu(b || e.currentTarget, l.slice(1, 12).map(x => ({ nome: x.conv.titulo || T('Sem título'), icone: 'pausar', fazer: () => { CA.casca.mostrarConversa(); C().abrir(x.conv.id); } }))) })] : [])); };
    pintar(); const s = ['conversas', 'resposta:fim', 'resposta:inicio'].map(e => CA.bus.on(e, pintar)); return () => { s.forEach(f => f?.()); casa.remove(); };
  }

  /* pedir com palavras também vale */
  const PEDE = /^(?:pode |por favor,? |ok,? )?(?:continu[ae]r?|segu(?:e|ir|ue)|prossig[ae]|retom[ae]r?|continue|resume|go on|sigue|continúa|contin[uú]a)(?: (?:da[ií]|daqui|de onde (?:voc[eê] |vc )?parou|daonde (?:vc |voc[eê] )?parou|de onde (?:n[oó]s |a gente )?parou|por favor|from where you (?:left off|stopped)|where you left off|desde donde (?:quedaste|paraste)))?[.!]*$/i;
  CA.ganchos.antesEnviar.push(({ conv, no, acao }) => {
    if (acao !== 'enviar' || no.partes?.length !== 1 || no.partes[0].tipo !== 'texto') return; const t = no.partes[0].texto.trim(); if (t.length > 60 || !PEDE.test(t)) return;
    const vazia = !Object.keys(conv.nos || {}).length, aqui = parada(conv), x = aqui ? { conv, no: aqui } : vazia ? lista()[0] : null; if (!x) return;
    setTimeout(() => { if (CA.compositor.texto().trim() === t) CA.compositor.definirTexto(''); continuar(x.conv, x.no); }, 60); return false;
  });
  CA.comandos.registrar({ id: 'pausa-continuar', nome: T('Continuar de onde parou'), icone: 'tocar', grupo: T('Conversa'), termos: 'pausa retomar', fazer: () => { const c = C().atual(), n = parada(c), x = n ? { conv: c, no: n } : lista()[0]; x ? continuar(x.conv, x.no) : ui().aviso(T('Nada em pausa agora.')); } });
  CA.pausa = { lista, parada, continuar, dispensar, cartao, naInicial, pede: t => PEDE.test(String(t).trim()) };
})(window.CA);
