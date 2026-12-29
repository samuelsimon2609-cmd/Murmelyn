/* Murmelyn: os dados da pessoa. Exportar, cópia de segurança, trazer histórico, espaço e o cofre das chaves.

   CA.dados
     exportar(conv, {formato:'html'|'pdf'|'md'|'txt'|'json', todas, pensar}) -> {nome, tipo, conteudo}   só monta, não baixa
     abrirExportar(conv)              diálogo de exportação            copiarMarkdown(conv, {todas, pensar})
     criarCopia({anexos, senhaChaves, compactar, aoAndar}) -> {nome, blob, resumo}       abrirCopia()  diálogo
     ler(arquivo, {aoAndar}) -> plano descobre sozinho o que é: cópia, conversa solta, ChatGPT, Claude ou Gemini (zip, json ou gz)
     aplicar(plano, {modo:'juntar'|'trocar', tipos, senha, aoAndar}) -> resumo      grava, guardando antes o que vai mudar
     desfazer()                       volta ao que era antes da última importação      temDesfazer() -> {quando, texto}|null
     abrirArquivo(arquivo?)           escolhe, mostra o que tem dentro e pergunta
     espaco() -> {usado, total, garantido, itens}   limparTemporarios() -> bytes   apagarTudo()
     recarregarPagina()               ponto único, para os testes trocarem
   CA.dados.cofre
     disponivel() motivo() existe() travado() ids() criar(senha) destravar(senha) -> bool  travar() trocarSenha(atual, nova) -> bool
     desfazer()  volta as chaves para fora do cofre     esquecer()  apaga o cofre e as chaves dele
     garantir() -> Promise<bool>      se estiver trancado, pede a senha. Use antes de precisar de uma chave.
   CA.chaves.cofre = {get, set, tem, tirar} síncrono, como o núcleo espera. Só existe quando o navegador sabe cifrar.
   Eventos: 'cofre' {estado:'sem'|'travado'|'aberto'}, 'dados:importou' {modo}. */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el, D = CA.dados = {}, C = () => CA.conversas, ui = () => CA.ui;
  const MB = 1048576, DIA = 864e5, LIMITE_TEXTO = 480 * MB;   // o navegador não segura um texto muito maior que isto
  Object.assign(CA.prefs.padroes, { 'dados.lembrar': true, 'dados.formato': 'html', 'cofre.minutos': 30, 'cofre.pedir': 'abrir' });
  const pref = k => CA.prefs.get(k);
  class Falha extends Error {}                                // erro com texto pronto para a pessoa
  const dizer = (e, alt) => { if (!(e instanceof Falha)) console.error('[dados]', e && e.name, e && e.message); return e instanceof Falha ? e.message : alt; };
  const conta = (n, um, muitos) => U.num(n) + ' ' + (n === 1 ? um : muitos);
  const obj = v => v && typeof v === 'object' && !Array.isArray(v), str = v => typeof v === 'string' ? v : '', num = (v, alt = 0) => Number.isFinite(v) ? v : alt;
  const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const dataLonga = t => new Date(t).toLocaleDateString(CA.idioma.local, { day: 'numeric', month: 'long', year: 'numeric' });
  const quando = t => { const d = U.dataCurta(t); return /^\d\d:/.test(d) ? T('hoje às ') + d : d.toLowerCase(); };
  const nomeArquivo = (t, ext) => (U.semAcento(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'conversa') + '.' + ext;
  const hoje = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
  /* Trabalho longo cede a vez para a tela a cada 14 ms */
  let fatia = 0; const respirar = () => { const a = performance.now(); if (a - fatia < 14) return null; return U.espera(0).then(() => { fatia = performance.now(); }); };
  const paraB64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768)); return btoa(s); };
  const deB64 = s => { const b = atob(s), r = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) r[i] = b.charCodeAt(i); return r; };
  function chavesLocais(prefixo) { const r = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(CA.base + ':' + prefixo)) r.push(k.slice(CA.base.length + 1)); } } catch (e) { /* bloqueado */ } return r; }

  /* ================= cifra ================= */
  const VOLTAS = 600000, txt = s => new TextEncoder().encode(s);
  const podeCifrar = () => { try { return window.isSecureContext !== false && !!(crypto.subtle && crypto.subtle.deriveKey && crypto.getRandomValues); } catch (e) { return false; } };
  async function derivar(senha, sal, voltas) {
    const base = await crypto.subtle.importKey('raw', txt(String(senha).normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: voltas }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  const sorte = n => crypto.getRandomValues(new Uint8Array(n));
  /* Cada gravação usa um iv novo: repetir iv com a mesma chave quebraria a cifra */
  async function fechar(chave, o, uso) { const iv = sorte(12), c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: txt(uso) }, chave, txt(JSON.stringify(o))); return { iv: paraB64(iv), dados: paraB64(new Uint8Array(c)) }; }
  /* null = senha errada ou arquivo mexido */
  async function abrirCaixa(chave, cx, uso) { return await umaCaixa(chave, cx, uso) ?? umaCaixa(chave, cx, uso.replace('murmelyn', 'chat-ai')); }   // caixas fechadas até a 1.9 levam o nome antigo
  async function umaCaixa(chave, cx, uso) { try { const b = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(cx.iv), additionalData: txt(uso) }, chave, deB64(cx.dados)); return JSON.parse(new TextDecoder().decode(b)); } catch (e) { return null; } }
  /* `voltas` vem do arquivo: sem teto, um arquivo malicioso travaria a página */
  const caixaValida = c => obj(c) && Number.isInteger(c.voltas) && c.voltas >= 100000 && c.voltas <= 5000000 && [c.sal, c.iv, c.dados].every(s => typeof s === 'string' && s.length < 2e6 && /^[A-Za-z0-9+/]+=*$/.test(s));
  const soChaves = o => { const r = Object.create(null); if (obj(o)) for (const k of Object.keys(o)) if (/^[\w:.-]{1,90}$/.test(k) && k !== '__proto__' && typeof o[k] === 'string' && o[k] && o[k].length < 20000) r[k] = o[k]; return r; };

  /* ================= cofre ================= */
  const cofre = D.cofre = (() => {
    const USO = 'murmelyn-cofre';
    let chave = null, mapa = null, fila = Promise.resolve(), relogio = null, ultimo = Date.now(), pedindo = null;
    let espera = Object.create(null);                 // chave mandada para o cofre antes de ele estar aberto
    const ler = () => { let c = null; try { c = JSON.parse(CA.ls.ler('cofre') || 'null'); } catch (e) { /* estragado */ } return caixaValida(c) && Array.isArray(c.ids) ? c : null; };
    const existe = () => !!ler(), travado = () => !mapa && existe(), ids = () => mapa ? Object.keys(mapa) : ler()?.ids.filter(i => typeof i === 'string') || [];
    const motivo = () => podeCifrar() ? '' : CA.amb.arquivoLocal ? T('O navegador não libera criptografia para este arquivo aberto do aparelho. Abra o Murmelyn por um endereço https para usar o cofre.') : location.protocol === 'http:' ? T('O navegador só libera criptografia em endereço https. Abra o Murmelyn por https para usar o cofre.') : T('Este navegador não tem a criptografia que o cofre precisa.');
    /* provId vazio: as telas se atualizam, e as listas de modelos guardadas continuam valendo */
    function avisar() { CA.bus.emit('cofre', { estado: mapa ? 'aberto' : existe() ? 'travado' : 'sem' }); CA.bus.emit('chaves', { provId: '' }); CA.bus.emit('provedores', { provId: '' }); }
    function gravar() {
      const k = chave; if (!k) return fila;
      return (fila = fila.catch(() => {}).then(async () => {
        if (k !== chave || !mapa) return; const c = ler(), foto = { ...mapa }; if (!c) return;
        const cx = await fechar(k, foto, USO); if (k !== chave) return;
        if (!CA.ls.gravar('cofre', JSON.stringify({ v: 1, sal: c.sal, voltas: c.voltas, ids: Object.keys(foto), ...cx }))) ui()?.aviso?.(T('Não consegui guardar o cofre. O espaço do navegador pode ter acabado.'), { tipo: 'erro' });
      }));
    }
    async function novaCaixa(senha, conteudo) {
      const sal = sorte(16), k = await derivar(senha, sal, VOLTAS), cx = { v: 1, sal: paraB64(sal), voltas: VOLTAS, ids: Object.keys(conteudo), ...await fechar(k, conteudo, USO) };
      const antes = CA.ls.ler('cofre'), certo = CA.ls.gravar('cofre', JSON.stringify(cx));
      // só confia depois de reler e abrir o que ficou gravado
      if (!certo || !ler() || !(await abrirCaixa(k, ler(), USO))) { antes ? CA.ls.gravar('cofre', antes) : CA.ls.tirar('cofre'); throw new Falha(T('Não consegui gravar o cofre neste navegador. Suas chaves continuam onde estavam.')); }
      return k;
    }
    function abriu(k, conteudo) { chave = k; mapa = Object.assign(Object.create(null), conteudo); if (Object.keys(espera).length) { Object.assign(mapa, espera); espera = Object.create(null); gravar(); } vigiar(); avisar(); }

    /* ---- trancar sozinho ---- */
    const SINAIS = ['pointerdown', 'keydown', 'wheel', 'touchstart'], mexeu = () => { ultimo = Date.now(); }, prazo = () => (+pref('cofre.minutos') || 0) * 60000;
    const ocupado = () => !!C()?.gerandoAqui?.size || !!CA.voz?.conversa?.ligada?.();
    function conferir() {
      clearTimeout(relogio); relogio = null; if (!mapa || !prazo()) return; const falta = ultimo + prazo() - Date.now();
      if (falta <= 0) { if (!ocupado()) return travar(); ultimo = Date.now() - prazo() + 30000; return conferir(); }   // no meio de uma resposta, espera mais um pouco
      relogio = setTimeout(conferir, falta + 50);
    }
    const voltou = () => { if (document.visibilityState === 'visible') conferir(); };   // o relógio dorme com a aba escondida
    function vigiar() { mexeu(); for (const s of SINAIS) addEventListener(s, mexeu, { passive: true, capture: true }); document.addEventListener('visibilitychange', voltou); conferir(); }
    function descansar() { clearTimeout(relogio); relogio = null; for (const s of SINAIS) removeEventListener(s, mexeu, { capture: true }); document.removeEventListener('visibilitychange', voltou); }
    CA.bus.on('pref:cofre.minutos', () => conferir());

    function travar({ outras = true } = {}) {
      if (!mapa) return Promise.resolve(); const fim = fila;
      // a gravação em curso ainda precisa da chave: solta depois dela
      return fim.catch(() => {}).then(() => { if (!mapa) return; chave = null; mapa = null; descansar(); if (outras) CA.ls.gravar('cofre-trancar', String(Date.now())); avisar(); });
    }
    /* Outra aba trancou, trocou a senha ou mudou uma chave */
    addEventListener('storage', async e => {
      if (e.key === CA.base + ':cofre-trancar') return void travar({ outras: false });
      if (e.key !== CA.base + ':cofre') return; const c = ler(); if (!mapa) return avisar();
      const o = c && await abrirCaixa(chave, c, USO); if (o) { mapa = soChaves(o); avisar(); } else { chave = null; mapa = null; descansar(); avisar(); }
    });

    const soltas = () => chavesLocais('k:').map(k => k.slice(2));
    async function criar(senha) {
      if (!podeCifrar()) throw new Falha(motivo()); if (existe()) throw new Falha(T('Já existe um cofre neste navegador.'));
      const junto = soChaves({ ...Object.fromEntries(soltas().map(i => [i, CA.ls.ler('k:' + i)])), ...espera }), k = await novaCaixa(senha, junto);
      espera = Object.create(null); for (const i of Object.keys(junto)) CA.ls.tirar('k:' + i);
      abriu(k, junto); return Object.keys(junto).length;
    }
    async function destravar(senha) {
      const c = ler(); if (!c) return false; if (mapa) return true; if (!podeCifrar()) throw new Falha(motivo());
      const k = await derivar(senha, deB64(c.sal), c.voltas), o = await abrirCaixa(k, c, USO); if (!o) return false;
      const agora = ler(), todos = soChaves(o), vale = Object.create(null); if (!agora) return false;
      for (const i of Object.keys(todos)) if (agora.ids.includes(i)) vale[i] = todos[i];      // o que foi tirado com o cofre trancado sai agora
      abriu(k, vale); if (Object.keys(vale).length !== Object.keys(todos).length) gravar(); return true;
    }
    async function trocarSenha(atual, nova) {
      const c = ler(); if (!c) return false; const k = await derivar(atual, deB64(c.sal), c.voltas); await fila; const o = await abrirCaixa(k, ler() || c, USO); if (!o) return false;
      const tudo = mapa ? { ...mapa } : soChaves(o), n = await novaCaixa(nova, tudo); chave = n; mapa = Object.assign(Object.create(null), tudo); vigiar(); avisar(); return true;
    }
    function moverSoltas() { if (!mapa) return 0; const l = soltas(); for (const i of l) mapa[i] = CA.ls.ler('k:' + i); return gravar().then(() => { if (ler()) for (const i of l) CA.ls.tirar('k:' + i); avisar(); return l.length; }); }
    function desfazer() { if (!mapa) return false; const m = { ...mapa }; for (const i of Object.keys(m)) if (!CA.ls.gravar('k:' + i, m[i])) throw new Falha(T('Não consegui guardar as chaves fora do cofre. Ele continua como estava.')); esquecer(); return true; }
    function esquecer() { CA.ls.tirar('cofre'); chave = null; mapa = null; espera = Object.create(null); descansar(); avisar(); }

    const api = {
      get: i => (mapa ? mapa[i] : espera[i]) || '',
      tem: i => mapa ? !!mapa[i] : !!espera[i] || ids().includes(i),
      set(i, v) { if (mapa) { mapa[i] = String(v); gravar(); } else { espera[i] = String(v); pedirLugar(); } },
      tirar(i) {
        delete espera[i]; if (mapa) { if (tem(mapa, i)) { delete mapa[i]; gravar(); } return; }
        const c = ler(); if (c && c.ids.includes(i)) { c.ids = c.ids.filter(x => x !== i); CA.ls.gravar('cofre', JSON.stringify(c)); }
      }
    };
    /* A chave foi mandada para um cofre que não existe ou está trancado: resolve com a pessoa */
    const pedirLugar = U.adiar(async () => {
      const certo = existe() ? await garantir() : await telaCriar(); if (certo || !Object.keys(espera).length) return;
      const l = { ...espera }; for (const i of Object.keys(l)) CA.chaves.set(i, l[i], 'aba');
      ui()?.aviso?.(T('A chave vale só nesta aba, porque o cofre não foi aberto.'));
    }, 30);
    function garantir() { if (!travado()) return Promise.resolve(true); return pedindo || (pedindo = telaDestravar().finally(() => { pedindo = null; })); }

    if (podeCifrar()) {
      CA.chaves.cofre = api;
      /* Trancada, a chave continua sendo da pessoa: o provedor segue conectado e a senha é pedida na hora do uso */
      const setNucleo = CA.chaves.set, temNucleo = CA.chaves.tem;
      CA.chaves.tem = i => temNucleo(i) || api.tem(i);
      CA.chaves.set = (i, v, modo) => setNucleo(i, v, modo || (existe() ? 'cofre' : 'aparelho'));   // quem tem cofre guarda nele
    }
    return { disponivel: podeCifrar, motivo, existe, travado, ids, soltas, criar, destravar, travar, trocarSenha, moverSoltas, desfazer, esquecer, garantir, pronto: () => fila };
  })();

  /* Quem precisa de chave passa por aqui: enviar mensagem, comparar, equipe, imagem e voz. */
  const precisaCofre = id => cofre.travado() && CA.chaves.modo(id) === 'cofre';
  CA.ganchos.antesEnviar.push(async ({ conv }) => precisaCofre((conv && conv.provId) || CA.motor?.modelo?.()?.provId || '') ? await cofre.garantir() : true);
  CA.aoIniciar(function ligarCofre() {
    const P = CA.provedores;
    for (const f of ['conversar', 'gerarImagem']) if (P && typeof P[f] === 'function') {
      const de = P[f]; P[f] = async o => { if (precisaCofre(o && o.provId) && !(await cofre.garantir())) throw new CA.ErroIA('chave', T('Suas chaves estão trancadas. Destrave o cofre para continuar.'), { provId: o.provId }); return de(o); };
    }
    // destravado, chama na hora: o iPhone só libera o som dentro do toque
    const V = CA.voz?.conversa; if (V && typeof V.iniciar === 'function') { const de = V.iniciar; V.iniciar = (...a) => cofre.travado() ? cofre.garantir().then(ok => ok ? de(...a) : false) : de(...a); }
  }, 60);

  /* ---------- telas do cofre ---------- */
  const COMUNS = /^(?:(.)\1+|12345678\d*|0123456789?|senha\d*|password\d*|qwerty\w*|abc12345?6?7?8?)$/i;
  const conferirSenha = s => s.length < 8 ? T('Use pelo menos 8 caracteres.') : COMUNS.test(s) ? T('Esta senha está entre as primeiras que alguém tentaria.') : '';
  function novaSenha() {
    const a = ui().campo({ rotulo: T('Senha nova'), tipo: 'password', completar: 'new-password', dica: T('Quatro palavras soltas são fáceis de lembrar e difíceis de adivinhar.') }), b = ui().campo({ rotulo: T('Repita a senha'), tipo: 'password', completar: 'new-password' });
    return { campos: [a, b], ler() { const r = conferirSenha(a.valor); if (r) { a.erro(r); a.entrada.focus(); return null; } if (a.valor !== b.valor) { b.erro(T('As duas senhas estão diferentes.')); b.entrada.focus(); return null; } return a.valor; } };
  }
  /* Enter num campo faz o mesmo que o botão principal */
  const enterConfirma = (d, campos) => campos.forEach(c => c.entrada.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); d.pe.querySelector('.btn--principal')?.click(); } }));
  function telaCriar() {
    return new Promise(ok => {
      let feito = false; const s = novaSenha(), n = cofre.soltas().length;
      const d = ui().dialogo({ titulo: T('Criar o cofre'), descricao: T('Suas chaves de API ficam cifradas com uma senha que só você sabe.') + (n ? T` ${n === 1 ? T('A chave já salva vai') : T('As chaves já salvas vão')} para dentro.` : ''), largura: 'p', aoFechar: () => ok(feito),
        corpo: [el('div.dad-campos', s.campos), el('p.dad-nota', T('Se esquecer a senha, não dá para recuperar. Você teria de colar as chaves de novo.'))],
        acoes: [{ texto: T('Cancelar') }, { texto: T('Criar cofre'), tipo: 'principal', fazer: async () => { const v = s.ler(); if (!v) return false; try { await cofre.criar(v); } catch (e) { s.campos[0].erro(dizer(e, T('Não consegui criar o cofre.'))); return false; } feito = true; ui().aviso(T('Cofre criado'), { tipo: 'ok' }); } }] });
      enterConfirma(d, s.campos);
    });
  }
  function telaDestravar() {
    return new Promise(ok => {
      let feito = false; const c = ui().campo({ rotulo: T('Senha do cofre'), tipo: 'password', completar: 'current-password' });
      const esqueci = ui().botao({ texto: T('Esqueci a senha'), tipo: 'quieto', tam: 'p', classe: 'dad-esqueci', fazer: async () => { if (await telaEsqueci()) { feito = true; d.fechar(); } } });
      const d = ui().dialogo({ titulo: T('Destravar o cofre'), descricao: T('Suas chaves estão trancadas. Digite a senha para conversar.'), largura: 'p', aoFechar: () => ok(feito), corpo: el('div.dad-campos', c, esqueci),
        acoes: [{ texto: T('Agora não') }, { texto: T('Destravar'), tipo: 'principal', fazer: async () => {
          if (!c.valor) { c.erro(T('Digite a senha.')); return false; }
          if (await cofre.destravar(c.valor)) { feito = true; CA.sons?.tocar?.('ok'); return; }
          c.erro(T('Esta não é a senha do cofre. Confira maiúsculas e tente de novo.')); CA.mov?.erro?.(c.querySelector('.campo-caixa')); c.entrada.focus(); c.entrada.select?.(); return false;
        } }] });
      enterConfirma(d, [c]);
    });
  }
  async function telaEsqueci() {
    const n = cofre.ids().filter(i => !/:cab$/.test(i)).length;
    if (!await ui().confirmar({ titulo: T('Apagar o cofre?'), texto: T`Sem a senha não dá para abrir ${n === 1 ? T('a chave guardada') : 'as ' + n + ' chaves guardadas'}. Apagando o cofre, elas somem deste navegador e você cola de novo as chaves dos seus provedores. Suas conversas continuam aqui.`, sim: T('Apagar cofre'), perigo: true })) return false;
    cofre.esquecer(); ui().aviso(T('Cofre apagado. Cole suas chaves de novo em Ajustes.')); return true;
  }
  function telaTrocar() {
    const a = ui().campo({ rotulo: T('Senha atual'), tipo: 'password', completar: 'current-password' }), s = novaSenha(), todos = [a, ...s.campos];
    const d = ui().dialogo({ titulo: T('Trocar a senha'), largura: 'p', corpo: el('div.dad-campos', todos), acoes: [{ texto: T('Cancelar') }, { texto: T('Trocar senha'), tipo: 'principal', fazer: async () => {
      const n = s.ler(); if (!n) return false; let certo; try { certo = await cofre.trocarSenha(a.valor, n); } catch (e) { a.erro(dizer(e, T('Não consegui trocar a senha.'))); return false; }
      if (!certo) { a.erro(T('Esta não é a senha atual.')); a.entrada.focus(); return false; } ui().aviso(T('Senha trocada'), { tipo: 'ok' });
    } }] });
    enterConfirma(d, todos);
  }
  /* Um item na lateral enquanto está trancado, para a pessoa achar o caminho sem abrir os ajustes */
  function itemLateral() {
    if (cofre.travado()) { if (!CA.itensLateral.get('cofre')) CA.itensLateral.registrar({ id: 'cofre', nome: T('Destravar o cofre'), icone: 'cadeado', ordem: 5, fazer: () => cofre.garantir() }); }
    else if (CA.itensLateral.get('cofre')) CA.itensLateral.tirar('cofre');
  }
  CA.bus.on('cofre', itemLateral);

  /* Tudo que é segredo neste navegador, para nunca sair num arquivo */
  function segredos() {
    const r = new Set(), por = v => { v = String(v || ''); if (/^\s*\{/.test(v)) { try { Object.values(JSON.parse(v)).forEach(por); return; } catch (e) { /* não era json */ } } v = v.replace(/^Bearer\s+/i, ''); if (v.length >= 10) { r.add(v); r.add(JSON.stringify(v).slice(1, -1)); } };
    for (const i of new Set([...cofre.soltas(), ...cofre.ids(), ...(CA.provedores?.lista?.() || []).map(p => p.id), ...(CA.voz?.servicos?.lista?.() || []).map(p => p.id)])) { por(CA.chaves.get(i)); por(CA.chaves.get(i + ':cab')); }
    return [...r].sort((a, b) => b.length - a.length);
  }
  const semSegredos = (t, l) => { for (const s of l) if (t.includes(s)) t = t.split(s).join('[chave]'); return t; };

  /* ================= exportar uma conversa ================= */
  /* O ramo da tela vem primeiro. Com `todas`, cada desvio que não apareceu vira um trecho à parte. */
  function trechos(conv, todas) {
    const cam = C().caminho(conv), r = [{ de: null, nos: cam }]; if (!todas) return r;
    const visto = new Set(cam.map(n => n.id)), fila = [null, ...visto], filhos = id => (id == null ? conv.raizes : conv.nos[id].filhos).filter(x => conv.nos[x]);
    for (let i = 0; i < fila.length; i++) for (const f of filhos(fila[i])) {
      if (visto.has(f)) continue; const nos = [];
      for (let id = f; id != null && !visto.has(id); id = filhos(id).slice(-1)[0]) { visto.add(id); fila.push(id); nos.push(conv.nos[id]); }
      r.push({ de: conv.nos[fila[i]] || null, nos });
    }
    return r;
  }
  const temVersoes = conv => Object.keys(conv.nos).length > C().caminho(conv).length;
  const nomeModelo = n => { const i = n.provId && CA.provedores?.modeloInfo?.(n.provId, n.modelo); return (i && i.nome) || n.modelo || ''; };
  const modelosDe = nos => [...new Set(nos.filter(n => n.papel === 'assistant').map(nomeModelo).filter(Boolean))];
  const eu = () => String(pref('nome') || '').trim() || T('Pergunta');
  const ehVersao = conv => t => t.nos[0] && t.nos[0].papel === 'user' ? T('Outra versão da pergunta') : T('Outra resposta') + (t.de && C().textoDe(t.de) ? T(' para “') + C().textoDe(t.de).replace(/\s+/g, ' ').slice(0, 70).trim() + (C().textoDe(t.de).length > 70 ? '…' : '') + '”' : '');
  const linkSeguro = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } };
  const fontesDe = n => (Array.isArray(n.fontes) ? n.fontes : []).map(f => ({ titulo: str(f && f.titulo).trim() || str(f && f.url), url: linkSeguro(str(f && f.url)) })).filter(f => f.url);
  const cabecalho = (conv, nos) => { const m = modelosDe(nos); return dataLonga(conv.criada) + (m.length ? T(', com ') + (m.length > 3 ? m.slice(0, 3).join(', ') + ' e outros' : m.join(', ').replace(/, ([^,]*)$/, ' e $1')) : ''); };

  /* ---------- Markdown e texto ---------- */
  function emMarkdown(conv, { todas, pensar }) {
    const ts = trechos(conv, todas), rot = ehVersao(conv), r = ['# ' + conv.titulo.replace(/\s+/g, ' '), cabecalho(conv, ts.flatMap(t => t.nos)) + '.'];
    const umaLinha = s => s.replace(/\s+/g, ' ').replace(/([[\]])/g, '\\$1');
    for (const t of ts) {
      if (t !== ts[0]) r.push('---', '## ' + rot(t));
      for (const n of t.nos) {
        const l = [`**${n.papel === 'user' ? eu() : nomeModelo(n) || T('Resposta')}:**`];
        if (pensar && n.pensamento) l.push('<details><summary>Raciocínio</summary>\n\n' + n.pensamento.trim() + '\n\n</details>');
        for (const p of n.partes) if (p.tipo !== 'ferramenta') l.push(p.tipo === 'texto' || (p.tipo === 'audio' && p.texto) ? p.texto.trim() : `*[${p.tipo === 'imagem' ? T('Imagem') : p.tipo === 'audio' ? T('Áudio') : T('Arquivo')}${p.nome ? ': ' + umaLinha(p.nome) : ''}]*`);
        const f = fontesDe(n); if (f.length) l.push(T('Fontes:\n\n') + f.map(x => `- [${umaLinha(x.titulo)}](<${x.url.replace(/[<>]/g, encodeURIComponent)}>)`).join('\n'));
        r.push(l.filter(Boolean).join('\n\n'));
      }
    }
    return r.join('\n\n') + '\n';
  }
  function emTexto(conv, { todas, pensar }) {
    const ts = trechos(conv, todas), rot = ehVersao(conv), limpo = t => CA.markdown?.paraTexto ? CA.markdown.paraTexto(t, { modo: 'copia' }) : t, r = [conv.titulo, cabecalho(conv, ts.flatMap(t => t.nos)) + '.'];
    for (const t of ts) {
      if (t !== ts[0]) r.push('----------', rot(t) + ':');
      for (const n of t.nos) {
        const ia = n.papel !== 'user', l = [(ia ? nomeModelo(n) || T('Resposta') : eu()) + ':']; if (pensar && n.pensamento) l.push(T('(raciocínio) ') + limpo(n.pensamento));
        for (const p of n.partes) if (p.tipo !== 'ferramenta') l.push(p.texto && p.tipo !== 'arquivo' ? (ia ? limpo(p.texto) : p.texto.trim()) : `[${p.tipo === 'imagem' ? T('Imagem') : p.tipo === 'audio' ? T('Áudio') : T('Arquivo')}${p.nome ? ': ' + p.nome : ''}]`);
        const f = fontesDe(n); if (f.length) l.push(T('Fontes:\n') + f.map(x => '- ' + x.titulo + ' ' + x.url).join('\n')); r.push(l.join('\n'));
      }
    }
    return r.join('\n\n') + '\n';
  }

  /* ---------- página HTML ---------- */
  const IMG_OK = /^image\/(?:png|jpe?g|gif|webp|avif|bmp)$/i, AUD_OK = /^audio\/[\w.+-]{1,40}(?:;\s*codecs=[\w.,"-]{1,40})?$/i, B64_OK = /^[A-Za-z0-9+/]*={0,2}$/;
  const dadosOk = p => typeof p.dados === 'string' && p.dados.length > 0 && B64_OK.test(p.dados);
  /* O texto da resposta sai do mesmo markdown da tela; aqui ele perde botão, estado e tudo que só faz sentido no app */
  function prosa(texto) {
    const d = el('div'); try { CA.markdown.renderizar(texto, d); } catch (e) { d.textContent = texto; return el('div.prosa.crua', { texto }); }
    for (const i of d.querySelectorAll('input[type=checkbox]')) i.replaceWith((i.hasAttribute('checked') ? '\u2611' : '\u2610') + ' ');
    for (const b of d.querySelectorAll('button.img-remota')) { const u = linkSeguro(b._vivo?.src || b.title); b.replaceWith(u ? el('a', { href: u }, T('Imagem em ') + new URL(u).host) : ''); }
    for (const i of d.querySelectorAll('img')) if (!/^data:image\/(?:png|jpe?g|gif|webp|avif|bmp);base64,/i.test(i.src)) { const u = linkSeguro(i.src); i.replaceWith(u ? el('a', { href: u }, T('Imagem em ') + new URL(u).host) : ''); }
    for (const x of d.querySelectorAll('button,svg,style,script,iframe,form,input,textarea,select')) x.remove();
    d.className = 'prosa'; return d;
  }
  function limpar(html) {
    const pur = window.DOMPurify(window);
    pur.addHook('afterSanitizeAttributes', n => { if (n.nodeName === 'A') { const u = str(n.getAttribute('href')).trim(); if (/^(?:https?:\/\/|mailto:|tel:)/i.test(u)) n.setAttribute('rel', 'noopener noreferrer nofollow'); else n.removeAttribute('href'); } });
    return pur.sanitize(html, { USE_PROFILES: { html: true, mathMl: true }, FORBID_TAGS: ['style', 'form', 'button', 'input', 'textarea', 'select', 'dialog', 'template'], FORBID_ATTR: ['style', 'target', 'tabindex', 'role', 'loading', 'decoding', 'id', 'name', 'referrerpolicy', 'srcset'], ALLOW_DATA_ATTR: false, ALLOW_ARIA_ATTR: false, ADD_DATA_URI_TAGS: ['audio'] });
  }
  /* As cores vêm de tokens.css, lidas numa ilha de cada tema. Sem elas valem as cores do sistema. */
  const CORES = { fundo: 'Canvas', 'sup-2': 'Canvas', 'sup-3': 'Canvas', tinta: 'CanvasText', 'tinta-2': 'CanvasText', 'tinta-3': 'GrayText', linha: 'GrayText', acento: 'LinkText', 'acento-forte': 'LinkText', ok: 'CanvasText', alerta: 'CanvasText', perigo: 'CanvasText', 'codigo-fundo': 'Canvas' };
  function cores(tema) {
    const n = el('div', { hidden: true, dataset: { tema, destaque: pref('destaque') } }); document.body.append(n); const s = getComputedStyle(n);
    const r = Object.entries(CORES).map(([k, alt]) => { const v = s.getPropertyValue('--' + k).trim(); return `--${k}:${/^[#\w(),.%\s/-]{3,60}$/.test(v) ? v : alt}`; }).join(';'); n.remove(); return r;
  }
  const estilo = () => `:root{color-scheme:light;${cores('claro')}}
@media screen and (prefers-color-scheme:dark){:root{color-scheme:dark;${cores('escuro')}}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--fundo);color:var(--tinta);font:400 1.0625rem/1.65 "Leitura Serif","Iowan Old Style",Charter,Georgia,serif;overflow-wrap:break-word}
.folha{max-width:46rem;margin:0 auto;padding:clamp(2rem,7vw,5rem) clamp(1.1rem,5vw,2rem) 4rem}
header{margin-bottom:clamp(2rem,6vw,3.5rem)}
h1.titulo{margin:0;font-size:clamp(1.7rem,5vw,2.375rem);font-weight:400;line-height:1.2;letter-spacing:-.012em;text-wrap:balance}
.ui{font-family:"Hanken Grotesk",ui-sans-serif,system-ui,"Segoe UI",Roboto,sans-serif}
.quando{margin:.7rem 0 0;font-size:.9375rem;color:var(--tinta-2)}
.eu{width:fit-content;max-width:min(100%,36rem);margin:2.6rem 0 1.4rem auto;padding:.7rem 1.05rem;border-radius:18px 18px 5px 18px;background:var(--sup-3);font-size:.9375rem;line-height:1.55}
.eu .crua{white-space:pre-wrap}
.quem{margin:0 0 .5rem;font-size:.8125rem;color:var(--tinta-2)}
.ia{margin:1.4rem 0}
.versao{margin:4rem 0 0;padding-top:1.4rem;border-top:1px solid var(--linha);font-size:1.0625rem;font-weight:500;color:var(--tinta-2)}
.so-leitor{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.prosa>:first-child{margin-top:0}.prosa>:last-child{margin-bottom:0}
p,ul,ol,blockquote,figure,table,dl{margin:.85em 0}
.prosa :is(h1,h2,h3,h4,h5,h6){margin:1.45em 0 .45em;font-weight:500;line-height:1.3}
.prosa h1{font-size:1.42em}.prosa h2{font-size:1.24em}.prosa h3{font-size:1.1em}.prosa :is(h4,h5,h6){font-size:1em;font-weight:600}
ul,ol{padding-left:1.5em}li{margin:.3em 0}li.tarefa{list-style:none;margin-left:-1.3em}
a{color:var(--acento);text-underline-offset:.15em;text-decoration-thickness:1px}
blockquote{margin-left:0;padding-left:1.1em;border-left:1px solid var(--linha);color:var(--tinta-2);font-style:italic}
hr{margin:2em 0;border:0;border-top:1px solid var(--linha)}
code,pre{font-family:"JetBrains Mono",ui-monospace,Consolas,Menlo,monospace}
:not(pre)>code{padding:.1em .34em;border-radius:5px;background:var(--codigo-fundo);font-size:.86em}
.codigo{border:1px solid var(--linha);border-radius:12px;background:var(--codigo-fundo);overflow:hidden}
.codigo__barra{display:flex;gap:1em;padding:.55rem 1rem 0;font:400 .8125rem/1.4 "Hanken Grotesk",system-ui,sans-serif;color:var(--tinta-2)}
pre{margin:0;padding:.7rem 1rem 1rem;overflow-x:auto;font-size:.84rem;line-height:1.6;tab-size:2}
.tabela-rolagem{overflow-x:auto;margin:.85em 0}table{border-collapse:collapse;margin:0;font:400 .9rem/1.5 "Hanken Grotesk",system-ui,sans-serif}
th,td{padding:.5rem .9rem .5rem 0;border-bottom:1px solid var(--linha);text-align:left;vertical-align:top}th{font-weight:600}
img{display:block;max-width:100%;height:auto;margin:.85em 0;border-radius:12px}.eu img{max-height:22rem;margin:.3rem 0}audio{display:block;max-width:100%;margin:.6em 0}
.anexo{margin:.3rem 0;color:var(--tinta-2)}
details{margin:0 0 1.1rem;font-size:.9375rem;color:var(--tinta-2)}summary{cursor:pointer}details .prosa{margin-top:.7rem}
.fontes{margin-top:1.1rem;font-size:.875rem;color:var(--tinta-2)}.fontes ol{margin:.3rem 0 0}.fontes a{color:inherit}
footer{display:flex;align-items:center;gap:.55rem;margin-top:4.5rem;font-size:.875rem;color:var(--tinta-2)}footer svg{flex:none;color:var(--acento)}
.mat--bloco{display:block;overflow-x:auto;margin:.85em 0;text-align:center}
.hljs-comment,.hljs-quote{color:var(--tinta-3);font-style:italic}.hljs-keyword,.hljs-selector-tag,.hljs-tag,.hljs-name,.hljs-meta,.hljs-doctag{color:var(--acento-forte)}.hljs-string,.hljs-regexp,.hljs-addition,.hljs-attribute,.hljs-symbol{color:var(--ok)}.hljs-number,.hljs-literal,.hljs-built_in,.hljs-type,.hljs-attr,.hljs-variable,.hljs-template-variable{color:var(--alerta)}.hljs-deletion{color:var(--perigo)}.hljs-title,.hljs-section{font-weight:600}
@page{margin:18mm 16mm}
@media print{body{font-size:11pt;background:none}.folha{max-width:none;padding:0}header{margin-bottom:9mm}h1.titulo{font-size:22pt}.eu{background:var(--sup-2);-webkit-print-color-adjust:exact;print-color-adjust:exact;margin-top:8mm;break-after:avoid}.codigo{-webkit-print-color-adjust:exact;print-color-adjust:exact;overflow:visible}pre{overflow:visible;white-space:pre-wrap;overflow-wrap:anywhere;font-size:9pt}.tabela-rolagem{overflow:visible}img{max-height:200mm;break-inside:avoid}tr,.fontes li{break-inside:avoid}h1,h2,h3,h4,.quem,.codigo__barra{break-after:avoid}p,li{orphans:3;widows:3}a{color:inherit}footer{margin-top:12mm}audio{display:none}}`;
  function emHTML(conv, { todas, pensar }) {
    const ts = trechos(conv, todas), rot = ehVersao(conv), todosNos = ts.flatMap(t => t.nos), varios = modelosDe(todosNos).length > 1, corpo = el('main');
    const parte = (p, ia) => {
      if (p.tipo === 'ferramenta') return null;
      if (p.tipo === 'texto') return !p.texto.trim() ? null : ia || /```/.test(p.texto) ? prosa(p.texto) : el('div.crua', { texto: p.texto.trim() });
      if (p.tipo === 'imagem' && IMG_OK.test(p.mime) && dadosOk(p)) return el('img', { src: `data:${p.mime};base64,${p.dados}`, alt: p.nome || T('Imagem') });
      if (p.tipo === 'audio') return el('div', AUD_OK.test(p.mime) && dadosOk(p) ? el('audio', { controls: true, src: `data:${p.mime.replace(/["\s]/g, '')};base64,${p.dados}` }) : null, p.texto ? el('div.crua', { texto: p.texto }) : null);
      return el('p.anexo', { texto: (p.tipo === 'imagem' ? T('Imagem: ') : T('Arquivo: ')) + (p.nome || T('sem nome')) + (p.tamanho ? ` (${U.tamanho(p.tamanho)})` : '') });
    };
    for (const t of ts) {
      if (t !== ts[0]) corpo.append(el('h2.versao.ui', { texto: rot(t) })); let ultimo = '';
      for (const n of t.nos) {
        const ia = n.papel !== 'user', m = ia ? nomeModelo(n) || T('Resposta') : eu(), f = ia ? fontesDe(n) : [], s = el(ia ? 'section.ia' : 'section.eu.ui', el(ia && varios && m !== ultimo ? 'h2.quem.ui' : 'h2.so-leitor', { texto: m }));
        if (ia) ultimo = m; if (pensar && n.pensamento) s.append(el('details', el('summary.ui', T('Raciocínio')), prosa(n.pensamento)));
        s.append(...n.partes.map(p => parte(p, ia)).filter(Boolean));
        if (f.length) s.append(el('div.fontes.ui', T('Fontes'), el('ol', f.map(x => el('li', el('a', { href: x.url, texto: x.titulo }))))));
        corpo.append(s);
      }
    }
    const gota = CA.marca?.CAMINHO ? `<svg viewBox="0 0 100 100" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="${U.esc(CA.marca.CAMINHO)}"/></svg>` : '';
    // A política de conteúdo fecha a porta de vez: mesmo que algo escapasse da limpeza, a página não executa nem busca nada
    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; media-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${U.esc(conv.titulo)}</title>
<style>
${estilo()}
<\/style>
</head>
<body>
<div class="folha">
<header><h1 class="titulo">${U.esc(conv.titulo)}</h1><p class="quando ui">${U.esc(cabecalho(conv, todosNos))}</p></header>
<main>${limpar(corpo.innerHTML)}</main>
<footer class="ui">${gota}<span>Conversa feita no Murmelyn. Respostas de IA podem ter erros.</span></footer>
</div>
</body>
</html>
`;
  }
  function emJSON(conv, { todas, pensar }) {
    const c = { ...conv }, fica = new Set(trechos(conv, todas).flatMap(t => t.nos.map(n => n.id))), nos = {};
    for (const id of fica) { const n = { ...conv.nos[id], filhos: conv.nos[id].filhos.filter(f => fica.has(f)) }; if (!pensar) { n.pensamento = ''; } nos[id] = n; }
    Object.assign(c, { nos, raizes: conv.raizes.filter(r => fica.has(r)), rascunho: '', pasta: null, assistente: null, etiquetas: [], temporaria: false }); for (const k of ['vv', 'rev', 'ativos']) delete c[k];
    return JSON.stringify({ formato: 'murmelyn-conversa', versao: 1, conversa: c }, null, 1);
  }
  const FORMATOS = {
    html: { nome: T('Página'), descricao: T('Abre em qualquer navegador, com as imagens dentro. Boa para mandar para alguém.'), ext: 'html', tipo: 'text/html;charset=utf-8', botao: T('Baixar página'), fn: emHTML },
    pdf: { nome: 'PDF', descricao: T('Abre a janela de impressão. Lá, escolha Salvar como PDF.'), ext: 'html', tipo: 'text/html;charset=utf-8', botao: T('Abrir impressão'), fn: emHTML },
    md: { nome: 'Markdown', descricao: T('Texto com marcações, para Notion, Obsidian ou GitHub.'), ext: 'md', tipo: 'text/markdown;charset=utf-8', botao: T('Baixar Markdown'), fn: emMarkdown },
    txt: { nome: T('Texto simples'), descricao: T('Só as palavras, sem formatação.'), ext: 'txt', tipo: 'text/plain;charset=utf-8', botao: T('Baixar texto'), fn: emTexto },
    json: { nome: T('Arquivo do Murmelyn'), descricao: T('Para abrir esta conversa no Murmelyn de outro aparelho.'), ext: 'json', tipo: 'application/json', botao: T('Baixar arquivo'), fn: emJSON }
  };
  D.exportar = async (conv, { formato = 'html', todas = false, pensar = false } = {}) => {
    const f = FORMATOS[formato] || FORMATOS.html, c = await C().completa(conv.id); if (!c) throw new Falha(T('Não encontrei esta conversa.'));
    return { nome: nomeArquivo(c.titulo, f.ext), tipo: f.tipo, titulo: c.titulo, conteudo: semSegredos(f.fn(c, { todas, pensar }), segredos()) };
  };
  D.copiarMarkdown = async (conv, op) => ui().copiar((await D.exportar(conv, { ...op, formato: 'md' })).conteudo, null, { ok: T('Conversa copiada em Markdown') });
  /* Imprime de uma folha escondida, sem script. O navegador usa o título da página como nome do PDF. */
  D.imprimir = imprimir;
  function imprimir(html, titulo) {
    return new Promise((ok, no) => {
      const f = el('iframe', { title: T('Conversa para imprimir'), 'aria-hidden': 'true', tabindex: -1, sandbox: 'allow-same-origin allow-modals', class: 'dad-folha' }), antes = document.title; let t;
      const fim = () => { clearTimeout(t); if (!f.isConnected) return; document.title = antes; f.remove(); };
      f.onload = () => { const w = f.contentWindow; if (!w || typeof w.print !== 'function') { fim(); return no(new Falha(T('Este navegador não abriu a impressão. Baixe a página e imprima por ela.'))); } document.title = titulo; w.addEventListener('afterprint', () => setTimeout(fim, 200)); t = setTimeout(fim, 180000); try { w.focus(); w.print(); ok(); } catch (e) { fim(); no(e); } };
      f.srcdoc = html; document.body.append(f);
    });
  }
  D.abrirExportar = (conv = C().atual()) => {
    if (!conv || !conv.raizes.length) { ui().aviso(T('Esta conversa ainda não tem mensagens.')); return; }
    const v = { formato: FORMATOS[pref('dados.formato')] ? pref('dados.formato') : 'html', todas: false, pensar: false }, op = () => ({ todas: v.todas, pensar: v.pensar });
    const formato = ui().escolha({ rotulo: T('Formato'), rotuloOculto: true, valor: v.formato, opcoes: Object.entries(FORMATOS).map(([valor, f]) => ({ valor, nome: f.nome, descricao: f.descricao })), aoMudar: x => { v.formato = x; CA.prefs.set('dados.formato', x); acertar(); } });
    const corpo = [formato]; if (temVersoes(conv)) corpo.push(ui().escolha({ rotulo: T('Mensagens'), valor: false, opcoes: [{ valor: false, nome: T('As da tela') }, { valor: true, nome: T('Todas as versões') }], dica: T('Todas as versões inclui o que você refez ou editou.'), aoMudar: x => { v.todas = x; } }));
    if (Object.values(conv.nos).some(n => n.pensamento)) corpo.push(ui().interruptor({ rotulo: T('Incluir o raciocínio'), descricao: T('O que o modelo pensou antes de responder.'), valor: false, aoMudar: x => { v.pensar = x; } }));
    const enviarAlguem = async a => { const f = new File([a.conteudo], a.nome, { type: a.tipo.split(';')[0] }); try { await navigator.share({ files: [f], title: a.titulo }); } catch (e) { if (e.name !== 'AbortError') U.baixar(a.nome, a.conteudo, a.tipo); } };
    const podeEnviar = () => { try { const f = FORMATOS[v.formato]; return CA.amb.toque && v.formato !== 'pdf' && navigator.canShare?.({ files: [new File(['x'], 'x.' + f.ext, { type: f.tipo.split(';')[0] })] }); } catch (e) { return false; } };
    async function rodar() {
      const a = await D.exportar(conv, { formato: v.formato, ...op() });
      if (v.formato !== 'pdf') { U.baixar(a.nome, a.conteudo, a.tipo); ui().aviso(T('Conversa exportada'), { tipo: 'ok' }); return; }
      if (CA.amb.ios) { U.baixar(a.nome, a.conteudo, a.tipo); ui().aviso(T('No iPhone, abra a página baixada e use Compartilhar e depois Imprimir para fazer o PDF.'), { ms: 12000 }); return; }
      d.fechar(); await U.espera(CA.amb.calmo ? 0 : 200); try { await imprimir(a.conteudo, a.nome.replace(/\.html$/, '')); } catch (e) { ui().aviso(dizer(e, T('A impressão não abriu. Baixe a página e imprima por ela.')), { tipo: 'erro' }); }
    }
    const d = ui().dialogo({ titulo: T('Exportar conversa'), corpo: el('div.dad-campos', corpo), foco: false });
    function acertar() { const envia = podeEnviar(); d.acoes([{ texto: T('Copiar em Markdown'), icone: 'copiar', fazer: async () => { await D.copiarMarkdown(conv, op()); return false; } }, envia ? { texto: T('Enviar'), icone: 'compartilhar', fazer: async () => { await enviarAlguem(await D.exportar(conv, { formato: v.formato, ...op() })); return false; } } : null, { texto: FORMATOS[v.formato].botao, tipo: 'principal', fazer: rodar }].filter(Boolean)); }
    acertar(); return d;
  };

  /* ================= banco, sem carregar tudo na memória ================= */
  /* Só as chaves de cada loja: numa cópia de centenas de MB, os anexos são lidos um por vez */
  async function idsDe(loja) {
    if (!CA.db.volatil) { try { await CA.db.get('kv', '-'); } catch (e) { /* abre o banco */ } }
    if (!CA.db.volatil) {
      const b = await new Promise(ok => { let r; try { r = indexedDB.open(CA.base); } catch (e) { return ok(null); } r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ok(null); });
      if (b) try { return await new Promise((ok, no) => { const r = b.transaction(loja).objectStore(loja).getAllKeys(); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); } finally { b.close(); }
    }
    return (await CA.db.todos(loja)).map(x => x.id);
  }
  /* Retrato do que uma importação mudou, num banco separado para não pesar na abertura do app */
  const antesDe = (() => {
    let b = null; const mem = new Map();
    const abrir = () => b ? Promise.resolve(b) : new Promise(ok => { let r; try { r = indexedDB.open(CA.base + '-antes', 1); } catch (e) { return ok(null); } r.onupgradeneeded = () => r.result.createObjectStore('itens', { keyPath: 'id' }); r.onsuccess = () => { b = r.result; b.onversionchange = () => { b.close(); b = null; }; ok(b); }; r.onerror = r.onblocked = () => ok(null); });
    const op = async (modo, fn) => { const x = await abrir(); if (!x) return undefined; return new Promise((ok, no) => { const t = x.transaction('itens', modo), r = fn(t.objectStore('itens')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error || new Error(T('Falha ao gravar'))); }); };
    return {
      por: async o => (await abrir()) ? op('readwrite', s => s.put(o)) : void mem.set(o.id, o), get: async id => (await abrir()) ? op('readonly', s => s.get(id)) : mem.get(id),
      ids: async () => (await abrir()) ? op('readonly', s => s.getAllKeys()) : [...mem.keys()], limpar: async () => { mem.clear(); if (await abrir()) await op('readwrite', s => s.clear()); }
    };
  })();

  /* ================= cópia de segurança ================= */
  const FORA_KV = /^(?:modelos:|lixo-|cache:|tmp:)/, FORA_PREF = /^(?:(?:dados|cofre)\.|(?:iaMudaAjustes|voz\.neural|codlynAceitas)$)/, SERVIDORES = ['provedoresPersonalizados', 'provedoresAjustes'];
  const TIPOS = [
    { id: 'conversas', lojas: ['conversas'], um: 'conversa', muitos: 'conversas' }, { id: 'pastas', lojas: ['pastas'], um: T('projeto ou pasta'), muitos: T('projetos e pastas') },
    { id: 'assistentes', lojas: ['assistentes'], um: 'assistente', muitos: 'assistentes' }, { id: 'prompts', lojas: ['prompts'], um: 'prompt salvo', muitos: 'prompts salvos' },
    { id: 'anexos', lojas: ['arquivos', 'imagens'], um: T('imagem ou arquivo'), muitos: T('imagens e arquivos') }, { id: 'kv', lojas: ['kv'], um: T('registro de memória e do chat'), muitos: T('registros de memória e do chat') }, { id: 'uso', lojas: ['uso'], um: T('registro de uso'), muitos: T('registros de uso') }
  ];
  const LOJAS = TIPOS.flatMap(t => t.lojas), PESADAS = ['arquivos', 'imagens'];
  const entraNaCopia = (loja, id) => loja !== 'kv' || (!FORA_KV.test(String(id)) && !/^(espelho|copia-pasta|pasta-projeto|mudanca)$/.test(String(id)));   // o espelho tem chaves e as pastas são só deste navegador
  const tamanhoDe = x => str(x && x.dados).length + (x && x.dados ? 200 : JSON.stringify(x ?? '').length);

  D.criarCopia = async ({ anexos = true, senhaChaves = '', compactar = false, aoAndar } = {}) => {
    await C()?.descarregar?.(); const seg = segredos(), listas = {}, resumo = {}; let total = 0, feito = 0;
    for (const l of LOJAS) { if (!anexos && PESADAS.includes(l)) continue; listas[l] = (await idsDe(l)).filter(i => entraNaCopia(l, i)); resumo[l] = listas[l].length; total += listas[l].length; }
    let chaves = null;
    if (senhaChaves) {
      if (!podeCifrar()) throw new Falha(cofre.motivo()); if (!await cofre.garantir()) throw new Falha(T('Destrave o cofre para levar as chaves na cópia.'));
      const o = {}; for (const i of new Set([...cofre.soltas(), ...cofre.ids()])) { const v = CA.chaves.get(i); if (v) o[i] = v; }
      const sal = sorte(16), k = await derivar(senhaChaves, sal, VOLTAS); chaves = { v: 1, sal: paraB64(sal), voltas: VOLTAS, quantas: Object.keys(o).filter(i => !/:cab$/.test(i)).length, ...await fechar(k, o, 'murmelyn-copia') };
    }
    const prefs = {}; for (const [k, v] of Object.entries(CA.prefs.todas())) if (!FORA_PREF.test(k)) prefs[k] = v;
    // Pedaços viram Blob a cada 8 MB, que o navegador pode mandar para o disco
    let partes = [], bloco = [], peso = 0, tamanho = 0; const juntar = s => { bloco.push(s); peso += s.length; tamanho += s.length; if (peso > 8 * MB) { partes.push(new Blob(bloco)); bloco = []; peso = 0; } };
    juntar(`{"formato":"murmelyn-copia","versao":1,"app":${JSON.stringify(CA.versao)},"criada":${Date.now()},"resumo":${JSON.stringify(resumo)},"prefs":${semSegredos(JSON.stringify(prefs), seg)},"chaves":${JSON.stringify(chaves)},"lojas":{`);
    let l1 = true;
    for (const [l, ids] of Object.entries(listas)) {
      juntar((l1 ? '' : ',') + `${JSON.stringify(l)}:[`); l1 = false; let i1 = true;
      for (const id of ids) {
        const x = await CA.db.get(l, id); feito++; if (!x) continue;
        if (l === 'conversas' && x.temporaria) continue;
        const t = JSON.stringify(x); juntar((i1 ? '' : ',\n') + (PESADAS.includes(l) ? t : semSegredos(t, seg))); i1 = false;
        aoAndar?.(feito, total); await respirar();
      }
      juntar(']');
    }
    juntar('}}'); let blob = new Blob([...partes, ...bloco], { type: 'application/json' }), nome = `murmelyn-copia-${hoje()}.json`;
    if (compactar && typeof CompressionStream === 'function') { blob = new Blob([await new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()], { type: 'application/gzip' }); nome += '.gz'; }
    return { nome, blob, resumo, chaves: chaves ? chaves.quantas : 0, grande: tamanho > LIMITE_TEXTO };
  };

  /* ================= ler um arquivo que veio de fora ================= */
  /* Nada daqui é confiável: refaz objeto por objeto, só com o que o app conhece */
  const PROIBIDAS = new Set(['__proto__', 'constructor', 'prototype']);
  function sanear(v, conta = { n: 0 }, fundo = 0) {
    if (v === null || typeof v === 'boolean' || typeof v === 'string') return v; if (typeof v === 'number') return Number.isFinite(v) ? v : 0; if (typeof v !== 'object') return null;
    if (fundo > 40 || ++conta.n > 4e6) throw new Falha(T('Este arquivo tem uma estrutura que o Murmelyn não reconhece. Nada foi mudado.'));
    if (Array.isArray(v)) return v.map(x => sanear(x, conta, fundo + 1));
    const r = {}; for (const k of Object.keys(v)) if (!PROIBIDAS.has(k) && k.length <= 200) r[k] = sanear(v[k], conta, fundo + 1); return r;
  }
  const ID = /^[\w-]{1,80}$/, ID_LOJA = /^[\w:.@|/-]{1,200}$/, idBom = (id, r = ID) => typeof id === 'string' && r.test(id) && !PROIBIDAS.has(id);
  const data = v => { v = num(v); return v > 0 && v < 4e12 ? v : 0; };
  const passoBom = q => ({ n: str(q.n).slice(0, 80), r: str(q.r).slice(0, 160), k: ['ler', 'editar', 'rodar', 'recado'].includes(q.k) ? q.k : 'ler', e: q.e === 'ok' ? 'ok' : 'erro', t0: +q.t0 || 0, ms: +q.ms || 0 });
  const agenteBom = y => ({ k: idBom(y.k) ? y.k : CA.util.uid('ag'), tipo: str(y.tipo).slice(0, 60), titulo: str(y.titulo).slice(0, 60), tarefa: str(y.tarefa).slice(0, 400), poder: str(y.poder).slice(0, 12), agora: '', n: +y.n || 0, fim: ['ok', 'erro'].includes(y.fim) ? y.fim : 'parado', passos: (Array.isArray(y.passos) ? y.passos : []).filter(obj).slice(-120).map(passoBom), t0: +y.t0 || 0, ms: +y.ms || 0, resultado: str(y.resultado).slice(0, 12000), erro: str(y.erro).slice(0, 300) });
  function parteBoa(p) {
    if (!obj(p)) return null; if (p.tipo === 'texto') return { tipo: 'texto', texto: str(p.texto) };
    if (p.tipo === 'ferramenta') return { tipo: 'ferramenta', id: str(p.id), nome: str(p.nome), titulo: str(p.titulo), servidor: str(p.servidor), icone: str(p.icone), args: obj(p.args) ? p.args : {}, estado: ['ok', 'erro', 'negada'].includes(p.estado) ? p.estado : 'parada', resultado: str(p.resultado), ms: +p.ms || 0, ...(typeof p.saida === 'string' ? { saida: p.saida.slice(-4000) } : {}), ...(Array.isArray(p.ajudantes) ? { ajudantes: p.ajudantes.filter(obj).slice(0, 4).map(agenteBom) } : {}), ...(Array.isArray(p.imagens) ? { imagens: p.imagens.filter(i => i && /^image\/(png|jpeg|webp|gif)$/.test(i.mime) && typeof i.dados === 'string').slice(0, 4).map(i => ({ mime: i.mime, dados: i.dados })) } : {}) };
    if (!['imagem', 'arquivo', 'audio'].includes(p.tipo)) return null;
    const q = { ...p, mime: str(p.mime).slice(0, 120), nome: str(p.nome).slice(0, 300) }; delete q.perdido;
    if (p.tipo === 'imagem' && q.mime && !IMG_OK.test(q.mime)) return null; if (p.tipo === 'audio' && q.mime && !AUD_OK.test(q.mime)) return null;
    if (tem(q, 'dados') && !(typeof q.dados === 'string' && B64_OK.test(q.dados))) delete q.dados; if (tem(q, 'ref') && !idBom(q.ref, ID_LOJA)) delete q.ref; if (tem(q, 'texto')) q.texto = str(q.texto);
    for (const k of ['tamanho', 'largura', 'altura']) if (tem(q, k)) q[k] = num(q[k]); return q;
  }
  function conversaBoa(c) {
    if (!obj(c) || !idBom(c.id) || !obj(c.nos)) return null; const nos = {}, ids = v => (Array.isArray(v) ? v : []).filter(i => idBom(i));
    for (const id of Object.keys(c.nos)) {
      const n = c.nos[id]; if (!idBom(id) || !obj(n)) continue; const extra = obj(n.extra) ? { ...n.extra } : {}; delete extra.sugestoesBusca; delete extra.esperaChave;   // o primeiro é HTML pronto do Google
      for (const k of ['avisos', 'buscas']) if (tem(extra, k)) extra[k] = (Array.isArray(extra[k]) ? extra[k] : []).filter(s => typeof s === 'string');
      nos[id] = { ...n, id, pai: idBom(n.pai) ? n.pai : null, filhos: ids(n.filhos), papel: n.papel === 'user' ? 'user' : 'assistant', partes: (Array.isArray(n.partes) ? n.partes : []).map(parteBoa).filter(Boolean), pensamento: str(n.pensamento), fontes: fontesDe(n).map((f, i) => ({ ...f, trecho: str(n.fontes[i]?.trecho).slice(0, 2000) })),
        provId: str(n.provId).slice(0, 90) || null, modelo: str(n.modelo).slice(0, 200) || null, uso: obj(n.uso) ? Object.fromEntries(Object.entries(n.uso).filter(([, v]) => typeof v === 'number' || typeof v === 'boolean')) : null, ms: num(n.ms), msPrimeiro: num(n.msPrimeiro), msPensando: num(n.msPensando),
        estado: ['ok', 'parado', 'erro'].includes(n.estado) ? n.estado : n.estado === 'gerando' ? 'parado' : 'ok', erro: obj(n.erro) ? { codigo: str(n.erro.codigo), mensagem: str(n.erro.mensagem), detalhe: str(n.erro.detalhe) } : null, criado: data(n.criado) || Date.now(), voto: [1, -1].includes(n.voto) ? n.voto : 0, favorita: n.favorita === true, extra };
    }
    if (!Object.keys(nos).length) return null; const p = obj(c.params) ? c.params : {};
    /* permissão dada noutro aparelho não vale aqui: o Codlyn volta a perguntar */
    const cdl = obj(c.codlyn) ? { codlyn: { modo: c.codlyn.modo === 'plano' ? 'plano' : 'perguntar', regras: [], resumo: str(c.codlyn.resumo).slice(0, 20000), tarefas: (Array.isArray(c.codlyn.tarefas) ? c.codlyn.tarefas : []).filter(obj).slice(0, 50).map(t => ({ texto: str(t.texto).slice(0, 200), estado: ['fazendo', 'feita'].includes(t.estado) ? t.estado : 'pendente' })) } } : { codlyn: undefined }; cdl.buildlyn = obj(c.buildlyn) ? { atual: obj(c.buildlyn.atual) ? CA.pecas?.ler(c.buildlyn.atual) || null : null } : undefined;
    return { ...c, ...cdl, titulo: str(c.titulo).slice(0, 300) || T('Conversa sem título'), tituloManual: c.tituloManual === true, criada: data(c.criada) || Date.now(), mudada: data(c.mudada) || data(c.criada) || Date.now(), fixada: c.fixada === true, arquivada: c.arquivada === true, pasta: idBom(c.pasta, ID_LOJA) ? c.pasta : null, assistente: idBom(c.assistente, ID_LOJA) ? c.assistente : null,
      provId: str(c.provId).slice(0, 90) || null, modelo: str(c.modelo).slice(0, 200) || null, sistema: str(c.sistema), rascunho: str(c.rascunho), params: { temperatura: Number.isFinite(p.temperatura) ? p.temperatura : null, maxTokens: Number.isFinite(p.maxTokens) ? p.maxTokens : null, raciocinio: str(p.raciocinio) || 'auto', busca: p.busca === true, ...(cdl.codlyn ? { voltas: 200 } : {}) },
      etiquetas: (Array.isArray(c.etiquetas) ? c.etiquetas : []).filter(e => typeof e === 'string').slice(0, 50), nos, raizes: ids(c.raizes), folha: idBom(c.folha) ? c.folha : null, ativos: obj(c.ativos) ? Object.fromEntries(Object.entries(c.ativos).filter(([, v]) => idBom(v))) : {}, temporaria: false, rev: 1, vv: {} };
  }
  /* Preferência só entra com o tipo certo e dentro da faixa que a tela aceita */
  const FAIXAS = { tamanhoFonte: [85, 160], volumeSons: [0, 100], 'voz.velocidade': [.5, 2], 'voz.volume': [0, 100] }, VALORES = { tema: ['auto', 'claro', 'escuro'], destaque: ['mata', 'barro', 'erva', 'vinho', 'mar'], movimento: ['auto', 'completo', 'pouco'], fonteChat: ['serifada', 'simples', 'acessivel'], densidade: ['normal', 'compacta'], contraste: ['normal', 'alto'] };
  function prefsBoas(o) {
    const r = {}, P = CA.prefs.padroes; if (!obj(o)) return r;
    for (const k of Object.keys(o)) {
      const v = o[k], p = P[k]; if (!/^[\w.:-]{1,80}$/.test(k) || PROIBIDAS.has(k) || FORA_PREF.test(k) || SERVIDORES.includes(k) || JSON.stringify(v).length > 300000) continue;
      if (tem(P, k) && p !== null && v !== null && (typeof v !== typeof p || Array.isArray(v) !== Array.isArray(p))) continue; if (tem(P, k) && p !== null && v === null) continue;
      if (VALORES[k] && !VALORES[k].includes(v)) continue; if (FAIXAS[k] && !(v >= FAIXAS[k][0] && v <= FAIXAS[k][1])) continue; r[k] = k === 'nome' ? v.slice(0, 40) : v;
    }
    return r;
  }
  /* Endereço de servidor é o ponto mais perigoso de uma cópia: é para lá que vão as mensagens e a chave */
  function servidoresBons(prefs) {
    const url = u => /^https?:\/\/[^\s"'<>]{1,500}$/i.test(str(u)) ? u : '', meus = [], ajustes = {}, hosts = new Set(), por = u => { try { hosts.add(new URL(u).host); } catch (e) { /* já conferido */ } };
    for (const p of Array.isArray(prefs[SERVIDORES[0]]) ? prefs[SERVIDORES[0]].slice(0, 100) : []) {
      if (!obj(p) || !/^p-[\w-]{1,60}$/.test(str(p.id)) || !url(p.base) || !str(p.nome).trim()) continue; const cab = {};
      if (obj(p.cabecalhos)) for (const [k, v] of Object.entries(p.cabecalhos)) if (/^[\w-]{1,80}$/.test(k) && (v === null || typeof v === 'string')) cab[k] = v;
      por(p.base); if (url(p.proxy)) por(p.proxy); meus.push({ id: p.id, nome: p.nome.trim().slice(0, 80), base: p.base, semChave: p.semChave === true, modelos: (Array.isArray(p.modelos) ? p.modelos : []).filter(m => typeof m === 'string').slice(0, 300), proxy: url(p.proxy), familia: ['openai', 'anthropic', 'gemini', 'compativel'].includes(p.familia) ? p.familia : 'compativel', cabecalhos: cab });
    }
    if (obj(prefs[SERVIDORES[1]])) for (const [id, a] of Object.entries(prefs[SERVIDORES[1]])) if (idBom(id) && obj(a) && url(a.proxy)) { ajustes[id] = { proxy: a.proxy }; por(a.proxy); }
    if (!hosts.size) return null; const locais = CA.prefs.get(SERVIDORES[0], []) || [];
    // com proxy, ou no lugar de um servidor que já tem chave aqui, a pessoa precisa marcar por conta própria
    const risco = Object.keys(ajustes).length > 0 || meus.some(p => p.proxy || (CA.chaves.tem(p.id) && locais.find(x => x.id === p.id)?.base !== p.base));
    return { meus, ajustes, hosts: [...hosts], risco };
  }
  function planoDeCopia(o) {
    if (num(o.versao) > 1) throw new Falha(T('Esta cópia foi feita por uma versão mais nova do Murmelyn. Atualize a página e tente de novo.')); if (!obj(o.lojas)) throw new Falha(T('Esta cópia está incompleta. O arquivo pode ter sido cortado no caminho.'));
    const cnt = { n: 0 }, lojas = {}; let fora = 0;
    for (const l of LOJAS) {
      const vistos = new Set(), de = Array.isArray(o.lojas[l]) ? o.lojas[l] : []; if (de.length > 300000) throw new Falha(T('Este arquivo tem itens demais para ser uma cópia do Murmelyn. Nada foi mudado.'));
      lojas[l] = []; for (const x of de) { const s = obj(x) ? sanear(x, cnt) : null, b = !s ? null : l === 'conversas' ? conversaBoa(s) : idBom(s.id, ID_LOJA) && entraNaCopia(l, s.id) && (!tem(s, 'dados') || typeof s.dados !== 'string' || l !== 'arquivos' || !/^cv:/.test(s.id) || B64_OK.test(s.dados)) ? s : null; if (b && !vistos.has(b.id)) { vistos.add(b.id); lojas[l].push(b); } else fora++; }
    }
    const prefsDe = obj(o.prefs) ? sanear(o.prefs, cnt) : {}, k = o.chaves;
    return { tipo: 'copia', fonte: 'Murmelyn', criada: data(o.criada), lojas, prefs: prefsBoas(prefsDe), servidores: servidoresBons(prefsDe), chaves: caixaValida(k) ? { sal: k.sal, voltas: k.voltas, iv: k.iv, dados: k.dados, quantas: Math.max(0, Math.min(999, Math.round(num(k.quantas)))) } : null, imagens: [], fora };
  }

  /* ---------- zip ---------- */
  async function lerZip(blob) {
    const pedaco = async (a, b) => new DataView(await blob.slice(a, b).arrayBuffer()), fim = blob.size, corte = Math.max(0, fim - 66000), r = await pedaco(corte, fim), estragado = () => new Falha(T('Não consegui abrir este zip. Baixe o arquivo de novo e tente outra vez.'));
    let e = -1; for (let i = r.byteLength - 22; i >= 0; i--) if (r.getUint32(i, true) === 0x06054b50) { e = i; break; } if (e < 0) throw estragado();
    let n = r.getUint16(e + 10, true), tam = r.getUint32(e + 12, true), pos = r.getUint32(e + 16, true);
    const g64 = (v, o) => Number(v.getBigUint64(o, true));
    if ((n === 0xffff || pos === 0xffffffff || tam === 0xffffffff) && e >= 20 && r.getUint32(e - 20, true) === 0x07064b50) { const v = await pedaco(g64(r, e - 12), g64(r, e - 12) + 56); if (v.byteLength < 56 || v.getUint32(0, true) !== 0x06064b50) throw estragado(); n = g64(v, 32); tam = g64(v, 40); pos = g64(v, 48); }
    if (n > 200000 || tam > 100 * MB || pos + tam > fim) throw estragado();
    const d = await pedaco(pos, pos + tam), l = []; let p = 0;
    for (let i = 0; i < n && p + 46 <= d.byteLength; i++) {
      if (d.getUint32(p, true) !== 0x02014b50) throw estragado(); const nn = d.getUint16(p + 28, true), nx = d.getUint16(p + 30, true), nc = d.getUint16(p + 32, true); if (p + 46 + nn + nx > d.byteLength) throw estragado();
      const it = { modo: d.getUint16(p + 10, true), cifrado: d.getUint16(p + 8, true) & 1, preso: d.getUint32(p + 20, true), solto: d.getUint32(p + 24, true), onde: d.getUint32(p + 42, true), nome: new TextDecoder().decode(new Uint8Array(d.buffer, d.byteOffset + p + 46, nn)) };
      for (let q = p + 46 + nn, f = q + nx; q + 4 <= f;) { const t = d.getUint16(q, true), s = d.getUint16(q + 2, true); if (t === 1) { let w = q + 4; const f2 = Math.min(f, q + 4 + s); for (const k of ['solto', 'preso', 'onde']) if (it[k] === 0xffffffff && w + 8 <= f2) { it[k] = g64(d, w); w += 8; } } q += 4 + s; }
      l.push(it); p += 46 + nn + nx + nc;
    }
    /* O tamanho declarado pode mentir: a contagem de verdade é feita enquanto abre */
    return { nomes: l, async abrir(it, limite) {
      if (it.cifrado) throw new Falha(T('Este zip tem senha. Extraia no computador e escolha o arquivo de dentro.')); const c = await pedaco(it.onde, it.onde + 30); if (c.byteLength < 30 || c.getUint32(0, true) !== 0x04034b50) throw estragado();
      const a = it.onde + 30 + c.getUint16(26, true) + c.getUint16(28, true), b = blob.slice(a, a + it.preso); if (it.modo === 0) { if (b.size > limite) throw grandeDemais(); return b; } if (it.modo !== 8) throw estragado();
      return soltar(b, 'deflate-raw', limite);
    } };
  }
  const grandeDemais = () => new Falha(T`Este arquivo é grande demais para abrir aqui. O limite é ${U.tamanho(LIMITE_TEXTO)} depois de descompactado.`);
  async function soltar(blob, modo, limite) {
    if (typeof DecompressionStream !== 'function') throw new Falha(T('Este navegador não abre arquivo compactado. Extraia no computador e escolha o arquivo de dentro.'));
    const r = blob.stream().pipeThrough(new DecompressionStream(modo)).getReader(), partes = []; let n = 0;
    try { for (;;) { const { done, value } = await r.read(); if (done) break; n += value.byteLength; if (n > limite) { r.cancel().catch(() => {}); throw grandeDemais(); } partes.push(value); } } catch (e) { if (e instanceof Falha) throw e; throw new Falha(T('Não consegui descompactar o arquivo. Ele pode ter vindo incompleto.')); }
    return new Blob(partes);
  }
  const emJson = async b => { if (b.size > LIMITE_TEXTO) throw grandeDemais(); const t = await b.text(); try { return JSON.parse(t.charCodeAt(0) === 0xfeff ? t.slice(1) : t); } catch (e) { throw new Falha(T('O arquivo não está inteiro ou não é do tipo esperado. Baixe de novo e tente outra vez.')); } };

  /* ================= histórico de outros chats ================= */
  /* Ids calculados a partir dos originais: trazer o mesmo arquivo duas vezes atualiza em vez de repetir */
  const limpoId = s => String(s).replace(/[^\w-]/g, '').slice(0, 48);
  const segundos = t => typeof t === 'number' ? data(t * 1000) : data(Date.parse(t));
  function fecharConversa(c, nos, folha, extra) {
    if (!nos.length) return null; const m = Object.create(null); for (const n of nos) m[n.id] = n; for (const n of nos) if (n.pai && m[n.pai]) m[n.pai].filhos.push(n.id); else n.pai = null;
    const tempos = nos.map(n => n.criado).filter(Boolean), criada = c.criada || Math.min(...tempos, Date.now());
    return { titulo: T('Conversa sem título'), params: {}, sistema: '', etiquetas: [], ...c, criada, mudada: c.mudada || Math.max(criada, ...tempos), nos: Object.assign({}, m), raizes: nos.filter(n => !n.pai).map(n => n.id), folha: m[folha] ? folha : null, tituloManual: true, ...extra };
  }
  const noNovo = o => ({ pai: null, filhos: [], partes: [], pensamento: '', fontes: [], estado: 'ok', extra: {}, ...o });
  const somarTexto = (n, partes) => { for (const p of partes) { const u = n.partes[n.partes.length - 1]; if (p.tipo === 'texto' && u && u.tipo === 'texto') u.texto += '\n\n' + p.texto; else n.partes.push(p); } };

  /* ChatGPT: `mapping` é uma árvore com sistema, ferramentas e pedaços de raciocínio no meio. Ficam só as falas. */
  function conteudoGPT(m) {
    const c = obj(m.content) ? m.content : {}, md = obj(m.metadata) ? m.metadata : {}, papel = m.author.role, r = { partes: [], pensa: '' };
    const t = s => { s = str(s).replace(/\ue200[^\ue201]*\ue201/g, '').replace(/[\ue200-\ue206]/g, '').replace(/【\d+[^】]*】/g, '').trim(); if (s) r.partes.push({ tipo: 'texto', texto: s }); };
    const img = p => r.partes.push({ tipo: 'imagem', mime: '', nome: 'imagem', largura: num(p.width), altura: num(p.height), _de: str(p.asset_pointer).replace(/^[\w-]+:\/\//, '').split(/[?#]/)[0] });
    const partes = Array.isArray(c.parts) ? c.parts : [], fala = papel === 'user' || papel === 'assistant';
    if (c.content_type === 'thoughts') r.pensa = (Array.isArray(c.thoughts) ? c.thoughts : []).map(x => [str(x && x.summary) && '**' + x.summary + '**', str(x && x.content)].filter(Boolean).join('\n\n')).join('\n\n');
    else if (c.content_type === 'text' || c.content_type === 'multimodal_text') { for (const p of partes) if (typeof p === 'string') { if (fala) t(p); } else if (obj(p)) { if (/image_asset_pointer/.test(str(p.content_type))) img(p); else if (fala) t(p.text); } }
    else if (c.content_type === 'code' && papel === 'assistant' && str(c.text).trim()) {
      if (/^canmore\.create/.test(str(m.recipient))) { try { const o = JSON.parse(c.text), l = /^code\/([\w+#-]+)/.exec(str(o.type)); if (str(o.content)) t(l ? '```' + l[1] + '\n' + o.content + '\n```' : o.content); } catch (e) { /* não era um documento */ } } else t('```' + (/^[\w+#-]{1,20}$/.test(str(c.language)) && c.language !== 'unknown' ? c.language : '') + '\n' + c.text + '\n```');
    }
    if (papel === 'user') for (const a of Array.isArray(md.attachments) ? md.attachments : []) if (obj(a) && !/^image\//.test(str(a.mimeType || a.mime_type))) r.partes.unshift({ tipo: 'arquivo', mime: str(a.mimeType || a.mime_type), nome: str(a.name) || 'arquivo', tamanho: num(a.size) });
    r.fontes = []; const f = x => { if (obj(x) && linkSeguro(str(x.url)) && !r.fontes.some(y => y.url === x.url)) r.fontes.push({ titulo: str(x.title), url: x.url, trecho: str(x.snippet || x.text).slice(0, 500) }); };
    for (const x of Array.isArray(md.citations) ? md.citations : []) f(x && x.metadata); for (const x of Array.isArray(md.content_references) ? md.content_references : []) if (obj(x)) { (Array.isArray(x.items) ? x.items : []).forEach(f); (Array.isArray(x.sources) ? x.sources : []).forEach(f); f(x); }
    return r;
  }
  function deChatGPT(c) {
    if (!obj(c) || !obj(c.mapping)) return null; const mapa = c.mapping, base = limpoId(c.conversation_id || c.id) || U.hash(str(c.title) + c.create_time), pre = 'g' + U.hash(base) + '-', nos = [], novoDe = new Map(), visto = new Set(), ha = id => typeof id === 'string' && tem(mapa, id) && obj(mapa[id]);
    const raizes = Object.keys(mapa).filter(id => obj(mapa[id]) && !ha(mapa[id].parent)), pilha = raizes.reverse().map(id => ({ id, pai: null, aberto: null, pensa: '' }));
    while (pilha.length) {
      const it = pilha.pop(); if (visto.has(it.id)) continue; visto.add(it.id); let { pai, aberto, pensa } = it; const x = mapa[it.id], m = x.message, papel = obj(m) && obj(m.author) ? m.author.role : '', md = (obj(m) && obj(m.metadata) && m.metadata) || {};
      const para = str(obj(m) ? m.recipient : '') || 'all', oculta = !['user', 'assistant', 'tool'].includes(papel) || md.is_visually_hidden_from_conversation === true || (papel === 'assistant' && para !== 'all' && !/^canmore\.create/.test(para));
      if (!oculta) {
        const l = conteudoGPT(m); if (l.pensa) pensa = [pensa, l.pensa].filter(Boolean).join('\n\n');
        if (l.partes.length) {
          const ia = papel !== 'user';
          if (ia && aberto) { somarTexto(aberto, l.partes); aberto.fontes.push(...l.fontes); if (pensa) aberto.pensamento = [aberto.pensamento, pensa].filter(Boolean).join('\n\n'); }
          else { const n = noNovo({ id: pre + limpoId(it.id), pai, papel: ia ? 'assistant' : 'user', criado: segundos(m.create_time) || segundos(c.create_time), provId: ia ? 'openai' : null, modelo: ia ? str(md.model_slug || c.default_model_slug) || null : null, pensamento: ia ? pensa : '', fontes: l.fontes }); somarTexto(n, l.partes); nos.push(n); pai = n.id; aberto = ia ? n : null; }
          pensa = '';
        }
      }
      novoDe.set(it.id, pai); const filhos = (Array.isArray(x.children) ? x.children : []).filter(ha);
      for (const f of filhos.slice().reverse()) pilha.push({ id: f, pai, aberto: filhos.length === 1 ? aberto : null, pensa });
    }
    return fecharConversa({ id: 'g-' + base, titulo: str(c.title), criada: segundos(c.create_time), mudada: segundos(c.update_time), arquivada: c.is_archived === true, fixada: false, origem: 'chatgpt' }, nos, novoDe.get(c.current_node));
  }
  /* Claude: lista de mensagens; quando o arquivo diz quem responde a quem, os ramos são mantidos */
  function deClaude(c) {
    if (!obj(c) || !Array.isArray(c.chat_messages)) return null; const base = limpoId(c.uuid) || U.hash(str(c.name) + c.created_at), pre = 'a' + U.hash(base) + '-', ms = c.chat_messages.filter(m => obj(m) && ['human', 'assistant'].includes(m.sender)), ids = new Set(ms.map(m => m.uuid)), ramos = ms.some(m => m.parent_message_uuid && ids.has(m.parent_message_uuid)), nos = [], novo = new Map(); let ant = null;
    for (const [i, m] of ms.entries()) {
      const partes = [], ia = m.sender === 'assistant', pensa = [], fontes = []; const t = s => { s = str(s).trim(); if (s) partes.push({ tipo: 'texto', texto: s }); };
      for (const b of Array.isArray(m.content) ? m.content : []) {
        if (!obj(b)) continue; if (b.type === 'text') { t(b.text); for (const x of Array.isArray(b.citations) ? b.citations : []) { const u = str(x && (x.url || x.details?.url)); if (linkSeguro(u) && !fontes.some(f => f.url === u)) fontes.push({ titulo: str(x.title), url: u, trecho: '' }); } }
        else if (b.type === 'thinking') pensa.push(str(b.thinking)); else if (b.type === 'tool_use' && b.name === 'artifacts' && obj(b.input) && str(b.input.content)) { const l = str(b.input.language) || { 'text/html': 'html', 'image/svg+xml': 'svg', 'application/vnd.ant.react': 'jsx', 'application/vnd.ant.mermaid': 'mermaid' }[str(b.input.type)] || ''; t((str(b.input.title) ? '**' + b.input.title + '**\n\n' : '') + (str(b.input.type) === 'text/markdown' ? b.input.content : '````' + l + '\n' + b.input.content + '\n````')); }
      }
      if (!partes.some(p => p.tipo === 'texto')) t(m.text);
      for (const a of Array.isArray(m.attachments) ? m.attachments : []) if (obj(a)) partes.unshift({ tipo: 'arquivo', mime: str(a.file_type), nome: str(a.file_name) || 'arquivo', tamanho: num(a.file_size), ...(str(a.extracted_content) ? { texto: a.extracted_content } : {}) });
      for (const a of Array.isArray(m.files) ? m.files : []) if (obj(a) && str(a.file_name)) partes.unshift({ tipo: 'arquivo', mime: '', nome: a.file_name, tamanho: 0 });
      const pai = ramos ? novo.get(m.parent_message_uuid) ?? null : ant; if (!partes.length && !pensa.length) { novo.set(m.uuid, pai); continue; }
      const n = noNovo({ id: pre + (limpoId(m.uuid) || i), pai, papel: ia ? 'assistant' : 'user', criado: segundos(m.created_at) || segundos(c.created_at), provId: ia ? 'anthropic' : null, modelo: ia ? str(c.model) || null : null, pensamento: pensa.filter(Boolean).join('\n\n'), fontes }); somarTexto(n, partes); if (nos.some(x => x.id === n.id)) continue; nos.push(n); novo.set(m.uuid, n.id); ant = n.id;
    }
    return fecharConversa({ id: 'a-' + base, titulo: str(c.name), criada: segundos(c.created_at), mudada: segundos(c.updated_at), origem: 'claude' }, nos, novo.get(c.current_leaf_message_uuid) || ant);
  }
  /* Gemini: o Takeout entrega pergunta e resposta soltas, sem dizer a conversa. Junta o que aconteceu com menos de 30 minutos de intervalo. */
  function doHtml(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');      // documento inerte: não roda script nem baixa imagem
    const f = (n, lista = 0) => {
      if (n.nodeType === 3) return n.data.replace(/\s+/g, ' '); if (n.nodeType !== 1) return ''; const t = n.localName; if (/^(script|style|iframe|object|template|noscript)$/.test(t)) return '';
      if (t === 'pre') return '\n\n```\n' + n.textContent.replace(/\n$/, '') + '\n```\n\n'; if (t === 'code') return '`' + n.textContent + '`'; if (t === 'br') return '\n'; if (t === 'hr') return '\n\n---\n\n';
      if (t === 'table') { const ls = [...n.querySelectorAll('tr')].map(r => '| ' + [...r.children].map(c => f(c).trim().replace(/\s*\n\s*/g, ' ').replace(/\|/g, '\\|')).join(' | ') + ' |'); if (ls.length) ls.splice(1, 0, '|' + ' --- |'.repeat(n.querySelector('tr').children.length)); return '\n\n' + ls.join('\n') + '\n\n'; }
      if (t === 'ul' || t === 'ol') return '\n' + [...n.children].map((li, i) => '  '.repeat(lista) + (t === 'ol' ? i + 1 + '. ' : '- ') + f(li, lista + 1).trim()).join('\n') + '\n' + (lista ? '' : '\n');
      const d = [...n.childNodes].map(x => f(x, lista)).join(''), s = d.trim(); if (!s) return d ? ' ' : '';
      if (/^h[1-6]$/.test(t)) return '\n\n' + '#'.repeat(+t[1]) + ' ' + s + '\n\n'; if (t === 'strong' || t === 'b') return '**' + s + '**'; if (t === 'em' || t === 'i') return '*' + s + '*'; if (t === 'a') { const u = linkSeguro(n.getAttribute('href') || ''); return u ? `[${s}](${u})` : s; }
      if (t === 'blockquote') return '\n\n> ' + s.replace(/\n/g, '\n> ') + '\n\n'; return /^(p|div|section|article)$/.test(t) ? '\n\n' + d + '\n\n' : d;
    };
    return f(doc.body).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  const ehGemini = x => obj(x) && typeof x.title === 'string' && typeof x.time === 'string' && (/gemini|bard/i.test(str(x.header)) || (Array.isArray(x.products) && x.products.some(p => /gemini|bard/i.test(str(p)))));
  function deGemini(l) {
    const falas = l.filter(x => ehGemini(x) && Array.isArray(x.safeHtmlItem) && x.safeHtmlItem.some(h => str(h && h.html))).map(x => ({ t: data(Date.parse(x.time)), p: x.title.replace(/^(?:Prompted|Asked|Said|Pediu|Perguntou|Solicitou|Comando|Você disse|Você perguntou)[\s:\u00a0]+/i, '').trim(), r: x.safeHtmlItem.map(h => str(h && h.html)).join('') })).filter(x => x.t && x.p).sort((a, b) => a.t - b.t);
    const grupos = []; for (const f of falas) { const g = grupos[grupos.length - 1]; if (g && f.t - g[g.length - 1].t < 30 * 60000) g.push(f); else grupos.push([f]); }
    return grupos.map(g => { const base = g[0].t.toString(36) + U.hash(g[0].p), pre = 'm' + base + '-', nos = []; let pai = null;
      g.forEach((f, i) => { const u = noNovo({ id: pre + i + 'u', pai, papel: 'user', partes: [{ tipo: 'texto', texto: f.p }], criado: f.t }), r = noNovo({ id: pre + i + 'r', pai: u.id, papel: 'assistant', provId: 'gemini', partes: [{ tipo: 'texto', texto: doHtml(f.r) || T('(sem texto)') }], criado: f.t + 1 }); nos.push(u, r); pai = r.id; });
      return fecharConversa({ id: 'm-' + base, titulo: g[0].p.split('\n')[0].slice(0, 60), criada: g[0].t, origem: 'gemini' }, nos, pai); });
  }
  async function planoDeHistorico(lista, fonte, zip, aoAndar) {
    const conversas = [], imagens = [], achar = new Map(); let semImagem = 0, vazias = 0;
    if (zip) for (const it of zip.nomes) { const n = it.nome.split('/').pop(), id = /^(file[-_][A-Za-z0-9]+)/.exec(n); if (id && /\.(?:png|jpe?g|webp|gif|avif|dat)$/i.test(n) && !achar.has(id[1])) achar.set(id[1], it); }
    const brutas = fonte === 'Gemini' ? deGemini(lista) : lista, fn = fonte === 'ChatGPT' ? deChatGPT : fonte === 'Claude' ? deClaude : x => x; let i = 0; const vistos = new Set();
    for (const x of brutas) {
      aoAndar?.(++i, brutas.length); await respirar(); let c = null; try { c = fn(x); if (c) c.nos = Object.fromEntries(Object.entries(c.nos).map(([k, n]) => [k, { ...n, partes: n.partes.map(p => trocarImagem(p, c.id)) }])); c = c && conversaBoa(sanear(c)); } catch (e) { c = null; }
      if (!c || vistos.has(c.id)) { vazias++; continue; } vistos.add(c.id); conversas.push(c);
    }
    function trocarImagem(p, conv) {
      if (p.tipo !== 'imagem' || !tem(p, '_de')) return p; const id = /^(file[-_][A-Za-z0-9]+)/.exec(p._de), it = id && achar.get(id[1]); if (!it) { semImagem++; return { tipo: 'arquivo', mime: '', nome: T('imagem que não veio no arquivo'), tamanho: 0 }; }
      const ref = 'cv:' + limpoId(id[1]); if (!imagens.some(x => x.ref === ref)) imagens.push({ ref, conv, it }); const { _de, ...q } = p; return { ...q, mime: 'image/png', ref };   // o tipo de verdade sai dos primeiros bytes, na hora de gravar
    }
    if (!conversas.length) throw new Falha(T('Não encontrei nenhuma conversa neste arquivo.'));
    return { tipo: 'historico', fonte, lojas: { conversas }, prefs: {}, servidores: null, chaves: null, imagens, zip, semImagem, fora: vazias };
  }
  const tipoImagem = b => b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 ? 'image/gif' : b[0] === 0x52 && b[8] === 0x57 && b[9] === 0x45 ? 'image/webp' : b[4] === 0x66 && b[5] === 0x74 && b[8] === 0x61 && b[9] === 0x76 ? 'image/avif' : '';

  D.ler = async (arquivo, { aoAndar } = {}) => {
    const c = new Uint8Array(await arquivo.slice(0, 4).arrayBuffer()); let zip = null, o;
    if (c[0] === 0x50 && c[1] === 0x4b) {
      zip = await lerZip(arquivo); const de = r => zip.nomes.filter(n => r.test(n.nome) && !/(^|\/)(__MACOSX|\.)/.test(n.nome)).sort((a, b) => a.nome < b.nome ? -1 : 1);
      let l = de(/(^|\/)conversations(?:-\d+)?\.json$/i); if (!l.length) l = de(/(^|\/)(?:My ?Activity|Minha ?atividade)\.json$/i); if (!l.length) l = de(new RegExp('(^|/)' + CA.arquivoDoApp + '[\\w-]+\\.json$', 'i')).slice(0, 1);
      if (!l.length) throw new Falha(de(/(?:My ?Activity|Minha ?atividade)\.html$/i).length ? T('O Google entregou este arquivo em HTML. Peça de novo no Takeout e troque o formato de Minha Atividade para JSON.') : T('Não achei conversas neste zip. Ele precisa ser a exportação do ChatGPT, do Claude ou do Gemini.'));
      let resta = LIMITE_TEXTO; const v = []; for (const it of l) { const b = await zip.abrir(it, resta); resta -= b.size; v.push(await emJson(b)); } o = v.length === 1 ? v[0] : v.flatMap(x => Array.isArray(x) ? x : []);
    } else o = await emJson(c[0] === 0x1f && c[1] === 0x8b ? await soltar(arquivo, 'gzip', LIMITE_TEXTO) : arquivo);
    if (obj(o) && CA.nomeNovo(o.formato) === 'murmelyn-copia') return planoDeCopia(o);
    if (obj(o) && CA.nomeNovo(o.formato) === 'murmelyn-conversa') { const x = conversaBoa(sanear(o.conversa)); if (!x) throw new Falha(T('Este arquivo não tem uma conversa que dê para abrir.')); return { tipo: 'conversa', fonte: 'Murmelyn', lojas: { conversas: [x] }, prefs: {}, servidores: null, chaves: null, imagens: [], fora: 0 }; }
    const l = Array.isArray(o) ? o : obj(o) && Array.isArray(o.conversations) ? o.conversations : obj(o) && (obj(o.mapping) || Array.isArray(o.chat_messages)) ? [o] : [];
    const fonte = l.some(x => obj(x) && obj(x.mapping)) ? 'ChatGPT' : l.some(x => obj(x) && Array.isArray(x.chat_messages)) ? 'Claude' : l.some(ehGemini) ? 'Gemini' : '';
    if (!fonte) throw new Falha(T('Não reconheci este arquivo. Aqui entram a cópia do Murmelyn e as exportações do ChatGPT, do Claude e do Gemini.'));
    return planoDeHistorico(l, fonte, zip, aoAndar);
  };
  const contar = p => { const cs = p.lojas.conversas || [], ns = cs.reduce((s, c) => s + Object.keys(c.nos).length, 0), ts = cs.map(c => c.mudada); return { conversas: cs.length, mensagens: ns, de: cs.reduce((m, c) => Math.min(m, c.criada), Infinity), ate: ts.reduce((a, b) => Math.max(a, b), 0) }; };

  /* ================= gravar o que veio ================= */
  /* Mesma conversa dos dois lados: ficam as mensagens de ambos, e o resto vem de quem mudou por último */
  function unir(aqui, la) {
    const novo = la.mudada > aqui.mudada ? la : aqui, velho = novo === la ? aqui : la, nos = { ...velho.nos, ...novo.nos }, u = (a, b) => [...new Set([...(a || []), ...(b || [])])];
    if (novo === aqui && Object.keys(nos).length === Object.keys(aqui.nos).length) return null;
    for (const id of Object.keys(nos)) if (velho.nos[id] && novo.nos[id]) nos[id] = { ...nos[id], filhos: u(velho.nos[id].filhos, novo.nos[id].filhos) };
    return { ...novo, ...(aqui.tituloManual ? { titulo: aqui.titulo, tituloManual: true } : {}), fixada: aqui.fixada, arquivada: aqui.arquivada, pasta: aqui.pasta ?? la.pasta, nos, raizes: u(velho.raizes, novo.raizes), rev: (aqui.rev || 0) + 1, vv: {} };
  }
  /* Conexões MCP e habilidades moram numa lista só: junta item a item. O endereço de uma conexão daqui nunca é trocado,
     porque o token dela iria para outro lugar; e conexão que vem de fora volta a pedir o ok a cada ação. */
  const LISTAS = new Set(['mcp-servidores', 'habilidades', 'agenda']);
  function unirLista(aqui, la, trocar) {
    const minha = Array.isArray(aqui?.lista) ? aqui.lista : [], vem = (Array.isArray(la.lista) ? la.lista : []).filter(obj).slice(0, 500), mcp = la.id === 'mcp-servidores', agenda = la.id === 'agenda', r = trocar ? [] : minha.slice();
    for (const x of vem) { let s = { ...x, id: str(x.id).slice(0, 60) || U.uid('i') }; if (agenda) { if (r.some(y => y.id === s.id)) continue; if (s.tipo === 'tarefa') s.veio = true; r.push(s); continue; }   // pedido que veio numa cópia pergunta antes de gastar
      const meu = minha.find(y => y.id === s.id); if (mcp) { try { s.url = CA.mcp.validarEndereco(s.url); } catch (e) { continue; } if (!meu || meu.url !== s.url) s.perguntar = true; if (meu && meu.url !== s.url) s.id = U.uid('s'); if (!trocar && r.some(y => y.url === s.url)) continue; } else if (!trocar && r.some(y => str(y.nome).toLowerCase() === str(s.nome).toLowerCase())) continue; r.push(s); }
    return { id: la.id, lista: r };
  }
  const dataDe = x => num(x.mudada) || num(x.mudado) || num(x.atualizado) || num(x.atualizada) || num(x.quando) || 0;
  async function pararTudo() { for (const c of C()?.lista?.() || []) if (CA.motor?.gerando?.(c.id)) CA.motor.parar(c.id); await U.espera(0); C()?.nova?.(); await C()?.descarregar?.(); }
  const avisarAbas = () => { CA.ls.gravar('dados-mudou', String(Date.now())); };

  D.aplicar = async (plano, { modo = 'juntar', tipos = null, senha = '', aoAndar } = {}) => {
    const quer = id => !tipos || tipos.includes(id), lojas = TIPOS.filter(t => quer(t.id)).flatMap(t => t.lojas).filter(l => plano.lojas[l]), trocar = modo === 'trocar' && plano.tipo === 'copia'; let chaves = null;
    if (plano.chaves && senha && quer('chaves')) { chaves = await abrirCaixa(await derivar(senha, deB64(plano.chaves.sal), plano.chaves.voltas), plano.chaves, 'murmelyn-copia'); if (!chaves) { const e = new Falha(T('Esta não é a senha das chaves desta cópia.')); e.senha = true; throw e; } chaves = soChaves(chaves); }
    await pararTudo(); const imagens = quer('anexos') ? plano.imagens : [];
    const total = lojas.reduce((s, l) => s + plano.lojas[l].length, 0) + imagens.length, peso = lojas.reduce((s, l) => s + (PESADAS.includes(l) ? plano.lojas[l].reduce((a, x) => a + tamanhoDe(x), 0) : plano.lojas[l].length * 4000), 0) + imagens.reduce((s, i) => s + i.it.solto * 1.4, 0);
    try { const e = await navigator.storage?.estimate?.(); if (e && e.quota && e.quota - e.usage < peso * 1.1) throw new Falha(T`Faltam ${U.tamanho(peso * 1.1 - (e.quota - e.usage))} de espaço para trazer tudo. Libere espaço no aparelho ou desmarque as imagens e arquivos.`); } catch (e) { if (e instanceof Falha) throw e; }
    const R = { novas: 0, mudadas: 0, tiradas: 0, iguais: 0, imagens: 0, chaves: 0, conversas: 0 }, prefsAntes = CA.prefs.todas(); let feito = 0;
    await antesDe.limpar(); const meta = { id: 'meta', estado: 'andando', quando: Date.now(), fonte: plano.fonte, modo: trocar ? 'trocar' : 'juntar', prefs: prefsAntes, chaves: [] }; await antesDe.por(meta);
    /* Toda escrita passa por aqui: primeiro guarda como era, depois muda */
    const mudar = async (loja, id, novo, antes) => { if (antes === undefined) antes = await CA.db.get(loja, id); await antesDe.por({ id: loja + '|' + id, loja, chave: id, antes: antes || null }); if (novo) await CA.db.por(loja, novo); else await CA.db.tirar(loja, id); };
    try {
      try { await CA.db.tirar('kv', 'lixo-anexos'); } catch (e) { /* a faxina antiga não pode levar anexo que volta agora */ }
      const mimes = new Map(); for (const i of imagens) {
        if (!(await CA.db.get('arquivos', i.ref))) { try { const b = new Uint8Array(await (await plano.zip.abrir(i.it, 40 * MB)).arrayBuffer()), mime = tipoImagem(b); if (mime) { mimes.set(i.ref, mime); await mudar('arquivos', i.ref, { id: i.ref, conv: i.conv, mime, nome: 'imagem', quando: Date.now(), dados: paraB64(b) }, null); R.imagens++; } } catch (e) { if (/Quota/i.test(e.name)) throw e; /* imagem estragada não derruba o resto */ } }
        aoAndar?.(++feito, total); await respirar();
      }
      if (mimes.size) for (const c of plano.lojas.conversas || []) for (const n of Object.values(c.nos)) for (const x of n.partes) if (mimes.has(x.ref)) x.mime = mimes.get(x.ref);
      for (const l of lojas) {
        const vem = plano.lojas[l]; if (trocar) { const s = new Set(vem.map(x => x.id)); for (const id of await idsDe(l)) if (!s.has(id) && entraNaCopia(l, id)) { await mudar(l, id, null); R.tiradas++; await respirar(); } }
        for (const x of vem) {
          const aqui = await CA.db.get(l, x.id); let novo = l === 'kv' && LISTAS.has(x.id) ? unirLista(aqui, x, trocar) : x;
          if (aqui && !trocar && novo === x) novo = l === 'conversas' ? unir(aqui, x) : PESADAS.includes(l) || l === 'uso' ? null : dataDe(x) > dataDe(aqui) ? x : null;
          if (novo) { await mudar(l, x.id, novo, aqui); aqui ? R.mudadas++ : R.novas++; if (l === 'conversas') R.conversas++; } else R.iguais++;
          aoAndar?.(++feito, total); await respirar();
        }
      }
      if (quer('prefs')) { if (trocar) for (const k of Object.keys(prefsAntes)) if (!FORA_PREF.test(k) && !SERVIDORES.includes(k) && !tem(plano.prefs, k)) CA.prefs.tirar(k); for (const [k, v] of Object.entries(plano.prefs)) if (trocar || !tem(prefsAntes, k)) CA.prefs.set(k, v); }
      const s = plano.servidores; if (s && tipos ? tipos.includes('servidores') : s && !s.risco) {
        // nunca troca o endereço de um servidor que já existe aqui: a chave dele iria para outro lugar
        const meus = (CA.prefs.get(SERVIDORES[0], []) || []).slice(), aj = { ...(CA.prefs.get(SERVIDORES[1], {}) || {}) }; for (const p of s.meus) { const i = meus.find(x => x.id === p.id); if (!i) meus.push(p); else if (i.base !== p.base) { const id = p.id.slice(0, 50) + '-' + U.hash(p.base).slice(0, 6); if (!meus.some(x => x.id === id)) meus.push({ ...p, id }); } }
        for (const [k, v] of Object.entries(s.ajustes)) if (trocar || !aj[k]) aj[k] = { ...aj[k], ...v }; CA.prefs.set(SERVIDORES[0], meus); CA.prefs.set(SERVIDORES[1], aj);
      }
      if (chaves) for (const [i, v] of Object.entries(chaves)) if (!CA.chaves.tem(i)) { CA.chaves.set(i, v); meta.chaves.push(i); if (!/:cab$/.test(i)) R.chaves++; }   // chave daqui nunca é trocada
      await cofre.pronto(); await antesDe.por({ ...meta, estado: 'pronto', resumo: R });
    } catch (e) {
      await voltarTudo().catch(() => {}); CA.provedores?.recarregar?.(); if (e instanceof Falha) throw e; throw new Falha(/Quota/i.test(e.name) ? T('O espaço do navegador acabou no meio. Deixei tudo como estava antes.') : T('Não consegui gravar tudo. Deixei como estava antes.'));
    }
    CA.provedores?.recarregar?.(); CA.bus.emit('dados:importou', { modo: meta.modo }); avisarAbas(); return R;
  };
  async function voltarTudo() {
    const m = await antesDe.get('meta'); if (!m) return false;
    for (const id of await antesDe.ids()) { if (id === 'meta') continue; const x = await antesDe.get(id); if (!x) continue; if (x.antes) await CA.db.por(x.loja, x.loja === 'conversas' ? { ...x.antes, rev: (x.antes.rev || 0) + 2 } : x.antes); else await CA.db.tirar(x.loja, x.chave); await respirar(); }
    const agora = CA.prefs.todas(); for (const k of Object.keys(agora)) if (!FORA_PREF.test(k) && !tem(m.prefs, k)) CA.prefs.tirar(k); for (const [k, v] of Object.entries(m.prefs)) if (!FORA_PREF.test(k) && JSON.stringify(agora[k]) !== JSON.stringify(v)) CA.prefs.set(k, v);
    for (const i of m.chaves || []) CA.chaves.tirar(i); await antesDe.limpar(); return true;
  }
  D.temDesfazer = async () => { const m = await antesDe.get('meta').catch(() => null); return m ? { quando: m.quando, fonte: m.fonte, modo: m.modo, parou: m.estado !== 'pronto' } : null; };
  D.desfazer = async () => { await pararTudo(); const ok = await voltarTudo(); if (ok) { CA.provedores?.recarregar?.(); CA.bus.emit('dados:importou', { modo: 'desfazer' }); avisarAbas(); } return ok; };

  /* ================= espaço ================= */
  D.espaco = async ({ parar = () => false } = {}) => {
    const s = navigator.storage, e = await s?.estimate?.().catch(() => null), g = await s?.persisted?.().catch(() => null), itens = { conversas: { n: 0, b: 0 }, anexos: { n: 0, b: 0 }, resto: { n: 0, b: 0 }, temporario: { n: 0, b: 0 } }, refs = new Set(), orfaos = [];
    for (const l of [...new Set([...CA.db.lojas])].sort((a, b) => (a === 'conversas' ? -1 : b === 'conversas' ? 1 : 0))) for (const id of await idsDe(l)) {
      if (parar()) return null; const x = await CA.db.get(l, id); if (!x) continue; const b = tamanhoDe(x); await respirar();
      if (l === 'conversas') for (const n of Object.values(x.nos || {})) for (const p of n.partes || []) if (p.ref) refs.add(p.ref);
      const orfao = l === 'arquivos' && /^cv:/.test(id) && !refs.has(id) && Date.now() - num(x.quando) > 6e5; if (orfao) orfaos.push(id);   // 10 min de folga para o desfazer e para outra aba
      const g2 = orfao || (l === 'kv' && FORA_KV.test(id)) ? 'temporario' : l === 'conversas' ? 'conversas' : PESADAS.includes(l) ? 'anexos' : 'resto'; itens[g2].n++; itens[g2].b += b;
    }
    for (const id of await antesDe.ids().catch(() => [])) { const x = await antesDe.get(id); itens.temporario.n++; itens.temporario.b += x && x.antes ? tamanhoDe(x.antes) : 100; }
    return { usado: e ? e.usage : null, total: e ? e.quota : null, garantido: g, itens, orfaos };
  };
  D.limparTemporarios = async () => {
    const e = await D.espaco(); for (const id of e.orfaos) await CA.db.tirar('arquivos', id); for (const id of await idsDe('kv')) if (FORA_KV.test(id)) await CA.db.tirar('kv', id);
    await antesDe.limpar(); CA.ls.tirar('marca:saudacoes'); return e.itens.temporario.b;
  };
  D.apagarTudo = async () => {
    await pararTudo(); for (const l of CA.db.lojas) await CA.db.limpar(l); await antesDe.limpar(); cofre.esquecer();
    for (const k of new Set([...chavesLocais(''), ...cofre.soltas().map(i => 'k:' + i)])) CA.ls.tirar(k); await CA.mudanca.esquecerTudo(); avisarAbas(); CA.ls.tirar('dados-mudou');
  };
  D.recarregarPagina = () => location.reload();
  /* As outras partes guardam seus dados na memória: recarregar é o jeito certo de todas verem o que mudou */
  const recarregarCom = (texto, desfaz) => { CA.ls.gravar('dados-recado', JSON.stringify({ texto, desfaz: !!desfaz })); D.recarregarPagina(); };
  const mudouFora = () => { if (document.hidden) D.recarregarPagina(); else ui()?.aviso?.(T('Os dados mudaram em outra aba.'), { id: 'dados-mudou', ms: Infinity, acao: { texto: T('Recarregar'), fazer: () => D.recarregarPagina() } }); };
  addEventListener('storage', e => { if (e.key === CA.base + ':dados-mudou' && !CA.mudanca.andando) mudouFora(); });
  CA.aoIniciar(function recolherDaAntiga() { setTimeout(() => CA.mudanca.recolher().then(n => { if (n) mudouFora(); }), 3000); }, 200);

  /* ================= telas ================= */
  /* Janela que não fecha enquanto o trabalho não termina */
  function andamento(titulo, texto) {
    const barra = ui().progresso({ rotulo: titulo }), nota = el('p.dad-nota.tab', { texto: texto || '' }); let t = 0;
    const d = ui().dialogo({ titulo, largura: 'p', fechavel: false, foco: false, corpo: el('div.dad-campos', barra, nota) });
    return { passo(n, total, nome) { const a = performance.now(); if (n < total && a - t < 80) return; t = a; barra.valor = total ? n / total * 100 : null; if (nome) nota.textContent = T`${U.num(n)} de ${U.num(total)} ${nome}`; }, texto(s) { barra.valor = null; nota.textContent = s; }, fechar: () => d.fechar() };
  }
  D.abrirCopia = async () => {
    const n = C()?.lista?.().length || 0, nChaves = new Set([...cofre.soltas(), ...cofre.ids()].filter(i => !/:cab$/.test(i))).size, soAnexos = (await idsDe('arquivos')).length + (await idsDe('imagens')).length;
    const levaChaves = nChaves > 0 && podeCifrar(), v = { anexos: true, chaves: levaChaves, compactar: true }, temGz = typeof CompressionStream === 'function';
    const senha = ui().campo({ rotulo: T('Senha para as chaves'), tipo: 'password', completar: 'new-password', dica: T('Você vai digitar esta senha ao restaurar. Sem ela, as chaves da cópia não abrem.') }); senha.hidden = !levaChaves;
    const linhas = [soAnexos ? ui().caixa({ rotulo: T('Imagens e arquivos'), descricao: T`${conta(soAnexos, T('item'), T('itens'))} que você mandou ou recebeu nas conversas.`, valor: true, aoMudar: x => { v.anexos = x; } }) : null,
      levaChaves ? ui().caixa({ rotulo: T('Chaves de API e senhas de servidores'), descricao: T('Vão cifradas com uma senha que você cria agora. Sem marcar, o arquivo sai sem nenhuma chave.') + (chavesDeAba() ? T(' A chave que vale só nesta aba fica de fora.') : ''), valor: true, aoMudar: x => { v.chaves = x; senha.hidden = !x; if (x) senha.entrada.focus(); } }) : null, senha,
      temGz ? ui().caixa({ rotulo: T('Compactar'), descricao: T('O arquivo fica bem menor e o Murmelyn abre do mesmo jeito.'), valor: true, aoMudar: x => { v.compactar = x; } }) : null];
    const d = ui().dialogo({ titulo: T('Baixar tudo'), descricao: T`${n ? conta(n, T('conversa'), T('conversas')) : T('Seus dados')}, com projetos, assistentes, prompts, memória, documentos, agenda, servidores e ajustes, num arquivo só.`, corpo: el('div.dad-marcas', linhas.filter(Boolean)), foco: false,
      acoes: [{ texto: T('Cancelar') }, { texto: T('Baixar tudo'), tipo: 'principal', fazer: async () => {
        if (v.chaves) { const r = conferirSenha(senha.valor); if (r) { senha.erro(r); senha.entrada.focus(); return false; } if (!await cofre.garantir()) return false; }
        const a = andamento(T('Preparando a cópia'), T('Lendo suas conversas'));
        try {
          const c = await D.criarCopia({ anexos: v.anexos, senhaChaves: v.chaves ? senha.valor : '', compactar: v.compactar && temGz, aoAndar: (x, t) => a.passo(x, t, 'itens') });
          if (c.grande) { a.fechar(); ui().aviso(T`Com as imagens, a cópia passa de ${U.tamanho(LIMITE_TEXTO)} e não abriria de volta. Desmarque Imagens e arquivos.`, { tipo: 'erro', ms: 12000 }); return false; }
          U.baixar(c.nome, c.blob); CA.prefs.set('dados.ultimaCopia', Date.now()); a.fechar(); ui().aviso(T`Cópia salva em ${c.nome}, com ${U.tamanho(c.blob.size)}`, { tipo: 'ok' });
        } catch (e) { a.fechar(); ui().aviso(dizer(e, T('Não consegui montar a cópia. Tente de novo.')), { tipo: 'erro' }); return false; }
      } }] });
    enterConfirma(d, [senha]); return d;
  };

  D.abrirArquivo = async arquivo => {
    if (!arquivo) [arquivo] = await U.escolherArquivo({ aceita: CA.amb.toque ? '' : '.json,.gz,.zip,application/json,application/zip,application/gzip' }); if (!arquivo) return null;
    const a = andamento(T('Abrindo o arquivo'), T('Isso pode levar um minuto se o arquivo for grande.')); let p;
    try { p = await D.ler(arquivo, { aoAndar: (n, t) => a.passo(n, t, 'conversas') }); } catch (e) { await a.fechar(); ui().dialogo({ titulo: T('Este arquivo não abriu'), descricao: dizer(e, T('Não consegui ler este arquivo. Baixe de novo e tente outra vez.')), largura: 'p', acoes: [{ texto: T('Fechar') }, { texto: T('Escolher outro'), tipo: 'principal', fazer: () => { setTimeout(() => D.abrirArquivo(), 0); } }] }); return null; }
    await a.fechar(); return previa(p);
  };
  function previa(p) {
    const n = contar(p), hist = p.tipo !== 'copia', tipos = new Set(), linhas = [], v = { modo: 'juntar' }; let campoSenha = null;
    const marca = (id, rotulo, descricao, valor = true, aoMudar) => { if (valor) tipos.add(id); linhas.push(ui().caixa({ rotulo, descricao, valor, aoMudar: x => { x ? tipos.add(id) : tipos.delete(id); aoMudar?.(x); acertar(); } })); };
    const periodo = n.conversas ? (dataLonga(n.de) === dataLonga(n.ate) ? T('De ') + dataLonga(n.de) : T`De ${dataLonga(n.de)} a ${dataLonga(n.ate)}`) : '';
    if (n.conversas) marca('conversas', conta(n.conversas, T('conversa'), T('conversas')), `${conta(n.mensagens, T('mensagem'), T('mensagens'))}. ${periodo}.`);
    if (p.imagens.length) marca('anexos', conta(p.imagens.length, T('imagem'), T('imagens')), T`Ocupam ${U.tamanho(p.imagens.reduce((s, i) => s + i.it.solto, 0) * 1.34)} neste navegador.`);
    if (!hist) {
      for (const t of TIPOS.slice(1)) { const q = t.lojas.reduce((s, l) => s + p.lojas[l].length, 0); if (q) marca(t.id, conta(q, t.um, t.muitos), t.id === 'anexos' ? T`Ocupam ${U.tamanho(t.lojas.reduce((s, l) => s + p.lojas[l].reduce((a, x) => a + tamanhoDe(x), 0), 0))}.` : ''); }
      if (Object.keys(p.prefs).length) marca('prefs', T('Ajustes'), T('Tema, letra, voz e outras escolhas.'));
      if (p.servidores) { const s = p.servidores, h = s.hosts.slice(0, 4).join(', ') + (s.hosts.length > 4 ? T` e mais ${s.hosts.length - 4}` : ''); marca('servidores', T('Servidores cadastrados'), s.risco ? T`Suas mensagens e a chave passariam por ${h}. Marque só se foi você que cadastrou.` : h, !s.risco); }
      if (p.chaves) { campoSenha = ui().campo({ rotulo: T('Senha das chaves'), tipo: 'password', dica: T('A senha que você criou ao salvar esta cópia.') }); marca('chaves', p.chaves.quantas ? conta(p.chaves.quantas, T('chave de API'), T('chaves de API')) : T('Chaves de API'), T('Chave que já existe aqui não é trocada. Sem a senha, desmarque e o resto vem do mesmo jeito.'), true, x => { campoSenha.hidden = !x; if (x) campoSenha.entrada.focus(); }); linhas.push(campoSenha); }
    }
    if (!linhas.length) { ui().dialogo({ titulo: T('Esta cópia está vazia'), descricao: T('O arquivo é do Murmelyn, mas não tem conversas nem ajustes dentro.'), largura: 'p', acoes: [{ texto: T('Fechar') }] }); return null; }
    const corpo = [el('div.dad-marcas', linhas)];
    if (!hist) corpo.push(ui().escolha({ rotulo: T('O que fazer com o que já está aqui'), valor: 'juntar', opcoes: [{ valor: 'juntar', nome: T('Juntar'), descricao: T('Nada some. Se a mesma conversa existe nos dois lados, ficam as mensagens das duas.') }, { valor: 'trocar', nome: T('Trocar'), descricao: T('O que está aqui sai e entra o que está no arquivo, só nos itens marcados.') }], aoMudar: x => { v.modo = x; acertar(); } }));
    if (hist && p.fonte === 'Gemini') corpo.push(el('p.dad-nota', T('O Google entrega as perguntas soltas. O que você perguntou com menos de 30 minutos de intervalo ficou na mesma conversa.')));
    if (p.semImagem) corpo.push(el('p.dad-nota', T`${conta(p.semImagem, T('imagem não veio'), T('imagens não vieram'))} dentro do arquivo do ${p.fonte}. No lugar aparece um aviso.`));
    if (p.fora) corpo.push(el('p.dad-nota', T`${conta(p.fora, T('item vazio ou estragado fica'), T('itens vazios ou estragados ficam'))} de fora.`));
    corpo.push(el('p.dad-nota', T('Antes de mudar, o Murmelyn guarda como estava. Dá para desfazer em Ajustes, Seus dados.') + (chavesDeAba() ? T(' A página vai recarregar, e a chave que vale só nesta aba terá de ser colada de novo.') : '')));
    const d = ui().dialogo({ titulo: p.tipo === 'copia' ? T('Restaurar cópia') : p.tipo === 'conversa' ? T('Abrir conversa') : T('Trazer conversas do ') + p.fonte, descricao: p.tipo === 'copia' ? (p.criada ? T`Feita em ${dataLonga(p.criada)}.` : '') : p.tipo === 'conversa' ? p.lojas.conversas[0].titulo : '', corpo: el('div.dad-campos', corpo), foco: false });
    async function rodar() {
      const senha = tipos.has('chaves') && campoSenha ? campoSenha.valor : ''; if (tipos.has('chaves') && !senha) { campoSenha.erro(T('Digite a senha para trazer as chaves, ou desmarque.')); campoSenha.entrada.focus(); return false; }
      if (tipos.has('chaves') && !await cofre.garantir()) return false;
      if (v.modo === 'trocar' && !await ui().confirmar({ titulo: T('Trocar os dados daqui?'), texto: T('O que está neste navegador sai e entra o que está na cópia. Você ainda pode desfazer depois.'), sim: T('Trocar'), perigo: true })) return false;
      const a = andamento(T('Trazendo seus dados'), T('Guardando como estava antes')); let r;
      try { r = await D.aplicar(p, { modo: v.modo, tipos: [...tipos], senha, aoAndar: (x, t) => a.passo(x, t, 'itens') }); } catch (e) { await a.fechar(); if (e.senha) { campoSenha.erro(e.message); campoSenha.entrada.focus(); } else ui().aviso(dizer(e, T('Não deu para trazer os dados. Nada foi mudado.')), { tipo: 'erro', ms: 12000 }); return false; }
      const texto = r.conversas ? conta(r.conversas, T('conversa entrou'), T('conversas entraram')) + (r.iguais && hist ? T`, ${U.num(r.iguais)} já ${r.iguais === 1 ? T('estava') : T('estavam')} aqui` : '') : r.novas + r.mudadas + r.tiradas ? T('Dados restaurados') : T('Tudo deste arquivo já estava aqui');
      if (CA.db.volatil) { for (const c of p.lojas.conversas || []) if (tipos.has('conversas')) C().importar(c); await a.fechar(); ui().aviso(texto + T('. Este navegador não guarda dados, então elas somem ao fechar a página.'), { ms: 12000 }); return true; }
      a.texto(T('Pronto. Recarregando a página')); recarregarCom(texto, true);
    }
    function acertar() { d.acoes([{ texto: T('Cancelar') }, { texto: p.tipo === 'copia' ? (v.modo === 'trocar' ? T('Trocar') : T('Restaurar')) : p.tipo === 'conversa' ? T('Abrir') : T('Trazer'), tipo: 'principal', desligado: !tipos.size, fazer: rodar }]); }
    acertar(); if (campoSenha) enterConfirma(d, [campoSenha]); return d;
  }
  const chavesDeAba = () => (CA.provedores?.lista?.() || []).some(p => CA.chaves.modo(p.id) === 'aba');
  async function telaDesfazer() {
    if (!await ui().confirmar({ titulo: T('Desfazer a última importação?'), texto: T('Volta tudo ao que era antes dela. O que você escreveu depois em conversas que ela trouxe também sai.'), sim: T('Desfazer') })) return;
    const a = andamento(T('Desfazendo'), T('Voltando ao que era antes')); try { await D.desfazer(); recarregarCom(T('Importação desfeita')); } catch (e) { await a.fechar(); ui().aviso(dizer(e, T('Não consegui desfazer tudo. Tente de novo.')), { tipo: 'erro' }); }
  }
  D.telaApagarTudo = () => telaApagarTudo();
  function telaApagarTudo() {
    const c = ui().campo({ rotulo: T`Escreva ${T('apagar tudo')} para confirmar`, aoMudar: x => acertar(x) }), certo = x => U.semAcento(x).trim().replace(/\s+/g, ' ') === U.semAcento(T('apagar tudo')).trim(), n = C()?.lista?.().length || 0;
    const d = ui().dialogo({ titulo: T('Apagar tudo deste navegador?'), descricao: T`${n ? T`Somem ${conta(n, T('conversa'), T('conversas'))}, ` : T('Somem ')}projetos, assistentes, memória, ajustes, o cofre e as chaves de API. Não tem como desfazer.`, largura: 'p', corpo: el('div.dad-campos', c, el('p.dad-nota', T('Se puder querer algo depois, salve uma cópia antes. As chaves continuam valendo nos sites dos provedores: para cancelar uma, apague lá.'))), acoes: [] });
    const acertar = x => { const b = d.pe.querySelector('.btn--perigo'); if (b) b.disabled = !certo(x); };
    d.acoes([{ texto: T('Salvar cópia antes'), fazer: () => { setTimeout(() => D.abrirCopia(), 0); } }, { texto: T('Apagar tudo'), tipo: 'perigo', desligado: true, fazer: async () => { if (!certo(c.valor)) return false; const a = andamento(T('Apagando'), T('Limpando este navegador')); try { await D.apagarTudo(); recarregarCom(T('Tudo apagado')); } catch (e) { await a.fechar(); ui().aviso(dizer(e, T('Não consegui apagar tudo. Feche as outras abas do Murmelyn e tente de novo.')), { tipo: 'erro' }); return false; } } }]);
  }

  /* ---------- Ajustes: Seus dados ---------- */
  const COMO = [
    ['ChatGPT', [T('No ChatGPT, abra Configurações e depois Controles de dados.'), T('Em Exportar dados, toque em Exportar e confirme.'), T('O link chega por e-mail. Baixe o zip e escolha ele aqui, sem extrair.')]],
    ['Claude', [T('No Claude pelo computador, abra Configurações e depois Privacidade.'), T('Toque em Exportar dados.'), T('O link chega por e-mail. Baixe o arquivo e escolha ele aqui.')]],
    ['Gemini', [T('Abra takeout.google.com, desmarque tudo e marque só Minha atividade.'), T('Nos dados incluídos, deixe só Apps do Gemini. No formato, troque HTML por JSON.'), T('Baixe o zip quando ficar pronto e escolha ele aqui.')]]
  ];
  function montarDados(caixa) {
    let vivo = true; const ultima = () => { const t = pref('dados.ultimaCopia'); return t ? T('Última cópia ') + quando(t) + '.' : T('Você ainda não salvou nenhuma cópia.'); }, descCopia = el('span', { texto: ultima() });
    const bt = (texto, fazer, tipo = 'padrao', extra) => ui().botao({ texto, tipo, fazer, ...extra }), desfaz = el('div'), espaco = el('div.dad-espaco', ui().esqueleto(2)), pedir = el('div'), limpa = el('div');
    if (CA.db.volatil) caixa.append(el('p.dad-alerta', CA.icone('alerta', 18), el('span', T('Este navegador não está guardando nada, talvez por estar em janela anônima. Salve uma cópia antes de fechar.'))));
    caixa.append(
      ui().grupo({ titulo: T('Cópia de segurança'), descricao: T('Suas conversas moram só neste navegador. Se ele for limpo ou o aparelho estragar, a cópia é o que sobra.'), filhos: [
        ui().ajuste({ nome: T('Baixar tudo'), descricao: descCopia, controle: bt(T('Baixar'), () => { D.abrirCopia(); }, 'principal', { icone: 'baixar' }) }),
        ui().ajuste({ nome: T('Trazer tudo de volta'), descricao: T('Escolha o arquivo que você baixou, daqui ou de outro aparelho. Mostra o que tem dentro antes de mudar qualquer coisa.'), controle: bt(T('Escolher arquivo'), () => { D.abrirArquivo(); }) }), desfaz,
        ui().interruptor({ rotulo: T('Lembrar de salvar'), descricao: T('No máximo uma vez por mês.'), valor: pref('dados.lembrar'), aoMudar: x => CA.prefs.set('dados.lembrar', x) })] }),
      ui().grupo({ titulo: T('Trazer conversas de outro chat'), descricao: T('Peça seus dados no outro site e escolha o arquivo aqui. Ele é lido no seu aparelho e não é enviado para lugar nenhum.'), filhos: [
        ...COMO.map(([n, passos]) => el('details.dad-como', el('summary', el('span', T('Como pegar no ') + n), CA.icone('seta-baixo', 16)), el('ol', passos.map(p => el('li', { texto: p }))))),
        el('div.dad-escolher', bt(T('Escolher arquivo'), () => { D.abrirArquivo(); }, 'padrao', { icone: 'subir' }))] }),
      ui().grupo({ titulo: T('Espaço neste navegador'), filhos: [espaco, pedir, limpa] }),
      ui().grupo({ titulo: T('Apagar'), filhos: [ui().ajuste({ nome: T('Apagar tudo'), descricao: T('Conversas, ajustes e chaves deste navegador.'), controle: bt(T('Apagar tudo'), () => { telaApagarTudo(); }, 'padrao', { classe: 'dad-perigo' }) })] }));
    async function pintar() {
      const u = await D.temDesfazer(); if (!vivo) return;
      desfaz.replaceChildren(...(u ? [ui().ajuste({ nome: T('Desfazer a última importação'), descricao: T`Veio do ${u.fonte}, ${quando(u.quando)}.`, controle: bt(T('Desfazer'), () => { telaDesfazer(); }, 'padrao', { icone: 'desfazer' }) })] : [])); desfaz.hidden = !u;
      let e; try { e = await D.espaco({ parar: () => !vivo }); } catch (x) { e = null; } if (!vivo) return; if (!e) { espaco.replaceChildren(el('p.dad-nota', T('Não consegui medir o espaço agora.'))); return; }
      const I = e.itens, soma = I.conversas.b + I.anexos.b + I.resto.b + I.temporario.b || 1, linha = (cls, nome, x, n) => el('li', { class: 'dad-fatia--' + cls }, el('span', nome), el('span.tab', n || ''), el('span.tab', U.tamanho(Math.round(x.b))));
      const faixas = [['conversas', T('Conversas'), I.conversas, U.num(I.conversas.n)], ['anexos', T('Imagens e arquivos'), I.anexos, U.num(I.anexos.n)], ['resto', T('Memória, uso e o resto'), I.resto], ['temporario', T('Temporário'), I.temporario]].filter(f => f[2].b > 0);
      espaco.replaceChildren(el('p.dad-total', el('strong.tab', { texto: U.tamanho(Math.round(e.usado || soma)) }), e.total ? T` de até ${U.tamanho(e.total)} que o navegador permite` : T(' em uso')),
        faixas.length ? el('div.dad-regua', { 'aria-hidden': 'true' }, faixas.map(f => el('i', { class: 'dad-fatia--' + f[0], style: { flexGrow: String(Math.max(.012, f[2].b / soma)) } }))) : '', el('ul.dad-legenda', { role: 'list' }, faixas.map(f => linha(...f))));
      const s = navigator.storage; pedir.hidden = !s?.persist; if (s?.persist) pedir.replaceChildren(ui().ajuste({ nome: T('Proteger da limpeza automática'), descricao: e.garantido ? T('O navegador prometeu não apagar estes dados sozinho quando faltar espaço.') : T('Com pouco espaço, o navegador pode apagar sites que você usa pouco.') + (CA.amb.ios ? T(' O Safari também pode apagar depois de 7 dias sem uso.') : ''),
        controle: e.garantido ? ui().selo(T('Protegido'), 'ok') : bt(T('Pedir proteção'), async () => { const ok = await s.persist().catch(() => false); ui().aviso(ok ? T('Dados protegidos') : T('O navegador não concedeu agora. Usar mais o site ou instalar ele como aplicativo costuma resolver.'), { tipo: ok ? 'ok' : 'info', ms: ok ? undefined : 9000 }); if (ok) pintar(); }) }));
      limpa.hidden = !I.temporario.b; if (I.temporario.b) limpa.replaceChildren(ui().ajuste({ nome: T('Limpar temporários'), descricao: T('Listas de modelos, sobras de conversas apagadas e o desfazer da última importação.'), controle: bt(T('Limpar ') + U.tamanho(Math.round(I.temporario.b)), async () => { const b = await D.limparTemporarios(); ui().aviso(U.tamanho(Math.round(b)) + ' liberados', { tipo: 'ok' }); pintar(); }) }));
    }
    pintar(); const solta = CA.bus.on('pref:dados.ultimaCopia', () => { descCopia.textContent = ultima(); }); return () => { vivo = false; solta(); };
  }

  /* ---------- Ajustes: Cofre ---------- */
  function montarCofre(caixa) {
    const bt = (texto, fazer, tipo = 'padrao', extra) => ui().botao({ texto, tipo, fazer, ...extra });
    const honesto = () => el('div.dad-honesto', el('p', el('strong', T('Protege')), T(' as chaves guardadas no disco. Quem copiar os arquivos do navegador, ou abrir o Murmelyn com o cofre trancado, não consegue usar.')), el('p', el('strong', T('Não protege')), T(' com o cofre aberto. Quem sentar na frente desta página pode conversar e gastar o seu crédito, e uma extensão mal-intencionada pode ler a chave.')));
    function pintar() {
      const nomes = cofre.ids().filter(i => !/:cab$/.test(i)).map(i => CA.provedores?.get?.(i)?.nome || CA.voz?.servicos?.get?.(i)?.nome || i), soltas = cofre.soltas().filter(i => !/:cab$/.test(i)).length;
      if (!cofre.disponivel()) { caixa.replaceChildren(el('p.dad-alerta', CA.icone('info', 18), el('span', cofre.motivo())), el('p.dad-nota', T('Enquanto isso, você pode colar a chave e escolher que ela valha só nesta aba.'))); return; }
      if (!cofre.existe()) { caixa.replaceChildren(honesto(), el('div.dad-escolher', bt(T('Criar o cofre'), () => { telaCriar(); }, 'principal', { icone: 'cadeado' })), el('p.dad-nota', T('Você digita a senha uma vez cada vez que abrir o Murmelyn. Ninguém consegue recuperar uma senha esquecida.'))); return; }
      const aberto = !cofre.travado();
      caixa.replaceChildren(
        el('div.dad-estado', { class: aberto ? 'aberto' : '' }, el('span.dad-estado-ic', CA.icone(aberto ? 'cadeado-aberto' : 'cadeado', 20)), el('div', el('p.dad-estado-nome', aberto ? T('Cofre aberto') : T('Cofre trancado')), el('p.dad-nota', nomes.length ? T('Guarda ') + (nomes.length > 5 ? nomes.slice(0, 5).join(', ') + T` e mais ${nomes.length - 5}` : nomes.join(', ').replace(/, ([^,]*)$/, ' e $1')) + '.' : T('Nenhuma chave dentro ainda. As próximas que você colar entram aqui.'))),
          aberto ? bt(T('Trancar agora'), () => cofre.travar(), 'padrao', { icone: 'cadeado' }) : bt(T('Destravar'), () => { cofre.garantir(); }, 'principal')),
        ui().grupo({ filhos: [
          soltas && aberto ? ui().ajuste({ nome: conta(soltas, T('chave está fora do cofre'), T('chaves estão fora do cofre')), descricao: T('Fora dele, a chave fica legível nos arquivos do navegador.'), controle: bt(T('Guardar no cofre'), async () => { await cofre.moverSoltas(); ui().aviso(T('Chaves guardadas no cofre'), { tipo: 'ok' }); }) }) : null,
          ui().ajuste({ nome: T('Trancar sozinho'), descricao: T('Depois deste tempo sem mexer na página. Fechar ou recarregar sempre tranca.'), controle: ui().selecao({ rotulo: T('Trancar sozinho'), rotuloOculto: true, valor: +pref('cofre.minutos'), opcoes: [[5, '5 minutos'], [15, '15 minutos'], [30, '30 minutos'], [60, '1 hora'], [240, '4 horas'], [0, T('Só ao fechar')]].map(([valor, nome]) => ({ valor, nome })), aoMudar: x => CA.prefs.set('cofre.minutos', x) }) }),
          ui().ajuste({ nome: T('Pedir a senha'), controle: ui().escolha({ rotulo: T('Pedir a senha'), rotuloOculto: true, valor: pref('cofre.pedir'), opcoes: [{ valor: 'abrir', nome: T('Ao abrir') }, { valor: 'uso', nome: T('Ao enviar') }], aoMudar: x => CA.prefs.set('cofre.pedir', x) }) }),
          ui().ajuste({ nome: T('Senha do cofre'), controle: el('div.dad-dupla', bt(T('Trocar senha'), () => { telaTrocar(); }), aberto ? null : bt(T('Esqueci a senha'), () => { telaEsqueci(); }, 'quieto')) }),
          aberto ? ui().ajuste({ nome: T('Desfazer o cofre'), descricao: T('As chaves continuam salvas, sem senha.'), controle: bt(T('Desfazer'), async () => { if (!await ui().confirmar({ titulo: T('Guardar as chaves sem senha?'), texto: T('Elas voltam a ficar legíveis nos arquivos deste navegador.'), sim: T('Desfazer o cofre') })) return; try { cofre.desfazer(); ui().aviso(T('Cofre desfeito. As chaves continuam salvas.')); } catch (e) { ui().aviso(dizer(e, T('Não consegui desfazer o cofre.')), { tipo: 'erro' }); } }) }) : null].filter(Boolean) }),
        el('details.dad-como', el('summary', el('span', T('O que o cofre protege')), CA.icone('seta-baixo', 16)), honesto()));
    }
    pintar(); const soltos = [CA.bus.on('cofre', pintar), CA.bus.on('chaves', ({ provId }) => { if (provId) pintar(); })]; return () => soltos.forEach(f => f());
  }

  /* ================= encaixe no app ================= */
  CA.ajustes.registrar({ id: 'dados', nome: T('Seus dados'), icone: 'caixa', ordem: 80, descricao: T('Baixe tudo aqui e carregue no outro aparelho para continuar de onde parou.'), montar: montarDados });
  CA.ajustes.registrar({ id: 'cofre', nome: T('Cofre'), icone: 'cadeado', ordem: 85, descricao: T('Uma senha para as suas chaves de API.'), montar: montarCofre });
  const temAlgo = c => !!(c && c.raizes && c.raizes.length), atual = () => C()?.atual?.();
  CA.acoesConversa.registrar({ id: 'exportar', nome: T('Exportar'), icone: 'baixar', ordem: 40, quando: temAlgo, fazer: c => { D.abrirExportar(c); } });
  for (const c of [
    { id: 'exportar', nome: T('Exportar esta conversa'), icone: 'baixar', quando: () => temAlgo(atual()), fazer: () => { D.abrirExportar(atual()); } },
    { id: 'copiar-markdown', nome: T('Copiar a conversa em Markdown'), icone: 'copiar', quando: () => temAlgo(atual()), fazer: () => D.copiarMarkdown(atual()) },
    { id: 'salvar-copia', nome: T('Baixar tudo num arquivo'), icone: 'caixa', fazer: () => { D.abrirCopia(); } },
    { id: 'importar', nome: T('Restaurar ou trazer conversas de outro chat'), icone: 'subir', fazer: () => { D.abrirArquivo(); } },
    { id: 'trancar-cofre', nome: T('Trancar o cofre'), icone: 'cadeado', quando: () => cofre.existe() && !cofre.travado(), fazer: () => cofre.travar() },
    { id: 'destravar-cofre', nome: T('Destravar o cofre'), icone: 'cadeado-aberto', quando: () => cofre.travado(), fazer: () => { cofre.garantir(); } }
  ]) CA.comandos.registrar({ grupo: T('Seus dados'), ...c });

  /* Lembrete: só para quem tem o que perder, e nunca mais de uma vez por mês */
  function lembrar() {
    if (!pref('dados.lembrar') || document.querySelector('dialog[open]')) return false; const l = C()?.lista?.() || []; if (l.length < 5) return false;
    const desde = Math.max(num(pref('dados.ultimaCopia')), num(pref('dados.lembrete')), Math.min(...l.map(c => c.criada))); if (Date.now() - desde < 30 * DIA) return false;
    CA.prefs.set('dados.lembrete', Date.now()); const t = pref('dados.ultimaCopia');
    ui()?.aviso?.(t ? T('Faz mais de um mês desde a sua última cópia das conversas.') : T`Suas ${l.length} conversas estão só neste navegador.`, { id: 'lembrete-copia', ms: 15000, acao: { texto: T('Salvar cópia'), fazer: () => D.abrirCopia() } }); return true;
  }
  D._lembrar = lembrar;
  CA.bus.on('pronto', async () => {
    itemLateral(); let r = null; try { r = JSON.parse(CA.ls.ler('dados-recado') || 'null'); } catch (e) { /* recado estragado */ } CA.ls.tirar('dados-recado');
    const u = await D.temDesfazer().catch(() => null);
    if (r && str(r.texto)) ui()?.aviso?.(r.texto, { tipo: 'ok', ms: 12000, acao: r.desfaz && u ? { texto: T('Desfazer'), fazer: () => telaDesfazer() } : undefined });
    else if (u && u.parou && Date.now() - u.quando > 60000) ui()?.aviso?.(T('A última importação parou no meio.'), { tipo: 'erro', ms: Infinity, acao: { texto: T('Voltar como estava'), fazer: () => telaDesfazer() } });
    else if (u && Date.now() - u.quando > 7 * DIA) antesDe.limpar().catch(() => {});      // o desfazer vale uma semana, depois só ocupa espaço
    else if (!r) setTimeout(lembrar, 9000);
    if (cofre.travado() && cofre.ids().length && pref('cofre.pedir') === 'abrir' && ui()) cofre.garantir();
  });
})(window.CA);
