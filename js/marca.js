/* Murmelyn: marca. Símbolo, logotipo, tela inicial (saudação e ideias) e registro do funcionamento sem internet.

   O símbolo é "a gota": corpo redondo e uma cauda que varre para baixo e para a esquerda. É gota, é balão de fala
   e é a mesma forma que termina certas letras da Leitura Serif.
   Desenho oficial: CA.marca.CAMINHO, em viewBox "0 0 100 100". Os ícones de app saem dele (lab/marca-figuras.mjs).

   Se js/gota.js publicar CA.Gota.caminho(), o símbolo usa aquele, para o parado e o vivo serem a mesma forma.

   CA.marca.simbolo(tam)             -> <svg> na cor do acento, aria-hidden
   CA.marca.logotipo(tam)            -> <span class="marca-logo"> com o símbolo e "Murmelyn"; tam em px (altura da letra)
   CA.marca.saudacao(opções)         -> {id, texto}; opções {data, nome, conectada}, todas dispensáveis
   CA.marca.telaInicial(caixa, vaos) -> função que desmonta
   CA.marca.usarIdeia(texto)         -> escreve no campo de mensagem, com #campo na página, e seleciona a primeira [lacuna]

   Estrutura esperada pela tela inicial (o compositor é colocado no meio por js/casca.js):
     <div class="inicio">
       <div class="inicio-saudacao"></div>
       ... #rodape ou o compositor ...
       <div class="inicio-ideias"></div>
     </div>
   Vão que não existir é criado. Se um deles morar fora da caixa, passe vaos = {saudacao, ideias}.
   O conteúdo cresce para baixo: alinhe .inicio pelo topo, senão o campo pula quando a lista abre. */
