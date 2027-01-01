/*
 * Aura Tasks — service worker: apre l'app dalla copia che sta sul dispositivo e mostra le notifiche dei promemoria che
 * arrivano dal server di Aura.
 * I file dell'app (APP_FILES) arrivano dalla copia completa di questa versione: Aura si apre subito, con qualunque rete e
 * anche senza, e mai con file di due versioni insieme. La versione nuova la cercano il browser e js/app.js a ogni apertura.
 * Tutto il resto, le pagine di prova e l'app sul computer di chi ci lavora (localhost) chiedono prima al sito, e usano la
 * copia se non risponde. Specifica in docs/apertura.md (P-019, passo 19.2).
 */
'use strict';

// Se cambia un file dell'app: «node .github/scripts/versione.mjs 90» scrive il numero nuovo qui, in index.html e in
// js/update.js (la pagina confronta il suo con le cache), e le impronte. Un file nuovo si aggiunge qui con '': l'impronta
// la mette lui. Lo controlla la CI.
const CACHE_VERSION = 'aura-tasks-v97';
// Ogni file con la sua impronta: una copia che non corrisponde non si usa, e un aggiornamento scarica solo i file cambiati.
const APP_FILES = {
  './index.html': 'sha256-1FFSJiIPlh96JWbkx5qvkg/p8jO4hUM7VX2ANFUM2aI=',
  './manifest.webmanifest': 'sha256-A7LX+IOFRrL9XhZMT+fTPdXsjEzY6Pmp9MbD7z1hWbA=',
  './css/style.css': 'sha256-ISGn9HJNN9ZLMOFjsfKh2OmbdkFquyWEwmH7AGIljDU=',
  './css/pc.css': 'sha256-b+4FHQzGv/8VfCtMO06Hi84kRD2Th4MVzG/+GUI6yCM=',
  './css/contrast.css': 'sha256-NwmGVWU5YV5zk44PCRNCYsDFrCGrtAiqrpt99AQoXrg=',
  './js/theme.js': 'sha256-PzbxX3n+OfgBN3fxgKEqUfaRCKCtHKq2UXTNO6C7wJ0=',
  './js/utils.js': 'sha256-A8cQNlLxtAntlEqAdaVvBuXlCzmEK/2XyFjHLZbYVO4=',
  './js/repeat.js': 'sha256-GSGDpoS2orc9Xp7xF3cIWGE6bKNHum1Ogc4u1o0IlLQ=',
  './js/steps.js': 'sha256-Xb0QeoTnEYkwSVrecyN7YQWjw3vzdzy0HGzdfwCnwDQ=',
  './js/note.js': 'sha256-nt10WTzaSXobCTztS/YeHn5YJosz0RM4ldHdts8aqBQ=',
  './js/lists.js': 'sha256-6Z1hbx7sLUHWlnqp4rsZagHLTsjbcRc0Avj4DBs1pwM=',
  './js/deadline.js': 'sha256-YxLbtBJknAYro9qSQSlQJfbVDmPf/ihRKVX9R0atufo=',
  './js/vacation.js': 'sha256-X092ALOM5c3YJ6SWN1nIGZEEMI2VHb8hmHeHkFvikhQ=',
  './js/tasks.js': 'sha256-8zKzqSj+0hTebASDyj8oQsyRDp5NnWbuyXe2qTUgxq4=',
  './js/checklist.js': 'sha256-xiQnF4gTZP2ACrCS2Y3t765OnzsHiE1iECZsjf3+osc=',
  './js/aisles.js': 'sha256-dA/U3hLHuiNHYVR1qEXd7hAEMqscZLLuKRzxHtoynJg=',
  './js/nlp.js': 'sha256-uMQ4Hy4Ka3/YKWZoxjTeJhpDSPpJ9+1I8ALvZCjYmr0=',
  './js/away.js': 'sha256-qeLn/vgTd+UG5HUkAK2pm13UqFEZS9DF+TR60OqPOnE=',
  './js/usual.js': 'sha256-QhZFq25UgxQCyO2BvKD6FEkPkXX86p2lJGHpysfbywc=',
  './js/spoken.js': 'sha256-r63T+4eK0wMVdyqrmDjr+S6SoXrFyaefolEaoS2i05A=',
  './js/phrase.js': 'sha256-ll3xhMBFumJxNtCJg8K5RQqvt9GK//QuBzKEsbSIFmU=',
  './js/recall.js': 'sha256-UzRbtT9fLBs5K3EJOyaf7U89CMCw/gSlOO9KLlGqbUY=',
  './js/many.js': 'sha256-+ehuXBj0THzPBmy4xsK781TrfGaFO9DhURrSKy6vrnI=',
  './js/draft.js': 'sha256-vuGpS9nQQ1100Ipe2rzhgZIyTbL7GQYeTbSrZ3l3zEw=',
  './js/points.js': 'sha256-xewNB0CW+cEyIqZk56fkFlKDyCwfdi8SoSTzlXeDzCQ=',
  './js/focus.js': 'sha256-gudXKOMhHwkV2/2fUpkj1+Q3Kg+VEreVciVRKfxgiXg=',
  './js/challenges.js': 'sha256-14FpF8PzBvrPTzwuHCx3VG/T/X4hJEsrxb/s/8Hb0QI=',
  './js/suggest.js': 'sha256-9yX7XDSMfHpZLLefj5DpVFRv/OZSOKLlKw2RBHUg4ms=',
  './js/assistant.js': 'sha256-Obc2DZL02qQM+JCcff4day32praVCMUq2eW3767KUA0=',
  './js/voice.js': 'sha256-ov1Z9rCuHj0kdDv+tsVyK0AYnHboleE1c71TaFyO52A=',
  './js/avatar.js': 'sha256-pRxfYj6Xb/vp+pBJ3ijZ7r108vvKIWSLPZXh5NEDmDk=',
  './js/agenda.js': 'sha256-Ig49c1bGC1HxiXCh+wb/QHTzBUMvU2tFhmUkwl09IWA=',
  './js/later.js': 'sha256-rCHBlS6/sb7rvhpwNHerFSn50OOjJFbn85n1dOMF8tM=',
  './js/organize.js': 'sha256-gRAZKjPSGn3qhZm7J5ze6es71XB8veud3z9aMn2Q5A8=',
  './js/catchup.js': 'sha256-i3E8v1QBXj/Mv+SQ4g9dTIFYQ2GZ+4dbSITA/AupbT0=',
  './js/order.js': 'sha256-7OIdPSaKiKzZ/ya81zOLXhJ/lDz4BnaxeLKgtVb0ac4=',
  './js/planner.js': 'sha256-x7BEWll1BkElVOmZt+EhcAZE8qxY81IbxytCUX3dXs0=',
  './js/pick.js': 'sha256-oVMLEmpLbXTJLp5aB9/tIp5ivobvLGkUNsCy849obWk=',
  './js/send.js': 'sha256-UcBvz2l/lEhjmjsZHpJ7AJeiEyWEheoySjVbY8uyJmU=',
  './js/search.js': 'sha256-i6l/Ow11y291zOETuEw7aY0WaPRMUQ+dXC1of+hxdpk=',
  './js/bin.js': 'sha256-tLDd+JWAP+WCSylh5a3kffych1mTp+XLAqvEnlbmGIY=',
  './js/guide.js': 'sha256-xsVXkebGGqaAsGvq4tzMOZbULyfGOBzrVgaz7kXDhb8=',
  './js/ask.js': 'sha256-A7rfDzk/QHZDU+SoYLnfN6YMGR4QhB7y3aHTjYzE7Rc=',
  './js/news.js': 'sha256-ymkhLubm5pzrVMA/uUxAgJGuiNIwcoG8ughoumriu4c=',
  './js/motivation.js': 'sha256-mIAldQORkuW2Dpd285xRKjAj5CoJfxzrLF5pMlWtbSA=',
  './js/habits.js': 'sha256-a64DlFapemDyhBO8C5wsxNgnI6ft2ijK0IkNzzGHm8Y=',
  './js/weeks.js': 'sha256-GMXbEcceTuOtruuI2JjazA7x4dsLrUUYwh5gVxMprtI=',
  './js/year.js': 'sha256-5F/tcw7e/p3cutA9UpklBoFMpRg2sRqjVJ/ZndnlJK0=',
  './js/picture.js': 'sha256-oK8h7Wz5mlfzwNFc0Mt0hGlKHYS1AYLiplrpL1ftrNA=',
  './js/history.js': 'sha256-7jR/sz/Kwbg1bcQsPFndDFPfFIUroMZYxox22WgJVPg=',
  './js/rewards.js': 'sha256-J+Iv2bmjfFnLTwthWma6okxpLbnWo8ivoVZX2zulhcA=',
  './js/shop.js': 'sha256-Tb4JSFOYU2bCr7xFeLpoOMjXlsX/bzk/Xi6djwQbLsA=',
  './js/music.js': 'sha256-usBJ7uTAtEXPEdQewHrq15dgS+fzNpYuIr5qqhGSnpA=',
  './js/sound.js': 'sha256-kG0U7Lva+m6BaGXszF8R+PEw3cXyM7MH8vK80FLXTCc=',
  './js/sound-worker.js': 'sha256-ufrvl+QMqmXf1O6xicsq8lzr4Op4rYoBoGfyFLOJnY0=',
  './js/swipe.js': 'sha256-FFA+trEglt0RGYbpN1BwEETQ/FTxd0nfLtJ8yE7Cv/A=',
  './js/storage.js': 'sha256-xZB+R2AwA9i17sEWnWiTSXhsJa43bmeORTNHrZxX6mY=',
  './js/reminders.js': 'sha256-PQ/yBd+RUlp8JTmCoutXWtM23WST9M3pySewg9rVSU4=',
  './js/morning.js': 'sha256-IPC9sUOiIW0ppXqEKxsfpUhgHvW1i8ykfJYE+JXXNrQ=',
  './js/due-notice.js': 'sha256-VIeX3OAIZuYg9C+0k6/cHJaM5C1WNEC8DJQcRWBHoeY=',
  './js/remote.js': 'sha256-J4RrjI5t9gSb688Rnx7JREFrRV1r/upb/1vm8JkGtx4=',
  './js/account.js': 'sha256-jxGjbWFaNacsbtrFrSFDaf4KF3XB2u54Zdy0UL8OGMw=',
  './js/sync.js': 'sha256-JPAXpL9+/2UNuDP0VCjcb53hD9OLa6V2XmIQmjLh76s=',
  './js/motion.js': 'sha256-QAQTMCB7CeBZ/+XKT0QsAJaSCxsP7OWuYBrgR9SwL8c=',
  './js/awake.js': 'sha256-GxwLZEC92GvH/FOiAKSKOqibW062ycoxeZNTf9sKkJs=',
  './js/hold.js': 'sha256-jSAPga5i1nGPXO7fM/QfTRrJ5W34Av58M84g9uYFR3I=',
  './js/computer.js': 'sha256-wcgBu+WgtJv9hheaQKnrZIdK7dOOQOtv4BimVqi9/Xk=',
  './js/settings.js': 'sha256-MZU0qqSQThVyww67jSu9w4i4KJw0d0g/hG54CXiqXlQ=',
  './js/claude.js': 'sha256-hRlL+4sKOpG7q6ZQIZxNnEnioicUZhpudbx6HizG1CE=',
  './js/update.js': 'sha256-J0Opyq9oiPRj5W+Sn+a6d38nQSvbzHHxRClnCxlPwQE=',
  './js/ui-focus.js': 'sha256-oOr9z8yw7Dog+ueWYdNCtL06nL4CGfPi3cdwOnAunt4=',
  './js/ui-voice.js': 'sha256-SbURQbOKIUhBbGlAwyMStmpT5KKG5PNUGRhy2JkrwaU=',
  './js/ui-assistant.js': 'sha256-YIHETUm0zFpxG1Nfr+6Z2eQ4GkREY6oAaNmvMJcchxY=',
  './js/ui-avatar.js': 'sha256-xrc7RWfkTVM3JJnw9+/zU6CYCawjMyOFml9K6s82pLc=',
  './js/ui-settings.js': 'sha256-4ZI/ZogIHO57KVS0e2yDwEaLA+jndX9hm6/qADTf7Fw=',
  './js/ui-claude.js': 'sha256-AH9EiLAvJWbOuM3c6bWywfSEJnf6R5GsUA4yWvpAajc=',
  './js/ui-account.js': 'sha256-Iu1NRSQbGkU2ZpPVYToRqP0s+aI/K1FQRx63N/z8IVo=',
  './js/ui-sync.js': 'sha256-fs9hoEYlf5nKHQ8pu80vIrrQtpmhBplo3QRfh3t+Zlc=',
  './js/ui-computer.js': 'sha256-/9+wcCVvQLCLPy09OlUA777kcR7ln2rnkHHmBLNdQxg=',
  './js/ui-order.js': 'sha256-YVJ2vv5Y/q0OuECr1y2792Uxy+RSXfdq+AQQZZpWhuI=',
  './js/ui-drag.js': 'sha256-1qCDxPsJz4FUXqW97pDNs8cPBWFmGXwjct9PNe8PPpo=',
  './js/ui-organize.js': 'sha256-ibcCYGJwBl0xOoZ6r0x71B2XKO8tPwrPiDW3TLQbhLY=',
  './js/ui-agenda.js': 'sha256-SoN+bW7IIlfyB6B/23cr2vYSGKO87bGNvwxD4/l3zvw=',
  './js/ui-days.js': 'sha256-FkTyc0qzGmbgB9wfAZq+14xlKSuluaumFtYOUhG0XjE=',
  './js/ui-catchup.js': 'sha256-R6rh2aWE/4J2M3WCv3Elui9N4aDv0ZFsz+6S1TwiCQc=',
  './js/ui-pick.js': 'sha256-6HMRFxIP+rHMQu5yBToe5AstdgbZ4BumrO+4P6gWt7U=',
  './js/ui-motivation.js': 'sha256-OO1oAWBZKjLcN6QB8FuV8OuRu+TKdOu47QXqoUO3MyE=',
  './js/ui-habits.js': 'sha256-irx9Ilh6z92bZb+GtD+nH04SFQLbQXgfYN3O4ulqpnU=',
  './js/ui-weeks.js': 'sha256-SkHJqkxN+oVlqV+ybQAe1ycp57FQSXePy0hO4DXCoKo=',
  './js/ui-year.js': 'sha256-G5fvLktArqD4e4cPkty7wfTHtjSGZzFYFCAZM8WcKFw=',
  './js/ui-picture.js': 'sha256-HlGlX1aMwdt5T1XWxJP8+a27/+sHlO6z05L1l/wk2EA=',
  './js/ui-vacation.js': 'sha256-6dwy6SNlUP9B833W4Al3g1pV4vr3Kw0n82Qg/LTMEfs=',
  './js/ui-bin.js': 'sha256-fI75DWofvJNXTGAFQgDelntJWa5xwrmpclKSxbTIy1A=',
  './js/ui-history.js': 'sha256-snvix0QPo3m9FN1n+6bsfXr336imHDLXiKy8AxRN+Mc=',
  './js/ui-rewards.js': 'sha256-RMrnGqOL9nMGXqOtJHfQH7+sSFkwSF1ZMD5Zx8+pUhc=',
  './js/ui-challenges.js': 'sha256-9x5UH/pyvQoZBUBf97xaj+1GLnY200Uu9d8Mdvu3QPI=',
  './js/ui-shop.js': 'sha256-qvCSiUdCsXKTfPgWTlx78VYVILDfeCJNpjpVCg2+ki0=',
  './js/ui-music.js': 'sha256-0QkzTs7hkghT7asdBd4Lg0fCZA3M+DQr/OIQZUiN1ac=',
  './js/ui-sound.js': 'sha256-6RAHTMmLgD4dQEMflI9GRhPhEAqoQGaT1smo1mesd1M=',
  './js/ui-swipe.js': 'sha256-cGzY7Ag0m6/oxmjYOQnQEu/2oDHzH258J12+31RcliU=',
  './js/ui-note.js': 'sha256-vcnUW8IxjgKVUnm7/DuczdBIHwZwYjD9NiFxRRWdB7I=',
  './js/ui-steps.js': 'sha256-IrHAZ6ondmGtg0GtgV/7M8SOlq3SnYPBVQJ7/MS9HZg=',
  './js/ui-folds.js': 'sha256-z0sqvDFFeX4xBiy3IwOtFUI8uygEFdQIOzAblw7X1X0=',
  './js/ui-deadline.js': 'sha256-jGp48iU+PKFe46mRnxMInZXuMm6W5dYDMu4ddHKFIgM=',
  './js/ui-repeat-end.js': 'sha256-TPFlSHd61VbwmG2ukNlgVFdc080cax4YLuDD/icgM3A=',
  './js/ui-recall.js': 'sha256-k974uOKiSk1zs5TNCCwiVVbxNJD8YloxQULwY/CLa7M=',
  './js/ui-many.js': 'sha256-BG+E2/fnC/9oJLWHTSKPJQeJkB1VEtrPcLB9AsrVnzQ=',
  './js/ui-draft.js': 'sha256-MaXank4f2nOZVblfoRV2otlIED4oRQNen3CM6iz2qaA=',
  './js/ui-send.js': 'sha256-aqRbYDiKUhoQdlWD+PDz75erSR7G/sjN2ZjHplABSew=',
  './js/ui-lists.js': 'sha256-+o/oeuCzitMWW3SpcpDZOjFXxuItW6vefKGq2ylr6Ls=',
  './js/ui-list-filter.js': 'sha256-qoRcxN+TU1Az4fV+7aajF2/YbxriqyTGj7LrTIdHUUg=',
  './js/ui-usual.js': 'sha256-iBg2BLvUcM+AVldxk4lSK5zMU/8ZilUIb9fgb3EMPUI=',
  './js/ui-checklist.js': 'sha256-Uxsb0rwqWDqQ3WOJ53bZtSQTnTQP+cFbX4+4UFMFiSw=',
  './js/ui-search.js': 'sha256-3cxRFgXuHNbh5oWQykHtGmE6qTryRP8MAERn4s5bAgU=',
  './js/ui-guide.js': 'sha256-PLb72NxiC8qLkC//eyCdbs0/w9SpcBAv0uofr33cbs4=',
  './js/app.js': 'sha256-AtAoOCHxqbYTpb4+rgPSTqjbq8mY7SU0Mvq7GkPa2p4=',
  './images/empty-focus.webp': 'sha256-CGX6eKNqqJew/haF4tWLJBccN8/3NqF5dyw1g4xu3NE=',
  './images/suggest-none.webp': 'sha256-x/v4ffrL6Qo29qy65GkT7MNKT5RYUSgB1NMwgG/+Ji0=',
  './images/level-1-spark.webp': 'sha256-GPVuIPnJ2munnMHPHZefcfnCkGIcUe56Re9R+P28UVk=',
  './images/level-2-flame.webp': 'sha256-2hc4QcROpMC0fWDjMWP2ZBjmtRzy9cMZdjaPZLLMBm4=',
  './images/level-3-glow.webp': 'sha256-CKT30htg1S0gcBa4fZISWgNCeTo5DbRg34IHHy6vfmY=',
  './images/level-5-comet.webp': 'sha256-U4+d6lEYio3OjFO4F7h4IcIU1r04oBvvkZZBrAGj7KM=',
  './images/level-6-constellation.webp': 'sha256-AyoYlNK4QSpCxIlqk1xpYh6aPIIQAKrwyvmpYCp9Wlo=',
  './images/level-7-aurora.webp': 'sha256-Ef0TveA18OEGALo3aUpLjCB5f0NSoXp/v4fLTI5q9as=',
  './icons/icon.svg': 'sha256-BvR9MuZgTVQb01eeZPuxtlU7sCDn0g78bOeaDfggXJs=',
  './icons/icon-192.png': 'sha256-BYfiHq/GIF4M9WxRhWmrIdOMsoDT0ChWOwBiWfrFrhU=',
  './icons/icon-512.png': 'sha256-MQj+Z11242Z9wiGfTo+inBHfftYlE/eaP8GWAXyT2ac=',
  './icons/icon-maskable-512.png': 'sha256-G+gflHCpKtWAFRBsAm6LpKfO+dscYaA6CuOyt52GaTs=',
  './icons/apple-touch-icon.png': 'sha256-G1Fxx1hAI4jvbDr5JHDbdbJYWpoETTx3lwLMhTAzAEk=',
  './icons/shortcut-new.png': 'sha256-PMGSJD08GqDlPu/fApbiBnc/DkIFoXN9DmlGJLmQ2TM=',
  './icons/shortcut-search.png': 'sha256-FZEK1SY1TVmbmTEKC9ZKjMZxOb70Pw3ZI23s98N8kmw=',
  './icons/shortcut-agenda.png': 'sha256-J1odRzaxBWfFiFYy0e9NqJM+u0jrtDgLzNyn0Z4nr8E='
};
const PAGE = './index.html';
const NETWORK_TIMEOUT_MS = 3000;

