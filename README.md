<p align="center">
<picture>
<source media="(prefers-color-scheme: dark)" srcset="docs/imagens/capa-escura.png">
<img src="docs/imagens/capa.png" alt="Murmelyn: quatro IAs diferentes entrando em um único arquivo HTML" width="100%">
</picture>
</p>

<h1 align="center">Todas as suas IAs em um único arquivo HTML</h1>

<p align="center">
Grátis, de código aberto, sem cadastro e sem servidor.<br>
Abra o arquivo, cole a sua chave de API e converse com DeepSeek, Google Gemini, OpenAI, Claude, Groq e muitas outras.
</p>

<p align="center"><strong>Português</strong> | <a href="README.en.md">English</a></p>

<p align="center">
<a href="arquivo-unico/murmelyn.html"><img src="https://img.shields.io/badge/Baixar-murmelyn.html-2f6b4f?style=for-the-badge" alt="Baixar o arquivo murmelyn.html"></a>
<a href="#comece-em-1-minuto"><img src="https://img.shields.io/badge/Come%C3%A7ar-em_1_minuto-171716?style=for-the-badge" alt="Começar em 1 minuto"></a>
</p>

<p align="center">
<a href="CHANGELOG.md"><img src="https://img.shields.io/badge/vers%C3%A3o-5.1.0-1f6a68" alt="Versão 5.1.0"></a>
<a href="#idiomas"><img src="https://img.shields.io/badge/idiomas-14-2f6b4f" alt="14 idiomas"></a>
<a href="#provedores-compatíveis"><img src="https://img.shields.io/badge/provedores-20-8a5a1f" alt="20 provedores"></a>
<a href="https://github.com/samuelsimon2609-cmd/murmelyn/actions/workflows/testes.yml"><img src="https://github.com/samuelsimon2609-cmd/murmelyn/actions/workflows/testes.yml/badge.svg" alt="Situação dos testes"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/licen%C3%A7a-MIT-55652a" alt="Licença MIT"></a>
</p>

---

<details>
<summary><strong>Sumário</strong></summary>

