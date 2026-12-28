// Testes do registro de provedores e da família compatível. Rede sempre falsa. Uso: node teste/provedores.test.mjs
import { abrir, sse, json } from './ambiente.mjs'; import assert from 'assert';
const SO = ['js/nucleo.js', 'js/provedores/registro.js', 'js/provedores/compativel.js'];
let pedidos = [], responder = null;
const fetchFalso = async (url, o = {}) => {
  const p = { url: String(url), metodo: o.method || 'GET', cab: o.headers || {}, modo: o.mode, opts: o, corpo: typeof o.body === 'string' ? JSON.parse(o.body) : o.body };
  pedidos.push(p); if (o.signal?.aborted) throw new DOMException('abortado', 'AbortError');
  return await new Promise((ok, no) => { o.signal?.addEventListener('abort', () => no(new DOMException('abortado', 'AbortError'))); Promise.resolve().then(() => responder(p)).then(ok, no); });
};
const { w, CA, erros } = await abrir({ fetch: fetchFalso, so: SO }); const P = CA.provedores, X = P.uteis;
P.uteis.esperas.splice(0, 2, 5, 5);
const D = o => 'data: ' + JSON.stringify(o), T = (t, mais) => D({ choices: [{ index: 0, delta: { content: t }, ...mais }] }), FIM = D({ choices: [{ delta: {}, finish_reason: 'stop' }] }), DONE = 'data: [DONE]';
const U = [{ papel: 'user', partes: [{ tipo: 'texto', texto: 'oi' }] }], IMG = { tipo: 'imagem', mime: 'image/png', dados: 'QUJD', nome: 'a.png' };
const novo = () => { pedidos = []; };
async function falar(provId, modelo, resp, mais = {}) { novo(); responder = typeof resp === 'function' ? resp : () => resp; const ev = []; const r = await P.conversar({ provId, modelo, mensagens: U, aoEvento: e => ev.push(e), ...mais }); return { r, ev, c: pedidos[0]?.corpo, p: pedidos[0] }; }
async function falha(fn, codigo) { try { await fn(); } catch (e) { assert(e instanceof CA.ErroIA, 'não é ErroIA: ' + (e.stack || e)); if (codigo) assert.equal(e.codigo, codigo, e.mensagem + ' | ' + e.detalhe); return e; } assert.fail('devia falhar'); }
const CHAVES = { openrouter: 'sk-or-v1-segredoopenrouter0001', groq: 'gsk_segredogroq000000000002', deepseek: 'sk-0123456789abcdef0123456789abcdef', mistral: 'segredomistral00000000000000004A', xai: 'xai-segredoxai0000000000005', cerebras: 'csk-segredocerebras000006', together: 'tgp_v1_segredotogether07', fireworks: 'fw_segredofireworks08', moonshot: 'sk-segredomoonshot0000000000009', qwen: 'sk-segredoqwen00000000000010', cohere: 'segredocohere0000000000000000000000000011', huggingface: 'hf_segredohf00000012', zai: 'segredozai0000000000013.abc', nvidia: 'nvapi-segredonvidia14', sambanova: 'segredosamba000015', openai: 'sk-proj-segredoopenai0016' };
for (const [k, v] of Object.entries(CHAVES)) CA.chaves.set(k, v);
let n = 0; const t = async (nome, fn) => { try { await fn(); n++; } catch (e) { console.error('FALHOU ' + nome + '\n', e); process.exitCode = 1; } };

await t('definições', () => {
  const ids = P.lista().map(d => d.id); for (const i of ['openai', 'anthropic', 'gemini', 'openrouter', 'groq', 'deepseek', 'mistral', 'xai', 'cerebras', 'together', 'fireworks', 'moonshot', 'qwen', 'cohere', 'huggingface', 'zai', 'nvidia', 'sambanova', 'ollama', 'lmstudio']) assert(ids.includes(i), i);
  for (const d of P.lista()) { assert(d.resumo && d.notaGratis && ['ok', 'incerto', 'bloqueado', 'local'].includes(d.cors), d.id); assert(!/[—;!]/.test(d.resumo + d.notaGratis), 'texto de ' + d.id); assert(!d.base.endsWith('/')); if (d.cors !== 'local') assert.equal(d.modelosReserva.filter(m => m.recomendado).length, 1, d.id); }
  assert(!P.conectados().some(d => d.id === 'ollama')); assert(P.conectados().some(d => d.id === 'groq'));
});
await t('reconhecer', () => {
  const q = (c, ...e) => assert.deepEqual([...P.reconhecer(c)], e, c);
  q('sk-ant-api03-abcdef', 'anthropic'); q('sk-or-v1-abcdef', 'openrouter'); q('sk-proj-abcdef', 'openai'); q('gsk_abcdefgh', 'groq'); q('AIzaSyabcdef', 'gemini'); q('AQ.abcdefgh', 'gemini'); q('hf_abcdefgh', 'huggingface'); q('nvapi-abcdef', 'nvidia'); q('fw_abcdefg', 'fireworks'); q('xai-abcdefg', 'xai');
  q('sk-0123456789abcdef0123456789abcdef', 'deepseek', 'qwen', 'openai', 'moonshot'); assert(P.reconhecer('sk-AbCdEfGhIjKlMnOpQrStUv').length > 1); q('abc'); q(' OPENAI_API_KEY="sk-proj-abcdef" ', 'openai'); q('Bearer gsk_abcdefgh', 'groq'); assert.equal(P.reconhecer('a'.repeat(32))[0], 'mistral');
});

