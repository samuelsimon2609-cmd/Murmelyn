// Baixar tudo e trazer de volta num navegador vazio: nada do que é da pessoa pode ficar para trás, e nada do que é só do aparelho pode ir.
import assert from 'assert'; import { abrir } from './ambiente.mjs';
const a = await abrir(), A = a.CA, por = (CA, l, o) => CA.db.por(l, o);
A.chaves.set('groq', 'gsk_chave_de_teste_1234567890'); A.chaves.set('mcp:s1', 'token-do-servidor-123'); A.prefs.set('nome', 'Samuel'); A.prefs.set('tema', 'escuro'); A.prefs.set('voz.velocidade', 1.2); A.prefs.set('voz.tom', .9); A.prefs.set('voz.neural', { versao: 1, rapidez: 3 }); A.prefs.set('codlynAceitas', ['abc']);
A.codlyn.novo({ regras: ['npm test'], tarefas: [{ texto: 'Um', estado: 'feita' }] }); const c = A.conversas.atual(); A.conversas.adicionar(c, null, { papel: 'user', partes: [{ tipo: 'texto', texto: 'Mensagem guardada' }] }); A.conversas.renomear(c.id, 'Minha loja'); await A.conversas.descarregar();
await por(A, 'pastas', { id: 'pr1', nome: 'Projeto X', instrucoes: 'seja breve', criada: 1 }); await por(A, 'assistentes', { id: 'as1', nome: 'Chef' }); await por(A, 'prompts', { id: 'pm1', nome: 'P', texto: 'oi' }); await por(A, 'arquivos', { id: 'aq1', dados: 'b2k=', mime: 'text/plain' }); await por(A, 'imagens', { id: 'im1', dados: 'b2k=', mime: 'image/png' }); await por(A, 'uso', { id: 'us1', custo: 1 });
for (const id of ['agenda', 'listas', 'habilidades', 'papel:1']) await por(A, 'kv', { id, lista: [{ id: id + '1' }] }); await por(A, 'kv', { id: 'mcp-servidores', lista: [{ id: 's1', nome: 'Notas', url: 'https://notas.exemplo/mcp' }] });
const copia = await A.dados.criarCopia({ anexos: true, senhaChaves: 'uma senha boa 9' }), texto = await new Promise(ok => { const r = new a.w.FileReader(); r.onload = () => ok(r.result); r.readAsText(copia.blob); });
assert(!texto.includes('gsk_chave') && !texto.includes('token-do-servidor'), 'chave nunca vai aberta'); assert.equal(copia.chaves, 2);
/* a janela já vem com as chaves marcadas */
A.dados.abrirCopia(); await a.espera(() => a.d.querySelector('dialog[open] input[type=password]')); const cx = [...a.d.querySelectorAll('dialog[open] input[type=checkbox]')]; assert(cx.length >= 2 && cx.every(x => x.checked), 'tudo marcado');

const b = await abrir(), B = b.CA, arq = new b.w.File([texto], 'copia.json'); if (!arq.text) arq.text = async () => texto; if (!arq.arrayBuffer) arq.arrayBuffer = async () => new TextEncoder().encode(texto).buffer;
await assert.rejects(B.dados.aplicar(await B.dados.ler(arq), { modo: 'juntar', senha: 'errada errada 1' }));
await B.dados.aplicar(await B.dados.ler(arq), { modo: 'juntar', senha: 'uma senha boa 9' });
for (const [l, id] of [['pastas', 'pr1'], ['assistentes', 'as1'], ['prompts', 'pm1'], ['arquivos', 'aq1'], ['imagens', 'im1'], ['uso', 'us1'], ['kv', 'agenda'], ['kv', 'listas'], ['kv', 'habilidades'], ['kv', 'papel:1'], ['kv', 'mcp-servidores']]) assert(await B.db.get(l, id), 'faltou ' + l + ' ' + id);
assert.equal(B.chaves.get('groq'), 'gsk_chave_de_teste_1234567890'); assert.equal(B.chaves.get('mcp:s1'), 'token-do-servidor-123'); assert.equal(B.prefs.get('nome'), 'Samuel'); assert.equal(B.prefs.get('tema'), 'escuro'); assert.equal(B.prefs.get('voz.velocidade'), 1.2); assert.equal(B.prefs.get('voz.tom'), .9);
assert(!B.prefs.get('voz.neural'), 'a voz baixada é deste aparelho'); assert(!B.prefs.get('codlynAceitas')?.length, 'confiança num projeto não viaja');
const v = (await B.db.get('conversas', c.id)); assert.equal(v.titulo, 'Minha loja'); assert.equal(v.codlyn.tarefas[0].texto, 'Um'); assert.equal(v.codlyn.regras.length, 0); assert.equal(v.codlyn.modo, 'perguntar');
assert.deepEqual([...a.erros, ...b.erros], []); console.log('tudo vai e volta: ok'); process.exit(0);
