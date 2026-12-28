/* Murmelyn: blocos que se usam dentro da resposta (CA.blocosVivos).
     ```lista     lista de marcar: compras, tarefas, mala. As marcas ficam guardadas neste navegador
     ```cartoes   cartões de memorização: frente, verso, "acertei" ou "de novo"
     ```quiz      perguntas com alternativas e nota no fim
   O formato é texto simples, para qualquer modelo acertar e para continuar legível se o app não estiver por perto:
     lista     # Título  e depois  - [ ] item  ou  - [x] item feito
     cartoes   P: pergunta  e, na linha de baixo,  R: resposta
     quiz      a pergunta, depois a) b) c) d), com * no fim da certa, e  > por que é a certa
   CA.listas = { todas(), get(id), guardar(l), tirar(id) -> desfazer, daTexto(t) }   evento 'listas' */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el, ui = () => CA.ui;
  const VIVOS = CA.blocosVivos = new Map();
  const mistura = l => { l = l.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  const marcaDe = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36) + t.length.toString(36); };
  const limpo = t => String(t || '').replace(/\*\*|__|`/g, '').trim();

  /* ================= listas ================= */
  const listas = new Map(); let lidas = null;
  const carregar = () => lidas ||= CA.db.get('kv', 'listas').then(g => { for (const l of g?.lista || []) if (l?.id) listas.set(l.id, l); CA.bus.emit('listas'); }).catch(() => {});
  const gravar = U.adiar(() => CA.db.por('kv', { id: 'listas', lista: [...listas.values()].filter(l => l.guardada || l.itens.some(i => i.feito)).slice(-200) }).catch(() => {}), 200);
  function daTexto(t) {
    let titulo = ''; const itens = [];
    for (const linha of String(t).split('\n')) {
      const s = linha.trim(); if (!s) continue; const c = /^#{1,6}\s+(.+)$/.exec(s);
      if (c) { if (!titulo && !itens.length) titulo = limpo(c[1]); else itens.push({ texto: limpo(c[1]), secao: true }); continue; }
      const i = /^(?:[-*+•]|\d+[.)])?\s*(?:\[([ xX✓])?\])?\s*(.+)$/.exec(s); if (i && limpo(i[2])) itens.push({ texto: limpo(i[2]), feito: /[xX✓]/.test(i[1] || '') });
    }
    return { titulo, itens: itens.slice(0, 300) };
  }
  const L = CA.listas = {
    pronto: carregar, daTexto, todas: () => [...listas.values()].filter(l => l.guardada).sort((a, b) => b.quando - a.quando), get: id => listas.get(id),
    guardar(l) { l = { ...l, id: l.id || U.uid('l'), titulo: l.titulo || T('Lista'), quando: l.quando || Date.now() }; listas.set(l.id, l); gravar(); CA.bus.emit('listas'); return l; },
    tirar(id) { const l = listas.get(id); listas.delete(id); gravar(); CA.bus.emit('listas'); return () => { if (l) L.guardar(l); }; },
    texto: l => [l.titulo, ...l.itens.map(i => i.secao ? '\n' + i.texto : (i.feito ? '✓ ' : '• ') + i.texto)].join('\n')
  };
  /* A mesma lista serve na resposta e na tela do dia a dia: quem marca numa vê marcada na outra. */
  function montarLista(l, { naConversa = false } = {}) {
    const rol = el('ul.blv-itens', { role: 'list' }), conta = el('span.blv-conta'), barra = el('span.blv-barra', { 'aria-hidden': 'true' }), caixa = el('section.blv.blv-lista', { 'aria-label': l.titulo || T('Lista') });
    const salvar = () => { listas.set(l.id, l); gravar(); };
    const contar = () => { const t = l.itens.filter(i => !i.secao), n = t.filter(i => i.feito).length; conta.textContent = T`${n} de ${t.length}`; barra.style.setProperty('--p', t.length ? n / t.length : 0); caixa.classList.toggle('completa', n > 0 && n === t.length); };
    const linha = i => {
      if (i.secao) return el('li.blv-secao', i.texto);
      const c = ui().caixa({ rotulo: i.texto, valor: i.feito, aoMudar: v => { i.feito = v; li.classList.toggle('feito', v); contar(); salvar(); CA.sons?.tocar?.(v ? 'ok' : 'clique'); if (v && caixa.classList.contains('completa')) { ui().anunciar(T('Lista completa')); } } });
      const li = el('li.blv-item', { class: i.feito ? 'feito' : '' }, c, naConversa ? null : ui().botaoIcone('fechar', T`Tirar ${i.texto}`, () => { l.itens = l.itens.filter(x => x !== i); pintar(); salvar(); }, { tam: 'p', dica: false })); return li;
    };
    const pintar = () => { rol.replaceChildren(...l.itens.map(linha)); contar(); };
    const novo = naConversa ? null : ui().campo({ rotulo: T('Novo item'), rotuloOculto: true, lugar: T('Escreva e aperte Enter'), icone: 'mais', max: 200, aoEnter: v => { if (!v.trim()) return; l.itens.push({ texto: v.trim(), feito: false }); novo.valor = ''; pintar(); salvar(); } });
    const btGuardar = naConversa ? ui().botao({ texto: l.guardada ? T('Guardada') : T('Guardar lista'), icone: l.guardada ? 'certo' : 'fixar', tam: 'p', tipo: 'quieto', fazer: () => { l.guardada = !l.guardada; l.quando = Date.now(); btGuardar.texto(l.guardada ? T('Guardada') : T('Guardar lista')); ui().trocarIcone(btGuardar, l.guardada ? 'certo' : 'fixar'); salvar(); CA.bus.emit('listas'); if (l.guardada) ui().aviso(T('A lista está em Dia a dia'), { tipo: 'ok', acao: { texto: T('Abrir'), fazer: () => CA.casca.mostrarVista('diaadia', { aba: 'listas' }) } }); } }) : null;
    const mandar = async () => { const texto = L.texto(l); if (navigator.share && CA.amb.toque) { try { await navigator.share({ title: l.titulo, text: texto }); return; } catch (e) { if (e.name === 'AbortError') return; } } const ok = await U.copiar(texto); ui().aviso(ok ? T('Lista copiada. Cole onde quiser.') : T('Não consegui copiar a lista.'), { tipo: ok ? 'ok' : 'erro' }); };
    pintar();
    caixa.append(el('header.blv-topo', CA.icone('lista', 18), el('strong.blv-titulo', l.titulo || T('Lista')), conta), barra, rol, novo || '',
      el('footer.blv-pe', btGuardar || '', ui().botao({ texto: T('Enviar'), icone: 'compartilhar', tam: 'p', tipo: 'quieto', fazer: mandar }), ui().botao({ texto: T('Desmarcar tudo'), icone: 'desfazer', tam: 'p', tipo: 'quieto', fazer: () => { l.itens.forEach(i => { i.feito = false; }); pintar(); salvar(); } })));
    return caixa;
  }
  L.montar = montarLista;
  function blocoLista(codigo) {
    const d = daTexto(codigo); if (!d.itens.some(i => !i.secao)) return null;
    const id = 'c-' + marcaDe(codigo), l = listas.get(id) || { id, quando: Date.now(), guardada: false, ...d }; return montarLista(l, { naConversa: true });
  }

  /* ================= cartões ================= */
  function lerCartoes(t) {
    const r = []; let c = null, lado = '';
    for (const linha of String(t).split('\n')) {
      const m = /^\s*(?:[-*]\s*)?(P|R|Q|A|F|V|Pergunta|Resposta|Question|Answer|Frente|Verso|Front|Back)\s*[:：]\s*(.*)$/i.exec(linha);
      if (m) { const verso = /^(r|a|v|resposta|answer|verso|back)$/i.test(m[1]); if (!verso) { c = { p: m[2], r: '' }; r.push(c); lado = 'p'; } else if (c) { c.r = m[2]; lado = 'r'; } }
      else if (c && linha.trim()) c[lado] += '\n' + linha.trim();
    }
    return r.filter(x => x.p.trim() && x.r.trim()).slice(0, 200);
  }
  function blocoCartoes(codigo) {
    const todos = lerCartoes(codigo); if (!todos.length) return null;
    let fila = todos.slice(), errei = [], i = 0, virado = false;
    const palco = el('div.blv-palco'), conta = el('span.blv-conta'), barra = el('span.blv-barra', { 'aria-hidden': 'true' }), pe = el('footer.blv-pe.blv-pe--meio'), caixa = el('section.blv.blv-cartoes', { 'aria-label': T('Cartões de memorização') });
    const pinta = foco => {
      barra.style.setProperty('--p', fila.length ? i / fila.length : 0);
      if (i >= fila.length) {
        const n = errei.length, certos = fila.length - n; conta.textContent = ''; barra.style.setProperty('--p', 1);
        palco.replaceChildren(el('div.blv-fim', { role: 'status' }, CA.icone(n ? 'livro' : 'trofeu', 28), el('strong', n ? T`Você sabia ${certos} de ${fila.length}` : T('Você sabia todos')), el('p', n ? T('Quer passar só pelos que faltaram?') : T('Volte amanhã e tente de novo. É assim que a memória guarda.'))));
        pe.replaceChildren(...[n ? ui().botao({ texto: T`Rever os ${n} que faltaram`, tipo: 'principal', fazer: () => { fila = mistura(errei); errei = []; i = 0; virado = false; pinta(true); } }) : null, ui().botao({ texto: T('Começar de novo'), icone: 'refazer', fazer: () => { fila = mistura(todos); errei = []; i = 0; virado = false; pinta(true); } })].filter(Boolean));
        if (foco) pe.querySelector('button')?.focus(); return;
      }
      const c = fila[i]; conta.textContent = T`${i + 1} de ${fila.length}`;
      const carta = el('button.blv-carta', { type: 'button', class: virado ? 'virada' : '', 'aria-label': virado ? T`Resposta: ${c.r}` : T`Pergunta: ${c.p}. Toque para ver a resposta`, onclick: () => { virado = !virado; CA.sons?.tocar?.('clique'); pinta(true); } },
        el('span.blv-lado', virado ? T('Resposta') : T('Pergunta')), el('span.blv-frase', limpo(virado ? c.r : c.p)), virado ? null : el('span.blv-toque', T('Toque para virar')));
      palco.replaceChildren(carta);
      const passar = sabia => { if (!sabia) errei.push(c); i++; virado = false; pinta(true); };
      pe.replaceChildren(...(virado ? [ui().botao({ texto: T('De novo'), icone: 'refazer', fazer: () => passar(false) }), ui().botao({ texto: T('Eu sabia'), icone: 'certo', tipo: 'principal', fazer: () => passar(true) })] : [ui().botao({ texto: T('Ver a resposta'), tipo: 'principal', fazer: () => { virado = true; pinta(true); } })]));
      if (foco) carta.focus({ preventScroll: true });
    };
    pinta(); caixa.append(el('header.blv-topo', CA.icone('camadas', 18), el('strong.blv-titulo', T('Cartões de memorização')), conta), barra, palco, pe); return caixa;
  }

  /* ================= quiz ================= */
  function lerQuiz(t) {
    const r = []; let q = null;
    for (const linha of String(t).split('\n')) {
      const s = linha.trim(); if (!s) continue; const a = /^[-*]?\s*\(?([a-hA-H])[).]\s+(.+)$/.exec(s), p = /^>\s*(.+)$/.exec(s);
      if (a && q) { const certa = /\*+\s*$/.test(a[2]) || /^\*/.test(a[2]) || /✓\s*$/.test(a[2]); q.ops.push({ t: limpo(a[2].replace(/\s*(\*+|✓)\s*$/, '').replace(/^\*+/, '')), certa }); }
      else if (p && q) q.porque = (q.porque ? q.porque + ' ' : '') + limpo(p[1]);
      else { const txt = limpo(s.replace(/^(?:#{1,6}\s*)?(?:\d+[.)]\s*)?/, '')); if (q && !q.ops.length) q.p += '\n' + txt; else { q = { p: txt, ops: [], porque: '' }; r.push(q); } }
    }
    return r.filter(x => x.ops.length > 1 && x.ops.some(o => o.certa)).slice(0, 100);
  }
  function blocoQuiz(codigo) {
    const todas = lerQuiz(codigo); if (!todas.length) return null;
    let i = 0, certas = 0, erradas = []; const palco = el('div.blv-palco'), conta = el('span.blv-conta'), barra = el('span.blv-barra', { 'aria-hidden': 'true' }), pe = el('footer.blv-pe.blv-pe--meio'), caixa = el('section.blv.blv-quiz', { 'aria-label': T('Perguntas') });
    let lista = todas;
    const pinta = foco => {
      barra.style.setProperty('--p', lista.length ? i / lista.length : 0);
      if (i >= lista.length) {
        const tudo = certas === lista.length; conta.textContent = ''; barra.style.setProperty('--p', 1);
        palco.replaceChildren(el('div.blv-fim', { role: 'status' }, CA.icone(tudo ? 'trofeu' : 'alvo', 28), el('strong', T`Você acertou ${certas} de ${lista.length}`), erradas.length ? el('p', T('Para rever: ') + erradas.map(q => q.p.split('\n')[0]).join(' · ')) : null));
        const errou = erradas.slice();
        pe.replaceChildren(...[errou.length ? ui().botao({ texto: T('Explicar o que errei'), icone: 'conversa', tipo: 'principal', fazer: () => { CA.compositor.definirTexto(T('Errei estas perguntas. Explique cada uma de um jeito simples:\n') + errou.map(q => '- ' + q.p.split('\n')[0]).join('\n')); CA.compositor.focar(); } }) : null, ui().botao({ texto: T('Começar de novo'), icone: 'refazer', fazer: () => { i = 0; certas = 0; erradas = []; pinta(true); } })].filter(Boolean));
        if (foco) pe.querySelector('button')?.focus(); return;
      }
      const q = lista[i]; let feito = false; conta.textContent = T`${i + 1} de ${lista.length}`;
      const porque = el('div.blv-porque', { role: 'status' }), ops = q.ops.map((o, k) => el('button.blv-op', { type: 'button', onclick: () => {
        if (feito) return; feito = true; const ok = o.certa; ok ? certas++ : erradas.push(q); CA.sons?.tocar?.(ok ? 'ok' : 'erro');
        ops.forEach((b, j) => { b.setAttribute('aria-disabled', 'true'); if (q.ops[j].certa) b.classList.add('certa'); else if (j === k) b.classList.add('errada'); });
        porque.replaceChildren(el('strong', ok ? T('Certo.') : T`A certa é: ${q.ops.find(x => x.certa).t}.`), ' ', q.porque); pe.replaceChildren(ui().botao({ texto: i + 1 < lista.length ? T('Próxima') : T('Ver a nota'), iconeFim: 'seta-direita', tipo: 'principal', fazer: () => { i++; pinta(true); } })); pe.querySelector('button').focus({ preventScroll: true });
      } }, el('span.blv-letra', { 'aria-hidden': 'true' }, 'ABCDEFGH'[k]), el('span', o.t)));
      palco.replaceChildren(el('p.blv-pergunta', { tabindex: -1 }, q.p), el('div.blv-ops', ops), porque); pe.replaceChildren(); if (foco) palco.firstChild.focus({ preventScroll: true });
    };
    pinta(); caixa.append(el('header.blv-topo', CA.icone('formatura', 18), el('strong.blv-titulo', T('Teste')), conta), barra, palco, pe); return caixa;
  }

  for (const [nomes, fn] of [[['lista', 'checklist', 'tasks'], blocoLista], [['cartoes', 'cartões', 'flashcards', 'cards'], blocoCartoes], [['quiz', 'teste'], blocoQuiz]]) for (const n of nomes) VIVOS.set(n, fn);
  CA.blocosVivos.ler = { daTexto, lerCartoes, lerQuiz };
  /* a IA só sabe usar o que alguém contou para ela; estas linhas custam perto de 150 tokens */
  CA.ganchos.sistema.push(() => ['Três blocos viram peça de tocar aqui. Use quando a pessoa pedir lista, cartões ou teste, e no máximo um de cada por resposta:',
    '```lista → primeira linha "# Título", depois "- [ ] item" (compras, tarefas, mala).', '```cartoes → pares de linhas "P: pergunta" e "R: resposta curta".',
    '```quiz → a pergunta numa linha, depois "a) ...", "b) ...", com " *" no fim da alternativa certa, e "> por que é a certa".', 'Escreva o nome do bloco exatamente assim (lista, cartoes, quiz) e o conteúdo no idioma da pessoa.'].join('\n'));
  const pedir = (id, nome, icone, ordem, pedido) => CA.acoesMensagem.registrar({ id, nome, icone, ordem, quando: no => no.papel === 'assistant' && no.estado !== 'gerando' && (no.partes || []).some(p => p.tipo === 'texto' && p.texto.trim().length > 40), fazer: () => { CA.compositor.definirTexto(pedido); CA.compositor.enviar(); } });
  CA.aoIniciar(function blocos() {
    pedir('virar-lista', T('Virar lista de marcar'), 'lista', 70, T('Transforme a última resposta numa lista de marcar, no bloco lista.'));
    pedir('virar-cartoes', T('Virar cartões de estudo'), 'camadas', 71, T('Faça cartões de memorização com o que importa na última resposta, no bloco cartoes.'));
    pedir('virar-quiz', T('Virar teste'), 'formatura', 72, T('Faça um teste de 5 perguntas sobre a última resposta, no bloco quiz.'));
    return carregar();
  }, 46);
})(window.CA);
