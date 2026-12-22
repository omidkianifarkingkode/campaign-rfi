import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { validate } from '../tools/project.mjs';
import { loadContent } from '../src/content.js';
import { activeFollowUp, answeredCount, blank, empty, pack, verify } from '../src/answers.js';
import { clearFilters, makeFilter } from '../src/filters.js';

const model = await validate();
const anchors = [
  ['Q-03', 'sharedActivityAcrossCampaigns'], ['Q-07', 'Q-114'], ['Q-12', 'Q-115'],
  ['Q-17', 'Q-116'], ['Q-27', 'Q-117'], ['Q-31', 'scoreOrderAndPrecision'],
  ['Q-48', 'deadlineBoundaryAndPriority'], ['Q-55', 'Q-118'], ['Q-60', 'overlappingPrizeEligibility'],
  ['Q-40', 'reportedProfileDisplay'], ['Q-27', 'unsupportedGameVersion'], ['Q-63', 'failedPrizeDelivery'],
  ['Q-96', 'Q-119'], ['Q-74', 'purchaseAdjustmentAndAttribution'],
  ['Q-102', 'partialBulkCompensation'], ['Q-113', 'pendingMessageEligibility']
];

test('The additions occupy their declared positions and stripping them restores the reviewed chapter', () => {
  const prior = structuredClone(model.ready);
  const added = [], children = [];
  for (const [anchor, id] of anchors) {
    const section = prior.find(s => s.questions.some(q => q.id === anchor));
    const at = section.questions.findIndex(q => q.id === anchor);
    const q = section.questions[at];
    if (id.startsWith('Q-')) {
      assert.equal(section.questions[at + 1].id, id);
      assert.deepEqual(model.sections.find(s => s.id === section.id).extraIds, [id]);
      added.push(...section.questions.splice(at + 1, 1));
    } else {
      assert.deepEqual(q.followUps.map(f => f.key), [id]);
      children.push(...q.followUps);
      delete q.followUps;
    }
  }
  assert.equal(createHash('sha256').update(JSON.stringify(prior)).digest('hex'),
    'be9cee96cd33abe1855cfbd043a4b510b51517e2335410b6862dbdd5e481a3c4');
  const inventory = items => [items.filter(i => i.type === 'single').length, items.filter(i => i.type === 'multi').length,
    items.reduce((total, item) => total + Object.keys(item.options).length, 0)];
  assert.deepEqual(inventory(added), [2, 4, 34]);
  assert.deepEqual(inventory(children), [8, 2, 43]);
  assert.deepEqual(children.filter(c => c.showWhen).map(c => c.key), ['sharedActivityAcrossCampaigns']);
  const notes = model.ready.flatMap(s => s.notes);
  assert.equal(notes.length, 42);
  const data = [...notes, ...model.questions, ...children, ...model.questions.map(q => q.supplement).filter(Boolean)];
  assert.equal(data.filter(x => x.table || x.headers).length, 106);
  assert.doesNotMatch(JSON.stringify(model.files), /reviewItem|placementReason|anchorText|apply-additions/);
});

test('Section extras cannot overlap ranges, decisions or each other and must have a matching question', async () => {
  for (const bad of [null, 'Q-114', [114], ['Q-0114'], ['Q-114','Q-114'], ['Q-02'], ['Q-03'], ['Q-08'], ['Q-115'], [], ['Q-114','Q-120']]) {
    const index = JSON.parse(model.files['manifest.json']);
    index.sections[0].extraIds = bad;
    await assert.rejects(loadContent(file => file === 'manifest.json' ? JSON.stringify(index) : model.files[file]),
      /extraIds|بازه|غایب|تکراری/);
  }
  for (const id of ['Q-08', 'Q-115']) {
    const index = JSON.parse(model.files['manifest.json']);
    const first = index.sections[0];
    first.extraIds = [id];
    const section = JSON.parse(model.files[first.file]);
    section.questions.at(-1).id = id;
    await assert.rejects(loadContent(file => file === 'manifest.json' ? JSON.stringify(index) :
      file === first.file ? JSON.stringify(section) : model.files[file]), /تکراری/);
  }
});