await t('leitor: todo ponto de corte, CRLF, comentário, várias linhas, acento e emoji', async () => {
  const fluxo = '\ufeff: OPENROUTER PROCESSING\r\n\r\nevent: a\r\ndata: {"choices":[{"delta":{"content":"olá 😀 "}}]}\r\n\r\ndata: {"choices":\ndata: [{"delta":{"content":"ção"}}]}\n\nid: 3\rdata:{"choices":[{"delta":{"content":"!"}}]}\r\rretry: 10\ndata: [DONE]\n\ndata: {"depois":1}\n\n', b = new TextEncoder().encode(fluxo);
  const ler = async pedacos => { const r = new Response(new ReadableStream({ start(c) { pedacos.forEach(p => c.enqueue(p)); c.close(); } })), l = []; const s = await X.lerSSE(r, (o, m) => { l.push(o.choices[0].delta.content); }); assert(s.fim); assert.equal(s.eventos, 3); return l.join(''); };
  for (let i = 0; i <= b.length; i++) assert.equal(await ler([b.slice(0, i), b.slice(i)]), 'olá 😀 ção!', 'corte em ' + i);
  assert.equal(await ler([...b].map(x => new Uint8Array([x]))), 'olá 😀 ção!');
});
await t('leitor: sem linha em branco, sem fim, JSON solto, JSON comum, falso encerra', async () => {
  const l = []; let s = await X.lerSSE(new Response('data: {"a":1}\ndata: {"a":2}\ndata: {"a":3}'), o => { l.push(o.a); }); assert.deepEqual(l, [1, 2, 3]); assert(!s.fim);
  await falha(() => X.lerSSE(new Response('{"error":{"message":"Overloaded","type":"overloaded_error"}}'), () => {}, null, { provId: 'groq' }), 'servidor');
  await falha(() => X.lerSSE(new Response('[{\n "error": {"code":429,"message":"quota","status":"RESOURCE_EXHAUSTED"}\n}]'), () => {}, null, { provId: 'groq' }), 'limite');
  const j = []; await X.lerSSE(new Response('{\n "choices": [1]\n}'), o => { j.push(o); }); assert.equal(j.length, 1);
  let c = 0; await X.lerSSE(new Response('data: {"a":1}\n\ndata: {"a":2}\n\n'), () => { c++; return false; }); assert.equal(c, 1);
  await falha(() => X.lerSSE(new Response('<html>erro</html>'), () => {}, null, { provId: 'groq' }));
});
await t('leitor: tempo parado e cancelamento soltam o corpo', async () => {
  let solto = 0; const preso = () => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('data: {"a":1}\n\n')); }, cancel() { solto++; } }));
  const e = await falha(() => X.lerSSE(preso(), () => {}, null, { provId: 'groq', ocioso: 30 }), 'servidor'); assert(/parou/.test(e.mensagem));
  const c = new AbortController(); setTimeout(() => c.abort(), 20); await falha(() => X.lerSSE(preso(), () => {}, c.signal, {}), 'cancelado'); assert.equal(solto, 2);
});

