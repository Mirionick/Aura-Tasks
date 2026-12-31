/*
 * Aura Tasks — promemoria: logica pura.
 * Trasforma le attività con giorno e ora nell'elenco che il server usa per le notifiche push.
 * Gli istanti si calcolano qui, con l'ora locale del telefono: il server lavora solo con timestamp,
 * quindi cambio dell'ora e fuso orario sono già giusti.
 * Niente DOM, niente localStorage, niente rete.
 */
(function (Aura) {
  'use strict';

  const { utils, repeat: RP, focus: F, tasks: T, deadline: DL } = Aura;

  const MINUTE_MS = 60 * 1000;
  /**
   * Anticipi possibili per tutte le attività, in minuti (nel foglio «Promemoria e Siri»). 0 = all'ora esatta. Una sola
   * attività può averne un altro, fino a un giorno (Aura.tasks.leadOf).
   */
  const LEADS = [0, 5, 10, 15, 30, 60];
  const DEFAULT_LEAD = 10;
  /**
   * Oltre un'ora prima (P-011, passo 11.3) gli avvisi in più non si dividono a distanze uguali (alertPlan), e il nome
   * dell'avviso porta il giorno dell'attività (toNotice): lì il server scrive solo «Alle 10:00».
   */
  const NEAR_LEAD = 60;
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
  /** In pausa, con una durata scelta (P-013, passo 13.4), lo stesso elemento dice quando finisce la pausa. Lo legge anche sw.js. */
  const BREAK_TITLE = 'Pausa finita: ';
  /** Il buongiorno di Aura (P-011, passo 11.4): l'id dell'elemento è «giorno-20261226» (Aura.morning.notices). */
  const MORNING_PREFIX = 'giorno-';
  /** Gli id che il server accetta (ITEM_ID in server/src/index.js): con uno solo diverso rifiuta tutto l'elenco. */
  const SERVER_ID = /^[A-Za-z0-9_-]{1,64}$/;
  /** Promemoria di un'attività con un id che non si può mandare così com'è: «x-» e l'impronta dell'id (reminderId). */
  const HASH_PREFIX = 'x-';
  /**
   * Gli avvisi in più di un'attività (passo 4 di P-002) hanno l'id del promemoria, «--» e il loro nome (noticeId):
   * - «2» e «3»: il secondo e il terzo avviso, prima dell'inizio o all'inizio;
   * - «dopo5» e «dopo10»: con «All'ora», quelli dopo l'inizio (il service worker ne cambia la riga sotto il titolo);
   * - «fine»: l'avviso alla fine del tempo previsto;
   * - «g20261230», «2g20261230»: un avviso più di un'ora prima, con il giorno dell'attività (P-011, passo 11.3): il service
   *   worker ne fa «Domani alle 10:00»;
   * - «scade20270115», «2scade20270115», «scade202701151200»: quelli della scadenza, con l'ultimo giorno e l'ora se ce n'è una
   *   (P-021, passo 21.1; Aura.dueNotice): il service worker ne fa «Scade domani».
   * L'id del promemoria di un'attività non contiene mai «--» (reminderId), quindi l'id di un avviso si legge sempre
   * all'indietro (taskOfReminder). Il primo avviso, fino a un'ora prima, ha l'id del promemoria di sempre: il server lo
   * riconosce.
   */
  const NOTICE_SEP = '--';
  const NOTICE_NAME = /^(?:[23]|[23]?g\d{8}|dopo\d{1,3}|fine|2?scade\d{8}(?:\d{4})?)$/; // come in sw.js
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
   * - comincia con «focus-», che è della fine del focus, o con «giorno-», che è del buongiorno (nel service worker, i tag
   *   «aura-focus-» e «aura-giorno-»);
   * - comincia con «x-», così un id passato com'è non è mai uguale all'impronta di un altro;
   * - contiene «--», che negli avvisi in più separa l'id del promemoria dal nome dell'avviso (noticeId).
   * Il tocco sulla notifica ritrova l'attività dall'id del promemoria con taskOfReminder.
   */
  function reminderId(taskId) {
    const id = String(taskId);
    const taken = [FOCUS_PREFIX, MORNING_PREFIX, HASH_PREFIX].some(prefix => id.startsWith(prefix));
    return SERVER_ID.test(id) && !taken && !id.includes(NOTICE_SEP) ? id : hashId(id);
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

  /** Un anticipo che si può usare: minuti interi, da 0 a un giorno. */
  const isLead = lead => Number.isInteger(lead) && lead >= 0 && lead <= T.LEAD_MAX;

  /** true se per questa attività non si vogliono avvisi («Nessuno», P-015, passo 15.4). */
  const isSilent = task => T.leadOf(task) === T.NO_ALERT;

  const byFireAt = (a, b) => a.fireAt - b.fireAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

  /**
   * Quando avvisare per un'attività (passo 4 di P-002), in minuti dal suo inizio: negativi prima, 0 all'inizio.
   * - `alerts` avvisi (1, 2 o 3) dall'anticipo all'inizio, a distanze uguali arrotondate al minuto, l'ultimo all'inizio:
   *   con 10 minuti e 3 volte a −10, −5 e 0; con 2 volte a −10 e 0; con 1 solo, all'anticipo, come prima.
   * - Con un anticipo di più di un'ora (P-011, passo 11.3) quello in mezzo cadrebbe di notte: il secondo è un'ora prima, il
   *   terzo all'inizio. `ahead` sono i minuti che mancavano all'inizio quando l'attività è nata: se l'anticipo era già
   *   passato, i primi avvisi ancora possibili («domani alle 10», aggiunta alle 15 con «1 giorno prima»: un'ora prima).
   * - Con l'anticipo 0 («All'ora») quelli in più vengono dopo l'inizio, ogni 5 minuti, dentro la durata prevista.
   * - Con `end`, anche alla fine della durata prevista; un avviso in più che cadrebbe lì lascia il posto a questo.
   * - Con l'anticipo T.NO_ALERT («Nessuno», P-015, passo 15.4) non ce ne sono, nemmeno alla fine.
   * Due avvisi non cadono mai nello stesso minuto. Restituisce [{ name, minutes, end }] in ordine di tempo: `name` è il
   * nome dell'avviso nel suo id (noticeId), vuoto per il primo.
   */
  function alertPlan({ alerts = 1, lead = DEFAULT_LEAD, duration = T.DEFAULTS.duration, end = false, ahead = Infinity } = {}) {
    if (lead === T.NO_ALERT) return [];
    const count = T.ALERTS.includes(alerts) ? alerts : 1;
    const before = isLead(lead) ? lead : DEFAULT_LEAD;
    const length = Number.isInteger(duration) && duration >= T.LIMITS.durationMin && duration <= T.LIMITS.durationMax
      ? duration : T.DEFAULTS.duration;
    const plan = [];
    if (before > NEAR_LEAD) {
      [before, NEAR_LEAD, 0].filter(minutes => minutes === 0 || minutes <= ahead).slice(0, count).forEach((minutes, k) => {
        plan.push({ name: k === 0 ? '' : String(k + 1), minutes: minutes === 0 ? 0 : -minutes, end: false });
      });
    } else {
      for (let k = 0; k < count; k++) {
        if (before > 0) {
          const minutes = count === 1 ? before : Math.round(before * (count - 1 - k) / (count - 1));
          plan.push({ name: k === 0 ? '' : String(k + 1), minutes: minutes === 0 ? 0 : -minutes, end: false });
        } else {
          const minutes = k * AFTER_STEP;
          if (minutes < length || (minutes === length && !end)) plan.push({ name: k === 0 ? '' : 'dopo' + minutes, minutes, end: false });
        }
      }
    }
    if (end) plan.push({ name: 'fine', minutes: length, end: true });
    return plan;
  }

  /**
   * Il piano degli avvisi di un'attività con giorno e ora: il suo anticipo se l'ha scelto (Aura.tasks.leadOf), altrimenti
   * `lead`, quello di tutte; i suoi avvisi (`alerts`), la sua durata e quanto mancava quando è nata (`createdAt`).
   */
  function planOf(task, { lead, end = false }) {
    const own = T.leadOf(task);
    const start = taskMoment(task);
    return alertPlan({
      alerts: T.alertsOf(task),
      lead: own === null ? lead : own,
      duration: task.duration,
      end,
      ahead: start !== null && Number.isFinite(task.createdAt) ? (start - task.createdAt) / MINUTE_MS : Infinity
    });
  }

  /**
   * L'istante di un avviso, `minutes` dopo l'inizio (negativi: prima). «Un giorno prima» è alla stessa ora del giorno
   * prima, anche quando in mezzo cambia l'ora legale; mai però più di 24 ore prima, che il server rifiuterebbe insieme a
   * tutto l'elenco: la notte in cui l'orologio torna indietro l'avviso arriva un'ora più tardi.
   */
  function noticeMoment(start, minutes) {
    const moment = start + minutes * MINUTE_MS;
    if (minutes !== -T.LEAD_MAX) return moment;
    const dayBefore = new Date(start);
    dayBefore.setDate(dayBefore.getDate() - 1);
    return Math.max(moment, dayBefore.getTime());
  }

  /** Un tempo a parole: «10 minuti», «un'ora», «un'ora e mezza», «2 ore», «3 ore e 20 minuti», «un giorno». */
  function amountLabel(minutes) {
    if (minutes === T.LEAD_MAX) return 'un giorno';
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    const restText = rest === 1 ? 'un minuto' : rest + ' minuti';
    if (!hours) return restText;
    return (hours === 1 ? 'un\'ora' : hours + ' ore') + (rest === 30 ? ' e mezza' : rest ? ' e ' + restText : '');
  }

  /** Un avviso del piano a parole: «10 minuti prima», «all'ora», «5 minuti dopo», «alla fine». */
  function noticeLabel(item) {
    if (item.end) return 'alla fine';
    if (item.minutes === 0) return 'all\'ora';
    return amountLabel(Math.abs(item.minutes)) + (item.minutes < 0 ? ' prima' : ' dopo');
  }

  /** «a», «a e b», «a, b e c». */
  const joined = parts => (parts.length > 1 ? parts.slice(0, -1).join(', ') + ' e ' + parts[parts.length - 1] : parts.join(''));

  /** «10 minuti prima, 5 minuti prima e all'ora», «all'ora e 5 minuti dopo», «… e alla fine»: un piano di alertPlan a parole. */
  function planLabel(plan) {
    return joined(plan.map(noticeLabel));
  }

  /**
   * L'avviso chiesto da una frase o scelto per un'attività, a parole: «avviso un'ora prima», «avvisi un giorno prima e un'ora
   * prima», «2 avvisi», «senza avviso». `lead` null è «Come sempre», `alerts` null una volta.
   */
  function alertText({ lead, alerts }) {
    if (lead === T.NO_ALERT) return 'senza avviso';
    if (lead === null) return alerts > 1 ? alerts + ' avvisi' : '1 avviso';
    const plan = alertPlan({ lead, alerts });
    return (plan.length > 1 ? 'avvisi ' : 'avviso ') + planLabel(plan);
  }

  /**
   * Gli avvisi che arriveranno a un'attività com'è scritta nel foglio, per alertsHint() e alertsLabel(): { items (gli avvisi
   * di alertPlan(), nell'ordine), far, missed, atOnce }. `far`: l'attività ha un anticipo tutto suo di più di un'ora (P-011,
   * passo 11.3), e deve ancora cominciare. Allora il suo momento può essere già passato: `missed`. Quello che è passato non
   * arriva, e al suo posto ne parte uno subito (`atOnce`); ma non se era già arrivato: `saved` è l'attività salvata che si
   * sta modificando, con lo stesso giorno, ora e anticipo.
   */
  function arriving(task, { lead, end = false, now, saved = null }) {
    const nowMs = typeof now === 'number' ? now : now.getTime();
    const start = taskMoment(task);
    const own = T.leadOf(task);
    if (start === null || start <= nowMs || own === null || own <= NEAR_LEAD) {
      return { items: planOf({ ...task, createdAt: null }, { lead, end }), far: false, missed: false, atOnce: false };
    }
    const plan = planOf(task, { lead, end });
    const isPast = item => !item.end && noticeMoment(start, item.minutes) <= nowMs;
    const past = plan.some(isPast);
    const arrived = Boolean(saved) && saved.date === task.date && saved.time === task.time && T.leadOf(saved) === own;
    // «subito»: di quelli già passati parte solo l'ultimo, al primo giro del server
    return { items: plan.filter(item => !isPast(item)), far: true, missed: past || plan[0].minutes !== -own, atOnce: past && !arrived };
  }

  /**
   * La riga del foglio che dice quando avviserà un'attività con giorno e ora: «Ti avviso 10 minuti prima.» Se ha scelto più
   * di un'ora prima (P-011, passo 11.3) dice anche il momento: «Ti avviso un giorno prima (domani alle 10:00).», e se quel
   * momento è già passato che cosa fa planReminders: «Un giorno prima è già passato: ti avviso un'ora prima.», oppure
   * «… ti avviso subito.» Con «Nessuno», che non avvisa. Le opzioni sono quelle di arriving().
   */
  function alertsHint(task, options) {
    if (isSilent(task)) return 'Per questa attività non ti avviso.';
    const { items, far, missed, atOnce } = arriving(task, options);
    const start = taskMoment(task);
    const today = utils.todayISO(options.now);
    const parts = items.map(item => {
      if (!far || item.end || item.minutes >= -NEAR_LEAD) return noticeLabel(item);
      const moment = new Date(noticeMoment(start, item.minutes));
      return noticeLabel(item) + ' (' + RP.dayLabel(utils.toISODate(moment), today) + ' alle ' + utils.formatTime(moment) + ')';
    });
    if (atOnce) parts.unshift('subito');
    if (!missed) return 'Ti avviso ' + joined(parts) + '.';
    return utils.capitalize(amountLabel(T.leadOf(task))) + ' prima è già passato' + (parts.length ? ': ti avviso ' + joined(parts) : '') + '.';
  }

  /**
   * Gli stessi avvisi in poche parole, per la riga «Avviso» del foglio (P-012, passo 12.3): «10 minuti prima e all'ora»,
   * «Subito e un'ora prima», «Già passato». Con i promemoria spenti (`enabled` false) non arriva niente: dice quello che si
   * è scelto per questa attività, se c'è, e che sono spenti («Un'ora prima · promemoria spenti»). «Nessuno» lo è comunque.
   */
  function alertsLabel(task, { enabled, ...options }) {
    if (isSilent(task)) return 'Nessuno';
    if (!enabled) {
      if (!hasOwnAlerts(task)) return 'Promemoria spenti';
      return utils.capitalize(planLabel(planOf({ ...task, createdAt: null }, { lead: options.lead }))) + ' · promemoria spenti';
    }
    const { items, atOnce } = arriving(task, options);
    const parts = items.map(noticeLabel);
    if (atOnce) parts.unshift('subito');
    return parts.length ? utils.capitalize(joined(parts)) : 'Già passato';
  }

  /** true se gli avvisi di un'attività li si è scelti per lei: un anticipo suo, «Nessuno», o più di un avviso. */
  function hasOwnAlerts(task) {
    return T.leadOf(task) !== null || T.alertsOf(task) > 1;
  }

  /**
   * Un avviso del piano come elemento dell'elenco per il server.
   * - Prima dell'inizio `at` è l'inizio e `fireAt` l'avviso, come il promemoria di sempre.
   * - All'inizio e dopo, `at` e `fireAt` sono l'avviso: il server vuole `fireAt` ≤ `at`, e scarta un elemento 15 minuti
   *   dopo il suo `at`. `time` resta l'ora dell'attività: la riga sotto il titolo la dice.
   * - Alla fine: `at`, `fireAt` e `time` sono la fine, con l'ora presa dall'istante in ora locale; il titolo comincia con
   *   «Tempo finito: ».
   * - Più di un'ora prima il nome dell'avviso porta il giorno dell'attività: «g20261230» (NOTICE_SEP).
   */
  function toNotice(task, start, item) {
    const moment = noticeMoment(start, item.minutes);
    const far = start - moment > NEAR_LEAD * MINUTE_MS;
    const id = noticeId(task.id, far ? item.name + 'g' + task.date.replace(/-/g, '') : item.name);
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
   * - Attività non completate, con giorno e ora. Per ognuna gli avvisi di planOf, con l'anticipo suo o `lead`, il numero di
   *   avvisi scelto nell'attività e, con `end`, l'avviso alla fine. Solo quelli con `at` ancora da venire.
   * - Se più avvisi di un'attività sono già passati (aggiunta o spostata a ridosso dell'ora), resta solo l'ultimo, che il
   *   server manda al primo giro: niente raffica.
   * - Al massimo MAX_REMINDERS attività e MAX_NOTICES avvisi, i più vicini, non oltre MAX_AHEAD, e un corpo che il server
   *   accetta (fitBody). Gli altri non si perdono: si mandano quando l'elenco si rifà, più avanti; `cut` dice quanti sono,
   *   e l'app lo scrive.
   * - `focus`: il focus in corso, se c'è. La sua fine è un elemento in più (focusReminder), oltre i limiti: il server ne
   *   accetta 200. Mentre il suo focus conta, un'attività non ha l'avviso della fine prevista, che sarebbe un doppione.
   * - `mornings`: i buongiorno che devono arrivare (Aura.morning.notices), al massimo quindici. Il loro posto lo lasciano gli
   *   avvisi più lontani.
   * - `dues`: gli avvisi delle scadenze (Aura.dueNotice.notices), che contano come quelli delle attività.
   * `now` (Date o ms) è un parametro, così i test non dipendono dall'orologio.
   */
  function planReminders(tasks, { lead, now, focus = null, end = false, mornings = [], dues = [] }) {
    const nowMs = typeof now === 'number' ? now : now.getTime();
    const before = LEADS.includes(lead) ? lead : DEFAULT_LEAD;
    const focusEnd = focusReminder(focus, tasks, nowMs);
    const notices = dues.slice();
    tasks.forEach(task => {
      const start = task.done || !serverTitle(task.title) ? null : taskMoment(task);
      if (start === null) return;
      const withEnd = end === true && !(focusEnd && !F.isPaused(focus) && focus.taskId === task.id);
      const own = planOf(task, { lead: before, end: withEnd })
        .map(item => toNotice(task, start, item))
        .filter(notice => notice.at > nowMs);
      const past = own.filter(notice => notice.fireAt <= nowMs);
      own.forEach(notice => {
        if (notice.fireAt > nowMs || notice === past[past.length - 1]) notices.push({ notice, taskId: task.id });
      });
    });
    notices.sort((a, b) => byFireAt(a.notice, b.notice));
    const room = MAX_NOTICES - mornings.length;
    const chosen = new Set();
    const list = [];
    let cut = 0;
    notices.forEach(({ notice, taskId }) => {
      if (notice.at > nowMs + MAX_AHEAD || list.length >= room || (!chosen.has(taskId) && chosen.size >= MAX_REMINDERS)) {
        cut++;
        return;
      }
      chosen.add(taskId);
      list.push(notice);
    });
    list.push(...mornings);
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
   * scarta 15 minuti dopo, come gli altri. In pausa l'avviso è per la fine della pausa, se si è scelto quanto dura (P-013,
   * passo 13.4); altrimenti niente, perché il tempo è fermo e la fine non si sa. Niente anche a tempo già finito, per
   * un'attività completata o che non c'è più, o con un id che il server non accetterebbe.
   * Il titolo è «Tempo finito: …» o «Pausa finita: …»; la riga sotto la cambia il service worker (sw.js), che riconosce
   * l'avviso dal tag e la pausa dal titolo.
   */
  function focusReminder(session, tasks, now) {
    if (!session) return null;
    const nowMs = typeof now === 'number' ? now : now.getTime();
    const resting = F.isPaused(session);
    const end = resting ? F.breakEndsAt(session) : F.endsAt(session);
    if (end === null || end <= nowMs) return null;
    const task = tasks.find(item => item.id === session.taskId);
    const id = task ? FOCUS_PREFIX + task.id : '';
    if (!task || task.done || !SERVER_ID.test(id)) return null;
    const title = ((resting ? BREAK_TITLE : FOCUS_TITLE) + task.title).slice(0, TITLE_MAX);
    return { id, at: end, fireAt: end, title, time: utils.formatTime(new Date(end)) };
  }

  /** Impronta breve di un elenco: se non cambia, non serve rimandarlo al server. */
  function listKey(list) {
    return list.length + ':' + utils.fnv1a(JSON.stringify(list), 0x811c9dc5).toString(16);
  }

  /** 0 → "all'ora esatta", 10 → "10 minuti prima", 60 → "un'ora prima", 1440 → "un giorno prima". */
  function leadLabel(lead) {
    return lead === 0 ? 'all\'ora esatta' : amountLabel(lead) + ' prima';
  }

  /**
   * Le impostazioni dei promemoria a parole: «10 minuti prima», con l'avviso alla fine «10 minuti prima e alla fine», con il
   * buongiorno «10 minuti prima · buongiorno alle 08:00».
   */
  function noticesLabel({ lead, end, morning }) {
    return leadLabel(lead) + (end === true ? ' e alla fine' : '') + (utils.isTime(morning) ? ' · buongiorno alle ' + morning : '');
  }

  /* ---------- «Vuoi un avviso?» e numero sull'icona (passo 4 di P-002, seconda parte) ---------- */

  /** Con i promemoria spenti, dove si sceglie o si chiede un avviso: nel foglio dell'attività e nella risposta di Aura. */
  const OFF_HINT = 'I promemoria sono spenti: li accendi dalla campanella in alto.';

  /** «Vuoi un avviso?» si chiede al massimo una volta al giorno (`asked`, il giorno dell'ultima) e mai dopo un «Disattiva» (`stopped`). */
  const mayAsk = (reminders, now) => reminders.stopped !== true && reminders.asked !== utils.todayISO(now);

  /**
   * «Vuoi un avviso?» dopo aver aggiunto un'attività: true se conviene chiederlo.
   * - L'attività ha giorno e ora, non è completata e la sua ora deve ancora venire.
   * - I promemoria sono spenti e si possono accendere su questo dispositivo (`canEnable`: server raggiungibile, notifiche
   *   supportate e non bloccate).
   * - Quando lo dice mayAsk(). Se però quell'attività ha un anticipo suo (P-011, passo 11.3) l'avviso l'ha appena chiesto: la
   *   domanda arriva sempre, altrimenti l'avviso non suonerebbe e Aura non lo direbbe.
   * - Mai per un'attività senza avviso.
   * `now` (Date o ms) è un parametro, così i test non dipendono dall'orologio.
   */
  function shouldOffer(task, { reminders, now, canEnable }) {
    if (!canEnable || !task || task.done || isSilent(task) || !reminders || reminders.enabled === true) return false;
    const nowMs = typeof now === 'number' ? now : now.getTime();
    const start = taskMoment(task);
    if (start === null || start <= nowMs) return false;
    return T.leadOf(task) !== null || mayAsk(reminders, nowMs);
  }

  /**
   * La domanda, con l'anticipo del primo avviso: quello dell'attività, o `lead`. «Vuoi un avviso 10 minuti prima?»,
   * «… all'ora esatta?», «… un'ora prima?».
   */
  function offerQuestion(task, lead) {
    return 'Vuoi un avviso ' + leadLabel(-planOf(task, { lead })[0].minutes) + '?';
  }

  /**
   * Il numero sull'icona per oggi e i giorni dopo: { 'AAAA-MM-GG': quante }, con le attività da fare di ogni giorno, da
   * `today` in poi, in ordine di giorno e solo i giorni con almeno un'attività. Decisione 5 di P-002: solo le attività
   * del giorno, non quelle in ritardo né quelle senza giorno; una senza giorno conta nel suo ultimo, se ha una scadenza
   * (Aura.deadline.lastDay). Il numero di oggi è `days[today] || 0`; gli altri servono
   * al service worker, che dopo mezzanotte, ad app chiusa, rimette il numero giusto quando arriva un avviso. Tutti i
   * giorni, senza un limite: il server può avere avvisi anche fra mesi, e Aura può restare chiusa fino ad allora.
   */
  function badgeDays(tasks, today) {
    const counts = new Map();
    tasks.forEach(task => {
      const day = task.done ? null : DL.lastDay(task);
      if (!utils.isISODate(day) || utils.daysBetween(today, day) < 0) return;
      counts.set(day, (counts.get(day) || 0) + 1);
    });
    const days = {};
    [...counts.keys()].sort().forEach(day => { days[day] = counts.get(day); });
    return days;
  }

  Aura.reminders = {
    LEADS, DEFAULT_LEAD, MAX_REMINDERS, MAX_NOTICES, MAX_BODY, MAX_AHEAD, TITLE_MAX, FOCUS_PREFIX, BREAK_TITLE, MORNING_PREFIX,
    serverTitle, taskMoment, reminderId, noticeId, taskOfReminder,
    alertPlan, joined, planLabel, alertText, alertsHint, alertsLabel, hasOwnAlerts, planReminders, buildReminders, focusReminder, listKey, leadLabel, noticesLabel,
    OFF_HINT, isSilent, mayAsk, shouldOffer, offerQuestion, badgeDays
  };
})(window.Aura = window.Aura || {});