/* ---------- La copia sul dispositivo ---------- */

self.addEventListener('install', event => {
  event.waitUntil(fillCopy().then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(otherVersions()
    .then(names => Promise.all(names.map(name => caches.delete(name))))
    .then(() => self.clients.claim()));
});

// Ogni tanto Chromium perde lo skipWaiting() di sopra, e la versione nuova resterebbe in attesa: glielo ricorda la pagina
// (remindWaiting in js/app.js).
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'take-over') self.skipWaiting();
});

/** Le cache delle altre versioni di Aura. */
const otherVersions = () => caches.keys().then(names => names.filter(name => name.startsWith('aura-tasks-') && name !== CACHE_VERSION));

/** L'indirizzo di un file nella copia: con l'impronta, così in quella di un'altra versione si riconosce se è lo stesso file. */
const copyOf = name => name + '?' + encodeURIComponent(APP_FILES[name]);

/**
 * La copia completa di questa versione. I file uguali a quelli della versione di prima si prendono da lei, gli altri si
 * scaricano. Se ne manca anche uno solo questa versione non si installa e resta quella di prima; al controllo dopo si
 * riparte da quelli già presi.
 */
async function fillCopy() {
  const copies = await Promise.all([CACHE_VERSION].concat(await otherVersions()).map(name => caches.open(name)));
  await Promise.all(Object.keys(APP_FILES).map(async name => {
    for (const copy of copies) {
      const kept = await copy.match(copyOf(name), { ignoreVary: true });
      if (kept) return copy === copies[0] ? undefined : copies[0].put(copyOf(name), kept);
    }
    return copies[0].put(copyOf(name), await download(name));
  }));
}

