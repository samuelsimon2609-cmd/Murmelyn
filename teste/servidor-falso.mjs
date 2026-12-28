// Servidor falso, só para testes. Imita a OpenAI (Responses e chat completions), a Anthropic, o Gemini e os dialetos
// dos provedores compatíveis, com CORS aberto e falhas ligáveis. Nenhum pedido sai deste computador.
//
// Num teste:
//   const s = await iniciar();            // {url, porta, pedidos, regras, usar(modo), fetch, fechar}
//   s.usar('limite'); s.usar('');         // liga e desliga uma falha
//   fetch: troque o fetch da página por s.fetch e os endereços reais caem aqui (https://api.groq.com/... -> url/api.groq.com/...)
// Na mão: node servidor-falso.mjs 8787    e use http://localhost:8787/api.groq.com/openai/v1 como endereço do provedor
//
// O modo também vale por pedido: a chave que termina em "-modo-limite" liga a falha só para ela.
// s.regras guarda tudo que o pedido fez contra a documentação do provedor (campo errado, cabeçalho a mais...).
import http from 'http'; import { pathToFileURL } from 'url';

export const MODOS = {
  chave: 'chave recusada', saldo: 'sem crédito', permissao: 'sem acesso ao modelo', modelo: 'modelo que não existe', contexto: 'conversa grande demais',
  limite: 'limite de ritmo, com tempo de espera', servidor: 'servidor sobrecarregado', filtro: 'resposta barrada no fim', meio: 'erro dentro do fluxo',
  corte: 'conexão derrubada no meio', tamanho: 'cortada no limite de tokens', vazio: 'termina sem escrever nada', picado: 'bytes partidos fora de lugar e linhas CRLF',
  lixo: 'linhas que não são JSON no meio', lento: 'trava depois do primeiro pedaço', html: 'página HTML no lugar da API'
};
/* O que toda resposta boa diz. Tem acento, emoji de dois pares e R$ para pegar erro de codificação. */
export const TEXTO = 'Olá, ação! Açúcar 🍊 custa R$ 5 em São João. Fim.';
export const PENSAMENTO = 'Vou pensar: maçã é fácil.';
export const FONTES = [{ url: 'https://example.com/a', titulo: 'Página A' }, { url: 'https://example.org/b?x=1', titulo: 'Página B' }];
export const CONSULTA = 'preço da laranja';
export const USO = { entrada: 120, cache: 20, saida: 45, raciocinio: 15 };
export const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const PEDACOS = TEXTO.match(/[\s\S]{1,9}(?![\uDC00-\uDFFF])/g), PENSOU = PENSAMENTO.match(/[\s\S]{1,8}/g);

const HOSTS = { 'openrouter.ai': 'openrouter', 'api.groq.com': 'groq', 'api.deepseek.com': 'deepseek', 'api.mistral.ai': 'mistral', 'api.grok.com': 'xai', 'api.x.ai': 'xai', 'api.cerebras.ai': 'cerebras', 'api.together.ai': 'together', 'api.together.xyz': 'together', 'api.fireworks.ai': 'fireworks', 'api.moonshot.ai': 'moonshot', 'api.cohere.ai': 'cohere', 'router.huggingface.co': 'huggingface', 'api.z.ai': 'zai', 'integrate.api.nvidia.com': 'nvidia', 'api.sambanova.ai': 'sambanova', 'localhost:11434': 'ollama', 'localhost:1234': 'lmstudio', 'api.openai.com': 'openai', 'api.anthropic.com': 'anthropic', 'generativelanguage.googleapis.com': 'gemini', 'dashscope-intl.aliyuncs.com': 'qwen' };

