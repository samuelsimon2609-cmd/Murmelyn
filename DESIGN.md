# Murmelyn: desenho

A mata e a folha. O verde fundo é o lugar (barra lateral, tela inicial, topo das telas no celular) e o papel claro é onde se lê e escreve. Letra com serifa nas respostas, contornos finos e movimento curto que freia macio. O nome, a gota, a paleta e o código são próprios do Murmelyn.

Todos os valores moram em `css/tokens.css`. Mude lá e o app inteiro acompanha.

## Cores

| Nome | Para quê | Claro | Escuro |
|---|---|---|---|
| `--fundo` | fundo da página | `#f7faf6` | `#1c231f` |
| `--lateral` | barra lateral | `#f0f4ee` | `#161c18` |
| `--sup` | campo, menus, janelas | `#ffffff` | `#252d28` |
| `--sup-2` | superfície 2 | `#f1f5ef` | `#2d3630` |
| `--sup-3` | ao passar o mouse, item ativo | `#e6ede4` | `#353f38` |
| `--bolha` | pergunta da pessoa | `#e6ede4` | `#121a15` |
| `--tinta` | texto | `#121a15` | `#f7faf6` |
| `--tinta-2` | texto de apoio | `#354039` | `#bcc8bf` |
| `--tinta-3` | texto discreto, ícones | `#5a665e` | `#a2afa6` |
| `--linha` | fio | `rgb(22 34 27/.15)` | `rgb(208 224 213/.15)` |
| `--linha-forte` | fio de campo e cartão | `rgb(22 34 27/.3)` | `rgb(208 224 213/.3)` |
| `--acento` | link e texto de destaque | `#2f6b4f` | `#8cc4a5` |
| `--acento-forte` | destaque ao passar o mouse | `#1d4a35` | `#cfe6d9` |
| `--acento-suave` | fundo de destaque | `#e4efe8` | `#24392f` |
| `--acento-vivo` | gota e bolhas de espera | `#3f8f6b` | `#5cae87` |
| `--acento-botao` | enviar e interruptor ligado | `#2f6b4f` | `#3a7d5e` |
| `--ok` | deu certo | `#3d6b22` | `#8cc262` |
| `--alerta` | atenção | `#75540f` | `#ddb055` |
| `--perigo` | erro e apagar | `#a73d39` | `#f09a96` |
| `--sup-inv` | botão principal | `#121a15` | `#f7faf6` |
| `--tinta-inv` | texto do botão principal | `#f7faf6` | `#121a15` |
| `--codigo-fundo` | fundo do código | `#fbfdfa` | `#202823` |
| `--selecao` | texto selecionado | `#c3dfcf` | `#2f5a45` |
| `--veu` | véu atrás das janelas | `rgb(14 22 17/.4)` | `rgb(0 0 0/.5)` |

A mata mora em `css/mata.css`: `--mata` é o fundo e `--mata-viva` é a cor que brilha nele, um par para cada destaque e tema. Dentro da mata as variáveis de sempre trocam de valor, então nenhuma peça precisa de regra própria; `--papel-*` devolve o papel a uma folha dentro dela, como o campo da tela inicial. A conversa nunca é mata: ler pede calma. Ícone de projeto, de tela vazia e a foto da pessoa têm o contorno da gota (`--gota`). Com alto contraste ligado, a mata some. Outros quatro destaques vêm prontos em Ajustes, Aparência: barro, erva, vinho e mar. Todo texto tem contraste de 4,5:1 ou mais, conferido por teste nos dois temas e nos cinco destaques.

## Letras

| Onde | Fonte livre | Tamanho |
|---|---|---|
| Respostas, saudação, nome do app | Leitura Serif | 17px, linha 1,55; saudação 38px peso 330 (28px no celular) |
| Botões, menus, pergunta, ajustes | Hanken Grotesk | 14px; pergunta e campo 16px |
| Código e chaves | JetBrains Mono | 13px |

No tema escuro o peso cai cerca de 20 a 40 pontos, para a letra não brilhar. Todas as fontes têm licença livre (SIL OFL).

## Medidas

| Peça | Valor |
|---|---|
| Lateral aberta e recolhida | 288px e 52px |
| Coluna da conversa | 768px |
| Campo de mensagem | canto de 20px, anel de 0,5px e sombra `0 4px 20px` |
| Botões, itens de menu e da lateral | 32px de altura, canto de 8px |
| Fichas embaixo do campo | 32px, canto de 8px |
| Pergunta | canto de 12px, respiro 10 por 16, até 85% da largura |
| Menus | canto de 12px, folga de 6px |
| Janelas | canto de 16px |
| No dedo | tudo que se toca tem 44px, ou área de toque desse tamanho |
| Espaços | 4, 8, 12, 16, 24, 32, 48, 64 |

