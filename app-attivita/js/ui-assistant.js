/*
 * Aura Tasks — assistente con l'IA: la parte che tocca la pagina (specifica in docs/assistente.md).
 * Striscia in cima a Focus, campo «Scrivi ad Aura…» e conferme nel foglio «Aura» (il foglio di «Cosa faccio adesso?»,
 * che resta di js/ui-focus.js), consenso, foglio «Assistente» con l'elenco, proposta all'apertura, frasi della casella
 * (di Siri e di Claude).
 * La logica sta in js/assistant.js; i dati si leggono e si scrivono solo con Aura.storage.
 * Con l'assistente spento, senza consenso o da file:// non parte nessuna richiesta: la striscia mostra la proposta delle regole.
 * Il volto di Aura accanto alla striscia e nel foglio, la presentazione e la domanda della sera sono di js/ui-avatar.js
 * (docs/aura-volto.md): questo modulo gli chiede che cosa scrivere nella striscia (ctx.stripOverride) e gli dice quando
 * Aura pensa, ascolta e parla (ctx.face).
 * Il microfono del campo, il volto tenuto premuto, la voce del telefono e «Ascolta» sono di js/ui-voice.js (P-002,
 * passo 3), avviato da qui: il testo capito torna con heard() e parte come un messaggio scritto, con l'origine «A voce».
 * «Dividi in passi» (P-009, passo 9.4): il pulsante del foglio dell'attività chiede qui i passi (splitSteps), e i passi
 * proposti in risposta a un messaggio aspettano «Aggiungi i passi» nel foglio «Aura».
 * Le liste (P-013, passo 13.3): le capiscono le regole. Il loro nome si toglie dalla frase prima di mandarla al server.
 * Le cose da spuntare (P-016, passo 16.3): le capiscono le regole di js/spoken.js. La frase resta sul dispositivo, e nella
 * memoria breve, che va al server con il messaggio dopo, c'è solo quante sono.
 * Le domande sull'app (P-017, passo 17.2), «come faccio a rimandare un'attività?»: risponde la guida (js/ask.js), senza server.
 */
