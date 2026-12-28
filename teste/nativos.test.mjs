// Testes das famílias nativas (OpenAI, Anthropic, Gemini) com o registro de verdade. Rede sempre falsa. Uso: node teste/nativos.test.mjs
import { abrir, sse, json } from './ambiente.mjs'; import assert from 'assert';
let pedidos = [], responder;
const fetchFalso = async (url, o = {}) => {
  const p = { url: String(url), metodo: o.method || 'GET', cab: { ...o.headers }, corpo: typeof o.body === 'string' ? JSON.parse(o.body) : o.body, sinal: o.signal };
  pedidos.push(p); return responder(p, pedidos.length);
};
const { w, CA, erros } = await abrir({ fetch: fetchFalso, so: ['js/nucleo.js', 'js/provedores/registro.js', 'js/provedores/openai.js', 'js/provedores/anthropic.js', 'js/provedores/gemini.js'],
  antes: w => { Object.defineProperty(w.navigator, 'language', { value: 'pt-BR', configurable: true }); } });
const P = CA.provedores; P.uteis.esperas.splice(0);
assert(P.nativo && P.temFamilia('openai') && P.temFamilia('anthropic') && P.temFamilia('gemini'));
const K = { openai: 'sk-proj-segredo-openai-0001', anthropic: 'sk-ant-api03-segredo-anthropic', gemini: 'AQ.segredo-do-gemini-0001' };
for (const k in K) CA.chaves.set(k, K[k]);
const plano = x => JSON.parse(JSON.stringify(x)), igual = (a, b, m) => assert.deepEqual(plano(a), plano(b), m);
const D = o => 'data: ' + JSON.stringify(o), txt = texto => ({ tipo: 'texto', texto }), eu = (...p) => ({ papel: 'user', partes: p.map(x => typeof x === 'string' ? txt(x) : x) }), ia = (...p) => ({ ...eu(...p), papel: 'assistant' });
const OI = [eu('oi')], IMG = { tipo: 'imagem', mime: 'image/png', dados: 'QUJD', nome: 'a.png' }, PDF = { tipo: 'arquivo', mime: 'application/pdf', nome: 'x.pdf', dados: 'JVBE' }, CSV = { tipo: 'arquivo', mime: 'text/csv', nome: 'd.csv', texto: 'a,b' }, SOM = { tipo: 'audio', mime: 'audio/webm;codecs=opus', dados: 'T2dn' };
const LUGAR = { type: 'approximate', country: 'BR' }; { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; if (z.includes('/')) LUGAR.timezone = z; }
async function falar(provId, modelo, resp, mais = {}) {
  pedidos = []; const fila = Array.isArray(resp) ? resp.slice() : null; responder = typeof resp === 'function' ? resp : () => fila ? fila.shift() : resp;
  const ev = []; let r, erro; try { r = await P.conversar({ provId, modelo, mensagens: OI, aoEvento: e => ev.push(plano(e)), ...mais }); } catch (e) { erro = e; }
  if (!mais.podeFalhar && erro) throw erro; return { r, erro, ev, p: pedidos[0], c: pedidos[0]?.corpo, avisos: ev.filter(e => e.tipo === 'aviso').map(e => e.texto) };
}
async function falha(provId, modelo, resp, codigo, mais) { const x = await falar(provId, modelo, resp, { ...mais, podeFalhar: true }); assert(x.erro instanceof CA.ErroIA, 'devia falhar com ErroIA: ' + (x.erro?.stack || JSON.stringify(x.r))); assert.equal(x.erro.codigo, codigo, x.erro.mensagem + ' | ' + x.erro.detalhe); assert(!JSON.stringify(x.erro).includes(K[provId])); return x; }
/* corpo que só para quando o sinal aborta */
const parado = linhas => p => new Response(new ReadableStream({ start(c) { const e = new TextEncoder(); for (const l of linhas) c.enqueue(e.encode(l + '\n\n')); p.sinal?.addEventListener('abort', () => { try { c.error(new DOMException('abortado', 'AbortError')); } catch (x) {} }); } }), { headers: { 'content-type': 'text/event-stream' } });
async function abortar(provId, modelo, linhas) { const c = new AbortController(); setTimeout(() => c.abort(), 60); const x = await falha(provId, modelo, parado(linhas), 'cancelado', { sinal: c.signal }); assert.equal(x.erro.parcial.texto, 'Olá'); }
let n = 0; const t = async (nome, fn) => { try { await fn(); n++; } catch (e) { console.error('FALHOU ' + nome + '\n', e); process.exitCode = 1; } };

