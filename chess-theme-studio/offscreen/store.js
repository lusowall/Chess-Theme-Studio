/* Document hors écran : il n'a pas accès à chrome.storage (seulement à chrome.runtime). Ses lectures et écritures passent par le
   service worker (message CX_STORE), sous la même forme que chrome.storage.local : la bibliothèque et les cartes s'en servent telles quelles. */
(function (root) {
  'use strict';
  const CX = (root.CX = root.CX || {});
  const call = (op, arg) => new Promise((res, rej) => {
    root.chrome.runtime.sendMessage({ type: 'CX_STORE', op, arg }, (r) => { const e = root.chrome.runtime.lastError; if (e) rej(new Error(e.message)); else res(r); });
  });
  CX.storeOverride = {
    get(k, cb) { const p = call('get', k == null ? null : k).then((r) => r || {}); if (cb) p.then(cb, () => cb({})); return p; },
    set(o, cb) { const p = call('set', o); if (cb) p.then(() => cb(), () => cb()); return p; },
    remove(k, cb) { const p = call('remove', k); if (cb) p.then(() => cb(), () => cb()); return p; }
  };
})(globalThis);
