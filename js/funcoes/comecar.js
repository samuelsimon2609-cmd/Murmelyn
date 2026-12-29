/* Murmelyn: começar, chaves e escolha de modelo.

   CA.comecar.abrir({provId, esperando})   janela "Conecte uma IA": cola a chave, o app reconhece, testa, guarda e segue
   CA.comecar.abrirChave(provId)           a mesma janela para um provedor certo. Sem chave (Ollama...) abre os ajustes nele,
                                           servidor cadastrado pela pessoa abre o formulário dele, sem provId vira abrir()
   CA.comecar.abrirModelos(ancora, {aoEscolher(provId, modelo, info), marcado:{provId, modelo}, filtro, serve(info, prov), titulo, nenhum:{nome, marcado, fazer}})
                                           popover no computador, folha no celular. Com aoEscolher não mexe no modelo da conversa
   CA.comecar.abrirServidor(id)            cadastrar ou editar um servidor próprio
   CA.comecar.verChaves(provId)            Ajustes > Chaves, com o provedor já aberto
   CA.comecar.demonstracao()               liga as respostas de exemplo
   CA.comecar.adicionarModelo(provId, id)  põe um modelo que a lista do provedor não mostra
   CA.comecar.marca(provId, nome)          monograma neutro do provedor (não usa logo de ninguém)
   CA.comecar.preco(modelo)                -> {palavra, valor}: "Barato", "US$ 0,30 / 2,50"
   CA.comecar.melhorModelo(provId, lista)  com qual modelo começar

   Preferências: guardarChave ('aparelho'|'aba'|'cofre', a última escolha), modelosExtras [{provId, modelo}],
   favoritos e recentes [{provId, modelo}]. A chave nunca entra em preferência, aviso ou texto da tela. */
