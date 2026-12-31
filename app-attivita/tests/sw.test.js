/*
 * Test di sw.js, che tests/index.html carica tenendo da parte i suoi gestori; qui rete, cache, registrazione e notifiche sono
 * finte.
 * - L'app dalla copia sul dispositivo (P-019, passo 19.2; specifica in docs/apertura.md): sul sito arriva da lì, senza chiedere
 *   niente; una versione nuova scarica solo i file cambiati, e senza tutti i suoi file non prende il posto di quella di prima.
 * - Sul computer di chi ci lavora (localhost) prima il sito e poi la copia, e le pagine che si aprono con dei parametri
 *   nell'indirizzo (P-010, passo 10.4; specifica in docs/condividi.md): il testo condiviso da un'altra app non arriva al sito
 *   e non resta nella cache.
 * - La riga sotto il titolo delle notifiche (docs/promemoria-e-siri.md): il giorno di un avviso di più di un'ora prima
 *   (P-011, passo 11.3), gli avvisi dopo l'inizio, la fine del focus e il testo del buongiorno (passo 11.4), che sta sul
 *   dispositivo. Una notifica si mostra sempre: su iPhone un push senza notifica fa perdere la sottoscrizione.
 * - Il tocco su una notifica, con Aura chiusa e già aperta.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const handler = window.AuraWorker.fetch;

  const SCOPE = 'http://localhost/aura/'; // la cartella dell'app, sul computer di chi ci lavora
  const SITE = 'https://aura.example/app/'; // e sul sito
  const PAGE = 'La pagina di Aura';

  /** Una richiesta come quelle che riceve il service worker (new Request non permette di farne una con mode «navigate»). */
  const page = (path, { scope = SCOPE, ...extra } = {}) => ({
    method: 'GET', mode: 'navigate', url: new URL(path, scope).href, referrer: '', headers: new Headers({ Accept: 'text/html' }), ...extra
  });
  const file = (path, extra = {}) => page(path, { mode: 'no-cors', referrer: extra.scope || SCOPE, ...extra });

  /**
   * Passa una richiesta al gestore di sw.js. `network`: la risposta del sito, o una funzione; `cached`: gli indirizzi già in
   * cache. Restituisce { asked, options, puts, text, error, handled }: che cosa è stato chiesto al sito e con quali opzioni,
   * sotto quali indirizzi è rimasta la copia, il testo della risposta (o l'errore) e se il gestore l'ha presa.
   */
  async function open(request, { network = () => new Response(PAGE), cached = [] } = {}) {
    const result = { asked: [], options: null, puts: [], text: null, error: null, handled: false };
    const plain = address => address.split('?')[0];
    const cache = {
      match: (wanted, { ignoreSearch = false } = {}) => {
        const address = new URL(typeof wanted === 'string' ? wanted : wanted.url, SCOPE).href;
        const found = cached.map(path => new URL(path, SCOPE).href).find(one => (ignoreSearch ? plain(one) === plain(address) : one === address));
        return Promise.resolve(found ? new Response('copia di ' + found.slice(SCOPE.length)) : undefined);
      },
      put: (asked, response) => {
        result.puts.push(asked.url);
        return response.text().then(() => undefined);
      }
    };
    const real = window.fetch;
    window.fetch = (asked, options) => {
      result.asked.push(asked);
      result.options = options;
      return new Promise(resolve => resolve(network()));
    };
    Object.defineProperty(window, 'caches', { configurable: true, value: { open: () => Promise.resolve(cache) } });
    window.registration = { scope: SCOPE };
    try {
      const waits = [];
      let answer = null;
      handler({ request, waitUntil: promise => waits.push(promise), respondWith: promise => { answer = promise; } });
      result.handled = Boolean(answer);
      if (answer) await answer.then(response => response.text()).then(text => { result.text = text; }, err => { result.error = err.message; });
      await Promise.all(waits);
    } finally {
      window.fetch = real;
      delete window.caches;
      delete window.registration;
    }
    return result;
  }

  const short = address => address.slice(SCOPE.length);

  test('Service worker: la pagina con un testo nell\'indirizzo si chiede al sito senza, e la copia è una sola', async () => {
    const pages = {
      './?add=chiamare%20Sara': '',
      './?title=Il%20presepe&text=https%3A%2F%2Filpost.it%2Fa%3Fb%3D1%26c&url=': '',
      './?task=abc-123': '',
      './?open=search': '',
      './index.html?text=segreto': 'index.html',
      './?': ''
    };
    for (const path of Object.keys(pages)) {
      const seen = await open(page(path));
      assertEqual(seen.asked.map(asked => short(asked.url)), [pages[path]], path + ': chiesta al sito');
      assertEqual(seen.puts.map(short), [pages[path]], path + ': tenuta in cache');
      assertEqual([seen.handled, seen.text], [true, PAGE], path);
    }
  });

  test('Service worker: la pagina senza parametri si chiede come prima, con la conferma del sito', async () => {
    const request = page('./');
    const seen = await open(request);
    assert(seen.asked[0] === request, 'la stessa richiesta');
    assertEqual([seen.options, seen.puts.map(short)], [{ cache: 'no-cache' }, ['']]);
    const shared = await open(page('./?text=segreto'));
    assertEqual([shared.options, shared.asked[0].redirect, shared.asked[0].headers.get('Accept')], [{ cache: 'no-cache' }, 'manual', 'text/html'], 'e così quella con un testo');
  });

  test('Service worker: i file dell\'app e le altre pagine tengono il loro indirizzo', async () => {
    for (const request of [file('js/app.js?v=2'), file('./?add=x'), page('prove/pagina.html?a=1'), page('tests/?b=2')]) {
      const seen = await open(request);
      assert(seen.asked[0] === request, short(request.url));
      assertEqual(seen.puts, [request.url]);
    }
    for (const request of [page('./?text=x', { method: 'POST' }), page('./', { url: 'https://altro.example/?text=x' })]) {
      const seen = await open(request);
      assertEqual([seen.handled, seen.asked.length, seen.puts.length], [false, 0, 0], request.method + ' ' + request.url);
    }
  });

  test('Service worker: senza rete la pagina con un testo si apre dalla copia, e un errore del sito non la sostituisce', async () => {
    const offline = () => { throw new Error('senza rete'); };
    assertEqual((await open(page('./?text=segreto'), { network: offline, cached: ['./', './index.html'] })).text, 'copia di ');
    assertEqual((await open(page('./?text=segreto'), { network: offline, cached: ['./index.html'] })).text, 'copia di index.html');
    const none = await open(page('./?text=segreto'), { network: offline });
    assertEqual([none.text, none.error, none.puts.length], [null, 'senza rete', 0], 'mai aperta prima: niente da mostrare');
    const broken = await open(page('./?text=segreto'), { network: () => new Response('errore', { status: 500 }) });
    assertEqual([broken.text, broken.puts.length], ['errore', 0]);
  });

  /* ---------- La copia sul dispositivo ---------- */

  const { CACHE_VERSION: NOW_VERSION, APP_FILES: FILES } = window.AuraWorkerFiles;
  const NAMES = Object.keys(FILES);
  const OLD = 'aura-tasks-v1';
  const copyOf = name => name + '?' + encodeURIComponent(FILES[name]);

  /** Una copia completa, dove ogni file dice il suo nome; `change` cambia o toglie (null) qualche file. */
  const copyWith = (from, change = {}) => Object.fromEntries(NAMES.map(name => [copyOf(name), change[name] === undefined ? from + ' ' + name : change[name]]).filter(([, text]) => text !== null));

  /**
   * Fa girare un gestore di sw.js con delle cache finte, `saved` ({ nome della cache: { indirizzo: testo } }), sul sito. `site`
   * risponde a ogni richiesta: ({ name, query, cache, integrity }) → un testo, null se non risponde. Restituisce che cosa si è
   * chiesto (`asked`), le cache alla fine (`caches`), la risposta (`text`), un errore, e se la versione ha preso il suo posto.
   */
  async function run(type, { request, data, saved = {}, site = ({ name }) => 'sito ' + name } = {}) {
    const result = { asked: [], caches: JSON.parse(JSON.stringify(saved)), text: null, error: null, skipped: 0, claimed: 0 };
    const nameOf = wanted => './' + (typeof wanted === 'string' ? wanted : wanted.url).replace(/^\.\//, '').replace(new URL('./', location.href).href, '').replace(SITE, '');
    const area = files => ({
      match: wanted => Promise.resolve(files[nameOf(wanted)] === undefined ? undefined : new Response(files[nameOf(wanted)])),
      put: async (wanted, response) => { files[nameOf(wanted)] = await response.text(); }
    });
    const real = window.fetch;
    window.fetch = async asked => {
      const [name, query = ''] = nameOf(asked).split('?');
      const seen = { name, query, cache: asked.cache, integrity: asked.integrity };
      result.asked.push(seen);
      const text = await site(seen);
      if (text === null) throw new Error('niente rete');
      return new Response(text);
    };
    Object.defineProperty(window, 'caches', {
      configurable: true,
      value: {
        open: name => Promise.resolve(area(result.caches[name] = result.caches[name] || {})),
        keys: () => Promise.resolve(Object.keys(result.caches)),
        delete: name => Promise.resolve(delete result.caches[name])
      }
    });
    window.registration = { scope: SITE };
    window.skipWaiting = () => { result.skipped++; };
    window.clients = { claim: () => { result.claimed++; } };
    try {
      const waits = [];
      let answer = null;
      window.AuraWorker[type]({ request, data, waitUntil: promise => waits.push(promise), respondWith: promise => { answer = promise; } });
      if (answer) result.text = await answer.then(response => response.text());
      await Promise.all(waits).catch(err => { result.error = err.message; });
    } finally {
      window.fetch = real;
      ['caches', 'registration', 'skipWaiting', 'clients'].forEach(name => delete window[name]);
    }
    return result;
  }

  test('Service worker: sul sito Aura si apre dalla copia, senza chiedere niente', async () => {
    const saved = { [NOW_VERSION]: copyWith('copia') };
    const wanted = {
      './': './index.html', './index.html': './index.html', './?add=chiamare%20Sara': './index.html', './?text=segreto&url=': './index.html',
      'js/app.js': './js/app.js', 'css/style.css': './css/style.css', 'icons/icon.svg': './icons/icon.svg'
    };
    for (const path of Object.keys(wanted)) {
      const request = /\.(?:js|css|svg)$/.test(path) ? file(path, { scope: SITE }) : page(path, { scope: SITE });
      const seen = await run('fetch', { request, saved });
      assertEqual([seen.text, seen.asked], ['copia ' + wanted[path], []], path);
    }
  });

  test('Service worker: quello che nella copia non c\'è si chiede al sito, e la pagina senza il suo testo', async () => {
    const page1 = await run('fetch', { request: page('./?text=segreto', { scope: SITE }) });
    assertEqual([page1.text, page1.asked[0].name, page1.asked[0].query], ['sito ./', './', '']);
    assert(page1.asked.every(({ query }) => !query.includes('segreto')));
    assertEqual(Object.keys(page1.caches[NOW_VERSION]).length, NAMES.length, 'e la copia si rifà, per la prossima volta');
    const lost = await run('fetch', { request: file('js/app.js', { scope: SITE }), saved: { [NOW_VERSION]: copyWith('copia', { './js/app.js': null }) } });
    assertEqual([lost.text, lost.asked.length, lost.caches[NOW_VERSION][copyOf('./js/app.js')]], ['sito ./js/app.js', 2, 'sito ./js/app.js']);
    const other = await run('fetch', { request: file('js/altro.js', { scope: SITE }), saved: { [NOW_VERSION]: copyWith('copia') } });
    assertEqual([other.text, other.asked[0].name], ['sito ./js/altro.js', './js/altro.js'], 'un file che l\'app non ha');
  });

  test('Service worker: le pagine di prova hanno i file pubblicati adesso, anche se l\'app ne ha la copia', async () => {
    const saved = { [NOW_VERSION]: copyWith('copia') };
    for (const folder of ['tests/index.html', 'prove/pagina.html']) {
      const seen = await run('fetch', { request: file('js/app.js', { scope: SITE, referrer: SITE + folder }), saved });
      assertEqual(seen.text, 'sito ./js/app.js', folder);
    }
  });

  test('Service worker: una versione nuova scarica solo i file cambiati, con la loro impronta, e poi prende il suo posto', async () => {
    const changed = ['./index.html', './js/update.js'];
    const before = copyWith('prima', { './index.html': null, './js/update.js': null });
    const seen = await run('install', { saved: { [OLD]: before } });
    assertEqual(seen.asked.map(({ name }) => name).sort(), changed);
    assert(seen.asked.every(({ name, query, cache, integrity }) => cache === 'reload' && integrity === FILES[name] && !query), 'dal sito, non da copie lungo la strada');
    assertEqual(Object.keys(seen.caches[NOW_VERSION]).length, NAMES.length);
    assertEqual([seen.caches[NOW_VERSION][copyOf('./js/app.js')], seen.caches[NOW_VERSION][copyOf('./index.html')]], ['prima ./js/app.js', 'sito ./index.html']);
    assertEqual([seen.error, seen.skipped, seen.caches[OLD]], [null, 1, before], 'quella di prima resta finché la nuova non comanda');
    const first = await run('install');
    assertEqual([first.asked.length, Object.keys(first.caches[NOW_VERSION]).length], [NAMES.length, NAMES.length], 'la prima volta tutti');
  });

  test('Service worker: senza tutti i suoi file una versione non prende il posto di quella di prima, e poi riparte da quelli presi', async () => {
    const broken = await run('install', { saved: { [OLD]: {} }, site: ({ name }) => (name === './js/app.js' ? null : 'sito ' + name) });
    assertEqual([broken.error, broken.skipped, Object.keys(broken.caches).sort()], ['Non arriva ./js/app.js', 0, [OLD, NOW_VERSION].sort()]);
    const again = await run('install', { saved: { [NOW_VERSION]: copyWith('sito', { './js/app.js': null }) } });
    assertEqual([again.error, again.skipped, again.asked.map(({ name }) => name)], [null, 1, ['./js/app.js']]);
  });

  test('Service worker: un file con l\'impronta sbagliata si richiede a un indirizzo nuovo; com\'è solo se la versione è ancora questa', async () => {
    const saved = { [NOW_VERSION]: copyWith('copia', { './js/app.js': null }) };
    // Un nodo della rete ha ancora il file di prima: il browser rifiuta la risposta, l'indirizzo con l'impronta la dà giusta
    const late = await run('install', { saved, site: ({ query, integrity }) => (integrity && !query ? null : 'giusto') });
    assertEqual([late.error, late.asked.map(({ query, integrity }) => [Boolean(query), Boolean(integrity)])], [null, [[false, true], [true, true]]]);
    // Una rete che ritocca i file: sul sito c'è ancora questa versione, e si prende com'è
    const touched = version => ({ name, integrity }) => (name === './sw.js' ? 'const CACHE_VERSION = \'' + version + '\';' : integrity ? null : 'ritoccato');
    const kept = await run('install', { saved, site: touched(NOW_VERSION) });
    assertEqual([kept.error, kept.skipped, kept.caches[NOW_VERSION][copyOf('./js/app.js')]], [null, 1, 'ritoccato']);
    // Ne è uscita un'altra mentre si scaricava: questa non si installa, e il browser trova quella
    const gone = await run('install', { saved, site: touched('aura-tasks-v9999') });
    assertEqual([gone.error, gone.skipped], ['Non arriva ./js/app.js', 0]);
  });

  test('Service worker: quando comanda toglie le altre versioni, e solo quelle', async () => {
    const seen = await run('activate', { saved: { [OLD]: {}, 'aura-tasks-v2': {}, [NOW_VERSION]: copyWith('copia'), 'aura-badge': { 'x': 'y' } } });
    assertEqual([Object.keys(seen.caches).sort(), seen.claimed], [['aura-badge', NOW_VERSION], 1]);
  });

  test('Service worker: rimasto in attesa, prende il comando quando glielo ricorda la pagina', async () => {
    assertEqual((await run('message', { data: { type: 'take-over' } })).skipped, 1);
    for (const data of [null, 'take-over', { type: 'altro' }]) assertEqual((await run('message', { data })).skipped, 0);
  });

  /* ---------- Le notifiche ---------- */

  /**
   * Una notifica dal server ({ title, body, tag, url }), arrivata a quest'ora: quella che si vede, più `closed`, i tag di
   * quelle già sullo schermo (`before`) che si tolgono, e `shown`, quante se ne sono viste. `read` dà il testo di un file che
   * l'app ha lasciato in cache per il service worker, dal suo nome; senza, la cache è vuota.
   */
  async function push(message, now, before = [], read = () => undefined) {
    const RealDate = window.Date;
    const closed = [];
    let seen = null;
    let shown = 0;
    const waits = [];
    const match = async address => {
      const text = await read(short(address));
      return text === undefined ? undefined : new Response(text);
    };
    Object.defineProperty(window, 'caches', { configurable: true, value: { open: () => Promise.resolve({ match }) } });
    window.registration = {
      scope: SCOPE,
      showNotification: (title, options) => { seen = { title, ...options }; shown++; return Promise.resolve(); },
      getNotifications: () => Promise.resolve(before.map(tag => ({ tag, close: () => closed.push(tag) })))
    };
    window.Date = class extends RealDate {
      constructor(...args) { super(...(args.length ? args : [now.getTime()])); }
    };
    try {
      window.AuraWorker.push({ data: { json: () => message }, waitUntil: promise => waits.push(promise) });
    } finally {
      window.Date = RealDate;
    }
    try {
      await Promise.all(waits);
    } finally {
      delete window.caches;
      delete window.registration;
    }
    return { ...seen, closed, shown };
  }

  /** Il tocco su una notifica con questo indirizzo: che cosa si apre, o che cosa si dice alla finestra già aperta. */
  async function tap(url, isOpen) {
    const result = { opened: [], told: [], closed: 0, focused: 0 };
    const waits = [];
    const page = { url: SCOPE + 'index.html', postMessage: message => result.told.push(message), focus: () => { result.focused++; return Promise.resolve(page); } };
    window.registration = { scope: SCOPE };
    window.clients = {
      matchAll: () => Promise.resolve(isOpen ? [page] : []),
      openWindow: address => { result.opened.push(short(address)); return Promise.resolve(null); }
    };
    try {
      window.AuraWorker.notificationclick({ notification: { data: { url }, close: () => { result.closed++; } }, waitUntil: promise => waits.push(promise) });
      await Promise.all(waits);
    } finally {
      delete window.clients;
      delete window.registration;
    }
    return result;
  }

  const on = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute);

  test('Service worker: un avviso di più di un\'ora prima dice il giorno, o tra quante ore', async () => {
    const line = async (tag, body, now) => (await push({ title: 'Volo', body, tag, url: './?task=volo' }, now)).body;
    const FAR = 'aura-volo--g20261230';
    assertEqual(await line(FAR, 'Alle 10:00', on(29, 10)), 'Domani alle 10:00', 'un giorno prima');
    assertEqual(await line(FAR, 'Alle 10:00', on(29, 20)), 'Domani alle 10:00', 'la sera prima');
    assertEqual(await line(FAR, 'Alle 10:00', on(30, 0, 30)), 'Oggi alle 10:00', 'dopo mezzanotte è già oggi');
    assertEqual(await line(FAR, 'Alle 10:00', on(30, 8)), 'Tra 2 ore, alle 10:00');
    assertEqual(await line(FAR, 'Alle 10:00', on(30, 8, 4)), 'Tra 2 ore, alle 10:00', 'arrivata con qualche minuto di ritardo');
    assertEqual(await line(FAR, 'Alle 10:00', on(30, 8, 30)), 'Oggi alle 10:00', 'un\'ora e mezza prima');
    assertEqual(await line(FAR, 'Alle 10:00', on(30, 4)), 'Tra 6 ore, alle 10:00');
    assertEqual(await line(FAR, 'Alle 10:00', on(30, 3)), 'Oggi alle 10:00', 'da sette ore in su si dice il giorno');
    assertEqual(await line(FAR, 'Alle 01:00', on(29, 23)), 'Tra 2 ore, alle 01:00', 'a cavallo della mezzanotte');
    assertEqual(await line('aura-volo--g20270101', 'Alle 09:00', on(31, 9)), 'Domani alle 09:00', 'a cavallo dell\'anno');
    assertEqual(await line('aura-volo--g20270328', 'Alle 10:00', new Date(2027, 2, 27, 10, 0)), 'Domani alle 10:00', 'al cambio dell\'ora');
    assertEqual(await line(FAR, 'Tra 40 minuti, alle 10:00', on(30, 9, 20)), 'Tra 40 minuti, alle 10:00', 'i minuti del server restano');
    assertEqual(await line(FAR, 'Adesso, alle 10:00', on(30, 10)), 'Adesso, alle 10:00');
    assertEqual(await line(FAR, 'Alle 10:00', on(28, 9)), 'Alle 10:00', 'né oggi né domani: resta la riga del server');
    assertEqual(await line('aura-volo', 'Alle 10:00', on(30, 8)), 'Alle 10:00', 'un avviso senza il giorno nel nome');
  });

  test('Service worker: l\'avviso di una scadenza dice quando scade', async () => {
    const show = (tag, now, before) => push({ title: 'Bollo auto', body: 'Alle 18:00', tag, url: './?task=' + tag.slice(5) }, now, before);
    const line = async (tag, now) => (await show(tag, now)).body;
    const DUE = 'aura-bollo--scade20261230';
    assertEqual(await line(DUE, on(29, 18)), 'Scade domani');
    assertEqual(await line(DUE, on(30, 7)), 'Scade oggi', 'il telefono era spento, e lo si accende la mattina dopo');
    assertEqual(await line('aura-bollo--2scade20261230', on(30, 9)), 'Scade oggi');
    assertEqual(await line('aura-bollo--scade202612301200', on(29, 18)), 'Scade domani alle 12:00');
    assertEqual(await line('aura-bollo--scade202612301200', on(30, 8)), 'Scade oggi alle 12:00');
    assertEqual(await line('aura-bollo--scade20270101', on(31, 18)), 'Scade domani', 'a cavallo dell\'anno');
    assertEqual(await line('aura-bollo--scade20270328', new Date(2027, 2, 27, 23, 30)), 'Scade domani', 'al cambio dell\'ora');
    assertEqual(await line(DUE, on(28, 9)), 'Scade mercoledì 30 dicembre', 'un altro giorno si dice per intero');
    // Il tocco apre l'attività, e ogni avviso toglie quello di prima
    const last = await show('aura-bollo--2scade20261230', on(30, 9), [DUE, 'aura-bollo', 'aura-altro--scade20261230', 'aura-giorno-20261230']);
    assertEqual([last.closed, last.data.url], [[DUE, 'aura-bollo'], './?task=bollo--2scade20261230']);
    assertEqual((await push({ title: 'Bollo auto', body: 'Tra 10 minuti, alle 12:00', tag: 'aura-bollo' }, on(30, 11, 50), ['aura-bollo--scade202612301200'])).closed,
      ['aura-bollo--scade202612301200']);
    assertEqual(await line('aura-bollo--scade2026123', on(29, 18)), 'Alle 18:00', 'un nome che non è il suo');
  });

  test('Service worker: la fine del focus, gli avvisi dopo l\'inizio e quelli che si tolgono', async () => {
    const focus = await push({ title: 'Tempo finito: Volo', body: 'Adesso, alle 10:25', tag: 'aura-focus-volo', url: './?task=x' }, on(30, 10, 25));
    assertEqual([focus.body, focus.data.url], ['Tocca per completarla o per aggiungere 5 minuti.', './']);
    const rest = await push({ title: 'Pausa finita: Volo', body: 'Adesso, alle 10:25', tag: 'aura-focus-volo', url: './?task=x' }, on(30, 10, 25));
    assertEqual([rest.title, rest.body, rest.data.url], ['Pausa finita: Volo', 'Tocca per riprendere.', './']);
    const named = await push({ title: 'Tempo finito: Pausa finita: Volo', body: 'Adesso, alle 10:25', tag: 'aura-focus-volo' }, on(30, 10, 25));
    assertEqual(named.body, 'Tocca per completarla o per aggiungere 5 minuti.', 'conta come comincia il titolo che scrive l\'app');
    const after = await push({ title: 'Volo', body: 'Adesso, alle 10:00', tag: 'aura-volo--dopo5', url: './?task=volo' }, on(30, 10, 5));
    assertEqual([after.title, after.body, after.data.url, after.tag], ['Volo', 'In programma dalle 10:00', './?task=volo', 'aura-volo--dopo5']);
    const shown = ['aura-volo--g20261230', 'aura-volo', 'aura-volo--2', 'aura-volo-2--g20261230', 'aura-voli', 'aura-focus-volo'];
    assertEqual((await push({ title: 'Volo', body: 'Tra 1 ora, alle 10:00', tag: 'aura-volo--2' }, on(30, 9), shown)).closed,
      ['aura-volo--g20261230', 'aura-volo'], 'resta l\'ultima, che dice l\'ora giusta');
    assertEqual((await push({ title: 'Volo', body: 'Alle 10:00', tag: 'aura-volo--g20261230' }, on(29, 10), ['aura-volo--g20261225', 'aura-altro--2'])).closed,
      ['aura-volo--g20261225'], 'spostata: quella di prima se ne va');
    const odd = await push({}, on(30, 9));
    assertEqual([odd.title, odd.body, odd.tag, odd.data.url], ['Aura', '', 'aura', './'], 'un messaggio vuoto si mostra lo stesso');
  });

  // Il buongiorno come arriva dal server (server/src/index.js): un titolo uguale per tutti, l'ora, il giorno nel tag
  const GOOD = { title: 'Buongiorno', body: 'Alle 08:00', tag: 'aura-giorno-20261230', url: './?task=giorno-20261230' };
  const TEXTS = { texts: { '2026-12-30': 'Oggi hai una cosa: Volo alle 10:00.', '2026-12-31': 'Oggi hai 2 cose: Spesa e Cenone.' } };
  const files = given => name => given[name];

  test('Service worker: il buongiorno prende il testo del suo giorno da quelli lasciati sul dispositivo', async () => {
    const read = files({ 'morning.json': JSON.stringify(TEXTS) });
    const today = await push(GOOD, on(30, 8), [], read);
    assertEqual([today.title, today.body, today.tag, today.data.url, today.shown],
      ['Buongiorno', 'Oggi hai una cosa: Volo alle 10:00.', 'aura-giorno-20261230', './?open=today', 1]);
    const next = await push({ ...GOOD, tag: 'aura-giorno-20261231' }, on(31, 8), ['aura-giorno-20261230', 'aura-giorno-20261231', 'aura-volo', 'aura-giorno-x', 'aura-focus-volo'], read);
    assertEqual([next.body, next.closed], ['Oggi hai 2 cose: Spesa e Cenone.', ['aura-giorno-20261230']], 'e quello di ieri si toglie');
    assertEqual((await push(GOOD, on(30, 11, 40), [], read)).body, 'Oggi hai una cosa: Volo alle 10:00.', 'arrivato in ritardo, con il telefono spento');
    // Il promemoria di un'attività non prende mai il testo del buongiorno
    const plain = await push({ title: 'Volo', body: 'Alle 10:00', tag: 'aura-x-0123456789abcdef', url: './?task=volo' }, on(30, 8), ['aura-giorno-20261230'], read);
    assertEqual([plain.body, plain.data.url, plain.closed], ['Alle 10:00', './?task=volo', []]);
  });

  test('Service worker: senza il testo del giorno il buongiorno si mostra lo stesso, una volta sola', async () => {
    const UNKNOWN = 'Apri Aura per vedere la tua giornata.';
    const EMPTY = 'Oggi niente in programma.';
    const line = async read => {
      const seen = await push(GOOD, on(30, 8), [], read);
      assertEqual([seen.shown, seen.title, seen.data.url], [1, 'Buongiorno', './?open=today']);
      return seen.body;
    };
    assertEqual(await line(files({})), UNKNOWN, 'il file non c\'è');
    assertEqual(await line(files({ 'morning.json': '{"texts":' })), UNKNOWN, 'il file è rovinato');
    assertEqual(await line(files({ 'morning.json': 'null' })), UNKNOWN);
    assertEqual(await line(files({ 'morning.json': '{"texts":3}' })), UNKNOWN);
    assertEqual(await line(() => { throw new Error('cache rotta'); }), UNKNOWN, 'la cache non si legge');
    const real = window.setTimeout;
    window.setTimeout = (run, ms) => real(run, ms / 100); // due secondi in venti millesimi
    try {
      assertEqual(await line(() => new Promise(() => {})), UNKNOWN, 'la cache non risponde: dopo due secondi si mostra senza');
    } finally {
      window.setTimeout = real;
    }
    // Il file c'è ma quel giorno no: l'attività è stata tolta senza internet, e il server non l'ha saputo
    assertEqual(await line(files({ 'morning.json': '{"texts":{"2026-12-29":"Ieri"}}' })), EMPTY);
    assertEqual(await line(files({ 'morning.json': '{"texts":{"2026-12-30":7}}' })), EMPTY);
  });

  test('Service worker: il tocco apre l\'attività, o la giornata per il buongiorno', async () => {
    assertEqual(await tap('./?open=today', false), { opened: ['?open=today'], told: [], closed: 1, focused: 0 });
    assertEqual(await tap('./?open=today', true), { opened: [], told: [{ type: 'open-day' }], closed: 1, focused: 1 });
    assertEqual(await tap('./?task=volo', false), { opened: ['?task=volo'], told: [], closed: 1, focused: 0 });
    assertEqual(await tap('./?task=volo', true), { opened: [], told: [{ type: 'open-task', id: 'volo' }], closed: 1, focused: 1 });
    assertEqual(await tap('./', true), { opened: [], told: [], closed: 1, focused: 1 }, 'la fine del focus: si vede già');
  });
})();
