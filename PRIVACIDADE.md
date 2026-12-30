# Privacidade

Atualizado na versão 3.1.2. Este texto descreve o que o código faz. Se achar algo diferente no código, [avise](SECURITY.md).

## O que o projeto coleta

Nada. Não existe servidor do Murmelyn, cadastro, contador de visitas nem relatório de erros. Quem mantém o projeto não recebe, não vê e não guarda as suas conversas, arquivos ou chaves. Quem hospeda uma cópia, como o Netlify ou o GitHub, pode ter os registros de acesso normais de qualquer site.

## Onde ficam os seus dados

| O quê | Onde |
|---|---|
| Chaves de API e tokens de servidores MCP | neste navegador. Você pode guardar só na aba aberta, ou cifrados com senha no cofre |
| Conversas, arquivos, projetos, memória e uso | neste navegador (IndexedDB) |
| Ajustes | neste navegador (localStorage) |

Quem usa o seu computador com o seu usuário consegue abrir o navegador e ver esses dados. As chaves fora do cofre ficam sem cifra, como na maioria dos sites. O cofre usa AES-GCM com uma chave derivada da sua senha. Sem a senha, nem você recupera.

O arquivo de Baixar tudo leva as chaves se a opção estiver marcada (ela já vem marcada), sempre cifradas com uma senha que você cria na hora. Desmarcando, sai sem nenhuma.

## Para onde vai o que você usa

| Quando você | Vai para |
|---|---|
| envia uma mensagem ou um arquivo | o provedor de IA escolhido, junto com a sua chave e o começo da conversa |
| fecha o app no meio de uma resposta | publicado em https, a resposta continua chegando ao seu navegador, que a guarda até você abrir o app. No arquivo aberto direto com a OpenAI, ela fica guardada na OpenAI até o app buscar e pedir para apagar. Se você não abrir mais o app, vale o prazo da OpenAI |
| abre o app com uma resposta cortada | ninguém. Ela fica em pausa. Se você pedir para continuar, ou ligar "Continuar sozinho ao abrir", o mesmo provedor recebe a conversa de novo |
| marca um ponto numa peça, página ou imagem | o provedor escolhido, com a imagem marcada e o que está em cada ponto |
| compara modelos ou usa a equipe | cada provedor que você escolheu |
| liga a busca na web | o provedor, que faz a pesquisa |
| pede a previsão do tempo e deixa | a Open-Meteo, que recebe o nome da cidade e o seu endereço de internet |
| deixa a IA procurar nas conversas antigas | o provedor da conversa, que recebe os trechos achados. Conversas temporárias ficam de fora |
| deixa uma conversa perguntar a outro projeto | o provedor escolhido naquele projeto, que recebe a pergunta, as instruções e trechos dos arquivos dele |
| usa a IA numa planilha, num quadro ou numa animação | o provedor escolhido, que recebe o conteúdo daquele item |
| pede o resumo do seu mês | o provedor escolhido, que recebe os títulos das conversas do mês. Os números são contados no aparelho |
| dita com o reconhecimento do navegador | o serviço de voz do navegador |
| usa um serviço de transcrição ou de voz | esse serviço |
| grava uma reunião ou aula, ou usa um áudio pronto | o serviço de transcrição (Groq ou Gemini) recebe o som em trechos, e o provedor do resumo recebe o texto. O app guarda só o texto |
| deixa um pedido na agenda | o provedor escolhido, na hora marcada, com o app aberto |
| pede ajuda em um documento ou faz uma pergunta ao lado | o provedor escolhido, com o trecho ou a conversa |
| usa o modelo automático | o mais barato ou o mais forte dos dois modelos que você escolheu. A decisão é feita no seu aparelho |
| liga um modelo reserva | o reserva, só quando o modelo da vez falha. Se for de outra empresa, ela recebe a conversa |
| preenche uma tabela em lote | o provedor escolhido, com o texto de cada arquivo ou os trechos que combinam com as perguntas |
| conversa em um projeto com cliente | o provedor escolhido, com os dados do cliente que você pôs e a lista de documentos dele |
| toca em WhatsApp ou E-mail em uma proposta ou cobrança | o WhatsApp ou o seu aplicativo de e-mail, com a mensagem e o contato do cliente |
| conecta um servidor MCP | o endereço dele, com o que a IA mandar |
| deixa a IA consultar um endereço | esse endereço, depois do seu ok |
| usa o Codlyn ou um agente dele | o provedor escolhido para a conversa ou para aquele agente, com os arquivos do projeto que ele ler e a saída dos comandos. Arquivos como `.env` e chaves privadas ficam fora das ferramentas de arquivo, mas um comando do terminal que você permitir pode ler qualquer coisa que o seu usuário lê |
| liga o terminal do Codlyn | a ponte que você roda no seu computador (127.0.0.1). Nada sai dele por ela |
| baixa a voz realista | jsDelivr e Hugging Face, uma vez, só para baixar. Depois a fala é feita no aparelho e o texto não sai dele |
| toca em "Carregar imagem" em uma resposta | o site da imagem |
| abre uma página criada pela IA | os sites que essa página usar. Ela roda isolada e não lê os seus dados |
| deixa uma página criada usar a sua IA | o provedor escolhido, com o texto que a página mandar. Ela não recebe conversas, memória nem chaves, e o que ela guarda fica neste navegador |
| usa o OpenRouter em uma página publicada | o OpenRouter também recebe o nome do app e o endereço da página |

