# Condividere ad Aura (passo 10.4 realizzato, gratuito; da provare sull'iPhone e sul computer)

Passo 10.4 di [P-010](../../docs/proposte/P-010.md): un link, un messaggio o un testo che sta in un'altra app diventa un'attività con **«Condividi»**, senza ricopiarlo. Il titolo resta corto; il link e quello che nel titolo non ci sta vanno nella [nota](note.md), dove il link si apre con un tocco. Vale anche per le frasi: un link scritto in «Scrivi in una frase», detto a Siri o mandato da Claude non finisce più nel titolo. Il contrario, da Aura a un'altra app, è «Invia» ([invia.md](invia.md)).

**Niente si aggiunge da solo**: si apre sempre «Nuova attività» già compilato, e l'attività c'è solo dopo «Aggiungi attività». L'unica eccezione è quella di prima: con l'assistente acceso, una frase di Siri o di Claude **senza link** segue i suoi permessi.

Regole pure in `js/phrase.js` (`Aura.phrase`), con i test in `tests/phrase.test.js`; gli indirizzi li trova `js/note.js` (`addresses()`). Il foglio lo riempie `js/app.js` (`openShared()`, `applyPhrase()`), il campo della nota lo scrive `js/ui-note.js` (`write()`).

## Da dove si condivide

| Da dove | Come | Che cosa si apre | Passa dal server di Aura? |
|---|---|---|---|
| iPhone | «Condividi» di un'app, poi un Comando Rapido (la guida è nel foglio «Promemoria e Siri») | il foglio, alla prossima apertura di Aura | sì, nella casella di Siri |
| Android, con Aura installata da Chrome | «Condividi», poi Aura (`share_target` nel manifest) | subito il foglio | no |
| Windows, con Aura installata da Edge | «Condividi», poi Aura (`share_target`) | subito il foglio | no |
| Un link `…/?add=testo` | si apre | subito il foglio | no |
| «Scrivi in una frase», Siri, Claude | come prima | come prima | Siri e Claude sì, come prima |

Su iPhone un'app web non può comparire da sola in «Condividi»: per questo lì serve il Comando Rapido. `share_target` vale solo per le app installate, e lo decide il browser: Chrome su Android e su ChromeOS, Edge su Windows (documentazione di web.dev e di Microsoft, dicembre 2026).

## Che cosa diventa titolo e che cosa nota

### Una frase (`Aura.phrase.parse`)
Giorno, ora, durata, energia, ripetizione e lista si capiscono come sempre ([linguaggio-naturale.md](linguaggio-naturale.md)). In più:
- **I link vanno nella nota**, uno per riga. Dal titolo spariscono anche i segni che li legavano alla frase: «Presepi viventi - https://…» diventa «Presepi viventi», «guarda il video su https://…» diventa «Guarda il video». Che cosa è un link lo dicono le regole della nota ([note.md](note.md), «I link»): il resto, per esempio `mailto:` o «ilpost.it» senza `www.`, resta nel titolo.
- **Se resta solo il link**, il titolo è «Link di ilpost.it», da cambiare. Aura non visita il link e non ne chiede il titolo.
- **Un titolo oltre i 120 caratteri** si accorcia all'ultima parola intera, con «…», e nella nota va la frase com'è scritta. Prima il foglio non si poteva salvare finché non la si accorciava a mano.
- **La nota che c'è già** nel foglio non si tocca: quello che arriva dalla frase va sotto, e cambiando la frase cambia solo lui. Un link che nella nota c'è già non si ripete.

