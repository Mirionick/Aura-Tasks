/*
 * Aura Tasks — service worker: permette di aprire l'app anche senza connessione
 * e mostra le notifiche dei promemoria che arrivano dal server di Aura.
 * Strategia "prima la rete": online si vede sempre l'ultima versione pubblicata,
 * offline (o con una rete troppo lenta) si usa la copia salvata in cache.
 */
'use strict';

// Quando aggiungi, togli o rinomini un file dell'app: aggiorna APP_FILES e aumenta la versione.
// La stessa versione va in VERSION di js/update.js: la pagina la confronta con le cache (lo controlla la CI).
const CACHE_VERSION = 'aura-tasks-v89';
const APP_FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './css/pc.css',
  './css/contrast.css',
  './js/theme.js',
  './js/utils.js',
  './js/repeat.js',
  './js/steps.js',
  './js/note.js',
  './js/lists.js',
  './js/vacation.js',
  './js/tasks.js',
  './js/checklist.js',
  './js/aisles.js',
  './js/nlp.js',
  './js/away.js',
  './js/usual.js',
  './js/spoken.js',
  './js/phrase.js',
  './js/recall.js',
  './js/many.js',
  './js/draft.js',
  './js/points.js',
  './js/focus.js',
  './js/challenges.js',
  './js/suggest.js',
  './js/assistant.js',
  './js/voice.js',
  './js/avatar.js',
  './js/agenda.js',
  './js/later.js',
  './js/organize.js',
  './js/catchup.js',
  './js/planner.js',
  './js/send.js',
  './js/search.js',
  './js/guide.js',
  './js/ask.js',
  './js/news.js',
  './js/motivation.js',
  './js/habits.js',
  './js/weeks.js',
  './js/year.js',
  './js/picture.js',
  './js/history.js',
  './js/rewards.js',
  './js/shop.js',
  './js/music.js',
  './js/sound.js',
  './js/sound-worker.js',
  './js/swipe.js',
  './js/storage.js',
  './js/reminders.js',
  './js/morning.js',
  './js/remote.js',
  './js/account.js',
  './js/sync.js',
  './js/motion.js',
  './js/awake.js',
  './js/hold.js',
  './js/computer.js',
  './js/settings.js',
  './js/claude.js',
  './js/update.js',
  './js/ui-focus.js',
  './js/ui-voice.js',
  './js/ui-assistant.js',
  './js/ui-avatar.js',
  './js/ui-settings.js',
  './js/ui-claude.js',
  './js/ui-account.js',
  './js/ui-sync.js',
  './js/ui-computer.js',
  './js/ui-drag.js',
  './js/ui-organize.js',
  './js/ui-agenda.js',
  './js/ui-catchup.js',
  './js/ui-motivation.js',
  './js/ui-habits.js',
  './js/ui-weeks.js',
  './js/ui-year.js',
  './js/ui-picture.js',
  './js/ui-vacation.js',
  './js/ui-history.js',
  './js/ui-rewards.js',
  './js/ui-challenges.js',
  './js/ui-shop.js',
  './js/ui-music.js',
  './js/ui-sound.js',
  './js/ui-swipe.js',
  './js/ui-note.js',
  './js/ui-steps.js',
  './js/ui-folds.js',
  './js/ui-recall.js',
  './js/ui-many.js',
  './js/ui-draft.js',
  './js/ui-send.js',
  './js/ui-lists.js',
  './js/ui-list-filter.js',
  './js/ui-usual.js',
  './js/ui-checklist.js',
  './js/ui-search.js',
  './js/ui-guide.js',
  './js/app.js',
  './images/empty-focus.webp',
  './images/suggest-none.webp',
  './images/level-1-spark.webp',
  './images/level-2-flame.webp',
  './images/level-3-glow.webp',
  './images/level-5-comet.webp',
  './images/level-6-constellation.webp',
  './images/level-7-aurora.webp',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/shortcut-new.png',
  './icons/shortcut-search.png',
  './icons/shortcut-agenda.png'
];
const NETWORK_TIMEOUT_MS = 3000;

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then(cache => cache.addAll(APP_FILES.map(url => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.startsWith('aura-tasks-') && key !== CACHE_VERSION).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  const asked = siteRequest(request);
  // "no-cache" chiede conferma al server: dopo un aggiornamento non arrivano file vecchi dalla cache HTTP.
  const network = fetch(asked, { cache: 'no-cache' });
  // Prima si registra la copia in cache (così la risposta viene duplicata prima che la pagina la legga)…
  event.waitUntil(saveCopy(asked, network));
  // …poi si risponde: rete se arriva in tempo, altrimenti cache.
  event.respondWith(respond(request, network));
});