/* ================= OpenAI ================= */
const oFim = (mais = {}) => D({ type: 'response.completed', response: { status: 'completed', usage: { input_tokens: 1000, input_tokens_details: { cached_tokens: 400, cache_write_tokens: 100 }, output_tokens: 200, output_tokens_details: { reasoning_tokens: 50 }, total_tokens: 1200 }, ...mais } });
const oT = (delta, item_id = 'm1') => D({ type: 'response.output_text.delta', item_id, content_index: 0, delta });
const oErro = (status, error) => json({ error }, status);
await t('openai: feliz, pedido exato, pensamento, uso e custo', async () => {
  const { r, ev, p } = await falar('openai', 'gpt-6.2-sol', sse([D({ type: 'response.created', response: { id: 'r', error: null } }), D({ type: 'response.reasoning_summary_part.added', summary_index: 0 }), D({ type: 'response.reasoning_summary_text.delta', delta: 'Penso' }), D({ type: 'response.reasoning_summary_part.added', summary_index: 1 }), D({ type: 'response.reasoning_summary_text.delta', delta: 'mais' }), oT('Olá, '), oT('mestre'), oFim()]), { sistema: 'Fale português.', params: { raciocinio: 'medio', temperatura: .5, maxTokens: 500 } });
  assert.equal(p.url, 'https://api.openai.com/v1/responses'); assert.equal(p.metodo, 'POST'); igual(p.cab, { Authorization: 'Bearer ' + K.openai, 'Content-Type': 'application/json' });
  igual(p.corpo, { model: 'gpt-6.2-sol', stream: true, store: false, instructions: 'Fale português.', input: [{ role: 'user', content: [{ type: 'input_text', text: 'oi' }] }], reasoning: { effort: 'medium', summary: 'auto' }, max_output_tokens: 16500 }); // sem temperature: o modelo recusa
  assert.equal(r.texto, 'Olá, mestre'); assert.equal(r.pensamento, 'Penso\n\nmais'); assert.equal(r.fim, 'ok');
  igual({ ...r.uso, custo: 0 }, { entrada: 1000, cache: 400, escrita: 100, saida: 200, raciocinio: 50, buscas: 0, custo: 0 }); assert(Math.abs(r.uso.custo - (500 * 2 + 400 * .1 + 100 * 2.5 + 200 * 10) / 1e6) < 1e-12);
  assert(ev.some(e => e.tipo === 'uso'));
});
await t('openai: níveis por modelo', async () => {
  const q = async (m, raciocinio, temperatura = null) => { const { c } = await falar('openai', m, sse([oT('a'), oFim()]), { params: { raciocinio, temperatura } }); return [c.reasoning, c.temperature]; };
  igual(await q('gpt-6.3-astra', 'auto'), [{ summary: 'auto' }, null]); igual(await q('gpt-6.3-astra', 'desligado'), [{ effort: 'low' }, null]); igual(await q('gpt-6-luna', 'desligado', .3), [{ effort: 'none' }, .3]);
  igual(await q('gpt-6-luna', 'alto', .3), [{ effort: 'high', summary: 'auto' }, null]); igual(await q('gpt-5.5-pro', 'baixo'), [{ effort: 'medium', summary: 'auto' }, null]); igual(await q('gpt-4.1', 'alto', .3), [null, .3]); igual(await q('chat-latest', 'alto'), [null, null]);
});
await t('openai: anexos e histórico', async () => {
  const { c, avisos } = await falar('openai', 'gpt-6.2-sol', sse([oT('a'), oFim()]), { mensagens: [ia('Bem-vindo'), eu('um'), eu('dois'), { ...ia('feito [1](https://x.com/a)', IMG), pensamento: 'segredo' }, eu('veja', IMG, PDF, CSV, SOM, { tipo: 'arquivo', nome: 'p.docx', mime: 'application/vnd', dados: 'UEs=' }, { tipo: 'arquivo', nome: 'z.zip', mime: 'application/zip', dados: 'UEs=' }, { tipo: 'imagem', mime: 'image/svg+xml', dados: 'x', nome: 'l.svg' })] });
  igual(c.input.map(m => m.role), ['user', 'assistant', 'user', 'assistant', 'user']); igual(c.input[2].content.map(x => x.text), ['um', 'dois']); igual(c.input[3].content, [{ type: 'output_text', text: 'feito' }]);
  const img = { type: 'input_image', image_url: 'data:image/png;base64,QUJD', detail: 'auto' };
  igual(c.input[4].content, [img, img, { type: 'input_file', filename: 'x.pdf', file_data: 'data:application/pdf;base64,JVBE' }, { type: 'input_text', text: '<arquivo nome="d.csv">\na,b\n</arquivo>' }, { type: 'input_file', filename: 'p.docx', file_data: 'data:application/vnd;base64,UEs=' }, { type: 'input_text', text: 'veja' }]);
  assert.equal(avisos.length, 3); assert(!JSON.stringify(c).includes('segredo'));
});
await t('openai: busca com fontes', async () => {
  const frase = 'Choveu ontem. Hoje faz sol. ', link = '([g1](https://g1.globo.com/a))';
  const { r, ev, c } = await falar('openai', 'gpt-6-luna', sse([D({ type: 'response.output_item.added', item: { type: 'web_search_call', id: 'w' } }), D({ type: 'response.output_item.done', item: { type: 'web_search_call', id: 'w', action: { type: 'search', queries: ['tempo hoje'], sources: [{ type: 'url', url: 'https://outro.com' }] } } }), oT(frase + link), D({ type: 'response.output_text.annotation.added', item_id: 'm1', content_index: 0, annotation: { type: 'url_citation', start_index: frase.length, end_index: (frase + link).length, url: 'https://g1.globo.com/a', title: 'G1' } }), oFim()]), { params: { busca: true } });
  igual(c.tools, [{ type: 'web_search', user_location: LUGAR }]); igual(c.include, ['web_search_call.action.sources']); igual(ev.filter(e => e.tipo === 'busca').map(e => e.consulta), ['', 'tempo hoje']);
  igual(r.fontes, [{ titulo: 'G1', url: 'https://g1.globo.com/a', trecho: 'Hoje faz sol.' }]); assert.equal(r.uso.buscas, 1); assert(r.uso.custo > .01);
});
await t('openai: parâmetro recusado é tirado uma vez e lembrado', async () => {
  const m = 'gpt-5.4', ok = () => sse([oT('a'), oFim()]);
  await falar('openai', m, [oErro(400, { message: 'Your organization must be verified to generate reasoning summaries.', type: 'invalid_request_error', param: 'reasoning.summary', code: 'unsupported_value' }), ok()]);
  assert.equal(pedidos.length, 2); igual(pedidos[0].corpo.reasoning, { summary: 'auto' }); assert(!('reasoning' in pedidos[1].corpo));
  await falar('openai', m, ok()); assert.equal(pedidos.length, 1); assert(!('reasoning' in pedidos[0].corpo));
  await falar('openai', m, [oErro(400, { message: "Unsupported value: 'none'", param: 'reasoning.effort', code: 'unsupported_value' }), ok()], { params: { raciocinio: 'desligado' } }); igual(pedidos[1].corpo.reasoning, { effort: 'low' });
  await falar('openai', m, ok(), { params: { raciocinio: 'alto' } }); igual(pedidos[0].corpo.reasoning, { effort: 'high' });
  const b = await falar('openai', m, [oErro(400, { message: 'no', param: 'tools[0].type' }), ok()], { params: { busca: true } }); assert(!pedidos[1].corpo.tools && !pedidos[1].corpo.include); assert.equal(b.avisos.length, 1);
  await falha('openai', 'gpt-6-luna', () => oErro(400, { message: 'x', param: 'reasoning.effort' }), 'formato', { params: { raciocinio: 'alto' } }); assert.equal(pedidos.length, 2);
});
await t('openai: fins e recusas', async () => {
  const inc = reason => D({ type: 'response.incomplete', response: { status: 'incomplete', incomplete_details: { reason }, usage: null } });
  assert.equal((await falar('openai', 'gpt-6-luna', sse([oT('a'), inc('max_output_tokens')]))).r.fim, 'tamanho'); const v = await falar('openai', 'gpt-6-luna', sse([inc('max_output_tokens')])); assert.equal(v.r.fim, 'tamanho'); assert.equal(v.avisos.length, 1);
  assert.equal((await falar('openai', 'gpt-6-luna', sse([oT('a'), inc('content_filter')]))).r.fim, 'filtro'); await falha('openai', 'gpt-6-luna', sse([inc('content_filter')]), 'filtro');
  const x = await falar('openai', 'gpt-6-luna', sse([D({ type: 'response.refusal.delta', delta: 'Não posso' }), oFim()])); assert.equal(x.r.fim, 'filtro'); assert.equal(x.r.texto, 'Não posso');
});
await t('openai: erros', async () => {
  await falha('openai', 'gpt-6-luna', () => oErro(401, { message: 'Incorrect API key provided: ' + K.openai, code: 'invalid_api_key' }), 'chave'); assert.equal(pedidos.length, 1);
  await falha('openai', 'gpt-6-luna', () => oErro(429, { message: 'You exceeded your current quota', type: 'insufficient_quota', code: 'credit_balance_exhausted' }), 'saldo'); assert.equal(pedidos.length, 1);
  await falha('openai', 'gpt-9', () => oErro(404, { message: 'The model does not exist', code: 'model_not_found' }), 'modelo');
  const m = await falha('openai', 'gpt-6-luna', sse([oT('meio'), D({ type: 'error', code: 'server_is_overloaded', message: 'Overloaded', param: null })]), 'servidor'); assert.equal(m.erro.parcial.texto, 'meio');
  await falha('openai', 'gpt-6-luna', sse([oT('meio'), D({ type: 'response.failed', response: { error: { code: 'server_error', message: 'x' } } })]), 'servidor');
  await falha('openai', 'gpt-6-luna', sse([oT('meio')]), 'rede'); await abortar('openai', 'gpt-6-luna', [oT('Olá')]);
});
await t('openai: imagens', async () => {
  const resp = () => json({ created: 0, data: [{ b64_json: 'SU1H' }], usage: { input_tokens: 100, input_tokens_details: { text_tokens: 20, image_tokens: 80 }, output_tokens: 1000 } });
  pedidos = []; responder = resp; igual(await P.gerarImagem({ provId: 'openai', modelo: 'gpt-image-2.6-flare', texto: 'um café', tamanho: '16:9' }), [{ mime: 'image/webp', dados: 'SU1H' }]);
  assert.equal(pedidos[0].url, 'https://api.openai.com/v1/images/generations'); igual(pedidos[0].corpo, { model: 'gpt-image-2.6-flare', prompt: 'um café', size: '1536x864', quality: 'auto', output_format: 'webp', output_compression: 90, n: 1 });
  pedidos = []; await P.gerarImagem({ provId: 'openai', modelo: 'gpt-image-2.6-flare', texto: 'azul', imagens: [IMG] }); const f = pedidos[0].corpo; assert.equal(pedidos[0].url, 'https://api.openai.com/v1/images/edits'); assert.equal(f.get('prompt'), 'azul'); assert.equal(f.get('size'), 'auto'); assert.equal(f.getAll('image[]').length, 1); assert.equal(f.get('image[]').name, 'imagem1.png'); assert.equal(f.get('image[]').size, 3); igual(pedidos[0].cab, { Authorization: 'Bearer ' + K.openai });
  const { r, ev } = await falar('openai', 'gpt-image-2.6-flare', resp, { mensagens: [eu('um gato'), ia(IMG), eu('agora azul')] }); assert(pedidos[0].url.endsWith('/images/edits')); assert.equal(pedidos[0].corpo.get('prompt'), 'agora azul'); igual(ev.find(e => e.tipo === 'imagem'), { tipo: 'imagem', mime: 'image/webp', dados: 'SU1H' }); assert(Math.abs(r.uso.custo - (20 * 5 + 80 * 8 + 1000 * 30) / 1e6) < 1e-12);
});
await t('openai: lista de modelos', async () => {
  const M = (id, mais) => ({ id, object: 'model', created: 1700000000, shutdown_date: null, ...mais }); pedidos = [];
  responder = () => json({ data: [M('gpt-6.2-sol'), M('gpt-6.2-sol-2026-11-01'), M('gpt-6-luna'), M('gpt-4.1', { shutdown_date: '2020-01-01' }), M('text-embedding-3-small'), M('gpt-image-2.6-flare'), M('gpt-realtime-2.1'), M('gpt-realtime-whisper'), M('gpt-transcribe'), M('gpt-4o-mini-tts'), M('sora-2'), M('gpt-7-nova')] });
  const l = await P.modelos('openai', { atualizar: true }); assert.equal(l.erro, null); assert.equal(pedidos[0].url, 'https://api.openai.com/v1/models'); assert.equal(pedidos[0].metodo, 'GET'); const de = id => l.find(m => m.id === id);
  for (const id of ['gpt-6.2-sol-2026-11-01', 'gpt-4.1', 'text-embedding-3-small', 'sora-2']) assert(!de(id), id);
  assert.equal(de('gpt-6.2-sol').preco.entrada, 2); assert(!de('gpt-6.2-sol').niveis.includes('none')); assert.equal(de('gpt-6.2-sol').temperatura, false); assert.equal(de('gpt-6-luna').temperatura, true); assert.equal(de('gpt-image-2.6-flare').tipo, 'imagem'); assert.equal(de('gpt-realtime-2.1').voz, 'tempoReal'); assert.equal(de('gpt-transcribe').voz, 'transcricao'); assert.equal(de('gpt-4o-mini-tts').tipo, 'voz'); igual(de('gpt-7-nova').niveis, ['low', 'medium', 'high']);
  responder = () => oErro(403, { message: 'You have insufficient permissions. Missing scopes: api.model.read' }); assert.equal((await P.testar('openai', K.openai)).ok, true);
  responder = () => oErro(401, { message: 'Incorrect API key', code: 'invalid_api_key' }); const x = await P.testar('openai', K.openai); assert.equal(x.ok, false); assert.equal(x.erro.codigo, 'chave'); assert.equal(await P.saldo('openai'), null);
});

