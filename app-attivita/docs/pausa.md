# La pausa del focus (passo 13.4 realizzato, gratuita; da provare sull'iPhone)

Passo 13.4 di [P-013](../../docs/proposte/P-013.md). Prima «Pausa» fermava il tempo finché non si toccava «Riprendi», e cinque minuti diventavano mezz'ora. Adesso si può dire quanto dura: il cerchio conta la pausa, e alla fine Aura avvisa.

La logica è in `js/focus.js` (`Aura.focus`), con i test in `tests/focus.test.js`; l'interfaccia in `js/ui-focus.js`; la notifica in `js/reminders.js` e `sw.js`. Il resto del focus a tutto schermo è in [tre-modalita.md](tre-modalita.md).

## Com'è
- **«Pausa»** ferma il tempo come sempre. Nel cerchio, al posto del tempo, ci sono «In pausa», tre pulsanti tondi («5 min», «10 min», «15 min») e quanto manca al focus («Mancano 1:04:20»).
- **Con un tocco su una durata** il cerchio conta la pausa, con l'anello verde acqua invece che oro, e sotto dice fino a quando («Fino alle 09:42»). Chi non sceglie resta in pausa finché vuole, come prima.
- **Alla fine** due note, le prime due del suono di fine focus, e su Android la vibrazione. Nel cerchio torna il tempo del focus, fermo, con «Pausa finita», e la tastiera è su «Riprendi».
- **Riparte solo con «Riprendi»**, che c'è sempre: Aura non fa mai scorrere il tempo da sola. I minuti di pausa non contano nel focus.
- **«+5 min»** allunga quello che il cerchio conta. Nella pausa scelta allunga la pausa; a pausa finita dà altri 5 minuti di pausa, da adesso; in una pausa senza durata aggiunge 5 minuti al focus, come prima.
- **«Esci»** e «Annulla», e la pagina ricaricata, ritrovano la pausa com'era.

### Chi lavora da un pezzo
Dopo 25 minuti di focus di fila, al posto della riga «1 h 30 min · energia alta» compare **«25 min di fila: pausa?»**. Non ferma niente, non fa rumore, e dopo 5 minuti se ne va da sola. Toccarla vale «Pausa».
- Torna ogni 25 minuti di fila (50, «1 h 15 min»…), sempre per 5 minuti.
- «Di fila» si conta dall'inizio o dall'ultimo «Riprendi».
- Non compare se mancano meno di 15 minuti alla fine: chi ha quasi finito finisce. Quindi mai in un focus più corto di 40 minuti.

## La notifica
Con i promemoria attivi la fine della pausa arriva anche a telefono bloccato: **«Pausa finita: Preparare la presentazione»**, e sotto «Tocca per riprendere.».
- È lo stesso elemento della fine del focus (`focusReminder`, id `focus-<id dell'attività>`; vedi [promemoria-e-siri.md](promemoria-e-siri.md)), con un altro titolo e un'altra ora: un focus ha un avviso solo. Il server non cambia e non ha bisogno di una pubblicazione.
- `sw.js` lo riconosce dal tag, e la pausa dall'inizio del titolo (`BREAK_TITLE`).
- L'elenco parte subito quando si sceglie la durata, si tocca «+5 min» o si riprende. In una pausa senza durata non c'è avviso.
- Con Aura davanti alla fine la notifica di solito non arriva, come per la fine del focus.
- Un'attività con l'avviso all'ora in cui dovrebbe finire (`end`) lo perde solo mentre il suo focus conta, perché sarebbe un doppione: in pausa lo tiene.

## Schermo acceso, suoni e aurora
- **Lo schermo resta acceso anche mentre la pausa conta** (dove il telefono lo permette): se si spegnesse, sull'iPhone il suono alla fine non si sentirebbe. In una pausa senza durata si può spegnere, come prima.
- I suoni del focus e l'aurora sono del lavoro: in pausa si fermano, scelta o no ([suoni.md](suoni.md)).
- Se la pausa finisce con Aura nascosta, al ritorno si legge «Pausa finita», senza suono.