/**
 * La richiesta da fare al sito, che è anche il nome della copia in cache. La pagina dell'app si chiede senza i parametri: lì
 * ci sono i testi condivisi da un'altra app (share_target nel manifest) e le frasi dei link ?add=, che servono alla pagina,
 * non al sito. Così non escono dal dispositivo e non restano in cache, e la copia della pagina è una sola (P-010, passo
 * 10.4). La pagina li legge dal suo indirizzo, che non cambia. Tutte le altre richieste restano come sono.
 */
function siteRequest(request) {
  if (!isAppPage(request) || !request.url.includes('?')) return request;
  const url = new URL(request.url);
  // «manual», come per ogni pagina che si apre: un reindirizzamento lo segue il browser
  return new Request(url.origin + url.pathname, { headers: request.headers, redirect: 'manual' });
}

function saveCopy(request, network) {
  return network
    .then(response => {
      if (!response.ok || response.redirected) return undefined;
      const copy = response.clone();
      return caches.open(CACHE_VERSION).then(cache => cache.put(request, copy));
    })
    .catch(() => {}); // offline: non c'è niente da aggiornare
}

async function respond(request, network) {
  try {
    return await withTimeout(network, NETWORK_TIMEOUT_MS);
  } catch (err) {
    const cache = await caches.open(CACHE_VERSION);
    const cached = await cache.match(request, { ignoreSearch: true }) ||
      (isAppPage(request) ? await cache.match('./index.html') : undefined);
    return cached || network; // niente in cache: si aspetta comunque la rete
  }
}

/**
 * true se si sta aprendo la pagina dell'app: la sua cartella o index.html, con qualunque parametro (?add=, ?task=, un testo
 * condiviso). Solo per lei index.html fa da riserva. Per un'altra pagina (per esempio una pagina di prova in prove/) comparirebbe
 * l'app al suo posto.
 */
function isAppPage(request) {
  if (request.mode !== 'navigate') return false;
  const path = new URL(request.url).pathname;
  const scope = new URL(self.registration.scope).pathname;
  return path === scope || path === scope + 'index.html';
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      value => { clearTimeout(timer); resolve(value); },
      error => { clearTimeout(timer); reject(error); }
    );
  });
}

/* ---------- Notifiche dei promemoria (Web Push dal server di Aura) ---------- */

// Fine del focus (tre modalità, fase 2b): l'app manda al server un promemoria con id «focus-<id dell'attività>», e il
// server dà alla notifica il tag «aura-» + id, come agli altri. Dal server la riga sotto il titolo arriva come
// «Adesso, alle 10:25»: qui diventa questa. Il tocco apre Aura senza ?task=, perché il focus si riapre da solo.
// Il tag è solo della fine del focus: il promemoria di un'attività non ha mai un id che comincia con «focus-»
// (reminderId in js/reminders.js), nemmeno se l'attività viene da un backup con un id così.
// Una pausa del focus con la durata scelta (P-013, passo 13.4) manda la sua fine con lo stesso id, perché un focus ha un
// avviso solo: la riconosce il titolo, che comincia sempre con BREAK_TITLE (js/reminders.js).
const FOCUS_TAG = 'aura-focus-';
const FOCUS_BODY = 'Tocca per completarla o per aggiungere 5 minuti.';
const BREAK_TITLE = 'Pausa finita: ';
const BREAK_BODY = 'Tocca per riprendere.';