## Movimento

| Gesto | Como | Tempo |
|---|---|---|
| Apertar um botão | encolhe para 0,975 em volta do dedo | 60ms |
| Soltar | mola que passa 9% do ponto | 450ms |
| Enviar | o texto sobe do campo e vira a mensagem | 400ms |
| Primeira mensagem | o campo desce do meio para o pé, a saudação some | 450ms |
| Esperar | a gota se parte em três e uma onda passa por elas; um brilho corre por "Pensando" | ciclos de 1,9s e 2,25s |
| Texto chegando | cada letra entra apagada e escurece no lugar | perto de 300ms |
| Abrir o raciocínio | a altura abre e empurra o resto | 220ms |
| Menu | aparece e cresce de 0,95, saindo do botão; as linhas entram em sequência | 200ms |
| Janela | aparece e cresce de 0,95; no celular sobe de baixo | 200 e 300ms |
| Lateral | recorta de um lado, o conteúdo desliza junto | 300ms |
| Interruptor segmentado | o pino corre | 200ms |
| Trocar tema | um círculo abre a partir do clique | 420ms |
| Ícones ao passar o mouse | cada um faz o gesto do que significa (a engrenagem gira, o lápis risca, a lixeira balança) | 300ms |
| Item ativo na lateral e nos ajustes | o fundo desliza do item antigo para o novo | 240 a 420ms |
| Abrir uma tela | as partes chegam em sequência, uma vez | 450ms, de 40 em 40 |
| Abrir um detalhe | a altura acompanha o conteúdo | 300ms |
| Ferramenta em uso | um brilho corre pelo nome, e o ícone vira ok ou erro no fim | ciclo de 1,8s |
| Conversa por voz | a tela nasce do botão, e a gota ouve e fala seguindo o som | 560ms |

Curvas: geral `cubic-bezier(.165,.84,.44,1)`, com repique `cubic-bezier(.34,1.3,.64,1)`, seca `cubic-bezier(.32,.72,0,1)`. Só o que a pessoa toca tem repique. Com "Reduzir movimento" ligado no sistema ou no app, tudo vira transparência curta.

## Profundidade

Três níveis, cada um com uma sombra de contato e uma de ambiente. Ficam em `css/robusto.css`.

| Nível | Onde |
|---|---|
| `--sombra-1` | campo da conversa, blocos de código, cartões, placa do ícone em tela vazia |
| `--sombra-2` | menus e listas que abrem |
| `--sombra-3` | janelas |

O campo em foco usa `--sombra-foco`. Um pedido de permissão da IA é o único cartão com contorno na cor de destaque, para ninguém passar por ele sem ver.

## Painel ao lado

Arquivo, prévia e atividade usam o mesmo painel da direita (no celular, uma folha inteira). O modelo 3D fica sobre um fundo claro do centro para a borda, com a barra de botões flutuando embaixo e as medidas no alto. Agente trabalhando ganha contorno na cor de destaque; parado, não.

## Três aparelhos

O app sabe onde está aberto (`html[data-aparelho]`): `celular`, `tablet` ou `computador`.

- **Celular:** o campo fica embaixo, com as sugestões acima dele. Menus viram folhas, e o painel ao lado ocupa a tela.
- **Tablet:** a barra lateral é uma coluna de ícones e abre por cima do conteúdo. Toque fora fecha.
- **Computador:** barra lateral, conversa e painel lado a lado.

Altura de botão: 44 px no toque, 32 px no mouse. Um menu abre encostado no botão que o chamou.

## Trabalho ao vivo

Quem trabalha tem uma raia: sinal, nome, tarefa, passo de agora e tempo. A raia abre e mostra tudo. A régua usa três tons: cinza para ler, verde para mudar, âmbar para rodar. O pedido de ok fica na própria raia, com fundo de alerta suave, e nunca abre sozinho por cima do que a pessoa está fazendo.

Só repinte o pedaço que mudou. Quem está lendo ou tocando num botão não pode perder o lugar.

## Movimento

| Peça | Entrada | Saída |
|---|---|---|
| menu | 0,24 s | 0,15 s |
| janela e folha | 0,24 s e 0,38 s | 0,16 s e 0,24 s |
| painel ao lado | 0,38 s | 0,24 s |
| troca de tela | 0,32 s | 0,13 s |

