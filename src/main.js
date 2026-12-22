import { browserContent } from './content.js';
import { answeredCount, createStore, marked } from './answers.js';
import { audiences, clearFilters, makeFilter, statuses } from './filters.js';
import { renderer } from './render.js';
import { createRouter } from './router.js';
import { fileActions } from './files.js';
import { byId, count, el, fa, icon, link, listLink, sectionTitle } from './ui.js';

const main = byId('main');
const aside = byId('side');
const menu = byId('menu');
for (const node of document.querySelectorAll('[data-icon]')) node.prepend(icon(node.dataset.icon));
function expand(open) {
  aside.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', open);
}
menu.onclick = () => expand(!aside.classList.contains('open'));

function start(model) {
  const store = createStore(model);
  const render = renderer(model, store);
  const filter = makeFilter(model);
  const overview = model.pages.find(p => p.id === model.start);
  const index = model.pages.at(-1);
  const pages = [...model.pages, ...model.ready];
  const teams = [...new Set(model.questions.flatMap(audiences))];
  const title = page => page.label || sectionTitle(page);
  const nav = byId('links');
  let section;
  let filters = clearFilters();
  let visible = model.questions;
  const router = createRouter(model, draw);
  const showFiles = fileActions(model, store, render, () => ({ filters, visible, section }), () => {
    filters = clearFilters();
    router.show();
  }, saveInfo);

  function saveInfo() {
    byId('save').textContent = store.warning || 'ذخیرهٔ خودکار در همین مرورگر';
    aside.classList.toggle('warning', Boolean(store.warning));
  }
  function progress() {
    byId('numbers').textContent = count(model.questions, store.state);
    const bar = byId('progress');
    bar.max = model.questions.length || 1;
    bar.value = answeredCount(model.questions, store.state);
    const flagged = model.questions.filter(q => marked(store.state.answers[q.id], q)).length;
    byId('progress-detail').textContent = fa(model.questions.length - bar.value) + ' بی‌پاسخ  ·  ' + fa(flagged) + ' نیازمند بررسی';
    saveInfo();
  }

  function navigation(page) {
    expand(false);
    nav.replaceChildren();
    byId('pages').replaceChildren(...pages.map(item => {
      const row = link(item.id, 'page-link');
      if (section && item === index) row.dataset.return = index.id;
      if (item === page) row.setAttribute('aria-current', 'page');
      if (item.questions) row.classList.add('subpage');
      else row.append(icon(item === overview ? 'book' : item === index ? 'list' : 'file'));
      row.append(el('span', '', title(item)));
      return row;
    }));
    progress();
  }

  function activeLink() {
    if (!section) return;
    const current = visible.find(q => byId(q.id)?.getBoundingClientRect().bottom > 110);
    for (const row of nav.children) {
      if (row.hash === '#' + current?.id) row.setAttribute('aria-current', 'location');
      else row.removeAttribute('aria-current');
    }
  }
  window.addEventListener('scroll', activeLink, { passive: true });

  function select(key, label, values) {
    const input = el('select');
    input.id = key;
    input.setAttribute('aria-label', label);
    for (const [value, text] of values) input.add(new Option(text, value));
    input.value = filters[key];
    input.onchange = () => {
      filters[key] = input.value;
      update();
    };
    return input;
  }

  function controls() {
    const search = el('input');
    Object.assign(search, { id: 'search', type: 'search', value: filters.search, placeholder: 'جست‌وجو در پرسش‌ها و گزینه‌ها' });
    search.setAttribute('aria-label', search.placeholder);
    search.oninput = () => {
      filters.search = search.value;
      update();
    };
    const fields = el('div', 'filters', el('label', 'search', icon('search'), search),
      select('team', 'فیلتر بر اساس تیم', [['', 'همهٔ تیم‌ها'], ...teams.map(t => [t, t])]));
    if (!section) {
      fields.append(select('section', 'فیلتر بر اساس بخش', [['', 'همهٔ بخش‌ها'], ...model.ready.map(s => [s.id, title(s)])]));
    }
    fields.append(select('status', 'فیلتر وضعیت', Object.entries(statuses)));
    const reset = el('button', 'plain', 'حذف فیلترها');
    reset.id = 'reset';
    reset.onclick = () => {
      filters = clearFilters();
      for (const input of fields.querySelectorAll('input,select')) input.value = '';
      update();
    };
    const results = el('div');
    results.id = 'results';
    results.setAttribute('role', 'status');
    const list = el('div', section ? 'cards' : 'result-list');
    list.id = 'results-list';
    const panel = el('section', 'panel finder', el('h2', '', 'فهرست پرسش‌ها'), fields,
      el('div', 'spread totals', results, reset));
    if (section) {
      list.append(...section.questions.map(q => render.question(q, edit)));
      main.append(panel, list);
    } else {
      panel.append(list);
      main.append(panel);
    }
    const empty = el('p', 'no-results', 'با این فیلترها سؤالی پیدا نشد. برای دیدن همهٔ سؤال‌ها، فیلترها را حذف کنید.');
    empty.id = 'no-results';
    panel.append(empty);
  }

  function edit(id, answer) {
    store.state.answers[id] = answer;
    store.save();
    progress();
    update(true);
  }

  function update(editing = false) {
    const pool = section?.questions || model.questions;
    const matches = filter(pool, filters, store.state);
    // Keep the entire current view stable through edits until the user reapplies a status filter.
    if (!editing) {
      visible = matches;
      router.remember(filters);
    }
    byId('reset').hidden = !Object.values(filters).some(Boolean);
    byId('no-results').hidden = visible.length > 0;
    const results = byId('results');
    results.textContent = 'نمایش ' + fa(visible.length) + ' از ' + fa(pool.length) +
      ' پرسش  ·  پاسخ در این نما ' + count(visible, store.state);
    if (editing && (matches.length !== visible.length || matches.some((q, i) => q !== visible[i]))) {
      const apply = el('button', 'plain', 'به‌روزرسانی فیلتر');
      apply.onclick = () => update();
      results.append(apply);
    }
    if (!section) {
      byId('results-list').replaceChildren(...visible.map(q => {
        const row = listLink(q, store.state.answers[q.id]);
        row.id = 'result-' + q.id;
        return row;
      }));
      return;
    }
    if (!editing) {
      for (const q of pool) byId(q.id).hidden = !visible.includes(q);
      // Traverse section boundaries only when the view is unfiltered.
      const sequence = Object.values(filters).some(Boolean) ? visible : model.questions;
      const start = sequence.indexOf(visible[0]);
      for (const [i, q] of visible.entries()) {
        const card = byId(q.id);
        card.querySelector('.question-nav')?.remove();
        const row = el('nav', 'spread question-nav');
        row.setAttribute('aria-label', 'پیمایش پرسش‌ها');
        const prev = sequence[start + i - 1];
        const next = sequence[start + i + 1];
        if (prev) row.append(link(prev.id, 'button plain', icon('right'), 'قبلی', el('bdi', '', prev.id)));
        if (next) row.append(link(next.id, 'button plain next', 'بعدی', el('bdi', '', next.id), icon('left')));
        else if (q === model.questions.at(-1)) {
          const back = link(index.id, 'button plain next', 'فهرست پرسش‌ها', icon('list'));
          back.dataset.return = index.id;
          row.append(back);
        }
        if (row.childElementCount) card.append(row);
      }
    }
    nav.replaceChildren(...visible.map(q => listLink(q, store.state.answers[q.id], true)));
    activeLink();
  }

  function footer(page) {
    const position = pages.indexOf(page);
    const prev = pages[position - 1];
    const next = pages[position + 1];
    const bar = el('nav', 'footer');
    if (prev) {
      const back = link(prev.id, 'button', icon('right'), 'قبلی · ' + title(prev));
      if (prev === index) back.dataset.return = index.id;
      bar.append(back);
    }
    if (next) {
      const label = next.label?.replace(/^[۰-۹0-9]+[.]\s*/, '') || next.title;
      bar.append(link(next.id, 'button primary', 'ادامه به ' + label, icon('left')));
    } else {
      const finish = el('button', 'primary', icon('download'), 'دریافت پاسخ‌ها');
      finish.onclick = showFiles;
      bar.append(finish);
    }
    main.append(bar);
  }

  function draw(page, target, restored) {
    main.replaceChildren();
    section = page?.questions ? page : null;
    filters = { ...(restored || filters) };
    navigation(page);
    if (!page) {
      main.append(el('section', 'panel fault', el('h1', '', 'این نشانی در سند پیدا نشد'),
        link(model.start, 'button primary', 'بازگشت به معرفی')));
      return;
    }
    if (section) {
      filters.section = '';
      const linked = section.questions.find(q => q.id === target);
      if (linked && !filter([linked], filters, store.state).length) filters = clearFilters();
      const back = link(index.id, 'jump', icon('right'), 'بازگشت به فهرست پرسش‌ها');
      back.dataset.return = index.id;
      main.append(back, render.brief(section));
      controls();
      const top = el('button', 'plain', icon('up'), 'بازگشت به بالای بخش');
      top.onclick = () => {
        window.scrollTo(0, 0);
        main.querySelector('h1').focus({ preventScroll: true });
      };
      main.append(render.notes(section), top);
      update();
    } else {
      main.append(render.page(page));
      if (page === index) {
        controls();
        main.append(render.catalog());
        update();
      } else {
        visible = filter(model.questions, filters, store.state);
      }
    }
    footer(page);
  }

  router.show(true);
}

async function boot() {
  try {
    const model = await browserContent();
    document.documentElement.lang = model.language;
    document.documentElement.dir = model.direction;
    aside.hidden = false;
    byId('files').disabled = byId('guide').disabled = false;
    start(model);
  } catch (error) {
    aside.hidden = true;
    byId('files').disabled = byId('guide').disabled = true;
    const retry = el('button', 'primary', 'تلاش دوباره');
    retry.onclick = () => location.reload();
    main.replaceChildren(el('section', 'panel fault', el('h1', '', 'بارگذاری سند ممکن نشد'),
      el('p', '', error.message), retry));
  }
}
boot();
