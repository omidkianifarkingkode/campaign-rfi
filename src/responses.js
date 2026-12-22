import { el } from './ui.js';
import { tableFrame } from './markdown.js';

function tableResponse(item, value, change, inline) {
  const { columns, rowKeys } = item.response;
  const header = el('tr');
  for (const title of item.headers) {
    const cell = el('th', '', inline(title));
    cell.scope = 'col';
    header.append(cell);
  }
  const body = el('tbody');
  const controls = [];
  for (const [index, rowKey] of rowKeys.entries()) {
    const label = item.rows[index][0];
    const heading = el('th', '', inline(label));
    heading.scope = 'row';
    const row = el('tr', '', heading);
    const saved = value && Object.hasOwn(value, rowKey) ? value[rowKey] : {};
    const fields = [];
    for (const [i, column] of columns.entries()) {
      const current = Object.hasOwn(saved, column.key) ? saved[column.key] : '';
      const cell = el('td');
      row.append(cell);
      if (!change) {
        const display = column.type === 'single' ? column.options[current] : current;
        cell.textContent = display || item.rows[index][i + 1];
        continue;
      }
      const title = item.headers[i + 1];
      cell.dataset.heading = title;
      const single = column.type === 'single';
      const control = el(single ? 'select' : 'input');
      if (single) {
        control.add(new Option('بدون پاسخ', ''));
        for (const [key, text] of Object.entries(column.options)) control.add(new Option(text, key));
        control.onchange = change;
      } else {
        control.type = 'text';
        control.oninput = change;
      }
      control.value = current;
      control.name = [item.response.key, rowKey, column.key].join('.');
      control.setAttribute('aria-label', label + '، ' + title);
      fields.push([column.key, control]);
      cell.append(control);
    }
    controls.push([rowKey, fields]);
    body.append(row);
  }
  function read() {
    const rows = [];
    for (const [key, fields] of controls) {
      const entries = fields.filter(([, control]) => control.value !== '');
      if (entries.length) rows.push([key, Object.fromEntries(entries.map(([name, control]) => [name, control.value]))]);
    }
    return rows.length ? Object.fromEntries(rows) : undefined;
  }
  const table = el('table', 'response-table', el('thead', '', header), body);
  return { node: tableFrame(table), read };
}

function singleResponse(item, value, name, change, inline) {
  const node = el('div', 'subchoices');
  const inputs = [];
  const clear = el('button', 'plain', 'لغو انتخاب تکمیلی');
  clear.type = 'button';
  clear.hidden = !value;
  for (const [index, key] of item.response.rowKeys.entries()) {
    const [label, text] = item.rows[index];
    const selected = value === key;
    const row = el(change ? 'label' : 'div', 'suboption');
    if (change) {
      const input = el('input');
      Object.assign(input, { name, type: 'radio', value: key, checked: selected });
      input.onchange = () => {
        clear.hidden = false;
        change();
      };
      inputs.push(input);
      row.append(input);
    } else {
      row.append(el('bdi', 'print-check', selected ? '☑' : '☐'));
    }
    row.append(el('small', '', inline(label), ')'), el('span', '', inline(text)));
    node.append(row);
  }
  if (change) {
    clear.onclick = () => {
      for (const input of inputs) input.checked = false;
      clear.hidden = true;
      change();
      inputs[0].focus();
    };
    node.append(clear);
  }
  return { node, read: () => inputs.find(input => input.checked)?.value };
}

export function responseFields(question, answer, change, inline, reference) {
  const item = question.supplement;
  const { key, type } = item.response;
  const value = answer.supplement?.[key];
  const group = el('fieldset', 'supplement response', el('legend', '', inline(item.title)));
  if (item.refs?.length) group.append(el('div', 'refs', ...item.refs.map(id => reference(id))));
  if (item.text) group.append(el('p', '', inline(item.text)));
  const fields = type === 'table'
    ? tableResponse(item, value, change, inline)
    : singleResponse(item, value, question.id + '.' + key, change, inline);
  group.append(fields.node);
  return { group, read: fields.read };
}
