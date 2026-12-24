/*
 * Test di sw.js per le pagine che si aprono con dei parametri nell'indirizzo (P-010, passo 10.4; specifica in
 * docs/condividi.md): il testo condiviso da un'altra app non arriva al sito e non resta nella cache. tests/index.html carica
 * sw.js e tiene da parte i suoi gestori; qui rete, cache e registrazione sono finte. Da file:// un service worker non c'è, e
 * queste prove non dicono niente: valgono da http.
 */
(function () {
  'use strict';

  const { test, assert, assertEqual } = window.AuraTest;
  const handler = window.AuraWorker.fetch;

  const SCOPE = new URL('../', location.href).href; // la cartella dell'app
  const PAGE = 'La pagina di Aura';
  const served = new URL(SCOPE).origin === location.origin; // false da file://

  /** Una richiesta come quelle che riceve il service worker (new Request non permette di farne una con mode «navigate»). */
  const page = (path, extra) => ({ method: 'GET', mode: 'navigate', url: new URL(path, SCOPE).href, headers: new Headers({ Accept: 'text/html' }), ...extra });
  const file = (path, extra) => page(path, { mode: 'no-cors', ...extra });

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
    if (!served) return;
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
    if (!served) return;
    const request = page('./');
    const seen = await open(request);
    assert(seen.asked[0] === request, 'la stessa richiesta');
    assertEqual([seen.options, seen.puts.map(short)], [{ cache: 'no-cache' }, ['']]);
    const shared = await open(page('./?text=segreto'));
    assertEqual([shared.options, shared.asked[0].redirect, shared.asked[0].headers.get('Accept')], [{ cache: 'no-cache' }, 'manual', 'text/html'], 'e così quella con un testo');
  });

  test('Service worker: i file dell\'app e le altre pagine tengono il loro indirizzo', async () => {
    if (!served) return;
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
    if (!served) return;
    const offline = () => { throw new Error('senza rete'); };
    assertEqual((await open(page('./?text=segreto'), { network: offline, cached: ['./', './index.html'] })).text, 'copia di ');
    assertEqual((await open(page('./?text=segreto'), { network: offline, cached: ['./index.html'] })).text, 'copia di index.html');
    const none = await open(page('./?text=segreto'), { network: offline });
    assertEqual([none.text, none.error, none.puts.length], [null, 'senza rete', 0], 'mai aperta prima: niente da mostrare');
    const broken = await open(page('./?text=segreto'), { network: () => new Response('errore', { status: 500 }) });
    assertEqual([broken.text, broken.puts.length], ['errore', 0]);
  });
})();