/**
 * Un file dal sito, con l'impronta giusta: la controlla il browser (`integrity`). Subito dopo una pubblicazione un nodo della
 * rete può avere ancora il file di prima: allora si chiede a un indirizzo mai usato, di cui nessuno ha una copia. Se
 * l'impronta non torna neanche così, ma sul sito c'è ancora questa versione, il file si prende com'è: una rete che ritocca
 * le pagine non deve fermare gli aggiornamenti per sempre.
 */
async function download(name) {
  const get = (url, integrity) => fetch(new Request(url, { cache: 'reload', integrity }))
    .then(response => (response.ok && !response.redirected ? response : null)).catch(() => null);
  const response = await get(name, APP_FILES[name]) || await get(copyOf(name), APP_FILES[name]) ||
    (await isPublished() ? await get(copyOf(name), '') : null);
  if (!response) throw new Error('Non arriva ' + name);
  return response;
}

/** Rifà la copia, una volta sola anche se mancano tanti file. Senza rete, o con un'altra versione sul sito, resta com'è. */
let repairing = null;
function repair() {
  repairing = repairing || fillCopy().catch(() => {}).then(() => { repairing = null; });
  return repairing;
}

/** true se sul sito c'è ancora questa versione, e non una uscita mentre si scaricava. */
const isPublished = () => fetch('./sw.js?' + Date.now(), { cache: 'reload' })
  .then(response => response.text()).then(text => text.includes('\'' + CACHE_VERSION + '\'')).catch(() => false);

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(new URL(self.registration.scope).origin + '/')) return;

  const name = appFile(request);
  if (name) {
    const copy = fromCopy(name);
    event.respondWith(copy.then(file => file || fetch(siteRequest(request))));
    event.waitUntil(copy.then(file => (file ? undefined : repair()))); // la copia non c'è più: si rifà, per la prossima volta
    return;
  }
  const asked = siteRequest(request);
  // "no-cache" chiede conferma al server: dopo un aggiornamento non arrivano file vecchi dalla cache HTTP.
  const network = fetch(asked, { cache: 'no-cache' });
  // Prima si registra la copia in cache (così la risposta viene duplicata prima che la pagina la legga)…
  event.waitUntil(saveCopy(asked, network));
  // …poi si risponde: rete se arriva in tempo, altrimenti cache.
  event.respondWith(respond(request, network));
});

