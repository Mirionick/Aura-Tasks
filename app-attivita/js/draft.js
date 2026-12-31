/*
 * Aura Tasks — quello che si stava scrivendo (P-015, passo 15.1; specifica in docs/bozze.md): che cosa si tiene di «Nuova
 * attività», «Modifica attività» e «Più attività» quando si chiudono senza salvare, o quando il telefono chiude Aura a metà;
 * per quanto, e che cosa ne torna. Sta in `aura-tasks:draft`, solo su questo dispositivo: mai nel backup, mai nell'account.
 * Il foglio lo leggono e lo riscrivono app.js e js/ui-draft.js. Qui niente DOM.
 */
(function (Aura) {
  'use strict';

  const { utils, repeat: RP, steps: ST, note: NT, lists: LS, tasks: T, recall: RC } = Aura;

  const KEY = 'aura-tasks:draft';
  const HOUR = 60 * 60 * 1000;
  /** `keep`: per quanto si può riprendere; `reopen`: entro quanto il foglio si riapre da solo; `drafts`: quante se ne tengono. */
  const LIMITS = { keep: 24 * HOUR, reopen: HOUR, drafts: 5, phrase: 300, many: 20000, name: 60 };

  const TEXTS = {
    left: { task: 'Attività non aggiunta', edit: 'Modifiche non salvate', many: 'Elenco non aggiunto' },
    resume: 'Riprendi',
    back: { task: 'Quello che stavi scrivendo', edit: 'Le modifiche che stavi facendo' },
    dropped: { task: 'Bozza tolta', edit: 'Modifiche tolte' }
  };

  const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  const textOf = (value, max) => (typeof value === 'string' ? NT.cut(value, max) : '');

  /* ---------- Una bozza ---------- */

  // I campi come li scrive il foglio (readFields() in app.js): un valore che non può esserci non torna (undefined)
  const FIELDS = {
    title: value => textOf(value, T.LIMITS.titleMax),
    duration: value => (typeof value === 'string' ? textOf(value, 8) : undefined), // anche sbagliata: l'errore si vede salvando
    energy: value => (T.ENERGY_KEYS.includes(value) ? value : undefined),
    date: value => (!value ? '' : utils.isISODate(value) ? value : undefined),
    time: value => (!value ? '' : utils.isTime(value) ? value : undefined),
    repeat: value => (value === null ? null : RP.clean(value) || undefined),
    deadline: value => (!value ? '' : utils.isISODate(value) ? value : undefined),
    alerts: value => (T.ALERTS.includes(value) ? value : undefined),
    lead: value => (value === null || (Number.isInteger(value) && value >= T.NO_ALERT) ? value : undefined)
  };
  const NAMES = Object.keys(FIELDS);
  const BLANK = { title: '', duration: String(T.DEFAULTS.duration), energy: T.DEFAULTS.energy, date: '', time: '', repeat: null, deadline: '', alerts: 1, lead: null };

  function cleanFields(raw) {
    const fields = {};
    NAMES.forEach(name => {
      const value = isObject(raw) && raw[name] !== undefined ? FIELDS[name](raw[name]) : undefined;
      if (value !== undefined) fields[name] = value;
    });
    return fields;
  }

  const cleanNote = raw => ({ text: isObject(raw) ? textOf(raw.text, NT.LIMITS.max) : '', left: isObject(raw) ? textOf(raw.left, 200) : '' });

  /** La riga «Lista» com'era (js/ui-lists.js): la lista scelta, se l'ha cambiata chi scrive e quella pronta che ancora non c'è. */
  function cleanList(raw) {
    const { chosen = null, touched = false, fresh = null } = isObject(raw) ? raw : {};
    return { chosen: LS.cleanField(chosen) || null, touched: touched === true, fresh: LS.sanitizeList(fresh) };
  }

  /** La stessa riga con le liste di adesso: una lista eliminata intanto non torna, e l'attività resta senza. */
  function listNow(list, lists) {
    const { chosen, fresh } = list;
    return !chosen || LS.find(lists, chosen) || (fresh && fresh.id === chosen) ? list : { chosen: null, touched: false, fresh: null };
  }

  /** Durata, energia e lista scelte a mano (`own`) o dette dalla frase (`said`): valgono più dell'ultima volta (js/ui-recall.js). */
  function cleanPicked(raw) {
    const flags = part => {
      const { duration, energy, list } = isObject(raw) && isObject(raw[part]) ? raw[part] : {};
      return { duration: duration === true, energy: energy === true, list: list === true };
    };
    return { own: flags('own'), said: flags('said') };
  }

  /** La frase, null nel foglio che non ce l'ha («Fai di nuovo»). Con `live` i campi sono quelli di prima della frase, che si rilegge. */
  function cleanPhrase(raw) {
    if (!isObject(raw)) return null;
    return {
      text: textOf(raw.text, LIMITS.phrase),
      at: Number.isFinite(raw.at) ? raw.at : null, // quando è stata detta, per una di Siri o di Claude
      live: raw.live === true,
      title: textOf(raw.title, LIMITS.phrase),
      note: textOf(raw.note, NT.LIMITS.max)
    };
  }

  /** La riga in cima al foglio («Da Siri»), con la sua icona; non quella che dice che il foglio si è riaperto da solo. */
  function cleanSource(raw) {
    const text = isObject(raw) ? textOf(raw.text, 200) : '';
    if (!text || Object.values(TEXTS.back).includes(text) || !/^#i-[a-z-]+$/.test(raw.icon)) return null;
    return { text, icon: raw.icon };
  }

  /** Da dove veniva, ripresa dopo: «Da Siri», senza «1 di 3», che valeva solo quel momento. */
  const sourceText = ({ text }) => text.replace(/\u00a0· \d+\u00a0di\u00a0\d+$/, '');

  /** Che cosa c'è scritto: il titolo, la frase, la prima riga della nota, il primo passo. */
  function written({ name, phrase, note, steps }) {
    return [name, phrase && phrase.text, note && NT.firstLine(note.text), steps && steps.length && steps[0].title]
      .map(text => (text ? text.replace(/\s+/g, ' ').trim() : ''));
  }

  /** Come si chiama una bozza: la prima di quelle quattro cose che c'è. */
  const nameOf = draft => written(draft).find(Boolean) || '';

  /**
   * Quello che c'è in un foglio, ripulito: così si salva e così si rilegge. null se non c'è scritto niente: un giorno o una
   * durata scelti, da soli, non sono qualcosa da riprendere, e neanche una lettera sola. `raw.id` c'è per «Modifica
   * attività», che tiene solo quello che è cambiato (changes()); `raw.done` se è completata.
   */
  function clean(raw) {
    if (!isObject(raw) || !Number.isFinite(raw.at)) return null;
    const fields = cleanFields(raw.fields);
    if (raw.id !== undefined) {
      if (typeof raw.id !== 'string' || !raw.id) return null;
      const draft = { id: raw.id, done: raw.done === true, at: raw.at, fields, fromTime: raw.fromTime === true };
      if (isObject(raw.note)) draft.note = cleanNote(raw.note);
      if (Array.isArray(raw.steps)) draft.steps = ST.sanitize(raw.steps);
      if (isObject(raw.list)) draft.list = cleanList(raw.list);
      return Object.keys(fields).length || draft.note || draft.steps || draft.list ? draft : null;
    }
    const draft = {
      at: raw.at,
      name: textOf(raw.name, T.LIMITS.titleMax), // il titolo che si vede, anche se l'ha detto la frase
      fields: { ...BLANK, ...fields },
      picked: cleanPicked(raw.picked),
      fromTime: raw.fromTime === true, // il giorno l'ha messo l'ora
      note: cleanNote(raw.note),
      steps: ST.sanitize(raw.steps),
      list: cleanList(raw.list),
      phrase: cleanPhrase(raw.phrase),
      source: cleanSource(raw.source),
      item: typeof raw.item === 'string' && raw.item ? raw.item : null, // la frase della casella di Siri che il foglio mostrava
      seed: textOf(raw.seed, LIMITS.many) // un elenco condiviso da un'altra app, da cui parte «Più di una»
    };
    return written(draft).some(text => text.length > 1) ? draft : null;
  }

  /**
   * Che cosa è cambiato in «Modifica attività» da quando si è aperto (`before`) ad adesso (`now`): { fields, note, steps, list },
   * solo quello che è diverso, così riprendendolo il resto è quello di adesso. Un titolo o una durata svuotati non contano:
   * non sono qualcosa che si è scritto.
   */
  function changes(before, now) {
    const result = { fields: {} };
    NAMES.forEach(name => {
      const [old, value] = [before.fields[name], now.fields[name]];
      const same = name === 'repeat' ? RP.same(old, value) : String(old).trim() === String(value).trim();
      if (!same && !(['title', 'duration'].includes(name) && !String(value).trim())) result.fields[name] = value;
    });
    if (now.note.text.trim() !== before.note.text.trim()) result.note = now.note;
    const filled = steps => steps.map(({ id = '', title, done }) => ({ id, title: ST.cleanTitle(title), done })).filter(step => step.title);
    const steps = filled(now.steps);
    if (JSON.stringify(steps) !== JSON.stringify(filled(before.steps))) result.steps = steps;
    if (now.list.chosen !== before.list.chosen) result.list = now.list;
    return result;
  }

  /* ---------- Quelle che aspettano, dalla più recente ---------- */

  const keyOf = draft => (draft.id ? 'edit ' + draft.id : 'task ' + (RC.key(nameOf(draft)) || nameOf(draft)));

  /** Le modifiche della stessa attività, o due attività nuove con lo stesso nome: se ne tiene una. */
  const alike = (a, b) => keyOf(a) === keyOf(b);

  const without = (drafts, draft) => drafts.filter(other => !alike(other, draft));

  /** Con questa in più, al posto di quella della stessa attività o con lo stesso nome; se sono troppe, la più vecchia se ne va. */
  function keep(drafts, draft) {
    return [draft].concat(without(drafts, draft)).sort((a, b) => b.at - a.at).slice(0, LIMITS.drafts);
  }

  /** Quella da proporre in «Nuova attività» (`task` null) o in «Modifica attività» di `task`, se non è cambiato se è completata. */
  function latest(drafts, task = null) {
    return drafts.find(({ id, done }) => (task ? id === task.id && done === Boolean(task.done) : !id)) || null;
  }

  /** Che cosa aspetta ancora di una modifica, dopo averne salvate altre (`saved`, da changes()): valgono quelle. null se niente. */
  function remaining(draft, { fields = {}, ...parts }) {
    const left = { ...draft, fields: { ...draft.fields } };
    Object.keys(fields).forEach(name => delete left.fields[name]);
    Object.keys(parts).forEach(name => delete left[name]);
    return clean(left);
  }

  /** Senza quello che non serve più: `titles` sono le attività appena aggiunte; in quella con questo `id` si è salvato `saved`. */
  function settled(drafts, { titles = [], id = null, saved = {} } = {}) {
    return drafts.map(draft => (draft.id && draft.id === id ? remaining(draft, saved) : draft))
      .filter(draft => draft && (draft.id || !titles.some(title => alike(draft, { name: title }))));
  }

  /* ---------- Quello che si salva ---------- */

  function cleanMany(raw) {
    if (!isObject(raw) || !Number.isFinite(raw.at) || !textOf(raw.text, LIMITS.many).trim()) return null;
    return {
      at: raw.at,
      text: textOf(raw.text, LIMITS.many),
      day: utils.isISODate(raw.day) ? raw.day : '',
      list: LS.cleanField(raw.list) || null,
      open: raw.open === true
    };
  }

  /**
   * Tutto quello che si tiene: `sheet`, quello che c'è adesso nel foglio aperto; `drafts`, quelle chiuse senza salvare; `many`,
   * l'elenco di «Più attività», con `open` se è lì che si stava scrivendo. Dopo un giorno se ne va.
   */
  function sanitize(raw, now) {
    const { sheet, drafts, many } = isObject(raw) ? raw : {};
    const recent = item => Boolean(item) && Math.abs(now - item.at) < LIMITS.keep;
    const open = clean(sheet);
    const list = cleanMany(many);
    return {
      sheet: recent(open) ? open : null,
      drafts: (Array.isArray(drafts) ? drafts : []).map(clean).filter(recent).reduceRight(keep, []),
      many: recent(list) ? list : null
    };
  }

  const isEmpty = ({ sheet, drafts, many }) => !sheet && !drafts.length && !many;

  /** Quello che c'era quando Aura si è chiusa, se è passata meno di un'ora: { sheet, many }, dove `many` dice se riaprire l'elenco. */
  function again({ sheet, many }, now) {
    const near = item => Boolean(item) && Math.abs(now - item.at) < LIMITS.reopen;
    const open = near(many) && many.open;
    return near(sheet) || open ? { sheet: near(sheet) ? sheet : null, many: open } : null;
  }

  /** Il foglio non si riapre: quello che c'era dentro aspetta con le altre. */
  function rested({ sheet, drafts, many }) {
    return { sheet: null, drafts: sheet ? keep(drafts, sheet) : drafts, many: many ? { ...many, open: false } : null };
  }

  function load(now, area) {
    try {
      return sanitize(JSON.parse((area || window.localStorage).getItem(KEY)), now);
    } catch (err) {
      return sanitize(null, now);
    }
  }

  /** Salva; senza niente da tenere, nel browser non resta niente. false se non riesce: si continua lo stesso. */
  function save(record, area) {
    try {
      const store = area || window.localStorage;
      if (isEmpty(record)) store.removeItem(KEY);
      else store.setItem(KEY, JSON.stringify(record));
      return true;
    } catch (err) {
      return false;
    }
  }

  /* ---------- Le frasi ---------- */

  const quoted = draft => '«' + NT.shorten(nameOf(draft), LIMITS.name) + '»';

  /** Quello che dice la riga in cima al foglio, e la sua ×. */
  const rowText = draft => (draft.id ? 'Riprendi le modifiche non salvate' : 'Riprendi ' + quoted(draft));
  const dropLabel = draft => (draft.id ? 'Togli le modifiche non salvate' : 'Togli la bozza ' + quoted(draft));

  Aura.draft = {
    KEY, LIMITS, TEXTS, clean, changes, listNow, sourceText, nameOf, alike, without, keep, latest, settled, sanitize, isEmpty, again, rested, load, save, rowText, dropLabel
  };
})(window.Aura = window.Aura || {});
