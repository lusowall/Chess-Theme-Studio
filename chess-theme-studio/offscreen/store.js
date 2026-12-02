/* Offscreen document: it has no access to chrome.storage (only to chrome.runtime). Its reads and writes go through the
   service worker (CX_STORE message), in the same shape as chrome.storage.local: the library and the cards use it as is. */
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