// Avvisi in più di un'attività (P-002, passo 4): l'id del promemoria, «--» e il nome dell'avviso (noticeId in
// js/reminders.js), quindi il tag della notifica è «aura-<id>--2», «aura-<id>--dopo5», «aura-<id>--fine»…
// Con «All'ora» gli avvisi dopo l'inizio arrivano dal server con «Adesso, alle 10:00»: qui diventa «In programma dalle
// 10:00», che resta giusto anche cinque o dieci minuti dopo. Se la riga non finisce con l'ora, resta quella del server.
const NOTICE_NAME = /--(?:[23]|[23]?g\d{8}|dopo\d{1,3}|fine)$/;
const AFTER_NAME = /--dopo\d{1,3}$/;
const AFTER_BODY = 'In programma dalle ';

// Più di un'ora prima (P-011, passo 11.3) il server scrive solo «Alle 10:00». Il nome dell'avviso porta il giorno
// dell'attività («aura-<id>--g20261230»), e qui la riga diventa «Domani alle 10:00», «Oggi alle 10:00» oppure, a ore
// tonde e vicine, «Tra 2 ore, alle 10:00». Le righe con i minuti («Tra 40 minuti, alle 10:00») restano come sono.
const FAR_NAME = /--[23]?g(\d{4})(\d{2})(\d{2})$/;
const FAR_BODY = /^Alle (\d{2}):(\d{2})$/;

// Il buongiorno di Aura (P-011, passo 11.4): al server va solo l'ora, con il giorno nell'id («giorno-20261226»), e dal server
// la riga arriva come «Alle 08:00». Il testo di ogni giorno l'app lo lascia sul dispositivo (syncMorning in js/app.js),
// nella cache del numero sull'icona: qui va sotto il titolo quello del giorno scritto nel tag. Il tocco apre la giornata.
const MORNING_TAG = /^aura-giorno-(\d{4})(\d{2})(\d{2})$/;
const MORNING_FILE = 'morning.json';
const MORNING_EMPTY = 'Oggi niente in programma.'; // nel frattempo tolta o completata, e il server non l'ha saputo
const MORNING_UNKNOWN = 'Apri Aura per vedere la tua giornata.'; // i testi non ci sono

// Numero sull'icona (P-002, passo 4): l'app salva in Cache Storage le attività da fare di oggi e dei giorni dopo
// (syncBadge in js/app.js), solo con i promemoria attivi. Quando arriva un avviso si rimette il numero del giorno di
// adesso: dopo mezzanotte, ad app chiusa, il numero di ieri non resta. La cache non comincia con «aura-tasks-», quindi
// un aggiornamento non la cancella.
const SAVED_CACHE = 'aura-badge';
const BADGE_FILE = 'badge-days.json';
const SAVED_WAIT_MS = 2000;

// Ogni push va mostrato: su iPhone un push senza notifica fa perdere la sottoscrizione.
self.addEventListener('push', event => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch (err) {
    message = { body: event.data ? event.data.text() : '' };
  }
  const tag = message.tag || 'aura';
  const focusEnd = typeof tag === 'string' && tag.startsWith(FOCUS_TAG);
  const morning = typeof tag === 'string' ? MORNING_TAG.exec(tag) : null;
  let body = message.body || '';
  if (focusEnd) {
    body = String(message.title).startsWith(BREAK_TITLE) ? BREAK_BODY : FOCUS_BODY;
  } else if (typeof tag === 'string' && AFTER_NAME.test(tag)) {
    const time = /(\d{2}:\d{2})$/.exec(body);
    if (time) body = AFTER_BODY + time[1];
  } else {
    body = farBody(tag, body, new Date());
  }
  const url = focusEnd ? './' : morning ? './?open=today' : (message.url || './');
  const show = text => self.registration.showNotification(message.title || 'Aura', {
    body: text,
    tag,
    icon: new URL('icons/icon-192.png', self.registration.scope).href,
    data: { url }
  });
  event.waitUntil((morning ? morningBody(morning.slice(1).join('-')).then(show) : show(body))
    .then(() => Promise.all([focusEnd ? null : closeEarlier(tag), refreshBadge()])));
});

