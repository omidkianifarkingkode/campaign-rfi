import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, cp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { buildProject } from '../tools/build.mjs';
import { devServer } from '../tools/dev.mjs';
import { validate } from '../tools/project.mjs';
import { latinDigits } from '../src/filters.js';

const model = await validate();
const key = 'campaign-rfi-fa-v1-' + model.project;
const activeSections = ['3.1', '3.2', '3.3', '3.4', '3.5', '3.6', '3.7', '3.8', '3.9', '3.10', '3.11', '3.12', '3.13', '3.14', '3.15', '3.16'];
const notificationIds = ['Q-105', 'Q-106', 'Q-107', 'Q-108', 'Q-109', 'Q-110', 'Q-111', 'Q-112', 'Q-113'];
const notificationDesignIds = ['Q-105', 'Q-110', 'Q-111'];
const accessIds = ['Q-97', 'Q-98', 'Q-99', 'Q-100', 'Q-101', 'Q-102', 'Q-103', 'Q-104'];
const historyIds = ['Q-90', 'Q-91', 'Q-92', 'Q-93', 'Q-94', 'Q-95', 'Q-96'];
const historyDesignIds = ['Q-90', 'Q-91', 'Q-92', 'Q-95'];
const missionIds = ['Q-82', 'Q-83', 'Q-84', 'Q-85', 'Q-86', 'Q-87', 'Q-88', 'Q-89'];
const analyticsIds = ['Q-73', 'Q-74', 'Q-75', 'Q-76', 'Q-77', 'Q-78', 'Q-79', 'Q-80', 'Q-81'];
const profileIds = ['Q-18', 'Q-19', 'Q-20', 'Q-21', 'Q-22'];
const integrationIds = ['Q-23', 'Q-24', 'Q-25', 'Q-26', 'Q-27'];
const scoringIds = ['Q-28', 'Q-29', 'Q-30', 'Q-31', 'Q-32', 'Q-33', 'Q-34'];
const moderationIds = ['Q-35', 'Q-36', 'Q-37', 'Q-38', 'Q-39', 'Q-40', 'Q-41'];
const moderationDesignIds = ['Q-35', 'Q-36', 'Q-37', 'Q-38', 'Q-40'];
const rankingIds = ['Q-42', 'Q-43', 'Q-44', 'Q-45', 'Q-46', 'Q-47'];
const tieIds = ['Q-43', 'Q-44', 'Q-45'];
const finalizationIds = ['Q-48', 'Q-49', 'Q-50', 'Q-51', 'Q-52', 'Q-53', 'Q-54', 'Q-55'];
const finalizationDesignIds = ['Q-48', 'Q-49', 'Q-51', 'Q-52'];
const prizeIds = ['Q-56', 'Q-57', 'Q-58', 'Q-59', 'Q-60', 'Q-61', 'Q-62', 'Q-63', 'Q-64'];
const prizeDesignIds = ['Q-57', 'Q-61'];
const supportIds = ['Q-65', 'Q-66', 'Q-67', 'Q-68', 'Q-69', 'Q-70', 'Q-71', 'Q-72'];
const activeQuestionIds = [
  'Q-03', 'Q-04', 'Q-05', 'Q-06', 'Q-07', 'Q-114',
  'Q-08', 'Q-09', 'Q-10', 'Q-11', 'Q-12', 'Q-115',
  'Q-13', 'Q-14', 'Q-15', 'Q-16', 'Q-17', 'Q-116',
  ...profileIds, ...integrationIds, 'Q-117', ...scoringIds, ...moderationIds, ...rankingIds, ...finalizationIds, 'Q-118',
  ...prizeIds, ...supportIds, ...analyticsIds, ...missionIds, ...historyIds, 'Q-119', ...accessIds, ...notificationIds
];
const fixture = JSON.parse(await readFile('tools/fixture-v1.json', 'utf8'));
const profiles = {
  desktop: { viewport: { width: 1366, height: 850 } },
  mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
};
let browser;
let offline;
let priorUrl;
let directory;

before(async () => {
  directory = await mkdtemp(join(tmpdir(), 'campaign-rfi-'));
  await cp('content', join(directory, 'content'), { recursive: true });
  const result = await buildProject(directory);
  offline = pathToFileURL(result.output).href;
  const prior = join(directory, 'pending');
  await cp('content', join(prior, 'content'), { recursive: true });
  const manifest = JSON.parse(model.files['manifest.json']);
  Object.assign(manifest.sections.at(-1), { status: 'pending', file: null });
  await writeFile(join(prior, 'content', 'manifest.json'), JSON.stringify(manifest));
  priorUrl = pathToFileURL((await buildProject(prior)).output).href;
  await mkdir('test-results', { recursive: true });
  for (const channel of ['chrome', 'msedge', 'chromium']) {
    try {
      browser = await chromium.launch({ channel });
      console.log(channel, browser.version());
      break;
    } catch (error) {
      if (channel === 'chromium') throw error;
    }
  }
});
after(async () => {
  await browser?.close();
  if (directory) await rm(directory, { recursive: true, force: true });
});

async function session(t, device = 'desktop', local = false) {
  const context = await browser.newContext({ ...profiles[device], offline: !local });
  const page = await context.newPage();
  const problems = [];
  page.setDefaultTimeout(4500);
  page.on('pageerror', error => problems.push(error.message));
  page.on('request', request => {
    const url = new URL(request.url());
    if (!local && (url.protocol !== 'file:' || !request.isNavigationRequest())) problems.push(request.url());
    if (local && url.hostname !== '127.0.0.1') problems.push(request.url());
  });
  t.after(async () => {
    await context.close();
    assert.deepEqual(problems, []);
  });
  return page;
}

async function fits(page) {
  await page.evaluate(() => document.fonts.ready);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}

const ids = (page, selector) => page.locator(selector).evaluateAll(nodes => nodes.map(n => n.textContent));
const storage = page => page.evaluate(name => localStorage.getItem(name), key);

async function checkProgress(page, answered, total = activeQuestionIds.length) {
  const fa = n => n.toLocaleString('fa-IR');
  assert.equal(await page.textContent('#numbers'), fa(answered) + ' از ' + fa(total));
}

async function importAnswers(page, data) {
  await page.click('#files');
  await page.setInputFiles('#import', {
    name: 'answers.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data))
  });
  await page.click('#confirm');
}

test('All four original period choices migrate from both local storage and file import', async t => {
  const page = await session(t);
  const old = await readFile('reference/Campaign-RFI-FA.html', 'utf8');
  const legacy = JSON.parse(old.match(/id="rfi-data">([^]*?)<\/script>/)[1]).sections[0].questions[1];
  const current = model.questions.find(q => q.id === legacy.id);
  await page.goto(offline + '#' + legacy.id);
  for (const [pick, expected] of Object.entries({ a: ['a'], b: ['b'], c: ['c'], d: ['b', 'a', 'c'] })) {
    const data = structuredClone(fixture);
    data.answers[legacy.id] = {
      question: legacy.text, picks: [pick], choices: [legacy.options[pick]], text: 'یادداشت ' + pick, check: true
    };
    const target = structuredClone(data);
    target.answers[legacy.id].picks = expected;
    target.answers[legacy.id].choices = expected.map(k => current.options[k]);
    for (const via of ['file', 'storage']) {
      if (via === 'file') {
        await importAnswers(page, data);
      } else {
        await page.evaluate(([key, data]) => localStorage.setItem(key, JSON.stringify(data)), [key, data]);
        await page.reload();
      }
      const rewritten = via === 'file' || ['a', 'd'].includes(pick);
      assert.deepEqual(JSON.parse(await storage(page)), rewritten ? { ...target, sections: activeSections } : target);
      assert.deepEqual(await page.locator('#Q-04 .option input:checked').evaluateAll(nodes => nodes.map(n => n.value)), expected);
      assert.equal(await page.inputValue('#text-Q-04'), data.answers[legacy.id].text);
      assert.ok(await page.isChecked('#Q-04 .flag input'));
      await checkProgress(page, 4);
    }
  }
});

test('Incompatible legacy combinations and invalid supplemental values cannot replace valid answers', async t => {
  const page = await session(t);
  await page.goto(offline + '#Q-04');
  await page.fill('#text-Q-04', 'پاسخ محفوظ');
  const existing = await storage(page);
  const invalid = JSON.parse(existing);
  const old = model.questions[1].legacyChoices[1];
  invalid.answers['Q-04'].picks = [old.key, 'b'];
  invalid.answers['Q-04'].choices = [old.label, model.questions[1].options.b];
  const badTable = structuredClone(fixture);
  badTable.answers['Q-06'].supplement = { contentResponsibilities: { a: { withoutUpdate: 'maybe' } } };
  const badSingle = structuredClone(fixture);
  badSingle.answers['Q-07'].supplement = { scoringRuleImpact: 'missing' };
  for (const data of [invalid, badTable, badSingle]) {
    await page.click('#files');
    await page.setInputFiles('#import', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
    await page.waitForFunction(() => document.querySelector('#load-status').textContent.includes('حفظ شدند'));
    assert.ok(await page.isHidden('#confirm'));
    assert.equal(await storage(page), existing);
    await page.click('#close');
  }
  const raw = JSON.stringify(invalid);
  await page.evaluate(([key, raw]) => localStorage.setItem(key, raw), [key, raw]);
  await page.reload();
  assert.match(await page.textContent('#save'), /ناسازگار/);
  await page.fill('#text-Q-04', 'آزمون حفاظت');
  assert.equal(await storage(page), raw);
});

test('Any combination of periods and free text can be answered and cleared independently', async t => {
  const page = await session(t);
  await page.goto(offline + '#Q-04');
  const inputs = page.locator('#Q-04 .option input[type=checkbox]');
  assert.deepEqual(await inputs.evaluateAll(nodes => nodes.map(n => n.value)), ['b', 'a', 'c']);
  await page.fill('#text-Q-04', 'توضیح مستقل');
  for (const selected of [[], ['b'], ['a'], ['c'], ['b','c'], ['b','a'], ['a','c'], ['b','a','c']]) {
    for (const [i, id] of ['b','a','c'].entries()) await inputs.nth(i).setChecked(selected.includes(id));
    await page.reload();
    const answer = JSON.parse(await storage(page)).answers['Q-04'];
    assert.deepEqual(answer.picks, selected);
    assert.deepEqual(answer.choices, selected.map(k => model.questions[1].options[k]));
    assert.equal(answer.text, 'توضیح مستقل');
    await checkProgress(page, 1);
  }
  await page.click('#Q-04 .cardfoot button');
  assert.equal(await page.inputValue('#text-Q-04'), 'توضیح مستقل');
  await page.fill('#text-Q-04', '');
  await checkProgress(page, 0);
});

test('Edit single, multiple, independent text and flag, preserve editing view and reopen', async t => {
  const page = await session(t);
  await page.goto(offline + '#3.1');
  await page.selectOption('#status', 'empty');
  await page.check('#Q-03 input[value=a]');
  await page.check('#Q-03 input[value=b]');
  assert.equal(await page.locator('#Q-03 .option :checked').count(), 1);
  await page.click('#Q-03 .cardfoot button');
  await checkProgress(page, 0);
  await page.check('#Q-03 input[value=b]');
  await page.check('#Q-06 input[value=a]');
  await page.check('#Q-06 input[value=d]');
  await page.check('#Q-05 .flag input');
  const text = '<img src=x onerror=alert(1)>\nفقط متن';
  await page.fill('#text-Q-07', '   ');
  await checkProgress(page, 2);
  await page.fill('#text-Q-07', text);
  await checkProgress(page, 3);
  assert.equal(await page.locator('main .question:visible').count(), 6);
  await page.click('#results button');
  assert.deepEqual(await ids(page, '#links .qid'), ['Q-04', 'Q-05', 'Q-114']);
  await page.selectOption('#status', 'flag');
  assert.deepEqual(await ids(page, '#links .qid'), ['Q-05']);
  await page.selectOption('#status', 'filled');
  assert.deepEqual(await ids(page, '#links .qid'), ['Q-03', 'Q-06', 'Q-07']);
  await page.click('#reset');
  await page.click('#pages a:first-child');
  const second = await page.context().newPage();
  await page.close();
  await second.goto(offline + '#Q-06');
  assert.equal(await second.inputValue('#text-Q-07'), text);
  assert.equal(await second.locator('.question img').count(), 0);
  assert.equal(await second.locator('#Q-06 .option :checked').count(), 2);
  assert.ok(await second.isChecked('#Q-05 .flag input'));
  assert.ok(await second.isChecked('#Q-03 input[value=b]'));
});

test('Bad file or cancelled import leaves the existing local response intact', async t => {
  const page = await session(t);
  await page.goto(offline + '#Q-03');
  await page.fill('#text-Q-03', 'مقدار قبلی');
  const original = await storage(page);
  await page.click('#files');
  await page.setInputFiles('#import', 'tools/fixture-v1.json');
  await page.waitForSelector('#confirm');
  await page.click('#close');
  assert.equal(await storage(page), original);
  await page.click('#files');
  for (const raw of ['{', JSON.stringify(fixture).replace('Q-03', 'Q-98'),
    JSON.stringify(fixture).replace(fixture.answers['Q-03'].choices[0], 'تغییر گزینه')]) {
    await page.setInputFiles('#import', { name: 'rejected.json', mimeType: 'application/json', buffer: Buffer.from(raw) });
    await page.waitForFunction(() => document.querySelector('#load-status').textContent.includes('حفظ شدند'));
    assert.ok(await page.isHidden('#confirm'));
    assert.equal(await storage(page), original);
  }
});

test('Incompatible stored data is protected and export remains available with storage denied', async t => {
  const page = await session(t, 'mobile');
  await page.goto(offline);
  await page.evaluate(name => localStorage.setItem(name, '{bad'), key);
  await page.reload();
  assert.ok(await page.isVisible('#save'));
  await page.click('#menu');
  await page.click('#pages a[href="#3.1"]');
  await page.fill('#text-Q-03', 'پاسخ جدید');
  assert.equal(await storage(page), '{bad');
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('denied'); } });
  });
  await page.reload();
  await page.fill('#text-Q-03', 'نمونهٔ محلی');
  assert.match(await page.textContent('#save'), /در دسترس نیست/);
  await page.click('#files');
  const download = page.waitForEvent('download');
  await page.click('#json');
  const exported = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  assert.equal(exported.answers['Q-03'].text, 'نمونهٔ محلی');
});

