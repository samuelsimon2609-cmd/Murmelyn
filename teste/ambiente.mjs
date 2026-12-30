// Carrega a página inteira em jsdom, na ordem do index.html. Uso:
// import {abrir} from './ambiente.mjs'; const {w, CA, espera, erros} = await abrir({fetch: meuFetch, so:['js/nucleo.js']});
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const req = createRequire(new URL('../', import.meta.url).pathname + 'package.json');
const { JSDOM, VirtualConsole } = req('jsdom'); const fidb = req('fake-indexeddb');
const APP = new URL('../', import.meta.url).pathname.slice(0, -1);
export async function abrir({ fetch: f, so, semIniciar, antes, url = 'https://teste.local/', largura = 1366, altura = 768, toque = false, escuro = false, calmo = true, ls = {}, idioma = 'pt-BR', primeira = false } = {}) {
  const erros = []; const vc = new VirtualConsole();
  vc.on('jsdomError', e => { if (!/Not implemented|Could not parse CSS/.test(e.message)) erros.push(e.message + (e.detail ? ' ' + (e.detail.stack || e.detail) : '')); });
  vc.on('error', (...a) => erros.push(a.map(x => x && x.stack || String(x)).join(' ')));
  let html = fs.readFileSync(APP + '/index.html', 'utf8');
  const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
  html = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<link rel="stylesheet"[^>]*>/g, '');
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc });
  const w = dom.window;
  Object.defineProperty(w, 'innerWidth', { value: largura, configurable: true, writable: true }); Object.defineProperty(w, 'innerHeight', { value: altura, configurable: true, writable: true });
  w.matchMedia = q => { let m = false; const mx = /max-width:\s*([\d.]+)/.exec(q), mn = /min-width:\s*([\d.]+)/.exec(q); if (mx || mn) m = (!mx || largura <= +mx[1]) && (!mn || largura >= +mn[1]); if (/pointer:\s*coarse/.test(q)) m = toque; if (/hover:\s*hover/.test(q)) m = !toque; if (/color-scheme:\s*dark/.test(q)) m = escuro; if (/reduced-motion:\s*reduce/.test(q)) m = calmo; return { matches: m, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }; };
  class Obs { constructor(cb) { this.cb = cb; } observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } }
  w.ResizeObserver = Obs; w.IntersectionObserver = Obs;
  w.indexedDB = new fidb.IDBFactory(); w.IDBKeyRange = fidb.IDBKeyRange; w.structuredClone = structuredClone;
  w.fetch = f || (async u => { throw new TypeError('Failed to fetch ' + u); });
  for (const k of ['Response', 'Request', 'Headers', 'ReadableStream', 'TextDecoder', 'TextEncoder', 'TransformStream', 'DecompressionStream', 'CompressionStream', 'AbortSignal', 'AbortController', 'BroadcastChannel']) if (globalThis[k]) w[k] = globalThis[k];
  try { Object.defineProperty(w, 'crypto', { value: globalThis.crypto, configurable: true }); } catch (e) {}
  w.HTMLElement.prototype.scrollTo = function (a, b) { this.scrollTop = typeof a === 'object' ? a.top ?? 0 : b ?? 0; }; w.HTMLElement.prototype.scrollIntoView = () => {}; w.scrollTo = () => {};
  w.HTMLElement.prototype.animate = function () { return { finished: Promise.resolve(), cancel() {}, finish() {}, onfinish: null, addEventListener(_, fn) { setTimeout(fn, 0); } }; };
  if (!w.HTMLDialogElement?.prototype.showModal) { const P = (w.HTMLDialogElement || w.HTMLElement).prototype; P.showModal = P.show = function () { this.setAttribute('open', ''); }; P.close = function () { this.removeAttribute('open'); this.dispatchEvent(new w.Event('close')); }; }
  if (!w.HTMLElement.prototype.showPopover) { w.HTMLElement.prototype.showPopover = function () { this.dataset.aberto = '1'; }; w.HTMLElement.prototype.hidePopover = function () { delete this.dataset.aberto; }; }
  const ctx2d = new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'measureText' ? s => ({ width: String(s).length * 8 }) : k === 'createImageData' ? (a, b) => ({ data: new Uint8ClampedArray(a * b * 4), width: a, height: b }) : k === 'getImageData' ? (x, y, a, b) => ({ data: new Uint8ClampedArray(a * b * 4), width: a, height: b }) : /create(Linear|Radial|Conic)Gradient|createPattern/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}, set: (t, k, v) => (t[k] = v, true) });
  w.HTMLCanvasElement.prototype.getContext = t => t === '2d' ? ctx2d : null; w.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,iVBORw0KGgo='; w.HTMLCanvasElement.prototype.toBlob = cb => cb(new w.Blob(['x'], { type: 'image/png' }));
  w.URL.createObjectURL ||= () => 'blob:teste/' + Math.random(); w.URL.revokeObjectURL ||= () => {};
  if (!w.Path2D) w.Path2D = class { moveTo() {} lineTo() {} bezierCurveTo() {} quadraticCurveTo() {} closePath() {} arc() {} addPath() {} };
  w.CSS ||= {}; w.CSS.supports ||= () => false; w.CSS.escape ||= s => String(s).replace(/[^\w-]/g, c => '\\' + c);
  for (const [k, v] of Object.entries(ls)) w.localStorage.setItem(k, v);
  Object.defineProperty(w.navigator, 'languages', { value: [].concat(idioma), configurable: true }); Object.defineProperty(w.navigator, 'language', { value: [].concat(idioma)[0], configurable: true }); if (!primeira) try { w.localStorage.setItem('murmelyn:bemvindo', '1'); } catch (e) { /* origem sem armazenamento */ }
  if (antes) await antes(w);
  const faltam = [];
  for (const s of scripts) { if (so && !so.includes(s) && !s.includes('/lib/') && s !== 'js/mudanca.js' && s !== 'js/idioma.js' && s !== 'js/anima.js' && s !== 'js/leveza.js') continue; const p = path.join(APP, s); if (!fs.existsSync(p)) { faltam.push(s); continue; } try { w.eval(fs.readFileSync(p, 'utf8') + '\n//# sourceURL=' + s); } catch (e) { erros.push(s + ': ' + (e.stack || e)); } }
  if (!semIniciar) await w.CA.iniciar();
  const espera = async (cond, ms = 3000) => { const t = Date.now(); if (typeof cond === 'number') return new Promise(r => setTimeout(r, cond)); while (Date.now() - t < ms) { const v = await cond(); if (v) return v; await new Promise(r => setTimeout(r, 15)); } throw new Error('tempo esgotado: ' + cond); };
  return { dom, w, d: w.document, CA: w.CA, erros, faltam, espera };
}
// Resposta SSE falsa: sse(['data: {...}', ...], {pausa, status})
export const sse = (linhas, { pausa = 0, status = 200, tipo = 'text/event-stream' } = {}) => new Response(new ReadableStream({ async start(c) { const e = new TextEncoder(); for (const l of linhas) { c.enqueue(e.encode(l + '\n\n')); if (pausa) await new Promise(r => setTimeout(r, pausa)); } c.close(); } }), { status, headers: { 'content-type': tipo } });
export const json = (o, status = 200, headers = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', ...headers } });