### Un testo condiviso (`Aura.phrase.share`)
Dall'altra app arrivano un titolo, un testo e un indirizzo, ognuno facoltativo; su Android l'indirizzo di solito sta nel testo.
- **Con un titolo** (una pagina, un articolo): è il titolo dell'attività, com'è scritto. Giorno, ora e lista non si leggono, perché «10 cose da fare domani a Roma» non è un impegno di domani. Il testo e il link vanno nella nota; un testo che ripete solo il titolo no, e un link che c'è due volte conta una volta.
- **Senza titolo, su una riga**: è una frase, e finisce in «Scrivi in una frase», come se la si fosse scritta.
- **Senza titolo, di più righe** (un messaggio): la prima riga fa da titolo e si legge come una frase. Le righe dopo che dicono **solo** quando («venerdì alle 20:30»), quanto dura o in quale lista va («nella lista casa») riempiono i campi; le altre vanno nella nota, con i loro a capo. Una riga che dice il giorno insieme ad altro («Ci vediamo domani alle 10 in ufficio») resta nella nota: il giorno si mette a mano.
- **Un elenco** si legge allo stesso modo, e diventa un'attività con il resto nella nota. Per averne una per riga basta toccare «Più di una»: il foglio «Più attività» parte da quell'elenco ([piu-attivita.md](piu-attivita.md)).

| Arriva | Titolo | Quando | Nota |
|---|---|---|---|
| «domani alle 10 leggere https://www.ilpost.it/presepi 20 min» | Leggere | domani, 10:00, 20 min | il link |
| «https://www.ilpost.it/presepi» | Link di ilpost.it | — | il link |
| titolo «Presepi viventi», indirizzo della pagina | Presepi viventi | — | il link |
| titolo «10 cose da fare domani a Roma», indirizzo | 10 cose da fare domani a Roma | — | il link |
| testo «Cena di classe», «venerdì alle 20:30», «Pizzeria da Gino, via Roma 5», un link | Cena di classe | venerdì, 20:30 | «Pizzeria da Gino, via Roma 5» e il link |

Dall'iPhone il testo passa dalla casella, che trasforma ogni a capo in uno spazio: arriva sempre come una frase sola.

### Quando non ci sta tutto
La nota tiene 1000 caratteri. La frase scritta nel foglio si ferma a 300 e quella della casella a 500, quindi può passarli solo un testo condiviso o un link `?add=` (o una nota che era già quasi piena).
- **Si accorcia il testo, mai un link**: ne resta l'inizio, fino all'ultima parola intera, con «…», e sotto i link che stavano più avanti, uno per riga.
- **Lo dice il foglio, prima di salvare**, nella riga sotto la nota, al posto dei caratteri che restano: «Il testo è più lungo di una nota: qui ce n'è solo l'inizio.»; «Il link non ci sta nella nota.» o «Nella nota non ci stanno tutti i link.» quando un indirizzo da solo non ci sta. La riga resta finché la nota non si cambia a mano.
- Di un testo enorme si guardano i primi 20.000 caratteri. Il testo intero è ancora nell'app da cui arriva.

## Nel foglio
- **In cima**, «Condiviso da un'altra app», con l'icona di «Condividi»; per le frasi della casella resta «Da Siri · 1 di 2» (o «Da Claude»). Il link `?add=` non ha intestazione, come prima.
- **La riga sotto la frase** dice anche dei link: «Capito: Domani · alle 10:00 · link nella nota», «… · 2 link nella nota», oppure «tutta la frase nella nota».
- **Il campo della nota si apre da solo** quando ci arriva qualcosa, e si richiude se la frase cambia e non c'è più niente, a meno che non lo si sia aperto o scritto a mano.
- **Il fuoco** parte dal titolo del foglio, come con una frase già capita: prima si controlla, poi si salva. Un testo condiviso non apre la tastiera.

## Sull'iPhone: il Comando Rapido per «Condividi»
Nel foglio «Promemoria e Siri», sotto «Come creare il Comando Rapido», c'è una seconda guida, **«Come condividere ad Aura da un'altra app»**. Il comando è una **copia** di quello di Siri, così indirizzo, codice e notifica sono già a posto: si accende «Mostra in Condivisione», si lasciano solo i tipi URL e Testo, si toglie «Detta testo» e nel campo `text` si mette «Input comando rapido». La stessa guida è in `server/README.md`.
- **Il server non cambia**: è la stessa casella, con lo stesso codice e gli stessi limiti. Oltre i 500 caratteri risponde «La frase è troppo lunga: al massimo 500 caratteri.», e la notifica del comando lo mostra.
- **Con l'assistente acceso**, una frase della casella con un link si apre nel foglio invece di passare da lui (`Aura.phrase.hasLink()`), come quelle con «ogni…»: l'indirizzo non va all'IA. Le altre passano dall'assistente come prima, anche un testo condiviso senza link.

