/* Murmelyn: Ajustes, Sobre. Diz em poucas linhas para onde vão os dados, de quem são as marcas e as licenças. */
(() => {
  'use strict';
  const { el } = CA;
  function montar(caixa) {
    const u = CA.ui, linha = (nome, descricao, controle) => u.ajuste({ nome, descricao, controle });
    const abrir = async () => {
      let t = document.getElementById('licencas')?.textContent?.trim();
      if (!t && location.protocol.startsWith('http')) t = await fetch('licencas/LEIA.txt').then(r => r.ok ? r.text() : '').catch(() => '');
      if (!t) return u.aviso(T('Abra a pasta licencas do projeto para ler os textos completos.'));
      u.dialogo({ titulo: T('Licenças'), largura: 'g', corpo: el('pre.avs-licencas', { tabindex: '0', texto: t }) });
    };
    caixa.replaceChildren(u.grupo({ filhos: [
      linha(T('Para onde vai o que você escreve'), T('As conversas ficam neste navegador. O que você envia vai direto para o provedor escolhido, muitas vezes em outro país, e vale a política dele.')),
      linha(T('Dados de outras pessoas'), T('Só mande documentos, fotos, vozes e conversas de alguém se você puder. Avise a pessoa e envie só o necessário.')),
      linha(T('Decisões importantes'), T('A IA erra. Em saúde, direito e dinheiro, confira com um profissional antes de agir.')),
      linha(T('Idade'), T('Feito para maiores de 18 anos. O Google, na API do Gemini, e outros provedores exigem essa idade de quem usa a chave.')),
      linha(T('Uso por sua conta'), T('O app é grátis e vem como está, sem garantia. A cobrança do provedor é sua: crie um limite em Uso. No Codlyn, leia cada comando antes de permitir e tenha uma cópia do projeto.')),
      linha(T('Marcas citadas'), T('Este app é independente. As empresas citadas não fazem, apoiam nem aprovam este projeto, e os nomes são marcas dos seus donos.')),
      linha(T('Licenças'), T('Código MIT, de Samuel Simon de Mello. As bibliotecas e fontes têm as próprias licenças.'), u.botao({ texto: T('Ver licenças'), fazer: abrir }))
    ] }));
  }
  CA.ajustes.registrar({ id: 'sobre', nome: T('Sobre'), icone: 'info', ordem: 99, descricao: T('Privacidade, licenças e avisos.'), montar });
})();