- [O que é](#o-que-é)
- [Um passeio em imagens](#um-passeio-em-imagens)
- [Comece em 1 minuto](#comece-em-1-minuto)
- [Como conseguir a chave de API](#como-conseguir-a-chave-de-api)
- [Funções](#funções)
  - [Codlyn: a IA que programa com você](#codlyn-a-ia-que-programa-com-você)
  - [Estúdios](#estúdios)
  - [Movielyn: vídeos que você edita](#movielyn-vídeos-que-você-edita)
  - [Songlyn: músicas em trilhas](#songlyn-músicas-em-trilhas)
  - [Podlyn: seus textos viram conversa](#podlyn-seus-textos-viram-conversa)
  - [Worldlyn, Screenlyn e Flowlyn](#worldlyn-screenlyn-e-flowlyn)
  - [Saiu no meio? Fica em pausa](#saiu-no-meio-fica-em-pausa)
  - [Para todo mundo](#para-todo-mundo)
  - [Trabalho: da proposta ao recibo](#trabalho-da-proposta-ao-recibo)
  - [Gráficos, slides e documentos](#gráficos-slides-e-documentos)
  - [Planilhas, quadros e animações](#planilhas-quadros-e-animações)
  - [Agenda, gravação e desenho](#agenda-gravação-e-desenho)
  - [Idiomas](#idiomas)
  - [Comunidade de projetos](#comunidade-de-projetos)
  - [Escolher o modelo](#escolher-o-modelo)
  - [Comparação lado a lado](#comparação-lado-a-lado)
  - [Contador de custos](#contador-de-custos)
  - [Páginas prontas com prévia](#páginas-prontas-com-prévia)
  - [Páginas que usam a IA](#páginas-que-usam-a-ia)
  - [Equipe de agentes](#equipe-de-agentes)
  - [Voz](#voz)
  - [Buildlyn: peças 3D para imprimir](#buildlyn-peças-3d-para-imprimir)
  - [Marcar para mudar](#marcar-para-mudar)
  - [Modelos 3D e arquivos ao lado](#modelos-3d-e-arquivos-ao-lado)
  - [Conexões MCP e ferramentas](#conexões-mcp-e-ferramentas)
  - [A IA muda o app para você](#a-ia-muda-o-app-para-você)
  - [Assistentes, prompts e habilidades](#assistentes-prompts-e-habilidades)
  - [Memória e projetos](#memória-e-projetos)
  - [Python no navegador](#python-no-navegador)
  - [Para quem programa no dia a dia](#para-quem-programa-no-dia-a-dia)
- [Tutoriais](#tutoriais)
- [Provedores compatíveis](#provedores-compatíveis)
- [Privacidade e segurança](#privacidade-e-segurança)
- [Como funciona por dentro](#como-funciona-por-dentro)
- [Publique o seu](#publique-o-seu)
- [Desenvolvimento](#desenvolvimento)
- [Atalhos de teclado](#atalhos-de-teclado)
- [Perguntas frequentes](#perguntas-frequentes)
- [Em que pé está](#em-que-pé-está)
- [Próximos passos](#próximos-passos)
- [Contribua](#contribua)
- [Licença](#licença)

</details>

## O que é

O Murmelyn é um aplicativo completo de conversa com inteligência artificial que cabe em **um arquivo HTML de cerca de 8 MB**. Não tem instalação, conta nem mensalidade do app. Você usa a sua própria chave de API e paga só o que o provedor cobrar, ou nada, se ele tiver um plano grátis.

| | Murmelyn |
|---|---|
| **Instalar** | não precisa. É só abrir o arquivo |
| **Criar conta no app** | não existe |
| **Servidor do projeto** | não existe. O navegador fala direto com o provedor |
| **Preço do app** | grátis e de código aberto |
| **Quem cobra pelo uso** | o provedor da IA, pelo preço dele |
| **Trocar de IA** | um toque, até no meio da conversa |
| **Testar sem chave** | sim, com o modo demonstração |

**Em números**

| 20 | 14 | 6 | 17 | 12 | 36 | 1 |
|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| provedores de IA | idiomas | estúdios | tarefas prontas | assistentes | prompts | arquivo só |

**Para quem é**

- Quem quer **resolver coisas do dia a dia**, sem saber escrever pedidos para uma IA.
- Quem quer **criar vídeos, músicas e telas** e continuar editando depois da IA.
- Quem **atende clientes** e faz proposta, cobrança e recibo.
- Quem quer usar **várias IAs** sem pagar várias assinaturas.
- Quem quer **saber quanto gasta** em cada resposta.
- Quem precisa **comparar modelos** antes de escolher um.
- Quem programa e quer um projeto em **HTML, CSS e JavaScript puros** para estudar ou modificar.

## Um passeio em imagens

As imagens dos estúdios são telas de verdade. Os outros desenhos são ilustrações das funções. Toque em um deles para ir direto à explicação.

| | |
|:---:|:---:|
| <a href="#movielyn-vídeos-que-você-edita"><img src="docs/imagens/movielyn.png" alt="Editor de vídeo do Movielyn" width="100%"></a><br><strong>Monte vídeos</strong><br>a IA cria, você edita | <a href="#estúdios"><img src="docs/imagens/estudios.png" alt="Tela dos seis estúdios" width="100%"></a><br><strong>Abra um estúdio</strong><br>vídeo, música, podcast, mundos 3D, telas e fluxos |
| <a href="#comparação-lado-a-lado"><img src="docs/imagens/arte-comparar.png" alt="Ilustração: uma pergunta indo para quatro modelos" width="100%"></a><br><strong>Compare modelos</strong><br>a mesma pergunta para até 4 IAs | <a href="#páginas-prontas-com-prévia"><img src="docs/imagens/arte-previa.png" alt="Ilustração: um pedido virando uma página pronta" width="100%"></a><br><strong>Crie páginas</strong><br>com prévia ao lado e download |
| <a href="#escolher-o-modelo"><img src="docs/imagens/arte-modelos.png" alt="Ilustração: tabela de modelos" width="100%"></a><br><strong>Escolha o modelo</strong><br>todos em uma tabela, com preço | <a href="#contador-de-custos"><img src="docs/imagens/arte-custos.png" alt="Ilustração: gráfico de gastos" width="100%"></a><br><strong>Saiba quanto gasta</strong><br>por resposta, por dia e por modelo |
| <a href="#trabalho-da-proposta-ao-recibo"><img src="docs/imagens/arte-trabalho.png" alt="Ilustração: proposta, contrato, cobrança e recibo em sequência" width="100%"></a><br><strong>Atenda clientes</strong><br>proposta, contrato, cobrança e recibo | <a href="#equipe-de-agentes"><img src="docs/imagens/arte-equipe.png" alt="Ilustração: um coordenador e três especialistas" width="100%"></a><br><strong>Monte uma equipe</strong><br>vários agentes no mesmo trabalho |
| <a href="#voz"><img src="docs/imagens/arte-voz.png" alt="Ilustração: ondas de som na gota do Murmelyn" width="100%"></a><br><strong>Converse por voz</strong><br>ditado, leitura e tempo real | <a href="#modelos-3d-e-arquivos-ao-lado"><img src="docs/imagens/arte-tres.png" alt="Ilustração: um vaso em 3D" width="100%"></a><br><strong>Abra arquivos ao lado</strong><br>modelos 3D, PDF, imagem e código |

## Comece em 1 minuto

<img src="docs/imagens/arte-comecar.png" alt="Ilustração: baixar o arquivo, abrir com dois cliques e colar a chave" width="100%">

1. **Baixe** o [murmelyn.html](arquivo-unico/murmelyn.html). Na página que abre, toque no ícone de baixar, no canto direito.
2. **Abra** com dois cliques, no Chrome ou no Edge.
3. **Toque** em **Conectar uma IA** e cole a sua chave. O app reconhece o provedor e testa a chave na hora.

Pronto. Escreva a primeira mensagem.

> [!TIP]
> Ainda não tem chave? Escolha o **modo demonstração**. As respostas são de exemplo, mas você passeia pelo app inteiro sem chave e sem internet.

## Como conseguir a chave de API

Uma chave de API é uma senha longa que deixa o app falar com a IA em seu nome. Você cria no site do provedor, copia e cola aqui.

### Google Gemini: tem plano grátis, para trabalho e projetos

1. Abra [aistudio.google.com/api-keys](https://aistudio.google.com/api-keys) e entre com a sua conta Google.
2. Aceite os termos. Na primeira vez, o Google já cria uma chave. Se não aparecer, toque em **Create API key**.
3. Copie a chave.
4. No Murmelyn, toque em **Conectar uma IA** e cole.

> [!NOTE]
> [O Google diz](https://ai.google.dev/gemini-api/terms) que esta API é para uso profissional, por maiores de 18 anos, e não para uso de consumidor. Na Europa, no Reino Unido e na Suíça, use o plano pago. O app pede a sua confirmação antes da primeira chave. O plano grátis tem limites e vale só para alguns modelos. Nele, [o Google usa o que você envia para melhorar os produtos dele](https://ai.google.dev/gemini-api/docs/pricing). Não mande nada sigiloso.

### DeepSeek: paga pelo uso, custa centavos

1. Crie a sua conta em [platform.deepseek.com](https://platform.deepseek.com).
2. Coloque um valor pequeno de crédito. Sem crédito, a chave não responde.
3. Abra [API keys](https://platform.deepseek.com/api_keys), crie uma chave e copie na hora.
4. No Murmelyn, toque em **Conectar uma IA** e cole.

Os [preços oficiais](https://api-docs.deepseek.com/quick_start/pricing) mudam por horário: fora do pico custa a metade.

### Outros provedores

O passo é sempre o mesmo: entrar no site, criar uma chave, colar. O app mostra o link certo de cada um. O [OpenRouter](https://openrouter.ai/keys) é prático para testar, porque uma chave só dá acesso a modelos de várias empresas, alguns deles grátis.

### Três cuidados com a sua chave

- Crie **uma chave só para o Murmelyn**. Se algo der errado, basta apagar essa.
- Defina um **limite de gasto** no site do provedor, além do limite do app.
- **Nunca publique a chave** em print, vídeo, código ou issue.

## Funções

### Codlyn: a IA que programa com você

O Codlyn trabalha na pasta do seu projeto: lê os arquivos, planeja, edita, roda comandos e confere o resultado. Troque entre **Conversa**, **Codlyn** e **Buildlyn** no seletor acima do campo, na tela inicial, ou com `Alt C`.

- **Você decide quanto ele pode:** perguntar antes, editar direto, só planejar ou não perguntar.
- **Ao vivo:** um painel com o passo de agora, as tarefas, cada agente trabalhando e a linha do tempo.
- **Agentes que você edita:** Explorador, Revisor, Testador, Construtor e os seus. Você escolhe as instruções, o modelo e o que cada um pode fazer. Trabalham até quatro ao mesmo tempo, e dá para mandar recado ou parar um só.
- **Mudanças:** veja linha por linha o que mudou e desfaça um arquivo ou tudo.
- **Volta atrás:** devolve os arquivos ao ponto de uma mensagem.
- **Instruções do projeto:** lê `CODLYN.md`, `AGENTS.md` ou `CLAUDE.md`. Use `/` para comandos e `@` para arquivos e agentes.
- **Terminal:** rode `codlyn-ponte.mjs` no computador, com Node, e cole o código que ele mostra.

> [!WARNING]
> Os comandos rodam no seu computador, com as suas permissões. Leia cada um antes de permitir e tenha uma cópia do projeto.

Editar direto na pasta funciona no Chrome e no Edge do computador, ou em outros navegadores com a ponte ligada.

#### Trabalhos longos

| Comando | O que faz |
| --- | --- |
| `/objetivo todos os testes passam` | continua até haver prova. Para em 25 voltas, ou em 3 seguidas sem usar ferramenta |
| `/repetir 10m rode os testes` | manda o mesmo pedido de tempos em tempos, com o app aberto |
| `/ganchos` | roda um comando depois de cada edição e outro antes de terminar |
| `/revisar`, `/seguranca`, `/checar` | mostram uma lista de problemas, com Consertar em cada um |
| `# use sempre dois espaços` | guarda a regra no CODLYN.md, sem chamar a IA |

#### Shopp

O Shopp é o mascote que mora em cima do campo de escrever. Ele reage ao que o Codlyn está fazendo e brinca com você: cutuque, faça carinho, puxe o cabelo, arraste e solte. Segure, ou use o botão direito, para jogar bola, dar um bug para ele comer ou trocar a roupa. Tudo roda no aparelho, sem chamar a IA. Para esconder: Ajustes, Shopp.

### Estúdios

<img src="docs/imagens/estudios.png" alt="Tela Estúdios, com Movielyn, Songlyn, Podlyn, Worldlyn, Screenlyn e Flowlyn" width="100%">

Seis lugares para criar mais do que texto. Abra em **Mais > Estúdios**. Cada um tem exemplos prontos, que abrem sem chave, e guarda o que você faz neste navegador.

| Estúdio | Você pede | Você recebe | Dá para baixar em |
|---|---|---|---|
| [**Movielyn**](#movielyn-vídeos-que-você-edita) | uma ideia de vídeo | cenas animadas em um editor completo | MP4, PNG, SRT e WAV |
| [**Songlyn**](#songlyn-músicas-em-trilhas) | um clima ou estilo | uma música em trilhas, com cada nota editável | WAV e MIDI |
| [**Podlyn**](#podlyn-seus-textos-viram-conversa) | um tema ou arquivos | uma conversa entre dois apresentadores | WAV e texto |
| [**Worldlyn**](#worldlyn-screenlyn-e-flowlyn) | um lugar | um mundo 3D para andar, voar e levar ao seu jogo | GLB, ZIP, HTML, vídeo e foto |
| [**Screenlyn**](#worldlyn-screenlyn-e-flowlyn) | um app | telas ligadas entre si, prontas para testar | HTML |
| [**Flowlyn**](#worldlyn-screenlyn-e-flowlyn) | uma tarefa que você repete | um mini app com campos e passos | |

**Cada estúdio com a sua IA.** Antes de criar, escolha o modelo, o raciocínio, a criatividade e a busca na web. O estúdio lembra da escolha, e um botão leva os mesmos ajustes para todos. Dentro do editor, eles ficam na barra de pedir mudanças.

<img src="docs/imagens/estudio-ia.png" alt="Ajustes da IA do Songlyn: modelo, raciocínio, criatividade e busca na web" width="100%">

**O fundo da tela inicial muda com o modo.** A folha da Conversa se dobra e vira o sinal de comando no Codlyn e um bloco com medidas no Buildlyn.

| Codlyn | Buildlyn |
|---|---|
| <img src="docs/imagens/inicio-codlyn.png" alt="Tela inicial no Codlyn, com o sinal de comando ao fundo" width="100%"> | <img src="docs/imagens/inicio-buildlyn.png" alt="Tela inicial no Buildlyn, com um bloco e suas medidas ao fundo" width="100%"> |


### Movielyn: vídeos que você edita

<img src="docs/imagens/movielyn.png" alt="Editor do Movielyn com a abelha circulada, a linha do tempo e o painel de cores" width="100%">

Descreva o vídeo, e a IA monta as cenas. Depois tudo é seu para mexer.

- **Circule para pedir:** selecione ou circule elementos no quadro e escreva a mudança. Só eles mudam.
- **Edite com a mão:** arraste, gire, mude o tamanho, corte e divida cenas, desenhe e marque o caminho de cada elemento.
- **Som:** músicas feitas na medida do vídeo, 22 efeitos, narração, gravação pelo microfone e arquivos seus.
- **Legendas:** nove estilos, com a palavra falada em destaque, e arquivo SRT.
- **Fotos e vídeos seus** entram como elementos, com corte, encaixe e volume.
- **Formatos:** deitado, vertical, quadrado e retrato, até 4K e 60 quadros por segundo.

> [!NOTE]
> O Movielyn faz **animação** com textos, desenhos, gráficos e a sua mídia. Ele não gera filmagem realista. A voz do navegador só toca na prévia: para entrar no arquivo, grave a sua ou ligue outra voz em **Ajustes, Voz**. Onde o navegador não grava em AAC, o som do MP4 sai em Opus, que alguns tocadores antigos não abrem.

### Songlyn: músicas em trilhas

<img src="docs/imagens/songlyn.png" alt="Songlyn com violão, flauta, linha de baixo e ritmo em trilhas e as notas na grade" width="100%">

- **Peça uma música** pelo clima, ou comece de um exemplo.
- **Mude nota por nota** na grade, com volume, mudo e solo em cada trilha.
- **Peça ajustes:** "mais alegre", "tire a bateria da introdução".
- **Leve com você** em WAV ou em MIDI, para abrir em outro programa de música.

O som é feito no aparelho. O Songlyn não canta.

### Podlyn: seus textos viram conversa

<img src="docs/imagens/podlyn.png" alt="Podlyn com dois apresentadores e o roteiro ao lado" width="100%">

- **Um tema ou arquivos seus** viram um episódio com dois apresentadores.
- **Quatro jeitos:** conversa, aula leve, debate ou entrevista, de 3 a 10 minutos.
- **Entre na conversa:** pare, pergunte, e eles respondem antes de seguir.
- **Roteiro editável,** fala por fala.

Para baixar o áudio, é preciso uma voz que grave. A voz realista grátis serve.

### Worldlyn, Screenlyn e Flowlyn

**Leve o mapa para o seu jogo.** Todo mapa do Worldlyn sai do app de dois jeitos:

- **Baixar:** o mapa em GLB, para Godot, Unity, Unreal e Blender. Um pacote ZIP, com colisões, segredos, ponto de início e código para jogos web. Ou uma página HTML em que já dá para andar.
- **Pôr no jogo:** escolha a pasta do seu jogo, e o app grava o mapa no lugar certo e abre o Codlyn com o pedido escrito. A IA lê o seu código e encaixa o mapa, com o seu ok. Também dá para começar um jogo novo no mapa.

| | |
|:---:|:---:|
| <img src="docs/imagens/worldlyn.png" alt="Worldlyn com uma casa numa ilha ao entardecer" width="100%"><br><strong>Worldlyn</strong><br>descreva um lugar, ande, voe, mude a hora do dia e ache os segredos | <img src="docs/imagens/screenlyn.png" alt="Screenlyn com três telas de uma padaria com entrega" width="100%"><br><strong>Screenlyn</strong><br>as telas de um app num quadro, com estilo editável e teste de toque |
| <img src="docs/imagens/flowlyn.png" alt="Flowlyn com campos e pedidos à IA ligados em sequência" width="100%"><br><strong>Flowlyn</strong><br>uma tarefa repetida vira um mini app, com passos que você liga e edita | |

### Saiu no meio? Fica em pausa

| Como você abriu | O que acontece se fechar |
|---|---|
| Publicado em `https` | a resposta continua chegando por cerca de 5 minutos, com qualquer IA, enquanto o navegador estiver aberto |
| Arquivo no aparelho, com OpenAI | a OpenAI termina, e o app busca quando você abrir |
| Arquivo no aparelho, com outra IA | o app guarda o que chegou e fica em pausa |

Trabalhos do Codlyn e do Buildlyn param no passo em que estavam. Ao voltar, toque em **Continuar de onde parou** ou escreva "continue". Enquanto você não pedir, nada é gasto. Os ajustes ficam em **Ajustes, Conversa**.

### Para todo mundo

A tela **Dia a dia** traz 17 tarefas prontas. A pessoa escolhe uma, responde duas ou três perguntas, e o app escreve o pedido para a IA.

| Para | Exemplos |
|---|---|
| **Resolver** | entender uma conta ou contrato, ver se uma mensagem parece golpe, reclamar e pedir o dinheiro de volta |
| **Escrever** | uma mensagem difícil, o currículo, a divulgação do negócio |
| **Estudar** | explicação simples, cartões de memória, teste antes da prova, ajuda com a lição de uma criança |
| **Casa e dinheiro** | cardápio com lista de compras, contas do mês, lista do que fazer |
| **Sair e cuidar de si** | preparar uma consulta, planejar uma viagem, conversar com quem fala outra língua |

- **Respostas que você usa:** listas de marcar que ficam guardadas, cartões de virar e testes com nota.
- **Tradutor para duas pessoas:** cada uma fala a sua língua, e o app escreve e lê a tradução.
- **Modo fácil:** letra e botões grandes e menos coisa na tela. Há também contraste alto e leitura de cada resposta em voz alta.

### Trabalho: da proposta ao recibo

<img src="docs/imagens/arte-trabalho.png" alt="Ilustração: a proposta vira contrato, depois cobrança e, quando paga, recibo" width="100%">

Em **Mais > Trabalho** ficam os documentos que você entrega para um cliente, com a sua marca.

| Você precisa | O app faz |
|---|---|
| **Proposta** | itens, desconto, total e validade. A IA monta o rascunho a partir do seu pedido e não inventa preço |
| **Contrato** | um modelo simples em linguagem comum, já com os dados da proposta aprovada |
| **Cobrança** | vencimento, como pagar e aviso do que está atrasado |
| **Recibo** | gerado da cobrança paga |
| **Tabela em lote** | as mesmas perguntas para muitos arquivos, com o trecho de onde saiu cada resposta e download em Excel |

- **Tudo ligado:** a proposta aprovada vira cobrança, e a cobrança paga vira recibo, sem digitar de novo.
- **Acompanhamento:** a tela soma o que está esperando resposta, a receber e atrasado, e marca lembretes na agenda.
- **Minha marca:** logo, cor, contato e o seu jeito de escrever, em Word e PDF.
- **Fontes conferidas:** a resposta mostra de qual arquivo tirou a informação. O app procura o trecho no texto e avisa quando não acha.
- **Conferir antes de entregar:** a IA aponta conta que não fecha, campo em branco e promessa vaga.
- **Pedidos em etapas:** separe com uma linha só com `>>>`, e cada etapa usa a resposta da anterior.

> O app não envia nada sozinho, não recebe pagamento e não assina documentos. O contrato é um modelo, não orientação jurídica, e o recibo não substitui nota fiscal.

### Gráficos, slides e documentos

<img src="docs/imagens/arte-graficos.png" alt="Ilustração: um gráfico, um slide e um documento feitos na conversa" width="100%">

Peça "faça um gráfico disso" ou "monte uma apresentação", e o resultado aparece na conversa, pronto para usar.

| Você pede | Você recebe | Dá para baixar em |
|---|---|---|
| **Gráfico** | barras, linha, área ou rosca, com os valores ao passar o mouse e a tabela por trás | PNG, SVG e Excel |
| **Diagrama** | fluxo, sequência, mapa mental ou linha do tempo | PNG e SVG |
| **Slides** | apresentação com quatro visuais, tela cheia, anotações e tempo | PowerPoint e PDF |
| **Documento** | editor com prévia, versões e ajuda da IA no trecho que você selecionar | Word, PDF e Markdown |

Tudo o que você cria ou envia aparece sozinho na **Biblioteca**, com busca e filtros.

### Planilhas, quadros e animações

- **Planilhas:** fórmulas como `=SOMA(B2:B9)` ou `=SUM(B2:B9)`, abas, gráfico, painel e Excel de ida e volta.
- **Quadros:** notas, caixas e setas para separar ideias, com a IA ajudando a juntar por tema.
- **Animações:** vídeos curtos de texto e números, baixados do navegador.
- **Cartões na conversa:** receita, roteiro de viagem, comparação, mensagem pronta, tradução e previsão do tempo.

### Agenda, gravação e desenho

- **Agenda:** peça um lembrete ou deixe um pedido para a IA fazer em um horário, uma vez ou todo dia. O app precisa estar aberto em uma aba. Se passou da hora, ele pergunta antes de gastar.
- **Gravar e resumir:** grave uma reunião ou aula e receba a transcrição e o resumo em um documento, com a hora de cada trecho. Também serve para um áudio que você já tem, como uma mensagem de voz. Usa a chave do Groq ou do Gemini para entender a fala. Peça licença a quem fala antes de gravar.
- **Desenhar:** faça um esboço ou marque uma imagem com setas antes de mandar para a IA.
- **Melhorar o pedido:** a IA reescreve o que você digitou, e um toque traz o seu texto de volta.
- **Pergunta ao lado:** tire uma dúvida sem misturar com a conversa.
- **Assunto novo daqui em diante:** a IA deixa de ler o que veio antes, o que também gasta menos.

### Idiomas

<img src="docs/imagens/arte-idiomas.png" alt="Olá escrito nos 14 idiomas do app" width="100%">

O app abre no idioma do seu navegador. Se ele não tiver o seu, usa o próximo da sua lista e, por fim, o inglês. Para trocar: **Ajustes, Idioma e facilidade**.

| Quanto está traduzido | Idiomas |
|---|---|
| **O app inteiro** | português, inglês e espanhol |
| **Menus e telas principais** | chinês, hindi, árabe, francês, russo, indonésio, alemão, japonês, turco, coreano e italiano |

> **As traduções foram feitas por IA e ainda não passaram por quem fala cada idioma.** Achou um erro? [Conte aqui](https://github.com/samuelsimon2609-cmd/murmelyn/issues/new/choose), nem precisa programar.

Nos idiomas do segundo grupo, o que falta aparece em inglês. Você pode mandar a IA que conectou completar a tradução, ou criar uma para outro idioma. Ela fica só no seu navegador, e dá para baixar o arquivo e enviar para o projeto.

### Comunidade de projetos

Um projeto junta instruções, assistentes, prompts, habilidades e arquivos sobre um assunto. Agora dá para passar adiante:

- **Compartilhe** por arquivo, link ou código. Você marca o que vai junto. Chaves de API nunca vão, e o app avisa se achar algo parecido com senha.
- **Abra** o projeto de outra pessoa e veja tudo o que tem dentro antes de aceitar. Nada roda e nenhum ajuste muda sozinho.
- **Galeria:** 6 projetos já vêm no app. Os próximos chegam pela pasta [`comunidade/`](comunidade), revisados em pull request, e o botão **Buscar novidades** mostra os novos.

Não há cadastro, seguidores nem servidor no meio. Quer ver o seu projeto na galeria? Leia [como enviar](comunidade/LEIA-ME.md).

### Escolher o modelo

<img src="docs/imagens/arte-modelos.png" alt="Ilustração: tabela com provedores ao lado, um modelo por linha e um deles escolhido" width="100%">

Todos os modelos dos provedores que você conectou ficam em uma tabela só.

- **Uma linha por modelo**, com colunas para o que ele sabe (ver imagem, ler PDF, pensar, buscar na web), contexto e preço.
- **Ao lado**, os provedores, os favoritos e os recentes, cada um com a sua conta.
- **Ordene** por preço, contexto ou nome com um toque no título da coluna, filtre e busque.
- **Detalhes** abrem embaixo da linha. O preço diz de onde veio: conferido no site do provedor em tal dia, informado pela lista dele, ou não confirmado.

**Automático:** escolha um modelo barato e um forte. Pergunta simples vai para o primeiro. Código, análise e pedido longo vão para o segundo. A decisão é uma conta simples feita no aparelho, então ela pode errar: a resposta mostra qual foi, por quê, e um toque refaz com o outro.

**Reserva:** se o modelo da vez chega ao limite, cai ou fica sem crédito, a mesma mensagem vai para o reserva que você deixou, com aviso. Se ele for de outra empresa, a conversa é enviada para ela.

Os dois vêm desligados. Ficam em **Automático**, dentro da janela de modelos.

### Comparação lado a lado

<img src="docs/imagens/arte-comparar.png" alt="Ilustração: uma pergunta indo para quatro modelos e uma resposta escolhida" width="100%">

Qual IA responde melhor às **suas** perguntas? Mande a mesma mensagem para 2, 3 ou 4 modelos e veja as respostas chegando juntas.

- **Às cegas:** esconda os nomes e vote na melhor sem saber quem escreveu.
- **Placar pessoal:** os votos viram um ranking dos modelos que funcionam para você.
- **Juiz:** peça para outro modelo dar notas às respostas.
- **Juntar:** transforme as melhores partes em uma resposta só.
- **Continuar:** escolha uma e siga a conversa a partir dela.

Cada modelo responde de verdade, então cada um cobra a parte dele.

### Contador de custos

<img src="docs/imagens/arte-custos.png" alt="Ilustração: gastos por dia, com uma linha de limite, e gastos por modelo" width="100%">

O preço aparece embaixo de cada resposta, em dólar, com os tokens usados. Na tela **Uso e custos** você vê a soma por dia, por modelo e por conversa.

- **Limites:** defina um valor por dia e por mês. O app avisa quando chega perto e pode pedir a sua permissão para passar.
- **Em reais:** informe a cotação e veja os valores na sua moeda.
- **Planilha:** exporte tudo em CSV.

Os valores são **estimativas** feitas com o preço divulgado de cada modelo. A conta que vale é a do provedor.

### Páginas prontas com prévia

<img src="docs/imagens/arte-previa.png" alt="Ilustração: um pedido na conversa virando uma página pronta ao lado" width="100%">

Peça "crie o site de uma padaria" e veja a página nascer ao lado da conversa.

- **Versões:** cada mudança vira uma versão, e você volta quando quiser.
- **Tamanhos:** confira como fica no celular, no tablet e no computador.
- **Código aberto na sua frente:** edite você mesmo, veja o que mudou e salve como versão. Se a página der erro, um toque pede o conserto.
- **Baixar do jeito certo:** o botão no topo entrega um `.html`, um `.zip` com os arquivos separados ou a extensão do programa.
- **Word e Excel:** a IA também entrega `.docx` e `.xlsx` prontos para abrir.

As páginas rodam isoladas do app. Elas não conseguem ler as suas chaves nem as suas conversas.

### Páginas que usam a IA

<img src="docs/imagens/arte-paginas-ia.png" alt="Ilustração: um quiz trocando mensagens com a IA, que pede licença antes" width="100%">

A página que a IA cria também pode conversar com a IA: um quiz sobre qualquer assunto, um treino de entrevista, uma história em que você escolhe o caminho. Comece em **Criações > Criar app com IA** ou peça "crie um app com IA que...".

- **Pede licença** antes do primeiro pedido e diz qual modelo vai usar.
- **Tem limite:** 30 pedidos por licença, um por vez, com a conta e o botão de parar na tela.
- **Não vê** as suas conversas, memória nem chaves. O que ela guarda fica separado, neste navegador.

Dentro da página existe um objeto simples:

```js
const resposta = await ia.perguntar('Crie 5 perguntas sobre gatos', { json: true });
await ia.guardar('recorde', 7);
const recorde = await ia.ler('recorde');
```

Fora do Murmelyn esse objeto não existe, então a página baixada não conversa com a IA.

### Equipe de agentes

<img src="docs/imagens/arte-equipe.png" alt="Ilustração: um coordenador dividindo o trabalho entre três especialistas, que se juntam em um resultado" width="100%">

Para um trabalho grande, um modelo coordena e especialistas trabalham ao mesmo tempo. Um revisor critica, e tudo vira uma resposta só.

| Equipe pronta | O que ela faz |
|---|---|
| Criar um site | pesquisa, textos, visual e o código da página |
| Estudar um assunto | explicação, exemplos, exercícios e dúvidas comuns |
| Planejar um projeto | escopo, etapas com prazo, custos e riscos |
| Revisar um texto | gramática, clareza e o olhar de quem lê |
| Ideias e crítica | ideias de lados diferentes e alguém para derrubar as fracas |
| Pesquisar e resumir | fatos, contexto, o outro lado e o que é incerto |

Você vê o plano e a estimativa de custo antes, acompanha cada agente ao vivo no painel **O que a IA está fazendo** e pode pausar, dispensar um especialista ou pular direto para o resultado.

### Voz

<img src="docs/imagens/arte-voz.png" alt="Ilustração: ondas de som entrando e saindo da gota do Murmelyn" width="100%">

| Modo | Como funciona |
|---|---|
| **Ditado** | você fala, o texto aparece no campo |
| **Leitura** | o app lê a resposta em voz alta |
| **Conversa econômica** | o reconhecimento de voz e a leitura funcionam com qualquer modelo de texto |
| **Tempo real** | a própria IA ouve e fala, com Gemini, OpenAI ou Grok |

Dá para interromper no meio da fala, como em uma conversa comum. O microfone pede a sua permissão. No celular, ele precisa que a página esteja publicada em um endereço `https`.

**Voz realista grátis:** baixe uma vez (420 MB) e use dez vozes no próprio aparelho, sem chave e sem limite. Dá para ajustar velocidade, tom, volume e qualidade. É o modelo Supertonic 3, com [regras de uso próprias](TERMOS.md).

### Buildlyn: peças 3D para imprimir

Descreva um objeto, como "um suporte de parede para fone", e ele é montado em 3D na sua frente.

- **Ajuste as medidas** na própria peça ou nos controles, sem gastar pedido.
- **Marque o que mudar:** toque num ponto ou circule uma parte e diga o que quer ali.
- **Conferência:** se cabe na mesa, se tem parte solta, o que precisa de suporte e quanto material leva.
- **Veja por dentro** e veja a impressão camada por camada.
- **Baixe** em STL, 3MF ou GLB, ou guarde o projeto para mudar depois.

Doze peças prontas funcionam sem IA. Confira as medidas e a resistência antes de usar a peça.

### Marcar para mudar

O botão **Marcar** aparece em peças 3D, páginas, imagens, gráficos e slides. Toque nos pontos ou circule uma área, e a IA recebe a imagem com os números e o que está em cada lugar.

### Modelos 3D e arquivos ao lado

<img src="docs/imagens/arte-tres.png" alt="Ilustração: um vaso em 3D girando, com botões de visão ao lado" width="100%">

Abra um arquivo ao lado da conversa sem sair do app: gire, aproxime e use a tela cheia.

- **3D:** GLB, GLTF, STL, OBJ, PLY, FBX e 3MF, com medidas, aramado e animações. Exporta em STL, GLB e PNG.
- **Documentos:** PDF, texto e código. Word e Excel entram como anexo da mensagem.
- **Mídia:** imagem com zoom, vídeo, áudio e fontes.
- **Pergunte sobre o modelo:** o app manda uma foto e as medidas para a IA.

Ótimo para quem usa impressora 3D e quer conferir uma peça antes de imprimir. GLB comprimido com Draco e textura KTX2 ainda não abrem.

### Conexões MCP e ferramentas

O [MCP](https://modelcontextprotocol.io) é um padrão aberto que dá ferramentas à IA. Ligue um servidor em **Ajustes, Conexões** e ela passa a consultar ou mexer em outros serviços.

- **Você aprova:** antes de cada ação, o app mostra o que vai acontecer e espera **Permitir**.
- **Já vem com ferramentas:** rodar JavaScript em um espaço isolado, consultar APIs públicas, criar arquivos, mostrar o plano e fazer perguntas com opções.
- **Pasta do projeto:** no Chrome e no Edge do computador, a IA lê e edita os arquivos de uma pasta sua, com a diferença na tela e botão de desfazer.

<details>
<summary><strong>O que funciona e o que não funciona com MCP no navegador</strong></summary>

| Tipo de servidor | Funciona? |
|---|---|
| Por endereço (Streamable HTTP) que aceita páginas da web, com ou sem token | sim |
| Por comando no computador (stdio) | com uma ponte. O app monta o comando para você colar no terminal |
| Que só aceita login por janela (OAuth) | não |
| Que bloqueia navegadores (CORS) | não |

</details>

### A IA muda o app para você

Ligue **IA controla o app** no botão de mais e peça do seu jeito: *"põe o tema escuro e aumenta a letra"*.

- O que é simples muda na hora, com botão de **Desfazer**.
- O que é delicado, como chaves, gastos e apagar, espera você tocar em **Permitir**.
- A IA **nunca vê** o valor das suas chaves e senhas. Ela abre o campo certo, e você cola.
- Se a conversa tiver um arquivo ou uma página de fora, tudo pede a sua permissão. Assim, um texto malicioso não mexe no app sozinho.

A opção vem desligada e precisa de um modelo que use ferramentas.

### Assistentes, prompts e habilidades

- **12 assistentes prontos em português** e 8 nos outros idiomas, como Criador de sites, Revisor de código, Professor de prova, Redação do ENEM, Treino de inglês e Tradutor. Crie os seus também.
- **36 prompts prontos** com campos para preencher. Digite `/` na conversa.
- **Habilidades:** guarde o passo a passo de uma tarefa, e a IA usa quando o assunto pedir. Aceita arquivos `SKILL.md`.
- **Estilos de resposta:** curto, detalhado, fácil, formal ou um criado a partir de um texto seu.

### Memória e projetos

- **Memória:** o app lembra o que você mandar guardar. Você vê, edita e apaga cada lembrança.
- **Projetos:** junte conversas, arquivos e instruções de um mesmo assunto. Cada projeto pode ter a própria memória.
- **Organização:** fixe, arquive, etiquete e procure em todas as conversas.
- **Conversa temporária:** nada fica guardado depois que você sai dela.
- **Mudança de casa:** importe conversas do ChatGPT, do Claude e do Gemini a partir do arquivo que eles exportam.

### Python no navegador

Peça uma conta, uma análise ou um gráfico, e a IA escreve e roda Python no seu aparelho, com pandas, numpy e matplotlib. Na primeira vez o app pede licença para baixar o Python (cerca de 31 MB). O código roda isolado e sem internet. Para apagar o download, vá em Ajustes.

### Para quem programa no dia a dia

A **Oficina** tem seis bancadas que funcionam sem gastar tokens:

| Bancada | Para quê |
|---|---|
| Pedido HTTP | testar uma API, com cURL e `fetch` prontos |
| JSON | arrumar, compactar e conferir |
| Expressão regular | testar e ver o que casa |
| Comparar | ver a diferença entre dois textos |
| Converter | Base64, URL, token JWT, hash, datas e UUID |
| Cores e medidas | conferir contraste, gerar tons e letra que acompanha a tela |

## Tutoriais

<details>
<summary><strong>1. Criar um site e baixar pronto</strong></summary>

1. Em uma conversa nova, escreva o pedido com os dados de verdade: nome, endereço, horário, telefone e o que vender.
2. A prévia abre ao lado. Peça mudanças em frases curtas, como "deixa verde" ou "coloca um botão do WhatsApp".
3. Troque o tamanho da tela para ver no celular.
4. Toque em **Baixar**, no topo.

Dica: quanto mais dado real você der, menos genérica a página fica.

</details>

<details>
<summary><strong>2. Descobrir qual modelo vale o seu dinheiro</strong></summary>

1. Toque no botão de mais e escolha **Comparar modelos**.
2. Escolha de 2 a 4 modelos, de preferência um barato e um caro.
3. Ligue a opção de esconder os nomes e mande uma pergunta que você faria de verdade.
4. Vote na melhor. Repita com perguntas diferentes.
5. Olhe o placar e os preços. Muitas vezes o barato basta para o dia a dia.

</details>

<details>
<summary><strong>3. Colocar um limite de gasto</strong></summary>

1. Abra **Ajustes, Limites de gasto**.
2. Defina o valor por dia e por mês, em dólar.
3. Escolha se o app deve perguntar antes de passar do limite.
4. Para garantir, defina também um limite no site do provedor. O do app só vale para o que você faz nele.

</details>

<details>
<summary><strong>4. Usar sem internet, com Ollama ou LM Studio</strong></summary>

1. Instale o [Ollama](https://ollama.com/download) ou o [LM Studio](https://lmstudio.ai/download) e baixe um modelo.
2. No Murmelyn, abra **Conectar uma IA** e escolha o programa.
3. Se a conexão for recusada, o app mostra como liberar o acesso da página, porque esses programas bloqueiam navegadores por padrão.

As mensagens não saem do seu computador. A velocidade depende da sua placa de vídeo e da memória.

</details>

<details>
<summary><strong>5. Levar tudo para outro aparelho</strong></summary>

1. Abra **Ajustes, Salvamento** e toque em **Baixar** em "Baixar meus dados".
2. Se quiser levar as chaves, marque a opção e crie uma senha.
3. Passe o arquivo para o outro aparelho.
4. Lá, abra a mesma tela e escolha **Carregar no outro aparelho**.

</details>

<details>
<summary><strong>6. Ligar um servidor MCP</strong></summary>

1. Abra **Ajustes, Conexões** e toque em **Adicionar servidor**.
2. Cole o endereço que o serviço mostra para MCP e o token, se ele pedir.
3. Toque em **Conectar**. As ferramentas aparecem na lista, e você desliga as que não quiser.
4. Peça algo na conversa e confira cada ação antes de permitir.

Para um servidor que roda no seu computador, use **Servidor do computador**: a tela monta o comando.

</details>

<details>
<summary><strong>7. Proteger as chaves com senha</strong></summary>

1. Abra **Ajustes, Cofre** e crie uma senha forte.
2. As chaves passam a ficar cifradas neste navegador.
3. Escolha em quanto tempo o cofre se tranca sozinho.

Guarde bem a senha. Não existe recuperação: sem ela, você cria chaves novas nos provedores.

</details>

## Provedores compatíveis

| Provedor | Busca na web | Voz | Cria imagem | Observação |
|---|:---:|:---:|:---:|---|
| **DeepSeek** | sim | ouvir | | paga pelo uso |
| **Google Gemini** | sim | tempo real | sim | tem plano grátis com limites |
| **OpenAI** | sim | tempo real | sim | paga pelo uso |
| **Anthropic (Claude)** | sim | | | paga pelo uso |
| **OpenRouter** | sim | ouvir e falar | sim | uma chave para muitos modelos, alguns grátis |
| **Groq** | | ouvir | | tem plano grátis com limites |
| **Mistral** | sim | ouvir e falar | | |
| **xAI (Grok)** | sim | tempo real | | pode bloquear páginas da web |
| **Cohere** | | | | tem chave de teste grátis |
| **Qwen (Alibaba)** | | | | |
| **Z.ai (GLM)** | | | | o acesso direto pode falhar |
| **Moonshot (Kimi)** | | | | |
| **Cerebras** | | | | |
| **Together AI** | | | | |
| **Fireworks** | | | | |
| **Hugging Face** | | | | |
| **NVIDIA** | | | | bloqueia navegadores, precisa de proxy seu |
| **SambaNova** | | | | costuma bloquear navegadores |
| **Ollama** | | | | no seu computador, sem internet |
| **LM Studio** | | | | no seu computador, sem internet |

**Outro servidor?** Informe o endereço de qualquer serviço compatível com as APIs da OpenAI, da Anthropic ou do Gemini.

A tabela mostra o que o código do app sabe usar em cada provedor. Planos, preços e modelos mudam o tempo todo, então confira no site oficial. Se algo não bater, [avise](https://github.com/samuelsimon2609-cmd/murmelyn/issues/new/choose).

## Privacidade e segurança

<img src="docs/imagens/arte-privado.png" alt="Ilustração: a chave dentro do navegador, indo direto para o provedor, sem servidor no meio" width="100%">

> [!IMPORTANT]
> **A sua chave fica no seu navegador.** Este projeto não tem servidor, não tem cadastro e não coleta nada. A chave sai daí para o provedor que você escolheu, porque é ele quem responde. Isso não torna o app à prova de falhas: leia os cuidados abaixo.

| O que você faz | Para onde vai |
|---|---|
| Manda uma mensagem ou um arquivo | para o provedor escolhido. Vale a política de privacidade dele |
| Dita com o reconhecimento do navegador | para o serviço de voz do navegador, como o do Google no Chrome |
| Usa um serviço de voz | para esse serviço |
| Liga a busca na web | para o provedor, que faz a pesquisa |
| Conecta um servidor MCP | para ele, com o que a IA mandar |
| Usa Ollama ou LM Studio | não sai do seu computador |

**O que você precisa saber**

- **As conversas ficam neste navegador** e não sincronizam sozinhas. Limpar os dados do navegador apaga tudo. Em **Baixar tudo**, no menu do seu nome, um arquivo leva conversas, projetos, ajustes e chaves (cifradas com uma senha) para outro aparelho. Baixe uma cópia de vez em quando ou ligue a cópia automática.
- **As chaves ficam sem cifra** até você criar o cofre. Em computador compartilhado, use o cofre ou guarde a chave só na aba aberta.
- **Aberto como arquivo no aparelho,** outra página HTML aberta do mesmo jeito pode dividir o armazenamento em alguns navegadores. Não abra HTML de desconhecidos ali, ou use o cofre.
- **As páginas criadas pela IA** não leem os seus dados, mas podem acessar a internet.
- **Em um site publicado por outra pessoa,** o dono pode mudar o código. Cole a chave só em endereço que você confia, ou baixe o arquivo daqui.

**LGPD em uma linha:** este projeto não recebe os seus dados, mas os provedores recebem o que você envia, muitas vezes fora do Brasil. Se você usa o app com dados de clientes, alunos ou pacientes, a responsabilidade por eles é sua. Confira a base legal, avise as pessoas e mande só o necessário.

Leia a versão completa em [PRIVACIDADE.md](PRIVACIDADE.md). Achou uma falha? Veja [SECURITY.md](SECURITY.md).

## Como funciona por dentro

```mermaid
flowchart LR
  V([Você]) --> A
  subgraph N [Seu navegador]
    A[Murmelyn<br>um arquivo HTML]
    K[(Chaves e conversas)]
    A <--> K
  end
  A -- mensagem e chave --> P[Provedor de IA<br>que você escolheu]
  P -- resposta --> A
  A -. só se você ligar .-> M[Servidor MCP]
```

Quando você manda uma mensagem:

1. O **motor** junta o seu texto, os arquivos, as instruções e o começo da conversa.
2. A **família do provedor** traduz tudo para o formato daquela API. São quatro: OpenAI, Anthropic, Gemini e compatíveis.
3. A resposta chega aos poucos e aparece na tela enquanto é escrita.
4. Se o modelo pedir uma ferramenta, o app pergunta para você, executa e devolve o resultado.
5. O **contador** soma os tokens e o custo, e a conversa é salva no navegador.

**Escolhas do projeto**

- **Sem framework:** JavaScript puro em scripts comuns, para abrir com dois cliques, direto do arquivo.
- **Nada vem de fora:** fontes, ícones e bibliotecas já estão dentro do arquivo.
- **Acessível:** contraste mínimo de 4,5:1 conferido por teste, uso pelo teclado e respeito a "reduzir movimento".
- **Funciona sem internet:** publicado em `https`, pode ser instalado como aplicativo.

## Publique o seu

O Murmelyn é um site estático: publicar é copiar a pasta. Baixe o código em **Code > Download ZIP**, no topo desta página, e extraia.

| Onde | Como |
|---|---|
| **Netlify, arrastando** | solte a pasta extraída em [app.netlify.com/drop](https://app.netlify.com/drop) |
| **Vercel ou Cloudflare Pages** | importe o repositório. Não há build, e a pasta de saída é a raiz |
| **GitHub Pages** | funciona, mas todos os seus sites dividem o mesmo armazenamento. Prefira um endereço só para o Murmelyn |
| **Seu servidor** | copie a pasta. São só arquivos estáticos |

Nunca coloque a sua chave dentro dos arquivos publicados. Cada visitante usa a própria chave.

## Desenvolvimento

Para mexer, basta abrir o `index.html` e editar. O Node só serve para os testes e para montar o arquivo único.

```bash
git clone https://github.com/samuelsimon2609-cmd/murmelyn.git
cd murmelyn
npm install        # uma vez, só para os testes
npm test           # roda todos os testes
npm run montar     # gera arquivo-unico/murmelyn.html e o zip
npm run idiomas    # leva as traduções para dentro do app
npm run comunidade # confere os projetos da galeria
npm run conferir   # abre o arquivo montado e faz uma conversa de teste
```

```text
murmelyn/
├── index.html               a página
├── arquivo-unico/           o murmelyn.html pronto para baixar
├── css/
│   ├── tokens.css           cores, letras e tempos de animação
│   └── funcoes/             o visual de cada função
├── js/
│   ├── nucleo.js            a base que liga as partes
│   ├── motor.js             envia, recebe e controla a conversa
│   ├── provedores/          a ligação com cada IA
│   ├── estudios/            Movielyn, Songlyn, Podlyn, Worldlyn, Screenlyn e Flowlyn
│   ├── voz/                 ditado, leitura e tempo real
│   ├── funcoes/             cada função em um arquivo
│   └── lib/                 bibliotecas de terceiros
├── idiomas/                 as traduções, um arquivo por idioma
├── comunidade/              os projetos da galeria
├── docs/imagens/            as imagens desta página
├── teste/                   testes com navegador e provedores simulados
├── ferramentas/             montar o arquivo único
└── DESIGN.md                a tabela de cores, medidas e animações
```

<details>
<summary><strong>Exemplo: criar um comando novo</strong></summary>

Crie `js/funcoes/ola.js` e chame o arquivo no fim do `index.html`, junto dos outros:

```js
'use strict';
(function (CA) {
  CA.comandos.registrar({
    id: 'ola',
    nome: 'Dizer olá',
    icone: 'conversa',
    grupo: 'Geral',
    fazer: () => CA.ui.aviso('Olá!', { tipo: 'ok' })
  });
})(window.CA);
```

Abra a página, aperte `Ctrl K` e procure "Dizer olá". Ajustes, telas, botões e ferramentas da IA se registram do mesmo jeito.

</details>

## Atalhos de teclado

No Mac, use `⌘` no lugar de `Ctrl`. Todos podem ser trocados em **Ajustes, Atalhos**.

| Ação | Atalho |
|---|---|
| Buscar em tudo | `Ctrl K` |
| Nova conversa | `Ctrl Shift O` |
| Conversa temporária | `Alt T` |
| Trocar modelo | `Ctrl Shift M` |
| Trocar entre Conversa, Codlyn e Buildlyn | `Alt C` |
| Conversar por voz | `Alt V` |
| Ditar | `Alt R` |
| Parar a resposta | `Ctrl .` |
| Copiar a última resposta | `Ctrl Shift C` |
| Buscar nas conversas | `Ctrl Shift F` |
| Melhorar o pedido | `Alt M` |
| Perguntar ao lado | `Alt P` |
| Claro e escuro | `Alt L` |
| Ver todos os atalhos | `Ctrl /` |

## Perguntas frequentes

<details>
<summary><strong>É grátis mesmo?</strong></summary>

O Murmelyn, sim. As IAs são de outras empresas, e cada uma tem o seu preço. Google Gemini, Groq e OpenRouter têm opções grátis com limites. Ollama e LM Studio rodam no seu computador, sem cobrar por mensagem.

</details>

<details>
<summary><strong>A minha assinatura do ChatGPT, do Claude ou do Gemini serve?</strong></summary>

Não. As assinaturas valem para os aplicativos dessas empresas. A API é um serviço separado, cobrado pelo uso, e precisa de uma chave própria.

</details>

<details>
<summary><strong>Vocês conseguem ver a minha chave ou as minhas conversas?</strong></summary>

Não. Não existe um servidor do projeto para receber nada. O código está aqui para qualquer pessoa conferir. O provedor que você escolheu recebe as mensagens, porque é ele quem responde.

</details>

<details>
<summary><strong>Funciona no celular?</strong></summary>

A tela foi feita para celular e computador. O melhor é usar uma cópia publicada em `https`, porque o microfone não funciona em arquivo aberto direto do celular. Ainda precisamos de mais gente testando em aparelhos diferentes.

</details>

<details>
<summary><strong>Por que um provedor não conecta?</strong></summary>

Os motivos mais comuns são chave copiada pela metade, conta sem crédito ou provedor que bloqueia páginas da web (CORS). O app diz qual foi. No último caso, use o mesmo modelo pelo OpenRouter ou configure um proxy seu.

</details>

<details>
<summary><strong>Perdi as minhas conversas. O que houve?</strong></summary>

Elas ficam no navegador. Somem se você limpar os dados de navegação, usar uma janela anônima, trocar de navegador ou de aparelho. Ligue a cópia automática em **Ajustes, Salvamento**.

</details>

<details>
<summary><strong>Como atualizo para uma versão nova?</strong></summary>

Baixe o arquivo novo e use no lugar do antigo. No Firefox e no Safari, mantenha a mesma pasta e o mesmo nome. Em qualquer navegador, baixe uma cópia dos dados antes.

**Tem conversas de uma versão 1.9 ou mais antiga?** No Chrome, no Edge e no site elas passam sozinhas para a versão nova. No Firefox e no Safari, um arquivo com outro nome abre vazio: baixe a cópia no arquivo antigo e carregue no novo, em **Ajustes > Dados**.

</details>

<details>
<summary><strong>Posso usar no meu trabalho ou vender um serviço com ele?</strong></summary>

O código do Murmelyn é MIT, então pode, mantendo o aviso de licença. As bibliotecas têm licenças próprias: leia [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

</details>

## Em que pé está

O projeto é **novo**, e é melhor dizer isso logo.

| Parte | Situação |
|---|---|
| Funções do app | cobertas por testes automáticos com navegador e provedores **simulados** |
| Leitura de STL, GLB e OBJ | conferida com arquivos de teste |
| Chaves de verdade em cada provedor | precisa de gente testando |
| Voz em aparelhos reais | precisa de gente testando |
| Celulares variados e gestos com o dedo | precisa de gente testando |
| Gravação de reuniões e aulas | precisa de gente testando |
| Slides abertos no PowerPoint | conferidos no LibreOffice, falta no PowerPoint |
| Propostas e contratos no Word | conferidos no LibreOffice, falta no Word |
| Modelos FBX e 3MF | precisa de gente testando |
| Codlyn, agentes, pausa e Buildlyn | testados com IA simulada, falta com chaves de verdade |
| Estúdios | testados em um navegador de verdade com IA simulada, falta com chaves de verdade e em celulares variados |
| Voz realista | falta ouvir em aparelhos diferentes |
| Traduções para outros idiomas | feitas por IA e ainda sem revisão de quem fala cada idioma |

Testou? [Conte como foi](https://github.com/samuelsimon2609-cmd/murmelyn/issues/new/choose), mesmo que tudo tenha funcionado.

## Próximos passos

Ideias em aberto, sem data prometida. Vote com um 👍 na issue ou sugira outra.

- [ ] Revisão das traduções por quem fala cada idioma
- [ ] Mapas e mais tipos de gráfico
- [ ] Modelos GLB comprimidos com Draco

O que já mudou está em [CHANGELOG.md](CHANGELOG.md).

## Contribua

Toda ajuda vale, e não precisa saber programar:

- **Teste** um provedor ou um aparelho e conte o resultado.
- **Corrija uma tradução** ou traga um idioma novo.
- **Mande um projeto** para a galeria da comunidade.
- **Aponte** um texto confuso ou um preço antigo.
- **Programe** uma correção ou uma função.

Comece pelo [CONTRIBUTING.md](CONTRIBUTING.md) e siga o [código de conduta](CODE_OF_CONDUCT.md).

Se o Murmelyn foi útil para você, **deixe uma estrela**. É assim que outras pessoas encontram o projeto.

## Licença

O código do Murmelyn é [MIT](LICENSE), de **Samuel Simon de Mello**. As bibliotecas que vêm junto têm as suas próprias licenças, listadas em [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

O Murmelyn é independente. Não é feito, apoiado nem aprovado por Anthropic, Google, OpenAI, DeepSeek ou qualquer outra empresa citada. As marcas são dos seus donos e aparecem só para dizer com o que o app funciona.

A IA pode errar. As respostas não substituem médico, advogado, contador ou outro profissional, e os modelos de contrato são só um ponto de partida.

O app é para maiores de 18 anos. O que fica por sua conta está em [TERMOS.md](TERMOS.md).

<p align="right"><a href="#todas-as-suas-ias-em-um-único-arquivo-html">Voltar ao topo</a></p>
