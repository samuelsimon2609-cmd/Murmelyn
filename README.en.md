<p align="center">
<picture>
<source media="(prefers-color-scheme: dark)" srcset="docs/imagens/capa-escura.png">
<img src="docs/imagens/capa.png" alt="Murmelyn: four different AIs flowing into a single HTML file" width="100%">
</picture>
</p>

<h1 align="center">All your AIs in a single HTML file</h1>

<p align="center">
Free, open source, no sign-up and no backend.<br>
Open the file, paste your API key and chat with DeepSeek, Google Gemini, OpenAI, Claude, Groq and many more.
</p>

<p align="center"><a href="README.md">Português</a> | <strong>English</strong></p>

<p align="center">
<a href="arquivo-unico/murmelyn.html"><img src="https://img.shields.io/badge/Download-murmelyn.html-2f6b4f?style=for-the-badge" alt="Download murmelyn.html"></a>
<a href="#start-in-1-minute"><img src="https://img.shields.io/badge/Start-in_1_minute-171716?style=for-the-badge" alt="Start in 1 minute"></a>
</p>

<p align="center">
<a href="CHANGELOG.md"><img src="https://img.shields.io/badge/version-5.1.0-1f6a68" alt="Version 5.1.0"></a>
<a href="#languages"><img src="https://img.shields.io/badge/languages-14-2f6b4f" alt="14 languages"></a>
<a href="#supported-providers"><img src="https://img.shields.io/badge/providers-20-8a5a1f" alt="20 providers"></a>
<a href="https://github.com/samuelsimon2609-cmd/murmelyn/actions/workflows/testes.yml"><img src="https://github.com/samuelsimon2609-cmd/murmelyn/actions/workflows/testes.yml/badge.svg" alt="Test status"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-55652a" alt="MIT license"></a>
</p>

> [!NOTE]
> **14 languages.** The app opens in your browser's language. English, Spanish and Portuguese cover the whole app. The translations were made with AI and still need native speakers to review them.

---

<details>
<summary><strong>Table of contents</strong></summary>