## Le scritte nel cerchio
Verso la fine del focus l'aurora sale dietro il cerchio, e le scritte si leggevano peggio: nel punto più chiaro il contrasto di «Fino alle…» scendeva a 2,8:1 sul computer e a 3,4:1 sul telefono. Adesso dentro l'anello c'è un vetro scuro (`--dial-glass`): con tutte le aurore del negozio, nei due temi, le scritte hanno almeno 5,2:1, e il tempo attenuato di una pausa, che è grande, almeno 3,1:1.

Sugli schermi bassi (fino a 700 px) «Suono» e «🎧» stanno all'altezza di «Focus»: prima, a 320 px, coprivano di qualche pixel l'inizio di un titolo largo. Lì, con la riga del passo, la proposta della pausa è una riga sottolineata invece di una pillola, che toccherebbe quella del passo.

## Dati
Tre campi facoltativi nel focus in corso (`aura-tasks:focus`), che non va nel registro, nel backup né nella sincronizzazione:

| Campo | Che cos'è |
|---|---|
| `breakAt`, `breakMs` | la pausa scelta: quando comincia e quanto dura, in millisecondi. Se ne vanno con «Riprendi» |
| `resumedAt` | l'ultimo «Riprendi» (o «+5 min» dopo la fine del tempo), da cui si conta il focus di fila |

- `sanitizeSession()` li tiene solo se valgono: una pausa comincia dopo «Pausa» e dura da un minuto a un giorno.
- Un focus cominciato con una versione di prima e già messo in pausa una volta non ha la proposta fino al prossimo «Riprendi»: quando è ripreso non si sa.
- «Organizza» comincia dopo il focus e dopo la pausa scelta (`expectedEnd()`; [organizza-giornata.md](organizza-giornata.md)).

## Accessibilità
- «In pausa» si annuncia con «Se vuoi, scegli quanto dura.», perché le durate vengono prima di «Riprendi», dove resta la tastiera. Ognuna ha il suo nome («Pausa di 5 minuti») e il gruppo il suo («Quanto dura la pausa?»).
- Scelta una durata la tastiera va su «Riprendi», e si annuncia fino a quando dura; il tempo che scorre no. «Pausa finita» si annuncia una volta.
- «+5 min», quando allunga la pausa, si chiama «+5 min di pausa».
- Le durate misurano almeno 44 px, anche a 320 px: dove il cerchio sarebbe troppo piccolo, mentre si sceglie è di 160 px.
- Con «Riduci movimento» le durate e il tempo si danno il cambio senza dissolvenza.

## Test
- `tests/focus.test.js`: la pausa scelta, la sua fine, «+5 min» in ogni momento, i cinque momenti (`phase()`), quando finisce il focus con una pausa, la proposta a ogni minuto, la pulizia dei dati.
- `tests/reminders.test.js` e `tests/sw.test.js`: l'avviso della pausa e la sua riga; `tests/organize.test.js`: il piano dopo la pausa.
- Sul server, `test/reminders-app.test.mjs`: l'elenco vero dell'app con una pausa, accettato, mandato all'ora giusta, tolto con «Riprendi».
- Nel browser (Chromium 158, l'app vera): 43 prove con tocchi veri, suono, vibrazione e schermo acceso, al telefono (testo a 17 e 28 px) e al computer; 8 con il service worker vero e la notifica vera; 390 misure a 13 grandezze di schermo, da 320 × 480 a 1440 × 900, con il testo a 17, 23 e 28 px, con e senza passi; 38 con axe-core, la sola tastiera, gli annunci e il contrasto sui pixel.

## Prove a mano (iPhone)
1. Nel focus «Pausa», poi «5 min»: il cerchio diventa verde e conta, lo schermo resta acceso. Alla fine due note e «Pausa finita»; il tempo riparte solo con «Riprendi».
2. Con i promemoria attivi, «Pausa», «5 min», e si blocca il telefono: arriva «Pausa finita: …». Il tocco riapre il focus.
3. «+5 min» durante la pausa: l'ora sotto il tempo si sposta di 5 minuti.
4. Un'attività di un'ora: dopo 25 minuti compare «25 min di fila: pausa?», e dopo altri 5 se ne va.