(function (Aura) {
  'use strict';

  const { utils, lists: L, checklist: CK, spoken: SP, ask: K, assistant: A, suggest: SG, storage, remote: R, reminders: RM, motion: M, nlp } = Aura;

  const byId = id => document.getElementById(id);
  const els = {};
  let ctx = null;
  let focusCtl = null;
  let voiceCtl = null; // il microfono e la voce del telefono (js/ui-voice.js)
  let store = null; // aura-tasks:assistant: elenco, memoria breve, copia della proposta all'apertura, conteggi

  const TEXTS = {
    kicker: 'Cosa faccio adesso?',
    emptyKicker: 'Aura',
    emptyTitle: 'Dimmi cosa devi fare',
    openKicker: 'Per cominciare ti propongo:',
    thinking: 'Ci penso…',
    offline: 'Serve internet per scrivere ad Aura.',
    quota: 'Per oggi le risposte sono finite: riprova domani.',
    down: 'Aura non risponde in questo momento.',
    confused: 'Aura non ha capito la risposta del suo server.',
    addSheet: 'ho compilato il foglio con le regole',
    inboxAsk: 'serve un tuo tocco.', // dopo «Da Siri: », «Da Claude: » o «Da Siri e da Claude: »
    changed: 'Non si può più annullare: l\'attività è cambiata.',
    gone: 'Questa attività non c\'è più.',
    organizePast: 'Posso organizzare oggi o i giorni che vengono.',
    things: 'Cose da spuntare', // nella memoria breve, al posto della frase
    unsaved: 'Non sono riuscita a salvare.',
    guide: 'Che cosa so fare',
    notGuide: 'Va bene, ci penso.'
  };

  /* ---------- Stato ---------- */

  const prefs = () => ctx.getPrefs().assistant;
  const available = () => R.availability() === 'ok';
  /** Acceso davvero: c'è il server (non da file://), l'utente ha dato il consenso e non l'ha spento. */
  const isActive = () => available() && prefs().enabled === true;
  const online = () => navigator.onLine !== false;

  function setAssistantPrefs(change) {
    ctx.setPrefs({ assistant: { ...prefs(), ...change } });
  }

  function save() {
    storage.saveAssistant(store);
  }

  /* ---------- Striscia ---------- */

  let aiStrip = null;       // proposta dell'IA mostrata nella striscia: { taskId, say, reason }
  let stripShown = null;    // ciò che la striscia mostra adesso: { taskId, reason } (null = niente da proporre)
  let stripTouched = false; // la striscia è stata toccata: una risposta che arriva dopo non la cambia sotto il dito
  let fadeTimer = null;

  /**
   * Scrive la striscia. `focusCount` è il numero di sezioni di Focus (0 = lista vuota), con tutte le liste: così scegliendone
   * una (P-013, passo 13.2) la striscia non sparisce; la proposta invece viene da quella.
   * Spenta o senza consenso: la proposta delle regole, e solo se c'è qualcosa in Focus.
   * Accesa: sempre visibile; a lista vuota invita a scrivere; con una proposta dell'IA ancora valida mostra quella.
   * Mentre Aura si presenta, la sera e quando propone la settimana scorsa, la striscia dice la frase di Aura
   * (js/ui-avatar.js) e si vede sempre.
   * Si mostra o si nasconde tutta la riga, con il volto.
   */
  function renderStrip({ focusCount = lastFocusCount, animate = false } = {}) {
    lastFocusCount = focusCount;
    const active = isActive();
    const override = ctx.stripOverride ? ctx.stripOverride() : null;
    els.row.hidden = !override && !active && focusCount === 0;
    let kicker = TEXTS.kicker;
    let title = '';
    let shown = null;
    if (override) {
      kicker = override.kicker;
      title = override.title;
    } else if (active && focusCount === 0) {
      kicker = TEXTS.emptyKicker;
      title = TEXTS.emptyTitle;
    } else {
      const ai = active ? validAi() : null;
      if (ai) {
        kicker = ai.say || TEXTS.openKicker;
        title = ai.task.title;
        shown = { taskId: ai.task.id, reason: ai.reason };
      } else {
        const rule = focusCtl.ruleProposal();
        title = rule.title;
        if (rule.task) shown = { taskId: rule.task.id, reason: null };
      }
    }
    stripShown = shown;
    const write = () => {
      els.stripKicker.textContent = kicker;
      els.stripTitle.textContent = title;
    };
    clearTimeout(fadeTimer);
    if (animate && M.canAnimate() && els.stripTitle.textContent !== title) {
      // Dissolvenza solo con opacity: la striscia ha altezza fissa, nessuna card si sposta. Intanto il volto la dice.
      els.stripText.classList.add('is-fading');
      face('strip', 'talk', kicker + ' ' + title);
      fadeTimer = setTimeout(() => {
        write();
        els.stripText.classList.remove('is-fading');
      }, M.ms('quick'));
    } else {
      els.stripText.classList.remove('is-fading');
      write();
    }
  }
  let lastFocusCount = 0;

  /** La proposta dell'IA della striscia, se vale ancora per le regole (con l'ultima scelta di tempo ed energia). */
  function validAi() {
    if (!aiStrip) return null;
    const now = Date.now();
    const { minutes, energy } = ctx.getPrefs().suggest;
    const task = SG.stillGood(ctx.getState().tasks, aiStrip.taskId, { minutes, energy, today: utils.todayISO(now), now, list: ctx.proposalList() });
    return task ? { task, say: aiStrip.say, reason: aiStrip.reason } : null;
  }

  /** Il volto di Aura (js/ui-avatar.js): dove ('strip' o 'sheet'), che cosa fa e, per «parla», la frase. */
  function face(where, state, text) {
    if (ctx.face) ctx.face(where, state, text);
  }

  function onStripTap() {
    stripTouched = true;
    const override = ctx.stripOverride ? ctx.stripOverride() : null;
    if (override) {
      // Aura si presenta (il tour), chiede com'è andata (la domanda della sera) o propone la settimana scorsa: li apre
      // js/ui-avatar.js.
      ctx.onOverrideTap(override.kind);
      return;
    }
    if (stripShown) {
      // Il foglio si apre con la stessa attività e lo stesso motivo della striscia.
      focusCtl.openSuggest({ taskId: stripShown.taskId, reason: stripShown.reason });
    } else if (isActive() && lastFocusCount === 0) {
      focusCtl.openSuggest({ focus: els.input });
    } else {
      focusCtl.openSuggest();
    }
  }

  /* ---------- Proposta dell'IA all'apertura ---------- */

  let openRunning = false;
  let hiddenAt = 0;

  /** Una copia ancora valida (stessa lista, stessa fascia, meno di 3 ore): si mostra subito, senza rete. */
  function useCachedOpen() {
    if (!isActive() || !store.open) return false;
    const now = Date.now();
    const { payload } = A.buildRequest(ctx.getState().tasks, { kind: 'open', now, context: ctx.getPrefs().suggest });
    if (!A.canReuseOpen(store.open, A.openKey(payload, now), now)) return false;
    aiStrip = { taskId: store.open.taskId, say: store.open.say, reason: store.open.reason };
    return true;
  }

  /**
   * Proposta dell'IA all'apertura: dopo il caricamento, a pagina visibile. Si riusa la copia se vale; altrimenti, entro
   * il tetto del giorno, una richiesta. Se la risposta arriva entro 4 secondi e la striscia non è stata toccata,
   * il testo cambia con una dissolvenza; se arriva dopo, resta solo la copia per la prossima apertura.
   */
  async function openProposal() {
    if (openRunning || !isActive() || !online() || document.visibilityState !== 'visible') return;
    const now = Date.now();
    const choice = ctx.getPrefs().suggest;
    const today = utils.todayISO(now);
    // Con una lista scelta (P-013, passo 13.2) l'IA riceve solo le sue attività, e quelle al loro momento di qualunque lista
    const tasks = ctx.getState().tasks.filter(task => SG.inList(task, ctx.proposalList(), today, now));
    if (!SG.candidates(tasks, { minutes: choice.minutes, energy: choice.energy, today, now }).length) return; // niente da proporre
    const { payload, refs } = A.buildRequest(tasks, { kind: 'open', now, context: choice });
    const key = A.openKey(payload, now);
    if (A.canReuseOpen(store.open, key, now)) {
      aiStrip = { taskId: store.open.taskId, say: store.open.say, reason: store.open.reason };
      renderStrip();
      return;
    }
    if (!A.openAllowed(store.opens, now)) return;
    store.opens = A.countOpen(store.opens, now);
    save();
    openRunning = true;
    const started = Date.now();
    face('strip', 'think');
    let result;
    try {
      result = await chatCall(payload);
    } finally {
      openRunning = false;
      face('strip', 'rest', 'think');
    }
    if (!result.ok || !isActive()) return;
    noteLeft(result.data);
    const plan = A.planReply(result.data, {
      tasks: ctx.getState().tasks, refs, perms: { autoAdd: false, autoEdit: false }, now: Date.now(), message: '', memory: [], choice
    });
    // All'apertura vale solo una proposta del modello tra le candidate; nessuna azione.
    if (!plan.proposal || !plan.modelSay) return;
    const say = kickerFrom(plan.say);
    store.open = { key, at: now, taskId: plan.proposal.taskId, say, reason: plan.proposal.reason };
    save();
    if (Date.now() - started > A.ASSISTANT.open.waitMs || stripTouched || focusCtl.isSuggestOpen()) return;
    aiStrip = { taskId: store.open.taskId, say, reason: store.open.reason };
    renderStrip({ animate: true });
  }

  /** La frase dell'apertura per la riga piccola: senza titolo, che sta nella riga grande. */
  function kickerFrom(say) {
    const text = String(say || '').trim();
    if (!text || text.length > 60 || /«/.test(text)) return TEXTS.openKicker;
    return /[:.!?]$/.test(text) ? text.replace(/[.!?]$/, ':') : text + ':';
  }

  /* ---------- Richieste ---------- */

  /** POST /api/assistant/chat con il codice del dispositivo; la prima volta lo registra. Non lancia mai. */
  async function chatCall(payload) {
    if (!online()) return { ok: false, status: 0, data: null };
    try {
      if (!ctx.getRemote().code) await ctx.ensureDevice();
    } catch (err) {
      return { ok: false, status: 0, data: { error: err && err.message } };
    }
    return ctx.withDevice(code => R.api.chat(code, payload));
  }

  function noteLeft(data) {
    if (data && Number.isInteger(data.left)) {
      store.left = { at: Date.now(), count: data.left };
      save();
    }
  }

  /** Perché l'IA non ha risposto, in una frase. */
  function failure(result) {
    const data = result.data || {};
    if ((result.status === 429 || result.status === 503) && /daily-cap|device-/.test(data.reason || '')) return TEXTS.quota;
    if (result.status === 0) return online() ? TEXTS.down : TEXTS.offline;
    if (result.status === 502 && data.reason === 'bad-reply') return TEXTS.confused;
    return R.troubleMessage(result, navigator.onLine);
  }

  /**
   * «Dividi in passi» nel foglio dell'attività (P-009, passo 9.4): al server vanno solo titolo, durata ed energia scritti
   * lì (Aura.assistant.buildStepsRequest). Restituisce { ok: true, steps } (da 2 a 8 titoli) oppure { ok: false }, e il
   * foglio dice «Adesso non riesco: scrivi tu i passi.»: assistente spento, senza internet, a quota finita, server che
   * non risponde (o non ancora pubblicato con il passo 9.3) o risposta senza passi validi. Non cambia niente da sola e
   * non entra nella memoria breve: i passi li tiene il foglio, finché non si salva.
   */
  async function splitSteps(fields) {
    if (!isActive()) return { ok: false };
    const result = await chatCall(A.buildStepsRequest(fields));
    if (!result.ok) return { ok: false };
    noteLeft(result.data);
    const steps = A.stepsFrom(result.data);
    return steps ? { ok: true, steps } : { ok: false };
  }

  /* ---------- Foglio «Aura»: campo, frase, conferme ---------- */

  let busy = false;
  let pendingText = null; // frase scritta prima del consenso: parte dopo «Attiva»
  let listening = false;  // il volto del foglio ha già cominciato ad ascoltare: riparte solo dopo un invio o un nuovo ingresso nel campo

  /** Titolo, campo e ingranaggio secondo lo stato. Da file:// il campo non c'è. */
  function syncSheet() {
    const active = isActive();
    focusCtl.setSuggestTitle(active ? 'Aura' : TEXTS.kicker);
    els.footer.hidden = !available();
    els.settings.hidden = !available();
    els.send.disabled = busy;
    els.input.readOnly = busy;
    if (voiceCtl) voiceCtl.sync();
  }

  /** All'apertura del foglio: frase e conferme di prima spariscono. */
  function resetTop() {
    els.say.textContent = '';
    els.sayLine.hidden = true;
    setHeard('');
    els.asks.replaceChildren();
    els.top.hidden = true;
    els.consent.hidden = true;
    setStatus(null);
    if (voiceCtl) voiceCtl.reply('');
  }

  /** «Hai detto: …», dopo un messaggio a voce: il testo capito, da controllare. Vuoto: la riga sparisce. */
  function setHeard(text) {
    els.heard.textContent = text || '';
    els.heard.hidden = !text;
    if (text) els.top.hidden = false;
  }

  /** La frase di Aura in cima al foglio, con il volto piccolo che la dice. */
  function setSay(text) {
    els.say.textContent = text || '';
    els.sayLine.hidden = !text;
    els.top.hidden = !text && !els.asks.children.length && els.heard.hidden;
    if (text) face('sheet', 'talk', text);
  }

  function setStatus(text, tone) {
    els.status.hidden = !text;
    els.status.textContent = text || '';
    if (tone) els.status.dataset.tone = tone;
  }

  function showConsent() {
    els.consentAutoAdd.checked = prefs().autoAdd;
    els.consentAutoEdit.checked = prefs().autoEdit;
    els.consent.hidden = false;
  }

  /**
   * Accende l'assistente con il consenso e i due permessi scelti: dal foglio «Aura» e dal tour (js/ui-avatar.js).
   * `propose` chiede subito la proposta all'apertura (dal tour: il foglio «Aura» non è aperto).
   */
  function consent({ autoAdd, autoEdit }, { propose = false } = {}) {
    setAssistantPrefs({ enabled: true, consentAt: prefs().consentAt || Date.now(), autoAdd, autoEdit });
    syncSheet();
    renderStrip();
    if (propose) openProposal();
  }

  function onConsentOn() {
    consent({ autoAdd: els.consentAutoAdd.checked, autoEdit: els.consentAutoEdit.checked });
    els.consent.hidden = true;
    const text = pendingText;
    pendingText = null;
    if (text) {
      els.input.value = text;
      sendMessage(text, { guide: false }); // se era una domanda sull'app, la guida ha già risposto
    } else {
      els.input.focus();
    }
  }

  function onConsentLater() {
    els.consent.hidden = true;
    pendingText = null;
  }

  /**
   * Apre il foglio «Aura» con una frase di Aura e, se servono, delle righe con i pulsanti: dal volto («Cosa devo
   * ricordarti?») e dalla domanda della sera (js/ui-avatar.js). La proposta resta quella delle regole. Con l'assistente
   * acceso il campo è pronto; spento, compare il consenso. Con `listen` (il volto tenuto premuto: Aura ascolta subito)
   * il campo non prende il fuoco, così la tastiera non si apre.
   */
  function openWith({ say, rows = [], listen = false }) {
    const active = isActive();
    focusCtl.openSuggest({ focus: active && !listen ? els.input : null }); // l'apertura azzera frase e righe (sheetOpening)
    els.asks.replaceChildren(...rows);
    setSay(say);
    if (!active && available()) showConsent();
  }

  /** Dopo una risposta data con un pulsante (la sera): via le righe, la frase nuova, il campo pronto. */
  function answer(say) {
    els.asks.replaceChildren();
    setSay(say);
    if (isActive()) els.input.focus();
  }

  function onSubmit(event) {
    event.preventDefault();
    const text = els.input.value.replace(/\s+/g, ' ').trim();
    if (!text || busy) return;
    if (!isActive()) {
      if (guideFromText(text, true, 'text') || awayFromText(text, true)) return;
      pendingText = text;
      showConsent();
      return;
    }
    sendMessage(text);
  }

  /**
   * Il testo capito da una registrazione (js/ui-voice.js): «Hai detto: …» (dopo lo stop a 30 secondi anche «Mi sono
   * fermata a 30 secondi»), poi parte come un messaggio scritto, con l'origine «A voce». Il campo resta com'era.
   */
  function heard(text, { stopped = false, keep = false } = {}) {
    // Un'altra risposta in arrivo, l'assistente spento intanto o un foglio aperto sopra mentre trascriveva (`keep`):
    // il testo resta nel campo e non parte.
    if (keep || busy || !isActive()) {
      els.input.value = text;
      syncSheet();
      return;
    }
    setHeard((stopped ? Aura.voice.TEXTS.stopped + ' ' : '') + Aura.voice.heardText(text));
    sendMessage(text, { origin: 'voice' });
  }

  /** Tenendo premuto il volto: il foglio «Aura» con «Cosa devo ricordarti?», senza tastiera, mentre Aura ascolta. */
  function openForVoice() {
    openWith({ say: Aura.avatar.TEXTS.remind, listen: true });
  }

  /**
   * «organizza la giornata», «organizzami domani», «metti in fila le cose di oggi» (P-008, passo 8.2): le regole di
   * js/nlp.js le riconoscono prima del modello, e si apre il foglio «Organizza la giornata» per quel giorno, al posto
   * del foglio «Aura». Nessuna richiesta al server, niente quota; il piano si applica solo con il tocco su «Organizza».
   * Un giorno passato non si organizza: lo dice Aura. Vero se la frase era una di queste.
   */
  function organizeFromText(text, typed) {
    const now = Date.now();
    const intent = nlp.organizeIntent(text, new Date(now));
    if (!intent) return false;
    if (typed) {
      els.input.value = '';
      setHeard('');
    }
    if (intent.date < utils.todayISO(now)) {
      answer(TEXTS.organizePast);
      syncSheet(); // il campo vuoto: torna il microfono
      return true;
    }
    ctx.closeSheet(els.sheet);
    ctx.openOrganize(intent.date);
    return true;
  }

  /**
   * Una frase della vacanza («sono in vacanza fino al 6 gennaio», «sono tornato»; P-018, passo 18.4): questo foglio si chiude e
   * si apre «In vacanza», con i giorni già scelti, oppure la vacanza finisce. La capiscono le regole (Aura.away), anche con
   * l'assistente spento, e al server non va niente. Se era un'attività, si aggiunge da quel foglio.
   */
  function awayFromText(text, typed) {
    const at = Date.now();
    const vacation = ctx.vacation();
    if (!vacation.understands(text, at)) return false;
    if (typed) {
      els.input.value = '';
      setHeard('');
    }
    pendingText = null;
    els.consent.hidden = true; // compare toccando il campo, e resterebbe per la prossima volta
    ctx.closeSheet(els.sheet);
    vacation.hear(text, at, { text, add: () => ctx.openAddSheet(text) });
    return true;
  }

  /** La frase con la lista da spuntare detta per intero: «dentista nella spesa» → «nella lista «Spesa»» (Aura.spoken.explicit). */
  const explicit = text => SP.explicit(text, ctx.getState().lists, new Date());

  /** Che cosa si manda di una frase: senza il nome della lista, se ne dice una (P-013, passo 13.3; Aura.assistant.withoutList). */
  const toSend = text => A.withoutList(explicit(text), ctx.getState());

  /** Che cosa chiede una frase sulle cose da spuntare (Aura.spoken.read); null se dice altro. `last`, nella chat, è l'ordine di prima. */
  function readThings(text, at, last = null) {
    const { tasks, lists, items } = ctx.getState();
    const list = ctx.shownList();
    return SP.read(text, { tasks, lists, items, now: new Date(at), shown: list && list.id, last });
  }

  /**
   * Una frase su una lista a cui rispondono le regole («che cosa ho nella lista Lavoro?», «cosa devo comprare?», «sposta il
   * dentista nella lista Casa»; Aura.assistant.listReply), senza il server. `at` è quando è stata detta. null se dice altro.
   */
  function listReply(text, at, last) {
    const { tasks, lists, items } = ctx.getState();
    const now = Date.now();
    const asked = readThings(text, at, last);
    if (asked && asked.kind === 'ask') {
      const list = L.find(lists, asked.list);
      return { kind: 'answer', list: list.id, last: SP.lastOf(asked, at), plain: false, answer: A.listAnswer(tasks, list, { today: utils.todayISO(now), items }) };
    }
    return A.listReply(explicit(text), { tasks, lists, items, memory: store.memory, now, at });
  }

  /** Un messaggio scritto o detto su una lista (listReply): vero se lo era, e allora la risposta c'è già. */
  function listFromText(text, typed, origin) {
    const at = Date.now();
    const local = listReply(text, at, lastThings);
    if (!local) return false;
    lastThings = local.last || null;
    if (typed) {
      els.input.value = '';
      setHeard('');
    }
    if (local.kind === 'move') {
      handleReply(local.data, { said: text, text: toSend(text).text, refs: local.refs, at, origin, choice: focusCtl.currentChoice(), list: local.list, move: local.move });
    } else {
      const { answer } = local;
      els.asks.replaceChildren(...(answer.rows.length ? [listRow(answer, local.list)] : []));
      setSay(answer.rows.length ? '' : answer.say); // con le attività la frase sta sopra di loro
      remember(text, answer.recall, answer.did);
      if (voiceCtl) voiceCtl.reply(answer.reply, { spoken: origin === 'voice' });
    }
    syncSheet(); // il campo vuoto: torna il microfono
    return true;
  }

  /** Uno scambio nella memoria breve, che torna al modello con il messaggio dopo: senza i nomi delle liste. */
  function remember(text, reply, did) {
    keepExchange({ said: toSend(text).text, reply, did });
  }

  function keepExchange(exchange) {
    store.memory = A.addExchange(store.memory, exchange, Date.now());
    save();
  }

  // L'ordine appena dato nella chat sulle cose da spuntare, per «e anche il pane» (Aura.spoken.lastOf); null se si è parlato d'altro
  let lastThings = null;

  /**
   * Un messaggio sulle cose da spuntare («latte, pane e uova nella spesa», «ho preso il latte», «c'è il pane?»; P-016, passo
   * 16.3): vero se lo era. Lo capiscono le regole, senza il server, e si fa subito: una riga con «Annulla». Chiedono un tocco
   * svuotare una lista, un nome che può essere più di una cosa e, se Aura non può farlo da sola, un'aggiunta. A «che cosa
   * manca?» risponde listFromText().
   */
  function thingsFromText(text, typed, origin) {
    const order = readThings(text, Date.now(), lastThings);
    if (!order || order.kind === 'ask') return false;
    if (typed) {
      els.input.value = '';
      setHeard('');
    }
    const { lists } = ctx.getState();
    if (SP.needsYes(order) || (SP.isAdding(order) && !prefs().autoAdd)) {
      const question = SP.askText(order, lists);
      els.asks.replaceChildren(row(question, finish => [
        button(order.kind === 'add' ? 'Aggiungi' : 'Svuota', 'btn--soft', () => finish(obeyed(order))),
        button('No', 'btn--ghost', () => finish({ message: 'Va bene, lascio com\'è.' }))
      ]));
      setSay('');
      lastThings = null; // si continua da quello che è fatto
      keepExchange({ said: TEXTS.things, reply: 'Aspetto una conferma.', did: [] });
      if (voiceCtl) voiceCtl.reply(question, { spoken: origin === 'voice' });
    } else {
      const { did, undo: back } = ctx.obey(order);
      const now = ctx.getState().lists; // con la lista nata adesso
      lastThings = SP.lastOf(did, Date.now());
      const done = SP.doneText(did, now);
      els.asks.replaceChildren(
        ...(done ? [back ? doneRow(done, back) : row(done, () => [])] : []),
        ...did.which.map(which => whichRow(order, which))
      );
      setSay(SP.restText(did, now));
      keepExchange({ said: TEXTS.things, reply: SP.recallText(did), did: [] });
      if (voiceCtl) voiceCtl.reply(SP.tellText(did, now), { spoken: origin === 'voice' });
    }
    focusCtl.refreshSuggestion();
    syncSheet(); // il campo vuoto: torna il microfono
    return true;
  }

  /** Fa un ordine sulle cose da spuntare al tocco su un pulsante: com'è andata, per la riga. */
  function obeyed(order) {
    const { did, saved, undo: back } = ctx.obey(order);
    const { lists } = ctx.getState();
    if (!saved) return { message: TEXTS.unsaved };
    return { message: [SP.doneText(did, lists), SP.restText(did, lists)].filter(Boolean).join('. ').replace(/[^.]$/, '$&.'), undo: back };
  }

  /** «Quale «Yogurt»?»: un pulsante per ogni cosa che si chiama così. */
  function whichRow(order, which) {
    const { items } = ctx.getState();
    return row(SP.whichText(which), finish => which.ids.map(id => button(CK.find(items, id).title, 'btn--soft', () => {
      finish(obeyed({ ...order, ids: [id], already: [], missing: [], which: [] }));
    })).concat(button('Nessuno', 'btn--ghost', () => finish({ message: 'Va bene, lascio com\'è.' }))));
  }

  /**
   * L'avviso per un'attività che c'è già («avvisami un'ora prima del dentista»; P-011, passo 11.3): lo capiscono le regole
   * (Aura.assistant.alertReply), senza il server, e passa dai permessi come le altre modifiche. `at` è quando la frase è
   * stata detta. null se la frase dice altro.
   */
  const alertReply = (text, at) => A.alertReply(toSend(text).text, { tasks: ctx.getState().tasks, memory: store.memory, now: Date.now(), at });

  /** Con i promemoria spenti un avviso chiesto non suonerebbe: Aura lo dice sopra le righe di quello che ha fatto. */
  const silentAlert = entries => (entries.some(A.setsAlert) && !ctx.getRemote().reminders.enabled ? RM.OFF_HINT : '');

  /** Un messaggio scritto o detto che chiede un avviso (alertReply): vero se lo era, e allora la risposta c'è già. */
  function alertFromText(text, typed, origin) {
    const at = Date.now();
    const local = alertReply(text, at);
    if (!local) return false;
    if (typed) {
      els.input.value = '';
      setHeard('');
    }
    handleReply(local.data, { said: text, text: toSend(text).text, refs: local.refs, at, origin, choice: focusCtl.currentChoice() });
    syncSheet(); // il campo vuoto: torna il microfono
    return true;
  }

  /* ---------- Le domande sull'app (P-017, passo 17.2) ---------- */

  /**
   * «Come faccio a rimandare un'attività?», «che cosa sai fare?»: risponde la guida (Aura.ask), subito e anche prima del
   * consenso. Al server non va niente, nemmeno dopo: nella memoria breve la domanda non c'è. Vero se era una domanda così.
   */
  function guideFromText(text, typed, origin) {
    const guide = ctx.guide();
    const asked = guide.read(text);
    if (!asked) return false;
    if (typed) {
      els.input.value = '';
      setHeard('');
    }
    pendingText = null;
    els.consent.hidden = true; // compare toccando il campo, e coprirebbe la risposta
    const entry = asked.all ? null : asked.hits[0].entry;
    const { say, spoken } = K.answer(asked, Boolean(entry) && guide.canShow(entry));
    els.asks.replaceChildren(guideRow(entry, text, origin));
    setSay(say);
    if (voiceCtl) voiceCtl.reply(spoken, { spoken: origin === 'voice' });
    syncSheet(); // il campo vuoto: torna il microfono
    return true;
  }

  /** Sotto la risposta: «Prova» o «Mostrami», la guida con la stessa domanda e, se si parlava d'altro, «Non è questo». */
  function guideRow(entry, text, origin) {
    const guide = ctx.guide();
    const li = row(entry ? entry.title : TEXTS.guide, finish => {
      const buttons = [];
      if (entry && entry.say) {
        buttons.push(button('Prova', 'btn--soft', () => {
          ctx.closeSheet(els.sheet);
          ctx.tryExample(entry.say);
        }));
      }
      if (entry && guide.canShow(entry)) {
        buttons.push(button('Mostrami', 'btn--soft', () => {
          if (!guide.show(entry, els.sheet)) finish({ message: entry.when }); // cambiata intanto
        }));
      }
      buttons.push(button(entry ? 'Nella guida' : 'Apri la guida', entry ? 'btn--ghost' : 'btn--soft', () => {
        if (voiceCtl) voiceCtl.pause(); // niente voce sotto il foglio
        guide.open(entry ? { query: text } : {});
      }));
      buttons.push(button('Non è questo', 'btn--ghost', () => {
        if (busy) return;
        finish({ message: TEXTS.notGuide });
        setSay('');
        if (!isActive()) {
          pendingText = text;
          showConsent();
          return;
        }
        if (origin !== 'voice') els.input.value = text;
        sendMessage(text, { origin, guide: false });
      }));
      return buttons;
    });
    li.classList.add('ask--guide');
    return li;
  }

  /**
   * `origin`: 'text' (scritto nel campo) oppure 'voice' (capito da una registrazione: il campo non si tocca). `guide` falso:
   * non è una domanda sull'app, o lo si è appena detto con «Non è questo».
   */
  async function sendMessage(text, { origin = 'text', guide = true } = {}) {
    const typed = origin !== 'voice';
    if (guide && guideFromText(text, typed, origin)) return;
    if (thingsFromText(text, typed, origin) || listFromText(text, typed, origin)) return;
    lastThings = null;
    if (organizeFromText(text, typed) || awayFromText(text, typed) || alertFromText(text, typed, origin)) return;
    if (typed) setHeard('');
    busy = true;
    listening = false;
    syncSheet();
    setStatus(TEXTS.thinking, 'busy');
    face('sheet', 'think');
    const at = Date.now();
    const choice = focusCtl.currentChoice();
    const sent = toSend(text);
    const { payload, refs } = A.buildRequest(sent.tasks, { kind: 'message', message: sent.text, now: at, context: choice, memory: store.memory });
    const result = await chatCall(payload);
    busy = false;
    syncSheet();
    setStatus(null);
    face('sheet', 'rest', 'think');
    if (!result.ok) {
      // Senza IA: la frase non si perde, si apre «Nuova attività» già compilato dalle regole, da confermare.
      if (typed) els.input.value = '';
      const why = failure(result);
      ctx.closeSheet(els.sheet);
      ctx.openAddSheet(text, why.replace(/[.:]$/, '') + ': ' + TEXTS.addSheet);
      return;
    }
    if (typed) els.input.value = '';
    noteLeft(result.data);
    handleReply(result.data, { said: text, text: sent.text, refs, at, origin, choice, list: sent.list });
    syncSheet(); // il campo vuoto: torna il microfono
  }

  /**
   * La risposta di un messaggio scritto, con il foglio aperto: tempo ed energia, azioni automatiche (una riga ciascuna,
   * con il suo «Annulla»: l'avviso in basso starebbe sotto il foglio), domande, proposta, frase. `said` è la frase com'è stata
   * detta, per l'elenco; `text` quella senza il nome della lista, `list` la lista detta, `move` come in Aura.assistant.planReply.
   */
  function handleReply(data, { said, text, refs, at, origin, choice, list = null, move = null }) {
    const now = Date.now();
    const today = utils.todayISO(now);
    const { tasks, lists } = ctx.getState();
    const plan = A.planReply(data, { tasks, refs, perms: prefs(), now, at, message: text, memory: store.memory, choice, list, lists, move });
    const did = [];
    const done = [];
    const rows = [];
    if (plan.context) focusCtl.setSessionChoice(plan.context.use, plan.context.save);
    if (plan.auto.length) {
      const applied = applyAuto(plan.auto, { now, origin, said });
      applied.log.forEach(entry => rows.push(doneRow(A.describeDone(entry, today, lists) + outsideNote([entry]), () => undo([entry], { quiet: true }))));
      done.push(...applied.log);
      did.push(...applied.did);
    }
    plan.ask.forEach(entry => {
      rows.push(askRow(entry, today));
      // Nella memoria breve i passi proposti sono «steps tN» (passo 9.3): «fanne di meno» sa di quale attività si parla
      if (entry.taskId) did.push({ type: entry.kind === 'steps' ? 'steps' : 'ask', taskId: entry.taskId });
    });
    if (plan.proposal) {
      focusCtl.showSuggested(plan.proposal);
      did.push({ type: 'suggest', taskId: plan.proposal.taskId });
    } else {
      focusCtl.refreshSuggestion();
    }
    // Con delle azioni le righe dicono già tutto (fatte e da confermare): la frase resta per le proposte, per quando non
    // c'è nessuna azione e per un avviso che non può suonare.
    const say = plan.say || silentAlert(done.concat(plan.ask));
    els.asks.replaceChildren(...rows);
    setSay(say);
    // La frase intera, scritta dall'app dai dati veri: per la memoria breve, senza i nomi delle liste, e per «Ascolta» e,
    // dopo un messaggio a voce, per la risposta a voce (se è accesa).
    remember(text, A.recallReply({ say: plan.recall || say, log: done, ask: plan.ask }, today), did);
    renderStrip();
    if (voiceCtl) voiceCtl.reply(A.recallReply({ say, log: done, ask: plan.ask }, today, lists), { spoken: origin === 'voice' });
  }

  /**
   * «, fuori da «Lavoro»», in fondo a un'aggiunta fatta da Aura quando in Focus e nell'Agenda è scelta quella lista
   * (P-013, passo 13.2): lì l'attività non si vede. `entries` sono righe dell'elenco; '' se si vede, o se la riga dice già in
   * quale lista l'ha messa.
   */
  function outsideNote(entries) {
    const list = ctx.shownList();
    const added = entries.filter(entry => entry.type === 'add').map(entry => entry.taskId);
    const { tasks, lists } = ctx.stateWith(added);
    if (!list || !added.length || (entries.length === 1 && L.ofTask(lists, entries[0].after))) return '';
    return tasks.some(task => added.includes(task.id) && L.isShown(task, list)) ? '' : ', fuori da «' + list.name + '»';
  }

  /** Applica le azioni automatiche: un commit solo, le righe nell'elenco. */
  function applyAuto(auto, { now, origin, said }) {
    const applied = A.applyAuto(ctx.getState().tasks, auto, { now, origin, said });
    ctx.commit(applied.tasks);
    store.log = A.addToLog(store.log, applied.log, now);
    save();
    focusCtl.refreshSuggestion();
    return applied;
  }

  /**
   * Riporta indietro delle azioni già fatte, solo ciò che non è cambiato nel frattempo: anche di un'attività che in una lista
   * da spuntare è diventata una cosa (ctx.stateWith). Restituisce gli id delle azioni annullate.
   */
  function takeBack(entries) {
    const { tasks, items } = ctx.stateWith(entries.map(entry => entry.taskId));
    const back = A.undoEntries(tasks, entries);
    if (back.undone.length) ctx.commitState({ tasks: back.tasks, items });
    return back.undone;
  }

  /**
   * Annulla azioni automatiche (da una riga del foglio, da un avviso o dall'elenco). Restituisce true se ha annullato
   * qualcosa; `quiet` non mostra l'avviso quando non si può.
   */
  function undo(entries, { quiet = false } = {}) {
    const undone = takeBack(entries);
    if (!undone.length) {
      if (!quiet) ctx.showToast(TEXTS.changed);
      return false;
    }
    store.log = A.markUndone(store.log, undone);
    save();
    focusCtl.refreshSuggestion();
    if (els.assistantSheet.open) renderLog();
    return true;
  }

  /* ---------- Righe in alto nel foglio: azioni fatte e azioni che aspettano un tocco ---------- */

  function button(label, className, onClick) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'btn btn--small ' + className;
    el.textContent = label;
    el.addEventListener('click', onClick);
    return el;
  }

  /** Una riga: il testo e, sotto, i pulsanti; un pulsante toccato lascia al loro posto una frase (e forse «Annulla»). */
  function row(message, buttons) {
    const li = document.createElement('li');
    li.className = 'ask';
    const text = document.createElement('p');
    text.className = 'ask__text';
    text.textContent = utils.glueDots(message);
    const actions = document.createElement('div');
    actions.className = 'ask__actions';
    actions.append(...buttons(outcome => settle(actions, outcome)));
    li.append(text, actions);
    return li;
  }

  /**
   * Al posto dei pulsanti: la frase dell'esito, con «Annulla» se si può tornare indietro. Con la tastiera il fuoco era sul
   * pulsante che se ne va: passa ad «Annulla», o alla frase, e non torna all'inizio del foglio.
   */
  function settle(actions, { message, undo: back = null }) {
    const done = document.createElement('div');
    done.className = 'ask__actions';
    const note = document.createElement('p');
    note.className = 'ask__done';
    note.textContent = utils.glueDots(message);
    done.appendChild(note);
    if (back) {
      done.appendChild(button('Annulla', 'btn--ghost', () => {
        const ok = back();
        settle(done, { message: ok ? 'Annullata.' : TEXTS.changed });
      }));
    }
    const hadFocus = actions.contains(document.activeElement);
    actions.replaceWith(done);
    if (!hadFocus) return;
    if (!back) note.tabIndex = -1;
    (back ? done.lastChild : note).focus();
  }

  /** Azione automatica già fatta: «Aggiunta: … · Domani» con «Annulla». */
  function doneRow(message, back) {
    return row(message, finish => [button('Annulla', 'btn--ghost', () => finish({ message: back() ? 'Annullata.' : TEXTS.changed }))]);
  }

  /**
   * Azione che aspetta un tocco: «Sposto «Palestra» a domani alle 18:00?» con «Sposta» e «No». Per i passi proposti
   * (P-009, passo 9.4) sotto la domanda c'è il loro elenco, numerato dopo quelli che l'attività ha già.
   */
  function askRow(entry, today) {
    const li = row(A.askText(entry, today, ctx.getState().lists), finish => [
      button(A.confirmLabel(entry), 'btn--soft', () => finish(confirmAsk(entry))),
      button('No', 'btn--ghost', () => finish({ message: 'Va bene, lascio com\'è.' }))
    ]);
    if (entry.kind === 'steps') addItems(li, 'ol', entry.steps).start = entry.existing + 1;
    return li;
  }

  /** Un elenco (`tag`: 'ol' o 'ul') sotto il testo di una riga. */
  function addItems(li, tag, texts) {
    const list = document.createElement(tag);
    list.setAttribute('role', 'list');
    list.className = 'ask__steps';
    texts.forEach(text => {
      const item = document.createElement('li');
      item.textContent = utils.glueDots(text);
      list.appendChild(item);
    });
    li.querySelector('.ask__text').after(list);
    return list;
  }

  /**
   * «Che cosa ho nella lista Lavoro?» (P-013, passo 13.3): «In «Lavoro» hai 7 attività da fare:», le prime cinque, quante
   * altre e «Mostra in Focus», che le mostra tutte. `answer` è di Aura.assistant.listAnswer.
   */
  function listRow({ say, rows, more }, id) {
    const li = row(say, () => [button('Mostra in Focus', 'btn--soft', () => {
      ctx.closeAllSheets();
      ctx.showList(id);
    })]);
    const items = addItems(li, 'ul', rows.concat(more || []));
    if (more) items.lastChild.className = 'ask__more';
    return li;
  }

  /**
   * Esegue una conferma con le funzioni di sempre. Restituisce { message, undo? }.
   * «Fatto» ed «Elimina» chiudono il foglio, come il «Fatto» della proposta: così l'avviso con «Annulla» si vede.
   */
  function confirmAsk(entry) {
    const { tasks } = ctx.getState();
    if (entry.kind === 'steps') return confirmSteps(entry);
    const task = tasks.find(item => item.id === entry.taskId && !item.done);
    if (entry.kind !== 'add' && !task) return { message: TEXTS.gone };
    if (entry.kind === 'complete') {
      ctx.closeSheet(els.sheet);
      ctx.completeTask(task.id, { delay: M.ms('exit') });
      return { message: 'Fatta.' };
    }
    if (entry.kind === 'delete') {
      ctx.closeSheet(els.sheet);
      ctx.onDelete(task.id);
      return { message: 'Eliminata.' };
    }
    // Un'aggiunta o una modifica: come le automatiche, ma fuori dall'elenco «Cosa ha fatto l'assistente»
    const applied = A.applyAuto(tasks, [entry], { now: Date.now() });
    if (!applied.log.length) return { message: 'Era già così.' };
    if (!ctx.commit(applied.tasks)) return { message: TEXTS.unsaved };
    focusCtl.refreshSuggestion();
    return {
      message: entry.kind === 'add' ? 'Aggiunta' + outsideNote(applied.log) + '.' : 'Fatto.',
      undo: () => {
        if (!takeBack(applied.log).length) return false;
        focusCtl.refreshSuggestion();
        return true;
      }
    };
  }

  /**
   * «Aggiungi i passi» (P-009, passo 9.4): i passi proposti dopo quelli dell'attività, fino a 10 (Aura.assistant.
   * applySteps). Il foglio resta aperto, e la riga dice com'è andata, con «Annulla» finché i passi restano quelli lasciati.
   */
  function confirmSteps(entry) {
    const result = A.applySteps(ctx.getState().tasks, entry);
    if (result.status === 'gone') return { message: TEXTS.gone };
    if (result.status === 'full') return { message: 'Non ci stanno altri passi: al massimo ' + Aura.steps.LIMITS.sheetMax + '.' };
    if (result.status === 'same') return { message: 'Ha già questi passi.' };
    if (!ctx.commit(result.tasks)) return { message: TEXTS.unsaved };
    const all = result.added === entry.steps.length;
    return {
      message: all ? 'Aggiunti.' : (result.added === 1 ? 'Aggiunto 1 passo su ' : 'Aggiunti ' + result.added + ' passi su ') + entry.steps.length + '.',
      undo: () => {
        const tasks = A.undoSteps(ctx.getState().tasks, entry.taskId, result);
        return Boolean(tasks) && Boolean(ctx.commit(tasks));
      }
    };
  }

  /* ---------- Frasi della casella (Siri e Claude) ---------- */

  /**
   * Le frasi della casella passano dall'assistente solo se è acceso e c'è internet; altrimenti tutto come prima.
   * Quelle di Claude valgono come quelle di Siri (P-006): cambia solo l'etichetta, «Da Claude».
   */
  const takesSiri = () => isActive() && online();

  /**
   * Le frasi ritirate dalla casella, una richiesta ciascuna («domani» si conta dalla dettatura).
   * Restituisce { done, fallback }: `done` sono gestite (azioni fatte, o domande e risposte nel foglio «Aura»), `fallback`
   * vanno nel foglio «Nuova attività» già compilato, come prima: senza internet, a quota finita, con un errore, con una
   * risposta non valida o non capita, e quando l'unica azione è un'aggiunta che aspetta un tocco. Anche «lista della spesa» e
   * basta (P-013): detta a Siri è una cosa da fare, non una domanda.
   * `things` è quello che le frasi sulle cose da spuntare hanno già fatto (takeThings() di app.js: { did, from, undo }), o
   * null: qui lo dice la stessa riga, o lo stesso avviso, di tutto il resto. `told` è vero se l'ha detto.
   */
  async function handleSiri(items, things = null) {
    const done = [];
    const fallback = [];
    const autoLog = [];
    const asks = [];
    const answers = []; // le risposte su una lista (listReply)
    const askedFrom = []; // da dove vengono le frasi con una domanda: l'intestazione dice «Da Siri», «Da Claude» o tutti e due
    let stop = false;
    for (const item of items) {
      if (stop || !isActive()) {
        fallback.push(item.id);
        continue;
      }
      const origin = item.source === 'claude' ? 'claude' : 'siri';
      const at = R.saidAt(item, Date.now());
      const choice = ctx.getPrefs().suggest;
      const onList = listReply(item.text, at);
      if (onList && onList.kind !== 'move') {
        if (onList.kind === 'none' || onList.plain) {
          fallback.push(item.id);
        } else {
          answers.push(onList);
          remember(item.text, onList.answer.recall, onList.answer.did);
          done.push(item.id);
        }
        continue;
      }
      const sent = toSend(item.text);
      const local = onList || alertReply(item.text, at);
      const { payload, refs } = local || A.buildRequest(sent.tasks, { kind: 'siri', message: sent.text, now: Date.now(), at, context: choice, memory: store.memory });
      const result = local ? { ok: true, data: local.data } : await chatCall(payload);
      if (!result.ok) {
        fallback.push(item.id);
        // Rete assente o quota finita: inutile provare le altre, vanno tutte nel foglio.
        if (result.status === 0 || result.status === 429 || result.status === 503) stop = true;
        continue;
      }
      noteLeft(result.data);
      const now = Date.now();
      const { tasks, lists } = ctx.getState();
      const plan = A.planReply(result.data, {
        tasks, refs, perms: prefs(), now, at, message: sent.text, memory: store.memory, choice, lists,
        list: onList ? onList.list : local ? null : sent.list, move: onList ? onList.move : null
      });
      // I passi da Siri e da Claude restano fuori (P-009, «Che cosa resta fuori»): la frase va avanti senza di loro
      const asked = plan.ask.filter(entry => entry.kind !== 'steps');
      const others = asked.filter(entry => entry.kind !== 'add');
      if (!plan.auto.length && !others.length) {
        fallback.push(item.id); // non capita, oppure un'aggiunta da confermare: il foglio di sempre
        continue;
      }
      const did = [];
      let log = [];
      if (plan.auto.length) {
        const applied = applyAuto(plan.auto, { now, origin, said: item.text });
        log = applied.log;
        autoLog.push(...log);
        did.push(...applied.did);
      }
      asked.forEach(entry => {
        asks.push(entry);
        askedFrom.push(origin);
        if (entry.taskId) did.push({ type: 'ask', taskId: entry.taskId });
      });
      remember(item.text, A.recallReply({ log, ask: asked }, utils.todayISO(now)), did);
      done.push(item.id);
    }
    const today = utils.todayISO(Date.now());
    const { lists } = ctx.getState();
    const ticked = things ? SP.noticeText(things.did, lists) : '';
    const untick = () => things.undo.reduce((ok, back) => back() && ok, true);
    if (asks.length || answers.length) {
      // Serve un tocco, o c'è una risposta da leggere: il foglio «Aura», e le azioni già fatte come righe con «Annulla»
      // (un avviso in basso starebbe sotto il foglio).
      focusCtl.openSuggest(); // l'apertura azzera frase e righe (sheetOpening), poi arrivano quelle della casella
      els.asks.replaceChildren(
        ...autoLog.map(entry => doneRow(A.summarizeDone([entry], today, entry.origin, lists) + outsideNote([entry]), () => undo([entry], { quiet: true }))),
        ...(things && things.undo.length ? [doneRow(A.fromPrefix(A.inboxOrigin(things.from)) + ticked, untick)] : []),
        ...answers.filter(({ answer }) => answer.rows.length).map(({ answer, list }) => listRow(answer, list)),
        ...asks.map(entry => askRow(entry, today))
      );
      const from = asks.length ? A.fromPrefix(A.inboxOrigin(autoLog.map(entry => entry.origin).concat(askedFrom))) + TEXTS.inboxAsk : '';
      const empty = answers.filter(({ answer }) => !answer.rows.length).map(({ answer }) => answer.say);
      const rest = things && !things.undo.length ? utils.capitalize(ticked).replace(/[^?.]$/, '$&.') : '';
      setSay([from, silentAlert(autoLog.concat(asks)), rest].concat(empty).filter(Boolean).join(' '));
    } else if (autoLog.length) {
      const from = A.inboxOrigin(autoLog.map(entry => entry.origin).concat(things ? things.from : []));
      const silent = silentAlert(autoLog);
      const summary = [A.summarizeDone(autoLog, today, from, lists) + outsideNote(autoLog), silent, utils.capitalize(ticked)].filter(Boolean).join('. ');
      ctx.showToast(summary, {
        action: 'Annulla',
        duration: silent || things ? 7000 : 0,
        onAction: () => {
          undo(autoLog);
          if (things) untick();
        }
      });
    }
    renderStrip();
    return { done, fallback, ...(things ? { told: asks.length > 0 || answers.length > 0 || autoLog.length > 0 } : {}) };
  }

  /* ---------- Foglio «Assistente» ---------- */

  /** Con `part` = 'log' (dalla riga di «Impostazioni») il foglio parte da «Cosa ha fatto l'assistente». */
  function openAssistantSheet(part) {
    const heading = part === 'log' ? els.logTitle : null;
    if (voiceCtl) voiceCtl.pause(); // dall'ingranaggio del foglio «Aura»: niente registrazione né voce sotto il foglio
    els.sheetStatus.hidden = true;
    syncAssistantSheet();
    renderLog();
    ctx.setAutofocus(els.assistantSheet, heading || els.assistantHeading);
    ctx.openSheet(els.assistantSheet);
    ctx.showPart(els.assistantSheet, heading);
  }

  function syncAssistantSheet() {
    const p = prefs();
    els.enabled.checked = p.enabled;
    els.state.textContent = p.enabled ? 'Acceso' : 'Spento';
    els.state.dataset.tone = p.enabled ? 'on' : 'off';
    els.autoAdd.checked = p.autoAdd;
    els.autoEdit.checked = p.autoEdit;
    els.evening.checked = ctx.getPrefs().avatar.evening; // la domanda della sera (js/ui-avatar.js)
    // Risposte a voce e microfono (js/ui-voice.js): solo dove il browser sa registrare e parlare
    els.voiceRow.hidden = !(voiceCtl && voiceCtl.canRecord() && voiceCtl.canSpeak());
    els.voice.checked = p.voice !== false;
    if (voiceCtl) voiceCtl.refreshNote();
    // Qui il giorno è apposta quello UTC (toISOString): i limiti del server ripartono alle 00:00 UTC, non a mezzanotte locale.
    const utcDay = ms => new Date(ms).toISOString().slice(0, 10);
    const left = store.left && utcDay(store.left.at) === utcDay(Date.now()) ? store.left.count : null;
    els.left.hidden = left === null;
    els.left.textContent = left === null ? '' : 'Messaggi rimasti oggi: ' + left;
    const connected = Boolean(ctx.getRemote().code);
    els.disconnect.hidden = !connected;
    els.disconnectNote.hidden = !connected;
  }

  const ORIGIN_LABELS = { text: 'Scritto', voice: 'A voce', siri: 'Da Siri', claude: 'Da Claude' };

  function renderLog() {
    const now = Date.now();
    const today = utils.todayISO(now);
    store.log = A.pruneLog(store.log, now);
    const { tasks, lists } = ctx.stateWith(store.log.map(entry => entry.taskId)); // «latte» aggiunto a «Spesa» è una cosa da spuntare
    els.logEmpty.hidden = store.log.length > 0;
    els.log.replaceChildren(...store.log.map(entry => {
      const li = document.createElement('li');
      li.className = 'log__item' + (entry.undone ? ' is-undone' : '');
      const what = document.createElement('p');
      what.className = 'log__what';
      what.textContent = utils.glueDots(A.describeDone(entry, today, lists)) + (entry.undone ? ' (annullata)' : '');
      const meta = document.createElement('p');
      meta.className = 'log__meta';
      meta.textContent = utils.formatMoment(entry.at, today) + '\u00a0· ' + ORIGIN_LABELS[entry.origin] + (entry.said ? ': «' + entry.said + '»' : '');
      li.append(what, meta);
      const exists = tasks.some(task => task.id === entry.taskId);
      const undoable = A.canUndo(tasks, entry);
      if (exists || undoable) {
        const actions = document.createElement('div');
        actions.className = 'log__actions';
        if (exists) {
          const show = document.createElement('button');
          show.type = 'button';
          show.className = 'btn btn--soft btn--small';
          show.textContent = 'Mostra';
          show.addEventListener('click', () => {
            ctx.closeAllSheets(); // anche «Aura» o «Impostazioni», se questo foglio è stato aperto da lì
            ctx.showTask(entry.taskId);
          });
          actions.appendChild(show);
        }
        if (undoable) {
          const back = document.createElement('button');
          back.type = 'button';
          back.className = 'btn btn--ghost btn--small';
          back.textContent = 'Annulla';
          back.addEventListener('click', () => undo([entry]));
          actions.appendChild(back);
        }
        li.appendChild(actions);
      }
      return li;
    }));
  }

  function onEnabledChange() {
    const on = els.enabled.checked;
    if (on) {
      // Il foglio «Assistente» mostra per intero che cosa viene inviato: acceso da qui vale come consenso.
      setAssistantPrefs({ enabled: true, consentAt: prefs().consentAt || Date.now() });
    } else {
      forget();
    }
    syncAssistantSheet();
    syncSheet();
    renderStrip();
  }

  /** Spento (o dispositivo scollegato): via la memoria breve e la proposta dell'IA. L'elenco resta, per 30 giorni. */
  function forget() {
    setAssistantPrefs({ enabled: false });
    store.memory = [];
    store.open = null;
    aiStrip = null;
    save();
  }

  async function onDisconnect() {
    els.disconnect.disabled = true;
    const result = await ctx.disconnect();
    els.disconnect.disabled = false;
    if (result && result.ok) {
      // Si chiudono tutti i fogli (anche «Aura» o «Impostazioni», da cui si arriva qui): l'avviso «Dispositivo
      // scollegato» con «Annulla» sta sotto i fogli aperti.
      ctx.closeAllSheets();
    }
    els.sheetStatus.hidden = !(result && !result.ok && result.message);
    els.sheetStatus.textContent = result && !result.ok && result.message ? result.message : '';
    syncAssistantSheet();
  }

  /* ---------- Avvio ---------- */

  function init(context) {
    ctx = context;
    focusCtl = context.focusCtl;
    store = storage.loadAssistant();
    [
      'strip:suggest-button', 'stripText:strip-text', 'stripKicker:strip-kicker', 'stripTitle:strip-title',
      'sheet:suggest-sheet', 'settings:assist-settings', 'top:assist-top', 'say:assist-say', 'asks:assist-asks',
      'footer:assist-footer', 'consent:assist-consent', 'consentAutoAdd:consent-auto-add', 'consentAutoEdit:consent-auto-edit',
      'consentOn:assist-consent-on', 'consentLater:assist-consent-later', 'status:assist-status', 'form:assist-form',
      'input:assist-input', 'send:assist-send',
      'assistantSheet:assistant-sheet', 'assistantHeading:assistant-sheet-title', 'enabled:assistant-enabled',
      'state:assistant-state', 'autoAdd:assistant-auto-add', 'autoEdit:assistant-auto-edit', 'log:assistant-log', 'logTitle:assistant-log-title',
      'logEmpty:assistant-log-empty', 'left:assistant-left', 'disconnect:assistant-disconnect', 'disconnectNote:assistant-disconnect-note',
      'sheetStatus:assistant-status', 'row:suggest-row', 'sayLine:assist-line', 'evening:assistant-evening',
      'heard:assist-heard', 'voiceRow:assistant-voice-row', 'voice:assistant-voice'
    ].forEach(pair => {
      const [key, id] = pair.split(':');
      els[key] = byId(id);
    });

    ctx.setupSheet(els.assistantSheet);
    els.strip.addEventListener('pointerdown', () => { stripTouched = true; });
    els.strip.addEventListener('click', onStripTap);
    els.form.addEventListener('submit', onSubmit);
    // Al primo tocco sul campo, prima del consenso: compaiono le due righe e i permessi (la tastiera non si apre).
    els.input.addEventListener('pointerdown', event => {
      if (isActive()) return;
      event.preventDefault();
      showConsent();
    });
    els.input.addEventListener('focus', () => { if (!isActive()) showConsent(); });
    // Il volto del foglio ascolta quando cominci a scrivere, una volta per ogni ingresso nel campo (e dopo ogni invio).
    els.input.addEventListener('input', () => {
      if (listening || busy || !isActive()) return;
      listening = true;
      face('sheet', 'listen');
    });
    els.input.addEventListener('blur', () => {
      listening = false;
      face('sheet', 'rest', 'listen');
    });
    els.consentOn.addEventListener('click', onConsentOn);
    els.consentLater.addEventListener('click', onConsentLater);
    els.settings.addEventListener('click', () => openAssistantSheet());
    els.enabled.addEventListener('change', onEnabledChange);
    els.autoAdd.addEventListener('change', () => setAssistantPrefs({ autoAdd: els.autoAdd.checked }));
    els.autoEdit.addEventListener('change', () => setAssistantPrefs({ autoEdit: els.autoEdit.checked }));
    els.evening.addEventListener('change', () => {
      ctx.setPrefs({ avatar: { ...ctx.getPrefs().avatar, evening: els.evening.checked } });
      renderStrip(); // spenta mentre la striscia la mostrava: torna la proposta
    });
    els.voice.addEventListener('change', () => {
      setAssistantPrefs({ voice: els.voice.checked });
      if (!els.voice.checked && voiceCtl) voiceCtl.pause();
    });
    els.disconnect.addEventListener('click', onDisconnect);

    // Parlare ad Aura (P-002, passo 3): il microfono nel campo e il volto tenuto premuto. Il testo capito torna qui.
    voiceCtl = Aura.voiceUI.init({
      available,
      isActive,
      busy: () => busy,
      showConsent,
      setStatus,
      failure,
      face,
      prefs,
      getRemote: ctx.getRemote,
      ensureDevice: ctx.ensureDevice,
      withDevice: ctx.withDevice,
      sheetOpen: () => els.sheet.open,
      heard,
      openForVoice
    });

    useCachedOpen(); // una copia valida si mostra già al primo disegno, senza rete
    // La richiesta all'apertura parte dopo il caricamento, a pagina visibile.
    const start = () => setTimeout(openProposal, 300);
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });
    // Tornando in Aura dopo almeno 30 minuti è come una nuova apertura.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') {
        hiddenAt = Date.now();
        return;
      }
      if (hiddenAt && Date.now() - hiddenAt >= A.ASSISTANT.open.returnMs) {
        aiStrip = null;
        stripTouched = false; // è una nuova apertura
        if (ctx.onOpening) ctx.onOpening(); // anche per il volto: saluto, presentazione, domanda della sera
        useCachedOpen();
        renderStrip();
        openProposal();
      }
      hiddenAt = 0;
    });

    return {
      renderStrip,
      takesSiri,
      /** Vero se una frase della casella chiede un avviso per un'attività che c'è già: allora non serve il foglio. */
      knowsAlert: item => Boolean(alertReply(item.text, R.saidAt(item, Date.now()))),
      handleSiri,
      forget,
      isActive,
      /** «Dividi in passi» nel foglio dell'attività (P-009, passo 9.4): i passi proposti, o il perché non ci sono. */
      splitSteps,
      /** Il foglio «Assistente», anche da «Impostazioni»: dall'inizio, oppure da «Cosa ha fatto l'assistente» ('log'). */
      openSheet: openAssistantSheet,
      /** Quante righe ha adesso l'elenco «Cosa ha fatto l'assistente». */
      logCount: () => A.pruneLog(store.log, Date.now()).length,
      /** Il foglio «Aura» si è chiuso: la striscia segue l'ultima scelta di tempo ed energia. */
      sheetClosed(dialog) {
        if (dialog === els.sheet) {
          if (voiceCtl) voiceCtl.stop(); // via la registrazione e la voce, prima di azzerare il foglio
          resetTop();
          renderStrip();
        }
      },
      /** Il foglio «Aura» si apre (anche senza passare dalla striscia). */
      sheetOpening() {
        resetTop();
        syncSheet();
      },
      syncSheet,
      openWith,
      answer,
      consent,
      /** La frase del consenso: il tour usa la stessa (js/ui-avatar.js). */
      consentText: () => els.consent.querySelector('.consent__text').textContent,
      /** Il foglio «Aura» è aperto, e il suo volto si vede. */
      sheetOpen: () => els.sheet.open,
      /** Il volto è stato tenuto premuto per parlare: il clic che segue il rilascio è già gestito (js/ui-avatar.js). */
      voiceTookTap: () => Boolean(voiceCtl) && voiceCtl.tookAvatarTap(),
      /** Su questo telefono si può registrare: il tour dice del volto tenuto premuto solo allora. */
      voiceCanRecord: () => Boolean(voiceCtl) && voiceCtl.canRecord()
    };
  }

  Aura.assistantUI = { init };
})(window.Aura = window.Aura || {});
