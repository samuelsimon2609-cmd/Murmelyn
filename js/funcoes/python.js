/* Murmelyn: Python no navegador (CA.python), com o Pyodide 314.0.8 (MPL-2.0).
   O código é escrito pela IA, então roda trancado: num quadro sem acesso aos dados do app (chaves, conversas)
   e sem internet. Quem baixa os arquivos é a página, uma vez só, e cada um é conferido pela assinatura SHA-256.
   CA.python = { instalado() , rodar(codigo, {arquivos, sinal, aoAndar, conv}), apagar(), parar() } */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el, F = CA.ferramentas;
  if (!F) return;
  const BASE = 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/';
  const PECAS = {
    'pandas-3.0.2-cp314-cp314-pyemscripten_2026_0_wasm32.whl': ['45ff57772cc2f366a8582c7d3097cc4e6676342ecd5a3c08184a43462d5a02ae', 4177749],
    'numpy-2.4.6-cp314-cp314-pyemscripten_2026_0_wasm32.whl': ['a292c1f5d7d8a2208cd5e94fc467604c131cabcd2fc14fed6eefde121e7fabdf', 2960568],
    'python_dateutil-2.9.0.post0-py2.py3-none-any.whl': ['9b13365edf9c188f570baf9c540bbb3029ada2a2dacb9694b3659941693ee9e5', 229892],
    'six-1.17.0-py2.py3-none-any.whl': ['228c50f73aa7addf2c2ccf2979c256802a59ab69cad8152b31b9443cc8140f42', 11050],
    'pytz-2026.1.post1-py2.py3-none-any.whl': ['b8249d6450146e0b61e6d710dc02ebb35a904796c4c2f97fe87d4ac5872db36a', 510489],
    'matplotlib-3.10.8-cp314-cp314-pyemscripten_2026_0_wasm32.whl': ['722857932f8f62eac64f8439af15c94d427f9fb945f9590cd242805c983d2d54', 6982033],
    'contourpy-1.3.3-cp314-cp314-pyemscripten_2026_0_wasm32.whl': ['0ac15ebf9f820d2d1c3526388aa2818b631cb6c4aae1682efd6b4cc12c1f302c', 118874],
    'cycler-0.12.1-py3-none-any.whl': ['8ee450085f15b47f78b034d60059af6a3649e98fa5dde073363437742cc0b4ea', 8321],
    'fonttools-4.62.1-py3-none-any.whl': ['0d1516e073fd0a8d8e6d9af46417b6a26209a42518024a18f7085e72d2599605', 1152647],
    'kiwisolver-1.5.0-cp314-cp314-pyemscripten_2026_0_wasm32.whl': ['47781998156721147c128a3c74547d5703e0e3cc454d8203e629339368308a93', 36616],
    'packaging-26.1-py3-none-any.whl': ['565acbbea54da30348b6d68b6a54373e6f777987db9f1db6966b4b3a5060d303', 95852],
    'pillow-12.2.0-cp314-cp314-pyemscripten_2026_0_wasm32.whl': ['e29838b7a756e4ee0f27a9cfa9a387ee0dfa2e9dd44be2dd595130b9f9d93ac3', 1037806],
    'pyparsing-3.3.2-py3-none-any.whl': ['f0dd8225b5f8e945980b400bd465b4b90cb0498a2eede0d9dbea98372f6110c5', 122781],
    'pyodide.js': ['d4e1e0f06c29162eadf0c3f323c746884242b257d1faa94760442a4ac929e9a1', 18726],
    'pyodide.asm.mjs': ['22514b8be6980e28a02c8b1d6387ce8dfe666fc4edf8d547cff5dce29ff4d972', 1250259],
    'pyodide.asm.wasm': ['e14d49ceca9b4a0e274ea918f3a898de2d3880b6e5573a6cfe1a2267ecc70329', 9597892],
    'python_stdlib.zip': ['2bd3394a145bfbbe5bbc9d9d6ab9136abbb986c6fef6c142b3a2962227aa5c28', 2545550],
    'pyodide-lock.json': ['5dc2fc119108bc148c7457dc86e7675b5c87e1cafd420b9c34c1eaef7b36c010', 119077]
  };
  const NOMES = Object.keys(PECAS), TOTAL = NOMES.reduce((s, n) => s + PECAS[n][1], 0), MB = Math.round(TOTAL / 1e6);
  const PRAZO = 90000;

  /* ---------- guardar o download (banco só dele: não entra na cópia de segurança) ---------- */
  const banco = () => new Promise((ok, no) => { let tarde = false; setTimeout(() => { tarde = true; no(new Error('banco sem resposta')); }, 8000); const r = indexedDB.open('murmelyn-python', 1); r.onupgradeneeded = () => r.result.createObjectStore('pecas'); r.onsuccess = () => tarde ? r.result.close() : ok(r.result); r.onerror = () => no(r.error); });
  async function no(modo, fn) { const b = await banco(); try { return await new Promise((ok, falha) => { const t = b.transaction('pecas', modo), r = fn(t.objectStore('pecas')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => falha(t.error); }); } finally { b.close(); } }
  const chaveDe = n => PECAS[n][0];
  let temTudo = false, memoria = null;
  async function conferirInstalado() { try { const ks = new Set(await no('readonly', s => s.getAllKeys())); temTudo = NOMES.every(n => ks.has(chaveDe(n))); } catch (e) { temTudo = false; } return temTudo; }
  const assinatura = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
  async function carregarPecas(aoAndar, sinal) {
    if (memoria) return memoria;
    const r = {}; let feito = 0;
    for (const n of NOMES) {
      let b = null; try { b = await no('readonly', s => s.get(chaveDe(n))); } catch (e) { /* sem banco: baixa e usa só agora */ }
      if (!b) {
        aoAndar?.(T`Baixando o Python: ${Math.round(feito / TOTAL * 100)}%`);
        let resp; try { resp = await fetch(BASE + n, { signal: sinal, credentials: 'omit', referrerPolicy: 'no-referrer' }); } catch (e) { throw new Error(T('Não consegui baixar o Python. Confira a internet e tente de novo.')); }
        if (!resp.ok) throw new Error(T('Não consegui baixar o Python. Confira a internet e tente de novo.'));
        b = await resp.arrayBuffer();
        if (await assinatura(b) !== PECAS[n][0]) throw new Error(T('Um arquivo do Python veio diferente do esperado e foi recusado.'));
        try { await no('readwrite', s => s.put(b, chaveDe(n))); } catch (e) { /* sem espaço: vale só nesta visita */ }
      }
      r[n] = b; feito += PECAS[n][1];
    }
    await conferirInstalado(); memoria = r; return r;
  }

  /* ---------- o trabalhador (dentro do quadro trancado) ---------- */
  function OPERARIO() {
    const RAIZ = 'https://py.invalid/';
    let py, pecas, globais = null, deQuem = null;
    self.fetch = async alvo => {
      const u = String(alvo && alvo.url || alvo), n = u.slice(u.lastIndexOf('/') + 1), b = u.startsWith(RAIZ) && pecas[n];
      if (!b) return new Response('', { status: 404 });
      return new Response(b.slice(0), { headers: { 'content-type': n.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' } });
    };
    const blob = (n, tipo) => URL.createObjectURL(new Blob([pecas[n]], { type: tipo }));
    async function ligar(p) {
      pecas = p;
      importScripts(blob('pyodide.js', 'text/javascript'));
      const asm = await import(blob('pyodide.asm.mjs', 'text/javascript'));
      py = await loadPyodide({ indexURL: RAIZ, packageBaseUrl: RAIZ, stdLibURL: RAIZ + 'python_stdlib.zip', createPyodideModule: asm.default, lockFileContents: new TextDecoder().decode(pecas['pyodide-lock.json']), env: { MPLBACKEND: 'AGG', HOME: '/dados' } });
    }
    const ANTES = 'import os, shutil\nshutil.rmtree("/saida", ignore_errors=True)\nos.makedirs("/saida"); os.makedirs("/dados", exist_ok=True); os.chdir("/dados")';
    const DEPOIS = `
def _colher():
    import sys, os, io, base64
    r = {"figuras": [], "arquivos": [], "grandes": []}
    if "matplotlib.pyplot" in sys.modules:
        plt = sys.modules["matplotlib.pyplot"]
        for n in plt.get_fignums()[:4]:
            b = io.BytesIO(); plt.figure(n).savefig(b, format="png", dpi=110, bbox_inches="tight")
            r["figuras"].append(base64.b64encode(b.getvalue()).decode())
        plt.close("all")
    for nome in sorted(os.listdir("/saida"))[:6]:
        c = os.path.join("/saida", nome)
        if not os.path.isfile(c): continue
        if os.path.getsize(c) > 2000000: r["grandes"].append(nome); continue
        with open(c, "rb") as f: r["arquivos"].append([nome, base64.b64encode(f.read()).decode()])
    return r
_colher()
`;
    self.onmessage = async e => {
      const m = e.data, escrito = []; let letras = 0;
      const anotar = t => { if (letras < 100000) { escrito.push(t); letras += t.length + 1; } };
      try {
        if (!py) await ligar(m.pecas);
        py.setStdout({ batched: anotar }); py.setStderr({ batched: anotar });
        if (deQuem !== m.conv) { globais?.destroy(); globais = py.toPy({}); deQuem = m.conv; }
        await py.runPythonAsync(ANTES);
        for (const a of m.arquivos) py.FS.writeFile('/dados/' + a.nome, a.texto);
        await py.loadPackagesFromImports(m.codigo, { messageCallback: () => {}, errorCallback: anotar });
        self.postMessage({ comecou: true });
        let volta = '', erro = '';
        try { const v = await py.runPythonAsync(m.codigo, { globals: globais }); if (v !== undefined) { volta = String(v); v?.destroy?.(); } }
        catch (x) { erro = String(x.message || x).split('\n').filter(l => !/_pyodide|File "\/lib\/python/.test(l)).slice(-12).join('\n'); }
        const c = await py.runPythonAsync(DEPOIS), colhido = c.toJs({ dict_converter: Object.fromEntries }); c.destroy();
        self.postMessage({ fim: { saida: escrito.join('\n'), volta, erro, ...colhido } });
      } catch (x) { self.postMessage({ falhou: String(x && x.message || x) }); }
    };
  }
  const CSP = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob:; worker-src blob:";
  const casa = () => `<!doctype html><meta http-equiv="Content-Security-Policy" content="${CSP}"><script>
let w;
addEventListener('message', e => {
  if (e.source !== parent) return;
  if (!w) { w = new Worker(URL.createObjectURL(new Blob(['(' + ${JSON.stringify(OPERARIO.toString())} + ')()'], { type: 'text/javascript' }))); w.onmessage = m => parent.postMessage(m.data, '*'); w.onerror = m => parent.postMessage({ falhou: m.message || 'worker' }, '*'); }
  w.postMessage(e.data);
});
parent.postMessage({ pronto: true }, '*');
<\/script>`;

  /* ---------- usar ---------- */
  let quadro = null, ligado = false, fila = Promise.resolve();
  function parar() { quadro?.remove(); quadro = null; ligado = false; }
  async function abrirQuadro() {
    if (quadro) return;
    const q = el('iframe.fer-casa', { sandbox: 'allow-scripts', 'aria-hidden': 'true', tabindex: -1, srcdoc: casa() });
    await new Promise((ok, falha) => {
      const t = setTimeout(() => { window.removeEventListener('message', ouvir); q.remove(); falha(new Error(T('Este navegador não abriu o espaço isolado para rodar código.'))); }, 10000);
      const ouvir = e => { if (e.source === q.contentWindow && e.data?.pronto) { clearTimeout(t); window.removeEventListener('message', ouvir); ok(); } };
      window.addEventListener('message', ouvir); document.body.append(q);
    });
    quadro = q; ligado = false;
  }
  async function umaVez(codigo, { arquivos = [], sinal, aoAndar, conv = '' }) {
    const pecas = await carregarPecas(aoAndar, sinal);
    await abrirQuadro();
    aoAndar?.(ligado ? T('Rodando Python') : T('Ligando o Python'));
    const q = quadro;
    return new Promise((ok, falha) => {
      let t;
      const fim = (f, v, derrubar) => { clearTimeout(t); window.removeEventListener('message', ouvir); sinal?.removeEventListener('abort', cancelar); if (derrubar) parar(); f(v); };
      const cancelar = () => fim(falha, new Error(T('Você parou.')), true);
      const prazo = () => { clearTimeout(t); t = setTimeout(() => fim(ok, { saida: '', volta: '', erro: T`Passou de ${PRAZO / 1000} segundos e foi parado. Veja se há um laço sem fim.`, figuras: [], arquivos: [], grandes: [] }, true), PRAZO); };
      const ouvir = e => {
        if (e.source !== q.contentWindow) return; const d = e.data || {};
        if (d.comecou) { ligado = true; prazo(); } else if (d.fim) fim(ok, d.fim); else if (d.falhou) fim(falha, new Error(T('O Python não conseguiu rodar neste navegador: ') + d.falhou), true);
      };
      window.addEventListener('message', ouvir); sinal?.addEventListener('abort', cancelar, { once: true });
      prazo(); q.contentWindow.postMessage({ codigo, arquivos, conv, pecas: ligado ? null : pecas }, '*');
    });
  }
  /* um de cada vez: os dois usariam o mesmo Python */
  const rodar = (codigo, op = {}) => { const r = fila.then(() => umaVez(codigo, op)); fila = r.catch(() => {}); return r; };
  async function apagar() { parar(); memoria = null; temTudo = false; await new Promise(ok => { const r = indexedDB.deleteDatabase('murmelyn-python'); r.onsuccess = r.onerror = r.onblocked = () => ok(); }); }

  /* ---------- os arquivos que a pessoa anexou viram arquivos em /dados ---------- */
  const limpo = n => String(n).replace(/[\\/\u0000-\u001f]+/g, '_').replace(/^\.+/, '').slice(0, 100) || 'arquivo';
  function deAnexo(nome, texto) {
    if (!/\.(xlsx|ods)$/i.test(nome)) return [{ nome: limpo(nome), texto }];
    /* do Excel o app guarda as células, uma aba depois da outra: cada aba vira um .tsv */
    const base = limpo(nome).replace(/\.\w+$/, ''), partes = String(texto).split(/^## Planilha: (.+)$/m), r = [];
    for (let i = 1; i < partes.length; i += 2) r.push({ nome: `${base} - ${limpo(partes[i])}.tsv`, texto: partes[i + 1].replace(/^\n+|\n+$/g, '') + '\n' });
    return r.length ? r : [{ nome: base + '.tsv', texto }];
  }
  async function arquivosDe(conv) {
    const r = new Map();
    const projeto = conv?.pasta && CA.organizacao?.projetos?.get(conv.pasta);
    for (const a of projeto?.arquivos || []) { const x = await CA.db.get('arquivos', a.id); if (x?.texto) for (const f of deAnexo(a.nome, x.texto)) r.set(f.nome, f); }
    for (const n of CA.conversas?.caminho?.(conv) || []) for (const p of n.partes || []) if (p.tipo === 'arquivo' && p.nome && p.texto) for (const f of deAnexo(p.nome, p.texto)) r.set(f.nome, f);
    return [...r.values()];
  }

  const podeRodar = () => typeof WebAssembly === 'object' && typeof Worker === 'function' && !!window.crypto?.subtle;
  CA.aoIniciar(() => { conferirInstalado(); }, 300);   // sem esperar: o app abre mesmo se o banco travar
  F.registrarCaixa({
    id: 'python', nome: 'Python', apelido: 'python', icone: 'terminal', descricao: T`Analisar planilhas e fazer gráficos no seu aparelho. Baixa cerca de ${MB} MB na primeira vez.`,
    ligada: () => CA.prefs.get('caixaPython', true) !== false, ligar: v => CA.prefs.set('caixaPython', v), quando: podeRodar,
    guia: () => 'Para analisar planilha ou CSV anexado, ou fazer gráfico a partir de dados, use python__rodar em vez de calcular de cabeça. Se a pessoa não permitir o Python, siga sem ele.',
    ferramentas: [{
      nome: 'rodar', titulo: T('Rodar Python'), icone: 'terminal', semSempre: true,
      perguntar: () => !temTudo, pergunta: T`Posso baixar o Python (cerca de ${MB} MB, uma vez só) e rodar este código no seu aparelho?`,
      descricao: 'Roda Python 3 no aparelho da pessoa, sem internet, com pandas, numpy e matplotlib. Os arquivos anexados na conversa e os do projeto estão na pasta atual, com o mesmo nome (planilha do Excel vira um .tsv por aba, com o nome "Arquivo - Aba.tsv", sem as fórmulas). Comece por os.listdir(".") se não souber os nomes. Use print para ver resultados. Figuras do matplotlib aparecem sozinhas para a pessoa (não precisa salvar nem chamar show). Arquivos gravados em /saida/ são entregues para ela baixar. Variáveis continuam entre chamadas da mesma conversa. Não dá para instalar pacotes.',
      esquema: { type: 'object', properties: { codigo: { type: 'string', description: 'Código Python' } }, required: ['codigo'] },
      resumo: a => String(a.codigo || '').split('\n').find(l => l.trim() && !/^\s*(import|from|#)/.test(l)) || '',
      detalhe: a => el('pre', { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: '14rem', overflow: 'auto', margin: 0 } }, el('code', String(a.codigo || ''))),
      fazer: async (a, c) => {
        let r;
        const aviso = t => CA.ui?.aviso?.(t, { id: 'python', ms: 4000 });
        r = await rodar(String(a.codigo), { arquivos: await arquivosDe(c.conv), sinal: c.sinal, conv: c.conv?.id, aoAndar: aviso });
        if (r.arquivos.length) c.parte.saidas = r.arquivos.map(([nome, dados]) => ({ nome, dados }));
        const t = [r.saida && 'Saída:\n' + r.saida, r.volta && 'Retorno:\n' + r.volta, r.erro && 'Erro:\n' + r.erro,
          r.figuras.length && `${r.figuras.length} gráfico(s) mostrado(s) para a pessoa.`, r.arquivos.length && 'Arquivos entregues para a pessoa: ' + r.arquivos.map(x => x[0]).join(', '), r.grandes.length && 'Grandes demais para entregar (mais de 2 MB): ' + r.grandes.join(', ')].filter(Boolean).join('\n\n');
        return { texto: t || 'Rodou sem escrever nada.', erro: !!r.erro, imagens: r.figuras.map(dados => ({ mime: 'image/png', dados })) };
      }
    }]
  });
  F.visuais.set('python__rodar', p => p.estado !== 'ok' || !p.saidas?.length ? null : el('div.org-cab-linha', p.saidas.map(f => CA.ui.botao({ texto: f.nome, icone: 'baixar', tam: 'p', fazer: () => U.baixar(f.nome, new Blob([Uint8Array.from(atob(f.dados), x => x.charCodeAt(0))]), 'application/octet-stream') }))));
  CA.comandos.registrar({ id: 'python-apagar', nome: T('Apagar o Python baixado'), icone: 'lixo', grupo: T('Geral'), termos: 'pyodide espaço', fazer: async () => { await apagar(); CA.ui?.aviso?.(T('Python apagado deste navegador'), { tipo: 'ok' }); } });
  CA.python = { instalado: () => temTudo, conferirInstalado, rodar, apagar, parar, arquivosDe };
})(window.CA);
