/*
 * Test delle frasi della vacanza (js/away.js, P-018 passo 18.4; specifica in docs/vacanza.md): che cosa dicono e quali giorni,
 * dette in tre giorni diversi dell'anno; le frasi che le somigliano ma dicono altro; le date dei periodi, tirate a caso.
 * Nelle tabelle la chiave è quello che si deve capire: che cosa, primo e ultimo giorno («-» se non si dice).
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const { utils, away: AW } = window.Aura;

  const SAID = {
    'go - -': [
      'sono in vacanza; Sono in ferie!; metti in pausa la serie; attiva la modalità vacanza; sono in vacanza per qualche giorno',
      'finalmente sono in vacanza!; modalità vacanza; in vacanza; ciao Aura vado in vacanza; Aura sono in vacanza',
      'vado in vacanza, a presto!; finalmente in vacanza; si va in vacanza!; mi sono ammalato'
    ],
    'go - 2026-12-31': ['sono in vacanza fino alla fine del mese; a dicembre sono in ferie fino al 31'],
    'go - 2027-01-01': ['sono in vacanza fino a gennaio'],
    'go - 2027-01-02': ['sono in vacanza dalla nonna fino a sabato'],
    'go - 2027-01-03': [
      'siamo in vacanza fino a domenica; sono malato fino a domenica; torno lunedì, sono in vacanza',
      'sono in viaggio fino a domenica sera; sono influenzata, torno lunedì; ho l\'influenza, sono a letto fino a domenica',
      'vado in vacanza, ci vediamo lunedì; sono in vacanza fino al weekend; mi sono ammalata, sto a letto fino a domenica',
      'la vacanza dura fino a domenica; sono in vacanza a casa fino a domenica; vado in ferie con Marta e Luca fino a domenica'
    ],
    'go - 2027-01-04': [
      'sono via fino a lunedì; metti in pausa le ripetizioni fino a lunedì; non ci sono fino a lunedì',
      'in vacanza fino a lunedì prossimo; sono ammalato fino a lunedì'
    ],
    'go - 2027-01-05': ['Siamo in vacanza a Napoli fino a martedì'],
    'go - 2027-01-06': [
      'sono in vacanza fino al 6 gennaio; ehi Aura, ti avviso che sono in vacanza fino al 6; sono in vacanza fino alla Befana',
      'sono in vacanza, torno il 7; sono fuori città fino a mercoledì; sono in ospedale fino a mercoledì; attiva vacanza fino al 6',
      'modalità vacanza fino al 6 gennaio; vacanza fino al 6 gennaio; ferie fino al 6 gennaio; sono in vacanza, ci vediamo il 7',
      'la mia vacanza dura fino al 6 gennaio; io e Marta siamo in vacanza fino al 6; puoi mettermi in vacanza fino al 6 gennaio',
      'mi metti in vacanza fino al 6 gennaio; vorrei mettere in pausa le ripetizioni fino al 6',
      'voglio sospendere le abitudini fino al 6; blocca la serie fino al 6 gennaio'
    ],
    'go - 2027-01-07': [
      'sono in vacanza fino a dopo la Befana; mi prendo una pausa fino al 7 gennaio; stacco fino al 7',
      'ferma le ripetizioni fino al 7 gennaio; ferma tutto fino al 7; in ferie fino al 7; le vacanze finiscono il 7 gennaio'
    ],
    'go - 2027-01-08': ['sono assente fino a venerdì 8; sono in malattia fino all\'8 gennaio'],
    'go - 2027-01-09': ['sono in vacanza! torno il 10'],
    'go - 2027-01-10': [
      'sono in ferie dal lavoro fino al 10; mettimi in vacanza fino al 10 gennaio; resto in vacanza fino al 10',
      'sono in vacanza al mare e in montagna fino al 10 gennaio'
    ],
    'go - 2027-01-11': ['sono in vacanza con la famiglia fino all\'11; sono in ferie fino a lunedì 11 compreso'],
    'go - 2027-01-12': ['starò fuori fino al 12 gennaio'],
    'go - 2027-01-15': ['sono all\'estero fino al 15'],
    'go - 2027-01-31': ['sono in ferie fino a fine gennaio'],
    'go - 2027-02-28': ['sono in congedo fino al 28 febbraio'],
    'go 2026-12-23 2027-01-06': ['vacanze dal 23 dicembre al 6 gennaio; vacanze di Natale dal 23 dicembre al 6 gennaio'],
    'go 2026-12-23 2027-01-07': ['sono in vacanza dal 23 dicembre al 7 gennaio'],
    'go 2026-12-24 2027-01-06': ['sono in vacanza dal 24 al 6'],
    'go 2026-12-26 2027-01-06': ['siamo in montagna dal 26 al 6; vacanza dal 26/12 al 6/1; sono in vacanza dal 26/12/2026 al 6/1/2027'],
    'go 2026-12-27 -': ['a dicembre sono in ferie dal 27'],
    'go 2026-12-27 2027-01-02': ['sono in ferie dal 27 dicembre per una settimana'],
    'go 2026-12-28 -': [
      'sono malata da tre giorni; sono in vacanza dal 28 dicembre; sono in vacanza dal 28; sono in vacanza da lunedì',
      'sono malato da lunedì; sono influenzato da lunedì'
    ],
    'go 2026-12-28 2027-01-03': ['vado in ferie dal 28 al 3 gennaio'],
    'go 2026-12-28 2027-01-06': ['segna la vacanza dal 28 dicembre al 6 gennaio; sono in vacanza dal 28 per dieci giorni'],
    'go 2026-12-28 2027-01-10': ['sono in vacanza da lunedì per due settimane'],
    'go 2026-12-29 -': ['ho la febbre da due giorni; sto male da due giorni'],
    'go 2026-12-29 2027-01-04': ['siamo via dal 29 dicembre al 4 gennaio; sono malato da martedì per una settimana'],
    'go 2026-12-30 -': ['sono a letto con la febbre da ieri; sono in vacanza da ieri; siamo in vacanza a Cortina da ieri; ho l\'influenza da ieri'],
    'go 2026-12-30 2027-01-02': ['sono via dal 30 al 2'],
    'go 2026-12-31 -': ['da oggi sono in vacanza; da oggi in ferie; sono malato da stamattina'],
    'go 2026-12-31 2026-12-31': ['oggi sono in ferie; oggi sono malato'],
    'go 2026-12-31 2027-01-01': ['oggi e domani sono in ferie'],
    'go 2026-12-31 2027-01-02': [
      'sono via tre giorni; stasera parto, torno domenica; parto stasera e torno domenica; sono in vacanza per altri tre giorni',
      'sono in vacanza ancora per tre giorni; sono in vacanza i prossimi tre giorni'
    ],
    'go 2026-12-31 2027-01-03': ['questa settimana sono in ferie; sono in montagna per tutta la settimana; sono in vacanza tutta la settimana'],
    'go 2026-12-31 2027-01-06': [
      'da oggi al 6 gennaio sono in vacanza; vado al mare per una settimana; metti tutto in pausa per una settimana',
      'ho una settimana di ferie; mi prendo una pausa di una settimana; stacco per una settimana',
      'sospendi le abitudini per una settimana; parto oggi e torno tra una settimana; sono in vacanza ancora una settimana',
      'congela la serie per una settimana; vado una settimana a Londra; per una settimana sono in vacanza'
    ],
    'go 2026-12-31 2027-01-08': ['sono in malattia da oggi a venerdì 8 gennaio'],
    'go 2026-12-31 2027-01-09': ['sospendi tutto per dieci giorni; starò via per dieci giorni; per i prossimi dieci giorni sono via'],
    'go 2026-12-31 2027-01-10': ['aura sono in ferie da oggi fino al dieci gennaio'],
    'go 2026-12-31 2027-01-13': ['sono in vacanza per due settimane'],
    'go 2027-01-01 -': [
      'domani vado in vacanza; da domani sono in vacanza; inizio le ferie domani; ferie da domani; comincio le ferie venerdì',
      'parto per le vacanze domani; domani si parte per le vacanze; io da domani sono in vacanza; Domani parto in vacanza!'
    ],
    'go 2027-01-01 2027-01-01': ['domani sono in ferie; prendo ferie venerdì; domani ferie'],
    'go 2027-01-01 2027-01-03': ['parto venerdì, rientro lunedì; vado via da domani a domenica; vado in vacanza da venerdì sera a domenica'],
    'go 2027-01-01 2027-01-04': [
      'parto domani per Roma, torno il 5 gennaio; parto domattina e torno il 5; sono via da domani a lunedì',
      'sono via da domani per quattro giorni; sono via quattro giorni da domani'
    ],
    'go 2027-01-01 2027-01-06': [
      'in ferie da domani a mercoledì; partiamo domani e torniamo dopo la Befana; da venerdì 1 a mercoledì 6 siamo in montagna',
      'sono in vacanza da domani all\'Epifania; sono via da Capodanno alla Befana; a gennaio sono in vacanza fino al 6'
    ],
    'go 2027-01-01 2027-01-07': ['parto domani per una settimana; Aura, da domani sono in ferie fino al 7 gennaio; saremo in vacanza la prima settimana di gennaio'],
    'go 2027-01-01 2027-01-10': ['Aura domani vado in ferie torno lunedì 11'],
    'go 2027-01-02 -': [
      'vado in ferie da sabato; vado in ferie sabato; da sabato iniziano le vacanze; in ferie dal 2; vado in vacanza dopodomani',
      'le mie vacanze iniziano sabato; sarò in vacanza dal 2'
    ],
    'go 2027-01-02 2027-01-03': [
      'nel weekend sono via; sono via per il weekend; sabato e domenica sono via; questo weekend sono via',
      'sono via questo fine settimana; vado via per il weekend; andiamo al mare per il weekend',
      'parto sabato mattina e torno domenica sera; staremo via tutto il weekend; vacanza a Roma questo weekend'
    ],
    'go 2027-01-02 2027-01-05': ['parto sabato e torno mercoledì; sono via dal 2 al 5; non ci sarò dal 2 al 5'],
    'go 2027-01-02 2027-01-06': ['andiamo in montagna dal 2 al 6; vado in Trentino dal 2 al 6 gennaio'],
    'go 2027-01-02 2027-01-07': ['le vacanze iniziano il 2 e finiscono il 7 gennaio'],
    'go 2027-01-02 2027-01-08': [
      'vado in vacanza da sabato per una settimana; dal 2 gennaio sono in vacanza per una settimana; parto il 2 e torno il 9',
      'da sabato sono via per una settimana; da dopodomani sono in vacanza fino all\'8; vado in vacanza sabato e torno il 9 gennaio',
      'vado in vacanza in montagna dal 2 all\'8 gennaio; andiamo in vacanza il 2 gennaio per una settimana',
      'partiamo il 2 gennaio per una settimana; partiamo sabato 2 gennaio, torniamo sabato 9 gennaio',
      'vado a Londra per una settimana da sabato; sono in ferie da sabato per una settimana',
      'parto sabato con mio marito e la bambina e torno il 9'
    ],
    'go 2027-01-02 2027-01-09': [
      'vado in vacanza dal 2 al 9 gennaio; in vacanza dal 2 al 9 gennaio; vacanza a Lisbona dal 2 al 9 gennaio',
      'vado in vacanza a Lisbona dal 2 al 9 gennaio; dal 2 gennaio al 9 gennaio vado in montagna',
      'metti in pausa le mie abitudini dal 2 al 9 gennaio; parto per Londra sabato, torno tra dieci giorni',
      'voglio mettere in pausa la serie dal 2 al 9; siamo via con mia sorella e i bambini dal 2 al 9 gennaio'
    ],
    'go 2027-01-03 2027-01-07': ['vado in vacanza domenica 3 gennaio per 5 giorni; a gennaio sono via dal 3 al 7'],
    'go 2027-01-03 2027-01-10': ['dal 3 al 10 gennaio siamo in vacanza a Roma e Napoli'],
    'go 2027-01-04 -': ['le ferie cominciano lunedì; da lunedì sono in vacanza'],
    'go 2027-01-04 2027-01-04': ['sono in ferie il 4 gennaio; lunedì sono in ferie; ho preso ferie lunedì'],
    'go 2027-01-04 2027-01-05': ['sono in ferie il 4 e il 5 gennaio; sono in ferie lunedì e martedì'],
    'go 2027-01-04 2027-01-06': ['vado a Roma da lunedì a mercoledì; mi prendo tre giorni di ferie da lunedì'],
    'go 2027-01-04 2027-01-08': ['sono in vacanza da lunedì a venerdì; dal 4 all\'8 gennaio non ci sono'],
    'go 2027-01-04 2027-01-10': [
      'la settimana prossima sono in vacanza; prendo una settimana di ferie da lunedì; la prossima settimana vado in vacanza',
      'la prossima settimana siamo via; sono in vacanza tutta la prossima settimana; la settimana prossima non ci sono',
      'sono in ferie dal 4 gennaio per una settimana'
    ],
    'go 2027-01-04 2027-01-15': ['sono in ferie dal 4 gennaio al 15 gennaio inclusi'],
    'go 2027-01-04 2027-01-17': ['da lunedì sono in ferie per due settimane; due settimane di ferie da lunedì'],
    'go 2027-01-05 2027-01-06': ['sono in ferie il 5 e il 6 a gennaio'],
    'go 2027-01-05 2027-01-07': ['sarò in trasferta da martedì a giovedì; sono fuori per lavoro da martedì a giovedì'],
    'go 2027-01-07 -': ['tra una settimana vado in vacanza'],
    'go 2027-01-10 -': ['vado in ferie tra dieci giorni'],
    'go 2027-01-14 2027-01-23': ['tra due settimane parto per dieci giorni'],
    'go 2027-02-05 2027-02-12': ['starò via dal 5 al 12 febbraio'],
    'go 2027-02-07 2027-02-14': ['settimana bianca dal 7 al 14 febbraio'],
    'go 2027-02-13 2027-02-20': ['a febbraio andiamo in montagna dal 13 al 20'],
    'go 2027-03-28 2027-03-28': ['a Pasqua siamo in vacanza'],
    'go 2027-03-28 2027-04-03': ['a Pasqua vado in vacanza per una settimana'],
    'go 2027-04-12 2027-04-25': ['ad aprile vado in vacanza con i nonni e gli zii in Sardegna dal 12 fino a domenica 25 aprile'],
    'go 2027-05-03 2027-05-09': ['a maggio parto dal 3 al 9'],
    'go 2027-05-03 2027-05-10': ['viaggio a Parigi dal 3 al 10 maggio'],
    'go 2027-06-05 2027-06-20': ['luna di miele dal 5 al 20 giugno'],
    'go 2027-07-01 2027-07-14': ['a luglio faccio due settimane di ferie'],
    'go 2027-07-01 2027-07-15': ['sono in ferie a luglio dall\'1 al 15'],
    'go 2027-07-25 2027-07-31': ['in ferie l\'ultima settimana di luglio'],
    'go 2027-08-01 2027-08-14': ['sono in ferie le prime due settimane di agosto; ho due settimane di ferie ad agosto; ad agosto vado in vacanza per due settimane'],
    'go 2027-08-01 2027-08-20': ['in ferie ad agosto fino al 20'],
    'go 2027-08-01 2027-08-21': ['ad agosto vado in ferie per tre settimane'],
    'go 2027-08-01 2027-08-24': ['ad agosto sono in vacanza fino al 24'],
    'go 2027-08-01 2027-08-31': ['ad agosto sono in ferie; sono in ferie tutto agosto; sono in ferie per tutto il mese di agosto'],
    'go 2027-08-09 2027-08-15': ['la settimana di Ferragosto siamo in vacanza'],
    'go 2027-08-09 2027-08-27': ['le ferie di agosto sono dal 9 al 27'],
    'go 2027-08-10 -': ['dal 10 agosto vado in ferie; ad agosto vado in vacanza dal 10'],
    'go 2027-08-10 2027-08-20': [
      'ferie dal 10 al 20 agosto; ho le ferie dal 10 al 20 agosto; siamo al mare dal 10 al 20 agosto',
      'andiamo in Sardegna dal 10 al 20 agosto; ho preso le ferie dal 10 al 20 agosto'
    ],
    'go 2027-08-10 2027-08-23': [
      'vado in vacanza con i bambini al mare dal 10 agosto per due settimane; parto per la Sardegna il 10 agosto e torno il 24',
      'le ferie iniziano il 10 agosto e durano due settimane; parto ad agosto il 10 e torno il 24; ad agosto parto il 10 e torno il 24'
    ],
    'go 2027-08-10 2027-08-24': [
      'parto il 10 agosto e torno il 25; le mie ferie sono dal 10 al 24 agosto; le ferie sono dal 10 al 24 agosto',
      'ho ferie dal 10 al 24 agosto; quest\'anno le ferie sono dal 10 al 24 agosto; vado in ferie il 10 agosto e torno il 25',
      'imposta le ferie dal 10 al 24 agosto; segna ferie dal 10 al 24 agosto; aggiungi una vacanza dal 10 al 24 agosto',
      'inserisci le mie ferie dal 10 al 24 agosto; in ferie dal 10/8 al 24/8; ad agosto vado in vacanza dal 10 al 24',
      'in agosto sono in ferie dal 10 al 24; dal 10 al 24 ad agosto sono in vacanza; vado in vacanza ad agosto dal 10 al 24',
      'vado in vacanza ad agosto, dal 10 al 24; ad agosto vado al mare dal 10 al 24; ad agosto non ci sono dal 10 al 24',
      'la vacanza di agosto è dal 10 al 24; nel mese di agosto sono in vacanza dal 10 al 24',
      'vado in vacanza dal 10 al 24 agosto con i nonni e gli zii'
    ],
    'go 2027-08-10 2027-08-30': ['il 10 agosto vado in vacanza per tre settimane'],
    'go 2027-08-10 2027-08-31': ['vacanze estive dal 10 al 31 agosto; le mie vacanze estive sono dal 10 al 31 agosto'],
    'go 2027-08-10 2027-09-05': ['dal 10 agosto al 5 settembre sono in ferie; ad agosto vado in vacanza dal 10 al 5 settembre'],
    'go 2027-08-15 -': ['andiamo in vacanza a Ferragosto'],
    'go 2027-12-20 2027-12-26': ['sono in ferie dal 20 dicembre per una settimana'],
    'until 2026-12-31': ['torno a casa domani; oggi finiscono le vacanze'],
    'until 2027-01-03': ['torno lunedì; restiamo qui fino a domenica'],
    'until 2027-01-04': ['accorcia la vacanza al 4 gennaio'],
    'until 2027-01-06': ['si torna a scuola il 7 gennaio; ci vediamo il 7'],
    'until 2027-01-08': ['allungo le ferie fino a venerdì 8 gennaio'],
    'until 2027-01-09': ['torno il 10; torniamo il 10 gennaio'],
    'until 2027-01-10': ['resto fino al 10; prolunga la vacanza fino al 10; ricomincio lunedì 11'],
    'until 2027-01-11': ['rientro il 12'],
    'until 2027-08-28': ['ad agosto prolungo la vacanza fino al 28'],
    'been - -': ['ero in vacanza; sono stato in vacanza; ero in ferie'],
    'been - 2026-12-27': ['siamo stati in ferie fino a domenica'],
    'been - 2026-12-30': ['ero in vacanza fino a ieri; sono stato malato fino a ieri; sono stato in vacanza fino a ieri'],
    'been 2026-12-10 2026-12-20': ['sono stata in ferie dal 10 al 20 dicembre'],
    'been 2026-12-15 2026-12-29': ['sono stato in viaggio dal 15 al 29 dicembre'],
    'been 2026-12-18 2026-12-26': ['ho avuto il covid dal 18 al 26 dicembre'],
    'been 2026-12-20 2026-12-27': ['sono stata a Londra dal 20 al 27'],
    'been 2026-12-20 2026-12-28': ['sono stato in vacanza dal 20 al 28 dicembre; sono stato assente dal 20 al 28 dicembre; non c\'ero dal 20 al 28 dicembre'],
    'been 2026-12-21 2026-12-27': [
      'la settimana scorsa sono stato via; sono stato in vacanza la settimana scorsa; la scorsa settimana ero in vacanza',
      'la settimana scorsa ero malato'
    ],
    'been 2026-12-23 2026-12-27': ['ero via per Natale dal 23 al 27'],
    'been 2026-12-24 2026-12-30': ['sono stata via una settimana; ho fatto una settimana di vacanza; sono stato via per una settimana'],
    'been 2026-12-26 2026-12-29': [
      'sono stato in montagna dal 26 al 29; sono stato male da sabato a martedì; eravamo in montagna dal 26 al 29 dicembre',
      'sono stato influenzato da sabato a martedì'
    ],
    'been 2026-12-26 2026-12-30': ['ho avuto l\'influenza per cinque giorni; siamo andati in montagna dal 26 al 30'],
    'been 2026-12-27 2026-12-29': ['sono stato in ospedale da domenica a martedì'],
    'been 2026-12-28 2026-12-30': [
      'sono stato malato tre giorni; ho avuto la febbre da lunedì a mercoledì; sono stato in vacanza da lunedì a ieri',
      'da lunedì a ieri sono stato malato; sono stata malata tutta la settimana; sono stato male tutta la settimana'
    ],
    'back': [
      'sono tornato; Sono tornata!; siamo tornati a casa; sono tornato dalle vacanze; la vacanza è finita; le ferie sono finite',
      'fine delle vacanze; eccomi; sono qui; sono di nuovo qui; riattiva le ripetizioni; si riparte; sono guarito',
      'sono già tornato, grazie; ciao Aura, sono tornata dal mare; sono tornato da Lisbona; rieccomi; rieccomi qui; sono ritornato',
      'siamo rientrati ieri; sono tornato oggi; sono tornata stamattina; sono appena tornato; appena tornata; tornato!',
      'le vacanze sono finite, purtroppo; basta vacanza; fine vacanza; fine ferie; finita la vacanza; ho finito le ferie',
      'vacanza finita; si torna alla normalità; riattiva tutto; riprendi le ripetizioni; fai ripartire le ripetizioni',
      'sono di nuovo a casa; non sono più in vacanza; non sono più malato; sto meglio; sono tornato al lavoro; sono tornata in ufficio',
      'ho ripreso a lavorare; sono tornato dalle ferie; siamo tornati dalle vacanze; sono rientrata al lavoro; sono tornato operativo',
      'finite le vacanze; finite le ferie, si riparte; vacanze finite!; la mia vacanza è finita oggi; da oggi si riparte',
      'sono guarita, si ricomincia; riprendiamo da oggi; sono tornato in Italia; sono tornato a casa ieri sera; eccoci qua',
      'sono di nuovo operativa; riprendi tutto; riattiva le abitudini; vacanza conclusa; la vacanza è già finita',
      'purtroppo le ferie sono finite; sono finite le ferie'
    ],
    'off - -': [
      'non vado più in vacanza; non parto più; annulla la vacanza; togli le ferie; non vado più in ferie; la vacanza è annullata',
      'vacanza annullata; cancella la vacanza; elimina la vacanza; ho annullato le ferie; non partiamo più; la vacanza è saltata',
      'ferie annullate; ho disdetto la vacanza; abbiamo annullato la vacanza a Lisbona; non andiamo più in vacanza',
      'non vado più in montagna; ho cancellato la vacanza'
    ],
    'off 2027-08-01 2027-08-31': ['annulla la vacanza di agosto'],
    'off 2027-08-10 2027-08-24': ['togli la vacanza dal 10 al 24 agosto; ad agosto non vado più in vacanza dal 10 al 24']
  };

  const IN_JANUARY = {
    'go - 2027-01-03': ['sono in vacanza fino a domani'],
    'go - 2027-01-31': ['sono in vacanza fino a gennaio'], // è già gennaio: fino alla fine
    'until 2027-01-30': ['torno a gennaio'],
    'go - 2027-01-09': ['sono in vacanza fino a sabato; sono in vacanza fino a sabato prossimo'],
    'go 2026-12-23 2027-01-07': ['sono in vacanza dal 23 al 7'],
    'go 2026-12-25 -': ['sono in vacanza da Natale'],
    'go 2026-12-26 -': ['sono in vacanza da Santo Stefano'],
    'go 2026-12-28 -': ['sono in vacanza dal 28'],
    'go 2026-12-28 2027-01-06': ['sono in vacanza dal 28 dicembre al 6 gennaio'],
    'go 2026-12-30 -': ['sono in vacanza da mercoledì'],
    'go 2027-01-01 -': ['sono in vacanza da ieri; sono in vacanza da Capodanno'],
    'go 2027-01-02 2027-01-03': ['oggi e domani sono via; sono via oggi e domani; questo weekend sono via'],
    'go 2027-01-03 2027-01-04': ['parto domenica e torno martedì'],
    'go 2027-01-04 -': ['sono in vacanza da lunedì'],
    'go 2027-01-09 2027-01-10': ['il prossimo weekend sono via'],
    'been 2026-12-21 2026-12-27': ['sono stato in vacanza la settimana scorsa'],
    'been 2026-12-24 2027-01-01': ['sono stato in vacanza dal 24 dicembre al primo gennaio'],
    'been 2026-12-25 2027-01-01': ['sono stato in vacanza da Natale a Capodanno'],
    'been 2026-12-30 2027-01-01': ['sono stato via dal 30 a ieri'],
    'been 2027-01-01 2027-01-01': ['sono stato malato a Capodanno'],
    'back': ['sono tornato'],
    'null': ['sono stata via a Capodanno']
  };

  const IN_AUGUST = {
    'go - 2027-08-15': ['sono in vacanza fino a Ferragosto'],
    'go - 2027-08-31': ['sono in ferie fino a fine mese'],
    'go - 2027-09-01': ['sono in vacanza fino a settembre'],
    'go 2027-08-01 2027-08-07': ['sono in vacanza la prima settimana di agosto'],
    'go 2027-08-02 -': ['sono in ferie dal 2 agosto'],
    'go 2027-08-04 2027-08-14': ['parto stasera, torno domenica 15'],
    'go 2027-08-04 2027-08-17': ['ho due settimane di ferie ad agosto'],
    'go 2027-08-04 2027-08-31': ['sono in ferie tutto agosto; sono in ferie ad agosto'],
    'go 2027-08-09 2027-08-11': ['da lunedì a mercoledì sono via'],
    'go 2027-08-09 2027-08-15': ['vado in ferie la settimana di Ferragosto'],
    'go 2027-08-09 2027-08-22': ['ho due settimane di ferie da lunedì'],
    'go 2027-08-10 2027-08-24': ['sono in ferie dal 10 al 24'],
    'go 2027-08-11 2027-08-19': ['parto tra una settimana e torno il 20'],
    'go 2027-08-14 2027-08-27': ['parto il 14 e torno il 28 agosto'],
    'go 2027-08-14 2027-08-28': ['andiamo in Sardegna dal 14 al 28'],
    'go 2027-08-18 2027-08-31': ['sono in vacanza le ultime due settimane di agosto'],
    'go 2027-09-01 2027-09-07': ['vado in ferie la prima settimana di settembre'],
    'go 2027-09-01 2027-09-30': ['sono in ferie a settembre'],
    'been 2027-07-01 2027-07-14': ['sono stato in vacanza le prime due settimane di luglio'],
    'been 2027-07-01 2027-07-31': ['sono stato in vacanza a luglio'],
    'been 2027-07-19 2027-07-30': ['sono stato in ferie dal 19 al 30 luglio'],
    'been 2027-07-20 2027-08-03': ['sono stato via dal 20 luglio al 3 agosto'],
    'been 2027-07-21 2027-08-03': ['sono stato in vacanza due settimane'],
    'been 2027-08-01 2027-08-03': ['questo mese sono stato via'],
    'been 2027-08-02 2027-08-03': ['questa settimana sono stata malata']
  };

  const OTHER = [
    'ho la febbre a 39; weekend a Roma dal 8 al 10 gennaio; non farmi perdere la serie, sono in vacanza',
    'siamo a sciare fino a mercoledì; sono a riposo fino a lunedì; sono in smart working; faccio ponte fino a domenica',
    'ferie 10/8 - 24/8; quest\'estate vado in vacanza dal 10 al 24 agosto; nei prossimi giorni sono in vacanza; eccomi di nuovo',
    'non parto più, è saltato tutto; sospendi le mie abitudini mentre sono via; prenotare la vacanza a Lisbona',
    'prenota le vacanze di Pasqua; chiedere le ferie al capo; chiedere le ferie per agosto; chiedere le ferie dal 10 al 20 agosto',
    'preparare la valigia per le vacanze; comprare la crema solare per la vacanza; parto sabato alle 9; parto sabato alle 9 per Roma',
    'parto sabato; parto per Roma; vado al mare domenica; vado al cinema sabato; vado via alle 18; vado in palestra domani; sono fuori',
    'sono fuori a cena; sono fuori ufficio oggi; sono via; torno alle 18; torno in palestra lunedì; sono a casa di Marco domani',
    'sono in ritardo; sono in riunione fino alle 18; sono in ufficio fino a venerdì; sono stanco; sono malato; sono stato dal medico',
    'sono tornato dal medico; sono tornato alle 8; vacanza; vacanze; ferie; vacanze di Natale; organizzare la vacanza',
    'vacanza studio di Luca dal 3 al 10 luglio; ferie di Marta dal 10 al 20 agosto; in vacanza leggere due libri',
    'in vacanza portare la macchina fotografica; dove andiamo in vacanza?; quando vado in vacanza?; se vado in vacanza perdo la serie?',
    'come faccio a mettere in pausa le ripetizioni?; pagare la crociera entro il 10; crociera: prenotare entro venerdì',
    'viaggio a Parigi; metti in pausa; metti in pausa il focus; pausa; ferma il timer; annulla; annulla l\'appuntamento',
    'annulla la palestra di domani; togli la palestra; segna che Marta è in vacanza fino al 6; Marta è in vacanza fino a domenica',
    'Luca torna lunedì; Luca è tornato; quando torno dalla vacanza chiamare Luca; in ferie dal 10 finire il progetto',
    'sono in vacanza, ricordami di annaffiare le piante; dal 2 al 9 gennaio; fino al 6 gennaio; una settimana',
    'sono in piscina fino alle 10; ho la riunione dal 2 al 9; ho ferie; prendo le ferie; festa di fine vacanza sabato',
    'ultimo giorno di vacanza domenica; primo giorno di ferie lunedì; rientro dalle ferie lunedì; fare la spesa prima di partire',
    'partire per Roma sabato; vado a Roma sabato; vado a roma in palestra da lunedì a mercoledì; vado a correre domani',
    'vado dal dentista martedì; vado in banca lunedì; andiamo a cena fuori sabato; andiamo al mare domenica',
    'parto per Milano domani alle 7; torno a casa alle 18; tornare in palestra; sono a dieta fino a giugno; sono a Milano lunedì',
    'sono in smart working fino a venerdì; sono di turno sabato e domenica; sono reperibile dal 2 al 9 gennaio',
    'sono in casa domani mattina; lunedì sono dal medico; domani sono in ufficio; domani sono fuori; ho la febbre',
    'ho mal di testa da ieri; prendere la medicina fino a venerdì; antibiotico per una settimana; palestra per un mese',
    'ferie: mandare il modulo entro venerdì; modulo ferie entro il 10; firmare le ferie di Paolo',
    'assicurazione viaggio dal 2 al 9 gennaio; prenotare volo per Lisbona dal 2 al 9 gennaio; volo per Lisbona sabato alle 9',
    'valigia per il viaggio; biglietti del viaggio di nozze; annulla la prenotazione della vacanza; disdire la vacanza',
    'cancella le ferie di Marco; finire la relazione; finisci la presentazione; ferma tutto alle 18; riprendi la lettura',
    'riprendere la palestra lunedì; riattiva l\'abbonamento; attiva la sim; attiva il wifi; sospendi l\'abbonamento',
    'sospendere l\'abbonamento per le vacanze; interrompi la registrazione; ricomincio la dieta lunedì; ricominciamo il corso lunedì',
    'si parte alle 6; si riparte alle 8; sono qui per aiutare; sono qui sotto; eccomi alle 8; sono tornato in palestra',
    'siamo stati al ristorante; siamo stati bene; sono stato bravo; ero al telefono; ero fuori; sono stata fuori; andare in vacanza',
    'vorrei una vacanza; voglio andare in vacanza con Marta; pensare alle vacanze; idee per le vacanze estive',
    'vacanze: scegliere la casa; casa vacanze dal 10 agosto; casa vacanza a Ostuni dal 10 al 20 agosto; foto delle vacanze',
    'compiti delle vacanze entro il 7; compiti per le vacanze; libri per le vacanze; fine settimana al mare; weekend a Venezia',
    'vado in palestra da lunedì a venerdì; vado in piscina dal 2 al 9; vado in ufficio da lunedì a mercoledì',
    'vado a lezione da lunedì a venerdì; vado a correre da lunedì a venerdì; sono a casa da lunedì a mercoledì; sono tornato da scuola',
    'sono tornata dalla spesa; vorrei andare in vacanza in Grecia; vorrei andare in vacanza ad agosto; vacanza: comprare i biglietti',
    'decidere dove andare in vacanza; decidere le ferie con Marta entro venerdì; chiedere a Paolo quando va in ferie',
    'guardare offerte vacanze; richiesta ferie; richiesta ferie agosto; piano ferie; piano ferie entro venerdì',
    'confermare le ferie dal 10 al 20 agosto; inserire le ferie dal 10 al 20 agosto nel gestionale; mandare le date delle ferie',
    'comunicare le ferie dal 10 al 20 agosto all\'ufficio; ultimi acquisti prima della vacanza; fare benzina prima di partire sabato',
    'parto in treno sabato alle 8; parto alle 8; parto presto domani; partenza sabato; partenza per Lisbona sabato alle 9',
    'ritorno da Lisbona il 9; torno a Milano lunedì; torno tardi; torno dopo le 20; torno subito; torno tra dieci minuti',
    'sono via alle 10; sono fuori stasera; sono fuori a pranzo domani; sono fuori casa fino alle 18; sono fuori fino alle 18',
    'sono al mare domenica; sono al lavoro fino alle 18; sono in vacanza, chiamare il gattile; malato; medico per la malattia',
    'certificato di malattia entro domani; mandare il certificato di malattia; malattia: chiamare l\'Inps',
    'visita di controllo dopo la malattia; viaggio: fare il check-in domani; viaggio di lavoro a Milano martedì; viaggio di lavoro',
    'trasferta a Torino giovedì; guardare il film sulle vacanze; playlist vacanza; album delle vacanze; annulla la vacanza di Marta',
    'metti in pausa lo sport fino a lunedì; metti in pausa la musica; metti in pausa l\'abbonamento della palestra per un mese',
    'sospendi la palestra fino a febbraio; sospendere la palestra per un mese; pausa caffè alle 10; pausa pranzo; pausa di 10 minuti',
    'mi prendo una pausa; mi prendo una pausa di dieci minuti; mi fermo un attimo; mi fermo a cena da Marco venerdì; stacco alle 18',
    'stacco la luce; riparto alle 18; ripartire con la dieta lunedì; ricomincia la scuola il 7 gennaio',
    'ricomincio la palestra il 7 gennaio; riprendo il corso il 7; finire le vacanze; le vacanze di Marco iniziano sabato',
    'iniziano i saldi sabato; inizia la scuola lunedì; inizia il corso lunedì; vacanze scuola dal 23 dicembre al 6 gennaio',
    'la scuola è chiusa per le vacanze dal 23 al 6; ufficio chiuso per ferie dal 10 al 20 agosto; chiusura per ferie',
    'il dentista è in ferie fino al 7; il medico è in ferie fino al 7; Marta va in vacanza sabato; Marco è via fino a lunedì',
    'mamma è malata; mamma è malata da ieri; il gatto è malato; portare il gatto dal veterinario: è malato da ieri',
    'sono malato di calcio; ero stanco; ero in ritardo; sono stato a Roma; sono stato a Roma ieri',
    'sono stato in vacanza a Roma: fare l\'album; siamo andati al cinema; sono andato a correre; sono andata in palestra',
    'sono andato dal dentista ieri; ho avuto una riunione; ho avuto un\'idea; ho fatto la spesa; ho fatto una settimana di dieta',
    'ho fatto palestra lunedì; ho finito; ho finito la relazione; ho finito di studiare; eccomi qui per aiutarti; eccomi pronto',
    'si parte!; si parte sabato; andiamo; andiamo a Roma sabato; vado da Marco nel weekend; vado al Conad nel weekend',
    'vado all\'Ikea sabato e domenica; sono a casa; sono a casa malato; sono in casa; sto a casa; sto bene; sto male',
    'sono in vacanza? controllare il calendario; vacanze: 3 idee; buone vacanze; auguri di buone vacanze a Marta; buone ferie',
    'lista per le vacanze; cose da portare in vacanza; fare la lista delle cose da portare in vacanza',
    'fare i compiti delle vacanze da lunedì a venerdì; leggere un libro in vacanza; studiare in vacanza un\'ora al giorno',
    'allenarmi anche in vacanza; prenotare il traghetto dal 10 al 24 agosto; cercare casa al mare dal 10 al 24 agosto',
    'affittare la casa al mare per una settimana; hotel a Roma dal 2 al 5; corso di sci dal 2 al 6 gennaio',
    'campo estivo di Luca dal 14 al 25 giugno; gita a Venezia sabato; gita scolastica dal 12 al 15 aprile; nonna da noi fino a domenica',
    'i nonni sono da noi dal 2 al 6; tenere il cane di Marta dal 2 al 9 gennaio; annaffiare le piante di Marco dal 2 al 9 gennaio',
    'Marta è in ferie dal 2 al 9 gennaio; turno di notte dal 2 al 5; sono di turno dal 2 al 5; reperibilità dal 2 al 9 gennaio',
    'smart working da lunedì a mercoledì; dieta fino al 6 gennaio; antibiotico fino a domenica; aspirina per tre giorni',
    'riposo per tre giorni; stare a riposo fino a domenica; fermare la macchina; ferma la musica; ferma le notifiche',
    'ferma il promemoria; attiva i promemoria; attiva le notifiche; attiva il buongiorno; attiva Siri; segna la palestra lunedì',
    'segna la riunione dal 2 al 5; annulla tutto; annulla l\'ultima; togli tutto; togli la pausa pranzo; elimina la palestra',
    'cancella tutto; riprendi il focus; riprendi da dove eravamo; riprendi il timer; tornare dal medico; tornare in vacanza',
    'tornare al lavoro il 7; tornato il pacco; tornata la luce; finito; finita la spesa; finite le pile; fine; fine corso venerdì',
    'fine del mese pagare l\'affitto; valigia vacanza sabato; comprare le guide per il viaggio a Lisbona; scegliere le date delle ferie',
    'chiedere ferie il 4 gennaio; chiedi ferie per lunedì; rispondere a Marta per le vacanze',
    'prenotare il campeggio dal 10 al 20 agosto; prenotare il traghetto per la Sardegna il 10 agosto',
    'pagare il saldo della vacanza entro il 10; vedere le foto della vacanza con Luca sabato; organizzare le vacanze estive entro marzo',
    'vado a prendere Luca alle 16; vado a letto presto; vado a scuola lunedì; vado in posta domani; vado in centro sabato pomeriggio',
    'vado a cena da Paola venerdì; vado a sciare domenica; vado a trovare la nonna dal 2 al 5; vado al lavoro fino a venerdì',
    'andiamo in piscina sabato e domenica; andiamo a sciare nel weekend; andiamo dal notaio lunedì; partiamo alle 7 domani',
    'partire presto lunedì; partita di calcetto sabato; partita di Luca domenica alle 10; torno in ufficio lunedì alle 9',
    'tornare a scuola il 7 gennaio; rientro a scuola il 7 gennaio alle 8; rientrare entro le 20; sono libero sabato',
    'sono occupato fino alle 17; sono al corso fino a mercoledì; sono in presentazione fino alle 12; sono da Marta fino alle 18',
    'sono da mamma domenica; sono al telefono; sono in coda alla posta; sono pronto; sono arrivato; sono arrivata a casa; sono uscito',
    'sto arrivando; sto lavorando fino alle 19; sto cercando casa a Roma; sto a dieta fino al 15 gennaio; resto a casa domani',
    'resto in ufficio fino alle 20; rimango a cena da Luca; mi fermo dal benzinaio; mi fermo al supermercato domani',
    'prendo un giorno di riposo; prendo il treno delle 9 per Roma; prendo Luca da scuola tutta la settimana; faccio la spesa sabato',
    'faccio ginnastica per una settimana; faccio il turno di notte fino a venerdì; ho il turno di notte fino a venerdì',
    'ho un corso dal 4 all\'8 gennaio; ho gli esami dal 11 al 20 gennaio; ho il compleanno di Marta sabato',
    'ho la macchina dal meccanico fino a mercoledì; ho ospiti fino a domenica; ho i nonni a casa dal 2 al 6 gennaio',
    'la macchina è dal meccanico fino a mercoledì; la palestra è chiusa fino al 6 gennaio; la palestra è chiusa per ferie',
    'il negozio riapre il 7 gennaio; il mercato non c\'è fino al 6 gennaio; non ci sono più uova; non c\'è pane; non sono sicuro',
    'non sono riuscito a chiamare Luca; non vado in palestra lunedì; non vado più in palestra; non andiamo più al cinema',
    'non dimenticare le ferie; non perdere la serie; la serie su Netflix; guardare la serie nuova sabato; finire la serie sabato',
    'serie di esercizi per la schiena; tre serie di addominali; riprendere le abitudini; sospendi la newsletter',
    'sospendere il pagamento fino a marzo; ferma la lavatrice alle 11; ferma tutto; blocca la carta; blocca la carta fino a domani',
    'eccomi a chiedere il preventivo; fine lavori il 20 gennaio; fine turno alle 22; fine anno: bilancio; finito il latte',
    'basta zucchero; niente dolci fino al 6 gennaio; niente caffè per una settimana; niente palestra oggi; vacanza al mare: prenotare',
    'prenotazione vacanza dal 10 al 24 agosto; preventivo vacanza Sardegna; chiamare l\'agenzia per la vacanza a Lisbona',
    'la vacanza costa 800 euro; pagare la seconda rata della vacanza il 10 gennaio; dire a Marco che sono in vacanza fino al 6',
    'avvisare i clienti che sono in ferie dal 10 al 24 agosto; impostare la risposta automatica: sono in ferie fino al 7',
    'mettere la risposta automatica per le ferie; messaggio fuori ufficio dal 10 al 24 agosto; scrivere che sono malato',
    'mandare il certificato: sono malato fino a venerdì; chiamare il medico, sono malato da lunedì; sono malato, chiamare il medico',
    'sono in vacanza ma devo finire la relazione; in vacanza ricordarsi le pastiglie; quando sono in vacanza chiamare la nonna',
    'prima di andare in vacanza svuotare il frigo; dopo le vacanze iniziare la dieta; dopo le ferie prenotare il dentista',
    'durante le vacanze ripassare matematica; per le vacanze comprare le pinne; finite le vacanze tornare in palestra',
    'sono tornate le bollette; sono tornato a correre; è tornato il pacco di Luca; tornare a prendere il pacco',
    'eccomi, ricordami di chiamare Luca; sono qui, aggiungi il latte; sono di nuovo senza latte; riparti da zero',
    'ripartire da capo con il corso; fine vacanze Luca 7 gennaio; inizio scuola 7 gennaio; inizio corso il 10 gennaio',
    'inizio ferie Marta 10 agosto; comincio la dieta lunedì; comincio a studiare domani; parto cesareo di Marta il 10 gennaio',
    'data del parto il 10 marzo; andata e ritorno Roma sabato; vado e torno in giornata; fuori i rifiuti domani sera; via i rifiuti',
    'via Roma 15 alle 10; fuori la carta giovedì; giro in bici sabato e domenica; viaggio nel tempo: leggere il libro',
    'settimana bianca: noleggiare gli sci; sono in vacanza fino al 6 gennaio e la bolletta scade il 4',
    'vado in vacanza sabato e la macchina è dal meccanico; vado in vacanza il 3 con Marta e compro i biglietti',
    'vado al mare sabato con Marta e Luca; vado a Roma sabato e a Napoli domenica; sono in vacanza con Marta e devo pagare l\'affitto',
    'parto sabato con Marta e la valigia è da fare; vado in vacanza dal 3 al 10 e il gatto va dalla nonna',
    'sono malato fino a venerdì e la riunione salta'
  ];

  const at = (day, hour = 10) => utils.parseISODate(day).getTime() + hour * 60 * 60 * 1000;

  /** Che cosa si capisce, come nelle chiavi: 'go - 2027-01-06', 'until 2027-01-09', 'back', oppure 'null'. */
  function told(text, now) {
    const said = AW.read(text, now);
    if (!said) return 'null';
    const days = 'from' in said ? [said.from || '-', said.to || '-'] : 'to' in said ? [said.to] : [];
    return [said.kind].concat(days).join(' ');
  }

  /** Le frasi di una tabella che non danno quello che c'è scritto: vuoto se vanno bene tutte. */
  const wrong = (table, now) => [].concat(...Object.keys(table).map(expected => table[expected].join('; ').split('; ')
    .filter(text => told(text, now) !== expected).map(text => text + ' → ' + told(text, now) + ', non ' + expected)));

  test('away.read: giovedì 31 dicembre, le frasi della vacanza e i loro giorni', () => {
    assertEqual(wrong(SAID, at('2026-12-31')), []);
  });

  test('away.read: il 2 gennaio, una vacanza a cavallo dell\'anno è già cominciata', () => {
    assertEqual(wrong(IN_JANUARY, at('2027-01-02')), []);
  });

  test('away.read: il 4 agosto, il mese detto per nome è questo', () => {
    assertEqual(wrong(IN_AUGUST, at('2027-08-04')), []);
  });

  test('away.read: le frasi che dicono anche altro non sono una vacanza', () => {
    assertEqual(wrong({ null: OTHER }, at('2026-12-31')), []);
  });

  test('away.read: niente, una domanda e una frase troppo lunga', () => {
    assertEqual([null, undefined, '', '   ', '.', 'sono in vacanza?', 'sono in vacanza fino al 6 gennaio ?'].map(text => told(text, at('2026-12-31'))), Array(7).fill('null'));
    const long = 'sono in vacanza ' + 'con la famiglia '.repeat(9);
    assert(long.length > AW.MAX, 'più lunga del massimo');
    assertEqual(told(long, at('2026-12-31')), 'null');
  });

  test('away.read: scritta in tutti i modi è la stessa frase', () => {
    const same = ['sono in vacanza fino al 6 gennaio', 'SONO IN VACANZA FINO AL 6 GENNAIO', '  Sono in vacanza,  fino al 6 gennaio!! ', 'Sono in vacanza fino al 6 gennaio.', 'sono in vacanza fino al 6/1',
      'sono in vacanza fino al 6/1/2027', 'sono in vacanza fino a mercoledì 6', 'Sono in vacanza fino a mercoledì 6 gennaio 2027 \ud83c\udf34'];
    assertEqual(same.map(text => told(text, at('2026-12-31'))), same.map(() => 'go - 2027-01-06'));
    assertEqual(['sono in vacanza dall\'8 al 10', 'sono in vacanza dall’8 al 10'].map(text => told(text, at('2026-12-31'))), Array(2).fill('go 2027-01-08 2027-01-10'));
  });

  /** Un generatore di numeri a caso che si può ripetere: con lo stesso seme dà sempre gli stessi. */
  function random(seed) {
    let state = seed;
    return max => {
      state = (state * 1103515245 + 12345) % 2147483648;
      return Math.floor(state / 65536) % max;
    };
  }

  const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  const day = iso => Number(iso.slice(8));
  const month = iso => MONTHS[Number(iso.slice(5, 7)) - 1];
  const to = iso => ([1, 8, 11].includes(day(iso)) ? 'all\'' : 'al ');
  const from = iso => ([1, 8, 11].includes(day(iso)) ? 'dall\'' : 'dal ');

  test('a caso: un periodo qualunque, già cominciato o ancora da venire, si legge giusto in tutti i modi di dirlo', () => {
    const pick = random(31);
    const failed = [];
    for (let i = 0; i < 400; i += 1) {
      const today = utils.addDays('2026-01-01', pick(1500));
      const first = utils.addDays(today, pick(200) - 20);
      const last = utils.addDays(first, 1 + pick(27));
      if (last < today) continue;
      const near = first.slice(0, 7) === last.slice(0, 7) || day(first) > day(last); // il mese del primo si può non dire
      const ways = [
        from(first) + day(first) + ' ' + month(first) + ' ' + to(last) + day(last) + ' ' + month(last),
        from(first) + day(first) + '/' + Number(first.slice(5, 7)) + ' ' + to(last) + day(last) + '/' + Number(last.slice(5, 7)),
        from(first) + day(first) + ' ' + month(first) + ' ' + first.slice(0, 4) + ' ' + to(last) + day(last) + ' ' + month(last) + ' ' + last.slice(0, 4)
      ].concat(near ? from(first) + day(first) + ' ' + to(last) + day(last) + ' ' + month(last) : []);
      ['sono in vacanza ', 'ferie '].forEach(start => ways.forEach(way => {
        const result = told(start + way, at(today, 1 + pick(22)));
        if (result !== 'go ' + first + ' ' + last) failed.push(today + ': ' + start + way + ' → ' + result);
      }));
    }
    assertEqual(failed, []);
  });

  test('a caso: al ritorno, un periodo dell\'ultimo mese', () => {
    const pick = random(7);
    const failed = [];
    for (let i = 0; i < 300; i += 1) {
      const today = utils.addDays('2026-01-01', pick(1500));
      const last = utils.addDays(today, -1 - pick(10));
      const first = utils.addDays(last, -1 - pick(19));
      const said = 'sono stato in vacanza ' + from(first) + day(first) + ' ' + month(first) + ' ' + to(last) + day(last) + ' ' + month(last);
      if (told(said, at(today)) !== 'been ' + first + ' ' + last) failed.push(today + ': ' + said + ' → ' + told(said, at(today)));
    }
    assertEqual(failed, []);
  });
})();
