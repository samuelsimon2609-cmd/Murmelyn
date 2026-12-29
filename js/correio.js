/* Murmelyn: correio (CA.correio). Faz a resposta continuar com o app fechado e entrega o que chegou quando ele abre de novo.
   Cada pedido de uma resposta vira uma "carta": antes de sair, ficam guardados o corpo do pedido e uma foto da mensagem até ali.
   Na volta, a mesma resposta passa de novo pelo leitor do provedor, desde o começo. Nada é pedido outra vez, então retomar não gasta.

   Quem segura a carta com a página fechada:
     'sw'      o service worker, na versão publicada em https. Serve para qualquer provedor. O navegador dá uns 5 minutos depois de fechar
     'openai'  o modo em segundo plano da OpenAI, quando não há service worker (arquivo aberto do aparelho). Exige que ela guarde a resposta;
               o app manda apagar assim que recebe
   Sem nenhum dos dois, a mensagem fica interrompida e o motor pode terminá-la ao abrir (preferência terminarAoAbrir).

   ligar(sinal, {no, foto(), guardar(), volta}) -> {encerrar(cancelar)}   todo POST feito com este sinal passa por aqui
   de(sinal) -> {mandar(url, op, corpo) -> Response} | null                 usado por pedir(), em provedores/registro.js
   buscar(carta) -> Promise<{resposta, corpo} | null>                       a carta ainda existe?
   A chave de API vai para o service worker só na memória. O corpo do pedido fica em kv 'tmp:carta:<nó>' e sai quando a resposta termina. */
