const isText = value => typeof value === 'string' && value.trim().length > 0;
const isList = value => Array.isArray(value) && value.every(isText);
export const questionId = number => 'Q-' + String(number).padStart(2, '0');
export const numberOf = id => Number(id.slice(2));

function check(valid, location, message = 'مقدار نامعتبر یا ناقص است') {
  if (!valid) throw new Error(location + ' — ' + message);
}

function unique(set, value, location) {
  check(isText(value) && !set.has(value), location, 'شناسهٔ نامعتبر یا تکراری ' + value);
  set.add(value);
}

function checkId(id, location) {
  check(isText(id) && /^Q-(?:0[1-9]|[1-9]\d+)$/.test(id), location, 'شناسهٔ سؤال نامعتبر ' + id);
  return numberOf(id);
}

function fields(item, keys, location) {
  for (const key of keys) check(isText(item?.[key]), location + '.' + key);
}

function table(item, location) {
  check(isList(item?.headers) && item.headers.length, location + '.headers');
  check(Array.isArray(item.rows) && item.rows.length, location + '.rows');
  item.rows.forEach((row, i) => {
    check(isList(row) && row.length === item.headers.length, location + '.rows[' + i + ']', 'ردیف جدول نامعتبر است');
  });
}

function choices(options, location) {
  check(options && typeof options === 'object' && !Array.isArray(options) &&
    Object.keys(options).length, location);
  for (const [key, text] of Object.entries(options)) {
    check(isText(key) && isText(text), location + '.' + key);
  }
}

function responseDefinition(item, location) {
  const response = item.response;
  fields(response, ['key', 'type'], location);
  check(['table', 'single'].includes(response.type), location + '.type');
  check(item.rows && !item.table && isList(response.rowKeys) &&
    response.rowKeys.length === item.rows.length &&
    new Set(response.rowKeys).size === item.rows.length, location + '.rowKeys');
  if (response.type === 'single') {
    check(item.headers.length === 2 && !('columns' in response), location, 'هر گزینه به عنوان و متن نیاز دارد');
    return;
  }
  check(Array.isArray(response.columns) && response.columns.length > 0 &&
    response.columns.length === item.headers.length - 1, location + '.columns');
  const keys = new Set();
  response.columns.forEach((column, i) => {
    const place = location + '.columns[' + i + ']';
    unique(keys, column?.key, place + '.key');
    check(['text', 'single'].includes(column.type), place + '.type');
    if (column.type === 'single') choices(column.options, place + '.options');
  });
}

function legacyChoices(question, location) {
  check(Array.isArray(question.legacyChoices), location);
  const pairs = new Set();
  question.legacyChoices.forEach((mapping, i) => {
    const place = location + '[' + i + ']';
    fields(mapping, ['key', 'label'], place);
    unique(pairs, JSON.stringify([mapping.key, mapping.label]), place);
    const keys = mapping.mapsTo;
    check(isList(keys) && keys.length && new Set(keys).size === keys.length &&
      keys.every(key => Object.hasOwn(question.options, key)) &&
      (question.type === 'multi' || keys.length === 1), place + '.mapsTo');
  });
}

function extra(item, location, references) {
  fields(item, ['title'], location);
  if ('headers' in item || 'rows' in item) table(item, location);
  if ('table' in item) table(item.table, location + '.table');
  if ('text' in item) check(isText(item.text), location + '.text');
  check(item.text || item.headers || item.table, location, 'متن یا جدول لازم است');
  if ('refs' in item) {
    check(isList(item.refs), location + '.refs');
    for (const id of item.refs) references.push({ id, location });
  }
}

function prompt(item, location, references, extended) {
  fields(item, ['text', 'short', 'example', 'importance'], location);
  for (const key of ['placeholder', 'context', 'suggestion']) {
    if (key in item) check(isText(item[key]), location + '.' + key);
  }
  check(isList(item.audience) && item.audience.length && new Set(item.audience).size === item.audience.length, location + '.audience');
  check(['multi', 'single'].includes(item.type), location + '.type');
  choices(item.options, location + '.options');
  if ('table' in item) table(item.table, location + '.table');
  if (extended) fields(item, ['context', 'placeholder'], location);
  if (extended || 'refs' in item) {
    check(isList(item.refs) && item.refs.length && new Set(item.refs).size === item.refs.length, location + '.refs');
    for (const id of item.refs) references.push({ id, location });
  }
}

function followUps(q, location, references) {
  check(Array.isArray(q.followUps), location);
  const keys = new Set([q.supplement?.response?.key]);
  q.followUps.forEach((item, index) => {
    const path = location + '[' + index + ']';
    check(isText(item?.key) && /^[a-z][A-Za-z0-9]*$/.test(item.key), path + '.key');
    unique(keys, item.key, path + '.key');
    check(!('id' in item || 'followUps' in item || 'supplement' in item), path);
    prompt(item, path, references, true);
    if ('showWhen' in item) {
      const rule = item.showWhen;
      fields(rule, ['parentOption', 'parentOptionLabel'], path + '.showWhen');
      check(q.type === 'single' && Object.hasOwn(q.options, rule.parentOption) &&
        q.options[rule.parentOption] === rule.parentOptionLabel, path + '.showWhen.parentOption');
      check(rule.allowTextOnlyOptIn === undefined || typeof rule.allowTextOnlyOptIn === 'boolean', path + '.showWhen.allowTextOnlyOptIn');
      if (rule.allowTextOnlyOptIn || 'optInLabel' in rule) fields(rule, ['optInLabel'], path + '.showWhen');
    }
  });
}

