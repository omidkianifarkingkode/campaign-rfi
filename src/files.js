import { answeredCount, marked, pack, verify } from './answers.js';
import { byId, count, el, fa, link } from './ui.js';
import { statuses } from './filters.js';

function download(data) {
  const blob = new Blob([JSON.stringify({ ...data, savedAt: new Date().toISOString() }, null, 2)],
    { type: 'application/json;charset=utf-8' });
  const a = el('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'RFI-' + (data.team || data.name || 'answers').replace(/[^\p{L}\p{N}]+/gu, '-') + '-' + Date.now() + '.json';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

export function fileActions(model, store, render, currentView, refresh, saved) {
  const modal = byId('modal');
  const picker = byId('import');
  const feedback = byId('load-status');
  const confirm = byId('confirm');
  let staged;
  let filteredPrint = false;

  function open(help) {
    byId('modal-title').textContent = help ? 'راهنما و فهرست سند' : 'خروجی و بازیابی پاسخ‌ها';
    byId('help').hidden = !help;
    byId('io').hidden = help;
    modal.showModal();
    modal.scrollTop = 0;
  }
  byId('close').onclick = () => modal.close();
  byId('guide').onclick = () => {
    const guide = render.page(model.pages.at(-1));
    guide.querySelector('h1')?.remove();
    byId('help').replaceChildren(
      el('nav', 'guide-links', ...model.pages.map(p => link(p.id, '', p.label))), guide,
      el('p', '', 'برای تحویل، فایل پاسخ را از «خروجی و بازیابی» ذخیره کنید و برای مسئول جمع‌آوری بفرستید. روی رایانهٔ مشترک پس از دریافت فایل، پاسخ‌نامه را خالی کنید.'),
      render.catalog());
    open(true);
  };

  function summary(state) {
    const flagged = model.questions.filter(q => marked(state.answers[q.id], q));
    return fa(answeredCount(model.questions, state)) + ' پاسخ و ' + fa(flagged.length) + ' نشان بررسی' +
      ' (' + fa(flagged.length - answeredCount(flagged, state)) + ' نشان بدون پاسخ)';
  }

  function showFiles() {
    const { visible } = currentView();
    byId('name').value = store.state.name;
    byId('group').value = store.state.team;
    byId('stats').textContent = summary(store.state);
    byId('print-view').disabled = !visible.length;
    byId('print-info').textContent = 'فایل JSON شامل پاسخ‌های همهٔ بخش‌هاست. چاپ نمای فیلترشده شامل ' +
      fa(visible.length) + ' پرسش از نمای فعلی است.';
    byId('io').querySelector('details').open = false;
    staged = null;
    confirm.hidden = true;
    feedback.textContent = '';
    picker.value = '';
    open(false);
  }

  byId('files').onclick = showFiles;
  for (const [id, field] of [['name', 'name'], ['group', 'team']]) {
    byId(id).oninput = event => {
      store.state[field] = event.target.value;
      store.save();
      saved();
    };
  }
  byId('json').onclick = () => download(pack(model, store.state));
  picker.onchange = async () => {
    const file = picker.files[0];
    staged = null;
    confirm.hidden = true;
    feedback.textContent = '';
    if (!file) return;
    try {
      const raw = await file.text();
      if (picker.files[0] !== file) return;
      staged = verify(model, JSON.parse(raw.replace(/^\uFEFF/, '')));
      feedback.textContent = 'پاسخ‌نامهٔ فعلی با ' + summary(store.state) + ' جایگزین می‌شود. فایل جدید برای ' +
        ([staged.name, staged.team].filter(Boolean).join('، ') || 'پاسخ‌دهندهٔ بدون نام') + ' شامل ' + summary(staged) + ' است.';
      confirm.hidden = false;
    } catch (error) {
      if (picker.files[0] !== file) return;
      feedback.textContent = (error instanceof SyntaxError ? 'این فایل JSON معتبر نیست.' : error.message) +
        ' پاسخ‌های فعلی حفظ شدند.';
    }
  };
  confirm.onclick = () => {
    if (!staged) return;
    store.replace(staged);
    modal.close();
    refresh();
  };
  byId('wipe').onclick = () => {
    const notice = store.protectedVersion ? 'این کار نسخهٔ محافظت‌شدهٔ قبلی را هم پاک می‌کند. ' : '';
    if (!window.confirm(notice + 'نام، تیم و پاسخ‌های همهٔ بخش‌ها را پاک و پاسخ‌نامهٔ جدیدی شروع می‌کنید؟')) return;
    store.reset();
    modal.close();
    refresh();
  };

  function paper() {
    const { filters, visible, section } = currentView();
    const out = byId('paper');
    out.replaceChildren();
    const name = [store.state.name, store.state.team].filter(Boolean).join('، ');
    if (name) out.append(el('p', 'respondent', name));
    if (filteredPrint) {
      const labels = [filters.search, filters.team, filters.status && statuses[filters.status],
        section?.title || model.ready.find(s => s.id === filters.section)?.title].filter(Boolean);
      out.append(el('h2', '', 'نمای فیلترشده'), el('p', '', labels.join('، ') || 'بدون فیلتر'),
        el('p', '', 'پاسخ‌های ثبت‌شده در این نما ' + count(visible, store.state)));
    } else {
      for (const page of model.pages) out.append(render.page(page, true));
    }
    for (const item of model.ready) {
      const subset = filteredPrint ? item.questions.filter(q => visible.includes(q)) : item.questions;
      if (!subset.length) continue;
      out.append(render.brief(item, true), ...subset.map(q => render.question(q)),
        render.notes(item, filteredPrint ? subset : null));
    }
    for (const node of out.querySelectorAll('[id]')) node.removeAttribute('id');
  }

  function print(filtered) {
    filteredPrint = filtered;
    modal.close();
    paper();
    window.print();
  }
  byId('print').onclick = () => print(false);
  byId('print-view').onclick = () => print(true);
  window.addEventListener('beforeprint', paper);
  window.addEventListener('afterprint', () => {
    filteredPrint = false;
    byId('paper').replaceChildren();
  });
  return showFiles;
}