await t('conversa simples, uso e cabeçalhos', async () => {
  const { r, ev, c, p } = await falar('groq', 'openai/gpt-oss-120b', sse([D({ choices: [{ delta: { role: 'assistant', reasoning: 'hum' } }] }), T('Oi '), T('mestre'), FIM, D({ choices: [], usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150, completion_tokens_details: { reasoning_tokens: 10 }, prompt_tokens_details: { cached_tokens: 20 } } }), DONE]), { params: { raciocinio: 'high', maxTokens: 500, temperatura: .3 }, sistema: 'Seja breve' });
  assert.equal(r.texto, 'Oi mestre'); assert.equal(r.pensamento, 'hum'); assert.equal(r.fim, 'ok'); assert.equal(r.uso.entrada, 100); assert.equal(r.uso.raciocinio, 10); assert.equal(r.uso.cache, 20); assert(Math.abs(r.uso.custo - (100 * .33 + 50 * .71) / 1e6) < 1e-12);
  assert.deepEqual(Object.keys(p.cab).sort(), ['Authorization', 'Content-Type']); assert.equal(p.url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(c.reasoning_effort, 'high'); assert.equal(c.max_completion_tokens, 500); assert(!('max_tokens' in c)); assert.equal(c.temperature, .3); assert.deepEqual(c.messages, [{ role: 'system', content: 'Seja breve' }, { role: 'user', content: 'oi' }]); assert(c.stream_options.include_usage); assert(!('reasoning_format' in c)); assert(ev.some(e => e.tipo === 'uso'));
});
await t('Groq Qwen: formato do raciocínio, 3 imagens; modelo sem visão avisa', async () => {
  let x = await falar('groq', 'qwen/qwen3.8-27b', sse([T('ok'), FIM, DONE]), { mensagens: [{ papel: 'user', partes: [IMG, IMG, { ...IMG }, { ...IMG }, { ...IMG }, { tipo: 'texto', texto: 'veja' }].map(o => ({ ...o })) }] });
  assert.equal(x.c.reasoning_format, 'parsed'); assert.equal(x.c.messages[0].content.filter(p => p.type === 'image_url').length, 3); assert(x.ev.some(e => e.tipo === 'aviso' && /3 imagens/.test(e.texto)));
  x = await falar('groq', 'openai/gpt-oss-120b', sse([T('ok'), FIM, DONE]), { mensagens: [{ papel: 'user', partes: [{ tipo: 'texto', texto: 'veja' }, IMG] }] });
  assert.equal(typeof x.c.messages[0].content, 'string'); assert(x.ev.some(e => /não vê imagens/.test(e.texto)));
});
await t('<think> partido em qualquer lugar', async () => {
  const s = '<think>\nplano A\n</think>\n\nResposta com <think> citado';
  for (let i = 1; i < s.length; i++) { const { r } = await falar('together', 'x/r1', sse([T(s.slice(0, i)), T(s.slice(i)), FIM, DONE])); assert.equal(r.texto, 'Resposta com <think> citado', 'corte ' + i); assert.equal(r.pensamento.trim(), 'plano A', 'corte ' + i); }
  const { r } = await falar('together', 'x/r1', sse([...s].map(c => T(c)).concat(FIM, DONE))); assert.equal(r.texto, 'Resposta com <think> citado'); assert.equal(r.pensamento.trim(), 'plano A');
  const y = await falar('together', 'x/r1', sse([T('<b'), T('>oi'), FIM, DONE])); assert.equal(y.r.texto, '<boi'.slice(0, 2) + '>oi');
});
await t('raciocínio: ligar e desligar em cada provedor', async () => {
  const corpo = async (p, m, v) => (await falar(p, m, sse([T('ok'), FIM, DONE]), { params: { raciocinio: v } })).c;
  let c = await corpo('deepseek', 'deepseek-flash', 'none'); assert.deepEqual(c.thinking, { type: 'disabled' }); assert(!c.reasoning_effort);
  c = await corpo('deepseek', 'deepseek-flash', 'medium'); assert.deepEqual(c.thinking, { type: 'enabled' }); assert(['low', 'high'].includes(c.reasoning_effort));
  c = await corpo('deepseek', 'deepseek-flash', 'auto'); assert(!('thinking' in c) && !('reasoning_effort' in c)); assert.equal(pedidos[0].url, 'https://api.deepseek.com/chat/completions');
  c = await corpo('openrouter', 'x-ai/grok-4.7', 'alto'); assert.deepEqual(c.reasoning, { effort: 'high' }); assert(!c.stream_options);
  c = await corpo('qwen', 'qwen4-max', 'none'); assert.equal(c.enable_thinking, false); c = await corpo('qwen', 'qwen4-max', 'low'); assert.equal(c.enable_thinking, true);
  c = await corpo('together', 'moonshotai/Kimi-K3', 'none'); assert.deepEqual(c.reasoning, { enabled: false }); c = await corpo('together', 'openai/gpt-oss-120b', 'low'); assert.equal(c.reasoning_effort, 'low');
  c = await corpo('zai', 'glm-4.7-flash', 'none'); assert.deepEqual(c.thinking, { type: 'disabled' }); c = await corpo('zai', 'glm-5.4', 'none'); assert.equal(c.reasoning_effort, 'low');
  c = await corpo('moonshot', 'kimi-k3', 'medium'); assert(['low', 'high'].includes(c.reasoning_effort)); c = await corpo('mistral', 'mistral-large-4', 'none'); assert.equal(c.reasoning_effort, 'low'); assert(!c.stream_options);
  c = await corpo('xai', 'grok-4.7', 'max'); assert.equal(c.reasoning_effort, 'xhigh'); c = await corpo('cohere', 'command-a-03-2025', 'high'); assert(!('reasoning_effort' in c));
});
await t('OpenRouter: um raciocínio só, imagem, citação, custo real, busca, PDF', async () => {
  const det = x => D({ model: 'real/modelo', choices: [{ delta: { reasoning: x, reasoning_details: [{ type: 'reasoning.text', text: x }] } }] });
  const linhas = [': OPENROUTER PROCESSING', det('pen'), det('sei'), D({ choices: [{ delta: { reasoning_details: [{ type: 'reasoning.encrypted', data: 'zzz' }] } }] }), T('Oi'), D({ choices: [{ delta: { annotations: [{ type: 'url_citation', url_citation: { url: 'https://a.com/x', title: 'A', content: 'tre' } }] } }] }), D({ choices: [{ delta: { images: [{ type: 'image_url', image_url: { url: 'data:image/png;base64,QUJD' } }] } }] }), D({ choices: [{ delta: { images: [{ type: 'image_url', image_url: { url: 'data:image/png;base64,QUJD' } }] }, finish_reason: 'stop' }] }), D({ choices: [], usage: { prompt_tokens: 5, completion_tokens: 2, cost: .0012 } }), DONE];
  const { r, ev, c, p } = await falar('openrouter', 'openrouter/free', sse(linhas), { params: { busca: true }, mensagens: [{ papel: 'user', partes: [{ tipo: 'texto', texto: 'veja' }, { tipo: 'arquivo', mime: 'application/pdf', nome: 'x.pdf', dados: 'QQ==' }] }] });
  assert.equal(r.pensamento, 'pensei'); assert.equal(r.modelo, 'real/modelo'); assert.equal(r.uso.custo, .0012); assert.deepEqual({ ...r.fontes[0] }, { titulo: 'A', url: 'https://a.com/x', trecho: 'tre' }); assert.equal(ev.filter(e => e.tipo === 'imagem').length, 1);
  assert.equal(c.tools[0].type, 'openrouter:web_search'); assert.equal(c.plugins[0].pdf.engine, 'cloudflare-ai'); assert.equal(c.messages[0].content[1].file.filename, 'x.pdf'); assert.equal(p.cab['X-Title'], 'Murmelyn'); assert.equal(p.cab['HTTP-Referer'], 'https://teste.local');
});
await t('Mistral: conteúdo em lista e imagem como texto', async () => {
  const { r, c } = await falar('mistral', 'mistral-large-4', sse([D({ choices: [{ delta: { content: [{ type: 'thinking', thinking: [{ type: 'text', text: 'hm' }] }] } }] }), D({ choices: [{ delta: { content: [{ type: 'thinking', thinking: [{ type: 'text', text: '!' }], closed: true }, { type: 'text', text: 'Sim' }] } }] }), T(' claro', { finish_reason: 'length' }), DONE]), { mensagens: [{ papel: 'user', partes: [IMG] }] });
  assert.equal(r.texto, 'Sim claro'); assert.equal(r.pensamento, 'hm!'); assert.equal(r.fim, 'tamanho'); assert.equal(c.messages[0].content[0].image_url, 'data:image/png;base64,QUJD');
});
await t('Mistral: busca pela API de conversas e volta sem busca se falhar', async () => {
  const { r, ev, c } = await falar('mistral', 'mistral-large-4', sse(['event: tool.execution.started\ndata: {"type":"tool.execution.started","name":"web_search","arguments":"{\\"query\\":\\"tempo\\"}"}', D({ type: 'message.output.delta', content: 'Sol' }), D({ type: 'message.output.delta', content: { type: 'tool_reference', title: 'T', url: 'https://t.com' } }), D({ type: 'conversation.response.done', usage: { prompt_tokens: 3, completion_tokens: 1 } })]), { params: { busca: true } });
  assert(pedidos[0].url.endsWith('/conversations')); assert.equal(c.store, false); assert.equal(r.texto, 'Sol'); assert.equal(r.fontes[0].url, 'https://t.com'); assert.equal(ev.find(e => e.tipo === 'busca').consulta, 'tempo'); assert.equal(r.uso.entrada, 3);
  const y = await falar('mistral', 'mistral-5-nano', p => p.url.endsWith('/conversations') ? json({ message: 'model not allowed', type: 'x', code: '1' }, 400) : sse([T('sem'), FIM, DONE]), { params: { busca: true } }); assert.equal(y.r.texto, 'sem'); assert(y.ev.some(e => /sem buscar/.test(e.texto)));
});
await t('DeepSeek: busca, histórico, uso, saldo', async () => {
  const hist = p => [...U, { papel: 'assistant', partes: [{ tipo: 'texto', texto: 'olá' }], pensamento: p }, { papel: 'user', partes: [{ tipo: 'texto', texto: 'e hoje?' }] }];
  const linhas = [D({ choices: [{ delta: {}, server_tool_event: { type: 'call_started', action: { type: 'search', queries: ['tempo hoje'] } } }] }), D({ choices: [{ delta: {}, server_tool_event: { type: 'call_completed', sources: [{ url: 'https://s.com', title: 'S', snippet: 'z' }] } }] }), D({ choices: [{ delta: { reasoning_content: 'a' } }] }), T('Sol'), D({ choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 10, prompt_cache_hit_tokens: 4, completion_tokens: 3 } }), DONE];
  let x = await falar('deepseek', 'deepseek-flash', () => sse(linhas), { params: { busca: true }, mensagens: hist('') });
  assert.equal(x.c.tools.length, 2); assert.equal(x.c.messages.length, 1); assert(x.c.messages[0].content.includes('olá')); assert.equal(x.ev.find(e => e.tipo === 'busca').consulta, 'tempo hoje'); assert.equal(x.r.fontes[0].url, 'https://s.com'); assert.equal(x.r.uso.cache, 4);
  x = await falar('deepseek', 'deepseek-flash', () => sse(linhas), { params: { busca: true }, mensagens: hist('pensei') }); assert.equal(x.c.messages[1].reasoning_content, 'pensei');
  x = await falar('deepseek', 'deepseek-flash', () => sse(linhas), { mensagens: hist('pensei') }); assert(!('reasoning_content' in x.c.messages[1])); assert(!x.c.tools);
  x = await falar('deepseek', 'deepseek-v4-pro', () => sse(linhas), { params: { busca: true } }); assert(!x.c.tools); assert(x.ev.some(e => e.tipo === 'aviso'));
  responder = () => json({ is_available: true, balance_infos: [{ currency: 'CNY', total_balance: '0.00' }, { currency: 'USD', total_balance: '12.34', granted_balance: '0.00' }] }); const s = await P.saldo('deepseek'); assert.equal(s.valor, 12.34); assert.equal(s.moeda, 'USD');
  responder = () => json({}, 500); assert.equal(await P.saldo('deepseek'), null); assert.equal(await P.saldo('groq'), null);
});
await t('xAI: host novo cai para o antigo, lembra, e busca pela API de respostas', async () => {
  let x = await falar('xai', 'grok-4.7', p => { if (p.url.includes('api.grok.com')) throw new TypeError('Failed to fetch'); return sse([D({ choices: [{ delta: { reasoning_content: 'r' } }] }), T('oi'), D({ choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 35, completion_tokens_details: { reasoning_tokens: 20 } } }), DONE]); });
  assert.deepEqual(pedidos.map(p => new URL(p.url).host), ['api.grok.com', 'api.x.ai']); assert.equal(x.r.uso.saida, 25);
  x = await falar('xai', 'grok-4.7', sse([D({ type: 'response.output_text.delta', delta: 'Achei [[1]](https://n.com)' }), D({ type: 'response.output_item.done', item: { type: 'web_search_call', action: { query: 'q1' } } }), D({ type: 'response.completed', response: { error: null, usage: { input_tokens: 9, output_tokens: 3 }, output: [{ content: [{ text: 'x', annotations: [{ type: 'url_citation', url: 'https://n.com/a', title: '1' }] }] }] } })]), { params: { busca: true, raciocinio: 'low' }, sistema: 's' });
  assert.equal(pedidos[0].url, 'https://api.x.ai/v1/responses'); assert.equal(x.c.instructions, 's'); assert.deepEqual(x.c.reasoning, { effort: 'low' }); assert.equal(x.r.fontes[0].titulo, 'n.com'); assert.equal(x.r.uso.entrada, 9); assert.equal(x.ev.find(e => e.tipo === 'busca').consulta, 'q1');
});
await t('parâmetro recusado: tira, repete uma vez e lembra', async () => {
  const resp = p => 'temperature' in p.corpo ? json({ error: { message: "Unsupported value: 'temperature' does not support 0.2 with this model.", type: 'invalid_request_error', param: 'temperature', code: 'unsupported_value' } }, 400) : sse([T('ok'), FIM, DONE]);
  let x = await falar('fireworks', 'm1', resp, { params: { temperatura: .2 } }); assert.equal(x.r.texto, 'ok'); assert.equal(pedidos.length, 2);
  x = await falar('fireworks', 'm1', resp, { params: { temperatura: .9 } }); assert.equal(pedidos.length, 1);
  x = await falar('cohere', 'm2', p => p.corpo.max_tokens ? json({ error: { message: "Unsupported parameter: 'max_tokens' is not supported with this model. Use 'max_completion_tokens' instead." } }, 400) : sse([T('ok'), FIM, DONE]), { params: { maxTokens: 77 } }); assert.equal(pedidos[1].corpo.max_completion_tokens, 77);
  const e = await falha(() => falar('fireworks', 'm3', () => json({ error: { message: 'stream_options not allowed' } }, 400)), 'formato'); assert.equal(pedidos.length, 2); assert(e.detalhe.includes('stream_options'));
  await falha(() => falar('fireworks', 'm4', () => json({ error: { message: 'algo sem nome' } }, 400)), 'formato'); assert.equal(pedidos.length, 1);
});
await t('erros HTTP viram códigos certos', async () => {
  const casos = [['groq', 401, { error: { message: 'Invalid API Key', code: 'invalid_api_key' } }, 'chave'], ['mistral', 401, { detail: 'Invalid API Key' }, 'chave'], ['xai', 400, { error: 'Incorrect API key provided: xai-se***05', code: 'x' }, 'chave'], ['deepseek', 402, { error: { message: 'Insufficient Balance' } }, 'saldo'], ['openai', 429, { error: { message: 'You exceeded your current quota', code: 'insufficient_quota', type: 'insufficient_quota' } }, 'saldo'], ['openai', 429, { error: { message: 'x', code: 'project_spend_limit_exceeded' } }, 'saldo'],
    ['gemini', 429, [{ error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'You exceeded your current quota, please check your plan and billing details', details: [{ retryDelay: '37s' }] } }], 'limite'], ['gemini', 400, { error: { code: 400, status: 'INVALID_ARGUMENT', message: 'API key not valid. Please pass a valid API key.' } }, 'chave'], ['openrouter', 404, { error: { code: 404, message: 'No endpoints found for x' } }, 'modelo'], ['openrouter', 403, { error: { code: 403, message: 'Input was flagged by moderation' } }, 'filtro'], ['groq', 413, { error: { message: 'Request too large for model on tokens per minute (TPM): Limit 8000' } }, 'limite'],
    ['mistral', 400, { message: 'Prompt contains 9 tokens, too many tokens', code: '3051' }, 'contexto'], ['openai', 400, { error: { code: 'context_length_exceeded', message: 'maximum context length is' } }, 'contexto'], ['anthropic', 529, { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }, 'servidor'], ['anthropic', 400, { type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API' } }, 'saldo'], ['cohere', 403, { message: 'no' }, 'permissao'], ['cohere', 500, null, 'servidor'], ['groq', 418, { a: 1 }, 'desconhecido'], ['mistral', 422, { detail: [{ loc: ['body', 'x'], msg: 'extra' }] }, 'formato']];
  for (const [id, st, corpo, cod] of casos) { const e = await X.erroDaResposta(id, corpo ? json(corpo, st) : new Response('<html>', { status: st })); assert.equal(e.codigo, cod, id + ' ' + st + ' ' + e.mensagem); assert.equal(e.status, st); assert(!/[—!]/.test(e.mensagem)); }
  assert.equal((await X.erroDaResposta('gemini', json(casos[6][2], 429))).esperar, 37); assert.equal((await X.erroDaResposta('groq', json({}, 429, { 'retry-after': '12' }))).esperar, 12);
  assert.equal((await X.erroDaResposta('groq', json({ error: { message: 'Rate limit reached. Please try again in 2m59.5s.' } }, 429))).esperar, 180); assert.equal((await X.erroDaResposta('groq', json({ error: { message: 'Please try again in 7.66s' } }, 429))).esperar, 8);
  assert(/hoje/.test((await X.erroDaResposta('openrouter', json({ error: { code: 429, message: 'Rate limit exceeded: free-models-per-day' } }, 429))).mensagem));
});
await t('erro dentro de um 200 guarda o que já chegou', async () => {
  const e = await falha(() => falar('openrouter', 'a/b', () => sse([T('metade'), D({ error: { code: 502, message: 'Provider returned error' }, choices: [{ delta: { content: '' }, finish_reason: 'error' }] })])), 'servidor'); assert.equal(e.parcial.texto, 'metade'); assert.equal(pedidos.length, 1);
  await falha(() => falar('groq', 'openai/gpt-oss-120b', () => sse([DONE])), 'servidor'); assert.equal(pedidos.length, 3);
  const c = await falha(() => falar('groq', 'openai/gpt-oss-120b', () => sse([D({ choices: [{ delta: { reasoning: 'x' }, finish_reason: 'length' }] }), DONE])), 'formato'); assert(/tamanho/.test(c.mensagem));
});
await t('repete só antes da primeira letra', async () => {
  let k = 0; let x = await falar('groq', 'openai/gpt-oss-120b', () => k++ < 1 ? json({ error: { message: 'overloaded' } }, 503) : sse([T('foi'), FIM, DONE])); assert.equal(x.r.texto, 'foi'); assert.equal(pedidos.length, 2); assert(x.ev.some(e => /Tentando de novo/.test(e.texto)));
  await falha(() => falar('groq', 'openai/gpt-oss-120b', () => json({ error: { message: 'x' } }, 503), { params: { semRepetir: true } }), 'servidor'); assert.equal(pedidos.length, 1);
  await falha(() => falar('groq', 'openai/gpt-oss-120b', () => json({ error: { message: 'x', code: 'invalid_api_key' } }, 401)), 'chave'); assert.equal(pedidos.length, 1);
});
await t('cancelar antes, durante e com texto parcial', async () => {
  const c = new AbortController(); let e = null; const ev = [];
  const p = falha(() => falar('groq', 'openai/gpt-oss-120b', () => new Response(new ReadableStream({ start(k) { k.enqueue(new TextEncoder().encode(T('par') + '\n\n')); } })), { sinal: c.signal, aoEvento: x => { ev.push(x); if (x.tipo === 'texto') setTimeout(() => c.abort(), 5); } }), 'cancelado'); e = await p; assert.equal(e.parcial.texto, 'par');
  await falha(() => falar('groq', 'openai/gpt-oss-120b', () => sse([DONE]), { sinal: c.signal }), 'cancelado');
  const d = new AbortController(); setTimeout(() => d.abort(), 10); await falha(() => falar('groq', 'openai/gpt-oss-120b', () => new Promise(() => {}), { sinal: d.signal }), 'cancelado');
  await falha(() => X.pedir('https://x.com', { provId: 'groq', primeiro: 15 }), 'servidor');
});
await t('rede: honesto sobre CORS, fora do ar, offline e local', async () => {
  const cai = p => { if (p.modo === 'no-cors') return new Response(''); throw new TypeError('Failed to fetch'); };
  let e = await falha(() => falar('cerebras', 'gpt-oss-120b', cai), 'rede'); assert(/não deixou ler/.test(e.mensagem) && /chave errada/.test(e.mensagem)); const sonda = pedidos.find(p => p.modo === 'no-cors'); assert(sonda && !JSON.stringify(sonda.cab).includes('segredo') && !sonda.corpo);
  e = await falha(() => falar('cerebras', 'gpt-oss-120b', () => { throw new TypeError('Failed to fetch'); }), 'rede'); assert(/Não consegui chegar/.test(e.mensagem));
  e = await falha(() => falar('nvidia', 'qwen/qwen4-35b-a3b', cai), 'rede'); assert(/OpenRouter/.test(e.mensagem) && /proxy/.test(e.mensagem));
  e = await falha(() => falar('ollama', 'llama3', cai), 'rede'); assert(/está ligado/.test(e.mensagem)); assert(/OLLAMA_ORIGINS "https:\/\/teste.local"/.test(e.detalhe)); assert(!/ORIGINS="?null/.test(e.detalhe)); assert.equal(pedidos[0].opts.targetAddressSpace, 'loopback');
  e = await falha(() => falar('lmstudio', 'x', () => { throw new TypeError('x'); }), 'rede'); assert(/Não encontrei o LM Studio/.test(e.mensagem) && /--cors/.test(e.detalhe));
  Object.defineProperty(w.navigator, 'onLine', { value: false, configurable: true }); await falha(() => falar('groq', 'openai/gpt-oss-120b', cai), 'offline'); assert.equal(pedidos.length, 0);
  const l = await falar('ollama', 'llama3', sse([T('local'), FIM, DONE])); assert.equal(l.r.texto, 'local'); assert.equal(l.r.uso, null); Object.defineProperty(w.navigator, 'onLine', { value: true, configurable: true });
});
await t('a chave nunca aparece em erro', async () => {
  for (const [id, k] of Object.entries(CHAVES)) { if (id === 'openai') continue; const m = P.get(id).modelosReserva[0].id;
    for (const r of [() => json({ error: { message: 'bad key ' + k + ' Bearer ' + k } }, 401), () => { throw new TypeError('falhou ' + k); }, () => sse([D({ error: { message: 'eco ' + k } })]), () => new Response('texto ' + k, { status: 418 })]) { const e = await falha(() => falar(id, m, r, { params: { semRepetir: true } })); assert(!JSON.stringify({ ...e, m: e.message, d: e.detalhe, s: String(e.stack) }).includes(k), id); } }
  const t2 = await P.testar('groq', 'gsk_naogravadaaindaXYZ').then(r => (responder = null, r)).catch(() => null); assert(t2);
  novo(); responder = () => json({ error: { message: 'chave gsk_naogravadaaindaXYZ ruim' } }, 401); const r = await P.testar('groq', 'gsk_naogravadaaindaXYZ'); assert(!r.ok); assert.equal(r.erro.codigo, 'chave'); assert(!JSON.stringify(r.erro).includes('naogravada')); assert.equal(CA.chaves.get('groq'), CHAVES.groq);
});
await t('testar: chave trocada, estranha ou da Kimi Code não sai daqui', async () => {
  novo(); responder = () => json({ data: [] }); for (const [id, k] of [['mistral', 'gsk_abcdefghijk'], ['moonshot', 'sk-kimi-abcdefgh'], ['groq', 'gsk_ação1234567'], ['groq', '']]) { CA.chaves.get(id); const r = await P.testar(id, k); assert(!r.ok, id); assert.equal(r.erro.codigo, 'chave'); } assert.equal(pedidos.length, 0);
});
await t('modelos: OpenRouter, cache de 24 h, troca de chave', async () => {
  const lista = { data: [{ id: 'a/barato:free', name: 'A: Barato (free)', created: Date.now() / 1000 - 86400, context_length: 128000, architecture: { input_modalities: ['text', 'image', 'file'], output_modalities: ['text'] }, pricing: { prompt: '0', completion: '0' }, supported_parameters: ['tools', 'reasoning'], reasoning: { mandatory: false, supported_efforts: ['high', 'low'] }, top_provider: { max_completion_tokens: 8000 } }, { id: 'b/caro', name: 'B: Caro', context_length: 1000, architecture: { input_modalities: ['text'], output_modalities: ['text'] }, pricing: { prompt: '0.000002', completion: '0.00001', input_cache_read: '0.0000002' }, supported_parameters: [] }, { id: 'c/desenho', name: 'C', architecture: { input_modalities: ['text'], output_modalities: ['image'] }, pricing: {} }, { id: 'openrouter/auto', name: 'Auto', pricing: { prompt: '-1', completion: '-1' } }, { id: 'd/fala-tts', name: 'D', architecture: { output_modalities: ['audio'] } }] };
  novo(); responder = () => json(lista); let l = await P.modelos('openrouter', { atualizar: true }); assert.equal(l.origem, 'vivo'); assert(l.some(m => m.id === 'openrouter/free'));
  const a = l.find(m => m.id === 'a/barato:free'); assert(a.gratis && a.ve && a.pdf && a.novo && a.pensa); assert.equal(a.nome, 'Barato (grátis)'); assert.deepEqual([...a.niveis], ['none', 'low', 'high']);
  const b = l.find(m => m.id === 'b/caro'); assert.equal(b.preco.entrada, 2); assert.equal(b.preco.saida, 10); assert.equal(b.preco.cache, .2); assert(!b.pensa && !b.ve && b.certo); assert.equal(l.find(m => m.id === 'c/desenho').tipo, 'imagem'); assert.equal(l.find(m => m.id === 'openrouter/auto').preco, null); assert(!l.some(m => m.id === 'd/fala-tts'));
  assert.equal(P.custo('openrouter', 'b/caro', { entrada: 1000, cache: 500, saida: 100 }), (500 * 2 + 500 * .2 + 100 * 10) / 1e6); assert.equal(P.custo('openrouter', 'a/barato:free', { entrada: 9, saida: 9 }), 0); assert.equal(P.custo('openrouter', 'openrouter/auto', { entrada: 9, saida: 9 }), null);
  novo(); l = await P.modelos('openrouter'); assert.equal(l.origem, 'cache'); assert.equal(pedidos.length, 0);
  responder = () => json({ error: { message: 'x' } }, 500); l = await P.modelos('openrouter', { atualizar: true }); assert.equal(l.origem, 'cache'); assert.equal(l.erro.codigo, 'servidor'); assert(l.length > 3);
  const x = await falar('openrouter', 'b/caro', sse([T('k'), FIM, DONE]), { params: { busca: true } }); assert.equal(x.c.plugins[0].id, 'web'); assert(!x.c.tools);
  CA.chaves.set('openrouter', CHAVES.openrouter + 'x'); novo(); responder = () => json({ data: [{ id: 'z/novo' }] }); await P.modelos('openrouter'); assert.equal(pedidos.length, 1);
});
await t('modelos: Together, Mistral, xAI, Cerebras, HF, Ollama, LM Studio', async () => {
  const ver = async (id, resp) => { novo(); responder = resp; const l = await P.modelos(id, { atualizar: true }); if (l.erro) throw l.erro; return l; };
  let l = await ver('together', () => json([{ id: 'q/x', type: 'chat', display_name: 'X', context_length: 5, pricing: { input: .15, output: .6 } }, { id: 'q/e', type: 'embedding' }])); assert.equal(l.length, 1); assert.equal(l[0].preco.entrada, .15);
  l = await ver('mistral', () => json([{ id: 'mistral-large-4-0', name: 'mistral-large-4', aliases: ['mistral-large-4'], max_context_length: 1e6, capabilities: { completion_chat: true, vision: true } }, { id: 'mistral-large-4', name: 'mistral-large-4', max_context_length: 1e6, capabilities: { completion_chat: true, vision: true } }, { id: 'voxtral', capabilities: { completion_chat: false } }, { id: 'ministral-8b', name: 'ministral-8b', capabilities: { completion_chat: true } }])); assert.deepEqual(l.map(m => m.id), ['mistral-large-4', 'ministral-8b']);
  l = await ver('xai', p => p.url.endsWith('/language-models') ? json({ models: [{ id: 'grok-4.7', input_modalities: ['text', 'image'] }] }) : json({ data: [{ id: 'grok-4.7', context_length: 500000, prompt_text_token_price: 20000, completion_text_token_price: 60000 }, { id: 'grok-imagine-image' }] })); assert.equal(l.length, 1); assert.equal(l[0].preco.entrada, 2); assert(l[0].preco.longo && l[0].ve);
  assert.equal(P.custo('xai', 'grok-4.7', { entrada: 300000, saida: 0 }), 300000 * 4 / 1e6);
  l = await ver('cerebras', p => p.url.includes('/public/') ? json({ data: [{ id: 'gpt-oss-120b', name: 'x', capabilities: { vision: false, reasoning: true, tools: true }, pricing: { prompt: '0.00000035', completion: '0.00000075' } }] }) : json({ data: [{ id: 'gpt-oss-120b' }] })); assert.equal(l[0].preco.entrada, .35); assert(!pedidos[1].cab.Authorization);
  l = await ver('huggingface', () => json({ data: [{ id: 'o/m', architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] }, providers: [{ provider: 'p', status: 'live', context_length: 9, pricing: { input: .1, output: .2 } }] }] })); assert.equal(l[0].ctx, 9); assert(l[0].ve);
  l = await ver('ollama', p => p.url.endsWith('/api/tags') ? json({ models: [{ name: 'gemma3:4b', size: 5 }, { name: 'nomic-embed-text' }] }) : json(p.corpo.model.startsWith('nomic') ? { capabilities: ['embedding'] } : { capabilities: ['completion', 'vision'], model_info: { 'gemma3.context_length': 131072 } })); assert.equal(l.length, 1); assert(l[0].ve && l[0].gratis); assert.equal(l[0].ctx, 131072);
  l = await ver('lmstudio', p => p.url.includes('/api/v0') ? json({ error: 'Unexpected endpoint' }) : json({ data: [{ id: 'qwen3-8b' }] })); assert.equal(l[0].id, 'qwen3-8b');
});
await t('testar conecta local; OpenRouter confere a chave de verdade; saldo', async () => {
  responder = () => json({ data: [{ id: 'q' }] }); const r = await P.testar('lmstudio'); assert(r.ok); assert(P.conectados().some(d => d.id === 'lmstudio')); P.desligar('lmstudio'); assert(!P.conectados().some(d => d.id === 'lmstudio'));
  novo(); responder = p => p.url.endsWith('/key') ? json({ error: { code: 401, message: 'User not found.' } }, 401) : json({ data: [{ id: 'a/b' }] }); const o = await P.testar('openrouter', 'sk-or-v1-errada000'); assert(!o.ok); assert.equal(o.erro.codigo, 'chave');
  responder = () => json({ data: { usage: 1.5, limit_remaining: 3.5, free_model_daily_requests: { used: 2, limit: 50 } } }); const s = await P.saldo('openrouter'); assert.equal(s.valor, 3.5); assert(/2 de 50/.test(s.detalhe));
});
await t('personalizado: guarda sem segredo, usa, conserta /v1, apaga', async () => {
  const d = P.salvarPersonalizado({ nome: 'Meu Servidor', base: 'https://ia.exemplo.com/v1/chat/completions/', chave: 'chave-super-secreta', cabecalhos: { 'X-Time': 'a', 'X-Api-Token': 'token-escondido' }, modelos: 'modelo-1, modelo-2', proxy: 'https://px.dev/?u={url}' });
  const guardado = JSON.stringify(P.personalizados()); assert(!/super-secreta|token-escondido/.test(guardado)); assert.equal(d.base, 'https://ia.exemplo.com/v1'); assert(P.conectados().some(x => x.id === d.id));
  const x = await falar(d.id, 'modelo-1', sse([T('oi'), FIM, DONE]), { params: { raciocinio: 'low' } }); assert.equal(x.p.url, 'https://px.dev/?u=' + encodeURIComponent('https://ia.exemplo.com/v1/chat/completions')); assert.equal(x.p.cab['X-Api-Token'], 'token-escondido'); assert.equal(x.p.cab['X-Time'], 'a'); assert.equal(x.c.reasoning_effort, 'low');
  const e = await falha(() => falar(d.id, 'modelo-1', () => json({ error: { message: 'token-escondido chave-super-secreta' } }, 401)), 'chave'); assert(!/escondido|secreta/.test(e.detalhe));
  responder = () => json({ error: { message: 'x' } }, 500); const l = await P.modelos(d.id); assert.deepEqual(l.map(m => m.id), ['modelo-1', 'modelo-2']);
  P.salvarPersonalizado({ id: d.id, nome: 'Outro' }); assert.equal(P.get(d.id).nome, 'Outro'); assert.equal(P.get(d.id).cabecalhosExtras['X-Time'], 'a');
  const s = P.salvarPersonalizado({ nome: 'Sem v1', base: '192.168.0.9:8080', semChave: true }); assert.equal(s.base, 'http://192.168.0.9:8080'); assert.equal(s.cors, 'local'); responder = p => p.url.includes('/v1/') ? json({ data: [{ id: 'llama' }] }) : json({}, 404); assert((await P.testar(s.id)).ok); assert.equal(P.get(s.id).base, 'http://192.168.0.9:8080/v1');
  assert(P.tirarPersonalizado(d.id)); assert(!P.get(d.id)); assert.equal(CA.chaves.get(d.id), ''); assert(!P.tirarPersonalizado('groq')); P.tirarPersonalizado(s.id);
  for (const b of ['', 'ftp://x.com', 'https://u:s@x.com']) await falha(async () => P.salvarPersonalizado({ nome: 'x', base: b }), 'formato');
});
await t('ajustar endereço; mensagens que se arrumam', async () => {
  P.ajustar('qwen', { base: P.get('qwen').bases[1].base }); assert(P.get('qwen').base.includes('-us.')); P.ajustar('qwen', { base: '' }); assert(P.get('qwen').base.includes('-intl.'));
  const x = await falar('groq', 'qwen/qwen3.8-27b', sse([T('k'), FIM, DONE]), { mensagens: [{ papel: 'user', partes: [{ tipo: 'texto', texto: 'desenhe' }] }, { papel: 'assistant', partes: [IMG] }, { papel: 'user', partes: [{ tipo: 'arquivo', nome: 'n.txt', mime: 'text/plain', texto: 'linha' }] }, { papel: 'user', partes: [{ tipo: 'texto', texto: 'mude' }] }, { papel: 'assistant', partes: [{ tipo: 'texto', texto: 'meio' }] }] });
  assert.deepEqual(x.c.messages.map(m => m.role), ['user', 'assistant', 'user', 'assistant', 'user']); assert.equal(x.c.messages[2].content[0].type, 'image_url'); assert(/Continue/.test(x.c.messages[4].content)); assert.equal(x.c.messages[1].content, '[imagem criada]');
});
await t('preços por data e horário', () => {
  const g = { entrada: 1, saida: 2, mudanca: { em: '2027-01-01', entrada: 3, saida: 4 } }; assert.equal(X.precoAgora(g, new Date('2026-12-30')).entrada, 1); assert.equal(X.precoAgora(g, new Date('2027-01-02')).entrada, 3);
  assert(X.emPico(new Date('2026-12-28T02:00:00Z'))); assert(!X.emPico(new Date('2026-12-28T05:00:00Z'))); assert(!X.emPico(new Date('2026-12-27T02:00:00Z')));
});
await t('gerar imagem pelo OpenRouter', async () => {
  novo(); responder = () => json({ data: [{ b64_json: 'QUJD', media_type: 'image/webp' }] }); const r = await P.gerarImagem({ provId: 'openrouter', modelo: 'c/image', texto: 'gato', tamanho: '16:9' }); assert.equal(r[0].mime, 'image/webp'); assert(pedidos[0].url.endsWith('/images')); assert.equal(pedidos[0].corpo.aspect_ratio, '16:9');
  responder = () => json({ data: [] }); await falha(() => P.gerarImagem({ provId: 'openrouter', modelo: 'c/image', texto: 'gato' }), 'filtro');
});
if (erros.length) { console.error('erros da página', erros); process.exitCode = 1; }
console.log(n + ' grupos passaram'); process.exit();