/**
 * Il nome in APP_FILES di quello che chiede l'app, che arriva dalla copia; null per il resto, che si chiede prima al sito.
 * Le pagine di prova (tests/ e prove/) usano gli stessi file, ma vogliono quelli pubblicati adesso; chi lavora all'app sul suo
 * computer vuole quelli che ha appena scritto.
 */
function appFile(request) {
  const scope = new URL(self.registration.scope);
  if (['localhost', '127.0.0.1', '[::1]'].includes(scope.hostname)) return null;
  if (isAppPage(request)) return PAGE;
  if (['tests/', 'prove/'].some(folder => request.referrer.startsWith(scope.href + folder))) return null;
  const { origin, pathname } = new URL(request.url);
  const name = './' + (origin + pathname).slice(scope.href.length);
  return Object.prototype.hasOwnProperty.call(APP_FILES, name) ? name : null;
}

/** Il file dalla copia di questa versione. undefined se non c'è, o se il browser non la fa leggere: allora si chiede al sito. */
const fromCopy = name => caches.open(CACHE_VERSION).then(cache => cache.match(copyOf(name), { ignoreVary: true })).catch(() => undefined);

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
      (isAppPage(request) ? await cache.match(PAGE, { ignoreSearch: true }) : undefined);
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
const NOTICE_NAME = /--(?:[23]|[23]?g\d{8}|dopo\d{1,3}|fine|2?scade\d{8}(?:\d{4})?)$/;
const AFTER_NAME = /--dopo\d{1,3}$/;
const AFTER_BODY = 'In programma dalle ';

