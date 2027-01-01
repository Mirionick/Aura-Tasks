# «In vacanza» (passi 18.3 e 18.4 realizzati, gratuiti; da provare sull'iPhone)

Passi 18.3 e 18.4 di [P-018](../../docs/proposte/P-018.md). Un giorno senza completare niente e una serie di settanta tornava a zero; la palestra del lunedì diventava «in ritardo» mentre si era al mare. Adesso si dice da quando a quando: **la serie aspetta, le attività che si ripetono si fermano**, e al ritorno riparte tutto da solo. Vale anche per una settimana a letto con la febbre.

Regole pure in `js/vacation.js` (`Aura.vacation`), con i test in `tests/vacation.test.js`; che cosa dice una frase in `js/away.js` (`Aura.away`), con i test in `tests/away.test.js`; il foglio e le righe della pagina in `js/ui-vacation.js` (`Aura.vacationUI`), con i test in `tests/ui-vacation.test.js`. Niente server, niente notifiche in più.

## Dove si apre
- **In Motivazione**, dalla riga «In vacanza» in fondo a «I tuoi numeri», sotto «Il tuo anno».
- **Dalle Impostazioni**, nel gruppo «Attività».
- **Durante la vacanza**, dalla riga in cima a Focus.
- **Con una frase**, scritta o detta ad Aura e a Siri, o scritta in «Nuova attività» («Dirlo a parole», qui sotto).
- La guida ha la sua voce, «Andare in vacanza», quindi rispondono anche Aura, Siri e «Cerca»: «se vado in vacanza perdo la serie?», «come sospendo le ripetizioni?» ([guida.md](guida.md)).

Le due righe dicono anche come sta la cosa: «La serie ti aspetta e le ripetizioni si fermano», poi «Da lun 4 gen a dom 10 gen» o «Fino a mer 6 gen». Se dei giorni vuoti hanno appena fermato la serie, «Eri via? Ritrovi la serie di 15 giorni», e il foglio li ha già.

## Il foglio
- **Due giorni**, il primo e l'ultimo. Propone una settimana da oggi. Cambiando il primo giorno la vacanza si sposta tutta, lunga uguale; un ultimo giorno scelto a mano resta, finché viene dopo. Sotto si legge quanto dura e quando si torna: «10 giorni. Torni giovedì 7 gennaio.»
- **«Si fermano»**: le attività che si ripetono e che cadono in quei giorni, dalla più frequente, con la spunta su quelle che si fermano. Di solito si fermano quelle di ogni giorno e di ogni settimana; **non** quelle di ogni mese o di ogni anno, che sono quasi sempre scadenze («Affitto»), e nemmeno quelle che parlano di medicine («Pastiglia», «Antibiotico»). Un tocco sulla riga cambia idea.
- **Le attività con un giorno e basta restano dove sono**, come il volo delle 9, e il foglio lo dice.
- Può cominciare da un mese fa a un anno da oggi, e durare al massimo un anno. Se i giorni non vanno il foglio dice perché, e il pulsante porta al campo da correggere.
- Riaprendo il foglio si cambia quella di adesso o la prossima, con «Salva». «Sono qui» la finisce, «Non vado più» toglie una vacanza non ancora cominciata.
- **Se ne possono segnare altre** (passo 18.4): «Segna un'altra vacanza» ne propone una dopo l'ultima, e «Altre vacanze» le elenca; toccandone una si passa a lei. Due non stanno negli stessi giorni: il foglio lo dice.

Ogni modifica ha il suo avviso con «Annulla», che rimette la vacanza e le attività com'erano. Quello che si è toccato nel frattempo resta.