'use strict';
(function (CA) {
  const { el } = CA.util;
  const NS = 'http://www.w3.org/2000/svg';
  const CAMINHO = 'M20.3 38.5C22.3 21.6 35.6 8.3 52.5 6.3C69.4 4.2 85.5 13.9 91.5 29.7C97.6 45.6 92.1 63.6 78.2 73.3C54.5 89.9 38 92 7 94C18 82 16.6 68.3 20.3 38.5Z';

  /* ---------- símbolo e logotipo ---------- */
  function caminho() { try { const d = CA.Gota?.caminho?.(); return typeof d === 'string' && d ? d : CAMINHO; } catch (e) { return CAMINHO; } }
  function simbolo(tam = 24) {
    const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    for (const [k, v] of Object.entries({ viewBox: '0 0 100 100', width: tam, height: tam, 'aria-hidden': 'true', focusable: 'false', class: 'marca-simbolo' })) s.setAttribute(k, v);
    p.setAttribute('d', caminho()); p.setAttribute('fill', 'currentColor');
    s.append(p); return s;
  }
  function logotipo(tam) {
    const l = el('span.marca-logo', el('span.marca-gota', simbolo(24)), el('span.marca-nome', 'Murmelyn'));
    if (tam) l.style.fontSize = tam + 'px';
    return l;
  }

  /* ---------- saudação ----------
     Nenhuma frase leva pontuação no fim: a gota abre a frase e o espaço em volta fecha.
     "{, nome}" vira ", Ana" ou some quando a pessoa não disse o nome. */
  const entre = (a, b) => ({ hora }) => hora >= a && hora < b;
  const dia = (d, a = 5, b = 24) => ({ hora, semana }) => semana === d && hora >= a && hora < b;
  const manha = entre(5, 12), tarde = entre(12, 18), noite = entre(18, 24), madrugada = entre(0, 5);
  const SAUDACOES = [
    // qualquer hora
    ['g1', T('Pode mandar{, nome}')],
    ['g2', T('Começa por onde quiser{, nome}')],
    ['g3', T('Estou aqui{, nome}. Escreve ou fala')],
    ['g4', T('Manda a dúvida do jeito que ela vier')],
    ['g5', T('Escreve torto mesmo que eu entendo')],
    ['g6', T('Folha em branco{, nome}. Pode rabiscar')],
    ['g7', T('Me conta o que está travado')],
    ['g8', T('Cola aqui o texto, o erro ou a foto da prova')],
    ['g9', T('Me diz o que precisa ficar pronto hoje')],
    ['g10', T('Vamos por partes{, nome}. Me passa a primeira')],
    ['g11', T('Uma ideia solta já serve para começar')],
    ['g12', T('Pergunta boba também vale{, nome}')],
    ['g13', T('Conta do começo{, nome}. Tenho tempo')],
    ['g14', T('Me explica como se eu nunca tivesse visto isso')],
    // manhã
    ['m1', T('Bom dia{, nome}. Manda a primeira'), manha],
    ['m2', T('Bom dia{, nome}. Pega o café e vamos'), manha],
    ['m3', T('Bom dia{, nome}. Me diz o que não pode passar de hoje'), manha],
    ['m4', T('Bom dia{, nome}. Começa pelo mais chato'), manha],
    ['m5', T('Ainda é cedo{, nome}. Dá para fazer com calma'), entre(5, 10)],
    ['m6', T('Bom dia{, nome}. A lista de hoje cabe aqui'), manha],
    ['m7', T('Bom dia{, nome}. Vamos adiantar serviço'), manha],
    // tarde
    ['t1', T('Boa tarde{, nome}. Vamos de onde parou'), tarde],
    ['t2', T('Boa tarde{, nome}. Ainda dá para fechar uma coisa hoje'), tarde],
    ['t3', T('Boa tarde{, nome}. Passa para cá o que ficou da manhã'), tarde],
    ['t4', T('Depois do almoço a gente vai devagar, mas vai'), entre(12, 15)],
    ['t5', T('Boa tarde{, nome}. Escolhe uma e a gente termina'), tarde],
    ['t6', T('Boa tarde{, nome}. Me mostra onde você está'), tarde],
    // noite
    ['n1', T('Boa noite{, nome}. O que sobrou do dia cabe aqui'), noite],
    ['n2', T('Boa noite{, nome}. Dá para resolver mais uma'), noite],
    ['n3', T('Boa noite{, nome}. Vamos deixar amanhã encaminhado'), noite],
    ['n4', T('Boa noite{, nome}. Agora o telefone para e dá para pensar'), entre(19, 24)],
    ['n5', T('Boa noite{, nome}. Hora boa para estudar um pouco'), entre(18, 22)],
    ['n6', T('Boa noite{, nome}. Pode ser só conversa'), noite],
    // madrugada
    ['v1', T('Ainda por aqui{, nome}. Então vamos terminar isso'), madrugada],
    ['v2', T('Já passou da meia-noite{, nome}. Mais uma e cama'), madrugada],
    ['v3', T('A madrugada rende{, nome}, mas amanhã ela cobra'), madrugada],
    ['v4', T('A casa está dormindo{, nome}. Pode falar baixo'), madrugada],
    // dias da semana
    ['d1', T('Segunda-feira{, nome}. Uma coisa por vez'), dia(1)],
    ['d2', T('Semana nova{, nome}. Vamos montar a lista'), dia(1, 5, 14)],
    ['d3', T('Quarta-feira{, nome}. Metade da semana já foi'), dia(3)],
    ['d4', T('Sexta-feira{, nome}. Vamos fechar o que está aberto'), dia(5, 5, 18)],
    ['d5', T('Sexta à noite{, nome}. O trabalho pode esperar'), dia(5, 18)],
    ['d6', T('Sábado{, nome}. Dia de mexer no seu projeto'), dia(6)],
    ['d7', T('Domingo{, nome}. Vai no seu tempo'), dia(0, 5, 18)],
    ['d8', T('Domingo à noite{, nome}. Vamos deixar a segunda pronta'), dia(0, 18)],
    // nenhuma IA conectada
    ['c1', T('Oi{, nome}. Falta só conectar uma IA'), null, true],
    ['c2', T('Está tudo montado{, nome}. Falta a sua chave'), null, true],
    ['c3', T('Escolhe a IA que vai conversar com você'), null, true],
    ['c4', T('Oi{, nome}. Cola uma chave e a gente começa'), null, true],
    ['c5', T('Antes da primeira conversa{, nome}, escolhe uma IA'), null, true],
    ['c6', T('Quase lá{, nome}. Falta escolher quem responde'), null, true]
  ].map(([id, modelo, quando, semIA]) => ({ id, modelo, quando, semIA: !!semIA }));

  const vestir = (modelo, nome) => modelo.replace('{, nome}', nome ? ', ' + nome : '');
  const nomeAtual = () => String(CA.prefs.get('nome') || '').trim().slice(0, 40);
  /* A demonstração não conta: ela responde sem IA nenhuma. */
  function conectada() {
    try { return (CA.provedores?.conectados?.() || []).some(p => (p.familia || p.id || p) !== 'demo'); } catch (e) { return false; }
  }
  const vistasLer = () => { try { const v = JSON.parse(CA.ls.ler('marca:saudacoes') || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  /* Sorteia entre as que servem para agora e só repete depois de passar por todas. */
  function saudacao({ data = new Date(), nome = nomeAtual(), conectada: con = conectada() } = {}) {
    const agora = { hora: data.getHours(), semana: data.getDay() };
    const servem = SAUDACOES.filter(s => s.semIA === !con && (!s.quando || s.quando(agora)));
    let vistas = vistasLer(), livres = servem.filter(s => !vistas.includes(s.id));
    if (!livres.length) {
      const ultima = vistas[vistas.length - 1];
      vistas = vistas.filter(id => !servem.some(s => s.id === id));
      livres = servem.filter(s => s.id !== ultima);
    }
    // com hora ou dia marcado aparece mais: é o que dá a impressão de estar presente
    const pesos = livres.flatMap(s => (s.quando ? [s, s] : [s]));
    const s = pesos[Math.floor(Math.random() * pesos.length)];
    CA.ls.gravar('marca:saudacoes', JSON.stringify([...vistas, s.id]));
    return { id: s.id, texto: vestir(s.modelo, nome) };
  }

  /* ---------- ideias ---------- */
  /* {dia:'id'} abre o formulário da tarefa em js/funcoes/diaadia.js; texto vai para o campo com as lacunas entre colchetes */
  const IDEIAS = [
    { id: 'dia', icone: 'casa', nome: T('Dia a dia'), itens: [
      [T('Entender uma conta, carta ou contrato'), { dia: 'documento' }], [T('Saber se uma mensagem é golpe'), { dia: 'golpe' }], [T('Montar o cardápio e a lista de compras'), { dia: 'cardapio' }], [T('Pôr em ordem o que tenho para fazer'), { dia: 'tarefas' }], [T('Ver tudo o que dá para fazer'), { dia: '' }]
    ] },
    { id: 'escrever', icone: 'caneta', nome: T('Escrever'), itens: [
      [T('Uma mensagem difícil, sem criar clima'), { dia: 'mensagem' }], [T('Meu currículo'), { dia: 'curriculo' }], [T('Um texto para divulgar meu negócio'), { dia: 'divulgar' }],
      [T('Corrigir um texto meu mantendo o meu jeito'), T('Corrija o texto abaixo e deixe as frases mais diretas, mantendo o meu jeito de falar. Depois liste em até 5 itens o que mudou e por quê.\n\n[cole o texto]')],
      [T('Responder a uma avaliação ruim'), T('Um cliente de [negócio] deixou esta avaliação:\n\n[cole a avaliação]\n\nEscreva uma resposta pública de até 4 linhas que reconheça o problema, diga o que foi feito e convide a pessoa a resolver em particular.')]
    ] },
    { id: 'aprender', icone: 'livro', nome: T('Estudar'), itens: [
      [T('Explicar um assunto de um jeito simples'), { dia: 'explicar' }], [T('Fazer cartões para memorizar'), { dia: 'cartoes' }], [T('Me testar antes da prova'), { dia: 'teste' }],
      [T('Entender uma questão que errei'), T('Vou mandar a foto de uma questão de [matéria] que eu errei. Explique o assunto que ela cobra, resolva passo a passo e mostre onde é fácil se confundir. No fim, crie uma questão parecida e espere a minha resposta antes de corrigir.')],
      [T('Montar um plano para uma prova com data marcada'), T('Tenho prova de [matéria] no dia [data] e consigo estudar [quantos minutos] por dia. O conteúdo é: [assuntos]. Monte um roteiro dia a dia com o que ler, que exercício fazer e o que revisar na véspera.')]
    ] },
    { id: 'criar', icone: 'codigo', nome: T('Criar e programar'), itens: [
      [T('Uma página para o meu negócio'), T('Crie o site de uma página de [negócio], em [cidade], em um único arquivo HTML. Quero o que oferecemos, horário, endereço com link para o mapa e um botão de contato pelo [WhatsApp, telefone ou e-mail]. Faça funcionar bem no celular.')],
      [T('Um jogo em um arquivo só'), T('Crie um jogo de [tipo, ex.: corrida vista de cima] em um único arquivo HTML, com canvas e sem biblioteca externa. Precisa funcionar no teclado e no toque do celular, ter pontos, guardar o recorde no navegador e ficar mais difícil com o tempo.')],
      [T('Achar o erro no meu código'), T('Este código devia [o que devia fazer], mas acontece isto: [o que acontece]. Ache a causa, explique com palavras simples e devolva o arquivo inteiro corrigido, pronto para colar.\n\n[cole o código]')],
      [T('Entender um código linha por linha'), T('Explique este código linha por linha para quem está começando. No fim, diga três valores que eu posso mudar sem quebrar nada.\n\n[cole o código]')],
      [T('Revisar um site antes de entregar'), T('Revise este HTML antes de eu entregar. Confira o celular de 360 px, o contraste, o peso das fotos, o título e a descrição para o Google e os links. Liste os problemas do mais grave ao mais leve, com a correção de cada um.\n\n[cole o HTML]')]
    ] },
    { id: 'voz', icone: 'onda', nome: T('Conversar por voz'), itens: [
      [T('Conversar com quem fala outra língua'), { dia: 'traduzir-ao-vivo' }],
      [T('Treinar uma conversa importante'), T('Vamos treinar uma conversa. Você é [quem, ex.: a pessoa da entrevista de emprego]. Faça uma pergunta por vez, em frases curtas. Quando eu disser "acabou", diga onde eu fui bem e onde me enrolei.')],
      [T('Responder perguntas sobre a matéria'), T('Me faça perguntas sobre [assunto], uma de cada vez, para eu responder falando. Se eu errar, dê uma pista antes da resposta. Depois de 10 perguntas, diga o que preciso revisar.')],
      [T('Praticar um idioma'), T('Vamos conversar em [idioma] sobre [assunto]. Use frases curtas e palavras comuns. Corrija só o erro que atrapalha entender e explique a correção na minha língua.')],
      [T('Pensar em voz alta sobre um projeto'), T('Vou contar uma ideia sobre [projeto]. Faça uma pergunta curta por vez para eu ir esclarecendo. Quando eu pedir, resuma em cinco linhas o que ficou decidido e o que falta decidir.')]
    ] }
  ].map(t => ({ ...t, itens: t.itens.map(([nome, x]) => typeof x === 'string' ? { nome, texto: x } : { nome, texto: '', dia: x.dia }) }));

  /* ---------- escrever no campo ---------- */
  const LACUNA = /\[[^[\]\n]{2,}\]/g;
  function campo() {
    const c = document.getElementById('campo'); if (!c) return null;
    return c.matches('textarea,input,[contenteditable]') ? c : c.querySelector('textarea,[contenteditable]') || c;
  }
  const textoCampo = () => { const c = campo(); return CA.compositor?.texto?.() ?? (c ? c.value ?? c.textContent : ''); };
  function porTexto(t) {
    if (CA.compositor?.definirTexto) return CA.compositor.definirTexto(t);
    const c = campo(); if (!c) return;
    if ('value' in c) c.value = t; else c.textContent = t;
    c.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function selecionar(a, b) {
    const c = campo(); if (!c) return;
    CA.compositor?.focar?.(); c.focus?.({ preventScroll: true });
    if (c.setSelectionRange) {
      c.setSelectionRange(a, b);
      // textarea não rola sozinha até a seleção: aproxima pela posição no texto
      if (c.scrollHeight > c.clientHeight) c.scrollTop = Math.max(0, c.scrollHeight * (a / Math.max(1, c.value.length)) - c.clientHeight / 2);
      return;
    }
    // campo editável: anda pelos nós de texto até as posições
    const r = document.createRange(), w = document.createTreeWalker(c, 4); let n, i = 0, ini = false;
    while ((n = w.nextNode())) {
      const f = i + n.data.length;
      if (!ini && a <= f) { r.setStart(n, a - i); ini = true; }
      if (ini && b <= f) { r.setEnd(n, b - i); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return; }
      i = f;
    }
  }
  const lacunas = t => [...String(t).matchAll(LACUNA)].map(m => ({ de: m.index, ate: m.index + m[0].length }));
  /* Seleciona a próxima lacuna depois do cursor (ou a primeira). Devolve false se não há mais. */
  function proximaLacuna(doComeco) {
    const l = lacunas(textoCampo()); if (!l.length) return false;
    const pos = doComeco ? 0 : campo()?.selectionEnd ?? 0;
    const alvo = l.find(x => x.de >= pos) || l[0];
    selecionar(alvo.de, alvo.ate); return true;
  }

  let digitando = null; // {acabar()}
  function digitar(texto) {
    digitando?.acabar();
    return new Promise(ok => {
      const c = campo();
      const fim = () => {
        if (!digitando) return; digitando = null; cancelAnimationFrame(q);
        for (const ev of ['keydown', 'pointerdown', 'paste']) c?.removeEventListener(ev, fim);
        porTexto(texto); ok();
      };
      let q = 0; digitando = { acabar: fim };
      if (CA.amb.calmo || document.hidden) return fim();
      // quem mexe no campo no meio não espera a animação
      for (const ev of ['keydown', 'pointerdown', 'paste']) c?.addEventListener(ev, fim, { once: true });
      const dura = CA.util.limitar(texto.length * 1.8, 260, 620); let t0 = 0;
      const passo = t => {
        if (!digitando) return; t0 ||= t;
        const p = Math.min(1, (t - t0) / dura); if (p >= 1) return fim();
        porTexto(texto.slice(0, Math.max(1, Math.round(texto.length * (1 - Math.pow(1 - p, 2))))));
        q = requestAnimationFrame(passo);
      };
      q = requestAnimationFrame(passo);
    });
  }
  let ultimaIdeia = null;
  async function usarIdeia(texto) {
    const antes = textoCampo();
    if (antes.trim() && antes !== ultimaIdeia) {
      CA.ui?.aviso?.(T('A ideia entrou no lugar do que estava escrito'), { tipo: 'info', acao: { texto: T('Desfazer'), fazer: () => { digitando?.acabar(); porTexto(antes); CA.compositor?.focar?.(); } } });
    }
    CA.sons?.tocar?.('clique');
    await digitar(texto); ultimaIdeia = texto;
    if (!proximaLacuna(true)) selecionar(texto.length, texto.length);
    CA.bus.emit('marca:ideia', { texto });
  }

  /* ---------- tela inicial ---------- */
  function conectar() {
    const c = CA.comandos.get('conectar');
    if (CA.comecar?.abrir) CA.comecar.abrir(); else if (c) c.fazer(); else CA.bus.emit('conectar');
  }

  function montarSaudacao(vao) {
    let gota = null, atual = null, eraConectada;
    const desenhar = novo => {
      const con = conectada();
      if (novo || con !== eraConectada) atual = saudacao({ conectada: con });
      else atual = { id: atual.id, texto: vestir(SAUDACOES.find(s => s.id === atual.id).modelo, nomeAtual()) };
      const animar = novo || con !== eraConectada; eraConectada = con;
      gota?.destruir?.(); gota = null;
      // a gota abre a frase, presa à primeira palavra para nunca ficar sozinha na linha
      const [primeira, ...outras] = (CA.modos?.saudacao?.() || atual.texto).split(/(?<=\.) /), corte = (primeira.indexOf(' ') + 1 || primeira.length), lugar = el('span.inicio-gota');
      const titulo = el('h1.inicio-titulo', el('span.inicio-fim', lugar, el('span.inicio-frase', primeira.slice(0, corte).trimEnd())), corte < primeira.length ? [' ', el('span.inicio-frase', primeira.slice(corte))] : null, outras.map(f => [' ', el('span.inicio-frase.inteira', f)]));
      if (!animar) titulo.classList.add('sem-entrada');
      vao.replaceChildren(titulo);
      if (!con) {
        vao.append(el('p.inicio-nota', T('Você usa a sua própria chave de API, e ela fica neste navegador. '),
          el('button.inicio-conectar', { type: 'button', onclick: conectar }, T('Conectar uma IA'))));
      }
      const tam = Math.round(parseFloat(getComputedStyle(titulo).fontSize) * .8) || 30;
      try { gota = CA.Gota ? new CA.Gota(lugar, { tam, estado: CA.modos?.gota?.() || 'parada', cor: '--acento-vivo' }) : null; } catch (e) { gota = null; lugar.replaceChildren(); }
      if (!gota) lugar.append(simbolo(tam));
    };
    desenhar(true);
    /* trocar de modo: a frase muda e a mesma gota vira o sinal do modo, sem piscar a tela */
    function trocar() {
      const h = vao.querySelector('.inicio-titulo'); if (!h || !gota) return desenhar(false); const g = h.querySelector('.inicio-gota'), t = CA.modos?.saudacao?.() || atual.texto, corte = t.indexOf(' ') + 1 || t.length; h.classList.remove('sem-entrada');
      const n = el('h1.inicio-titulo.inicio-troca', el('span.inicio-fim', g, el('span.inicio-frase', t.slice(0, corte).trimEnd())), corte < t.length ? [' ', el('span.inicio-frase', t.slice(corte))] : null); h.replaceWith(n); gota.estado(CA.modos?.gota?.() || 'parada');
    }
    let dita = CA.modos?.atual?.();
    const soltar = [CA.bus.on('conversa:abriu', () => { const m = CA.modos?.atual?.(); if (m !== dita) { dita = m; trocar(); } }), CA.bus.on('chaves', () => { if (conectada() !== eraConectada) desenhar(false); }), CA.bus.on('pref:nome', () => desenhar(false)), CA.bus.on('modo:trocou', () => { dita = CA.modos?.atual?.(); trocar(); })];
    return () => { soltar.forEach(f => f()); gota?.destruir?.(); vao.replaceChildren(); };
  }

  function montarIdeias(vao) {
    let aberto = null; const idLista = CA.util.uid('ideias-');
    const lista = el('div.inicio-lista', { id: idLista, hidden: true });
    const dica = el('button.inicio-lacuna', { type: 'button', hidden: true, onclick: () => { if (!proximaLacuna()) dica.hidden = true; } },
      T('Próxima lacuna'), CA.amb.toque ? null : el('kbd', T('Tab')));
    const temas = IDEIAS.map((t, i) => el('button.inicio-tema', {
      type: 'button', 'aria-expanded': 'false', 'aria-controls': idLista, tabindex: i ? '-1' : '0', style: { '--i': i }, dataset: { tema: t.id }, onclick: () => trocar(aberto === t.id ? null : t.id)
    }, CA.icone?.(t.icone, 16), el('span', t.nome)));
    const linha = el('div.inicio-temas', { role: 'group', 'aria-label': T('Ideias para começar') }, temas);
    const botoes = () => CA.util.$$('button', lista);

    function trocar(id) {
      aberto = id; dica.hidden = true;
      temas.forEach(b => b.setAttribute('aria-expanded', String(b.dataset.tema === id)));
      const t = IDEIAS.find(x => x.id === id);
      lista.hidden = !t; lista.replaceChildren(); if (!t) return;
      lista.setAttribute('aria-label', t.nome); lista.setAttribute('role', 'group');
      const itens = t.itens.map(x => el('button.inicio-ideia', { type: 'button', onclick: () => x.dia != null ? (trocar(null), x.dia ? CA.diaadia.abrir(x.dia) : CA.casca.mostrarVista('diaadia')) : escolher(x.texto) }, x.nome));
      if (id === 'voz' && CA.voz?.conversa?.iniciar) {
        itens.unshift(el('button.inicio-ideia.inicio-ideia--voz', { type: 'button', onclick: () => CA.voz.conversa.iniciar() }, CA.icone?.('microfone', 17), T('Começar a falar agora')));
      }
      itens.forEach((b, i) => b.style.setProperty('--i', i));
      lista.append(...itens);
      lista.scrollIntoView?.({ block: 'nearest', behavior: CA.amb.calmo ? 'auto' : 'smooth' });
    }
    async function escolher(texto) {
      trocar(null);
      await usarIdeia(texto);
      dica.hidden = lacunas(textoCampo()).length < 2;
    }
    // setas andam entre as palavras e pela lista; Esc fecha
    const andar = (els, passo) => { const i = els.indexOf(document.activeElement); const n = els[(i + passo + els.length) % els.length]; n?.focus(); return n; };
    linha.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const n = andar(temas, e.key === 'ArrowRight' ? 1 : -1); temas.forEach(b => { b.tabIndex = b === n ? 0 : -1; }); e.preventDefault(); }
      else if (e.key === 'ArrowDown' && !lista.hidden) { botoes()[0]?.focus(); e.preventDefault(); }
      else if (e.key === 'Escape' && aberto) { trocar(null); e.stopPropagation(); }
    });
    lista.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { andar(botoes(), 1); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { if (document.activeElement === botoes()[0]) temas.find(b => b.dataset.tema === aberto)?.focus(); else andar(botoes(), -1); e.preventDefault(); }
      else if (e.key === 'Escape') { temas.find(b => b.dataset.tema === aberto)?.focus(); trocar(null); e.stopPropagation(); }
    });
    /* Tab pula de lacuna em lacuna só depois de escolher uma ideia e enquanto a dica está à vista.
       Shift+Tab e Esc continuam saindo do campo, então o teclado nunca fica preso. */
    const noCampo = e => {
      if (dica.hidden || e.target !== campo()) return;
      if (e.key === 'Escape') { dica.hidden = true; return; }
      if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) { if (proximaLacuna()) e.preventDefault(); else dica.hidden = true; }
    };
    document.addEventListener('keydown', noCampo, true);
    const soltar = CA.bus.on('compositor:mudou', () => { if (!digitando && !dica.hidden && !lacunas(textoCampo()).length) dica.hidden = true; });
    vao.replaceChildren(linha, dica, lista);
    return () => { document.removeEventListener('keydown', noCampo, true); soltar(); digitando?.acabar(); vao.replaceChildren(); };
  }

  const montadas = new WeakMap();
  function telaInicial(caixa, vaos = {}) {
    montadas.get(caixa)?.();
    const achar = nome => vaos[nome] || caixa.querySelector('.inicio-' + nome);
    let cima = achar('saudacao'), baixo = achar('ideias');
    if (!cima) { cima = el('div.inicio-saudacao'); caixa.prepend(cima); }
    if (!baixo) { baixo = el('div.inicio-ideias'); caixa.append(baixo); }
    const a = montarSaudacao(cima), b = montarIdeias(baixo), t = CA.modos?.montar?.(cima, baixo), v = CA.pausa?.naInicial?.(baixo);
    const desmontar = () => { if (montadas.get(caixa) !== desmontar) return; montadas.delete(caixa); a(); b(); t?.(); v?.(); };
    montadas.set(caixa, desmontar); return desmontar;
  }

  /* ---------- abrir sem internet ----------
     Só quando a pasta do zip está hospedada (https ou localhost). A versão de arquivo único já abre sem internet. */
  function registrarSW() {
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    if (!('serviceWorker' in navigator) || document.querySelector('script[data-de]') || !(location.protocol === 'https:' || (local && location.protocol === 'http:'))) return false;
    navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => {
      // na primeira visita os arquivos já passaram antes do sw existir: conta para ele quais são
      const urls = [location.href.split(/[?#]/)[0], ...performance.getEntriesByType('resource').map(x => x.name)].filter(u => u.startsWith(location.origin + '/'));
      r.active?.postMessage({ tipo: 'guardar', urls: [...new Set(urls)] });
    }).catch(() => { /* sem sw a página funciona igual, só não abre sem internet */ });
    return true;
  }
  /* cor da barra do sistema: mata na tela inicial e nas telas do celular, papel na conversa */
  function corDaBarra() {
    const m = document.querySelector('meta[name=theme-color]'), p = document.getElementById('principal'), v = document.getElementById('vista'); if (!m || !p) return;
    const cs = getComputedStyle(document.documentElement), alto = document.documentElement.dataset.contraste === 'alto', mata = !alto && (p.classList.contains('vazia') || !CA.amb.celular || (v && !v.hidden));
    const cor = cs.getPropertyValue(mata ? '--mata' : '--fundo').trim(); if (cor) m.content = cor;
  }
  CA.aoIniciar(function barraDoSistema() {
    const p = document.getElementById('principal'), v = document.getElementById('vista'); if (!p || !v) return;
    const o = new MutationObserver(corDaBarra); o.observe(p, { attributes: true, attributeFilter: ['class'] }); o.observe(v, { attributes: true, attributeFilter: ['hidden'] });
    CA.bus.on('tema', () => requestAnimationFrame(corDaBarra)); CA.bus.on('aparelho', corDaBarra); corDaBarra();
  }, 890);
  CA.aoIniciar(function marcaSW() { if (document.readyState === 'complete') registrarSW(); else window.addEventListener('load', registrarSW, { once: true }); }, 900);

  CA.marca = { CAMINHO, simbolo, logotipo, saudacao, saudacoes: SAUDACOES, ideias: IDEIAS, telaInicial, usarIdeia, proximaLacuna };
})(window.CA);
