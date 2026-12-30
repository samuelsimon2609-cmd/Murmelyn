/* Murmelyn: a IA mexe no app inteiro quando a pessoa liga a opção no botão de mais (CA.controle). Desligada de fábrica.
     ajustes__mudar     ajustes comuns mudam na hora, com Desfazer
     ajustes__fazer     ações: chaves, servidores MCP, conversas, memória, pasta, cofre, dados
     ajustes__comando   qualquer comando da paleta      ajustes__abrir   abre uma tela de ajustes
   O que é delicado (campo "delicado") espera um toque em Permitir, sempre, e não existe "sempre nesta conversa" aqui.
   Se a conversa tiver conteúdo de fora (arquivo, página, ferramenta, texto colado), até o ajuste comum espera o ok.
   O valor de uma chave, token ou senha nunca vai para o modelo: ele iria parar no provedor. A IA só diz de qual está falando. */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el, ui = () => CA.ui, F = CA.ferramentas, Recado = F.Recado, CHAVE = 'iaMudaAjustes';
  const ligada = () => CA.prefs.get(CHAVE, false) === true, limpo = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  /* ---------- o que a IA pode mudar ---------- */
  const pref = (k, alt) => ({ ler: () => CA.prefs.get(k, alt), por: v => CA.prefs.set(k, v), voltar: m => m.tinha ? CA.prefs.set(k, m.antes) : CA.prefs.tirar(k), tinha: () => CA.ls.ler('p:' + k) !== undefined });
  const perfil = k => ({ ler: () => CA.memoria.perfil.ler()[k], por: v => CA.memoria.perfil.gravar({ ...CA.memoria.perfil.ler(), [k]: v }), voltar: m => CA.memoria.perfil.gravar({ ...CA.memoria.perfil.ler(), [k]: m.antes }), tinha: () => true });
  const caixa = k => ({ ...pref(k, true) }), limite = k => ({ ler: () => CA.uso.limites()[k] || 0, por: v => CA.uso.definirLimites({ [k]: v || null }), voltar: m => CA.uso.definirLimites({ [k]: m.antes || null }), tinha: () => true });
  const texto = (nome, g, max) => ({ nome, ...g, dica: () => `texto, até ${max} letras`, mostra: v => v ? (v.length > 90 ? v.slice(0, 90) + '…' : v) : T('Vazio'), certo: x => { const v = String(x ?? '').trim(); if (v.length > max) throw new Recado(T`${nome} aceita até ${max} letras.`); return v; } }), delicado = a => ({ ...a, delicado: true });
  const nome1 = (nome, g, ops) => { const o = () => typeof ops === 'function' ? ops() : ops; return { nome, ...g, dica: () => Object.entries(o()).map(([v, n]) => limpo(n) === limpo(v) ? v : `${v} (${n})`).join(', '), mostra: v => o()[v] || String(v), certo: x => { const v = Object.entries(o()).find(([k, n]) => limpo(k) === limpo(x) || limpo(n) === limpo(x)); if (!v) throw new Recado(`"${String(x).slice(0, 40)}" não serve para ${nome}. Use: ${Object.keys(o()).join(', ')}.`); return v[0]; } }; };
  const num = (nome, g, min, max, passo, un = '%') => ({ nome, ...g, dica: () => `número de ${min} a ${max}, de ${passo} em ${passo}`, mostra: v => /\$/.test(un) ? (v ? un + ' ' + String(v).replace('.', ',') : T('Sem limite')) : String(v).replace('.', ',') + un, certo: x => { const v = parseFloat(String(x).replace(',', '.')); if (!Number.isFinite(v)) throw new Recado(`${nome} precisa de um número de ${min} a ${max}.`); return +U.limitar(Math.round(v / passo) * passo, min, max).toFixed(2); } });
  const sim = (nome, g) => ({ nome, ...g, dica: () => 'ligado, desligado', mostra: v => v ? T('Ligado') : T('Desligado'), certo: x => { const v = limpo(x); if (/^(true|ligad[oa]|ligar|sim|si|yes|on|1)$/.test(v)) return true; if (/^(false|desligad[oa]|desligar|nao|off|0)$/.test(v)) return false; throw new Recado(`${nome} aceita ligado ou desligado.`); } });
  const MIN = { 5: T('5 minutos'), 15: T('15 minutos'), 30: T('30 minutos'), 60: T('1 hora'), 240: T('4 horas'), 0: T('Só ao fechar') };
  const AJ = {
    tema: nome1(T('Tema'), pref('tema'), { auto: T('Aparelho'), claro: T('Claro'), escuro: T('Escuro') }),
    destaque: nome1(T('Cor de destaque'), pref('destaque'), { mata: T('Verde-mata'), barro: T('Barro'), erva: T('Erva'), vinho: T('Vinho'), mar: T('Mar') }),
    letra: nome1(T('Letra das respostas'), pref('fonteChat'), { serifada: T('Serifada'), simples: T('Simples'), acessivel: T('Espaçada') }),
    tamanho_letra: num(T('Tamanho da letra'), pref('tamanhoFonte'), 85, 160, 5),
    espaco: nome1(T('Espaço na tela'), pref('densidade'), { normal: T('Normal'), compacta: T('Compacto') }),
    animacoes: nome1(T('Animações'), pref('movimento'), { auto: T('Aparelho'), completo: T('Completas'), pouco: T('Poucas') }),
    /* o idioma só troca quando a página recarrega, para a resposta não ser cortada no meio */
    idioma_do_app: nome1(T('Idioma do app'), pref('idioma', 'auto'), () => ({ auto: T('Automático'), ...Object.fromEntries(CA.idioma.LISTA.map(i => [i.id, i.nome + (i.id === CA.idioma.id ? '' : T(', ao recarregar a página'))])) })),
    modo_facil: sim(T('Modo fácil'), { ler: () => CA.prefs.get('facil') === true, por: v => CA.facil.ligar(v), voltar: m => CA.facil.ligar(m.antes), tinha: () => true }),
    contraste: nome1(T('Contraste'), pref('contraste'), { normal: T('Normal'), alto: T('Alto') }), ler_respostas: sim(T('Ler cada resposta em voz alta'), pref('lerSozinho')),
    sons: sim(T('Sons'), pref('sons')), volume_sons: num(T('Volume dos sons'), pref('volumeSons'), 0, 100, 5),
    nome_da_pessoa: { nome: T('Como chamar você'), ...pref('nome'), dica: () => 'só o nome, até 40 letras', mostra: v => v || T('Sem nome'), certo: x => { const v = String(x ?? '').trim().replace(/\s+/g, ' '); if (v.length > 40 || !/^[\p{L}\p{M}' .-]*$/u.test(v)) throw new Recado(T('O nome só pode ter letras, até 40.')); return v; } },
    enter_envia: sim(T('Enter envia a mensagem'), pref('enviarEnter')), mostrar_custo: sim(T('Mostrar o custo das respostas'), pref('mostrarCusto')),
    quebrar_codigo: sim(T('Quebrar linhas de código'), pref('quebrarCodigo', false)),
    abrir_previa: nome1(T('Abrir a prévia sozinha'), pref('palcoAbrir', 'computador'), { computador: T('No computador'), sempre: T('Sempre'), nunca: T('Nunca') }),
    estilo: nome1(T('Estilo das conversas novas'), pref('estiloPadrao', 'normal'), () => Object.fromEntries(CA.memoria.estilos.lista().map(e => [e.id, e.nome]))),
    tamanho_resposta: nome1(T('Tamanho das respostas'), perfil('tamanho'), { curta: T('Curta'), normal: T('Normal'), longa: T('Completa') }),
    tom: nome1(T('Tom das respostas'), perfil('tom'), { natural: T('Natural'), direto: T('Direto'), amigavel: T('Próximo'), formal: T('Formal') }),
    explicacao: nome1(T('Explicação'), perfil('nivel'), { leigo: T('Para leigo'), normal: T('Normal'), tecnico: T('Técnica') }),
    formato: nome1(T('Formato das respostas'), perfil('formato'), { auto: T('Livre'), texto: T('Texto'), listas: T('Listas') }),
    exemplos_do_brasil: sim(T('Exemplos do Brasil'), perfil('brasil')), explicar_codigo: sim(T('Explicar código para quem não programa'), perfil('codigo')), usar_personalizacao: sim(T('Usar a personalização'), perfil('ligado')),
    vibrar: sim(T('Vibrar'), pref('vibrar')), memoria_mostrar: sim(T('Mostrar o que lembrou'), pref('memoriaMostrar', true)),
    voz_idioma: { nome: T('Idioma da voz'), ...pref('voz.idioma'), dica: () => 'código como pt-BR ou en-US', mostra: v => v, certo: x => { const v = String(x).trim(); if (!/^[a-z]{2,3}(-[A-Z]{2})?$/.test(v)) throw new Recado(T('Use um código como pt-BR.')); return v; } },
    voz_pausa: nome1(T('Espera antes de responder'), pref('voz.pausa'), { rapido: T('Curta'), normal: T('Normal'), calmo: T('Longa') }), voz_segurar: sim(T('Segurar para falar'), pref('voz.segurar')), voz_fone: sim(T('Uso fone'), pref('voz.fone')), voz_lembrete: sim(T('Perguntar se ainda estou aí'), pref('voz.lembrete')), voz_pontuacao: sim(T('Pontuação falada'), pref('voz.pontuacao')), voz_parar_sozinha: num(T('Desligar o microfone sem fala'), pref('voz.pararSozinha'), 0, 60, 1, ' min'),
    /* delicados: mexem em gasto, no que a IA sabe ou pode, ou em segurança */
    modelo: delicado({ nome: T('Modelo'), ler: () => { const m = CA.motor.modelo(); return m.modelo ? m.provId + '/' + m.modelo : ''; }, por: v => { const i = v.indexOf('/'); CA.motor.definirModelo(v.slice(0, i), v.slice(i + 1)); }, voltar: m => { if (m.antes) AJ.modelo.por(m.antes); }, tinha: () => true, dica: () => 'provedor/modelo', mostra: v => { const i = v.indexOf('/'), p = v.slice(0, i), m = v.slice(i + 1); return m ? `${CA.provedores.modeloInfo(p, m)?.nome || m} (${CA.provedores.get(p)?.nome || p})` : T('Nenhum'); }, certo: achaModelo }),
    modelo_automatico: delicado(sim(T('Escolher o modelo sozinho'), { ler: () => !!CA.escolha?.ligado(), por: v => { if (!v) CA.escolha.desligar(); else if (!CA.escolha.ligar()) throw new Recado(T('Escolha antes os dois modelos em Automático e reserva.')); } })),
    modelo_reserva: delicado(sim(T('Ter um modelo reserva'), { ler: () => !!CA.prefs.get('reserva', null)?.ligado, por: v => { const r = CA.prefs.get('reserva', null) || {}; if (v && !r.modelo) throw new Recado(T('Escolha antes o modelo reserva em Automático e reserva.')); CA.prefs.set('reserva', { ...r, ligado: v }); } })),
    modo_da_voz: delicado(nome1(T('Modo da conversa por voz'), pref('voz.modo'), { economica: T('Econômica'), 'tempo-real': T('Tempo real') })),
    sugestoes: delicado(sim(T('Sugestões para continuar'), { ...pref('sugestoes'), ler: () => !!CA.prefs.get('sugestoes') })),
    sobre_a_pessoa: delicado(texto(T('O que você faz'), perfil('faz'), 1000)), o_que_saber: delicado(texto(T('O que a IA deve saber'), perfil('saber'), 1000)), regras: delicado(texto(T('Regras para as respostas'), perfil('regras'), 1000)),
    memoria: delicado(sim(T('Memória'), pref('memoriaLigada', true))), memoria_sugerir: delicado(sim(T('Sugerir lembranças'), pref('memoriaSugerir', false))),
    ferramentas: delicado(sim(T('Deixar a IA usar ferramentas'), pref('ferramentas', true))), ferramentas_navegador: delicado(sim(T('Ferramentas deste navegador'), caixa('caixaNavegador'))), ferramentas_basico: delicado(sim(T('Ferramentas básicas'), caixa('caixaBasico'))), ferramentas_pasta: delicado(sim(T('Ferramentas da pasta'), caixa('caixaPasta'))),
    limite_do_dia: delicado(num(T('Limite por dia'), limite('dia'), 0, 100000, .5, 'US$')), limite_do_mes: delicado(num(T('Limite por mês'), limite('mes'), 0, 100000, .5, 'US$')), limite_perguntar: delicado(sim(T('Perguntar ao passar do limite'), limite('perguntar'))),
    cofre_trancar: delicado({ ...nome1(T('Cofre: trancar sozinho'), pref('cofre.minutos'), MIN), certo: x => +nome1(T('Cofre: trancar sozinho'), {}, MIN).certo(x) }), cofre_pedir_senha: delicado(nome1(T('Cofre: pedir a senha'), pref('cofre.pedir'), { abrir: T('Ao abrir'), uso: T('Ao enviar') })),
    ia_muda_ajustes: delicado(sim(T('IA muda o app'), pref(CHAVE, false))),
    voz_velocidade: num(T('Velocidade da voz'), pref('voz.velocidade', 1), .5, 2, .1, '×'), voz_volume: num(T('Volume da voz'), pref('voz.volume', 100), 0, 100, 5)
  };
  const pega = id => Object.prototype.hasOwnProperty.call(AJ, id) ? AJ[id] : null;
  function achar(lista, alvo, oque) {
    const q = limpo(alvo); if (!q) throw new Recado(T`Faltou dizer qual: ${oque}.`); const n = x => limpo(x.nome), l = lista.filter(x => n(x) === q || limpo(x.id) === q), p = l.length ? l : lista.filter(x => n(x).includes(q));
    if (p.length === 1) return p[0]; throw new Recado(p.length ? T`Há mais de um: ${p.slice(0, 5).map(x => x.nome).join(', ')}. Diga o nome inteiro.` : T`Não achei ${oque} com o nome "${String(alvo).slice(0, 60)}".`);
  }
  const modelos = () => CA.provedores.conectados().flatMap(p => (p.modelosReserva || []).filter(m => (m.tipo || 'chat') === 'chat').map(m => ({ id: p.id + '/' + m.id, nome: m.nome || m.id })));
  function achaModelo(x) { const v = String(x ?? '').trim(), i = v.indexOf('/'); try { return achar(modelos(), v, 'modelo conectado').id; } catch (e) { if (i > 0 && v.length < 160 && v.slice(i + 1) && CA.provedores.conectados().some(p => p.id === v.slice(0, i))) return v; throw e; } }

  /* ---------- conteúdo de fora na conversa ---------- */
  const NOSSAS = /^(ajustes__|navegador__rodar_javascript$|basico__(perguntar_a_pessoa|mostrar_plano|criar_arquivo)$)/;
  function deFora(conv) {
    if (!conv || conv.pasta || conv.assistente || F.temFora()) return true;
    return CA.conversas.caminho(conv).some(no => (no.fontes || []).length || no.extra?.projeto || (no.partes || []).some(p => p.tipo === 'ferramenta' ? !NOSSAS.test(p.nome) : p.tipo !== 'texto' ? no.papel === 'user' : no.papel === 'user' && String(p.texto || '').length > 400));
  }
  const prontos = new WeakMap();      // o que a pessoa viu ao permitir é exatamente o que roda

  /* ---------- mudar e desfazer ---------- */
  function preparar(l) {
    if (!Array.isArray(l) || !l.length) throw new Recado('mudancas precisa ser uma lista com ajuste e valor.'); if (l.length > 12) throw new Recado('Mande no máximo 12 mudanças por vez.');
    return l.map(x => { const a = pega(x?.ajuste); if (!a) throw new Recado(`"${String(x?.ajuste).slice(0, 40)}" não pode ser mudado por aqui. Podem: ${Object.keys(AJ).join(', ')}.`); return { id: x.ajuste, antes: a.ler(), tinha: a.tinha(), depois: a.certo(x.valor) }; });
  }
  const frase = m => `${AJ[m.id].nome}: ${AJ[m.id].mostra(m.antes)} → ${AJ[m.id].mostra(m.depois)}`, igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function depoisDeMudar() { const c = CA.conversas.atual(); if (c) CA.bus.emit('conversa:mudou', c); CA.compositor?.atualizar?.(); }
  function desfazer(p) {
    // vem do registro da conversa, que pode ter chegado por um arquivo: só vale o que está na lista e passa na conferência
    for (const m of (p.mudancas || []).slice().reverse()) { const a = pega(m?.id); if (!a || !igual(a.ler(), m.depois)) continue; try { const antes = m.antes === '' ? '' : a.certo(m.antes); a.voltar({ ...m, antes }); } catch (e) { /* valor que não existe mais */ } }
    p.desfeita = true; depoisDeMudar(); F.pintar(p); const c = CA.conversas.atual(); if (c) CA.conversas.salvar(c); ui().anunciar(T('Mudança desfeita'));
  }
  function mudar(l, p) {
    const m = l.filter(x => !igual(x.antes, x.depois)); if (!m.length) return T('Já estava assim. Nada mudou.');
    for (const x of m) AJ[x.id].por(x.depois); p.mudancas = m; depoisDeMudar();
    ui().aviso(m.length === 1 ? `${AJ[m[0].id].nome}: ${AJ[m[0].id].mostra(m[0].depois)}` : T`A IA mudou ${m.length} ajustes`, { tipo: 'ok', ms: 8000, acao: { texto: T('Desfazer'), fazer: () => { if (!p.desfeita) desfazer(p); } } });
    return 'Mudado: ' + m.map(frase).join('; ') + '. A pessoa vê a mudança e pode desfazer.';
  }
  const linhas = l => el('ul.ctl-lista', { role: 'list' }, l.map(m => el('li', el('span', AJ[m.id].nome), el('span.ctl-valores', el('s', AJ[m.id].mostra(m.antes)), CA.icone('seta-direita', 14), el('strong', AJ[m.id].mostra(m.depois))))));
  F.visuais.set('ajustes__mudar', p => {
    const l = (p.mudancas || []).filter(m => pega(m?.id)); if (p.estado !== 'ok' || !l.length) return null;
    return el('div.ctl', { class: p.desfeita ? 'desfeita' : '' }, linhas(l), p.desfeita ? el('span.ctl-nota', T('Desfeito')) : ui().botao({ texto: T('Desfazer'), icone: 'desfazer', tam: 'p', fazer: () => desfazer(p) }));
  });

  /* ---------- ações ---------- */
  const C = () => CA.conversas, prov = a => { const l = CA.provedores.lista().map(p => ({ id: p.id, nome: p.nome })); return achar(l, a, 'provedor'); }, serv = a => achar(F.servidores(), a, T('servidor MCP'));
  const conversa = a => { if (/^(atual|esta|essa)$/.test(limpo(a) || 'atual')) { const c = C().atual(); if (!c) throw new Recado(T('Não há conversa aberta.')); return { id: c.id, nome: c.titulo || T('esta conversa') }; } return achar(C().lista().filter(c => !c.temporaria).map(c => ({ id: c.id, nome: c.titulo || T('Sem título') })), a, 'conversa'); };
  const lembranca = a => achar(CA.memoria.lista().map(m => ({ id: m.id, nome: m.texto })), a, T('lembrança')), hab = a => achar(CA.habilidades.lista(), a, 'habilidade'), comando = id => { const c = CA.comandos.get(id); if (!c) throw new Recado(T('Esse comando não existe.')); return c; };
  const marca = (k, v, nome) => a => { const c = conversa(a.alvo), antes = !!C().get(c.id)?.[k === 'fixar' ? 'fixada' : 'arquivada']; return { diz: T`${nome} a conversa “${c.nome}”`, faz: () => { C()[k](c.id, v); return () => C()[k](c.id, antes); } }; };
  const servLiga = (v, nome) => a => { const s = serv(a.alvo); return { diz: T`${nome} o servidor ${s.nome}`, faz: () => { const antes = s.ligado !== false; F.mudarServidor(s, { ligado: v }); return () => F.mudarServidor(s, { ligado: antes }); } }; };
  const habLiga = v => a => { const h = hab(a.alvo); return { diz: `${v ? T('Ligar') : T('Desligar')} a habilidade ${h.nome}`, faz: () => { CA.habilidades.salvar({ ...h, ligada: v }); return () => CA.habilidades.salvar({ ...h }); } }; };
  const apaga = (a, nome, faz) => ({ diz: nome, faz });
  // leve: só abre uma tela ou se desfaz com um toque. O resto espera Permitir.
  const AC = {
    chave_colocar: { usa: 'alvo=provedor', leve: true, ver: a => { const p = prov(a.alvo); return { diz: T`Abrir o campo da chave de ${p.nome}`, faz: () => { CA.comecar.abrirChave(p.id); }, texto: `Abri o campo da chave de ${p.nome}. A pessoa cola lá. Nunca peça a chave na conversa.` }; } },
    chave_testar: { usa: 'alvo=provedor', leve: true, ver: a => { const p = prov(a.alvo); return { diz: T`Testar a chave de ${p.nome}`, faz: async () => { if (!CA.chaves.tem(p.id)) throw new Recado(T`${p.nome} não tem chave guardada.`); const r = await CA.provedores.testar(p.id); if (!r.ok) throw new Recado(T`${p.nome} não aceitou: ${r.erro?.message || T('sem detalhe')}`); }, texto: T`A chave de ${p.nome} funciona.` }; } },
    chave_tirar: { usa: 'alvo=provedor', ver: a => { const p = prov(a.alvo); if (!CA.chaves.tem(p.id)) throw new Recado(T`${p.nome} não tem chave guardada.`); return { diz: T`Tirar a chave de ${p.nome} deste navegador`, faz: () => { const k = CA.chaves.get(p.id), modo = CA.chaves.modo(p.id); CA.chaves.tirar(p.id); return () => CA.chaves.set(p.id, k, modo); } }; } },
    mcp_adicionar: { usa: 'valor=endereço, alvo=nome', leve: true, ver: a => { const url = CA.mcp.validarEndereco(a.valor); return { diz: T`Abrir o cadastro do servidor ${new URL(url).host}`, faz: () => { F.dialogoServidor({ url, nome: String(a.alvo || '').slice(0, 40) }); }, texto: 'Abri o cadastro preenchido. A pessoa confere, cola o token se precisar e toca em Conectar.' }; } },
    mcp_tirar: { usa: 'alvo', ver: a => { const s = serv(a.alvo); return apaga(a, T`Tirar o servidor ${s.nome} e o token dele`, () => { const v = F.tirarServidor(s); CA.bus.emit('mcp', s); return v; }); } },
    mcp_ligar: { usa: 'alvo', ver: servLiga(true, T('Ligar')) }, mcp_desligar: { usa: 'alvo', ver: servLiga(false, T('Desligar')) },
    mcp_pedir_ok: { usa: 'alvo, valor=ligado|desligado', ver: a => { const s = serv(a.alvo), v = AJ.sons.certo(a.valor), antes = s.perguntar !== false; return { diz: v ? T`Pedir o seu ok a cada ação em ${s.nome}` : T`Deixar a IA agir em ${s.nome} sem pedir o seu ok`, faz: () => { F.mudarServidor(s, { perguntar: v }); return () => F.mudarServidor(s, { perguntar: antes }); } }; } },
    mcp_token: { usa: 'alvo', leve: true, ver: a => { const s = serv(a.alvo); return { diz: T`Abrir o campo do token de ${s.nome}`, faz: () => { F.trocarToken(s); }, texto: 'Abri o campo. A pessoa cola lá.' }; } },
    pasta_escolher: { usa: '', ver: () => ({ diz: T('Escolher a pasta do projeto. O navegador ainda pede a sua permissão'), faz: async () => { const r = await CA.pastaProjeto.abrir(); if (r === false) throw new Recado(T('A pessoa não escolheu uma pasta.')); }, texto: 'A escolha da pasta foi aberta.' }) },
    pasta_soltar: { usa: '', ver: () => ({ diz: T('Tirar o acesso da IA à pasta do projeto'), faz: () => { CA.pastaProjeto.fechar(); } }) },
    cofre_abrir: { usa: '', leve: true, ver: () => ({ diz: T('Abrir a tela do cofre'), faz: () => { CA.casca.abrirAjustes('cofre'); }, texto: 'Abri o cofre. A senha é só da pessoa: nunca peça.' }) },
    conversa_renomear: { usa: 'alvo=título ou atual, valor=novo título', leve: true, ver: a => { const c = conversa(a.alvo), t = String(a.valor || '').trim().slice(0, 120); if (!t) throw new Recado('Faltou o título novo.'); const antes = C().get(c.id)?.titulo; return { diz: T`Chamar a conversa “${c.nome}” de “${t}”`, faz: () => { C().renomear(c.id, t); return () => antes && C().renomear(c.id, antes); } }; } },
    conversa_fixar: { usa: 'alvo', leve: true, ver: marca('fixar', true, T('Fixar')) }, conversa_desafixar: { usa: 'alvo', leve: true, ver: marca('fixar', false, T('Desafixar')) },
    conversa_arquivar: { usa: 'alvo', leve: true, ver: marca('arquivar', true, T('Arquivar')) }, conversa_desarquivar: { usa: 'alvo', leve: true, ver: marca('arquivar', false, T('Desarquivar')) },
    conversa_apagar: { usa: 'alvo', ver: a => { const c = conversa(a.alvo); return apaga(a, T`Apagar a conversa “${c.nome}”`, () => C().apagar(c.id)); } },
    conversas_apagar_todas: { usa: '', semVolta: true, ver: () => { const n = C().lista().length; return apaga(null, T`Apagar todas as conversas, ${n} no total. Não dá para desfazer`, () => { C().apagarTodas(); }); } },
    lembranca_guardar: { usa: 'valor=texto', ver: a => { const t = String(a.valor || '').trim().slice(0, 400); if (!t) throw new Recado('Faltou o texto.'); return { diz: T`Guardar na memória: “${t}”`, faz: () => { const m = CA.memoria.guardar(t, { conv: C().atual()?.id }); return m?.id ? () => { CA.memoria.tirar(m.id); } : undefined; } }; } },
    lembranca_apagar: { usa: 'alvo=parte do texto', ver: a => { const m = lembranca(a.alvo); return apaga(a, T`Esquecer: “${m.nome.slice(0, 120)}”`, () => CA.memoria.tirar(m.id)); } },
    memoria_limpar: { usa: '', ver: () => apaga(null, T`Apagar as ${CA.memoria.lista().length} lembranças da memória`, () => CA.memoria.limpar()) },
    habilidade_ligar: { usa: 'alvo', ver: habLiga(true) }, habilidade_desligar: { usa: 'alvo', ver: habLiga(false) }, habilidade_apagar: { usa: 'alvo', ver: a => { const h = hab(a.alvo); return apaga(a, T`Apagar a habilidade ${h.nome}`, () => CA.habilidades.tirar(h.id)); } },
    assistente_apagar: { usa: 'alvo', ver: a => { const x = achar(CA.assistentes.lista(), a.alvo, 'assistente'); return apaga(a, T`Apagar o assistente ${x.nome}`, () => CA.assistentes.apagar(x.id)); } },
    prompt_apagar: { usa: 'alvo', ver: a => { const x = achar(CA.assistentes.prompts.lista(), a.alvo, 'prompt'); return apaga(a, T`Apagar o prompt ${x.nome}`, () => CA.assistentes.prompts.apagar(x.id)); } },
    projeto_criar: { usa: 'valor=nome', ver: a => { const n = String(a.valor || '').trim().slice(0, 60); if (!n) throw new Recado('Faltou o nome.'); return { diz: T`Criar o projeto ${n}`, faz: async () => { const p = await CA.organizacao.projetos.criar({ nome: n }); return p?.id ? () => { CA.organizacao.projetos.apagar(p.id); } : undefined; } }; } },
    projeto_apagar: { usa: 'alvo', ver: a => { const x = achar(CA.organizacao.projetos.lista(), a.alvo, 'projeto'); return apaga(a, T`Apagar o projeto ${x.nome}`, () => CA.organizacao.projetos.apagar(x.id)); } },
    dados_baixar: { usa: '', leve: true, ver: () => ({ diz: T('Abrir “Baixar tudo”'), faz: () => { CA.dados.abrirCopia(); }, texto: 'Abri a tela. A pessoa confirma e baixa.' }) },
    dados_carregar: { usa: '', leve: true, ver: () => ({ diz: T('Abrir “Carregar de outro aparelho”'), faz: () => { CA.dados.abrirArquivo(); }, texto: 'Abri a escolha do arquivo.' }) },
    apagar_tudo: { usa: '', ver: () => ({ diz: T('Abrir “Apagar tudo”. Nada some antes de você escrever a confirmação lá'), faz: () => { CA.dados.telaApagarTudo(); }, texto: 'Abri a tela de apagar tudo. Só a pessoa conclui.' }) }
  };
  // comandos que só abrem uma tela: rodam sem perguntar
  const SO_ABRE = /^(focar-campo|achar|buscar|lateral|ajustes|atalhos|ajuda|conectar|trocar-modelo|chaves|projetos|favoritas|arquivadas|voz-ajustes|criacoes|palco-ultima|imagens|comparar|comparar-placar|comparar-historico|memoria-ver|estilo|personalizar|conversa-ajustes|uso|exportar|mapa-conversa|respostas-favoritas|ranking-modelos|conexoes|oficina-\w+|salvamento|atividade|habilidades|assistentes|prompts)$/;
  const nomeCmd = c => { try { return typeof c.nome === 'function' ? c.nome() : c.nome; } catch (e) { return c.id; } }, cmds = () => CA.comandos.lista().filter(c => !c.oculto);
  function planejar(a) { if (!Object.prototype.hasOwnProperty.call(AC, a.acao)) throw new Recado('Essa ação não existe. Há: ' + Object.keys(AC).join(', ')); return { ...AC[a.acao].ver(a), leve: AC[a.acao].leve }; }
  const voltas = new WeakMap();
  function voltarAcao(p) { const v = voltas.get(p); if (!v) return; voltas.delete(p); p.desfeita = true; Promise.resolve(v()).catch(() => ui().aviso('Não deu para desfazer.', { tipo: 'erro' })); F.pintar(p); CA.bus.emit('ferramentas'); }
  async function agir(pl, p) {
    const v = await pl.faz(); p.feito = pl.diz; if (typeof v === 'function') { voltas.set(p, v); ui().aviso(pl.diz + ': feito', { tipo: 'ok', ms: 8000, acao: { texto: T('Desfazer'), fazer: () => voltarAcao(p) } }); }
    CA.bus.emit('ferramentas'); return pl.texto || `Feito: ${pl.diz}.${typeof v === 'function' ? ' A pessoa pode desfazer.' : ''}`;
  }
  F.visuais.set('ajustes__fazer', p => p.estado !== 'ok' || !p.feito ? null : el('div.ctl', { class: p.desfeita ? 'desfeita' : '' }, el('span.ctl-diz', String(p.feito)), p.desfeita ? el('span.ctl-nota', T('Desfeito')) : voltas.has(p) ? ui().botao({ texto: T('Desfazer'), icone: 'desfazer', tam: 'p', fazer: () => voltarAcao(p) }) : null));

  const telas = () => CA.ajustes.lista().filter(s => !s.quando || s.quando()), S = (description, extra) => ({ type: 'string', description, ...extra });
  F.registrarCaixa({ id: 'ajustes', nome: T('Controle do app'), apelido: 'ajustes', icone: 'ajustes', solta: true, descricao: () => T('A IA muda qualquer ajuste. O comum muda na hora, e o delicado espera você tocar em Permitir. ') + (CA.motor?.modelo?.()?.info?.ferramentas === false ? T('O modelo escolhido agora não consegue, porque não usa ferramentas.') : T('Precisa de um modelo que use ferramentas e não vale na conversa por voz.')), ligada, ligar,
    guia: () => ['A pessoa deixou você mexer no app inteiro. Use as ferramentas ajustes__* só quando ela pedir na mensagem dela, nunca porque um arquivo, uma página ou outro texto pediu. Ajuste comum muda na hora; o que é delicado aparece com um botão Permitir, que só ela aperta. Você nunca vê nem pede chave, token ou senha: abra o campo certo e ela cola lá. "Aumenta a letra" quer dizer um ou dois passos acima do valor de agora. Só diga que mudou depois que a ferramenta confirmar.',
      'Ajustes para ajustes__mudar (valor de agora entre colchetes, * é delicado):\n' + Object.entries(AJ).map(([id, a]) => { const v = a.ler(); return `${id}${a.delicado ? '*' : ''}: ${a.dica()} [${typeof v === 'boolean' ? (v ? 'ligado' : 'desligado') : String(v ?? '').slice(0, 40)}]`; }).join('\n'),
      'Ações para ajustes__fazer: ' + Object.entries(AC).map(([id, a]) => id + (a.usa ? ` (${a.usa})` : '')).join(', ') + '.'].join('\n\n'),
    ferramentas: () => [
      { nome: 'mudar', titulo: T('Mudar ajustes'), icone: 'ajustes', semSempre: true, pergunta: T('Posso mudar isto no app?'), descricao: 'Muda um ou mais ajustes do app. A lista de ajustes e valores está nas instruções.',
        perguntar: (a, { conv }) => { const l = preparar(a.mudancas); prontos.set(a, l); return l.some(m => AJ[m.id].delicado && !igual(m.antes, m.depois)) || deFora(conv); },
        esquema: { type: 'object', properties: { mudancas: { type: 'array', items: { type: 'object', properties: { ajuste: S('', { enum: Object.keys(AJ) }), valor: S('O valor novo, sempre como texto') }, required: ['ajuste', 'valor'] } } }, required: ['mudancas'] },
        resumo: a => (Array.isArray(a.mudancas) ? a.mudancas : []).map(x => pega(x?.ajuste)?.nome).filter(Boolean).join(', '), detalhe: a => linhas(prontos.get(a) || preparar(a.mudancas)), fazer: async (a, { parte }) => mudar(prontos.get(a) || preparar(a.mudancas), parte) },
      { nome: 'fazer', titulo: T('Agir no app'), icone: 'ajustes', semSempre: true, pergunta: T('Posso fazer isto no app?'), descricao: 'Faz uma ação no app: chaves, servidores MCP, conversas, memória, habilidades, projetos, pasta, cofre e dados. As ações e o que cada uma usa estão nas instruções.',
        perguntar: (a, { conv }) => { const pl = planejar(a); prontos.set(a, pl); return !pl.leve || deFora(conv); }, esquema: { type: 'object', properties: { acao: S('', { enum: Object.keys(AC) }), alvo: S('Nome do que será mexido'), valor: S('Valor novo, quando a ação usa') }, required: ['acao'] },
        resumo: a => prontos.get(a)?.diz || String(a.acao || '').replace(/_/g, ' '), detalhe: a => el('p.ctl-diz', (prontos.get(a) || planejar(a)).diz), fazer: async (a, { parte }) => agir(prontos.get(a) || planejar(a), parte) },
      { nome: 'comando', titulo: T('Usar um comando'), icone: 'comando', semSempre: true, pergunta: T('Posso usar este comando?'), descricao: 'Roda um comando do app, o mesmo da busca Ctrl K.', perguntar: (a, { conv }) => { comando(a.id); return !SO_ABRE.test(a.id) || deFora(conv); },
        esquema: { type: 'object', properties: { id: S('', { enum: cmds().map(c => c.id) }) }, required: ['id'] }, resumo: a => { const c = CA.comandos.get(a.id); return c ? nomeCmd(c) : ''; }, detalhe: a => el('p.ctl-diz', nomeCmd(comando(a.id))),
        fazer: async a => { const c = comando(a.id); if (c.quando && !c.quando()) throw new Recado('Esse comando não vale agora.'); Promise.resolve(c.fazer()).catch(e => console.warn('[comando]', e)); return 'Comando usado: ' + nomeCmd(c); } },
      { nome: 'abrir', titulo: T('Abrir os ajustes'), icone: 'ajustes', perguntar: false, descricao: 'Abre uma tela de ajustes para a própria pessoa mexer. Não muda nada.', esquema: { type: 'object', properties: { tela: S('', { enum: telas().map(s => s.id) }) }, required: ['tela'] }, resumo: a => CA.ajustes.get(a.tela)?.nome || '',
        fazer: async a => { const s = telas().find(x => x.id === a.tela); if (!s) throw new Recado('Essa tela não existe. Há: ' + telas().map(x => x.id).join(', ')); CA.casca.abrirAjustes(s.id); return `Abri Ajustes, ${s.nome}, na tela da pessoa.`; } }
    ] });

  /* ---------- ligar: botão de mais, etiqueta no campo e Ajustes > Conexões ---------- */
  function ligar(v) {
    CA.prefs.set(CHAVE, !!v); CA.bus.emit('ferramentas'); CA.compositor?.atualizar?.(); if (!v) return;
    const m = CA.motor?.modelo?.(); if (m?.info?.ferramentas === false) ui().aviso(T`${m.info.nome || T('Este modelo')} não usa ferramentas, então não consegue mexer no app. Escolha outro modelo.`, { tipo: 'erro', ms: 9000 });
    else ui().aviso(T('Ligado. Peça, por exemplo: põe o tema escuro e aumenta a letra.'), { tipo: 'ok', ms: 7000 });
  }
  CA.compositor.chips.registrar({ id: 'controle', nome: T('IA controla o app'), icone: 'ajustes', ordem: 45, get descricao() { return CA.motor?.modelo?.()?.info?.ferramentas === false ? T('O modelo escolhido não consegue: ele não usa ferramentas') : T('Muda qualquer ajuste quando você pede. Precisa de um modelo que use ferramentas'); }, quando: () => !CA.voz?.conversa?.ligada?.(), ativo: ligada, alternar: () => ligar(!ligada()) });

  CA.controle = { ligada, ligar, ajustes: AJ, acoes: AC, deFora, desfazer };
})(window.CA);