## Che cosa succede
- **La serie aspetta.** Un giorno di vacanza senza niente di completato non la rompe e non la allunga; uno con qualcosa conta come sempre. Vale anche per il record e per la serie più lunga dell'[anno](anno.md). In quei giorni non c'è niente da riparare con «Ripara la serie» ([punti-e-serie.md](punti-e-serie.md)). Accanto alla serie si legge «In pausa fino a mer 6 gen».
- **Le attività che si fermano passano alla prima volta dopo il ritorno**: la palestra del lunedì e giovedì, con il ritorno di giovedì, a giovedì. Lo stesso per quelle rimaste indietro quando la vacanza comincia. Finché non comincia, quelle di prima della partenza restano al loro posto. Intanto non sono in ritardo e non avvisano; aprendone una si legge «Si è fermata per la vacanza: riparte da qui». Una che intanto finisce ([ripetizioni.md](ripetizioni.md), passo 21.2) passa al giorno del ritorno: l'ultima volta non si perde.
- **Se una la si fa lo stesso**, la si mette in quel giorno, a mano, e quella volta ci resta; la volta dopo torna a dopo la vacanza.
- **Nelle abitudini la vacanza non lascia volte mancate** ([abitudini.md](abitudini.md)), e in Agenda i «Torna: …» saltano quei giorni.
- **Aura non parla di quelle in ritardo**: né nella striscia di Focus né nel buongiorno, che arriva solo se quel giorno c'è qualcosa.
- **Il calendario la mostra**, con una striscia dietro i numeri, nell'Agenda e in «Altro giorno»; il giorno scelto comincia da «In vacanza», e così le colonne della settimana sul computer.
- In cima a Focus, per tutta la vacanza, **«In vacanza, fino a mercoledì 6 gennaio»** con «Sono qui». La striscia di Aura resta al suo posto, più in alto.

## Tornare prima, o accorgersene dopo
- **«Sono qui»**: la vacanza finisce ieri, e le attività che si erano fermate ripartono dalla prima volta da oggi in poi.
- **Tornati, con la serie già a zero**, si può segnare allora: «Segna questi giorni» vale anche per una vacanza finita, fino a un mese indietro. Il foglio dice prima quanto vale, «6 giorni, già passati: ritrovi la serie di 15 giorni.», e l'avviso lo conferma: «Fatto: la tua serie è di 15 giorni».
- **«Eri in vacanza?»** (passo 18.4): Aura lo chiede nella striscia di Focus, una volta per gli stessi giorni, se una serie di almeno tre giorni si è fermata per almeno tre giorni vuoti e si è tornati da non più di tre. Toccandola si apre il foglio con quei giorni. Per uno o due c'è «Ripara la serie». Chi non risponde non perde niente: resta la riga in Motivazione. Lo trova `Aura.points.gapOf()`.

## Dirlo a parole
Passo 18.4. La frase non fa niente da sola: apre il foglio con i giorni già scelti, e lì si conferma.
- **Nella chat di Aura**, scritta o a voce, **e da Siri**: «sono in vacanza fino al 6 gennaio», «vado in ferie da sabato per una settimana», «parto il 3 e torno il 10», «ho la febbre fino a domenica», «metti in pausa la serie fino a lunedì». Vale anche con l'assistente spento, prima del consenso e senza rete; la frase non va al server e non resta nella memoria breve ([assistente.md](assistente.md), [promemoria-e-siri.md](promemoria-e-siri.md)).
- **In «Nuova attività»** la frase resta un'attività, perché «Ferie dal 10 al 24 agosto» può esserlo davvero: sotto si legge «È una vacanza? La serie può aspettarti.», con «Segna la vacanza» che porta nell'altro foglio.
- In cima al foglio c'è la frase, con **«Aggiungila alle attività»** se era un'attività.
- **«Sono tornato»**, «eccomi», «si riparte» finiscono la vacanza di adesso, senza fogli: lo dice l'avviso, con «Annulla». Senza una vacanza, ma con dei giorni vuoti appena passati, aprono il foglio con quelli; altrimenti la frase va dove andava prima.
- **«Torno il 9»**, «prolunga la vacanza fino a domenica» cambiano l'ultimo giorno; «non vado più in vacanza», «annulla le ferie di agosto» tolgono quella giusta.
- **«Sono stato in vacanza la settimana scorsa»** segna i giorni passati.
- Se non si dice quando si torna, il foglio propone una settimana. «Torno il 7» vuol dire via fino al 6; «torno domenica sera», fino a domenica. «Dal 28» detto il 31 è il 28 appena passato. Una frase su altri giorni è un'altra vacanza; una sugli stessi giorni cambia quella che c'è.
- **Vale solo una frase intera**: «devo prenotare le vacanze», «ricordami di partire», «vado in palestra da lunedì a venerdì», «torna lunedì?» sono altro. Chi si allontana senza dire la parola vacanza lo dice con i giorni: «sono via» e «parto domani» da soli restano attività.

