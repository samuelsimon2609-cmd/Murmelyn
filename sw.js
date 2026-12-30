/* Murmelyn: abre sem internet quando a pasta está hospedada em https.
   Do cache da página fazem parte só os arquivos dela. O pedido para o provedor de IA só passa por aqui como "carta", mandada
   de propósito pela página (js/correio.js), para a resposta continuar chegando se a pessoa fechar o app. A chave fica só na memória.
   Mudou a página? Suba o número da VERSAO: o cache velho é apagado. */
'use strict';
const VERSAO = '5.1.0', NOME = 'murmelyn-' + VERSAO;
const BASE = new URL('./', self.location).href, CARTAS = 'murmelyn-cartas';
const ESSENCIAIS = ['./', 'index.html', 'icone.svg', 'manifesto.webmanifest', 'icones-app/icone-192.png'];
const TIPOS = ['document', 'script', 'style', 'font', 'image', 'manifest'];
const EXTENSAO = /(\/|\.(?:html|js|css|woff2|svg|png|webmanifest))$/;

const daPagina = u => u.startsWith(BASE) && EXTENSAO.test(new URL(u).pathname);
const semBusca = u => u.split(/[?#]/)[0];
async function guardar(cache, url) {
  try { const r = await fetch(url, { cache: 'no-cache' }); if (r.ok && r.type === 'basic') await cache.put(semBusca(url), r); } catch (e) { /* tenta na próxima visita */ }
}

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(NOME).then(c => Promise.all(ESSENCIAIS.map(u => guardar(c, new URL(u, BASE).href)))));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ns => Promise.all(ns.filter(n => /^(chatai|murmelyn)-/.test(n) && n !== NOME && n !== CARTAS).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});
/* ---------- cartas: a resposta que continua com a página fechada ---------- */
const cartas = new Map(), noCache = id => BASE + '__carta/' + id;
async function anotar(c, fim) {
  try { const x = await caches.open(CARTAS); if (c.apagada) return; await x.put(noCache(c.id), new Response(new Blob(c.partes), { headers: { 'content-type': c.headers['content-type'] || 'text/event-stream', 'x-carta-status': String(c.status), 'x-carta-fim': fim ? '1' : '0', 'x-carta-quando': String(Date.now()) } })); if (c.apagada) await x.delete(noCache(c.id)); } catch (e) { /* sem espaço: quem está com a página aberta recebe igual */ }
}
const dizer = (c, m) => { for (const p of c.ouvintes) p.postMessage(m); };
function ouvir(c, p) {
  if (c.status) p.postMessage({ t: 'resposta', status: c.status, headers: c.headers }); for (const b of c.partes) p.postMessage({ t: 'dados', b });
  if (c.fim) return p.postMessage(c.fim); c.ouvintes.add(p); p.onmessage = e => { if (e.data?.t === 'para') c.ctrl.abort(); };
}
async function levar(m, p) {
  const c = { id: m.id, partes: [], ouvintes: new Set(), ctrl: new AbortController(), status: 0, headers: {}, fim: null };
  /* só sai depois de a página confirmar que ouviu o ok: assim o pedido nunca sai duas vezes */
  const vai = await new Promise(ok => { const t = setTimeout(() => ok(false), 4000); p.onmessage = e => { clearTimeout(t); ok(e.data?.t === 'vai'); }; p.postMessage({ t: 'ok' }); }); if (!vai) return;
  cartas.set(c.id, c); c.ouvintes.add(p); p.onmessage = e => { if (e.data?.t === 'para') c.ctrl.abort(); };
  try {
    const r = await fetch(m.url, { method: m.op.method, headers: m.op.headers, body: m.op.body, signal: c.ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); m.op = null;
    c.status = r.status; c.headers = Object.fromEntries(r.headers); dizer(c, { t: 'resposta', status: c.status, headers: c.headers }); let anotou = Date.now();
    if (r.body) for (const l = r.body.getReader(); ;) { const { done, value } = await l.read(); if (done) break; c.partes.push(value); dizer(c, { t: 'dados', b: value }); if (Date.now() - anotou > 3000) { anotou = Date.now(); await anotar(c, false); } }
    c.fim = { t: 'fim' }; await anotar(c, true);
  } catch (e) { c.fim = { t: 'erro', m: String(e && e.message || e) }; if (c.ctrl.signal.aborted) c.apagada = true; else if (c.status) await anotar(c, false); }
  dizer(c, c.fim); c.ouvintes.clear(); c.pronta?.(); setTimeout(() => cartas.delete(c.id), 600000);
}
const ate = c => c.espera || (c.espera = new Promise(ok => { c.pronta = ok; }));
self.addEventListener('message', e => {
  const m = e.data; if (!m || typeof m.tipo !== 'string' || !m.tipo.startsWith('carta')) return; const c = cartas.get(m.id), p = e.ports[0];
  if (m.tipo === 'carta' && p && /^https?:/.test(m.url)) e.waitUntil(levar(m, p));
  else if (m.tipo === 'carta-bate' && c && !c.fim) e.waitUntil(ate(c));
  else if (m.tipo === 'carta-ouvir' && p) { if (!c || c.fim?.t === 'erro') p.postMessage({ t: 'nada' }); else { ouvir(c, p); if (!c.fim) e.waitUntil(ate(c)); } }
  else if (m.tipo === 'carta-apaga') { if (c) { c.apagada = true; cartas.delete(m.id); } e.waitUntil(caches.open(CARTAS).then(x => x.delete(noCache(m.id)))); }
});
/* a página conta quais arquivos usou na primeira visita, antes deste sw existir */
self.addEventListener('message', e => {
  if (!e.data || e.data.tipo !== 'guardar' || !Array.isArray(e.data.urls)) return;
  e.waitUntil(caches.open(NOME).then(async c => {
    for (const u of new Set(e.data.urls.map(String).map(semBusca).filter(daPagina).slice(0, 200))) if (!(await c.match(u))) await guardar(c, u);
  }));
});

/* Rede primeiro, para a página nunca misturar versões. O cache responde quando a rede falha.
   Fontes e bibliotecas quase não mudam: vêm do cache e só vão à rede na falta. */
self.addEventListener('fetch', e => {
  const q = e.request, u = semBusca(q.url);
  if (q.method !== 'GET' || !TIPOS.includes(q.destination) || !daPagina(u) || q.headers.has('authorization')) return;
  const fixo = /\/(fontes|js\/lib)\//.test(u);
  e.respondWith((async () => {
    const c = await caches.open(NOME), achado = await c.match(u);
    if (fixo && achado) return achado;
    try {
      const r = await fetch(q);
      if (r.ok && r.type === 'basic') e.waitUntil(c.put(u, r.clone()));
      return r;
    } catch (erro) {
      if (achado) return achado;
      if (q.mode === 'navigate') { const p = (await c.match(new URL('index.html', BASE).href)) || (await c.match(BASE)); if (p) return p; }
      throw erro;
    }
  })());
});
