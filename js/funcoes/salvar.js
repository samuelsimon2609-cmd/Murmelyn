/* Murmelyn: tudo salvo sozinho (CA.salvar). Conversas, conexões, chaves e escolhas ficam neste navegador sem ninguém configurar banco.
   O que este arquivo soma ao que já existe:
     1. pede ao navegador para não apagar os dados quando faltar espaço;
     2. confere se dá para gravar e avisa quando não dá (janela anônima, dados bloqueados);
     3. guarda um espelho das escolhas e chaves no banco e devolve tudo se o armazenamento simples for limpo por outra página local;
     4. grava uma cópia automática numa pasta que a pessoa escolhe uma vez (Chrome e Edge no computador).
   CA.salvar = { estado() -> {grava, protegido, pasta, ultima}, escolherPasta(), copiarAgora(), tirarPasta(), espelhar() } */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el, ui = () => CA.ui, PRE = { toString: () => CA.base + ':', get length() { return CA.base.length + 1; } }, DIAS = 7, ESPERA = 90000; const podePasta = typeof window.showDirectoryPicker === 'function';
  const E = { grava: true, banco: true, protegido: null, pasta: null, permitida: false, ultima: +CA.prefs.get('copiaAuto', 0) || 0, erro: '' }; let mudou = false, tempo = 0, gravando = null;
  const avisar = () => CA.bus.emit('salvar', E);

  /* ---------- espelho ---------- */
  const tudoLS = () => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k?.startsWith(String(PRE))) o[k] = localStorage.getItem(k); } return o; };
  async function espelhar() { if (CA.db.volatil) return; try { const o = tudoLS(); if (Object.keys(o).length) await CA.db.por('kv', { id: 'espelho', o, quando: Date.now() }); else await CA.db.tirar('kv', 'espelho'); } catch (e) { /* armazenamento bloqueado: o aviso já cobre */ } }
  const depois = U.adiar(espelhar, 700);
  for (const n of ['gravar', 'tirar']) { const f = CA.ls[n]; CA.ls[n] = (...a) => { const r = f(...a); depois(); return r; }; }
  async function devolver() {
    try { if (Object.keys(tudoLS()).some(k => /^\w+:(p|k):/.test(k)) || sessionStorage.getItem('murmelyn-devolveu')) return; const g = await CA.db.get('kv', 'espelho'); if (!g?.o || !Object.keys(g.o).some(k => /^\w+:(p|k):/.test(k))) return; sessionStorage.setItem('murmelyn-devolveu', '1'); for (const [k, v] of Object.entries(g.o)) if (/^\w+:/.test(k) && k !== PRE + 'base' && typeof v === 'string') localStorage.setItem(PRE + k.replace(/^\w+:/, ''), v); CA.salvar.recarregar(); } catch (e) { /* nada a devolver */ }
  }

  /* ---------- dá para gravar? ---------- */
  async function conferir() {
    try { localStorage.setItem(PRE + 'prova', '1'); E.grava = localStorage.getItem(PRE + 'prova') === '1'; localStorage.removeItem(PRE + 'prova'); } catch (e) { E.grava = false; } try { await CA.db.get('kv', '-'); } catch (e) { /* conta abaixo */ } E.banco = !CA.db.volatil;
    try { E.protegido = await navigator.storage?.persisted?.() ?? null; } catch (e) { E.protegido = null; }
    if (!E.banco || !E.grava) ui()?.aviso?.(T('Este navegador não está salvando nada, talvez por estar em janela anônima. Ao fechar, as conversas somem.'), { tipo: 'erro', id: 'sem-salvar', ms: Infinity, acao: { texto: T('Ver'), fazer: abrir } }); avisar();
  }
  async function proteger() { if (E.protegido !== false || !navigator.storage?.persist) return; try { E.protegido = await navigator.storage.persist(); avisar(); } catch (e) { /* fica como está */ } }

  /* ---------- cópia automática ---------- */
  const nomeDia = (d = new Date()) => `murmelyn-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
  const temPerm = async pedir => { if (!E.pasta?.queryPermission) return !!E.pasta; const o = { mode: 'readwrite' }; try { return await E.pasta.queryPermission(o) === 'granted' || (pedir && await E.pasta.requestPermission(o) === 'granted'); } catch (e) { return false; } };
  async function copiarAgora({ pedir = false } = {}) {
    if (!E.pasta) return false; if (gravando) return gravando; if (!(E.permitida = await temPerm(pedir))) { avisar(); return false; }
    return (gravando = (async () => {
      try {
        const { blob } = await CA.dados.criarCopia({ anexos: true }), h = await E.pasta.getFileHandle(nomeDia(), { create: true }), w = await h.createWritable(); try { await w.write(blob); await w.close(); } catch (e) { await w.abort?.().catch(() => {}); throw e; }
        mudou = false; E.erro = ''; E.ultima = Date.now(); CA.prefs.set('copiaAuto', E.ultima); const l = []; for await (const [n] of E.pasta.entries()) if (new RegExp('^' + CA.arquivoDoApp + '\\d{4}-\\d\\d-\\d\\d\\.json$').test(n)) l.push(n); for (const n of l.sort((a, b) => a.slice(-15) < b.slice(-15) ? -1 : 1).slice(0, -DIAS)) await E.pasta.removeEntry(n).catch(() => {}); return true;
      } catch (e) { console.warn('[cópia]', e); E.erro = T('A última cópia não foi gravada. Veja se a pasta ainda existe e se há espaço.'); return false; } finally { gravando = null; avisar(); }
    })());
  }
  function marcar() { mudou = true; if (!E.pasta || !E.permitida || tempo) return; tempo = setTimeout(() => { tempo = 0; if (mudou) copiarAgora(); }, ESPERA); }
  async function escolherPasta() {
    if (!podePasta) return false; let h; try { h = await window.showDirectoryPicker({ mode: 'readwrite', id: 'murmelyn-copia', startIn: 'documents' }); } catch (e) { if (e.name !== 'AbortError') ui().aviso(T('O navegador não deixou abrir a pasta.'), { tipo: 'erro' }); return false; }
    E.pasta = h; await CA.db.por('kv', { id: 'copia-pasta', pasta: h }).catch(() => {}); const ok = await copiarAgora({ pedir: true }); ui().aviso(ok ? T('Cópia automática ligada') : E.erro || T('Não consegui gravar nessa pasta.'), { tipo: ok ? 'ok' : 'erro' }); return ok;
  }
  async function tirarPasta() { E.pasta = null; E.permitida = false; clearTimeout(tempo); tempo = 0; await CA.db.tirar('kv', 'copia-pasta').catch(() => {}); avisar(); }

  /* ---------- tela ---------- */
  function abrir() { CA.casca?.abrirAjustes?.('salvar'); }
  const quando = t => t ? new Date(t).toLocaleString(CA.idioma.local, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'nunca';
  function montar(caixa) {
    const alvo = el('div'); caixa.append(alvo);
    const linha = (ok, nome, texto, controle) => ui().ajuste({ nome, descricao: texto, controle: controle || (ok == null ? null : ui().selo ? ui().selo(ok ? T('Salvo') : T('Não salva'), ok ? 'ok' : 'alerta') : null) });
    function pintar() {
      const s = E.grava && E.banco, n = CA.conversas?.lista?.().length || 0, sv = CA.ferramentas?.servidores?.().length || 0, ch = CA.provedores?.conectados?.().length || 0, aba = CA.provedores?.conectados?.().some(p => CA.chaves.modo(p.id || p) === 'aba'), bt = (texto, fazer, tipo) => ui().botao({ texto, tam: 'p', tipo, fazer });
      alvo.replaceChildren(
        s ? '' : el('p.dad-alerta', CA.icone('alerta', 18), el('span', T('Este navegador não está salvando nada, talvez por estar em janela anônima. Abra numa janela normal ou baixe uma cópia antes de fechar.'))),
        ui().grupo({ titulo: T('Fica salvo sozinho'), descricao: T('Você não configura nada. Ao abrir de novo, tudo volta como estava.'), filhos: [
          linha(s, T('Conversas, projetos e assistentes'), n ? `${U.num(n)} ${n === 1 ? T('conversa guardada') : T('conversas guardadas')} neste navegador.` : T('A primeira conversa já fica guardada.')), linha(E.grava, T('Chaves e modelo escolhido'), (ch ? `${ch} ${ch === 1 ? T('IA conectada') : T('IAs conectadas')}.` : T('Nenhuma IA conectada ainda.')) + (aba ? T(' A chave marcada como só nesta aba some ao fechar, como você pediu.') : '')), linha(s, T('Conexões MCP e o que está ligado'), sv ? `${sv} ${sv === 1 ? T('servidor guardado') : T('servidores guardados')}.` : T('Os servidores que você adicionar ficam guardados.')),
          linha(null, T('Pasta do projeto'), T('O navegador pode pedir a permissão de novo ao reabrir. É um toque em Reabrir.'))] }),
        ui().grupo({ titulo: T('Trocar de aparelho'), descricao: T('Baixe um arquivo aqui, passe para o outro aparelho e carregue lá, nesta mesma tela.'), filhos: [
          linha(null, T('1. Baixar meus dados'), T('Conversas, projetos, assistentes, conexões, habilidades e ajustes. Para levar também as chaves e os tokens, marque a opção e crie uma senha.'), bt(T('Baixar'), () => { CA.dados.abrirCopia(); }, 'principal')), linha(null, T('2. Carregar no outro aparelho'), T('Junta com o que já existe lá ou troca tudo. Você escolhe.'), bt(T('Escolher arquivo'), () => { CA.dados.abrirArquivo(); }))] }),
        ui().grupo({ titulo: T('Cópia automática'), filhos: [podePasta || E.pasta
          ? linha(null, E.pasta ? T`Na pasta ${E.pasta.name}` : T('Guardar uma cópia por dia numa pasta'), E.erro || (E.pasta ? (E.permitida ? T`Última: ${quando(E.ultima)}. Ficam as ${DIAS} mais novas.` : T('O navegador pede a permissão de novo depois de fechar.')) : T('Escolha a pasta uma vez. Se ela for do Google Drive ou do OneDrive, a cópia sobe para a nuvem.')), el('div.con-acoes', E.pasta ? bt(E.permitida ? T('Copiar agora') : T('Permitir'), () => copiarAgora({ pedir: true })) : bt(T('Escolher pasta'), escolherPasta, 'principal'), E.pasta ? bt(T('Parar'), tirarPasta, 'quieto') : null))
          : linha(null, T('Baixar uma cópia'), T('A cópia automática em pasta só existe no Chrome e no Edge do computador. Aqui, baixe o arquivo de vez em quando.'), bt(T('Baixar cópia'), () => CA.dados.abrirCopia())), el('p.con-nota', T('A cópia leva conversas, conexões e ajustes. As chaves de API ficam de fora dela: para levar as chaves, use Baixar meus dados, acima, com senha.'))] }),
        ui().grupo({ titulo: T('Bom saber'), filhos: el('ul.sal-lista', ...[[T('Só neste aparelho. '), T('O que está aqui não aparece no celular nem em outro navegador. Para levar, use a cópia.')], [T('Limpar o navegador apaga. '), T('Apagar os dados de sites leva junto as conversas e as chaves.')],
          [T('Versão nova do arquivo. '), CA.amb.arquivoLocal ? T('No Chrome e no Edge, trocar este arquivo por uma versão nova mantém tudo. No Firefox e no Safari, deixe a versão nova na mesma pasta, com o mesmo nome, e baixe uma cópia antes.') : T('Atualizar os arquivos no mesmo endereço mantém tudo. Se mudar de endereço, leve uma cópia.')],
          ...(CA.amb.arquivoLocal && !CA.dados?.cofre?.existe?.() ? [[T('Chaves num arquivo aberto do computador. '), T('Outras páginas que você abre direto do computador podem ler o que esta guarda. Se você abre arquivos HTML de outras pessoas, crie o Cofre.')]] : [])].map(([a, b]) => el('li', el('strong', a), b))) }));
    }
    pintar(); const s = CA.bus.on('salvar', pintar); return () => s?.();
  }
  CA.ajustes.registrar({ id: 'salvar', nome: T('Salvamento'), icone: 'certo-duplo', ordem: 78, descricao: T('O que fica guardado, onde e como não perder.'), montar });
  CA.comandos.registrar({ id: 'salvamento', nome: T('Ver o que está salvo'), icone: 'certo-duplo', grupo: T('Geral'), termos: 'salvar backup copia banco dados', fazer: abrir });
  CA.aoIniciar(devolver, 1);
  CA.aoIniciar(async function salvar() {
    await conferir(); espelhar(); const g = await CA.db.get('kv', 'copia-pasta').catch(() => null); if (g?.pasta?.getFileHandle) { E.pasta = g.pasta; E.permitida = await temPerm(false); avisar(); if (!E.permitida) ui().aviso(T('Para a cópia automática continuar, permita a pasta de novo.'), { id: 'copia-pasta', acao: { texto: T('Permitir'), fazer: () => copiarAgora({ pedir: true }) }, ms: 12000 }); else if (Date.now() - E.ultima > 6 * 36e5) marcar(); }
    for (const e of ['conversas', 'resposta:fim', 'mcp', 'chaves', 'assistentes', 'prompts']) CA.bus.on(e, marcar); CA.bus.on('resposta:inicio', proteger); document.addEventListener('visibilitychange', () => { if (document.hidden) { espelhar(); if (mudou && E.permitida) copiarAgora(); } });
  }, 190);
  CA.salvar = { estado: () => ({ ...E }), conferir, proteger, escolherPasta, copiarAgora, tirarPasta, espelhar, devolver, abrir, recarregar: () => location.reload(), _usar: h => { E.pasta = h; } };
})(window.CA);