test('Successive upgrades from 3.1 through notifications retain previously stored answers', async t => {
  const copy = join(directory, 'extension');
  const content = join(copy, 'content');
  const path = join(content, 'manifest.json');
  const manifest = JSON.parse(model.files['manifest.json']);
  // Recreate the historical sequence without later chapter additions. Then upgrade to the current data.
  const appended = new Set(manifest.sections.flatMap(item => item.extraIds ?? []));
  for (const item of manifest.sections) delete item.extraIds;
  async function copyHistorical(file) {
    const data = JSON.parse(model.files[file]);
    data.questions = data.questions.filter(q => !appended.has(q.id));
    for (const q of data.questions) delete q.followUps;
    await writeFile(join(content, file), JSON.stringify(data));
  }
  const entry = manifest.sections.find(s => s.id === '3.2');
  const approved = { ...entry };
  const participation = manifest.sections.find(s => s.id === '3.3');
  const approvedParticipation = { ...participation };
  const profile = manifest.sections.find(s => s.id === '3.4');
  const approvedProfile = { ...profile };
  const integration = manifest.sections.find(s => s.id === '3.5');
  const approvedIntegration = { ...integration };
  const scoring = manifest.sections.find(s => s.id === '3.6');
  const approvedScoring = { ...scoring };
  const moderation = manifest.sections.find(s => s.id === '3.7');
  const approvedModeration = { ...moderation };
  const ranking = manifest.sections.find(s => s.id === '3.8');
  const approvedRanking = { ...ranking };
  const finalization = manifest.sections.find(s => s.id === '3.9');
  const approvedFinalization = { ...finalization };
  const prizes = manifest.sections.find(s => s.id === '3.10');
  const approvedPrizes = { ...prizes };
  const support = manifest.sections.find(s => s.id === '3.11');
  const approvedSupport = { ...support };
  const analytics = manifest.sections.find(s => s.id === '3.12');
  const approvedAnalytics = { ...analytics };
  const missions = manifest.sections.find(s => s.id === '3.13');
  const approvedMissions = { ...missions };
  const history = manifest.sections.find(s => s.id === '3.14');
  const approvedHistory = { ...history };
  const access = manifest.sections.find(s => s.id === '3.15');
  const approvedAccess = { ...access };
  const notifications = manifest.sections.find(s => s.id === '3.16');
  const approvedNotifications = { ...notifications };
  const section = JSON.parse(model.files[approved.file]);
  const original = await readFile('reference/Campaign-RFI-FA.html', 'utf8');
  const oldIndex = JSON.parse(original.match(/id="rfi-data">([^]*?)<\/script>/)[1]).index;
  // Keep the historical build independent of sections added to the live manifest.
  for (const [index, item] of manifest.sections.entries()) {
    if (item.id !== '3.1') Object.assign(item, { status: 'pending', file: null, title: oldIndex[index][0] });
  }
  await cp('content/pages', join(content, 'pages'), { recursive: true });
  const first = manifest.sections[0].file;
  await mkdir(join(content, 'sections'), { recursive: true });
  await copyHistorical(first);
  await writeFile(path, JSON.stringify(manifest));
  const { output, stats } = await buildProject(copy);
  assert.equal(stats.questions, 5);
  assert.equal(stats.options, 21);
  const page = await session(t);
  await page.goto(pathToFileURL(output).href);
  await restoreFixture(page, ['3.1'], 5);
  await page.click('#pages a[href="#3.1"]');
  await page.check('#Q-04 input[value=b]');
  await page.check('#Q-04 input[value=c]');
  await page.fill('input[name="contentResponsibilities.b.editor"]', 'نمونه');
  await page.selectOption('select[name="contentResponsibilities.f.withoutUpdate"]', 'no');
  await page.check('#Q-07 .suboption input[value=c]');
  const prior = JSON.parse(await storage(page));
  assert.deepEqual(prior.answers['Q-04'].picks, ['b', 'c']);
  assert.deepEqual(prior.answers['Q-06'].supplement.contentResponsibilities,
    { b: { editor: 'نمونه' }, f: { withoutUpdate: 'no' } });
  assert.equal(prior.answers['Q-07'].supplement.scoringRuleImpact, 'c');
  await copyHistorical(approved.file);
  Object.assign(entry, { status: approved.status, file: approved.file });
  await writeFile(path, JSON.stringify(manifest));
  const previous = await readFile(output);
  await assert.rejects(buildProject(copy), /عنوان/);
  assert.deepEqual(await readFile(output), previous);
  entry.title = section.title;
  await writeFile(path, JSON.stringify(manifest));
  const built = await buildProject(copy);
  assert.equal(built.stats.questions, 10);
  assert.equal(built.stats.options, 38);
  const withoutData = html => html.replace(/<script type="application\/json" id="content-data">[^]*?<\/script>/, '');
  assert.equal(withoutData(await readFile(output, 'utf8')), withoutData(previous.toString()));
  await page.reload();
  await checkProgress(page, 4, 10);
  assert.deepEqual(JSON.parse(await storage(page)), prior);
  assert.ok(await page.isChecked('#Q-04 input[value=b]'));
  assert.ok(await page.isChecked('#Q-04 input[value=c]'));
  assert.equal(await page.inputValue('input[name="contentResponsibilities.b.editor"]'), 'نمونه');
  assert.equal(await page.inputValue('select[name="contentResponsibilities.f.withoutUpdate"]'), 'no');
  assert.ok(await page.isChecked('#Q-07 .suboption input[value=c]'));
  await page.click('#pages a[href="#problem"]');
  assert.deepEqual(await ids(page, topicRow('3.2') + ' a'), ['Q-08', 'Q-09', 'Q-10', 'Q-11', 'Q-12']);
  assert.equal(await page.locator('main .topic-index a').count(), 10);
  await page.click('tbody a[href="#Q-10"]');
  assert.equal(await page.locator('main .question').count(), 5);
  assert.equal(await page.locator('main .option').count(), 17);
  assert.equal(await page.locator('main .question .suggestion').count(), 4);
  assert.equal(await page.locator('main .option :checked').count(), 0);
  assert.equal(await page.locator('#Q-10 tbody tr').count(), 3);
  assert.ok((await page.textContent('#Q-10')).includes(section.questions[2].context));
  assert.ok((await page.textContent('#Q-11')).includes(section.questions[3].context));
  assert.equal(await page.locator('.notes tbody tr').count(), 4);
  assert.equal(await page.locator('.notes .refs a').count(), 5);
  await page.selectOption('#team', 'تیم دیتا');
  assert.deepEqual(await ids(page, '#links .qid'), ['Q-10']);
  await page.selectOption('#team', 'مدیریت محصول');
  assert.deepEqual(await ids(page, '#links .qid'), ['Q-08', 'Q-11', 'Q-12']);
  await page.fill('#text-Q-08', 'نمونه');
  await page.reload();
  const saved = JSON.parse(await storage(page));
  for (const [id, answer] of Object.entries(prior.answers)) assert.deepEqual(saved.answers[id], answer);
  assert.equal(saved.answers['Q-08'].text, 'نمونه');
  assert.equal(await page.inputValue('#team'), '');
  await page.check('#Q-10 input[value=c]');
  await page.check('#Q-11 .flag input');
  const beforeParticipation = await storage(page);
  assert.deepEqual(JSON.parse(beforeParticipation).sections, ['3.1', '3.2']);
  await checkProgress(page, 6, 10);
  assert.equal(await page.locator('.footer a[href="#3.3"]').count(), 0);

  Object.assign(participation, approvedParticipation);
  await copyHistorical(participation.file);
  await writeFile(path, JSON.stringify(manifest));
  const upgraded = await buildProject(copy);
  assert.equal(upgraded.stats.questions, built.stats.questions + 5);
  assert.equal(upgraded.stats.options, built.stats.options + 18);
  const onceBuilt = await readFile(output);
  await buildProject(copy);
  assert.deepEqual(await readFile(output), onceBuilt);
  assert.equal(withoutData(onceBuilt.toString()), withoutData(previous.toString()));
  await page.reload();
  assert.equal(await storage(page), beforeParticipation);
  await checkProgress(page, 6, 15);
  assert.equal(await page.inputValue('#text-Q-08'), 'نمونه');
  assert.ok(await page.isChecked('#Q-10 input[value=c]'));
  assert.ok(await page.isChecked('#Q-11 .flag input'));
  await page.click('.footer a[href="#3.3"]');
  assert.match(await page.textContent('#results'), /۰ از ۵$/);
  assert.equal(await page.locator('main input:checked').count(), 0);
  assert.deepEqual(await page.locator('main textarea').evaluateAll(nodes => nodes.map(n => n.value)), Array(5).fill(''));
  await page.check('#Q-17 input[value=d]');
  await page.reload();
  const upgradedData = JSON.parse(await storage(page));
  assert.deepEqual(upgradedData.sections, ['3.1', '3.2', '3.3']);
  for (const [id, answer] of Object.entries(JSON.parse(beforeParticipation).answers)) {
    assert.deepEqual(upgradedData.answers[id], answer);
  }
  assert.deepEqual(upgradedData.answers['Q-17'].picks, ['d']);
  await page.check('#Q-16 input[value=b]');
  await page.check('#Q-16 input[value=c]');
  const beforeProfile = await storage(page);
  await checkProgress(page, 8, 15);
  assert.equal(await page.locator('.footer a[href="#3.4"]').count(), 0);

  await copyHistorical(approvedProfile.file);
  Object.assign(profile, { status: approvedProfile.status, file: approvedProfile.file });
  await writeFile(path, JSON.stringify(manifest));
  await assert.rejects(buildProject(copy), /عنوان/);
  assert.deepEqual(await readFile(output), onceBuilt);
  profile.title = approvedProfile.title;
  await writeFile(path, JSON.stringify(manifest));
  const current = await buildProject(copy);
  assert.equal(current.stats.questions, upgraded.stats.questions + 5);
  assert.equal(current.stats.options, upgraded.stats.options + 25);
  const profileBuild = await readFile(output);
  assert.equal(withoutData(profileBuild.toString()), withoutData(onceBuilt.toString()));
  await buildProject(copy);
  assert.deepEqual(await readFile(output), profileBuild);
  await page.reload();
  assert.equal(await storage(page), beforeProfile);
  await checkProgress(page, 8, 20);
  assert.ok(await page.isChecked('#Q-16 input[value=b]'));
  assert.ok(await page.isChecked('#Q-16 input[value=c]'));
  assert.ok(await page.isChecked('#Q-17 input[value=d]'));
  await page.click('.footer a[href="#3.4"]');
  assert.match(await page.textContent('#results'), /۰ از ۵$/);
  assert.deepEqual(await ids(page, 'main .question .qid'), profileIds);
  assert.equal(await page.locator('main input:checked').count(), 0);
  assert.deepEqual(await page.locator('main textarea').evaluateAll(nodes => nodes.map(n => n.value)), Array(5).fill(''));
  await page.check('#Q-19 input[value=a]');
  await page.check('#Q-19 input[value=d]');
  await page.reload();
  const withProfile = JSON.parse(await storage(page));
  assert.deepEqual(withProfile.sections, ['3.1', '3.2', '3.3', '3.4']);
  assert.deepEqual(withProfile.answers['Q-19'].picks, ['a', 'd']);
  for (const [id, answer] of Object.entries(JSON.parse(beforeProfile).answers)) {
    assert.deepEqual(withProfile.answers[id], answer);
  }

  const beforeIntegration = await storage(page);
  await checkProgress(page, 9, 20);
  assert.equal(await page.locator('.footer a[href="#3.5"]').count(), 0);
  Object.assign(integration, approvedIntegration);
  await copyHistorical(integration.file);
  await writeFile(path, JSON.stringify(manifest));
  const integrated = await buildProject(copy);
  assert.equal(integrated.stats.questions, current.stats.questions + 5);
  assert.equal(integrated.stats.options, current.stats.options + 18);
  const finalBuild = await readFile(output);
  assert.equal(withoutData(finalBuild.toString()), withoutData(profileBuild.toString()));
  await buildProject(copy);
  assert.deepEqual(await readFile(output), finalBuild);
  await page.reload();
  assert.equal(await storage(page), beforeIntegration);
  await checkProgress(page, 9, 25);
  assert.ok(await page.isChecked('#Q-19 input[value=a]'));
  assert.ok(await page.isChecked('#Q-19 input[value=d]'));
  await page.click('.footer a[href="#3.5"]');
  assert.match(await page.textContent('#results'), /۰ از ۵$/);
  assert.deepEqual(await ids(page, 'main .question .qid'), integrationIds);
  assert.equal(await page.locator('main input:checked').count(), 0);
  assert.deepEqual(await page.locator('main textarea').evaluateAll(nodes => nodes.map(n => n.value)), Array(5).fill(''));
  await page.check('#Q-23 input[value=d]');
  await page.reload();
  const withIntegration = JSON.parse(await storage(page));
  assert.deepEqual(withIntegration.sections, ['3.1', '3.2', '3.3', '3.4', '3.5']);
  assert.deepEqual(withIntegration.answers['Q-23'].picks, ['d']);
  for (const [id, answer] of Object.entries(withProfile.answers)) assert.deepEqual(withIntegration.answers[id], answer);

  const games = 'بازی اول، رکورد\nبازی دوم، پیشرفت';
  const activities = 'پیروزی، گزارش سرور\nتکمیل مأموریت، یک بار';
  await page.check('#Q-24 input[value=c]');
  await page.fill('#text-Q-24', games);
  await page.fill('#text-Q-26', activities);
  await checkProgress(page, 12, 25);
  const beforeScoring = await storage(page);
  assert.equal(await page.locator('a[href="#3.6"], a[href="#Q-28"]').count(), 0);
  Object.assign(scoring, approvedScoring);
  await copyHistorical(scoring.file);
  await writeFile(path, JSON.stringify(manifest));
  const scored = await buildProject(copy);
  assert.equal(scored.stats.questions, integrated.stats.questions + 7);
  assert.equal(scored.stats.options, integrated.stats.options + 34);
  const scoringBuild = await readFile(output);
  assert.equal(withoutData(scoringBuild.toString()), withoutData(finalBuild.toString()));
  await buildProject(copy);
  assert.deepEqual(await readFile(output), scoringBuild);
  await page.reload();
  assert.equal(await storage(page), beforeScoring);
  await checkProgress(page, 12, 32);
  assert.equal(await page.inputValue('#text-Q-24'), games);
  assert.equal(await page.inputValue('#text-Q-26'), activities);
  assert.ok(await page.isChecked('#Q-24 input[value=c]'));
  await page.click('.footer a[href="#3.6"]');
  assert.match(await page.textContent('#results'), /۰ از ۷$/);
  assert.deepEqual(await ids(page, 'main .question .qid'), scoringIds);
  assert.equal(await page.locator('main input:checked').count(), 0);
  assert.deepEqual(await page.locator('main textarea').evaluateAll(nodes => nodes.map(n => n.value)), Array(7).fill(''));
  await page.check('#Q-28 input[value=e]');
  await page.reload();
  const withScoring = JSON.parse(await storage(page));
  assert.deepEqual(withScoring.sections, ['3.1', '3.2', '3.3', '3.4', '3.5', '3.6']);
  assert.deepEqual(withScoring.answers['Q-28'].picks, ['e']);
  for (const [id, answer] of Object.entries(JSON.parse(beforeScoring).answers)) {
    assert.deepEqual(withScoring.answers[id], answer);
  }

  const beforeModeration = await storage(page);
  await checkProgress(page, 13, 32);
  assert.equal(await page.locator('a[href="#3.7"], a[href="#Q-35"]').count(), 0);
  Object.assign(moderation, approvedModeration);
  await copyHistorical(moderation.file);
  await writeFile(path, JSON.stringify(manifest));
  const moderated = await buildProject(copy);
  assert.equal(moderated.stats.questions, scored.stats.questions + 7);
  assert.equal(moderated.stats.options, scored.stats.options + 38);
  const moderationBuild = await readFile(output);
  assert.equal(withoutData(moderationBuild.toString()), withoutData(scoringBuild.toString()));
  await buildProject(copy);
  assert.deepEqual(await readFile(output), moderationBuild);
  await page.reload();
  assert.equal(await storage(page), beforeModeration);
  await checkProgress(page, 13, 39);
  assert.ok(await page.isChecked('#Q-28 input[value=e]'));
  await page.click('.footer a[href="#3.7"]');
  assert.match(await page.textContent('#results'), /۰ از ۷$/);
  assert.deepEqual(await ids(page, 'main .question .qid'), moderationIds);
  assert.equal(await page.locator('main input:checked').count(), 0);
  assert.deepEqual(await page.locator('main textarea').evaluateAll(nodes => nodes.map(n => n.value)), Array(7).fill(''));
  for (const [id, value] of [['Q-24', games], ['Q-26', activities]]) {
    await page.click('.note .refs a[href="#' + id + '"]');
    assert.equal(await page.evaluate(() => document.activeElement.id), id);
    assert.equal(await page.inputValue('#text-' + id), value);
    await page.click('.brief .jump[href="#notes-3.5"]');
    assert.equal(await page.locator('.notes .note:last-of-type tbody tr').count(), 3);
    assert.equal(await storage(page), beforeModeration);
    await page.click('#pages a[href="#3.7"]');
  }
  await page.check('#Q-41 input[value=d]');
  await page.reload();
  const withModeration = JSON.parse(await storage(page));
  assert.deepEqual(withModeration.sections, ['3.1', '3.2', '3.3', '3.4', '3.5', '3.6', '3.7']);
  assert.deepEqual(withModeration.answers['Q-41'].picks, ['d']);
  for (const [id, answer] of Object.entries(withScoring.answers)) assert.deepEqual(withModeration.answers[id], answer);

  await page.fill('#text-Q-37', 'بازی اول، تکمیل مرحله\nبازی دوم، تعداد برد');
  await page.check('#Q-38 .flag input');
  const beforeRanking = await storage(page);
  await checkProgress(page, 15, 39);
  assert.equal(await page.locator('a[href="#3.8"], a[href="#Q-42"]').count(), 0);
  await page.click('#pages a[href="#3.6"]');
  assert.deepEqual(await ids(page, '#Q-32 .pending-ref'), ['Q-43', 'Q-45']);
  assert.equal(await page.locator('#Q-32 .supplement a').count(), 0);
  Object.assign(ranking, approvedRanking);
  await copyHistorical(ranking.file);
  await writeFile(path, JSON.stringify(manifest));
  const ranked = await buildProject(copy);
  assert.equal(ranked.stats.questions, moderated.stats.questions + 6);
  assert.equal(ranked.stats.options, moderated.stats.options + 29);
  const rankingBuild = await readFile(output);
  assert.equal(withoutData(rankingBuild.toString()), withoutData(moderationBuild.toString()));
  await buildProject(copy);
  assert.deepEqual(await readFile(output), rankingBuild);
  await page.reload();
  assert.equal(await storage(page), beforeRanking);
  await checkProgress(page, 15, 45);
  await page.click('#Q-32 .supplement a[href="#Q-44"]');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'Q-44');
  assert.match(await page.textContent('#results'), /۰ از ۶$/);
  assert.deepEqual(await ids(page, 'main .question .qid'), rankingIds);
  assert.equal(await page.locator('main input:checked').count(), 0);
  assert.deepEqual(await page.locator('main textarea').evaluateAll(nodes => nodes.map(n => n.value)), Array(6).fill(''));
  await page.check('#Q-43 input[value=a]');
  await page.reload();
  const withRanking = JSON.parse(await storage(page));
  assert.deepEqual(withRanking.sections, ['3.1', '3.2', '3.3', '3.4', '3.5', '3.6', '3.7', '3.8']);
  assert.deepEqual(withRanking.answers['Q-43'].picks, ['a']);
  for (const [id, answer] of Object.entries(JSON.parse(beforeRanking).answers)) {
    assert.deepEqual(withRanking.answers[id], answer);
  }

  const criteria = 'اولویت اول، تعداد برد\nاولویت دوم، زمان';
  await page.check('#Q-44 input[value=f]');
  await page.fill('#text-Q-44', criteria);
  await page.check('#Q-47 .flag input');
  const beforeFinalization = await storage(page);
  await checkProgress(page, 17, 45);
  assert.equal(await page.locator('a[href="#3.9"], a[href="#Q-48"]').count(), 0);
  Object.assign(finalization, approvedFinalization);
  await copyHistorical(finalization.file);
  await writeFile(path, JSON.stringify(manifest));
  const finalized = await buildProject(copy);
  assert.equal(finalized.stats.questions, ranked.stats.questions + 8);
  assert.equal(finalized.stats.options, ranked.stats.options + 28);
  const finalizationBuild = await readFile(output);
  assert.equal(withoutData(finalizationBuild.toString()), withoutData(rankingBuild.toString()));
  await buildProject(copy);
  assert.deepEqual(await readFile(output), finalizationBuild);
  await page.reload();
  assert.equal(await storage(page), beforeFinalization);
  await checkProgress(page, 17, 53);
  assert.ok(await page.isChecked('#Q-44 input[value=f]'));
  assert.equal(await page.inputValue('#text-Q-44'), criteria);
  assert.ok(await page.isChecked('#Q-47 .flag input'));
  await page.click('.footer a[href="#3.9"]');
  assert.match(await page.textContent('#results'), /۰ از ۸$/);
  assert.deepEqual(await ids(page, 'main .question .qid'), finalizationIds);
  assert.equal(await page.locator('main input:checked').count(), 0);
  assert.deepEqual(await page.locator('main textarea').evaluateAll(nodes => nodes.map(n => n.value)), Array(8).fill(''));
  await page.check('#Q-48 input[value=b]');
  await page.reload();
  const withFinalization = JSON.parse(await storage(page));
  assert.deepEqual(withFinalization.sections, ['3.1', '3.2', '3.3', '3.4', '3.5', '3.6', '3.7', '3.8', '3.9']);
  assert.deepEqual(withFinalization.answers['Q-48'].picks, ['b']);
  for (const [id, answer] of Object.entries(JSON.parse(beforeFinalization).answers)) {
    assert.deepEqual(withFinalization.answers[id], answer);
  }

  await page.check('#Q-48 input[value=c]');
  await page.fill('#text-Q-48', 'مهلت تکمیل مرحله\nمهلت ارسال نتیجه');
  await page.check('#Q-55 .flag input');
  const beforePrizes = await storage(page);
  await checkProgress(page, 18, 53);
  assert.equal(await page.locator('a[href="#3.10"], a[href="#Q-56"]').count(), 0);
  await page.click('#pages a[href="#3.2"]');
  assert.deepEqual(await ids(page, '#Q-12 .pending-ref'), ['Q-58', 'Q-60']);
  assert.equal(await page.locator('#Q-12 .supplement a').count(), 0);
  Object.assign(prizes, approvedPrizes);
  await copyHistorical(prizes.file);
  await writeFile(path, JSON.stringify(manifest));
  const expanded = await buildProject(copy);
  assert.equal(expanded.stats.questions, finalized.stats.questions + 9);
  assert.equal(expanded.stats.options, finalized.stats.options + 41);
  const prizeBuild = await readFile(output);
  assert.equal(withoutData(prizeBuild.toString()), withoutData(finalizationBuild.toString()));
  await buildProject(copy);
  assert.deepEqual(await readFile(output), prizeBuild);
  await page.reload();
  assert.equal(await storage(page), beforePrizes);
  await checkProgress(page, 18, 62);
  await page.click('#Q-12 .supplement a[href="#Q-58"]');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'Q-58');
  assert.match(await page.textContent('#results'), /۰ از ۹$/);
  assert.deepEqual(await ids(page, 'main .question .qid'), prizeIds);
  assert.equal(await page.locator('main input:checked').count(), 0);
  assert.deepEqual(await page.locator('main textarea').evaluateAll(nodes => nodes.map(n => n.value)), Array(9).fill(''));
  await page.check('#Q-56 input[value=c]');
  await page.reload();
  const withPrizes = JSON.parse(await storage(page));
  assert.deepEqual(withPrizes.sections, ['3.1', '3.2', '3.3', '3.4', '3.5', '3.6', '3.7', '3.8', '3.9', '3.10']);
  assert.deepEqual(withPrizes.answers['Q-56'].picks, ['c']);
  assert.deepEqual(withPrizes.answers['Q-03'], fixture.answers['Q-03']);
  for (const [id, answer] of Object.entries(JSON.parse(beforePrizes).answers)) {
    assert.deepEqual(withPrizes.answers[id], answer);
  }

  await page.check('#Q-63 .flag input');
  await page.check('#Q-64 input[value=a]');
  await page.check('#Q-64 input[value=b]');
  await page.fill('#text-Q-64', 'پیام بازی با تیم بازی\nپیام کمپین با مارکتینگ');
  const beforeSupport = await storage(page);
  await checkProgress(page, 20, 62);
  assert.equal(await page.locator('a[href="#3.11"], a[href="#Q-65"]').count(), 0);
  await page.click('#pages a[href="#3.7"]');
  for (const device of Object.keys(profiles)) {
    const previousPage = await session(t, device);
    await previousPage.goto(pathToFileURL(output).href + '#3.7');
    await previousPage.evaluate(() => { window.print = () => window.dispatchEvent(new Event('beforeprint')); });
    for (const root of ['main', '#paper']) {
      if (root === '#paper') {
        await previousPage.click('#files');
        await previousPage.click('#print-view');
        await previousPage.emulateMedia({ media: 'print' });
      }
      assert.deepEqual(await ids(previousPage, root + ' .pending-ref[dir=ltr]'), ['Q-69', 'Q-65', 'Q-68']);
      assert.ok(await previousPage.locator(root + ' .pending-ref').evaluateAll(nodes =>
        nodes.every(node => !node.closest('a') && node.getClientRects().length === 1)));
    }
    await previousPage.close();
  }
  Object.assign(support, approvedSupport);
  await copyHistorical(support.file);
  await writeFile(path, JSON.stringify(manifest));
  const supported = await buildProject(copy);
  assert.equal(supported.stats.questions, expanded.stats.questions + 8);
  assert.equal(supported.stats.options, expanded.stats.options + 48);
  const supportBuild = await readFile(output);
  assert.equal(withoutData(supportBuild.toString()), withoutData(prizeBuild.toString()));
  await buildProject(copy);
  assert.deepEqual(await readFile(output), supportBuild);
  await page.reload();
  assert.equal(await storage(page), beforeSupport);
  await checkProgress(page, 20, 70);
  await page.click('#Q-40 .supplement a[href="#Q-65"]');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'Q-65');
  assert.match(await page.textContent('#results'), /۰ از ۸$/);
  assert.deepEqual(await ids(page, 'main .question .qid'), supportIds);
  assert.equal(await page.locator('main input:checked').count(), 0);
  assert.deepEqual(await page.locator('main textarea').evaluateAll(nodes => nodes.map(n => n.value)), Array(8).fill(''));
  await page.check('#Q-66 input[value=j]');
  await page.reload();
  const withSupport = JSON.parse(await storage(page));
  assert.deepEqual(withSupport.sections, ['3.1', '3.2', '3.3', '3.4', '3.5', '3.6', '3.7', '3.8', '3.9', '3.10', '3.11']);
  assert.deepEqual(withSupport.answers['Q-66'].picks, ['j']);
  assert.deepEqual(withSupport.answers['Q-66'].choices, ['Prize']);
  assert.deepEqual(withSupport.answers['Q-03'], fixture.answers['Q-03']);
  for (const [id, answer] of Object.entries(JSON.parse(beforeSupport).answers)) {
    assert.deepEqual(withSupport.answers[id], answer);
  }

  await page.check('#Q-71 .flag input');
  await page.check('#Q-72 input[value=d]');
  await page.fill('#text-Q-72', 'زمان دریافت درخواست\nزمان اعلام نتیجه');
  await checkProgress(page, 22, 70);
  const beforeAnalytics = await storage(page);
  await page.click('#pages a[href="#problem"]');
  assert.deepEqual(await ids(page, topicRow('3.10') + ' a'), prizeIds);
  assert.deepEqual(await ids(page, topicRow('3.11') + ' a'), supportIds);
  assert.equal(await page.locator(topicRow('3.12') + ' .pending').count(), 1);
  assert.equal(await page.locator(topicRow('3.12') + ' a').count(), 0);
  assert.equal(await page.locator('a[href="#3.12"], a[href="#Q-73"], #section option[value="3.12"]').count(), 0);
  await page.click('#pages a[href="#3.11"]');
  Object.assign(analytics, approvedAnalytics);
  await copyHistorical(analytics.file);
  await writeFile(path, JSON.stringify(manifest));
  const withReports = await buildProject(copy);
  assert.equal(withReports.stats.questions, supported.stats.questions + 9);
  assert.equal(withReports.stats.options, supported.stats.options + 61);
  const analyticsBuild = await readFile(output);
  assert.equal(withoutData(analyticsBuild.toString()), withoutData(supportBuild.toString()));
  await buildProject(copy);
  assert.deepEqual(await readFile(output), analyticsBuild);
  await page.reload();
  assert.equal(await storage(page), beforeAnalytics);
  await checkProgress(page, 22, 79);
  assert.ok(await page.isChecked('#Q-71 .flag input'));
  assert.ok(await page.isChecked('#Q-72 input[value=d]'));
  assert.equal(await page.inputValue('#text-Q-72'), 'زمان دریافت درخواست\nزمان اعلام نتیجه');
  await page.click('.footer a[href="#3.12"]');
  assert.match(await page.textContent('#results'), /۰ از ۹$/);
  assert.deepEqual(await ids(page, 'main .question .qid'), analyticsIds);
  assert.equal(await page.locator('main input:checked').count(), 0);
  assert.deepEqual(await page.locator('main textarea').evaluateAll(nodes => nodes.map(n => n.value)), Array(9).fill(''));
  await page.check('#Q-73 input[value=k]');
  await page.check('#Q-73 input[value=l]');
  await page.reload();
  const withAnalytics = JSON.parse(await storage(page));
  assert.deepEqual(withAnalytics.sections, [...withSupport.sections, '3.12']);
  assert.deepEqual(withAnalytics.answers['Q-73'].picks, ['k', 'l']);
  assert.deepEqual(withAnalytics.answers['Q-73'].choices, ['Revenue', 'Winners']);
  for (const [id, answer] of Object.entries(JSON.parse(beforeAnalytics).answers)) {
    assert.deepEqual(withAnalytics.answers[id], answer);
  }

  await page.check('#Q-81 input[value=a]');
  await page.check('#Q-81 input[value=c]');
  await page.fill('#text-Q-81', 'تیم دیتا روزانه\nمارکتینگ ساعتی');
  await page.click('#pages a[href="#3.6"]');
  await page.check('#Q-34 input[value=b]');
  await page.fill('#text-Q-34', 'پس از تأیید نتیجه');
  await page.click('#pages a[href="#requirements"]');
  assert.equal(await page.locator('a[href="#3.13"], a[href="#Q-82"], #section option[value="3.13"]').count(), 0);
  await page.click('.section-row[href="#3.12"]');
  const beforeMissions = await storage(page);
  const previousAnswers = JSON.parse(beforeMissions).answers;
  assert.equal(previousAnswers['Q-24'].text, games);
  await checkProgress(page, 25, 79);
  Object.assign(missions, approvedMissions);
  await copyHistorical(missions.file);
  await writeFile(path, JSON.stringify(manifest));
  const missionBuild = await buildProject(copy);
  assert.equal(missionBuild.stats.questions, withReports.stats.questions + 8);
  assert.equal(missionBuild.stats.options, withReports.stats.options + 46);
  const missionHtml = await readFile(output);
  assert.equal(withoutData(missionHtml.toString()), withoutData(analyticsBuild.toString()));
  await buildProject(copy);
  assert.deepEqual(await readFile(output), missionHtml);
  await page.reload();
  assert.equal(await storage(page), beforeMissions);
  await checkProgress(page, 25, 87);
  assert.equal(await page.inputValue('#text-Q-81'), 'تیم دیتا روزانه\nمارکتینگ ساعتی');
  await page.click('.footer a[href="#3.13"]');
  assert.match(await page.textContent('#results'), /۰ از ۸$/);
  assert.deepEqual(await ids(page, 'main .question .qid'), missionIds);
  assert.equal(await page.locator('main input:checked').count(), 0);
  assert.deepEqual(await page.locator('main textarea').evaluateAll(nodes => nodes.map(n => n.value)), Array(8).fill(''));
  await page.check('#Q-84 input[value=l]');
  await page.reload();
  await checkProgress(page, 26, 87);
  const withMissions = JSON.parse(await storage(page));
  assert.deepEqual(withMissions.sections, [...withAnalytics.sections, '3.13']);
  assert.deepEqual(withMissions.answers['Q-84'].picks, ['l']);
  for (const [id, answer] of Object.entries(previousAnswers)) assert.deepEqual(withMissions.answers[id], answer);

  await page.check('#Q-89 input[value=i]');
  await page.fill('#text-Q-89', 'دلیل رد امتیاز');
  await page.click('#pages a[href="#3.11"]');
  await page.check('#Q-68 input[value=j]');
  await page.fill('#text-Q-68', 'مشاهدهٔ سابقه\nپیگیری اصلاح');
  await page.click('#pages a[href="#requirements"]');
  assert.equal(await page.locator('a[href="#3.14"], a[href="#Q-90"], #section option[value="3.14"]').count(), 0);
  await page.click('.section-row[href="#3.13"]');
  await checkProgress(page, 28, 87);
  const beforeHistory = await storage(page);
  Object.assign(history, approvedHistory);
  await copyHistorical(history.file);
  await writeFile(path, JSON.stringify(manifest));
  const historyBuild = await buildProject(copy);
  assert.equal(historyBuild.stats.questions, missionBuild.stats.questions + 7);
  assert.equal(historyBuild.stats.options, missionBuild.stats.options + 30);
  const historyHtml = await readFile(output);
  assert.equal(withoutData(historyHtml.toString()), withoutData(missionHtml.toString()));
  await buildProject(copy);
  assert.deepEqual(await readFile(output), historyHtml);
  await page.reload();
  assert.equal(await storage(page), beforeHistory);
  await checkProgress(page, 28, 94);
  assert.ok(await page.isChecked('#Q-89 input[value=i]'));
  assert.equal(await page.inputValue('#text-Q-89'), 'دلیل رد امتیاز');
  await page.click('.footer a[href="#3.14"]');
  assert.match(await page.textContent('#results'), /۰ از ۷$/);
  assert.deepEqual(await ids(page, 'main .question .qid'), historyIds);
  assert.equal(await page.locator('main input:checked').count(), 0);
  assert.deepEqual(await page.locator('main textarea').evaluateAll(nodes => nodes.map(n => n.value)), Array(7).fill(''));
  await page.check('#Q-96 input[value=f]');
  await page.reload();
  await checkProgress(page, 29, 94);
  const withHistory = JSON.parse(await storage(page));
  assert.deepEqual(withHistory.sections, [...withMissions.sections, '3.14']);
  assert.deepEqual(withHistory.answers['Q-96'].choices, ['نتایج نهایی']);
  for (const [id, answer] of Object.entries(JSON.parse(beforeHistory).answers)) assert.deepEqual(withHistory.answers[id], answer);

  await page.fill('#text-Q-96', 'جزئیات فعالیت\nتغییر امتیازها\nنتایج نهایی');
  await page.click('#pages a[href="#3.12"]');
  await page.fill('#text-Q-77', 'شرایط دسترسی به گزارش');
  await page.click('#pages a[href="#requirements"]');
  assert.equal(await page.locator('a[href="#3.15"], a[href="#Q-97"], #section option[value="3.15"]').count(), 0);
  await page.click('.section-row[href="#3.14"]');
  await checkProgress(page, 30, 94);
  const beforeAccess = await storage(page);
  Object.assign(access, approvedAccess);
  await copyHistorical(access.file);
  await writeFile(path, JSON.stringify(manifest));
  const accessBuild = await buildProject(copy);
  assert.equal(accessBuild.stats.questions, historyBuild.stats.questions + 8);
  assert.equal(accessBuild.stats.options, historyBuild.stats.options + 37);
  const accessHtml = await readFile(output);
  assert.equal(withoutData(accessHtml.toString()), withoutData(historyHtml.toString()));
  await buildProject(copy);
  assert.deepEqual(await readFile(output), accessHtml);
  await page.reload();
  assert.equal(await storage(page), beforeAccess);
  await checkProgress(page, 30, 102);
  assert.ok(await page.isChecked('#Q-96 input[value=f]'));
  assert.equal(await page.inputValue('#text-Q-96'), 'جزئیات فعالیت\nتغییر امتیازها\nنتایج نهایی');
  await page.click('.footer a[href="#3.15"]');
  assert.match(await page.textContent('#results'), /۰ از ۸$/);
  assert.deepEqual(await ids(page, 'main .question .qid'), accessIds);
  assert.equal(await page.locator('main input:checked').count(), 0);
  assert.deepEqual(await page.locator('main textarea').evaluateAll(nodes => nodes.map(n => n.value)), Array(8).fill(''));
  await page.check('#Q-100 input[value=d]');
  await page.fill('#text-Q-104', 'تقسیم مسئولیت\nمدیریت نقش');
  await page.reload();
  await checkProgress(page, 32, 102);
  const withAccess = JSON.parse(await storage(page));
  assert.deepEqual(withAccess.sections, [...withHistory.sections, '3.15']);
  assert.deepEqual(withAccess.answers['Q-100'].picks, ['d']);
  assert.deepEqual(withAccess.answers['Q-10'].picks, ['c']);
  assert.equal(withAccess.answers['Q-104'].text, 'تقسیم مسئولیت\nمدیریت نقش');
  for (const [id, answer] of Object.entries(JSON.parse(beforeAccess).answers)) assert.deepEqual(withAccess.answers[id], answer);

  const beforeNotifications = await storage(page);
  const embedded = JSON.parse(accessHtml.toString().match(/id="content-data">([^]*?)<\/script>/)[1]);
  const pending = JSON.parse(embedded['manifest.json']).sections.at(-1);
  assert.equal(pending.id, '3.16');
  assert.equal(pending.status, 'pending');
  assert.equal(pending.file, null);
  assert.equal(embedded[approvedNotifications.file], undefined);
  await page.goto(pathToFileURL(output).href + '#requirements');
  assert.equal(await page.locator('a[href="#3.16"], a[href="#Q-105"], #section option[value="3.16"]').count(), 0);
  assert.equal(await page.locator('.section-row .pending').count(), 1);
  await page.click('.section-row[href="#3.15"]');
  assert.equal(await page.locator('.footer a[href="#3.16"], #Q-104 a[href="#Q-105"]').count(), 0);
  Object.assign(notifications, approvedNotifications);
  await copyHistorical(notifications.file);
  await writeFile(path, JSON.stringify(manifest));
  const notificationBuild = await buildProject(copy);
  assert.equal(notificationBuild.stats.questions, accessBuild.stats.questions + 9);
  assert.equal(notificationBuild.stats.options, accessBuild.stats.options + 54);
  const notificationHtml = await readFile(output);
  assert.equal(withoutData(notificationHtml.toString()), withoutData(accessHtml.toString()));
  await buildProject(copy);
  assert.deepEqual(await readFile(output), notificationHtml);
  await page.reload();
  assert.equal(await storage(page), beforeNotifications);
  await checkProgress(page, 32, 111);
  assert.ok(await page.isChecked('#Q-100 input[value=d]'));
  assert.equal(await page.inputValue('#text-Q-104'), 'تقسیم مسئولیت\nمدیریت نقش');
  await page.click('.footer a[href="#3.16"]');
  assert.match(await page.textContent('#results'), /۰ از ۹$/);
  assert.deepEqual(await ids(page, 'main .question .qid'), notificationIds);
  assert.equal(await page.locator('main input:checked').count(), 0);
  assert.deepEqual(await page.locator('main textarea').evaluateAll(nodes => nodes.map(n => n.value)), Array(9).fill(''));
  await page.check('#Q-105 input[value=o]');
  await page.fill('#text-Q-113', 'پیامک جایزه\nبدون تبلیغات');
  await page.reload();
  await checkProgress(page, 34, 111);
  const complete = JSON.parse(await storage(page));
  assert.deepEqual(complete.sections, activeSections);
  assert.deepEqual(complete.answers['Q-105'].picks, ['o']);
  assert.equal(complete.answers['Q-113'].text, 'پیامک جایزه\nبدون تبلیغات');
  for (const [id, answer] of Object.entries(withAccess.answers)) assert.deepEqual(complete.answers[id], answer);
  await cp('content', content, { recursive: true });
  const extended = await buildProject(copy);
  assert.equal(extended.stats.questions, 117);
  assert.equal(extended.stats.options, 579);
  await page.reload();
  await checkProgress(page, 34);
  assert.deepEqual(JSON.parse(await storage(page)), complete);
  assert.equal(await page.inputValue('#text-Q-113'), complete.answers['Q-113'].text);
});

async function restoreFixture(page, sections = activeSections, total = activeQuestionIds.length) {
  await page.click('#files');
  await page.setInputFiles('#import', 'tools/fixture-v1.json');
  await page.waitForSelector('#confirm');
  assert.match(await page.textContent('#load-status'), /۳ پاسخ و ۱ نشان بررسی \(۱ نشان بدون پاسخ\)/);
  await checkProgress(page, 0, total);
  await page.click('#confirm');
  await checkProgress(page, 3, total);
  assert.deepEqual(JSON.parse(await storage(page)), { ...fixture, sections });
}

test('Standalone data contains only the approved sources, both embedded fonts and license', async () => {
  const html = await readFile('dist/Campaign-RFI-FA.html', 'utf8');
  const embedded = JSON.parse(html.match(/id="content-data">([^]*?)<\/script>/)[1]);
  assert.deepEqual(embedded, { ...model.files });
  assert.equal((html.match(/data:font\/woff;base64/g) || []).length, 2);
  assert.ok(html.includes(await readFile('assets/OFL.txt', 'utf8')));
  const manifest = JSON.parse(embedded['manifest.json']);
  assert.deepEqual(manifest.sections.map(s => s.id), activeSections);
  assert.ok(manifest.sections.every(s => s.status === 'ready' && s.file));
  const active = manifest.sections.filter(s => s.status === 'ready');
  assert.deepEqual(active.map(s => s.id), activeSections);
  assert.deepEqual(Object.keys(embedded).filter(name => name.startsWith('sections/')), active.map(s => s.file));
  const ids = active.flatMap(s => JSON.parse(embedded[s.file]).questions.map(q => q.id));
  assert.deepEqual(ids, activeQuestionIds);
  assert.doesNotMatch(html, /staging|پاسخ‌دهندهٔ آزمایشی|<iframe|<script[^>]+ src=|<link rel="stylesheet"/);
  assert.equal(html, await readFile(new URL(offline), 'utf8'));
});

async function checkSectionWithTables(page, root, section, expectedIds, ...questionTables) {
  const questions = section.questions;
  assert.equal(await page.textContent(root + ' .brief > p'), section.description);
  assert.deepEqual(await ids(page, root + ' .facts li'), section.confirmed);
  assert.deepEqual(await ids(page, root + ' .assumptions li'), section.assumptions);
  assert.deepEqual(await ids(page, root + ' .question .qid'), expectedIds);
  assert.deepEqual(await ids(page, root + ' .question h3'), questions.map(q => q.text));
  assert.deepEqual(await ids(page, root + ' .option span'), questions.flatMap(q => Object.values(q.options)));
  assert.deepEqual(await ids(page, root + ' .question .suggestion'),
    questions.filter(q => q.suggestion).map(q => 'پیشنهاد برای بررسی  ' + q.suggestion));
  for (const [index, q] of questions.entries()) {
    const card = page.locator(root + ' .question').nth(index);
    assert.equal(await card.locator(':scope > .meta .audience').textContent(), q.audience.join('، '));
    if (root === 'main' && q.placeholder) assert.equal(await card.locator(':scope > textarea').getAttribute('placeholder'), q.placeholder);
    assert.equal(await card.locator(':scope > .example').textContent(), 'مثال  ' + q.example);
    assert.equal(await card.locator(':scope > .importance').textContent(), 'اهمیت سؤال  ' + q.importance);
    if (q.context) assert.ok((await card.textContent()).includes(q.context));
    for (const child of q.followUps ?? []) {
      const block = card.locator('.follow-up').filter({ hasText: child.text });
      assert.equal(await block.locator('h4').textContent(), child.text);
      assert.equal(await block.locator('.audience').textContent(), child.audience.join('، '));
      assert.deepEqual(await block.locator('.follow-option span').allTextContents(), Object.values(child.options));
      if (root === 'main') assert.equal(await block.locator('textarea').getAttribute('placeholder'), child.placeholder);
    }
    if (q.supplement) {
      assert.equal(await card.locator('.supplement p').textContent(), q.supplement.text);
      assert.equal(await card.locator('.supplement :is(summary,h4)').textContent(), q.supplement.title);
    }
  }
  assert.deepEqual(await ids(page, root + ' .note h4'), section.notes.map(note => note.title));
  assert.deepEqual(await ids(page, root + ' .note p'), section.notes.map(note => note.text));
  const notes = page.locator(root + ' .note');
  assert.equal(await notes.count(), section.notes.length);
  for (const [index, note] of section.notes.entries()) {
    assert.deepEqual(await notes.nth(index).locator('.refs a').allTextContents(), note.refs);
  }
  const tables = [...questionTables, ...section.notes.filter(note => note.headers)];
  assert.equal(await page.locator(root + ' table').count(), tables.length);
  assert.equal(await page.locator(root + ' table :is(input,textarea,select)').count(), 0);
  assert.deepEqual(await ids(page, root + ' th'), tables.flatMap(table => table.headers));
  assert.deepEqual(await ids(page, root + ' td'), tables.flatMap(table => table.rows.flat()));
}

async function checkIdentityContent(page, root) {
  const section = model.ready.find(s => s.id === '3.2');
  await checkSectionWithTables(page, root, section, ['Q-08', 'Q-09', 'Q-10', 'Q-11', 'Q-12', 'Q-115'],
    section.questions.find(q => q.id === 'Q-10').table);
  assert.deepEqual(await ids(page, root + ' .supplement .pending-ref[dir=ltr]'), []);
  assert.deepEqual(await ids(page, root + ' .supplement a'), ['Q-58', 'Q-60']);
  assert.ok((await ids(page, root + ' td bdi')).includes('ABC-789'));
}

const participationIds = ['Q-13', 'Q-14', 'Q-15', 'Q-16', 'Q-17', 'Q-116'];

async function checkParticipationContent(page, root) {
  const section = model.ready.find(s => s.id === '3.3');
  const mission = section.questions.find(q => q.id === 'Q-17');
  await checkSectionWithTables(page, root, section, participationIds, mission.supplement);
  assert.equal(await page.locator(root + ' .facts li').count(), 4);
  assert.equal(await page.locator(root + ' .assumptions li').count(), 4);
  assert.equal(await page.locator(root + ' .supplement tbody tr').count(), 4);
  assert.equal(await page.locator(root + ' .note tbody tr').count(), 3);
  assert.deepEqual(await ids(page, root + ' .note .refs a'), ['Q-04', 'Q-16']);
  const cards = page.locator(root + ' .question');
  assert.equal((await cards.nth(1).locator('.example').innerText()).split('\n').length, 3);
  assert.equal(await cards.nth(4).locator('.supplement p').innerText(), mission.supplement.text);
  assert.ok((await ids(page, root + ' .supplement td bdi')).includes('Level 20'));
}

async function checkProfileContent(page, root) {
  const section = model.ready.find(s => s.id === '3.4');
  await checkSectionWithTables(page, root, section, profileIds, section.questions.find(q => q.id === 'Q-19').table);
  assert.ok((await page.textContent(root + ' .brief h1')).includes(section.title));
  assert.equal(await page.locator(root + ' .facts li').count(), 3);
  assert.equal(await page.locator(root + ' .assumptions li').count(), 4);
  assert.deepEqual(await ids(page, root + ' .note .refs a'), ['Q-18', 'Q-22']);
  assert.deepEqual(await ids(page, root + ' .supplement .pending-ref[dir=ltr]'), []);
  assert.deepEqual(await ids(page, root + ' .supplement a[href="#Q-55"]'), ['Q-55']);
  assert.equal(await page.locator(root + ' [id="Q-55"]').count(), 0);
  assert.deepEqual(await ids(page, root + ' .question tbody td bdi'), ['A', 'DarkKnight', 'B', 'AliKing', 'C']);
  assert.equal(await page.locator(root + ' .note :is(input,textarea,select)').count(), 0);
}

