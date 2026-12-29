/* Murmelyn: treinar falando. A partir de uma resposta, a voz abre no estilo de prova e faz uma pergunta por vez. */
'use strict';
(function (CA) {
  const C = () => CA.conversas;
  async function treinar(no) {
    const texto = C().textoDe(no).trim(); if (!texto || !CA.voz?.conversa) return;
    CA.voz.estilos.definir('prova');
    const ligada = await CA.voz.conversa.iniciar({});          // chamado dentro do toque: o navegador libera o som
    if (ligada) CA.voz.conversa.digitar(T('Me faça perguntas, uma de cada vez, sobre a resposta que você acabou de me dar.'));
  }
  CA.acoesMensagem.registrar({ id: 'treinar-voz', nome: T('Me testar falando'), icone: 'formatura', papel: 'assistant', ordem: 73, quando: (no, c) => no.estado !== 'gerando' && no.id === c?.folha && C().textoDe(no).trim().length > 200, fazer: no => treinar(no) });
})(window.CA);
