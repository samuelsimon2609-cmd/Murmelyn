/* Murmelyn: núcleo. Tudo pendura em window.CA. Scripts clássicos, sem módulos, para abrir com dois cliques. */
'use strict';
window.CA = window.CA || {};
(function (CA) {
  CA.versao = '5.0.1';

  /* ---------- eventos ---------- */
  const ouvintes = new Map();
  CA.bus = {
    on(nome, fn) {
      if (!ouvintes.has(nome)) ouvintes.set(nome, new Set());
      ouvintes.get(nome).add(fn);
      return () => ouvintes.get(nome).delete(fn);
    },
    emit(nome, dados) {
      for (const fn of [...(ouvintes.get(nome) || [])]) {
        try { fn(dados); } catch (e) { console.error('[bus ' + nome + ']', e); }
      }
    }
  };

  /* ---------- utilidades ---------- */
  const U = CA.util = {
    $: (sel, base) => (base || document).querySelector(sel),
    $$: (sel, base) => [...(base || document).querySelectorAll(sel)],
    /* el('button.btn.btn--quieto', {onclick, title, dataset:{x:1}, style:{...}}, filho | 'texto' | [..]) */
    el(def, attrs, ...filhos) {
      def = def || 'div';
      const n = document.createElement((/^[a-z0-9-]+/i.exec(def) || ['div'])[0]);
      const cls = def.match(/\.[\w-]+/g), id = /#([\w-]+)/.exec(def);
      if (cls) n.className = cls.map(c => c.slice(1)).join(' ');
      if (id) n.id = id[1];
      if (attrs && (attrs.nodeType || typeof attrs !== 'object' || Array.isArray(attrs))) { filhos.unshift(attrs); attrs = null; }
      for (const [k, v] of Object.entries(attrs || {})) {
        if (v == null || v === false) continue;
        if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2).toLowerCase(), v);
        else if (k === 'dataset') Object.assign(n.dataset, v);
        else if (k === 'style' && typeof v === 'object') { for (const [p, x] of Object.entries(v)) p.startsWith('--') ? n.style.setProperty(p, x) : (n.style[p] = x); }
        else if (k === 'class') n.className += (n.className ? ' ' : '') + v;
        else if (k === 'texto') n.textContent = v;
        else if (['value', 'checked', 'disabled', 'selected', 'hidden', 'indeterminate'].includes(k)) n[k] = v;
        else n.setAttribute(k, v === true ? '' : v);
      }
      const por = f => { if (f == null || f === false) return; Array.isArray(f) ? f.forEach(por) : n.append(f); };
      filhos.forEach(por);
      return n;
    },
    esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    uid: (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    adiar(fn, ms) { let t; const f = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; f.cancelar = () => clearTimeout(t); return f; },
    limitar: (v, a, b) => Math.min(b, Math.max(a, v)),
    espera: ms => new Promise(r => setTimeout(r, ms)),
    num: (n, d = 0) => { const k = CA.idioma.local + d, f = U._nf || (U._nf = new Map()); let x = f.get(k); if (!x) f.set(k, x = new Intl.NumberFormat(CA.idioma.local, { maximumFractionDigits: d, minimumFractionDigits: 0 })); return x.format(Number(n || 0)); },
    /* 1234 -> "1,2 mil"; 200000 -> "200 mil"; 1050000 -> "1,1 mi" */
    curto(n) { n = Number(n || 0); if (CA.idioma.id !== 'pt') { const t = n.toLocaleString(CA.idioma.local, { notation: 'compact', maximumFractionDigits: n >= 1e4 && n < 1e6 ? 0 : 1 }); return CA.idioma.id === 'en' ? t.toUpperCase() : t; } if (n >= 1e6) return U.num(n / 1e6, 1) + ' mi'; if (n >= 1e4) return U.num(n / 1e3, 0) + ' mil'; if (n >= 1e3) return U.num(n / 1e3, 1) + ' mil'; return U.num(n); },
    usd(v) { v = Number(v || 0); return 'US$ ' + v.toLocaleString(CA.idioma.local, { minimumFractionDigits: 2, maximumFractionDigits: v && v < .01 ? 5 : v < 1 ? 4 : 2 }); },
    tamanho(b) { return b > 1048576 ? U.num(b / 1048576, 1) + ' MB' : b > 1024 ? U.num(b / 1024) + ' KB' : (b || 0) + ' B'; },
    dataCurta(t) {
      const d = new Date(t), h = new Date(), dia = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
      const dif = Math.round((dia(h) - dia(d)) / 864e5);
      if (dif === 0) return d.toLocaleTimeString(CA.idioma.local, { hour: '2-digit', minute: '2-digit' });
      if (dif === 1) return T('Ontem');
      if (dif < 7) return d.toLocaleDateString(CA.idioma.local, { weekday: 'long' });
      return d.toLocaleDateString(CA.idioma.local, { day: 'numeric', month: 'short', year: d.getFullYear() === h.getFullYear() ? undefined : 'numeric' });
    },
    semAcento: s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(),
    async copiar(texto) {
      try { await navigator.clipboard.writeText(texto); return true; } catch (e) {
        const t = U.el('textarea', { style: { position: 'fixed', opacity: 0 }, value: texto }); document.body.append(t); t.select();
        let ok = false; try { ok = document.execCommand('copy'); } catch (_) { /* sem permissão */ } t.remove(); return ok;
      }
    },
    baixar(nome, conteudo, tipo = 'text/plain;charset=utf-8') {
      const b = conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: tipo });
      const a = U.el('a', { href: URL.createObjectURL(b), download: nome }); document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    },
    lerArquivo: (f, como = 'Text') => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r['readAs' + como](f); }),
    async base64(blob) { return String(await U.lerArquivo(blob, 'DataURL')).split(',')[1] || ''; },
    escolherArquivo({ aceita = '', varios = false, camera = false } = {}) {
      return new Promise(ok => {
        const i = U.el('input', { type: 'file', accept: aceita, hidden: true }); i.multiple = varios; if (camera) i.setAttribute('capture', 'environment');
        i.onchange = () => { ok([...i.files]); i.remove(); }; i.oncancel = () => { ok([]); i.remove(); }; document.body.append(i); i.click();
      });
    },
    hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33) ^ s.charCodeAt(i); return (h >>> 0).toString(36); }
  };

  /* ---------- ambiente ---------- */
  const mm = q => window.matchMedia ? window.matchMedia(q) : { matches: false, addEventListener() {} };
  CA.amb = {
    /* celular: tela estreita, ou deitada e baixa na mão. tablet: tela larga que se usa com o dedo. O resto é computador.
       O CSS usa as mesmas medidas, e html[data-aparelho] serve para o que muda de lugar */
    get celular() { return mm('(max-width: 760px)').matches || (this.toque && window.innerHeight <= 480); },
    get toque() { return mm('(pointer: coarse)').matches; },
    get aparelho() { return this.celular ? 'celular' : this.toque ? 'tablet' : 'computador'; },
    get calmo() { const p = CA.prefs.get('movimento'); return p === 'pouco' || (p !== 'completo' && mm('(prefers-reduced-motion: reduce)').matches); },
    get arquivoLocal() { return location.protocol === 'file:' || location.protocol === 'content:'; },
    get mac() { return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent); },
    get ios() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); },
    get android() { return /Android/.test(navigator.userAgent); }
  };
  function medirAparelho() { const a = CA.amb.aparelho, d = document.documentElement; if (d.dataset.aparelho === a) return; const antes = d.dataset.aparelho; d.dataset.aparelho = a; if (antes) CA.bus.emit('aparelho', { aparelho: a, antes }); }
  medirAparelho(); window.addEventListener('resize', medirAparelho);


  /* ---------- preferências (síncronas, localStorage) ---------- */
  const PRE = { toString: () => CA.base + ':', get length() { return CA.base.length + 1; } };   // muda uma vez, quando js/mudanca.js termina
  const memoria = {}, soNaMemoria = new Set();      // sem espaço para gravar, o que a pessoa acabou de escolher vale mais que o valor velho
  const ls = {
    ler(k) { if (soNaMemoria.has(k)) return memoria[k]; try { const v = localStorage.getItem(PRE + k); return v == null ? memoria[k] : v; } catch (e) { return memoria[k]; } },
    gravar(k, v) { memoria[k] = v; try { localStorage.setItem(PRE + k, v); soNaMemoria.delete(k); if (/^(k:|cofre$)/.test(k)) CA.mudanca.esquecerPreferencia(k); return true; } catch (e) { soNaMemoria.add(k); return false; } },
    tirar(k) { delete memoria[k]; soNaMemoria.delete(k); try { localStorage.removeItem(PRE + k); } catch (e) { /* bloqueado */ } CA.mudanca.esquecerPreferencia(k); }
  };
  CA.ls = ls;
  const padroes = {
    idioma: 'auto',          // auto | código de js/idioma.js
    facil: false,            // modo fácil: letra e botões grandes, menos coisa na tela
    contraste: 'normal',     // normal | alto
    lerSozinho: false,       // lê cada resposta em voz alta
    tema: 'auto',            // auto | claro | escuro
    destaque: 'mata',        // mata | barro | erva | vinho | mar
    movimento: 'auto',       // auto | completo | pouco
    fonteChat: 'serifada',   // serifada | simples | acessivel
    tamanhoFonte: 100,       // 85 a 160 (%)
    densidade: 'normal',     // normal | compacta
    sons: true, volumeSons: 50, vibrar: true,
    enviarEnter: true,
    nome: '',                // como a pessoa quer ser chamada
    modelo: null,            // {provId, modelo} padrão para conversas novas
    favoritos: [], recentes: [],
    lateralAberta: true, lateralTablet: false,
    mostrarCusto: true,
    seguirFechado: true,     // a resposta continua com o app fechado (js/correio.js)
    terminarAoAbrir: false   // desligado: o que parou quando a pessoa saiu fica em pausa e espera ela pedir para continuar
  };
  CA.prefs = {
    padroes,
    get(k, alt) {
      const v = ls.ler('p:' + k), certo = alt !== undefined ? alt : padroes[k]; if (v === undefined) return certo; let x; try { x = JSON.parse(v); } catch (e) { return certo; }
      /* valor de outro tipo (dado estragado ou cópia torta) vale como não escolhido */
      const forma = y => Array.isArray(y) ? 'lista' : y === null ? 'nada' : typeof y; if (certo != null && ((typeof certo === 'object' && forma(x) !== forma(certo)) || (typeof certo !== 'object' && x !== null && typeof x === 'object') || (padroes[k] != null && alt === undefined && forma(x) !== forma(certo)))) return certo;
      return x;
    },
    set(k, v) { ls.gravar('p:' + k, JSON.stringify(v)); CA.bus.emit('pref', { chave: k, valor: v }); CA.bus.emit('pref:' + k, v); },
    tirar(k) { ls.tirar('p:' + k); CA.bus.emit('pref', { chave: k, valor: padroes[k] }); CA.bus.emit('pref:' + k, padroes[k]); },
    todas() { const o = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(PRE + 'p:')) o[k.slice(PRE.length + 2)] = JSON.parse(localStorage.getItem(k)); } } catch (e) { /* ok */ } return o; }
  };

  /* ---------- chaves de API: só neste navegador ----------
     modo 'aparelho' = localStorage; 'aba' = só memória desta aba; 'cofre' = cifrada (js/funcoes/dados.js liga CA.chaves.cofre) */
  const soAba = {};
  CA.chaves = {
    cofre: null,
    get(provId) { return soAba[provId] || (CA.chaves.cofre && CA.chaves.cofre.get(provId)) || ls.ler('k:' + provId) || ''; },
    tem(provId) { return !!CA.chaves.get(provId); },
    modo(provId) { return soAba[provId] ? 'aba' : (CA.chaves.cofre && CA.chaves.cofre.tem(provId)) ? 'cofre' : ls.ler('k:' + provId) ? 'aparelho' : ''; },
    set(provId, chave, modo = 'aparelho') {
      chave = String(chave || '').trim(); delete soAba[provId]; ls.tirar('k:' + provId);
      if (CA.chaves.cofre) CA.chaves.cofre.tirar(provId);
      if (chave) { if (modo === 'aba') soAba[provId] = chave; else if (modo === 'cofre' && CA.chaves.cofre) CA.chaves.cofre.set(provId, chave); else ls.gravar('k:' + provId, chave); }
      CA.bus.emit('chaves', { provId });
    },
    tirar(provId) { CA.chaves.set(provId, ''); },
    mascara(provId) { const c = CA.chaves.get(provId); return c ? '•••• ' + c.slice(-4) : ''; }
  };

  /* ---------- banco local (IndexedDB, com reserva em memória) ---------- */
  const LOJAS = ['conversas', 'pastas', 'assistentes', 'prompts', 'arquivos', 'uso', 'imagens', 'kv'];
  let banco = null, abrindo = null; const reserva = {}; LOJAS.forEach(l => (reserva[l] = new Map()));
  function abrir() {
    if (banco) return Promise.resolve(banco);
    if (abrindo) return abrindo;
    abrindo = CA.mudanca.garantir().then(() => new Promise(certo => {
      let r, fim = false;
      const ok = b => { if (fim) { b?.close(); if (banco === b) banco = null; return; } fim = true; certo(b); };
      const semBanco = () => { if (!fim) CA.db.volatil = true; ok(null); };
      /* às vezes o navegador nunca responde: o app abre do mesmo jeito e avisa que não está salvando */
      setTimeout(semBanco, 12000);
      try { r = indexedDB.open(CA.base, 1); } catch (e) { return semBanco(); }
      r.onupgradeneeded = () => { for (const l of LOJAS) if (!r.result.objectStoreNames.contains(l)) r.result.createObjectStore(l, { keyPath: 'id' }); };
      r.onsuccess = () => { const b = banco = r.result, soltar = () => { if (banco === b) { banco = null; abrindo = null; } }; b.onversionchange = () => { b.close(); soltar(); }; b.onclose = soltar; ok(b); };
      r.onerror = r.onblocked = semBanco;
    }));
    return abrindo;
  }
  async function op(loja, modo, fn, denovo = true) {
    const b = await abrir(); if (!b) return undefined; let t;
    /* o Android fecha o banco de uma aba parada: abre outra vez em vez de falhar até recarregar */
    try { t = b.transaction(loja, modo); } catch (e) { if (!denovo || e.name !== 'InvalidStateError') throw e; if (banco === b) { banco = null; abrindo = null; } return op(loja, modo, fn, false); }
    return new Promise((ok, no) => { const r = fn(t.objectStore(loja)); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error || new Error(T('Falha ao gravar'))); });
  }
  CA.db = {
    volatil: false, lojas: LOJAS,
    async get(l, id) { return (await abrir()) ? op(l, 'readonly', s => s.get(id)) : structuredClone(reserva[l].get(id)); },
    async todos(l) { return (await abrir()) ? op(l, 'readonly', s => s.getAll()) : [...reserva[l].values()].map(x => structuredClone(x)); },
    async por(l, obj) { if (!(await abrir())) { reserva[l].set(obj.id, structuredClone(obj)); return obj.id; } return op(l, 'readwrite', s => s.put(obj)); },
    async tirar(l, id) { if (!(await abrir())) return void reserva[l].delete(id); CA.mudanca.esquecer(l, id); return op(l, 'readwrite', s => s.delete(id)); },
    async limpar(l) { if (!(await abrir())) return void reserva[l].clear(); return op(l, 'readwrite', s => s.clear()); }
  };

  /* ---------- registros (pontos de encaixe das funções) ---------- */
  function registro(nome) {
    const itens = [];
    return {
      registrar(x) { const i = itens.findIndex(y => y.id === x.id); i >= 0 ? (itens[i] = x) : itens.push(x); itens.sort((a, b) => (a.ordem ?? 100) - (b.ordem ?? 100)); CA.bus.emit('registro:' + nome, x); return x; },
      tirar(id) { const i = itens.findIndex(y => y.id === id); if (i >= 0) itens.splice(i, 1); CA.bus.emit('registro:' + nome); },
      lista: () => itens.slice(), get: id => itens.find(x => x.id === id)
    };
  }
  CA.comandos = registro('comandos');        // {id,nome,icone,grupo,atalho:'mod+k',quando(),fazer(),oculto}
  CA.ajustes = registro('ajustes');          // {id,nome,icone,ordem,descricao,montar(caixa) -> desmontar?}
  CA.vistas = registro('vistas');            // {id,nome,icone,montar(caixa,args) -> desmontar?, largura:'texto'|'cheia'}
  CA.acoesMensagem = registro('acoesMensagem'); // {id,nome,icone,papel:'user'|'assistant'|undefined,principal,quando(no,conv),fazer(no,conv,botao)}
  CA.acoesConversa = registro('acoesConversa'); // {id,nome,icone,perigo,quando(conv),fazer(conv)}
  CA.ferramentasCompositor = registro('ferramentasCompositor'); // {id,nome,icone,descricao,ordem,quando(),fazer(ancora)} menu do "+"
  CA.itensLateral = registro('itensLateral'); // {id,nome,icone,ordem,fazer()}
  CA.blocosCodigo = registro('blocosCodigo'); // {id,nome,icone,quando(lang,codigo),fazer(codigo,lang,ctx)} botões nos blocos de código
  CA.ganchos = { sistema: [], antesEnviar: [], depoisResposta: [] }; // funções async

  /* ---------- partida ---------- */
  const partidas = [];
  CA.aoIniciar = (fn, ordem = 100) => partidas.push({ fn, ordem });
  CA.iniciar = async () => {
    partidas.sort((a, b) => a.ordem - b.ordem);
    for (const p of partidas) { try { await p.fn(); } catch (e) { console.error('[partida ' + (p.fn.name || p.ordem) + ']', e); } }
    CA.pronto = true; document.documentElement.classList.add('pronto'); CA.bus.emit('pronto');
  };

  /* ---------- tema ---------- */
  const escuro = mm('(prefers-color-scheme: dark)');
  CA.aplicarTema = () => {
    const h = document.documentElement, t = CA.prefs.get('tema');
    h.dataset.tema = t === 'auto' ? (escuro.matches ? 'escuro' : 'claro') : t;
    h.dataset.destaque = CA.prefs.get('destaque'); h.dataset.fonte = CA.prefs.get('fonteChat'); h.dataset.densidade = CA.prefs.get('densidade'); h.dataset.contraste = CA.prefs.get('contraste'); h.toggleAttribute('data-facil', CA.prefs.get('facil') === true);
    h.style.setProperty('--escala', CA.prefs.get('tamanhoFonte') / 100); h.classList.toggle('calmo', CA.amb.calmo);
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = getComputedStyle(h).getPropertyValue('--fundo').trim() || '#faf8f4';
    CA.bus.emit('tema', h.dataset.tema);
  };
  escuro.addEventListener('change', CA.aplicarTema);
  CA.bus.on('pref', ({ chave }) => { if (['tema', 'destaque', 'movimento', 'fonteChat', 'tamanhoFonte', 'densidade', 'contraste', 'facil'].includes(chave)) CA.aplicarTema(); });
  CA.aplicarTema();
})(window.CA);
