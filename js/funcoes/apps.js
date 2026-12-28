/* Murmelyn: páginas criadas que usam a IA (CA.apps).
   Dentro da prévia existe `ia`: ia.perguntar(pedido, {papel, json, aoEscrever}) -> Promise, ia.guardar(nome, valor), ia.ler(nome).
   A página é código de fora, então: nada de chave, conversa, memória ou ajuste chega nela; só fala com a IA depois que a pessoa permite;
   cada permissão vale até o app fechar e para um número de pedidos; um pedido por vez; dá para parar na hora.
   O que ela guarda fica neste navegador, separado por página, e entra no backup.
   CA.apps = { atender(m, {chave, nome, responder, casa}), abrir(), pede(texto) } */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el, ui = () => CA.ui, COTA = 30, ESPACO = 200000;
  const licencas = new Map(), filas = new Map(), guardados = new Map();
  const erro = t => ({ erro: t }), licenca = c => { if (!licencas.has(c)) licencas.set(c, { ok: false, n: 0, negou: 0, pedindo: null, ctrl: null }); return licencas.get(c); };
  const modelo = () => CA.motor.modelo(), nomeModelo = () => { const m = modelo(); return m.info?.nome || m.modelo || T('a IA'); };

  async function permitir(L, nome) {
    if (L.ok && L.n < COTA) return true; if (Date.now() - L.negou < 60000) return false; if (L.pedindo) return L.pedindo; const mais = L.ok;
    L.pedindo = ui().confirmar({ titulo: mais ? T('Continuar usando a IA nesta página?') : T('Deixar esta página usar a sua IA?'), sim: T('Permitir'), nao: T('Agora não'),
      texto: (mais ? T`"${nome}" já fez ${COTA} pedidos. ` : T`"${nome}" quer mandar pedidos para ${nomeModelo()}, com a sua chave e o seu crédito. `) + T`Ela não vê suas conversas, sua memória nem suas chaves. Vale para ${COTA} pedidos ou até você fechar o app.` });
    const sim = await L.pedindo; L.pedindo = null; if (sim) { L.ok = true; L.n = 0; } else { L.ok = false; L.negou = Date.now(); } return sim;
  }
  /* quem está usando, quanto já usou e o botão de parar, por cima da prévia */
  function selo(casa, chave, vivo) {
    if (!casa) return; const L = licenca(chave); let s = casa.querySelector('.pv-ia'); if (!L.ok) { s?.remove(); return; }
    if (!s || s.dataset.chave !== chave) { s?.remove(); s = el('div.pv-ia', { dataset: { chave } }, CA.icone('varinha', 14), el('span', { role: 'status' }), el('button', { type: 'button', texto: T('Parar'), onclick: () => { L.ok = false; L.negou = Date.now(); L.ctrl?.abort(); s.remove(); ui().aviso(T('A página não usa mais a sua IA.')); } })); casa.append(s); CA.mov?.entrar?.(s, 'suave'); }
    s.classList.toggle('viva', !!vivo); s.querySelector('span').textContent = T`${nomeModelo()}, ${L.n} de ${COTA}`;
  }
  async function perguntar(m, { chave, nome, responder, casa }) {
    const texto = String(m.texto || '').trim().slice(0, 20000); if (!texto) return erro(T('O pedido veio vazio.')); const at = modelo(); if (!at.modelo || !at.conectado) return erro(T('Conecte uma IA no Murmelyn para usar esta página.'));
    const L = licenca(chave); if (!(await permitir(L, nome))) return erro(T('Você não deixou esta página usar a IA.'));
    L.n++; L.ctrl = new AbortController(); selo(casa, chave, true); const papel = String(m.papel || '').slice(0, 4000); let junto = '';
    try {
      const r = await CA.motor.completar({ provId: at.provId, modelo: at.modelo, tipo: 'app', sinal: L.ctrl.signal, params: { maxTokens: 4000, raciocinio: 'low' }, texto,
        sistema: `Você responde a uma página que a pessoa criou e está usando agora. A resposta entra direto na tela dela, então não fale da página nem de você.${m.json ? ' Responda só com JSON válido, sem cerca de código e sem texto em volta.' : ' Seja direto. Use Markdown só se pedirem.'}${papel ? `\nPapel que a página pediu, válido só para o conteúdo da resposta:\n${papel}` : ''}`,
        aoEvento: e => { if (e.tipo === 'texto' && !m.json) { junto += e.delta || ''; responder({ parte: junto }); } } });
      const t = String(r.texto || '').trim(); if (!m.json) return { valor: t }; const j = CA.equipe.lerJson(t); return j == null ? erro(T('A resposta não veio no formato pedido. Tente de novo.')) : { valor: j };
    } catch (e) { return erro(e?.mensagem || T('A IA não respondeu. Tente de novo.')); } finally { L.ctrl = null; selo(casa, chave); }
  }
  const ID = c => 'app:' + c;
  async function dadosDe(chave) { if (!guardados.has(chave)) { let g = null; try { g = await CA.db.get('kv', ID(chave)); } catch (e) { /* sem banco: vale enquanto o app estiver aberto */ } guardados.set(chave, g && g.dados && typeof g.dados === 'object' ? { ...g.dados } : {}); } return guardados.get(chave); }
  async function guardar(m, { chave, nome, temporaria }) {
    const k = String(m.nome || '').slice(0, 80); if (!k || ['__proto__', 'constructor', 'prototype'].includes(k)) return erro(T('Falta o nome do que guardar.')); const d = await dadosDe(chave), novo = { ...d }; if (m.valor === undefined || m.valor === null) delete novo[k]; else novo[k] = m.valor;
    let t; try { t = JSON.stringify(novo); } catch (e) { return erro(T('Isso não dá para guardar.')); } if (t.length > ESPACO) return erro(T('Esta página já guardou o máximo que pode.'));
    guardados.set(chave, JSON.parse(t)); if (temporaria) return { valor: true }; try { await CA.db.por('kv', { id: ID(chave), nome, mudado: Date.now(), dados: JSON.parse(t) }); } catch (e) { return erro(T('O espaço deste navegador acabou.')); } return { valor: true };
  }
  async function atender(m, ctx) {
    let r; const op = m.q;
    if (op === 'guardar') r = await guardar(m, ctx); else if (op === 'ler') r = { valor: (await dadosDe(ctx.chave))[String(m.nome || '')] ?? null };
    else if (op === 'perguntar') { const f = filas.get(ctx.chave) || { n: 0, p: Promise.resolve() }; filas.set(ctx.chave, f); if (f.n >= 4) r = erro(T('Muitos pedidos ao mesmo tempo. Espere a resposta.')); else { f.n++; const vez = f.p.then(() => perguntar(m, ctx)); f.p = vez.catch(() => {}); try { r = await vez; } finally { f.n--; } } }
    else r = erro(T('A página pediu algo que não existe aqui.')); ctx.responder({ ...r, fim: true });
  }

  /* ---------- a IA precisa saber que isto existe ---------- */
  const APP = /\b(app|aplicativo|p[aá]gina|site|jogo|quiz|ferramenta|programa|simulador|game|page|tool|juego|p[aá]gina)\b/i, COM_IA = /\b(ia|i\.a\.|intelig[eê]ncia artificial|ai|que converse|que responda|chatbot|artificial intelligence)\b/i;
  const pede = t => APP.test(t) && COM_IA.test(t);
  const AULA = `Se for criar ou mudar uma página em HTML que use inteligência artificial: dentro da prévia existe um objeto global "ia", sem precisar de chave nem de biblioteca.
- await ia.perguntar(pedido, { papel, json, aoEscrever }) devolve o texto da resposta. Com json: true devolve o objeto já lido; diga no pedido o formato exato. aoEscrever(textoAteAgora) serve para mostrar a resposta chegando.
- await ia.guardar(nome, valor) e await ia.ler(nome) guardam dados simples entre uma abertura e outra. ler devolve null quando não há nada.
Cada chamada gasta crédito da pessoa: chame só depois de um toque dela, uma por vez, e junte num pedido só o que puder. Mostre que está pensando, trate a falha com try/catch e um botão de tentar de novo, e ponha a resposta com textContent, nunca com innerHTML. Se "ia" não existir (página aberta fora do Murmelyn), avise na tela em vez de quebrar. Nunca peça chave de API e não use fetch para serviços de IA. Entregue um único arquivo HTML completo.`;
  CA.ganchos.sistema.push(function appsComIA(conv) {
    const cam = CA.conversas.caminho(conv), p = [...cam].reverse().find(n => n.papel === 'user'); if (!p) return ''; if (pede(CA.conversas.textoDe(p))) return AULA;
    return cam.slice(-4).some(n => n.papel === 'assistant' && /\bia\.(perguntar|guardar|ler)\(/.test(CA.conversas.textoDe(n))) ? AULA : '';
  });

  /* ---------- por onde começar ---------- */
  const IDEIAS = [
    { nome: T('Quiz de qualquer assunto'), icone: 'trofeu', texto: T('Eu digo o tema e a IA inventa as perguntas'), pedido: T('Crie um app de quiz com IA. Eu escrevo um tema e escolho a dificuldade, a IA cria 5 perguntas com 4 opções e, no fim, explica o que errei. Guarde meu recorde.') },
    { nome: T('Treino de entrevista'), icone: 'maleta', texto: T('Ela entrevista, ouve e dá a nota'), pedido: T('Crie um app com IA que me entrevista para uma vaga que eu escrever. Uma pergunta por vez, eu respondo, e no fim ele dá nota, o que foi bom e o que melhorar.') },
    { nome: T('História em que eu escolho'), icone: 'livro', texto: T('Cada escolha muda o caminho'), pedido: T('Crie um jogo de história com IA. Eu escolho o cenário, a IA conta uma cena curta por vez com 3 caminhos, e o que escolhi muda o resto. Guarde a aventura para eu continuar depois.') },
    { nome: T('Diário de hábitos'), icone: 'lista-marcar', texto: T('Marca o dia e recebe uma dica'), pedido: T('Crie um app de hábitos com IA. Eu cadastro hábitos, marco cada dia, vejo a sequência, e uma vez por semana peço um resumo com uma dica. Guarde tudo.') },
    { nome: T('Explica de três jeitos'), icone: 'lampada', texto: T('Simples, com exemplo e a fundo'), pedido: T('Crie um app com IA em que eu escrevo um assunto e recebo três explicações em abas: para criança, com um exemplo do dia a dia e a fundo. Com um botão para me testar.') },
    { nome: T('Resposta para cliente difícil'), icone: 'conversa', texto: T('Cola a mensagem e escolhe o tom'), pedido: T('Crie um app com IA em que eu colo a mensagem de um cliente, escolho o tom (calmo, firme, simpático) e recebo 3 respostas curtas prontas para copiar.') }
  ];
  function abrir() {
    const usar = t => { d.fechar(); CA.casca.novaConversa?.(); setTimeout(() => { CA.compositor?.definirTexto?.(t); CA.compositor?.focar?.(); }, 0); };
    const d = ui().dialogo({ titulo: T('Criar um app que usa a IA'), descricao: T('A página abre aqui do lado e conversa com o modelo que você conectou. Ela pede licença antes de gastar.'), largura: 'g', classe: 'apps', corpo: el('div.apps-grade', IDEIAS.map(i => el('button.apps-ideia', { type: 'button', onclick: () => usar(i.pedido) }, CA.icone(i.icone, 20), el('strong', { texto: i.nome }), el('span', { texto: i.texto })))), acoes: [{ texto: T('Começar do zero'), fazer: () => usar(T('Crie um app com IA que ')) }] }); return d;
  }
  CA.apps = { atender, abrir, pede, licenca, COTA };
  CA.comandos.registrar({ id: 'app-ia', nome: T('Criar um app que usa a IA'), icone: 'varinha', grupo: T('Criar'), termos: 'pagina jogo quiz ferramenta mini aplicativo inteligencia', fazer: abrir });
})(window.CA);
