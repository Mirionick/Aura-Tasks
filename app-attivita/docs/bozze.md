# Riprendere quello che si stava scrivendo (passo 15.1 realizzato, gratuito; da provare sull'iPhone)

Passo 15.1 di [P-015](../../docs/proposte/P-015.md). Un tocco fuori da «Nuova attività», la × o Esc, e la frase, la nota e i passi già scritti non c'erano più; e l'iPhone chiude spesso le app rimaste dietro alle altre. Adesso **quello che si scrive resta**, e torna com'era con un tocco.

Regole pure in `js/draft.js` (`Aura.draft`), con i test in `tests/draft.test.js`; quello che si vede in `js/ui-draft.js` (`Aura.draftUI`), con i test in `tests/ui-draft.test.js`.

## Chiudere senza salvare
- **Un avviso con «Riprendi»**, per sette secondi: «Attività non aggiunta». Un tocco, e il foglio è com'era: la frase, che continua a valere mentre la si cambia, il titolo, la nota, i passi, il giorno, l'ora, la scadenza, la ripetizione, gli avvisi e la lista. Quello che si era scelto a mano resta scelto a mano.
- **In «Modifica attività»**: «Modifiche non salvate». Si riprende solo quello che era cambiato; il resto è com'è adesso, anche se intanto è arrivato altro da un altro dispositivo.
- **In «Più attività»**: «Elenco non aggiunto», e «Riprendi» riapre l'elenco ([piu-attivita.md](piu-attivita.md)).
- Vale anche per una frase di Siri, un testo condiviso da un'altra app, «Fai di nuovo» e «Duplica» ([si-ricorda.md](si-ricorda.md)).
- **Un esempio della guida** ([guida.md](guida.md)) chiuso com'era non si tiene, perché nessuno l'ha scritto. Se si è cambiato qualcosa, sì. Lo stesso la copia di un'attività.
- **Senza niente di scritto non c'è nessun avviso.** Un giorno o una durata scelti, da soli, non sono qualcosa da riprendere, e neanche una lettera sola. In una modifica non conta un titolo svuotato.

## La volta dopo
- **In cima a «Nuova attività»** una riga dice «Riprendi «Dentista»»: un tocco e torna. La × la toglie, con «Annulla».
- **Quello che si era già cominciato a scrivere** prende il suo posto nella riga: le due si scambiano, e non si perde niente.
- **Aprendo da un giorno o da uno spazio libero dell'Agenda**, una bozza che non ha un giorno prende quello, con la sua ora.
- **In «Modifica attività»** la riga dice «Riprendi le modifiche non salvate», solo nell'attività che le aspetta. Se intanto si salva altro, nella riga resta quello che non si è ancora salvato. Se l'attività è stata completata il foglio è un altro, e la riga non c'è.
- **Se il foglio si apre già scritto** (una frase di Siri, un link, un testo condiviso) la riga non c'è.
- **Se ne tengono cinque**, una per nome, e la riga dice l'ultima. Se ne vanno dopo un giorno, o quando si aggiunge un'attività con quel nome.

## Se il telefono chiude Aura
- Mentre si scrive, quello che c'è nel foglio si mette da parte quando le dita si fermano, e subito quando si passa a un'altra app.
- **Riaprendo Aura entro un'ora** il foglio è di nuovo lì, com'era, e dice perché: «Quello che stavi scrivendo», o «Le modifiche che stavi facendo». Se si era in «Più attività», si riapre anche quella. Sul telefono la tastiera non si apre da sola.
- **Dopo un'ora** Aura si apre come sempre, e la riga aspetta in «Nuova attività».
- **Se si arriva da una notifica o da un link, o c'è un focus in corso**, il foglio non si riapre: chi arriva da lì vuole quello. Resta la riga.
- L'elenco di «Più attività» lasciato a metà torna anche lui, dietro «Riprendi l'elenco», per un giorno.

## Due finestre
Sul computer Aura può stare aperta in due finestre. Ognuna rilegge quello che c'è nel browser prima di scriverci, così non si tolgono le bozze a vicenda. Quella in cui si sta scrivendo tiene un lucchetto (Web Locks): l'altra, aprendosi, non le ruba il foglio.

