/* Pastilles de classification (SVG) : même principe que chess.com — rond coloré + symbole. */
(function (root) {
  'use strict';
  const R = (root.CXReview = root.CXReview || {});
  const txt = (s, fs, fill, y) => `<text x="12" y="${y || 16.6}" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="${fs}" fill="${fill || '#fff'}">${s}</text>`;
  const G = {
    superBrilliant: txt('!!', 12.5),
    brilliant: txt('!!', 13),
    great: txt('!', 15, '#fff', 17.2),
    best: '<polygon points="12,5.3 14.2,9.9 19.2,10.5 15.5,13.9 16.5,18.9 12,16.4 7.5,18.9 8.5,13.9 4.8,10.5 9.8,9.9" fill="#fff"/>',
    excellent: '<g transform="translate(5.2 5) scale(.58)"><path fill="#fff" d="M1 21h4V9H1v12zm22-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z"/></g>',
    good: '<path d="M7.2 12.6l3.2 3.2 6.6-6.9" fill="none" stroke="#fff" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/>',
    book: '<g transform="translate(5.6 5.2) scale(.55)"><path fill="#fff" d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z"/></g>',
    inaccuracy: txt('?!', 12.5, '#4b3b00'),
    mistake: txt('?', 15.5, '#fff', 17.2),
    miss: '<path d="M8 8l8 8M16 8l-8 8" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>',
    blunder: txt('??', 13),
    forced: '<path d="M6.5 12h10M13 8l4 4-4 4" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'
  };
  /* size en px (ou '100%') */
  R.icon = function (cls, size) {
    const col = R.COLORS[cls] || '#888', sz = size || 20;
    const bg = cls === 'superBrilliant'
      ? `<circle cx="12" cy="12" r="11.4" fill="#f2b705"/><circle cx="12" cy="12" r="8.9" fill="#1baca6" stroke="#fff3b0" stroke-width="1.1"/>`
      : `<circle cx="12" cy="12" r="11.4" fill="${col}"/>`;
    return `<svg class="cxi cxi-${cls}" viewBox="0 0 24 24" width="${sz}" height="${sz}" aria-hidden="true">${bg}${G[cls] || ''}</svg>`;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = R;
})(typeof globalThis !== 'undefined' ? globalThis : this);
