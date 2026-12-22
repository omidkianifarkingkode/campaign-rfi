import { activeFollowUp, blank, canOptIn } from './answers.js';
import { badge, count, el, fa, icon, link, sectionTitle } from './ui.js';
import { references, tableFrame } from './markdown.js';
import { responseFields } from './responses.js';

const letters = 'الف ب ج د هـ و ز ح ط ی ک ل م ن س ع ف ص ق ر ش ت ث خ ذ ض ظ غ'.split(' ');

export function renderer(model, store) {
  const { inline, reference, intermediateLinks, markdown } = references(model);
  const pair = (label, text, cls = '') => el('p', cls, el('b', '', label), '  ', inline(text));
  const bullets = items => el('ul', '', ...items.map(item => el('li', '', inline(item))));

  function table(data) {
    const row = (cells, tag) => el('tr', '', ...cells.map(text => {
      const cell = el(tag, '', inline(text));
      // Keep signs, times, fractions and masked numbers together in RTL tables.
      if (/^(?:[+−-]\p{Nd}+(?:[٫٬.]\p{Nd}+)*|\p{Nd}{1,2}:\p{Nd}{2}|\p{Nd}+(?:\*+|\/)\p{Nd}+)$/u.test(text)) {
        cell.dir = 'ltr';
      }
      return cell;
    }));
    // Compact numeric and ID columns may include a dash in a totals row.
    const numeric = data.headers.length > 2 && data.headers.some((_, column) =>
      data.rows.some(cells => cells[column] !== '—') &&
      data.rows.every(cells => /^(?:—|[A-Za-z]+-\d+|\p{Nd}+(?:[:٫٬]\p{Nd}+)*(?: +\p{L}+)?)$/u.test(cells[column])));
    // Symbol matrices can include a short qualification in place of a check mark.
    const matrix = data.headers.length > 2 && data.rows.every(cells => {
      const values = cells.slice(1);
      return values.every(text => text.length <= 5) &&
        values.filter(text => /^[\p{S}—]$/u.test(text)).length > values.length / 2;
    });
    // Fit comparisons of short labels on phones without squeezing prose tables.
    const compact = [3, 4].includes(data.headers.length) && data.rows.length >= 4 &&
      data.rows.every(cells => cells.every(text => text.length <= 32));
    const layout = matrix ? 'matrix' : numeric ? 'numeric' : compact ? 'compact' : '';
    return tableFrame(el('table', layout, el('thead', '', row(data.headers, 'th')),
      el('tbody', '', ...data.rows.map(cells => row(cells, 'td')))));
  }

  function extra(item, isNote = false, print = false) {
    const collapsible = !isNote && !print;
    const block = el(collapsible ? 'details' : 'div', isNote ? 'suggestion note' : 'supplement');
    if (collapsible) block.open = true;
    if (isNote) block.append(el('strong', 'note-label', 'پیشنهاد تکمیلی برای بررسی'));
    block.append(el(collapsible ? 'summary' : 'h4', '', inline(item.title)));
    if (item.refs?.length) block.append(el('div', 'refs', ...item.refs.map(id => reference(id))));
    if (isNote && item.text) block.append(el('p', '', inline(item.text)));
    if (item.headers) block.append(table(item));
    if (item.table) block.append(table(item.table));
    if (!isNote && item.text) {
      block.append(el('p', '', inline(item.text)));
      if (collapsible) block.append(...intermediateLinks(item.text));
    }
    return block;
  }

  function decision(item) {
    const card = el('article', 'panel decision',
      el('div', 'meta', el('bdi', 'qid', item.id), el('span', 'fixed', icon('check'), 'تصمیم قطعی')),
      el('h3', '', inline(item.title)),
      pair('مخاطب', item.audience), pair('گزینه‌های اولیه', item.options), pair('مثال', item.example),
      pair('پاسخ قطعی', item.decision, 'decision-text'),
      el('h4', '', 'توضیح اصلی صاحب پروژه'), el('blockquote', '', inline(item.quote)));
    card.id = item.id;
    return card;
  }

  function page(item, print = false) {
    const content = markdown(item, print);
    if (item.items) content.append(...item.items.map(decision));
    return content;
  }

  function catalog() {
    const stats = model.stats;
    const container = el('section', 'panel catalog', el('h2', '', 'فهرست زیربخش‌ها'),
      el('p', 'minor', fa(stats.ready) + ' از ' + fa(stats.sectionCount) + ' زیربخش آمادهٔ پاسخ‌گویی است. ' +
        fa(stats.plannedIds) + ' شناسهٔ پیش‌بینی‌شده، ' + fa(stats.confirmed) + ' تصمیم قطعی و ' +
        fa(stats.questions) + ' پرسش قابل پاسخ در نسخهٔ فعلی.'));
    for (const entry of model.sections) {
      const ready = model.ready.find(s => s.id === entry.id);
      const title = el('span', 'section-name', sectionTitle(entry));
      const range = el('span', 'range', el('bdi', '', entry.from), ' تا ', el('bdi', '', entry.to));
      for (const id of entry.extraIds || []) range.append('، ', el('bdi', '', id));
      const row = ready
        ? link(entry.id, 'section-row available', title, range,
          el('span', 'fixed', count(ready.questions, store.state) + ' پاسخ', icon('left')))
        : el('div', 'section-row', title, range, el('span', 'pending', 'در انتظار انتقال'));
      container.append(row);
    }
    return container;
  }

  function brief(section, print = false) {
    const start = el('section', 'brief',
      el('h1', '', sectionTitle(section)), el('p', '', inline(section.description)));
    const groups = el('div', 'two');
    function group(name, symbol, heading, items) {
      const label = el('h2', '', icon(symbol), heading);
      if (print) return el('div', 'panel ' + name, label, bullets(items));
      const box = el('details', 'panel ' + name, el('summary', '', label), bullets(items));
      box.open = true;
      return box;
    }
    groups.append(group('facts', 'check', 'نیازمندی‌های قطعی', section.confirmed),
      group('assumptions', 'clock', 'فرضیات نیازمند تأیید', section.assumptions));
    start.append(groups);
    if (!print && section.notes.length) start.append(link('notes-' + section.id, 'jump', icon('down'), 'پیشنهادهای تکمیلی پایان بخش'));
    return start;
  }

  function notes(section, questions) {
    const items = section.notes.filter(note => !questions || !note.refs?.length || note.refs.some(id => questions.some(q => q.id === id)));
    const block = el('section', 'notes');
    block.id = 'notes-' + section.id;
    if (items.length) block.append(el('h2', '', 'پیشنهادهای تکمیلی بخش'), ...items.map(item => extra(item, true)));
    return block;
  }

  function responseCard(card, item, answer, id, change, child = false) {
    const title = el(child ? 'h4' : 'h3', '', inline(item.text));
    title.id = 'title-' + id;
    card.setAttribute('aria-labelledby', title.id);
    card.append(title, pair('مثال', item.example, 'example'));
    if (item.table) card.append(table(item.table));
    if (item.context) card.append(el('p', '', inline(item.context)));
    card.append(pair('اهمیت سؤال', item.importance, 'importance'));
    if (item.suggestion) card.append(pair('پیشنهاد برای بررسی', item.suggestion, 'suggestion'));
    const refs = item.refs?.filter(ref => ref !== id.split('.')[0]);
    if (refs?.length) card.append(el('div', 'refs related', ...refs.map(ref => reference(ref))));
    const response = item.supplement?.response;
    if (item.supplement && !response) card.append(extra(item.supplement, false, !change));

    const multi = item.type === 'multi';
    const group = el('fieldset', '', el('legend', '', 'پاسخ‌های احتمالی',
      el('small', '', multi ? 'چند انتخاب مجاز است' : 'یک انتخاب')));
    group.setAttribute('aria-labelledby', title.id);
    const inputs = [];
    for (const [key, value] of Object.entries(item.options)) {
      const input = el('input');
      Object.assign(input, { type: multi ? 'checkbox' : 'radio', name: id, value: key, checked: answer.picks.includes(key) });
      const letter = (letters[inputs.length] || fa(inputs.length + 1)) + ')';
      inputs.push(input);
      const row = el('label', child ? 'follow-option' : 'option', input, el('small', '', letter), el('span', '', inline(value)));
      if (!change) input.replaceWith(el('bdi', 'print-check', input.checked ? '☑' : '☐'));
      group.append(row);
    }
    card.append(group);
    let fields;
    if (response) {
      fields = responseFields(item, answer, change ? record : null, inline, reference);
      card.append(fields.group);
    }
    if (!change) {
      if (answer.text) card.append(el('p', 'written', el('b', '', 'پاسخ دیگر یا توضیحات'), '\n', answer.text));
      return;
    }
    const text = el('textarea');
    Object.assign(text, { id: 'text-' + id, rows: 2, value: answer.text,
      placeholder: item.placeholder || 'می‌توانید بدون انتخاب گزینه هم پاسخ خودتان را بنویسید.' });
    const flag = el('input');
    flag.type = 'checkbox';
    flag.checked = answer.check;
    const cancel = el('button', 'plain', 'لغو انتخاب');
    cancel.hidden = !answer.picks.length;
    const free = el('label', 'free', 'پاسخ دیگر یا توضیحات');
    free.htmlFor = text.id;
    text.setAttribute('aria-label', free.textContent + '، ' + item.short);
    flag.setAttribute('aria-label', 'نیاز به بررسی بیشتر، ' + item.short);
    cancel.setAttribute('aria-label', 'لغو انتخاب، ' + item.short);
    card.append(free, text, el('div', 'spread cardfoot', el('label', child ? 'follow-flag' : 'flag', flag, 'نیاز به بررسی بیشتر'), cancel));
    function record() {
      const picks = inputs.filter(input => input.checked).map(input => input.value);
      const result = { picks, text: text.value, check: flag.checked };
      const additional = fields?.read();
      if (additional !== undefined) result.supplement = { [response.key]: additional };
      cancel.hidden = !picks.length;
      change(result);
    }
    for (const input of [...inputs, flag]) input.onchange = record;
    text.oninput = record;
    cancel.onclick = () => {
      inputs.forEach(input => { input.checked = false; });
      record();
      text.focus();
    };
  }

  function question(q, onEdit) {
    let answer = store.state.answers[q.id] || blank();
    const card = el('article', 'panel question');
    card.id = q.id;
    card.append(el('div', 'meta', link(q.id, 'qid', q.id),
      el('span', 'audience', q.audience.join('، ')), badge(answer, q)));

    const children = { ...answer.followUps };
    const refresh = [];
    const clear = el('button', 'plain clear-card', 'پاک کردن کل پاسخ');
    clear.setAttribute('aria-label', 'پاک کردن کل پاسخ ' + q.id);
    function save(result) {
      answer = { ...result };
      if (Object.keys(children).length) answer.followUps = children;
      else delete answer.followUps;
      for (const sync of refresh) sync();
      clear.hidden = !hasRecord();
      card.querySelector('.badge').replaceWith(badge(answer, q));
      onEdit(q.id, answer);
    }
    function hasRecord() {
      return answer.picks.length || answer.text || answer.check || answer.supplement || answer.followUps;
    }
    responseCard(card, q, answer, q.id, onEdit && save);
    for (const item of q.followUps || []) {
      if (!onEdit && !activeFollowUp(item, answer)) continue;
      const child = children[item.key] || blank();
      const id = q.id + '.' + item.key;
      const block = el('section', 'follow-up', el('div', 'meta', el('strong', '', item.short),
        el('span', 'audience', item.audience.join('، '))));
      block.id = 'follow-' + id;
      const rule = item.showWhen;
      const manual = el('input');
      manual.type = 'checkbox';
      manual.checked = Boolean(child.optIn);
      function saveChild(value) {
        if (value.picks.length || value.text || value.check || manual.checked) {
          children[item.key] = { ...value };
          if (rule?.allowTextOnlyOptIn) children[item.key].optIn = manual.checked;
        } else delete children[item.key];
        save(answer);
      }
      responseCard(block, item, child, id, onEdit && saveChild, true);
      if (!onEdit || !rule) {
        card.append(block);
        continue;
      }
      const opt = el('label', 'opt-in', manual, rule.optInLabel || '');
      manual.onchange = () => saveChild(children[item.key] || blank());
      const hint = el('p', 'minor condition', 'زیرسؤال «' + item.short +
        '» با انتخاب گزینهٔ «' + rule.parentOptionLabel + '» نمایش داده می‌شود.' +
        (rule.allowTextOnlyOptIn ? ' اگر فقط پاسخ متنی بدهید، می‌توانید نمایش آن را جداگانه تأیید کنید.' : ''));
      const slot = el('div', 'conditional', hint, opt);
      card.append(slot);
      function sync() {
        const active = activeFollowUp(item, answer);
        opt.hidden = !canOptIn(item, answer);
        hint.hidden = active || !opt.hidden;
        if (active && !slot.contains(block)) slot.append(block);
        if (!active) block.remove();
      }
      refresh.push(sync);
      sync();
    }
    if (onEdit && (q.followUps || q.refs)) {
      clear.hidden = !hasRecord();
      clear.onclick = () => {
        if (!window.confirm('کل پاسخ این سؤال، از جمله پاسخ‌های تکمیلی و پنهان، پاک شود؟')) return;
        onEdit(q.id, blank());
        const fresh = question(q, onEdit);
        const nav = card.querySelector('.question-nav');
        if (nav) fresh.append(nav);
        card.replaceWith(fresh);
        fresh.querySelector('input').focus({ preventScroll: true });
      };
      card.append(clear);
    }
    return card;
  }
  return { page, brief, question, notes, catalog };
}