function validateSection(section, entry, expected, references) {
  const file = entry.file;
  check(section?.id === entry.id && section?.title === entry.title, file, 'عنوان یا شماره با فهرست یکسان نیست');
  fields(section, ['description'], file);
  for (const key of ['confirmed', 'assumptions']) check(isList(section[key]), file + '.' + key);
  check(Array.isArray(section.notes), file + '.notes');
  section.notes.forEach((note, i) => extra(note, file + '.notes[' + i + ']', references));
  check(Array.isArray(section.questions), file + '.questions');
  section.questions.forEach((q, i) => {
    const location = file + '.questions[' + i + '] ' + (q?.id ?? '');
    check(expected.delete(q?.id), location, 'شمارهٔ تکراری یا خارج از بازه');
    check(!('key' in q || 'showWhen' in q), location);
    prompt(q, location, references, entry.extraIds?.includes(q.id));
    if ('legacyChoices' in q) legacyChoices(q, location + '.legacyChoices');
    if ('followUps' in q) followUps(q, location + '.followUps', references);
    if ('supplement' in q) {
      extra(q.supplement, location + '.supplement', references);
      if ('response' in q.supplement) responseDefinition(q.supplement, location + '.supplement.response');
    }
  });
  check(!expected.size, file, 'سؤال‌های غایب ' + [...expected].join(', '));
}

export function validPath(file) {
  return isText(file) && /^(pages|sections)\/[^\\:?#%]+[.](json|md)$/.test(file)
    && file.split('/').every(part => part && part !== '.' && part !== '..' && !/[. ]$/.test(part));
}

// The same reader validates network responses, local build inputs and the embedded snapshot.
export async function loadContent(read) {
  const files = Object.create(null);
  const manifest = 'manifest.json';
  async function get(file, location, markdown = false) {
    check(file === manifest || (validPath(file) && file.endsWith(markdown ? '.md' : '.json')), location, 'مسیر نامعتبر ' + file);
    try {
      const raw = await read(file);
      check(typeof raw === 'string', file, 'فایل پیدا نشد');
      files[file] = raw.replace(/^\uFEFF/, '');
      return markdown ? files[file] : JSON.parse(files[file]);
    } catch (error) {
      throw new Error(file + ' — ' + error.message);
    }
  }

  const model = await get(manifest, manifest);
  fields(model, ['project', 'language', 'direction', 'start'], manifest);
  check(Array.isArray(model.pages) && model.pages.length, manifest + '.pages');
  check(Array.isArray(model.sections), manifest + '.sections');
  const routes = new Set();
  const plan = new Set();
  const references = [];
  const decisions = [];
  function route(item, location) {
    check(isText(item?.id) && /^[a-z0-9][a-z0-9.-]*$/.test(item.id) && !item.id.startsWith('notes-'), location + '.id');
    unique(routes, item.id, location);
  }

  for (const [i, page] of model.pages.entries()) {
    const location = manifest + '.pages[' + i + ']';
    route(page, location);
    fields(page, ['label', 'file'], location);
    page.markdown = await get(page.file, location, true);
    check(/^#\s+\S/.test(page.markdown.trim()), page.file, 'تیتر اول صفحه پیدا نشد');
    if (!page.decisions) continue;
    const file = page.decisions;
    page.items = await get(file, location);
    check(Array.isArray(page.items), file);
    for (const [index, item] of page.items.entries()) {
      const place = file + '[' + index + ']';
      checkId(item?.id, place);
      unique(plan, item.id, place);
      fields(item, ['title', 'audience', 'options', 'example', 'decision', 'quote'], place + ' ' + item.id);
      decisions.push(item);
    }
  }
  check(routes.has(model.start), manifest + '.start');
  const ready = [];
  for (const [i, entry] of model.sections.entries()) {
    const location = manifest + '.sections[' + i + ']';
    route(entry, location);
    fields(entry, ['title'], location);
    const from = checkId(entry.from, location + '.from');
    const to = checkId(entry.to, location + '.to');
    check(Number.isSafeInteger(to) && to >= from && to - from < 10000, location, 'بازهٔ نامعتبر');
    const expected = new Set();
    for (let number = from; number <= to; number++) {
      const id = questionId(number);
      unique(plan, id, location);
      expected.add(id);
    }
    if ('extraIds' in entry) {
      check(Array.isArray(entry.extraIds), location + '.extraIds');
      for (const id of entry.extraIds) {
        checkId(id, location + '.extraIds');
        unique(plan, id, location + '.extraIds');
        expected.add(id);
      }
    }
    if (entry.status === 'pending') {
      check(entry.file == null, location + '.file', 'بخش در انتظار نباید فایل فعال داشته باشد');
      continue;
    }
    check(entry.status === 'ready', location + '.status');
    const section = await get(entry.file, location);
    validateSection(section, entry, expected, references);
    ready.push(section);
  }
  for (const { id, location } of references) check(plan.has(id), location + '.refs', 'ارجاع تعریف‌نشده ' + id);
  const questions = ready.flatMap(section => section.questions);
  const stats = {
    confirmed: decisions.length, questions: questions.length,
    options: questions.reduce((sum, q) => sum + Object.keys(q.options).length, 0),
    ready: ready.length, sectionCount: model.sections.length, plannedIds: plan.size
  };
  return { ...model, ready, decisions, questions, stats, files };
}

export async function browserContent() {
  const snapshot = document.getElementById('content-data');
  if (snapshot) {
    const files = JSON.parse(snapshot.textContent);
    return loadContent(file => files[file]);
  }
  return loadContent(async file => {
    const response = await fetch('content/' + file, { cache: 'no-store' });
    if (!response.ok) throw new Error('خواندن فایل ممکن نشد (' + response.status + ')');
    return response.text();
  });
}