## I dati
- **`stats.vacations`**: l'elenco delle vacanze, `{ id, from, to, stop, createdAt }`, anche di quelle passate: senza di loro la serie si romperebbe più tardi. `to` è l'ultimo giorno, `stop` le serie che si fermano. Senza nessuna vacanza il campo non c'è, e i dati restano identici a prima. La versione dei dati resta la 9.
- **`pause`** in un'attività che si ripete: di quale vacanza, da quando a quando, il giorno in cui era (`was`), quello in cui l'ha messa la vacanza (`now`) e se è stata messa a mano (`free`). Serve a riportarla indietro e a riconoscere chi l'ha spostata.
- Stanno nel [backup](backup.md) e, con l'account, nella [sincronizzazione](sincronizzazione.md) (tipo `vacation`): una vacanza segnata sul telefono vale anche sul computer.
- **Una versione di prima dell'app** vede solo attività rimandate a dopo il ritorno: niente si rompe, ma la sua serie non aspetta finché non si aggiorna.
- `V.settle()` mette d'accordo attività e vacanze a ogni modifica, a ogni giorno nuovo e dopo una sincronizzazione. Rifatto, non cambia più niente: due dispositivi arrivano allo stesso risultato senza rincorrersi.

## Accessibilità
- Le righe sono pulsanti che aprono un foglio; il fuoco va sul titolo, e chiudendo torna da dove si era partiti. I due giorni sono campi con il loro nome, «Da: primo giorno» e «Fino a: ultimo giorno», e l'errore si annuncia da solo.
- Aperto da una frase, il fuoco va sul titolo, e chiudendo torna dove si era. Passando a un'altra vacanza torna sul titolo, perché la riga toccata non c'è più. «È una vacanza?» si annuncia da solo mentre si scrive.
- Con «Sono qui» la riga in cima a Focus non c'è più: il fuoco va all'inizio della pagina, invece di perdersi.
- Ogni riga di «Si fermano» è l'etichetta della sua casella; cambiando i giorni le righe che restano sono le stesse, così il fuoco non si perde.
- Nel calendario il lettore dello schermo dice «Giovedì 31 dicembre, oggi, in vacanza, 3 attività». La striscia non è l'unico segno: c'è la riga del giorno.
- Con il testo grande, dove accanto non c'è posto, «Sono qui» va sotto le parole e i due giorni uno sotto l'altro. In Agenda la riga del giorno può andare a capo, ma solo dopo un «·».
- Con «Aumenta contrasto» e con i temi a contrasto elevato di Windows, la striscia e i pulsanti hanno il bordo ([accessibilita.md](accessibilita.md)).

## Fuori da qui
- Riconoscere da sola che si è via: «Eri in vacanza?» lo chiede soltanto.
- Dirlo a Claude: una frase arrivata da lì resta un'attività, con la proposta sotto.
- Fermare anche le attività con un giorno e basta, o avvisare che si parte.

## Da verificare sull'iPhone
1. Impostazioni › «In vacanza»: scegli una settimana, «Vado in vacanza». In cima a Focus compare la riga, e la palestra non c'è più tra quelle di oggi.
2. Motivazione: accanto alla serie c'è «In pausa fino a…».
3. Agenda: i giorni di vacanza hanno la striscia; il giorno del ritorno ci sono le attività che si erano fermate.
4. «Sono qui»: tornano oggi. «Annulla» le rimette in vacanza.
5. Ad Aura: «sono in vacanza fino al 10 gennaio». Si apre il foglio con i giorni; «Vado in vacanza» la segna. Poi «sono tornato»: la vacanza finisce.
6. Lo stesso a Siri, con il Comando Rapido: aprendo Aura c'è il foglio con «Da Siri».
7. «Nuova attività», «ferie dal 10 al 24 agosto»: sotto la frase compare «Segna la vacanza».
