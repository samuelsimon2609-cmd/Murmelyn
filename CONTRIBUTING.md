# Como contribuir

Obrigado por querer ajudar! *English speakers: issues and pull requests in English are welcome. The most wanted help is reviewing a translation in your language.*

## Sem programar

- **Teste um provedor** e conte o resultado em uma [issue](https://github.com/samuelsimon2609-cmd/murmelyn/issues/new/choose): provedor, modelo, navegador e aparelho.
- **Avise sobre preço ou modelo antigo**, com o link da página oficial.
- **Aponte um texto confuso.**
- **Corrija uma tradução.** Veja [Idiomas](#idiomas), logo abaixo.
- **Mande um projeto para a galeria.** Veja [comunidade/LEIA-ME.md](comunidade/LEIA-ME.md).

## Programando

1. Faça um fork e crie um ramo com um nome curto.
2. Abra o `index.html` no navegador. Não precisa de servidor nem de build.
3. Rode `npm install` uma vez e `npm test` antes de enviar.
4. Abra o pull request contando o que muda para quem usa.

Para mudança grande, abra uma issue antes, para ninguém perder trabalho.

## Idiomas

Cada idioma é um arquivo em `idiomas/`, como `fr.json`. À esquerda fica o texto em português, que é a chave, e à direita a tradução.

1. Abra o arquivo do seu idioma e corrija o lado direito. Mantenha marcas como `{0}`, que o app troca por números e nomes, e os espaços no começo e no fim.
2. Para um idioma novo, copie `en.json`, dê o nome do código dele e acrescente uma linha na lista de `js/idioma.js` e outra no `index.html`.
3. Rode `npm run idiomas`, que confere as marcas e leva tudo para dentro do app.

Sem programar: em **Ajustes, Idioma e facilidade** dá para baixar a tradução, corrigir em qualquer editor de texto e anexar numa issue.

*In English: fix the right side of `idiomas/<your language>.json`, keep `{0}` marks and edge spaces, run `npm run idiomas`. No code? Download the translation in Settings, fix it and attach it to an issue.*

## Regras da casa

- **JavaScript puro**, em scripts comuns: o app precisa abrir com dois cliques, direto do arquivo.
- **Sem biblioteca nova** sem conversar antes. Cada uma pesa no arquivo único e traz uma licença.
- **Nada carregado de fora.** Tudo o que o app usa vai dentro dele.
- **Nunca coloque uma chave** no código, em teste, em print ou em issue.
- **Texto na tela** em português simples, dentro de `T('…')`, e com a tradução em `idiomas/en.json` e `idiomas/es.json`. `node teste/falta.mjs` mostra o que falta.
- **Cor e tamanho** vêm de `css/tokens.css`. O contraste mínimo é 4,5:1, e há um teste para isso.
- **Não edite `arquivo-unico/murmelyn.html` na mão.** Rode `npm run montar`.

## Onde mexer

| Quero | Arquivo |
|---|---|
| ajustar um provedor, modelo ou preço | `js/provedores/registro.js` |
| criar uma função | um arquivo novo em `js/funcoes/`, chamado no `index.html` |
| corrigir ou criar um idioma | `idiomas/`, depois `npm run idiomas` |
| mudar uma cor | `css/tokens.css` |
| entender o visual | [DESIGN.md](DESIGN.md) |

Ao contribuir, você concorda em publicar a sua parte sob a licença [MIT](LICENSE) e em seguir o [código de conduta](CODE_OF_CONDUCT.md).