## Accessibilità
- La riga è la prima cosa del foglio e fa parte della sua descrizione: il lettore dello schermo la dice aprendolo, anche sul computer, dove il cursore va nel campo sotto. Lo stesso vale per «Quello che stavi scrivendo».
- La × ha il suo nome («Togli la bozza «Dentista»»). Dopo averla toccata il fuoco va sul titolo del foglio; con «Annulla» torna sulla riga.
- I due pulsanti sono alti almeno 44 px, e un titolo lungo va a capo. Con «Riduci movimento» il foglio non scivola.

## Dati
`aura-tasks:draft`, nel browser di questo dispositivo: `{ sheet, drafts, many }`, cioè quello che c'è adesso nel foglio aperto, le bozze che aspettano e l'elenco di «Più attività». **Non entra nel backup, non si sincronizza e non va al server.** Senza niente da riprendere la chiave non c'è. Aprendo Aura, quello che ha più di un giorno se ne va.

Lo schema dei dati non cambia. Con la memoria del browser piena, «Riprendi» funziona finché Aura è aperta.

## Codice
- `js/draft.js`: che cosa si tiene di un foglio (`clean`), che cosa è cambiato in una modifica (`changes`), quali aspettano (`keep`, `without`, `latest`, `settled`), quello che si salva (`sanitize`, `load`, `save`), se il foglio si riapre (`again`, `rested`) e le frasi. Niente DOM.
- `js/ui-draft.js`: `create(elementi, contesto)` → `opened`, `touched`, `manyChanged`, `done`, `closed`, `rest`, `start`: quando si salva, l'avviso, la riga e il lucchetto.
- `js/app.js`: `readDraft()` legge il foglio, `writeDraft()` lo riscrive, `reopenDraft()` lo riapre; `closeSaved()` lo chiude quando si è salvato. `takeLink()` e `openLink()`: chi arriva da un link vuole quello.
- `js/ui-many.js`: `read()` e `load()`; `js/ui-recall.js`: `picked()`, che cosa si è scelto a mano.

## Risultati
Prove del 26 dicembre 2026 in Chromium 158 con Playwright 1.63, con l'orologio finto (giovedì 17 dicembre 2026) e i dati di chi usa Aura da nove settimane. WebKit qui non c'è: Safari va provato sull'iPhone.
- **Chiudere e riprendere**: 103 controlli al telefono, con il dito, e 103 al computer, con il mouse e la tastiera, nei due temi e al telefono anche con il testo a 23 e a 28 px. Ogni modo di chiudere, l'avviso, la riga, lo scambio, la × e «Annulla», le modifiche di un'attività, «Più attività», le frasi di Siri, i link, ricaricare la pagina, un'ora e un giorno dopo, due finestre, la memoria del browser piena.
- **90 fogli riempiti a caso**, chiusi e ripresi: i 73 con qualcosa di scritto sono tornati com'erano, e negli altri 17 non c'era niente da riprendere.
- **Le misure**: 462 con il testo a 17, a 23 e a 28 px, su undici schermi da 320 × 568 a 1920 × 1080 px, anche con un titolo lungo e con uno senza spazi: nessuna scritta tagliata, e ogni pulsante risponde in 44 px.
- **Accessibilità**: 23 controlli in ogni prova, al telefono e al computer, nei due temi, anche con il testo grande. axe-core 4.10.2: nessuna violazione; i contrasti sono almeno 4,5 a 1.
- **Il peso**: con la CPU rallentata quattro volte si salva una volta per pausa, in 3 o 4 ms, e una lettera arriva sullo schermo in circa 15 ms, come nella versione 73.
- **Il resto dell'app**, la riga a parte, è uguale alla versione 73: 96 schermate su 96, nei due temi e da 320 a 1440 px, e 416 su 416 al telefono.

## Da provare
Sull'iPhone:
1. «Nuova attività», una frase, poi un tocco fuori dal foglio: «Attività non aggiunta», e «Riprendi».
2. La stessa cosa senza toccare «Riprendi»: riaprendo «Nuova attività» c'è la riga, con la sua ×.
3. Una frase a metà, poi chiudere Aura dal selettore delle app e riaprirla: il foglio è lì, con «Quello che stavi scrivendo».
4. Una frase a metà, poi un messaggio da cui copiare un indirizzo, e di nuovo Aura.
5. Un'attività aperta, la nota cambiata, il foglio chiuso: «Modifiche non salvate».

Sul computer:
6. Un clic fuori dal foglio e poi `F5`: tutto torna.
