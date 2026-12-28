/* Murmelyn: até a versão 1.9 o app guardava tudo com outro nome no navegador. Este arquivo traz esses dados uma vez.
   É o único lugar, com sw.js e os testes, onde o nome antigo aparece.

   Como funciona
     1. Copia preferências e banco para os nomes novos e relê cada registro para comparar.
     2. Só depois de tudo conferido o app passa a usar os nomes novos (CA.base).
     3. Se algo falha no meio, o app segue nos dados antigos, inteiros, e tenta de novo depois.
   Os dados antigos não são apagados. Só o que a pessoa apaga no app some também de lá, para apagar ser apagar de verdade.

   CA.base                 'murmelyn' ou, enquanto a cópia não termina, o nome antigo
   CA.nomeNovo(tipo)       aceita o nome antigo de um formato e devolve o novo
   CA.mudanca.garantir()   promessa resolvida quando dá para abrir o banco; o banco espera por ela */
'use strict';
window.CA = window.CA || {};
(function (CA) {
  const NOVO = 'murmelyn', VELHO = 'chatai', LOJAS = ['conversas', 'pastas', 'assistentes', 'prompts', 'arquivos', 'uso', 'imagens', 'kv'], PESADAS = ['arquivos', 'imagens'], DIA = 864e5;
  CA.nomeNovo = s => String(s ?? '').replace(/^(?:chat-ai|chatai)(?=[-1])/, NOVO);
  CA.arquivoDoApp = '(?:chat-ai|murmelyn)-';           // começo do nome das cópias, antigas e novas
  CA.codigoDoApp = '(?:chatai|murmelyn)1\\.';          // começo dos códigos de projeto, antigos e novos

  const L = {
    ler: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, por: (k, v) => { localStorage.setItem(k, v); }, tirar: k => { try { localStorage.removeItem(k); } catch (e) { /* bloqueado */ } },
    todas: base => { const r = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k?.startsWith(base + ':')) r.push(k.slice(base.length + 1)); } } catch (e) { /* bloqueado */ } return r; }
  };
  const MARCA = NOVO + ':base', ANDANDO = NOVO + ':andando', FALHOU = NOVO + ':falhou', dormir = ms => new Promise(r => setTimeout(r, ms));
  const pronta = () => /^(nova|pronta:\d+)$/.test(L.ler(MARCA) || ''), quandoFoi = () => +(/^pronta:(\d+)$/.exec(L.ler(MARCA) || '') || [])[1] || 0;
  CA.base = pronta() || !L.todas(VELHO).length ? NOVO : VELHO;
  let servico = null, antigo = quandoFoi() > 0;

  /* ---------- banco ---------- */
  /* sem `criar`, um banco que não existe devolve null e não é criado */
  function abrirBanco(nome, criar) {
    return new Promise((ok, no) => {
      let r, fim = false, vazio = false; const sair = (f, v) => { if (fim) { if (f === ok) v?.close?.(); return; } fim = true; clearTimeout(t); f(v); }, t = setTimeout(() => sair(no, new Error('o banco não respondeu')), 6000);
      try { r = criar ? indexedDB.open(nome, 1) : indexedDB.open(nome); } catch (e) { return sair(no, e); }
      r.onupgradeneeded = () => { if (!criar) { vazio = true; r.transaction.abort(); return; } for (const l of criar) if (!r.result.objectStoreNames.contains(l)) r.result.createObjectStore(l, { keyPath: 'id' }); };
      r.onsuccess = () => { const b = r.result; b.onversionchange = () => b.close(); sair(ok, b); };
      r.onerror = e => { e.preventDefault?.(); vazio ? sair(ok, null) : sair(no, r.error || new Error('o banco não abriu')); }; r.onblocked = () => sair(no, new Error('banco preso por outra aba'));
    });
  }
  const tx = (b, loja, modo, fn) => new Promise((ok, no) => { const t = b.transaction(loja, modo), r = fn(t.objectStore(loja)); t.oncomplete = () => ok(Array.isArray(r) ? r.map(x => x.result) : r?.result); t.onerror = t.onabort = () => no(t.error || new Error('gravação interrompida')); });
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  async function copiarBanco(de, para, limpar, bater) {
    for (const l of [...de.objectStoreNames].filter(x => para.objectStoreNames.contains(x))) {
      if (limpar) await tx(para, l, 'readwrite', s => s.clear());
      const ja = new Set(await tx(para, l, 'readonly', s => s.getAllKeys())), ks = (await tx(de, l, 'readonly', s => s.getAllKeys())).filter(k => !ja.has(k)), n = PESADAS.includes(l) ? 1 : 40;
      for (let i = 0; i < ks.length; i += n) {
        const g = ks.slice(i, i + n), vem = (await tx(de, l, 'readonly', s => g.map(k => s.get(k)))).filter(Boolean); if (!vem.length) continue;
        await tx(para, l, 'readwrite', s => vem.map(x => s.put(x))); const foi = await tx(para, l, 'readonly', s => vem.map(x => s.get(x.id)));
        if (vem.some((x, j) => !igual(x, foi[j]))) throw new Error('a cópia não bateu em ' + l); bater();
      }
      const la = new Set(await tx(para, l, 'readonly', s => s.getAllKeys())); if (ks.some(k => !la.has(k))) throw new Error('faltou registro em ' + l);
    }
  }

  /* ---------- a cópia ---------- */
  async function trazer() {
    const refeita = L.ler(ANDANDO) != null, velhas = L.todas(VELHO), quando = Date.now(); let de = null, para = null, antes = null, antes2 = null, mexeu = false, minha = false;
    const bater = () => { try { L.por(ANDANDO, String(Date.now())); } catch (e) { /* sem espaço: a cópia do banco ainda pode dar certo */ } };
    try {
      de = await abrirBanco(VELHO); if (!de && !velhas.length) { try { L.por(MARCA, 'nova'); } catch (e) { /* bloqueado */ } return NOVO; }
      para = await abrirBanco(NOVO, LOJAS);
      const feita = await tx(para, 'kv', 'readonly', s => s.get('mudanca'));          // só faltou a marca
      if (!feita) {
        const e = await navigator.storage?.estimate?.().catch(() => null); if (de && e?.quota && e.quota - e.usage < e.usage * .9) throw new DOMException('pouco espaço para copiar', 'QuotaExceededError');
        minha = refeita || !(await Promise.all(LOJAS.map(l => tx(para, l, 'readonly', s => s.count())))).some(Boolean); bater(); mexeu = true;   // minha: o que está nos nomes novos veio só desta cópia
        for (const k of velhas) { if (!refeita && L.ler(NOVO + ':' + k) != null) continue; const v = L.ler(VELHO + ':' + k); if (v == null) continue; L.por(NOVO + ':' + k, v); if (L.ler(NOVO + ':' + k) !== v) throw new Error('preferência não gravou'); }
        if (de) await copiarBanco(de, para, refeita, bater);
        /* o desfazer da última importação é um extra: se não vier, o resto vale */
        try { antes = await abrirBanco(VELHO + '-antes'); if (antes) { antes2 = await abrirBanco(NOVO + '-antes', ['itens']); await copiarBanco(antes, antes2, refeita, bater); } } catch (x) { console.warn('[mudança] desfazer', x); }
        await tx(para, 'kv', 'readwrite', s => s.put({ id: 'mudanca', quando }));
      }
      L.por(MARCA, 'pronta:' + (feita?.quando || quando)); if (!pronta()) throw new Error('a marca não gravou'); L.tirar(ANDANDO); L.tirar(FALHOU); antigo = true;
      try { L.por(VELHO + ':dados-mudou', String(Date.now())); } catch (x) { /* só avisa abas da versão antiga */ }
      return NOVO;
    } catch (e) {
      console.warn('[mudança] os dados continuam no lugar antigo', e);
      if (mexeu && !minha) return NOVO; if (mexeu) { for (const k of L.todas(NOVO)) if (k !== 'base') L.tirar(NOVO + ':' + k); if (para) for (const l of LOJAS) await tx(para, l, 'readwrite', s => s.clear()).catch(() => {}); }
      try { L.por(FALHOU, (e?.name === 'QuotaExceededError' ? 'q' : 'e') + Date.now()); } catch (x) { /* sem espaço nem para isso */ }
      return de || velhas.length ? VELHO : NOVO;
    } finally { for (const b of [de, para, antes, antes2]) b?.close(); }
  }

  /* Duas abas abrindo juntas: uma copia, a outra espera. Se a que copia parar, a outra segue nos dados antigos. */
  async function esperarVez() {
    const travas = navigator.locks?.request, comeco = Date.now();
    for (;;) {
      if (pronta()) return NOVO;
      const f = /^q(\d+)$/.exec(L.ler(FALHOU) || ''); if (f && Date.now() - f[1] < 36e5) return VELHO;   // sem espaço há pouco: não repete a cada abertura
      const batida = +L.ler(ANDANDO) || 0, viva = Date.now() - batida < 20000;
      if (travas) { let r = null; await navigator.locks.request(NOVO + '-mudanca', { ifAvailable: true }, async t => { if (t) r = pronta() ? NOVO : await trazer(); }).catch(async () => { r ||= await trazer(); }); if (r) return r; }
      else if (!viva) return trazer();
      if (!viva && Date.now() - comeco > 20000) return L.todas(VELHO).length ? VELHO : NOVO;
      await dormir(250);
    }
  }
  function mostrar() {
    if (!document.body) return null; const n = document.createElement('div'); n.className = 'mudanca-aviso'; n.setAttribute('role', 'status'); const t = 'Organizando seus dados para a versão nova. Deixe esta aba aberta.'; n.textContent = window.T ? window.T(t) : t; document.body.append(n); return n;
  }
  async function garantir() {
    if (pronta()) { CA.base = NOVO; return; }
    let aviso = null; const t = setTimeout(() => { aviso = mostrar(); }, 1200); CA.mudanca.andando = true;
    try { CA.base = await esperarVez(); } catch (e) { console.warn('[mudança]', e); } finally { clearTimeout(t); aviso?.remove(); CA.mudanca.andando = false; }
  }

  /* ---------- depois da mudança ---------- */
  /* Uma aba da versão antiga pode ter ficado aberta e gravado mais coisas: por uma semana, o que for mais novo lá vem também */
  async function recolher() {
    const q = quandoFoi(); if (CA.base !== NOVO || !q || Date.now() - q > 7 * DIA) return 0; let de = null, para = null, n = 0; const data = x => +x?.mudada || +x?.mudado || +x?.atualizado || +x?.atualizada || +x?.quando || +x?.criada || 0;
    try {
      de = await abrirBanco(VELHO); if (!de) return 0; para = await abrirBanco(NOVO, LOJAS);
      for (const l of LOJAS.filter(x => x !== 'kv' && de.objectStoreNames.contains(x))) for (const k of await tx(de, l, 'readonly', s => s.getAllKeys())) {
        if (PESADAS.includes(l) && await tx(para, l, 'readonly', s => s.count(k))) continue; const x = await tx(de, l, 'readonly', s => s.get(k)); if (!x || data(x) <= q) continue;
        const y = await tx(para, l, 'readonly', s => s.get(k)); if (y && (igual(x, y) || data(y) > q && l !== 'conversas')) continue;
        if (y && data(y) > q) { const id = k + '-antiga'; if (await tx(para, l, 'readonly', s => s.count(id))) continue; x.id = id; }   // mudou dos dois lados: ficam as duas
        await tx(para, l, 'readwrite', s => s.put(x)); n++;
      }
      for (const k of L.todas(VELHO)) if (/^k:/.test(k) && L.ler(NOVO + ':' + k) == null) { L.por(NOVO + ':' + k, L.ler(VELHO + ':' + k)); n++; }
    } catch (e) { console.warn('[mudança] recolher', e); } finally { de?.close(); para?.close(); }
    return n;
  }
  async function noAntigo(fn) { if (CA.base !== NOVO || !antigo) return; try { const b = await abrirBanco(VELHO); if (!b) return void (antigo = false); try { await fn(b); } finally { b.close(); } } catch (e) { console.warn('[mudança] antigo', e); } }
  CA.mudanca = {
    andando: false, garantir: () => (servico ||= garantir()), recolher,
    /* o que a pessoa apaga aqui sai também do lugar antigo */
    esquecerPreferencia: k => { if (CA.base === NOVO) L.tirar(VELHO + ':' + k); },
    esquecer: (loja, id) => noAntigo(b => b.objectStoreNames.contains(loja) && tx(b, loja, 'readwrite', s => s.delete(id))),
    async esquecerTudo() {
      if (CA.base !== NOVO) return; for (const k of L.todas(VELHO)) L.tirar(VELHO + ':' + k);
      await noAntigo(async b => { for (const l of b.objectStoreNames) await tx(b, l, 'readwrite', s => s.clear()); });
      try { const b = await abrirBanco(VELHO + '-antes'); if (b) { for (const l of b.objectStoreNames) await tx(b, l, 'readwrite', s => s.clear()); b.close(); } } catch (e) { /* não havia */ }
      for (const n of [VELHO, VELHO + '-antes']) try { indexedDB.deleteDatabase(n); } catch (e) { /* já está vazio */ }
      antigo = false; try { L.por(MARCA, 'nova'); } catch (e) { /* bloqueado */ }
    }
  };
})(window.CA);