## Su Android e sul computer
- **`share_target`** nel manifest: metodo `GET`, con `title`, `text` e `url`. Il browser apre `./?title=…&text=…&url=…` e la pagina riempie il foglio. Non passa mai dall'assistente.
- **Le scorciatoie dell'icona** (`shortcuts` nel manifest), con il tasto destro sul computer o tenendo premuta l'icona su Android: «Nuova attività» (`./?add=`), «Cerca» (`./?open=search`) e «Agenda» (`./?open=agenda`). Su iPhone non esistono. Le tre icone, 192 × 192, sono in `icons/shortcut-*.png`.
- «Aura sul computer», nelle Impostazioni, lo dice in una riga ([computer.md](computer.md)).
- Chi ha già installato Aura vede queste novità quando il browser rilegge il manifest, di solito entro un giorno.
- **I parametri** (`add`, `task`, `open`, `title`, `text`, `url`) li legge `takeLink()` all'avvio e li toglie subito dall'indirizzo: ricaricando, non si legge due volte. Il foglio aperto da un link, se si stava ancora guardando, torna com'era ([bozze.md](bozze.md)).

## Che cosa passa dalla rete
Con `share_target` e con `?add=` il testo arriva **nell'indirizzo** della pagina. Fino alla versione 51 il Service Worker chiedeva al sito proprio quell'indirizzo, e ne teneva una copia per ogni testo.
- **Dal 10.4 la pagina dell'app si chiede senza i parametri** (`siteRequest()` in `sw.js`): il testo non arriva al sito (GitHub Pages), nemmeno nell'intestazione `Referer` dei file che la pagina carica, e in cache c'è una copia sola della pagina. La pagina lo legge dal suo indirizzo, che non cambia. Vale anche per `?add=`, per la notifica di un promemoria (`?task=`) e senza rete.
- **La prima volta in assoluto**, prima che il Service Worker sia installato, un link `?add=` si chiede com'è scritto, come ogni pagina del web. Con `share_target` di solito non succede: un'app installata è già stata aperta.
- Il browser può tenere l'indirizzo nella sua cronologia, come per ogni pagina che apre.

## Privacy
- **Dall'iPhone il testo passa dal server di Aura** e ci resta finché l'app non lo ritira, al massimo 30 giorni, come una frase di Siri. Lo dice il testo sulla privacy accanto alle due guide, che il foglio «Privacy» ripete (`data-privacy="siri"`); la CI controlla che continui a dirlo (`check_privacy_shared()`).
- **Con l'assistente acceso**, un testo condiviso dall'iPhone **senza link** va all'IA come una frase detta a Siri: lo dice il foglio «Assistente», in «Che cosa viene inviato». Con un link no.
- **Da Android e da Windows** il testo non passa da nessun server: resta nel foglio, e poi nell'attività.
- Salvata l'attività, titolo e nota seguono le regole di tutte le altre: con l'accesso fatto vanno nell'account.

## Che cosa non cambia
- Una frase senza link e con un titolo fino a 120 caratteri si capisce come prima, con gli stessi campi, e la nota resta com'è (prova in `tests/phrase.test.js`). Le schede, il foglio vuoto, quello da una frase o da `?add=` senza link e quello di modifica sono identici pixel per pixel.
- Il server, la casella, il connettore di Claude, i dati (versione 9) e il backup.
- `Aura.nlp`: le frasi le capisce ancora lui, senza sapere dei link.

## Accessibilità
- «Il testo è più lungo di una nota…» si legge sotto il campo e il lettore dello schermo lo sente quando compare (`aria-live="polite"`); è anche nella descrizione del campo.
- Le due guide di Siri si aprono con Tab e Invio; i pulsanti e i link del foglio restano alti almeno 44 px. Nessuna animazione nuova.

