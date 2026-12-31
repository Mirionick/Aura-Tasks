# «In vacanza» (passo 18.3 realizzato, gratuito; da provare sull'iPhone)

Passo 18.3 di [P-018](../../docs/proposte/P-018.md). Un giorno senza completare niente e una serie di settanta tornava a zero; la palestra del lunedì diventava «in ritardo» mentre si era al mare. Adesso si dice da quando a quando: **la serie aspetta, le attività che si ripetono si fermano**, e al ritorno riparte tutto da solo. Vale anche per una settimana a letto con la febbre.

Regole pure in `js/vacation.js` (`Aura.vacation`), con i test in `tests/vacation.test.js`; il foglio e le righe della pagina in `js/ui-vacation.js` (`Aura.vacationUI`), con i test in `tests/ui-vacation.test.js`. Niente server, niente notifiche in più.

## Dove si apre
- **In Motivazione**, dalla riga «In vacanza» in fondo a «I tuoi numeri», sotto «Il tuo anno».
- **Dalle Impostazioni**, nel gruppo «Attività».
- **Durante la vacanza**, dalla riga in cima a Focus.
- La guida ha la sua voce, «Andare in vacanza», quindi rispondono anche Aura, Siri e «Cerca»: «se vado in vacanza perdo la serie?», «come sospendo le ripetizioni?» ([guida.md](guida.md)).

Le due righe dicono anche come sta la cosa: «La serie ti aspetta e le ripetizioni si fermano», poi «Da lun 4 gen a dom 10 gen» o «Fino a mer 6 gen».

## Il foglio
- **Due giorni**, il primo e l'ultimo. Propone una settimana da oggi. Cambiando il primo giorno la vacanza si sposta tutta, lunga uguale; un ultimo giorno scelto a mano resta, finché viene dopo. Sotto si legge quanto dura e quando si torna: «10 giorni. Torni giovedì 7 gennaio.»
- **«Si fermano»**: le attività che si ripetono e che cadono in quei giorni, dalla più frequente, con la spunta su quelle che si fermano. Di solito si fermano quelle di ogni giorno e di ogni settimana; **non** quelle di ogni mese o di ogni anno, che sono quasi sempre scadenze («Affitto»), e nemmeno quelle che parlano di medicine («Pastiglia», «Antibiotico»). Un tocco sulla riga cambia idea.
- **Le attività con un giorno e basta restano dove sono**, come il volo delle 9, e il foglio lo dice.
- Può cominciare da un mese fa a un anno da oggi, e durare al massimo un anno. Se i giorni non vanno il foglio dice perché, e il pulsante porta al campo da correggere.
- Ce n'è una per volta, quella di adesso o la prossima: riaprendo il foglio si cambia lei, con «Salva». «Sono qui» la finisce, «Non vado più» toglie una vacanza non ancora cominciata.

Ogni modifica ha il suo avviso con «Annulla», che rimette la vacanza e le attività com'erano. Quello che si è toccato nel frattempo resta.

## Che cosa succede
- **La serie aspetta.** Un giorno di vacanza senza niente di completato non la rompe e non la allunga; uno con qualcosa conta come sempre. Vale anche per il record e per la serie più lunga dell'[anno](anno.md). In quei giorni non c'è niente da riparare con «Ripara la serie» ([punti-e-serie.md](punti-e-serie.md)). Accanto alla serie si legge «In pausa fino a mer 6 gen».
- **Le attività che si fermano passano alla prima volta dopo il ritorno**: la palestra del lunedì e giovedì, con il ritorno di giovedì, a giovedì. Lo stesso per quelle rimaste indietro quando la vacanza comincia. Finché non comincia, quelle di prima della partenza restano al loro posto. Intanto non sono in ritardo e non avvisano; aprendone una si legge «Si è fermata per la vacanza: riparte da qui».
- **Se una la si fa lo stesso**, la si mette in quel giorno, a mano, e quella volta ci resta; la volta dopo torna a dopo la vacanza.
- **Nelle abitudini la vacanza non lascia volte mancate** ([abitudini.md](abitudini.md)), e in Agenda i «Torna: …» saltano quei giorni.
- **Aura non parla di quelle in ritardo**: né nella striscia di Focus né nel buongiorno, che arriva solo se quel giorno c'è qualcosa.
- **Il calendario la mostra**, con una striscia dietro i numeri, nell'Agenda e in «Altro giorno»; il giorno scelto comincia da «In vacanza», e così le colonne della settimana sul computer.
- In cima a Focus, per tutta la vacanza, **«In vacanza, fino a mercoledì 6 gennaio»** con «Sono qui». La striscia di Aura resta al suo posto, più in alto.