/** Il testo del buongiorno di un giorno. Non fallisce mai: la notifica va mostrata comunque. */
function morningBody(day) {
  return readSaved(MORNING_FILE).then(saved => {
    if (!saved || !saved.texts || typeof saved.texts !== 'object') return MORNING_UNKNOWN;
    const text = saved.texts[day];
    return typeof text === 'string' && text ? text : MORNING_EMPTY;
  }).catch(() => MORNING_UNKNOWN);
}

/** La riga di un avviso di più di un'ora prima, da «Alle 10:00» e dal giorno nel tag; le altre restano come sono. */
function farBody(tag, body, now) {
  const day = typeof tag === 'string' ? FAR_NAME.exec(tag) : null;
  const time = FAR_BODY.exec(body);
  if (!day || !time) return body;
  const start = new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]), Number(time[1]), Number(time[2]));
  const minutes = Math.round((start - now) / 60000);
  const hours = Math.round(minutes / 60);
  const line = 'alle ' + time[1] + ':' + time[2];
  if (hours >= 2 && hours <= 6 && Math.abs(minutes - hours * 60) <= 5) return 'Tra ' + hours + ' ore, ' + line;
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (localDay(start) === localDay(now)) return 'Oggi ' + line;
  return localDay(start) === localDay(tomorrow) ? 'Domani ' + line : body;
}

/** Il giorno di adesso, 'AAAA-MM-GG' in ora locale, come Aura.utils.todayISO(). */
function localDay(date) {
  const pad = n => String(n).padStart(2, '0');
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
}

/**
 * Un file che l'app lascia per il service worker (keepForWorker in js/app.js); null se non c'è. Non si fa aspettare più di
 * SAVED_WAIT_MS: dopo, la promessa fallisce.
 */
function readSaved(file) {
  if (typeof caches === 'undefined') return Promise.resolve(null);
  return withTimeout(caches.open(SAVED_CACHE)
    .then(cache => cache.match(new URL(file, self.registration.scope).href))
    .then(response => (response ? response.json() : null)), SAVED_WAIT_MS);
}

// Il numero sull'icona per il giorno di adesso, dai giorni salvati dall'app. Senza giorni salvati (promemoria spenti) o
// dove il numero sull'icona non c'è, non cambia niente.
function refreshBadge() {
  const nav = self.navigator;
  if (!nav || typeof nav.setAppBadge !== 'function' || typeof nav.clearAppBadge !== 'function') return null;
  return readSaved(BADGE_FILE)
    .then(saved => {
      if (!saved || !saved.days || typeof saved.days !== 'object') return null;
      const count = saved.days[localDay(new Date())];
      return Number.isInteger(count) && count > 0 && count < 10000 ? nav.setAppBadge(count) : nav.clearAppBadge();
    })
    .catch(() => {});
}

// Le notifiche arrivate prima per la stessa attività si tolgono: resta l'ultima, che dice l'ora giusta. Così i buongiorno
// dei giorni prima. Dove il browser non lo permette restano, e si tolgono a mano come le altre.
function closeEarlier(tag) {
  if (typeof tag !== 'string' || !tag.startsWith('aura-') || typeof self.registration.getNotifications !== 'function') return null;
  const base = tag.replace(NOTICE_NAME, '');
  const isEarlier = MORNING_TAG.test(tag)
    ? other => MORNING_TAG.test(other)
    : other => other === base || other.startsWith(base + '--');
  return self.registration.getNotifications().then(list => list.forEach(notice => {
    if (notice.tag !== tag && isEarlier(notice.tag)) notice.close();
  })).catch(() => {});
}

// Tocco sulla notifica: porta in primo piano Aura (o la apre) e mostra l'attività, o la giornata per il buongiorno. Per la
// fine del focus basta portarla in primo piano: il focus si vede già (o si riapre all'avvio).
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || './', self.registration.scope);
  const taskId = target.searchParams.get('task');
  const isDay = target.searchParams.get('open') === 'today';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
      const open = windows.find(client => client.url.startsWith(self.registration.scope));
      if (!open) return self.clients.openWindow(target.href);
      return open.focus().catch(() => open).then(client => {
        if (taskId) client.postMessage({ type: 'open-task', id: taskId });
        else if (isDay) client.postMessage({ type: 'open-day' });
      });
    })
  );
});
