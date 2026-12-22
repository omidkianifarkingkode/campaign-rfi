import { activeResponses, filled, marked } from './answers.js';

export const statuses = {
  '': 'همهٔ وضعیت‌ها', empty: 'بی‌پاسخ', filled: 'دارای پاسخ', flag: 'نیاز به بررسی بیشتر'
};

export const clearFilters = () => ({ search: '', team: '', section: '', status: '' });

export function latinDigits(value) {
  return value.replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 15));
}

function normalize(value) {
  return latinDigits(value.toLowerCase().replaceAll('ي', 'ی').replaceAll('ك', 'ک'))
    .replace(/[\s\u200c\u064b-\u065f-]/g, '');
}

function strings(value) {
  if (typeof value === 'string') return value;
  return Object.values(value ?? {}).map(strings).join(' ');
}

export const audiences = q => [...q.audience, ...(q.followUps || []).flatMap(item => item.audience)];

export function makeFilter(model) {
  const index = new Map();
  const notes = model.ready.flatMap(s => s.notes);
  for (const section of model.ready) {
    for (const q of section.questions) {
      const related = notes
        .filter(n => n.refs?.includes(q.id) || (!n.refs?.length && section.notes.includes(n)))
        .map(({ refs, ...content }) => content);
      const { type, legacyChoices, supplement, followUps, ...fields } = q;
      const { response, ...description } = supplement ?? {};
      const columns = response?.columns ?? [];
      index.set(q.id, {
        section: section.id,
        teams: audiences(q),
        text: normalize(strings([section.title, fields, description,
          (followUps || []).map(({ key, type, showWhen, ...item }) => [item, showWhen?.optInLabel]), columns.map(c => c.options), related]))
      });
    }
  }
  return function filter(questions, filters, state) {
    const term = normalize(filters.search);
    // Keep references searchable without matching the prefix of a longer question ID.
    const id = /^q\d{2,}$/.test(term) ? new RegExp(term + '(?!\\d)') : null;
    const matches = text => id ? id.test(text) : text.includes(term);
    return questions.filter(q => {
      const item = index.get(q.id);
      if (filters.team && !item.teams.includes(filters.team)) return false;
      if (filters.section && filters.section !== item.section) return false;
      const answer = state.answers[q.id];
      if (term && !matches(item.text)) {
        const values = q.supplement?.response?.type === 'table' ? answer?.supplement : null;
        if (!matches(normalize(strings([answer?.text, values, activeResponses(q, answer).map(a => a.text)])))) return false;
      }
      switch (filters.status) {
        case 'empty': return !filled(answer, q);
        case 'filled': return filled(answer, q);
        case 'flag': return marked(answer, q);
        default: return true;
      }
    });
  };
}