## Codice
- `js/phrase.js`: `TEXTS` (le tre frasi di «non ci sta tutto»), `hasLink(text)`, `parse(text, now, { note, today, chosen, lists })` (`now` è quando la frase è stata detta, `today` il giorno di adesso da cui comincia una ripetizione, `chosen` il giorno già scelto nel foglio, `lists` le liste che ci sono), `share({ title, text, url }, now, { lists })` ed `example(n, lists)`, l'esempio nel campo vuoto (P-011, passo 11.1; con una lista, P-013, passo 13.3). `parse` e `share` danno i campi di `Aura.nlp.parseTaskText()` con `note` (tutta la nota), `added` (la parte arrivata), `links` (quanti link ci sono entrati) e `left` (che cosa non ci sta); `parse` anche `whole`, vero se nella nota c'è tutta la frase; `share` dà `{ phrase }` quando il testo è una frase. Niente DOM, niente rete.
- `js/note.js`: `tidy` (la pulizia, senza il limite dei 1000 caratteri), `addresses` (gli indirizzi web di un testo, con il posto dove stanno), `distinct`; `links()` è fatta con loro. `cut` ora è pubblica.
- `js/ui-note.js`: `write(text, left)`, `text()` e `left()` del campo del foglio.
- `js/app.js`: `openShared()`; `openAddSheet()` riceve anche quello che è stato condiviso; `applyPhrase()` con `withSaid()` e `noteBase()`; `phraseSummary()`; `takeLink()` e `openLink()` con tutti i parametri; `showNextInboxItem()` tiene nel foglio le frasi con un link.
- `sw.js`: `siteRequest()`; `js/phrase.js` e le tre icone tra i file offline. `manifest.webmanifest`: `share_target` e `shortcuts`.
- `index.html`: l'icona `i-share`, `#inbox-note-icon`, la seconda guida di Siri, i testi sulla privacy, la riga in «Aura sul computer».
- `.github/scripts/run-frontend-tests.py`: `check_privacy_shared()` e `check_app_files()` (i file per aprirsi senza rete ci sono tutti, esistono e nessuno è ripetuto).

## Test
- `tests/phrase.test.js`: la frase con uno o più link, solo con il link, con i segni che lo legavano; che cosa non è un link; il titolo lungo; il testo più lungo di una nota e il link che non ci sta; la nota che c'è già; la frase senza link uguale a quella di `Aura.nlp`. Di «Condividi»: titolo, testo e indirizzo in ogni combinazione, i ripetuti, accenti ed emoji, più righe, le righe che dicono solo quando, un testo lunghissimo, quello che non è un testo. 600 giri di testi a caso con il seme fisso: la nota ci sta sempre, è già pulita e ha solo link interi.
- `tests/sw.test.js`, con il vero `sw.js` caricato nella pagina di prova e una rete finta: la richiesta e la copia senza parametri, la pagina senza parametri come prima, gli altri file con il loro indirizzo, senza rete, un errore del sito che non sostituisce la copia.
- `tests/note.test.js`: `addresses()` e `tidy()`. `tests/ui-note.test.js`: il campo che si apre e si richiude con la frase, quello aperto a mano che resta, la riga di «non ci sta tutto».
- `.github/scripts/test_ci_checks.py`: i due controlli nuovi, con file finti e sull'app vera.
- L'app vera e il vero Service Worker, con Playwright (fuori dal repository, risultati in [decisioni.md](../../docs/decisioni.md), sezione 4).

## Da verificare
**Sull'iPhone**
- La seconda guida, passo per passo, con i nomi che dà iOS; poi da Safari «Condividi», «Aggiungi ad Aura»: la notifica «Aggiunto ad Aura: …», e aprendo Aura il foglio con «Link di …» e il link nella nota.
- Un testo selezionato in Note o in un messaggio, condiviso allo stesso modo.
- «Scrivi in una frase» con un link incollato: il campo della nota si apre con il link, e il suo pulsante lo apre in Safari.

**Sul computer**, con Aura installata da Edge
- Il tasto destro sulla sua icona: «Nuova attività», «Cerca» e «Agenda».
- Da un'altra app, «Condividi» di Windows, poi Aura: il foglio con «Condiviso da un'altra app».
