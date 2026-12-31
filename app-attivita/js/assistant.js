/*
 * Aura Tasks — assistente con l'IA: logica pura (specifica in docs/assistente.md).
 * Prepara ciò che si manda al server (attività con sigle, memoria breve), ricontrolla la risposta con le regole del
 * modulo, decide che cosa è automatico e che cosa chiede secondo i permessi, applica, registra nell'elenco e annulla.
 * Niente DOM, niente localStorage, niente rete: l'ora è sempre un parametro, così i test sono ripetibili.
 * Regola fissa: completare ed eliminare non sono mai automatici, con nessun permesso; nemmeno i passi proposti da
 * «Dividi in passi» (P-009, passo 9.4), che aspettano sempre un tocco.
 */
(function (Aura) {
  'use strict';

  const { utils, deadline: DL, lists: LS, tasks: T, checklist: CK, aisles: AI, nlp, recall: RC, suggest: SG, steps: ST } = Aura;

  const ASSISTANT = {
    messageMax: 500,
    tasksMax: 40,
    titleMax: 120,
    horizonDays: 7,      // oltre a in ritardo, oggi e senza data: i prossimi 7 giorni
    memory: { max: 3, ttlMs: 10 * 60 * 1000, said: 500, reply: 200 },
    autoMax: 3,          // più di 3 azioni automatiche nello stesso messaggio: diventano tutte domande
    stepsMax: 8,         // passi di un'azione «steps» (P-009), come il server: da 2 a 8
    listShown: 5,        // attività mostrate per «che cosa ho nella lista Lavoro?» (P-013): le altre le conta
    thingsShown: 10,     // e cose da spuntare (P-016), che sono solo nomi
    whichMax: 3,         // se la frase può dire più di un'attività, al massimo tre domande
    open: { reuseMs: 3 * 60 * 60 * 1000, perDay: 8, waitMs: 4000, returnMs: 30 * 60 * 1000 },
    log: { max: 50, keepMs: 30 * utils.DAY_MS },
    // Permessi e interruttori, all'inizio (aura-tasks:prefs.assistant). Senza consenso (consentAt) non parte niente.
    defaults: { enabled: false, voice: true, autoAdd: true, autoEdit: false, consentAt: null }
  };

  // Scelte di «Quanto tempo hai?» con un numero (senza «120+»): i minuti detti si salvano sulla più vicina per difetto.
  const CHIPS = SG.SUGGEST.minutes.filter(minutes => minutes !== null);
  const ORIGINS = ['text', 'voice', 'siri', 'claude'];
  // Gli avvisi per le frasi della casella dicono da dove vengono; 'inbox' quando ci sono frasi di Siri e di Claude insieme.
  const FROM = { siri: 'Da Siri: ', claude: 'Da Claude: ', inbox: 'Da Siri e da Claude: ' };
  const LOG_TYPES = ['add', 'update', 'correct'];
  const DID_TYPES = ['add', 'update', 'suggest', 'ask', 'steps'];
  const CHANGE_TYPES = ['add', 'update', 'complete', 'delete']; // le azioni che cambiano qualcosa (non le proposte)

  const TEXTS = {
    failed: 'Non ci sono riuscita: prova a dirlo in un altro modo.',
    split: 'Adesso non riesco: scrivi tu i passi.', // «Dividi in passi» senza risposta (P-009, passo 9.4)
    whichTask: 'Di quale attività parli? Dimmi il suo nome.', // «spostala nella lista Casa» senza niente prima (P-013)
    nothingFits: 'Con questo tempo e questa energia non trovo niente di adatto.'
  };

  /* ---------- Piccoli aiuti ---------- */

  const clean = value => String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  const cut = (text, max) => (text.length <= max ? text : text.slice(0, max - 1).trimEnd() + '…');
  /** Titoli confrontati senza maiuscole, accenti e spazi doppi: «Caffè» e «caffe» sono lo stesso titolo. */
  const fold = text => clean(text).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const momentOf = ms => ({ date: utils.todayISO(ms), time: utils.formatTime(new Date(ms)) });

  function sameFields(a, b) {
    return T.sameFields(a, b); // anche la regola delle ripetizioni, che è un oggetto (P-005)
  }

  /** Fascia della giornata, come il saluto: mattina (5–12), pomeriggio (12–18), sera. */
  function partOfDay(ms) {
    const hour = new Date(ms).getHours();
    if (hour >= 5 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 18) return 'afternoon';
    return 'evening';
  }

  /** Impronta breve di un testo (djb2), per riconoscere la stessa lista senza salvarla. */
  function hash(text) {
    let value = 5381;
    for (let i = 0; i < text.length; i++) value = ((value << 5) + value + text.charCodeAt(i)) | 0;
    return (value >>> 0).toString(36);
  }

  /* ---------- Memoria breve ---------- */

  /** Gli scambi degli ultimi 10 minuti, al massimo 3, dal più vecchio. */
  function recentExchanges(memory, now) {
    const { max, ttlMs } = ASSISTANT.memory;
    return (Array.isArray(memory) ? memory : []).filter(item => item && now - item.at <= ttlMs && item.at <= now + 60000).slice(-max);
  }

  /** Aggiunge uno scambio: { said, reply, did: [{ type, taskId, after? }] }. Restituisce la memoria nuova. */
  function addExchange(memory, exchange, now) {
    const { max, said, reply } = ASSISTANT.memory;
    const item = {
      at: now,
      said: cut(clean(exchange.said), said),
      reply: cut(clean(exchange.reply), reply),
      did: (exchange.did || []).filter(entry => entry && DID_TYPES.includes(entry.type) && typeof entry.taskId === 'string')
    };
    return recentExchanges(memory, now).concat([item]).slice(-max);
  }

  /* ---------- Ciò che si manda ---------- */

  /** Le attività da mandare: in ritardo, oggi, in scadenza, senza data e prossimi 7 giorni, in quest'ordine; al massimo 40. */
  function selectTasks(tasks, today) {
    const limit = utils.addDays(today, ASSISTANT.horizonDays);
    const rank = task => (!task.date ? (DL.isNear(task, today) ? 2 : 3) : task.date < today ? 0 : task.date === today ? 1 : 4);
    return tasks
      .filter(task => !task.done && (!task.date || task.date <= limit))
      .sort((a, b) => rank(a) - rank(b) ||
        (a.date || '').localeCompare(b.date || '') ||
        (a.time ? 0 : 1) - (b.time ? 0 : 1) || (a.time || '').localeCompare(b.time || '') ||
        T.compareByPlace(a, b))
      .slice(0, ASSISTANT.tasksMax);
  }

  /**
   * La richiesta per POST /api/assistant/chat. Opzioni:
   * - kind: 'message', 'open' (proposta all'apertura) oppure 'siri' (una frase della casella, di Siri o di Claude: per il server valgono uguali);
   * - message: il testo dell'utente (vuoto per 'open');
   * - now: l'istante attuale; at: il momento a cui riferire giorno e ora (per Siri, la dettatura). Di base at = now;
   * - context: l'ultima scelta di tempo ed energia { minutes, energy };
   * - memory: la memoria breve.
   * Restituisce { payload, refs }: `refs` traduce le sigle (t1, t2…) negli id delle attività. Gli id non partono mai.
   */
  function buildRequest(tasks, { kind = 'message', message = '', now, at = now, context = {}, memory = [] }) {
    const list = selectTasks(tasks, utils.todayISO(at));
    const refs = {};
    const refOf = {};
    const payloadTasks = list.map((task, index) => {
      const ref = 't' + (index + 1);
      refs[ref] = task.id;
      refOf[task.id] = ref;
      const date = task.date || null;
      return { ref, title: cut(clean(task.title), ASSISTANT.titleMax), duration: task.duration, energy: task.energy, date, time: date && task.time ? task.time : null };
    });
    const recent = recentExchanges(memory, now).map(item => ({
      said: item.said,
      reply: item.reply,
      did: item.did.filter(entry => refOf[entry.taskId]).map(entry => entry.type + ' ' + refOf[entry.taskId])
    }));
    const payload = {
      kind,
      message: kind === 'open' ? '' : cut(clean(message), ASSISTANT.messageMax),
      now: momentOf(at),
      context: { minutes: context.minutes == null ? null : context.minutes, energy: context.energy || null },
      tasks: payloadTasks,
      recent
    };
    return { payload, refs };
  }

  /**
   * La richiesta di «Dividi in passi» dal foglio dell'attività (P-009, passo 9.4): solo titolo, durata ed energia
   * scritti nel foglio, con la sigla `t1`. Niente ora, messaggio, memoria breve né altre attività (passo 9.3).
   */
  function buildStepsRequest({ title, duration, energy }) {
    return {
      kind: 'steps',
      tasks: [{ ref: 't1', title: cut(clean(title), ASSISTANT.titleMax), duration, energy, date: null, time: null }]
    };
  }

  /** I titoli di un'azione «steps», ripuliti come quelli del foglio: al massimo 8; null se ne restano meno di 2. */
  function stepTitles(list) {
    if (!Array.isArray(list)) return null;
    const titles = list.map(title => ST.cleanTitle(title)).filter(Boolean).slice(0, ASSISTANT.stepsMax);
    return titles.length >= 2 ? titles : null;
  }

  /** I passi proposti per `t1` nella risposta a buildStepsRequest(): la prima azione «steps» valida; null se non c'è. */
  function stepsFrom(reply) {
    const actions = Array.isArray(reply && reply.actions) ? reply.actions : [];
    for (const action of actions) {
      const titles = action && action.type === 'steps' && action.task === 't1' ? stepTitles(action.steps) : null;
      if (titles) return titles;
    }
    return null;
  }

  /* ---------- Tempo ed energia detti ---------- */

  /** La scelta di «Quanto tempo hai?» da salvare per dei minuti detti: la più vicina per difetto; da 120 in su «120+». */
  function chipFor(minutes) {
    if (minutes >= 120) return null;
    const below = CHIPS.filter(chip => chip <= minutes);
    return below.length ? below[below.length - 1] : CHIPS[0];
  }

  /**
   * Tempo ed energia detti nel messaggio (`context` della risposta), rispetto alla scelta attuale.
   * Restituisce null se non ha detto niente, altrimenti { use, save }: `use` vale per la proposta di adesso
   * (i minuti così come sono stati detti), `save` va nelle preferenze (la scelta più vicina per difetto).
   */
  function contextOf(said, choice) {
    if (!said || (!said.minutes && !said.energy)) return null;
    const use = { minutes: said.minutes || choice.minutes, energy: said.energy || choice.energy };
    const save = { minutes: said.minutes ? chipFor(said.minutes) : choice.minutes, energy: use.energy };
    if (save.minutes !== null && !CHIPS.includes(save.minutes)) save.minutes = chipFor(save.minutes);
    return { use, save };
  }

  /* ---------- La risposta: che cosa è automatico e che cosa chiede ---------- */

  /**
   * Ricontrolla la risposta del server e decide. Opzioni:
   * - tasks, refs (da buildRequest), perms { autoAdd, autoEdit };
   * - now: adesso; at: il momento della frase (per Siri, la dettatura; «domani» si conta da lì);
   * - message: il testo dell'utente, letto anche con le regole di js/nlp.js;
   * - memory: la memoria breve (per le correzioni); choice: la scelta attuale di tempo ed energia, con `strict` se
   *   l'utente li ha appena scelti (Aura.suggest.candidates);
   * - list: l'id della lista che la frase dice (P-013, passo 13.3), tra le `lists`: va alle aggiunte e alla modifica, se è
   *   una sola. `move` quando la risposta è di listReply(): le modifiche mettono solo la lista, tutte; 'which' chiede per
   *   ognuna, perché la frase può dire più di un'attività.
   * Restituisce { auto, ask, proposal, context, say, recall, modelSay }:
   * - auto e ask: le azioni, già validate. Ognuna ha `kind` (add, update, complete, delete, steps) e, se diventa
   *   domanda per un freno, `brake` ('words', 'past', 'duplicate', 'many', 'which'). I passi proposti (`steps`, P-009
   *   passo 9.4) sono sempre una domanda, con `steps` (i titoli che ci stanno) ed `existing` (quanti passi ha già);
   * - proposal: { taskId, reason } solo se l'attività è tra tutte le candidate delle regole (Aura.suggest.candidates);
   * - say: la frase del modello quando vale (proposte, nessuna azione), oppure una frase dell'app; null se le frasi
   *   le scrive l'app dalle azioni (describeDone, askText). `recall` è la stessa per la memoria breve, senza liste.
   */
  function planReply(reply, { tasks, refs, perms, now, at = now, message = '', memory = [], choice, list = null, lists = [], move = null }) {
    const today = utils.todayISO(now);
    const spokenDay = utils.todayISO(at);
    const actions = Array.isArray(reply && reply.actions) ? reply.actions : [];
    const context = contextOf(reply && reply.context, choice);
    const use = context ? { ...context.use, strict: true } : choice;
    const edits = actions.filter(action => action && (action.type === 'add' || action.type === 'update')).length;
    // Giorno e ora letti dalle regole: valgono solo con una sola aggiunta o modifica (la frase non dice a quale va un'ora).
    const words = message && edits === 1 ? nlp.parseDetails(message, new Date(at)) : null;
    // Le ore e i giorni nominati, con tutte le loro letture: servono a capire se la frase dice un valore che c'è già.
    const said = words ? saidIn(message, spokenDay) : { times: [], days: [] };
    const recent = recentExchanges(memory, now);
    const openTask = id => tasks.find(task => task.id === id && !task.done) || null;
    // Una sola modifica e nient'altro: può essere una correzione senza nome («no, facciamo alle 5»), che va
    // all'attività dell'ultimo scambio anche se il modello ne ha indicata un'altra.
    const changes = actions.filter(action => action && CHANGE_TYPES.includes(action.type));
    const lone = changes.length === 1 && changes[0].type === 'update' ? changes[0] : null;
    const redirect = lone && !move ? correctionTarget(lone, { tasks, refs, recent, message, at }) : null;
    const entries = [];
    let invalid = 0;
    const unchanged = []; // le modifiche che non cambiano niente (l'attività è già così)
    let none = null;      // i primi passi proposti che non si possono aggiungere (P-009, passo 9.4): 10 passi, o già tutti
    let proposal = null;
    let suggested = false;

    actions.forEach(action => {
      if (!action || typeof action !== 'object') return;
      if (action.type === 'suggest') {
        suggested = true;
        const id = refs[action.task];
        const fits = id && SG.candidates(tasks, { ...use, today, now }).some(task => task.id === id);
        // Il motivo del modello arriva spesso con la minuscola («è breve»): nel foglio comincia la riga.
        if (fits && !proposal) proposal = { taskId: id, reason: utils.capitalize(clean(action.reason)) || null };
        return;
      }
      if (action.type === 'steps') {
        const entry = planSteps(action, { refs, openTask });
        if (!entry) invalid++;
        else if (entry.none) none = none || entry;
        else entries.push(entry);
        return;
      }
      let entry = null;
      if (action.type === 'add') entry = planAdd(action, { tasks, entries, words, today, spokenDay, at, list, lists });
      else if (action.type === 'update') {
        entry = planUpdate(action, { refs, openTask, words, said, today, spokenDay, at, recent, message, target: action === lone ? redirect : null, list: move || edits === 1 ? list : null });
        if (entry && move === 'which') entry.brake = 'which';
      }
      else if (action.type === 'complete' || action.type === 'delete') {
        const task = openTask(refs[action.task]);
        entry = task ? { kind: action.type, taskId: task.id, title: task.title } : null;
      }
      if (entry && entry.same) { // una modifica che non cambia niente
        unchanged.push(entry);
        return;
      }
      if (entry) entries.push(entry);
      else invalid++;
    });

    entries.forEach(entry => { entry.auto = isAutomatic(entry, perms); });
    if (entries.filter(entry => entry.auto).length > ASSISTANT.autoMax) {
      entries.forEach(entry => {
        if (!entry.auto) return;
        entry.auto = false;
        entry.brake = 'many';
      });
    }
    const auto = entries.filter(entry => entry.auto);
    const ask = entries.filter(entry => !entry.auto);

    let say = null;
    let recall = null;
    let modelSay = false;
    if (!auto.length && !ask.length) {
      const dropped = (Number(reply && reply.dropped) || 0) + invalid;
      if (suggested && !proposal) {
        // Il modello ha proposto un'attività che le regole non ammettono: vale la proposta delle regole.
        const best = SG.suggest(tasks, { ...use, today, now, random: () => 0.5 }).best;
        proposal = best ? { taskId: best.task.id, reason: null } : null;
        say = best ? 'Ti propongo «' + best.task.title + '».' : TEXTS.nothingFits;
      } else if (dropped > 0 && !proposal) {
        say = TEXTS.failed;
      } else if (unchanged.length && !proposal) {
        // Il modello direbbe «Ho spostato…», magari con un'ora letta a modo suo: ma non c'era niente da cambiare.
        const place = move ? placeOf(null, { list }, lists) : '';
        recall = unchanged.length > 1 ? 'Sono già così.' : '«' + unchanged[0].title + '» è già così.';
        say = place ? recall.replace(/così\.$/, () => place + '.') : recall;
      } else if (none && !proposal) {
        say = '«' + none.title + '» ' + (none.none === 'full' ? 'ha già ' + none.count + ' passi: per aggiungerne, togline qualcuno.' : 'ha già questi passi.');
      } else {
        say = clean(reply && reply.say);
        modelSay = true;
      }
    }
    return { auto, ask, proposal, context, say, recall: recall === null ? say : recall, modelSay };
  }

  /**
   * Un'azione «steps» (P-009, passo 9.4): i passi per un'attività da fare, sempre da confermare con un tocco («Aggiungi
   * i passi»). Con dei passi già scritti vanno dopo, fino a 10, senza quelli che ha già (Aura.steps.addable). null se
   * l'azione non vale (attività che non c'è o completata, meno di 2 passi); con `none` se non ne resta nessuno da
   * aggiungere: 'full' (l'attività ha già 10 passi, `count`) o 'same' (li ha già tutti).
   */
  function planSteps(action, { refs, openTask }) {
    const task = openTask(refs[action.task]);
    const titles = task ? stepTitles(action.steps) : null;
    if (!titles) return null;
    const existing = ST.of(task).length;
    const steps = ST.addable(ST.of(task).map(step => step.title), titles);
    if (!steps.length) return { kind: 'steps', none: existing >= ST.LIMITS.sheetMax ? 'full' : 'same', count: existing, taskId: task.id, title: task.title };
    return { kind: 'steps', taskId: task.id, title: task.title, steps, existing };
  }

  /**
   * L'ora da proporre quando il modello e le regole di js/nlp.js ne leggono una diversa: quella delle regole, come nel
   * foglio «Nuova attività» («alle 6»: il modello scrive 06:00, le regole 18:00, e la domanda dice 18:00).
   * I minuti che le regole non sanno leggere («alle 5 e mezza», «alle 5 meno un quarto») restano quelli del modello:
   * se la sua ora, portata nella stessa metà del giorno di quella delle regole, le sta a meno di un'ora, vale quella
   * (17:30 e non 17:00). Più lontana di così è un'altra ora, e vale quella delle regole.
   */
  function agreedTime(modelTime, ruleTime) {
    const { near, time } = sameHalf(modelTime, ruleTime);
    return near ? time : ruleTime;
  }

  /**
   * L'ora del modello portata nella stessa metà del giorno di quella delle regole (`time`), e se le sta a meno di
   * un'ora (`near`): allora è la stessa ora letta in due modi (06:00 e 18:00, 17:30 e 17:00), non un'altra ora.
   */
  function sameHalf(modelTime, ruleTime) {
    const minutesOf = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
    const rule = minutesOf(ruleTime);
    let model = minutesOf(modelTime);
    const gap = () => Math.min(Math.abs(model - rule), 1440 - Math.abs(model - rule));
    if (gap() > 360) model = (model + 720) % 1440; // era nell'altra metà del giorno
    return { near: gap() < 60, time: two(Math.floor(model / 60)) + ':' + two(model % 60) };
  }

  /**
   * Decisione 1 di P-002 («valore già uguale»): il giorno o l'ora letti dalle regole (`read`) sono quelli che l'attività
   * ha già (`current`)? Allora la frase non dice il valore nuovo ma quello di adesso («sposta la riunione dalle 9 alle 5»,
   * «sposta quella di domani a lunedì»), e nella domanda vale la proposta del modello.
   * Conta anche l'altra lettura della stessa parola (`lists`, da saidIn): per un giorno della settimana quello passato
   * («martedì» per un'attività di martedì scorso); per un'ora l'altra metà del giorno («dalle 9» per le 21:00) e i
   * minuti che le regole non leggono («dalle 8 e mezza», che per le regole sono le 8:00, per un'attività delle 8:30).
   */
  function dayAlreadyThere(read, current, lists) {
    if (!read || !current) return false;
    return read === current || lists.some(list => list.includes(read) && list.includes(current));
  }

  function timeAlreadyThere(read, current, lists) {
    if (!read || !current) return false;
    return read === current || lists.some(list => list.includes(current) && list.some(value => sameHalf(value, read).near));
  }

  /* ---------- Avvisi: li capiscono le regole, il modello non ne sa niente (P-011, passo 11.3) ---------- */

  /** I campi di un'attività per l'avviso che una frase chiede ({ lead, alerts }, da js/nlp.js): solo quelli detti. */
  function alertFields(alert) {
    const fields = {};
    if (alert && alert.lead !== null) fields.lead = alert.lead;
    if (alert && alert.alerts) fields.alerts = alert.alerts;
    return fields;
  }

  /** Il titolo di un'aggiunta: se il modello ci ha lasciato la richiesta dell'avviso, quello delle regole, che la tolgono. */
  function titleOf(title, words) {
    const left = words && words.alert && words.title && /avvis|avvert|notific|promemoria|ricorda(?:mi|me|rme)|\bprima\b/.test(fold(clean(title)));
    return left ? words.title : title;
  }

  /**
   * «Avvisami un'ora prima del dentista», «ricordamelo la sera prima»: un avviso per un'attività che c'è già. L'attività è
   * la prima che viene, tra quelle da fare con un'ora, con tutte le parole dette nel titolo (e quel giorno, se è detto);
   * senza parole («ok, avvisami un'ora prima»), quella dell'ultimo scambio della memoria breve. Restituisce { data, refs },
   * che planReply() legge come una risposta del server, senza chiederla; null se la frase dice altro o l'attività non c'è.
   */
  function alertReply(message, { tasks, memory, now, at = now }) {
    const intent = nlp.alertIntent(message, new Date(at));
    if (!intent) return null;
    const words = tokens(intent.about).filter(word => !STOP_WORDS.has(word) && !SMALL_TALK.has(word));
    const last = recentExchanges(memory, now).pop();
    const touched = last ? last.did.map(entry => entry.taskId) : [];
    const fits = words.length
      ? task => words.every(word => tokens(task.title).some(other => sameWord(word, other)))
      : task => touched.length > 0 && touched.every(id => id === task.id);
    const current = utils.todayISO(now) + ' ' + utils.formatTime(new Date(now));
    const target = tasks
      .filter(task => !task.done && task.date && task.time && (!intent.date || task.date === intent.date) && fits(task))
      .filter(task => task.date + ' ' + task.time > current)
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
    return target ? { data: { actions: [{ type: 'update', task: 't1' }] }, refs: { t1: target.id } } : null;
  }

  /* ---------- Le liste: le capiscono le regole, e il server non ne sa niente (P-013, passo 13.3) ---------- */

  // La frase parla di quello che nella lista c'è già: una domanda, o qualcosa da finire, togliere o rimandare
  const ABOUT_LIST = new RegExp('^(?:(?:ehi|hey|ok|no|e|allora|poi|senti|aura|per favore)[\\s,.]+)*(?:(?:mi )?(?:puoi|potresti) )?' +
    '(?:(?:complet|spunt|cancell|elimin|togli|rimuov|rimand|rinvi|posticip|anticip|svuot|finit|fatt)[a-z]*|segn[a-z]* .*\\bfatt[aeio]|' +
    'ho (?:gia )?[a-z]+(?:at|ut|it|es|rs|tt|st)[aeio]|che|cos[ae]?|qual[ei]?|quant[aeio]?|quando|dove|come?|a che|c\'e|ci sono|perche|chi|' +
    '(?:fammi |fai )?ved[a-z]+|mostr[a-z]+|legg[a-z]+|elenc[a-z]+|dimmi|riassum[a-z]+)(?![a-z])');

  /** Le attività da fare, nell'ordine di Focus: in ritardo, oggi, i giorni che vengono, senza giorno. */
  const inOrder = (tasks, today) => T.groupTasks(tasks, today).sections.reduce((rows, section) => rows.concat(section.tasks), []);

  /**
   * Che cosa si manda al server di un messaggio che nomina una lista: { text, tasks, list, about }. Il nome non parte: `text`
   * è la frase senza. `list` è la lista da dare all'attività aggiunta o cambiata; oppure, se la frase parla di quello che
   * nella lista c'è già («togli il latte dalla lista della spesa»), è null, `about` dice di quale lista si parla e tra le
   * attività (`tasks`) ci sono solo le sue. «Fare la lista della spesa» è la cosa da fare, e resta com'è.
   */
  function withoutList(message, { tasks, lists }) {
    const said = nlp.takeList(message, lists);
    const about = Boolean(said.list) && (said.how === 'from' || ABOUT_LIST.test(fold(said.text)));
    if (about) return { text: said.text, tasks: tasks.filter(task => task.list === said.list), list: null, about: said.list };
    if (!said.list || said.how === 'the') return { text: message, tasks, list: null, about: null };
    let { text } = said;
    // Vale la prima lista detta, ma nemmeno il nome di un'altra parte
    for (let next = nlp.takeList(text, lists); next.list && next.how !== 'the'; next = nlp.takeList(text, lists)) ({ text } = next);
    return { text, tasks, list: said.list, about: null };
  }

  /**
   * «Che cosa ho nella lista Lavoro?», «sposta il dentista nella lista Casa»: le frasi su una lista a cui rispondono le
   * regole, senza il server (nlp.listIntent). null se la frase dice altro, o anche altro: un giorno nuovo, un'attività da
   * aggiungere. Restituisce { kind, list, … }:
   * - 'answer': la domanda, con la sua risposta (`answer`, di listAnswer) e `plain` (vedi listIntent). Anche per una frase
   *   che parla di quello che c'è in una lista vuota («togli il latte dalla lista della spesa»);
   * - 'none': l'attività non si trova, e `answer` lo dice;
   * - 'move': { data, refs, move }, che planReply() legge come una risposta del server. L'attività è quella che la frase dice,
   *   con le parole del titolo, il giorno e l'ora; senza parole («spostala»), quella dell'ultimo scambio della memoria breve.
   *   Se possono essere più di una, `move` è 'which': una domanda per ognuna.
   */
  function listReply(message, { tasks, lists, items = [], memory, now, at = now }) {
    const today = utils.todayISO(now);
    const intent = nlp.listIntent(message, new Date(at), lists);
    if (!intent) {
      const { about: empty, tasks: mine } = withoutList(message, { tasks, lists });
      const none = empty && !mine.some(task => !task.done);
      return none ? { kind: 'answer', list: empty, plain: false, answer: listAnswer(tasks, LS.find(lists, empty), { today, items }) } : null;
    }
    const { kind, list, about, date, firm } = intent;
    if (kind === 'ask') return { kind: 'answer', list, plain: intent.plain, answer: listAnswer(tasks, LS.find(lists, list), { date, today, items }) };
    const none = say => ({ kind: 'none', list, answer: { say, rows: [], more: '', reply: say, recall: say, did: [] } });

    const { times, days } = saidIn(nlp.takeList(message, lists).text, utils.todayISO(at));
    const isEvery = word => /^tutt[aeio]$/.test(word);
    const said = tokens(fold(about).replace(SAID_TIME, ' ')).filter(word => !STOP_WORDS.has(word) && !SMALL_TALK.has(word));
    const words = said.filter(word => !isEvery(word));
    const all = intent.all || said.some(isEvery);
    const open = inOrder(tasks, today);
    const names = (task, word) => tokens(task.title).some(other => sameWord(word, other));
    // Il titolo è quello che la frase dice, a parte articoli e verbo: «il latte» è «Comprare il latte», non «Latte di soia»
    const isTitle = task => {
      const title = tokens(task.title).filter(word => !STOP_WORDS.has(word) && !SMALL_TALK.has(word));
      const rest = title.length > 1 && !words.includes(title[0]) && /(?:[aei]re|rre)$/.test(title[0]) ? title.slice(1) : title;
      return rest.length > 0 && rest.every(word => words.some(other => sameWord(word, other))) && words.every(word => names(task, word));
    };
    const onTime = task => !times.length || times.some(list => list.includes(task.time));
    const onDay = task => (date ? dayAlreadyThere(date, task.date, days) : !days.length || days.some(list => list.includes(task.date)));

    let found;
    let which = false;
    if (!words.length && !times.length && !days.length && !date) {
      const last = recentExchanges(memory, now).pop();
      const touched = last ? last.did.map(entry => entry.taskId) : [];
      found = open.filter(task => touched.includes(task.id));
      if (!found.length) return none(TEXTS.whichTask);
    } else {
      const named = open.filter(task => words.every(word => names(task, word)));
      found = named.filter(task => onTime(task) && onDay(task));
      if (!found.length && named.length && words.length) return null; // dice anche il giorno o l'ora nuovi: ci pensa il modello
      if (words.length && found.some(isTitle)) found = found.filter(isTitle);
      else if (!firm) return null; // «metti il latte nella lista Spesa»: un'attività nuova
      if (!found.length) {
        which = true;
        found = open.filter(task => words.some(word => word.length >= 3 && names(task, word)));
      }
      if (!found.length) return none('Non trovo «' + about + '» tra le attività da fare.');
    }
    which = which || (found.length > 1 && !all);
    if (which) found = found.slice(0, ASSISTANT.whichMax);
    const refs = {};
    const actions = found.map((task, index) => {
      refs['t' + (index + 1)] = task.id;
      return { type: 'update', task: 't' + (index + 1) };
    });
    return { kind: 'move', list, data: { actions }, refs, move: which ? 'which' : 'all' };
  }

  /**
   * La risposta a «che cosa ho nella lista Lavoro?»: le attività da fare della lista, nell'ordine di Focus; con un giorno solo
   * le sue, e «oggi» anche quelle in ritardo. Restituisce { say, rows, more, reply, recall, did }: la frase, le prime cinque
   * (`rows`, «Chiamare Rossi · Oggi alle 10:00») e le altre («e altre 3», '' se non ce ne sono); tutto insieme, da dire a
   * voce; lo stesso senza il nome della lista, e che cosa ha toccato, per la memoria breve.
   * Di una lista da spuntare (P-016) dopo le attività ci sono le cose da prendere, tra tutte in `items`: un giorno non ce
   * l'hanno, e valgono per ognuno. La memoria breve va al server con la frase dopo, e di loro dice solo quante sono.
   */
  function listAnswer(tasks, list, { date = null, today, items = [] }) {
    const mine = inOrder(LS.only(tasks, list), today)
      .filter(task => !date || task.date === date || (date === today && task.date && task.date < today));
    const things = AI.inOrder(list, CK.ofList(items, list.id).open);
    const place = 'In «' + list.name + '» ';
    const day = date ? ' per ' + lowerFirst(utils.formatDateLabel(date, today)) : '';
    if (!mine.length && !things.length) {
      const nothing = 'non hai niente ' + (day.trim() || (LS.isTick(list) ? 'da spuntare' : 'da fare')) + '.';
      return { say: place + nothing, rows: [], more: '', reply: place + nothing, recall: utils.capitalize(nothing), did: [] };
    }
    const count = 'hai ' + [
      mine.length ? utils.formatNumber(mine.length) + ' attività' + (day || ' da fare') : '',
      things.length ? CK.countText(things.length) + ' da spuntare' : ''
    ].filter(Boolean).join(' e ');
    const others = left => (left > 1 ? 'e altre ' + utils.formatNumber(left) : left ? 'e un\'altra' : '');
    const told = names => (names.length ? ': ' + names.join('; ') : '') + '.';
    const shown = mine.slice(0, ASSISTANT.listShown);
    const names = things.slice(0, ASSISTANT.thingsShown).map(item => item.title);
    const spoken = shown.map(task => task.title + (task.date ? ', ' + lowerFirst(whenLabel(task, today)) : ''));
    const left = mine.length - shown.length;
    const more = others(left + things.length - names.length);
    return {
      say: place + count + ':',
      rows: shown.map(task => task.title + ' · ' + whenLabel(task, today)).concat(names),
      more,
      reply: place + count + told(spoken.concat(names, more || [])),
      recall: utils.capitalize(count) + told(spoken.concat(others(left) || [])),
      did: mine.length === 1 && !things.length ? [{ type: 'suggest', taskId: mine[0].id }] : []
    };
  }

  // Come si chiede di aggiungere qualcosa: i verbi con tutte le loro forme («aggiungimi», «metteresti»), e le parole intorno
  const ADD_VERBS = /^(?:aggiung|annot|crea|inseri|mett|mess[aeio]$|ricord|scriv|segna)/;
  const ADD_WORDS = new Set(('ciao puoi potresti potrei posso vorrei voglio devo dovrei bisogna serve fare andare agenda promemoria attivita impegno ' +
    'nuova nuovo proprio poi per con del della dello dei delle degli dal alla alle allo agli una uno gli').split(' '));

  /** true se la frase, tolti giorno e ora, dice solo il titolo: niente che il modello abbia letto come durata o energia. */
  function saysOnly(words, title) {
    if (!words || words.duration || words.energy) return false;
    const named = tokens(title);
    return tokens(words.title).every(word => named.includes(word) || ADD_WORDS.has(word) || SMALL_TALK.has(word) || ADD_VERBS.test(word));
  }

  /**
   * Quello che un titolo già usato riporta (P-014, passo 14.3; Aura.recall): la lista, se la frase non ne dice una, e la
   * durata e l'energia dell'ultima volta al posto di quelle che il modello stima, se la frase non dice altro.
   */
  function rememberedFor(title, { tasks, words, list, lists }) {
    const last = RC.find(tasks, title);
    if (!last) return {};
    const guessed = saysOnly(words, title);
    return RC.details(last, lists, { duration: !guessed, energy: !guessed, list: Boolean(list) });
  }

  /** T.validateInput(), con il giorno che la scadenza le dà se è oggi: così l'attività salvata è quella che dice l'avviso. */
  function validInput(input, today) {
    const { value, errors } = T.validateInput(input);
    return { value: Object.keys(errors).length ? value : DL.settle([value], today)[0], errors };
  }

  /**
   * Un'aggiunta: giorno e ora con la regola dell'aggiunta rapida, poi la validazione del modulo e i freni. La scadenza («entro
   * venerdì», P-021) la leggono le regole: il modello non la conosce, e quel giorno lo dà come giorno dell'attività.
   */
  function planAdd(action, { tasks, entries, words, today, spokenDay, at, list, lists }) {
    let date = action.date || null;
    let time = action.time || null;
    let brake = null;
    if (words) {
      if (!words.dateSaid) {
        // L'utente non ha nominato un giorno: vale quello delle regole (nessuno, oppure oggi o domani se c'è l'ora). Così
        // con un giorno detto largo («la settimana prossima»): vale il loro, e per un altro del modello l'app chiede.
        if (date === null || date === spokenDay || date === words.date || date === words.deadline) date = words.date;
        else brake = 'words';
      } else if (date !== words.date) {
        // Un giorno diverso da quello letto dalle regole: l'app chiede, e nella domanda propone il suo, come per l'ora.
        date = words.date;
        brake = 'words';
      }
      // Un'ora diversa da quella letta dalle regole: l'app chiede, e nella domanda propone la sua (vedi agreedTime). Quella
      // che le regole hanno scelto da «domani mattina» (P-011) non è detta: vale solo se il modello non ne dà una.
      if (!words.timeSaid) {
        time = time || words.time;
      } else if (time !== words.time) {
        time = time ? agreedTime(time, words.time) : words.time;
        brake = 'words';
      }
    }
    if (time && !date) date = utils.dayForTime(time, at);
    const title = titleOf(action.title, words);
    const { value, errors } = validInput({
      title,
      duration: action.duration || T.DEFAULTS.duration,
      energy: action.energy || T.DEFAULTS.energy,
      ...rememberedFor(title, { tasks, words, list, lists }),
      date,
      time,
      deadline: words ? words.deadline : null,
      ...alertFields(words && words.alert),
      ...(list ? { list } : {})
    }, today);
    if (Object.keys(errors).length) return null;
    if (!brake && value.date && value.date < today) brake = 'past';
    const twin = item => fold(item.title) === fold(value.title) && (item.date || null) === value.date;
    if (!brake && (tasks.some(task => !task.done && twin(task)) || entries.some(entry => entry.kind === 'add' && twin(entry.value)))) brake = 'duplicate';
    return { kind: 'add', value, title: value.title, brake };
  }

  /**
   * Una modifica: cambiano solo i campi dati dal modello (giorno, ora, durata, energia; mai il titolo).
   * `correction` è true se l'attività l'ha appena aggiunta l'assistente (memoria breve) e nessuno l'ha toccata dopo.
   * `target` è l'attività dell'ultimo scambio, quando la modifica è una correzione senza nome (vedi correctionTarget):
   * allora i campi del modello vanno su quella, e l'azione porta `redirected: true`. `list` è la lista detta, o null.
   */
  function planUpdate(action, { refs, openTask, words, said, today, spokenDay, at, recent, message, target = null, list = null }) {
    const task = target || openTask(refs[action.task]);
    if (!task) return null;
    const before = fieldsOf(task, Boolean(list));
    const next = { ...before, ...(list ? { list } : {}) };
    let brake = null;
    // «La bolletta scade venerdì», «sposta la scadenza a lunedì», «togli la scadenza»: cambia la scadenza, non il giorno (P-021)
    const dueOnly = 'date' in action && Boolean(words) && !words.deadline && /\bscad(?:e|enza)\b/.test(fold(message)) && !before.repeat;
    if (words && words.deadline) next.deadline = words.deadline;
    if (dueOnly) {
      next.deadline = action.date || null;
      if (action.date && words.dateSaid && action.date !== words.date) { // un giorno letto in due modi: si chiede, come sotto
        if (!dayAlreadyThere(words.date, before.deadline, said.days)) next.deadline = words.date;
        brake = 'words';
      }
    } else if ('date' in action) {
      if (words && !words.dateSaid && action.date) {
        // Un giorno che l'utente non ha nominato: «oggi» messo dal modello, o l'ultimo giorno utile, non sposta niente; un altro chiede.
        if (![spokenDay, before.date, words.deadline].includes(action.date)) {
          next.date = action.date; // la domanda mostra il giorno proposto dal modello
          brake = 'words';
        } else {
          next.date = before.date;
        }
      } else if (words && words.dateSaid && action.date && action.date !== words.date) {
        // Un giorno diverso da quello letto dalle regole: l'app chiede, e nella domanda propone il suo, come per l'ora.
        // Se però le regole hanno letto il giorno che l'attività ha già («sposta quella di domani a lunedì»), il giorno
        // nuovo è l'altro: resta la proposta del modello, sempre come domanda.
        next.date = dayAlreadyThere(words.date, before.date, said.days) ? action.date : words.date;
        brake = 'words';
      } else {
        // Togliere il giorno (date: null) non è un giorno letto in un altro modo: la domanda resta quella del modello.
        next.date = action.date || null;
      }
      if (!next.date) {
        next.time = null;
        next.repeat = null; // senza giorno non si ripete, come nel foglio (P-005)
      }
    }
    if ('time' in action && !dueOnly) next.time = action.time || null;
    // Un'ora diversa da quella letta dalle regole: l'app chiede, e nella domanda propone la sua (vedi agreedTime).
    // Togliere l'ora (time: null) non è un'ora letta in un altro modo: lì la domanda resta quella del modello.
    // E nemmeno un'ora che le regole hanno scelto da «domani mattina»: lì vale quella del modello.
    const otherTime = Boolean(words && words.timeSaid && 'time' in action && next.time !== words.time);
    if (otherTime && next.time) {
      const read = sameHalf(next.time, words.time);
      // La stessa ora letta in due modi: vale la lettura delle regole. Un'altra ora del tutto: vale quella delle regole,
      // a meno che le regole abbiano letto l'ora che l'attività ha già («sposta la riunione dalle 9 alle 5»). Allora
      // l'ora nuova è l'altra, e resta la proposta del modello, sempre come domanda.
      if (read.near) next.time = read.time;
      else if (!timeAlreadyThere(words.time, before.time, said.times)) next.time = words.time;
    }
    if (action.duration) next.duration = action.duration;
    if (action.energy) next.energy = action.energy;
    if (next.time && !next.date) next.date = utils.dayForTime(next.time, at);
    if (words && !dueOnly) {
      if (words.dateSaid && 'date' in action && next.date !== words.date) brake = 'words';
      if (otherTime) brake = 'words';
      Object.assign(next, alertFields(nlp.alertFor(message, new Date(at), next))); // «… e ricordamelo la sera prima»
    }
    if (next.deadline && next.date === before.date && DL.isTimed(before, today)) next.date = next.deadline; // «entro venerdì alle 12»: l'ora la segue
    const { value, errors } = validInput(next, today);
    if (Object.keys(errors).length) return null;
    if (sameFields(value, before) && (!list || LS.idOf(task) === list)) return { same: true, title: task.title };
    if (!brake && value.date && value.date < today && value.date !== before.date) brake = 'past';
    // L'ultimo stato lasciato dall'assistente su questa attività, se l'ha aggiunta lui in questa conversazione.
    let added = false;
    let last = null;
    recent.forEach(item => item.did.forEach(entry => {
      if (entry.taskId !== task.id || !entry.after) return;
      if (entry.type === 'add') added = true;
      if (entry.type === 'add' || entry.type === 'update') last = entry.after;
    }));
    const correction = added && sameFields(last, before);
    return { kind: 'update', taskId: task.id, title: task.title, before, value, brake, correction, redirected: Boolean(target) };
  }

  /* ---------- Correzioni senza nome: «no, facciamo alle 5», «anzi domani» ---------- */

  /**
   * L'attività a cui va una modifica che il messaggio non lega a nessuna attività. Il modello dovrebbe correggere
   * quella dell'ultimo scambio, ma spesso ne indica un'altra (misure in docs/assistente.md): qui decide l'app.
   * Restituisce l'attività dell'ultimo scambio, oppure null se resta la scelta del modello. Resta la scelta del modello se:
   * - l'ultimo scambio della memoria breve non ha toccato una sola attività (aggiunta, cambiata, proposta o in attesa
   *   di conferma), o quell'attività non è più da fare, o è già quella indicata dal modello;
   * - il messaggio indica l'attività del modello: con una parola del titolo («la riunione»), con la sua ora («quella
   *   delle 9») o con il suo giorno («quella di domani»). L'ora e il giorno nuovi («alle 5», «domani») non contano;
   * - il messaggio indica comunque qualcos'altro: un'ora o un giorno che non sono quelli dell'attività dell'ultimo
   *   scambio, o una parola del titolo di un'altra attività mandata al modello.
   */
  function correctionTarget(action, { tasks, refs, recent, message, at }) {
    const open = id => tasks.find(task => task.id === id && !task.done) || null;
    const chosen = open(refs[action.task]);
    const last = recent[recent.length - 1];
    if (!chosen || !last) return null;
    const touched = Array.from(new Set((last.did || []).map(entry => entry.taskId)));
    if (touched.length !== 1 || touched[0] === chosen.id) return null;
    const target = open(touched[0]);
    if (!target) return null;

    const hints = hintsOf(message, action, utils.todayISO(at));
    const titleFits = (task, list) => keyWords(task.title).some(word => list.some(other => sameWord(word, other)));
    const timeFits = task => hints.times.some(list => list.includes(task.time));
    const dayFits = task => hints.days.some(list => list.includes(task.date));
    if (titleFits(chosen, hints.words) || timeFits(chosen) || dayFits(chosen)) return null;
    if (hints.times.some(list => !list.includes(target.time)) || hints.days.some(list => !list.includes(target.date))) return null;
    // Le parole che stanno anche nel titolo dell'attività dell'ultimo scambio non indicano un'altra attività.
    const free = hints.words.filter(word => !titleFits(target, [word]));
    const others = Object.keys(refs).map(ref => open(refs[ref])).filter(task => task && task.id !== target.id);
    return others.some(task => titleFits(task, free)) ? null : target;
  }

  const WEEKDAYS = ['domenica', 'lunedi', 'martedi', 'mercoledi', 'giovedi', 'venerdi', 'sabato'];
  const DAY_WORDS = { oggi: 0, stamattina: 0, stasera: 0, stanotte: 0, domani: 1, dopodomani: 2, ieri: -1 };
  // Parole che non dicono di quale attività si parla: articoli e preposizioni, e le parole di giorni e ore.
  const STOP_WORDS = new Set(('gli una uno del dei dal dai per con che non piu poi tra fra sul sui nel nei alla alle allo agli ' +
    'della delle dello degli dalla dalle dallo nella nelle sulla sulle quella quello quelle quelli questa questo anzi invece meglio ' +
    'mattina mattino pomeriggio sera notte ore ora minuti min mezza mezzo mezzogiorno mezzanotte prossimo prossima settimana ' +
    Object.keys(DAY_WORDS).join(' ') + ' ' + WEEKDAYS.join(' ')).split(' '));

  // Le parole di cortesia e di passaggio, e quelle di una o due lettere che non sono un nome («TV», «PC» lo sono).
  const SMALL_TALK = new Set(('a ad ai al da di e ed i il in io l la le li lo ma me mi ne no o ok se si su te ti tu un va vi ' +
    'allora anche aura bene benissimo certo cortesia dai favore grazie okay perfetto pero piacere pure scusa scusami senti').split(' '));

  const tokens = text => fold(text).split(/[^a-z0-9]+/).filter(Boolean);
  /** Le parole che contano per riconoscere un titolo: da 3 lettere, senza quelle di STOP_WORDS. */
  const keyWords = text => tokens(text).filter(word => word.length >= 3 && !STOP_WORDS.has(word));
  /** La stessa parola, anche al plurale o coniugata: uguali, oppure lunghe almeno 5 lettere con le prime 5 uguali. */
  const sameWord = (a, b) => a === b || (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5));
  const two = number => String(number).padStart(2, '0');
  // Un'ora nominata: «alle 5», «delle 9:30», «verso le 6 e mezza», «alle cinque meno un quarto», «all'una»; oppure
  // scritta da sola («17:30»); oppure «mezzogiorno» e «mezzanotte».
  const HOUR_WORDS = ['una', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'dodici'];
  const SAID_TIME = new RegExp(
    '(?:\\b(?:alle|delle|dalle|ore|per le|verso le|entro le)\\s+|\\b(?:all|dell|dall)[\'’]\\s?)' +
    '(\\d{1,2}|' + HOUR_WORDS.join('|') + ')\\b(?:[:.](\\d{2}))?' +
    '(?:\\s+(e\\s+mezz[ao]|e\\s+un\\s+quarto|e\\s+tre\\s+quarti|meno\\s+un\\s+quarto|e\\s+\\d{2})\\b)?' +
    '|\\b(\\d{1,2}):(\\d{2})\\b|\\b(mezzogiorno|mezzanotte)\\b', 'g');

  /**
   * Le ore (`times`) e i giorni (`days`) nominati in un messaggio. Ogni ora e ogni giorno è l'elenco dei valori
   * possibili: «delle 9» = 09:00 o 21:00; «lunedì» = quello passato o il prossimo.
   */
  function saidIn(message, today) {
    const text = fold(message);
    const times = [];
    const clock = minutes => two(Math.floor(minutes / 60) % 24) + ':' + two(minutes % 60);
    const addTime = (hour, minutes) => {
      const total = hour * 60 + minutes;
      if (hour > 23 || total < 0) return;
      times.push(hour >= 1 && hour <= 12 ? [clock(total), clock((total + 720) % 1440)] : [clock(total)]);
    };
    let found;
    SAID_TIME.lastIndex = 0;
    while ((found = SAID_TIME.exec(text))) {
      if (found[6]) addTime(found[6] === 'mezzogiorno' ? 12 : 0, 0);
      else if (found[4]) addTime(Number(found[4]), Number(found[5]));
      else {
        const hour = /^\d/.test(found[1]) ? Number(found[1]) : HOUR_WORDS.indexOf(found[1]) + 1;
        const part = (found[3] || '').replace(/\s+/g, ' ');
        const extra = !part ? 0 : /mezz/.test(part) ? 30 : part === 'e un quarto' ? 15 : part === 'e tre quarti' ? 45 : part === 'meno un quarto' ? -15 : Number(part.slice(2));
        addTime(hour, Number(found[2] || 0) + extra);
      }
    }
    const days = [];
    tokens(message).forEach(word => {
      if (Object.prototype.hasOwnProperty.call(DAY_WORDS, word)) days.push([utils.addDays(today, DAY_WORDS[word])]);
      const weekday = WEEKDAYS.indexOf(word);
      if (weekday < 0) return;
      const list = [];
      for (let offset = -6; offset <= 7; offset++) {
        const day = utils.addDays(today, offset);
        if (utils.parseISODate(day).getDay() === weekday) list.push(day);
      }
      days.push(list);
    });
    return { times, days };
  }

  /**
   * Ciò che in un messaggio può indicare un'attività: le parole (`words`), le ore (`times`) e i giorni (`days`) nominati
   * (vedi saidIn). L'ora e il giorno che la modifica mette (`action.time`, `action.date`) si tolgono: sono il valore nuovo.
   */
  function hintsOf(message, action, today) {
    const { times, days } = saidIn(message, today);
    const newTime = typeof action.time === 'string' ? action.time : null;
    const newDate = typeof action.date === 'string' ? action.date : null;
    return {
      words: keyWords(message),
      times: times.filter(list => !list.includes(newTime)),
      days: days.filter(list => !list.includes(newDate))
    };
  }

  /**
   * Automatico o domanda, secondo i permessi. Completare, eliminare e i passi proposti (P-009, decisione 6): sempre una
   * domanda, con l'ultimo `return false`.
   */
  function isAutomatic(entry, perms) {
    if (entry.brake) return false;
    if (entry.kind === 'add') return perms.autoAdd === true;
    if (entry.kind === 'update') return perms.autoEdit === true || (entry.correction === true && perms.autoAdd === true);
    return false;
  }

  /* ---------- Applicare, registrare, annullare ---------- */

  /**
   * I campi di un'attività prima e dopo un'azione. La lista (P-013) solo se l'azione la mette (`listed`), e solo se
   * l'attività ha il campo: così «Annulla» la rimette com'era, anche senza, e non tocca quella che nessuno ha detto.
   */
  function fieldsOf(task, listed) {
    const fields = T.editableFields(task);
    return listed && LS.hasField(task) ? { ...fields, list: LS.idOf(task) } : fields;
  }

  /**
   * Applica le azioni automatiche. Restituisce { tasks, log, did }: `log` sono le righe per l'elenco
   * «Cosa ha fatto l'assistente», `did` ciò che va nella memoria breve.
   */
  function applyAuto(tasks, auto, { now, origin = 'text', said = '' }) {
    let list = tasks;
    const log = [];
    const did = [];
    auto.forEach(entry => {
      if (entry.kind === 'add') {
        const task = T.createTask(entry.value, now);
        list = list.concat(task);
        const after = fieldsOf(task, LS.hasField(entry.value));
        log.push(logEntry({ now, origin, said, type: 'add', task, before: null, after }));
        did.push({ type: 'add', taskId: task.id, after });
      } else if (entry.kind === 'update') {
        const result = T.updateTask(list, entry.taskId, entry.value);
        if (!result.changed) return;
        list = result.tasks;
        const task = list.find(item => item.id === entry.taskId);
        const listed = LS.hasField(entry.value);
        const after = fieldsOf(task, listed);
        log.push(logEntry({ now, origin, said, type: entry.correction ? 'correct' : 'update', task, before: fieldsOf(result.previous, listed), after }));
        did.push({ type: 'update', taskId: task.id, after });
      }
    });
    return { tasks: list, log, did };
  }

  function logEntry({ now, origin, said, type, task, before, after }) {
    return { id: utils.uid(), at: now, origin, said: cut(clean(said), ASSISTANT.memory.said), type, taskId: task.id, title: task.title, before, after, undone: false };
  }

  /** Si può annullare finché l'attività c'è, non è completata ed è ancora come l'ha lasciata l'assistente. */
  function canUndo(tasks, entry) {
    if (!entry || entry.undone) return false;
    const task = tasks.find(item => item.id === entry.taskId);
    return Boolean(task) && !task.done && sameFields(T.editableFields(task), entry.after) &&
      (!LS.hasField(entry.after) || LS.idOf(task) === LS.idOf(entry.after));
  }

  /** Annulla una o più righe (dall'ultima). Restituisce { tasks, undone }: gli id delle righe davvero annullate. */
  function undoEntries(tasks, entries) {
    let list = tasks;
    const undone = [];
    entries.slice().reverse().forEach(entry => {
      if (!canUndo(list, entry)) return;
      if (entry.type === 'add') list = list.filter(task => task.id !== entry.taskId);
      else list = T.updateTask(list, entry.taskId, LS.hasField(entry.after) ? { ...entry.before, list: entry.before.list } : entry.before).tasks;
      undone.push(entry.id);
    });
    return { tasks: list, undone };
  }

  /** Nuove righe in cima all'elenco; restano le ultime 50 degli ultimi 30 giorni. */
  function addToLog(log, entries, now) {
    return pruneLog(entries.slice().reverse().concat(Array.isArray(log) ? log : []), now);
  }

  function pruneLog(log, now) {
    return (Array.isArray(log) ? log : []).filter(entry => now - entry.at <= ASSISTANT.log.keepMs).slice(0, ASSISTANT.log.max);
  }

  function markUndone(log, ids) {
    const set = new Set(ids);
    return log.map(entry => (set.has(entry.id) ? { ...entry, undone: true } : entry));
  }

  /**
   * «Aggiungi i passi» (P-009, passo 9.4): i passi proposti dopo quelli dell'attività, fino a 10 e senza quelli che ha
   * già (anche se scritti dopo la domanda), da fare e con un id nuovo. Restituisce { status: 'ok', tasks, before, after,
   * added }, oppure { status } 'gone' (l'attività non c'è più o è completata), 'full' (ha già 10 passi) o 'same' (li ha
   * già tutti). `before` è null se l'attività non aveva il campo dei passi: «Annulla» lo toglie, come prima.
   */
  function applySteps(tasks, entry) {
    const task = tasks.find(item => item.id === entry.taskId && !item.done);
    if (!task) return { status: 'gone' };
    const current = ST.of(task);
    const fresh = ST.addable(current.map(step => step.title), entry.steps);
    if (!fresh.length) return { status: current.length >= ST.LIMITS.sheetMax ? 'full' : 'same' };
    const next = ST.withSteps(task, ST.fromSheet(current.concat(fresh.map(title => ({ title, done: false })))));
    return {
      status: 'ok',
      tasks: tasks.map(item => (item === task ? next : item)),
      before: ST.hasField(task) ? current : null,
      after: ST.of(next),
      added: fresh.length
    };
  }

  /** «Annulla» di applySteps(): solo se l'attività è da fare e ha ancora i passi lasciati (`after`); altrimenti null. */
  function undoSteps(tasks, taskId, { before, after }) {
    const task = tasks.find(item => item.id === taskId);
    if (!task || task.done || !ST.same(ST.of(task), after)) return null;
    return tasks.map(item => (item === task ? ST.withSteps(task, before) : item));
  }

  /* ---------- Frasi scritte dall'app, dai dati veri ---------- */

  const lowerFirst = text => text.charAt(0).toLowerCase() + text.slice(1);

  /** "Domani alle 18:00", "Oggi", "mar 3 nov", "Senza data". */
  function dayLabel(fields, today) {
    if (!fields.date) return 'Senza data';
    return utils.formatDateLabel(fields.date, today) + (fields.time ? ' alle ' + fields.time : '');
  }

  /** true se l'unico giorno che ha è quello della scadenza (P-021): «entro venerdì», «entro venerdì alle 12:00». */
  const onlyDue = (fields, today) => DL.of(fields) !== null && (!fields.date || DL.isTimed(fields, today));

  /** Come dayLabel(), con la scadenza: "Entro venerdì", "Domani, entro venerdì", "lun 18 gen, dopo la scadenza". */
  function whenLabel(fields, today) {
    if (onlyDue(fields, today)) return utils.capitalize(DL.dayText(DL.of(fields), today)) + (fields.time ? ' alle ' + fields.time : '');
    return joined([dayLabel(fields, today), DL.besideText(fields, today)]);
  }

  /** Il giorno di una spostata: «domani alle 18:00», e «lun 18 gen, dopo la scadenza» se viene dopo. */
  const movedLabel = (fields, today) => joined([lowerFirst(dayLabel(fields, today)), DL.isAfter(fields, today) && DL.besideText(fields, today)]);

  /**
   * «in «Casa»», la lista che un'azione ha messo all'attività; '' se non l'ha cambiata, o se la lista non c'è più. `lists` sono
   * le liste che ci sono: nella memoria breve, che va al server, nessuna, e così il nome non si dice (P-013, passo 13.3).
   */
  function placeOf(before, after, lists) {
    return LS.idOf(before) !== LS.idOf(after) && LS.ofTask(lists, after) ? LS.placeText(lists, after) : '';
  }
  const joined = parts => parts.filter(Boolean).join(', ');

  function changeParts(before, after, today, lists) {
    const parts = [];
    if (after.date !== before.date || after.time !== before.time) {
      if (!after.date) parts.push('senza giorno');
      else if (!after.time && before.time && after.date === before.date) parts.push('senza ora');
      else parts.push(lowerFirst(dayLabel(after, today)));
    }
    if (DL.of(after) !== DL.of(before)) parts.push(DL.of(after) ? DL.dayText(DL.of(after), today) : 'senza scadenza');
    if (after.duration !== before.duration) parts.push(utils.formatDuration(after.duration));
    if (after.energy !== before.energy) parts.push('energia ' + T.ENERGY[after.energy].label.toLowerCase());
    if (!sameAlerts(before, after)) parts.push(alertLabel(after) || 'avvisi come sempre');
    return parts.concat(placeOf(before, after, lists));
  }

  const sameAlerts = (a, b) => T.leadOf(a) === T.leadOf(b) && T.alertsOf(a) === T.alertsOf(b);
  const onlyMoved = (before, after) => after.duration === before.duration && after.energy === before.energy && sameAlerts(before, after) && DL.of(after) === DL.of(before);

  /** L'avviso scelto per un'attività («avviso un'ora prima», «2 avvisi», «senza avviso»); '' se sono quelli di sempre. */
  function alertLabel(fields) {
    const [lead, alerts] = [T.leadOf(fields), T.alertsOf(fields)];
    return lead === null && alerts === 1 ? '' : Aura.reminders.alertText({ lead, alerts });
  }

  /** Vero se un'azione, fatta (`after`) o da confermare (`value`), dà all'attività un avviso suo; non se glielo toglie. */
  function setsAlert(entry) {
    const after = entry.after || entry.value;
    return Boolean(after) && alertLabel(after) !== '' && T.leadOf(after) !== T.NO_ALERT && !sameAlerts(entry.before || {}, after);
  }

  /** Quando è un'attività aggiunta, e il suo avviso se l'ha chiesto: «Domani alle 15:00, avviso un'ora prima». */
  const addedLabel = (fields, today) => joined([whenLabel(fields, today), alertLabel(fields)]);

  /**
   * Cosa ha fatto un'azione automatica: «Aggiunta: Chiamare il medico · Domani», «Corretta: …», «Spostata: …». Con le `lists`
   * anche la lista che le ha dato: «Aggiunta: Latte · Senza data, in «Spesa»», «Spostata: Dentista · in «Casa»».
   */
  function describeDone(entry, today, lists = []) {
    const { type, title, before, after } = entry;
    const place = placeOf(before, after, lists);
    if (type === 'add') return 'Aggiunta: ' + title + ' · ' + joined([addedLabel(after, today), place]);
    const verb = type === 'correct' ? 'Corretta' : onlyMoved(before, after) ? 'Spostata' : 'Cambiata';
    if (verb === 'Cambiata') return verb + ': ' + title + ' · ' + joined(changeParts(before, after, today, lists));
    const label = sameAlerts(before, after) ? whenLabel : addedLabel;
    return verb + ': ' + title + ' · ' + joined([place && sameFields(before, after) ? '' : label(after, today), place]);
  }

  /** Da dove vengono le frasi della casella gestite insieme: 'siri', 'claude', oppure 'inbox' se ci sono tutte e due. */
  function inboxOrigin(origins) {
    const set = new Set(origins.map(origin => (origin === 'claude' ? 'claude' : 'siri')));
    if (set.size > 1) return 'inbox';
    return set.has('claude') ? 'claude' : 'siri';
  }

  /** «Da Siri: », «Da Claude: », «Da Siri e da Claude: » ('inbox'); '' per le frasi scritte o dette nell'app. */
  function fromPrefix(origin) {
    return FROM[origin] || '';
  }

  /**
   * L'avviso per più azioni insieme: «Aggiunte 3 attività», «Aggiunte 2 attività e cambiata 1». Per le frasi della
   * casella (origin 'siri', 'claude' o 'inbox') con il prefisso: «Da Claude: aggiunta «Dentista» · Domani alle 10:00».
   */
  function summarizeDone(entries, today, origin, lists = []) {
    const from = fromPrefix(origin);
    let text;
    if (entries.length === 1) {
      const one = describeDone(entries[0], today, lists);
      text = from ? one.replace(/^(\w+): (.*?) · /, (all, verb, title) => lowerFirst(verb) + ' «' + title + '» · ') : one;
    } else {
      const adds = entries.filter(entry => entry.type === 'add').length;
      const changes = entries.length - adds;
      const parts = [];
      if (adds) parts.push(adds === 1 ? 'aggiunta 1 attività' : 'aggiunte ' + adds + ' attività');
      if (changes) parts.push(changes === 1 ? 'cambiata 1' : 'cambiate ' + changes);
      text = parts.join(' e ');
      if (!from) text = text.charAt(0).toUpperCase() + text.slice(1);
    }
    return from ? from + lowerFirst(text) : text;
  }

  /**
   * La stessa azione con una frase intera, per la memoria breve che torna al modello:
   * «Ho aggiunto «Chiamare il medico» per domani.», «Ho spostato «Palestra» a domani alle 18:00.».
   * È scritta come le frasi del modello (l'esempio delle sue istruzioni è questo). Nelle misure lo aiuta a riconoscere
   * l'attività di una correzione («no, facciamo alle 5») più della forma corta degli avvisi («Aggiunta: … · Domani»),
   * ma da sola non basta: vedi «Risultati del passo 1» in docs/assistente.md.
   * Le `lists` solo per la risposta a voce: «Ho spostato «Dentista» in «Casa».»; nella memoria breve «Ho cambiato «Dentista».»
   */
  function recallDone(entry, today, lists = []) {
    const title = '«' + entry.title + '»';
    const { before, after } = entry;
    const place = placeOf(before, after, lists);
    const tail = place ? ', ' + place : '';
    if (entry.type === 'add') {
      const when = after.date || DL.of(after) ? (onlyDue(after, today) ? ', ' : ' per ') + lowerFirst(addedLabel(after, today)) + tail : place ? ' ' + place : '';
      return 'Ho aggiunto ' + title + when + '.';
    }
    if (!onlyMoved(before, after)) return 'Ho cambiato ' + title + ': ' + joined(changeParts(before, after, today, lists)) + '.';
    if (sameFields(before, after)) return place ? 'Ho spostato ' + title + ' ' + place + '.' : 'Ho cambiato ' + title + '.'; // solo la lista
    if (!after.date) return 'Ho tolto il giorno a ' + title + tail + '.';
    if (!after.time && before.time && after.date === before.date) return 'Ho tolto l\'ora a ' + title + tail + '.';
    return 'Ho spostato ' + title + ' a ' + movedLabel(after, today) + tail + '.';
  }

  /**
   * Ciò che Aura «ha risposto» in uno scambio, per la memoria breve: la sua frase (se c'è), poi le azioni fatte
   * (`log`, le righe di applyAuto) e le domande rimaste in attesa (`ask`). Con le `lists`, la risposta da dire a voce.
   */
  function recallReply({ say = '', log = [], ask = [] }, today, lists = []) {
    return [clean(say)].concat(log.map(entry => recallDone(entry, today, lists)), ask.map(entry => recallAsk(entry, today, lists))).filter(Boolean).join(' ');
  }

  /** Una domanda nella memoria breve: i passi proposti con i loro titoli, così «fanne di meno» sa di quali si parla. */
  function recallAsk(entry, today, lists) {
    if (entry.kind === 'steps') return 'Ho proposto i passi per «' + entry.title + '»: ' + entry.steps.join('; ') + '.';
    return askText(entry, today, lists);
  }

  /** La domanda di un'azione che aspetta un tocco: «Sposto «Palestra» a domani alle 18:00?», «Elimino «X»?». */
  function askText(entry, today, lists = []) {
    const title = '«' + entry.title + '»';
    if (entry.kind === 'complete') return 'Segno ' + title + ' come fatta?';
    if (entry.kind === 'delete') return 'Elimino ' + title + '?';
    if (entry.kind === 'steps') { // i titoli dei passi li mostra il foglio, sotto
      const after = !entry.existing ? '' : entry.existing === 1 ? ', dopo quello che ha già' : ', dopo quelli che ha già';
      return 'Ecco i passi per ' + title + after + ':';
    }
    const { before, value } = entry;
    const place = placeOf(before, value, lists);
    if (entry.kind === 'add') {
      const when = addedLabel(value, today);
      const anyway = ': la aggiungo lo stesso' + (place ? ' ' + place : '') + '?';
      if (entry.brake === 'duplicate') return 'C\'è già ' + title + ' · ' + when + anyway;
      if (entry.brake === 'past') return title + ' sarebbe per ' + lowerFirst(joined([dayLabel(value, today), alertLabel(value)])) + ', che è passato' + anyway;
      return 'Aggiungo ' + title + ' · ' + joined([when, place]) + '?';
    }
    const tail = place ? ', ' + place : '';
    if (onlyMoved(before, value)) {
      if (sameFields(before, value)) { // solo la lista; se la frase poteva dirne più di una, il giorno dice di quale si parla
        const which = entry.brake === 'which' ? ' (' + lowerFirst(whenLabel(value, today)) + ')' : '';
        return place ? 'Sposto ' + title + which + ' ' + place + '?' : 'Cambio ' + title + '?';
      }
      if (!value.date) return 'Tolgo il giorno a ' + title + tail + '?';
      if (!value.time && before.time && value.date === before.date) return 'Tolgo l\'ora a ' + title + tail + '?';
      return 'Sposto ' + title + ' a ' + movedLabel(value, today) + tail + '?';
    }
    return 'Cambio ' + title + ': ' + joined(changeParts(before, value, today, lists)) + '?';
  }

  /** Il pulsante che conferma una domanda. */
  function confirmLabel(entry) {
    if (entry.kind === 'add') return 'Aggiungi';
    if (entry.kind === 'complete') return 'Fatto';
    if (entry.kind === 'delete') return 'Elimina';
    if (entry.kind === 'steps') return 'Aggiungi i passi';
    return onlyMoved(entry.before, entry.value) ? 'Sposta' : 'Cambia';
  }

  /* ---------- Proposta all'apertura: copia per 3 ore, al massimo 8 al giorno ---------- */

  /** Impronta di ciò che decide la proposta: attività mandate, scelta di tempo ed energia, giorno e fascia. */
  function openKey(payload, at) {
    return hash(JSON.stringify([payload.tasks, payload.context, utils.todayISO(at), partOfDay(at)]));
  }

  function canReuseOpen(cache, key, now) {
    return Boolean(cache) && cache.key === key && now >= cache.at && now - cache.at < ASSISTANT.open.reuseMs;
  }

  function openAllowed(opens, now) {
    return !opens || opens.day !== utils.todayISO(now) || opens.count < ASSISTANT.open.perDay;
  }

  function countOpen(opens, now) {
    const day = utils.todayISO(now);
    return { day, count: opens && opens.day === day ? opens.count + 1 : 1 };
  }

  /* ---------- Dati salvati (aura-tasks:assistant e prefs.assistant), ripuliti ---------- */

  const isText = value => typeof value === 'string';
  const isMs = value => Number.isFinite(value) && value > 0;

  function cleanFields(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const { value, errors } = T.validateInput(raw);
    return Object.keys(errors).length ? null : value;
  }

  function cleanLogEntry(raw) {
    if (!raw || typeof raw !== 'object' || !isText(raw.id) || !isMs(raw.at) || !ORIGINS.includes(raw.origin) ||
      !LOG_TYPES.includes(raw.type) || !isText(raw.taskId) || !isText(raw.title)) return null;
    const after = cleanFields(raw.after);
    const before = raw.type === 'add' ? null : cleanFields(raw.before);
    if (!after || (raw.type !== 'add' && !before)) return null;
    return { id: raw.id, at: raw.at, origin: raw.origin, said: isText(raw.said) ? cut(raw.said, ASSISTANT.memory.said) : '',
      type: raw.type, taskId: raw.taskId, title: raw.title, before, after, undone: raw.undone === true };
  }

  function cleanExchange(raw) {
    if (!raw || typeof raw !== 'object' || !isMs(raw.at)) return null;
    const did = (Array.isArray(raw.did) ? raw.did : [])
      .filter(entry => entry && DID_TYPES.includes(entry.type) && isText(entry.taskId))
      .map(entry => (entry.after ? { type: entry.type, taskId: entry.taskId, after: cleanFields(entry.after) } : { type: entry.type, taskId: entry.taskId }));
    return { at: raw.at, said: isText(raw.said) ? raw.said : '', reply: isText(raw.reply) ? raw.reply : '', did };
  }

  /**
   * I dati dell'assistente letti dal localStorage, ripuliti: elenco, memoria breve, copia della proposta all'apertura,
   * conteggio delle proposte automatiche del giorno, messaggi rimasti. Ciò che non è valido si scarta.
   */
  function sanitizeStore(raw) {
    const base = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const open = base.open && typeof base.open === 'object' && isText(base.open.key) && isMs(base.open.at) && isText(base.open.taskId)
      ? { key: base.open.key, at: base.open.at, taskId: base.open.taskId, say: isText(base.open.say) ? base.open.say : '',
        reason: isText(base.open.reason) ? base.open.reason : null }
      : null;
    const opens = base.opens && utils.isISODate(base.opens.day) && Number.isInteger(base.opens.count) && base.opens.count >= 0
      ? { day: base.opens.day, count: base.opens.count } : null;
    const left = base.left && isMs(base.left.at) && Number.isInteger(base.left.count) && base.left.count >= 0
      ? { at: base.left.at, count: base.left.count } : null;
    return {
      log: (Array.isArray(base.log) ? base.log : []).map(cleanLogEntry).filter(Boolean).slice(0, ASSISTANT.log.max),
      memory: (Array.isArray(base.memory) ? base.memory : []).map(cleanExchange).filter(Boolean).slice(-ASSISTANT.memory.max),
      open,
      opens,
      left
    };
  }

  /** Interruttori e permessi: valori non validi tornano a quelli di partenza; acceso solo dopo il consenso. */
  function sanitizePrefs(raw) {
    const base = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const d = ASSISTANT.defaults;
    const consentAt = isMs(base.consentAt) ? base.consentAt : null;
    return {
      enabled: consentAt !== null && base.enabled === true,
      voice: typeof base.voice === 'boolean' ? base.voice : d.voice,
      autoAdd: typeof base.autoAdd === 'boolean' ? base.autoAdd : d.autoAdd,
      autoEdit: typeof base.autoEdit === 'boolean' ? base.autoEdit : d.autoEdit,
      consentAt
    };
  }

  Aura.assistant = {
    ASSISTANT,
    TEXTS,
    partOfDay,
    recentExchanges,
    addExchange,
    selectTasks,
    buildRequest,
    buildStepsRequest,
    stepsFrom,
    chipFor,
    contextOf,
    alertReply,
    setsAlert,
    withoutList,
    listReply,
    listAnswer,
    planReply,
    isAutomatic,
    applyAuto,
    applySteps,
    undoSteps,
    canUndo,
    undoEntries,
    addToLog,
    pruneLog,
    markUndone,
    whenLabel,
    describeDone,
    summarizeDone,
    inboxOrigin,
    fromPrefix,
    recallDone,
    recallReply,
    askText,
    confirmLabel,
    openKey,
    canReuseOpen,
    openAllowed,
    countOpen,
    sanitizeStore,
    sanitizePrefs
  };
})(window.Aura = window.Aura || {});
