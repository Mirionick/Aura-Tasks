/*
 * Aura Tasks — promemoria: logica pura.
 * Trasforma le attività con giorno e ora nell'elenco che il server usa per le notifiche push.
 * Gli istanti si calcolano qui, con l'ora locale del telefono: il server lavora solo con timestamp,
 * quindi cambio dell'ora e fuso orario sono già giusti.
 * Niente DOM, niente localStorage, niente rete.
 */
(function (Aura) {
  'use strict';

  const { utils, focus: F, tasks: T } = Aura;

  const MINUTE_MS = 60 * 1000;
  /** Anticipi possibili, in minuti. 0 = all'ora esatta dell'attività. */
  const LEADS = [0, 5, 10, 15, 30, 60];
  const DEFAULT_LEAD = 10;
  /** Attività con promemoria nell'elenco: le 100 più vicine, come prima del passo 4 di P-002. */
  const MAX_REMINDERS = 100;
  /**
   * Avvisi nell'elenco (passo 4 di P-002): il server ne accetta 200 per dispositivo (LIMITS.reminders in
   * server/src/index.js), e uno resta per la fine del focus.
   */
  const MAX_NOTICES = 199;
  /** Byte del corpo di PUT /api/reminders che il server accetta (LIMITS.largeBody): oltre, rifiuta tutto. */
  const MAX_BODY = 64 * 1024;
  const TITLE_MAX = 120;
  /**
   * Fin dove un avviso va al server: 395 giorni da adesso. Ne accetta 400 (cleanReminder in server/src/index.js), e per uno
   * più lontano rifiuterebbe tutto l'elenco; i 5 in meno bastano a un telefono con l'orologio avanti.
   */
  const MAX_AHEAD = 395 * 24 * 60 * MINUTE_MS;
  /** Il titolo come lo pulisce il server (cleanText in server/src/http.js): se resta vuoto rifiuta tutto l'elenco. */
  const serverTitle = title => title.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  /** Fine del focus (tre modalità, fase 2b): l'id dell'elemento è «focus-<id dell'attività>», il titolo comincia così. */
  const FOCUS_PREFIX = 'focus-';
  /** Comincia così anche il titolo dell'avviso alla fine del tempo previsto di un'attività (passo 4 di P-002). */
  const FOCUS_TITLE = 'Tempo finito: ';
  /** Gli id che il server accetta (ITEM_ID in server/src/index.js): con uno solo diverso rifiuta tutto l'elenco. */
  const SERVER_ID = /^[A-Za-z0-9_-]{1,64}$/;
  /** Promemoria di un'attività con un id che non si può mandare così com'è: «x-» e l'impronta dell'id (reminderId). */
  const HASH_PREFIX = 'x-';
  /**
   * Gli avvisi in più di un'attività (passo 4 di P-002) hanno l'id del promemoria, «--» e il loro nome (noticeId):
   * - «2» e «3»: il secondo e il terzo avviso, prima dell'inizio o all'inizio;
   * - «dopo5» e «dopo10»: con «All'ora», quelli dopo l'inizio (il service worker ne cambia la riga sotto il titolo);
   * - «fine»: l'avviso alla fine del tempo previsto.
   * L'id del promemoria di un'attività non contiene mai «--» (reminderId), quindi l'id di un avviso si legge sempre
   * all'indietro (taskOfReminder). Il primo avviso ha l'id del promemoria di sempre: il server lo riconosce.
   */
  const NOTICE_SEP = '--';
  const NOTICE_NAME = /^(?:[23]|dopo\d{1,3}|fine)$/;
  /** Con «All'ora» (anticipo 0) gli avvisi in più vengono dopo l'inizio, ogni 5 minuti. */
  const AFTER_STEP = 5;

  /**
   * L'impronta di un id: «x-» e 16 cifre esadecimali (le due FNV-1a a 32 bit di Aura.utils.fingerprint), sempre le stesse
   * per lo stesso id.
   */
  function hashId(id) {
    return HASH_PREFIX + utils.fingerprint(id);
  }

  /**
   * Id del promemoria di un'attività. Di solito è l'id dell'attività. Diventa la sua impronta (hashId) quando l'id (per
   * esempio di un backup scritto a mano):
   * - il server non lo accetterebbe, e rifiuterebbe tutto l'elenco;
   * - comincia con «focus-», che è della fine del focus (tag «aura-focus-» nel service worker);
   * - comincia con «x-», così un id passato com'è non è mai uguale all'impronta di un altro;
   * - contiene «--», che negli avvisi in più separa l'id del promemoria dal nome dell'avviso (noticeId).
   * Il tocco sulla notifica ritrova l'attività dall'id del promemoria con taskOfReminder.
   */
  function reminderId(taskId) {
    const id = String(taskId);
    if (SERVER_ID.test(id) && !id.startsWith(FOCUS_PREFIX) && !id.startsWith(HASH_PREFIX) && !id.includes(NOTICE_SEP)) return id;
    return hashId(id);
  }

  /**
   * Id di un avviso di un'attività (passo 4 di P-002): per il primo (`name` vuoto) l'id del promemoria; per gli altri
   * l'id del promemoria, «--» e il nome. Se così passerebbe i 64 caratteri, al posto dell'id del promemoria c'è la sua
   * impronta. Sempre accettato dal server.
   */
  function noticeId(taskId, name) {
    const base = reminderId(taskId);
    if (!name) return base;
    const id = base + NOTICE_SEP + name;
    return id.length <= 64 ? id : hashId(String(taskId)) + NOTICE_SEP + name;
  }

  /**
   * L'attività di una notifica toccata, dall'id del suo promemoria (il `?task=` della notifica); null se non c'è.
   * Prima per reminderId: un'attività di un backup può avere come id proprio l'impronta di un'altra, e il tocco deve aprire
   * quella della notifica (nota di Codex). Poi, per un avviso in più (noticeId), l'attività del suo promemoria. Poi per
   * id, solo se niente corrisponde: le notifiche arrivate prima della fase 2b avevano sempre l'id dell'attività.
   */
  function taskOfReminder(tasks, id) {
    if (!id) return null;
    const own = tasks.find(task => reminderId(task.id) === id);
    if (own) return own;
    const cut = id.indexOf(NOTICE_SEP);
    if (cut > 0 && NOTICE_NAME.test(id.slice(cut + NOTICE_SEP.length))) {
      const base = id.slice(0, cut);
      const owner = tasks.find(task => reminderId(task.id) === base || hashId(String(task.id)) === base);
      if (owner) return owner;
    }
    return tasks.find(task => task.id === id) || null;
  }

  /** Istante (ms) di un'attività con giorno e ora, in ora locale; null se manca uno dei due. */
  function taskMoment(task) {
    if (!utils.isISODate(task.date) || !utils.isTime(task.time)) return null;
    const moment = utils.parseISODate(task.date);
    const [hours, minutes] = task.time.split(':').map(Number);
    moment.setHours(hours, minutes, 0, 0);
    return moment.getTime();
  }

  const byFireAt = (a, b) => a.fireAt - b.fireAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

  /**
   * Quando avvisare per un'attività (passo 4 di P-002), in minuti dal suo inizio: negativi prima, 0 all'inizio.
   * - `alerts` avvisi (1, 2 o 3) dall'anticipo all'inizio, a distanze uguali arrotondate al minuto, l'ultimo all'inizio:
   *   con 10 minuti e 3 volte a −10, −5 e 0; con 2 volte a −10 e 0; con 1 solo, all'anticipo, come prima.
   * - Con l'anticipo 0 («All'ora») quelli in più vengono dopo l'inizio, ogni 5 minuti, dentro la durata prevista.
   * - Con `end`, anche alla fine della durata prevista; un avviso in più che cadrebbe lì lascia il posto a questo.
   * Due avvisi non cadono mai nello stesso minuto. Restituisce [{ name, minutes, end }] in ordine di tempo: `name` è il
   * nome dell'avviso nel suo id (noticeId), vuoto per il primo.
   */
  function alertPlan({ alerts = 1, lead = DEFAULT_LEAD, duration = T.DEFAULTS.duration, end = false } = {}) {
    const count = T.ALERTS.includes(alerts) ? alerts : 1;
    const before = LEADS.includes(lead) ? lead : DEFAULT_LEAD;
    const length = Number.isInteger(duration) && duration >= T.LIMITS.durationMin && duration <= T.LIMITS.durationMax
      ? duration : T.DEFAULTS.duration;
    const plan = [];
    for (let k = 0; k < count; k++) {
      if (before > 0) {
        const ahead = count === 1 ? before : Math.round(before * (count - 1 - k) / (count - 1));
        plan.push({ name: k === 0 ? '' : String(k + 1), minutes: ahead === 0 ? 0 : -ahead, end: false });
      } else {
        const minutes = k * AFTER_STEP;
        if (minutes < length || (minutes === length && !end)) plan.push({ name: k === 0 ? '' : 'dopo' + minutes, minutes, end: false });
      }
    }
    if (end) plan.push({ name: 'fine', minutes: length, end: true });
    return plan;
  }

  /** «10 minuti prima, 5 minuti prima e all'ora», «all'ora e 5 minuti dopo», «… e alla fine»: un piano di alertPlan a parole. */
  function planLabel(plan) {
    const parts = plan.map(item => {
      if (item.end) return 'alla fine';
      if (item.minutes === 0) return 'all\'ora';
      const amount = Math.abs(item.minutes);
      return (amount === 60 ? 'un\'ora' : amount + ' minuti') + (item.minutes < 0 ? ' prima' : ' dopo');
    });
    return parts.length > 1 ? parts.slice(0, -1).join(', ') + ' e ' + parts[parts.length - 1] : parts.join('');
  }

  /**
   * Un avviso del piano come elemento dell'elenco per il server.
   * - Prima dell'inizio `at` è l'inizio e `fireAt` l'avviso, come il promemoria di sempre.
   * - All'inizio e dopo, `at` e `fireAt` sono l'avviso: il server vuole `fireAt` ≤ `at`, e scarta un elemento 15 minuti
   *   dopo il suo `at`. `time` resta l'ora dell'attività: la riga sotto il titolo la dice.
   * - Alla fine: `at`, `fireAt` e `time` sono la fine, con l'ora presa dall'istante in ora locale; il titolo comincia con
   *   «Tempo finito: ».
   */
  function toNotice(task, start, item) {
    const moment = start + item.minutes * MINUTE_MS;
    const id = noticeId(task.id, item.name);
    if (item.end) {
      return { id, at: moment, fireAt: moment, title: (FOCUS_TITLE + task.title).slice(0, TITLE_MAX), time: utils.formatTime(new Date(moment)) };
    }
    return { id, at: Math.max(start, moment), fireAt: moment, title: task.title.slice(0, TITLE_MAX), time: task.time };
  }

  /**
   * Toglie dalla fine dell'elenco (gli avvisi più lontani) finché il corpo di PUT /api/reminders sta in MAX_BODY byte,
   * tranne `keep` (la fine del focus). Restituisce quanti ne ha tolti.
   */
  function fitBody(list, keep) {
    const encoder = new TextEncoder();
    const sizes = list.map(item => encoder.encode(JSON.stringify(item)).length);
    const total = () => '{"reminders":[]}'.length + sizes.reduce((sum, size) => sum + size, 0) + Math.max(0, sizes.length - 1);
    let removed = 0;
    for (let i = list.length - 1; i >= 0 && total() > MAX_BODY; i--) {
      if (list[i] === keep) continue;
      list.splice(i, 1);
      sizes.splice(i, 1);
      removed++;
    }
    return removed;
  }

  /**
   * Elenco per il server e quanti avvisi restano fuori per i limiti: { list, cut }.
   * - Attività non completate, con giorno e ora. Per ognuna gli avvisi di alertPlan, con l'anticipo `lead`, il numero di
   *   avvisi scelto nell'attività (`alerts`, Aura.tasks.alertsOf) e, con `end`, l'avviso alla fine. Solo quelli con `at`
   *   ancora da venire.
   * - Se più avvisi di un'attività sono già passati (aggiunta o spostata a ridosso dell'ora), resta solo l'ultimo, che il
   *   server manda al primo giro: niente raffica.
   * - Al massimo MAX_REMINDERS attività e MAX_NOTICES avvisi, i più vicini, non oltre MAX_AHEAD, e un corpo che il server
   *   accetta (fitBody). Gli altri non si perdono: si mandano quando l'elenco si rifà, più avanti; `cut` dice quanti sono,
   *   e l'app lo scrive.
   * - `focus`: il focus in corso, se c'è. La sua fine è un elemento in più (focusReminder), oltre i limiti: il server ne
   *   accetta 200. Durante il suo focus un'attività non ha l'avviso della fine prevista, che sarebbe un doppione.
   * `now` (Date o ms) è un parametro, così i test non dipendono dall'orologio.
   */
  function planReminders(tasks, { lead, now, focus = null, end = false }) {
    const nowMs = typeof now === 'number' ? now : now.getTime();
    const before = LEADS.includes(lead) ? lead : DEFAULT_LEAD;
    const focusEnd = focusReminder(focus, tasks, nowMs);
    const notices = [];
    tasks.forEach(task => {
      const start = task.done || !serverTitle(task.title) ? null : taskMoment(task);
      if (start === null) return;
      const withEnd = end === true && !(focusEnd && focus.taskId === task.id);
      const own = alertPlan({ alerts: T.alertsOf(task), lead: before, duration: task.duration, end: withEnd })
        .map(item => toNotice(task, start, item))
        .filter(notice => notice.at > nowMs);
      const past = own.filter(notice => notice.fireAt <= nowMs);
      own.forEach(notice => {
        if (notice.fireAt > nowMs || notice === past[past.length - 1]) notices.push({ notice, taskId: task.id });
      });
    });
    notices.sort((a, b) => byFireAt(a.notice, b.notice));
    const chosen = new Set();
    const list = [];
    let cut = 0;
    notices.forEach(({ notice, taskId }) => {
      if (notice.at > nowMs + MAX_AHEAD || list.length >= MAX_NOTICES || (!chosen.has(taskId) && chosen.size >= MAX_REMINDERS)) {
        cut++;
        return;
      }
      chosen.add(taskId);
      list.push(notice);
    });
    if (focusEnd) list.push(focusEnd);
    list.sort(byFireAt);
    cut += fitBody(list, focusEnd);
    return { list, cut };
  }

  /** L'elenco di planReminders, senza il conto degli avvisi rimasti fuori. */
  function buildReminders(tasks, options) {
    return planReminders(tasks, options).list;
  }

  /**
   * Fine del focus (tre modalità, fase 2b): un avviso all'ora in cui finisce il tempo, così arriva anche a telefono
   * bloccato o con Aura chiusa. `at` e `fireAt` sono la fine: il server lo manda al primo giro del Cron dopo la fine e lo
   * scarta 15 minuti dopo, come gli altri. Niente in pausa (il tempo è fermo e la fine non si sa), a tempo già finito, per
   * un'attività completata o che non c'è più, o con un id che il server non accetterebbe.
   * Il titolo è «Tempo finito: …»; la riga sotto la cambia il service worker (sw.js), che lo riconosce dal tag.
   */
  function focusReminder(session, tasks, now) {
    if (!session) return null;
    const nowMs = typeof now === 'number' ? now : now.getTime();
    const end = F.endsAt(session);
    if (end === null || end <= nowMs) return null;
    const task = tasks.find(item => item.id === session.taskId);
    const id = task ? FOCUS_PREFIX + task.id : '';
    if (!task || task.done || !SERVER_ID.test(id)) return null;
    return { id, at: end, fireAt: end, title: (FOCUS_TITLE + task.title).slice(0, TITLE_MAX), time: utils.formatTime(new Date(end)) };
  }

  /** Impronta breve di un elenco: se non cambia, non serve rimandarlo al server. */
  function listKey(list) {
    return list.length + ':' + utils.fnv1a(JSON.stringify(list), 0x811c9dc5).toString(16);
  }

  /** 0 → "all'ora esatta", 10 → "10 minuti prima", 60 → "un'ora prima". */
  function leadLabel(lead) {
    if (lead === 0) return 'all\'ora esatta';
    if (lead === 60) return 'un\'ora prima';
    return lead + ' minuti prima';
  }

  /** Le impostazioni dei promemoria a parole: «10 minuti prima», con l'avviso alla fine «10 minuti prima e alla fine». */
  function noticesLabel({ lead, end }) {
    return leadLabel(lead) + (end === true ? ' e alla fine' : '');
  }

  /* ---------- «Vuoi un avviso?» e numero sull'icona (passo 4 di P-002, seconda parte) ---------- */

  /**
   * «Vuoi un avviso?» dopo aver aggiunto un'attività: true se conviene chiederlo.
   * - L'attività ha giorno e ora, non è completata e la sua ora deve ancora venire.
   * - I promemoria sono spenti e si possono accendere su questo dispositivo (`canEnable`: server raggiungibile, notifiche
   *   supportate e non bloccate).
   * - Al massimo una volta al giorno (`reminders.asked`, il giorno dell'ultima domanda) e mai dopo un «Disattiva»
   *   (`reminders.stopped`).
   * `now` (Date o ms) è un parametro, così i test non dipendono dall'orologio.
   */
  function shouldOffer(task, { reminders, now, canEnable }) {
    if (!canEnable || !task || task.done || !reminders || reminders.enabled === true || reminders.stopped === true) return false;
    const nowMs = typeof now === 'number' ? now : now.getTime();
    if (reminders.asked === utils.todayISO(nowMs)) return false;
    const start = taskMoment(task);
    return start !== null && start > nowMs;
  }

  /** La domanda, con l'anticipo che varrebbe: «Vuoi un avviso 10 minuti prima?», «… all'ora esatta?», «… un'ora prima?». */
  function offerQuestion(lead) {
    return 'Vuoi un avviso ' + leadLabel(LEADS.includes(lead) ? lead : DEFAULT_LEAD) + '?';
  }

  /**
   * Il numero sull'icona per oggi e i giorni dopo: { 'AAAA-MM-GG': quante }, con le attività da fare di ogni giorno, da
   * `today` in poi, in ordine di giorno e solo i giorni con almeno un'attività. Decisione 5 di P-002: solo le attività
   * del giorno, non quelle in ritardo né quelle senza giorno. Il numero di oggi è `days[today] || 0`; gli altri servono
   * al service worker, che dopo mezzanotte, ad app chiusa, rimette il numero giusto quando arriva un avviso. Tutti i
   * giorni, senza un limite: il server può avere avvisi anche fra mesi, e Aura può restare chiusa fino ad allora.
   */
  function badgeDays(tasks, today) {
    const counts = new Map();
    tasks.forEach(task => {
      if (task.done || !utils.isISODate(task.date) || utils.daysBetween(today, task.date) < 0) return;
      counts.set(task.date, (counts.get(task.date) || 0) + 1);
    });
    const days = {};
    [...counts.keys()].sort().forEach(day => { days[day] = counts.get(day); });
    return days;
  }

  Aura.reminders = {
    LEADS, DEFAULT_LEAD, MAX_REMINDERS, MAX_NOTICES, MAX_BODY, MAX_AHEAD, FOCUS_PREFIX, taskMoment, reminderId, noticeId, taskOfReminder,
    alertPlan, planLabel, planReminders, buildReminders, focusReminder, listKey, leadLabel, noticesLabel,
    shouldOffer, offerQuestion, badgeDays
  };
})(window.Aura = window.Aura || {});
