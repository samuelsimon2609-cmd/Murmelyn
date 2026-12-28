# Murmelyn: desenho

Papel claro puxado para o verde, letra com serifa nas respostas, contornos finos, pouca cor e movimento curto que freia macio. O nome, a gota, a paleta e o código são próprios do Murmelyn.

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

O verde-mata (`--acento-vivo`) aparece em três lugares só: na gota, na espera e no botão de enviar. O resto é papel e tinta. Outros quatro destaques vêm prontos em Ajustes, Aparência: barro, erva, vinho e mar. Todo texto tem contraste de 4,5:1 ou mais, conferido por teste nos dois temas e nos cinco destaques.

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

## Regras

- O botão principal é tinta sobre papel, não colorido.
- Contorno é fio transparente, nunca cinza sólido. Sombra só no que flutua.
- Ícones de linha, 1,6 de traço, da mesma família.
- Frase com só a primeira letra maiúscula, sem ponto final em botão e título.
- O erro diz o que aconteceu e o que fazer.
- Nada de degradê roxo, vidro, emoji como ícone nem cartões iguais em fila.