'use strict';
(function (CA) {
  const vivos = new WeakMap(), CACHE = 'murmelyn-cartas', KV = 'tmp:carta:';
  const ligado = () => CA.prefs.get('seguirFechado', true) !== false;
  const doSw = id => new URL('./__carta/' + id, location.href.split(/[?#]/)[0]).href, trabalhador = () => navigator.serviceWorker?.controller || null;
  const espera = ms => new Promise(ok => setTimeout(ok, ms)), OPENAI = /^https:\/\/api\.openai\.com\/v1\/responses$/;
  const viaDe = (url, op) => !ligado() || CA.voz?.conversa?.ligada?.() || op.targetAddressSpace || !/^https:|^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url) || typeof op.body !== 'string' ? '' : trabalhador() ? 'sw' : OPENAI.test(url) ? 'openai' : '';

  /* ---------- service worker ---------- */
  function conversa(msg, { sinal, aoOk } = {}) {
    return new Promise((ok, no) => {
      const w = trabalhador(); if (!w) return ok(null); const { port1: p, port2 } = new MessageChannel(); let ctl = null, aceito = false, acabou = false;
      const t = setTimeout(() => { if (!aceito) { acabou = true; p.close(); ok(null); } }, 1500);      // sem sinal de vida: quem chamou decide, e nada saiu
      /* cada batida dá mais cinco minutos de vida ao service worker enquanto a página está aberta */
      const bate = setInterval(() => w.postMessage({ tipo: 'carta-bate', id: msg.id }), 60000), fim = () => { acabou = true; clearInterval(bate); clearTimeout(t); p.close(); sinal?.removeEventListener('abort', parar); };
      const parar = () => { if (acabou) return; p.postMessage({ t: 'para' }); fim(); const e = new DOMException('parou', 'AbortError'); no(e); try { ctl?.error(e); } catch (x) { /* já fechou */ } }; sinal?.addEventListener('abort', parar, { once: true });
      p.onmessage = ({ data: m }) => {
        if (acabou) return;
        if (m.t === 'ok') { aceito = true; aoOk?.(); p.postMessage({ t: 'vai' }); }
        else if (m.t === 'nada') { fim(); ok(null); }
        else if (m.t === 'resposta') { aceito = true; ok(new Response(new ReadableStream({ start(c) { ctl = c; } }), { status: m.status, headers: m.headers })); }
        else if (m.t === 'dados') { try { ctl?.enqueue(m.b); } catch (e) { /* a leitura já terminou */ } }
        else if (m.t === 'fim') { fim(); try { ctl?.close(); } catch (e) { /* já fechou */ } }
        else if (m.t === 'erro') { fim(); const e = new TypeError(m.m || 'Failed to fetch'); no(e); try { ctl?.error(e); } catch (x) { /* já fechou */ } }
      };
      w.postMessage(msg, [port2]);
    });
  }
  async function guardada(id) {
    try { const r = await (await caches.open(CACHE)).match(doSw(id)); if (!r) return null; const h = new Headers(r.headers), st = Number(h.get('x-carta-status')) || 200; return { resposta: new Response(r.body, { status: st, headers: { 'content-type': h.get('content-type') || 'text/event-stream' } }), inteira: h.get('x-carta-fim') === '1' }; } catch (e) { return null; }
  }
  const esquecerSw = async id => { try { trabalhador()?.postMessage({ tipo: 'carta-apaga', id }); await (await caches.open(CACHE)).delete(doSw(id)); } catch (e) { /* sem cache */ } };

  /* ---------- OpenAI em segundo plano ---------- */
  const enderecoOA = (id, resto = '') => 'https://api.openai.com/v1/responses/' + encodeURIComponent(id) + resto, chaveOA = () => ({ Authorization: 'Bearer ' + CA.chaves.get('openai') });
  const oa = (id, resto, op = {}) => fetch(enderecoOA(id, resto), { ...op, headers: chaveOA() });
  /* o número da resposta vem no primeiro evento: lê sem segurar nada */
  function espiar(r, achou) {
    if (!r.body) return r; const d = new TextDecoder(); let b = '', viu = false;
    return new Response(r.body.pipeThrough(new TransformStream({ transform(x, c) { if (!viu) { b += d.decode(x, { stream: true }); const m = /"id"\s*:\s*"(resp_[\w-]+)"/.exec(b); if (m) { viu = true; achou(m[1]); b = ''; } else if (b.length > 60000) viu = true; } c.enqueue(x); } })), { status: r.status, headers: r.headers });
  }

  /* ---------- uma resposta ---------- */
  function ligar(sinal, x) {
    let volta = x.volta || null, atual = null, acabou = false;
    const soltar = (c, cancelar) => { if (!c || c.solta) return; if (c.via === 'sw' || c.resp) c.solta = true; if (c.via === 'sw') esquecerSw(c.id); else if (c.resp) { const apaga = () => oa(c.resp, '', { method: 'DELETE' }).catch(() => {}); cancelar ? oa(c.resp, '/cancel', { method: 'POST' }).catch(() => {}).then(apaga) : apaga(); } };
    const eu = {
      async mandar(url, op, corpo) {
        if (volta) {      // a primeira leitura vem da carta; o corpo volta a ser o que tinha saído, para as próximas rodadas seguirem dele
          const v = volta; volta = null; atual = v.carta; if (corpo && v.corpo) { for (const k of Object.keys(corpo)) delete corpo[k]; Object.assign(corpo, v.corpo); } op.signal?.addEventListener('abort', () => { if (sinal.aborted && !acabou) soltar(atual, true); }, { once: true }); return v.resposta;
        }
        const via = viaDe(url, op); if (!via) { soltar(atual); atual = null; if (x.no.extra.carta) { delete x.no.extra.carta; x.guardar(); } return fetch(url, op); }
        const antes = atual, c = atual = { id: crypto.randomUUID(), via, quando: Date.now(), foto: x.foto() }; x.no.extra.carta = c;
        try { await CA.db.por('kv', { id: KV + x.no.id, corpo: op.body, quando: c.quando }); await x.guardar(); } catch (e) { /* sem banco: a resposta sai normal, só não sobrevive ao fechar */ }
        soltar(antes); if (op.signal?.aborted) throw new DOMException('parou', 'AbortError');
        if (via === 'sw') {
          const { signal, body, ...resto } = op, r = await conversa({ tipo: 'carta', id: c.id, url, op: { method: resto.method, headers: resto.headers, body } }, { sinal: signal }); if (r) return r;
          delete x.no.extra.carta; atual = null; return fetch(url, op);
        }
        const o = JSON.parse(op.body), r = await fetch(url, { ...op, body: JSON.stringify({ ...o, background: true, store: true }) });
        if (r.status === 400 && /background|store/i.test(await r.clone().text())) { delete x.no.extra.carta; atual = null; return fetch(url, op); }
        op.signal?.addEventListener('abort', () => { if (!acabou) soltar(c, true); }, { once: true });
        return r.ok ? espiar(r, id => { c.resp = id; x.guardar(); if (acabou || sinal.aborted) soltar(c, true); }) : r;
      },
      /* chamado antes de o motor abortar o sinal, o que ele faz também quando dá certo */
      encerrar(cancelar) { if (acabou) return; acabou = true; soltar(atual, cancelar); delete x.no.extra.carta; CA.db.tirar('kv', KV + x.no.id).catch(() => {}); }
    };
    vivos.set(sinal, eu); return eu;
  }
  const de = sinal => sinal && vivos.get(sinal) || null;

  async function buscar(c) {
    if (!c || !c.via || !c.foto) return null; const k = await CA.db.get('kv', KV + c.no).catch(() => null); let corpo = null; try { corpo = k ? JSON.parse(k.corpo) : null; } catch (e) { /* estragado */ }
    if (c.via === 'sw') {
      if (!trabalhador()) await Promise.race([navigator.serviceWorker?.ready, espera(3000)]); const r = await conversa({ tipo: 'carta-ouvir', id: c.id }).catch(() => null); if (r) return { resposta: r, corpo, carta: c };
      const g = await guardada(c.id); return g ? { resposta: g.resposta, corpo, carta: c, inteira: g.inteira } : null;
    }
    if (c.via === 'openai' && c.resp && CA.chaves.get('openai')) { const r = await oa(c.resp, '?stream=true').catch(() => null); if (r?.ok) return { resposta: r, corpo, carta: c }; if (r) CA.db.tirar('kv', KV + c.no).catch(() => {}); }
    return null;
  }
  /* sobras: cartas que ninguém mais vai abrir */
  async function faxina() {
    const velho = Date.now() - 2 * 864e5; try { for (const x of await CA.db.todos('kv')) if (String(x?.id).startsWith(KV) && !(x.quando > velho)) await CA.db.tirar('kv', x.id); } catch (e) { /* sem banco */ }
    try { const cx = await caches.open(CACHE); for (const q of await cx.keys()) { const r = await cx.match(q); if (Number(r?.headers.get('x-carta-quando')) < velho) await cx.delete(q); } } catch (e) { /* sem cache */ }
  }
  CA.aoIniciar(function faxinaDoCorreio() { setTimeout(faxina, 20000); }, 950);
  CA.correio = { ligar, de, buscar, temVia: () => ligado() && !!trabalhador(), ligado, faxina };
})(window.CA);
