export const blank = () => ({ picks: [], text: '', check: false });
export const empty = () => ({ name: '', team: '', answers: {} });
function hasValue(value) {
  if (typeof value === 'string') return Boolean(value.trim());
  return Object.values(value ?? {}).some(hasValue);
}

export const canOptIn = (item, answer) => Boolean(item.showWhen?.allowTextOnlyOptIn &&
  answer && !answer.picks?.length && answer.text?.trim());

export function activeFollowUp(item, answer) {
  return !item.showWhen || answer?.picks?.includes(item.showWhen.parentOption) ||
    (canOptIn(item, answer) && answer.followUps?.[item.key]?.optIn === true);
}

export function activeResponses(q, answer) {
  return (q?.followUps || []).filter(item => activeFollowUp(item, answer))
    .map(item => answer?.followUps?.[item.key]).filter(Boolean);
}

const hasAnswer = a => Boolean(a && (a.picks.length || a.text.trim() || hasValue(a.supplement)));
export const filled = (answer, q) => hasAnswer(answer) || activeResponses(q, answer).some(hasAnswer);
export const marked = (answer, q) => Boolean(answer?.check || activeResponses(q, answer).some(a => a.check));
export const answeredCount = (questions, state) => questions.filter(q => filled(state.answers[q.id], q)).length;

function packOne(q, a) {
  return {
    question: q.text,
    picks: a.picks,
    choices: a.picks.map(key => q.options[key]),
    text: a.text,
    check: a.check
  };
}

export function pack(model, state) {
  const answers = {};
  for (const q of model.questions) {
    const a = state.answers[q.id];
    if (!a || (!a.picks.length && !a.check && !a.text && !a.supplement && !a.followUps)) continue;
    const record = packOne(q, a);
    if (a.supplement) record.supplement = a.supplement;
    // Keep inactive values in backups. Visibility is always derived from the current parent.
    for (const item of q.followUps || []) {
      const child = a.followUps?.[item.key];
      if (!child) continue;
      const saved = packOne(item, child);
      if (item.showWhen?.allowTextOnlyOptIn) saved.optIn = Boolean(child.optIn);
      (record.followUps ??= {})[item.key] = saved;
    }
    answers[q.id] = record;
  }
  return {
    schema: 1, project: model.project, sections: model.ready.map(s => s.id),
    name: state.name, team: state.team, answers
  };
}

const isRecord = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));

function validSupplement(definition, data) {
  if (data === undefined) return true;
  if (!definition || !isRecord(data) || Object.keys(data).length !== 1 || !Object.hasOwn(data, definition.key)) return false;
  const value = data[definition.key];
  if (definition.type === 'single') return definition.rowKeys.includes(value);
  if (!isRecord(value)) return false;
  const columns = new Map(definition.columns.map(column => [column.key, column]));
  for (const [rowKey, row] of Object.entries(value)) {
    if (!definition.rowKeys.includes(rowKey) || !isRecord(row)) return false;
    for (const [field, cell] of Object.entries(row)) {
      const column = columns.get(field);
      if (!column || typeof cell !== 'string') return false;
      if (column.type === 'single' && !Object.hasOwn(column.options, cell)) return false;
      if (column.type === 'text' && /[\r\n]/.test(cell)) return false;
    }
  }
  return true;
}

function currentPicks(question, answer) {
  const { picks, choices } = answer;
  if (!Array.isArray(picks) || !Array.isArray(choices) || picks.length !== choices.length ||
      new Set(picks).size !== picks.length || (question.type === 'single' && picks.length > 1)) return null;
  if (picks.every((key, index) => typeof key === 'string' && Object.hasOwn(question.options, key) &&
      question.options[key] === choices[index])) return picks;
  // Only an exact, single legacy key/label pair can be translated.
  if (picks.length !== 1) return null;
  const mapping = question.legacyChoices?.find(item => item.key === picks[0] && item.label === choices[0]);
  return mapping ? [...mapping.mapsTo] : null;
}

const sharedFields = ['question', 'picks', 'choices', 'text', 'check'];
const answerFields = new Set([...sharedFields, 'supplement', 'followUps']);
const childFields = new Set([...sharedFields, 'optIn']);

