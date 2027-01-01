# La spesa in ordine di reparto (passo 16.2 realizzato, gratuita; da provare sull'iPhone)

Passo 16.2 di [P-016](../../docs/proposte/P-016.md). Una lista da spuntare ([da-spuntare.md](da-spuntare.md)) ha in cima l'ultima cosa scritta: al supermercato si leggeva latte, mele, detersivo, yogurt, e si tornava nello stesso reparto. Adesso **«Spesa» si divide da sola per reparto**, nell'ordine in cui di solito si gira: frutta e verdura, pane, carne, latte. Ogni reparto ha il suo nome e la sua icona, e si vede solo quando ha qualcosa da prendere.

Il reparto lo dice un elenco di parole che sta nell'app: niente internet, niente intelligenza artificiale, niente da pagare.

Le regole stanno in `js/aisles.js` (`Aura.aisles`, senza DOM), con i test in `tests/aisles.test.js`; la pagina è quella delle liste da spuntare, `js/ui-checklist.js`.

## Quali liste
- **Quelle che si chiamano «Spesa» o «Supermercato»**, da sole: anche «Spesa di Natale», e anche una che c'era già.
- **Le altre, se si vuole**: nel foglio della lista, sotto «Da spuntare», c'è «In ordine di reparto». Finché non lo si tocca segue il nome che si scrive; toccato, resta com'è stato scelto.
- **Spento**, la lista è una sola, con l'ultima scritta per prima, come nel passo 16.1.

## I reparti
Sono quattordici, sempre in quest'ordine: Frutta e verdura, Pane, Carne e pesce, Salumi e formaggi, Latte, uova e frigo, Dispensa, Colazione e dolci, Bevande, Surgelati, Casa e pulizie, Igiene e salute, Bambini, Animali, Altro.
- **Dentro un reparto** l'ultima scritta è la prima, come nella lista intera.
- **Aggiungendo una cosa**, che può finire più in basso di quello che si vede, la riga sotto il campo dice dove: «In «Pane»: Focaccia.» Con più di due reparti dice solo quante sono: «5 cose aggiunte, ognuna nel suo reparto.»
- **Una cosa spuntata** resta al suo posto, nel suo reparto, finché si va avanti a spuntare; poi scende tra le «Spuntate», che sono un elenco solo. Un reparto finito se ne va.
- **In «Altro»** sta quello che Aura non conosce. Se in tutta la lista c'è solo quello, i reparti non direbbero niente e la lista resta una sola.

## Come lo capisce
L'elenco ha circa 1.300 voci, di una parola o di più parole: «mele», «carta da forno», «pasta sfoglia», e le marche più conosciute. Maiuscole, accenti, quantità e parole piccole non contano: «2 kg di mele golden» è «mele».
- **Vince la voce con più parole**, e tra quelle uguali la prima del nome: «succo di mela» è una bevanda, «torta di mele» un dolce, «pane e burro» sta nel pane.
- **Alcune parole decidono sempre**: «surgelati», «in scatola», «sott'olio», «neonato», «per il gatto». «Biscotti per il cane» sta tra gli animali.
- **Altre contano solo se non c'è di meglio**: «crema mani» è igiene, «crema di riso» è dispensa; «sacchetti per il freezer» sta in casa, «sacchetti di patatine» no.
- **Una parola lunga vale anche con un altro finale**, di cinque lettere al massimo: «biscottini», «pomodoroni».
- **Una marca che è anche una parola di tutti i giorni** resta fuori apposta, come «Dove»: sbagliare reparto è peggio che lasciare una cosa in «Altro».

