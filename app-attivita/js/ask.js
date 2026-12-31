/*
 * Aura Tasks — le domande sull'app (P-017, passo 17.2; specifica in docs/guida.md): «come faccio a rimandare un'attività?»,
 * «a cosa servono le stelline?», «che cosa sai fare?». Ad Aura, a Siri o in «Cerca», risponde la guida (js/guide.js), e il
 * server non serve. Solo funzioni pure, niente DOM.
 * Le frasi di tutti i giorni sono molte di più, e tante cominciano uguale: «come arrivo in stazione?», «dove compro il regalo?».
 * Per questo servono due cose: una frase che comincia come una domanda su come si fa, e una voce che risponde di sicuro
 * (Aura.guide.match). Nel dubbio non è una domanda sull'app, e va dove andava prima.
 */
(function (Aura) {
  'use strict';

  const { search: S, guide: G } = Aura;

  const APP = '(?:aura|l app|app|quest app|questa app|l applicazione|questa applicazione)';
  const starts = patterns => patterns.map(one => new RegExp('^' + one));
  const whole = patterns => patterns.map(one => new RegExp('^' + one + '$'));

  // Quello che si dice prima della domanda: «ehi», «scusa», «mi sai dire», «non ho capito»
  const OPENER = new RegExp('^(?:(?:' + [
    'ehi siri|hey siri|ehi|hey|ciao|scusa|scusami|senti|ok|allora|ma|e|aura|per favore|per piacere|una domanda|domanda',
    'sai|sai dirmi|mi sai dire|sapresti dirmi|dimmi|mi dici|mi puoi dire|puoi dirmi',
    'mi puoi spiegare|puoi spiegarmi|mi spieghi|spiegami|mi insegni|insegnami',
    'mi fai vedere|fammi vedere|fammi capire|mi mostri|mostrami|puoi mostrarmi|mi ricordi|ricordami',
    'vorrei sapere|voglio sapere|vorrei capire|volevo sapere|volevo chiederti',
    'non so|non ho capito|non capisco|non mi ricordo|non ricordo'
  ].join('|') + ') )+(?=\\S)');

  // Chi chiede di tutto: risponde la guida intera
  const EVERYTHING = whole([
    '(?:che cosa|cosa|che) (?:sai|puoi|sa|puo) fare(?: tu| per me| di bello| anche| ' + APP + ')*',
    '(?:che cosa|cosa) (?:posso|si puo|potrei) (?:fare|chiedere|dire) (?:con |a )?(?:te|' + APP + '|qui|qui dentro)',
    '(?:che cosa|cosa) (?:posso|potrei) (?:chiederti|dirti|domandarti|farti fare)',
    'come (?:ti uso|ti si usa|funzioni|funziona|si usa|si fa|lavori)(?: ' + APP + '| tutto)?',
    'come (?:uso|usare|imparo a usare) ' + APP,
    '(?:quali|che|quante) (?:sono le )?(?:tue )?(?:funzioni|funzionalita|comandi|cose|frasi)'
      + '(?: (?:hai|ci sono|ha ' + APP + '|sai fare|conosci|capisci|di ' + APP + '))?',
    '(?:aiuto|help|guida|la guida|istruzioni|le istruzioni|tutorial|manuale|funzioni|tutte le funzioni)',
    '(?:apri|aprimi|mostra|voglio|vorrei|dov e|dove sono|dove trovo|c e|ci sono)(?: vedere)? '
      + '(?:una |la |le |il |un |delle )?(?:guida|istruzioni|tutorial|manuale|funzioni)(?: di ' + APP + ')?'
  ]);

  // Chi chiede le novità dell'app (passo 17.3): risponde «Avere l'ultima versione», che ci porta
  const HERE = '(?: (?:di |in |su |dell |nell )?' + APP + ')?';
  const LATEST = whole([
    '(?:che cosa|cosa|che) c e di nuovo' + HERE,
    '(?:che cosa (?:e|hai)|cosa (?:e|hai)|cos e) cambiato' + HERE,
    '(?:(?:quali sono|ci sono|c e qualche|hai|che) )?(?:(?:le|delle|ultime|le ultime) )?novita(?: (?:ci sono|hai|ci sono state))?' + HERE,
    '(?:che|quale) versione (?:ho|hai|uso|e)' + HERE,
    APP + ' si aggiorna(?: da sola| da solo| in automatico| automaticamente)?'
  ]);

  // Come comincia una domanda su come si fa una cosa; quello che resta è la cosa. Le eccezioni sono domande d'altro genere:
  // «come va?», «come hai dormito?», «dove andiamo in vacanza?», «posso riposarmi?», «non riesco a concentrarmi»
  const HOW = starts([
    '(?:in che|in quale|quale|qual e il) modo ',
    'come (?!' + [
      '(?:ho|hai|ha|abbiamo|hanno|avete) ',
      '(?:va|vanno|vado|vai|sta|stai|sto|stanno|e|era|sono|sei|siamo|procede|andra) ',
      '(?:va|vai|e)$',
      '(?:la |lo |mi |ci )?vedi(?: |$)',
      'mai |mi sento |si chiama |ti (?:chiami|senti|trovi)(?: |$)'
    ].join('|') + ')',
    'come (?=vado in (?:vacanza|ferie)(?: |$))',
    'dove (?!(?:.* )?(?:vado|vai|andare|andiamo|andro|andremo|passo|passare|passiamo) (?:.* )?(?:vacanz[ae]|ferie|viaggio)(?: |$))',
    'che fine (?:fanno|fa|hanno fatto|ha fatto) ',
    '(?:che cosa|cosa|che) succede (?:a|ad|al|allo|alla|all|ai|agli|alle|se|quando) ',
    'se (?=.* (?:perdo|si perde|riparte|si ferma|si fermano|succede)(?: |$))',
    '(?=(?:perdo|si perde) .* (?:se|quando) )',
    '(?:a )?(?:che cosa|cosa|che) serv(?:e|ono) ',
    '(?:che cosa|cosa|che) (?:ci|ne|me ne) (?:faccio|posso fare|si fa) (?:con )?',
    '(?:che cosa|cosa|che) (?:e|sono|significa|significano|vuol dire|fa|fanno) '
      + '(?=(?:il|lo|la|l|i|gli|le|un|uno|una|quest[oaie]|quell[ae]|quel|quei|quegli) )',
    '(?:che )?cos e (?!in )',
    'posso (?!.*(?:pausa|riposar|fermar(?:mi|ci)|smetter))',
    '(?:c e|esiste) (?=(?:(?:la |una |qualche )?modalita |(?:un |il )?cestino(?: |$)))',
    '(?=ho (?:eliminato|cancellato) (?:.* )?(?:per (?:sbaglio|errore)|senza volere)(?: |$))',
    '(?:si puo|si possono|e possibile|c e un modo|c e modo|esiste un modo|esiste il modo|c e la possibilita) ',
    'non (?:riesco|riesco piu) (?:a|ad) (?!\\S+rmi\\b)',
    'non (?:mi )?(?=(?:trovo|vedo|arrivano|arriva|ricevo|sento|funziona|funzionano) )',
    'perche non (?:mi )?(?=(?:arrivano|arriva|ricevo|sento|vedo|trovo|funziona|funzionano|si vede|si vedono|compare|compaiono) )'
  ]);
  // «Spiegami la serie»: qui la domanda è tutta nell'inizio
  const EXPLAIN = /^(?:.* )?(?:spiegami|mi spieghi|puoi spiegarmi|mi puoi spiegare) (?:meglio |bene )?(?=\S)/;

  const found = hits => (hits.length ? { hits } : null);

  /**
   * Una frase è una domanda sull'app? `topics` sono gli argomenti che valgono su questo dispositivo (Aura.guide.topicsFor).
   * - null: no, o non si sa;
   * - { all: true }: «che cosa sai fare?», «come funziona Aura?»;
   * - { hits: [{ topic, entry }] }: le voci che rispondono, dalla più vicina.
   */
  function read(text, topics) {
    const said = S.fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(' ');
    const asked = said.replace(OPENER, '');
    if (EVERYTHING.some(one => one.test(asked) || one.test(said))) return { all: true };
    if (LATEST.some(one => one.test(asked) || one.test(said))) return found(G.match('ultima versione', topics));
    const how = HOW.find(one => one.test(asked));
    const rest = how ? asked.replace(how, '') : EXPLAIN.test(said) ? said.replace(EXPLAIN, '') : '';
    return found(rest ? G.match(rest, topics) : []);
  }

  /**
   * Per «Cerca», dove quasi sempre si cerca un'attività: come read(), con `question`, e anche per il nome di una funzione
   * («tema»). null se la guida non c'entra.
   */
  function sure(text, topics) {
    const asked = read(text, topics);
    if (asked) return { ...asked, question: true };
    return found(G.match(text, topics));
  }

  /** Per il campo della guida, dove si cerca sempre lei: prima quelle che rispondono di sicuro, poi le altre che ci somigliano. */
  function search(text, topics) {
    const { all = false, hits = [] } = sure(text, topics) || {};
    const known = new Set(hits.map(({ entry }) => entry));
    return { all, hits: all ? [] : hits.concat(G.find(text, topics).filter(({ entry }) => !known.has(entry))) };
  }

  const EVERYTHING_SAY = 'Dimmi «dentista domani alle 15», «latte e pane nella spesa» o «organizza la giornata»: ci penso io. ' +
    'Tutto il resto è nella guida.';

  /**
   * Come Aura dice una risposta di read(): { say, spoken }, nella chat e a voce, dove il titolo della voce non si vede.
   * `there`: quello che «Mostrami» fa vedere adesso c'è; se no, la risposta dice quando compare.
   */
  function answer(asked, there) {
    if (asked.all) return { say: EVERYTHING_SAY, spoken: EVERYTHING_SAY };
    const { title, text, say, when } = asked.hits[0].entry;
    const words = [text, say && 'Per esempio: «' + say + '».', !there && when].filter(Boolean).join(' ');
    return { say: words, spoken: title + '. ' + words };
  }

  Aura.ask = { read, sure, search, answer };
})(window.Aura = window.Aura || {});