function readAnswer(q, answer, id, fields) {
  if (!q || !isRecord(answer) || answer.question !== q.text || typeof answer.text !== 'string' ||
      typeof answer.check !== 'boolean' || Object.keys(answer).some(key => !fields.has(key))) {
    throw new Error('شناسه، متن سؤال یا گزینه‌های پاسخ ناسازگار است. ' + id);
  }
  const picks = currentPicks(q, answer);
  if (!picks) throw new Error('گزینه‌های پاسخ با سؤال سازگار نیستند. ' + id);
  return { picks, text: answer.text, check: answer.check };
}

export function verify(model, data) {
  const validName = value => typeof value === 'string' && value.length <= 120;
  const known = new Set(model.ready.map(s => s.id));
  if (data?.schema !== 1 || data.project !== model.project ||
      !validName(data.name) || !validName(data.team) ||
      !isRecord(data.answers) ||
      (data.sections !== undefined && (!Array.isArray(data.sections) ||
        data.sections.some(id => !known.has(id)) || new Set(data.sections).size !== data.sections.length))) {
    throw new Error('ساختار فایل، پروژه یا شناسهٔ بخش با این نسخه سازگار نیست.');
  }
  const state = { name: data.name, team: data.team, answers: {} };
  const lookup = new Map(model.questions.map(q => [q.id, q]));
  for (const [id, answer] of Object.entries(data.answers)) {
    const q = lookup.get(id);
    const result = readAnswer(q, answer, id, answerFields);
    if (!validSupplement(q.supplement?.response, answer.supplement)) {
      throw new Error('پاسخ تکمیلی ناسازگار است. ' + id);
    }
    if (answer.supplement) result.supplement = answer.supplement;
    if ('followUps' in answer) {
      if (!q.followUps || !isRecord(answer.followUps)) throw new Error('ساختار زیرپاسخ ناسازگار است. ' + id);
      for (const [key, data] of Object.entries(answer.followUps)) {
        const item = q.followUps.find(f => f.key === key);
        const child = readAnswer(item, data, id + '.' + key, childFields);
        if ('optIn' in data) {
          if (!item.showWhen?.allowTextOnlyOptIn || typeof data.optIn !== 'boolean') {
            throw new Error('مقدار نمایش دستی ناسازگار است. ' + id);
          }
          child.optIn = data.optIn;
        }
        (result.followUps ??= {})[key] = child;
      }
    }
    state.answers[id] = result;
  }
  return state;
}

export function createStore(model) {
  const key = 'campaign-rfi-fa-v1-' + model.project;
  let previous = null;
  let state = empty();
  let locked = false;
  let warning = '';
  const unavailable = 'ذخیرهٔ محلی در دسترس نیست. از «خروجی و بازیابی» فایل JSON بگیرید.';
  try {
    previous = localStorage.getItem(key);
    if (previous !== null) {
      try {
        const stored = JSON.parse(previous);
        state = verify(model, stored);
        // currentPicks reuses the stored array unless it translated a legacy selection.
        const migrated = Object.entries(stored.answers).some(([id, answer]) => state.answers[id].picks !== answer.picks);
        if (migrated) save();
      } catch {
        locked = true;
        warning = 'نسخهٔ ذخیره‌شده ناسازگار است و حفظ شده است. پاسخ‌های جدید را با خروجی JSON نگه دارید.';
      }
    }
  } catch {
    warning = unavailable;
  }

  function save() {
    if (locked) return;
    try {
      if (localStorage.getItem(key) !== previous) {
        locked = true;
        warning = 'نسخهٔ محلی در پنجرهٔ دیگری تغییر کرده است. پیش از بازخوانی، خروجی JSON بگیرید.';
        return;
      }
      const raw = JSON.stringify(pack(model, state));
      localStorage.setItem(key, raw);
      previous = raw;
      warning = '';
    } catch {
      warning = unavailable;
    }
  }

  return {
    get state() { return state; },
    get warning() { return warning; },
    get protectedVersion() { return locked; },
    save,
    replace(newState) {
      state = newState;
      save();
    },
    reset() {
      state = empty();
      locked = false;
      save();
    }
  };
}
