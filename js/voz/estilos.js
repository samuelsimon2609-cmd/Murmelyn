/* Murmelyn: o jeito da conversa e os pedidos que se faz falando.
     CA.voz.estilos.lista() -> [{id, nome, descricao}]        atual()  definir(id)  instrucao()
     CA.voz.pedidos.ler(frase) -> {tipo, ...} | null          fazer(pedido) -> frase curta de confirmação
   Preferências: voz.estilo, voz.tamanho ('curta' | 'normal' | 'detalhada')
   Um pedido só vale quando é a frase inteira: "fala mais devagar" muda a voz, "o trem fala mais devagar?" é uma pergunta. */
'use strict';
(function (CA) {
  const V = CA.voz = CA.voz || {};
  Object.assign(CA.prefs.padroes, { 'voz.estilo': 'natural', 'voz.tamanho': 'normal' });
  const pref = k => CA.prefs.get('voz.' + k), por = (k, v) => CA.prefs.set('voz.' + k, v);

  const ESTILOS = [
    { id: 'natural', nome: T('Conversa'), descricao: T('Do jeito de sempre'), pedido: '' },
    { id: 'direto', nome: T('Direto ao ponto'), descricao: T('Só a resposta'), pedido: 'Responda só o que foi perguntado, sem introdução, sem resumo no fim e sem perguntar se ajudou.' },
    { id: 'professor', nome: T('Professor'), descricao: T('Explica por partes e confere se entendeu'), pedido: 'Aja como um professor paciente. Explique uma ideia por vez, com um exemplo do dia a dia, e termine com uma pergunta curta para conferir se a pessoa entendeu antes de seguir. Se ela errar, mostre onde, sem dar a resposta de cara.' },
    { id: 'prova', nome: T('Me faça perguntas'), descricao: T('Treino para prova, uma pergunta por vez'), pedido: 'Você está treinando a pessoa para uma prova. Se ainda não souber a matéria, pergunte qual é. Depois faça uma pergunta por vez, espere a resposta, diga se está certa e por quê, em uma frase, e faça a próxima, subindo a dificuldade aos poucos. A cada cinco, diga o placar.' },
    { id: 'entrevista', nome: T('Simular entrevista'), descricao: T('Emprego ou cliente, com retorno no fim'), pedido: 'Faça o papel de quem entrevista (vaga de emprego ou um cliente em potencial). Se não souber para quê, pergunte. Uma pergunta por vez, com perguntas de acompanhamento como uma pessoa faria. Quando a pessoa pedir para parar, diga dois pontos fortes e dois a melhorar.' },
    { id: 'idiomas', nome: T('Praticar idioma'), descricao: T('Conversa em outra língua, com correção leve'), pedido: 'Ajude a pessoa a praticar um idioma. Se não souber qual, pergunte. Converse nesse idioma em frases curtas, no nível dela. Quando ela errar algo importante, repita a frase do jeito certo em uma linha e continue a conversa. Explique em português só se ela pedir.' },
    { id: 'ideias', nome: T('Trocar ideias'), descricao: T('Puxa o assunto e aponta furos'), pedido: 'Pense junto com a pessoa. Dê uma sugestão concreta por vez, aponte o risco mais sério que você vê, sem enrolar, e devolva uma pergunta que faça a ideia andar.' }
  ];
  const TAMANHOS = { curta: 'A pessoa pediu respostas curtas: no máximo duas frases.', normal: '', detalhada: 'A pessoa pediu respostas mais completas: pode explicar em até oito frases, sempre em linguagem falada.' };
  const atual = () => ESTILOS.find(e => e.id === pref('estilo')) || ESTILOS[0];
  V.estilos = {
    lista: () => ESTILOS, atual, definir: id => { por('estilo', ESTILOS.some(e => e.id === id) ? id : 'natural'); },
    instrucao: () => [atual().pedido, TAMANHOS[pref('tamanho')] || ''].filter(Boolean).join(' ')
  };

  /* ---------- pedidos falados ---------- */
  const limpa = t => CA.util.semAcento(String(t || '')).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(?:ei |olha |entao |agora |ok |ta bom |por favor )+/, '').replace(/(?: por favor| um pouco| pra mim| para mim| ai| agora)+$/, '');
  const FALA = '(?:(?:pode )?(?:fala|fale|falar|le|leia|ler) )?', MAIS = '(?:um pouco |um pouquinho |bem )?mais ';
  const PEDIDOS = [
    ['lento', new RegExp(`^${FALA}${MAIS}(?:devagar|lento|devagarinho)$`)],
    ['rapido', new RegExp(`^${FALA}${MAIS}(?:rapido|depressa)$`)],
    ['ritmo-normal', /^(?:(?:pode )?(?:fala|fale|falar) (?:na )?|volta (?:a|para a) )?velocidade normal$/],
    ['alto', new RegExp(`^${FALA}${MAIS}alto$|^aumenta (?:o )?(?:volume|som)$`)],
    ['baixo', new RegExp(`^${FALA}${MAIS}baixo$|^(?:abaixa|diminui) (?:o )?(?:volume|som)$`)],
    ['repetir', /^(?:repete|repita|repetir|pode repetir|fala de novo|diz de novo|nao (?:ouvi|escutei)(?: direito)?|como (?:e|foi) que (?:e|foi))(?: (?:isso|o que (?:voce )?(?:disse|falou)|a resposta|de novo))?$/],
    ['curta', /^(?:(?:seja|sejas) mais breve|(?:respostas?|responde|responda) (?:mais )?curtas?|(?:responde|responda|fala|fale) menos|(?:seja )?mais (?:curto|resumido))$/],
    ['detalhada', /^(?:(?:respostas?|responde|responda) (?:mais )?(?:detalhadas?|completas?|longas?)|(?:fala|fale|explica|explique) com mais detalhes? (?:daqui (?:para|pra) frente|sempre))$/],
    ['tamanho-normal', /^(?:respostas?|responde|responda) (?:no tamanho )?(?:normal|normais)$/],
    ['mudo', /^(?:desliga|desligar|fecha|muta) (?:o )?microfone$|^(?:fica|modo) mudo$/]
  ];
  const DE_ESTILO = { professor: /professor/, prova: /(?:me faca perguntas|modo (?:prova|teste)|me testa)/, entrevista: /entrevista/, idiomas: /(?:praticar idioma|modo idioma)/, ideias: /(?:trocar ideias|modo ideias)/, direto: /(?:direto(?: ao ponto)?)/, natural: /(?:normal|conversa)/ };
  function ler(frase) {
    if (!/^pt/i.test(pref('idioma') || 'pt-BR')) return null;
    const t = limpa(frase); if (!t || t.split(' ').length > 8) return null;
    const p = PEDIDOS.find(([, re]) => re.test(t)); if (p) return { tipo: p[0] };
    const m = /^(?:(?:ativa|ativar|liga|muda (?:para|pra)|volta (?:para|pra)) (?:o )?)?modo (.+)$/.exec(t);
    if (m) { const e = Object.entries(DE_ESTILO).find(([, re]) => new RegExp('^(?:' + re.source + ')$').test(m[1]) || new RegExp('^(?:' + re.source + ')$').test('modo ' + m[1])); if (e) return { tipo: 'estilo', id: e[0] }; }
    return null;
  }
  const passo = (k, padrao, d, min, max) => { const v = CA.util.limitar(Math.round(((Number(pref(k)) || padrao) + d) * 100) / 100, min, max); por(k, v); return v; };
  /* faz o pedido e devolve o que dizer de volta. "repetir" e "mudo" são resolvidos por quem chama. */
  function fazer(p) {
    switch (p.tipo) {
      case 'lento': passo('velocidade', 1, -.15, .5, 2); return T('Certo, mais devagar.');
      case 'rapido': passo('velocidade', 1, .15, .5, 2); return T('Certo, mais rápido.');
      case 'ritmo-normal': por('velocidade', 1); return T('Voltei para a velocidade normal.');
      case 'alto': { const v = Number(pref('volume') ?? 100); if (v >= 100) return T('Já estou no volume máximo. Aumente no aparelho.'); por('volume', Math.min(100, v + 20)); return T('Aumentei o volume.'); }
      case 'baixo': por('volume', Math.max(20, Number(pref('volume') ?? 100) - 20)); return T('Abaixei o volume.');
      case 'curta': por('tamanho', 'curta'); return T('Certo, vou ser mais breve.');
      case 'detalhada': por('tamanho', 'detalhada'); return T('Certo, vou explicar com mais detalhes.');
      case 'tamanho-normal': por('tamanho', 'normal'); return T('Certo, respostas no tamanho normal.');
      case 'estilo': { V.estilos.definir(p.id); return T`Modo ${V.estilos.atual().nome} ligado.`; }
      default: return '';
    }
  }
  V.pedidos = { ler, fazer };
})(window.CA);