## Sceglierne un altro
- **I tre puntini** di una cosa hanno la riga «Reparto», con quello di adesso. Finché non se ne sceglie uno segue il nome: «Mele» corretto in «Mele cotte per il cane» cambia reparto da solo.
- **Salvato**, l'avviso dice dov'è finita: «Adesso è in «Casa e pulizie»», con «Annulla».
- **La volta dopo ci va da sola**, anche se intanto è stata spuntata, tolta con «Elimina» o con «Togli le spuntate»: di una cosa con un reparto scelto a mano Aura si ricorda il nome e il reparto, anche se non è mai stata spuntata. Se si torna a scegliere quello che direbbe Aura il reparto si dimentica.
- **La prima volta** lo spiega una riga sotto «Altro»: «Con i tre puntini scegli il reparto: la prossima volta ci va da sola.» Scelto un reparto, sparisce.

## Nel resto di Aura
- **In «Tutte»** i primi nomi sulla riga della lista sono nell'ordine dei reparti.
- **Le stesse parole** dividono una frase detta senza virgole, e dicono se una cosa è della spesa ([a-parole.md](a-parole.md)).
- **«Invia la lista»** ([invia.md](invia.md)) e **«Che cosa ho nella lista della spesa?»** ([assistente.md](assistente.md)) seguono lo stesso ordine, senza i nomi dei reparti: il messaggio, incollato in un'altra Aura, deve dare solo cose da prendere.
- **La domanda** per una «Spesa» nata prima dice anche questo: «Aura li mette in ordine di reparto.»

## Dati
- **`aisles`** nella lista, facoltativo: `true` o `false` se si è scelto. Se manca lo dice il nome (`Aura.checklist.byAisle()`).
- **`aisle`** nella cosa, facoltativo: la chiave del reparto scelto a mano (`produce`, `bakery`…). Quello che dice Aura non si salva: se l'elenco di parole migliora, migliora anche per le cose di prima. Una chiave che questa versione non conosce si conserva, e intanto vale quello di Aura.
- **`away: true`** in una cosa tolta di cui resta il ricordo, per il reparto o per le solite cose ([le-solite.md](le-solite.md)): ha solo il nome, il reparto e le date, senza la nota. Non si vede e non si conta da nessuna parte: né nella lista, né in «Cerca», né nel riepilogo del backup, né in «Se la elimini…». In una lista piena, con 300 cose, i ricordi sono i primi a lasciare il posto.
- **Per dimenticare un reparto** basta riscrivere la cosa e scegliere quello di Aura. Eliminata la lista, o spento «Da spuntare», se ne vanno anche i ricordi; «Annulla» li rimette.
- Una cosa che diventa un'attività tiene il suo reparto, e lo ritrova se torna una cosa.
- La versione dei dati resta la 9. Un'app non ancora aggiornata mostra un ricordo tra le «Spuntate» finché non si aggiorna.

## Backup, sincronizzazione e privacy
- Reparti e ricordi vanno nel backup e nella sincronizzazione con la loro cosa ([sincronizzazione.md](sincronizzazione.md)). Sul server non cambia niente.
- **Un ricordo vale come una cosa tolta**: se dall'altra parte è ancora da prendere, resta da prendere. E una cosa scritta su due dispositivi prima di sincronizzarli tiene il reparto scelto su uno dei due.
- All'assistente non va niente di tutto questo, come per le cose stesse.

## Accessibilità
- **Ogni reparto è un titolo**, e il suo elenco porta lo stesso nome: con il lettore dello schermo si salta da un reparto all'altro. Le icone sono solo da guardare.
- **Tab** passa dal campo alle righe nell'ordine in cui si vedono. Dopo «Elimina» il fuoco va sulla cosa accanto, anche in un altro reparto.
- Dopo un'aggiunta si sente la stessa frase che si legge sotto il campo.
- Con «Riduci movimento» i reparti arrivano e se ne vanno senza scivolare.

