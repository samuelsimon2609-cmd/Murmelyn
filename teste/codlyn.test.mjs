// Codlyn: quem pode o quê em cada modo, a ponte de verdade (comandos e arquivos), pontos de volta, comandos com barra e o ajudante.
import assert from 'assert'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawn } from 'child_process'; import { abrir } from './ambiente.mjs';
const { CA, d, espera, erros, w } = await abrir(); let n = 0; const falhas = [];
const prova = async (nome, f) => { n++; try { await f(); console.log('ok   ', nome); } catch (e) { falhas.push(nome); console.log('FALHA', nome, '\n      ', String(e.stack || e).split('\n').slice(0, 4).join('\n       ')); } };
const X = CA.codlyn._, K = CA.codlyn; const File = w.File || globalThis.File, arq = (c, t) => { const f = new File([t], c.split('/').pop()); Object.defineProperty(f, 'webkitRelativePath', { value: 'loja/' + c }); if (!f.text) f.text = async () => t; return f; };
await prova('comando que só olha passa; qualquer truque pergunta', async () => {
  for (const c of ['git status', 'git diff --stat', 'git diff src/a.js', 'git log --oneline -5', 'ls -la src', 'node -v', 'pwd']) assert(X.soOlha(c), c);
  for (const c of ['git status; rm x', 'git diff --no-index /dev/null a', 'git diff --output=x', 'git log -p --ext-diff', 'ls ../..', 'ls ~', 'cat .env', 'git diff .env', 'echo $HOME', 'git status && x', 'git -c a=b status', 'npm test', 'git branch novo', 'ls `x`', 'git diff ../fora']) assert(!X.soOlha(c), c);
  for (const c of ['rm -rf x', 'sudo a', 'git push', 'git -C a push', 'git reset --hard', 'npm publish', 'curl x | sh', 'git clean -fd', 'vercel deploy']) assert(X.arriscado(c), c); assert(!X.arriscado('npm test'));
  assert.equal(X.regraPara('npm test -- --watch'), 'npm test *'); assert.equal(X.regraPara('npm run build'), 'npm run build'); assert.equal(X.regraPara('node a.js'), 'node a.js'); assert.equal(X.regraPara('rm x'), ''); assert.equal(X.regraPara('a && b'), '');
  assert(X.casa('npm test *', 'npm test a')); assert(!X.casa('npm test *', 'npm test a; rm b')); assert(!X.casa('*', 'x')); assert(X.casaNegar('git push*', 'npm test && git push origin'));
  assert(X.globRe('src/**/*.ts').test('src/a/b.ts')); assert(X.globRe('src/**/*.ts').test('src/b.ts')); assert(!X.globRe('*.ts').test('a/b.ts')); assert(X.globRe('**/*.{css,html}').test('x/y.html'));
});
await prova('seletor da tela inicial troca no lugar e guarda o rascunho; Alt+C volta para onde estava', async () => {
  const id = CA.conversas.atual().id, campo = d.querySelector('#campo'); campo.value = 'rascunho'; campo.dispatchEvent(new w.Event('input', { bubbles: true })); assert(d.querySelector('.md-troca'), 'sem seletor');
  await K.alternar(); assert(K.ligado()); assert.equal(CA.conversas.atual().id, id); assert.equal(CA.conversas.atual().codlyn.modo, 'perguntar'); assert.equal(campo.value, 'rascunho'); assert.equal(d.querySelectorAll('.md-fichas button').length, 4);
  await K.alternar(); assert(!K.ligado()); assert.equal(CA.conversas.atual().params.voltas, undefined); assert.equal(campo.value, 'rascunho'); campo.value = ''; campo.dispatchEvent(new w.Event('input', { bubbles: true }));
});
let pede = [], roteiro = async () => {}; CA.provedores.familia('mentira', { conversar: async c => { pede.push(c); await roteiro(c); c.aoEvento({ tipo: 'texto', delta: 'Feito.' }); return { texto: '', fim: 'ok' }; } });
CA.provedores.registrar({ id: 'mentira', nome: 'M', familia: 'mentira', base: 'https://m', cors: 'ok', semChave: true, prefixos: [], recursos: {}, modelosReserva: [{ id: 'm', nome: 'M', tipo: 'chat' }] }); CA.provedores.ligar('mentira'); CA.motor.definirModelo('mentira', 'm'); CA.prefs.set('tituloAutomatico', false);
const uso = async (nome, args) => { let r; roteiro = async c => { r = (await c.usarFerramentas([{ id: 'x' + Math.random(), nome, args }]))[0]; }; const e = await CA.motor.enviar({ texto: 'vai' }); return { fim: e.fim.then(() => r), pedindo: () => espera(() => d.querySelector('.fer[data-estado="pedindo"] .fer-botoes')) }; };
const tocar = t => { const b = [...d.querySelectorAll('.fer[data-estado="pedindo"] .fer-botoes button')].find(x => x.textContent.startsWith(t)); assert(b, 'sem botão ' + t); b.click(); };
await prova('conversa comum não recebe nada do Codlyn, e a do Codlyn recebe as regras do projeto', async () => {
  assert(!K.ligado()); assert(!(await CA.ferramentas.paraConversa(CA.conversas.atual())).some(f => /^codlyn/.test(f.nome)));
  K.novo(); assert(K.ligado()); CA.pastaProjeto.usarCopia([arq('CODLYN.md', 'Use dois espaços.'), arq('a.css', 'a{color:red}\n'), arq('.codlyn/config.json', '{"permitir":["npm test"],"negar":["git push*"]}'), arq('.claude/commands/saudar.md', '---\ndescription: x\n---\nDiga oi para $ARGUMENTS.')]); await X.lerProjeto();
  const l = (await CA.ferramentas.paraConversa(CA.conversas.atual())).map(f => f.nome); assert(l.includes('codlyn__editar_varios') && l.includes('pasta__ler_arquivo')); assert(!l.includes('codlyn__rodar_comando'), 'sem terminal'); assert(!l.some(x => /^(basico|agenda|trabalho)/.test(x)));
  const u = await uso('pasta__ler_arquivo', { caminho: 'a.css' }); assert.match((await u.fim).texto, /color:red/); assert.match(pede.at(-1).sistema, /Use dois espaços/); assert.match(pede.at(-1).sistema, /O terminal está desligado/);
});
await prova('perguntar antes pede; editar direto grava; arquivo delicado sempre pede', async () => {
  let u = await uso('codlyn__editar_varios', { caminho: 'a.css', trocas: [{ antigo: 'red', novo: 'blue' }] }); await u.pedindo(); assert.match(await CA.pastaProjeto.ler('a.css'), /red/); tocar('Permitir'); await u.fim; assert.match(await CA.pastaProjeto.ler('a.css'), /blue/);
  await K.mudarModo('editar'); u = await uso('pasta__trocar_trecho', { caminho: 'a.css', antigo: 'blue', novo: 'green' }); assert(!(await u.fim).erro); assert.match(await CA.pastaProjeto.ler('a.css'), /green/);
  u = await uso('pasta__escrever_arquivo', { caminho: '.codlyn/config.json', conteudo: '{"permitir":["rm *"]}' }); await u.pedindo(); tocar('Não'); assert((await u.fim).erro);
  u = await uso('codlyn__editar_varios', { caminho: 'a.css', trocas: [{ antigo: 'green', novo: 'x' }, { antigo: 'nada', novo: 'y' }] }); assert.match((await u.fim).texto, /Nada foi gravado/); assert.match(await CA.pastaProjeto.ler('a.css'), /green/);
});
await prova('só planejar não deixa mexer, e aprovar o plano troca o modo', async () => {
  await K.mudarModo('plano'); let u = await uso('pasta__escrever_arquivo', { caminho: 'b.txt', conteudo: 'x' }); assert.match((await u.fim).texto, /Só planejar/); await assert.rejects(CA.pastaProjeto.ler('b.txt'));
  u = await uso('codlyn__apresentar_plano', { plano: '## Plano\n\n1. Criar b.txt' }); await u.pedindo(); await espera(() => d.querySelector('.cdl-plano h2')); tocar('Seguir, editando'); await u.fim; assert.equal(K.modo(CA.conversas.atual()), 'editar');
});
await prova('pergunta com opções volta com a resposta', async () => { const u = await uso('codlyn__perguntar', { pergunta: 'Qual cor?', opcoes: ['Verde', 'Azul'] }); await u.pedindo(); tocar('Azul'); assert.match((await u.fim).texto, /Azul/); });
await prova('tarefas aparecem na faixa', async () => { const u = await uso('codlyn__tarefas', { tarefas: [{ texto: 'Um', estado: 'feita' }, { texto: 'Dois', estado: 'fazendo' }] }); await u.fim; await espera(() => /1\/2/.test(d.querySelector('.cdl-faixa')?.textContent || '')); });
await prova('ajudante lê com as próprias ferramentas e não consegue gravar', async () => {
  let k = 0, visto; roteiro = async c => { if (k++ === 0) { visto = (await c.usarFerramentas([{ id: 'aj', nome: 'codlyn__ajudantes', args: { tarefas: [{ tipo: 'explorar', tarefa: 'Ache a cor' }] } }]))[0]; } else { const nomes = c.params.ferramentas.map(f => f.nome); assert(!nomes.some(x => /escrever|trocar|rodar|editar/.test(x))); const r = await c.usarFerramentas([{ id: '1', nome: 'pasta__ler_arquivo', args: { caminho: 'a.css' } }, { id: '2', nome: 'pasta__escrever_arquivo', args: { caminho: 'z', conteudo: 'z' } }]); assert.match(r[0].texto, /green/); assert(r[1].erro); c.aoEvento({ tipo: 'texto', delta: 'A cor é verde. ' }); } };
  const e = await CA.motor.enviar({ texto: 'vai' }); await e.fim; assert.match(visto.texto, /explorar: Ache a cor/); assert(!visto.erro, visto.texto); assert.equal(k, 2); await assert.rejects(CA.pastaProjeto.ler('z'));
});
const AG = CA.codlynAgentes, partesAg = () => Object.values(CA.conversas.atual().nos).flatMap(n => n.partes).filter(p => p.ajudantes), comAgente = (tipo, passos) => { let k = 0, visto; const tinha = partesAg().length; roteiro = async c => { if (k++) return passos(c); visto = (await c.usarFerramentas([{ id: 'aj', nome: 'codlyn__ajudantes', args: { tarefas: [{ tipo, tarefa: 'Faça' }] } }]))[0]; }; return CA.motor.enviar({ texto: 'vai' }).then(e => ({ fim: e.fim.then(() => visto), parte: () => partesAg()[tinha]?.ajudantes[0] || {} })); };
await prova('agente que edita segue o modo: pede no Perguntar, grava no Editar direto, e no plano não mexe', async () => {
  const grava = async c => { const r = await c.usarFerramentas([{ id: '1', nome: 'pasta__escrever_arquivo', args: { caminho: 'novo.txt', conteudo: 'oi' } }]); c.aoEvento({ tipo: 'texto', delta: r[0].erro ? 'Não deu.' : 'Gravei.' }); };
  await K.mudarModo('perguntar'); let a = await comAgente('construir', grava); await espera(() => AG.pedidos().length); assert.equal(a.parte().pede, 'Escrever arquivo'); await assert.rejects(CA.pastaProjeto.ler('novo.txt')); AG.responder(a.parte().k); (await espera(() => [...d.querySelectorAll('dialog[open] button')].find(b => b.textContent === 'Não'))).click(); assert.match((await a.fim).texto, /Não deu/); await assert.rejects(CA.pastaProjeto.ler('novo.txt'));
  await K.mudarModo('plano'); a = await comAgente('construir', grava); assert.match((await a.fim).texto, /Não deu/); await assert.rejects(CA.pastaProjeto.ler('novo.txt'));
  await K.mudarModo('editar'); a = await comAgente('construir', grava); assert.match((await a.fim).texto, /Gravei/); assert.equal(await CA.pastaProjeto.ler('novo.txt'), 'oi'); const y = a.parte(); assert.equal(y.fim, 'ok'); assert.equal(y.passos.length, 1); assert.equal(y.passos[0].k, 'editar'); await CA.pastaProjeto.apagar('novo.txt'); await K.mudarModo('perguntar');
});
await prova('dá para mandar recado e parar um agente só', async () => {
  let solta, leu = ''; const trava = new Promise(ok => { solta = ok; }), le = c => c.usarFerramentas([{ id: String(Math.random()), nome: 'pasta__ler_arquivo', args: { caminho: 'a.css' } }]);
  let a = await comAgente('explorar', async c => { await le(c); await trava; leu = (await le(c))[0].texto; }); await espera(() => a.parte().n === 1); assert(AG.mandarRecado(a.parte().k, 'Olhe o rodapé')); solta(); await a.fim; assert.match(leu, /Olhe o rodapé/);
  a = await comAgente('explorar', () => new Promise(() => {})); await espera(() => a.parte().t0 && a.parte().k); await espera(20); AG.parar(a.parte().k); assert.match((await a.fim).texto, /parou este agente/); assert.equal(a.parte().fim, 'parado');
});
await prova('agentes: mudar, voltar ao original, desligar, criar o seu e ler o do projeto', async () => {
  const salvar = f => { const d0 = AG.editar(f), c = [...d0.el.querySelectorAll('.cag-form>.campo')]; return { c, guardar: async () => { [...d0.el.querySelectorAll('button')].find(b => b.textContent === 'Guardar').click(); await espera(30); } }; };
  let e = salvar(AG.achar('revisar')); e.c[0].valor = 'Revisor bravo'; await e.guardar(); assert.equal(AG.achar('revisar').titulo, 'Revisor bravo'); assert(AG.achar('revisar').mudado); CA.prefs.set('codlynAgentes', []); assert.equal(AG.achar('revisar').titulo, 'Revisor');
  e = salvar(null); e.c[0].valor = 'Meu Ágil'; e.c[2].valor = 'Faça rápido.'; await e.guardar(); assert.equal(AG.achar('meu-agil').de, 'meu'); assert(AG.ligados().some(a => a.id === 'meu-agil')); assert(K.itensArroba('meu').some(x => x.nome === 'Meu Ágil'));
  CA.prefs.set('codlynAgentes', [{ id: 'explorar', titulo: 'Explorador', ligado: false }]); const a = await comAgente('explorar', async () => {}); const r = await a.fim; assert(r.erro); assert.match(r.texto, /desligou/); CA.prefs.set('codlynAgentes', []);
  await CA.pastaProjeto.escrever('.codlyn/agentes/x.md', AG._.comoArquivo({ id: 'textos', titulo: 'Textos', descricao: 'Ler: os textos', poder: 'editar', texto: 'Leia.' })); await CA.pastaProjeto.escrever('.claude/agents/y.md', '---\nname: antigo\ndescription: d\ntools: Read, Bash\n---\nOi'); await X.lerProjeto(); const t = AG.achar('textos'); assert.deepEqual([t.titulo, t.descricao, t.poder, t.de, t.caminho], ['Textos', 'Ler: os textos', 'editar', 'projeto', '.codlyn/agentes/x.md']); assert.equal(AG.achar('antigo').poder, 'testar'); await CA.pastaProjeto.apagar('.codlyn/agentes/x.md'); await CA.pastaProjeto.apagar('.claude/agents/y.md'); await X.lerProjeto();
});
await prova('ao vivo: mostra a frase, as tarefas, os agentes e os passos', async () => {
  await (await comAgente('explorar', async () => {})).fim; K.painel('vivo'); const p = await espera(() => d.querySelector('.cag-vivo .cag-topo') && d.querySelector('.cag-vivo')); assert.match(p.textContent, /Tarefas/); assert.match(p.textContent, /Agentes/); assert.match(p.textContent, /Passos/); assert(p.querySelector('.cag-raia summary')); K.painel('agentes'); await espera(() => d.querySelectorAll('.cag-item').length === 4); CA.casca.palco.fechar();
});
await prova('barra: comando do projeto vira pedido, ação roda sem mandar mensagem, @ acha arquivo', async () => {
  roteiro = async () => {}; const e = await CA.motor.enviar({ texto: '/saudar Ana' }); await e.fim; assert.equal(CA.conversas.textoDe(e.pergunta), 'Diga oi para Ana.');
  const q = CA.conversas.caminho(CA.conversas.atual()).length; assert.equal(await CA.motor.enviar({ texto: '/modo plano' }), false); await espera(() => K.modo(CA.conversas.atual()) === 'plano'); assert.equal(CA.conversas.caminho(CA.conversas.atual()).length, q);
  assert(K.itensBarra('rev').some(x => x.nome === '/revisar')); assert.equal(K.itensArroba('a.c')[0].desc, 'a.css'); await K.mudarModo('perguntar');
});
await prova('voltar os arquivos até uma mensagem', async () => {
  const antes = await CA.pastaProjeto.ler('a.css'); await espera(5); await K.mudarModo('editar'); const u = await uso('codlyn__apagar_arquivo', { caminho: 'a.css' }); await u.fim; await assert.rejects(CA.pastaProjeto.ler('a.css')); const p = CA.conversas.caminho(CA.conversas.atual()).at(-2);
  const f = K.voltarAte(p); (await espera(() => [...d.querySelectorAll('dialog[open] button')].find(b => b.textContent === 'Voltar'))).click(); await f; assert.equal(await CA.pastaProjeto.ler('a.css'), antes); await K.mudarModo('perguntar');
});

