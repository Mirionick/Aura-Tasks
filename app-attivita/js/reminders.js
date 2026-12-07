/*
 * Aura Tasks — promemoria: logica pura.
 * Trasforma le attività con giorno e ora nell'elenco che il server usa per le notifiche push.
 * Gli istanti si calcolano qui, con l'ora locale del telefono: il server lavora solo con timestamp,
 * quindi cambio dell'ora e fuso orario sono già giusti.
 * Niente DOM, niente localStorage, niente rete.
 */
(function (Aura) {
  'use strict';

  const { utils, focus: F } = Aura;

  const MINUTE_MS = 60 * 1000;
  /** Anticipi possibili, in minuti. 0 = all'ora esatta dell'attività. */
  const LEADS = [0, 5, 10, 15, 30, 60];
  const DEFAULT_LEAD = 10;
  const MAX_REMINDERS = 100;
  const TITLE_MAX = 120;
  /** Fine del focus (tre modalità, fase 2b): l'id dell'elemento è «focus-<id dell'attività>», il titolo comincia così. */
  const FOCUS_PREFIX = 'focus-';
  const FOCUS_TITLE = 'Tempo finito: ';
  /** Gli id che il server accetta (ITEM_ID in server/src/index.js): con uno solo diverso rifiuta tutto l'elenco. */
  const SERVER_ID = /^[A-Za-z0-9_-]{1,64}$/;
  /** Promemoria di un'attività con un id che non si può mandare così com'è: «x-» e l'impronta dell'id (reminderId). */
  const HASH_PREFIX = 'x-';

  /** FNV-1a a 32 bit di un testo, con il seme dato. */
  function fnv1a(text, seed) {
    let hash = seed;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash;
  }

  /**
   * Id del promemoria di un'attività. Di solito è l'id dell'attività. Diventa «x-» e 16 cifre esadecimali, sempre le stesse
   * per lo stesso id, quando l'id (per esempio di un backup scritto a mano):
   * - il server non lo accetterebbe, e rifiuterebbe tutto l'elenco;
   * - comincia con «focus-», che è della fine del focus (tag «aura-focus-» nel service worker);
   * - comincia con «x-», così un id passato com'è non è mai uguale all'impronta di un altro.
   * Il tocco sulla notifica ritrova l'attività dall'id del promemoria con taskOfReminder.
   */
  function reminderId(taskId) {
    const id = String(taskId);
    if (SERVER_ID.test(id) && !id.startsWith(FOCUS_PREFIX) && !id.startsWith(HASH_PREFIX)) return id;
    const hex = seed => fnv1a(id, seed).toString(16).padStart(8, '0');
    return HASH_PREFIX + hex(0x811c9dc5) + hex(0x050c5d1f);
  }

  /**
   * L'attività di una notifica toccata, dall'id del suo promemoria (il `?task=` della notifica); null se non c'è.
   * Prima per reminderId: un'attività di un backup può avere come id proprio l'impronta di un'altra, e il tocco deve aprire
   * quella della notifica (nota di Codex). Poi per id, solo se nessuna impronta corrisponde: le notifiche arrivate prima
   * della fase 2b avevano sempre l'id dell'attività.
   */
  function taskOfReminder(tasks, id) {
    if (!id) return null;
    return tasks.find(task => reminderId(task.id) === id) || tasks.find(task => task.id === id) || null;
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
   * Elenco per il server: attività non completate, con giorno e ora, ancora da venire.
   * - `id`: reminderId dell'attività, che il server accetta sempre e che non comincia mai con «focus-».
   * - `at`: ora dell'attività; `fireAt`: quando avvisare, cioè `at` meno l'anticipo (in ms).
   * - Se l'avviso cade nel passato (attività aggiunta a ridosso dell'ora), il server avvisa al giro successivo.
   * - Ordinato per avviso, al massimo MAX_REMINDERS.
   * - `focus`: il focus in corso, se c'è. La sua fine è un elemento in più (focusReminder), anche oltre i MAX_REMINDERS:
   *   il server ne accetta 200.
   * `now` (Date o ms) è un parametro, così i test non dipendono dall'orologio.
   */
  function buildReminders(tasks, { lead, now, focus = null }) {
    const nowMs = typeof now === 'number' ? now : now.getTime();
    const leadMs = (LEADS.includes(lead) ? lead : DEFAULT_LEAD) * MINUTE_MS;
    const list = tasks
      .filter(task => !task.done)
      .map(task => ({ task, at: taskMoment(task) }))
      .filter(item => item.at !== null && item.at > nowMs)
      .map(({ task, at }) => ({ id: reminderId(task.id), at, fireAt: at - leadMs, title: task.title.slice(0, TITLE_MAX), time: task.time }))
      .sort(byFireAt)
      .slice(0, MAX_REMINDERS);
    const end = focusReminder(focus, tasks, nowMs);
    return end ? list.concat(end).sort(byFireAt) : list;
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
    return list.length + ':' + fnv1a(JSON.stringify(list), 0x811c9dc5).toString(16);
  }

  /** 0 → "all'ora esatta", 10 → "10 minuti prima", 60 → "un'ora prima". */
  function leadLabel(lead) {
    if (lead === 0) return 'all\'ora esatta';
    if (lead === 60) return 'un\'ora prima';
    return lead + ' minuti prima';
  }

  Aura.reminders = {
    LEADS, DEFAULT_LEAD, MAX_REMINDERS, FOCUS_PREFIX, taskMoment, reminderId, taskOfReminder, buildReminders, focusReminder, listKey, leadLabel
  };
})(window.Aura = window.Aura || {});