## Codice
- `js/aisles.js`: `AISLES` (chiave e nome, nell'ordine in cui si gira), `WORDS` (le voci di ogni reparto), `guess(nome)`, `of(cosa)`, `chosen(nome, chiave)` (quello da salvare, o `null` se è lo stesso di Aura), `group(cose)`, `inOrder(lista, cose)` e le frasi. L'elenco si prepara alla prima cosa da mettere in un reparto, e non all'apertura di Aura ([velocita.md](velocita.md)).
- **Per aggiungere una parola**: una voce in `WORDS`, nel suo reparto, e un esempio in `tests/aisles.test.js`. Un test controlla che nessuna voce stia in due reparti.
- `js/checklist.js`: `byAisle` e `looksMarket` (quali liste), `remove` (toglie, e lascia il ricordo), `drop` (toglie del tutto, per «Annulla» e per i passaggi tra attività e cose), `visible` (senza i ricordi).
- `index.html`: le icone (`#i-aisle-` e la chiave) e il modello di un reparto (`#tick-aisle-template`).

## Che cosa non fa
- L'ordine dei reparti è uno per tutti: cambiarlo a mano resta tra le [idee](funzioni-future.md).
- Conosce l'italiano. Un nome in un'altra lingua, o che non c'è nell'elenco, va in «Altro» finché non si sceglie il suo reparto.

## Risultati
Prove del 26 dicembre 2026 in Chromium 158 con Playwright 1.63, con l'orologio finto (giovedì 17 dicembre 2026) e una «Spesa» con cose di molti reparti. WebKit qui non c'è: Safari, e la sua tastiera, vanno provati sull'iPhone.
- **Usarla**: 62 controlli in ogni prova, al telefono con il dito e al computer con il mouse e la tastiera, nei due temi; al telefono anche con il testo a 23 px. L'ordine, spuntare dentro un reparto fino a finirlo, scrivere e leggere dov'è finita, il foglio con «Reparto», il ricordo dopo «Elimina» e dopo «Togli le spuntate», l'interruttore, «Tutte», «Invia», la domanda, un altro schermo; ogni «Annulla».
- **Indovinare**: 546 nomi scritti come si scrivono in una spesa vera, con quantità, marche e parole in più, tutti nel reparto giusto.
- **Le misure**: 330 controlli con il testo a 17 px nei due temi, e a 23 e 28 px, su dieci schermi da 320 × 568 a 1920 × 1080 px, anche con nomi lunghi.
- **Accessibilità**: 32 controlli in ogni prova, al telefono e al computer, nei due temi, anche con il testo grande. axe-core 4.10.2: nessuna violazione.
- **Aura e i tempi**: 8 controlli con un server finto. Con 150 attività e 300 cose, su un processore quattro volte più lento, un tocco costa al massimo 124 ms (43 nella lista unica) e un'aggiunta 46.
- **La lista da spuntare** del passo 16.1 supera ancora tutte le sue prove, e il resto dell'app è uguale alla versione 78: 96 schermate su 96, nei due temi e da 320 a 1440 px, e 416 controlli su 416 al telefono. Cambia solo il foglio della lista, per l'interruttore nuovo.
- **I test**: `tests/aisles.test.js` (21) sulle regole, `tests/ui-checklist.test.js` (26) sulla pagina, `tests/ui-lists.test.js` (22) sul foglio della lista. Sul server (`server/test/`) il reparto scelto a mano che arriva su ogni dispositivo, il ricordo di una cosa tolta, e la prova di convergenza con reparti e ricordi cambiati a caso.

## Da provare
Sull'iPhone:
1. Focus, «Spesa»: «latte, mele, pane, detersivo» e Invio. Ogni cosa va nel suo reparto, e la riga sotto il campo lo dice.
2. La prossima spesa vera: che cosa finisce nel reparto sbagliato, o in «Altro».
3. Al supermercato: l'ordine dei reparti è quello in cui si gira. Spuntando tutto un reparto se ne va, e gli altri salgono.
4. Tre puntini, «Reparto»: sceglierne un altro, togliere la cosa e riscriverla. Torna nel reparto scelto.
5. Una lista da spuntare che non è la spesa: nel foglio, «In ordine di reparto» acceso e spento.

Sul computer:
6. Le stesse cose con la tastiera: Tab va dal campo alle righe, un reparto dopo l'altro.
