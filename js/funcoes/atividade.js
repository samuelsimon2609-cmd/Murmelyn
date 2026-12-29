/* Murmelyn: o que a IA está fazendo agora (CA.atividade). Lê a própria mensagem, então vale durante a resposta e depois dela.
   Mostra os passos (pensar, buscar, usar ferramenta, escrever cada arquivo), o plano que a IA fez e cada agente da equipe.
   CA.atividade = { abrir(noId?), passos(no) -> [{estado, nome, detalhe, icone, ms}], agora(no) -> texto, agentes(no) } */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el, ui = () => CA.ui, plural = (n, a, b) => `${U.num(n)} ${n === 1 ? a : b}`, corridas = new Map();
  const tempo = ms => ms < 1000 ? '' : ms < 60000 ? Math.round(ms / 1000) + ' s' : `${Math.floor(ms / 60000)} min ${Math.round(ms % 60000 / 1000)} s`, fimDe = t => t.replace(/[#*_`>]/g, '').trim().split('\n').filter(Boolean).slice(-2).join(' ').slice(-220);
  const viva = no => no?.estado === 'gerando', equipeDe = no => no?.extra?.equipe || null, VIVAS = ['planejando', 'trabalhando', 'revisando', 'juntando'];
  function escrita(texto, vivo) {
    const r = [], re = /^[ \t]*(```|~~~)([^\n]*)\n?/gm; let m, aberto = null, pos = 0, palavras = 0; const contar = t => { palavras += (t.match(/\S+/g) || []).length; };
    while ((m = re.exec(texto))) { if (!aberto) { contar(texto.slice(pos, m.index)); aberto = { info: m[2].trim(), de: re.lastIndex, antes: texto.slice(Math.max(0, m.index - 120), m.index) }; } else { r.push(bloco(aberto, texto.slice(aberto.de, m.index), 'ok')); aberto = null; } pos = re.lastIndex; }
    if (aberto) r.push(bloco(aberto, texto.slice(aberto.de), vivo ? 'vivo' : 'ok')); else contar(texto.slice(pos)); return { blocos: r, palavras, noCodigo: !!aberto };
  }
  function bloco(a, codigo, estado) { const nome = (/[\w./-]+\.\w{1,8}/.exec(a.info) || /[`*]([\w./-]+\.\w{1,8})[`*:]*\s*$/.exec(a.antes) || [])[1] || (/[\w./-]+\.\w{1,8}/.exec(a.info) || [])[0], lang = a.info.split(/[\s{:]/)[0]; return { nome: nome || (lang ? T('código em ') + lang : T('um trecho de código')), linhas: codigo.trimEnd().split('\n').length, estado, ultima: codigo.trimEnd().split('\n').pop().trim().slice(0, 120) }; }

  function passos(no) {
    const l = [], v = viva(no), c = corridas.get(no.id), tem = no.partes.length || no.pensamento;
    if (no.pensamento) { const pensando = v && !no.partes.length; l.push({ estado: pensando ? 'vivo' : 'ok', nome: pensando ? T('Pensando') : T('Pensou no pedido'), detalhe: fimDe(no.pensamento), icone: 'lampada', ms: no.msPensando || (pensando && c ? Date.now() - c.t0 : 0) }); }
    for (const q of c?.buscas || (no.fontes?.length ? [''] : [])) l.push({ estado: 'ok', nome: q ? T`Buscou “${q}”` : T('Buscou na web'), detalhe: no.fontes?.length ? plural(no.fontes.length, T('fonte lida'), T('fontes lidas')) : '', icone: 'globo' });
    no.partes.forEach((p, i) => {
      const ult = v && i === no.partes.length - 1;
      if (p.tipo === 'ferramenta') { if (/__mostrar_plano$/.test(p.nome)) return; const e = { ok: 'ok', erro: 'erro', negada: 'erro', parada: 'erro' }[p.estado] || 'vivo'; l.push({ estado: e, nome: p.titulo, detalhe: p.estado === 'pedindo' ? T('Esperando o seu ok na conversa') : p.estado === 'negada' ? T('Você não permitiu') : p.estado === 'erro' ? p.resultado.slice(0, 160) : Object.values(p.args).find(x => typeof x === 'string')?.slice(0, 160) || '', icone: p.icone || 'martelo', ms: p.ms }); }
      else if (p.tipo === 'texto' && p.texto.trim()) { const x = escrita(p.texto, ult); for (const b of x.blocos) l.push({ estado: b.estado, nome: `${b.estado === 'vivo' ? T('Escrevendo') : T('Escreveu')} ${b.nome}`, detalhe: plural(b.linhas, T('linha'), T('linhas')) + (b.estado === 'vivo' && b.ultima ? `. ${b.ultima}` : ''), icone: 'codigo' }); if (x.palavras > 3 && !(ult && x.noCodigo)) l.push({ estado: ult ? 'vivo' : 'ok', nome: ult ? T('Escrevendo a resposta') : T('Escreveu a resposta'), detalhe: plural(x.palavras, T('palavra'), T('palavras')), icone: 'editar' }); }
      else if (p.tipo === 'imagem') l.push({ estado: 'ok', nome: T('Criou uma imagem'), detalhe: '', icone: 'imagem' });
    });
    if (v && !tem && !equipeDe(no)) l.push({ estado: 'vivo', nome: T('Esperando o modelo responder'), detalhe: '', icone: 'relogio', ms: c ? Date.now() - c.t0 : 0 }); if (no.estado === 'erro') l.push({ estado: 'erro', nome: T('Parou com um erro'), detalhe: no.erro?.mensagem || '', icone: 'alerta' }); if (no.estado === 'parado') l.push({ estado: 'erro', nome: T('Você parou'), detalhe: '', icone: 'parar' }); return l;
  }
  const plano = no => { const p = no.partes.filter(x => x.tipo === 'ferramenta' && /__mostrar_plano$/.test(x.nome)).at(-1); return p ? (p.args.passos || []).map(x => typeof x === 'string' ? { texto: x, estado: 'esperando' } : x) : []; };
  const agentes = no => (equipeDe(no)?.passos || []).filter(p => !p.dispensado).map(p => ({ id: p.id, papel: p.papel || T('Especialista'), tarefa: p.tarefa, texto: p.texto || '', estado: { trabalhando: 'vivo', pronto: 'ok', falhou: 'erro', parado: 'erro' }[p.estado] || 'espera', dito: { trabalhando: T('Trabalhando'), pronto: T('Pronto'), falhou: T('Falhou'), parado: T('Parado'), esperando: T('Na fila') }[p.estado] || p.estado, ms: p.ms, erro: p.erro }));
  function agora(no) {
    const q = equipeDe(no); if (q && VIVAS.includes(q.etapa)) { const a = agentes(no), t = a.filter(x => x.estado === 'vivo'); return q.etapa === 'planejando' ? T('Montando a equipe') : q.etapa === 'revisando' ? T('O revisor está lendo tudo') : q.etapa === 'juntando' ? T('Juntando o trabalho da equipe') : T`${plural(t.length, T('agente trabalhando'), T('agentes trabalhando'))}, ${a.filter(x => x.estado === 'ok').length} de ${a.length} prontos`; }
    const x = passos(no).filter(p => p.estado === 'vivo').pop(); return x ? x.nome + (x.icone === 'codigo' ? ', ' + x.detalhe.split('.')[0] : '') : '';
  }

  /* ---------- painel ---------- */
  let alvo = null, desenhar = null;
  function noAtual() { const c = CA.conversas.atual(); if (!c) return null; if (alvo && c.nos[alvo]) return c.nos[alvo]; const l = CA.conversas.caminho(c).filter(n => n.papel === 'assistant'); return l.find(viva) || l.at(-1) || null; }
  const icE = p => p.estado === 'vivo' ? ui().girando(16) : CA.icone(p.estado === 'erro' ? 'alerta' : p.estado === 'espera' ? 'circulo' : p.icone || 'certo', 17);
  const li = p => el('li.atv-passo', { dataset: { e: p.estado } }, el('span.atv-ic', icE(p)), el('span.atv-nome', p.nome), el('span.atv-tempo', tempo(p.ms || 0)), p.detalhe ? el('span.atv-det', p.detalhe) : null);
  function abrir(id) {
    alvo = id || null; CA.casca.palco.abrir({ id: 'atividade', titulo: T('O que a IA está fazendo'), montar(caixa) {
      const raiz = el('div.atv'), avisa = ui().interruptor({ rotulo: T('Avisar quando terminar'), descricao: T('Se você estiver em outra aba ou programa.'), valor: CA.prefs.get('avisarFim', false), aoMudar: async v => { if (v && window.Notification && Notification.permission !== 'granted') { const r = await Notification.requestPermission().catch(() => 'denied'); if (r !== 'granted') { avisa.valor = false; CA.prefs.set('avisarFim', false); return ui().aviso(T('O navegador não deixou mostrar avisos nesta página.')); } } CA.prefs.set('avisarFim', v); } }), corpo = el('div', { style: { display: 'grid', gap: '20px' } }); raiz.append(corpo, avisa); caixa.append(raiz);
      desenhar = () => {
        const no = noAtual(); if (!no) { corpo.replaceChildren(ui().vazio({ icone: 'velocimetro', titulo: T('Nada em andamento'), texto: T('Mande um pedido e acompanhe cada passo aqui.') })); return; }
        const v = viva(no) || VIVAS.includes(equipeDe(no)?.etapa), c = corridas.get(no.id), l = passos(no), pl = plano(no), ag = agentes(no), u = no.uso, info = CA.provedores?.modeloInfo?.(no.provId, no.modelo);
        corpo.replaceChildren(el('div.atv-agora', v ? ui().girando(20) : CA.icone(no.estado === 'erro' ? 'alerta' : 'certo', 20), el('div', el('strong', v ? agora(no) || T('Trabalhando') : no.estado === 'erro' ? T('Parou com um erro') : T('Terminou')), el('span', [info?.nome || no.modelo, tempo(no.ms || (v && c ? Date.now() - c.t0 : 0)), u ? `${U.num((u.entrada || 0) + (u.saida || 0))} tokens` : ''].filter(Boolean).join(', '))), v ? ui().botao({ texto: T('Parar'), icone: 'parar', tam: 'p', fazer: () => CA.motor.parar() }) : null),
          ...(pl.length ? [el('section', el('h3', T('Plano')), el('ol.atv-linha', pl.map(p => li({ estado: { feito: 'ok', fazendo: v ? 'vivo' : 'ok' }[p.estado] || 'espera', nome: p.texto, icone: 'certo' }))))] : []),
          ...(ag.length ? [el('section', el('h3', T`Agentes, ${ag.filter(a => a.estado === 'ok').length} de ${ag.length} prontos`), el('div.atv-agentes', ag.map(a => el('button.atv-agente', { type: 'button', dataset: { e: a.estado }, 'aria-label': T`${a.papel}, ${a.dito}. Ver o trabalho`, onclick: () => a.texto ? CA.visor.abrir({ nome: a.papel + '.md', texto: a.texto }) : ui().aviso(a.erro || T('Este agente ainda não escreveu nada.')) }, el('span', a.papel, icE({ estado: a.estado, icone: 'certo' })), el('small', a.dito + (a.ms ? ', ' + tempo(a.ms) : '')), el('p', a.erro || fimDe(a.texto) || a.tarefa || '')))))] : []),
          ...(l.length ? [el('section', el('h3', T('Passos')), el('ol.atv-linha', l.map(li)))] : []));
      };
      desenhar(); const t = setInterval(() => { const n = noAtual(); if (n && (viva(n) || VIVAS.includes(equipeDe(n)?.etapa))) desenhar(); }, 1000); return () => { clearInterval(t); desenhar = null; };
    } });
  }

  /* ---------- faixa em cima do campo ---------- */
  CA.aoIniciar(function atividade() {
    const rod = document.querySelector('#rodape'), cmp = rod?.querySelector('.cmp'); if (!cmp) return; let faixa = null, espera = 0; const tirar = () => { faixa?.remove(); faixa = null; };
    const ver = () => { espera = 0; desenhar?.(); const c = CA.conversas.atual(), no = c && Object.values(c.nos).find(n => viva(n) || VIVAS.includes(equipeDe(n)?.etapa)); const t = no && agora(no), r = no && corridas.get(no.id); if (!t || c.codlyn || CA.casca.palco.aberto() === 'atividade' || !r || Date.now() - r.t0 < 1500 || /^(Escrevendo a resposta|Esperando o modelo)/.test(t)) return tirar();
      if (!faixa) { faixa = el('button.atv-faixa', { type: 'button', onclick: () => { tirar(); abrir(); } }, ui().girando(14), el('span'), el('b', T('Ver'))); cmp.before(faixa); } faixa.children[1].textContent = t; faixa.setAttribute('aria-label', t + T('. Ver os passos')); };
    const marcar = () => { if (!espera) espera = setTimeout(ver, 220); };
    CA.bus.on('resposta:inicio', ({ no }) => { corridas.set(no.id, { t0: Date.now(), buscas: [] }); if (corridas.size > 60) corridas.delete(corridas.keys().next().value); alvo = null; marcar(); });
    CA.bus.on('resposta:delta', ({ no, tipo, delta }) => { if (tipo === 'busca') { const q = typeof delta === 'string' ? delta : delta?.consulta, r = corridas.get(no.id); if (q && r && !r.buscas.includes(q)) r.buscas.push(q); } marcar(); });
    CA.bus.on('equipe', ({ no }) => { if (no && !corridas.has(no.id)) corridas.set(no.id, { t0: Date.now(), buscas: [] }); marcar(); }); for (const e of ['conversa:abriu', 'palco']) CA.bus.on(e, marcar);
    CA.bus.on('resposta:fim', ({ conv, no }) => { marcar(); const r = corridas.get(no.id); if (!document.hidden || CA.silencio?.agora() || !CA.prefs.get('avisarFim', false) || !window.Notification || Notification.permission !== 'granted' || (r && Date.now() - r.t0 < 4000)) return; try { const n = new Notification(conv.titulo || 'Murmelyn', { body: T('A resposta está pronta.'), tag: 'murmelyn' }); n.onclick = () => { window.focus(); CA.conversas.abrir(conv.id); n.close(); }; } catch (e) { /* celular só avisa por app instalado */ } });
  }, 185);
  CA.acoesMensagem.registrar({ id: 'atividade', nome: T('Ver como a IA fez'), icone: 'velocimetro', papel: 'assistant', ordem: 78, fazer: no => abrir(no.id) });
  CA.comandos.registrar({ id: 'atividade', nome: T('Ver o que a IA está fazendo'), icone: 'velocimetro', grupo: T('Geral'), termos: 'atividade passos agentes progresso', fazer: () => abrir() });
  CA.atividade = { abrir, passos, agora, agentes, plano, _: { escrita } };
})(window.CA);