test('Malformed follow-ups and incomplete added questions are rejected before rendering', async () => {
  const source = model.sections[0].file;
  for (const change of [
    (f, q) => q.followUps.push(f), f => { f.key = ''; }, f => { f.id = 'Q-120'; },
    f => { f.showWhen.parentOptionLabel += '!'; }, f => { f.showWhen.parentOption = 'z'; },
    f => { f.showWhen.allowTextOnlyOptIn = 1; }, f => { f.showWhen.optInLabel = ' '; },
    f => { f.type = 'table'; }, f => { f.options.a = ' '; }, f => { f.audience = []; },
    f => { f.refs.push('Q-120'); }, f => { f.table.rows[0].pop(); }, f => { f.context = ''; },
    (f, q, list) => { list[3].followUps = [{ ...f, key: list[3].supplement.response.key }]; },
    (f, q, list) => { list[4].followUps = [f]; },
    (f, q, list) => { list.at(-1).refs = ['Q-999']; }, (f, q, list) => { delete list.at(-1).placeholder; },
    (f, q, list) => { list.at(-1).table.rows[0].pop(); }
  ]) {
    const section = JSON.parse(model.files[source]);
    const q = section.questions[0];
    change(q.followUps[0], q, section.questions);
    await assert.rejects(loadContent(file => file === source ? JSON.stringify(section) : model.files[file]),
      /followUps|Q-114/);
  }
});

test('Only active follow-up responses affect counts, flags and answer searches', () => {
  const state = empty();
  const q = model.questions[0], f = q.followUps[0];
  const child = { ...blank(), check: true, text: 'hidden-sample', optIn: true };
  const a = state.answers[q.id] = { ...blank(), followUps: { [f.key]: child } };
  const filter = makeFilter(model);
  const run = fields => filter([q], { ...clearFilters(), ...fields }, state).length;
  for (const [picks, text, optIn, active, count] of [
    [[], ' ', true, false, 0], [['a'], '', true, false, 1], [['b'], '', true, false, 1],
    [['c'], '', false, true, 1], [[], 'متن', false, false, 1], [[], 'متن', true, true, 1]
  ]) {
    Object.assign(a, { picks, text });
    child.optIn = optIn;
    assert.equal(activeFollowUp(f, a), active);
    assert.equal(answeredCount([q], state), count);
    assert.equal(run({ search: child.text }), Number(active));
    assert.equal(run({ status: 'flag' }), Number(active));
    assert.equal(run({ team: 'گیم دیزاین', search: f.short }), 1);
    assert.deepEqual(verify(model, pack(model, state)), state);
  }
  const last = model.questions.at(-1);
  const other = { ...blank(), check: true, text: ' ' };
  state.answers[last.id] = { ...blank(), followUps: { [last.followUps[0].key]: other } };
  assert.equal(answeredCount([last], state), 0);
  other.text = 'only follow-up text';
  assert.equal(answeredCount([last], state), 1);
});

test('Unknown or malformed child answers never replace a valid response', () => {
  const q = model.questions[0], f = q.followUps[0], state = empty();
  state.answers[q.id] = { ...blank(), picks: ['c'], followUps: { [f.key]: { ...blank(), picks: ['a'], optIn: false } } };
  const good = pack(model, state);
  for (const mutate of [
    (a, v) => { a.followUps.unknown = v; }, a => { a.followUps = null; },
    (a, v) => { v.choices[0] += 'x'; }, (a, v) => { v.question += 'x'; },
    (a, v) => { v.picks[0] = 'z'; }, (a, v) => { v.optIn = 'yes'; },
    (a, v) => { v.active = true; }, (a, v) => { v.check = 1; }, (a, v) => { v.text = {}; },
    (a, v) => { v.picks.push('b'); v.choices.push(f.options.b); }
  ]) {
    const bad = structuredClone(good);
    mutate(bad.answers[q.id], bad.answers[q.id].followUps[f.key]);
    assert.throws(() => verify(model, bad), /Q-03/);
    assert.deepEqual(verify(model, good), state);
  }
});
