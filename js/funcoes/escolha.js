/* Murmelyn: escolha automática do modelo e modelo reserva (CA.escolha).
   Automático: dois modelos escolhidos pela pessoa, um para o simples e outro para o difícil. Quem decide é uma conta feita aqui, na hora,
   olhando a mensagem: não gasta pedido nem manda texto a ninguém. Reserva: quando o modelo da vez chega ao limite ou cai, a mesma
   mensagem vai para o reserva. Os dois nascem desligados, porque podem levar a conversa para outra empresa.
   CA.escolha = { ligado(), desligar(), decidir(texto, {partes, antes}) -> {nivel, porque}, paraMensagem(conv, no), reserva({conv, no, erro}), abrir() }
   Preferências: automatico {ligado, leve, forte}, reserva {ligado, modelo}. No nó: extra.escolha {nivel, porque}, extra.reserva {de}. */
'use strict';
(function (CA) {
  const U = CA.util, el = U.el, P = () => CA.provedores, ui = () => CA.ui;
  const pref = () => CA.prefs.get('automatico', null) || {}, prefR = () => CA.prefs.get('reserva', null) || {};
  const conectado = m => !!m?.modelo && (P()?.conectados?.() || []).some(p => p.id === m.provId), info = m => P().modeloInfo(m.provId, m.modelo), nome = m => info(m).nome, igual = (a, b) => !!a && !!b && a.provId === b.provId && a.modelo === b.modelo;
  const chat = i => i.tipo === 'chat', peso = i => i.preco && typeof i.preco.entrada === 'number' ? (3 * i.preco.entrada + i.preco.saida) / 4 : null;
  const ligado = () => { const a = pref(); return !!a.ligado && conectado(a.leve) && conectado(a.forte); };

  /* ---------- a conta ---------- */
  const CODIGO = /```|\b(function|const|let|var|import|def|class|select|return|public|void|npm|git|sql|regex|css|html|javascript|typescript|python|php|java|react|api|stack trace|exception|undefined|null pointer)\b|[{};]\s*\n|<\/?[a-z]+[^>]*>|=>/i;
  const PROGRAMA = /\b(c[oó]digos?|program\w*|scripts?|bugs?|erro no|fun[cç][aã]o|algoritmo|banco de dados|refator\w*|deploy|code|coding|debug\w*|funci[oó]n|programaci[oó]n)\b/i;
  const PESADO = /\b(analis\w*|an[aá]lise|compar\w*|planej\w*|plano de|estrat[eé]gi\w*|contrat\w*|cl[aá]usula|demonstr\w*|prove|provar|passo a passo|revis\w*|calcul\w*|c[aá]lculo|otimi[zs]\w*|arquitetura|projet\w*|argument\w*|critiqu\w*|avali\w*|diagn[oó]stic\w*|pesquis\w*|relat[oó]rio|disserta\w*|reda[cç][aã]o|equa[cç]\w*|integral|derivada|estat[ií]stic\w*|analy[sz]e|compare|strategy|contract|prove|step by step|review|optimi[sz]e|architecture|evaluate|report|essay|equation|analiza\w*|estrategia|contrato|paso a paso|optimiza\w*|informe|ensayo|ecuaci[oó]n)\b/gi;
  const LEVE = /^\W*(oi|ol[aá]|ok|certo|valeu|obrigad[oa]|sim|n[aã]o|bom dia|boa tarde|boa noite|hi|hello|thanks|thank you|yes|no|hola|gracias|traduz\w*|translate|traduce|corrij\w*|corrige|resum\w* em uma|que horas|what time)\b/i;
  function decidir(texto, { partes = [], antes = '' } = {}) {
    const t = String(texto || ''), porque = []; let n = 0; const anexos = partes.filter(p => p.tipo === 'arquivo'), letras = anexos.reduce((s, p) => s + (p.texto || '').length, 0);
    if (CODIGO.test(t) || PROGRAMA.test(t)) { n += 2; porque.push(T('tem código')); }
    const w = new Set((t.match(PESADO) || []).map(x => x.toLowerCase())); if (w.size) { n += w.size > 1 ? 2 : 1; porque.push(T('pede análise')); }
    if (t.length > 900) { n += 2; porque.push(T('é um pedido longo')); } else if (t.length > 350) n += 1;
    if (letras > 6000) { n += 2; porque.push(T('tem um arquivo grande')); } else if (anexos.length > 1) { n += 1; porque.push(T('tem mais de um arquivo')); }
    if ((t.match(/^\s*(\d+[.)]|[-*])\s/gm) || []).length > 3) { n += 1; porque.push(T('tem várias partes')); }
    if (LEVE.test(t) && t.length < 200 && !porque.length) n -= 2; else if (antes === 'forte' && t.length > 12 && n > 0) n += 1;
    return n >= 2 ? { nivel: 'forte', porque: porque[0] || T('é um pedido longo') } : { nivel: 'leve', porque: T('é um pedido simples') };
  }
  /* assistente e projeto com modelo próprio mandam mais que o automático */
  const temDono = conv => { try { return !!CA.assistentes?.get?.(conv.assistente)?.modelo || !!CA.organizacao?.projetos?.get?.(conv.pasta)?.modelo; } catch (e) { return false; } };
  const vale = conv => ligado() && !temDono(conv || {});
  function paraMensagem(conv, no) {
    if (!no?.id || !vale(conv)) return null; const a = pref(), cam = CA.conversas.caminho(conv, no.pai), ult = cam[cam.length - 1]; if (!ult || ult.papel !== 'user') return null;
    const antes = [...cam].reverse().find(n => n.papel === 'assistant')?.extra?.escolha?.nivel || '', d = decidir(CA.conversas.textoDe(ult), { partes: ult.partes, antes }); let m = a[d.nivel];
    const temImagem = ult.partes.some(p => p.tipo === 'imagem'); if (temImagem && !info(m).ve) { const o = a[d.nivel === 'leve' ? 'forte' : 'leve']; if (info(o).ve) { m = o; d.nivel = d.nivel === 'leve' ? 'forte' : 'leve'; d.porque = T('é quem vê imagem'); } }
    no.extra.escolha = d; return { provId: m.provId, modelo: m.modelo };
  }

  /* ---------- reserva ---------- */
  const TROCA = ['limite', 'servidor', 'rede', 'saldo', 'modelo', 'permissao'];
  function reserva({ conv, no, erro }) {
    if (!TROCA.includes(erro?.codigo) || no.extra?.reserva) return null; const r = prefR(), agora = { provId: no.provId, modelo: no.modelo }; let m = r.ligado && conectado(r.modelo) && !igual(r.modelo, agora) ? r.modelo : null;
    if (!m && no.extra?.escolha && vale(conv)) { const a = pref(); m = [a.leve, a.forte].find(x => !igual(x, agora)) || null; }
    if (!m || info(m).tipo !== 'chat') return null; no.extra.reserva = { de: nome(agora), codigo: erro.codigo };
    const que = { limite: T('chegou ao limite'), saldo: T('está sem crédito'), rede: T('não respondeu'), servidor: T('está fora do ar') }[erro.codigo] || T('não está disponível');
    return { provId: m.provId, modelo: m.modelo, aviso: T`${nome(agora)} ${que}. Quem respondeu foi ${nome(m)}, o seu modelo reserva.` };
  }

  /* ---------- tela ---------- */
  function sugerir() {
    const at = CA.motor.modelo(), l = (P().conectados().find(p => p.id === at.provId)?.modelosReserva || []).map(m => P().modeloInfo(at.provId, m.id)).filter(i => chat(i) && peso(i) != null).sort((a, b) => peso(a) - peso(b));
    const barato = CA.motor.modeloBarato(null), leve = barato?.modelo ? { provId: barato.provId, modelo: barato.modelo } : at.modelo ? { provId: at.provId, modelo: at.modelo } : null;
    let forte = at.modelo && !igual(at, leve) ? { provId: at.provId, modelo: at.modelo } : null; if (!forte) { const i = l.filter(x => !igual({ provId: at.provId, modelo: x.id }, leve)); const x = i.find(x => x.recomendado) || i[i.length - 1]; forte = x ? { provId: at.provId, modelo: x.id } : leve; } return { leve, forte };
  }
  function abrir({ foco } = {}) {
    const u = ui(); if (!P()?.conectados?.().length) return CA.comecar?.abrir?.(); const s = sugerir(), a = { ligado: false, ...s, ...pref() }, r = { ligado: false, modelo: null, ...prefR() }, campo = CA.comecar.campoModelo;
    if (!conectado(a.leve)) a.leve = s.leve; if (!conectado(a.forte)) a.forte = s.forte; if (!conectado(r.modelo)) r.modelo = null;
    const gravar = () => { CA.prefs.set('automatico', { ligado: a.ligado, leve: a.leve, forte: a.forte }); CA.bus.emit('escolha'); provar(); }, gravarR = () => { CA.prefs.set('reserva', { ligado: r.ligado && !!r.modelo, modelo: r.modelo }); };
    const leve = campo({ rotulo: T('Para o simples'), valor: a.leve, serve: chat, semVazio: true, aoMudar: v => { a.leve = v; gravar(); } }), forte = campo({ rotulo: T('Para o difícil'), valor: a.forte, serve: chat, semVazio: true, aoMudar: v => { a.forte = v; gravar(); } });
    const lA = u.interruptor({ rotulo: T('Escolher o modelo sozinho'), descricao: T('Pergunta simples vai para o barato. Código, análise e pedido longo vão para o forte. A conta é feita aqui, sem gastar nada.'), valor: a.ligado, aoMudar: v => { a.ligado = v; gravar(); par.inert = !v; par.classList.toggle('apagado', !v); } });
    const saida = el('p.esc-saida', { role: 'status' }), prova = u.campo({ rotulo: T('Experimente'), lugar: T('Escreva um pedido e veja para quem iria'), max: 4000 });
    const provar = () => { const t = prova.valor.trim(); if (!t) { saida.textContent = ''; return; } const d = decidir(t), m = a[d.nivel]; saida.textContent = m ? T`Iria para ${nome(m)}, porque ${d.porque}.` : ''; }; prova.entrada.addEventListener('input', provar);
    const par = el('div.esc-par', { class: a.ligado ? '' : 'apagado' }, leve, forte, el('div.esc-prova', prova, saida)); par.inert = !a.ligado;
    const cR = campo({ rotulo: T('Modelo reserva'), valor: r.modelo, vazio: T('Escolha um modelo'), serve: chat, semVazio: true, aoMudar: v => { r.modelo = v; r.ligado = true; lR.valor = true; caixaR.inert = false; caixaR.classList.remove('apagado'); gravarR(); } });
    const lR = u.interruptor({ rotulo: T('Ter um modelo reserva'), descricao: T('Quando o modelo da vez chega ao limite, cai ou fica sem crédito, a mesma mensagem vai para o reserva.'), valor: r.ligado, aoMudar: v => { r.ligado = v; caixaR.inert = !v; caixaR.classList.toggle('apagado', !v); if (v && !r.modelo) { cR.entrada.click(); return; } gravarR(); } });
    const caixaR = el('div.esc-par', { class: r.ligado ? '' : 'apagado' }, cR, el('p.campo-dica', { texto: T('Se for de outra empresa, a conversa é enviada para ela também.') })); caixaR.inert = !r.ligado;
    const d = u.dialogo({ titulo: T('Automático e reserva'), largura: 'm', classe: 'esc', corpo: [el('section.esc-bloco', lA, par), el('section.esc-bloco', lR, caixaR)], acoes: [{ texto: T('Pronto'), tipo: 'principal' }] }); if (foco === 'reserva') lR.scrollIntoView?.({ block: 'nearest' }); return d;
  }

  /* ---------- na resposta: qual foi e por quê ---------- */
  function rodape({ el: art, no }) {
    if (no.papel !== 'assistant') return; const x = no.extra?.escolha, velho = art.querySelector('.esc-nota'); if (!x || no.estado !== 'ok' || no.extra.reserva) { velho?.remove(); return; } if (velho) return;
    const a = pref(), outro = a[x.nivel === 'leve' ? 'forte' : 'leve'], alvo = art.querySelector('.msg-extra') || art, n = el('p.esc-nota', el('span', { texto: T`Automático: ${nome({ provId: no.provId, modelo: no.modelo })}, ${x.porque}.` }));
    if (conectado(outro) && !igual(outro, { provId: no.provId, modelo: no.modelo })) n.append(el('button.link', { type: 'button', texto: T`Refazer com ${nome(outro)}`, onclick: () => { CA.motor.refazer(no.id, { provId: outro.provId, modelo: outro.modelo }); } })); alvo.append(n);
  }

  CA.escolha = { ligado, vale, decidir, paraMensagem, reserva, abrir, desligar() { const a = pref(); if (a.ligado) { CA.prefs.set('automatico', { ...a, ligado: false }); CA.bus.emit('escolha'); } }, ligar() { const s = sugerir(); CA.prefs.set('automatico', { ...s, ...pref(), ligado: true }); CA.bus.emit('escolha'); return ligado(); } };
  CA.comandos.registrar({ id: 'automatico', nome: T('Modelo automático e reserva'), icone: 'varinha', grupo: T('Modelos'), ordem: 32, termos: 'economizar barato escolher sozinho limite cair fallback reserva', fazer: () => abrir() });
  CA.bus.on('mensagem:desenhou', rodape);
  CA.aoIniciar(function escolha() {
    CA.mensagens?.erros?.registrar?.({ id: 'reserva', nome: T('Deixar um reserva'), icone: 'varinha', ordem: 90, codigos: ['limite', 'servidor', 'saldo'], quando: () => !prefR().ligado && (P()?.conectados?.() || []).length > 0, fazer: () => abrir({ foco: 'reserva' }) });
  });
})(window.CA);
