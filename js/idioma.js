/* Murmelyn: idioma da tela. Carrega antes de tudo, para cada texto já nascer traduzido.

   O texto em português é a própria chave. No código:
     T('Nova conversa')              texto fixo
     T`${n} de ${total} prontos`     com valores; a chave no dicionário é '{0} de {1} prontos'
   Cada idioma é um arquivo em js/idiomas/ que chama  CA.idioma.dicionario('fr', { 'Nova conversa': 'Nouvelle conversation', … }).
   O que faltar num idioma aparece em inglês, e o que faltar no inglês aparece em português.

   Qual idioma: o que a pessoa escolheu em Ajustes, Idioma. Sem escolha, o primeiro da lista do navegador que o app tenha
   (fr-CA serve para fr, zh-TW para zh) e, se não houver nenhum, inglês.
   Para um idioma que não está aqui, ou para completar um que está pela metade, a pessoa pode pedir à IA dela (js/funcoes/idiomas.js).
   Essa tradução fica só neste navegador, em murmelyn:dic:<código>. */
'use strict';
window.CA = window.CA || {};
(function (CA) {
  /* na ordem em que aparecem; nivel 'inteiro' = tudo traduzido, 'principal' = o que mais se vê */
  const LISTA = [
    { id: 'pt', nome: 'Português', local: 'pt-BR', nivel: 'original', ingles: 'Portuguese' },
    { id: 'en', nome: 'English', local: 'en-US', nivel: 'inteiro', ingles: 'English' },
    { id: 'es', nome: 'Español', local: 'es-419', nivel: 'inteiro', ingles: 'Spanish' },
    { id: 'zh', nome: '简体中文', local: 'zh-CN', nivel: 'principal', ingles: 'Simplified Chinese' },
    { id: 'hi', nome: 'हिन्दी', local: 'hi-IN', nivel: 'principal', ingles: 'Hindi' },
    { id: 'ar', nome: 'العربية', local: 'ar', nivel: 'principal', dir: 'rtl', ingles: 'Arabic' },
    { id: 'fr', nome: 'Français', local: 'fr-FR', nivel: 'principal', ingles: 'French' },
    { id: 'ru', nome: 'Русский', local: 'ru-RU', nivel: 'principal', ingles: 'Russian' },
    { id: 'id', nome: 'Bahasa Indonesia', local: 'id-ID', nivel: 'principal', ingles: 'Indonesian' },
    { id: 'de', nome: 'Deutsch', local: 'de-DE', nivel: 'principal', ingles: 'German' },
    { id: 'ja', nome: '日本語', local: 'ja-JP', nivel: 'principal', ingles: 'Japanese' },
    { id: 'tr', nome: 'Türkçe', local: 'tr-TR', nivel: 'principal', ingles: 'Turkish' },
    { id: 'ko', nome: '한국어', local: 'ko-KR', nivel: 'principal', ingles: 'Korean' },
    { id: 'it', nome: 'Italiano', local: 'it-IT', nivel: 'principal', ingles: 'Italian' }
  ];
  const RTL = /^(ar|he|fa|ur|ps|sd|ug|yi|ckb|dv)\b/, base = c => String(c || '').toLowerCase().replace('_', '-').split('-')[0].replace(/^iw$/, 'he').replace(/^in$/, 'id').replace(/^(no|nn)$/, 'nb');
  const ls = { ler(k) { try { return localStorage.getItem(CA.base + ':' + k); } catch (e) { return null; } }, por(k, v) { try { v == null ? localStorage.removeItem(CA.base + ':' + k) : localStorage.setItem(CA.base + ':' + k, v); return true; } catch (e) { return false; } } };
  const json = (t, alt) => { try { return t ? JSON.parse(t) ?? alt : alt; } catch (e) { return alt; } };
  const DIC = {}, tem = id => LISTA.some(l => l.id === id);
  /* idiomas que a pessoa criou com a IA dela: {id, nome} */
  for (const x of json(ls.ler('dic:lista'), [])) if (x && /^[a-z]{2,3}$/.test(x.id) && !tem(x.id)) LISTA.push({ id: x.id, nome: String(x.nome || x.id).slice(0, 40), local: x.id, nivel: 'seu', dir: RTL.test(x.id) ? 'rtl' : undefined, ingles: String(x.ingles || x.id).slice(0, 40) });
  function preferido(linguas) {
    for (const l of linguas || []) { const b = base(l); if (tem(b)) return { id: b, pedido: l }; }
    return { id: 'en', pedido: (linguas || [])[0] || '' };
  }
  const navegador = () => { try { return navigator.languages?.length ? [...navigator.languages] : [navigator.language || 'en']; } catch (e) { return ['en']; } };
  const escolhido = json(ls.ler('p:idioma'), 'auto'), auto = !tem(escolhido), achado = preferido(navegador()), id = auto ? achado.id : escolhido, def = LISTA.find(l => l.id === id);
  /* se o navegador diz pt-PT ou en-GB, datas e números seguem a região dele */
  const daRegiao = navegador().find(l => base(l) === id && /-/.test(l)), local = daRegiao || def.local, dir = def.dir || 'ltr';

  let meu = id === 'pt' ? null : json(ls.ler('dic:' + id), null); const faltas = new Set();
  function texto(k) {
    if (id === 'pt') return k; const a = DIC[id];
    if (a && k in a) return a[k]; if (meu && typeof meu[k] === 'string') return meu[k]; if (!faltas.has(k)) faltas.add(k);
    if (id !== 'en' && DIC.en && k in DIC.en) return DIC.en[k]; return k;
  }
  const chaves = new WeakMap(), cola = (t, v) => t.replace(/\{(\d)\}/g, (m, i) => +i < v.length ? String(v[+i]) : m);
  window.T = CA.T = function T(s, ...v) {
    if (typeof s === 'string') return id === 'pt' ? s : texto(s);
    if (id === 'pt') { let r = s[0]; for (let i = 0; i < v.length; i++) r += String(v[i]) + s[i + 1]; return r; }
    let k = chaves.get(s); if (!k) { k = s[0]; for (let i = 0; i < v.length; i++) k += `{${i}}` + s[i + 1]; chaves.set(s, k); }
    return cola(texto(k), v);
  };

  CA.idioma = {
    LISTA, DIC, id, local, dir, auto, nome: def.nome, ingles: def.ingles, nivel: def.nivel, preferido, base, navegador,
    /* como dizer à IA em que idioma responder na dúvida */
    paraIA: id === 'pt' ? (/^pt-pt/i.test(local) ? 'português de Portugal' : 'português do Brasil') : def.ingles,
    voz: { pt: 'pt-BR', en: 'en-US', es: 'es-ES', ar: 'ar-SA' }[id] && !(daRegiao && /^[a-z]{2,3}-[A-Z]{2}$/.test(daRegiao)) ? { pt: 'pt-BR', en: 'en-US', es: 'es-ES', ar: 'ar-SA' }[id] : /^[a-z]{2,3}-[A-Z]{2}$/.test(local) ? local : def.local,
    dicionario(qual, d) { DIC[qual] = Object.assign(DIC[qual] || Object.create(null), d); },
    escolher(novo) { ls.por('p:idioma', JSON.stringify(tem(novo) ? novo : 'auto')); location.reload(); },
    /* tradução feita pela IA da pessoa, ou importada de um arquivo */
    guardarMeu(qual, d, info) { const limpo = {}; for (const [k, v] of Object.entries(d || {})) if (typeof k === 'string' && typeof v === 'string' && v.length < 4000 && !['__proto__', 'constructor', 'prototype'].includes(k)) limpo[k] = v; if (info && !LISTA.some(l => l.id === qual && l.nivel !== 'seu')) { const l = json(ls.ler('dic:lista'), []).filter(x => x.id !== qual); l.push({ id: qual, ...info }); ls.por('dic:lista', JSON.stringify(l)); } if (qual === id) meu = limpo; return ls.por('dic:' + qual, JSON.stringify(limpo)); },
    meu: qual => json(ls.ler('dic:' + qual), {}), tirarMeu(qual) { ls.por('dic:' + qual, null); const l = json(ls.ler('dic:lista'), []).filter(x => x.id !== qual); ls.por('dic:lista', l.length ? JSON.stringify(l) : null); },
    chaves: () => Object.keys(DIC.en || {}), faltas: () => [...faltas],
    cobre(qual) { const n = Object.keys(DIC.en || {}).length; if (qual === 'pt' || !n) return 1; const d = DIC[qual] || {}, m = CA.idioma.meu(qual); let c = 0; for (const k in DIC.en) if (k in d || k in m) c++; return c / n; }
  };
  /* código que vai rodar em outro lugar (prévia, espaço isolado), onde T não existe: troca os textos dele antes de ir */
  CA.idioma.dentro = cod => id === 'pt' ? cod : cod.replace(/'((?:[^'\\\n]|\\.)*)'/g, (m, s) => /[A-ZÀ-Ú ]/.test(s) && DIC.en && s in DIC.en ? JSON.stringify(texto(s)) : m);
  const h = document.documentElement; h.lang = local; h.dir = dir;
  /* o que está escrito direto no index.html */
  CA.idioma.pagina = () => { if (id === 'pt') return; for (const n of document.querySelectorAll('[data-t]')) n.textContent = T(n.dataset.t); for (const n of document.querySelectorAll('[data-t-rotulo]')) n.setAttribute('aria-label', T(n.dataset.tRotulo)); };
})(window.CA);
