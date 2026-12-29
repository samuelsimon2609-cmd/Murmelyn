/* Murmelyn: cartões que a IA escreve e a pessoa usa (CA.pratos).
     ```receita     porções que refazem as medidas, um passo por vez e relógio
     ```roteiro     dias em abas, paradas com hora e mapa
     ```comparacao  lado a lado, com sim e não
     ```mensagem    versões prontas para copiar, WhatsApp ou e-mail
     ```traducao    original e tradução, com pronúncia e voz
   E a ferramenta clima__ver (Open-Meteo, sem chave), que pede licença antes de mandar o nome da cidade para fora.
   O formato é texto simples: legível se o app não estiver por perto. Os ler* devolvem null quando não dá para montar, e a pessoa vê o texto. */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el, ui = () => CA.ui, VIVOS = CA.blocosVivos, limpo = t => String(t || '').replace(/\*\*|__|`/g, '').trim();
  const cab = (icone, titulo, extra) => el('header.blv-topo', CA.icone(icone, 18), el('strong.blv-titulo', titulo), extra || null), copiar = async t => ui().aviso(await U.copiar(t) ? T('Copiado') : T('Não consegui copiar.'), { tipo: 'ok' }), sair = url => window.open(url, '_blank', 'noopener');

  /* ================= receita ================= */
  const FRACOES = { '½': .5, '¼': .25, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': .125 };
  function numeroNo(t) {
    const m = /^\s*(\d+(?:[.,]\d+)?)?\s*([½¼¾⅓⅔⅛])(?!\S*\d)|^\s*(\d+)\s*\/\s*(\d+)|^\s*(\d+)\s+(\d+)\s*\/\s*(\d+)|^\s*(\d+(?:[.,]\d+)?)/.exec(t); if (!m) return null; const f = x => parseFloat(String(x).replace(',', '.'));
    const mista = /^\s*(\d+)\s+(\d+)\s*\/\s*([1-9]\d*)/.exec(t); if (mista) return { n: +mista[1] + mista[2] / mista[3], resto: t.slice(mista[0].length) };
    const n = m[2] ? (m[1] ? f(m[1]) : 0) + FRACOES[m[2]] : m[3] ? +m[4] ? m[3] / m[4] : null : f(m[8]); return n == null ? null : { n, resto: t.slice(m[0].length) };
  }
  /* medida de cozinha: meia, um terço e um quarto saem como fração; grama e ml saem inteiros */
  function medida(n, resto) {
    if (/^\s*(g|gr|gramas?|ml|mg)\b/i.test(resto)) return U.num(n >= 20 ? Math.round(n) : Math.round(n * 10) / 10, 1); const i = Math.floor(n + 1e-6), d = n - i, f = Object.entries(FRACOES).find(([, v]) => Math.abs(v - d) < .04);
    if (d < .04) return String(i); if (d > .96) return String(i + 1); return f ? (i ? i + ' ' : '') + f[0] : U.num(Math.round(n * 10) / 10, 1);
  }
  function lerReceita(t) {
    const r = { titulo: '', porcoes: 0, info: [], ingredientes: [], passos: [], dicas: [] }; let onde = '';
    for (const linha of String(t).split('\n')) {
      const s = linha.trim(); if (!s) continue; const h = /^#{1,6}\s+(.+)$/.exec(s), sec = /^(?:#+\s*)?(ingredientes|ingredients|ingredientes?|passos|modo de preparo|preparo|preparaci[oó]n|steps|pasos|dicas|tips|consejos)\s*:?\s*$/i.exec(s);
      if (sec) { onde = /^ingr/i.test(sec[1]) ? 'ingredientes' : /^(dica|tip|conse)/i.test(sec[1]) ? 'dicas' : 'passos'; continue; } if (h && !r.titulo) { r.titulo = limpo(h[1]); continue; }
      const p = /^(?:por[cç][oõ]es|rende|serve|servings|serves|porciones|raciones)\s*:\s*(\d+)/i.exec(s); if (p) { r.porcoes = U.limitar(+p[1], 1, 200); continue; }
      const x = limpo(s.replace(/^(?:[-*•]|\d+[.)])\s*/, '')); if (!onde) { const i = /^([^:]{2,24}):\s*(.+)$/.exec(s); if (i) r.info.push([limpo(i[1]), limpo(i[2])]); continue; } if (h) { r[onde].push({ secao: limpo(h[1]) }); continue; } r[onde].push(onde === 'ingredientes' ? { texto: x, m: numeroNo(x) } : x);
    }
    r.porcoes = r.porcoes || 4; r.passos = r.passos.filter(x => typeof x === 'string').slice(0, 60); return r.titulo && r.ingredientes.length && r.passos.length ? r : null;
  }
  const minutosDe = t => { const m = /(\d+)(?:\s*(?:a|-|–|to)\s*\d+)?\s*(h(?:oras?|ours?|rs?)?|min(?:utos?|utes?)?|seg(?:undos?)?|sec(?:onds?)?)\b/i.exec(t); return !m ? 0 : /^h/i.test(m[2]) ? m[1] * 60 : /^s/i.test(m[2]) ? m[1] / 60 : +m[1]; };
  function relogio(min, nome) {
    let falta = Math.round(min * 60), fim = 0, t = 0; const b = ui().botao({ texto: '', icone: 'relogio', tam: 'p', fazer: () => { if (t) { clearInterval(t); t = 0; falta = Math.max(0, Math.round((fim - Date.now()) / 1000)); } else { if (!falta) falta = Math.round(min * 60); fim = Date.now() + falta * 1000; t = setInterval(tique, 500); } pinta(); } });
    const rel = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, pinta = () => { b.texto(t ? T`Pausar ${rel(falta)}` : falta === Math.round(min * 60) ? T`Marcar ${rel(falta)}` : falta ? T`Continuar ${rel(falta)}` : T('Marcar de novo')); b.classList.toggle('prt-roda', !!t); };
    const tique = () => { falta = Math.max(0, Math.round((fim - Date.now()) / 1000)); if (!falta) { clearInterval(t); t = 0; CA.sons?.tocar?.('ok'); navigator.vibrate?.([200, 100, 200]); ui().aviso(T`Tempo de “${nome.slice(0, 60)}” acabou`, { tipo: 'ok', ms: 12000 }); } pinta(); }; pinta(); return b;
  }
  function blocoReceita(c) {
    const r = lerReceita(c); if (!r) return null; let n = r.porcoes; const feitos = new Set(), rol = el('ul.prt-ingr', { role: 'list' }), quantas = el('strong', { 'aria-live': 'polite' });
    const linha = i => i.m ? [el('b', medida(i.m.n * n / r.porcoes, i.m.resto)), i.m.resto] : [i.texto], pinta = () => { quantas.textContent = n === 1 ? T('1 porção') : T`${n} porções`; rol.replaceChildren(...r.ingredientes.map((i, k) => i.secao ? el('li.blv-secao', i.secao) : el('li', { class: feitos.has(k) ? 'feito' : '' }, el('label', el('input', { type: 'checkbox', checked: feitos.has(k), onchange: e => { e.target.checked ? feitos.add(k) : feitos.delete(k); e.target.closest('li').classList.toggle('feito', e.target.checked); } }), el('span', linha(i)))))); }; pinta();
    const muda = d => () => { n = U.limitar(n + d, 1, 200); pinta(); }, texto = () => [r.titulo, quantas.textContent, '', ...r.ingredientes.map(i => i.secao || '- ' + (i.m ? medida(i.m.n * n / r.porcoes, i.m.resto) + i.m.resto : i.texto)), '', ...r.passos.map((p, k) => `${k + 1}. ${p}`)].join('\n');
    const cozinhar = () => {
      let k = 0; const meio = el('div.prt-coz'), rel = new Map(); let trava = null; navigator.wakeLock?.request?.('screen').then(w => { trava = w; }).catch(() => {});
      const pinta = () => { const m = minutosDe(r.passos[k]); if (m && !rel.has(k)) rel.set(k, relogio(m, r.passos[k])); meio.replaceChildren(el('span.blv-barra', { 'aria-hidden': 'true', style: { '--p': (k + 1) / r.passos.length } }), el('p.prt-num', T`Passo ${k + 1} de ${r.passos.length}`), el('p.prt-passo', { 'aria-live': 'polite' }, r.passos[k]), m ? rel.get(k) : null, el('div.prt-vai', ui().botao({ texto: T('Voltar'), icone: 'seta-esquerda', desligado: !k, fazer: () => { k--; pinta(); } }), ui().botao({ texto: T('Ouvir'), icone: 'alto-falante', fazer: () => CA.voz.falar(r.passos[k]) }), ui().botao({ texto: k === r.passos.length - 1 ? T('Pronto') : T('Próximo'), tipo: 'principal', fazer: () => { if (k === r.passos.length - 1) return d.fechar(); k++; pinta(); } }))); };
      pinta(); const d = ui().dialogo({ titulo: r.titulo, largura: 'g', corpo: meio, aoFechar: () => trava?.release?.().catch(() => {}) });
    };
    return el('section.blv.prt', { 'aria-label': r.titulo }, cab('cozinha', r.titulo, el('span.prt-porcoes', ui().botaoIcone('menos', T('Menos uma porção'), muda(-1), { tam: 'p' }), quantas, ui().botaoIcone('mais', T('Mais uma porção'), muda(1), { tam: 'p' }))),
      r.info.length ? el('p.prt-info', r.info.map(([a, b]) => el('span', a + ' ', el('b', b)))) : null, el('div.prt-duas', el('div', el('h4', T('Ingredientes')), rol), el('div', el('h4', T('Preparo')), el('ol.prt-passos', r.passos.map(p => el('li', p))))), r.dicas.length ? el('p.prt-dica', r.dicas.filter(x => typeof x === 'string').join(' ')) : null,
      el('footer.blv-pe', ui().botao({ texto: T('Cozinhar'), icone: 'tocar', tam: 'p', tipo: 'principal', fazer: cozinhar }), ui().botao({ texto: T('Lista de compras'), icone: 'lista', tam: 'p', tipo: 'quieto', fazer: () => { CA.listas.guardar({ titulo: T('Compras: ') + r.titulo, guardada: true, itens: r.ingredientes.map(i => i.secao ? { texto: i.secao, secao: true } : { texto: i.m ? medida(i.m.n * n / r.porcoes, i.m.resto) + i.m.resto : i.texto, feito: false }) }); ui().aviso(T('A lista está em Dia a dia.'), { tipo: 'ok' }); } }), ui().botao({ texto: T('Copiar'), icone: 'copiar', tam: 'p', tipo: 'quieto', fazer: () => copiar(texto()) })));
  }

  /* ================= roteiro ================= */
  function lerRoteiro(t) {
    const r = { titulo: '', lugar: '', dias: [] }; let d = null;
    for (const linha of String(t).split('\n')) { const s = linha.trim(); if (!s) continue; const h = /^(#+)\s+(.+)$/.exec(s); if (h) { if (h[1].length === 1 && !r.titulo) r.titulo = limpo(h[2]); else r.dias.push(d = { nome: limpo(h[2]), paradas: [] }); continue; } const l = /^(?:lugar|cidade|place|city|ciudad)\s*:\s*(.+)$/i.exec(s); if (l && !d) { r.lugar = limpo(l[1]); continue; }
      const m = /^(?:[-*•]|\d+[.)])\s*(?:(\d{1,2}(?::\d{2}|h\d{0,2})?)\s*[-–:|]?\s+)?([^|]+?)(?:\s*\|\s*(.+))?$/.exec(s); if (m && d) d.paradas.push({ hora: m[1] || '', nome: limpo(m[2]), nota: limpo(m[3]) }); }
    r.dias = r.dias.filter(x => x.paradas.length).slice(0, 30); return r.dias.length ? r : null;
  }
  function blocoRoteiro(c) {
    const r = lerRoteiro(c); if (!r) return null; const lugar = r.lugar ? ', ' + r.lugar : '', mapa = p => 'https://www.openstreetmap.org/search?query=' + encodeURIComponent(p + lugar), montar = d => caixa => { caixa.append(el('ol.prt-dia', d.paradas.map(p => el('li', el('span.prt-hora', p.hora), el('div', el('strong', p.nome), p.nota ? el('span', p.nota) : null), el('a.prt-mapa', { href: mapa(p.nome), target: '_blank', rel: 'noopener', 'aria-label': T`Ver ${p.nome} no mapa`, 'data-dica': T('Ver no mapa') }, CA.icone('mapa', 16)))))); };
    const calendario = () => {
      const c = ui().campo({ rotulo: T('Primeiro dia da viagem'), tipo: 'date', valor: new Date(Date.now() + 864e5).toLocaleDateString('sv') }); ui().dialogo({ titulo: T('Levar para o calendário'), descricao: T('Baixa um arquivo que o Google Agenda, o Outlook e o calendário do celular abrem.'), corpo: c, acoes: [{ texto: T('Cancelar'), tipo: 'quieto' }, { texto: T('Baixar'), tipo: 'principal', fazer: () => { if (!c.valor) return false; U.baixar((r.titulo || T('Roteiro')) + '.ics', new Blob([calendarioDe(r, c.valor)], { type: 'text/calendar' })); } }] });
    };
    const corpo = r.dias.length > 1 ? ui().abas(r.dias.map((d, i) => ({ id: 'd' + i, nome: d.nome, montar: montar(d) })), { rotulo: T('Dias') }) : el('div'); if (r.dias.length === 1) montar(r.dias[0])(corpo);
    return el('section.blv.prt', { 'aria-label': r.titulo || T('Roteiro') }, cab('rota', r.titulo || T('Roteiro')), corpo, el('footer.blv-pe', ui().botao({ texto: T('Levar para o calendário'), icone: 'calendario', tam: 'p', tipo: 'quieto', fazer: calendario }), ui().botao({ texto: T('Copiar'), icone: 'copiar', tam: 'p', tipo: 'quieto', fazer: () => copiar(c.trim()) })));
  }
  function calendarioDe(r, inicio) {
    const fuga = t => String(t).replace(/[\\;,]/g, x => '\\' + x).replace(/\n/g, '\\n'), p2 = n => String(n).padStart(2, '0'), ev = [], [a, m, d] = inicio.split('-').map(Number), data = x => `${x.getFullYear()}${p2(x.getMonth() + 1)}${p2(x.getDate())}`;
    r.dias.forEach((dia, i) => dia.paradas.forEach((p, k) => { const x = new Date(a, m - 1, d + i), h = /^(\d{1,2})(?:[:h](\d{2})?)?/.exec(p.hora); let q; if (h && +h[1] < 24) { x.setHours(+h[1], +(h[2] || 0)); const f = new Date(+x + 36e5), dt = y => `${data(y)}T${p2(y.getHours())}${p2(y.getMinutes())}00`; q = [`DTSTART:${dt(x)}`, `DTEND:${dt(f)}`]; } else { const f = new Date(a, m - 1, d + i + 1); q = [`DTSTART;VALUE=DATE:${data(x)}`, `DTEND;VALUE=DATE:${data(f)}`]; } ev.push('BEGIN:VEVENT', `UID:${U.uid()}-${i}-${k}@murmelyn`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, ...q, `SUMMARY:${fuga(p.nome)}`, ...(p.nota ? [`DESCRIPTION:${fuga(p.nota)}`] : []), ...(r.lugar ? [`LOCATION:${fuga(p.nome + ', ' + r.lugar)}`] : []), 'END:VEVENT'); }));
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Murmelyn//PT', ...ev, 'END:VCALENDAR'].join('\r\n') + '\r\n';
  }

  /* ================= comparação ================= */
  function lerComparacao(t) {
    const L = String(t).split('\n').map(x => x.trim()).filter(Boolean), titulo = limpo((L.find(x => /^#/.test(x)) || '').replace(/^#+\s*/, '')), v = L.find(x => /^>\s*/.test(x)), linhas = L.filter(x => x.includes('|')).map(x => x.replace(/^\||\|$/g, '').split('|').map(limpo)).filter(l => !l.every(c => /^:?-{2,}:?$|^$/.test(c)));
    if (linhas.length < 2) return null; const nomes = linhas[0].slice(1, 7); if (nomes.length < 2) return null; return { titulo, nomes, linhas: linhas.slice(1, 41).map(l => [l[0], ...nomes.map((_, i) => l[i + 1] || '')]), veredito: v ? limpo(v.replace(/^>\s*/, '')) : '' };
  }
  function blocoComparacao(c) {
    const r = lerComparacao(c); if (!r) return null; const cel = t => /^(sim|yes|s[ií]|✓|✔|true)$/i.test(t) ? el('span.prt-sim', CA.icone('certo', 17), el('span.so-leitor', T('Sim'))) : /^(n[aã]o|no|✗|✕|x|false)$/i.test(t) ? el('span.prt-nao', CA.icone('fechar', 16), el('span.so-leitor', T('Não'))) : t || '–';
    let so = false; const corpo = el('tbody'), pinta = () => corpo.replaceChildren(...r.linhas.filter(l => !so || new Set(l.slice(1).map(x => x.toLowerCase())).size > 1).map(l => el('tr', el('th', { scope: 'row' }, l[0]), l.slice(1).map(x => el('td', cel(x)))))); pinta(); const iguais = r.linhas.some(l => new Set(l.slice(1).map(x => x.toLowerCase())).size === 1);
    return el('section.blv.prt', { 'aria-label': r.titulo || T('Comparação') }, cab('colunas', r.titulo || T('Comparação')), el('div.prt-tab', { tabindex: 0, role: 'region', 'aria-label': r.titulo || T('Comparação') }, el('table', el('thead', el('tr', el('td'), r.nomes.map(n => el('th', { scope: 'col' }, n)))), corpo)), r.veredito ? el('p.prt-ver', r.veredito) : null, iguais ? el('footer.blv-pe', ui().interruptor({ rotulo: T('Só o que muda'), valor: false, aoMudar: v => { so = v; pinta(); } })) : null);
  }

  /* ================= mensagem ================= */
  function lerMensagem(t) {
    const r = { tipo: 'texto', versoes: [] }; let v = null; for (const linha of String(t).split('\n')) { const k = /^(?:tipo|type)\s*:\s*(.+)$/i.exec(linha.trim()), h = /^#{1,6}\s+(.+)$/.exec(linha.trim()), a = /^(?:assunto|subject|asunto)\s*:\s*(.+)$/i.exec(linha.trim()); if (k && !v) { r.tipo = /mail|correo/i.test(k[1]) ? 'email' : /whats|zap/i.test(k[1]) ? 'whatsapp' : 'texto'; continue; } if (h) { r.versoes.push(v = { nome: limpo(h[1]), assunto: '', corpo: '' }); continue; } if (!v) { if (!linha.trim()) continue; r.versoes.push(v = { nome: '', assunto: '', corpo: '' }); } if (a && !v.corpo.trim()) { v.assunto = limpo(a[1]); continue; } v.corpo += linha + '\n'; }
    r.versoes = r.versoes.map(x => ({ ...x, corpo: x.corpo.trim() })).filter(x => x.corpo).slice(0, 4); return r.versoes.length ? r : null;
  }
  function blocoMensagem(c) {
    const r = lerMensagem(c); if (!r) return null; const mail = r.tipo === 'email' || r.versoes.some(v => v.assunto);
    const montar = v => caixa => { const as = mail ? ui().campo({ rotulo: T('Assunto'), valor: v.assunto, aoMudar: x => { v.assunto = x; } }) : null, tx = ui().campo({ rotulo: T('Mensagem'), rotuloOculto: true, valor: v.corpo, linhas: U.limitar(v.corpo.split('\n').length + Math.floor(v.corpo.length / 70), 3, 14), aoMudar: x => { v.corpo = x; } });
      caixa.append(...[as, tx, el('footer.blv-pe', ui().botao({ texto: T('Copiar'), icone: 'copiar', tam: 'p', tipo: 'principal', fazer: () => copiar(v.corpo) }), mail ? ui().botao({ texto: T('Abrir no e-mail'), icone: 'externo', tam: 'p', fazer: () => { location.href = `mailto:?subject=${encodeURIComponent(v.assunto)}&body=${encodeURIComponent(v.corpo)}`; } }) : ui().botao({ texto: 'WhatsApp', icone: 'externo', tam: 'p', fazer: () => sair('https://wa.me/?text=' + encodeURIComponent(v.corpo)) }), navigator.share && CA.amb.toque ? ui().botao({ texto: T('Enviar'), icone: 'compartilhar', tam: 'p', fazer: () => navigator.share({ title: v.assunto || undefined, text: v.corpo }).catch(() => {}) }) : null)].filter(Boolean)); };
    const corpo = r.versoes.length > 1 ? ui().abas(r.versoes.map((v, i) => ({ id: 'v' + i, nome: v.nome || T`Versão ${i + 1}`, montar: montar(v) })), { rotulo: T('Versões') }) : el('div.abas-conteudo'); if (r.versoes.length === 1) montar(r.versoes[0])(corpo); return el('section.blv.prt.prt-msg', { 'aria-label': T('Mensagem pronta') }, cab('conversa', mail ? T('E-mail pronto') : T('Mensagem pronta')), corpo);
  }

  /* ================= tradução ================= */
  function lerTraducao(t) {
    const r = {}; let k = ''; for (const l of String(t).split('\n')) { const m = /^(de|para|original|tradu[cç][aã]o|pron[uú]ncia|nota|from|to|translation|pronunciation|note|traducci[oó]n|pronunciaci[oó]n|c[oó]digo|code)\s*:\s?(.*)$/i.exec(l.trim()); if (m) { const x = U.semAcento(m[1]).toLowerCase(); k = { from: 'de', to: 'para', traducao: 'traducao', translation: 'traducao', traduccion: 'traducao', pronunciation: 'pronuncia', pronunciacion: 'pronuncia', note: 'nota', code: 'codigo' }[x] || x; r[k] = m[2]; } else if (k) r[k] += '\n' + l; } for (const x in r) r[x] = r[x].trim(); return r.original && r.traducao ? r : null;
  }
  function blocoTraducao(c) {
    const r = lerTraducao(c); if (!r) return null; const cod = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(r.codigo || '') ? r.codigo : undefined, lado = (nome, t, extra) => el('div', el('span.blv-lado', nome), el('p', t), extra);
    return el('section.blv.prt', { 'aria-label': T('Tradução') }, cab('traduzir', T('Tradução')), el('div.prt-trad', lado(r.de || T('Original'), r.original), lado(r.para || T('Tradução'), r.traducao, r.pronuncia ? el('p.prt-pron', r.pronuncia) : null)), r.nota ? el('p.prt-dica', r.nota) : null, el('footer.blv-pe', ui().botao({ texto: T('Copiar tradução'), icone: 'copiar', tam: 'p', tipo: 'principal', fazer: () => copiar(r.traducao) }), ui().botao({ texto: T('Ouvir'), icone: 'alto-falante', tam: 'p', fazer: () => CA.voz.falar(r.traducao, cod ? { idioma: cod, aoErro: () => ui().aviso(T('Não achei voz para esse idioma neste aparelho.')) } : {}) })));
  }

  /* ================= clima ================= */
  const TEMPO = [[[0], T('Céu limpo'), 'sol'], [[1, 2], T('Sol e nuvens'), 'sol'], [[3], T('Nublado'), 'nuvem'], [[45, 48], T('Neblina'), 'nuvem'], [[51, 53, 55, 56, 57], T('Garoa'), 'chuva'], [[61, 63, 65, 66, 67, 80, 81, 82], T('Chuva'), 'chuva'], [[71, 73, 75, 77, 85, 86], T('Neve'), 'neve'], [[95, 96, 99], T('Temporal'), 'raio']], tempoDe = c => TEMPO.find(x => x[0].includes(+c)) || [0, T('Sem informação'), 'nuvem'];
  async function buscarClima({ cidade, dias = 5 }, sinal) {
    const pega = async u => { const r = await fetch(u, { signal: sinal }); if (!r.ok) throw new CA.ferramentas.Recado(T('O serviço de clima não respondeu. Tente daqui a pouco.')); return r.json(); }, lingua = CA.idioma.id.slice(0, 2), n = U.limitar(Math.round(+dias) || 5, 1, 10);
    const g = await pega(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=${lingua}&name=${encodeURIComponent(String(cidade).split(',')[0].trim())}`), l = g.results?.[0]; if (!l) throw new CA.ferramentas.Recado(`Não achei "${cidade}". Tente só o nome da cidade.`); const f = l.country_code === 'US';
    const d = await pega(`https://api.open-meteo.com/v1/forecast?latitude=${l.latitude}&longitude=${l.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=${n}${f ? '&temperature_unit=fahrenheit&wind_speed_unit=mph' : ''}`);
    return { lugar: [l.name, l.admin1, l.country].filter(Boolean).join(', '), un: f ? '°F' : '°C', vento: f ? 'mph' : 'km/h', agora: { t: Math.round(d.current.temperature_2m), s: Math.round(d.current.apparent_temperature), u: d.current.relative_humidity_2m, v: Math.round(d.current.wind_speed_10m), c: d.current.weather_code }, dias: d.daily.time.map((q, i) => ({ q, c: d.daily.weather_code[i], max: Math.round(d.daily.temperature_2m_max[i]), min: Math.round(d.daily.temperature_2m_min[i]), chuva: d.daily.precipitation_probability_max[i] ?? 0 })) };
  }
  const icTempo = x => CA.icone({ sol: 'sol', nuvem: 'nuvem', chuva: 'chuva', neve: 'neve', raio: 'raio' }[x], 20);
  function cartaoClima(x) {
    const a = tempoDe(x.agora.c), lo = Math.min(...x.dias.map(d => d.min)), hi = Math.max(...x.dias.map(d => d.max), lo + 1), dia = (q, i) => i === 0 ? T('Hoje') : new Date(q + 'T12:00').toLocaleDateString(CA.idioma.local, { weekday: 'short' }).replace('.', '');
    return el('section.blv.prt.prt-clima', { 'aria-label': T`Tempo em ${x.lugar}` }, el('header', el('div', el('strong', x.lugar), el('span', a[1])), el('span.prt-graus', icTempo(a[2]), x.agora.t + '°')), el('p.prt-info', el('span', T('Sensação '), el('b', x.agora.s + x.un)), el('span', T('Umidade '), el('b', x.agora.u + '%')), el('span', T('Vento '), el('b', `${x.agora.v} ${x.vento}`))),
      el('ul.prt-dias', { role: 'list' }, x.dias.map((d, i) => { const t = tempoDe(d.c); return el('li', el('span', dia(d.q, i)), el('span', { role: 'img', 'aria-label': t[1] }, icTempo(t[2])), el('span.prt-chuva', d.chuva >= 10 ? d.chuva + '%' : ''), el('span', d.min + '°'), el('i', { 'aria-hidden': 'true', style: { '--a': (d.min - lo) / (hi - lo), '--b': (hi - d.max) / (hi - lo) } }), el('span', d.max + '°')); })), el('p.prt-fonte', T('Dados de '), el('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener' }, 'Open-Meteo.com'), ', CC BY 4.0'));
  }
  CA.ferramentas.registrarCaixa({ id: 'clima', nome: T('Tempo e previsão'), apelido: 'clima', icone: 'sol', descricao: T('Previsão de qualquer cidade, pela Open-Meteo, sem chave'), ligada: () => CA.prefs.get('caixaClima', true) !== false, ligar: v => CA.prefs.set('caixaClima', v), quando: c => CA.assunto(c, /tempo|clima|chuva|chover|frio|calor|previs[aã]o|temperatura|guarda-chuva|casaco|weather|forecast|rain|lluvia/i), ferramentas: [
    { nome: 'ver', titulo: T('Ver o tempo'), icone: 'sol', perguntar: true, pergunta: T('Posso ver a previsão? O nome da cidade vai para a Open-Meteo.'), descricao: 'Mostra o tempo de agora e a previsão de uma cidade num cartão. Depois, responda em uma ou duas frases, sem repetir os números.', esquema: { type: 'object', properties: { cidade: { type: 'string', description: 'Nome da cidade' }, dias: { type: 'integer', description: 'De 1 a 10. Padrão 5.' } }, required: ['cidade'] }, resumo: a => a.cidade,
      fazer: async (a, { sinal, parte }) => { const x = await buscarClima(a, sinal); if (parte) parte.clima = x; return `${x.lugar}. Agora ${x.agora.t}${x.un}, ${tempoDe(x.agora.c)[1]}, sensação ${x.agora.s}, umidade ${x.agora.u}%, vento ${x.agora.v} ${x.vento}.\n` + x.dias.map(d => `${d.q}: ${d.min} a ${d.max}, ${tempoDe(d.c)[1]}, chuva ${d.chuva}%`).join('\n'); } }] });
  CA.ferramentas.visuais.set('clima__ver', p => p.clima ? cartaoClima(p.clima) : null);

  /* ================= registro e instruções ================= */
  for (const [nomes, fn] of [[['receita', 'recipe', 'receta'], blocoReceita], [['roteiro', 'itinerario', 'itinerário', 'itinerary'], blocoRoteiro], [['comparacao', 'comparação', 'comparison', 'comparacion'], blocoComparacao], [['mensagem', 'message', 'mensaje'], blocoMensagem], [['traducao', 'tradução', 'translation', 'traduccion'], blocoTraducao]]) for (const n of nomes) VIVOS.set(n, fn);
  /* o formato inteiro só vai quando o assunto aparece: nas outras mensagens não custa nada */
  const GUIAS = [
    [/receita|cozinh|ingrediente|recipe|cook|receta|bolo|assar|jantar|almo[cç]o/, '```receita → "# Nome", "porções: 4", "tempo: 40 min", depois "ingredientes:" com linhas "- 200 g de farinha" (número primeiro) e "passos:" com linhas "- ..." (escreva o tempo no passo, como "asse por 30 min").'],
    [/roteiro|viage|viaj|itiner|passeio|trip|travel|turis|conhecer/, '```roteiro → "# Título", "lugar: Cidade", depois "## Dia 1" e linhas "- 09:00 Nome da parada | uma dica curta".'],
    [/compar|\bvs\b|versus|melhor entre|qual (?:é )?melhor|diferen[cç]a|ou o\b|choose|which/, '```comparacao → "# Título" e uma tabela "| | Opção A | Opção B |", uma linha por critério, com valores curtos ou sim/não. Termine com "> para quem cada uma serve".'],
    [/mensagem|e-?mail|whats|zap|escrev[ae] (?:pra|para|um)|responder|message|mensaje|recado/, '```mensagem → "tipo: whatsapp" ou "tipo: email", depois uma a três versões, cada uma com "## Nome da versão", "assunto: ..." se for e-mail, e o texto. Use versões só quando elas levam a resultados diferentes.'],
    [/tradu[zc]|translat|como (?:se )?(?:diz|fala|escreve)|em ingl[eê]s|em espanhol|how do (?:you|i) say/, '```traducao → linhas "de: Português", "para: Japonês", "codigo: ja-JP", "original: ...", "traducao: ...", "pronuncia: ..." se o alfabeto for outro, e "nota: ..." se ajudar. Só para frases curtas.']
  ];
  CA.ganchos.sistema.push(c => { if (!c || c.codlyn || c.buildlyn || CA.voz?.conversa?.ligada?.()) return ''; const u = CA.conversas.caminho(c).filter(n => n.papel === 'user').slice(-2), t = U.semAcento(u.map(n => CA.conversas.textoDe(n)).join(' ')).toLowerCase(), cru = u.map(n => CA.conversas.textoDe(n)).join(' ').toLowerCase(), l = GUIAS.filter(([re]) => re.test(cru) || re.test(t)).map(x => x[1]); return l.length ? ['Se o pedido for destes, responda com o bloco, que aqui vira um cartão de usar. No máximo um por resposta, com o texto em volta curto e sem repetir o que está nele:', ...l].join('\n') : ''; });
  CA.pratos = { lerReceita, lerRoteiro, lerComparacao, lerMensagem, lerTraducao, medida, numeroNo, minutosDe, calendarioDe, buscarClima, cartaoClima };
})(window.CA);