// Più di un'ora prima (P-011, passo 11.3) il server scrive solo «Alle 10:00». Il nome dell'avviso porta il giorno
// dell'attività («aura-<id>--g20261230»), e qui la riga diventa «Domani alle 10:00», «Oggi alle 10:00» oppure, a ore
// tonde e vicine, «Tra 2 ore, alle 10:00». Le righe con i minuti («Tra 40 minuti, alle 10:00») restano come sono.
const FAR_NAME = /--[23]?g(\d{4})(\d{2})(\d{2})$/;
const FAR_BODY = /^Alle (\d{2}):(\d{2})$/;

// L'avviso di una scadenza (P-021, passo 21.1): il nome porta l'ultimo giorno, e l'ora se ce n'è una («aura-<id>--scade20270115»,
// «…--2scade20270115», «…--scade202701151200»). Dal server la riga arriva con l'ora dell'avviso: qui diventa «Scade domani»,
// «Scade oggi» o «Scade domani alle 12:00», giusta anche se il telefono era spento ed è arrivata la mattina dopo.
const DUE_NAME = /--2?scade(\d{4})(\d{2})(\d{2})(?:(\d{2})(\d{2}))?$/;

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
  const due = typeof tag === 'string' ? DUE_NAME.exec(tag) : null;
  let body = message.body || '';
  if (focusEnd) {
    body = String(message.title).startsWith(BREAK_TITLE) ? BREAK_BODY : FOCUS_BODY;
  } else if (typeof tag === 'string' && AFTER_NAME.test(tag)) {
    const time = /(\d{2}:\d{2})$/.exec(body);
    if (time) body = AFTER_BODY + time[1];
  } else if (due) {
    body = dueBody(due, new Date());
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

/** «Scade domani», «Scade oggi alle 12:00»: `due` è quello che DUE_NAME trova nel tag. Un altro giorno si dice per intero. */
function dueBody(due, now) {
  const day = new Date(Number(due[1]), Number(due[2]) - 1, Number(due[3]));
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const when = localDay(day) === localDay(now) ? 'oggi' : localDay(day) === localDay(tomorrow) ? 'domani'
    : new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }).format(day);
  return 'Scade ' + when + (due[4] ? ' alle ' + due[4] + ':' + due[5] : '');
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