async function checkIntegrationContent(page, root) {
  const section = model.ready.find(s => s.id === '3.5');
  const reporting = section.questions.find(q => q.id === 'Q-24');
  const acceptance = section.questions.find(q => q.id === 'Q-26');
  await checkSectionWithTables(page, root, section, [...integrationIds, 'Q-117'], reporting.table, acceptance.table, section.questions[5].table);
  assert.equal(await page.locator(root + ' .facts li').count(), 5);
  assert.equal(await page.locator(root + ' .assumptions li').count(), 5);
  const dimensions = await page.locator(root + ' table').evaluateAll(tables =>
    tables.map(t => [t.tHead.rows[0].cells.length, t.tBodies[0].rows.length]));
  assert.deepEqual(dimensions, [[2, 5], [2, 3], [2, 3], [2, 4], [3, 15], [4, 3]]);
  assert.ok(await page.locator(root + ' .table-frame').evaluateAll(frames =>
    frames.filter(frame => frame.querySelectorAll('thead th').length === 2)
      .every(frame => frame.clientWidth > 0 && frame.scrollWidth <= frame.clientWidth + 1)));
  const questions = page.locator(root + ' .question');
  const report = questions.nth(1);
  assert.deepEqual(await report.locator('tbody td:first-child').allTextContents(), Object.values(reporting.options));
  assert.equal(await report.locator('.table-frame + p').innerText(), reporting.context);
  assert.ok((await report.locator('.importance').innerText()).endsWith(reporting.importance));
  assert.equal(await questions.nth(3).locator('.table-frame + p').innerText(), acceptance.context);
  assert.deepEqual(await ids(page, root + ' .notes td bdi'), ['Game A', 'Player ID']);
  assert.equal(await page.locator(root + ' .notes :is(input,textarea,select)').count(), 0);
  const targets = await page.locator(root + ' a').evaluateAll(links => links.map(a => a.hash));
  // The reviewed range names both Q IDs explicitly. Screen view also links the intervening questions.
  assert.deepEqual(await report.locator('.supplement p a').allTextContents(), ['Q-24', 'Q-28', 'Q-34', 'Q-82', 'Q-83']);
  assert.deepEqual(await report.locator('.supplement p a').evaluateAll(links => links.map(a => a.hash)),
    ['#Q-24', '#Q-28', '#Q-34', '#Q-82', '#Q-83']);
  if (root === 'main') {
    assert.deepEqual(await report.locator('.supplement .jump').evaluateAll(links => links.map(a => a.hash.slice(1))),
      scoringIds.slice(1, -1));
  }
  assert.ok(targets.every(hash => !/^#(?:3\.16|Q-(?:10[5-9]|11[0-3]))$/.test(hash)));
}

async function checkScoringContent(page, root) {
  const section = model.ready.find(s => s.id === '3.6');
  const tables = section.questions.flatMap(q => [q.table, q.supplement?.headers && q.supplement, ...(q.followUps ?? []).map(item => item.table)].filter(Boolean));
  await checkSectionWithTables(page, root, section, scoringIds, ...tables);
  assert.equal(await page.locator(root + ' .facts li').count(), 5);
  assert.equal(await page.locator(root + ' .assumptions li').count(), 5);
  const dimensions = await page.locator(root + ' table').evaluateAll(nodes =>
    nodes.map(t => [t.tHead.rows[0].cells.length, t.tBodies[0].rows.length]));
  assert.deepEqual(dimensions, [[2, 5], [3, 5], [2, 3], [2, 4], [2, 5], [2, 3], [2, 4], [3, 2], [2, 7], [2, 4], [3, 4]]);
  const cards = page.locator(root + ' .question');
  const models = cards.nth(0);
  assert.deepEqual(await models.locator('tbody td:first-child bdi').allTextContents(), [
    'Gameplay Score', 'Activity Based', 'Mission Based / Offerwall', 'Time Based', 'Hybrid',
    'Gameplay Score', 'Offerwall', 'Activity Based', 'Time Based', 'Hybrid'
  ]);
  const conversion = await cards.nth(1).locator('.supplement tbody td').allTextContents();
  assert.deepEqual(conversion.slice(-4), ['۵۰۰۱ تا ۱۰٬۰۰۰', '۶۰', 'بیشتر از ۱۰٬۰۰۰', '۱۰۰']);
  assert.deepEqual(await cards.nth(2).locator('tbody td:last-child').allTextContents(),
    ['۵۰۰', '۲۵۰', '۱۵۰', '۴۰۰', '۱۶۶٫۶۷']);
  assert.deepEqual(await cards.nth(3).locator('tbody td:last-child').allTextContents(),
    ['۶۰۰', '۴۰۰', '۲۰۰', '۱۲۰۰', '۶۰۰', '۱۰۰۰', '۱۱۰۰', '۲۰', '۲۱']);
  for (const index of [4, 6]) {
    assert.ok(await cards.nth(index).locator('.supplement p').isVisible());
    assert.equal(await cards.nth(index).locator('.supplement table').count(), 0);
  }
  assert.deepEqual(await ids(page, root + ' .supplement .pending-ref[dir=ltr]'), []);
  assert.deepEqual(await ids(page, root + ' .supplement p a[dir=ltr]'), ['Q-43', 'Q-45', 'Q-49']);
  assert.equal(await page.locator(root + ' :is(.supplement,.notes) :is(input,textarea,select,button)').count(), 0);
  assert.deepEqual(await ids(page, root + ' .note .refs a'), ['Q-24', ...scoringIds]);
}

async function checkModerationContent(page, root) {
  const section = model.ready.find(s => s.id === '3.7');
  const questions = section.questions;
  await checkSectionWithTables(page, root, section, moderationIds, questions[2].table, questions[4].table);
  assert.equal(await page.innerText(root + ' .brief > p'), section.description);
  assert.equal(await page.locator(root + ' .facts li').count(), 3);
  assert.equal(await page.locator(root + ' .assumptions li').count(), 6);
  const dimensions = await page.locator(root + ' table').evaluateAll(tables =>
    tables.map(t => [t.tHead.rows[0].cells.length, t.tBodies[0].rows.length]));
  assert.deepEqual(dimensions, [[2, 7], [2, 7], [3, 3], [2, 5]]);
  const cards = page.locator(root + ' .question');
  assert.deepEqual(await cards.nth(2).locator('tbody td:first-child').allTextContents(), Object.values(questions[2].options));
  assert.deepEqual(await cards.nth(4).locator('td bdi').allTextContents(),
    ['Reset Score', 'Temporary Ban', 'Disqualification', 'Permanent Ban', 'Prize Disqualification']);
  const topics = await cards.nth(5).locator(':scope > .example + p').innerText();
  assert.equal(topics, questions[5].context);
  assert.equal(topics.split('•').length - 1, 4);
  const history = page.locator(root + ' .note:last-of-type p');
  assert.equal(await history.innerText(), section.notes[1].text);
  assert.equal((await history.innerText()).split('•').length - 1, 8);
  assert.deepEqual(await history.locator('bdi').allTextContents(), ['Player Activity History', 'Anti-Cheat']);
  assert.deepEqual(await ids(page, root + ' .supplement a[href="#Q-52"]'), ['Q-52']);
  assert.deepEqual(await ids(page, root + ' .pending-ref[dir=ltr]'), []);
  assert.deepEqual(await ids(page, root + ' .supplement p a[dir=ltr]'), ['Q-52', 'Q-69', 'Q-65']);
  assert.deepEqual(await history.locator('a[href="#Q-68"]').allTextContents(), ['Q-68']);
  assert.equal(await page.locator(root + ' :is(.supplement,.notes) :is(input,textarea,select,button)').count(), 0);
  assert.deepEqual(await ids(page, root + ' .note .refs a'), ['Q-24', 'Q-26', 'Q-36', 'Q-37', 'Q-38', 'Q-39', 'Q-40', 'Q-41']);
}

async function checkRankingContent(page, root) {
  const section = model.ready.find(s => s.id === '3.8');
  const [, ranks, criteria, prizes, views] = section.questions;
  await checkSectionWithTables(page, root, section, rankingIds,
    ranks.table, ranks.supplement, criteria.table, criteria.supplement, prizes.table, views.table);
  assert.equal(await page.innerText(root + ' .brief > p'), section.description);
  assert.equal(await page.locator(root + ' .facts li').count(), 5);
  assert.equal(await page.locator(root + ' .assumptions li').count(), 5);
  const dimensions = await page.locator(root + ' table').evaluateAll(tables =>
    tables.map(t => [t.tHead.rows[0].cells.length, t.tBodies[0].rows.length]));
  assert.deepEqual(dimensions, [[3, 5], [5, 5], [2, 6], [3, 4], [3, 2], [2, 7], [2, 3], [2, 4]]);
  const cards = page.locator(root + ' .question');
  const comparison = cards.nth(1).locator('.supplement table');
  assert.ok(await comparison.evaluate(table => {
    const cells = [...table.rows[0].cells];
    return cells.every((cell, i) => !i || cell.getBoundingClientRect().x < cells[i - 1].getBoundingClientRect().x);
  }));
  assert.deepEqual(await cards.nth(1).locator('> .table-frame tbody td:last-child').allTextContents(),
    ['۱۰:۰۰', '۱۰:۱۵', '۱۰:۳۰', '۱۰:۴۵', '۱۱:۰۰']);
  assert.deepEqual(await cards.nth(1).locator('.option bdi:not(.print-check)').allTextContents(),
    ['Standard Competition Ranking', 'Dense Ranking', 'Tie Break']);
  assert.equal(await cards.nth(2).locator('.supplement p').innerText(), criteria.supplement.text);
  assert.ok((await cards.nth(2).locator('.suggestion').innerText()).endsWith(criteria.suggestion));
  assert.equal(await cards.nth(3).locator('.supplement table').count(), 0);
  assert.equal(await cards.nth(3).locator('.supplement p').innerText(), prizes.supplement.text);
  assert.deepEqual(await cards.nth(4).locator('.suggestion bdi').allTextContents(), ['Top Players', 'Personal Rank', 'Around Me']);
  assert.deepEqual(await ids(page, root + ' .note td bdi'), ['Ranking', 'Tie Break', 'Winner Selection', 'Shared Rank', 'First Achieved']);
  assert.deepEqual(await ids(page, root + ' .note .refs a'), [...tieIds, 'Q-28', 'Q-32', ...tieIds]);
  assert.equal(await page.innerText(root + ' .note:last-of-type p'), section.notes[1].text);
  assert.equal(await page.locator(root + ' :is(.supplement,.notes) :is(input,textarea,select,button)').count(), 0);
}

async function checkFinalizationContent(page, root) {
  const section = model.ready.find(s => s.id === '3.9');
  const { questions, notes } = section;
  await checkSectionWithTables(page, root, section, [...finalizationIds, 'Q-118'], questions[4].table, questions[8].table);
  assert.equal(await page.locator(root + ' .facts li').count(), 4);
  assert.equal(await page.locator(root + ' .assumptions li').count(), 5);
  assert.deepEqual(await page.locator(root + ' table').evaluateAll(tables =>
    tables.map(t => [t.tHead.rows[0].cells.length, t.tBodies[0].rows.length])), [[4, 4], [2, 3], [3, 7], [4, 4]]);
  const cards = page.locator(root + ' .question');
  assert.equal(await cards.nth(0).locator(':scope > .example + p').innerText(), questions[0].context);
  assert.deepEqual(await cards.nth(4).locator('.option span').allInnerTexts(), Object.values(questions[4].options));
  assert.match(await cards.nth(5).locator('.importance').innerText(), /بخش ۳\.۱۱/);
  assert.equal(await page.locator(root + ' :is(a[href="#3.15"],a[href="#3.16"])').count(), 0);
  if (root === 'main') assert.equal(await page.locator('.footer a[href="#3.10"]').count(), 1);
  const records = await cards.nth(7).locator('.example + p').innerText();
  assert.equal(records, questions[7].context);
  assert.equal(records.split('•').length - 1, 5);
  assert.equal(await cards.nth(7).locator('.option').count(), 4);
  const history = page.locator(root + ' .note').nth(1);
  assert.equal(await history.locator('table').count(), 0);
  assert.ok(await history.locator('p').isVisible());
  assert.equal(await history.locator('p').innerText(), notes[1].text);
  assert.equal(notes[1].text.split('•').length - 1, 4);
  assert.deepEqual(await history.locator('p bdi').allTextContents(), ['DarkKnight']);
  assert.equal(await page.locator(root + ' :is(.supplement,.notes) :is(input,textarea,select,button)').count(), 0);
}

async function checkPrizeContent(page, root) {
  const section = model.ready.find(s => s.id === '3.10');
  const { questions, notes } = section;
  const [, rules, , info, , , replacement, tracking] = questions;
  await checkSectionWithTables(page, root, section, prizeIds,
    rules.table, info.table, replacement.supplement, tracking.table);
  assert.equal(await page.textContent(root + ' .brief h1'), '۳.۱۰  ' + section.title);
  assert.equal(await page.locator(root + ' .facts li').count(), 4);
  assert.equal(await page.locator(root + ' .assumptions li').count(), 5);
  assert.deepEqual(await page.locator(root + ' table').evaluateAll(tables =>
    tables.map(t => [t.tHead.rows[0].cells.length, t.tBodies[0].rows.length])),
  [[2, 6], [2, 7], [4, 4], [2, 10], [4, 11], [2, 7], [5, 6]]);
  const cards = page.locator(root + ' .question');
  const details = await cards.nth(0).locator('.example + p').innerText();
  assert.equal(details, questions[0].context);
  assert.equal(details.split('•').length - 1, 6);
  assert.deepEqual(await cards.nth(1).locator('tbody td:first-child').allTextContents(), Object.values(rules.options));
  assert.equal(await cards.nth(3).locator('.table-frame + p').innerText(), info.context);
  assert.deepEqual(await cards.nth(4).locator('.supplement p a').allTextContents(), ['Q-02', 'Q-02']);
  assert.equal(await cards.nth(4).locator('.supplement p a[href="#Q-02"]').count(), 2);
  assert.deepEqual(await cards.nth(5).locator('.supplement p a').allTextContents(), ['Q-34', 'Q-49']);
  assert.deepEqual(await cards.nth(6).locator('.importance a, .supplement p a').allTextContents(), ['Q-54', 'Q-52']);
  assert.deepEqual(await cards.nth(7).locator('tbody td:first-child bdi').allTextContents(),
    tracking.table.rows.map(row => row[0]));
  assert.equal(await cards.nth(7).locator('.option').count(), 4);
  assert.equal(await page.locator(root + ' :is(.supplement,.notes) :is(input,textarea,select,button)').count(), 0);
  const suggestions = page.locator(root + ' .note');
  for (const [i, note] of notes.entries()) assert.equal(await suggestions.nth(i).locator('p').innerText(), note.text);
  const matrix = suggestions.first().locator('tbody tr');
  assert.deepEqual(await matrix.evaluateAll(rows => [1, 2, 3].map(i =>
    rows.filter(row => row.cells[i].innerText === '✅').length)), [3, 7, 11]);
  await checkScoreHistory(suggestions.last(), [
    'C', 'Player Profile', 'Scoring', 'Anti-Cheat', 'Competition Finalization', 'Customer Support', 'Analytics'
  ], '#Q-41');
}

async function checkScoreHistory(ledger, terms, target) {
  assert.deepEqual(await ledger.locator('p bdi').allTextContents(), terms);
  assert.deepEqual(await ledger.locator('p a').evaluateAll(links => links.map(a => a.hash)), [target]);
  assert.deepEqual(await ledger.locator('tbody td:nth-child(2) bdi').allTextContents(), ['A', 'B', 'A', 'C', 'C']);
  assert.ok(await ledger.locator('tbody tr').evaluateAll(rows => rows.every(({ cells }) => {
    const time = cells[0], score = cells[3];
    if (getComputedStyle(time).direction !== 'ltr' ||
        time.getBoundingClientRect().x <= cells[1].getBoundingClientRect().x) return false;
    if (score.textContent === '۰') return true;
    // Check where the sign actually lands in the RTL table, including print.
    const range = document.createRange();
    const x = i => {
      range.setStart(score.firstChild, i);
      range.setEnd(score.firstChild, i + 1);
      return range.getBoundingClientRect().x;
    };
    return x(0) < x(1);
  })));
}

async function checkSupportContent(page, root) {
  const section = model.ready.find(s => s.id === '3.11');
  const { questions, notes } = section;
  await checkSectionWithTables(page, root, section, supportIds, questions[1].table, questions[3].table);
  assert.equal(await page.textContent(root + ' .brief h1'), '۳.۱۱  ' + section.title);
  assert.equal(await page.innerText(root + ' .brief > p'), section.description);
  assert.deepEqual(await page.locator(root + ' .facts li').allInnerTexts(), section.confirmed);
  assert.equal(await page.locator(root + ' .assumptions li').count(), 6);
  assert.deepEqual(await page.locator(root + ' table').evaluateAll(tables =>
    tables.map(t => [t.tHead.rows[0].cells.length, t.tBodies[0].rows.length])),
    [[2, 10], [2, 10], [2, 3], [4, 11], [5, 6]]);
  const cards = page.locator(root + ' .question');
  for (const i of [1, 3]) {
    assert.deepEqual(await cards.nth(i).locator('tbody td:first-child').allInnerTexts(), Object.values(questions[i].options));
    assert.deepEqual(await cards.nth(i).locator('.option span').allInnerTexts(), Object.values(questions[i].options));
    assert.deepEqual(await cards.nth(i).locator('.option small').allInnerTexts(),
      ['الف)', 'ب)', 'ج)', 'د)', 'هـ)', 'و)', 'ز)', 'ح)', 'ط)', 'ی)']);
  }
  assert.deepEqual(await cards.nth(2).locator('.supplement p a').allTextContents(), ['Q-10']);
  assert.deepEqual(await cards.nth(2).locator('.example bdi').allTextContents(), ['A', 'Player ID']);
  const actions = await cards.nth(4).locator('.example + p').innerText();
  assert.equal(actions, questions[4].context);
  assert.equal(actions.split('•').length - 1, 8);
  assert.equal(await cards.nth(4).locator('.option').count(), 4);
  assert.deepEqual(await cards.nth(5).locator('.supplement p a').allTextContents(), ['Q-25', 'Q-36']);
  assert.equal(await cards.nth(5).locator('.example + p').innerText(), questions[5].context);
  assert.deepEqual(await cards.nth(6).locator('.example bdi').allTextContents(), ['A', 'B']);
  assert.deepEqual(await cards.nth(7).locator('.importance a, .supplement p a').allTextContents(), ['Q-55', 'Q-53', 'Q-63']);
  assert.equal(await page.locator(root + ' :is(.supplement,.notes) :is(input,textarea,select,button)').count(), 0);
  const suggestions = page.locator(root + ' .note');
  for (const [i, note] of notes.entries()) assert.equal(await suggestions.nth(i).locator('p').innerText(), note.text);
  assert.deepEqual(await suggestions.first().locator('p bdi').allTextContents(), ['Support System', 'Support Tools']);
  assert.deepEqual(await suggestions.nth(1).locator('tbody tr').evaluateAll(rows => [1, 2, 3].map(i =>
    rows.filter(row => row.cells[i].innerText === '✅').length)), [4, 7, 11]);
  await checkScoreHistory(suggestions.last(), ['A', 'C', 'Player Activity & Score History'], '#Q-68');
}

async function checkAnalyticsContent(page, root) {
  const section = model.ready.find(s => s.id === '3.12');
  const { questions } = section;
  await checkSectionWithTables(page, root, section, analyticsIds, questions[0].table, questions[1].table,
    questions[3].table, questions[3].supplement, questions[5].table, questions[6].table);
  assert.equal(await page.textContent(root + ' .brief h1'), '۳.۱۲  ' + section.title);
  assert.equal(await page.locator(root + ' .facts li').count(), 3);
  assert.equal(await page.locator(root + ' .assumptions li').count(), 6);
  assert.deepEqual(await page.locator(root + ' table').evaluateAll(tables =>
    tables.map(t => [t.tHead.rows[0].cells.length, t.tBodies[0].rows.length])),
    [[2, 12], [3, 4], [2, 8], [5, 3], [2, 11], [2, 8], [2, 13], [4, 3], [3, 3], [3, 3], [2, 6], [4, 10]]);
  const cards = page.locator(root + ' .question');
  const letters = ['الف)', 'ب)', 'ج)', 'د)', 'هـ)', 'و)', 'ز)', 'ح)', 'ط)', 'ی)', 'ک)', 'ل)'];
  for (const i of [0, 5]) {
    const options = Object.values(questions[i].options);
    assert.deepEqual(await cards.nth(i).locator('tbody td:first-child').allInnerTexts(), options);
    assert.deepEqual(await cards.nth(i).locator('.option span').allInnerTexts(), options);
    assert.deepEqual(await cards.nth(i).locator('.option small').allInnerTexts(), letters.slice(0, options.length));
  }
  await checkMaskedNumbers(page, root, 6);
  assert.deepEqual(await cards.nth(3).locator('.supplement td:last-child').allInnerTexts(), ['TR-A1', 'TR-B1', 'TR-C1']);
  assert.deepEqual(await cards.nth(3).locator(':scope > .table-frame + p a').allTextContents(), ['Q-73', 'Q-74', 'Q-10']);
  assert.deepEqual(await cards.nth(3).locator('.supplement p a').allTextContents(), ['Q-10', 'Q-10', 'Q-74']);
  assert.deepEqual(await cards.nth(4).locator('.supplement p a').allTextContents(), ['Q-59', 'Q-64']);
  assert.equal(await cards.nth(8).locator('.example + p').innerText(), questions[8].context);
  assert.equal(questions[8].context.split('•').length - 1, 4);
  assert.equal(await page.locator(root + ' :is(.supplement,.notes) :is(input,textarea,select,button)').count(), 0);
  assert.deepEqual(await page.locator(root + ' .note p').allInnerTexts(), section.notes.map(note => note.text));
}

async function checkMissionContent(page, root) {
  const section = model.ready.find(s => s.id === '3.13');
  const { questions, notes } = section;
  const [definition, tracking, kinds, , levels, limits, , display] = questions;
  await checkSectionWithTables(page, root, section, missionIds, definition.table, definition.supplement,
    tracking.table, tracking.supplement, kinds.table, levels.table, limits.table, display.table);
  assert.equal(await page.textContent(root + ' .brief h1'), '۳.۱۳  ' + section.title);
  assert.equal(await page.innerText(root + ' .brief > p'), section.description);
  assert.equal(await page.locator(root + ' .facts li:visible').count(), 4);
  assert.equal(await page.locator(root + ' .assumptions li:visible').count(), 7);
  assert.deepEqual(await page.locator(root + ' table:visible').evaluateAll(tables =>
    tables.map(t => [t.tHead.rows[0].cells.length, t.tBodies[0].rows.length])),
    [[3, 3], [5, 6], [3, 11], [2, 5], [2, 12], [2, 3], [2, 7], [2, 9], [4, 10], [3, 4], [4, 7]]);
  const cards = page.locator(root + ' .question');
  const progress = cards.first().locator('.supplement td:nth-child(4)');
  assert.deepEqual(await progress.allInnerTexts(), ['۷۰/۱۰۰', '۵/۵', '۱۰/۱۰', '۰/۱۰۰۰', '۰/۱', '۲/۳']);
  // Verify the visible numerator, slash and denominator on one line, including in the print layout.
  assert.ok(await progress.evaluateAll(cells => cells.every(cell => {
    const range = document.createRange();
    const rect = i => {
      range.setStart(cell.firstChild, i);
      range.setEnd(cell.firstChild, i + 1);
      return range.getBoundingClientRect();
    };
    const first = rect(0), slash = rect(cell.textContent.indexOf('/')), last = rect(cell.textContent.length - 1);
    return first.left < slash.left && slash.left < last.left && first.top === last.top;
  })));
  assert.deepEqual(await cards.nth(1).locator('.option span').allInnerTexts(), Object.values(tracking.options));
  assert.deepEqual(await cards.nth(2).locator('tbody td:first-child').allInnerTexts(), Object.values(kinds.options));
  assert.deepEqual(await cards.nth(2).locator('.option small').allInnerTexts(),
    ['الف)', 'ب)', 'ج)', 'د)', 'هـ)', 'و)', 'ز)', 'ح)', 'ط)', 'ی)', 'ک)', 'ل)']);
  assert.deepEqual(await cards.nth(7).locator('tbody td:first-child bdi').allInnerTexts(), display.table.rows.map(row => row[0]));
  assert.deepEqual(await cards.nth(7).locator('.option span').allInnerTexts(), Object.values(display.options));
  assert.deepEqual(await cards.nth(3).locator('.importance a').allTextContents(), ['Q-17']);
  assert.deepEqual(await cards.nth(5).locator('.table-frame + p a').allTextContents(), ['Q-48', 'Q-49']);
  assert.deepEqual(await cards.nth(6).locator('.importance a').allTextContents(), ['Q-80']);
  assert.deepEqual(await cards.nth(7).locator('.importance a').allTextContents(), ['Q-34', 'Q-38', 'Q-49']);
  assert.deepEqual(await page.locator(root + ' .supplement p:visible').allInnerTexts(),
    [definition.supplement.text, tracking.supplement.text, levels.supplement.text]);
  assert.deepEqual(await page.locator(root + ' .note p:visible').allInnerTexts(), notes.map(note => note.text));
  assert.equal(await page.locator(root + ' :is(.supplement,.notes) :is(input,textarea,select,button)').count(), 0);
}

async function checkHistoryContent(page, root) {
  const section = model.ready.find(s => s.id === '3.14');
  const { questions, notes } = section;
  const [detail, , links, corrections, , player, retention] = questions;
  await checkSectionWithTables(page, root, section, [...historyIds, 'Q-119'], detail.table, detail.supplement,
    links.table, corrections.supplement, player.table, retention.table, questions[7].table);
  assert.equal(await page.textContent(root + ' .brief h1'), '۳.۱۴  ' + section.title);
  assert.equal(await page.innerText(root + ' .brief > p'), section.description);
  assert.equal(await page.locator(root + ' .facts li:visible').count(), 3);
  assert.equal(await page.locator(root + ' .assumptions li:visible').count(), 6);
  assert.deepEqual(await page.locator(root + ' table:visible').evaluateAll(tables =>
    tables.map(t => [t.tHead.rows[0].cells.length, t.tBodies[0].rows.length])),
    [[3, 4], [2, 7], [3, 4], [2, 3], [4, 5], [2, 6], [2, 4], [3, 4], [3, 6], [4, 8], [4, 10]]);
  const cards = page.locator(root + ' .question');
  assert.deepEqual(await cards.first().locator('.supplement td:first-child bdi').allInnerTexts(),
    ['Player Profile', 'Scoring', 'Anti-Cheat', 'Competition Finalization', 'Customer Support', 'Analytics', 'Mission Management']);
  assert.deepEqual(await cards.first().locator('.supplement p a').allTextContents(), ['Q-95']);
  assert.deepEqual(await cards.nth(2).locator('.table-frame + p a').allTextContents(), ['Q-86']);
  assert.deepEqual(await cards.nth(6).locator('.supplement p a').allTextContents(), ['Q-53', 'Q-55', 'Q-72']);
  assert.deepEqual(await cards.nth(6).locator('tbody td:first-child').allInnerTexts(), Object.values(retention.options));
  for (const i of [1, 4]) assert.equal(await cards.nth(i).locator('.example + p').innerText(), questions[i].context);
  assert.deepEqual(await page.locator(root + ' .supplement p:visible').allInnerTexts(),
    [detail.supplement.text, corrections.supplement.text, retention.supplement.text]);
  assert.deepEqual(await page.locator(root + ' .note p:visible').allInnerTexts(), notes.map(note => note.text));
  assert.equal(await page.locator(root + ' :is(.supplement,.notes) :is(input,textarea,select,button)').count(), 0);
  const ledger = cards.nth(5);
  assert.deepEqual(await ledger.locator('tbody td:nth-child(2)').allInnerTexts(), ['A', 'B', 'C', 'C', '—']);
  const changes = ledger.locator('tbody td:last-child');
  assert.deepEqual(await changes.allInnerTexts(), ['+۱۰۰', '+۵۰', '+۲۰۰', '−۲۰۰', '+۵۰']);
  const timeline = page.locator(root + ' .note').nth(1);
  const times = timeline.locator('tbody td:first-child');
  assert.deepEqual(await times.allInnerTexts(), ['۱۰:۰۰', '۱۰:۱۵', '۱۰:۱۵', '۱۰:۱۶', '۱۲:۰۰', '۱۲:۰۰']);
  for (const cells of [changes, times]) {
    assert.ok(await cells.evaluateAll(nodes => nodes.every(cell => {
      const range = document.createRange();
      const rect = i => {
        range.setStart(cell.firstChild, i);
        range.setEnd(cell.firstChild, i + 1);
        return range.getBoundingClientRect();
      };
      const first = rect(0), last = rect(cell.textContent.length - 1);
      return first.x < rect(1).x && first.x < last.x && first.y === last.y;
    })));
  }
  const levels = page.locator(root + ' .note').last();
  assert.deepEqual(await levels.locator('tbody tr').evaluateAll(rows => [1, 2, 3].map(i =>
    rows.filter(row => row.cells[i].innerText === '✅').length)), [3, 7, 10]);
  assert.equal(await levels.locator('tbody tr:nth-child(8) td:nth-child(3)').innerText(), 'محدود');
}

async function checkMaskedNumbers(page, root, count) {
  const masked = page.locator(root + ' td').filter({ hasText: '0912***1234' });
  assert.deepEqual(await masked.allInnerTexts(), Array(count).fill('0912***1234'));
  // Compare rendered positions as the DOM string alone cannot detect reversed groups in RTL.
  assert.ok(await masked.evaluateAll(cells => cells.every(cell => {
    const range = document.createRange();
    const left = index => {
      range.setStart(cell.firstChild, index);
      range.setEnd(cell.firstChild, index + 1);
      return range.getBoundingClientRect().left;
    };
    return left(0) < left(4) && left(4) < left(7);
  })));
}

async function checkNotificationContent(page, root) {
  const section = model.ready.find(s => s.id === '3.16');
  const { questions, notes } = section;
  await checkSectionWithTables(page, root, section, notificationIds, ...questions.filter(q => q.table).map(q => q.table));
  assert.equal(await page.textContent(root + ' .brief h1'), '۳.۱۶  ' + section.title);
  assert.equal(await page.locator(root + ' .facts li:visible').count(), 1);
  assert.equal(await page.locator(root + ' .assumptions li:visible').count(), 5);
  assert.deepEqual(await page.locator(root + ' table:visible').evaluateAll(tables =>
    tables.map(t => [t.tHead.rows[0].cells.length, t.tBodies[0].rows.length])),
    [[2, 15], [2, 7], [2, 3], [2, 6], [3, 4], [3, 7], [4, 11]]);
  const cards = page.locator(root + ' .question');
  assert.deepEqual(await cards.first().locator('.option small').allInnerTexts(),
    'الف ب ج د هـ و ز ح ط ی ک ل م ن س'.split(' ').map(letter => letter + ')'));
  if (root === '#paper') {
    assert.equal(await cards.first().locator('fieldset').evaluate(n => getComputedStyle(n).columnCount), '2');
  }
  for (const i of [0, 1]) {
    assert.deepEqual(await cards.nth(i).locator('tbody td:first-child').allInnerTexts(),
      await cards.nth(i).locator('.option span').allInnerTexts());
  }
  assert.deepEqual(await cards.nth(1).locator('.supplement p a').allTextContents(), ['Q-64', 'Q-77']);
  assert.equal(await cards.nth(3).locator('.example + p').innerText(), questions[3].context);
  assert.equal(await cards.nth(6).locator('table a').count(), 0);
  assert.deepEqual(await page.locator(root + ' .supplement p:visible').allInnerTexts(),
    [questions[1].supplement.text, questions[4].supplement.text]);
  assert.equal(await page.locator(root + ' .supplement table').count(), 0);
  assert.deepEqual(await page.locator(root + ' .note p:visible').allInnerTexts(), notes.map(note => note.text));
  assert.deepEqual(await page.locator(root + ' .note:last-of-type p bdi').allTextContents(),
    ['Event Provider', 'Campaign Notifications', 'Communication Platform']);
  assert.equal(await page.locator(root + ' :is(.supplement,.notes) :is(input,textarea,select,button)').count(), 0);
}

async function checkAccessContent(page, root) {
  const section = model.ready.find(s => s.id === '3.15');
  const { questions, notes } = section;
  await checkSectionWithTables(page, root, section, accessIds, questions[1].table, questions[2].supplement,
    questions[4].table, questions[5].followUps[0].table, questions[6].table);
  assert.equal(await page.textContent(root + ' .brief h1'), '۳.۱۵  ' + section.title);
  assert.equal(await page.locator(root + ' .facts li:visible').count(), 1);
  assert.equal(await page.locator(root + ' .assumptions li:visible').count(), 7);
  assert.deepEqual(await page.locator(root + ' table:visible').evaluateAll(tables =>
    tables.map(t => [t.tHead.rows[0].cells.length, t.tBodies[0].rows.length])),
    [[2, 10], [3, 6], [4, 5], [2, 4], [2, 9], [2, 14], [6, 11], [4, 12]]);
  const cards = page.locator(root + ' .question');
  for (const i of [3, 5, 7]) assert.equal(await cards.nth(i).locator(':scope > .example + p').innerText(), questions[i].context);
  assert.deepEqual(await cards.nth(6).locator('.table-frame + p a').allTextContents(), ['Q-96']);
  assert.deepEqual(await page.locator(root + ' .supplement p:visible').allInnerTexts(), [questions[2].supplement.text]);
  assert.deepEqual(await page.locator(root + ' .note p:visible').allInnerTexts(), notes.map(note => note.text));
  assert.equal(await page.locator(root + ' :is(.supplement,.notes) :is(input,textarea,select,button)').count(), 0);
  await checkMaskedNumbers(page, root, 1);
}

async function checkTeams(page, teams) {
  for (const [team, expected] of Object.entries(teams)) {
    await page.selectOption('#team', team);
    assert.deepEqual(await ids(page, '#links .qid'), expected);
    assert.deepEqual(await ids(page, 'main .question:visible .qid'), expected);
  }
  await page.click('#reset');
}

async function printSection(page, device, section, checkContent) {
  await page.evaluate(() => { window.print = () => window.dispatchEvent(new Event('beforeprint')); });
  await page.click('#files');
  await page.click('#print-view');
  await page.emulateMedia({ media: 'print' });
  await checkContent(page, '#paper');
  const printed = await ids(page, '#paper .question .qid');
  const childOptions = model.questions.filter(q => printed.includes(q.id))
    .flatMap(q => q.followUps || []).filter(f => !f.showWhen).flatMap(f => Object.keys(f.options));
  assert.deepEqual(await ids(page, '#paper .follow-option .print-check'), childOptions.map(() => '☐'));
  assert.ok(await page.locator('#paper .table-frame').evaluateAll(nodes =>
    nodes.every(node => node.clientWidth > 0 && node.scrollWidth <= node.clientWidth + 1)));
  await page.pdf({ preferCSSPageSize: true, printBackground: true, path: 'test-results/' + device + '-' + section + '.pdf' });
}

async function reopenAndRestore(t, device, page, section, saved, checkSaved) {
  const url = offline + '#' + section;
  const reopened = await page.context().newPage();
  await page.close();
  await reopened.goto(url);
  await checkSaved(reopened);
  await reopened.click('#files');
  const pending = reopened.waitForEvent('download');
  await reopened.click('#json');
  const exported = JSON.parse(await readFile(await (await pending).path(), 'utf8'));
  assert.deepEqual(exported.answers, saved.answers);
  const fresh = await session(t, device);
  await fresh.goto(url);
  assert.equal(await storage(fresh), null);
  await importAnswers(fresh, exported);
  await fresh.reload();
  await checkSaved(fresh);
  return fresh;
}

const topicRow = id => 'main .topic-index tr[data-section="' + id + '"]';

async function checkTopicLinks(page, source = model) {
  const table = page.locator('main .topic-index');
  assert.deepEqual(await table.locator('thead th').allTextContents(), ['بخش', 'موضوعات مورد بررسی', 'پرسش‌های مرتبط']);
  const rows = await table.locator('tbody tr').evaluateAll(nodes => nodes.map(row => ({
    size: row.cells.length,
    title: row.cells[0].textContent,
    topic: row.cells[1].textContent,
    links: [...row.cells[2].querySelectorAll('a')].map(a => [a.textContent, a.getAttribute('href')])
  })));
  const all = rows.flatMap(row => row.links.map(([, href]) => href));
  const expected = source.questions.map(q => '#' + q.id);
  assert.equal(new Set(all).size, all.length, 'duplicate destination');
  assert.deepEqual(new Set(all), new Set(expected), 'missing or unexpected destination');
  assert.equal(await table.locator('a').count(), all.length);
  assert.equal(await table.locator('a[id]').count(), 0);
  assert.equal(rows.length, source.sections.length);
  for (const [i, section] of source.sections.entries()) {
    const row = rows[i];
    assert.equal(row.size, 3);
    assert.equal(latinDigits(row.title), section.id + '. ' + section.title);
    assert.ok(row.topic.trim());
    const questions = source.ready.find(s => s.id === section.id)?.questions ?? [];
    assert.deepEqual(row.links, questions.map(q => [q.id, '#' + q.id]), section.id);
  }
}

test('Problem table detects missing, duplicate and misplaced links', async t => {
  const page = await session(t);
  await page.goto(offline + '#problem');
  await checkTopicLinks(page);
  for (const change of ['remove', 'duplicate', 'move']) {
    await page.locator(topicRow('3.1') + ' a[href="#Q-114"]').evaluate((anchor, change) => {
      if (change === 'remove') anchor.remove();
      if (change === 'duplicate') anchor.after(anchor.cloneNode(true));
      if (change === 'move') document.querySelector('tr[data-section="3.10"] .range-links').append(anchor);
    }, change);
    await assert.rejects(checkTopicLinks(page), { name: 'AssertionError' }, change);
    await page.reload();
  }
});

test('Problem table follows manifest order and adds a nonconsecutive question only to its own section', async t => {
  const copy = join(directory, 'extra-topic');
  const content = join(copy, 'content');
  await cp('content', content, { recursive: true });
  const manifest = JSON.parse(model.files['manifest.json']);
  const section = manifest.sections.find(s => s.id === '3.10');
  const data = JSON.parse(model.files[section.file]);
  const extra = { ...model.questions.find(q => q.id === 'Q-114'), id: 'Q-137' };
  (section.extraIds ??= []).push(extra.id);
  data.questions.push(extra);
  await writeFile(join(content, section.file), JSON.stringify(data));
  await writeFile(join(content, 'manifest.json'), JSON.stringify(manifest));
  const file = manifest.pages.find(p => p.id === 'problem').file;
  const lines = model.files[file].split('\n');
  const first = lines.findIndex(line => line.startsWith('| ۳.۱.'));
  const tenth = lines.findIndex(line => line.startsWith('| ۳.۱۰.'));
  [lines[first], lines[tenth]] = [lines[tenth], lines[first]];
  await writeFile(join(content, file), lines.join('\n'));
  const page = await session(t);
  await page.goto(pathToFileURL((await buildProject(copy)).output).href + '#problem');
  await checkTopicLinks(page, await validate(copy));
  assert.equal(await page.textContent(topicRow('3.10') + ' .question-range'), '۵۶ تا ۶۴ و ۱۳۷');
  assert.equal(await page.textContent(topicRow('3.1') + ' td:nth-child(2)'), lines[tenth].split('|')[2].trim());
  await page.click(topicRow('3.10') + ' a[href="#Q-137"]');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'Q-137');
});

for (const device of Object.keys(profiles)) {
  test(device + ' | problem table covers every question and preserves answers and scroll on return', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#problem');
    await restoreFixture(page);
    const saved = await storage(page);
    const lines = model.pages.find(p => p.id === 'problem').markdown.split(/\r?\n/);
    const headings = lines.filter(line => line.startsWith('#')).map(line => line.replace(/^#+ /, ''));
    const rows = lines.filter(line => line.startsWith('| ۳.')).map(line => line.split('|').map(s => s.trim()));
    assert.deepEqual(await ids(page, 'main .prose :is(h1,h2)'), headings);
    assert.equal(await page.locator('main .prose :is(input,textarea,select,.question,.decision)').count(), 0);
    await checkTopicLinks(page);
    await fits(page);
    assert.deepEqual(await ids(page, 'main .topic-index td:nth-child(2)'), rows.map(row => row[2]));
    assert.deepEqual(await ids(page, 'main .question-range'), rows.map(row => row[3]));
    assert.ok(await page.locator('main .table-frame, main .topic-index td').evaluateAll(nodes =>
      nodes.every(node => node.scrollWidth <= node.clientWidth + 1)));
    const extras = model.sections.flatMap(s => s.extraIds ?? []);
    for (const id of ['Q-03', 'Q-08', 'Q-113', ...extras]) {
      const anchor = page.locator('main .topic-index a[href="#' + id + '"]');
      const scroll = await anchor.evaluate(a => {
        a.scrollIntoView({ block: 'center' });
        return window.scrollY;
      });
      await anchor.click();
      assert.equal(await page.evaluate(() => document.activeElement.id), id);
      assert.equal(await page.locator('#' + id).count(), 1);
      if (id === 'Q-03') {
        assert.ok(await page.isChecked('#Q-03 input[value=b]'));
        assert.ok(await page.isChecked('#Q-05 .flag input'));
      }
      await page.goBack();
      await anchor.waitFor();
      assert.ok(Math.abs(await page.evaluate(() => window.scrollY) - scroll) <= 1, id);
      assert.equal(await storage(page), saved);
      await checkProgress(page, 3);
    }
    await page.emulateMedia({ media: 'print' });
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    assert.deepEqual(await ids(page, '#paper .topic-index .question-range'), rows.map(row => row[3]));
    assert.equal(await page.locator('#paper .topic-index a').count(), 0);
  });

  test(device + ' | notification tables, ten audiences, end options and printing both closed supplements', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#requirements');
    await page.click('.section-row[href="#3.16"]');
    assert.equal(await page.getAttribute('#pages [aria-current]', 'href'), '#3.16');
    await checkProgress(page, 0);
    await checkNotificationContent(page, 'main');
    const section = model.ready.find(s => s.id === '3.16');
    assert.deepEqual(await ids(page, '#links .qid'), notificationIds);
    assert.deepEqual(await ids(page, '#links .qid + span'), section.questions.map(q => q.short));
    assert.match(await page.textContent('#results'), /۰ از ۹$/);
    assert.equal(await page.locator('main input:checked').count(), 0);
    assert.equal(await page.locator('main .option input').count(), 54);
    assert.equal(await page.locator('main .flag input').count(), 9);
    assert.equal(await page.locator('main textarea').count(), 10);
    const keys = ['abcdefghijklmno', 'abcdefg', 'abcde', 'abcd', 'abcde', 'abcd', 'abc', 'abcdefg', 'abcd'];
    for (const [i, id] of notificationIds.entries()) {
      const type = ['Q-107', 'Q-109'].includes(id) ? 'radio' : 'checkbox';
      const inputs = page.locator('#' + id + ' .option input[type=' + type + ']');
      assert.deepEqual(await inputs.evaluateAll(nodes => nodes.map(n => n.value)), [...keys[i]]);
      assert.ok(await page.isEditable('#text-' + id));
      assert.equal(await page.inputValue('#text-' + id), '');
    }
    for (const width of device === 'mobile' ? [320, 360, 390] : [1366]) {
      await page.setViewportSize({ width, height: profiles[device].viewport.height });
      await fits(page);
      for (const key of ['m', 'n', 'o']) {
        const input = page.locator('#Q-105 input[value=' + key + ']');
        await input.check();
        await checkProgress(page, 1);
        await input.uncheck();
      }
      await checkProgress(page, 0);
      const scrollable = await page.locator('main .table-frame').evaluateAll(nodes => nodes.map(frame => {
        frame.scrollLeft = -frame.scrollWidth;
        const moved = frame.scrollLeft < 0 && getComputedStyle(frame).overflowX === 'auto';
        frame.scrollLeft = 0;
        return moved;
      }));
      assert.deepEqual(scrollable, [false, false, false, false, device === 'mobile', false, false]);
      assert.ok(await page.locator('main td, main th').evaluateAll(nodes =>
        nodes.every(n => n.clientWidth > 0 && n.scrollWidth <= n.clientWidth + 1)));
    }
    await checkTeams(page, {
      'مارکتینگ': notificationIds,
      'گیم دیزاین': notificationDesignIds,
      'مدیریت محصول': ['Q-105', 'Q-106', 'Q-109', 'Q-113'],
      'تیم توسعه بازی‌ها': ['Q-106', 'Q-109', 'Q-111'],
      'مدیریت فنی': ['Q-107'],
      'تیم Backend': ['Q-107'],
      'تیم دیتا': ['Q-108', 'Q-112'],
      'UI/UX': ['Q-110'],
      'پشتیبانی': ['Q-112'],
      'مسئول حفاظت از اطلاعات کاربران': ['Q-113'],
    });
    await page.click('.brief .jump[href="#notes-3.16"]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'notes-3.16');
    assert.equal(await page.locator('main .note:visible').count(), 3);
    for (const [source, id] of [
      ['.note:first-of-type p', 'Q-113'], ['.note:nth-of-type(2) p', 'Q-108'], ['.note:last-of-type p', 'Q-110'],
      ['#Q-106 .supplement', 'Q-64'], ['#Q-106 .supplement', 'Q-77']
    ]) {
      await page.goto(offline + '#3.16');
      await page.click(source + ' a[href="#' + id + '"]');
      await page.waitForSelector('#' + id + ':focus');
    }
    await page.goto(offline + '#3.16');
    for (const id of ['Q-106', 'Q-109']) {
      await page.click('#' + id + ' summary');
      assert.ok(await page.isHidden('#' + id + ' .supplement p'));
    }
    await printSection(page, device, 'notifications', checkNotificationContent);
  });

  test(device + ' | complete catalog, section boundaries, final question, return and legacy pending routes', async t => {
    const page = await session(t, device);
    await page.goto(priorUrl + '#requirements');
    assert.equal(await page.locator('.section-row .pending').count(), 1);
    assert.equal(await page.locator('a[href="#3.16"], a[href="#Q-105"], #section option[value="3.16"]').count(), 0);
    for (const id of ['3.16', ...notificationIds]) {
      await page.goto(priorUrl + '#' + id);
      await page.waitForSelector('main .fault');
      assert.equal(await page.locator('main .question').count(), 0);
    }
    await page.goto(offline + '#requirements');
    await restoreFixture(page);
    assert.deepEqual(await ids(page, '#results-list .qid'), activeQuestionIds);
    assert.equal(await page.locator('.pending, .pending-ref').count(), 0);
    assert.match(await page.textContent('.catalog .minor'), /۱۶ از ۱۶.*۱۱۹.*۲ تصمیم.*۱۱۷ پرسش/);
    await page.fill('#search', 'q-۱۱');
    // The shared identity note now links Q-11. The search must still exclude Q-110 through Q-113.
    assert.deepEqual(await ids(page, '#results-list .qid'), ['Q-08', 'Q-09', 'Q-10', 'Q-11', 'Q-12']);
    await page.click('#reset');
    for (const [i, section] of model.ready.entries()) {
      await page.goto(offline + '#' + section.id);
      const expected = section.questions.map(q => q.id);
      assert.deepEqual(await ids(page, '#links .qid'), expected);
      assert.deepEqual(await ids(page, 'main .question .qid'), expected);
      assert.equal(await page.locator('main .pending, main .pending-ref, main .fault').count(), 0);
      assert.equal(await page.getAttribute('.footer a:first-child', 'href'), '#' + (activeSections[i - 1] || 'requirements'));
      if (i + 1 < activeSections.length) assert.equal(await page.getAttribute('.footer a.primary', 'href'), '#' + activeSections[i + 1]);
      const targets = await page.locator('main .question-nav').evaluateAll(rows =>
        rows.map(row => Array.from(row.querySelectorAll('a'), a => a.hash.slice(1))));
      assert.deepEqual(targets, expected.map(id => {
        const j = activeQuestionIds.indexOf(id);
        return [activeQuestionIds[j - 1], activeQuestionIds[j + 1] || 'requirements'].filter(Boolean);
      }));
      await fits(page);
    }
    assert.equal(await page.locator('.footer a.primary').count(), 0);
    await page.click('.footer button.primary');
    assert.ok(await page.isVisible('#json'));
    await page.click('#close');
    for (const id of ['Q-11', 'Q-110', 'Q-111', 'Q-112', 'Q-113', 'Q-104']) {
      await page.goto(offline + '#' + id);
      await page.waitForSelector('#' + id + ':focus');
      assert.equal(await page.getAttribute('#pages [aria-current]', 'href'), id === 'Q-11' ? '#3.2' : id === 'Q-104' ? '#3.15' : '#3.16');
    }
    await page.click('#Q-104 .question-nav a[href="#Q-105"]');
    await page.waitForSelector('#Q-105:focus');
    await page.goBack();
    await page.waitForSelector('#Q-104:focus');
    await page.goForward();
    await page.waitForSelector('#Q-105:focus');
    await page.click('#Q-105 .question-nav a[href="#Q-104"]');
    await page.waitForSelector('#Q-104:focus');
    await page.goto(offline + '#Q-113');
    await page.reload();
    await page.waitForSelector('#Q-113:focus');
    await page.click('#Q-113 .question-nav a[href="#requirements"]');
    await page.waitForSelector('#result-Q-113');
    await page.click('#result-Q-113');
    await page.waitForSelector('#Q-113:focus');
    await page.click('#Q-113 .question-nav a[href="#requirements"]');
    await page.waitForSelector('#result-Q-113:focus');
    assert.deepEqual(JSON.parse(await storage(page)), { ...fixture, sections: activeSections });
  });

  test(device + ' | notification events toggle independently and each question accepts free text alone', async t => {
    await checkIndividualChoices(t, '3.16', { 'Q-105': 'abcdefghijklmno', 'Q-112': 'abcdefg' });
    const page = await session(t, device);
    await page.goto(offline + '#3.16');
    for (const id of notificationIds) await page.fill('#text-' + id, 'پاسخ مستقل ' + id);
    await page.reload();
    await checkProgress(page, 9);
    assert.match(await page.textContent('#results'), /۹ از ۹$/);
    assert.equal(await page.locator('main input:checked').count(), 0);
    for (const id of notificationIds) assert.equal(await page.inputValue('#text-' + id), 'پاسخ مستقل ' + id);
    await page.check('#Q-109 input[value=d]');
    await page.fill('#text-Q-109', 'فقط یک پیام از آخرین بازی فعال');
    await page.reload();
    assert.ok(await page.isChecked('#Q-109 input[value=d]'));
    assert.equal(await page.inputValue('#text-Q-109'), 'فقط یک پیام از آخرین بازی فعال');
    await checkProgress(page, 9);
  });

  test(device + ' | administration tables, nine audiences and printing the closed scope example', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#requirements');
    await page.click('.section-row[href="#3.15"]');
    assert.equal(await page.getAttribute('#pages [aria-current]', 'href'), '#3.15');
    await checkProgress(page, 0);
    await checkAccessContent(page, 'main');
    const section = model.ready.find(s => s.id === '3.15');
    assert.deepEqual(await ids(page, '#links .qid'), accessIds);
    assert.deepEqual(await ids(page, '#links .qid + span'), section.questions.map(q => q.short));
    assert.deepEqual((await ids(page, '#team option')).filter(s => s.startsWith('مسئول حفاظت از اطلاعات')),
      ['مسئول حفاظت از اطلاعات کاربران']);
    assert.match(await page.textContent('#results'), /۰ از ۸$/);
    assert.equal(await page.locator('main input:checked').count(), 0);
    assert.equal(await page.locator('main .option input').count(), 37);
    assert.equal(await page.locator('main .flag input').count(), 8);
    assert.equal(await page.locator('main textarea').count(), 9);
    const keys = ['abcd', 'abcd', 'abcde', 'abcd', 'abcd', 'abcd', 'abcdefghi', 'abc'];
    for (const [i, id] of accessIds.entries()) {
      const type = ['Q-97', 'Q-99', 'Q-104'].includes(id) ? 'radio' : 'checkbox';
      const inputs = page.locator('#' + id + ' .option input[type=' + type + ']');
      assert.deepEqual(await inputs.evaluateAll(nodes => nodes.map(n => n.value)), [...keys[i]]);
      assert.ok(await page.isEditable('#text-' + id));
      assert.equal(await page.inputValue('#text-' + id), '');
    }
    for (const width of device === 'mobile' ? [320, 360, 390] : [1366]) {
      await page.setViewportSize({ width, height: profiles[device].viewport.height });
      await fits(page);
      const scrollable = await page.locator('main .table-frame').evaluateAll(nodes => nodes.map(frame => {
        frame.scrollLeft = -frame.scrollWidth;
        const moved = frame.scrollLeft < 0 && getComputedStyle(frame).overflowX === 'auto';
        frame.scrollLeft = 0;
        return moved;
      }));
      assert.deepEqual(scrollable, [false, false, false, false, false, false, device === 'mobile', false]);
      assert.ok(await page.locator('main td, main th').evaluateAll(nodes =>
        nodes.every(n => n.clientWidth > 0 && n.scrollWidth <= n.clientWidth + 1)));
    }
    await checkTeams(page, {
      'مدیریت محصول': ['Q-97', 'Q-98', 'Q-99', 'Q-100', 'Q-101', 'Q-102', 'Q-103'],
      'مدیریت فنی': ['Q-97', 'Q-99', 'Q-100', 'Q-102', 'Q-103', 'Q-104'],
      'مارکتینگ': ['Q-97', 'Q-101', 'Q-102'],
      'مسئولان تیم‌های مرتبط': ['Q-98'],
      'مسئولان تیم‌های بازی': ['Q-99'],
      'مسئولان اجرایی کمپین': ['Q-100'],
      'پشتیبانی': ['Q-101', 'Q-102'],
      'مسئول حفاظت از اطلاعات کاربران': ['Q-101'],
      'مسئولان نظارت': ['Q-103'],
    });
    await page.click('.brief .jump[href="#notes-3.15"]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'notes-3.15');
    assert.equal(await page.locator('main .note:visible').count(), 3);
    await page.click('#Q-99 summary');
    assert.ok(await page.isHidden('#Q-99 .supplement p'));
    await printSection(page, device, 'access', checkAccessContent);
  });

  test(device + ' | complete IDs in search, direct links, adjacent questions, browser history and references', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#requirements');
    await restoreFixture(page);
    assert.deepEqual(await ids(page, '#results-list .qid'), activeQuestionIds);
    await page.fill('#search', 'Q-۱۰');
    assert.deepEqual(await ids(page, '#results-list .qid'), ['Q-10', 'Q-115', 'Q-67', 'Q-76', 'Q-119']);
    await page.click('#reset');
    for (const [id, section] of [['Q-10', '3.2'], ['Q-100', '3.15'], ['Q-101', '3.15'], ['Q-104', '3.15'], ['Q-99', '3.15']]) {
      await page.goto(offline + '#' + id);
      await page.waitForSelector('#' + id + ':focus');
      assert.equal(await page.getAttribute('#pages [aria-current]', 'href'), '#' + section);
    }
    await page.click('#Q-99 .question-nav a[href="#Q-100"]');
    await page.waitForSelector('#Q-100:focus');
    await page.goBack();
    await page.waitForSelector('#Q-99:focus');
    await page.goForward();
    await page.waitForSelector('#Q-100:focus');
    await page.click('#Q-100 .question-nav a[href="#Q-99"]');
    await page.waitForSelector('#Q-99:focus');
    await page.selectOption('#team', 'مدیریت فنی');
    assert.deepEqual(await page.locator('#Q-100 .question-nav a').evaluateAll(nodes => nodes.map(a => a.hash)),
      ['#Q-99', '#Q-102']);
    assert.deepEqual(await page.locator('#Q-102 .question-nav a').evaluateAll(nodes => nodes.map(a => a.hash)),
      ['#Q-100', '#Q-103']);
    await page.click('#reset');
    await page.click('.footer a[href="#3.14"]');
    await page.click('.footer a[href="#3.15"]');
    for (const [source, id] of [
      ['.note:first-of-type .refs', 'Q-104'], ['.note:first-of-type .refs', 'Q-101'],
      ['.note:nth-of-type(2) p', 'Q-100'], ['#Q-103 .table-frame + p', 'Q-96']
    ]) {
      await page.click(source + ' a[href="#' + id + '"]');
      await page.waitForSelector('#' + id + ':focus');
    }
    assert.deepEqual(JSON.parse(await storage(page)), { ...fixture, sections: activeSections });
  });

  test(device + ' | all administration questions accept text alone and independent choices remain selectable', async t => {
    await checkIndividualChoices(t, '3.15', { 'Q-103': 'abcdefghi' });
    const page = await session(t, device);
    await page.goto(offline + '#3.15');
    for (const id of accessIds) await page.fill('#text-' + id, 'پاسخ مستقل ' + id);
    await page.reload();
    await checkProgress(page, 8);
    assert.match(await page.textContent('#results'), /۸ از ۸$/);
    assert.equal(await page.locator('main input:checked').count(), 0);
    for (const id of accessIds) assert.equal(await page.inputValue('#text-' + id), 'پاسخ مستقل ' + id);
    for (const id of ['Q-98', 'Q-102']) {
      for (const key of ['b', 'c', 'a']) await page.check('#' + id + ' input[value=' + key + ']');
      assert.deepEqual(JSON.parse(await storage(page)).answers[id].picks, ['a', 'b', 'c']);
      await page.uncheck('#' + id + ' input[value=a]');
      assert.deepEqual(JSON.parse(await storage(page)).answers[id].picks, ['b', 'c']);
    }
  });

  test(device + ' | player history tables, nine audiences, references and printing closed details', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#requirements');
    await page.click('.section-row[href="#3.14"]');
    assert.equal(new URL(page.url()).hash, '#3.14');
    assert.equal(await page.getAttribute('#pages [aria-current]', 'href'), '#3.14');
    await fits(page);
    await checkProgress(page, 0);
    await checkHistoryContent(page, 'main');
    const section = model.ready.find(s => s.id === '3.14');
    assert.deepEqual(await ids(page, '#links .qid + span'), section.questions.map(q => q.short));
    assert.match(await page.textContent('#results'), /۰ از ۸$/);
    assert.equal(await page.locator('main input:checked').count(), 0);
    assert.equal(await page.locator('main .option input').count(), 36);
    assert.equal(await page.locator('main .flag input').count(), 8);
    assert.equal(await page.locator('main textarea').count(), 8);
    const keys = ['abcde', 'abc', 'abc', 'abcd', 'abcd', 'abcde', 'abcdef', 'abcdef'];
    for (const [i, id] of [...historyIds, 'Q-119'].entries()) {
      const type = ['Q-96', 'Q-119'].includes(id) ? 'checkbox' : 'radio';
      const inputs = page.locator('#' + id + ' .option input[type=' + type + ']');
      assert.deepEqual(await inputs.evaluateAll(nodes => nodes.map(n => n.value)), [...keys[i]]);
      assert.ok(await page.isEditable('#text-' + id));
      assert.equal(await page.inputValue('#text-' + id), '');
    }
    for (const width of device === 'mobile' ? [320, 360, 390] : [1366]) {
      await page.setViewportSize({ width, height: profiles[device].viewport.height });
      await fits(page);
      assert.ok(await page.locator('main .table-frame, main td, main th').evaluateAll(nodes =>
        nodes.every(n => n.clientWidth > 0 && n.scrollWidth <= n.clientWidth + 1)));
    }
    await checkTeams(page, {
      'تیم Backend': ['Q-90', 'Q-92'],
      'گیم دیزاین': historyDesignIds,
      'تیم دیتا': ['Q-90', 'Q-96'],
      'پشتیبانی': ['Q-90', 'Q-91', 'Q-92', 'Q-93', 'Q-94', 'Q-95', 'Q-96', 'Q-119'],
      'تیم بررسی تخلفات': ['Q-91', 'Q-93', 'Q-94'],
      'مدیریت محصول': ['Q-93', 'Q-96', 'Q-119'],
      'مارکتینگ': ['Q-94', 'Q-119'],
      'UI/UX': ['Q-95'],
      'مدیریت فنی': ['Q-96'],
      'مسئول حفاظت از اطلاعات کاربران': ['Q-119']
    });
    await page.click('.brief .jump[href="#notes-3.14"]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'notes-3.14');
    assert.equal(await page.locator('main .note:visible').count(), 4);
    for (const [source, id] of [
      ['.brief > p', 'Q-90'], ['#Q-90 .supplement', 'Q-95'], ['#Q-92', 'Q-86'],
      ['.note:first-of-type .refs', 'Q-68'], ['#Q-96 .supplement', 'Q-72'], ['.note:last-of-type p', 'Q-96']
    ]) {
      await page.goto(offline + '#3.14');
      await page.click(source + ' a[href="#' + id + '"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), id);
    }
    for (const id of ['Q-90', 'Q-93', 'Q-96']) {
      await page.click('#' + id + ' summary');
      assert.ok(await page.isHidden('#' + id + ' .supplement p'));
    }
    await printSection(page, device, 'history', checkHistoryContent);
  });

  test(device + ' | mission questions, five audiences, Offerwall progress and printing closed details', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#requirements');
    await page.click('.section-row[href="#3.13"]');
    assert.equal(new URL(page.url()).hash, '#3.13');
    assert.equal(await page.getAttribute('#pages [aria-current]', 'href'), '#3.13');
    await fits(page);
    await checkProgress(page, 0);
    await checkMissionContent(page, 'main');
    const section = model.ready.find(s => s.id === '3.13');
    assert.deepEqual(await ids(page, '#links .qid + span'), section.questions.map(q => q.short));
    assert.match(await page.textContent('#results'), /۰ از ۸$/);
    assert.equal(await page.locator('main input:checked').count(), 0);
    assert.equal(await page.locator('main .option input').count(), 46);
    assert.equal(await page.locator('main .flag input').count(), 8);
    assert.equal(await page.locator('main textarea').count(), 8);
    const keys = ['abcd', 'abc', 'abcdefghijkl', 'abcd', 'abc', 'abcdefg', 'abcd', 'abcdefghi'];
    for (const [i, id] of missionIds.entries()) {
      const type = ['Q-82', 'Q-83', 'Q-86', 'Q-88'].includes(id) ? 'radio' : 'checkbox';
      const inputs = page.locator('#' + id + ' .option input[type=' + type + ']');
      assert.deepEqual(await inputs.evaluateAll(nodes => nodes.map(n => n.value)), [...keys[i]]);
      assert.ok(await page.isEditable('#text-' + id));
      assert.equal(await page.inputValue('#text-' + id), '');
    }
    for (const width of device === 'mobile' ? [320, 360, 390] : [1366]) {
      await page.setViewportSize({ width, height: profiles[device].viewport.height });
      await fits(page);
      assert.ok(await page.locator('main .table-frame').evaluateAll(frames =>
        frames.every(frame => frame.clientWidth > 0 && frame.scrollWidth <= frame.clientWidth + 1)));
    }
    await checkTeams(page, {
      'گیم دیزاین': missionIds,
      'مارکتینگ': ['Q-82', 'Q-84', 'Q-87', 'Q-88'],
      'تیم توسعه بازی‌ها': ['Q-82', 'Q-83'],
      'تیم Backend': ['Q-83'],
      'UI/UX': ['Q-85', 'Q-88', 'Q-89'],
    });
    await page.click('.brief .jump[href="#notes-3.13"]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'notes-3.13');
    assert.equal(await page.locator('main .note:visible').count(), 4);
    for (const [source, id] of [
      ['.brief > p', 'Q-82'], ['#Q-82 .supplement', 'Q-89'], ['#Q-83 .supplement', 'Q-34'],
      ['.note:first-of-type .refs', 'Q-28'], ['.note:nth-of-type(2) p', 'Q-87'], ['.note:last-of-type .refs', 'Q-24']
    ]) {
      await page.goto(offline + '#3.13');
      await page.click(source + ' a[href="#' + id + '"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), id);
    }
    await page.goto(offline + '#3.13');
    for (const id of ['Q-82', 'Q-83', 'Q-86']) {
      await page.click('#' + id + ' summary');
      assert.ok(await page.isHidden('#' + id + ' .supplement p'));
    }
    await printSection(page, device, 'missions', checkMissionContent);
  });

  test(device + ' | analytics tables, nine independent audiences, references and collapsed print', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#requirements');
    await page.click('.section-row[href="#3.12"]');
    assert.equal(new URL(page.url()).hash, '#3.12');
    assert.equal(await page.getAttribute('#pages [aria-current]', 'href'), '#3.12');
    await fits(page);
    await checkProgress(page, 0);
    await checkAnalyticsContent(page, 'main');
    const section = model.ready.find(s => s.id === '3.12');
    assert.deepEqual(await ids(page, '#links .qid + span'), section.questions.map(q => q.short));
    assert.match(await page.textContent('#results'), /۰ از ۹$/);
    assert.equal(await page.locator('main input:checked').count(), 0);
    assert.equal(await page.locator('main .option input').count(), 61);
    assert.equal(await page.locator('main .flag input').count(), 9);
    assert.equal(await page.locator('main textarea').count(), 10);
    const keys = ['abcdefghijkl', 'abcde', 'abcd', 'abcdefgh', 'abcde', 'abcdefghijk', 'abcd', 'abcdefg', 'abcde'];
    for (const [i, id] of analyticsIds.entries()) {
      const type = ['Q-75', 'Q-79'].includes(id) ? 'radio' : 'checkbox';
      const inputs = page.locator('#' + id + ' .option input[type=' + type + ']');
      assert.deepEqual(await inputs.evaluateAll(nodes => nodes.map(n => n.value)), [...keys[i]]);
      assert.ok(await page.isEditable('#text-' + id));
      assert.equal(await page.inputValue('#text-' + id), '');
    }
    for (const width of device === 'mobile' ? [320, 360, 390] : [1366]) {
      await page.setViewportSize({ width, height: profiles[device].viewport.height });
      await fits(page);
      assert.ok(await page.locator('main .table-frame').evaluateAll(frames =>
        frames.every(frame => frame.clientWidth > 0 && frame.scrollWidth <= frame.clientWidth + 1)));
    }
    await checkTeams(page, {
      'مارکتینگ': ['Q-73', 'Q-74', 'Q-75', 'Q-76', 'Q-77', 'Q-78', 'Q-80', 'Q-81'],
      'تیم دیتا': ['Q-73', 'Q-74', 'Q-75', 'Q-76', 'Q-78', 'Q-79', 'Q-80', 'Q-81'],
      'مدیریت محصول': ['Q-73', 'Q-77', 'Q-81'],
      'تیم درآمدزایی': ['Q-74'],
      'تیم توسعه': ['Q-75'],
      'تیم توسعه بازی‌ها': ['Q-76', 'Q-79'],
      'مسئول حفاظت از اطلاعات کاربران': ['Q-77'],
      'گیم دیزاین': ['Q-78'],
      'تیم Backend': ['Q-79'],
    });
    await page.click('.brief .jump[href="#notes-3.12"]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'notes-3.12');
    assert.equal(await page.locator('main .notes .note:visible').count(), 6);
    for (const [source, id] of [
      ['.note:first-of-type .refs', 'Q-24'], ['#Q-76', 'Q-10'], ['#Q-77 .supplement', 'Q-59'],
      ['#Q-77 .supplement', 'Q-64'], ['.note:last-of-type p', 'Q-75']
    ]) {
      await page.goto(offline + '#3.12');
      await page.click(source + ' a[href="#' + id + '"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), id);
    }
    await page.click('#Q-76 summary');
    assert.ok(await page.isHidden('#Q-76 .supplement table'));
    await printSection(page, device, 'analytics', checkAnalyticsContent);
  });

  test(device + ' | support tables, six audiences, independent note links and print', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#requirements');
    await page.click('.section-row[href="#3.11"]');
    assert.equal(new URL(page.url()).hash, '#3.11');
    assert.equal(await page.getAttribute('#pages [aria-current]', 'href'), '#3.11');
    await fits(page);
    await checkSupportContent(page, 'main');
    await checkProgress(page, 0);
    assert.match(await page.textContent('#results'), /۰ از ۸$/);
    const section = model.ready.find(s => s.id === '3.11');
    assert.deepEqual(await ids(page, '#links .qid + span'), section.questions.map(q => q.short));
    assert.equal(await page.locator('main input:checked').count(), 0);
    assert.equal(await page.locator('main .option input').count(), 48);
    assert.equal(await page.locator('main .flag input').count(), 8);
    assert.equal(await page.locator('main .question input:not([type=radio],[type=checkbox]), main .question select').count(), 0);
    assert.equal(await page.locator('main textarea').count(), 8);
    assert.ok(await page.locator('main textarea').evaluateAll(nodes =>
      nodes.every(n => !n.value && n.scrollHeight <= n.clientHeight)));
    for (const [i, id] of supportIds.entries()) {
      const type = ['Q-65', 'Q-69', 'Q-71', 'Q-72'].includes(id) ? 'radio' : 'checkbox';
      const inputs = page.locator('#' + id + ' .option input[type=' + type + ']');
      assert.deepEqual(await inputs.evaluateAll(nodes => nodes.map(n => n.value)),
        [...['abcde', 'abcdefghij', 'abcdef', 'abcdefghij', 'abcd', 'abcd', 'abcd', 'abcde'][i]]);
    }
    const tablesFit = () => page.locator('main .table-frame').evaluateAll(frames =>
      frames.every(frame => frame.clientWidth > 0 && frame.scrollWidth <= frame.clientWidth + 1));
    assert.ok(await tablesFit());
    if (device === 'mobile') {
      await page.setViewportSize({ width: 320, height: 640 });
      await fits(page);
      assert.ok(await tablesFit());
      await page.setViewportSize(profiles.mobile.viewport);
    }
    await checkTeams(page, {
      'پشتیبانی': supportIds,
      'مارکتینگ': ['Q-65', 'Q-72'],
      'مدیریت محصول': ['Q-65', 'Q-66', 'Q-68', 'Q-69', 'Q-70'],
      'تیم توسعه بازی‌ها': ['Q-67', 'Q-70'],
      'مدیریت فنی': ['Q-69'],
      'UI/UX': ['Q-71'],
    });
    for (const id of ['3.10', '3.11']) {
      await page.click('.footer a[href="#' + id + '"]');
      await page.click('.brief .jump[href="#notes-' + id + '"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'notes-' + id);
      assert.equal(await page.locator('main .notes .note:visible').count(), 3);
      const history = model.ready.find(s => s.id === id).notes[2];
      assert.equal(await page.innerText('main .note:last-of-type p'), history.text);
      assert.deepEqual(await ids(page, 'main .note:last-of-type .refs a'), history.refs);
    }
    for (const [source, id] of [
      ['#Q-40 .supplement', 'Q-65'], ['#Q-39 .supplement', 'Q-69'], ['.note:last-of-type p', 'Q-68']
    ]) {
      await page.goto(offline + '#3.7');
      await page.click(source + ' a[href="#' + id + '"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), id);
      assert.ok(await page.isVisible('#text-' + id));
    }
    await page.click('#Q-70 summary');
    assert.ok(await page.isHidden('#Q-70 .supplement p'));
    await printSection(page, device, 'support', checkSupportContent);
  });

  async function checkIndividualChoices(t, section, choices) {
    const page = await session(t, device);
    await page.goto(offline + '#' + section);
    for (const [id, keys] of Object.entries(choices)) {
      const question = model.questions.find(q => q.id === id);
      for (const key of keys) {
        const input = page.locator('#' + id + ' .option input[value=' + key + ']');
        await input.check();
        const answer = JSON.parse(await storage(page)).answers[id];
        assert.deepEqual(answer.picks, [key]);
        assert.deepEqual(answer.choices, [question.options[key]]);
        assert.equal(await page.locator('main .option input:checked').count(), 1);
        await input.uncheck();
        assert.equal(JSON.parse(await storage(page)).answers[id], undefined);
        assert.equal(await page.locator('main .option input:checked').count(), 0);
        await checkProgress(page, 0);
      }
    }
  }

  test(device + ' | each of the ten support options can be selected and cleared independently', async t => {
    await checkIndividualChoices(t, '3.11', { 'Q-66': 'abcdefghij', 'Q-68': 'abcdefghij' });
  });

  test(device + ' | all 12 report and 11 event choices can be selected and cleared independently', async t => {
    await checkIndividualChoices(t, '3.12', { 'Q-73': 'abcdefghijkl', 'Q-78': 'abcdefghijk' });
  });

  test(device + ' | all 12 mission types can be selected and cleared independently', async t => {
    await checkIndividualChoices(t, '3.13', { 'Q-84': 'abcdefghijkl' });
  });

  test(device + ' | all six retention choices leave the written policy independent of example durations', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#3.14');
    const categories = model.questions.find(q => q.id === 'Q-96').table.rows;
    const policy = 'مدت نگهداری پس از پایان کمپین تعیین شود.\nسوابق پرونده‌های باز تا پایان رسیدگی بمانند.';
    const answer = async () => JSON.parse(await storage(page)).answers['Q-96'];
    for (const text of ['', policy]) {
      await page.fill('#text-Q-96', text);
      for (const [i, key] of [...'abcdef'].entries()) {
        const input = page.locator('#Q-96 input[value=' + key + ']');
        await input.check();
        const selected = await answer();
        assert.deepEqual(selected.picks, [key]);
        assert.deepEqual(selected.choices, [categories[i][0]]);
        assert.equal(selected.text, text);
        assert.ok(!JSON.stringify(selected).includes(categories[i][1]));
        await input.uncheck();
        assert.equal(await page.inputValue('#text-Q-96'), text);
        assert.equal(await page.locator('main input:checked').count(), 0);
        if (text) {
          assert.deepEqual((await answer()).picks, []);
          assert.equal((await answer()).text, text);
        } else {
          assert.equal(await answer(), undefined);
        }
        await checkProgress(page, text ? 1 : 0);
      }
    }
    await page.reload();
    assert.equal(await page.inputValue('#text-Q-96'), policy);
    assert.equal(await page.locator('main input:checked').count(), 0);
  });

  test(device + ' | notification answers, prior IDs, offline JSON, full print and privacy print', async t => {
    const page = await session(t, device);
    const earlier = [
      ['Q-10', 'c', 'شیوهٔ ورود به حساب'], ['Q-11', 'b', 'ارتباط حساب‌های بازیکن'],
      ['Q-64', 'ab', 'پیگیری برنده\nمهلت تحویل'], ['Q-77', 'c', 'دسترسی محدود به گزارش‌ها'],
      ['Q-96', 'acf', 'سوابق فعالیت\nتغییر امتیاز\nنتایج نهایی'],
      ['Q-100', 'bd', 'شرط تأیید'], ['Q-104', '', 'حساب مرکزی\nنقش‌های کمپین']
    ];
    const preferences = 'پیام تبلیغاتی دریافت نشود.\nخبر برنده شدن از طریق پیامک باشد.';
    const responses = [
      ['Q-105', 'amno'], ['Q-106', 'cdg'], ['Q-107', 'd'], ['Q-108', 'cd'], ['Q-109', 'e'],
      ['Q-110', 'cd'], ['Q-111', 'bc'], ['Q-112', ''], ['Q-113', '', preferences]
    ];
    const section = model.ready.at(-1);
    async function enter(id, keys, text) {
      for (const key of keys) await page.check('#' + id + ' input[value=' + key + ']');
      if (text) await page.fill('#text-' + id, text);
    }
    for (const row of earlier) {
      await page.goto(offline + '#' + row[0]);
      await enter(...row);
    }
    const prior = JSON.parse(await storage(page)).answers;
    await page.click('#Q-104 .question-nav a[href="#Q-105"]');
    assert.match(await page.textContent('#results'), /۰ از ۹$/);
    assert.equal(await page.locator('main input:checked').count(), 0);
    await page.check('#Q-107 input[value=a]');
    assert.ok(await page.isChecked('#Q-107 input[value=a]'));
    for (const response of responses) await enter(...response);
    assert.ok(!(await page.isChecked('#Q-107 input[value=a]')));
    await page.check('#Q-112 .flag input');
    assert.match(await page.textContent('#results'), /۸ از ۹$/);
    await checkProgress(page, 15);
    await page.check('#Q-112 input[value=g]');
    assert.match(await page.textContent('#results'), /۹ از ۹$/);
    await checkProgress(page, 16);
    await page.uncheck('#Q-112 input[value=g]');
    const saved = JSON.parse(await storage(page));
    assert.deepEqual(saved.sections, activeSections);
    assert.deepEqual(Object.keys(saved.answers), [...Object.keys(prior), ...notificationIds]);
    for (const [id, answer] of Object.entries(prior)) assert.deepEqual(saved.answers[id], answer);
    for (const [i, [id, keys, text = '']] of responses.entries()) {
      assert.deepEqual(saved.answers[id], {
        question: section.questions[i].text, picks: [...keys], check: id === 'Q-112', text,
        choices: [...keys].map(key => section.questions[i].options[key])
      });
    }
    async function checkSaved(view) {
      await checkProgress(view, 15);
      assert.match(await view.textContent('#results'), /۸ از ۹$/);
      assert.deepEqual(await ids(view, 'main .question .qid'), notificationIds);
      assert.deepEqual(JSON.parse(await storage(view)), saved);
      for (const [id, keys, text = ''] of responses) {
        const picked = await view.locator('#' + id + ' .option input:checked').evaluateAll(nodes => nodes.map(n => n.value));
        assert.deepEqual(picked, [...keys]);
        assert.equal(await view.inputValue('#text-' + id), text);
        assert.equal(await view.isChecked('#' + id + ' .flag input'), id === 'Q-112');
      }
    }
    for (const status of ['empty', 'flag']) {
      await page.selectOption('#status', status);
      assert.deepEqual(await ids(page, '#links .qid'), ['Q-112']);
    }
    await page.click('#reset');
    for (const team of ['مارکتینگ', 'گیم دیزاین', 'مدیریت محصول']) {
      await page.selectOption('#team', team);
      assert.ok(await page.isChecked('#Q-105 input[value=o]'));
    }
    await page.click('#reset');
    await checkSaved(page);
    const fresh = await reopenAndRestore(t, device, page, '3.16', saved, checkSaved);
    for (const [id, keys, text] of earlier) {
      await fresh.goto(offline + '#' + id);
      assert.equal(await fresh.inputValue('#text-' + id), text);
      assert.deepEqual(await fresh.locator('#' + id + ' .option input:checked').evaluateAll(nodes => nodes.map(n => n.value)), [...keys]);
    }
    await fresh.goto(offline + '#3.16');
    await checkSaved(fresh);
    await fresh.selectOption('#team', 'مسئول حفاظت از اطلاعات کاربران');
    await printSection(fresh, device, 'notifications-privacy', async (view, root) => {
      assert.deepEqual(await ids(view, root + ' .question .qid'), ['Q-113']);
      assert.deepEqual(await ids(view, root + ' .option .print-check'), ['☐', '☐', '☐', '☐']);
      assert.equal(await view.locator(root + ' .written').count(), 1);
      assert.ok((await view.innerText(root + ' .written')).endsWith(preferences));
      assert.equal(await view.locator(root + ' .note').count(), 3);
      assert.equal(await view.locator(root + ' table').count(), 3);
    });
    await fresh.emulateMedia({ media: 'screen' });
    await fresh.click('#reset');
    await checkSaved(fresh);
    for (const id of ['Q-106', 'Q-109']) await fresh.click('#' + id + ' summary');
    await printSection(fresh, device, 'notifications-answers', async (view, root) => {
      await checkNotificationContent(view, root);
      assert.deepEqual(await ids(view, root + ' .question:has(.review) .qid'), ['Q-112']);
      assert.deepEqual(await ids(view, root + ' .question:has(.written) .qid'), ['Q-113']);
      assert.ok((await view.innerText(root + ' .written')).endsWith(preferences));
      assert.deepEqual(await ids(view, root + ' .option .print-check'), section.questions.flatMap((q, i) =>
        Object.keys(q.options).map(key => responses[i][1].includes(key) ? '☑' : '☐')));
    });
    await fresh.emulateMedia({ media: 'screen' });
    await fresh.click('#files');
    await fresh.click('#print');
    assert.equal(await fresh.locator('#paper .document').count(), model.pages.length);
    assert.deepEqual(await ids(fresh, '#paper .decision .qid'), ['Q-01', 'Q-02']);
    assert.deepEqual(await ids(fresh, '#paper .brief h1'), model.ready.map(s =>
      s.id.replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]) + '  ' + s.title));
    assert.deepEqual(await ids(fresh, '#paper .question .qid'), activeQuestionIds);
    assert.deepEqual(await ids(fresh, '#paper .note h4'), model.ready.flatMap(s => s.notes.map(n => n.title)));
    assert.equal(await fresh.locator('#paper details, #paper .pending, #paper .pending-ref').count(), 0);
    assert.deepEqual(await fresh.locator('#paper .supplement p').allTextContents().then(texts => texts.slice(-2)),
      [section.questions[1].supplement.text, section.questions[4].supplement.text]);
    assert.ok((await fresh.locator('#paper .written').last().textContent()).endsWith(preferences));
    assert.deepEqual(JSON.parse(await storage(fresh)), saved);
  });

  test(device + ' | administration answers survive filters, navigation, reopen, JSON and technical management print', async t => {
    const page = await session(t, device);
    const earlier = [
      ['3.2', 'Q-10', 'c', 'شیوهٔ ورود به حساب'],
      ['3.11', 'Q-68', 'dij', 'مشاهدهٔ سوابق تغییر امتیاز\nپیگیری اصلاح'],
      ['3.12', 'Q-77', '', 'ضوابط دسترسی به گزارش‌ها'],
      ['3.14', 'Q-96', 'acf', 'سوابق فعالیت\nتغییر امتیاز\nنتایج نهایی']
    ];
    const teams = 'پشتیبانی، مشاهده و ثبت درخواست\nمدیر کمپین، تأیید درخواست';
    const accounts = 'سیستم مرکزی، ورود و بازیابی حساب\nتیم کمپین، تعیین نقش‌ها';
    const responses = [
      ['Q-97', 'b'], ['Q-98', 'bc', teams], ['Q-99', 'e'], ['Q-100', 'bd'], ['Q-101', 'bc'],
      ['Q-102', ''], ['Q-103', 'chi'], ['Q-104', '', accounts]
    ];
    const questions = model.ready.find(s => s.id === '3.15').questions;
    const checked = (view, id) => view.locator('#' + id + ' .option input:checked').evaluateAll(nodes => nodes.map(n => n.value));
    async function enter(id, keys, text) {
      for (const key of keys) await page.check('#' + id + ' input[value=' + key + ']');
      if (text) await page.fill('#text-' + id, text);
    }
    for (const [section, id, keys, text] of earlier) {
      await page.goto(offline + '#' + section);
      await enter(id, keys, text);
    }
    const prior = JSON.parse(await storage(page)).answers;
    await page.click('.footer a[href="#3.15"]');
    assert.match(await page.textContent('#results'), /۰ از ۸$/);
    await page.check('#Q-97 input[value=a]');
    assert.deepEqual(await checked(page, 'Q-97'), ['a']);
    assert.equal(await page.locator('#Q-104 input:checked').count(), 0);
    assert.equal(await page.inputValue('#text-Q-104'), '');
    for (const response of responses) await enter(...response);
    assert.deepEqual(await checked(page, 'Q-97'), ['b']);
    await page.check('#Q-102 .flag input');
    assert.match(await page.textContent('#results'), /۷ از ۸$/);
    await page.check('#Q-102 input[value=b]');
    assert.match(await page.textContent('#results'), /۸ از ۸$/);
    await checkProgress(page, 12);
    await page.uncheck('#Q-102 input[value=b]');
    const saved = JSON.parse(await storage(page));
    assert.deepEqual(saved.sections, activeSections);
    assert.deepEqual(Object.keys(saved.answers), [...earlier.map(row => row[1]), ...accessIds]);
    for (const [id, answer] of Object.entries(prior)) assert.deepEqual(saved.answers[id], answer);
    for (const [i, [id, keys, text = '']] of responses.entries()) {
      const answer = saved.answers[id];
      assert.deepEqual(answer.picks, [...keys]);
      assert.deepEqual(answer.choices, [...keys].map(key => questions[i].options[key]));
      assert.equal(answer.check, id === 'Q-102');
      assert.equal(answer.text, text);
    }
    async function checkSaved(view) {
      await checkProgress(view, 11);
      assert.match(await view.textContent('#results'), /۷ از ۸$/);
      assert.deepEqual(await ids(view, 'main .question .qid'), accessIds);
      assert.deepEqual(JSON.parse(await storage(view)), saved);
      for (const [id, keys, text = ''] of responses) {
        assert.deepEqual(await checked(view, id), [...keys]);
        assert.equal(await view.inputValue('#text-' + id), text);
        assert.equal(await view.isChecked('#' + id + ' .flag input'), id === 'Q-102');
      }
    }
    async function visitEarlierSections(view) {
      for (const [section, id, keys, text] of earlier) {
        await view.goto(offline + '#' + section);
        await view.waitForSelector('#' + id);
        assert.deepEqual(await checked(view, id), [...keys]);
        assert.equal(await view.inputValue('#text-' + id), text);
      }
      await view.click('.footer a[href="#3.15"]');
      await checkSaved(view);
    }
    await checkSaved(page);
    for (const status of ['empty', 'flag']) {
      await page.selectOption('#status', status);
      assert.deepEqual(await ids(page, '#links .qid'), ['Q-102']);
    }
    await page.click('#reset');
    await visitEarlierSections(page);
    const fresh = await reopenAndRestore(t, device, page, '3.15', saved, checkSaved);
    await visitEarlierSections(fresh);
    await fresh.selectOption('#team', 'مدیریت فنی');
    await fresh.click('#Q-99 summary');
    assert.ok(await fresh.isHidden('#Q-99 .supplement p'));
    await printSection(fresh, device, 'access-technical', async (view, root) => {
      const expected = ['Q-97', 'Q-99', 'Q-100', 'Q-102', 'Q-103', 'Q-104'];
      assert.deepEqual(await ids(view, root + ' .question .qid'), expected);
      assert.deepEqual(await ids(view, root + ' .option .print-check'), questions.flatMap((q, i) =>
        expected.includes(q.id) ? Object.keys(q.options).map(key => responses[i][1].includes(key) ? '☑' : '☐') : []));
      assert.equal(await view.innerText(root + ' .supplement p'), questions[2].supplement.text);
      assert.deepEqual(await ids(view, root + ' .question:has(.written) .qid'), ['Q-104']);
      assert.ok((await view.innerText(root + ' .written')).endsWith(accounts));
      assert.equal(await view.locator(root + ' .note').count(), 3);
      assert.equal(await view.locator(root + ' table').count(), 6);
    });
    await fresh.emulateMedia({ media: 'screen' });
    await fresh.click('#reset');
    await checkSaved(fresh);
    await printSection(fresh, device, 'access-answers', async (view, root) => {
      await checkAccessContent(view, root);
      assert.deepEqual(await ids(view, root + ' .question:has(.review) .qid'), ['Q-102']);
      assert.deepEqual(await ids(view, root + ' .question:has(.written) .qid'), ['Q-98', 'Q-104']);
      const written = await view.locator(root + ' .written').allInnerTexts();
      assert.ok(written[0].endsWith(teams));
      assert.ok(written[1].endsWith(accounts));
      assert.deepEqual(await ids(view, root + ' .option .print-check'), questions.flatMap((q, i) =>
        Object.keys(q.options).map(key => responses[i][1].includes(key) ? '☑' : '☐')));
    });
  });

  test(device + ' | player history answers survive filters, navigation, reopen, JSON and technical management print', async t => {
    const page = await session(t, device);
    const earlier = [
      ['3.1', 'Q-03', 'b', 'زمان‌بندی پیشنهادی برای دورهٔ اول'],
      ['3.6', 'Q-34', 'b', 'درخواست دریافت بعد از تأیید نتیجه'],
      ['3.11', 'Q-68', 'dij', 'مشاهدهٔ سوابق تغییر امتیاز\nپیگیری اصلاح'],
      ['3.13', 'Q-89', 'ehi', 'نمایش دلیل رد امتیاز']
    ];
    const schedule = 'فعالیت‌های جزئی، ۳۰ روز از زمان فعالیت\nتغییر امتیاز، ۶ ماه پس از پایان کمپین و تا بسته‌شدن پرونده‌های باز\nنتایج نهایی، یک سال از اعلام برندگان';
    const explanation = 'تیم بررسی تخلف دلیل ابطال و بهترین رکورد معتبر قبلی را ببیند.';
    const responses = [
      ['Q-90', 'd'], ['Q-91', 'b'], ['Q-92', 'c'], ['Q-93', '', explanation],
      ['Q-94', ''], ['Q-95', 'e'], ['Q-96', 'acf', schedule]
    ];
    const questions = model.ready.find(s => s.id === '3.14').questions;
    const checked = (view, id) => view.locator('#' + id + ' .option input:checked').evaluateAll(nodes => nodes.map(n => n.value));
    async function enter(id, keys, text) {
      for (const key of keys) await page.check('#' + id + ' input[value=' + key + ']');
      if (text) await page.fill('#text-' + id, text);
    }
    for (const [section, id, keys, text] of earlier) {
      await page.goto(offline + '#' + section);
      await enter(id, keys, text);
    }
    const prior = JSON.parse(await storage(page)).answers;
    await page.click('.footer a[href="#3.14"]');
    assert.match(await page.textContent('#results'), /۰ از ۸$/);
    await page.check('#Q-90 input[value=a]');
    assert.deepEqual(await checked(page, 'Q-90'), ['a']);
    for (const response of responses) await enter(...response);
    assert.deepEqual(await checked(page, 'Q-90'), ['d']);
    await page.check('#Q-94 .flag input');
    assert.match(await page.textContent('#results'), /۶ از ۸$/);
    await page.check('#Q-94 input[value=b]');
    assert.match(await page.textContent('#results'), /۷ از ۸$/);
    await checkProgress(page, 11);
    await page.click('#Q-94 .cardfoot button');
    const saved = JSON.parse(await storage(page));
    assert.deepEqual(saved.sections, activeSections);
    assert.deepEqual(Object.keys(saved.answers), [...earlier.map(row => row[1]), ...historyIds]);
    for (const [id, answer] of Object.entries(prior)) assert.deepEqual(saved.answers[id], answer);
    for (const [i, [id, keys, text = '']] of responses.entries()) {
      const answer = saved.answers[id];
      assert.deepEqual(answer.picks, [...keys]);
      assert.deepEqual(answer.choices, [...keys].map(key => questions[i].options[key]));
      assert.equal(answer.check, id === 'Q-94');
      assert.equal(answer.text, text);
    }
    async function checkSaved(view) {
      await checkProgress(view, 10);
      assert.match(await view.textContent('#results'), /۶ از ۸$/);
      assert.deepEqual(await ids(view, 'main .question .qid'), [...historyIds, 'Q-119']);
      assert.deepEqual(JSON.parse(await storage(view)), saved);
      for (const [id, keys, text = ''] of responses) {
        assert.deepEqual(await checked(view, id), [...keys]);
        assert.equal(await view.inputValue('#text-' + id), text);
        assert.equal(await view.isChecked('#' + id + ' .flag input'), id === 'Q-94');
      }
    }
    async function visitEarlierSections(view) {
      for (const [section, id, keys, text] of earlier) {
        await view.goto(offline + '#' + section);
        await view.waitForSelector('#' + id);
        assert.deepEqual(await checked(view, id), [...keys]);
        assert.equal(await view.inputValue('#text-' + id), text);
      }
      await view.click('.footer a[href="#3.14"]');
      await checkSaved(view);
    }
    await checkSaved(page);
    for (const status of ['empty', 'flag']) {
      await page.selectOption('#status', status);
      assert.deepEqual(await ids(page, '#links .qid'), status === 'empty' ? ['Q-94', 'Q-119'] : ['Q-94']);
    }
    await page.click('#reset');
    await visitEarlierSections(page);
    const fresh = await reopenAndRestore(t, device, page, '3.14', saved, checkSaved);
    await visitEarlierSections(fresh);
    await fresh.selectOption('#team', 'مدیریت فنی');
    await fresh.click('#Q-96 summary');
    assert.ok(await fresh.isHidden('#Q-96 .supplement p'));
    await printSection(fresh, device, 'history-technical', async (view, root) => {
      assert.deepEqual(await ids(view, root + ' .question .qid'), ['Q-96']);
      assert.deepEqual(await ids(view, root + ' .print-check'), ['☑', '☐', '☑', '☐', '☐', '☑']);
      assert.deepEqual(await ids(view, root + ' .option span'), Object.values(questions[6].options));
      assert.equal(await view.innerText(root + ' .supplement p'), questions[6].supplement.text);
      assert.equal(await view.locator(root + ' .written').count(), 1);
      assert.ok((await view.innerText(root + ' .written')).endsWith(schedule));
      assert.equal(await view.locator(root + ' .note').count(), 4);
      assert.equal(await view.locator(root + ' table').count(), 5);
    });
    await fresh.emulateMedia({ media: 'screen' });
    await fresh.click('#reset');
    await checkSaved(fresh);
    await printSection(fresh, device, 'history-answers', async (view, root) => {
      await checkHistoryContent(view, root);
      assert.deepEqual(await ids(view, root + ' .question:has(.review) .qid'), ['Q-94']);
      assert.deepEqual(await ids(view, root + ' .question:has(.written) .qid'), ['Q-93', 'Q-96']);
      const written = await view.locator(root + ' .written').allInnerTexts();
      assert.ok(written[0].endsWith(explanation));
      assert.ok(written[1].endsWith(schedule));
      assert.deepEqual(await ids(view, root + ' .print-check'), questions.flatMap((q, i) =>
        Object.keys(q.options).map(key => (q.id === 'Q-119' ? '' : responses[i][1]).includes(key) ? '☑' : '☐')));
    });
  });

  test(device + ' | mission answers persist across filters, navigation, reopen, JSON and Backend print', async t => {
    const page = await session(t, device);
    const old = [
      ['3.1', 'Q-03', 'b', 'زمان‌بندی دورهٔ اول'],
      ['3.5', 'Q-24', 'ac', 'بازی A، نتیجهٔ مسابقه\nبازی B، نام مرحله'],
      ['3.6', 'Q-34', 'b', 'درخواست دریافت پس از تأیید نتیجه'],
      ['3.12', 'Q-81', 'ac', 'تیم دیتا روزانه\nمارکتینگ ساعتی']
    ];
    const texts = {
      'Q-82': 'بازی A، تکمیل مرحله، قابل گزارش، بدون تأیید سرور، قابل استفاده در آینده\nبازی B، پیروزی در مسابقه، قابل گزارش و تأیید، قابل استفاده در آینده',
      'Q-84': 'اولویت دورهٔ بعد مأموریت‌های زمان‌دار است.',
      'Q-87': 'پیشرفت ناقص هر روز بازنشانی شود و مازاد به نوبت بعد برود.'
    };
    const picks = ['c', 'b', 'bkl', 'bd', '', '', 'c', 'ehi'];
    const questions = model.ready.find(s => s.id === '3.13').questions;
    const checked = (view, id) => view.locator('#' + id + ' .option input:checked').evaluateAll(nodes => nodes.map(n => n.value));
    for (const [section, id, keys, text] of old) {
      await page.goto(offline + '#' + section);
      for (const key of keys) await page.check('#' + id + ' input[value=' + key + ']');
      await page.fill('#text-' + id, text);
    }
    const prior = JSON.parse(await storage(page)).answers;
    await page.click('.footer a[href="#3.13"]');
    assert.match(await page.textContent('#results'), /۰ از ۸$/);
    await page.check('#Q-82 input[value=a]');
    assert.deepEqual(await checked(page, 'Q-82'), ['a']);
    for (const [i, id] of missionIds.entries()) {
      if (id === 'Q-83') {
        assert.deepEqual(await checked(page, 'Q-83'), []);
        assert.equal(await page.locator('#Q-83 .option:visible').count(), 3);
      }
      for (const key of picks[i]) await page.check('#' + id + ' input[value=' + key + ']');
      if (texts[id]) await page.fill('#text-' + id, texts[id]);
    }
    assert.deepEqual(await checked(page, 'Q-82'), ['c']);
    assert.deepEqual(await checked(page, 'Q-83'), ['b']);
    await page.check('#Q-86 .flag input');
    assert.match(await page.textContent('#results'), /۷ از ۸$/);
    await page.check('#Q-86 input[value=a]');
    assert.match(await page.textContent('#results'), /۸ از ۸$/);
    await checkProgress(page, 12);
    await page.click('#Q-86 .cardfoot button');
    const saved = JSON.parse(await storage(page));
    assert.deepEqual(saved.sections, activeSections);
    assert.deepEqual(Object.keys(saved.answers), [...old.map(row => row[1]), ...missionIds]);
    for (const [id, answer] of Object.entries(prior)) assert.deepEqual(saved.answers[id], answer);
    assert.deepEqual(saved.answers['Q-84'].choices, ['تجمعی (Cumulative)', 'مشترک بین بازی‌ها', 'مبتنی بر تنوع بازی']);
    async function checkSaved(view) {
      await checkProgress(view, 11);
      assert.match(await view.textContent('#results'), /۷ از ۸$/);
      assert.deepEqual(await ids(view, 'main .question .qid'), missionIds);
      assert.deepEqual(JSON.parse(await storage(view)), saved);
      for (const [i, id] of missionIds.entries()) {
        const answer = saved.answers[id];
        assert.deepEqual(await checked(view, id), [...picks[i]]);
        assert.deepEqual(answer.picks, [...picks[i]]);
        assert.deepEqual(answer.choices, [...picks[i]].map(key => questions[i].options[key]));
        assert.equal(answer.check, id === 'Q-86');
        assert.equal(answer.text, texts[id] ?? '');
        assert.equal(await view.inputValue('#text-' + id), answer.text);
      }
      assert.ok(await view.isChecked('#Q-86 .flag input'));
    }
    async function visitEarlierSections(view) {
      for (const [section, id, keys, text] of old) {
        await view.goto(offline + '#' + section);
        await view.waitForSelector('#' + id);
        assert.deepEqual(await checked(view, id), [...keys]);
        assert.equal(await view.inputValue('#text-' + id), text);
      }
      await view.click('.footer a[href="#3.13"]');
      await checkSaved(view);
    }
    await checkSaved(page);
    for (const status of ['empty', 'flag']) {
      await page.selectOption('#status', status);
      assert.deepEqual(await ids(page, '#links .qid'), ['Q-86']);
    }
    await page.click('#reset');
    await visitEarlierSections(page);
    const fresh = await reopenAndRestore(t, device, page, '3.13', saved, checkSaved);
    await visitEarlierSections(fresh);
    await fresh.selectOption('#team', 'تیم Backend');
    await fresh.click('#Q-83 summary');
    assert.ok(await fresh.isHidden('#Q-83 .supplement table'));
    await printSection(fresh, device, 'missions-backend', async (view, root) => {
      assert.deepEqual(await ids(view, root + ' .question .qid'), ['Q-83']);
      assert.deepEqual(await ids(view, root + ' .print-check'), ['☐', '☑', '☐']);
      assert.deepEqual(await view.locator(root + ' .option span').allInnerTexts(), Object.values(questions[1].options));
      assert.deepEqual(await ids(view, root + ' .supplement td'), questions[1].supplement.rows.flat());
      assert.equal(await view.locator(root + ' .supplement table:visible').count(), 1);
      assert.equal(await view.locator(root + ' .note').count(), 4);
      assert.equal(await view.locator(root + ' table').count(), 5);
    });
    await fresh.emulateMedia({ media: 'screen' });
    await fresh.click('#reset');
    await checkSaved(fresh);
    await printSection(fresh, device, 'missions-answers', async (view, root) => {
      await checkMissionContent(view, root);
      assert.deepEqual(await ids(view, root + ' .question:has(.review) .qid'), ['Q-86']);
      assert.deepEqual(await ids(view, root + ' .question:has(.written) .qid'), Object.keys(texts));
      const written = await view.locator(root + ' .written').allInnerTexts();
      for (const [i, text] of Object.values(texts).entries()) assert.ok(written[i].endsWith(text));
      assert.deepEqual(await ids(view, root + ' .print-check'), questions.flatMap((q, i) =>
        Object.keys(q.options).map(key => picks[i].includes(key) ? '☑' : '☐')));
    });
  });

  test(device + ' | analytics answers survive filters, navigation, reopen, JSON and Backend print', async t => {
    const page = await session(t, device);
    const channels = 'پیام داخل بازی را تیم بازی پیگیری می‌کند.\nپیام صفحهٔ کمپین بر عهدهٔ مارکتینگ است.';
    const deadline = 'ثبت درخواست تا ۳۰ روز پس از پایان کمپین';
    const texts = {
      'Q-77': 'تیم دیتا گزارش را آماده می‌کند و مارکتینگ مسئول ارسال پیام است.',
      'Q-81': 'تیم دیتا خروجی روزانه می‌گیرد.\nمارکتینگ تغییرات را ساعتی بررسی می‌کند.'
    };
    const picks = ['ekl', 'cd', 'd', 'acfh', '', 'agk', '', 'beg', 'ac'];
    const questions = model.ready.find(s => s.id === '3.12').questions;
    const checked = (view, id) => view.locator('#' + id + ' .option input:checked').evaluateAll(nodes => nodes.map(n => n.value));
    await page.goto(offline + '#3.1');
    await page.check('#Q-03 input[value=b]');
    await page.goto(offline + '#3.10');
    await page.check('#Q-64 input[value=a]');
    await page.check('#Q-64 input[value=b]');
    await page.fill('#text-Q-64', channels);
    await page.click('.footer a[href="#3.11"]');
    await page.check('#Q-72 input[value=d]');
    await page.fill('#text-Q-72', deadline);
    const previous = JSON.parse(await storage(page)).answers;
    await page.click('.footer a[href="#3.12"]');
    assert.match(await page.textContent('#results'), /۰ از ۹$/);
    await page.fill('#text-Q-80', 'نیازی به این گزارش نداریم.');
    assert.match(await page.textContent('#results'), /۱ از ۹$/);
    assert.deepEqual(JSON.parse(await storage(page)).answers['Q-80'].picks, []);
    await page.fill('#text-Q-80', '');
    assert.match(await page.textContent('#results'), /۰ از ۹$/);
    for (const [i, id] of analyticsIds.entries()) {
      if (id === 'Q-75') {
        await page.check('#Q-75 input[value=a]');
        assert.deepEqual(await checked(page, id), ['a']);
      }
      for (const key of picks[i]) await page.check('#' + id + ' input[value=' + key + ']');
      if (texts[id]) await page.fill('#text-' + id, texts[id]);
    }
    await page.check('#Q-79 .flag input');
    assert.match(await page.textContent('#results'), /۸ از ۹$/);
    await page.check('#Q-79 input[value=c]');
    assert.deepEqual(await checked(page, 'Q-79'), ['c']);
    assert.match(await page.textContent('#results'), /۹ از ۹$/);
    await checkProgress(page, 12);
    await page.click('#Q-79 .cardfoot button');
    const saved = JSON.parse(await storage(page));
    assert.deepEqual(saved.sections, activeSections);
    assert.deepEqual(Object.keys(saved.answers), ['Q-03', 'Q-64', 'Q-72', ...analyticsIds]);
    for (const [id, answer] of Object.entries(previous)) assert.deepEqual(saved.answers[id], answer);
    assert.deepEqual(saved.answers['Q-73'].choices, ['Cross-Game Participation', 'Revenue', 'Winners']);
    assert.deepEqual(saved.answers['Q-78'].choices, ['Campaign Discovery', 'Scoring', 'Payment']);
    async function checkSaved(view) {
      await checkProgress(view, 11);
      assert.match(await view.textContent('#results'), /۸ از ۹$/);
      assert.deepEqual(await ids(view, 'main .question .qid'), analyticsIds);
      assert.deepEqual(JSON.parse(await storage(view)), saved);
      for (const [i, id] of analyticsIds.entries()) {
        const answer = saved.answers[id];
        assert.deepEqual(await checked(view, id), [...picks[i]]);
        assert.deepEqual(answer.picks, [...picks[i]]);
        assert.deepEqual(answer.choices, [...picks[i]].map(key => questions[i].options[key]));
        assert.equal(answer.check, id === 'Q-79');
        assert.equal(answer.text, texts[id] ?? '');
        assert.equal(await view.inputValue('#text-' + id), answer.text);
      }
      assert.ok(await view.isChecked('#Q-79 .flag input'));
    }
    async function visitEarlierSections(view) {
      await view.goto(offline + '#3.1');
      await view.waitForSelector('#Q-03');
      assert.deepEqual(await checked(view, 'Q-03'), ['b']);
      await view.goto(offline + '#3.10');
      await view.waitForSelector('#Q-64');
      assert.deepEqual(await checked(view, 'Q-64'), ['a', 'b']);
      assert.equal(await view.inputValue('#text-Q-64'), channels);
      await view.click('.footer a[href="#3.11"]');
      assert.deepEqual(await checked(view, 'Q-72'), ['d']);
      assert.equal(await view.inputValue('#text-Q-72'), deadline);
      await view.click('.footer a[href="#3.12"]');
      await checkSaved(view);
    }
    await checkSaved(page);
    for (const status of ['empty', 'flag']) {
      await page.selectOption('#status', status);
      assert.deepEqual(await ids(page, '#links .qid'), ['Q-79']);
    }
    await page.click('#reset');
    await visitEarlierSections(page);
    const fresh = await reopenAndRestore(t, device, page, '3.12', saved, checkSaved);
    await visitEarlierSections(fresh);
    await fresh.selectOption('#team', 'تیم Backend');
    await printSection(fresh, device, 'analytics-backend', async (view, root) => {
      assert.deepEqual(await ids(view, root + ' .question .qid'), ['Q-79']);
      assert.deepEqual(await ids(view, root + ' .question:has(.review) .qid'), ['Q-79']);
      assert.equal(await view.locator(root + ' .written').count(), 0);
      assert.deepEqual(await ids(view, root + ' .print-check'), Array(4).fill('☐'));
      assert.equal(await view.locator(root + ' .note').count(), 2);
      assert.equal(await view.locator(root + ' table').count(), 3);
    });
    await fresh.emulateMedia({ media: 'screen' });
    await fresh.click('#reset');
    await checkSaved(fresh);
    await printSection(fresh, device, 'analytics-answers', async (view, root) => {
      await checkAnalyticsContent(view, root);
      assert.deepEqual(await ids(view, root + ' .question:has(.review) .qid'), ['Q-79']);
      assert.deepEqual(await ids(view, root + ' .question:has(.written) .qid'), Object.keys(texts));
      const written = await view.locator(root + ' .written').allInnerTexts();
      for (const [i, text] of Object.values(texts).entries()) assert.ok(written[i].endsWith(text));
      assert.deepEqual(await ids(view, root + ' .option .print-check'), questions.flatMap((q, i) =>
        Object.keys(q.options).map(key => picks[i].includes(key) ? '☑' : '☐')));
    });
  });

  test(device + ' | support answers, late option keys, JSON recovery and technical management print', async t => {
    const page = await session(t, device);
    const channels = 'پیام بازی با تیم بازی\nپیام کمپین با مارکتینگ';
    const authority = 'کارشناس درخواست اصلاح را ثبت می‌کند و مدیر فنی تصمیم نهایی را می‌گیرد.';
    const evidence = 'ابتدا مستندات بازیکن بررسی می‌شود.\nتیم بازی سوابق را تطبیق می‌دهد و مسئول رقابت تصمیم می‌گیرد.';
    const deadline = 'ثبت تا ۳۰ روز، رسیدگی تا بسته‌شدن پرونده و دسترسی به سوابق تا شش ماه.';
    const texts = { 'Q-69': authority, 'Q-70': evidence, 'Q-72': deadline };
    const picks = [['b'], ['b', 'h', 'j'], ['b', 'c'], ['d', 'i', 'j'], [], ['b', 'c'], [], ['d']];
    const questions = model.ready.find(s => s.id === '3.11').questions;
    const checked = (view, id) => view.locator('#' + id + ' .option input:checked').evaluateAll(nodes => nodes.map(n => n.value));
    await page.goto(offline + '#3.1');
    await page.check('#Q-03 input[value=b]');
    await page.goto(offline + '#3.10');
    await page.check('#Q-64 input[value=a]');
    await page.check('#Q-64 input[value=b]');
    await page.fill('#text-Q-64', channels);
    await page.click('.footer a[href="#3.11"]');
    assert.match(await page.textContent('#results'), /۰ از ۸$/);
    await page.check('#Q-65 input[value=a]');
    assert.deepEqual(await checked(page, 'Q-65'), ['a']);
    await page.check('#Q-65 input[value=b]');
    assert.deepEqual(await checked(page, 'Q-65'), ['b']);
    for (const i of [1, 2, 3]) {
      for (const key of picks[i]) await page.check('#' + supportIds[i] + ' input[value=' + key + ']');
    }
    await page.fill('#text-Q-69', authority);
    assert.match(await page.textContent('#results'), /۵ از ۸$/);
    await page.check('#Q-70 input[value=a]');
    assert.deepEqual(await checked(page, 'Q-70'), ['a']);
    await page.uncheck('#Q-70 input[value=a]');
    await page.check('#Q-70 input[value=b]');
    await page.check('#Q-70 input[value=c]');
    await page.fill('#text-Q-70', evidence);
    await page.check('#Q-71 .flag input');
    await page.check('#Q-72 input[value=d]');
    await page.fill('#text-Q-72', deadline);
    assert.match(await page.textContent('#results'), /۷ از ۸$/);
    await page.check('#Q-71 input[value=c]');
    assert.match(await page.textContent('#results'), /۸ از ۸$/);
    await checkProgress(page, 10);
    await page.click('#Q-71 .cardfoot button');
    const saved = JSON.parse(await storage(page));
    assert.deepEqual(saved.sections, activeSections);
    assert.deepEqual(Object.keys(saved.answers), ['Q-03', 'Q-64', ...supportIds]);
    assert.deepEqual(saved.answers['Q-03'], fixture.answers['Q-03']);
    assert.deepEqual(saved.answers['Q-66'].choices, ['Account Linking', 'Player Report', 'Prize']);
    assert.deepEqual(saved.answers['Q-68'].choices, ['امتیازات', 'جوایز', 'اقدامات مدیریتی']);
    async function checkSaved(view) {
      await checkProgress(view, 9);
      assert.match(await view.textContent('#results'), /۷ از ۸$/);
      assert.deepEqual(await ids(view, 'main .question .qid'), supportIds);
      assert.deepEqual(JSON.parse(await storage(view)), saved);
      for (const [i, id] of supportIds.entries()) {
        const answer = saved.answers[id];
        assert.deepEqual(await checked(view, id), picks[i]);
        assert.deepEqual(answer.picks, picks[i]);
        assert.deepEqual(answer.choices, picks[i].map(key => questions[i].options[key]));
        assert.equal(answer.check, id === 'Q-71');
        assert.equal(answer.text, texts[id] ?? '');
        assert.equal(await view.inputValue('#text-' + id), answer.text);
      }
      assert.ok(await view.isChecked('#Q-71 .flag input'));
    }
    async function visitEarlierSections(view) {
      await view.goto(offline + '#3.1');
      await view.waitForSelector('#Q-03');
      assert.deepEqual(await checked(view, 'Q-03'), ['b']);
      assert.match(await view.textContent('#results'), /۱ از ۶$/);
      await view.goto(offline + '#3.10');
      await view.waitForSelector('#Q-64');
      assert.deepEqual(await checked(view, 'Q-64'), ['a', 'b']);
      assert.equal(await view.inputValue('#text-Q-64'), channels);
      assert.match(await view.textContent('#results'), /۱ از ۹$/);
      await view.click('.footer a[href="#3.11"]');
      await checkSaved(view);
    }
    await checkSaved(page);
    for (const status of ['empty', 'flag']) {
      await page.selectOption('#status', status);
      assert.deepEqual(await ids(page, '#links .qid'), ['Q-71']);
    }
    await page.click('#reset');
    await visitEarlierSections(page);
    const fresh = await reopenAndRestore(t, device, page, '3.11', saved, checkSaved);
    await visitEarlierSections(fresh);
    await fresh.selectOption('#team', 'مدیریت فنی');
    await printSection(fresh, device, 'support-technical', async (view, root) => {
      assert.deepEqual(await ids(view, root + ' .question .qid'), ['Q-69']);
      assert.equal(await view.locator(root + ' .written').count(), 1);
      assert.ok((await view.innerText(root + ' .written')).endsWith(authority));
      assert.deepEqual(await ids(view, root + ' .print-check'), Array(4).fill('☐'));
    });
    await fresh.emulateMedia({ media: 'screen' });
    await fresh.click('#reset');
    await checkSaved(fresh);
    await printSection(fresh, device, 'support-answers', async (view, root) => {
      await checkSupportContent(view, root);
      assert.deepEqual(await ids(view, root + ' .question:has(.review) .qid'), ['Q-71']);
      assert.deepEqual(await ids(view, root + ' .question:has(.written) .qid'), Object.keys(texts));
      const written = await view.locator(root + ' .written').allInnerTexts();
      for (const [i, text] of Object.values(texts).entries()) assert.ok(written[i].endsWith(text));
      assert.deepEqual(await ids(view, root + ' .print-check'), questions.flatMap((q, i) =>
        Object.keys(q.options).map(key => picks[i].includes(key) ? '☑' : '☐')));
    });
  });

  test(device + ' | prize management tables, references, eight audiences and section 3.10 routing', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#requirements');
    assert.deepEqual(await page.locator('.section-row.available').evaluateAll(rows =>
      rows.map(row => row.hash.slice(1))), activeSections);
    assert.deepEqual(await page.locator('#section option').evaluateAll(options =>
      options.map(option => option.value)), ['', ...activeSections]);
    await page.evaluate(() => { window.print = () => window.dispatchEvent(new Event('beforeprint')); });
    for (const [section, expected] of [
      ['3.1', ['Q-03', 'Q-04', 'Q-05', 'Q-06', 'Q-07', 'Q-114']], ['3.10', prizeIds], ['3.11', supportIds],
      ['3.12', analyticsIds], ['3.13', missionIds], ['3.14', [...historyIds, 'Q-119']], ['3.15', accessIds], ['3.16', notificationIds]
    ]) {
      await page.selectOption('#section', section);
      assert.deepEqual(await ids(page, '#results-list .qid'), expected);
      await page.click('#files');
      await page.click('#print-view');
      assert.deepEqual(await ids(page, '#paper .question .qid'), expected);
      assert.deepEqual(await ids(page, '#paper .brief h1'), [
        section.replace(/\d/g, n => '۰۱۲۳۴۵۶۷۸۹'[n]) + '  ' + model.ready.find(s => s.id === section).title
      ]);
    }
    await page.click('.section-row[href="#3.10"]');
    assert.equal(new URL(page.url()).hash, '#3.10');
    assert.equal(await page.getAttribute('#pages [aria-current]', 'href'), '#3.10');
    await fits(page);
    await checkPrizeContent(page, 'main');
    await checkProgress(page, 0);
    assert.match(await page.textContent('#results'), /۰ از ۹$/);
    assert.deepEqual(await ids(page, '#links .qid + span'), model.ready.find(s => s.id === '3.10').questions.map(q => q.short));
    assert.equal(await page.locator('main input:checked').count(), 0);
    assert.equal(await page.locator('main input').count(), 63); // 41 main choices, 10 follow-up choices, 11 flags, search
    assert.equal(await page.locator('main .option input').count(), 41);
    assert.equal(await page.locator('main .flag input').count(), 9);
    assert.equal(await page.locator('main textarea').count(), 11);
    assert.ok(await page.locator('main textarea').evaluateAll(nodes =>
      nodes.every(n => !n.value && n.scrollHeight <= n.clientHeight)));
    assert.equal(await page.locator('#Q-59 input:not([type=radio],[type=checkbox]), #Q-59 select').count(), 0);
    for (const [i, id] of prizeIds.entries()) {
      const type = ['Q-56', 'Q-59', 'Q-63'].includes(id) ? 'radio' : 'checkbox';
      const inputs = page.locator('#' + id + ' .option input[type=' + type + ']');
      assert.deepEqual(await inputs.evaluateAll(nodes => nodes.map(n => n.value)),
        [...['abcd', 'abcdef', 'abcde', 'abcd', 'abcd', 'abcd', 'abcd', 'abcd', 'abcdef'][i]]);
    }
    const tablesFit = () => page.locator('main .table-frame').evaluateAll(frames =>
      frames.every(frame => frame.clientWidth > 0 && frame.scrollWidth <= frame.clientWidth + 1));
    assert.ok(await tablesFit());
    if (device === 'mobile') {
      await page.setViewportSize({ width: 320, height: 640 });
      await fits(page);
      assert.ok(await tablesFit());
      await page.setViewportSize(profiles.mobile.viewport);
    }
    await checkTeams(page, {
      'مارکتینگ': prizeIds,
      'مدیریت محصول': ['Q-56', 'Q-58', 'Q-60', 'Q-64'],
      'گیم دیزاین': prizeDesignIds,
      'مسئول بررسی شرایط دریافت جایزه': ['Q-58'],
      'تیم اجرایی تحویل جوایز': ['Q-59', 'Q-63'],
      'UI/UX': ['Q-61'],
      'تیم اجرایی': ['Q-60', 'Q-62', 'Q-63'],
      'پشتیبانی': ['Q-63'],
    });
    await page.click('.brief .jump[href="#notes-3.10"]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'notes-3.10');
    assert.equal(await page.locator('.notes .note:visible').count(), 3);
    for (const id of ['Q-58', 'Q-60']) {
      await page.click('.note .refs a[href="#Q-12"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'Q-12');
      await page.click('#Q-12 .supplement a[href="#' + id + '"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), id);
    }
    await page.click('#Q-60 .supplement p a[href="#Q-02"]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'Q-02');
    assert.equal(await page.locator('#Q-02 :is(input,textarea,select)').count(), 0);
    await page.goto(offline + '#problem');
    const row = 'main .topic-index tr:is([data-section="3.10"],[data-section="3.11"],[data-section="3.12"])';
    assert.deepEqual(await ids(page, row + ' a'), [...prizeIds, ...supportIds, ...analyticsIds]);
    assert.equal(await page.locator(row + ' .pending').count(), 0);
    assert.equal(await page.locator(row + ' a[href="#Q-82"]').count(), 0);
    assert.equal(await page.locator(row + ' a[href="#Q-90"]').count(), 0);
    assert.equal(await page.locator(row + ' a[href="#Q-97"]').count(), 0);
    assert.equal(await page.locator(row + ' a[href="#Q-105"]').count(), 0);
    await page.click(row + ' a[href="#Q-62"]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'Q-62');
    await page.click('#Q-62 summary');
    assert.ok(await page.isHidden('#Q-62 .supplement table'));
    await printSection(page, device, 'prizes', checkPrizeContent);
  });

  test(device + ' | 3.1 and 3.10 keep separate answers across navigation, filters, JSON and print', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#3.1');
    await page.check('#Q-03 input[value=b]');
    await page.goto(offline + '#3.10');
    await page.waitForSelector('#Q-56');
    assert.match(await page.textContent('#results'), /۰ از ۹$/);
    const team = 'تیم اجرایی مسئول هماهنگی است و فقط نتیجهٔ تأیید را به سرویس کمپین می‌دهد.';
    const channels = 'پیام داخل بازی را تیم بازی پیگیری می‌کند.\nپیام صفحهٔ کمپین بر عهدهٔ مارکتینگ است.';
    const picks = [['c'], ['a', 'b'], ['c', 'e'], [], ['b', 'c'], ['b', 'c'], ['a', 'c'], [], ['a', 'b']];
    const checked = (view, id) => view.locator('#' + id + ' .option input:checked').evaluateAll(nodes => nodes.map(n => n.value));
    await page.check('#Q-56 input[value=b]');
    assert.deepEqual(await checked(page, 'Q-56'), ['b']);
    await page.check('#Q-56 input[value=c]');
    assert.deepEqual(await checked(page, 'Q-56'), ['c']);
    for (const i of [1, 2, 4, 5]) {
      for (const pick of picks[i]) await page.check('#' + prizeIds[i] + ' input[value=' + pick + ']');
    }
    await page.fill('#text-Q-59', team);
    assert.match(await page.textContent('#results'), /۶ از ۹$/);
    await page.fill('#text-Q-62', 'مهلت ثابت نداریم.');
    assert.deepEqual(await checked(page, 'Q-62'), []);
    assert.match(await page.textContent('#results'), /۷ از ۹$/);
    await page.fill('#text-Q-62', '');
    await page.check('#Q-62 input[value=b]');
    await page.check('#Q-62 input[value=c]');
    assert.deepEqual(await checked(page, 'Q-62'), ['b', 'c']);
    await page.click('#Q-62 .cardfoot button');
    await page.check('#Q-62 input[value=a]');
    await page.check('#Q-62 input[value=c]');
    await page.check('#Q-63 .flag input');
    await page.check('#Q-64 input[value=a]');
    await page.check('#Q-64 input[value=b]');
    await page.fill('#text-Q-64', channels);
    assert.match(await page.textContent('#results'), /۸ از ۹$/);
    await page.check('#Q-63 input[value=c]');
    assert.match(await page.textContent('#results'), /۹ از ۹$/);
    await checkProgress(page, 10);
    await page.click('#Q-63 .cardfoot button');
    const saved = JSON.parse(await storage(page));
    assert.deepEqual(saved.sections, activeSections);
    assert.deepEqual(Object.keys(saved.answers), ['Q-03', ...prizeIds]);
    assert.deepEqual(saved.answers['Q-03'], fixture.answers['Q-03']);
    async function checkSaved(view) {
      await checkProgress(view, 9);
      assert.match(await view.textContent('#results'), /۸ از ۹$/);
      assert.deepEqual(await ids(view, 'main .question .qid'), prizeIds);
      for (const [i, id] of prizeIds.entries()) {
        const answer = saved.answers[id];
        assert.deepEqual(await checked(view, id), picks[i]);
        assert.deepEqual(answer.picks, picks[i]);
        assert.equal(answer.check, id === 'Q-63');
        assert.equal(answer.text, id === 'Q-59' ? team : id === 'Q-64' ? channels : '');
        assert.equal(await view.inputValue('#text-' + id), answer.text);
      }
      assert.ok(await view.isChecked('#Q-63 .flag input'));
      assert.deepEqual(JSON.parse(await storage(view)), saved);
    }
    await checkSaved(page);
    for (const status of ['empty', 'flag']) {
      await page.selectOption('#status', status);
      assert.deepEqual(await ids(page, '#links .qid'), ['Q-63']);
    }
    await page.click('#reset');
    await page.selectOption('#team', 'تیم اجرایی تحویل جوایز');
    assert.deepEqual(await ids(page, '#links .qid'), ['Q-59', 'Q-63']);
    await page.click('#reset');
    await page.goto(offline + '#3.1');
    await page.waitForSelector('#Q-03');
    assert.ok(await page.isChecked('#Q-03 input[value=b]'));
    assert.match(await page.textContent('#results'), /۱ از ۶$/);
    assert.equal(await page.locator('#Q-56').count(), 0);
    await page.goto(offline + '#3.10');
    await page.waitForSelector('#Q-56');
    await checkSaved(page);
    const fresh = await reopenAndRestore(t, device, page, '3.10', saved, checkSaved);
    await printSection(fresh, device, 'prizes-answers', async (view, root) => {
      await checkPrizeContent(view, root);
      assert.deepEqual(await ids(view, root + ' .question:has(.review) .qid'), ['Q-63']);
      assert.deepEqual(await ids(view, root + ' .question:has(.written) .qid'), ['Q-59', 'Q-64']);
      const written = await view.locator(root + ' .written').allInnerTexts();
      assert.ok(written[0].endsWith(team));
      assert.ok(written[1].endsWith(channels));
      const section = model.ready.find(s => s.id === '3.10');
      assert.deepEqual(await ids(view, root + ' .option .print-check'), section.questions.flatMap((q, i) =>
        Object.keys(q.options).map(key => picks[i].includes(key) ? '☑' : '☐')));
    });
  });

  test(device + ' | finalization examples, notes, audiences, references and print', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#3.9');
    await fits(page);
    await checkFinalizationContent(page, 'main');
    await checkProgress(page, 0);
    assert.match(await page.textContent('#results'), /۰ از ۹$/);
    const section = model.ready.find(s => s.id === '3.9');
    assert.deepEqual(await ids(page, '#links .qid + span'), section.questions.map(q => q.short));
    assert.equal(await page.locator('main input:checked').count(), 0);
    assert.equal(await page.locator('main .option input').count(), 33);
    assert.equal(await page.locator('main .flag input').count(), 9);
    assert.equal(await page.locator('main textarea').count(), 10);
    assert.ok(await page.locator('main textarea').evaluateAll(nodes =>
      nodes.every(n => !n.value && n.scrollHeight <= n.clientHeight)));
    const tablesFit = () => page.locator('main .table-frame').evaluateAll(frames =>
      frames.every(frame => frame.clientWidth > 0 && frame.scrollWidth <= frame.clientWidth + 1));
    assert.ok(await tablesFit());
    if (device === 'mobile') {
      await page.setViewportSize({ width: 320, height: 640 });
      await fits(page);
      assert.ok(await tablesFit());
      assert.ok(await page.locator('.note:first-of-type tbody td:first-child').evaluateAll(cells =>
        cells.length === 7 && cells.every(cell => {
          const range = document.createRange();
          range.selectNodeContents(cell);
          // A single RTL line can contain separate number and month fragments.
          return new Set([...range.getClientRects()].map(rect => rect.top)).size === 1;
        })));
      await page.setViewportSize(profiles.mobile.viewport);
    }
    for (const [i, id] of [...finalizationIds, 'Q-118'].entries()) {
      const type = ['Q-48', 'Q-51'].includes(id) ? 'checkbox' : 'radio';
      const inputs = page.locator('#' + id + ' .option input[type=' + type + ']');
      assert.deepEqual(await inputs.evaluateAll(nodes => nodes.map(n => n.value)),
        [...['abcd', 'abc', 'abcd', 'abcd', 'ab', 'abc', 'abcd', 'abcd', 'abcde'][i]]);
    }
    await checkTeams(page, {
      'گیم دیزاین': finalizationDesignIds,
      'مدیریت محصول': ['Q-48', 'Q-50', 'Q-53', 'Q-55', 'Q-118'],
      'مارکتینگ': ['Q-49', 'Q-50', 'Q-51', 'Q-52', 'Q-53', 'Q-54', 'Q-55', 'Q-118'],
      'پشتیبانی': ['Q-50', 'Q-53', 'Q-54', 'Q-55', 'Q-118'],
      'UI/UX': ['Q-51'],
      'تیم Backend': ['Q-48'],
      'تیم اجرایی تحویل جوایز': ['Q-118']
    });
    await page.click('.brief .jump[href="#notes-3.9"]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'notes-3.9');
    assert.equal(await page.locator('.notes .note:visible').count(), 3);
    for (const [source, id] of [
      ['#Q-48 .importance', 'Q-25'], ['#Q-50 .supplement p', 'Q-41'], ['#Q-54 .supplement p', 'Q-45'],
      ['.note:first-of-type .refs', 'Q-04'], ['.note:last-of-type .refs', 'Q-39']
    ]) {
      await page.click(source + ' a[href="#' + id + '"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), id);
      await page.goBack();
      await page.waitForSelector('#Q-48');
    }
    for (const [id, prior] of [['Q-49', 'Q-34'], ['Q-52', 'Q-39'], ['Q-55', 'Q-21']]) {
      await page.click('#' + id + ' summary a[href="#' + prior + '"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), prior);
      await page.click('#' + prior + ' .supplement a[href="#' + id + '"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), id);
    }
    await page.locator('#Q-52 summary').press('Enter');
    assert.ok(await page.isHidden('#Q-52 .supplement p'));
    await printSection(page, device, 'finalization', checkFinalizationContent);
  });

  test(device + ' | separate deadlines, free text, finalization choices, flag and JSON round trip', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#3.9');
    const deadlines = 'مهلت تکمیل مرحله تا ۰۰:۰۵\nمهلت ارسال نتیجه تا ۰۰:۱۵';
    const automatic = 'امتیاز به‌صورت خودکار ثبت می‌شود.';
    const picks = [['b', 'c'], [], ['d'], ['a', 'd'], ['b'], ['b'], ['c'], []];
    const checked = (view, id) => view.locator('#' + id + ' .option input:checked').evaluateAll(nodes => nodes.map(n => n.value));
    await page.check('#Q-48 input[value=b]');
    await page.check('#Q-48 input[value=c]');
    await page.fill('#text-Q-48', deadlines);
    await page.fill('#text-Q-49', automatic);
    assert.match(await page.textContent('#results'), /۲ از ۹$/);
    await page.check('#Q-50 input[value=d]');
    await page.check('#Q-51 input[value=a]');
    await page.check('#Q-51 input[value=d]');
    await page.check('#Q-52 input[value=a]');
    assert.deepEqual(await checked(page, 'Q-52'), ['a']);
    await page.check('#Q-52 input[value=b]');
    assert.deepEqual(await checked(page, 'Q-52'), ['b']);
    await page.check('#Q-53 input[value=b]');
    await page.check('#Q-54 input[value=c]');
    await page.check('#Q-55 .flag input');
    assert.match(await page.textContent('#results'), /۷ از ۹$/);
    await page.check('#Q-55 input[value=d]');
    assert.match(await page.textContent('#results'), /۸ از ۹$/);
    await checkProgress(page, 8);
    await page.click('#Q-55 .cardfoot button');
    const saved = JSON.parse(await storage(page));
    assert.deepEqual(Object.keys(saved.answers), finalizationIds);
    async function checkSaved(view) {
      await checkProgress(view, 7);
      assert.match(await view.textContent('#results'), /۷ از ۹$/);
      for (const [i, id] of finalizationIds.entries()) {
        assert.deepEqual(await checked(view, id), picks[i]);
        const answer = saved.answers[id];
        assert.deepEqual(answer.picks, picks[i]);
        assert.equal(answer.check, id === 'Q-55');
        assert.equal(answer.text, id === 'Q-48' ? deadlines : id === 'Q-49' ? automatic : '');
        assert.equal(await view.inputValue('#text-' + id), answer.text);
      }
      assert.ok(await view.isChecked('#Q-55 .flag input'));
      assert.deepEqual(JSON.parse(await storage(view)), saved);
    }
    await checkSaved(page);
    for (const status of ['empty', 'flag']) {
      await page.selectOption('#status', status);
      assert.deepEqual(await ids(page, '#links .qid'), status === 'empty' ? ['Q-55', 'Q-118'] : ['Q-55']);
    }
    await page.click('#reset');
    await page.click('.note:nth-of-type(2) .refs a[href="#Q-21"]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'Q-21');
    assert.deepEqual(JSON.parse(await storage(page)), saved);
    await page.click('#Q-21 .supplement a[href="#Q-55"]');
    await checkSaved(page);
    const fresh = await reopenAndRestore(t, device, page, '3.9', saved, checkSaved);
    await printSection(fresh, device, 'finalization-answers', async (view, root) => {
      await checkFinalizationContent(view, root);
      assert.deepEqual(await ids(view, root + ' .question:has(.review) .qid'), ['Q-55']);
      assert.deepEqual(await ids(view, root + ' .question:has(.written) .qid'), ['Q-48', 'Q-49']);
      const written = await view.locator(root + ' .written').allInnerTexts();
      assert.ok(written[0].endsWith(deadlines));
      assert.ok(written[1].endsWith(automatic));
      const section = model.ready.find(s => s.id === '3.9');
      assert.deepEqual(await ids(view, root + ' .option .print-check'), section.questions.flatMap((q, i) =>
        Object.keys(q.options).map(key => (q.id === 'Q-118' ? '' : picks[i]).includes(key) ? '☑' : '☐')));
    });
  });

  test(device + ' | ranking examples, column order, cross-section links, audiences and print', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#3.8');
    await fits(page);
    await checkRankingContent(page, 'main');
    await checkProgress(page, 0);
    assert.match(await page.textContent('#results'), /۰ از ۶$/);
    const section = model.ready.find(s => s.id === '3.8');
    assert.deepEqual(await ids(page, '#links .qid + span'), section.questions.map(q => q.short));
    assert.equal(await page.locator('main input:checked').count(), 0);
    assert.equal(await page.locator('main .option input').count(), 29);
    assert.equal(await page.locator('main .flag input').count(), 6);
    assert.equal(await page.locator('main textarea').count(), 6);
    assert.ok(await page.locator('main textarea').evaluateAll(nodes =>
      nodes.every(n => !n.value && n.scrollHeight <= n.clientHeight)));
    const tablesFit = () => page.locator('main .table-frame').evaluateAll(frames =>
      frames.every(frame => frame.clientWidth > 0 && frame.scrollWidth <= frame.clientWidth + 1));
    assert.ok(await tablesFit());
    if (device === 'mobile') {
      await page.setViewportSize({ width: 320, height: 640 });
      await fits(page);
      assert.ok(await tablesFit());
      await page.setViewportSize(profiles.mobile.viewport);
    }
    for (const [i, id] of rankingIds.entries()) {
      const type = id === 'Q-46' ? 'checkbox' : 'radio';
      const inputs = page.locator('#' + id + ' .option input[type=' + type + ']');
      assert.deepEqual(await inputs.evaluateAll(nodes => nodes.map(n => n.value)),
        [...['abcd', 'abc', 'abcdef', 'abcde', 'abcdefg', 'abcd'][i]]);
    }
    await checkTeams(page, {
      'گیم دیزاین': rankingIds,
      'مارکتینگ': ['Q-42', 'Q-43', 'Q-44', 'Q-45'],
      'مدیریت محصول': ['Q-45', 'Q-47'],
      'UI/UX': ['Q-46'],
    });
    await page.click('.brief .jump[href="#notes-3.8"]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'notes-3.8');
    assert.equal(await page.locator('.notes .note:visible').count(), 2);
    for (const id of tieIds) {
      await page.click('.note:first-of-type .refs a[href="#' + id + '"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), id);
    }
    await page.click('#Q-43 .supplement a[href="#Q-45"]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'Q-45');
    for (const id of tieIds) {
      await page.click('.note:last-of-type .refs a[href="#Q-32"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'Q-32');
      await page.click('#Q-32 .supplement a[href="#' + id + '"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), id);
    }
    await page.click('#Q-43 summary');
    assert.ok(await page.isHidden('#Q-43 .supplement table'));
    await printSection(page, device, 'ranking', checkRankingContent);
  });

  test(device + ' | independent tie decisions, ordered criteria, ranking flags and JSON round trip', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#3.8');
    const entry = 'پس از اولین مأموریت تأییدشده';
    const criteria = '۱. تعداد مأموریت‌های تکمیل‌شده\n۲. زمان دستیابی به امتیاز';
    const picks = [[], ['a'], ['f'], ['b'], ['a', 'b', 'c'], []];
    const checked = (view, id) => view.locator('#' + id + ' .option input:checked').evaluateAll(nodes => nodes.map(n => n.value));
    await page.fill('#text-Q-42', entry);
    await page.check('#Q-43 input[value=c]');
    assert.deepEqual(await checked(page, 'Q-43'), ['c']);
    await page.check('#Q-43 input[value=a]');
    assert.deepEqual(await checked(page, 'Q-43'), ['a']);
    for (const id of ['Q-44', 'Q-45']) {
      assert.ok(await page.isVisible('#text-' + id));
      assert.deepEqual(await checked(page, id), []);
    }
    await page.fill('#text-Q-44', 'برای رتبهٔ مشترک معیار ثانویه لازم نیست.');
    assert.deepEqual(JSON.parse(await storage(page)).answers['Q-44'].picks, []);
    assert.match(await page.textContent('#results'), /۳ از ۶$/);
    await page.check('#Q-44 input[value=f]');
    await page.fill('#text-Q-44', criteria);
    await page.check('#Q-45 input[value=b]');
    for (const key of picks[4]) await page.check('#Q-46 input[value=' + key + ']');
    await page.check('#Q-47 .flag input');
    assert.match(await page.textContent('#results'), /۵ از ۶$/);
    await page.check('#Q-47 input[value=d]');
    assert.match(await page.textContent('#results'), /۶ از ۶$/);
    await checkProgress(page, 6);
    await page.click('#Q-47 .cardfoot button');
    const saved = JSON.parse(await storage(page));
    assert.deepEqual(Object.keys(saved.answers), rankingIds);
    async function checkSaved(view) {
      await checkProgress(view, 5);
      assert.match(await view.textContent('#results'), /۵ از ۶$/);
      for (const [i, id] of rankingIds.entries()) {
        assert.deepEqual(await checked(view, id), picks[i]);
        const answer = saved.answers[id];
        assert.deepEqual(answer.picks, picks[i]);
        assert.equal(answer.check, id === 'Q-47');
        assert.equal(answer.text, id === 'Q-42' ? entry : id === 'Q-44' ? criteria : '');
        assert.equal(await view.inputValue('#text-' + id), answer.text);
      }
      assert.ok(await view.isChecked('#Q-47 .flag input'));
      assert.deepEqual(JSON.parse(await storage(view)), saved);
    }
    await checkSaved(page);
    for (const status of ['empty', 'flag']) {
      await page.selectOption('#status', status);
      assert.deepEqual(await ids(page, '#links .qid'), ['Q-47']);
    }
    await page.click('#reset');
    await page.click('.note:last-of-type .refs a[href="#Q-28"]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'Q-28');
    assert.deepEqual(JSON.parse(await storage(page)), saved);
    await page.click('#Q-32 .supplement a[href="#Q-44"]');
    await checkSaved(page);
    const fresh = await reopenAndRestore(t, device, page, '3.8', saved, checkSaved);
    await printSection(fresh, device, 'ranking-answers', async (view, root) => {
      await checkRankingContent(view, root);
      assert.deepEqual(await ids(view, root + ' .question:has(.review) .qid'), ['Q-47']);
      assert.deepEqual(await ids(view, root + ' .question:has(.written) .qid'), ['Q-42', 'Q-44']);
      const written = await view.locator(root + ' .written').allInnerTexts();
      assert.ok(written[0].endsWith(entry));
      assert.ok(written[1].endsWith(criteria));
      const section = model.ready.find(s => s.id === '3.8');
      assert.deepEqual(await ids(view, root + ' .print-check'), section.questions.flatMap((q, i) =>
        Object.keys(q.options).map(key => picks[i].includes(key) ? '☑' : '☐')));
    });
  });

  test(device + ' | moderation links, six team filters, four tables and both notes on screen and in print', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#problem');
    const row = 'main .topic-index tr:is([data-section="3.7"],[data-section="3.9"])';
    const targets = [...moderationIds, ...finalizationIds, 'Q-118'];
    assert.deepEqual(await ids(page, row + ' a'), targets);
    assert.equal(await page.locator(row + ' .pending').count(), 0);
    assert.equal(await page.locator(row + ' a[href="#Q-56"]').count(), 0);
    for (const id of targets) {
      await page.click(row + ' a[href="#' + id + '"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), id);
      assert.ok(await page.isVisible('#text-' + id));
      await page.goBack();
      await page.waitForSelector(row);
    }
    await page.goto(offline + '#3.7');
    await fits(page);
    await checkModerationContent(page, 'main');
    await checkProgress(page, 0);
    assert.match(await page.textContent('#results'), /۰ از ۷$/);
    const section = model.ready.find(s => s.id === '3.7');
    assert.deepEqual(await ids(page, '#links .qid + span'), section.questions.map(q => q.short));
    assert.equal(await page.locator('main input:checked').count(), 0);
    assert.equal(await page.locator('main .option input').count(), 38);
    assert.equal(await page.locator('main .flag input').count(), 7);
    assert.equal(await page.locator('main textarea').count(), 8);
    assert.ok(await page.locator('main textarea').evaluateAll(nodes =>
      nodes.every(n => !n.value && n.scrollHeight <= n.clientHeight)));
    assert.ok(await page.locator('main .table-frame').evaluateAll(frames => frames.every(frame => {
      if (frame.scrollWidth <= frame.clientWidth + 1) return frame.clientWidth > 0;
      return frame.querySelectorAll('th').length === 3 && getComputedStyle(frame).overflowX === 'auto';
    })));
    for (const [i, id] of moderationIds.entries()) {
      const type = id === 'Q-41' ? 'radio' : 'checkbox';
      const inputs = page.locator('#' + id + ' .option input[type=' + type + ']');
      assert.deepEqual(await inputs.evaluateAll(nodes => nodes.map(n => n.value)),
        [...['abcdefg', 'abcde', 'abcdefg', 'abcde', 'abcdefg', 'abc', 'abcd'][i]]);
    }
    const linked = ['Q-38', 'Q-39', 'Q-40', 'Q-41'];
    await checkTeams(page, {
      'مدیریت محصول': ['Q-35', 'Q-36', 'Q-38', 'Q-39', 'Q-40', 'Q-41'],
      'گیم دیزاین': moderationDesignIds,
      'مارکتینگ': ['Q-35', 'Q-39', 'Q-41'],
      'تیم توسعه': ['Q-36'],
      'تیم توسعه هر بازی': ['Q-37'],
      'پشتیبانی': linked,
      'UI/UX': ['Q-40']
    });
    await page.click('.brief .jump[href="#notes-3.7"]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'notes-3.7');
    assert.equal(await page.locator('.notes .note:visible').count(), 2);
    for (const id of ['Q-36', 'Q-37', ...linked]) {
      await page.click('.note .refs a[href="#' + id + '"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), id);
    }
    await page.click('#Q-39 summary');
    assert.ok(await page.isHidden('#Q-39 .supplement p'));
    await printSection(page, device, 'moderation', checkModerationContent);
  });

  test(device + ' | moderation choices, review flag, multiline response, linked sections and JSON restore', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#3.7');
    const picks = [['d', 'e'], ['b', 'c'], [], [], ['a', 'g'], ['b', 'c'], ['d']];
    const limits = 'بازی اول، تکمیل مرحله در یک دور\nبازی دوم، تعداد برد در یک ساعت';
    const checked = (view, id) => view.locator('#' + id + ' .option input:checked').evaluateAll(nodes => nodes.map(n => n.value));
    for (const [i, id] of moderationIds.entries()) {
      if (id === 'Q-37') await page.fill('#text-Q-37', limits);
      if (id === 'Q-38') await page.check('#Q-38 .flag input');
      if (id === 'Q-41') {
        await page.check('#Q-41 input[value=c]');
        assert.deepEqual(await checked(page, id), ['c']);
      }
      for (const key of picks[i]) await page.check('#' + id + ' input[value=' + key + ']');
    }
    assert.deepEqual(await checked(page, 'Q-38'), []);
    assert.deepEqual(await checked(page, 'Q-41'), ['d']);
    assert.match(await page.textContent('#results'), /۶ از ۷$/);
    await page.check('#Q-38 input[value=b]');
    await page.check('#Q-38 input[value=d]');
    assert.deepEqual(await checked(page, 'Q-38'), ['b', 'd']);
    assert.match(await page.textContent('#results'), /۷ از ۷$/);
    await checkProgress(page, 7);
    await page.click('#Q-38 .cardfoot button');
    const saved = JSON.parse(await storage(page));
    assert.deepEqual(Object.keys(saved.answers), moderationIds);
    async function checkSaved(view) {
      await checkProgress(view, 6);
      assert.match(await view.textContent('#results'), /۶ از ۷$/);
      for (const [i, id] of moderationIds.entries()) {
        assert.deepEqual(await checked(view, id), picks[i]);
        const answer = saved.answers[id];
        assert.deepEqual(answer.picks, picks[i]);
        assert.equal(answer.check, id === 'Q-38');
        assert.equal(answer.text, id === 'Q-37' ? limits : '');
        assert.equal(await view.inputValue('#text-' + id), answer.text);
      }
      assert.ok(await view.isChecked('#Q-38 .flag input'));
      assert.deepEqual(JSON.parse(await storage(view)), saved);
    }
    await checkSaved(page);
    for (const status of ['empty', 'flag']) {
      await page.selectOption('#status', status);
      assert.deepEqual(await ids(page, '#links .qid'), ['Q-38']);
    }
    await page.click('#reset');
    await checkSaved(page);
    for (const link of ['.refs a[href="#Q-24"]', 'p a[href="#Q-26"]']) {
      await page.click('.note ' + link);
      assert.deepEqual(await ids(page, 'main .question .qid'), [...integrationIds, 'Q-117']);
      assert.deepEqual(JSON.parse(await storage(page)), saved);
      await page.goBack();
      await page.waitForSelector('#Q-35');
      await checkSaved(page);
    }
    const fresh = await reopenAndRestore(t, device, page, '3.7', saved, checkSaved);
    await printSection(fresh, device, 'moderation-answers', async (view, root) => {
      await checkModerationContent(view, root);
      assert.deepEqual(await ids(view, root + ' .question:has(.review) .qid'), ['Q-38']);
      assert.deepEqual(await ids(view, root + ' .question:has(.written) .qid'), ['Q-37']);
      assert.ok((await view.innerText(root + ' .written')).endsWith(limits));
      const section = model.ready.find(s => s.id === '3.7');
      assert.deepEqual(await ids(view, root + ' .option .print-check'), section.questions.flatMap((q, i) =>
        Object.keys(q.options).map(key => picks[i].includes(key) ? '☑' : '☐')));
    });
  });

  test(device + ' | scoring links, team filters and eleven read-only tables on screen and in print', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#problem');
    const row = 'main .topic-index tr:is([data-section="3.6"],[data-section="3.8"])';
    const linked = [...scoringIds, ...rankingIds];
    assert.deepEqual(await ids(page, row + ' a'), linked);
    assert.equal(await page.locator(row + ' .pending').count(), 0);
    for (const id of linked) {
      await page.click(row + ' a[href="#' + id + '"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), id);
      assert.ok(await page.isVisible('#text-' + id));
      await page.goBack();
      await page.waitForSelector(row);
    }
    await page.goto(offline + '#3.6');
    await fits(page);
    await checkScoringContent(page, 'main');
    await checkProgress(page, 0);
    assert.match(await page.textContent('#results'), /۰ از ۷$/);
    const section = model.ready.find(s => s.id === '3.6');
    assert.deepEqual(await ids(page, '#links .qid + span'), section.questions.map(q => q.short));
    assert.equal(await page.locator('main input:checked').count(), 0);
    assert.equal(await page.locator('main .option input').count(), 34);
    assert.equal(await page.locator('main .flag input').count(), 7);
    assert.equal(await page.locator('main textarea').count(), 8);
    assert.ok(await page.locator('main textarea').evaluateAll(nodes =>
      nodes.every(n => !n.value && n.scrollHeight <= n.clientHeight)));
    assert.ok(await page.locator('main .table-frame').evaluateAll(frames => frames.every(frame => {
      if (frame.scrollWidth <= frame.clientWidth + 1) return frame.clientWidth > 0;
      return frame.querySelectorAll('th').length === 3 && getComputedStyle(frame).overflowX === 'auto';
    })));
    for (const [i, id] of scoringIds.entries()) {
      const type = ['Q-28', 'Q-31', 'Q-34'].includes(id) ? 'radio' : 'checkbox';
      const inputs = page.locator('#' + id + ' .option input[type=' + type + ']');
      assert.deepEqual(await inputs.evaluateAll(nodes => nodes.map(n => n.value)),
        [...['abcde', 'abcd', 'abcdef', 'abcd', 'abcdefg', 'abcd', 'abcd'][i]]);
    }
    await checkTeams(page, {
      'گیم دیزاین': scoringIds,
      'مارکتینگ': ['Q-28', 'Q-31', 'Q-32', 'Q-33'],
      'تیم طراحی هر بازی': ['Q-29'],
      'UI/UX': ['Q-34'],
      'تیم Backend': ['Q-31']
    });
    await page.click('.brief .jump[href="#notes-3.6"]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'notes-3.6');
    for (const id of [...scoringIds, 'Q-24']) {
      await page.click('.note .refs a[href="#' + id + '"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), id);
    }
    await page.click('#Q-24 .supplement a[href="#Q-28"]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'Q-28');
    assert.equal(await page.getAttribute('#pages [aria-current]', 'href'), '#3.6');
    assert.deepEqual(await ids(page, 'main .question .qid'), scoringIds);
    await page.goto(offline + '#3.5');
    await page.click('.footer a[href="#3.6"]');
    assert.deepEqual(await ids(page, 'main .question .qid'), scoringIds);
    await page.click('#Q-28 summary');
    assert.ok(await page.isHidden('#Q-28 .supplement table'));
    await printSection(page, device, 'scoring', checkScoringContent);
  });

  test(device + ' | scoring progress, independent flags, reopening, JSON restore and printed answers', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#3.6');
    const picks = [['e'], ['b', 'd'], ['b', 'f'], ['d'], ['a', 'b'], [], []];
    const activities = 'مسابقه، بهترین رکورد\nمأموریت، فقط اولین تکمیل';
    const progress = 'پیشرفت دو بازی برای این مأموریت جمع شود.';
    const checked = (view, id) => view.locator('#' + id + ' .option input:checked').evaluateAll(nodes => nodes.map(n => n.value));
    await page.check('#Q-28 input[value=c]');
    assert.deepEqual(await checked(page, 'Q-28'), ['c']);
    for (const [i, id] of scoringIds.entries()) {
      for (const key of picks[i]) await page.check('#' + id + ' input[value=' + key + ']');
    }
    assert.deepEqual(await checked(page, 'Q-28'), ['e']);
    await page.fill('#text-Q-30', activities);
    assert.match(await page.textContent('#results'), /۵ از ۷$/);
    await page.fill('#text-Q-33', progress);
    await page.check('#Q-34 .flag input');
    assert.match(await page.textContent('#results'), /۶ از ۷$/);
    await page.check('#Q-34 input[value=b]');
    assert.match(await page.textContent('#results'), /۷ از ۷$/);
    await checkProgress(page, 7);
    await page.click('#Q-34 .cardfoot button');
    const saved = JSON.parse(await storage(page));
    assert.deepEqual(Object.keys(saved.answers), scoringIds);
    async function checkSaved(view) {
      await checkProgress(view, 6);
      assert.match(await view.textContent('#results'), /۶ از ۷$/);
      for (const [i, id] of scoringIds.entries()) {
        assert.deepEqual(await checked(view, id), picks[i]);
        assert.deepEqual(saved.answers[id].picks, picks[i]);
        assert.equal(saved.answers[id].supplement, undefined);
      }
      assert.equal(await view.inputValue('#text-Q-30'), activities);
      assert.equal(await view.inputValue('#text-Q-33'), progress);
      assert.equal(await view.inputValue('#text-Q-34'), '');
      assert.ok(await view.isChecked('#Q-34 .flag input'));
      assert.deepEqual(JSON.parse(await storage(view)), saved);
    }
    await checkSaved(page);
    for (const status of ['empty', 'flag']) {
      await page.selectOption('#status', status);
      assert.deepEqual(await ids(page, '#links .qid'), ['Q-34']);
    }
    await page.click('#reset');
    await page.click('.footer a[href="#3.5"]');
    await page.click('.footer a[href="#3.6"]');
    await checkSaved(page);
    const fresh = await reopenAndRestore(t, device, page, '3.6', saved, checkSaved);
    await printSection(fresh, device, 'scoring-answers', async (view, root) => {
      await checkScoringContent(view, root);
      const written = await view.locator(root + ' .written').allInnerTexts();
      assert.equal(written.length, 2);
      assert.ok(written[0].endsWith(activities));
      assert.ok(written[1].endsWith(progress));
      assert.deepEqual(await ids(view, root + ' .question:has(.review) .qid'), ['Q-34']);
      const marks = await ids(view, root + ' .option .print-check');
      assert.deepEqual(marks, scoringIds.flatMap(id =>
        Object.keys(model.questions.find(q => q.id === id).options).map(key =>
          saved.answers[id].picks.includes(key) ? '☑' : '☐')));
    });
  });

  test(device + ' | game integration links, audiences, six explanatory tables and print worksheets', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#problem');
    const row = 'main .topic-index tr:is([data-section="3.5"],[data-section="3.7"])';
    const linked = [...integrationIds, 'Q-117', ...moderationIds];
    assert.deepEqual(await ids(page, row + ' a'), linked);
    assert.equal(await page.locator(row + ' .pending').count(), 0);
    for (const id of ['Q-82', 'Q-90', 'Q-97', 'Q-105']) {
      assert.equal(await page.locator(row + ' a[href="#' + id + '"]').count(), 0);
      assert.equal(await page.locator('main .topic-index a[href="#' + id + '"]').count(), 1);
    }
    for (const id of linked) {
      await page.click(row + ' a[href="#' + id + '"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), id);
      assert.ok(await page.isVisible('#text-' + id));
      await page.goBack();
      await page.waitForSelector(row);
    }
    await page.goto(offline + '#3.5');
    await fits(page);
    await checkIntegrationContent(page, 'main');
    await checkProgress(page, 0);
    assert.match(await page.textContent('#results'), /۰ از ۶$/);
    assert.equal(await page.locator('main input:checked').count(), 0);
    assert.equal(await page.locator('main .option input').count(), 23);
    assert.equal(await page.locator('main textarea').count(), 7);
    assert.equal(await page.locator('main .flag input').count(), 6);
    assert.ok(await page.locator('main textarea').evaluateAll(nodes =>
      nodes.every(n => !n.value && n.scrollHeight <= n.clientHeight)));
    for (const [index, id] of [...integrationIds, 'Q-117'].entries()) {
      const type = ['Q-23', 'Q-25'].includes(id) ? 'radio' : 'checkbox';
      const inputs = page.locator('#' + id + ' .option input[type=' + type + ']');
      assert.deepEqual(await inputs.evaluateAll(nodes => nodes.map(n => n.value)),
        [...['abcd', 'abcde', 'abc', 'abc', 'abc', 'abcde'][index]]);
    }
    await checkTeams(page, {
      'مارکتینگ': ['Q-23', 'Q-25', 'Q-27'],
      'گیم دیزاین': ['Q-23', 'Q-24', 'Q-25', 'Q-26', 'Q-27', 'Q-117'],
      'تیم توسعه بازی‌ها': ['Q-23', 'Q-24', 'Q-25', 'Q-27', 'Q-117'],
      'مدیریت محصول': ['Q-26', 'Q-27'],
      'تیم توسعه': ['Q-26'],
      'تیم Backend': ['Q-117'],
      'پشتیبانی': ['Q-117']
    });
    await page.click('.brief .jump[href="#notes-3.5"]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'notes-3.5');
    assert.equal(await page.locator('.notes .note:visible').count(), 3);
    for (const id of ['Q-24', 'Q-26']) {
      await page.click('.note p a[href="#' + id + '"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), id);
    }
    await page.click('#Q-25 summary');
    assert.ok(await page.isHidden('#Q-25 .supplement p'));
    await printSection(page, device, 'integration', checkIntegrationContent);
  });

  test(device + ' | game integration multiline answers, progress, reopening, export and restore', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#3.5');
    const games = 'بازی اول، نسخه ۲ — نتیجهٔ مسابقه\nبازی دوم، نسخه ۳ — گزارش پیشرفت';
    const activities = 'بازی اول، برد، نتیجهٔ سرور، یک بار در هر دور، تأییدشده\nبازی دوم، تکمیل مرحله، گزارش دستگاه، یک بار در هر مرحله، نیازمند بررسی';
    const checked = (view, id) => view.locator('#' + id + ' .option input:checked').evaluateAll(nodes => nodes.map(n => n.value));
    await page.check('#Q-23 input[value=c]');
    assert.deepEqual(await checked(page, 'Q-23'), ['c']);
    await page.check('#Q-23 input[value=d]');
    await page.check('#Q-24 input[value=a]');
    await page.check('#Q-24 input[value=c]');
    await page.fill('#text-Q-24', games);
    await page.check('#Q-25 .flag input');
    await page.fill('#text-Q-26', activities);
    await page.check('#Q-27 input[value=b]');
    await page.check('#Q-27 input[value=c]');
    assert.match(await page.textContent('#results'), /۴ از ۶$/);
    assert.deepEqual(JSON.parse(await storage(page)).answers['Q-26'].picks, []);
    await page.check('#Q-26 input[value=c]');
    assert.deepEqual(await checked(page, 'Q-26'), ['c']);
    await page.check('#Q-26 input[value=b]');
    assert.match(await page.textContent('#results'), /۴ از ۶$/);
    await page.check('#Q-25 input[value=b]');
    assert.match(await page.textContent('#results'), /۵ از ۶$/);
    await page.click('#Q-25 .cardfoot button');
    const saved = JSON.parse(await storage(page));
    assert.deepEqual(Object.keys(saved.answers), integrationIds);
    assert.doesNotMatch(JSON.stringify(saved.answers), /Game A|…/);
    async function checkSaved(view) {
      await checkProgress(view, 4);
      assert.match(await view.textContent('#results'), /۴ از ۶$/);
      const picks = [['d'], ['a', 'c'], [], ['b', 'c'], ['b', 'c']];
      for (const [i, id] of integrationIds.entries()) {
        assert.deepEqual(await checked(view, id), picks[i]);
        assert.deepEqual(saved.answers[id].picks, picks[i]);
        assert.equal(saved.answers[id].supplement, undefined);
      }
      assert.equal(await view.inputValue('#text-Q-24'), games);
      assert.equal(await view.inputValue('#text-Q-26'), activities);
      assert.ok(await view.isChecked('#Q-25 .flag input'));
      assert.deepEqual(JSON.parse(await storage(view)), saved);
    }
    await checkSaved(page);
    for (const status of ['empty', 'flag']) {
      await page.selectOption('#status', status);
      assert.deepEqual(await ids(page, '#links .qid'), status === 'empty' ? ['Q-25', 'Q-117'] : ['Q-25']);
    }
    await page.click('#reset');
    await page.click('.footer a[href="#3.4"]');
    await page.click('.footer a[href="#3.5"]');
    await checkSaved(page);
    const reopened = await page.context().newPage();
    await page.close();
    await reopened.goto(offline + '#3.5');
    await checkSaved(reopened);
    await reopened.click('#files');
    const pending = reopened.waitForEvent('download');
    await reopened.click('#json');
    const exported = JSON.parse(await readFile(await (await pending).path(), 'utf8'));
    assert.deepEqual(exported.answers, saved.answers);
    const fresh = await session(t, device);
    await fresh.goto(offline + '#3.5');
    assert.equal(await storage(fresh), null);
    await importAnswers(fresh, exported);
    await fresh.reload();
    await checkSaved(fresh);
    await printSection(fresh, device, 'integration-answers', async (view, root) => {
      await checkIntegrationContent(view, root);
      const written = await view.locator(root + ' .written').allInnerTexts();
      assert.equal(written.length, 2);
      assert.ok(written[0].endsWith(games));
      assert.ok(written[1].endsWith(activities));
      assert.deepEqual(await ids(view, root + ' .question:has(.review) .qid'), ['Q-25']);
      assert.equal((await ids(view, root + ' .print-check')).filter(mark => mark === '☑').length, 7);
    });
  });

  test(device + ' | player profile content, six team filters, note links and tables on screen and in print', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#3.4');
    await fits(page);
    await checkProfileContent(page, 'main');
    assert.ok(await page.locator('main textarea').evaluateAll(fields =>
      fields.every(field => field.clientHeight >= field.scrollHeight)), 'Show every line of the profile answer hints');
    await checkProgress(page, 0);
    assert.match(await page.textContent('#results'), /۰ از ۵$/);
    assert.equal(await page.locator('main input:checked, main input[type=file]').count(), 0);
    assert.equal(await page.locator('main .option input').count(), 25);
    const fields = {
      'Q-18': ['checkbox', 'abcdefg'], 'Q-19': ['checkbox', 'abcd'], 'Q-20': ['radio', 'abcd'],
      'Q-21': ['radio', 'abc'], 'Q-22': ['checkbox', 'abcdefg']
    };
    for (const [id, [type, keys]] of Object.entries(fields)) {
      const card = page.locator('#' + id);
      const inputs = card.locator('.option input[type=' + type + ']');
      assert.deepEqual(await inputs.evaluateAll(nodes => nodes.map(n => n.value)), [...keys]);
      assert.equal(await card.locator('textarea').inputValue(), '');
      assert.equal(await card.locator('.flag input').count(), 1);
    }
    await checkTeams(page, {
      'گیم دیزاین': ['Q-18', 'Q-19', 'Q-20', 'Q-22'],
      'مارکتینگ': ['Q-18', 'Q-19', 'Q-21', 'Q-22'],
      'UI/UX': ['Q-18', 'Q-20'],
      'تیم توسعه بازی‌ها': ['Q-19'],
      'مدیریت محصول': ['Q-21'],
      'پشتیبانی': ['Q-22'],
    });
    await page.click('.brief .jump[href="#notes-3.4"]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'notes-3.4');
    for (const id of ['Q-18', 'Q-22']) {
      await page.click('.note .refs a[href="#' + id + '"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), id);
    }
    await page.click('#Q-21 summary');
    assert.ok(await page.isHidden('#Q-21 .supplement p'));
    await printSection(page, device, 'profile', checkProfileContent);
  });

  test(device + ' | public and personal choices, progress, reopening, export and restored profile answers', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#3.4');
    const text = 'تاریخ، بازی و امتیاز هر فعالیت مشخص باشد.';
    const checked = (view, id) => view.locator('#' + id + ' .option input:checked').evaluateAll(nodes => nodes.map(n => n.value));
    const picks = { 'Q-18': ['a', 'e', 'f'], 'Q-19': ['a', 'd'], 'Q-20': ['c'], 'Q-21': [], 'Q-22': [] };
    for (const id of ['Q-18', 'Q-19']) {
      for (const key of picks[id]) await page.check('#' + id + ' input[value=' + key + ']');
    }
    await page.check('#Q-20 input[value=b]');
    assert.deepEqual(await checked(page, 'Q-20'), ['b']);
    await page.check('#Q-20 input[value=c]');
    await page.check('#Q-21 .flag input');
    assert.match(await page.textContent('#results'), /۳ از ۵$/);
    await page.fill('#text-Q-22', text);
    const saved = JSON.parse(await storage(page));
    async function checkSaved(view) {
      await checkProgress(view, 4);
      assert.match(await view.textContent('#results'), /۴ از ۵$/);
      for (const id of profileIds) {
        assert.deepEqual(await checked(view, id), picks[id]);
        assert.deepEqual(saved.answers[id].picks, picks[id]);
      }
      assert.equal(await view.inputValue('#text-Q-21'), '');
      assert.ok(await view.isChecked('#Q-21 .flag input'));
      assert.equal(await view.inputValue('#text-Q-22'), text);
      assert.deepEqual(JSON.parse(await storage(view)), saved);
    }
    await checkSaved(page);
    for (const status of ['empty', 'flag']) {
      await page.selectOption('#status', status);
      assert.deepEqual(await ids(page, '#links .qid'), ['Q-21']);
    }
    await page.click('#reset');
    await page.click('.footer a[href="#3.3"]');
    await page.click('.footer a[href="#3.4"]');
    await checkSaved(page);
    const reopened = await page.context().newPage();
    await page.close();
    await reopened.goto(offline + '#3.4');
    await checkSaved(reopened);
    await reopened.click('#files');
    const pending = reopened.waitForEvent('download');
    await reopened.click('#json');
    const exported = JSON.parse(await readFile(await (await pending).path(), 'utf8'));
    assert.deepEqual(exported.answers, saved.answers);
    const fresh = await session(t, device);
    await fresh.goto(offline + '#3.4');
    assert.equal(await storage(fresh), null);
    await importAnswers(fresh, exported);
    await fresh.reload();
    await checkSaved(fresh);
    await fresh.fill('#text-Q-22', '');
    assert.match(await fresh.textContent('#results'), /۳ از ۵$/);
    await checkProgress(fresh, 3);
    await fresh.check('#Q-22 input[value=c]');
    await fresh.check('#Q-22 input[value=g]');
    assert.match(await fresh.textContent('#results'), /۴ از ۵$/);
    await checkProgress(fresh, 4);
    assert.deepEqual(await checked(fresh, 'Q-22'), ['c', 'g']);
    assert.deepEqual(await checked(fresh, 'Q-18'), picks['Q-18']);
    await fresh.click('#Q-22 .cardfoot button');
    assert.match(await fresh.textContent('#results'), /۳ از ۵$/);
    assert.deepEqual(await checked(fresh, 'Q-22'), []);
    assert.deepEqual(await checked(fresh, 'Q-18'), picks['Q-18']);
    await reopened.click('#close');
    await printSection(reopened, device, 'profile-answers', async (view, root) => {
      await checkProfileContent(view, root);
      assert.equal((await ids(view, root + ' .print-check')).filter(mark => mark === '☑').length, 6);
      assert.deepEqual(await ids(view, root + ' .question:has(.review) .qid'), ['Q-21']);
      assert.ok((await view.textContent(root + ' .written')).endsWith(text));
    });
  });

  test(device + ' | participation controls, team filters, references and read-only tables in print', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#3.3');
    await fits(page);
    await checkParticipationContent(page, 'main');
    assert.equal(await page.locator('main input:checked').count(), 0);
    assert.equal(await page.locator('main .option input').count(), 23);
    for (const id of participationIds) {
      const card = page.locator('#' + id);
      const type = ['Q-14', 'Q-16'].includes(id) ? 'checkbox' : 'radio';
      const keys = id === 'Q-116' ? [...'abcde'] : ['Q-13', 'Q-15'].includes(id) ? ['a', 'b', 'c'] : ['a', 'b', 'c', 'd'];
      assert.deepEqual(await card.locator('.option input[type=' + type + ']').evaluateAll(nodes => nodes.map(n => n.value)), keys);
      assert.equal(await card.locator('textarea').inputValue(), '');
      assert.equal(await card.locator('.flag input').count(), 1);
    }
    await checkTeams(page, {
      'مارکتینگ': participationIds,
      'گیم دیزاین': ['Q-13', 'Q-15', 'Q-16', 'Q-17', 'Q-116'],
      'مدیریت محصول': ['Q-14', 'Q-116'],
    });
    for (const id of ['Q-16', 'Q-04']) {
      await page.click('.notes .refs a[href="#' + id + '"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), id);
      await page.goBack();
      await page.waitForSelector('#Q-17');
    }
    await page.click('#Q-17 summary');
    assert.ok(await page.isHidden('#Q-17 table'));
    await printSection(page, device, 'participation', checkParticipationContent);
  });

  test(device + ' | participation multi-select, independent text, unanswered flag and JSON restore', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#3.3');
    const selections = { 'Q-14': ['b', 'c', 'd'], 'Q-16': ['b', 'c'], 'Q-17': ['d'] };
    const text = 'پاسخ مستقل بدون انتخاب گزینه';
    await page.check('#Q-14 input[value=a]');
    await page.click('#Q-14 .cardfoot button');
    assert.match(await page.textContent('#results'), /۰ از ۶$/);
    for (const [id, picks] of Object.entries(selections)) {
      for (const pick of picks) await page.check('#' + id + ' input[value=' + pick + ']');
    }
    assert.match(await page.textContent('#results'), /۳ از ۶$/);
    await checkProgress(page, 3);
    await page.fill('#text-Q-13', text);
    await page.check('#Q-15 .flag input');
    const saved = JSON.parse(await storage(page));
    assert.deepEqual(saved.answers['Q-13'].picks, []);
    assert.deepEqual(saved.answers['Q-15'].picks, []);
    assert.equal(saved.answers['Q-15'].text, '');
    async function checkSaved(view) {
      await checkProgress(view, 4);
      assert.match(await view.textContent('#results'), /۴ از ۶$/);
      assert.equal(await view.inputValue('#text-Q-13'), text);
      assert.ok(await view.isChecked('#Q-15 .flag input'));
      for (const [id, picks] of Object.entries(selections)) {
        assert.deepEqual(saved.answers[id].picks, picks);
        const checked = view.locator('#' + id + ' .option input:checked');
        assert.deepEqual(await checked.evaluateAll(nodes => nodes.map(n => n.value)), picks);
      }
      assert.deepEqual(JSON.parse(await storage(view)), saved);
    }
    await checkSaved(page);
    await page.selectOption('#status', 'empty');
    assert.deepEqual(await ids(page, '#links .qid'), ['Q-15', 'Q-116']);
    await page.selectOption('#status', 'flag');
    assert.deepEqual(await ids(page, '#links .qid'), ['Q-15']);
    await page.click('#reset');
    await page.click('.footer a[href="#3.2"]');
    assert.match(await page.textContent('#results'), /۰ از ۶$/);
    await page.click('.footer a[href="#3.3"]');
    await checkSaved(page);
    await page.reload();
    await checkSaved(page);
    await page.click('#files');
    assert.match(await page.textContent('#stats'), /۴ پاسخ و ۱ نشان بررسی \(۱ نشان بدون پاسخ\)/);
    const pending = page.waitForEvent('download');
    await page.click('#json');
    const exported = JSON.parse(await readFile(await (await pending).path(), 'utf8'));
    assert.deepEqual(exported.answers, saved.answers);
    const fresh = await session(t, device);
    await fresh.goto(offline + '#3.3');
    assert.equal(await storage(fresh), null);
    await importAnswers(fresh, exported);
    await fresh.reload();
    await checkSaved(fresh);
  });

  test(device + ' | identity content, team filters and both read-only tables in section print', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#3.2');
    await fits(page);
    await checkIdentityContent(page, 'main');
    assert.equal(await page.locator('main .option input[type=radio]').count(), 17);
    assert.equal(await page.locator('main input:checked').count(), 0);
    assert.deepEqual(await page.locator('main textarea').evaluateAll(nodes => nodes.map(n => n.value)), Array(6).fill(''));
    assert.equal(await page.locator('main .flag input').count(), 6);
    assert.deepEqual(await page.locator('#Q-08 .option input').evaluateAll(nodes => nodes.map(n => n.value)), ['a','b','c','d']);
    await checkTeams(page, {
      'مدیریت محصول': ['Q-08', 'Q-11', 'Q-12', 'Q-115'],
      'مارکتینگ': ['Q-08', 'Q-09', 'Q-10', 'Q-12'],
      'گیم دیزاین': ['Q-09'],
      'تیم دیتا': ['Q-10'],
      'تیم توسعه بازی‌ها': ['Q-10', 'Q-11'],
      'پشتیبانی': ['Q-115'],
      'مدیریت فنی': ['Q-115']
    });
    await printSection(page, device, 'identity', checkIdentityContent);
  });

  test(device + ' | identity answers, independent progress, old fixture and JSON round trip', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#3.2');
    await restoreFixture(page);
    assert.match(await page.textContent('#results'), /۰ از ۶$/);
    assert.equal(await page.locator('main input:checked').count(), 0);
    const text = 'توضیح مستقل دربارهٔ ترکیب روش‌ها';
    await page.fill('#text-Q-08', text);
    await checkProgress(page, 4);
    assert.match(await page.textContent('#results'), /۱ از ۶$/);
    await page.check('#Q-08 input[value=a]');
    await page.check('#Q-08 input[value=d]');
    assert.equal(await page.locator('#Q-08 .option input:checked').count(), 1);
    await page.click('#Q-08 .cardfoot button');
    assert.equal(await page.inputValue('#text-Q-08'), text);
    assert.equal(await page.locator('#Q-08 .option input:checked').count(), 0);
    await page.check('#Q-09 .flag input');
    await page.check('#Q-12 input[value=b]');
    await page.selectOption('#status', 'empty');
    assert.deepEqual(await ids(page, '#links .qid'), ['Q-09', 'Q-10', 'Q-11', 'Q-115']);
    await page.selectOption('#status', 'flag');
    assert.deepEqual(await ids(page, '#links .qid'), ['Q-09']);
    await page.click('#reset');
    await page.click('.footer a[href="#3.1"]');
    assert.match(await page.textContent('#results'), /۳ از ۶$/);
    await page.click('.footer a[href="#3.2"]');
    await page.reload();
    assert.match(await page.textContent('#results'), /۲ از ۶$/);
    await checkProgress(page, 5);
    const saved = JSON.parse(await storage(page));
    for (const [id, answer] of Object.entries(fixture.answers)) assert.deepEqual(saved.answers[id], answer);
    assert.deepEqual(saved.answers['Q-08'].picks, []);
    assert.equal(saved.answers['Q-08'].text, text);
    await page.click('#files');
    const pending = page.waitForEvent('download');
    await page.click('#json');
    const exported = JSON.parse(await readFile(await (await pending).path(), 'utf8'));
    assert.deepEqual(exported.answers, saved.answers);
    await page.click('#close');
    await page.fill('#text-Q-08', '');
    await page.uncheck('#Q-09 .flag input');
    await page.click('#Q-12 .cardfoot button');
    await importAnswers(page, exported);
    assert.deepEqual(JSON.parse(await storage(page)), saved);
    assert.ok(await page.isChecked('#Q-09 .flag input'));
    assert.ok(await page.isChecked('#Q-12 input[value=b]'));
    assert.equal(await page.inputValue('#text-Q-08'), text);
    await page.click('main > .jump');
    assert.equal(await page.textContent('main a[href="#3.2"] .fixed'), '۲ از ۶ پاسخ');
  });

  test(device + ' | supplemental fields count once, clear independently, round trip and print', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#Q-06');
    const table = page.locator('#Q-06 .response-table');
    const editor = table.locator('[name="contentResponsibilities.a.editor"]');
    const publisher = table.locator('[name="contentResponsibilities.d.publisher"]');
    const firstSelect = table.locator('[name="contentResponsibilities.a.withoutUpdate"]');
    const secondSelect = table.locator('[name="contentResponsibilities.d.withoutUpdate"]');
    const impact = page.locator('#Q-07 .suboption input');
    const clear = page.locator('#Q-07 .subchoices button');
    const values = () => table.locator('input, select').evaluateAll(nodes => nodes.map(n => n.value));
    await fits(page);
    assert.deepEqual(await values(), Array(18).fill(''));
    assert.deepEqual(await firstSelect.locator('option').evaluateAll(opts => opts.map(o => o.value)),
      ['', 'yes', 'no', 'undecided']);
    await editor.fill('   ');
    await checkProgress(page, 0);
    await firstSelect.selectOption('no');
    await checkProgress(page, 1);
    await firstSelect.selectOption('');
    await checkProgress(page, 0);
    await editor.fill('تدوین محتوا <b>نمونه</b>');
    await checkProgress(page, 1);
    await firstSelect.selectOption('yes');
    await publisher.fill('واحد انتشار');
    await secondSelect.selectOption('undecided');
    await page.check('#Q-06 .flag input');
    await checkProgress(page, 1);
    await impact.first().check();
    await checkProgress(page, 2);
    await clear.click();
    await checkProgress(page, 1);
    await impact.nth(1).check();
    await page.check('#Q-07 .option input[value=f]');
    await clear.click();
    assert.ok(await page.isChecked('#Q-07 .option input[value=f]'));
    await impact.last().check();
    await page.click('#Q-07 .cardfoot button');
    assert.ok(await impact.last().isChecked());
    await checkProgress(page, 2);
    await page.check('#Q-07 .option input[value=b]');
    await page.fill('#text-Q-07', 'توضیح مستقل');
    await checkProgress(page, 2);
    const expected = JSON.parse(await storage(page));
    assert.deepEqual(expected.answers['Q-06'].supplement, {
      contentResponsibilities: {
        a: { editor: 'تدوین محتوا <b>نمونه</b>', withoutUpdate: 'yes' },
        d: { publisher: 'واحد انتشار', withoutUpdate: 'undecided' }
      }
    });
    assert.deepEqual(expected.answers['Q-06'].picks, []);
    assert.deepEqual(expected.answers['Q-07'].supplement, { scoringRuleImpact: 'd' });
    assert.deepEqual(expected.answers['Q-07'].picks, ['b']);
    assert.equal(expected.answers['Q-07'].text, 'توضیح مستقل');
    await page.click('#Q-07 .qid');
    await page.click('.footer a:first-child');
    await page.waitForSelector('#section');
    await page.selectOption('#status', 'filled');
    assert.deepEqual(await ids(page, '#results-list .qid'), ['Q-06', 'Q-07']);
    await page.fill('#search', 'واحد انتشار');
    assert.deepEqual(await ids(page, '#results-list .qid'), ['Q-06']);
    await page.click('#reset');
    await page.click('#result-Q-06');
    await page.reload();
    async function checkValues() {
      assert.equal(await editor.inputValue(), 'تدوین محتوا <b>نمونه</b>');
      assert.equal(await publisher.inputValue(), 'واحد انتشار');
      assert.equal(await firstSelect.inputValue(), 'yes');
      assert.equal(await secondSelect.inputValue(), 'undecided');
      assert.ok(await page.isChecked('#Q-06 .flag input'));
      assert.ok(await impact.last().isChecked());
      assert.ok(await page.isChecked('#Q-07 .option input[value=b]'));
      assert.equal(await page.inputValue('#text-Q-07'), 'توضیح مستقل');
      assert.deepEqual(JSON.parse(await storage(page)), expected);
      await checkProgress(page, 2);
    }
    await checkValues();
    await page.click('#files');
    const download = page.waitForEvent('download');
    await page.click('#json');
    const exported = JSON.parse(await readFile(await (await download).path(), 'utf8'));
    assert.deepEqual(exported.answers, expected.answers);
    await page.click('#io summary');
    page.once('dialog', dialog => dialog.accept());
    await page.click('#wipe');
    await checkProgress(page, 0);
    assert.deepEqual(await values(), Array(18).fill(''));
    assert.equal(await page.locator('#Q-07 :checked').count(), 0);
    await importAnswers(page, exported);
    await checkValues();
    await page.selectOption('#status', 'filled');
    await page.evaluate(() => { window.print = () => window.dispatchEvent(new Event('beforeprint')); });
    for (const mode of ['print', 'print-view']) {
      await page.click('#files');
      await page.click('#' + mode);
      assert.equal(await page.locator('#paper .question').count(), mode === 'print' ? activeQuestionIds.length : 2);
      assert.equal(await page.locator('#paper .response-table input, #paper .response-table select, #paper .response-table b').count(), 0);
      const cells = await ids(page, '#paper .response-table tbody td');
      assert.deepEqual(cells.slice(0, 3), ['تدوین محتوا <b>نمونه</b>', '—', 'بله']);
      assert.deepEqual(cells.slice(9, 12), ['—', 'واحد انتشار', 'هنوز مشخص نیست']);
      assert.deepEqual(await ids(page, '#paper .suboption .print-check'), ['☐', '☐', '☐', '☑']);
      const path = 'test-results/' + device + '-supplement-' + mode + '.pdf';
      await page.pdf({ path, preferCSSPageSize: true, printBackground: true });
    }
  });

  test(device + ' | offline navigation, full text, direct links, filters and list position', async t => {
    const page = await session(t, device);
    await page.goto(offline);
    assert.equal(await page.textContent('main h1'), 'نیازمندی‌های کمپین رقابتی چندبازی');
    assert.equal(await page.locator('main :is(input,textarea,select)').count(), 0);
    await checkProgress(page, 0);
    assert.equal(await page.locator('main .decision:visible').count(), 2);
    for (const item of model.decisions) {
      const text = await page.textContent('#' + item.id);
      for (const value of Object.values(item)) assert.ok(text.includes(value), value);
    }
    await fits(page);
    if (device === 'mobile') {
      await page.tap('#menu');
      assert.equal(await page.locator('#pages [aria-current]').getAttribute('href'), '#overview');
      await page.tap('#menu');
    }
    await page.click('text=ادامه به شرح مسئله');
    assert.equal(await page.locator('main tbody tr').count(), activeSections.length);
    assert.equal(await page.locator('main .topic-index .pending').count(), 0);
    await fits(page);
    await page.click('.footer a:first-child');
    assert.equal(await page.locator('main .decision').count(), 2);
    await page.click('.footer .primary');
    await page.click('.footer .primary');
    assert.equal(await page.locator('main .section-row').count(), 16);
    assert.equal(await page.locator('main .section-row.available').count(), activeSections.length);
    for (const id of activeSections) {
      assert.equal(await page.locator('main .section-row[href="#' + id + '"]').count(), 1);
      assert.equal(await page.locator('#section option[value="' + id + '"]').count(), 1);
    }
    assert.equal(await page.locator('.pending, .pending-ref, a[href="#3.17"], a[href="#Q-120"]').count(), 0);
    assert.equal(await page.locator('#section option[value="3.17"]').count(), 0);
    assert.deepEqual(await ids(page, '#results-list .qid'), activeQuestionIds);
    await page.selectOption('#section', '3.1');
    await page.selectOption('#team', 'گیم دیزاین');
    await page.selectOption('#status', 'empty');
    await page.fill('#search', 'کمپین');
    assert.deepEqual(await ids(page, '#results-list .qid'), ['Q-03', 'Q-04', 'Q-06', 'Q-114']);
    await fits(page);
    await page.locator('#result-Q-04').evaluate(node => node.scrollIntoView({ block: 'center' }));
    const previous = await page.evaluate(() => scrollY);
    await page.click('#result-Q-04');
    assert.match(await page.title(), /Q-04/);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'Q-04');
    assert.equal(await page.locator('#Q-04 tbody tr').count(), 3);
    await fits(page);
    if (device === 'mobile') {
      assert.ok(await page.locator('#Q-04 .table-frame').evaluate(node => node.scrollWidth > node.clientWidth));
    }
    await page.goBack();
    await page.waitForSelector('#result-Q-04');
    assert.ok(Math.abs((await page.evaluate(() => scrollY)) - previous) <= 2);
    assert.equal(await page.inputValue('#section'), '3.1');
    assert.equal(await page.inputValue('#status'), 'empty');
    assert.equal(await page.inputValue('#team'), 'گیم دیزاین');
    assert.equal(await page.inputValue('#search'), 'کمپین');
    await page.goForward();
    await page.waitForSelector('#Q-04');
    await page.reload();
    assert.match(await page.title(), /Q-04/);
    await page.click('main > .jump');
    await page.waitForSelector('#result-Q-04');
    await page.click('#reset');
    await page.click('.footer .primary');
    assert.equal(await page.locator('.question:visible').count(), 6);
    assert.equal(await page.locator('.option input').count(), 28);
    assert.equal(await page.locator('.facts li').count(), 5);
    assert.equal(await page.locator('.assumptions li').count(), 4);
    assert.equal(await page.locator('#Q-04 .supplement :is(input,select)').count(), 0);
    assert.equal(await page.locator('#Q-06 .response-table tbody tr').count(), 6);
    assert.equal(await page.locator('#Q-06 .response-table input').count(), 12);
    assert.equal(await page.locator('#Q-06 .response-table select').count(), 6);
    assert.equal(await page.locator('#Q-07 .response input[type=radio]').count(), 4);
    assert.equal(await page.locator('#Q-07 table').count(), 0);
    assert.equal(await page.locator('main input:checked').count(), 0);
    for (const q of model.ready[0].questions) {
      const text = await page.textContent('#' + q.id);
      for (const value of [q.text, ...q.audience, q.example, q.importance, ...Object.values(q.options)]) {
        assert.ok(text.includes(value), value);
      }
    }
    await page.click('.brief .jump');
    assert.deepEqual(await ids(page, '.note p'), model.ready[0].notes.map(n => n.text));
    assert.equal((await page.textContent('.note p')).split('•').length - 1, 8);
    assert.deepEqual(await ids(page, '.note:first-of-type .refs a'), ['Q-05', 'Q-06']);
    assert.deepEqual(await ids(page, '.note:last-of-type .refs a'), ['Q-03', 'Q-04', 'Q-05', 'Q-07']);
    assert.deepEqual(await ids(page, '.note tbody td'), model.ready[0].notes[1].rows.flat());
    await page.click('.note:first-of-type .refs a:last-child');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'Q-06');
    await page.goto(offline + '#invalid');
    await page.click('.fault a');
    assert.equal(await page.locator('.decision').count(), 2);
    for (const id of ['Q-114', 'Q-115', 'Q-116', 'Q-117', 'Q-118', 'Q-119']) {
      await page.goto(offline + '#' + id);
      assert.equal(await page.evaluate(() => document.activeElement.id), id);
      assert.ok(await page.isVisible('#text-' + id));
    }
    for (const id of ['3.17', '4', 'Q-120', 'Q-121', 'Q-122', 'Q-123', 'Q-124', 'Q-125', 'Q-126', 'Q-127', 'Q-128']) {
      await page.goto(offline + '#' + id);
      await page.waitForSelector('main .fault');
      assert.equal(await page.locator('main .question').count(), 0);
    }
    await page.goto(offline + '#Q-07');
    await page.reload();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'Q-07');
  });

  test(device + ' | previous file, full and filtered print, reload, export and confirmed reset', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#requirements');
    await restoreFixture(page);
    await page.reload();
    await checkProgress(page, 3);
    await page.selectOption('#team', 'گیم دیزاین');
    await page.evaluate(() => { window.print = () => window.dispatchEvent(new Event('beforeprint')); });
    for (const mode of ['print', 'print-view']) {
      const filtered = mode === 'print-view';
      await page.click('#files');
      await page.click('#' + mode);
      assert.equal(await page.locator('#paper .decision').count(), filtered ? 0 : 2);
      const expectedIds = filtered ? [
        'Q-03', 'Q-04', 'Q-06', 'Q-114', 'Q-09', 'Q-13', 'Q-15', 'Q-16', 'Q-17', 'Q-116', 'Q-18', 'Q-19', 'Q-20', 'Q-22',
        'Q-23', 'Q-24', 'Q-25', 'Q-26', 'Q-27', 'Q-117', ...scoringIds, ...moderationDesignIds, ...rankingIds, ...finalizationDesignIds,
        ...prizeDesignIds, 'Q-78', ...missionIds, ...historyDesignIds, ...notificationDesignIds
      ] : activeQuestionIds;
      assert.equal(await page.locator('#paper .question').count(), expectedIds.length);
      assert.deepEqual(await ids(page, '#paper .question .qid'), expectedIds);
      assert.equal(await page.locator('#paper table').count(), filtered ? 71 : 107);
      assert.equal(await page.locator('#paper .response-table tbody tr').count(), 6);
      assert.equal(await page.locator('#paper .suboption').count(), filtered ? 0 : 4);
      assert.equal(await page.locator('#paper .note').count(), filtered ? 30 : 42);
      assert.equal(await page.locator('#paper .written').count(), filtered ? 1 : 2);
      assert.ok((await page.textContent('#paper')).includes(fixture.answers['Q-06'].text));
      assert.equal((await ids(page, '#paper .print-check')).filter(v => v === '☑').length, 3);
      const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, path: 'test-results/' + device + '-' + mode + '.pdf' });
      assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
    }
    await page.click('#files');
    await page.fill('#name', 'نام نمونه');
    await page.fill('#group', 'تیم نمونه');
    const pending = page.waitForEvent('download');
    await page.click('#json');
    const data = JSON.parse(await readFile(await (await pending).path(), 'utf8'));
    assert.equal(data.name, 'نام نمونه');
    assert.equal(data.team, 'تیم نمونه');
    assert.deepEqual(data.answers, fixture.answers);
    await page.click('#io summary');
    page.once('dialog', dialog => dialog.dismiss());
    await page.click('#wipe');
    await checkProgress(page, 3);
    page.once('dialog', dialog => dialog.accept());
    await page.click('#wipe');
    await page.reload();
    await checkProgress(page, 0);
    assert.equal(JSON.parse(await storage(page)).name, '');
  });

  test(device + ' | conditional follow-up preserves inactive responses, manual opt-in and explicit reset', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#3.1');
    const card = page.locator('#Q-03');
    const follow = card.locator('.follow-up');
    const rule = model.questions[0].followUps[0];
    const hiddenText = 'نمونهٔ محرمانهٔ آزمایشی';
    const opt = card.locator('.opt-in input');
    const value = async () => JSON.parse(await storage(page)).answers['Q-03']?.followUps?.[rule.key];
    assert.equal(await follow.count(), 0);
    await restoreFixture(page);
    await checkProgress(page, 3);
    assert.ok(await card.locator('.option [value=b]').isChecked());
    assert.equal(await follow.count(), 0);
    await page.selectOption('#team', 'گیم دیزاین');
    assert.ok(await card.locator('.condition').isVisible());
    assert.ok((await card.locator('.condition').textContent()).includes(rule.showWhen.parentOptionLabel));
    assert.equal(await follow.count(), 0);
    await page.click('#reset');
    await card.locator('.option [value=c]').check();
    assert.equal(await follow.locator('.follow-option').count(), 4);
    assert.equal(await follow.locator('.related a[href="#Q-03"]').count(), 0);
    assert.deepEqual(await follow.locator('td').allTextContents(), rule.table.rows.flat());
    await follow.locator('[value=a]').check();
    await follow.locator('textarea').fill(hiddenText);
    await follow.locator('.follow-flag input').check();
    assert.ok(await card.locator('.option [value=c]').isChecked());
    await checkProgress(page, 3);
    const child = await value();
    assert.deepEqual(child.choices, [rule.options.a]);
    assert.ok(child.check);
    await card.locator('.option [value=b]').check();
    await page.reload();
    assert.equal(await follow.count(), 0);
    assert.deepEqual(await value(), child);
    await page.fill('#search', hiddenText);
    assert.deepEqual(await ids(page, '#links .qid'), []);
    await page.click('#reset');
    await page.click('#files');
    assert.match(await page.textContent('#stats'), /۳ پاسخ و ۱ نشان/);
    const pending = page.waitForEvent('download');
    await page.click('#json');
    const backup = JSON.parse(await readFile(await (await pending).path(), 'utf8'));
    assert.deepEqual(backup.answers['Q-03'].followUps[rule.key], child);
    await page.click('#close');
    const other = await session(t, device);
    await other.goto(offline + '#Q-03');
    await importAnswers(other, backup);
    assert.equal(await other.locator('#Q-03 .follow-up').count(), 0);
    await other.check('#Q-03 .option [value=c]');
    assert.equal(await other.inputValue('#Q-03 .follow-up textarea'), hiddenText);
    await card.locator('.option [value=c]').check();
    assert.ok(await follow.locator('[value=a]').isChecked());
    assert.equal(await follow.locator('textarea').inputValue(), hiddenText);
    await page.fill('#search', hiddenText);
    assert.deepEqual(await ids(page, '#links .qid'), ['Q-03']);
    await page.click('#reset');
    await follow.locator('.cardfoot button').click();
    assert.equal(await follow.locator('.follow-option :checked').count(), 0);
    assert.ok(await card.locator('.option [value=c]').isChecked());
    await card.locator(':scope > .cardfoot button').click();
    assert.equal(await follow.count(), 0);
    await checkProgress(page, 2);
    await page.fill('#text-Q-03', rule.showWhen.parentOptionLabel);
    assert.ok(await opt.isVisible());
    assert.ok(!(await opt.isChecked()));
    assert.equal(await follow.count(), 0);
    await opt.check();
    await page.reload();
    assert.ok(await opt.isChecked());
    assert.equal(await follow.locator('textarea').inputValue(), hiddenText);
    await card.locator('.option [value=a]').check();
    assert.equal(await follow.count(), 0);
    assert.ok(!(await opt.isVisible()));
    await card.locator(':scope > .cardfoot button').click();
    await page.fill('#text-Q-03', '   ');
    assert.ok(!(await opt.isVisible()));
    assert.equal(await follow.count(), 0);
    await checkProgress(page, 2);
    page.once('dialog', dialog => dialog.accept());
    await card.locator('.clear-card').click();
    await page.reload();
    const after = JSON.parse(await storage(page));
    assert.equal(after.answers['Q-03'], undefined);
    assert.deepEqual(after.answers['Q-06'], fixture.answers['Q-06']);
    await page.fill('#text-Q-03', 'متن');
    assert.ok(!(await opt.isChecked()));
    assert.equal(await follow.count(), 0);
  });

  test(device + ' | new question order, independent follow-up answers, import protection and team prints', async t => {
    const page = await session(t, device);
    await page.goto(offline + '#requirements');
    const range = page.locator('.section-row[href="#3.1"] .range');
    assert.deepEqual(await range.locator('bdi').allTextContents(), ['Q-03', 'Q-07', 'Q-114']);
    await page.goto(offline + '#Q-07');
    for (const [from, to] of [['Q-07','Q-114'], ['Q-114','Q-08'], ['Q-08','Q-114']]) {
      await page.click('#' + from + ' .question-nav [href="#' + to + '"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), to);
    }
    const long = 'بررسی زمان ثبت درخواست و نتیجهٔ تحویل جایزه به بازیکن در همهٔ بازی‌ها. '.repeat(14) + '\nخط آخر پاسخ';
    await page.check('#Q-114 .option [value=b]');
    await page.check('#Q-114 .option [value=f]');
    await page.fill('#text-Q-114', long);
    await page.check('#Q-03 .option [value=c]');
    await page.fill('#Q-03 .follow-up textarea', 'پاسخ غیرفعال آزمایشی');
    await page.check('#Q-03 .option [value=b]');
    await page.goto(offline + '#Q-27');
    await page.check('#Q-27 .follow-option [value=b]');
    await checkProgress(page, 3);
    await page.fill('#Q-27 .follow-up textarea', 'نسخهٔ بازی آزمایشی');
    await page.check('#Q-27 .option [value=a]');
    await checkProgress(page, 3);
    await page.check('#Q-117 .option [value=c]');
    await page.fill('#text-Q-117', 'گزارش مستقل آزمایشی');
    await page.goto(offline + '#Q-63');
    await page.check('#Q-63 .follow-option [value=a]');
    await page.check('#Q-63 .follow-option [value=d]');
    await page.fill('#Q-63 .follow-up textarea', long);
    await page.goto(offline + '#Q-102');
    await page.check('#Q-102 .follow-option [value=b]');
    await page.check('#Q-102 .follow-option [value=e]');
    await page.goto(offline + '#Q-113');
    await page.fill('#Q-113 .follow-up textarea', 'توضیح مستقل بدون گزینه');
    await checkProgress(page, 7);
    await page.click('#files');
    const pending = page.waitForEvent('download');
    await page.click('#json');
    const { savedAt, ...backup } = JSON.parse(await readFile(await (await pending).path(), 'utf8'));
    assert.deepEqual(backup, JSON.parse(await storage(page)));
    const a = backup.answers;
    assert.deepEqual(a['Q-27'].picks, ['a']);
    assert.deepEqual(a['Q-27'].followUps.unsupportedGameVersion.picks, ['b']);
    assert.equal(a['Q-117'].text, 'گزارش مستقل آزمایشی');
    assert.deepEqual(a['Q-102'].followUps.partialBulkCompensation.picks, ['b', 'e']);
    assert.deepEqual(a['Q-113'].picks, []);
    assert.deepEqual(a['Q-113'].followUps.pendingMessageEligibility.picks, []);
    const fresh = await session(t, device);
    await fresh.goto(offline + '#requirements');
    assert.equal(await storage(fresh), null);
    await importAnswers(fresh, backup);
    await fresh.reload();
    await checkProgress(fresh, 7);
    assert.deepEqual(JSON.parse(await storage(fresh)), backup);
    const broken = structuredClone(backup);
    broken.answers['Q-102'].followUps.partialBulkCompensation.choices[0] += '!';
    await fresh.click('#files');
    await fresh.setInputFiles('#import', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(broken)) });
    await fresh.getByText(/پاسخ‌های فعلی حفظ شدند/).waitFor();
    assert.ok(await fresh.isHidden('#confirm'));
    await fresh.click('#close');
    assert.deepEqual(JSON.parse(await storage(fresh)), backup);
    await fresh.evaluate(() => { window.print = () => window.dispatchEvent(new Event('beforeprint')); });
    for (const [tag, team] of [['full', ''], ['design', 'گیم دیزاین'], ['support', 'پشتیبانی'], ['delivery', 'تیم اجرایی تحویل جوایز']]) {
      const expected = model.questions.filter(q => !team || q.audience.includes(team) || q.followUps?.some(f => f.audience.includes(team)));
      if (team) await fresh.selectOption('#team', team);
      assert.deepEqual(await ids(fresh, '#results-list .qid'), expected.map(q => q.id));
      await fresh.click('#files');
      await fresh.click(team ? '#print-view' : '#print');
      await fresh.emulateMedia({ media: 'print' });
      const paper = fresh.locator('#paper');
      assert.deepEqual(await paper.locator('.question .qid').allTextContents(), expected.map(q => q.id));
      const children = expected.flatMap(q => (q.followUps ?? []).filter(f => !f.showWhen)
        .map(f => ({ f, response: a[q.id]?.followUps?.[f.key] })));
      assert.deepEqual(await paper.locator('.follow-up h4').allTextContents(), children.map(x => x.f.text));
      assert.deepEqual(await paper.locator('.follow-option .print-check').allTextContents(),
        children.flatMap(({ f, response }) => Object.keys(f.options).map(k => response?.picks.includes(k) ? '☑' : '☐')));
      assert.deepEqual(await paper.locator('.follow-up .written').evaluateAll(nodes => nodes.map(n => n.lastChild.textContent)),
        children.map(x => x.response?.text).filter(Boolean));
      assert.doesNotMatch(await paper.textContent(), /پاسخ غیرفعال آزمایشی|reviewItem|placementReason|anchorText/);
      assert.ok((await paper.textContent()).includes(long));
      assert.equal(await paper.locator('input,textarea,select').count(), 0);
      assert.ok(await paper.locator('.table-frame').evaluateAll(nodes =>
        nodes.every(n => n.clientWidth > 0 && n.scrollWidth <= n.clientWidth + 1)));
      await fresh.pdf({ preferCSSPageSize: true, printBackground: true, path: 'test-results/' + device + '-additions-' + tag + '.pdf' });
      await fresh.emulateMedia({ media: 'screen' });
    }
    assert.deepEqual(JSON.parse(await storage(fresh)), backup);
    await fresh.click('#reset');
    await fresh.goto(offline + '#Q-102');
    await fresh.click('#Q-102 .follow-up .cardfoot button');
    await checkProgress(fresh, 6);
    const remaining = structuredClone(backup);
    delete remaining.answers['Q-102'];
    assert.deepEqual(JSON.parse(await storage(fresh)), remaining);
    await fresh.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [key, broken]);
    await fresh.reload();
    assert.match(await fresh.textContent('#save'), /ناسازگار/);
    await fresh.fill('#text-Q-102', 'تلاش برای ثبت');
    assert.deepEqual(JSON.parse(await storage(fresh)), broken);
  });

  test(device + ' | local server detects malformed content, retries, escapes markup and resolves ready references', async t => {
    const server = devServer();
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => server.close());
    const page = await session(t, device, true);
    let broken = true;
    const calls = [];
    await page.route('**/content/**', async route => {
      const path = route.request().url().split('/content/')[1];
      calls.push(path);
      if (path === model.sections[0].file && broken) return route.fulfill({ body: '{bad' });
      if (path === model.pages[1].file) {
        return route.fulfill({ body: model.pages[1].markdown + '\n\n> **نمونه** Q-03\n\n<script>window.injected=true</script>\n\n![external](https://example.invalid/x)' });
      }
      return route.continue();
    });
    await page.goto('http://127.0.0.1:' + server.address().port);
    await page.waitForSelector('.fault');
    assert.ok((await page.textContent('.fault')).includes(model.sections[0].file));
    broken = false;
    await page.click('.fault button');
    await page.waitForSelector('.decision');
    assert.equal(calls[0], 'manifest.json');
    assert.ok(calls.every(path => Object.hasOwn(model.files, path)));
    await page.click('.footer .primary');
    assert.equal(await page.textContent('main blockquote strong'), 'نمونه');
    assert.equal(await page.locator('main script,main img').count(), 0);
    assert.equal(await page.evaluate(() => window.injected), undefined);
    await page.click('main blockquote a');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'Q-03');
    await fits(page);
  });
}