- [What it is](#what-it-is)
- [A tour in pictures](#a-tour-in-pictures)
- [Start in 1 minute](#start-in-1-minute)
- [How to get an API key](#how-to-get-an-api-key)
- [Features](#features)
  - [Codlyn: the AI that codes with you](#codlyn-the-ai-that-codes-with-you)
  - [Studios](#studios)
  - [Movielyn: videos you can edit](#movielyn-videos-you-can-edit)
  - [Songlyn: songs in tracks](#songlyn-songs-in-tracks)
  - [Podlyn: your texts become a conversation](#podlyn-your-texts-become-a-conversation)
  - [Worldlyn, Screenlyn and Flowlyn](#worldlyn-screenlyn-and-flowlyn)
  - [Left halfway? It pauses](#left-halfway-it-pauses)
  - [For everybody](#for-everybody)
  - [Work: from proposal to receipt](#work-from-proposal-to-receipt)
  - [Charts, slides and documents](#charts-slides-and-documents)
  - [Spreadsheets, boards and animations](#spreadsheets-boards-and-animations)
  - [Agenda, recording and drawing](#agenda-recording-and-drawing)
  - [Languages](#languages)
  - [Project community](#project-community)
  - [Choosing a model](#choosing-a-model)
  - [Side-by-side comparison](#side-by-side-comparison)
  - [Cost counter](#cost-counter)
  - [Ready-made pages with preview](#ready-made-pages-with-preview)
  - [Pages that use AI](#pages-that-use-ai)
  - [Agent team](#agent-team)
  - [Voice](#voice)
  - [Buildlyn: 3D parts to print](#buildlyn-3d-parts-to-print)
  - [Mark to change](#mark-to-change)
  - [3D models and files on the side](#3d-models-and-files-on-the-side)
  - [MCP connections and tools](#mcp-connections-and-tools)
  - [The AI changes the app for you](#the-ai-changes-the-app-for-you)
  - [Assistants, prompts and skills](#assistants-prompts-and-skills)
  - [Memory and projects](#memory-and-projects)
  - [Python in the browser](#python-in-the-browser)
  - [Everyday developer tools](#everyday-developer-tools)
- [Tutorials](#tutorials)
- [Supported providers](#supported-providers)
- [Privacy and security](#privacy-and-security)
- [How it works inside](#how-it-works-inside)
- [Host your own](#host-your-own)
- [Development](#development)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [FAQ](#faq)
- [Project status](#project-status)
- [Roadmap](#roadmap)
- [Contribute](#contribute)
- [License](#license)

</details>

## What it is

Murmelyn is a full AI chat app that fits in **one HTML file of about 8 MB**. No install, no account and no app subscription. You use your own API key and pay only what the provider charges, or nothing if it has a free tier.

| | Murmelyn |
|---|---|
| **Install** | not needed, just open the file |
| **App account** | there isn't one |
| **Project server** | there isn't one. The browser talks straight to the provider |
| **App price** | free and open source |
| **Who charges for usage** | the AI provider, at its own price |
| **Switch AI** | one tap, even in the middle of a chat |
| **Try without a key** | yes, with demo mode |

**In numbers**

| 20 | 14 | 6 | 17 | 12 | 36 | 1 |
|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| AI providers | languages | studios | ready-made tasks | assistants | prompts | single file |

<sub>The 12 assistants are in Portuguese. Other languages come with 8.</sub>

**Who it is for**

- People who want to **get everyday things done** without learning how to write prompts.
- People who want to **make videos, songs and screens** and keep editing after the AI.
- People who **work with clients** and write proposals, invoices and receipts.
- People who want **several AIs** without several subscriptions.
- People who want to **know the cost** of every answer.
- People who need to **compare models** before picking one.
- Developers who want a **plain HTML, CSS and JavaScript** project to study or change.

## A tour in pictures

The studio pictures are real screens. The other drawings illustrate the features. Tap one to jump to its explanation.

| | |
|:---:|:---:|
| <a href="#movielyn-videos-you-can-edit"><img src="docs/imagens/movielyn.png" alt="The Movielyn video editor" width="100%"></a><br><strong>Make videos</strong><br>the AI creates, you edit | <a href="#studios"><img src="docs/imagens/estudios.png" alt="The six studios" width="100%"></a><br><strong>Open a studio</strong><br>video, music, podcast, 3D worlds, screens and flows |
| <a href="#side-by-side-comparison"><img src="docs/imagens/arte-comparar.png" alt="Illustration: one question going to four models" width="100%"></a><br><strong>Compare models</strong><br>one question for up to 4 AIs | <a href="#ready-made-pages-with-preview"><img src="docs/imagens/arte-previa.png" alt="Illustration: a request becoming a finished page" width="100%"></a><br><strong>Create pages</strong><br>with a side preview and download |
| <a href="#choosing-a-model"><img src="docs/imagens/arte-modelos.png" alt="Illustration: a table of models" width="100%"></a><br><strong>Pick a model</strong><br>all of them in one table, with prices | <a href="#cost-counter"><img src="docs/imagens/arte-custos.png" alt="Illustration: spending chart" width="100%"></a><br><strong>Know what you spend</strong><br>per answer, per day and per model |
| <a href="#work-from-proposal-to-receipt"><img src="docs/imagens/arte-trabalho.png" alt="Illustration: proposal, contract, invoice and receipt in sequence" width="100%"></a><br><strong>Serve clients</strong><br>proposal, contract, invoice and receipt | <a href="#agent-team"><img src="docs/imagens/arte-equipe.png" alt="Illustration: a coordinator and three specialists" width="100%"></a><br><strong>Build a team</strong><br>several agents on the same job |
| <a href="#voice"><img src="docs/imagens/arte-voz.png" alt="Illustration: sound waves around the Murmelyn drop" width="100%"></a><br><strong>Talk to it</strong><br>dictation, reading and real time | <a href="#3d-models-and-files-on-the-side"><img src="docs/imagens/arte-tres.png" alt="Illustration: a 3D vase" width="100%"></a><br><strong>Open files on the side</strong><br>3D models, PDF, images and code |

## Start in 1 minute

<img src="docs/imagens/arte-comecar.png" alt="Illustration: download the file, open it with a double click and paste the key" width="100%">

1. **Download** [murmelyn.html](arquivo-unico/murmelyn.html). On the page that opens, use the download icon on the right.
2. **Open** it with a double click, in Chrome or Edge.
3. **Click** **Connect an AI** and paste your key. The app recognizes the provider and tests the key right away.

That's it. Write your first message.

> [!TIP]
> No key yet? Pick **Look around with sample answers**. Answers are samples, but you can walk through the whole app with no key and no internet.

## How to get an API key

An API key is a long password that lets the app talk to the AI on your behalf. You create it on the provider's site, copy it and paste it here.

### Google Gemini: free tier, for work and projects

1. Open [aistudio.google.com/api-keys](https://aistudio.google.com/api-keys) and sign in with your Google account.
2. Accept the terms. Google creates a key for new users. If you don't see one, click **Create API key**.
3. Copy the key.
4. In Murmelyn, click **Connect an AI** and paste it.

> [!NOTE]
> [Google says](https://ai.google.dev/gemini-api/terms) this API is for professional use by people 18 and over, not for consumer use. In Europe, the United Kingdom and Switzerland, use the paid plan. The app asks you to confirm before the first key. The free tier has limits and covers only some models. On it, [Google uses what you send to improve its products](https://ai.google.dev/gemini-api/docs/pricing). Don't send anything confidential.

### DeepSeek: pay as you go, costs cents

1. Create an account at [platform.deepseek.com](https://platform.deepseek.com).
2. Add a small amount of credit. Without credit, the key won't answer.
3. Open [API keys](https://platform.deepseek.com/api_keys), create a key and copy it right away.
4. In Murmelyn, click **Connect an AI** and paste it.

[Official prices](https://api-docs.deepseek.com/quick_start/pricing) change with the time of day: off-peak costs half.

### Other providers

The steps are always the same: sign in, create a key, paste it. The app shows the right link for each one. [OpenRouter](https://openrouter.ai/keys) is handy for testing, because one key gives access to models from many companies, some of them free.

### Three key habits

- Create **a key just for Murmelyn**. If anything goes wrong, delete only that one.
- Set a **spending limit** on the provider's site, besides the one in the app.
- **Never publish the key** in a screenshot, video, code or issue.

## Features

### Codlyn: the AI that codes with you

Codlyn works in your project folder: it reads files, plans, edits, runs commands and checks the result. Switch between **Chat**, **Codlyn** and **Buildlyn** with the control above the message field on the home screen, or with `Alt C`.

- **You decide how much it can do:** ask first, edit directly, plan only or don't ask.
- **Live:** a panel with the current step, the tasks, each agent at work and a timeline.
- **Agents you can edit:** Explorer, Reviewer, Tester, Builder and your own. You choose the instructions, the model and what each one can do. Up to four work at once, and you can send a note to one or stop just that one.
- **Changes:** see line by line what changed and undo one file or all of them.
- **Go back:** returns the files to where they were at a given message.
- **Project instructions:** reads `CODLYN.md`, `AGENTS.md` or `CLAUDE.md`. Use `/` for commands and `@` for files and agents.
- **Terminal:** run `codlyn-ponte.mjs` on your computer with Node and paste the code it shows.

> [!WARNING]
> Commands run on your computer with your permissions. Read each one before allowing it and keep a copy of the project.

Editing straight in the folder works in desktop Chrome and Edge, or in other browsers with the bridge on.

#### Long jobs

| Command | What it does |
| --- | --- |
| `/objetivo all tests pass` | keeps going until there is proof. Stops after 25 rounds, or 3 in a row without using a tool |
| `/repetir 10m run the tests` | sends the same request every so often, with the app open |
| `/ganchos` | runs one command after each edit and another before finishing |
| `/revisar`, `/seguranca`, `/checar` | show a list of problems, with Fix on each one |
| `# always use two spaces` | saves the rule in CODLYN.md, without calling the AI |

#### Shopp

Shopp is the mascot that lives on top of the text box. He reacts to what Codlyn is doing and plays with you: poke him, pet him, pull his hair, drag and drop him. Hold, or right-click, to play ball, feed him a bug or change his outfit. It all runs on the device, without calling the AI. To hide him: Settings, Shopp.

### Studios

<img src="docs/imagens/estudios.png" alt="The Studios screen, with Movielyn, Songlyn, Podlyn, Worldlyn, Screenlyn and Flowlyn" width="100%">

Six places to make more than text. Open **More > Studios**. Each one has ready examples that open without a key, and saves your work in this browser. The screenshots show the Portuguese version; the studios are also in English and Spanish.

| Studio | You ask for | You get | Download as |
|---|---|---|---|
| [**Movielyn**](#movielyn-videos-you-can-edit) | a video idea | animated scenes in a full editor | MP4, PNG, SRT and WAV |
| [**Songlyn**](#songlyn-songs-in-tracks) | a mood or style | a song in tracks, with every note editable | WAV and MIDI |
| [**Podlyn**](#podlyn-your-texts-become-a-conversation) | a topic or files | a conversation between two hosts | WAV and text |
| [**Worldlyn**](#worldlyn-screenlyn-and-flowlyn) | a place | a 3D world to walk, fly through and take to your game | GLB, ZIP, HTML, video and photo |
| [**Screenlyn**](#worldlyn-screenlyn-and-flowlyn) | an app | linked screens, ready to try | HTML |
| [**Flowlyn**](#worldlyn-screenlyn-and-flowlyn) | a task you repeat | a mini app with fields and steps | |

**Each studio has its own AI.** Before creating, choose the model, reasoning, creativity and web search. The studio remembers your choice, and one button applies the same settings to all of them. Inside the editor, they sit in the bar where you ask for changes.

<img src="docs/imagens/estudio-ia.png" alt="Songlyn AI settings: model, reasoning, creativity and web search" width="100%">

**The home background changes with the mode.** The Chat leaf folds into a command prompt in Codlyn and into a measured block in Buildlyn.

| Codlyn | Buildlyn |
|---|---|
| <img src="docs/imagens/inicio-codlyn.png" alt="Home screen in Codlyn, with a command prompt in the background" width="100%"> | <img src="docs/imagens/inicio-buildlyn.png" alt="Home screen in Buildlyn, with a block and its measurements in the background" width="100%"> |


### Movielyn: videos you can edit

<img src="docs/imagens/movielyn.png" alt="The Movielyn editor with the bee circled, the timeline and the color panel" width="100%">

Describe the video and the AI builds the scenes. After that, everything is yours to change.

- **Circle to ask:** select or circle elements on the frame and write the change. Only those change.
- **Edit by hand:** drag, rotate, resize, trim and split scenes, draw, and set the path of each element.
- **Sound:** music made to fit the video, 22 effects, narration, microphone recording and your own files.
- **Captions:** nine styles, with the spoken word highlighted, and an SRT file.
- **Your photos and videos** become elements, with trim, fit and volume.
- **Formats:** landscape, vertical, square and portrait, up to 4K and 60 frames per second.

> [!NOTE]
> Movielyn makes **animation** from text, drawings, charts and your media. It does not generate realistic footage. The browser voice only plays in the preview: to have it in the file, record yours or turn on another voice in **Settings, Voice**. Where the browser can't record AAC, the MP4 sound is saved in Opus, which some older players can't open.

### Songlyn: songs in tracks

<img src="docs/imagens/songlyn.png" alt="Songlyn with guitar, flute, bass line and rhythm tracks and the notes on a grid" width="100%">

- **Ask for a song** by mood, or start from an example.
- **Change it note by note** on the grid, with volume, mute and solo on every track.
- **Ask for tweaks:** "happier", "drop the drums from the intro".
- **Take it with you** as WAV, or as MIDI to open in another music program.

The sound is made on your device. Songlyn does not sing.

### Podlyn: your texts become a conversation

<img src="docs/imagens/podlyn.png" alt="Podlyn with two hosts and the script on the side" width="100%">

- **A topic or your files** become an episode with two hosts.
- **Four styles:** chat, light lesson, debate or interview, from 3 to 10 minutes.
- **Join in:** stop, ask, and they answer before moving on.
- **Editable script,** line by line.

To download the audio you need a voice that can be recorded. The free realistic voice works.

### Worldlyn, Screenlyn and Flowlyn

**Take the map to your game.** Every Worldlyn map leaves the app in two ways:

- **Download:** the map as GLB, for Godot, Unity, Unreal and Blender. A ZIP package, with collisions, secrets, starting point and code for web games. Or an HTML page you can already walk in.
- **Put in game:** choose your game folder, and the app saves the map in the right place and opens Codlyn with the request written. The AI reads your code and fits the map in, with your approval. You can also start a new game on the map.

| | |
|:---:|:---:|
| <img src="docs/imagens/worldlyn.png" alt="Worldlyn with a house on an island at dusk" width="100%"><br><strong>Worldlyn</strong><br>describe a place, walk, fly, change the time of day and find the secrets | <img src="docs/imagens/screenlyn.png" alt="Screenlyn with three screens of a bakery delivery app" width="100%"><br><strong>Screenlyn</strong><br>the screens of an app on a board, with editable style and a tap-through test |
| <img src="docs/imagens/flowlyn.png" alt="Flowlyn with fields and AI requests linked in sequence" width="100%"><br><strong>Flowlyn</strong><br>a repeated task becomes a mini app, with steps you link and edit | |

### Left halfway? It pauses

| How you opened it | What happens if you close it |
|---|---|
| Hosted over `https` | the answer keeps arriving for about 5 minutes, with any AI, while the browser stays open |
| Local file, with OpenAI | OpenAI finishes it, and the app fetches it when you open again |
| Local file, with another AI | the app keeps what arrived and pauses |

Codlyn and Buildlyn work stops at the step it was on. When you come back, tap **Continue where it stopped** or write "continue". Until you ask, nothing is spent. The options are in **Settings, Chat**.

### For everybody

The **Everyday** screen has 17 ready tasks. Pick one, answer two or three questions, and the app writes the request for the AI.

| For | Examples |
|---|---|
| **Sorting things out** | understand a bill or contract, check if a message looks like a scam, complain and ask for your money back |
| **Writing** | a difficult message, your CV, a text to promote your business |
| **Studying** | a simple explanation, flashcards, a test before the exam, help with a child's homework |
| **Home and money** | a weekly menu with a shopping list, the month's bills, a to-do list |
| **Going out and taking care** | get ready for a doctor's appointment, plan a trip, talk to someone in another language |

- **Answers you can use:** checklists that stay saved, cards to flip and tests with a score.
- **Translator for two people:** each one speaks their own language, and the app writes and reads the translation.
- **Easy mode:** big text and buttons and less on the screen. There is also high contrast and reading every answer aloud.

### Work: from proposal to receipt

<img src="docs/imagens/arte-trabalho.png" alt="Illustration: a proposal becomes a contract, then an invoice and, once paid, a receipt" width="100%">

**More > Work** holds the documents you hand to a client, with your brand on them.

| You need | The app does |
|---|---|
| **Proposal** | items, discount, total and expiry date. The AI drafts it from your request and does not make up prices |
| **Contract** | a simple template in plain language, filled in from the approved proposal |
| **Invoice** | due date, how to pay and a warning for what is overdue |
| **Receipt** | created from the paid invoice |
| **Batch table** | the same questions for many files, with the passage behind each answer and an Excel download |

- **All linked:** an approved proposal becomes an invoice, and a paid invoice becomes a receipt, with nothing to retype.
- **Follow-up:** the screen adds up what is waiting for a reply, to receive and overdue, and sets reminders in the agenda.
- **My brand:** logo, color, contact and your way of writing, in Word and PDF.
- **Checked sources:** the answer shows which file it used. The app looks for the passage in the text and warns you when it can't find it.
- **Check before delivering:** the AI points out sums that don't add up, blank fields and vague promises.
- **Requests in steps:** separate them with a line containing only `>>>`, and each step uses the previous answer.

> The app sends nothing by itself, takes no payments and signs no documents. The contract is a template, not legal advice, and the receipt does not replace an official tax invoice.

### Charts, slides and documents

<img src="docs/imagens/arte-graficos.png" alt="Illustration: a chart, a slide and a document made in the chat" width="100%">

Ask "make a chart of this" or "build a presentation" and the result shows up in the chat, ready to use.

| You ask for | You get | Download as |
|---|---|---|
| **Chart** | bars, line, area or donut, with values on hover and the table behind it | PNG, SVG and Excel |
| **Diagram** | flowchart, sequence, mind map or timeline | PNG and SVG |
| **Slides** | a deck with four looks, full screen, notes and a timer | PowerPoint and PDF |
| **Document** | an editor with preview, versions and AI help on the passage you select | Word, PDF and Markdown |

Everything you create or send shows up by itself in the **Library**, with search and filters.

### Spreadsheets, boards and animations

- **Spreadsheets:** formulas such as `=SUM(B2:B9)`, tabs, charts, a dashboard and Excel both ways.
- **Boards:** notes, boxes and arrows to sort out ideas, with the AI helping to group them.
- **Animations:** short videos made of text and numbers, downloaded from the browser.
- **Cards in the chat:** recipe, travel itinerary, comparison, ready-to-send message, translation and weather.

### Agenda, recording and drawing

- **Agenda:** ask for a reminder, or leave a request for the AI to do at a set time, once or every day. The app must be open in a tab. If the time has passed, it asks before spending.
- **Record and summarize:** record a meeting or class and get the transcript and summary in a document, with the time of each part. It also works with an audio file you already have, such as a voice message. It uses your Groq or Gemini key to understand speech. Ask everyone for permission before recording.
- **Draw:** sketch something, or mark up an image with arrows, before sending it to the AI.
- **Improve the request:** the AI rewrites what you typed, and one tap brings your text back.
- **Side question:** ask something without mixing it into the chat.
- **New subject from here on:** the AI stops reading what came before, which also costs less.

### Languages

<img src="docs/imagens/arte-idiomas.png" alt="Hello written in the 14 languages of the app" width="100%">

The app opens in your browser's language. If it doesn't have yours, it uses the next one on your list and, in the end, English. To change it: **Settings, Language and ease of use**.

| How much is translated | Languages |
|---|---|
| **The whole app** | Portuguese, English and Spanish |
| **Menus and main screens** | Chinese, Hindi, Arabic, French, Russian, Indonesian, German, Japanese, Turkish, Korean and Italian |

> **The translations were made with AI and haven't been reviewed by native speakers yet.** Found a mistake? [Tell us here](https://github.com/samuelsimon2609-cmd/murmelyn/issues/new/choose), no coding needed.

In the second group, what is missing appears in English. You can have the AI you connected complete the translation, or create one for another language. It stays in your browser, and you can download the file and send it to the project.

### Project community

A project keeps instructions, assistants, prompts, skills and files on one subject. Now you can pass it on:

- **Share** by file, link or code. You tick what goes along. API keys never go, and the app warns you if something looks like a password.
- **Open** someone else's project and see everything inside before accepting. Nothing runs and no setting changes by itself.
- **Gallery:** 6 projects come with the app. New ones arrive through the [`comunidade/`](comunidade) folder, reviewed in pull requests, and the **Check for new ones** button shows them.

There are no accounts, followers or server in between. Want your project in the gallery? See [how to send it](comunidade/LEIA-ME.md#in-english).

### Choosing a model

<img src="docs/imagens/arte-modelos.png" alt="Illustration: a table with providers on the side, one model per row and one of them selected" width="100%">

Every model from the providers you connected sits in a single table.

- **One line per model**, with columns for what it can do (see images, read PDF, think, search the web), context and price.
- **On the side**, your providers, favorites and recents, each with its count.
- **Sort** by price, context or name by tapping the column title, filter and search.
- **Details** open under the line. The price says where it came from: checked on the provider's site on a given day, given by the provider's own list, or not confirmed.

**Automatic:** pick a cheap model and a strong one. Simple questions go to the first. Code, analysis and long requests go to the second. The decision is a simple calculation on your device, so it can be wrong: the answer shows which one replied, why, and one tap redoes it with the other.

**Backup:** if the current model hits its limit, goes down or runs out of credit, the same message goes to the backup you chose, with a notice. If it belongs to another company, the chat is sent to that company.

Both are off by default. Find them under **Automatic**, inside the model window.

### Side-by-side comparison

<img src="docs/imagens/arte-comparar.png" alt="Illustration: one question going to four models, with one answer picked" width="100%">

Which AI answers **your** questions best? Send the same message to 2, 3 or 4 models and watch the answers arrive together.

- **Blind mode:** hide the names and vote for the best answer without knowing who wrote it.
- **Personal ranking:** your votes become a ranking of the models that work for you.
- **Judge:** ask another model to grade the answers.
- **Merge:** turn the best parts into one answer.
- **Continue:** pick one and carry on the chat from it.

Every model really answers, so each one charges its share.

### Cost counter

<img src="docs/imagens/arte-custos.png" alt="Illustration: spending per day with a limit line, and spending per model" width="100%">

The price shows under each answer, in US dollars, with the tokens used. The **Usage and costs** screen adds it up per day, per model and per chat.

- **Limits:** set a daily and a monthly amount. The app warns you when you get close and can ask before going over.
- **Spreadsheet:** export everything as CSV.

Values are **estimates** based on each model's published price. The provider's bill is the one that counts.

### Ready-made pages with preview

<img src="docs/imagens/arte-previa.png" alt="Illustration: a request in the chat becoming a finished page on the side" width="100%">

Ask for "a website for a bakery" and watch the page appear next to the chat.

- **Versions:** each change becomes a version you can go back to.
- **Sizes:** check it on phone, tablet and computer.
- **Code in plain sight:** edit it yourself, see what changed and save it as a version. If the page breaks, one tap asks for a fix.
- **The right download:** the button on top gives you an `.html`, a `.zip` with separate files, or the program's own extension.
- **Word and Excel:** the AI also delivers `.docx` and `.xlsx` files.

Pages run isolated from the app. They can't read your keys or chats.

### Pages that use AI

<img src="docs/imagens/arte-paginas-ia.png" alt="Illustration: a quiz exchanging messages with the AI, which asks for permission first" width="100%">

The page the AI creates can also talk to the AI: a quiz on any topic, interview practice, a story where you choose the path. Start in **Creations > Create app with AI** or ask "create an app with AI that...".

- **It asks first**, before the first request, and says which model it will use.
- **It has a limit:** 30 requests per permission, one at a time, with the count and a stop button on screen.
- **It cannot see** your chats, memory or keys. What it saves is kept apart, in this browser.

Inside the page there is one simple object:

```js
const answer = await ia.perguntar('Write 5 questions about cats', { json: true }); // ask
await ia.guardar('best', 7);                                                        // save
const best = await ia.ler('best');                                                  // read
```

Outside Murmelyn this object does not exist, so a downloaded page does not talk to the AI.

### Agent team

<img src="docs/imagens/arte-equipe.png" alt="Illustration: a coordinator splitting work among three specialists that merge into one result" width="100%">

For a big job, one model coordinates while specialists work at the same time. A reviewer criticizes, and everything becomes one answer.

| Ready-made team | What it does |
|---|---|
| Build a website | research, copy, design and page code |
| Study a subject | explanation, examples, exercises and common doubts |
| Plan a project | scope, steps with deadlines, costs and risks |
| Review a text | grammar, clarity and a reader's eye |
| Ideas and critique | ideas from different sides and someone to knock down the weak ones |
| Research and summarize | facts, context, the other side and what is uncertain |

You see the plan and a cost estimate first, follow each agent live, and can pause, dismiss a specialist or jump to the result.

### Voice

<img src="docs/imagens/arte-voz.png" alt="Illustration: sound waves going in and out of the Murmelyn drop" width="100%">

| Mode | How it works |
|---|---|
| **Dictation** | you talk, the text shows up in the field |
| **Reading** | the app reads the answer out loud |
| **Economy conversation** | speech recognition and reading work with any text model |
| **Real time** | the AI itself listens and talks, with Gemini, OpenAI or Grok |

You can interrupt it mid-sentence, like in a normal conversation. The microphone asks for your permission. On phones, it needs the page to be hosted over `https`.

**Free realistic voice:** download it once (420 MB) and use ten voices on your own device, with no key and no limit. You can adjust speed, pitch, volume and quality. It is the Supertonic 3 model, with [its own rules of use](TERMOS.md).

### Buildlyn: 3D parts to print

Describe an object, such as "a wall mount for headphones", and it is modeled in 3D in front of you.

- **Adjust the measurements** on the part itself or with the controls, without spending a request.
- **Mark what to change:** tap a point or circle an area and say what you want there.
- **Checks:** whether it fits the bed, has loose pieces, needs supports and how much material it takes.
- **See inside** and watch the print layer by layer.
- **Download** as STL, 3MF or GLB, or save the project to change later.

Twelve ready-made parts work without AI. Check measurements and strength before using a part.

### Mark to change

The **Mark** button shows up on 3D parts, pages, images, charts and slides. Tap points or circle an area, and the AI gets the picture with the numbers and what is in each spot.

### 3D models and files on the side

<img src="docs/imagens/arte-tres.png" alt="Illustration: a 3D vase being rotated, with view buttons on the side" width="100%">

Open a file next to the chat: rotate, zoom and go full screen.

- **3D:** GLB, GLTF, STL, OBJ, PLY, FBX and 3MF, with measurements, wireframe and animations. Exports STL, GLB and PNG.
- **Documents:** PDF, text and code. Word and Excel can be attached to a message.
- **Media:** images with zoom, video, audio and fonts.
- **Ask about the model:** the app sends a picture and the measurements to the AI.

Great for checking a part before 3D printing it. GLB files compressed with Draco and KTX2 textures don't open yet.

### MCP connections and tools

[MCP](https://modelcontextprotocol.io) is an open standard that gives tools to AIs. Connect a server in **Settings, Connections**.

- **You approve:** before each action, the app shows what will happen and waits for **Allow**.
- **Tools included:** run JavaScript in an isolated space, call public APIs, create files, show a plan and ask questions with options.
- **Project folder:** in Chrome and Edge on a computer, the AI reads and edits files in a folder of yours, with a diff on screen and an undo button.

<details>
<summary><strong>What works and what doesn't with MCP in a browser</strong></summary>

| Server type | Works? |
|---|---|
| By address (Streamable HTTP) that accepts web pages, with or without a token | yes |
| By command on your computer (stdio) | with a bridge. The app writes the command for you to paste in the terminal |
| Login window only (OAuth) | no |
| Blocks browsers (CORS) | no |

</details>

### The AI changes the app for you

Turn on **AI controls the app** in the plus menu and just ask: *"use the dark theme and make the text bigger"*.

- Simple changes happen right away, with an undo button.
- Sensitive ones, such as keys, spending and deleting, wait for your **Allow**.
- The AI **never sees** the value of your keys and passwords. It opens the right field and you paste.
- If the chat has an outside file or web page, everything asks first, so a malicious text can't change the app by itself.

It is off by default and needs a model that supports tools.

### Assistants, prompts and skills

- **8 ready assistants,** such as Private tutor, Writing help, Code buddy, Language practice and Translator. Create your own too. Portuguese has its own set of 12.
- **15 ready prompts** (36 in Portuguese) with blanks to fill in. Type `/` in the chat.
- **Skills:** save the steps of a task, and the AI uses them when the subject comes up. Accepts `SKILL.md` files.
- **Answer styles:** short, detailed, easy, formal, or one made from a text of yours.

### Memory and projects

- **Memory:** the app remembers what you tell it to. You can see, edit and delete each memory.
- **Projects:** group chats, files and instructions about one subject. Each project can have its own memory.
- **Organization:** pin, archive, tag and search all chats.
- **Temporary chat:** nothing is kept after you leave it.
- **Moving in:** import chats from ChatGPT, Claude and Gemini using their export files.

### Python in the browser

Ask for a calculation, an analysis or a chart, and the AI writes and runs Python on your device, with pandas, numpy and matplotlib. The first time, the app asks before downloading Python (about 31 MB). The code runs isolated and offline. You can delete the download in Settings.

### Everyday developer tools

The **Workshop** has six benches that use no tokens:

| Bench | What for |
|---|---|
| HTTP request | test an API, with cURL and `fetch` ready |
| JSON | format, minify and validate |
| Regular expression | test and see the matches |
| Compare | see the difference between two texts |
| Convert | Base64, URL, JWT, hashes, dates and UUIDs |
| Colors and sizes | check contrast, generate tones and fluid type |

## Tutorials

<details>
<summary><strong>1. Build a website and download it</strong></summary>

1. In a new chat, write the request with real data: name, address, hours, phone and what you sell.
2. The preview opens on the side. Ask for changes in short sentences, like "make it green" or "add a WhatsApp button".
3. Switch the screen size to see it on a phone.
4. Click **Download** on top.

Tip: the more real data you give, the less generic the page looks.

</details>

<details>
<summary><strong>2. Find out which model is worth your money</strong></summary>

1. Click the plus button and pick **Compare models**.
2. Choose 2 to 4 models, ideally a cheap one and an expensive one.
3. Turn on the option to hide names and send a question you would really ask.
4. Vote for the best. Repeat with different questions.
5. Look at the ranking and the prices. The cheap one is often enough for daily use.

</details>

<details>
<summary><strong>3. Set a spending limit</strong></summary>

1. Open **Settings, Spending limits**.
2. Set a daily and a monthly amount, in US dollars.
3. Choose whether the app must ask before going over.
4. To be safe, set a limit on the provider's site as well. The app's limit only covers what you do in it.

</details>

<details>
<summary><strong>4. Go offline with Ollama or LM Studio</strong></summary>

1. Install [Ollama](https://ollama.com/download) or [LM Studio](https://lmstudio.ai/download) and download a model.
2. In Murmelyn, open **Connect an AI** and pick the program.
3. If the connection is refused, the app shows how to allow the page, because these programs block browsers by default.

Messages don't leave your computer. Speed depends on your graphics card and memory.

</details>

<details>
<summary><strong>5. Move everything to another device</strong></summary>

1. Open **Settings, Saving** and click **Download** next to "Download my data".
2. To take your keys along, tick the option and create a password.
3. Send the file to the other device.
4. There, open the same screen and pick **Load on the other device**.

</details>

<details>
<summary><strong>6. Connect an MCP server</strong></summary>

1. Open **Settings, Connections** and click **Add MCP server**.
2. Paste the address the service gives for MCP, and the token if it needs one.
3. Click **Connect**. The tools show up in a list, and you can turn off the ones you don't want.
4. Ask for something in the chat and check each action before allowing it.

For a server running on your computer, use **Server on this computer**: the screen writes the command.

</details>

<details>
<summary><strong>7. Protect your keys with a password</strong></summary>

1. Open **Settings, Vault** and create a strong password.
2. Keys are now encrypted in this browser.
3. Choose how long until the vault locks itself.

Keep the password safe. There is no recovery: without it, you create new keys at the providers.

</details>

## Supported providers

| Provider | Web search | Voice | Makes images | Notes |
|---|:---:|:---:|:---:|---|
| **DeepSeek** | yes | listen | | pay as you go |
| **Google Gemini** | yes | real time | yes | free tier with limits |
| **OpenAI** | yes | real time | yes | pay as you go |
| **Anthropic (Claude)** | yes | | | pay as you go |
| **OpenRouter** | yes | listen and speak | yes | one key for many models, some free |
| **Groq** | | listen | | has a free tier with limits |
| **Mistral** | yes | listen and speak | | |
| **xAI (Grok)** | yes | real time | | may block web pages |
| **Cohere** | | | | free trial key |
| **Qwen (Alibaba)** | | | | |
| **Z.ai (GLM)** | | | | direct access may fail |
| **Moonshot (Kimi)** | | | | |
| **Cerebras** | | | | |
| **Together AI** | | | | |
| **Fireworks** | | | | |
| **Hugging Face** | | | | |
| **NVIDIA** | | | | blocks browsers, needs your own proxy |
| **SambaNova** | | | | usually blocks browsers |
| **Ollama** | | | | on your computer, offline |
| **LM Studio** | | | | on your computer, offline |

**Another server?** Enter the address of any service compatible with the OpenAI, Anthropic or Gemini APIs.

The table shows what the app's code can use on each provider. Plans, prices and models change all the time, so check the official site. If something is off, [tell us](https://github.com/samuelsimon2609-cmd/murmelyn/issues/new/choose).

## Privacy and security

<img src="docs/imagens/arte-privado.png" alt="Illustration: the key inside the browser going straight to the provider, with no server in between" width="100%">

> [!IMPORTANT]
> **Your key stays in your browser.** This project has no server, no accounts and collects nothing. The key leaves only for the provider you chose, because that is who answers. This does not make the app fail-proof: read the notes below.

| What you do | Where it goes |
|---|---|
| Send a message or a file | to the chosen provider. Its privacy policy applies |
| Dictate with the browser's recognition | to the browser's voice service, such as Google's in Chrome |
| Use a voice service | to that service |
| Turn on web search | to the provider, which does the search |
| Connect an MCP server | to it, with whatever the AI sends |
| Use Ollama or LM Studio | it doesn't leave your computer |

**What you should know**

- **Chats stay in this browser** and don't sync by themselves. Clearing browser data erases everything. Download a copy now and then, or turn on automatic backup.
- **Keys are not encrypted** until you create the vault. On a shared computer, use the vault or keep the key only in the open tab.
- **Opened as a file on your device,** another HTML page opened the same way may share the same storage in some browsers. Don't open HTML from strangers there, or use the vault.
- **Pages made by the AI** can't read your data, but they can reach the internet.
- **On a site hosted by someone else,** the owner can change the code. Paste your key only at an address you trust, or download the file from here.

**Data protection in one line:** this project never receives your data, but providers receive what you send, often in another country. If you use the app with data about clients, students or patients, you are responsible for it. Check your legal basis, tell people and send only what is needed.

Details are in [PRIVACIDADE.md](PRIVACIDADE.md) (Portuguese, with an English summary). Found a vulnerability? See [SECURITY.md](SECURITY.md).

## How it works inside

```mermaid
flowchart LR
  V([You]) --> A
  subgraph N [Your browser]
    A[Murmelyn<br>one HTML file]
    K[(Keys and chats)]
    A <--> K
  end
  A -- message and key --> P[AI provider<br>you chose]
  P -- answer --> A
  A -. only if you connect it .-> M[MCP server]
```

When you send a message:

1. The **engine** gathers your text, files, instructions and the earlier messages.
2. The **provider family** translates it to that API's format. There are four: OpenAI, Anthropic, Gemini and compatible.
3. The answer streams in and shows up as it is written.
4. If the model asks for a tool, the app asks you, runs it and returns the result.
5. The **counter** adds up tokens and cost, and the chat is saved in the browser.

**Design choices**

- **No framework:** plain JavaScript in classic scripts, so it opens with a double click.
- **Nothing loaded from outside:** fonts, icons and libraries are inside the file.
- **Accessible:** a minimum 4.5:1 contrast checked by a test, keyboard use and "reduce motion" support.
- **Works offline:** hosted over `https`, it can be installed as an app.

## Host your own

Murmelyn is a static site: hosting it means copying the folder. Get the code from **Code > Download ZIP** at the top of this page and extract it.

| Where | How |
|---|---|
| **Netlify, drag and drop** | drop the extracted folder at [app.netlify.com/drop](https://app.netlify.com/drop) |
| **Vercel or Cloudflare Pages** | import the repository. There is no build, and the output folder is the root |
| **GitHub Pages** | works, but all your sites there share the same storage. Prefer an address just for Murmelyn |
| **Your server** | copy the folder. It is all static files |

Never put your key in the published files. Each visitor uses their own key.

## Development

To change something, open `index.html` and edit. Node is only for the tests and for building the single file. Code names and comments are in Portuguese. Issues and pull requests in English are welcome.

```bash
git clone https://github.com/samuelsimon2609-cmd/murmelyn.git
cd murmelyn
npm install        # once, only for the tests
npm test           # runs all tests
npm run montar     # builds arquivo-unico/murmelyn.html and the zip
npm run conferir   # opens the built file and runs a test chat
```

```text
murmelyn/
├── index.html               the page
├── arquivo-unico/           the murmelyn.html ready to download
├── css/
│   ├── tokens.css           colors, type and animation timing
│   └── funcoes/             styles for each feature
├── js/
│   ├── nucleo.js            the core that connects the parts
│   ├── motor.js             sends, receives and runs the chat
│   ├── provedores/          the connection to each AI
│   ├── estudios/            Movielyn, Songlyn, Podlyn, Worldlyn, Screenlyn and Flowlyn
│   ├── voz/                 dictation, reading and real time
│   ├── funcoes/             one file per feature
│   └── lib/                 third-party libraries
├── docs/imagens/            the pictures on this page
├── teste/                   tests with simulated browser and providers
├── ferramentas/             builds the single file
└── DESIGN.md                colors, sizes and animations
```

<details>
<summary><strong>Example: add a command</strong></summary>

Create `js/funcoes/ola.js` and load it at the end of `index.html`, next to the others:

```js
'use strict';
(function (CA) {
  CA.comandos.registrar({
    id: 'ola',
    nome: 'Say hello',
    icone: 'conversa',
    grupo: 'Geral',
    fazer: () => CA.ui.aviso('Hello!', { tipo: 'ok' })
  });
})(window.CA);
```

Open the page, press `Ctrl K` and search for "Say hello". Settings, screens, buttons and AI tools register the same way.

</details>

## Keyboard shortcuts

On a Mac, use `⌘` instead of `Ctrl`. You can change them all in **Settings, Shortcuts**.

| Action | Shortcut |
|---|---|
| Search everything | `Ctrl K` |
| New chat | `Ctrl Shift O` |
| Temporary chat | `Alt T` |
| Switch model | `Ctrl Shift M` |
| Switch between Chat, Codlyn and Buildlyn | `Alt C` |
| Talk by voice | `Alt V` |
| Dictate | `Alt R` |
| Stop the answer | `Ctrl .` |
| Copy the last answer | `Ctrl Shift C` |
| Search chats | `Ctrl Shift F` |
| Improve the request | `Alt M` |
| Side question | `Alt P` |
| Light and dark | `Alt L` |
| See all shortcuts | `Ctrl /` |

## FAQ

<details>
<summary><strong>Is it really free?</strong></summary>

Murmelyn is. The AIs belong to other companies, each with its own price. Google Gemini, Groq and OpenRouter have free options with limits. Ollama and LM Studio run on your computer and don't charge per message.

</details>

<details>
<summary><strong>Does my ChatGPT, Claude or Gemini subscription work?</strong></summary>

No. Subscriptions cover those companies' own apps. The API is a separate, pay-as-you-go service with its own key.

</details>

<details>
<summary><strong>Can you see my key or my chats?</strong></summary>

No. There is no project server to receive anything, and the code is here for anyone to check. The provider you pick receives the messages, because it answers them.

</details>

<details>
<summary><strong>Does it work on phones?</strong></summary>

The layout was made for phones and computers. A copy hosted over `https` works best, because the microphone doesn't work in a file opened straight from the phone. We still need more people testing on different devices.

</details>

<details>
<summary><strong>Why won't a provider connect?</strong></summary>

The usual reasons are a half-copied key, an account with no credit, or a provider that blocks web pages (CORS). The app tells you which one. For the last one, use the same model through OpenRouter or set up your own proxy.

</details>

<details>
<summary><strong>My chats are gone. What happened?</strong></summary>

They live in the browser. They disappear if you clear browsing data, use a private window, or switch browser or device. Turn on automatic backup in **Settings, Saving**.

</details>

<details>
<summary><strong>How do I update?</strong></summary>

Download the new file and use it in place of the old one. In Firefox and Safari, keep the same folder and file name. In any browser, download a copy of your data first.

**Have chats from version 1.9 or older?** In Chrome, Edge and the website they move to the new version by themselves. In Firefox and Safari, a file with another name opens empty: download a copy in the old file and load it in the new one, under **Settings > Data**.

</details>

<details>
<summary><strong>Can I use it at work or sell a service with it?</strong></summary>

Murmelyn's code is MIT, so yes, as long as you keep the license notice. The libraries have their own licenses: read [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

</details>

## Project status

This project is **new**, and it is better to say so upfront.

| Part | Status |
|---|---|
| App features | covered by automated tests with a **simulated** browser and providers |
| Reading STL, GLB and OBJ | checked with sample files |
| Real keys on each provider | needs testers |
| Voice on real devices | needs testers |
| Different phones and touch gestures | needs testers |
| Recording meetings and classes | needs testers |
| Slides opened in PowerPoint | checked in LibreOffice, PowerPoint itself still untested |
| Proposals and contracts in Word | checked in LibreOffice, Word itself still untested |
| FBX and 3MF models | needs testers |
| Codlyn, agents, pausing and Buildlyn | tested with a simulated AI, real keys still needed |
| Studios | tested in a real browser with a simulated AI, real keys and more phones still needed |
| Realistic voice | needs testers on different devices |
| Translations | made with AI, not reviewed by native speakers yet |

Tried it? [Tell us how it went](https://github.com/samuelsimon2609-cmd/murmelyn/issues/new/choose), even if everything worked.

## Roadmap

Open ideas, with no promised dates. Vote with a 👍 on the issue or suggest another one.

- [ ] Translations reviewed by native speakers
- [ ] Maps and more chart types
- [ ] Draco-compressed GLB models

Past changes are in [CHANGELOG.md](CHANGELOG.md).

## Contribute

You don't need to know how to code:

- **Test** a provider or a device and report back.
- **Fix a translation** or bring a new language.
- **Send a project** to the community gallery.
- **Point out** a confusing text or an old price.
- **Code** a fix or a feature.

Start with [CONTRIBUTING.md](CONTRIBUTING.md) and follow the [code of conduct](CODE_OF_CONDUCT.md).

If Murmelyn was useful to you, **leave a star**. That is how other people find it.

## License

Murmelyn's code is [MIT](LICENSE), by **Samuel Simon de Mello**. Bundled libraries keep their own licenses, listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

Murmelyn is independent. It is not made, endorsed or approved by Anthropic, Google, OpenAI, DeepSeek or any other company mentioned. Trademarks belong to their owners and are used only to say what the app works with.

AI can be wrong. Answers do not replace a doctor, lawyer, accountant or other professional, and the contract templates are only a starting point.

The app is for people aged 18 or over. What you are responsible for is in [TERMOS.md](TERMOS.md) (Portuguese).

<p align="right"><a href="#all-your-ais-in-a-single-html-file">Back to top</a></p>