## Tornare prima, o accorgersene dopo
- **«Sono qui»**: la vacanza finisce ieri, e le attività che si erano fermate ripartono dalla prima volta da oggi in poi.
- **Tornati, con la serie già a zero**, si può segnare allora: «Segna questi giorni» vale anche per una vacanza finita, fino a un mese indietro, e l'avviso dice la serie ritrovata: «Fatto: la tua serie è di 15 giorni».

## I dati
- **`stats.vacations`**: l'elenco delle vacanze, `{ id, from, to, stop, createdAt }`, anche di quelle passate: senza di loro la serie si romperebbe più tardi. `to` è l'ultimo giorno, `stop` le serie che si fermano. Senza nessuna vacanza il campo non c'è, e i dati restano identici a prima. La versione dei dati resta la 9.
- **`pause`** in un'attività che si ripete: di quale vacanza, da quando a quando, il giorno in cui era (`was`), quello in cui l'ha messa la vacanza (`now`) e se è stata messa a mano (`free`). Serve a riportarla indietro e a riconoscere chi l'ha spostata.
- Stanno nel [backup](backup.md) e, con l'account, nella [sincronizzazione](sincronizzazione.md) (tipo `vacation`): una vacanza segnata sul telefono vale anche sul computer.
- **Una versione di prima dell'app** vede solo attività rimandate a dopo il ritorno: niente si rompe, ma la sua serie non aspetta finché non si aggiorna.
- `V.settle()` mette d'accordo attività e vacanze a ogni modifica, a ogni giorno nuovo e dopo una sincronizzazione. Rifatto, non cambia più niente: due dispositivi arrivano allo stesso risultato senza rincorrersi.

## Accessibilità
- Le righe sono pulsanti che aprono un foglio; il fuoco va sul titolo, e chiudendo torna da dove si era partiti. I due giorni sono campi con il loro nome, «Da: primo giorno» e «Fino a: ultimo giorno», e l'errore si annuncia da solo.
- Con «Sono qui» la riga in cima a Focus non c'è più: il fuoco va all'inizio della pagina, invece di perdersi.
- Ogni riga di «Si fermano» è l'etichetta della sua casella; cambiando i giorni le righe che restano sono le stesse, così il fuoco non si perde.
- Nel calendario il lettore dello schermo dice «Giovedì 31 dicembre, oggi, in vacanza, 3 attività». La striscia non è l'unico segno: c'è la riga del giorno.
- Con il testo grande, dove accanto non c'è posto, «Sono qui» va sotto le parole e i due giorni uno sotto l'altro. In Agenda la riga del giorno può andare a capo, ma solo dopo un «·».
- Con «Aumenta contrasto» e con i temi a contrasto elevato di Windows, la striscia e i pulsanti hanno il bordo ([accessibilita.md](accessibilita.md)).

## Fuori da questo passo
- **Dirlo a voce**, ad Aura o a Siri («sono in vacanza fino al 6 gennaio»): arriva con il passo 18.4.
- Più vacanze segnate insieme: finita una, si segna la prossima.
- Fermare anche le attività con un giorno e basta, o avvisare che si parte.

## Da verificare sull'iPhone
1. Impostazioni › «In vacanza»: scegli una settimana, «Vado in vacanza». In cima a Focus compare la riga, e la palestra non c'è più tra quelle di oggi.
2. Motivazione: accanto alla serie c'è «In pausa fino a…».
3. Agenda: i giorni di vacanza hanno la striscia; il giorno del ritorno ci sono le attività che si erano fermate.
4. «Sono qui»: tornano oggi. «Annulla» le rimette in vacanza.