/* a ponte, com um processo de verdade */
const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'codlyn-')), fora = fs.mkdtempSync(path.join(os.tmpdir(), 'fora-')); fs.writeFileSync(raiz + '/a.txt', 'um\n'); fs.writeFileSync(fora + '/segredo.txt', 's'); fs.symlinkSync(fora, raiz + '/atalho'); fs.symlinkSync(fora + '/novo.txt', raiz + '/quebrado');
const ponte = spawn(process.execPath, ['ponte/codlyn-ponte.mjs', raiz, '--porta', '0'], { cwd: new URL('../', import.meta.url).pathname }); let dito = ''; ponte.stdout.on('data', x => { dito += x; }); await espera(() => /Código: \S+/.test(dito)); const codigo = /Código: (\S+)/.exec(dito)[1], [porta, senha] = [codigo.slice(0, codigo.indexOf('-')), codigo.slice(codigo.indexOf('-') + 1)];
const cru = (rota, dados, s = senha, h = {}) => fetch(`http://127.0.0.1:${porta}${rota}`, { method: dados ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + s, ...h }, body: dados && JSON.stringify(dados) });
await prova('ponte: sem a senha não faz nada, e nada fora da pasta', async () => {
  assert.equal((await cru('/ola', null, 'errada')).status, 401); assert.equal((await cru('/rodar', { comando: 'touch ruim' }, '')).status, 401); assert(!fs.existsSync(raiz + '/ruim'));
  for (const c of ['../' + path.basename(fora) + '/segredo.txt', fora + '/segredo.txt', 'atalho/segredo.txt']) assert.notEqual((await cru('/ler', { caminho: c })).status, 200, c); for (const c of ['../x.txt', 'atalho/x.txt', 'quebrado', '.']) assert.notEqual((await cru('/gravar', { caminho: c, texto: 'x' })).status, 200, c); assert.deepEqual(fs.readdirSync(fora), ['segredo.txt']);
});
await prova('ponte: abre a pasta, edita o arquivo de verdade e desfaz', async () => {
  w.fetch = globalThis.fetch; CA.pastaProjeto.fechar(); await K.terminal.conectar('Código: ' + codigo); assert(CA.pastaProjeto.aberta()); assert.equal(CA.pastaProjeto.modo(), 'direto'); assert.equal(await CA.pastaProjeto.ler('a.txt'), 'um\n');
  await CA.pastaProjeto.escrever('novo/b.txt', 'é ção'); assert.equal(fs.readFileSync(raiz + '/novo/b.txt', 'utf8'), 'é ção'); await CA.pastaProjeto.desfazer(CA.pastaProjeto.mudancas().at(-1).id); assert(!fs.existsSync(raiz + '/novo/b.txt')); await assert.rejects(CA.pastaProjeto.ler('nao/tem.txt'), /não existe/);
});
await prova('terminal: pede antes, "sempre" vale só para aquele comando, e o proibido não roda', async () => {
  let u = await uso('codlyn__rodar_comando', { comando: 'cat a.txt; exit 4', motivo: 'ver' }); await u.pedindo(); assert(![...d.querySelectorAll('.fer[data-estado="pedindo"] button')].some(b => /^Sempre/.test(b.textContent)), 'comando composto não vira regra'); tocar('Rodar'); let r = await u.fim; assert.match(r.texto, /saída 4\.\s+um/); assert(r.erro);
  u = await uso('codlyn__rodar_comando', { comando: 'cat a.txt', motivo: 'ver' }); await u.pedindo(); tocar('Sempre'); await u.fim; assert.deepEqual([...CA.conversas.atual().codlyn.regras], ['cat a.txt']); u = await uso('codlyn__rodar_comando', { comando: 'cat a.txt', motivo: 'ver' }); assert.match((await u.fim).texto, /saída 0/);
  fs.mkdirSync(raiz + '/.codlyn'); fs.writeFileSync(raiz + '/.codlyn/config.json', '{"permitir":["echo oi"],"negar":["git push*"]}'); await CA.pastaProjeto.listar({ denovo: true }); await X.lerProjeto(); u = await uso('codlyn__rodar_comando', { comando: 'git push', motivo: 'x' }); assert.match((await u.fim).texto, /não deixa/); u = await uso('codlyn__rodar_comando', { comando: 'echo oi', motivo: 'x' }); await u.pedindo(); tocar('Não'); await u.fim;
});
await prova('para quando a IA repete o mesmo passo, e Alt+C leva e traz', async () => {
  await K.alternar('conversa'); let k = 0; roteiro = async c => { for (; k < 30;) { k++; if (!await c.usarFerramentas([{ id: 'r' + k, nome: 'pasta__ler_arquivo', args: { caminho: 'a.txt' } }])) return; } };
  await K.alternar('codlyn'); const e = await CA.motor.enviar({ texto: 'vai' }); await e.fim; assert(k < 8, 'rodou ' + k + ' vezes'); roteiro = async () => {};
  const a = CA.conversas.atual().id; await K.alternar(); assert(!K.ligado()); await K.alternar(); assert.equal(CA.conversas.atual().id, a);
});
await prova('conversa importada não traz permissão', async () => { const c = JSON.parse(JSON.stringify(CA.conversas.atual())); c.codlyn.modo = 'editar'; c.codlyn.regras = ['rm x']; const n2 = CA.conversas.importar(c); assert.equal(n2.codlyn.modo, 'perguntar'); assert.deepEqual([...n2.codlyn.regras], []); });
K.terminal.desligar(); ponte.kill('SIGTERM'); await new Promise(ok => ponte.on('close', ok)); fs.rmSync(raiz, { recursive: true }); fs.rmSync(fora, { recursive: true });
await prova('sem erros no console', async () => assert.deepEqual(erros, []));
console.log(`${n - falhas.length} de ${n}`); process.exit(falhas.length ? 1 : 0);
