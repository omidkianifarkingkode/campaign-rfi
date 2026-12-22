import { answeredCount, filled, marked } from './answers.js';

export const byId = id => document.getElementById(id);
export const fa = value => String(value).replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[digit]);
export const count = (questions, state) => fa(answeredCount(questions, state)) + ' از ' + fa(questions.length);
export const sectionTitle = section => fa(section.id) + '  ' + section.title;
export const status = (answer, q) => {
  const response = filled(answer, q) ? 'دارای پاسخ' : 'بی‌پاسخ';
  return marked(answer, q) ? response + ' · نیاز به بررسی' : response;
};

export function el(tag, className = '', ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

export function link(id, className, ...children) {
  const anchor = el('a', className, ...children);
  anchor.href = '#' + id;
  return anchor;
}

const paths = {
  book: 'M12 6C8 3 5 4 2 4v15c3 0 6-1 10 2 4-3 7-2 10-2V4c-3 0-6-1-10 2v15',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6M8 12h8m-8 4h6',
  list: 'M10 6h11M10 12h11M10 18h11M3 5l1 1 2-2M3 11l1 1 2-2M3 17l1 1 2-2',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9.1 9a3 3 0 1 1 4.5 2.6C12 12.5 12 13 12 14m0 3h.01',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  print: 'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v8H6zM17 11.5h1',
  menu: 'M3 6h18M3 12h18M3 18h18',
  save: 'M7 18H6a5 5 0 1 1 .8-10A7 7 0 0 1 20 10a4 4 0 0 1-1 8h-1M9 15l3 3 5-6',
  close: 'M5 5l14 14M5 19 19 5',
  left: 'M20 12H4m7-7-7 7 7 7',
  right: 'M4 12h16m-7-7 7 7-7 7',
  down: 'M12 4v16m-7-7 7 7 7-7',
  up: 'M12 20V4m-7 7 7-7 7 7',
  layers: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  check: 'M22 12a10 10 0 1 1-5-8.66M8 11l4 4L21 5',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0M16 16l5 5'
};

export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('icon');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', paths[name]);
  svg.append(path);
  return svg;
}

export function badge(answer, q) {
  const type = marked(answer, q) ? 'review' : filled(answer, q) ? 'done' : '';
  return el('span', 'badge ' + type, status(answer, q));
}

export function listLink(q, answer, compact = false) {
  const node = link(q.id, 'list-link', el('bdi', 'qid', q.id), el('span', '', q.short));
  if (compact) {
    node.title = status(answer, q);
    node.append(el('span', 'mark', marked(answer, q) ? '◆' : filled(answer, q) ? '✓' : ''));
  } else {
    node.append(badge(answer, q), icon('left'));
  }
  return node;
}