/* ---------- erros, cada um no formato do seu dono ---------- */
function erroHttp(quem, modo, modelo) {
  const T = { chave: 401, saldo: 402, permissao: 403, modelo: 404, contexto: 400, limite: 429, servidor: 503 }, s = T[modo]; if (!s) return null;
  const cab = modo === 'limite' ? { 'retry-after': '37' } : {};
  if (quem === 'anthropic') {
    const M = { chave: ['authentication_error', 'invalid x-api-key'], saldo: ['billing_error', 'Your credit balance is too low to access the Anthropic API.'], permissao: ['permission_error', 'Your API key does not have permission to use the specified resource.'], modelo: ['not_found_error', 'model: ' + modelo], contexto: ['invalid_request_error', 'prompt is too long: 1050000 tokens > 1000000 maximum'], limite: ['rate_limit_error', 'This request would exceed your rate limit.'], servidor: ['overloaded_error', 'Overloaded'] }[modo];
    return { s: modo === 'servidor' ? 529 : s, cab, corpo: { type: 'error', error: { type: M[0], message: M[1] }, request_id: 'req_teste' } };
  }
  if (quem === 'gemini') {
    const M = { chave: [400, 'INVALID_ARGUMENT', 'API key not valid. Please pass a valid API key.', [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'API_KEY_INVALID', domain: 'googleapis.com' }]], saldo: [402, 'RESOURCE_EXHAUSTED', 'Your prepaid credit is exhausted.'], permissao: [403, 'PERMISSION_DENIED', 'The caller does not have permission'], modelo: [404, 'NOT_FOUND', `models/${modelo} is not found for API version v1beta, or is not supported for generateContent.`], contexto: [400, 'INVALID_ARGUMENT', 'The input token count (1200000) exceeds the maximum number of tokens allowed (1048576).'], limite: [429, 'RESOURCE_EXHAUSTED', 'You exceeded your current quota, please check your plan and billing details.', [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier', quotaValue: '5' }] }, { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '37s' }]], servidor: [503, 'UNAVAILABLE', 'The model is overloaded. Please try again later.'] }[modo];
    return { s: M[0], cab: {}, corpo: { error: { code: M[0], status: M[1], message: M[2], details: M[3] || [] } } };
  }
  const M = { chave: ['invalid_api_key', 'Incorrect API key provided: sk-te***456.', 'invalid_request_error'], saldo: ['insufficient_quota', 'You exceeded your current quota, please check your plan and billing details.', 'insufficient_quota'], permissao: ['forbidden', 'You do not have permission to use this model.', 'permission_error'], modelo: ['model_not_found', `The model \`${modelo}\` does not exist or you do not have access to it.`, 'invalid_request_error'], contexto: ['context_length_exceeded', "This model's maximum context length is 131072 tokens. However, your messages resulted in 200000 tokens.", 'invalid_request_error'], limite: ['rate_limit_exceeded', 'Rate limit reached. Please try again in 37s.', 'requests'], servidor: ['server_is_overloaded', 'The server is overloaded. Please try again later.', 'service_unavailable_error'] }[modo];
  if (quem === 'mistral') return { s, cab, corpo: modo === 'chave' ? { detail: 'Invalid API Key' } : { message: modo === 'saldo' ? 'Out of credits. Top up your balance to restore access.' : M[1], type: M[2], param: null, code: { saldo: '2308', limite: '1300' }[modo] || '1500', raw_status_code: s } };
  if (quem === 'openrouter') return { s, cab, corpo: { error: { code: s, message: { chave: 'No auth credentials found', saldo: 'Insufficient credits. Add more using https://openrouter.ai/settings/credits' }[modo] || M[1] } } };
  if (quem === 'deepseek' && modo === 'saldo') return { s, cab, corpo: { error: { message: 'Insufficient Balance', type: 'unknown_error', param: null, code: 'invalid_request_error' } } };
  if (quem === 'openai' && modo === 'saldo') return { s: 429, cab, corpo: { error: { message: M[1], type: M[2], param: null, code: M[0] } } };
  return { s, cab, corpo: { error: { message: M[1], type: M[2], param: null, code: M[0] } } };
}
const recusar = (param, message, code = 'unsupported_parameter') => ({ s: 400, cab: {}, corpo: { error: { message, type: 'invalid_request_error', param, code } } });

/* ---------- fluxos: cada um devolve os blocos SSE já escritos ---------- */
const d = o => 'data: ' + JSON.stringify(o), ed = o => 'event: ' + o.type + '\ndata: ' + JSON.stringify(o);

function fluxoResponses(b, modo, quem) {
  const l = [ed({ type: 'response.created', response: { id: 'resp_1', status: 'in_progress' } })], busca = (b.tools || []).some(t => t.type === 'web_search');
  const pensa = b.reasoning && (b.reasoning.summary || quem === 'xai') && b.reasoning.effort !== 'none';
  if (modo === 'vazio') { l.push(ed({ type: 'response.completed', response: { status: 'completed', output: [], usage: usoResp() } })); return l; }
  if (pensa) { l.push(ed({ type: 'response.output_item.added', output_index: 0, item: { type: 'reasoning', id: 'rs_1' } }), ed({ type: 'response.reasoning_summary_part.added', item_id: 'rs_1', summary_index: 0 })); PENSOU.forEach(x => l.push(ed({ type: 'response.reasoning_summary_text.delta', item_id: 'rs_1', summary_index: 0, delta: x }))); l.push(ed({ type: 'response.output_item.done', output_index: 0, item: { type: 'reasoning', id: 'rs_1' } })); }
  if (busca) l.push(ed({ type: 'response.output_item.added', output_index: 1, item: { type: 'web_search_call', id: 'ws_1', status: 'in_progress' } }), ed({ type: 'response.web_search_call.searching', item_id: 'ws_1' }), ed({ type: 'response.output_item.done', output_index: 1, item: { type: 'web_search_call', id: 'ws_1', status: 'completed', action: { type: 'search', queries: [CONSULTA], sources: FONTES.map(f => ({ type: 'url', url: f.url })) } } }));
  l.push(ed({ type: 'response.output_item.added', output_index: 2, item: { type: 'message', id: 'msg_1', role: 'assistant' } }));
  PEDACOS.forEach(x => l.push(ed({ type: 'response.output_text.delta', item_id: 'msg_1', content_index: 0, delta: x })));
  if (busca) FONTES.forEach((f, i) => l.push(ed({ type: 'response.output_text.annotation.added', item_id: 'msg_1', content_index: 0, annotation_index: i, annotation: { type: 'url_citation', url: f.url, title: f.titulo, start_index: 0, end_index: 10 } })));
  l.push(ed({ type: 'response.output_text.done', item_id: 'msg_1', content_index: 0, text: TEXTO }));
  if (modo === 'meio') { l.splice(-4); l.push(ed({ type: 'response.failed', response: { status: 'failed', error: { code: 'server_error', message: 'The server had an error while processing your request.' } } })); return l; }
  const parou = { tamanho: 'max_output_tokens', filtro: 'content_filter' }[modo];
  l.push(parou ? ed({ type: 'response.incomplete', response: { status: 'incomplete', incomplete_details: { reason: parou }, output: [], usage: usoResp() } }) : ed({ type: 'response.completed', response: { id: 'resp_1', status: 'completed', output: [], usage: usoResp() } }));
  return l;
}
const usoResp = () => ({ input_tokens: USO.entrada, input_tokens_details: { cached_tokens: USO.cache }, output_tokens: USO.saida, output_tokens_details: { reasoning_tokens: USO.raciocinio }, total_tokens: USO.entrada + USO.saida });

function fluxoChat(b, modo, quem) {
  const base = { id: 'chat_1', object: 'chat.completion.chunk', model: b.model }, c = (delta, extra) => d({ ...base, choices: [{ index: 0, delta, finish_reason: null, ...extra }], usage: null });
  const l = [], busca = (b.tools || []).some(t => /web_search/.test(t.type)) || (b.plugins || []).some(p => p.id === 'web');
  const nivel = b.reasoning_effort || (b.reasoning && (b.reasoning.effort || (b.reasoning.enabled === false ? 'none' : ''))) || (b.thinking && b.thinking.type === 'disabled' ? 'none' : '') || (b.enable_thinking === false ? 'none' : '');
  if (quem === 'openrouter') l.push(': OPENROUTER PROCESSING');
  l.push(c({ role: 'assistant', content: quem === 'mistral' ? '' : null }));
  if (nivel !== 'none') for (const [i, x] of PENSOU.entries()) {
    if (quem === 'mistral') l.push(c({ content: [{ type: 'thinking', thinking: [{ type: 'text', text: x }] }] }));
    else if (quem === 'openrouter') l.push(c({ content: '', reasoning: x, reasoning_details: [{ type: 'reasoning.text', text: x, index: 0 }] }));
    else if (/groq|cerebras|ollama|lmstudio/.test(quem)) l.push(c({ reasoning: x }));
    else if (quem === 'nvidia') l.push(c({ content: (i ? '' : '<thi') }), c({ content: (i ? '' : 'nk>\n') + x + (i === PENSOU.length - 1 ? '\n</th' : '') }), ...(i === PENSOU.length - 1 ? [c({ content: 'ink>\n\n' })] : []));
    else l.push(c({ reasoning_content: x, content: null }));
  }
  if (busca && quem === 'deepseek') l.push(c({}, { server_tool_event: { type: 'call_started', step: 0, call: 0, action: { type: 'search', queries: [CONSULTA] } } }), c({}, { server_tool_event: { type: 'call_completed', step: 0, call: 0, sources: FONTES.map(f => ({ url: f.url, title: f.titulo, snippet: 'trecho' })) } }));
  if (modo !== 'vazio') PEDACOS.forEach(x => l.push(c({ content: x })));
  if (busca) l.push(c({ content: '', annotations: FONTES.map(f => ({ type: 'url_citation', url_citation: { url: f.url, title: f.titulo, content: 'trecho', start_index: 0, end_index: 5 } })) }));
  if (modo === 'meio') { l.splice(-2); l.push(d(quem === 'openrouter' ? { ...base, error: { code: 502, message: 'Provider returned error' }, choices: [{ index: 0, delta: { content: '' }, finish_reason: 'error' }] } : { error: { message: 'Internal server error', type: 'server_error', code: 500 } })); return l; }
  const usage = { prompt_tokens: USO.entrada, completion_tokens: USO.saida, total_tokens: USO.entrada + USO.saida, completion_tokens_details: { reasoning_tokens: USO.raciocinio }, ...(quem === 'deepseek' ? { prompt_cache_hit_tokens: USO.cache, prompt_cache_miss_tokens: USO.entrada - USO.cache } : { prompt_tokens_details: { cached_tokens: USO.cache } }), ...(quem === 'openrouter' ? { cost: 0.0123 } : {}) };
  const fim = { tamanho: 'length', filtro: 'content_filter' }[modo] || 'stop', pediu = (b.stream_options || {}).include_usage;
  if (/deepseek|mistral/.test(quem)) l.push(d({ ...base, choices: [{ index: 0, delta: { content: '' }, finish_reason: fim }], usage }));
  else { l.push(c({}, { finish_reason: fim })); if (pediu || quem === 'openrouter') l.push(d({ ...base, choices: [], usage })); }
  l.push('data: [DONE]'); return l;
}

function fluxoAnthropic(b, modo) {
  const t = b.thinking || {}, pensa = t.type !== 'disabled' && t.type !== 'between_tools' && t.display === 'summarized', busca = (b.tools || []).some(x => /^web_search/.test(x.type));
  const l = [ed({ type: 'message_start', message: { id: 'msg_1', type: 'message', role: 'assistant', model: b.model, content: [], stop_reason: null, usage: { input_tokens: USO.entrada - USO.cache, cache_read_input_tokens: USO.cache, cache_creation_input_tokens: 0, output_tokens: 1 } } }), ed({ type: 'ping' })];
  let i = 0; const bloco = (ini, deltas) => { l.push(ed({ type: 'content_block_start', index: i, content_block: ini })); deltas.forEach(x => l.push(ed({ type: 'content_block_delta', index: i, delta: x }))); l.push(ed({ type: 'content_block_stop', index: i })); i++; };
  if (pensa) bloco({ type: 'thinking', thinking: '', signature: '' }, [{ type: 'thinking_delta', thinking: '' }, ...PENSOU.map(x => ({ type: 'thinking_delta', thinking: x })), { type: 'signature_delta', signature: 'abc' }]);
  if (busca) { bloco({ type: 'server_tool_use', id: 'srv_1', name: 'web_search', input: {} }, [{ type: 'input_json_delta', partial_json: '{"que' }, { type: 'input_json_delta', partial_json: 'ry":"' + CONSULTA + '"}' }]); bloco({ type: 'web_search_tool_result', tool_use_id: 'srv_1', content: FONTES.map(f => ({ type: 'web_search_result', url: f.url, title: f.titulo, encrypted_content: 'x' })) }, []); }
  if (modo !== 'vazio') bloco({ type: 'text', text: '' }, [...PEDACOS.map(x => ({ type: 'text_delta', text: x })), ...(busca ? FONTES.map(f => ({ type: 'citations_delta', citation: { type: 'web_search_result_location', url: f.url, title: f.titulo, cited_text: 'trecho', encrypted_index: 'x' } })) : [])]);
  if (modo === 'meio') { l.splice(-3); l.push(ed({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } })); return l; }
  l.push(ed({ type: 'message_delta', delta: { stop_reason: { tamanho: 'max_tokens', filtro: 'refusal' }[modo] || 'end_turn', stop_sequence: null }, usage: { output_tokens: USO.saida, output_tokens_details: { thinking_tokens: USO.raciocinio } } }), ed({ type: 'message_stop' }));
  return l;
}

function fluxoGemini(b, modo) {
  const cfg = b.generationConfig || {}, busca = (b.tools || []).some(t => t.googleSearch || t.google_search), c = (parts, extra) => d({ candidates: [{ index: 0, content: { role: 'model', parts }, ...extra }], modelVersion: 'x' });
  const l = [], usageMetadata = { promptTokenCount: USO.entrada, cachedContentTokenCount: USO.cache, candidatesTokenCount: USO.saida - USO.raciocinio, thoughtsTokenCount: USO.raciocinio, totalTokenCount: USO.entrada + USO.saida };
  if ((cfg.responseModalities || []).includes('IMAGE')) return [c([{ text: 'Pronto.' }, { inlineData: { mimeType: 'image/png', data: PNG } }]), d({ candidates: [{ finishReason: 'STOP' }], usageMetadata })];
  if (cfg.thinkingConfig && cfg.thinkingConfig.includeThoughts) PENSOU.forEach(x => l.push(c([{ text: x, thought: true }])));
  if (modo !== 'vazio') PEDACOS.forEach(x => l.push(c([{ text: x }])));
  if (busca) { const fim = Buffer.byteLength(TEXTO.slice(0, TEXTO.indexOf('!') + 1)); l.push(c([], { groundingMetadata: { webSearchQueries: [CONSULTA], groundingChunks: FONTES.map(f => ({ web: { uri: f.url, title: f.titulo } })), groundingSupports: [{ segment: { startIndex: 0, endIndex: fim, text: 'Olá, ação!' }, groundingChunkIndices: [0, 1] }] } })); }
  if (modo === 'meio') { l.splice(-2); l.push(d({ error: { code: 503, message: 'The model is overloaded.', status: 'UNAVAILABLE' } })); return l; }
  l.push(d({ candidates: [{ index: 0, finishReason: { tamanho: 'MAX_TOKENS', filtro: 'SAFETY' }[modo] || 'STOP' }], usageMetadata })); return l;
}

/* ---------- listas de modelos ---------- */
const LISTAS = {
  openai: ['gpt-6.3-astra', 'gpt-6.2-sol', 'gpt-6-luna', 'gpt-image-2.6-flare', 'gpt-realtime-2.1', 'text-embedding-3-large', 'whisper-1', 'gpt-transcribe'], groq: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b', 'whisper-large-v3-turbo', 'canopylabs/orpheus-v1-english'], deepseek: ['deepseek-flash', 'deepseek-v4-pro'], xai: ['grok-4.7', 'grok-4.3'], cerebras: ['gpt-oss-120b', 'qwen-3.8-27b'],
  together: ['openai/gpt-oss-120b', 'moonshotai/Kimi-K3'], fireworks: ['accounts/fireworks/models/kimi-k3'], moonshot: ['kimi-k3.1-pro', 'kimi-k3'], cohere: ['command-a-plus-05-2026', 'embed-v4.0'], huggingface: ['openai/gpt-oss-120b'], zai: ['glm-5.4', 'glm-5.3-flash'], nvidia: ['qwen/qwen4-35b-a3b'], sambanova: ['gpt-oss-120b'], ollama: ['qwen3:8b'], lmstudio: ['openai/gpt-oss-20b'], qwen: ['qwen4-max', 'qwen3.8-flash'], mistral: ['mistral-large-4', 'mistral-embed'], openrouter: ['openrouter/free', 'google/gemini-3.8-flash', 'openai/gpt-6-sol']
};
function lista(quem) {
  if (quem === 'anthropic') return { data: [['claude-opus-5-6', 1e6, 128000], ['claude-haiku-4-5', 2e5, 64000]].map(([id, c, m]) => ({ type: 'model', id, display_name: id, created_at: '2026-10-01T00:00:00Z', max_input_tokens: c, max_tokens: m, capabilities: { image_input: { supported: true }, thinking: { supported: true }, server_tools: { web_search: { supported: true } } } })), has_more: false, first_id: 'a', last_id: 'b' };
  if (quem === 'gemini') return { models: [['gemini-helium', ['generateContent', 'countTokens'], true], ['gemini-3.5-flash-lite', ['generateContent'], true], ['gemini-nano-banana-3', ['generateContent']], ['gemini-live-1', ['bidiGenerateContent']], ['gemini-embedding-001', ['embedContent']]].map(([n, g, t]) => ({ name: 'models/' + n, displayName: n, inputTokenLimit: 1048576, outputTokenLimit: 65536, supportedGenerationMethods: g, thinking: !!t })) };
  const l = (LISTAS[quem] || ['modelo-teste']).map(id => ({ id, object: 'model', created: 1790000000, owned_by: 'teste', ...(quem === 'openrouter' ? { name: 'Teste: ' + id, context_length: 1e6, architecture: { input_modalities: ['text', 'image', 'file'], output_modalities: ['text'] }, pricing: { prompt: id.endsWith('free') ? '0' : '0.000001', completion: id.endsWith('free') ? '0' : '0.000005' }, supported_parameters: ['tools', 'reasoning'], top_provider: {} } : {}), ...(quem === 'together' ? { type: 'chat', context_length: 131072, pricing: { input: .3, output: .6 } } : {}), ...(quem === 'mistral' ? { max_context_length: 1e6, capabilities: { completion_chat: !/embed/.test(id), vision: true } } : {}), ...(quem === 'openai' ? { shutdown_date: null } : {}) }));
  return quem === 'together' ? l : { object: 'list', data: l };
}

/* ---------- conferência do pedido contra a documentação ---------- */
const CAB_COMUNS = /^(host|connection|accept|accept-language|accept-encoding|user-agent|sec-fetch-mode|content-length|content-type|authorization|transfer-encoding|origin|referer|x-real-host)$/;
function conferir(quem, tipo, req, b, falta) {
  const extra = Object.keys(req.headers).filter(h => !CAB_COMUNS.test(h));
  const pode = { anthropic: /^(x-api-key|anthropic-)/, gemini: /^x-goog-api-key$/, openrouter: /^(http-referer|x-title)$/ }[quem];
  extra.filter(h => !(pode && pode.test(h))).forEach(h => falta('cabeçalho a mais: ' + h));
  if (!b) return null;
  if (tipo === 'messages') {
    if (req.headers['anthropic-dangerous-direct-browser-access'] !== 'true') falta('faltou anthropic-dangerous-direct-browser-access');
    if (!req.headers['anthropic-version']) return { s: 400, cab: {}, corpo: { type: 'error', error: { type: 'invalid_request_error', message: 'anthropic-version: header is required' } } };
    const nao = m => ({ s: 400, cab: {}, corpo: { type: 'error', error: { type: 'invalid_request_error', message: m } } });
    if (!b.max_tokens) return nao('max_tokens: Field required');
    for (const k of ['temperature', 'top_p', 'top_k']) if (k in b) return nao(k + ': not supported in this API version');
    if (!b.messages.length || b.messages[b.messages.length - 1].role !== 'user') return nao('This model does not support assistant message prefill.');
    if (/opus-5-[56]|sonnet-5-6|fable-5/.test(b.model) && b.thinking && b.thinking.type === 'disabled') return nao('thinking.type: disabled is not supported on this model');
    if (/haiku-4-5/.test(b.model) && b.output_config) return nao('output_config.effort: not supported on this model');
    if (b.thinking && b.thinking.budget_tokens && b.thinking.budget_tokens >= b.max_tokens) return nao('max_tokens must be greater than thinking.budget_tokens');
  }
  if (tipo === 'gemini') {
    const nomes = new Set(['contents', 'systemInstruction', 'system_instruction', 'tools', 'toolConfig', 'generationConfig', 'safetySettings', 'store', 'cachedContent', 'labels', 'serviceTier']);
    for (const k of Object.keys(b)) if (!nomes.has(k)) return { s: 400, cab: {}, corpo: { error: { code: 400, status: 'INVALID_ARGUMENT', message: `Invalid JSON payload received. Unknown name "${k}": Cannot find field.` } } };
    for (const m of b.contents) if (!/^(user|model)$/.test(m.role)) return { s: 400, cab: {}, corpo: { error: { code: 400, status: 'INVALID_ARGUMENT', message: 'Please use a valid role: user, model.' } } };
  }
  if (tipo === 'responses') {
    if (b.store !== false) falta('store deveria ser false');
    if (quem === 'openai' && 'temperature' in b && (b.reasoning || {}).effort !== 'none') return recusar('temperature', "Unsupported parameter: 'temperature' is not supported with this model.");
    if (/astra|gpt-6\.[1-9]-sol/.test(b.model) && (b.reasoning || {}).effort === 'none') return recusar('reasoning.effort', "Unsupported value: 'none' is not supported with this model.", 'unsupported_value');
  }
  if (tipo === 'chat') {
    if (quem === 'mistral' && b.stream_options) falta('a Mistral não documenta stream_options');
    if (quem === 'groq') { const ok = new Set(['model', 'messages', 'stream', 'stream_options', 'temperature', 'top_p', 'max_completion_tokens', 'max_tokens', 'reasoning_effort', 'reasoning_format', 'include_reasoning', 'seed', 'stop', 'tools', 'tool_choice', 'response_format', 'user', 'n']); for (const k of Object.keys(b)) if (!ok.has(k)) return recusar(k, `property '${k}' is unsupported`); }
    for (const m of b.messages) if (!/^(system|developer|user|assistant)$/.test(m.role)) return recusar('messages', 'Invalid role');
    if (b.messages.some(m => m.role === 'assistant' && Array.isArray(m.content) && m.content.some(p => p.type === 'image_url'))) return recusar('messages', 'Images are not allowed in assistant messages');
  }
  return null;
}

/* ---------- servidor ---------- */
export async function iniciar({ porta = 0, pausa = 0 } = {}) {
  let modoGeral = ''; const pedidos = [], regras = [], abertos = new Set();
  const srv = http.createServer(async (req, res) => {
    const origem = req.headers.origin || '*', cors = { 'access-control-allow-origin': origem, 'access-control-allow-headers': req.headers['access-control-request-headers'] || '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-expose-headers': '*', 'access-control-max-age': '600' };
    const json = (o, s = 200, cab = {}) => { res.writeHead(s, { ...cors, 'content-type': 'application/json', ...cab }); res.end(JSON.stringify(o)); };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    const partes = []; try { for await (const p of req) partes.push(p); } catch (e) { return; } const cru = Buffer.concat(partes);
    const [, host, ...resto] = req.url.split('/'), caminho = '/' + resto.join('/'), limpo = caminho.split('?')[0], quem = HOSTS[decodeURIComponent(host)] || 'outro';
    let corpo = null; if (/json/.test(req.headers['content-type'] || '')) { try { corpo = JSON.parse(cru); } catch (e) { return json({ error: { message: 'JSON ruim' } }, 400); } }
    const chave = String(req.headers['x-api-key'] || req.headers['x-goog-api-key'] || req.headers.authorization || '').replace(/^Bearer /, '');
    const modo = (/-modo-([a-z]+)$/.exec(chave) || [])[1] || modoGeral;
    pedidos.push({ quem, metodo: req.method, url: 'https://' + decodeURIComponent(host) + caminho, caminho: limpo, cabecalhos: req.headers, corpo, texto: cru.toString('latin1').slice(0, 200000), modo });
    if (/[?&](key|api_key|access_token)=/.test(req.url)) regras.push(quem + ': chave no endereço');
    if (modo === 'html') { res.writeHead(200, { ...cors, 'content-type': 'text/html' }); return res.end('<!doctype html><title>Oi</title>'); }

    const tipo = /\/messages$/.test(limpo) ? 'messages' : /:(streamG|g)enerateContent$/.test(limpo) ? 'gemini' : /\/responses$/.test(limpo) ? 'responses' : /\/chat\/completions$/.test(limpo) ? 'chat' : /\/conversations$/.test(limpo) ? 'conversas' : '';
    const semChave = /ollama|lmstudio/.test(quem) || (/openrouter|huggingface/.test(quem) && /\/models$/.test(limpo));
    const modelo = (corpo || {}).model || (/models\/([^:]+):/.exec(limpo) || [])[1] || '';
    /* as listas públicas não olham a chave */
    const e = !chave && !semChave ? erroHttp(quem, 'chave', modelo) : (tipo || modo === 'chave' || modo === 'servidor') && !(semChave && !tipo && modo === 'chave') ? erroHttp(quem, modo, modelo) : null; if (e) return json(e.corpo, e.s, e.cab);
    const torto = conferir(quem, tipo, req, corpo, x => regras.push(quem + ': ' + x)); if (torto) { regras.push(quem + ': pedido recusado, ' + JSON.stringify(torto.corpo).slice(0, 160)); return json(torto.corpo, torto.s, torto.cab); }

    if (!tipo) {
      if (/\/(models|language-models)$/.test(limpo)) return json(lista(quem));
      if (/\/api\/tags$/.test(limpo)) return json({ models: LISTAS.ollama.map(name => ({ name, model: name, details: {} })) });
      if (/\/api\/show$/.test(limpo)) return json({ capabilities: ['completion', 'thinking'], model_info: { 'qwen3.context_length': 40960 } });
      if (/\/images(\/generations|\/edits)?$/.test(limpo)) return json({ created: 1, output_format: 'png', data: [{ b64_json: PNG, media_type: 'image/png' }], usage: usoResp() });
      if (/\/user\/balance$/.test(limpo)) return json({ is_available: true, balance_infos: [{ currency: 'USD', total_balance: '12.34', granted_balance: '0.00', topped_up_balance: '12.34' }] });
      if (/\/key$/.test(limpo)) return json({ data: { limit: 10, limit_remaining: 7.5, usage: 2.5, is_free_tier: false } });
      if (/whoami/.test(limpo)) return json({ name: 'teste' });
      return json({ error: { message: 'Not found', type: 'not_found', code: 'not_found' } }, 404);
    }
    if (tipo === 'gemini' && /:generateContent$/.test(limpo)) return json({ candidates: [{ content: { role: 'model', parts: [{ inlineData: { mimeType: 'image/png', data: PNG } }] }, finishReason: 'STOP' }] });
    if (corpo.stream === false || (tipo === 'chat' && !corpo.stream)) return json({ id: '1', choices: [{ index: 0, message: { role: 'assistant', content: TEXTO, ...(corpo.modalities ? { images: [{ type: 'image_url', image_url: { url: 'data:image/png;base64,' + PNG } }] } : {}) }, finish_reason: 'stop' }], usage: { prompt_tokens: USO.entrada, completion_tokens: USO.saida } });

    let l = tipo === 'messages' ? fluxoAnthropic(corpo, modo) : tipo === 'gemini' ? fluxoGemini(corpo, modo) : tipo === 'responses' ? fluxoResponses(corpo, modo, quem) : tipo === 'chat' ? fluxoChat(corpo, modo, quem) : conversasMistral();
    if (modo === 'lixo') l = l.flatMap((x, i) => i === 1 ? ['data: {"quebrado":', ': comentário', 'retry: 500', x] : [x]);
    res.writeHead(200, { ...cors, 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache' });
    abertos.add(res); res.on('close', () => abertos.delete(res));
    const esperar = ms => new Promise(r => setTimeout(r, ms));
    if (modo === 'picado') { const t = Buffer.from(l.join('\n\n').replace(/\n/g, '\r\n') + '\r\n\r\n'); for (let i = 0; i < t.length; i += 7) { if (res.destroyed) return; res.write(t.subarray(i, i + 7)); if (i % 70 === 0) await esperar(0); } return res.end(); }
    for (let i = 0; i < l.length; i++) {
      if (res.destroyed) return; res.write(l[i] + '\n\n');
      if (modo === 'corte' && i >= l.length - 6) { await esperar(15); return res.destroy(); }
      if (modo === 'lento' && i >= l.length - 6) return;            // segura a conexão até o cliente desistir
      await esperar(pausa);
    }
    res.end();
  });
  const conversasMistral = () => [ed({ type: 'conversation.response.started', conversation_id: 'c' }), ed({ type: 'tool.execution.started', name: 'web_search', arguments: JSON.stringify({ query: CONSULTA }) }), ed({ type: 'tool.execution.done', name: 'web_search' }), ...PEDACOS.map(x => ed({ type: 'message.output.delta', content: x })), ...FONTES.map(f => ed({ type: 'message.output.delta', content: { type: 'tool_reference', tool: 'web_search', title: f.titulo, url: f.url } })), ed({ type: 'conversation.response.done', usage: { prompt_tokens: USO.entrada, completion_tokens: USO.saida, total_tokens: USO.entrada + USO.saida } })];
  await new Promise(ok => srv.listen(porta, '127.0.0.1', ok));
  const url = 'http://127.0.0.1:' + srv.address().port, real = globalThis.fetch;
  return {
    url, porta: srv.address().port, pedidos, regras,
    usar(m) { if (m && !MODOS[m]) throw new Error('modo desconhecido: ' + m); modoGeral = m || ''; },
    limpar() { pedidos.length = 0; regras.length = 0; },
    fetch(u, o) { const x = new URL(String(u && u.url || u)), { targetAddressSpace, ...op } = o || {}; if (op.mode === 'no-cors') return Promise.resolve(new Response(null)); return real(url + '/' + encodeURIComponent(x.host) + x.pathname + x.search, op); },
    async fechar() { for (const r of abertos) r.destroy(); srv.closeAllConnections?.(); await new Promise(ok => srv.close(ok)); }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = await iniciar({ porta: +process.argv[2] || 8787, pausa: 40 });
  console.log('Servidor falso em ' + s.url + '\nExemplo de endereço para cadastrar: ' + s.url + '/api.groq.com/openai/v1 (qualquer chave)\nFalhas: termine a chave com -modo-' + Object.keys(MODOS).join(', -modo-'));
}