(function (CA) {
  'use strict';
  const U = CA.util, { el, $, $$ } = U, bus = CA.bus, ui = CA.ui;
  const P = () => CA.provedores, X = () => CA.provedores.uteis, S = () => CA.voz?.servicos;
  const som = n => CA.sons?.tocar?.(n);
  const maiuscula = t => t.charAt(0).toUpperCase() + t.slice(1);
  const plural = (n, um, varios) => U.num(n) + ' ' + (n === 1 ? um : varios);

  /* ================= quem é quem ================= */
  const LETRAS = { openai: 'Oa', openrouter: 'Or', anthropic: 'An', gemini: 'Ge', groq: 'Gr', deepseek: 'Ds', mistral: 'Mi', xai: 'Xa', cerebras: 'Ce', together: 'To', fireworks: 'Fw', moonshot: 'Mo', qwen: 'Qw', cohere: 'Co', huggingface: 'Hf', zai: 'Za', nvidia: 'Nv', sambanova: 'Sn', ollama: 'Ol', lmstudio: 'Lm', demo: 'Dm', elevenlabs: 'El', deepgram: 'Dg', googlevoz: 'Gv' };
  /* provedor de conversa ou conta só de voz, com o mesmo formato */
  function quem(id) {
    const p = P()?.get(id); if (p) return p;
    const s = S()?.get(id); return s ? { ...s, voz: true, artigo: id === 'googlevoz' ? 'o' : 'a' } : null;
  }
  const nomes = q => X().nomes(q);
  function marca(id, nome) {
    const n = nome || quem(id)?.nome || String(id || '?');
    return el('span.cmc-marca', { 'aria-hidden': 'true', texto: LETRAS[id] || maiuscula(n.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2).toLowerCase()) || '?' });
  }
  const linkSeguro = u => /^https:\/\//.test(u || '') ? u : '';
  const ligacao = (texto, url, tipo = 'padrao', fazer) => linkSeguro(url) ? el('a.btn.com-ic', { class: 'btn--' + tipo, href: url, target: '_blank', rel: 'noopener noreferrer', onclick: fazer }, CA.icone('externo', 16), el('span.btn-texto', { texto })) : null;

  /* Uma dobra por vez: abrir uma fecha a vizinha. */
  function dobra({ cabeca, corpo, classe, aberta = false, rotulo, aoAbrir }) {
    const id = U.uid('do'), painel = el('div.cmc-dobra-corpo', { id, hidden: !aberta }); let feito = false;
    const encher = () => { if (!feito) { feito = true; painel.append(...[typeof corpo === 'function' ? corpo() : corpo].flat(9).filter(Boolean)); } };
    const b = el('button.cmc-dobra-cab', { type: 'button', 'aria-expanded': String(aberta), 'aria-controls': id, 'aria-label': rotulo, 'data-sem-aperto': '' }, cabeca, CA.icone('seta-baixo', 16, 'cmc-dobra-seta'));
    const n = el('div.cmc-dobra', { class: classe }, b, painel); if (aberta) encher();
    n.abrir = sim => {
      if (sim === !painel.hidden) return; if (sim) { encher(); n.parentElement?.querySelectorAll(':scope > .cmc-dobra').forEach(o => o !== n && o.abrir?.(false)); }
      b.setAttribute('aria-expanded', String(sim)); painel.hidden = !sim; if (sim) { CA.mov?.entrar?.(painel, 'suave'); aoAbrir?.(); }
    };
    b.addEventListener('click', () => n.abrir(painel.hidden)); n.botao = b; n.painel = painel; return n;
  }

  /* ================= caminhos para quem não tem chave ================= */
  const COPIE = T('Copie a chave na hora, porque em geral ela só aparece uma vez. Volte aqui e cole no campo.');
  const CAMINHOS = [
    { id: 'openrouter', porque: T('Uma chave para centenas de modelos, alguns grátis'), passos: [T('Abra a página de chaves e crie uma conta.'), T('Crie uma chave nova. Se o site oferecer um limite de gasto, coloque um valor baixo.'), COPIE] },
    { id: 'groq', porque: T('Tem plano grátis, com limite'), passos: [T('Abra a página de chaves e crie uma conta.'), T('Crie uma chave nova. O nome dela pode ser qualquer um.'), COPIE] },
    { id: 'gemini', porque: T('Para trabalho e projetos, maiores de 18'), passos: [T('Abra a página de chaves e entre com a sua conta Google.'), T('Aceite os termos. Na primeira vez o Google já cria uma chave para você. Se ela não aparecer, use "Create API key".'), T('Copie a chave, volte aqui e cole no campo.')] },
    { id: 'deepseek', porque: T('Paga pelo uso, sem mensalidade'), passos: [T('Abra a página de chaves e crie uma conta.'), T('Coloque um pouco de crédito na conta. Sem crédito a chave não responde.'), T('Crie uma chave nova. ') + COPIE] }
  ];
  const passosDe = q => CAMINHOS.find(c => c.id === q.id)?.passos || [T('Abra a página ') + nomes(q).de + T(' e entre na sua conta.'), T('Crie uma chave de API nova. Se houver limite de gasto, coloque um valor baixo.'), COPIE];
  const passos = l => el('ol.cmc-passos', l.map(t => el('li', { texto: t })));

  /* ================= modelo para começar ================= */
  /* Chave grátis do Gemini: o Flash Lite aguenta centenas de perguntas por dia, o mais novo só umas vinte. */
  const PREFERIDO = { gemini: 'gemini-3.5-flash-lite', demo: 'demo-rapido', openrouter: 'openrouter/free' };
  function melhorModelo(provId, lista) {
    const l = (lista || []).filter(m => m.tipo === 'chat');
    return l.find(m => m.id === PREFERIDO[provId]) || l.find(m => m.recomendado) || l[0] || (lista || [])[0] || null;
  }
  const precisaDeModelo = () => { const a = CA.motor?.modelo?.(); return !a || !a.modelo || !a.conectado || a.provId === 'demo'; };
  /* o nome no campo de mensagem se escreve da esquerda para a direita quando muda */
  function trocarModelo(provId, id) {
    const alvo = $('.cmp-modelo-nome'), antes = alvo?.textContent; CA.motor.definirModelo(provId, id);
    if (alvo && alvo.textContent !== antes) CA.mov?.entrar?.(alvo, 'revelar');
  }

  /* ================= guardar ================= */
  const MODOS = { aparelho: [T('Neste aparelho'), T('Fica guardada neste navegador até você remover.'), 'neste aparelho'], aba: [T('Só nesta aba'), T('Some quando você fechar ou recarregar a página.'), T('só nesta aba')], cofre: [T('No cofre'), T('Fica cifrada com a senha do seu cofre.'), T('no cofre')] };
  const modosPossiveis = () => ['aparelho', 'aba', ...(CA.chaves.cofre ? ['cofre'] : [])];
  const modoInicial = id => { const m = (id && CA.chaves.modo(id)) || CA.prefs.get('guardarChave', 'aparelho'); return modosPossiveis().includes(m) ? m : 'aparelho'; };
  const testes = new Map();   // id -> {ok, n, erro}: resultado do último teste desta visita
  function guardar(id, chave, modo) {
    CA.chaves.set(id, chave, modo);
    if (modo !== 'aparelho') return;
    let ficou = false; try { ficou = localStorage.getItem(CA.base + ':k:' + id) === chave; } catch (e) { /* armazenamento bloqueado */ }
    if (!ficou) ui.aviso(T('Este navegador não deixou guardar a chave. Ela vale até você fechar a página.'), { tipo: 'info' });
  }

  /* ================= janela de conectar ================= */
  let janela = null, pendente = null;   // pendente: {conv, no} da mensagem que espera uma IA
  const abrir = op => conectar(op && !op.nodeType && !op.target ? op : {});

  function conectar({ provId, esperando = false, outro = false } = {}) {
    esperando = esperando || !!pendenteVivo();
    if (janela) { if (provId && provId !== janela.provId) { janela.fechar(); janela = null; } else return janela; }
    const alvo = provId ? quem(provId) : null; let vez = 0, modo = modoInicial(alvo?.id), fechou = false, pronta = false, saiu = false, tFim = 0, depois = null, naMarca = '';
    const lugar = el('span.cmc-lugar', { 'aria-hidden': 'true' }, CA.icone('chave', 18));
    const campo = ui.campo({ rotulo: alvo ? T('Chave ') + nomes(alvo).de : T('Chave de API'), tipo: 'password', lugar: T('Cole a chave aqui'), classe: 'cmc-campo', atributos: { 'data-1p-ignore': '', 'data-lpignore': 'true', enterkeyhint: 'go' }, aoEnter: v => tratar(v) });
    const caixa = $('.campo-caixa', campo), entrada = campo.entrada; caixa.prepend(lugar);
    const estado = el('div.cmc-estado');

    const por = (...filhos) => { estado.replaceChildren(...filhos.flat().filter(Boolean)); if (estado.firstChild) CA.mov?.entrar?.(estado, 'suave'); };
    function porMarca(id) {
      if (naMarca === (id || '')) return; naMarca = id || '';
      const novo = id ? marca(id) : CA.icone('chave', 18), velho = lugar.lastElementChild;
      CA.mov?.trocar ? CA.mov.trocar(velho, novo) : velho.replaceWith(novo);
    }

    /* ---------- ler o que foi colado ---------- */
    let colou = false;
    entrada.addEventListener('paste', () => { colou = true; });
    entrada.addEventListener('input', () => {
      vez++; if (colou) { colou = false; entrada.value = X().limparChave(entrada.value); tratar(entrada.value); return; }
      /* digitada letra a letra: mostra de quem parece ser, mas só testa quando a pessoa mandar */
      const c = X().limparChave(entrada.value), r = alvo ? [alvo.id] : reconhecer(c); porMarca(c && r.length === 1 ? r[0] : '');
      c.length >= 12 ? (estado.dataset.fase !== 'digitando' && (por(ui.botao({ texto: T('Testar a chave'), tipo: 'principal', fazer: () => { tratar(entrada.value); } })), estado.dataset.fase = 'digitando')) : limpar();
    });
    function limpar() { estado.dataset.fase = ''; estado.replaceChildren(); }
    function reconhecer(c) { const v = S()?.lista().filter(s => s.prefixos.some(p => p !== 'AIza' && c.startsWith(p))) || []; return v.length ? [v[0].id] : P().reconhecer(c); }

    function tratar(bruto) {
      if (pronta) return; const c = X().limparChave(bruto); vez++; estado.dataset.fase = ''; campo.erro('');
      if (!c) { limpar(); porMarca(''); entrada.focus(); return; }
      if (/^https?:\/\//i.test(c)) { por(el('p', { texto: T('Isto é um endereço. Quer cadastrar um servidor seu com ele?') }), el('div.cmc-botoes', ui.botao({ texto: T('Cadastrar servidor'), fazer: () => ir(() => abrirServidor(null, { base: c })) }))); return; }
      if (c.length < 12) { recusar(T('Está curta demais para ser uma chave. Copie de novo, inteira.')); return; }
      const r = reconhecer(c);
      if (alvo) return testar(r.length === 1 && r[0] !== alvo.id && !alvo.voz ? r[0] : alvo.id, c);
      if (r.length === 1) return testar(r[0], c);
      perguntar(r, c);
    }
    function recusar(m) { campo.erro(m); CA.mov?.erro?.(caixa); som('erro'); }
    /* chave que pode ser de vários: a pessoa decide, porque a chave só pode ir para o dono dela */
    function perguntar(ids, c) {
      porMarca(''); const usados = new Set(ids), resto = P().lista().filter(p => !usados.has(p.id) && !p.semChave && !p.personalizado);
      const outros = ui.selecao({ rotulo: T('Outro provedor'), rotuloOculto: true, lugar: ids.length ? T('Outro provedor') : T('Escolha o provedor'), busca: true, opcoes: resto.map(p => ({ valor: p.id, nome: p.nome })), aoMudar: id => testar(id, c) });
      por(el('p', { texto: ids.length ? T('Mais de um provedor usa chaves assim. De qual site você copiou?') : T('Não reconheci de onde é esta chave. De qual site você copiou?') }),
        el('div.cmc-quais', ids.map(id => el('button.cmc-qual', { type: 'button', dataset: { prov: id }, onclick: () => testar(id, c) }, marca(id), el('span', { texto: quem(id).nome }))), outros),
        el('p.cmc-miudo', { texto: T('Ela só vai para o provedor que você escolher.') }));
      ui.anunciar(T('Escolha de qual provedor é a chave')); if (!CA.amb.toque) $('.cmc-qual,.selecao', estado)?.focus();
    }

    /* ---------- regras do Google ----------
       Os termos da API do Gemini valem para maiores de 18, em uso profissional ou de negócio, e o plano grátis usa o conteúdo. A pessoa confirma uma vez, antes de a chave sair daqui. */
    function regrasGoogle(id, c) {
      porMarca(id); por(el('div.cmc-regras', el('strong', T('Antes de usar o Gemini')), el('ul', [T('Você tem 18 anos ou mais.'), T('Você vai usar para trabalho ou negócio. O Google diz que esta API não é para uso de consumidor.'), T('No plano grátis, o Google usa o que você manda para melhorar os produtos dele, e pessoas podem ler. Não mande dados pessoais nem segredos.'), T('Na Europa, no Reino Unido e na Suíça, use o plano pago.')].map(t => el('li', { texto: t })))),
        el('div.cmc-botoes', ui.botao({ texto: T('É o meu caso, continuar'), tipo: 'principal', fazer: () => { CA.prefs.set('regrasGoogle', Date.now()); testar(id, c); } }), ligacao(T('Ler os termos do Google'), 'https://ai.google.dev/gemini-api/terms', 'padrao'), ui.botao({ texto: T('Usar outra IA'), tipo: 'quieto', fazer: () => { entrada.value = ''; limpar(); porMarca(''); caminhos ? mostrarCaminho('openrouter') : ir(() => abrir()); } })));
    }

    /* ---------- testar ---------- */
    async function testar(id, c) {
      if (id === 'gemini' && !CA.prefs.get('regrasGoogle')) return regrasGoogle(id, c);
      const minha = ++vez, q = quem(id), n = nomes(q); campo.erro(''); porMarca(id);
      const texto = el('span', { texto: T('Testando ') + n.em + (alvo && alvo.id !== id ? T('. Esta chave é ') + n.de : '') });
      por(el('p.cmc-linha', ui.girando(14), texto)); ui.anunciar(T('Testando a chave ') + n.de);
      const lento = setTimeout(() => { if (minha === vez) texto.textContent = maiuscula(n.quem) + T(' está demorando para responder. Continuo esperando.'); }, 8000);
      const r = q.voz ? await S().testar(id, c) : await P().testar(id, c); clearTimeout(lento);
      if (minha !== vez || fechou) return;
      r.ok ? certo(q, c, r.modelos || []) : errado(q, c, r.erro);
    }
    async function certo(q, c, lista, semTeste) {
      const precisa = !q.voz && precisaDeModelo(), modelo = precisa ? melhorModelo(q.id, lista) : null, so = lista.filter(m => m.tipo !== 'voz').length;
      testes.set(q.id, semTeste ? { ok: false, erro: semTeste } : { ok: true, n: so });
      try { await guardar(q.id, c, modo); } catch (e) { recusar(e?.mensagem || T('Não consegui guardar a chave aqui. Escolha outro lugar.')); return; }
      if (modelo) trocarModelo(q.id, modelo.id);
      pronta = true; entrada.type = 'text'; entrada.value = '•••• ' + c.slice(-4); campo.desligar(true); onde.desligar(true); $$('.btn,.btn-ic', caixa).forEach(b => (b.hidden = true));
      const conta = el('span.tab', { texto: plural(so, T('modelo'), T('modelos')) }), titulo = semTeste ? T('Chave guardada') : q.voz ? T('Funcionou') : [T('Funcionou, '), conta];
      const segue = q.voz ? T('As vozes ') + nomes(q).de + T(' já estão nos ajustes de voz.') : modelo ? T('Você começa com ') + modelo.nome + '. ' + (modelo.resumo || '') : T('Seu modelo continua o mesmo. Para usar outro, toque no nome dele no campo de mensagem.');
      const sozinha = q.voz && !P().conectados().some(p => p.id !== 'demo');
      por(el('p.cmc-linha.cmc-certo', CA.icone(semTeste ? 'chave' : 'certo', 18), el('span', titulo)), el('p.cmc-segue', { texto: segue + (sozinha ? T(' Para conversar, conecte também uma IA.') : '') }),
        el('div.cmc-botoes', ui.botao({ texto: sozinha ? T('Conectar uma IA') : esperando ? T('Voltar para a conversa') : T('Começar a conversar'), tipo: 'principal', fazer: () => { sozinha ? ir(() => abrir()) : fechar(); } })));
      resto.hidden = true; if (so > 3 && !q.voz && !semTeste) CA.mov?.numero?.(conta, 0, so, { formato: v => plural(Math.round(v), T('modelo'), T('modelos')) });
      som('ok'); ui.anunciar((semTeste ? T('Chave guardada. ') : T('Funcionou, ') + (q.voz ? '' : plural(so, T('modelo'), T('modelos')) + '. ')) + segue); if (!CA.amb.toque) $('.btn', estado)?.focus({ preventScroll: true });
      if (!sozinha) tFim = setTimeout(fechar, esperando ? 1500 : 2600);
      if (!esperando && !precisa && !q.voz) depois = () => ui.aviso(T('Chave ') + nomes(q).de + ' conectada', { tipo: 'ok', acao: { texto: T('Escolher modelo'), fazer: () => abrirModelos() } });
    }
    function errado(q, c, e) {
      const cod = e?.codigo || 'desconhecido', n = nomes(q), mexe = ['rede', 'servidor', 'limite', 'offline', 'desconhecido'].includes(cod), b = [];
      testes.delete(q.id); recusar(e?.mensagem || n.quem + T(' não respondeu como eu esperava. Tente de novo.'));
      if (mexe) b.push(ui.botao({ texto: T('Testar de novo'), icone: 'refazer', fazer: () => testar(q.id, c) }));
      if (mexe && cod !== 'offline' && !q.voz && q.id !== 'openrouter' && caminhos) b.push(ui.botao({ texto: T('Usar pelo OpenRouter'), fazer: () => { mostrarCaminho('openrouter'); } }));
      if (cod === 'saldo') b.push(ligacao(T('Abrir a conta'), q.linkSaldo || q.linkChave));
      if (cod === 'chave') b.push(ligacao(T('Abrir a página de chaves'), q.linkChave, 'padrao', () => { saiu = true; }));
      if (mexe || cod === 'saldo' || cod === 'permissao') b.push(ui.botao({ texto: T('Guardar mesmo assim'), tipo: 'quieto', fazer: () => certo(q, c, q.modelosReserva ? q.modelosReserva.map(m => P().modeloInfo(q.id, m.id)) : [], e) }));
      const regiao = q.bases && cod === 'chave' ? ui.selecao({ rotulo: T('Região da chave'), dica: T('A chave só vale na região em que foi criada.'), opcoes: q.bases.map(x => ({ valor: x.base, nome: x.nome })), valor: q.base, aoMudar: base => { P().ajustar(q.id, { base: base === q.baseOriginal ? '' : base }); testar(q.id, c); } }) : null;
      por(regiao, el('div.cmc-botoes', b));
    }

    /* ---------- onde guardar ---------- */
    const nota = el('p.cmc-miudo', { texto: MODOS[modo][1] });
    const onde = ui.escolha({ rotulo: T('Onde guardar'), tam: 'p', valor: modo, opcoes: modosPossiveis().map(m => ({ valor: m, nome: MODOS[m][0] })), aoMudar: m => { modo = m; nota.textContent = MODOS[m][1]; CA.prefs.set('guardarChave', m); } });
    const seguranca = el('div.cmc-guarda', onde, nota, el('p.cmc-aviso', CA.icone('escudo', 16), el('span', { texto: T('A chave vai direto deste navegador para o provedor. Use uma chave com limite de gasto.') })));

    /* ---------- sem chave ---------- */
    const abriuSite = () => { saiu = true; };
    const caminho = (q, porque) => dobra({ classe: 'cmc-caminho', cabeca: [marca(q.id), el('span.cmc-dobra-texto', el('span', { texto: q.nome }), el('span.cmc-miudo', { texto: porque }))], corpo: () => [passos(passosDe(q)), el('p.cmc-miudo', { texto: q.notaGratis }), el('div.cmc-botoes', ligacao(T('Abrir a página de chaves'), q.linkChave, 'padrao', abriuSite))] });
    let caminhos = null, resto;
    const mostrarCaminho = id => { semChave.abrir(true); const d = $(`[data-caminho="${id}"]`, caminhos); d?.abrir(true); d?.scrollIntoView?.({ block: 'nearest', behavior: CA.amb.calmo ? 'auto' : 'smooth' }); d?.botao.focus({ preventScroll: true }); };
    let semChave = null;
    if (alvo) {
      const acesso = notaAcesso(alvo);
      resto = el('div.cmc-resto', acesso, el('h3.cmc-titulo', { texto: T('Como conseguir a chave') }), passos(passosDe(alvo)), alvo.notaGratis ? el('p.cmc-miudo', { texto: alvo.notaGratis }) : null,
        el('div.cmc-botoes', ligacao(T('Abrir a página de chaves'), alvo.linkChave, 'padrao', abriuSite), outro ? ui.botao({ texto: T('Usar outro modelo'), tipo: 'quieto', fazer: () => ir(() => abrirModelos()) }) : null));
    } else {
      caminhos = el('div.cmc-caminhos', CAMINHOS.filter(c => P().get(c.id)).map(c => { const d = caminho(P().get(c.id), c.porque); d.dataset.caminho = c.id; return d; }));
      semChave = dobra({ classe: 'cmc-sem', cabeca: el('span.cmc-dobra-texto', el('span', { texto: T('Não tenho chave') }), el('span.cmc-miudo', { texto: T('Onde criar uma, de graça ou barata') })), corpo: [caminhos, el('div.cmc-botoes', ui.botao({ texto: T('Ver todos os provedores'), tipo: 'quieto', fazer: () => ir(() => verChaves()) }), ui.botao({ texto: T('Usar modelos do meu computador'), tipo: 'quieto', fazer: () => ir(() => verChaves('ollama')) }))] });
      resto = el('div.cmc-resto', semChave, P().get('demo') ? el('div.cmc-demo', el('span.cmc-dobra-texto', el('span', { texto: T('Só quero olhar') }), el('span.cmc-miudo', { texto: T('Respostas prontas de exemplo, sem IA e sem chave') })), ui.botao({ texto: T('Ver a demonstração'), fazer: () => { ir(demonstracao); } })) : null);
    }

    /* no celular colar à mão é chato: o botão lê a área de transferência */
    if (navigator.clipboard?.readText) caixa.append(ui.botao({ texto: T('Colar'), tam: 'p', tipo: 'quieto', fazer: async () => {
      try { const t = X().limparChave(await navigator.clipboard.readText()); if (!t) { recusar(T('Não há nada copiado. Copie a chave no site do provedor.')); return; } entrada.value = t; tratar(t); } catch (e) { entrada.focus(); por(el('p.cmc-miudo', { texto: T('O navegador não deixou ler o que você copiou. Cole no campo com ') + (CA.amb.toque ? T('um toque longo.') : ui.atalhoTexto('mod+v') + '.') })); }
    } }));

    const voltou = () => { if (!saiu || pronta || fechou) return; saiu = false; if (!CA.amb.toque) entrada.focus({ preventScroll: true }); };
    window.addEventListener('focus', voltou);
    const d = ui.dialogo({
      titulo: alvo ? (CA.chaves.tem(alvo.id) ? T('Trocar a chave ') + nomes(alvo).de : T('Conectar ') + alvo.nome) : T('Conecte uma IA'),
      descricao: esperando ? T('Sua mensagem está guardada. Ela vai sozinha assim que você conectar.') : alvo ? alvo.resumo : T('Cole a chave de qualquer provedor. O Murmelyn descobre de qual é e testa na hora.'),
      corpo: el('div.cmc', campo, estado, seguranca, resto), classe: 'cmc-dialogo', foco: CA.amb.toque ? false : entrada,
      aoFechar: () => { fechou = true; vez++; clearTimeout(tFim); entrada.value = ''; window.removeEventListener('focus', voltou); if (janela === eu) janela = null; const f = depois; depois = null; f ? f() : pronta && !CA.amb.toque && !$('dialog[open]') && CA.compositor?.focar?.(); }
    });
    const fechar = () => { clearTimeout(tFim); return d.fechar(); }, ir = fn => { depois = fn; fechar(); };
    const eu = janela = { provId: alvo?.id || null, el: d.el, fechar };
    return eu;
  }

  function demonstracao() {
    if (!P()?.get('demo')) return; P().ligar('demo'); trocarModelo('demo', 'demo-rapido');
    ui.aviso(T('Demonstração ligada. As respostas são de exemplo, nenhuma IA responde.'), { tipo: 'info', acao: { texto: T('Conectar uma IA'), fazer: () => abrir() } }); if (!CA.amb.toque) CA.compositor?.focar?.();
  }
  function abrirChave(provId) {
    const q = typeof provId === 'string' && quem(provId); if (!q) return abrir();
    if (q.personalizado) return abrirServidor(q.id);
    return q.semChave ? verChaves(q.id) : conectar({ provId: q.id });
  }

  /* ================= acesso pelo navegador ================= */
  const ACESSO = {
    incerto: { selo: T('Pode falhar'), tipo: 'alerta', texto: q => nomes(q).quem + T(' nem sempre aceita pedidos feitos de uma página da web. Se o teste falhar com a chave certa, use os mesmos modelos pelo OpenRouter.') },
    bloqueado: { selo: T('Pede proxy'), tipo: 'alerta', texto: q => nomes(q).quem + T(' bloqueia pedidos feitos de uma página da web. Só funciona com um proxy seu, ou pelo OpenRouter.') },
    local: { selo: T('No seu computador'), tipo: 'neutro', texto: () => T('Só funciona no aparelho em que o programa está aberto. Suas mensagens não saem dele.') }
  };
  const acessoDe = q => q.personalizado || q.voz || q.id === 'demo' || (q.cors === 'bloqueado' && q.proxy) ? null : ACESSO[q.cors] || null;
  function notaAcesso(q) { const a = acessoDe(q); return a ? el('p.cmc-nota', { class: 'cmc-nota--' + a.tipo }, CA.icone(a.tipo === 'alerta' ? 'alerta' : 'computador', 16), el('span', { texto: a.texto(q) })) : null; }

  /* ================= Ajustes > Chaves ================= */
  let telaChaves = null, abrirNela = '';
  function verChaves(id) { abrirNela = typeof id === 'string' ? id : ''; if (telaChaves) telaChaves.mostrar(abrirNela); else CA.casca?.abrirAjustes?.('chaves'); }
  const GRUPOS = [
    ['conectados', T('Conectados')], ['seus', T('Servidores seus'), T('Qualquer servidor que fale a língua da OpenAI, da Anthropic ou do Gemini.')], ['gratis', T('Grátis para começar')], ['pagos', T('Pagos'), T('Você coloca crédito no site deles e paga pelo que usar.')],
    ['local', T('No seu computador'), T('Rodam sem internet e sem chave.')], ['voz', T('Só para voz'), T('Deixam a leitura e o ditado melhores. Não conversam.')]
  ];
  const ligado = q => q.voz ? CA.chaves.tem(q.id) : P().conectados().some(p => p.id === q.id);
  const grupoDe = q => q.personalizado ? 'seus' : ligado(q) ? 'conectados' : q.voz ? 'voz' : q.cors === 'local' ? 'local' : q.gratis ? 'gratis' : 'pagos';

  function montarChaves(caixa) {
    let busca = '', aberto = abrirNela || ''; abrirNela = ''; const linhas = new Map(), ondeEsta = new Map();
    const lista = el('div.cmk-lista');
    const procura = ui.campo({ rotulo: T('Buscar provedor'), rotuloOculto: true, tipo: 'search', lugar: T('Buscar provedor ou modelo'), aoMudar: v => { busca = v; desenhar(); } });
    caixa.append(el('div.cmk-topo', procura, ui.botao({ texto: T('Colar uma chave'), icone: 'chave', fazer: () => { abrir(); } })), lista);
    const todos = () => [...P().lista().filter(p => p.id !== 'demo' || ligado(p)), ...(S()?.lista() || []).map(s => quem(s.id))];
    const ordemBoa = id => { const i = CAMINHOS.findIndex(c => c.id === id); return i < 0 ? 99 : i; };
    const casa = q => { const t = U.semAcento([q.nome, q.id, q.resumo, ...(q.modelosReserva || []).map(m => m.nome || m.id)].join(' ')); return U.semAcento(busca).split(/\s+/).every(p => t.includes(p)); };

    function desenhar() {
      const foco = document.activeElement?.closest?.('[data-prov]')?.dataset.prov, grupos = new Map(GRUPOS.map(g => [g[0], []])); linhas.clear(); ondeEsta.clear();
      for (const q of todos()) { const g = grupoDe(q); ondeEsta.set(q.id, g); if (casa(q)) grupos.get(g).push(q); }
      grupos.get('gratis').sort((a, b) => (a.cors === 'bloqueado') - (b.cors === 'bloqueado') || ordemBoa(a.id) - ordemBoa(b.id));
      const blocos = GRUPOS.filter(g => grupos.get(g[0]).length || (g[0] === 'seus' && !busca)).map(([id, titulo, texto]) => el('section.grupo.cmk-grupo', { dataset: { grupo: id } },
        el('div.cmk-grupo-topo', el('h3.grupo-titulo', { texto: titulo }), id === 'seus' ? ui.botao({ texto: T('Adicionar'), icone: 'mais', tam: 'p', tipo: 'quieto', titulo: T('Adicionar um servidor'), fazer: () => { abrirServidor(); } }) : null),
        texto && (id !== 'seus' || !grupos.get(id).length) ? el('p.grupo-desc.t-p', { texto }) : null, el('div.cmk-linhas', grupos.get(id).map(q => { const n = linha(q); linhas.set(q.id, n); return n; }))));
      lista.replaceChildren(...(blocos.length ? blocos : [ui.vazio({ icone: 'buscar', titulo: T('Nenhum provedor com esse nome'), texto: T('Se ele aceita o formato da OpenAI, cadastre o endereço dele.'), acao: { texto: T('Adicionar servidor'), tipo: 'padrao', fazer: () => { abrirServidor(null, { nome: busca }); } } })]));
      if (foco) linhas.get(foco)?.botao.focus({ preventScroll: true });
    }
    /* só refaz a linha que mudou, para não apagar o que a pessoa digita em outra */
    function refazer(id) {
      const q = quem(id), velha = linhas.get(id); if (!q || !velha || ondeEsta.get(id) !== grupoDe(q)) return desenhar();
      const tinhaFoco = velha.contains(document.activeElement), nova = linha(q); velha.replaceWith(nova); linhas.set(id, nova); if (tinhaFoco) nova.botao.focus({ preventScroll: true });
    }
    function linha(q) {
      const con = ligado(q), t = testes.get(q.id), a = acessoDe(q), chave = CA.chaves.tem(q.id);
      const selo = t && con ? (t.ok ? ui.selo(T('Funcionando'), 'ok') : ui.selo(T('Com problema'), 'perigo')) : con ? null : a ? ui.selo(a.selo, a.tipo) : null;
      const desc = con && chave ? [el('span.cmk-chave', { texto: CA.chaves.mascara(q.id) }), el('span', { texto: (MODOS[CA.chaves.modo(q.id)] || MODOS.aparelho)[2] })] : el('span', { texto: q.personalizado ? q.base.replace(/^https?:\/\//, '') : con ? T('Ligado, sem chave') : q.resumo });
      const n = dobra({ classe: 'cmk-linha', aberta: aberto === q.id, cabeca: [marca(q.id, q.nome), el('span.cmc-dobra-texto', el('span', { texto: q.nome }), el('span.cmk-desc', desc)), selo], corpo: () => corpo(q, con, t) });
      n.dataset.prov = q.id; const abre = n.abrir; n.abrir = sim => { if (sim) for (const [id, l] of linhas) if (id !== q.id) l.abrir(false); abre(sim); sim ? (aberto = q.id) : aberto === q.id && (aberto = ''); };
      return n;
    }
    async function testarLigado(q) {
      const r = q.voz ? await S().testar(q.id) : await P().testar(q.id); testes.set(q.id, r.ok ? { ok: true, n: (r.modelos || []).length } : { ok: false, erro: r.erro });
      if (r.ok && !q.voz && precisaDeModelo()) { const m = melhorModelo(q.id, r.modelos); if (m) trocarModelo(q.id, m.id); }
      if (telaChaves) { aberto = q.id; refazer(q.id); ui.anunciar(r.ok ? T('Funcionou') : r.erro?.mensagem || T('Não funcionou')); } som(r.ok ? 'ok' : 'erro');
    }
    function corpo(q, con, t) {
      const b = [], partes = [];
      if (t && (con || !t.ok)) partes.push(t.ok ? el('p.cmc-linha.cmc-certo', CA.icone('certo', 16), el('span', { texto: T('Funcionou') + (q.voz ? '' : ', ' + plural(t.n, T('modelo'), T('modelos'))) })) : el('p.cmc-linha.cmc-ruim', CA.icone('alerta', 16), el('span', { texto: t.erro?.mensagem || T('O teste não deu certo.') })));
      if (con && !q.personalizado && q.id !== 'demo') partes.push(el('p.cmc-miudo', { texto: q.resumo }));
      if (!con || (t && !t.ok)) partes.push(notaAcesso(q));
      if (!con && q.notaGratis) partes.push(el('p.cmc-miudo', { texto: q.notaGratis }));
      if (q.personalizado) {
        if ((q.modelosReserva || []).length) partes.push(el('p.cmc-miudo', { texto: T('Modelos: ') + q.modelosReserva.map(m => m.id).join(', ') }));
        b.push(ui.botao({ texto: T('Testar'), fazer: () => testarLigado(q) }), ui.botao({ texto: T('Editar'), fazer: () => { abrirServidor(q.id); } }), ui.botao({ texto: T('Remover'), tipo: 'quieto', icone: 'lixo', fazer: () => { removerServidor(q); } }));
      } else if (q.semChave) {
        if (q.id !== 'demo') { if (!con || (t && !t.ok)) partes.push(ajudaDoComputador(q)); b.push(ui.botao({ texto: con ? T('Procurar modelos de novo') : T('Procurar modelos'), tipo: con ? 'padrao' : 'principal', fazer: () => testarLigado(q) }), con ? null : ligacao(T('Baixar ') + (q.id === 'ollama' ? 'o Ollama' : 'o ' + q.nome), q.linkChave, 'quieto')); }
        if (con) b.push(ui.botao({ texto: T('Desligar'), tipo: 'quieto', fazer: () => { testes.delete(q.id); P().desligar(q.id); } }));
      } else if (con) {
        b.push(ui.botao({ texto: T('Testar'), fazer: () => testarLigado(q) }), ui.botao({ texto: T('Trocar'), fazer: () => { conectar({ provId: q.id }); } }), ligacao(T('Página de chaves'), q.linkChave, 'quieto'), ui.botao({ texto: T('Remover'), tipo: 'quieto', icone: 'lixo', fazer: () => { remover(q); } }));
        if (q.recursos?.saldo) { const s = el('p.cmc-miudo', { hidden: true }); partes.push(s); P().saldo(q.id).then(x => { if (x && x.valor != null) { s.textContent = T('Saldo: ') + (!x.moeda || x.moeda === 'USD' ? U.usd(x.valor) : x.moeda + ' ' + U.num(x.valor, 2)) + (x.detalhe ? '. ' + x.detalhe : ''); s.hidden = false; } }).catch(() => {}); }
      } else b.push(ui.botao({ texto: T('Conectar'), tipo: 'principal', fazer: () => { conectar({ provId: q.id }); } }), ligacao(T('Página de chaves'), q.linkChave, 'quieto'));
      const extra = !q.voz && !q.personalizado && q.id !== 'demo' ? enderecos(q) : null;
      return [...partes, el('div.cmc-botoes', b), extra];
    }
    function enderecos(q) {
      const bases = q.bases ? ui.selecao({ rotulo: T('Região'), dica: T('A chave só vale na região em que foi criada.'), opcoes: [...q.bases.map(x => ({ valor: x.base, nome: x.nome })), ...(q.bases.some(x => x.base === q.base) ? [] : [{ valor: q.base, nome: T('Endereço próprio') }])], valor: q.base, aoMudar: v => { P().ajustar(q.id, { base: v === q.baseOriginal ? '' : v }); testes.delete(q.id); ui.aviso(T('Região trocada'), { tipo: 'ok' }); } }) : null;
      const base = ui.campo({ rotulo: T('Endereço'), valor: q.base, codigo: true, atributos: { inputmode: 'url' } }), proxy = q.cors === 'local' ? null : ui.campo({ rotulo: T('Proxy'), valor: q.proxy || '', lugar: 'https://meu-proxy.exemplo/{url}', codigo: true, dica: T('O proxy recebe a sua chave e as suas mensagens. Use só um que seja seu.'), atributos: { inputmode: 'url' } });
      const salvar = ui.botao({ texto: T('Salvar endereço'), fazer: () => {
        base.erro(''); proxy?.erro('');
        try { P().ajustar(q.id, { base: base.valor.trim() === q.baseOriginal ? '' : base.valor.trim() }); } catch (e) { base.erro(e.mensagem || T('Confira o endereço.')); return; }
        try { if (proxy) P().ajustar(q.id, { proxy: proxy.valor.trim() }); } catch (e) { proxy.erro(e.mensagem || T('Confira o endereço do proxy.')); return; }
        testes.delete(q.id); ui.aviso(T('Endereço salvo'), { tipo: 'ok' });
      } });
      const volta = q.base !== q.baseOriginal || q.proxy ? ui.botao({ texto: T('Voltar ao original'), tipo: 'quieto', fazer: () => { P().ajustar(q.id, { base: '', proxy: '' }); } }) : null;
      return [bases, dobra({ classe: 'cmk-mais', cabeca: el('span.cmc-dobra-texto', { texto: q.cors === 'local' ? T('Endereço') : T('Endereço e proxy') }), corpo: [base, proxy, el('div.cmc-botoes', salvar, volta)] })];
    }
    const mexeu = e => { const id = e?.provId; if (!id) return desenhar(); if (/:cab$/.test(id)) return; const a = document.activeElement; if (linhas.get(id)?.contains(a) && a.matches('input,textarea')) return; refazer(id); };
    const juntar = new Set(), escoar = U.adiar(() => { const l = [...juntar]; juntar.clear(); if (telaChaves === eu) l.length > 3 ? desenhar() : l.forEach(id => mexeu({ provId: id })); }, 40), pedir = e => { juntar.add(e?.provId || ''); escoar(); };
    const soltar = [bus.on('chaves', pedir), bus.on('provedores', pedir)];
    const eu = telaChaves = { mostrar(id) { aberto = id; busca = ''; procura.valor = ''; desenhar(); rolar(); } };
    const rolar = () => { const l = aberto && linhas.get(aberto); if (l) requestAnimationFrame(() => { l.scrollIntoView?.({ block: 'start' }); l.botao.focus({ preventScroll: true }); }); };
    desenhar(); rolar();
    return () => { soltar.forEach(f => f()); escoar.cancelar(); if (telaChaves === eu) telaChaves = null; };
  }
  function ajudaDoComputador(q) {
    const a = P().ajudaLocal(q.id), meu = CA.amb.mac ? 'macOS' : /Linux|X11/.test(navigator.userAgent) && !CA.amb.android ? 'Linux' : 'Windows';
    const passo = p => el('div.cmk-passo', el('p', { texto: p.texto }), p.comando ? comando(p.comando) : null, p.depois ? comando(p.depois) : null), comando = c => el('div.cmk-comando', el('pre', { tabindex: 0, texto: c }), ui.botaoCopiar(c, { rotulo: T('Copiar comando'), tam: 'p' }));
    const abas = a.passos.length > 1 ? ui.abas(a.passos.map(p => ({ id: p.sistema, nome: p.sistema, montar: c => { c.append(passo(p)); } })), { valor: (a.passos.find(p => p.sistema === meu) || a.passos[0]).sistema, rotulo: T('Sistema') }) : passo(a.passos[0]);
    return el('div.cmk-ajuda', el('p.cmk-ajuda-titulo', { texto: a.titulo }), CA.amb.celular ? el('p.cmc-miudo', { texto: T('Este endereço é o do próprio celular. Para usar o do computador, troque o endereço pelo dele na sua rede.') }) : null, abas, a.aviso ? el('p.cmc-miudo', { texto: a.aviso }) : null);
  }
  /* Tirar a chave tem volta: a cópia só existe enquanto o aviso está na tela. */
  function remover(q) {
    const chave = CA.chaves.get(q.id), modo = CA.chaves.modo(q.id); testes.delete(q.id); CA.chaves.tirar(q.id);
    ui.aviso(T('Chave ') + nomes(q).de + T(' removida deste navegador'), { acao: { texto: T('Desfazer'), fazer: () => CA.chaves.set(q.id, chave, modo) } });
  }
  function cabecalhosDe(id) { const p = P().personalizados().find(x => x.id === id), r = { ...(p?.cabecalhos || {}) }; let seg = {}; try { seg = JSON.parse(CA.chaves.get(id + ':cab') || '{}'); } catch (e) { /* nada guardado */ } for (const k in r) if (r[k] === null) r[k] = seg[k] || ''; return r; }
  function removerServidor(q) {
    const copia = P().personalizados().find(p => p.id === q.id), cab = cabecalhosDe(q.id), chave = CA.chaves.get(q.id), modo = CA.chaves.modo(q.id); testes.delete(q.id); P().tirarPersonalizado(q.id);
    ui.aviso(q.nome + ' removido', { acao: { texto: T('Desfazer'), fazer: () => { P().salvarPersonalizado({ ...copia, cabecalhos: cab }); if (chave) CA.chaves.set(q.id, chave, modo); } } });
  }

  /* ================= servidor próprio ================= */
  function abrirServidor(id, inicio = {}) {
    const antes = id ? P().personalizados().find(p => p.id === id) : null, v = { ...(antes || {}), ...inicio }; let novoId = null, manter = false;
    const nome = ui.campo({ rotulo: T('Nome'), valor: v.nome || '', lugar: T('Meu servidor'), max: 40 });
    const base = ui.campo({ rotulo: T('Endereço'), valor: v.base || '', lugar: T('https://api.exemplo.com/v1'), codigo: true, atributos: { inputmode: 'url' } });
    const chave = ui.campo({ rotulo: T('Chave'), tipo: 'password', lugar: antes && CA.chaves.tem(id) ? T('Deixe vazio para manter ') + CA.chaves.mascara(id) : T('Deixe vazio se ele não pede chave'), atributos: { 'data-1p-ignore': '', 'data-lpignore': 'true' } });
    const modelos = ui.campo({ rotulo: T('Modelos'), linhas: 2, valor: (v.modelos || []).join('\n'), dica: T('Um por linha. Deixe vazio para o Murmelyn buscar a lista no servidor.'), codigo: true });
    const formato = ui.selecao({ rotulo: T('Formato'), valor: v.familia || 'compativel', opcoes: [{ valor: 'compativel', nome: T('Igual ao da OpenAI'), descricao: T('O mais comum: vLLM, LiteLLM, llama.cpp e quase todos') }, { valor: 'openai', nome: T('OpenAI, API Responses') }, { valor: 'anthropic', nome: 'Anthropic' }, { valor: 'gemini', nome: 'Gemini' }] });
    const proxy = ui.campo({ rotulo: T('Proxy'), valor: v.proxy || '', lugar: 'https://meu-proxy.exemplo/{url}', codigo: true, dica: T('O proxy recebe a sua chave e as suas mensagens. Use só um que seja seu.'), atributos: { inputmode: 'url' } });
    const cabs = el('div.cmk-cabs'), porCab = (k = '', val = '') => {
      const secreto = /auth|key|token|secret|cookie|senha/i.test(k), a = ui.campo({ rotulo: T('Nome do cabeçalho'), rotuloOculto: true, lugar: T('X-Nome'), valor: k, codigo: true }), b = ui.campo({ rotulo: T('Valor do cabeçalho'), rotuloOculto: true, lugar: T('Valor'), valor: val, tipo: secreto ? 'password' : 'text', codigo: true });
      const l = el('div.cmk-cab', a, b, ui.botaoIcone('fechar', T('Tirar cabeçalho'), () => { l.remove(); }, { tam: 'p' })); l.par = () => [a.valor.trim(), b.valor]; cabs.append(l); return a;
    };
    const guardados = antes ? cabecalhosDe(id) : {}; for (const k in guardados) porCab(k, guardados[k]);
    const mais = dobra({ classe: 'cmk-mais', aberta: !!(v.proxy || Object.keys(guardados).length || (v.familia && v.familia !== 'compativel')), cabeca: el('span.cmc-dobra-texto', { texto: T('Formato, cabeçalhos e proxy') }), corpo: () => [formato, el('div.campo', el('span.campo-rotulo', { texto: T('Cabeçalhos extras') }), cabs, el('div', ui.botao({ texto: T('Adicionar cabeçalho'), icone: 'mais', tam: 'p', tipo: 'quieto', fazer: () => { porCab().entrada.focus(); } }))), proxy] });
    const recado = el('div.cmc-estado');
    async function salvar(ctx) {
      [nome, base, proxy].forEach(c => c.erro('')); recado.replaceChildren();
      if (!nome.valor.trim()) { nome.erro(T('Dê um nome para este servidor.')); nome.entrada.focus(); return false; }
      const o = { id: id || novoId || undefined, nome: nome.valor, base: base.valor, modelos: modelos.valor, familia: formato.valor, proxy: proxy.valor, cabecalhos: Object.fromEntries([...cabs.children].map(l => l.par()).filter(p => p[0])) }, c = X().limparChave(chave.valor), atual = id || novoId;
      o.semChave = !c && !(atual && CA.chaves.tem(atual)); let d;
      try { X().normalizarBase(base.valor); } catch (e) { base.erro(e.mensagem); base.entrada.focus(); return false; }
      const precisa = precisaDeModelo();
      try { d = P().salvarPersonalizado(o); if (c) guardar(d.id, c, modoInicial()); } catch (e) { mais.abrir(true); /proxy/i.test(e.mensagem) ? proxy.erro(e.mensagem) : recado.replaceChildren(el('p.cmc-linha.cmc-ruim', CA.icone('alerta', 16), el('span', { texto: e.mensagem || T('Não consegui salvar. Confira os campos.') }))); return false; }
      if (!id) novoId = d.id;
      const r = await P().testar(d.id); testes.set(d.id, r.ok ? { ok: true, n: r.modelos.length } : { ok: false, erro: r.erro });
      if (precisa) { const m = melhorModelo(d.id, r.ok ? r.modelos : await P().modelos(d.id)); if (m) trocarModelo(d.id, m.id); }
      if (r.ok) { manter = true; ui.aviso(d.nome + ' conectado, ' + plural(r.modelos.length, T('modelo'), T('modelos')), { tipo: 'ok', acao: { texto: T('Escolher modelo'), fazer: () => abrirModelos() } }); bus.emit('provedores', { provId: d.id }); return true; }
      recado.replaceChildren(el('p.cmc-linha.cmc-ruim', CA.icone('alerta', 16), el('span', { texto: r.erro.mensagem }))); ui.anunciar(r.erro.mensagem, { urgente: true }); som('erro');
      ctx.acoes([{ texto: T('Guardar mesmo assim'), fazer: () => { manter = true; } }, { texto: T('Testar de novo'), tipo: 'principal', fazer: () => salvar(ctx) }]); recado.scrollIntoView?.({ block: 'nearest' }); return false;
    }
    /* servidor novo que não passou no teste só fica se a pessoa mandar guardar */
    return ui.dialogo({ titulo: antes ? T('Editar ') + antes.nome : T('Adicionar servidor'), descricao: antes ? undefined : T('Para um servidor seu ou um provedor que não está na lista.'), corpo: el('div.cmc', nome, base, chave, modelos, mais, recado), foco: CA.amb.toque ? false : v.nome && !v.base ? base.entrada : nome.entrada,
      acoes: [{ texto: T('Cancelar') }, { texto: T('Testar e guardar'), tipo: 'principal', fazer: salvar }], aoFechar: () => { chave.entrada.value = ''; if (novoId && !manter) { testes.delete(novoId); P().tirarPersonalizado(novoId); } } });
  }

  /* ================= preço e capacidades em palavras ================= */
  const val = v => v.toLocaleString(CA.idioma.local, { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  const livre = m => !!m.gratis && (!m.preco || (!m.preco.entrada && !m.preco.saida));
  /* pergunta costuma ter mais texto que a resposta: a entrada pesa três vezes */
  const peso = m => livre(m) ? 0 : m.preco && typeof m.preco.entrada === 'number' && typeof m.preco.saida === 'number' ? (3 * m.preco.entrada + m.preco.saida) / 4 : null;
  function preco(m) {
    if (livre(m)) return { palavra: T('Grátis'), valor: '' }; const p = peso(m); if (p == null) return { palavra: T('Preço não informado'), valor: '' };
    return { palavra: p < .5 ? T('Muito barato') : p < 2 ? T('Barato') : p < 6 ? T('Preço médio') : p < 15 ? T('Caro') : T('Muito caro'), valor: 'US$ ' + val(m.preco.entrada) + ' / ' + val(m.preco.saida) };
  }
  const sabe = m => [m.ve && T('Imagem'), m.pdf && 'PDF', m.pensa && T('Pensa'), m.busca && T('Busca'), m.imagem && T('Cria imagem')].filter(Boolean);
  const FILTROS = [
    { id: 'gratis', nome: T('Grátis'), serve: m => m.gratis }, { id: 'barato', nome: T('Barato'), serve: m => peso(m) != null && peso(m) < 2 }, { id: 've', nome: T('Vê imagem'), serve: m => m.ve && m.tipo === 'chat' }, { id: 'pdf', nome: T('Lê PDF'), serve: m => m.pdf },
    { id: 'pensa', nome: T('Pensa'), serve: m => m.pensa }, { id: 'busca', nome: T('Busca na web'), serve: m => m.busca }, { id: 'longo', nome: T('Contexto grande'), serve: m => m.ctx >= 500000 }, { id: 'desenha', nome: T('Cria imagem'), serve: m => m.imagem }, { id: 'local', nome: T('No computador'), serve: (m, p) => p.cors === 'local' && p.id !== 'demo' }
  ];

  /* ================= modelos que a pessoa acrescentou ================= */
  const extras = () => CA.prefs.get('modelosExtras', []) || [], igual = (a, provId, id) => a && a.provId === provId && a.modelo === id;
  /* entram na reserva com fixo:true, então toda lista do app passa a mostrar */
  function porExtra(provId, id) { const p = P().get(provId); if (p && !p.modelosReserva.some(m => m.id === id)) p.modelosReserva.push({ id, fixo: true, extra: true }); }
  function adicionarModelo(provId, id) {
    id = String(id || '').trim(); const p = P().get(provId); if (!p || !id) return false;
    if (p.personalizado) { const s = P().personalizados().find(x => x.id === provId); if (!s.modelos.includes(id)) P().salvarPersonalizado({ id: provId, modelos: [...s.modelos, id] }); return true; }
    if (!extras().some(x => igual(x, provId, id))) CA.prefs.set('modelosExtras', [...extras(), { provId, modelo: id }]); porExtra(provId, id); bus.emit('modelos', { provId }); return true;
  }
  function tirarModelo(provId, id) {
    const p = P().get(provId); CA.prefs.set('modelosExtras', extras().filter(x => !igual(x, provId, id)));
    if (p) { const i = p.modelosReserva.findIndex(m => m.id === id && m.extra); if (i >= 0) p.modelosReserva.splice(i, 1); } bus.emit('modelos', { provId });
  }
  function pedirModelo(texto = '', provSugerido) {
    const l = P().conectados().filter(p => p.id !== 'demo'); if (!l.length) return abrir();
    const at = CA.motor?.modelo?.()?.provId, prov = ui.selecao({ rotulo: T('Provedor'), valor: l.some(p => p.id === (provSugerido || at)) ? provSugerido || at : l[0].id, opcoes: l.map(p => ({ valor: p.id, nome: p.nome })) }), id = ui.campo({ rotulo: T('Nome do modelo'), valor: texto, lugar: T('como aparece no site do provedor'), codigo: true, dica: T('Use quando o modelo existe, mas não está na lista.') });
    const ok = () => { if (!id.valor.trim()) { id.erro(T('Escreva o nome do modelo.')); id.entrada.focus(); return false; } adicionarModelo(prov.valor, id.valor); trocarModelo(prov.valor, id.valor.trim()); ui.aviso(T('Modelo adicionado e escolhido'), { tipo: 'ok' }); return true; };
    const d = ui.dialogo({ titulo: T('Adicionar modelo pelo nome'), corpo: el('div.cmc', prov, id), foco: CA.amb.toque ? false : id.entrada, acoes: [{ texto: T('Cancelar') }, { texto: T('Adicionar e usar'), tipo: 'principal', fazer: ok }] });
    id.entrada.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (ok()) d.fechar(); } });
  }

  /* ================= escolha de modelo =================
     Uma janela só para o app inteiro: conversa, assistente, projeto, comparação e equipe.
     op: {marcado:{provId,modelo}, aoEscolher(provId, modelo, info), filtro, serve(info, prov), titulo, nenhum:{nome, marcado, fazer}} */
  const favoritos = () => CA.prefs.get('favoritos') || [], ehFavorito = (p, id) => favoritos().some(x => igual(x, p, id));
  let seletor = null, seletorFechou = 0, ordemUsada = { por: '', desce: false };   // a tecla fecha as camadas antes de chamar o comando: sem isto, apertar de novo reabriria
  const SABE = [{ id: 've', nome: T('Vê'), dica: T('Vê imagem'), icone: 'olho' }, { id: 'pdf', nome: 'PDF', dica: T('Lê PDF'), icone: 'arquivo' }, { id: 'pensa', nome: T('Pensa'), dica: T('Pensa antes de responder'), icone: 'cerebro' }, { id: 'busca', nome: T('Busca'), dica: T('Busca na web'), icone: 'globo' }];
  const ORDENS = [{ id: '', nome: T('Por provedor') }, { id: 'entrada', nome: T('Mais barato para ler') }, { id: 'saida', nome: T('Mais barato para escrever') }, { id: 'ctx', nome: T('Maior contexto') }, { id: 'nome', nome: T('Nome, de A a Z') }];
  const temPreco = m => !!m.preco && typeof m.preco.entrada === 'number' && typeof m.preco.saida === 'number';
  const dataConf = d => new Date(d + 'T12:00:00').toLocaleDateString(CA.idioma.local);
  /* de onde veio o preço: a pessoa precisa saber quanto dá para confiar nele */
  function origemPreco(m, p) {
    if (!temPreco(m) || livre(m) && p.cors === 'local') return ''; if (m.conferido === 'vivo') return T`Preço que ${p.nome} informa na própria lista.`;
    return m.conferido ? T`Conferido no site do provedor em ${dataConf(m.conferido)}.` : T('Não consegui confirmar este preço no site do provedor. Veja lá antes de usar muito.');
  }

  function abrirModelos(ancora, op = {}) {
    if (seletor) { const s = seletor; s.fechar(); return null; }
    const con = P()?.conectados() || []; if (!con.length) return conectar();
    const atual = op.marcado || (op.aoEscolher ? {} : CA.motor?.modelo?.() || {}), fino = CA.amb.toque;
    const por = new Map(), filtros = new Set(op.filtro ? [op.filtro] : []), desenhadas = new Map(), ids = new Map();
    let busca = '', lado = 'todos', ordem = { ...ordemUsada }, itens = [], ys = [0], ativo = -1, vivo = true, primeira = true, tPouso = 0, tMexe = 0, quadro = 0, aberto = null, L = {};
    /* a forma segue o espaço da janela, não o aparelho: tabela com uma linha por modelo quando a largura dá, duas linhas quando não dá */
    const medir = () => { const w = innerWidth, h = innerHeight; L = { cel: w <= 760, tabela: w >= 560, baixo: h < 560 }; L.alto = !L.tabela ? 62 : fino ? 46 : L.baixo ? 36 : 42; L.titulo = L.baixo ? 26 : 34; raiz.className = `cms cms--${L.tabela ? 'tabela' : 'duas'}${L.baixo ? ' cms--baixo' : ''}${L.cel ? ' cms--folha' : ''}`; };

    /* ---------- peças ---------- */
    const idRol = U.uid('mo'), rol = el('div.cms-rol', { id: idRol, role: 'listbox', 'aria-label': T('Modelos'), tabindex: '-1' }), palco = el('div.cms-altura', { role: 'presentation' }), vazio = el('div.cms-vazio', { hidden: true }); rol.append(palco, vazio);
    const campo = el('input.cms-busca', { type: 'text', role: 'combobox', placeholder: T('Buscar modelo'), 'aria-label': T('Buscar modelo'), 'aria-controls': idRol, 'aria-expanded': 'true', 'aria-autocomplete': 'list', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'none', enterkeyhint: 'search' });
    const atualizar = ui.botaoIcone('sincronizar', T('Atualizar a lista'), async () => { await carregar(true); ui.anunciar(T('Lista atualizada, ') + plural([...por.values()].reduce((s, l) => s + l.length, 0), T('modelo'), T('modelos'))); });
    const btFiltro = ui.botaoIcone('filtro', T('Filtrar e ordenar'), () => menuFiltro(btFiltro), { classe: 'cms-bt-filtro' });
    const topo = el('div.cms-topo', el('label.cms-lupa', CA.icone('buscar', 16), campo), btFiltro, atualizar, ui.botaoIcone('mais', T('Adicionar modelo pelo nome'), () => { sairPara(() => pedirModelo(busca, por.has(lado) ? lado : undefined)); }), ui.botaoIcone('fechar', T('Fechar'), () => { fechar(); }, { classe: 'cms-x' }));
    const chips = el('div.cms-filtros', { role: 'group', 'aria-label': T('Filtros') }), lados = el('div.cms-lados', { role: 'group', 'aria-label': T('Mostrar') }), cab = el('div.cms-cab'), pe = el('div.cms-pe');
    const raiz = el('div.cms', topo, el('div.cms-meio', lados, el('div.cms-area', chips, cab, rol)), pe);

    /* ---------- dados ---------- */
    async function carregar(novo) { await Promise.all(con.map(async p => { const l = await P().modelos(p.id, { atualizar: !!novo }); por.set(p.id, Object.assign(l.filter(m => m.tipo !== 'voz' && (!op.serve || op.serve(m, p))).map(m => ficha(p, m)), { erro: l.erro, origem: l.origem })); if (vivo) logo(); })); if (vivo) { logo.cancelar(); montar(); } }
    const logo = U.adiar(() => { if (vivo) montar(); }, 40);
    const compacto = s => s.replace(/[^a-z0-9]+/g, '');
    function ficha(p, m) { const t = U.semAcento([m.nome, m.id, p.nome, m.resumo, ...sabe(m), livre(m) ? 'gratis' : ''].join(' ')); return { m, p, nome: U.semAcento(m.nome), id: m.id.toLowerCase(), t, c: compacto(U.semAcento(m.nome + m.id)) }; }
    const passa = f => [...filtros].every(id => FILTROS.find(x => x.id === id).serve(f.m, f.p));
    function nota(f, ps, q) {
      let n = 0; const qc = compacto(q);
      for (const p of ps) { if (f.nome.startsWith(p)) n += 8; else if (new RegExp('(^|[^a-z0-9])' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(f.nome + ' ' + f.id)) n += 5; else if ((f.nome + ' ' + f.id).includes(p)) n += 3; else if (f.t.includes(p)) n += 1; else if (!(qc.length > 2 && f.c.includes(compacto(p)))) return 0; else n += 2; }
      if (qc && f.c.startsWith(qc)) n += 6; return n + (ehFavorito(f.p.id, f.m.id) ? 1.5 : 0) + (f.m.recomendado ? .5 : 0);
    }
    const achar = x => por.get(x.provId)?.find(f => f.m.id === x.modelo) || (con.some(p => p.id === x.provId) ? (f => !op.serve || op.serve(f.m, f.p) ? f : null)(ficha(P().get(x.provId), P().modeloInfo(x.provId, x.modelo))) : null);
    const guardados = qual => (qual === 'fav' ? favoritos() : CA.prefs.get('recentes') || []).map(achar).filter(Boolean);
    const valorDe = (f, k) => k === 'ctx' ? f.m.ctx || null : k === 'nome' ? f.nome : livre(f.m) ? 0 : temPreco(f.m) ? f.m.preco[k] : null;
    const porOrdem = fs => !ordem.por ? fs : fs.slice().sort((a, b) => { const x = valorDe(a, ordem.por), y = valorDe(b, ordem.por); if (x == null || y == null) return (x == null) - (y == null); const r = typeof x === 'string' ? x.localeCompare(y) : x - y; return (ordem.desce ? -r : r) || a.nome.localeCompare(b.nome); });

    /* ---------- montar a lista: cada modelo aparece uma vez só ---------- */
    function montar({ prender, mexe } = {}) {
      const q = U.semAcento(busca).trim(), ps = q.split(/\s+/).filter(Boolean), antes = itens[ativo]?.chave, l = [];
      const linha = (f, comProv) => { const chave = f.p.id + '|' + f.m.id; l.push({ tipo: 'modelo', f, comProv, chave, h: L.alto }); if (aberto?.chave === chave) l.push({ tipo: 'detalhe', f, chave: chave + '|d', h: aberto.h }); };
      if (ps.length) { const r = []; for (const fs of por.values()) for (const f of fs) if (passa(f)) { const n = nota(f, ps, q); if (n) r.push([n, f]); } r.sort((a, b) => b[0] - a[0]); porOrdem(r.map(x => x[1])).forEach(f => linha(f, true)); }
      else if (lado === 'fav' || lado === 'rec') porOrdem(guardados(lado).filter(passa)).forEach(f => linha(f, true));
      else {
        const de = lado === 'todos' ? con : con.filter(p => p.id === lado);
        if (ordem.por && de.length > 1) porOrdem(de.flatMap(p => por.get(p.id) || []).filter(passa)).forEach(f => linha(f, true));
        else for (const p of de) { const fs = por.get(p.id); if (!fs) continue; const v = porOrdem(fs.filter(passa)); if (v.length && de.length > 1) l.push({ tipo: 'titulo', chave: 't|' + p.id, p, conta: v.length, h: L.titulo }); v.forEach(f => linha(f)); if (fs.erro && !filtros.size) l.push({ tipo: 'nota', chave: 'n|' + p.id, p, erro: fs.erro, vazia: !fs.length, h: 52 }); }
      }
      const falta = por.size < con.length, some = !l.some(i => i.tipo === 'modelo' || i.tipo === 'nota');
      let desvio = 0; if (prender) { const de = indice(prender), para = l.findIndex(i => i.chave === prender); if (de >= 0 && para >= 0) desvio = l.slice(0, para).reduce((s, i) => s + i.h, 0) - ys[de]; }
      itens = l; somar(); vazio.hidden = !some; palco.hidden = some; if (some) vazio.replaceChildren(falta ? ui.esqueleto(6) : semResultado());
      if (desvio) rol.scrollTop += desvio; if (mexe) deslizar();
      let vai = antes && !(ps.length && !prender) ? indice(antes) : -1; if (vai < 0 && !ps.length && primeira) vai = l.findIndex(i => i.tipo === 'modelo' && i.f.p.id === atual.provId && i.f.m.id === atual.modelo); if (vai < 0) vai = l.findIndex(i => i.tipo === 'modelo');
      ativar(vai, { rolar: !prender && (primeira || !!ps.length) }); if (!falta) primeira = false;
      desenharChips(); desenharLados(); desenharCab(); pintar(); if (ps.length && !falta) dizer();
    }
    const indice = chave => itens.findIndex(i => i.chave === chave);
    function somar() { ys = [0]; itens.forEach((i, k) => ys.push(ys[k] + i.h)); palco.style.height = ys[itens.length] + 'px'; }
    /* as linhas que continuam na tela vão até o lugar novo; só liga a transição durante a mudança, para não atrapalhar a rolagem */
    function deslizar() { if (CA.amb.calmo) return; raiz.classList.add('cms--mexe'); clearTimeout(tMexe); tMexe = setTimeout(() => raiz.classList.remove('cms--mexe'), 340); }
    const dizer = U.adiar(() => { if (vivo) { const n = itens.filter(i => i.tipo === 'modelo').length; ui.anunciar(n ? plural(n, T('modelo encontrado'), T('modelos encontrados')) : T('Nenhum modelo encontrado')); } }, 500);
    function semResultado() {
      const b = busca.trim();
      if (filtros.size) return ui.vazio({ titulo: T('Nenhum modelo com esses filtros'), acao: { texto: T('Limpar filtros'), tipo: 'padrao', fazer: () => { filtros.clear(); montar(); } } });
      if (!b) return ui.vazio({ titulo: lado === 'fav' ? T('Nenhum favorito ainda') : T('Nada por aqui') });
      return ui.vazio({ titulo: T('Nenhum modelo com esse nome'), texto: T('Se ele existe no provedor, dá para adicionar mesmo assim.'), acao: { texto: T('Adicionar pelo nome'), tipo: 'padrao', fazer: () => sairPara(() => pedirModelo(b)) } });
    }

    /* ---------- lista: só existe no DOM o que está perto da vista ---------- */
    function pintar() {
      const y0 = rol.scrollTop, alto = rol.clientHeight || 480, de = Math.max(0, primeiroEm(y0 - 240)), ate = y0 + alto + 240, quero = new Map(); let antes = null, medirDet = null;
      for (let i = de; i < itens.length && ys[i] < ate; i++) quero.set(itens[i].chave, i);
      for (const [k, x] of desenhadas) if (!quero.has(k)) { x.n.remove(); desenhadas.delete(k); }
      for (const [k, i] of quero) {
        const it = itens[i], cheiro = cheiroDe(it); let x = desenhadas.get(k);
        if (!x || x.cheiro !== cheiro) { const n = desenharItem(it); if (x) x.n.replaceWith(n); x = { n, cheiro }; desenhadas.set(k, x); if (it.tipo === 'detalhe') medirDet = [it, n]; }
        x.n.style.transform = `translateY(${ys[i]}px)`; x.n.style.height = it.h + 'px'; if (it.tipo === 'modelo') x.n.classList.toggle('ativo', i === ativo);
        const lugar = antes ? antes.nextSibling : palco.firstChild; if (lugar !== x.n) palco.insertBefore(x.n, lugar); antes = x.n;
      }
      if (medirDet) { const h = (medirDet[1].firstElementChild?.offsetHeight || -10) + 10; if (h && Math.abs(h - medirDet[0].h) > 2) { medirDet[0].h = aberto.h = h; somar(); pintar(); } }
    }
    const cheiroDe = it => it.tipo === 'modelo' ? [it.comProv, L.alto, L.tabela, ehFavorito(it.f.p.id, it.f.m.id), aberto?.chave === it.chave, it.f.m.preco?.entrada, it.f.m.ctx].join() : it.tipo === 'titulo' ? it.conta + '' : it.tipo === 'detalhe' ? String(ehFavorito(it.f.p.id, it.f.m.id)) + L.tabela : it.vazia + '';
    function primeiroEm(y) { let a = 0, b = itens.length; while (a < b) { const m = (a + b) >> 1; ys[m + 1] <= y ? (a = m + 1) : (b = m); } return a; }
    const idDe = k => { if (!ids.has(k)) ids.set(k, idRol + '-' + ids.size); return ids.get(k); };
    function desenharItem(it) {
      if (it.tipo === 'titulo') return el('div.cms-titulo', { role: 'presentation' }, el('span', { texto: it.p.nome }), el('span.tab', { texto: U.num(it.conta) }));
      if (it.tipo === 'nota') return el('div.cms-nota', { role: 'presentation' }, CA.icone('alerta', 16), el('span', { texto: it.vazia ? T('Não consegui a lista de modelos.') : T('Não atualizou agora. Esta é a última lista que tenho.') }), ui.botao({ texto: T('Tentar de novo'), tam: 'p', tipo: 'quieto', titulo: it.erro.mensagem, fazer: () => carregar(true) }));
      if (it.tipo === 'detalhe') return el('div.cms-detalhe', { role: 'group', 'aria-label': T('Detalhes de ') + it.f.m.nome }, el('div.cms-det-caixa', detalhes(it)));
      const { m, p } = it.f, pr = preco(m), escolhido = p.id === atual.provId && m.id === atual.modelo, fav = ehFavorito(p.id, m.id), info = aberto?.chave === it.chave, duvida = m.certo === false && p.id !== 'demo', dono = m.id.includes('/') ? m.id.split('/')[0] : '';
      const estrela = ui.botaoIcone(fav ? 'estrela-cheia' : 'estrela', (fav ? T('Tirar dos favoritos: ') : T('Favoritar ')) + m.nome, () => favoritar(it), { dica: false, classe: 'cms-estrela' + (fav ? ' ligada' : '') });
      const ver = ui.botaoIcone('info', T('Detalhes de ') + m.nome, () => { detalhar(it); }, { dica: false, classe: 'cms-ver' + (info ? ' ligada' : '') }); estrela.tabIndex = ver.tabIndex = -1; ver.setAttribute('aria-expanded', String(info));
      const selo = m.imagem && m.tipo === 'imagem' ? ui.selo(T('Cria imagem')) : livre(m) ? ui.selo(T('Grátis'), 'ok') : m.gratis ? ui.selo(T('Cota grátis'), 'ok') : m.novo ? ui.selo(T('Novo')) : null;
      const nome = el('span.cms-nome', el('span.cms-nome-t', { texto: m.nome, title: m.nome.length > 28 ? m.nome : null }), escolhido ? CA.icone('certo', 16, 'cms-certo') : null, selo, it.comProv ? el('span.cms-prov', { texto: p.nome }) : dono && L.tabela ? el('span.cms-prov', { texto: dono }) : null);
      const sabeEl = el('span.cms-sabe', { class: duvida ? 'duvida' : '', title: duvida ? T('O provedor não informa isso. Deduzi pelo nome.') : null }, SABE.map(s => el('span.cms-s', { title: m[s.id] ? s.dica : null }, m[s.id] ? CA.icone(s.icone, 16) : null)));
      const ctx = el('span.cms-n.tab', { texto: m.ctx ? U.curto(m.ctx) : '' }), semConf = temPreco(m) && !livre(m) && !m.conferido, precos = livre(m) ? [el('span.cms-n.cms-dois', { texto: T('sem custo') })] : temPreco(m) ? [el('span.cms-n.tab', { texto: val(m.preco.entrada) }), el('span.cms-n.tab', { texto: val(m.preco.saida) + (semConf ? ' ?' : ''), title: semConf ? origemPreco(m, p) : null })] : [el('span.cms-n.cms-dois', { texto: T('não informado') })];
      const partes = L.tabela ? [nome, sabeEl, ctx, ...precos] : [el('span.cms-duas-l', nome, el('span.cms-dados', sabeEl, m.ctx ? el('span.tab', { texto: U.curto(m.ctx) }) : null, livre(m) ? null : el('span.tab', { texto: temPreco(m) ? 'US$ ' + val(m.preco.entrada) + ' / ' + val(m.preco.saida) + (semConf ? ' ?' : '') : T('Preço não informado') })))];
      return el('div.cms-linha', { role: 'option', id: idDe(it.chave), 'aria-selected': String(escolhido), 'aria-label': [m.nome, p.nome, m.resumo, pr.palavra, pr.valor, m.ctx ? T('Contexto ') + U.curto(m.ctx) : '', sabe(m).join(', ')].filter(Boolean).join('. '), class: escolhido ? 'escolhido' : null, dataset: { modelo: m.id, prov: p.id },
        onclick: e => { if (!e.target.closest('.cms-estrela,.cms-ver')) escolher(it.f); }, onpointermove: e => { if (e.pointerType === 'touch' || itens[ativo]?.chave === it.chave) return; clearTimeout(tPouso); tPouso = setTimeout(() => ativar(indice(it.chave)), 40); } }, estrela, partes, ver);
    }
    function ativar(i, { rolar } = {}) {
      clearTimeout(tPouso); ativo = i; const it = itens[i];
      if (it && rolar) { const alto = rol.clientHeight || 480, topoY = i > 0 && itens[i - 1].tipo === 'titulo' ? ys[i - 1] : ys[i]; if (topoY < rol.scrollTop) rol.scrollTop = topoY; else if (ys[i + 1] > rol.scrollTop + alto) rol.scrollTop = ys[i + 1] - alto + (primeira ? alto / 3 : 0); }
      for (const [k, x] of desenhadas) if (!k.endsWith('|d')) x.n.classList.toggle('ativo', !!it && k === it.chave);
      if (rolar) pintar(); it ? campo.setAttribute('aria-activedescendant', idDe(it.chave)) : campo.removeAttribute('aria-activedescendant');
    }
    function andar(d, de = ativo) { let i = de; do i += d; while (itens[i] && itens[i].tipo !== 'modelo'); if (itens[i]) ativar(i, { rolar: true }); }

    /* ---------- detalhes: abrem embaixo da linha, sem tomar lugar da lista ---------- */
    function detalhar(it) {
      aberto = aberto?.chave === it.chave ? null : { chave: it.chave, h: L.tabela ? 190 : 300 }; som('clique'); montar({ prender: it.chave, mexe: true });
      if (!aberto) return; const n = desenhadas.get(it.chave + '|d')?.n; if (n) CA.mov?.entrar?.(n.firstElementChild, 'suave'); const i = indice(it.chave + '|d'), alto = rol.clientHeight || 480; if (i > 0 && ys[i + 1] > rol.scrollTop + alto) rol.scrollTo?.({ top: Math.min(ys[i - 1], ys[i + 1] - alto), behavior: CA.amb.calmo ? 'auto' : 'smooth' });
    }
    function detalhes(it) {
      const { m, p } = it.f, pr = preco(m), fav = ehFavorito(p.id, m.id), linha = (nome, ...v) => el('div', el('dt', { texto: nome }), el('dd', v)), mil = temPreco(m) && !livre(m) ? P().custo(p.id, m.id, { entrada: 800, saida: 400 }) : null, eAtual = p.id === atual.provId && m.id === atual.modelo;
      const b = ui.botao({ texto: fav ? T('Nos favoritos') : T('Favoritar'), icone: fav ? 'estrela-cheia' : 'estrela', tam: 'p', atributos: { 'aria-pressed': String(fav) }, classe: 'cms-fav' + (fav ? ' ligada' : ''), fazer: () => favoritar(it) });
      return [el('p.cms-det-resumo', { texto: m.resumo }), el('dl.cms-det',
        linha(T('Preço'), el('b', { texto: pr.palavra }), pr.valor ? el('p', { texto: 'US$ ' + val(m.preco.entrada) + T(' para ler e US$ ') + val(m.preco.saida) + T(' para escrever, a cada 1 milhão de tokens.') }) : livre(m) ? null : el('p', { texto: T('Veja no site do provedor antes de usar muito.') }),
          mil ? el('p', { texto: T('Mil perguntas curtas dão uns ') + U.usd(mil * 1000) + '.' }) : null, m.gratis && !livre(m) ? el('p', { texto: T('Tem uma cota sem custo, com limite de uso.') }) : null, m.tabela?.longo ? el('p', { texto: T('Conversa acima de ') + U.curto(m.tabela.longo.acima) + T(' tokens custa mais.') }) : null, m.preco?.emPico ? el('p', { texto: T('Agora é horário de pico, com preço maior.') }) : null,
          m.tabela?.mudanca && new Date(m.tabela.mudanca.em) > new Date() ? el('p', { texto: T`A partir de ${dataConf(m.tabela.mudanca.em)} passa a US$ ${val(m.tabela.mudanca.entrada)} e US$ ${val(m.tabela.mudanca.saida)}.` }) : null, origemPreco(m, p) ? el('p.cmc-miudo', { texto: origemPreco(m, p) }) : null),
        m.ctx ? linha(T('Contexto'), el('p', { texto: U.curto(m.ctx) + T(' tokens, perto de ') + U.num(Math.max(1, Math.round(m.ctx / 800))) + T(' páginas de texto.') }), m.saidaMax ? el('p', { texto: T`Cada resposta pode ter até ${U.curto(m.saidaMax)} tokens.` }) : null) : null,
        linha(T('Sabe fazer'), el('p', { texto: sabe(m).length ? [m.ve && T('vê imagem'), m.pdf && T('lê PDF'), m.pensa && T('pensa antes de responder'), m.busca && T('busca na web'), m.imagem && T('cria imagem')].filter(Boolean).join(', ').replace(/^./, c => c.toUpperCase()) + '.' : T('Só texto.') }), m.certo === false && p.id !== 'demo' ? el('p.cmc-miudo', { texto: T('O provedor não informa isso. Deduzi pelo nome.') }) : null),
        linha(T('Nome técnico'), el('code', { texto: m.id }), el('p.cmc-miudo', { texto: p.nome }))), el('div.cmc-botoes', ui.botao({ texto: eAtual ? T('Em uso') : T('Usar este modelo'), tipo: 'principal', tam: 'p', fazer: () => { escolher(it.f); } }), b,
        !op.aoEscolher && !eAtual && m.tipo === 'chat' && atual.modelo && CA.comparar?.abrir ? ui.botao({ texto: T('Comparar com o atual'), icone: 'comparar', tam: 'p', fazer: () => sairPara(() => CA.comparar.abrir({ modelos: [{ provId: atual.provId, modelo: atual.modelo }, { provId: p.id, modelo: m.id }] })) }) : null,
        extras().some(x => igual(x, p.id, m.id)) ? ui.botao({ texto: T('Tirar da lista'), tam: 'p', tipo: 'quieto', fazer: async () => { aberto = null; tirarModelo(p.id, m.id); await carregar(); } }) : null)];
    }
    function favoritar(it) {
      const { m, p } = it.f, tem = ehFavorito(p.id, m.id), noDetalhe = !!document.activeElement?.closest?.('.cms-detalhe');
      CA.prefs.set('favoritos', tem ? favoritos().filter(x => !igual(x, p.id, m.id)) : [...favoritos(), { provId: p.id, modelo: m.id }]); som(tem ? 'desligar' : 'ligar'); ui.anunciar(tem ? T('Saiu dos favoritos') : T('Nos favoritos'));
      if (lado === 'fav' && !favoritos().length) lado = 'todos'; montar({ prender: it.chave, mexe: true }); const n = desenhadas.get(it.chave)?.n; if (n) CA.mov?.favoritar?.($('.cms-estrela', n), !tem); if (noDetalhe) $('.cms-fav', raiz)?.focus({ preventScroll: true });
    }

    /* ---------- de onde: todos, favoritos, recentes ou um provedor ---------- */
    let cheiroLados = '';
    function desenharLados() {
      const n = fs => fs.filter(passa).length, fav = guardados('fav'), rec = guardados('rec'), tudo = [...por.values()].flat();
      const l = [{ id: 'todos', nome: T('Todos'), n: n(tudo) }, fav.length && { id: 'fav', nome: T('Favoritos'), icone: 'estrela', n: n(fav) }, rec.length > 1 && { id: 'rec', nome: T('Recentes'), icone: 'historico', n: n(rec) }, ...con.map((p, i) => ({ id: p.id, nome: p.nome, n: por.has(p.id) ? n(por.get(p.id)) : null, corte: !i }))].filter(Boolean);
      const cheiro = JSON.stringify([l, lado, busca.trim() !== '']); if (cheiro === cheiroLados) return; cheiroLados = cheiro; const foco = document.activeElement?.dataset?.lado, y = lados.scrollTop, x = lados.scrollLeft;
      lados.replaceChildren(...[...l.map(o => el('button.cms-lado', { type: 'button', class: o.corte ? 'corte' : '', dataset: { lado: o.id }, 'aria-pressed': String(o.id === lado && !busca.trim()), onclick: () => { if (busca) { busca = campo.value = ''; } lado = o.id; aberto = null; rol.scrollTop = 0; som('clique'); montar(); if (!fino && !L.cel) campo.focus({ preventScroll: true }); } }, o.icone ? CA.icone(o.icone, 16) : null, el('span', { texto: o.nome }), o.n != null ? el('span.tab', { texto: U.num(o.n) }) : null)),
        !op.aoEscolher && CA.escolha ? el('button.cms-lado.corte', { type: 'button', dataset: { lado: 'auto' }, onclick: () => sairPara(() => CA.escolha.abrir()) }, CA.icone('varinha', 16), el('span', { texto: T('Automático') }), CA.escolha.ligado() ? el('span.tab', { texto: T('Ligado') }) : null) : null,
        el('button.cms-lado.cms-lado--ligar', { type: 'button', onclick: () => sairPara(() => abrir()) }, CA.icone('mais', 16), el('span', { texto: T('Conectar outra IA') }))].filter(Boolean));
      lados.scrollTop = y; lados.scrollLeft = x; if (foco) $(`[data-lado="${CSS_(foco)}"]`, lados)?.focus({ preventScroll: true });
    }
    const CSS_ = s => String(s).replace(/["\\]/g, '\\$&');

    /* ---------- ordenar e filtrar ---------- */
    function porOrdemDe(id, inverter) {
      const natural = id === 'ctx'; if (inverter && ordem.por === id) { if (ordem.desce === natural) ordem.desce = !natural; else ordem = { por: '', desce: false }; } else ordem = { por: id, desce: natural };
      ordemUsada = { ...ordem }; rol.scrollTop = 0; som('clique'); montar({ mexe: true }); const n = ORDENS.find(o => o.id === ordem.por); ui.anunciar(T('Ordem: ') + n.nome);
    }
    function desenharCab() {
      const alvo = document.activeElement?.dataset?.ordem, c = (id, nome, dica, cls = '') => el('button.cms-c', { type: 'button', class: cls + (ordem.por === id ? ' em' : ''), dataset: { ordem: id }, 'data-dica': dica, 'aria-label': nome + '. ' + (ordem.por === id ? (ordem.desce ? T('Do maior para o menor') : T('Do menor para o maior')) : T('Ordenar')), 'aria-pressed': String(ordem.por === id), onclick: () => porOrdemDe(id, true) }, el('span', { texto: nome }), ordem.por === id ? CA.icone(ordem.desce ? 'seta-baixo' : 'seta-cima', 14) : null);
      cab.replaceChildren(el('span'), c('nome', T('Modelo'), T('Nome, de A a Z')), el('span.cms-sabe', { 'aria-hidden': 'true' }, SABE.map(s => el('span.cms-s', { texto: s.nome, 'data-dica': s.dica }))), c('ctx', T('Contexto'), T('Quanto texto cabe na conversa, em tokens'), 'cms-n'),
        c('entrada', T('Lê, US$'), T('Dólares por 1 milhão de tokens que você manda'), 'cms-n'), c('saida', T('Escreve, US$'), T('Dólares por 1 milhão de tokens que ele responde'), 'cms-n'), el('span')); if (alvo != null) $(`[data-ordem="${alvo}"]`, cab)?.focus({ preventScroll: true });
    }
    const servem = () => { const fs = [...por.values()].flat(); return FILTROS.filter(x => filtros.has(x.id) || (n => n > 0 && n < fs.length)(fs.reduce((s, f) => s + (x.serve(f.m, f.p) ? 1 : 0), 0))); };
    const ligarFiltro = id => { filtros.has(id) ? filtros.delete(id) : filtros.add(id); som('clique'); rol.scrollTop = 0; montar({ mexe: true }); };
    let cheiroChips = '';
    function desenharChips() {
      const l = servem(), cheiro = l.map(x => x.id + filtros.has(x.id)).join(); btFiltro.classList.toggle('ligada', filtros.size > 0 || !!ordem.por); if (cheiro === cheiroChips) return; cheiroChips = cheiro;
      const foco = document.activeElement?.dataset?.filtro; chips.hidden = !l.length;
      chips.replaceChildren(...l.map(x => { const c = ui.chip({ texto: x.nome, marcado: filtros.has(x.id), fazer: () => ligarFiltro(x.id) }); c.dataset.filtro = x.id; return c; })); if (foco) $(`[data-filtro="${foco}"]`, chips)?.focus();
    }
    function menuFiltro(b) {
      const l = servem(); ui.menu(b, [{ titulo: T('Ordem') }, ...ORDENS.map(o => ({ nome: o.nome, marcado: ordem.por === o.id, fazer: () => porOrdemDe(o.id) })), ...(l.length ? [{ titulo: T('Só os que') }, ...l.map(x => ({ nome: x.nome, marcado: filtros.has(x.id), fazer: () => ligarFiltro(x.id) }))] : []), ...(filtros.size ? ['-', { nome: T('Limpar filtros'), icone: 'fechar', fazer: () => { filtros.clear(); montar(); } }] : [])], { rotulo: T('Filtrar e ordenar'), titulo: T('Filtrar e ordenar'), alinhar: 'fim' });
    }
    function desenharNiveis() {
      const m = CA.motor?.modelo?.(), conv = CA.conversas?.atual?.(), dica = fino ? null : el('span.cms-teclas', { 'aria-hidden': 'true' }, el('kbd', { texto: 'Enter' }), T('usa'), el('kbd', { texto: 'Alt Enter' }), T('detalhes'));
      if (op.nenhum) { pe.replaceChildren(ui.botao({ texto: op.nenhum.nome, tam: 'p', icone: op.nenhum.marcado ? 'certo' : undefined, tipo: op.nenhum.marcado ? 'padrao' : 'quieto', classe: 'cms-nenhum', fazer: () => sairPara(op.nenhum.fazer) }), dica || ''); return; }
      if (op.aoEscolher || !conv || !m?.info?.niveis?.length) { dica ? pe.replaceChildren(dica) : pe.hidden = true; pe.classList.add('so-dica'); return; }
      const ops = ['auto', ...m.info.niveis], agora = X().nivelPara(m.info, conv.params?.raciocinio), rot = U.uid('ra');
      const bs = ops.map(n => el('button.cms-nivel', { type: 'button', role: 'radio', 'aria-checked': String(n === agora), tabindex: n === agora ? '0' : '-1', texto: P().nomesNivel[n] || n, onclick: e => por1(n, e.currentTarget) }));
      function por1(n, b) { bs.forEach(x => { const s = x === b; x.setAttribute('aria-checked', String(s)); x.tabIndex = s ? 0 : -1; }); conv.params = { ...(conv.params || {}), raciocinio: n }; if (Object.keys(conv.nos || {}).length) CA.conversas.salvar?.(conv); bus.emit('conversa:mudou', conv); som('clique'); }
      const grupo = el('div.cms-niveis', { role: 'radiogroup', 'aria-labelledby': rot, onkeydown: e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const i = (bs.findIndex(b => b.tabIndex === 0) + d + bs.length) % bs.length; bs[i].focus(); por1(ops[i], bs[i]); } }, bs);
      pe.replaceChildren(el('span.cms-pe-nome', { id: rot, texto: T('Raciocínio') }), grupo, dica || '');
    }

    /* ---------- escolher e fechar ---------- */
    function escolher({ m, p }) {
      if (op.aoEscolher) { fechar(); op.aoEscolher(p.id, m.id, m); return; }
      trocarModelo(p.id, m.id); som('clique'); ui.anunciar(T('Modelo: ') + m.nome); const parada = pendenteVivo(); depois = () => {
        if (parada) { pendente = null; CA.motor.refazer(parada.no.id, { provId: p.id, modelo: m.id }); }
        if (!CA.amb.toque) CA.compositor?.focar?.();
        const partes = CA.compositor?.partes?.() || []; if (m.certo && !m.ve && partes.some(x => x.tipo === 'imagem')) ui.aviso(m.nome + T(' não vê imagens. A imagem que você anexou não vai junto.'), { tipo: 'info', acao: { texto: T('Trocar modelo'), fazer: () => abrirModelos(null, { filtro: 've' }) } });
      }; fechar();
    }
    let depois = null; const sairPara = fn => { depois = fn; fechar(); }, fechar = () => api.fechar(true);
    const aoFechar = () => { vivo = false; seletor = null; seletorFechou = Date.now(); clearTimeout(tPouso); clearTimeout(tMexe); cancelAnimationFrame(quadro); logo.cancelar(); dizer.cancelar(); removeEventListener('resize', noTamanho); soltar.forEach(f => f()); const f = depois; depois = null; if (f) setTimeout(f, 0); };
    const noTamanho = U.adiar(() => { if (!vivo) return; const a = JSON.stringify(L); medir(); if (JSON.stringify(L) !== a) montar({ prender: itens[ativo]?.chave }); else pintar(); }, 60); addEventListener('resize', noTamanho);
    campo.addEventListener('input', () => { busca = campo.value; if (busca.trim()) lado = 'todos'; aberto = null; rol.scrollTop = 0; montar(); });
    rol.addEventListener('scroll', () => { if (!quadro) quadro = requestAnimationFrame(() => { quadro = 0; if (vivo) pintar(); }); }, { passive: true });
    raiz.addEventListener('keydown', e => {
      if (e.isComposing || (e.target !== campo && e.target !== rol)) return; const k = e.key;
      if (k === 'ArrowDown') andar(1); else if (k === 'ArrowUp') andar(-1); else if (k === 'PageDown') { for (let i = 0; i < 8; i++) andar(1); } else if (k === 'PageUp') { for (let i = 0; i < 8; i++) andar(-1); }
      else if (k === 'Home' && !campo.value) andar(1, -1); else if (k === 'End' && !campo.value) andar(-1, itens.length); else if (k === 'Enter') { const it = itens[ativo]; if (it?.f) e.altKey ? detalhar(it) : escolher(it.f); else if (busca.trim()) sairPara(() => pedirModelo(busca.trim())); } else return;
      e.preventDefault(); e.stopPropagation();
    });
    const soltar = [bus.on('modelos', ({ provId }) => { if (por.has(provId) && !atualizar.rodando) carregar(); })];
    medir(); desenharNiveis(); desenharCab(); vazio.hidden = false; vazio.append(ui.esqueleto(6));
    const api = ui.dialogo({ rotulo: op.titulo || T('Escolher modelo'), titulo: undefined, corpo: raiz, largura: 1080, classe: 'cms-janela', fechavel: true, foco: fino ? false : campo, aoFechar, ancora: ancora?.nodeType ? ancora : ancora?.currentTarget || null });
    if (!api) return null; seletor = { fechar, el: api.el, escolher }; carregar(); return seletor;
  }

  /* Campo de formulário que abre a mesma janela. valor: {provId, modelo} ou null; vazio é o nome do "nenhum em especial". */
  function campoModelo({ rotulo = T('Modelo'), valor = null, vazio = T('O que estiver em uso'), serve = m => m.tipo === 'chat', aoMudar, dica, semVazio } = {}) {
    const id = U.uid('cm'), nome = el('span.selecao-nome', { id: id + 'v' }), rot = el('label.rotulo', { id: id + 'r', for: id, texto: rotulo }); let v = valor;
    const pintar = () => { const p = v && P().get(v.provId); nome.textContent = v ? P().modeloInfo(v.provId, v.modelo).nome + (p ? ', ' + p.nome : '') : vazio; };
    const por1 = x => { v = x; pintar(); aoMudar?.(v); };
    const b = el('button.selecao', { type: 'button', id, 'aria-haspopup': 'dialog', 'aria-labelledby': `${id}r ${id}v`, onclick: () => abrirModelos(b, { titulo: rotulo, marcado: v || {}, serve, aoEscolher: (provId, modelo) => por1({ provId, modelo }), nenhum: semVazio ? undefined : { nome: vazio, marcado: !v, fazer: () => por1(null) } }) }, nome, CA.icone('seta-baixo', 16)); pintar();
    const n = el('div.campo', rot, b, dica ? el('p.campo-dica', { texto: dica }) : null); n.entrada = b; Object.defineProperty(n, 'valor', { get: () => v, set: x => { v = x; pintar(); } }); return n;
  }

  /* ================= mensagem que espera ================= */
  const esperaChave = no => !!no && no.estado === 'erro' && !!no.extra?.esperaChave;
  function pendenteVivo() {
    if (pendente && esperaChave(pendente.no) && CA.conversas?.get?.(pendente.conv.id)) return pendente;
    const conv = CA.conversas?.atual?.(), no = conv?.nos?.[conv.folha]; return esperaChave(no) ? { conv, no } : null;   // página recarregada com a mensagem ainda esperando
  }
  bus.on('motor:sem-chave', ({ conv, no } = {}) => {
    if (!conv || !no) return; pendente = { conv, no };
    /* a pessoa vê a própria mensagem subir antes de a janela abrir */
    setTimeout(() => {
      if (!pendenteVivo() || CA.conversas.atual()?.id !== conv.id || $('dialog[open]') || ($('#voz') && !$('#voz').hidden)) return;
      const outros = P().conectados().length > 0, id = outros ? conv.provId || no.provId : null, q = id && quem(id); if (q?.personalizado || q?.semChave) return;   // o cartão de erro na conversa já dá a saída
      conectar({ provId: q ? q.id : undefined, esperando: true, outro: outros });
    }, CA.amb.calmo ? 60 : 420);
  });
  bus.on('conectar', () => abrir());

  /* ================= encaixes ================= */
  CA.ajustes.registrar({ id: 'chaves', nome: T('Chaves'), icone: 'chave', ordem: 10, descricao: T('Cada chave fica neste navegador e vai direto ao provedor dela.'), montar: montarChaves });
  CA.comandos.registrar({ id: 'conectar', nome: T('Conectar uma IA'), icone: 'tomada', grupo: T('Modelos'), ordem: 30, termos: 'chave api provedor comecar', fazer: () => abrir() });
  CA.comandos.registrar({ id: 'trocar-modelo', nome: T('Trocar modelo'), icone: 'chip', grupo: T('Modelos'), ordem: 31, atalho: 'mod+shift+m', termos: 'ia escolher mudar provedor', fazer: () => { if (Date.now() - seletorFechou > 80) { CA.casca?.fecharGaveta?.(); abrirModelos(); } } });
  CA.comandos.registrar({ id: 'chaves', nome: T('Ver minhas chaves'), icone: 'chave', grupo: T('Modelos'), ordem: 32, termos: 'api provedor remover trocar', fazer: () => verChaves() });

  CA.aoIniciar(function comecar() {
    extras().forEach(x => porExtra(x.provId, x.modelo));
    /* js/funcoes/comandos.js cuida dos atalhos quando existe; aqui fica a reserva */
    document.addEventListener('keydown', e => { if (e.defaultPrevented || e.isComposing || CA.paleta?.atalhos || !e.shiftKey || !(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'm') return; if ($('dialog[open]') && !seletor) return; e.preventDefault(); abrirModelos(); });
  }, 25);

  CA.comecar = { abrir, abrirChave, abrirModelos, campoModelo, abrirServidor, verChaves, demonstracao, adicionarModelo, tirarModelo, marca, preco, melhorModelo };
})(window.CA);