Ollama e LM Studio rodam no seu computador, então as mensagens não saem dele.

## Aberto como arquivo no aparelho

Quando você abre o `murmelyn.html` com dois cliques, sem servidor, alguns navegadores deixam as outras páginas abertas do mesmo jeito verem o mesmo armazenamento, chaves incluídas. Não abra arquivos HTML de quem você não conhece nesse navegador, ou guarde as chaves no cofre ou só na aba.

## Usando a cópia publicada por outra pessoa

Quem publica um site pode mudar o código a qualquer hora, e um site mal-intencionado poderia copiar a sua chave. Use só endereços de quem você confia. O mais seguro é baixar o `murmelyn.html` deste repositório.

No GitHub Pages, todos os sites da mesma conta dividem o mesmo endereço e, por isso, o mesmo armazenamento. Prefira um endereço só do Murmelyn, como o que o Netlify dá.

## Projetos compartilhados e idiomas

- **Compartilhar um projeto** cria um arquivo, um link ou um código no seu aparelho. Nada é enviado: quem manda adiante é você. O link leva o projeto dentro dele, então quem tiver o link vê o conteúdo.
- **Chaves de API nunca entram.** Conversas só vão se você marcar. O app avisa quando acha algo parecido com senha, telefone ou e-mail.
- **Buscar novidades** na comunidade baixa uma lista do GitHub, que passa a saber o seu endereço de internet, como em qualquer site. Só acontece quando você toca no botão.
- **Traduzir o app com a sua IA** manda os textos do aplicativo para o provedor que você conectou. As suas conversas não vão junto.
- **O tradutor para duas pessoas** manda o que cada um fala para o provedor conectado, e não guarda a conversa.

## LGPD: quem responde pelo quê

A Lei Geral de Proteção de Dados (Lei 13.709/2018) fala de quem decide o que fazer com dados de pessoas. No caso deste app:

| Quem | Papel |
|---|---|
| Quem mantém o projeto | só publica o código. Não recebe dados pessoais pelo app |
| Você, em uso pessoal | cuida das suas próprias conversas |
| Você ou a sua empresa, usando com clientes, alunos, pacientes ou funcionários | decide para que os dados são usados, então responde por eles |
| O provedor de IA ou de voz | recebe o que você envia e trata conforme o contrato e a política dele |
| Quem publica uma cópia do app | responde pelo site que publicou |

**Outro país.** A maioria dos provedores fica fora do Brasil, então enviar uma mensagem também manda os dados dela para outro país. Veja no site do provedor onde ele guarda, por quanto tempo e se usa o conteúdo para treinar modelos. Em planos grátis isso é comum.

**Dados de outras pessoas.** Antes de mandar nome, documento, foto, voz ou conversa de alguém, veja se você tem um motivo previsto na lei, como a permissão da pessoa ou um contrato com ela. Avise, mande só o necessário e tire o que não faz falta.

**Dados sensíveis.** Saúde, religião, opinião política, biometria e dados de crianças e adolescentes pedem cuidado maior. Na dúvida, não mande.

**Gravações.** Peça licença antes de gravar uma reunião, aula ou ligação. O app avisa, mas quem garante é você.

**Crianças e adolescentes.** O app é para maiores de 18 anos. Cada provedor tem a sua idade mínima, e quem cria a chave precisa cumprir.

## Ver, corrigir, levar e apagar

- **Ver e levar:** em Ajustes, Seus dados, você baixa tudo em um arquivo.
- **Corrigir:** conversas, memória, projetos e documentos podem ser editados no app.
- **Apagar:** apague uma conversa no menu dela, ou tudo limpando os dados do site no navegador. Apague também as cópias que você baixou. O que você apaga no app some também do que versões anteriores tinham guardado neste navegador.
- **O que já foi para um provedor** só ele apaga. Peça no site dele, pelo canal de privacidade.

## Se este texto mudar

As mudanças entram no [CHANGELOG.md](CHANGELOG.md), junto com a versão. Dúvidas sobre este texto podem ser abertas como issue, sem dados pessoais. Falhas de segurança vão pelo [SECURITY.md](SECURITY.md).

Este texto explica o funcionamento do app. Não é parecer jurídico.

## English summary

This project has no server and collects nothing. Chats, files and settings stay in your browser, and so do your keys. What you send goes straight to the AI or voice provider you chose, often in another country, under that provider's terms. Some free plans use your content for training. If you use the app with other people's data, you are responsible for having the right to do so, telling them and sending only what is needed. Ask before recording anyone. The app is for people aged 18 or over, and each provider sets its own minimum age. To erase everything, clear this site's data in your browser. For what a provider already received, ask that provider. This is a description of how the app works, not legal advice.

## Python no navegador

Se você permitir, o app baixa o Python de cdn.jsdelivr.net uma vez. Esse servidor vê o pedido de download, não os seus dados. O código roda no seu aparelho, sem internet.
