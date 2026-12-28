/* Murmelyn: abre sem internet quando a pasta está hospedada em https.
   Guarda só os arquivos da própria página. Pedido para provedor de IA nunca passa por aqui: outro endereço,
   outro método, pedido com chave no cabeçalho ou feito por fetch() segue direto para a rede.
   Mudou a página? Suba o número da VERSAO: o cache velho é apagado. */
'use strict';
const VERSAO = '1.10.0', NOME = 'murmelyn-' + VERSAO;
const BASE = new URL('./', self.location).href;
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
  e.waitUntil(caches.keys().then(ns => Promise.all(ns.filter(n => /^(chatai|murmelyn)-/.test(n) && n !== NOME).map(n => caches.delete(n)))).then(() => self.clients.claim()));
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
