/*
 * Aura Tasks — utilità generiche.
 * Date sempre in ora LOCALE nel formato 'YYYY-MM-DD', formattazione in italiano, id univoci.
 * Funzioni pure: niente DOM, niente localStorage.
 */
(function (Aura) {
  'use strict';

  const DAY_MS = 24 * 60 * 60 * 1000;

  const shortDate = new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
  const shortDateWithYear = new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const longDate = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  const wholeNumber = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  /** Date → 'YYYY-MM-DD' in ora locale. Mai usare toISOString(): è in UTC e dopo mezzanotte darebbe il giorno prima. */
  function toISODate(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
  }

  /** Data di oggi ('YYYY-MM-DD'). `now` (Date o millisecondi) è facoltativo: serve per i test e per i timestamp. */
  function todayISO(now) {
    return toISODate(now === undefined ? new Date() : new Date(now));
  }

  /** 'YYYY-MM-DD' → Date a mezzanotte locale. (new Date('YYYY-MM-DD') la leggerebbe in UTC.) */
  function parseISODate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  /** true se `value` è una data reale nel formato 'YYYY-MM-DD' (rifiuta, per esempio, il 30 febbraio). */
  function isISODate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    return toISODate(parseISODate(value)) === value;
  }

  /** true se `value` è un orario 'HH:MM' valido (00:00–23:59). */
  function isTime(value) {
    return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  }

  /** Sposta una data di `days` giorni (anche negativi). Corretto anche nei giorni del cambio d'ora. */
  function addDays(iso, days) {
    const date = parseISODate(iso);
    date.setDate(date.getDate() + days);
    return toISODate(date);
  }

  /** Giorni da `fromIso` a `toIso` (positivo se `toIso` viene dopo). Calcolato in UTC, così il cambio d'ora non conta. */
  function daysBetween(fromIso, toIso) {
    const utc = iso => {
      const [y, m, d] = iso.split('-').map(Number);
      return Date.UTC(y, m - 1, d);
    };
    return Math.round((utc(toIso) - utc(fromIso)) / DAY_MS);
  }

  /** 45 → "45 min", 60 → "1 h", 135 → "2 h 15 min". */
  function formatDuration(minutes) {
    const total = Math.max(0, Math.round(minutes));
    if (total < 60) return total + ' min';
    const hours = Math.floor(total / 60);
    const rest = total % 60;
    return rest ? hours + ' h ' + rest + ' min' : hours + ' h';
  }

  /** Una data in breve, "mar 3 nov" (con l'anno, se non è quello di oggi). */
  function formatShortDate(iso, today) {
    return (iso.slice(0, 4) === today.slice(0, 4) ? shortDate : shortDateWithYear).format(parseISODate(iso));
  }

  /** Etichetta breve di una data rispetto a oggi: "Oggi", "Domani", "Ieri" oppure "mar 3 nov" (con l'anno, se diverso). */
  function formatDateLabel(iso, today) {
    const diff = daysBetween(today, iso);
    if (diff === 0) return 'Oggi';
    if (diff === 1) return 'Domani';
    if (diff === -1) return 'Ieri';
    return formatShortDate(iso, today);
  }

  /** Date → 'HH:MM' in ora locale. */
  function formatTime(date) {
    return pad2(date.getHours()) + ':' + pad2(date.getMinutes());
  }

  /** Il giorno di un'ora detta o scritta senza un giorno: oggi, o domani se in quel momento (`at`, ms) è già passata. */
  function dayForTime(time, at) {
    const today = todayISO(at);
    return time > formatTime(new Date(at)) ? today : addDays(today, 1);
  }

  /** Un istante (ms) rispetto a oggi: "Oggi alle 10:30", "Ieri alle 21:05", "mar 3 nov alle 08:05" (con l'anno, se diverso). */
  function formatMoment(ms, today) {
    const date = new Date(ms);
    return formatDateLabel(toISODate(date), today) + ' alle ' + formatTime(date);
  }

  /** 12345 → "12.345" (separatore delle migliaia italiano; con 4 cifre di solito non si mette: "1240"). */
  function formatNumber(value) {
    return wholeNumber.format(value);
  }

  function capitalize(text) {
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
  }

  /** Su più righe nessuna comincia con il puntino di « · »: si va a capo dopo. */
  function glueDots(text) {
    return text.replace(/ · /g, '\u00a0· ');
  }

  /** "Giovedì 29 ottobre". */
  function formatLongDate(date) {
    return capitalize(longDate.format(date));
  }

  /** Saluto in base all'ora del giorno. */
  function greeting(date) {
    const hour = date.getHours();
    if (hour >= 5 && hour < 12) return 'Buongiorno';
    if (hour >= 12 && hour < 18) return 'Buon pomeriggio';
    return 'Buonasera';
  }

  /** Id univoco. crypto.randomUUID esiste solo in contesti sicuri (https, localhost): altrimenti si usa un'alternativa. */
  function uid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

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
   * L'impronta di un testo: 16 cifre esadecimali (due FNV-1a a 32 bit con semi diversi), sempre le stesse per lo stesso
   * testo. Non è una protezione: serve a ricavare un id corto e stabile (promemoria, volta dopo di una ripetizione).
   */
  function fingerprint(text) {
    const hex = seed => fnv1a(String(text), seed).toString(16).padStart(8, '0');
    return hex(0x811c9dc5) + hex(0x050c5d1f);
  }

  Aura.utils = {
    DAY_MS,
    toISODate,
    todayISO,
    parseISODate,
    isISODate,
    isTime,
    addDays,
    daysBetween,
    formatDuration,
    formatShortDate,
    formatDateLabel,
    formatTime,
    dayForTime,
    formatMoment,
    formatLongDate,
    formatNumber,
    capitalize,
    glueDots,
    greeting,
    uid,
    fnv1a,
    fingerprint
  };
})(window.Aura = window.Aura || {});