/* ================= Anthropic ================= */
const aIni = (u = {}) => D({ type: 'message_start', message: { id: 'msg', model: 'claude-opus-5-6', usage: { input_tokens: 100, cache_read_input_tokens: 1000, cache_creation_input_tokens: 200, output_tokens: 1, ...u } } });
const aB = (index, content_block) => D({ type: 'content_block_start', index, content_block }), aD = (index, delta) => D({ type: 'content_block_delta', index, delta }), aS = index => D({ type: 'content_block_stop', index });
const aFim = (stop_reason = 'end_turn', mais = {}, u = {}) => [D({ type: 'message_delta', delta: { stop_reason, ...mais }, usage: { output_tokens: 50, ...u } }), D({ type: 'message_stop' })];
const aTexto = (s, i = 0) => [aB(i, { type: 'text', text: '' }), aD(i, { type: 'text_delta', text: s }), aS(i)];
const aOk = () => sse([aIni(), ...aTexto('ok'), ...aFim()]);
const CAB = { 'x-api-key': K.anthropic, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true', 'Content-Type': 'application/json' }, BETA = { 'anthropic-beta': 'server-side-fallback-2026-07-01' };
await t('anthropic: feliz, pedido exato, pensamento, uso e custo', async () => {
  const { r, p } = await falar('anthropic', 'claude-opus-5-6', sse([aIni(), D({ type: 'ping' }), aB(0, { type: 'thinking', thinking: '', signature: '' }), aD(0, { type: 'thinking_delta', thinking: '' }), aD(0, { type: 'thinking_delta', thinking: 'Hmm' }), aD(0, { type: 'signature_delta', signature: 'z' }), aS(0), ...aTexto('Olá', 1), ...aFim()]), { sistema: 'Seja breve.', params: { raciocinio: 'high', temperatura: .2 } });
  assert.equal(p.url, 'https://api.anthropic.com/v1/messages'); igual(p.cab, { ...CAB, ...BETA });
  igual(p.corpo, { model: 'claude-opus-5-6', max_tokens: 64000, stream: true, system: 'Seja breve.', messages: [{ role: 'user', content: [{ type: 'text', text: 'oi' }] }], thinking: { type: 'adaptive', display: 'summarized' }, output_config: { effort: 'high' }, fallbacks: 'default' });
  assert.equal(r.texto, 'Olá'); assert.equal(r.pensamento, 'Hmm'); assert.equal(r.fim, 'ok'); assert.equal(r.uso.entrada, 1300); assert.equal(r.uso.cache, 1000); assert.equal(r.uso.escrita, 200); assert.equal(r.uso.saida, 50);
  assert(Math.abs(r.uso.custo - (100 * 4 + 1000 * .2 + 200 * 5 + 50 * 20) / 1e6) < 1e-12);
});
await t('anthropic: raciocínio por modelo', async () => {
  const q = async (m, raciocinio, maxTokens = null) => { const { c } = await falar('anthropic', m, aOk(), { params: { raciocinio, maxTokens } }); return [c.thinking, c.output_config?.effort, c.max_tokens, c.fallbacks]; }, ad = { type: 'adaptive', display: 'summarized' };
  igual(await q('claude-sonnet-5-6', 'auto'), [ad, null, 64000, 'default']); igual(await q('claude-opus-5-6', 'none'), [{ type: 'adaptive' }, 'low', 64000, 'default']); igual(await q('claude-sonnet-5-5', 'none'), [{ type: 'between_tools' }, null, 64000, null]);
  igual(await q('claude-haiku-5-5', 'none'), [{ type: 'disabled' }, null, 64000, null]); igual(await q('claude-opus-5', 'none'), [{ type: 'disabled' }, null, 64000, 'default']); igual(await q('claude-opus-4-8', 'none'), [null, null, 64000, null]); igual(await q('claude-opus-4-7', 'auto'), [ad, null, 64000, null]);
  igual(await q('claude-opus-4-6', 'xhigh'), [ad, 'high', 64000, null]); igual(await q('claude-haiku-4-5-20251001', 'auto'), [null, null, 64000, null]); igual(await q('claude-haiku-4-5', 'low', 100), [{ type: 'enabled', budget_tokens: 2048 }, null, 4196, null]); igual(await q('claude-opus-5-6', 'max'), [ad, 'max', 128000, 'default']); igual(await q('claude-haiku-5-5', 'none', 60), [{ type: 'disabled' }, null, 60, null]);
});
await t('anthropic: anexos, histórico e cache', async () => {
  const { c, avisos } = await falar('anthropic', 'claude-haiku-5-5', aOk(), { mensagens: [ia('Oi'), eu('um'), eu('dois'), ia('feito  '), eu('veja', IMG, PDF, CSV, SOM)] });
  igual(c.cache_control, { type: 'ephemeral' }); igual(c.messages.map(m => m.role), ['user', 'assistant', 'user', 'assistant', 'user']); assert.equal(c.messages[3].content[0].text, 'feito');
  igual(c.messages[4].content, [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'QUJD' } }, { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: 'JVBE' } }, { type: 'text', text: '<arquivo nome="d.csv">\na,b\n</arquivo>' }, { type: 'text', text: 'veja' }]); assert.equal(avisos.length, 1);
});
await t('anthropic: busca, citação, pausa', async () => {
  const busca = [aB(0, { type: 'server_tool_use', id: 's1', name: 'web_search', input: {} }), aD(0, { type: 'input_json_delta', partial_json: '{"query":"tem' }), aD(0, { type: 'input_json_delta', partial_json: 'po"}' }), aS(0)], achou = { type: 'web_search_tool_result', tool_use_id: 's1', content: [{ type: 'web_search_result', url: 'https://a.com/x_(y)', title: 'A', encrypted_content: 'E' }] };
  const { r, ev, c } = await falar('anthropic', 'claude-opus-5-6', [sse([aIni(), ...busca, aB(1, achou), aS(1), ...aFim('pause_turn', {}, { server_tool_use: { web_search_requests: 1 } })]),
    sse([aIni(), aB(0, { type: 'text', text: '', citations: [] }), aD(0, { type: 'text_delta', text: 'Faz sol' }), aD(0, { type: 'citations_delta', citation: { type: 'web_search_result_location', url: 'https://a.com/x_(y)', title: 'A', cited_text: 'sol o dia todo', encrypted_index: 'I' } }), aS(0), ...aTexto(' em Salvador.', 1), ...aFim()])], { params: { busca: true } });
  igual(c.tools, [{ type: 'web_search_20250305', name: 'web_search', max_uses: 5, user_location: LUGAR }]); assert.equal(pedidos.length, 2);
  igual(pedidos[1].corpo.messages.slice(-1), [{ role: 'assistant', content: [{ type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'tempo' } }, achou] }]);
  igual(ev.filter(e => e.tipo === 'busca'), [{ tipo: 'busca', consulta: 'tempo' }]); assert.equal(r.texto, 'Faz sol [1](https://a.com/x_%28y%29) em Salvador.'); igual(r.fontes, [{ titulo: 'A', url: 'https://a.com/x_(y)', trecho: 'sol o dia todo' }]); assert.equal(r.uso.buscas, 1); assert.equal(r.uso.saida, 100); assert(r.uso.custo > .01);
  const f = await falar('anthropic', 'claude-opus-5-6', sse([aIni(), aB(0, { type: 'web_search_tool_result', content: { type: 'web_search_tool_result_error', error_code: 'unavailable' } }), aS(0), ...aTexto('ok', 1), ...aFim()])); assert.equal(f.avisos.length, 1);
});
await t('anthropic: recusa, troca de modelo e limite', async () => {
  const x = await falha('anthropic', 'claude-opus-5-6', sse([aIni(), ...aFim('refusal', { stop_details: { type: 'refusal', category: 'cyber', explanation: 'motivo' } })]), 'filtro'); assert(/cyber/.test(x.erro.detalhe));
  assert.equal((await falar('anthropic', 'claude-opus-5-6', sse([aIni(), ...aTexto('meio'), ...aFim('refusal')]))).r.fim, 'filtro');
  const y = await falar('anthropic', 'claude-opus-5-6', sse([aIni(), aB(0, { type: 'fallback', from: { model: 'claude-opus-5-6' }, to: { model: 'claude-opus-4-8' } }), aS(0), ...aTexto('ok', 1), ...aFim()])); assert(/continuou/.test(y.avisos[0]), y.avisos[0]); assert(Math.abs(y.r.uso.custo - (100 * 5 + 1000 * .5 + 200 * 6.25 + 50 * 25) / 1e6) < 1e-12);
  const z = await falar('anthropic', 'claude-opus-5-6', sse([aIni(), ...aFim('max_tokens')])); assert.equal(z.r.fim, 'tamanho'); assert.equal(z.avisos.length, 1);
});
await t('anthropic: erros e conserto', async () => {
  const E = (s, type, message, h) => json({ type: 'error', error: { type, message }, request_id: 'req' }, s, h);
  await falar('anthropic', 'claude-opus-5-5', [E(400, 'invalid_request_error', 'Unexpected value(s) `server-side-fallback-2026-07-01` for the `anthropic-beta` header.'), aOk()]); assert(!('fallbacks' in pedidos[1].corpo)); igual(pedidos[1].cab, CAB);
  await falar('anthropic', 'claude-opus-5-5', aOk()); assert.equal(pedidos.length, 1); igual(pedidos[0].cab, CAB);
  await falar('anthropic', 'claude-haiku-5-5', [E(400, 'invalid_request_error', 'tools.0.user_location.country: BR is not a country the search provider supports'), aOk()], { params: { busca: true } }); igual(pedidos[1].corpo.tools, [{ type: 'web_search_20250305', name: 'web_search', max_uses: 5 }]);
  await falha('anthropic', 'claude-opus-5-6', () => E(401, 'authentication_error', 'invalid x-api-key'), 'chave'); await falha('anthropic', 'claude-opus-5-6', () => E(400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API'), 'saldo'); assert.equal(pedidos.length, 1);
  await falha('anthropic', 'claude-opus-5-6', () => E(402, 'billing_error', 'x'), 'saldo'); await falha('anthropic', 'claude-opus-5-6', () => E(400, 'invalid_request_error', 'prompt is too long: 1 tokens > 2 maximum'), 'contexto'); await falha('anthropic', 'claude-opus-5-6', () => E(529, 'overloaded_error', 'Overloaded'), 'servidor');
  const m = await falha('anthropic', 'claude-opus-5-6', sse([aIni(), aB(0, { type: 'text', text: '' }), aD(0, { type: 'text_delta', text: 'meio' }), D({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } })]), 'servidor'); assert.equal(m.erro.parcial.texto, 'meio');
  await falha('anthropic', 'claude-opus-5-6', sse([aIni()]), 'rede'); await falha('anthropic', 'claude-opus-5-6', () => E(400, 'invalid_request_error', 'anthropic-workspace-id header is required'), 'chave');
  await abortar('anthropic', 'claude-opus-5-6', [aIni(), aB(0, { type: 'text', text: '' }), aD(0, { type: 'text_delta', text: 'Olá' })]);
});
await t('anthropic: lista de modelos', async () => {
  pedidos = []; const S = supported => ({ supported }), caps = { image_input: S(true), thinking: { supported: true }, effort: { low: S(true), medium: S(true), high: S(true), xhigh: S(true), max: S(true) } };
  responder = (p, i) => json(i === 1 ? { data: [{ id: 'claude-opus-5-6', display_name: 'Claude Opus 5.6', created_at: '2026-12-01T00:00:00Z', max_input_tokens: 1000000, max_tokens: 128000, capabilities: caps }], has_more: true, last_id: 'claude-opus-5-6' } : { data: [{ id: 'claude-haiku-4-5-20251001', display_name: 'Claude Haiku 4.5', created_at: '2025-10-01T00:00:00Z', max_input_tokens: 200000, max_tokens: 64000 }], has_more: false });
  const l = await P.modelos('anthropic', { atualizar: true }); assert.equal(l.erro, null); assert.equal(pedidos[0].url, 'https://api.anthropic.com/v1/models?limit=100'); assert(pedidos[1].url.endsWith('&after_id=claude-opus-5-6')); const { 'Content-Type': _, ...so } = CAB; igual(pedidos[0].cab, so);
  assert.equal(l[0].preco.cache, .2); assert.equal(l[0].ctx, 1000000); assert(!l[0].niveis.includes('none')); igual(l[1].niveis, ['none', 'low', 'medium', 'high']); assert.equal(l[1].preco.saida, 5);
});

/* ================= Gemini ================= */
const g = (parts, mais = {}, raiz = {}) => D({ candidates: [{ index: 0, content: { role: 'model', parts }, ...mais }], ...raiz }), STOP = { finishReason: 'STOP' };
const gUso = { usageMetadata: { promptTokenCount: 100, cachedContentTokenCount: 20, candidatesTokenCount: 30, thoughtsTokenCount: 10, toolUsePromptTokenCount: 5, totalTokenCount: 145 } }, gOk = () => sse([g([{ text: 'ok' }], STOP, gUso)]);
await t('gemini: feliz, pedido exato, pensamento e uso', async () => {
  const { r, p } = await falar('gemini', 'gemini-helium', sse([g([{ text: 'Penso', thought: true }]), g([{ text: 'Olá ' }]), D({ usageMetadata: {} }), g([{ text: 'mestre' }], STOP, gUso)]), { sistema: 'Fale pt.', params: { raciocinio: 'low', temperatura: 1, maxTokens: 1000 } });
  assert.equal(p.url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-helium:streamGenerateContent?alt=sse'); igual(p.cab, { 'x-goog-api-key': K.gemini, 'Content-Type': 'application/json' });
  igual(p.corpo, { contents: [{ role: 'user', parts: [{ text: 'oi' }] }], generationConfig: { thinkingConfig: { includeThoughts: true, thinkingLevel: 'low' }, maxOutputTokens: 5096 }, store: false, systemInstruction: { parts: [{ text: 'Fale pt.' }] } });
  assert.equal(r.texto, 'Olá mestre'); assert.equal(r.pensamento, 'Penso'); igual({ ...r.uso, custo: 0 }, { entrada: 105, cache: 20, saida: 40, raciocinio: 10, custo: 0 }); assert(r.uso.custo > 0); assert.equal(r.textoFinal, undefined);
});
await t('gemini: raciocínio por modelo', async () => {
  const q = async (m, raciocinio) => (await falar('gemini', m, gOk(), { params: { raciocinio } })).c.generationConfig.thinkingConfig;
  igual(await q('gemini-helium', 'none'), { thinkingLevel: 'minimal' }); igual(await q('gemini-4-carbon', 'none'), { thinkingLevel: 'low' }); igual(await q('gemini-4-carbon', 'max'), { includeThoughts: true, thinkingLevel: 'high' }); igual(await q('gemini-3.8-flash', 'auto'), { includeThoughts: true }); igual(await q('gemini-2.5-flash-lite', 'none'), { thinkingBudget: 0 }); igual(await q('gemini-2.5-flash-lite', 'medium'), { includeThoughts: true, thinkingBudget: 8192 }); assert.equal(await q('gemma-4-31b-it', 'high'), undefined);
});
await t('gemini: anexos e histórico', async () => {
  const { c, avisos } = await falar('gemini', 'gemini-helium', gOk(), { mensagens: [ia('Oi'), eu('a'), ia(IMG), eu('veja', IMG, PDF, CSV, SOM)] }), d = (mimeType, data) => ({ inlineData: { mimeType, data } });
  igual(c.contents.map(m => m.role), ['user', 'model', 'user', 'model', 'user']); igual(c.contents[3].parts, [{ text: '[Imagem criada]' }]); igual(c.contents[4].parts, [d('image/png', 'QUJD'), d('image/png', 'QUJD'), d('application/pdf', 'JVBE'), { text: '<arquivo nome="d.csv">\na,b\n</arquivo>' }, d('audio/webm', 'T2dn'), { text: 'veja' }]); assert.equal(avisos.length, 0);
});
await t('gemini: busca com posições em bytes', async () => {
  const a = 'A programação é ótima 🎉.', b = ' Já o açaí não.', B = s => new TextEncoder().encode(s).length;
  const { r, ev, c } = await falar('gemini', 'gemini-helium', sse([g([{ text: a }], { groundingMetadata: { webSearchQueries: ['açaí'], groundingChunks: [{ web: { uri: 'https://v.google.com/1', title: 'um.com' } }] } }), g([{ text: b }], { ...STOP, groundingMetadata: { webSearchQueries: ['açaí'], searchEntryPoint: { renderedContent: '<b>x</b>' }, groundingChunks: [{ web: { uri: 'https://v.google.com/2', title: 'dois.com' } }], groundingSupports: [{ segment: { startIndex: 0, endIndex: B(a), text: a }, groundingChunkIndices: [0] }, { segment: { startIndex: 3, endIndex: 9, text: b.trim() }, groundingChunkIndices: [1, 0] }] } })]), { params: { busca: true } });
  igual(c.tools, [{ googleSearch: {} }]); igual(ev.filter(e => e.tipo === 'busca').length, 1); assert.equal(r.texto, a + b); assert.equal(r.textoFinal, a + ' [1](https://v.google.com/1)' + b + ' [2](https://v.google.com/2) [1](https://v.google.com/1)'); igual(r.fontes.map(f => f.titulo), ['um.com', 'dois.com']); assert.equal(r.sugestoesBusca, '<b>x</b>');
});
await t('gemini: busca recusada na chave grátis', async () => {
  const E = (s, status, message, details) => json({ error: { code: s, message, status, details } }, s);
  const x = await falar('gemini', 'gemini-helium', [E(429, 'RESOURCE_EXHAUSTED', 'You exceeded your current quota'), gOk()], { params: { busca: true } }); assert(!pedidos[1].corpo.tools); assert.equal(x.avisos.length, 1); assert.equal(x.r.texto, 'ok');
  const y = await falha('gemini', 'gemini-helium', () => E(429, 'RESOURCE_EXHAUSTED', 'quota', [{ '@type': 'x', retryDelay: '37s' }]), 'limite', { params: { busca: true } }); assert.equal(pedidos.length, 1); assert.equal(y.erro.esperar, 37);
  const z = await falha('gemini', 'gemini-4-neon', () => E(403, 'PERMISSION_DENIED', 'Permission denied'), 'permissao', { params: { busca: true } }); assert.equal(z.avisos.length, 0);
  await falar('gemini', 'gemma-4-31b-it', [E(400, 'INVALID_ARGUMENT', 'Developer instruction is not enabled for this model'), gOk()], { sistema: 'S' }); igual(pedidos[1].corpo.contents[0].parts, [{ text: 'S' }, { text: 'oi' }]); assert(!pedidos[1].corpo.systemInstruction);
});
await t('gemini: imagens', async () => {
  const parts = [{ text: 'rascunho', thought: true }, { inlineData: { mimeType: 'image/png', data: 'cmFz' }, thought: true }, { text: 'Pronto' }, { inlineData: { mimeType: 'image/png', data: 'SU1H' } }]; pedidos = []; responder = () => json({ candidates: [{ content: { parts }, finishReason: 'STOP' }] });
  igual(await P.gerarImagem({ provId: 'gemini', modelo: 'gemini-nano-banana-3', texto: 'café', tamanho: '1536x864', imagens: [IMG] }), [{ mime: 'image/png', dados: 'SU1H' }]); assert(pedidos[0].url.endsWith('/models/gemini-nano-banana-3:generateContent'));
  igual(pedidos[0].corpo, { contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'image/png', data: 'QUJD' } }, { text: 'café' }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '16:9' } }, store: false });
  const { r, ev, c } = await falar('gemini', 'gemini-nano-banana-3', sse([g(parts, STOP)]), { params: { busca: true, raciocinio: 'high' } }); igual(ev.filter(e => e.tipo === 'imagem').map(e => e.dados), ['SU1H']); assert.equal(r.texto, 'Pronto'); igual(c.generationConfig, { responseModalities: ['TEXT', 'IMAGE'] }); assert(!c.tools);
  await falha('gemini', 'gemini-nano-banana-3', sse([g([], { finishReason: 'IMAGE_SAFETY' })]), 'filtro');
});
await t('gemini: bloqueios, fins e erros', async () => {
  await falha('gemini', 'gemini-helium', sse([D({ promptFeedback: { blockReason: 'PROHIBITED_CONTENT' } })]), 'filtro'); await falha('gemini', 'gemini-helium', sse([g([], { finishReason: 'SAFETY' })]), 'filtro'); assert.equal((await falar('gemini', 'gemini-helium', sse([g([{ text: 'a' }]), g([], { finishReason: 'SAFETY' })]))).r.fim, 'filtro');
  assert.equal((await falar('gemini', 'gemini-helium', sse([g([{ text: 'a' }], { finishReason: 'MAX_TOKENS' })]))).r.fim, 'tamanho'); const v = await falar('gemini', 'gemini-helium', sse([D({ candidates: [{ finishReason: 'MAX_TOKENS' }] })])); assert.equal(v.avisos.length, 1);
  const m = await falha('gemini', 'gemini-helium', sse([g([{ text: 'meio' }]), D({ error: { code: 503, message: 'The model is overloaded', status: 'UNAVAILABLE' } })]), 'servidor'); assert.equal(m.erro.parcial.texto, 'meio'); await falha('gemini', 'gemini-helium', sse([g([{ text: 'meio' }])]), 'rede');
  await falha('gemini', 'gemini-helium', () => json([{ error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } }], 400), 'chave', { params: { busca: true } }); assert.equal(pedidos.length, 1);
  await falha('gemini', 'gemini-helium', () => json({ error: { code: 402, message: 'prepaid credits', status: 'RESOURCE_EXHAUSTED' } }, 402), 'saldo', { params: { busca: true } }); assert.equal(pedidos.length, 1); await abortar('gemini', 'gemini-helium', [g([{ text: 'Olá' }])]);
});
await t('gemini: lista de modelos', async () => {
  const M = (id, mais) => ({ name: 'models/' + id, displayName: id, inputTokenLimit: 1048576, outputTokenLimit: 65536, supportedGenerationMethods: ['generateContent', 'countTokens'], thinking: true, ...mais }); pedidos = [];
  responder = (p, i) => json(i === 1 ? { models: [M('gemini-helium'), M('gemini-2.5-pro'), M('gemini-2.5-flash'), M('gemini-2.5-flash-lite'), M('gemini-2.0-flash'), M('gemini-embedding-1'), M('gemini-9-novo')], nextPageToken: 'p2' } : { models: [M('gemini-nano-banana-3'), M('gemini-3.8-flash-lite-tts'), M('gemini-live-1', { supportedGenerationMethods: ['bidiGenerateContent'] }), M('gemma-4-31b-it', { thinking: false })] });
  const l = await P.modelos('gemini', { atualizar: true }), de = id => l.find(m => m.id === id); assert.equal(l.erro, null); assert.equal(pedidos[0].url, 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000'); assert(pedidos[1].url.endsWith('&pageToken=p2')); igual(pedidos[0].cab, { 'x-goog-api-key': K.gemini });
  for (const id of ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-embedding-1']) assert(!de(id), id);
  assert(de('gemini-2.5-flash-lite') && de('gemini-helium').gratis && de('gemini-helium').ouve && de('gemini-helium').recomendado); igual(de('gemini-9-novo').niveis, ['low', 'medium', 'high']); assert.equal(de('gemini-nano-banana-3').tipo, 'imagem'); assert.equal(de('gemini-live-1').voz, 'tempoReal'); assert.equal(de('gemini-3.8-flash-lite-tts').voz, 'fala'); assert.equal(de('gemma-4-31b-it').busca, false);
});

igual(erros, []); console.log(process.exitCode ? 'com falhas' : 'ok', n, 'testes'); process.exit(process.exitCode || 0);
