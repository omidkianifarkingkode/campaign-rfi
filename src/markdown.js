import MarkdownIt from 'markdown-it';
import { questionId, numberOf } from './content.js';
import { latinDigits } from './filters.js';
import { byId, el, fa, icon, link } from './ui.js';

const parser = new MarkdownIt({ html: false, linkify: false, typographer: false })
  .disable(['link', 'image', 'autolink', 'reference']);

export function tableFrame(table) {
  const box = el('div', 'table-frame', table);
  box.tabIndex = 0;
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'جدول ' + table.querySelector('th')?.textContent);
  return box;
}

export function references(model) {
  const known = new Set([...model.questions, ...model.decisions].map(item => item.id));
  const pending = model.sections.filter(s => s.status === 'pending');

  function reference(id, label = id) {
    if (known.has(id)) return link(id, 'ref', label);
    const section = pending.find(s => numberOf(s.from) <= numberOf(id) && numberOf(s.to) >= numberOf(id));
    const span = el('span', 'pending-ref', label);
    if (section) span.title = section.title + ' · در انتظار انتقال';
    return span;
  }

  function inline(text) {
    const fragment = document.createDocumentFragment();
    let offset = 0;
    // Keep compound English names in a single bidirectional isolate.
    const tokens = /(?:Q-|پرسش |سؤال )([0-9۰-۹]+)|پرسش‌های ([0-9۰-۹]+) تا ([0-9۰-۹]+)|[a-zA-Z][\w-]*(?: (?:[\/&] )?(?!Q-\d)[a-zA-Z0-9][\w-]*)*/g;
    for (const match of text.matchAll(tokens)) {
      fragment.append(text.slice(offset, match.index));
      const [token, number, first, last] = match;
      if (number) {
        const node = reference(questionId(Number(latinDigits(number))), token);
        if (token.startsWith('Q-')) node.dir = 'ltr';
        fragment.append(node);
      } else if (first) {
        const from = questionId(Number(latinDigits(first)));
        const to = questionId(Number(latinDigits(last)));
        const section = model.sections.find(s => s.status === 'ready' && s.from === from && s.to === to);
        fragment.append(section ? link(section.id, 'ref', token) : token);
      } else {
        fragment.append(el('bdi', '', token));
      }
      offset = match.index + token.length;
    }
    fragment.append(text.slice(offset));
    return fragment;
  }

  // The range endpoints already have inline links. Expose the ready questions between them too.
  function intermediateLinks(text) {
    const ranges = [...latinDigits(text).matchAll(/Q-(\d+)\s+تا\s+Q-(\d+)/g)];
    if (!ranges.length) return [];
    return model.questions.filter(q => {
      const n = numberOf(q.id);
      return ranges.some(([, first, last]) => Number(first) < n && n < Number(last));
    }).map(q => link(q.id, 'jump', el('bdi', '', q.id), q.short));
  }

  function ranges(cell) {
    const raw = cell.textContent;
    const ids = new Set();
    for (const tokens of latinDigits(raw).matchAll(/(\d+)(?:\s+تا\s+(\d+))?/g)) {
      const first = Number(tokens[1]);
      const last = Number(tokens[2] || first);
      if (!Number.isSafeInteger(last) || last - first > 10000) continue;
      for (let i = first; i <= last; i++) ids.add(questionId(i));
    }
    if (!ids.size) return;
    const ready = [...ids].filter(id => known.has(id));
    const links = el('div', 'range-links', ...ready.map(id => reference(id)));
    if (ready.length < ids.size) {
      links.append(el('small', 'pending', ready.length ? 'سایر موارد در انتظار انتقال' : 'در انتظار انتقال'));
    }
    cell.append(links);
  }

  function topicIndex(table, print) {
    const headings = [...table.tHead.rows[0].cells];
    for (const header of headings) header.scope = 'col';
    table.classList.add('topic-index');
    const body = table.tBodies[0];
    const rows = new Map();
    for (const row of body.rows) {
      const id = latinDigits(row.cells[0].textContent.trim()).match(/^(\d+\.\d+)\.\s+/)?.[1];
      if (id) rows.set(id, row);
      for (const cell of row.cells) cell.dataset.heading = headings[cell.cellIndex].textContent;
      row.cells[2].replaceChildren(el('small', 'pending', 'در انتظار انتقال'));
    }

    // The Markdown supplies the topics. Only the active section owns its link targets.
    const active = new Map(model.ready.map(section => [section.id, section.questions]));
    for (const section of model.sections) {
      const row = rows.get(section.id);
      if (!row) continue;
      body.append(row);
      row.dataset.section = section.id;
      const questions = active.get(section.id);
      if (!questions?.length) continue;
      const groups = [];
      for (const { id } of questions) {
        const n = numberOf(id);
        const last = groups.at(-1);
        if (last && last.end + 1 === n && !section.extraIds?.includes(id)) last.end = n;
        else groups.push({ start: n, end: n });
      }
      const summary = groups.map(({ start, end }) =>
        start === end ? fa(start) : fa(start) + ' تا ' + fa(end)).join(' و ');
      const cell = row.cells[2];
      cell.replaceChildren(el('span', 'question-range', summary));
      if (!print) cell.append(el('div', 'range-links', ...questions.map(q => reference(q.id))));
    }
  }

  function markdown(page, print = false) {
    const body = el('section', 'prose');
    body.innerHTML = parser.render(page.markdown);
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const text of nodes) text.replaceWith(inline(text.data));
    for (const table of body.querySelectorAll('table')) {
      for (const header of table.querySelectorAll('th')) {
        if (/^(پرسش|سؤال)/.test(header.textContent.trim())) {
          if (page.id === 'problem' && header.cellIndex === 2 && header.parentElement.cells.length === 3) {
            topicIndex(table, print);
          } else {
            for (const row of table.tBodies[0]?.rows ?? []) ranges(row.cells[header.cellIndex]);
          }
        }
      }
      const marker = document.createComment('table');
      table.replaceWith(marker);
      marker.replaceWith(tableFrame(table));
    }
    const root = el('div', 'document', body);
    if (page.id === model.start && !print) {
      const title = body.querySelector('h1');
      const lead = title.nextElementSibling;
      const intro = el('div', 'hero-text', title);
      if (lead?.matches('p')) intro.append(lead);
      root.prepend(el('div', 'hero', intro, byId('illustration').content.cloneNode(true)));
      const headings = [...body.querySelectorAll('h2')];
      const last = headings.at(-1);
      if (page.items && last && !last.nextElementSibling) {
        last.classList.add('decisions-title');
        root.append(last);
      }
      body.classList.add('panel', 'overview');
      body.querySelectorAll('h2').forEach((heading, i) => {
        heading.prepend(icon(['layers', 'check', 'clock'][i] || 'file'));
      });
    }
    return root;
  }
  return { reference, inline, intermediateLinks, markdown };
}