Cor de passar o mouse muda em 0,14 s. Com movimento reduzido no aparelho, tudo aparece parado.

## Regra das telas

Vale para toda tela nova e mora em `css/telas.css`.

- O nome da tela aparece uma vez. No celular, na barra de cima. No tablet e no computador, no título grande (`h1.tv`), e a barra assume quando ele sai rolando.
- Mesma coluna (60rem), mesma margem e mesmo respiro no topo. Conteúdo antes de enfeite.
- Uma tela entra com um movimento só, de 320 ms, em `js/gestos.js`. Nada dentro dela anima por cima, e voltar para a conversa não repete a apresentação.
- No celular não há 3D de enfeite. As peças prontas usam fotos prontas (`js/funcoes/pecas-fotos.js`).

## Shopp

O desenho vem da ilustração do autor e não muda: ovo ciano (`#1fbed5`), sombra `#20a1c1`, brilho `#8eddea` e traço `#1b3956`. No tema escuro ele ganha uma borda clara de adesivo, para o traço continuar visível. O corpo se move por molas, nunca por tempo fixo. Com movimento reduzido ele só troca de expressão. Ele é pequeno (até 60 px), pisa na borda do campo e só fica onde não há texto nem botão; sem espaço, some. Só o corpo dele recebe toque: o resto da área deixa o toque passar.

## Regras

- O botão principal é mata com letra clara; no tema escuro, papel com letra escura.
- Contorno é fio transparente, nunca cinza sólido. Sombra só no que flutua.
- Ícones de linha, 1,6 de traço, da mesma família.
- Frase com só a primeira letra maiúscula, sem ponto final em botão e título.
- O erro diz o que aconteceu e o que fazer.
- Nada de degradê roxo, vidro, emoji como ícone nem cartões iguais em fila.

## Corpo e a folha (4.0)

Estas medidas valem sobre as tabelas de cima. Moram em `css/mata.css`.

- Letra: texto 440, médio 570, forte 680, título 640, saudação e nome de tela 600. No escuro, cerca de 20 a 30 a menos.
- Ícone com traço 2. Contorno de 1px. Botão de 38px no mouse e 44px no dedo. Campo com canto de 26px e botão redondo cheio.
- "Nova conversa" é a única linha cheia da barra lateral.
- A folha (`js/folha.js`): ao começar a conversa, o papel nasce no lugar do campo e cobre a mata em 620 ms; numa conversa nova, volta para ele em 460 ms. A gota do fundo balança a cada letra escrita no início. Com pouco movimento ou alto contraste, a troca é direta.

## Leveza

O custo de uma resposta não pode depender do tamanho da conversa.

- Enquanto a resposta chega, só ela é gravada (diário em `js/conversas.js`). A conversa inteira vai para o banco no começo e no fim.
- A página guarda 20 mensagens ao abrir e no máximo 44 para quem está no fim. O resto entra ao rolar.
- Nada percorre todas as mensagens a cada quadro. Conta repetida fica guardada; conta de lista inteira roda nas folgas (`CA.leveza.ocioso`).
- Sem `:has()` em `#principal`: a casca põe `com-tela` e `com-titulo`.
- Se o aparelho não acompanha, `html[data-leve]` tira o enfeite sozinho.
- O Shopp acha onde pisar lendo retângulos, no máximo quatro vezes por segundo, e espera a rolagem parar. Nada de `elementsFromPoint` em laço.

## Estúdios (5.0)

Cada estúdio é um lugar com o mesmo esqueleto (`js/estudios/base.js`) e um assunto só: Songlyn (vinho), Podlyn (barro), Flowlyn (mar), Screenlyn (erva), Worldlyn (mata), Movielyn (noite, azul com luz de letreiro, só dele).

- A casa abre com a mata do destaque e uma arte que mostra o assunto em movimento, nunca um enfeite genérico. O pedido fica numa folha em cima dela.
- O editor ocupa a tela toda: nome e desfazer em cima, palco no meio, "Peça uma mudança" embaixo. Tudo o que a IA faz também dá para fazer com a mão.
- Sempre há exemplos prontos, para funcionar sem IA. Limite vira frase clara na hora em que importa (o Songlyn não canta; a voz do navegador não grava).
- As cores vêm de `[data-destaque]` no próprio estúdio. Dentro da mata, a folha volta com as variáveis `--p-*`.
- Desenho em laço só com `CA.estudios.laco`: para fora da tela, com a aba escondida e com pouco movimento.
