# I tocchi più svelti (passo 21.3 realizzato, gratuito; da provare sull'iPhone)

Passo 21.3 di [P-021](../../docs/proposte/P-021.md). Con tante attività, su un telefono lento, due tocchi si facevano aspettare: la prima lettera di una frase in «Nuova attività» e completare un'attività. Si è misurato dove andava il tempo, e si è cambiato solo quello che si sentiva.

L'apertura di Aura è un'altra storia: [apertura.md](apertura.md).

## Che cosa è cambiato
- **La prima lettera di una frase.** Il browser prepara uno schema (un'espressione regolare) la prima volta che lo prova, e una frase ne prova centinaia: tutto quel lavoro cadeva sotto la prima lettera. Adesso:
  - gli schemi degli avvisi sono i più lunghi, cinque da 18.000 caratteri, e si provano solo se nella frase c'è una delle parole con cui un avviso si chiede («avvisami», «promemoria», «ricordamelo», «non dimenticare»);
  - gli altri si preparano da soli appena il foglio si è aperto, in tre pezzi, prima che le dita arrivino ai tasti. Succede una volta sola per ogni apertura di Aura. Chi scrive subito trova pronta la parte già fatta.
- **L'Agenda che non si vede.** Ogni modifica ridisegnava tutte e tre le schede. Adesso l'Agenda, se non è aperta, aspetta la fine dei movimenti, o che la si apra: completandone tre di fila si ridisegna una volta sola. Aprendola è sempre giusta, con il bagliore delle attività appena aggiunte. Sul computer, dove «La tua giornata» sta accanto a Focus, si disegna subito come prima.
- **I reparti della spesa.** Le circa 1.300 voci dell'elenco ([reparti.md](reparti.md)) si preparano alla prima cosa da mettere in un reparto, e non a ogni apertura di Aura.

## Che cosa non cambia
- Quello che Aura capisce: 37.401 frasi di prova, con circa 9.580 avvisi, danno lo stesso risultato di prima.
- Quello che si vede, e i dati salvati.

## Misure
Chromium 158 con il processore rallentato quattro volte, 150 attività da fare e 200 completate, 1° gennaio 2027. Dal tocco al fotogramma dopo; mediana di tre giri, alternati con la versione di prima.

| Tocco | Prima (versione 96) | Adesso (versione 97) |
|---|---|---|
| La prima lettera di una frase in «Nuova attività» | 464 ms | 48 ms |
| Le altre lettere | 40 ms | 40 ms |
| Completare un'attività in Focus | 428 ms | 321 ms |
| Aggiungere un'attività | 440 ms | 328 ms |
| Aprire l'Agenda subito dopo averne completata una | 360 ms | 336 ms |
| Aprire l'Agenda | 352 ms | 352 ms |
| Tornare in Focus | 288 ms | 272 ms |
| Aprire «Nuova attività» | 256 ms | 232 ms |

Aprendo Aura, con 40 attività da fare e 60 completate, gli script lavorano circa 190 ms invece di 250 (mediana di tredici aperture alternate, due volte). La prima immagine arriva nello stesso momento di prima.

## Che cosa si è lasciato com'era
- **Aprire un foglio**: quasi tutto il tempo è del browser, che mette il foglio sopra la pagina (`showModal()`).
- **Ridisegnare le card di Focus**: tenere quelle che non cambiano renderebbe completare più svelto ancora, ma i movimenti ([tre-modalita.md](tre-modalita.md)) contano su card nuove a ogni disegno. Il rischio è più grande del guadagno.
- **Disegnare solo le card che si vedono** (`content-visibility`): cambia le altezze mentre si scorre, e il posto delle card nei movimenti.

## Codice
- `js/nlp.js`: `ALERT_WORDS`, la prima riga di `findAlert()`.
- `js/app.js`: `renderAgenda()` (subito, o più tardi), `drawAgenda()` (il disegno rimasto in attesa, anche da `showTab()`), `warmUp()` (alla prima apertura del foglio).
- `js/ui-agenda.js`: `render()` è `draw()`, il disegno, più `redrawn()`, che dice agli altri che le card sono nuove. Con l'Agenda in attesa si chiama solo `redrawn()`, perché quelle di Focus lo sono già.
- `js/aisles.js`: `book()`, l'elenco preparato alla prima richiesta.

## Test
- `tests/nlp-frasi.test.js`: un avviso con ognuna delle parole che lo chiedono, e le frasi senza.
- `tests/ui-agenda.test.js`: l'Agenda che aspetta il suo disegno.
- L'app vera, con Playwright (fuori dal repository; i risultati in `docs/decisioni.md`, sezione 4): i tempi contro la versione di prima; l'Agenda aperta subito dopo aver completato e aggiunto, con un'altra scheda, a mezzanotte, allargando la finestra; una frase scritta appena il foglio si apre.

## Da provare
Sull'iPhone:
1. Aprire Aura, «Nuova attività», e scrivere subito: le lettere non si fanno aspettare.
2. Completare due o tre attività di fila, poi aprire l'Agenda: è già a posto.
