// Memória e personalização, com a página inteira e a demonstração no lugar do provedor. Rode: node teste/memoria.test.mjs
import assert from 'assert'; import fs from 'fs'; import { abrir as abrirTudo } from './ambiente.mjs';
/* a página sem as outras funções; --tudo carrega todas */
const TUDO = process.argv.includes('--tudo'), FILTRO = process.argv.slice(2).find(a => a !== '--tudo');
const so = TUDO ? undefined : [...fs.readFileSync(new URL('../', import.meta.url).pathname + 'index.html', 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]).filter(s => !/^js\/(funcoes|estudios)\//.test(s) || s.endsWith('/memoria.js'));
const abrir = op => abrirTudo({ so, ...op });
const testes = [], teste = (nome, fn) => testes.push([nome, fn]);
/* provedor de mentira: guarda cada pedido e devolve o que o teste mandar */
async function pagina(op = {}) {
  const x = await abrir(op), { CA } = x; x.pedidos = []; x.tarefas = {};
  CA.provedores.familia('falsa', { modelos: async () => [], conversar: async p => { x.pedidos.push(p); const t = p.params.tarefa; const s = t ? x.tarefas[t] ?? 'Título' : 'Certo.'; p.aoEvento({ tipo: 'texto', delta: s }); return { texto: s, uso: { entrada: 5, saida: 2 }, fim: 'ok' }; } });
  const m = (id, mais) => ({ id, nome: id, tipo: 'chat', ctx: 100000, saidaMax: 8000, niveis: [], preco: { entrada: 1, saida: 1 }, ...mais });
  CA.provedores.registrar({ id: 'falso', nome: 'Falso', familia: 'falsa', base: 'https://falso.local', linkChave: '', prefixos: [], cors: 'ok', recursos: {}, modelosReserva: [m('comum', { recomendado: true, busca: true, temperatura: true }), m('pensa', { pensa: true, niveis: ['low', 'medium', 'high'], temperatura: false }), m('pequeno', { ctx: 4000 })] });
  CA.chaves.set('falso', 'chave-falsa-0001'); CA.motor.definirModelo('falso', 'comum'); CA.prefs.set('tituloAutomatico', false);
  x.M = CA.memoria; x.conv = () => CA.conversas.atual();
  x.mandar = async t => { const r = await CA.motor.enviar({ texto: t }); if (r) await r.fim; return r; };
  x.sistema = () => x.pedidos.filter(p => !p.params.tarefa).at(-1)?.sistema || '';
  x.$ = s => x.d.querySelector(s); x.$$ = s => [...x.d.querySelectorAll(s)]; x.digitar = (i, v) => { i.value = v; i.dispatchEvent(new x.w.Event('input', { bubbles: true })); };
  x.botao = (t, base = x.d) => [...base.querySelectorAll('button')].find(b => (b.textContent.trim() || b.getAttribute('aria-label')) === t);
  return x;
}

teste('recusa segredo e diz por quê, sem barrar frase comum', async () => {
  const { M, CA } = await pagina();
  const ruim = { chave: ['minha chave é sk-proj-abcDEF1234567890xyz', 'AIza' + 'SyA1234567890abcdefghijklmnopqrstu', 'chave-falsa-0001 é a do teste', 'aB3dE5fG7hI9jK1lM3nO5pQ7rS9tU1'], senha: ['minha senha é gato', 'Senha do wifi: casa2024', 'a senha do wifi casa2024', 'o pin do cofre é 4821', 'código de verificação 839201'],
    cartao: ['cartão 4111 1111 1111 1111', '5555555555554444'], documento: ['meu CPF é 529.982.247-25', '52998224725', 'CNPJ 11.222.333/0001-81', 'RG 1234567890', 'passaporte AB123456'], banco: ['agência 1234 conta 56789-0', 'conta corrente 123456'] };
  for (const [tipo, l] of Object.entries(ruim)) for (const t of l) { const s = M.sensivel(t); assert.equal(s?.tipo, tipo, t); assert.match(s.motivo, /^Não guardei: /); assert.equal(M.guardar(t).ok, false, t); }
  for (const t of ['Moro em Salvador, BA', 'Meu telefone é (11) 90000-0000', 'Ligue no +55 11 90000-0000', 'Sempre esqueço senhas', 'Uso login e senha no painel', 'Peça senha com 8 letras no cadastro', 'Meu site é https://exemplo.com.br/pagina?id=ABCdef123456789012345678', 'Uso o claude-sonnet-4-5-20250929', 'Nasci em 12/03/1999', 'Tenho 2 gatos e 1 cachorro', 'Moro perto da agência 24 horas', 'Minha chave de casa vive perdida', 'O orçamento é de R$ 1.234.567,00']) assert.equal(M.sensivel(t), null, t);
  assert.equal(M.lista().length, 0); assert.ok(!JSON.stringify(CA.prefs.todas()).includes('4111'));
});

teste('entende "lembre que" e não confunde com conversa', async () => {
  const { M } = await pagina(); const c = M.comando;
  assert.equal(c('lembre que moro em Recife'), 'moro em Recife'); assert.equal(c('Lembre-se de que prefiro azul.'), 'prefiro azul.'); assert.equal(c('por favor, lembra que eu uso Windows'), 'eu uso Windows');
  assert.equal(c('não esqueça que sou vegetariano'), 'sou vegetariano'); assert.equal(c('guarde na memória: tenho dois filhos'), 'tenho dois filhos'); assert.equal(c('memorize que atendo até as 18h'), 'atendo até as 18h');
  assert.equal(c('Lembre que sou da Bahia. Moro em Salvador. Agora crie um site'), 'sou da Bahia. Moro em Salvador.');
  for (const t of ['lembra que ontem você falou disso?', 'lembre-me de comprar pão', 'Você lembra que dia é hoje', 'guarde o arquivo que mandei', 'crie um site. Lembre que é azul', 'lembra que eu te falei do site', 'anote que o cliente pagou', 'lembre quebra de linha']) assert.equal(c(t), '', t);
});

teste('gancho: a lembrança chega ao provedor, fica anotada na resposta e abre pela linha', async () => {
  const x = await pagina(), { M, CA } = x; const a = M.guardar('Moro em Salvador').item; M.guardar('Gosto de café.');
  assert.equal(M.lista()[1].texto, 'Gosto de café'); await x.mandar('Oi, tudo bem?');
  assert.match(x.sistema(), /- Moro em Salvador\n- Gosto de café/);
  const no = x.conv().nos[x.conv().folha]; assert.equal(M.usadas(no).length, 2); await x.espera(() => x.$('.msg--ia .mem-nota'));
  assert.match(x.$('.msg--ia .mem-nota').textContent, /Com 2 lembranças/);
  x.$('.msg--ia .mem-nota').click(); assert.equal(x.$$('.mem-curta li').length, 2);
  M.tirar(a.id); await x.espera(() => /Com 1 lembrança$/.test(x.$('.msg--ia .mem-nota').textContent));
  CA.prefs.set('memoriaMostrar', false); CA.bus.emit('memorias'); await x.espera(() => !x.$('.msg--ia .mem-nota')); assert.deepEqual(x.erros, []);
});

teste('memória fora: global, por conversa, temporária e lembrança desligada', async () => {
  const x = await pagina(), { M, CA } = x; const m = M.guardar('Tenho uma padaria').item; const tem = () => /padaria/.test(M.instrucao(x.conv()));
  assert.ok(tem()); M.ligarNaConversa(x.conv(), false); assert.ok(!tem()); assert.equal(CA.compositor.chips.get('sem-memoria').ativo(), true); assert.ok(x.$('.cmp-chip[data-id=sem-memoria]'));
  M.ligarNaConversa(x.conv(), true); assert.ok(tem()); M.ligar(m.id, false); assert.ok(!tem()); M.ligar(m.id, true);
  CA.prefs.set('memoriaLigada', false); assert.ok(!tem()); CA.prefs.set('memoriaLigada', true); assert.ok(tem());
  CA.conversas.nova({ temporaria: true }); assert.ok(!tem()); await x.mandar('oi'); assert.ok(!/padaria/.test(x.sistema())); assert.equal(x.conv().nos[x.conv().folha].extra.memorias, undefined);
  await x.mandar('lembre que gosto de pão'); assert.equal(M.lista().length, 1); assert.match(x.sistema(), /não guardou/); x.botao('Guardar mesmo assim').click(); assert.equal(M.lista().length, 2); assert.equal(M.lista()[1].origem.conv, null);
});

teste('orçamento: corta no teto, o assunto e as fixadas vêm primeiro', async () => {
  const x = await pagina(), { M, CA } = x; const nomes = 'mercado igreja oficina escola barbearia clínica floricultura academia livraria pizzaria'.split(' ');
  for (let i = 0; i < 90; i++) M.guardar(`Cliente ${i} tem ${nomes[i % 10]} no bairro ${i * 7} e paga a cada ${i + 3} dias úteis combinados`); assert.equal(M.lista().length, 90);
  const pino = M.lista()[3]; M.fixar(pino.id); const c = x.conv(); CA.conversas.adicionar(c, null, { papel: 'user', partes: [{ tipo: 'texto', texto: 'Quais clientes têm pizzarias?' }] });
  let e = M.escolher(c); assert.equal(e.todas, false); assert.ok(e.itens.length > 3 && e.itens.length <= 40); assert.ok(e.tokens <= 700); assert.equal(e.itens[0].id, pino.id); assert.match(e.itens[1].texto, /pizzaria/); assert.match(e.itens[8].texto, /pizzaria/);
  assert.match(M.instrucao(c), /só a parte mais ligada/); c.provId = 'falso'; c.modelo = 'pequeno'; e = M.escolher(c); assert.ok(e.tokens <= 160, 'modelo pequeno recebe menos: ' + e.tokens);
});

teste('"lembre que" pelo campo guarda, avisa o modelo e desfaz', async () => {
  const x = await pagina(), { M } = x; await x.mandar('lembre que meu filho se chama Theo'); assert.equal(M.lista()[0].texto, 'Meu filho se chama Theo'); assert.match(x.sistema(), /acabou de guardar/);
  await x.espera(() => x.$('.msg--eu .mem-desfazer')); await x.mandar('e agora?'); assert.ok(!/acabou de guardar/.test(x.sistema()));
  x.$('.msg--eu .mem-desfazer').click(); assert.equal(M.lista().length, 0); await x.espera(() => !x.$('.msg--eu .mem-linha'));
  await x.mandar('lembre que meu cachorro é o Rex'); await x.mandar('lembre que meu cachorro é o Rex'); assert.equal(M.lista().length, 1, 'não repete');
});

teste('segredo em "lembre que" segura o envio, e a pessoa pode mandar mesmo assim', async () => {
  const x = await pagina(), { M, CA } = x; const t = 'lembre que minha senha é gato123'; CA.compositor.definirTexto(t); assert.equal(await CA.compositor.enviar(), false);
  assert.equal(x.pedidos.length, 0); assert.equal(CA.compositor.texto(), t); assert.match(x.$('#avisos').textContent, /Não enviei nem guardei.*senha/); assert.equal(M.lista().length, 0);
  x.botao('Enviar mesmo assim').click(); await x.espera(() => x.pedidos.length); assert.match(x.sistema(), /não guardou/); assert.equal(M.lista().length, 0);
});

teste('Lembrar disto: mensagem, trecho marcado e texto longo', async () => {
  const x = await pagina(), { M, CA } = x; await x.mandar('Trabalho com sites para mercados'); const c = x.conv(), acao = CA.acoesMensagem.get('lembrar'), u = c.nos[c.raizes[0]], ia = c.nos[c.folha];
  await acao.fazer(u, c); assert.equal(M.lista()[0].texto, 'Trabalho com sites para mercados'); assert.equal(M.lista()[0].origem.no, u.id); x.botao('Desfazer', x.$('#avisos')).click(); assert.equal(M.lista().length, 0);
  const alvo = CA.mensagens.elementoDe(u.id).querySelector('.bolha-texto').firstChild, r = x.d.createRange(); r.setStart(alvo, 0); r.setEnd(alvo, 18); const s = x.w.getSelection(); s.removeAllRanges(); s.addRange(r);
  x.d.body.dispatchEvent(new x.w.MouseEvent('pointerdown', { bubbles: true })); assert.equal(acao.nome(u), 'Lembrar do trecho marcado'); s.removeAllRanges(); await acao.fazer(u, c); assert.equal(M.lista()[0].texto, 'Trabalho com sites');
  ia.partes[0].texto = 'Uma frase inicial que tem tamanho razoável para caber. ' + 'palavra '.repeat(80); const p = acao.fazer(ia, c); const campo = x.$('dialog textarea'); assert.match(campo.value, /caber\.$/); x.digitar(campo, 'Prefere tabelas'); x.botao('Guardar', x.$('dialog')).click(); await p; assert.equal(M.lista()[1].texto, 'Prefere tabelas');
});

teste('sugestões: desligadas de fábrica, filtram segredo, desfazer não volta a sugerir', async () => {
  const x = await pagina(), { M, CA } = x; x.tarefas.memoria = '```json\n["Mora em Recife", "CPF 529.982.247-25"]\n```'; const pediu = () => x.pedidos.filter(p => p.params.tarefa === 'memoria').length;
  await x.mandar('Eu moro em Recife e quero um site'); await x.espera(60); assert.equal(pediu(), 0);
  CA.prefs.set('memoriaSugerir', true); await x.mandar('Quanto é dois mais dois?'); await x.espera(60); assert.equal(pediu(), 0, 'sem falar de si não gasta');
  await x.mandar('Eu moro em Recife e quero um site'); await x.espera(() => M.lista().length); assert.equal(pediu(), 1); assert.deepEqual([...M.lista()].map(m => m.texto), ['Mora em Recife']);
  await x.espera(() => x.$('.msg--ia .mem-desfazer')); x.$('.msg--ia .mem-desfazer').click(); assert.equal(M.lista().length, 0);
  await x.mandar('Eu moro em Recife, lembra?'); await x.espera(() => pediu() === 2); await x.espera(60); assert.equal(M.lista().length, 0, 'recusada não volta');
  CA.conversas.nova({ temporaria: true }); await x.mandar('Eu moro em Recife mesmo'); await x.espera(60); assert.equal(pediu(), 2);
});

teste('a demonstração também sugere', async () => {
  const x = await abrir(), { CA } = x; CA.demo.ritmo = Infinity; CA.provedores.ligar?.('demo'); CA.motor.definirModelo('demo', CA.provedores.get('demo').modelosReserva[0].id); CA.prefs.set('memoriaSugerir', true);
  const r = await CA.motor.enviar({ texto: 'Eu trabalho com sites para padarias' }); await r.fim; await x.espera(() => CA.memoria.lista().length); assert.match(CA.memoria.lista()[0].texto, /Trabalha com sites/);
});

teste('perfil vira instrução legível e a amostra muda com cada escolha', async () => {
  const x = await pagina(), { M, CA } = x; assert.equal(M.instrucao(x.conv()), '', 'sem nada preenchido, nada vai'); const base = JSON.stringify(M.perfil.exemplo());
  for (const [k, l] of Object.entries({ tamanho: ['curta', 'longa'], tom: ['direto', 'amigavel', 'formal'], nivel: ['leigo', 'tecnico'], formato: ['texto'], brasil: [true], codigo: [true] })) for (const v of l) {
    const p = { ...M.perfil.ler(), [k]: v }; assert.notEqual(JSON.stringify(M.perfil.exemplo(p)), base, k + ' ' + v); assert.ok(M.perfil.instrucao(p).length > 20, k); }
  for (const tamanho of ['curta', 'normal', 'longa']) for (const nivel of ['leigo', 'normal', 'tecnico']) assert.notEqual(JSON.stringify(M.perfil.exemplo({ ...M.perfil.ler(), tamanho, nivel, formato: 'listas' })), JSON.stringify(M.perfil.exemplo({ ...M.perfil.ler(), tamanho, nivel, formato: 'texto' })), tamanho + nivel);
  M.perfil.gravar({ faz: 'Faço sites', tamanho: 'curta', codigo: true }); const i = M.instrucao(x.conv()); assert.match(i, /O que faz: Faço sites/); assert.match(i, /Respostas curtas/); assert.match(i, /não programa/);
  CA.conversas.nova({ temporaria: true }); const t = M.instrucao(x.conv()); assert.ok(!/Faço sites/.test(t)); assert.match(t, /Respostas curtas/); M.perfil.gravar({ ligado: false }); assert.equal(M.instrucao(x.conv()), '');
});

teste('tela Personalização grava, recusa segredo e solta o que estava pendente', async () => {
  const x = await pagina(), { M, CA } = x; CA.casca.abrirAjustes('personalizacao'); const caixa = x.$('.aj-conteudo'); const area = l => [...caixa.querySelectorAll('.campo')].find(c => c.querySelector('.campo-rotulo')?.textContent === l).entrada;
  const antes = x.$('.mem-exemplo-resposta').textContent; [...caixa.querySelectorAll('.escolha-op')].find(o => o.textContent === 'Curta').querySelector('input').click(); assert.equal(M.perfil.ler().tamanho, 'curta'); assert.notEqual(x.$('.mem-exemplo-resposta').textContent, antes); assert.match(x.$('.mem-regra').textContent, /Respostas curtas/);
  x.digitar(area('O que a IA deve saber sobre você'), 'minha senha é abacaxi9'); await x.espera(400); assert.equal(M.perfil.ler().saber, ''); assert.match(caixa.textContent, /Não guardei/);
  x.digitar(area('O que você faz'), 'Faço sites'); CA.casca.fecharAjustes(); await x.espera(() => M.perfil.ler().faz === 'Faço sites'); assert.deepEqual(x.erros, []);
});

teste('estilos: chip, menu, precedência, criação a partir de texto', async () => {
  const x = await pagina(), { M, CA } = x; const E = M.estilos; assert.equal(CA.compositor.chips.get('estilo').quando(), false); M.perfil.gravar({ tamanho: 'longa', tom: 'direto' });
  const itens = CA.ferramentasCompositor.get('estilo').sub(); itens.find(i => i.nome === 'Curto').fazer(); assert.equal(x.conv().estilo, 'curto'); assert.match(x.$('.cmp-chip[data-id=estilo]').textContent, /Estilo curto/);
  let i = M.instrucao(x.conv()); assert.match(i, /menor tamanho/); assert.ok(!/Respostas completas/.test(i), 'preferência que briga sai'); assert.match(i, /Tom direto/);
  x.$('.cmp-chip[data-id=estilo]').click(); await x.espera(() => x.conv().estilo === 'normal'); assert.ok(!x.$('.cmp-chip[data-id=estilo]'));
  const d = E.descrever('Bah, tu viu o jogo? Foi show! Tá louco, que partida! Depois eu te mando o vídeo, tchê! A gente se fala.'); assert.match(d, /curtas/); assert.match(d, /por tu/); assert.match(d, /informal/); assert.match(d, /exclamação/); assert.match(E.descrever('Prezado senhor, informamos que a solicitação foi recebida e será analisada por nossa equipe técnica dentro do prazo previsto em contrato.'), /senhor.*Tom formal/);
  E.criar(); const dlg = x.$('dialog'); const [nome, amostra, jeito] = dlg.querySelectorAll('input,textarea'); x.digitar(amostra, 'Oi! Te mando o orçamento hoje. Tá quase pronto, só falta a foto da fachada.'); assert.match(jeito.value, /Frases/); x.botao('Criar estilo', dlg).click(); await x.espera(30); assert.match(dlg.textContent, /Dê um nome/);
  x.digitar(nome, 'Recado de zap'); x.botao('Criar estilo', dlg).click(); await x.espera(() => x.conv().estilo !== 'normal'); i = M.instrucao(x.conv()); assert.match(i, /<exemplo>\nOi! Te mando/); assert.ok(!/Tom direto/.test(i));
  const id = x.conv().estilo, volta = E.tirar(id); assert.equal(E.de(x.conv()).id, 'normal'); volta(); assert.equal(E.de(x.conv()).id, id);
  CA.conversas.nova(); assert.equal(E.de(x.conv()).id, 'normal'); CA.prefs.set('estiloPadrao', 'formal'); assert.equal(E.de(x.conv()).id, 'formal'); assert.deepEqual(x.erros, []);
});

teste('tela Memória: guardar, editar, fixar, desligar, buscar, apagar tudo e desfazer', async () => {
  const x = await pagina(), { M, CA } = x; M.abrir(); const c = x.$('.aj-conteudo'); assert.match(c.textContent, /Nada guardado ainda/);
  const novo = c.querySelector('.mem-nova input'); x.digitar(novo, 'cartão 4111 1111 1111 1111'); x.botao('Guardar', c).click(); assert.match(c.textContent, /número de um cartão/); assert.equal(M.lista().length, 0);
  x.digitar(novo, 'moro em Recife'); x.botao('Guardar', c).click(); await x.espera(() => M.lista().length === 1); assert.equal(novo.value, ''); assert.match(c.querySelector('.mem-conta').textContent, /tokens/);
  c.querySelector('.mem-texto').click(); const t = c.querySelector('.mem-item--edita textarea'); x.digitar(t, 'Moro em Salvador'); x.botao('Salvar', c).click(); await x.espera(() => M.lista()[0].texto === 'Moro em Salvador'); await x.espera(() => c.querySelector('.mem-texto'));
  c.querySelector('.mem-pino').click(); assert.equal(M.lista()[0].fixada, true); assert.equal(c.querySelector('.mem-pino').getAttribute('aria-pressed'), 'true');
  x.botao('Opções da lembrança', c).click(); [...x.d.querySelectorAll('.menu-item')].find(b => /^Desligar/.test(b.textContent)).click(); await x.espera(() => c.querySelector('.mem-item.desligada')); assert.ok(!/Salvador/.test(M.instrucao(x.conv())));
  for (const s of 'gosto de azul|uso Windows|tenho um gato|acordo cedo|estudo inglês|jogo futebol'.split('|')) M.guardar(s); const busca = c.querySelector('input[type=search]'); assert.equal(busca.closest('.campo').hidden, false); x.digitar(busca, 'ingles'); assert.equal(c.querySelectorAll('.mem-item').length, 1); x.digitar(busca, '');
  x.botao('Apagar todas', c).click(); await x.espera(() => x.$('dialog[role=alertdialog]')); x.botao('Apagar todas', x.$('dialog[role=alertdialog]')).click(); await x.espera(() => !M.lista().length); await x.espera(() => x.botao('Desfazer')); x.botao('Desfazer').click(); assert.equal(M.lista().length, 7); assert.deepEqual(x.erros, []);
});

teste('ajustes da conversa seguem o que o modelo aceita', async () => {
  const x = await pagina(), { M, CA } = x; const rot = t => [...x.$$('.mem-conv .campo,.mem-conv .interruptor')].find(n => n.textContent.includes(t)); const mexer = (n, v) => { n.entrada.value = v; n.entrada.dispatchEvent(new x.w.Event('input', { bubbles: true })); };
  assert.ok(CA.acoesConversa.get('ajustes-conversa')); CA.comandos.get('conversa-ajustes').fazer(); assert.ok(x.$('.popover .mem-conv')); assert.ok(!rot('Raciocínio')?.querySelector('input[type=range]'));
  mexer(rot('Criatividade'), 7); assert.equal(x.conv().params.temperatura, .7); mexer(rot('Criatividade'), -1); assert.equal(x.conv().params.temperatura, null); mexer(rot('Criatividade'), 3);
  rot('Buscar na web').entrada.click(); assert.equal(x.conv().params.busca, true); assert.ok(x.$('.cmp-chip[data-id=busca]')); rot('Usar a memória').entrada.click(); assert.equal(x.conv().memoria, false);
  const area = x.$('.mem-conv textarea'); area.value = 'Fale como pirata'; area.dispatchEvent(new x.w.Event('change')); assert.equal(x.conv().sistema, 'Fale como pirata'); const n = rot('Tamanho máximo').entrada; n.value = '900'; n.dispatchEvent(new x.w.Event('change')); assert.equal(x.conv().params.maxTokens, 900);
  await x.mandar('oi'); assert.match(x.sistema(), /pirata/); assert.equal(x.pedidos.at(-1).params.temperatura, .3); CA.ui.fecharCamadas(); await x.espera(30);
  M.abrirConversa(); x.botao('Voltar ao padrão').click(); assert.equal(x.conv().sistema, ''); assert.equal(x.conv().memoria, undefined); x.botao('Desfazer').click(); assert.equal(x.conv().sistema, 'Fale como pirata');
  CA.motor.definirModelo('falso', 'pensa'); await x.espera(20); M.abrirConversa(); assert.match(x.$('.mem-conv').textContent, /não deixa mudar/); assert.match(x.$('.mem-conv').textContent, /não pesquisa/); const r = rot('Raciocínio'); assert.equal(r.querySelector('output').textContent, 'Automático'); mexer(r, 3); assert.equal(x.conv().params.raciocinio, 'high'); assert.equal(r.querySelector('output').textContent, 'Alto'); assert.equal(CA.compositor.chips.get('pensar').ativo(), true); assert.deepEqual(x.erros, []);
});

teste('ajustes de cada conversa sobrevivem à gravação e não vazam para outra', async () => {
  const x = await pagina(), { M, CA } = x; await x.mandar('oi'); const a = x.conv(); M.estilos.definir(a, 'facil'); M.ligarNaConversa(a, false); await CA.conversas.salvarJa(a); const g = await CA.db.get('conversas', a.id); assert.equal(g.estilo, 'facil'); assert.equal(g.memoria, false);
  CA.conversas.nova(); assert.equal(x.conv().estilo, undefined); assert.equal(M.ligadaEm(x.conv()), true); const d = CA.conversas.duplicar(a.id); assert.equal(d.estilo, 'facil');
});

teste('comandos e celular', async () => {
  const x = await pagina({ largura: 390, altura: 844, toque: true }), { M, CA } = x; const cmd = id => CA.comandos.get(id);
  assert.equal(cmd('memoria-conversa').nome, 'Não usar a memória nesta conversa'); cmd('memoria-conversa').fazer(); assert.equal(x.conv().memoria, false); assert.equal(cmd('memoria-conversa').nome, 'Usar a memória nesta conversa'); cmd('memoria-conversa').fazer();
  cmd('memoria-guardar').fazer(); const d = x.$('dialog'); x.digitar(d.querySelector('textarea'), 'senha: 123abc'); x.botao('Guardar', d).click(); await x.espera(30); assert.match(d.textContent, /Não guardei/); x.digitar(d.querySelector('textarea'), 'Uso Android'); x.botao('Guardar', d).click(); await x.espera(() => M.lista().length === 1);
  await x.espera(() => !x.$('dialog')); cmd('estilo').fazer(); assert.ok(x.$('dialog.dialogo--menu')); x.botao('CurtoSó o necessário, em poucas linhas').click(); await x.espera(() => x.conv().estilo === 'curto'); await x.espera(() => !x.$('dialog'));
  cmd('conversa-ajustes').fazer(); assert.ok(x.$('dialog .mem-conv')); assert.deepEqual(x.erros, []);
});

let falhas = 0; for (const [nome, fn] of testes) { if (FILTRO && !nome.includes(FILTRO)) continue; try { await fn(); console.log('ok   ', nome); } catch (e) { falhas++; console.log('FALHA', nome, '\n', e.stack.split('\n').slice(0, 14).join('\n')); } }
console.log(falhas ? `${falhas} falha(s)` : `${testes.length} testes passaram`); process.exit(falhas ? 1 : 0);
