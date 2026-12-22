import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { validate } from '../tools/project.mjs';
import { loadContent } from '../src/content.js';
import { answeredCount, pack, verify } from '../src/answers.js';
import { makeFilter, clearFilters, latinDigits } from '../src/filters.js';

const model = await validate();
const fixture = JSON.parse(await readFile('tools/fixture-v1.json', 'utf8'));
const activeSections = ['3.1', '3.2', '3.3', '3.4', '3.5', '3.6', '3.7', '3.8', '3.9', '3.10', '3.11', '3.12', '3.13', '3.14', '3.15', '3.16'];
const notificationIds = ['Q-105', 'Q-106', 'Q-107', 'Q-108', 'Q-109', 'Q-110', 'Q-111', 'Q-112', 'Q-113'];
const notificationDesignIds = ['Q-105', 'Q-110', 'Q-111'];
const accessIds = ['Q-97', 'Q-98', 'Q-99', 'Q-100', 'Q-101', 'Q-102', 'Q-103', 'Q-104'];
const historyIds = ['Q-90', 'Q-91', 'Q-92', 'Q-93', 'Q-94', 'Q-95', 'Q-96', 'Q-119'];
const historyDesignIds = ['Q-90', 'Q-91', 'Q-92', 'Q-95'];
const missionIds = ['Q-82', 'Q-83', 'Q-84', 'Q-85', 'Q-86', 'Q-87', 'Q-88', 'Q-89'];
const analyticsIds = ['Q-73', 'Q-74', 'Q-75', 'Q-76', 'Q-77', 'Q-78', 'Q-79', 'Q-80', 'Q-81'];
const supportIds = ['Q-65', 'Q-66', 'Q-67', 'Q-68', 'Q-69', 'Q-70', 'Q-71', 'Q-72'];
const prizeIds = ['Q-56', 'Q-57', 'Q-58', 'Q-59', 'Q-60', 'Q-61', 'Q-62', 'Q-63', 'Q-64'];
const rankingIds = ['Q-42', 'Q-43', 'Q-44', 'Q-45', 'Q-46', 'Q-47'];
const scoringIds = ['Q-28', 'Q-29', 'Q-30', 'Q-31', 'Q-32', 'Q-33', 'Q-34'];

test('Inventory, approved pages and compatibility with the original HTML', async () => {
  const html = await readFile('reference/Campaign-RFI-FA.html', 'utf8');
  const db = JSON.parse(html.match(/id="rfi-data">([^]*?)<\/script>/)[1]);
  assert.deepEqual(model.stats, { confirmed: 2, questions: 117, options: 579, ready: 16, sectionCount: 16, plannedIds: 119 });
  assert.equal(model.project, db.project);
  for (const [i, original] of db.intro.decisions.entries()) {
    const decision = model.decisions[i];
    for (const field of ['id', 'quote', 'decision']) assert.equal(decision[field], original[field]);
    assert.equal(decision.options.split('\n').length, 3);
    assert.ok(decision.example.includes('اهمیت سؤال'));
  }
  const expectedIndex = structuredClone(db.index);
  expectedIndex[1][0] = model.ready.find(section => section.id === '3.2').title;
  expectedIndex[3][0] = model.ready.find(section => section.id === '3.4').title;
  assert.deepEqual(model.sections.map(s => [s.title, Number(s.from.slice(2)), Number(s.to.slice(2))]), expectedIndex);
  // Match the approved sources, allowing only line-ending differences between platforms.
  const approved = {
    'pages/01-overview.md': 'a01907d5445cb8d7949c6764a381773c60bf97693688d2a34fa38a77ab95116d',
    'pages/01-decisions.json': '45e0204981b4b8fbd5f9b78072063094ff8b58275e2a5eb978114ff25f2cdf6e',
    'pages/02-problem.md': '2c5c0f65993f1257095a5aedce157113b528c7a30134a8d8fda8cec0c4807a5a',
    'sections/03-01-campaign-management.json': 'dacd6221035fb668ecc9c3eea8c86d93d1505f9ff18213407591ac5893ec4a07',
    'sections/03-02-account-identity.json': '32996c9fb470f858d788f255b0e5e315b362754c96cf84b5f3883b064aa8c104',
    'sections/03-03-campaign-participation.json': 'c156ee6cec967d5d1349655b04cb295480b85cfe68e84d7030e7d03a7b5b912e',
    'sections/03-04-player-profile.json': '46c6ab0ec07a1ef14209684c7e184c09228041a08199cc64da10be90ceb5c932',
    'sections/03-05-game-integration.json': '80e6825fc9ec56b5816b8a7d3c874cc0d18f1214e66db59da15e61aa3e908f5f',
    'sections/03-06-scoring.json': '3de9d06a3d249d2d48b433f62ec54bfa333f6a5af30faa5d7f747d4eab65140b',
    'sections/03-07-anti-cheat-moderation.json': '51281e0dee17a1a5be41600469f54de35ade97770c9c00f387a679600d118967',
    'sections/03-08-leaderboard-ranking.json': 'da2037f497978581b7bce01577883e0b61fc8b351b1ec807c6f3e986f987838b',
    'sections/03-09-competition-finalization-winners.json': 'b29999ec712a60575f84e5ec3b52910412337bff86edb6ad1eae465b757eec4b',
    'sections/03-10-prize-management.json': 'd0d1c2af046d7dd168127e0bb63f815f3e87a5b80abd03ff2b1fdcd057c4871c',
    'sections/03-11-customer-support.json': 'c7f66c1e26c06ade0f10013aada7e62fb184f2c731ba2cf1ec1fdbc8df964f6f',
    'sections/03-12-analytics-reporting.json': 'cc85b31d1baa6986edfd6dc91e0904c62bfe5cb5f208a73de0835828fb906dce',
    'sections/03-13-mission-management.json': '9e01895f641839d2eeda04ba05c274044bca37ba32987d9f0d1c15696fe66b20',
    'sections/03-14-player-activity-score-history.json': '3340f7a7e9a2bacca883774ea3970fe5d7913963c09cfd1212204efb19611c50',
    'sections/03-15-administration-access-control.json': '16245e0a58574fc0afe8ef6fd4c37578ddfa6e8da0be5acdc5a9a9093b9f18ce',
    'sections/03-16-notifications-player-communication.json': 'b9b0e3145099cc8f348855bf0f204466209f1eb57c3f71dff81608ebb5f5902b'
  };
  for (const [file, digest] of Object.entries(approved)) {
    const text = model.files[file].replace(/\r\n/g, '\n');
    assert.equal(createHash('sha256').update(text).digest('hex'), digest, file);
  }
  const fonts = [...html.matchAll(/base64,([A-Za-z0-9+/=]+)\).*?font-weight:(\d+)/g)];
  assert.equal(fonts.length, 2);
  for (const [, data, weight] of fonts) {
    assert.equal(await readFile('assets/Rfi-' + weight + '.woff', 'base64'), data);
  }
  assert.ok(html.includes(await readFile('assets/OFL.txt', 'utf8')));
});

test('Campaign content keeps the original prompts and the exact legacy choice mapping', async () => {
  const html = await readFile('reference/Campaign-RFI-FA.html', 'utf8');
  const old = JSON.parse(html.match(/id="rfi-data">([^]*?)<\/script>/)[1]).sections[0];
  const section = model.ready[0];
  for (const field of ['id', 'title', 'description', 'confirmed', 'assumptions']) {
    assert.deepEqual(section[field], old[field]);
  }
  assert.ok(section.notes[0].text.startsWith('پاسخ به Q-05 و Q-06 مشخص می‌کند که آیا تیم مارکتینگ برای مدیریت و انتشار محتوای کمپین به امکانات مستقلی نیاز دارد.'));
  assert.equal(section.notes[0].text.split('•').length - 1, 8);
  assert.equal(section.notes[1].rows.length, 10);
  for (const [i, q] of section.questions.slice(0, old.questions.length).entries()) {
    const previous = old.questions[i];
    for (const field of Object.keys(previous)) {
      if (q.id === 'Q-04' && ['type', 'options', 'placeholder'].includes(field)) continue;
      if (q.id === 'Q-07' && field === 'placeholder') continue;
      assert.deepEqual(q[field], previous[field]);
    }
  }
  const periods = section.questions[1];
  assert.equal(periods.type, 'multi');
  assert.deepEqual(Object.keys(periods.options), ['b', 'a', 'c']);
  assert.deepEqual(periods.legacyChoices, [
    { key: 'a', label: old.questions[1].options.a, mapsTo: ['a'] },
    { key: 'd', label: old.questions[1].options.d, mapsTo: ['b', 'a', 'c'] }
  ]);
});

test('schema 1 round trip, independent flags, whitespace and shared team filters', () => {
  const state = verify(model, fixture);
  assert.deepEqual(pack(model, state), { ...fixture, sections: activeSections });
  assert.equal(answeredCount(model.questions, state), 3);
  state.answers['Q-04'] = { picks: [], text: '    \n ', check: false };
  const filter = makeFilter(model);
  const ids = filters => filter(model.questions, { ...clearFilters(), ...filters }, state).map(q => q.id);
  assert.deepEqual(ids({ section: '3.1', team: 'گیم دیزاین' }), ['Q-03', 'Q-04', 'Q-06', 'Q-114']);
  assert.deepEqual(ids({ section: '3.10', team: 'گیم دیزاین' }), ['Q-57', 'Q-61']);
  assert.deepEqual(ids({ section: '3.10' }), prizeIds);
  assert.deepEqual(ids({ section: '3.11' }), supportIds);
  assert.deepEqual(ids({ section: '3.12' }), analyticsIds);
  assert.deepEqual(ids({ section: '3.13' }), missionIds);
  assert.deepEqual(ids({ section: '3.14' }), historyIds);
  assert.deepEqual(ids({ section: '3.15' }), accessIds);
  assert.deepEqual(ids({ section: '3.16' }), notificationIds);
  assert.deepEqual(ids({ section: '3.11', team: 'مدیریت فنی' }), ['Q-69']);
  assert.deepEqual(ids({ team: 'گیم دیزاین' }), [
    'Q-03', 'Q-04', 'Q-06', 'Q-114', 'Q-09', 'Q-13', 'Q-15', 'Q-16', 'Q-17', 'Q-116', 'Q-18', 'Q-19', 'Q-20', 'Q-22',
    'Q-23', 'Q-24', 'Q-25', 'Q-26', 'Q-27', 'Q-117', ...scoringIds, 'Q-35', 'Q-36', 'Q-37', 'Q-38', 'Q-40', ...rankingIds,
    'Q-48', 'Q-49', 'Q-51', 'Q-52', 'Q-57', 'Q-61', 'Q-78', ...missionIds, ...historyDesignIds, ...notificationDesignIds
  ]);
  assert.deepEqual(ids({ status: 'empty' }), [
    'Q-04', 'Q-05', 'Q-114', 'Q-08', 'Q-09', 'Q-10', 'Q-11', 'Q-12', 'Q-115', 'Q-13', 'Q-14', 'Q-15', 'Q-16', 'Q-17', 'Q-116',
    'Q-18', 'Q-19', 'Q-20', 'Q-21', 'Q-22', 'Q-23', 'Q-24', 'Q-25', 'Q-26', 'Q-27', 'Q-117', ...scoringIds,
    'Q-35', 'Q-36', 'Q-37', 'Q-38', 'Q-39', 'Q-40', 'Q-41', ...rankingIds,
    'Q-48', 'Q-49', 'Q-50', 'Q-51', 'Q-52', 'Q-53', 'Q-54', 'Q-55', 'Q-118', ...prizeIds, ...supportIds, ...analyticsIds, ...missionIds, ...historyIds, ...accessIds, ...notificationIds
  ]);
  assert.deepEqual(ids({ status: 'filled' }), ['Q-03', 'Q-06', 'Q-07']);
  assert.deepEqual(ids({ status: 'flag' }), ['Q-05']);
  assert.deepEqual(ids({ search: 'مديريت و انتشار محتواي كمپين' }), ['Q-05', 'Q-06']);
  assert.deepEqual(ids({ search: 'q-۰۴' }), ['Q-04', 'Q-16']);
  assert.deepEqual(ids({ search: 'q-08' }), ['Q-08']);
  assert.deepEqual(ids({ search: 'q-13' }), ['Q-09', 'Q-13', 'Q-116']);
  assert.deepEqual(ids({ search: 'q-18' }), ['Q-18', 'Q-22', 'Q-40']);
  assert.deepEqual(ids({ search: 'q-23' }), ['Q-23']);
  assert.deepEqual(ids({ search: 'q-28' }), ['Q-24', 'Q-28']);
  assert.deepEqual(ids({ search: '۱۰٬۰۰۱' }), ['Q-29']);
  assert.deepEqual(ids({ search: '۱۶۶٫۶۷' }), ['Q-30']);
  assert.deepEqual(ids({ search: 'q-35' }), ['Q-115', 'Q-35']);
  assert.deepEqual(ids({ search: 'Auto Clicker' }), ['Q-35']);
  assert.deepEqual(ids({ search: 'Player Activity History' }), ['Q-38', 'Q-39', 'Q-40', 'Q-41']);
  assert.deepEqual(ids({ search: 'q-42' }), ['Q-116', 'Q-42']);
  assert.deepEqual(ids({ search: '۱۰:۱۵', section: '3.8' }), ['Q-43']);
  assert.deepEqual(ids({ search: '۱۰:۱۵' }), [
    'Q-22', 'Q-29', 'Q-34', 'Q-39', 'Q-41', 'Q-43', 'Q-53', 'Q-55', 'Q-57', 'Q-66', 'Q-68', 'Q-69', 'Q-70',
    'Q-90', 'Q-91', 'Q-92', 'Q-93', 'Q-95', 'Q-96'
  ]);
  assert.deepEqual(ids({ search: '۱۲٬۵۴۰' }), ['Q-46']);
  assert.deepEqual(ids({ search: 'First Achieved' }), ['Q-28', 'Q-32', 'Q-43', 'Q-44', 'Q-45']);
  assert.deepEqual(ids({ search: 'q-48' }), ['Q-114', 'Q-48', 'Q-50', 'Q-87']);
  assert.deepEqual(ids({ search: '۲۳:۵۸' }), ['Q-48']);
  assert.deepEqual(ids({ search: '۰۰:۰۳' }), ['Q-48']);
  assert.deepEqual(ids({ search: 'DarkKnight' }), ['Q-19', 'Q-21', 'Q-55']);
  assert.deepEqual(ids({ search: 'q-56' }), ['Q-56']);
  assert.deepEqual(ids({ search: 'Reassigned' }), ['Q-63']);
  assert.deepEqual(ids({ search: '−۲۰۰', section: '3.10' }), ['Q-57']);
  assert.deepEqual(ids({ search: '−۲۰۰', section: '3.11' }), ['Q-66', 'Q-68', 'Q-69', 'Q-70']);
  assert.deepEqual(ids({ search: 'q-65' }), ['Q-40', 'Q-65']);
  assert.deepEqual(ids({ search: 'q-66' }), ['Q-66']);
  assert.deepEqual(ids({ search: 'Player Report' }), ['Q-66']);
  assert.deepEqual(ids({ search: 'q-73' }), ['Q-116', 'Q-73', 'Q-74', 'Q-76']);
  assert.deepEqual(ids({ search: 'TR-C1' }), ['Q-76']);
  assert.deepEqual(ids({ search: '0912***1234' }), ['Q-10', 'Q-73', 'Q-74', 'Q-75', 'Q-76', 'Q-77', 'Q-80', 'Q-81', 'Q-101']);
  assert.deepEqual(ids({ search: 'Revenue' }), ['Q-73']);
  assert.deepEqual(ids({ search: 'q-82' }), ['Q-24', 'Q-26', 'Q-27', 'Q-28', 'Q-33', 'Q-34', 'Q-36', 'Q-82', 'Q-83', 'Q-84']);
  assert.deepEqual(ids({ search: '70/100' }), ['Q-82']);
  assert.deepEqual(ids({ search: 'بالاتر از ۵۰۰۰' }), ['Q-84']);
  assert.deepEqual(ids({ search: 'Pending Verification' }), ['Q-89']);
  assert.deepEqual(ids({ search: 'q-90' }), [
    'Q-24', 'Q-30', 'Q-36', 'Q-41', 'Q-53', 'Q-55', 'Q-68', 'Q-72', 'Q-78', 'Q-79', 'Q-83', ...historyIds.slice(0, 7)
  ]);
  assert.deepEqual(ids({ search: 'Best Score' }), ['Q-84', 'Q-93']);
  assert.deepEqual(ids({ search: '−۲۰۰', section: '3.14' }), ['Q-95']);
  assert.deepEqual(ids({ search: 'q-97' }), ['Q-05', 'Q-97']);
  assert.deepEqual(ids({ search: 'Ticket-1254' }), ['Q-103']);
  assert.deepEqual(ids({ search: 'q-105' }), ['Q-114', 'Q-105']);
  assert.deepEqual(ids({ search: 'q-۱۱' }), ['Q-08', 'Q-09', 'Q-10', 'Q-11', 'Q-12']);
  assert.deepEqual(ids({ search: 'q-11', section: '3.16' }), []);
  assert.deepEqual(ids({ search: 'q-۱۱۳', section: '3.16' }), ['Q-105', 'Q-106', 'Q-107', 'Q-109', 'Q-113']);
  assert.deepEqual(ids({ search: 'q-114' }), ['Q-114']);
  assert.deepEqual(ids({ search: 'q-120' }), []);
  assert.deepEqual(ids({ search: 'WebView' }), ['Q-23']);
  assert.deepEqual(ids({ search: 'مرجع و مدرک', section: '3.5' }), ['Q-24', 'Q-26']);
  assert.deepEqual(ids({ search: 'مرجع و مدرک' }), ['Q-24', 'Q-26', 'Q-36', 'Q-37']);
  assert.deepEqual(ids({ search: 'AliKing' }), ['Q-19']);
  assert.deepEqual(ids({ search: 'Personal Dashboard' }), ['Q-18', 'Q-22']);
  assert.deepEqual(ids({ search: '۳۰ فروردین' }), ['Q-04', 'Q-16', 'Q-48', 'Q-49', 'Q-50', 'Q-51', 'Q-53', 'Q-54']);
  assert.deepEqual(ids({ search: '۳۰ فروردین', section: '3.1' }), ['Q-04']);
  assert.deepEqual(ids({ search: 'هنوز مشخص نیست' }), ['Q-06']);
  assert.deepEqual(ids({ search: 'قوانین جدید فقط روی فعالیت‌های آینده' }), ['Q-07']);
  assert.deepEqual(ids({ search: 'تمامی موارد بالا' }), []);
  assert.deepEqual(ids({ search: 'contentResponsibilities' }), []);
  assert.deepEqual(ids({ search: 'Scheduled' }), ['Q-03', 'Q-04', 'Q-05', 'Q-07']);
});

test('Ranking examples keep the five-player comparison separate from the two-player tie', () => {
  const [, ranks, criteria, prizes] = model.ready.find(s => s.id === '3.8').questions;
  assert.deepEqual(ranks.table.rows, [
    ['علی', '۱۰۰۰', '۱۰:۰۰'], ['رضا', '۹۰۰', '۱۰:۱۵'], ['محمد', '۹۰۰', '۱۰:۳۰'],
    ['سارا', '۹۰۰', '۱۰:۴۵'], ['مریم', '۸۰۰', '۱۱:۰۰']
  ]);
  assert.deepEqual(ranks.supplement.rows.map(row => row.slice(0, 2)), ranks.table.rows.map(row => row.slice(0, 2)));
  const columns = [2, 3, 4].map(i => ranks.supplement.rows.map(row => row[i]));
  assert.deepEqual(columns, [['۱', '۲', '۲', '۲', '۵'], ['۱', '۲', '۲', '۲', '۳'], ['۱', '۲', '۳', '۴', '۵']]);
  assert.deepEqual(columns.map(values => values.filter(rank => ['۱', '۲', '۳'].includes(rank)).length), [4, 5, 3]);
  assert.deepEqual(criteria.supplement.headers, ['مشخصات', 'علی', 'رضا']);
  assert.deepEqual(criteria.supplement.rows.map(row => row.slice(1)), [
    ['۱۰۰۰', '۱۰۰۰'], ['۱۰:۰۰', '۱۱:۰۰'], ['۱۰', '۱۵'], ['۲', '۴']
  ]);
  assert.deepEqual(prizes.table.rows, [['۱ تا ۹', '۹ نفر', 'بیشتر از ۵۰۰۰'], ['۱۰ مشترک', '۵ نفر', '۵۰۰۰']]);
  assert.match(prizes.context, /۱۴ بازیکن.*۱۰ جایزه.*یک جایزه باقی/);
  assert.match(prizes.supplement.text, /۴ جایزهٔ دیگر/);
});

test('Finalization keeps the independent dates, points, disqualification and prize examples', () => {
  const { questions, notes } = model.ready.find(s => s.id === '3.9');
  const [end, claim, review, , ranks] = questions;
  assert.match(end.example, /۲۴:۰۰.*۲۳:۵۸.*۰۰:۰۳/);
  assert.match(end.context, /آفلاین/);
  assert.match(model.questions.find(q => q.id === 'Q-34').example, /۱۰۰ امتیاز/);
  assert.match(claim.example, /۵۰۰ امتیاز/);
  assert.match(review.example, /۲۰ نفر اول.*دو روز.*نتایج رسمی در هفدهم فروردین/);
  assert.deepEqual(notes[0].rows.map(row => row.slice(0, 2)), [
    ['۱ فروردین', 'شروع رقابت'], ['۱۵ فروردین', 'پایان رقابت'], ['۱۶ فروردین', 'بررسی نتایج'],
    ['۱۷ فروردین', 'انتشار نتایج اولیه'], ['۱۹ فروردین', 'نهایی‌سازی'],
    ['۲۰ فروردین', 'اعلام برندگان'], ['۳۰ فروردین', 'پایان کمپین']
  ]);
  assert.match(notes[1].text, /DarkKnight.*۵۰۰۰.*رتبهٔ اول/);
  assert.deepEqual(ranks.table.rows, [
    ['علی', '۱', '۱', '۱'], ['رضا', '۲', 'حذف', 'رد صلاحیت'], ['محمد', '۳', '۲', '۳'], ['سارا', '۴', '۳', '۴']
  ]);
  assert.deepEqual(notes[2].rows.slice(2), [
    ['محمد', '۳', 'برنده اصلی', 'عدم پاسخگویی'], ['سارا', '۴', 'نفر ذخیره', 'در انتظار تعیین تکلیف']
  ]);
});

test('Prize examples keep rank ranges, service levels, sample identity and signed score history', () => {
  const { questions, notes } = model.ready.find(s => s.id === '3.10');
  const [, rules, , info, , , replacement, tracking] = questions;
  assert.deepEqual(questions.map(q => q.id), prizeIds);
  assert.deepEqual(rules.table.rows.map(row => row[0]), Object.values(rules.options));
  assert.match(rules.example, /نفر اول کنسول.*۲ تا ۱۰ هدفون/);
  assert.match(rules.table.rows[2][1], /بیش از ۵۰۰۰/);
  assert.match(rules.table.rows[3][1], /۱۰۰ نفر برتر، ۱۰ برنده/);
  assert.match(rules.table.rows[4][1], /سه نفر اول جایزه قطعی/);
  assert.equal(info.table.rows.length, 7);
  assert.deepEqual(replacement.supplement.rows.slice(2), [
    ['محمد', '۳', 'اصلی', 'پاسخ نداده است'], ['سارا', '۴', 'ذخیره', 'در انتظار تصمیم جایگزینی']
  ]);
  assert.deepEqual(tracking.table.rows.map(row => row[0]), [
    'Winner Selected', 'Awaiting Information', 'Under Verification', 'Approved', 'Rejected',
    'Ready to Ship', 'Shipped', 'Delivered', 'Expired', 'Reassigned'
  ]);
  const [levels, identity, history] = notes;
  assert.equal(levels.rows.length, 11);
  for (const [i, included] of [3, 7, 11].entries()) {
    assert.deepEqual(levels.rows.map(row => row[i + 1]), levels.rows.map((_, n) => n < included ? '✅' : '—'));
  }
  assert.deepEqual(identity.rows[0], ['شناسه حساب', '1001']);
  assert.equal(identity.rows.length, 7);
  assert.deepEqual(history.rows.map(row => row[0]), ['۱۰:۰۰', '۱۰:۱۵', '۱۰:۲۰', '۱۱:۰۰', '۱۲:۰۰', '۱۳:۰۰']);
  assert.deepEqual(history.rows.map(row => row[1]), ['A', 'B', 'A', 'C', 'C', '—']);
  const changes = history.rows.map(row => row[3]);
  assert.deepEqual(changes, ['+۱۰۰', '+۵۰', '۰', '+۲۰۰', '−۲۰۰', '+۵۰']);
  assert.equal(changes.reduce((total, value) => total + Number(latinDigits(value).replace('−', '-')), 0), 200);
});

test('Support keeps both sets of ten choices, the conditional service levels and its own score example', () => {
  const { questions, notes } = model.ready.find(s => s.id === '3.11');
  assert.deepEqual(questions.map(q => q.id), supportIds);
  const [, types, , access, corrections, review] = questions;
  for (const q of [types, access]) {
    assert.deepEqual(Object.keys(q.options), [...'abcdefghij']);
    assert.deepEqual(q.table.rows.map(row => row[0]), Object.values(q.options));
  }
  assert.deepEqual(Object.values(types.options), [
    'Account', 'Account Linking', 'Campaign Participation', 'Mission', 'Scoring',
    'Leaderboard', 'Anti-Cheat', 'Player Report', 'Profile', 'Prize'
  ]);
  assert.equal(access.options.j, 'اقدامات مدیریتی');
  assert.match(access.example, /۵۰۰ امتیاز از بازی B/);
  assert.match(corrections.example, /اختلال سرویس، ۵۰۰ امتیاز/);
  assert.match(review.example, /۱۰۰ مرحله.*۷۰ مرحله/);
  const [tools, levels, history] = notes;
  assert.deepEqual(tools.text.split('۲. Support Tools').map(part => part.split('•').length - 1), [6, 7]);
  assert.ok(tools.text.includes('ثبت و پیگیری درخواست بازیکن و دسترسی کارشناس به ابزارهای بررسی و رفع مشکل، دو نیاز جداگانه‌اند.'));
  assert.ok(levels.text.includes('اگر سامانهٔ پشتیبانی موجود نیازهای ارتباطی کمپین را پوشش دهد، سطح دوم برای نسخهٔ اولیه پیشنهاد می‌شود.'));
  assert.equal(levels.rows.length, 11);
  for (const [i, included] of [4, 7, 11].entries()) {
    assert.deepEqual(levels.rows.map(row => row[i + 1]), levels.rows.map((_, n) => n < included ? '✅' : '—'));
  }
  const prizeHistory = model.ready.find(s => s.id === '3.10').notes[2];
  assert.equal(history.title, prizeHistory.title);
  assert.notEqual(history.text, prizeHistory.text);
  assert.notDeepEqual(history.refs, prizeHistory.refs);
  assert.deepEqual(history.rows, prizeHistory.rows);
  assert.equal(prizeHistory.text.split('•').length - 1, 6);
  assert.match(prizeHistory.text, /بررسی صلاحیت برنده پیش از تخصیص جایزه/);
  assert.match(history.text, /بازیکن به امتیاز نهایی خود اعتراض کرده است/);
  assert.ok(history.text.includes('نمایش پروفایل، محاسبهٔ امتیاز، بررسی تخلف، تأیید برندگان، پشتیبانی و تحلیل داده'));
  const changes = history.rows.map(row => row[3]);
  assert.deepEqual(changes, ['+۱۰۰', '+۵۰', '۰', '+۲۰۰', '−۲۰۰', '+۵۰']);
  assert.equal(changes.reduce((sum, change) => sum + Number(latinDigits(change).replace('−', '-')), 0), 200);
});

test('Analytics preserves distinct purchase examples, game and player pairs, and proposed responsibility levels', () => {
  const { questions, notes } = model.ready.find(s => s.id === '3.12');
  assert.deepEqual(questions.map(q => q.id), analyticsIds);
  const [reports, purchases, , identity, , events] = questions;
  for (const q of [reports, events]) assert.deepEqual(q.table.rows.map(row => row[0]), Object.values(q.options));
  assert.deepEqual([reports.options.a, reports.options.k, reports.options.l], ['Registration', 'Revenue', 'Winners']);
  assert.deepEqual([events.options.a, events.options.k], ['Campaign Discovery', 'Payment']);
  assert.deepEqual(purchases.table.rows, [
    ['A', '12345', '۲۰ میلیون تومان'], ['B', '78910', '۵ میلیون تومان'],
    ['C', '45678', 'بدون خرید'], ['مجموع', '—', '۲۵ میلیون تومان']
  ]);
  const [, accounts, payments, history, report, levels] = notes;
  assert.deepEqual(notes.map(note => note.rows.length), [13, 3, 3, 3, 6, 10]);
  const pairs = [['A', 'A-123'], ['B', 'B-456'], ['C', 'C-789']];
  assert.deepEqual(accounts.rows, pairs.map(pair => ['1001', '0912***1234', ...pair]));
  assert.deepEqual(identity.supplement.rows, accounts.rows.map((row, i) => [...row, ['TR-A1', 'TR-B1', 'TR-C1'][i]]));
  assert.match(identity.supplement.text, /بازی C شناسهٔ ترکر در دسترس نباشد/);
  for (const source of [payments, history]) assert.deepEqual(source.rows.map(row => row.slice(0, 2)), pairs);
  assert.deepEqual(payments.rows.map(row => row[2]), ['۲۰ میلیون تومان', '۵ میلیون تومان', 'صفر']);
  assert.deepEqual(history.rows.map(row => row[2]), ['۳ سال', '۲ ماه', '۵ روز']);
  assert.equal(report.rows[2][1], '۲۵ میلیون تومان');
  assert.match(report.text, /۲۵ میلیون تومان جمع خریدهای معلوم در A و B.*نامعلوم/);
  assert.equal(report.text.split('•').length - 1, 6);
  for (const [i, included] of [3, 5, 10].entries()) {
    assert.deepEqual(levels.rows.map(row => row[i + 1]), levels.rows.map((_, n) => n < included ? '✅' : '—'));
  }
});

test('Mission examples distinguish progress, scores, claim status and the three responsibility models', () => {
  const { questions, notes } = model.ready.find(s => s.id === '3.13');
  assert.deepEqual(questions.map(q => q.id), missionIds);
  const [definition, tracking, kinds, , levels, limits, , display] = questions;
  assert.deepEqual(definition.table.rows, [
    ['نوروز', 'از بین بردن ۱۰۰ دشمن', '۵۰'], ['تابستان', 'از بین بردن ۵۰۰ دشمن', '۲۰۰'], ['یلدا', 'از بین بردن ۱۰۰۰ دشمن', '۴۰۰']
  ]);
  assert.deepEqual(definition.supplement.rows.slice(1, 3).map(row => row.slice(3)),
    [['۵/۵', 'آماده دریافت'], ['۱۰/۱۰', 'دریافت شده']]);
  assert.deepEqual(tracking.table.rows.map(row => row[0]), [...Array(5).fill('الف ـ بازی‌محور'), ...Array(6).fill('ب ـ کمپین‌محور')]);
  assert.equal(tracking.supplement.rows.length, 5);
  for (const q of [kinds, limits]) assert.deepEqual(q.table.rows.map(row => row[0]), Object.values(q.options));
  assert.equal(kinds.table.rows[2][1], 'کسب رکورد بالاتر از ۵۰۰۰');
  assert.deepEqual([kinds.options.k, kinds.options.l], ['مشترک بین بازی‌ها', 'مبتنی بر تنوع بازی']);
  const targets = levels.table.rows.map(row => Number(latinDigits(row[0]).match(/\d+/)[0]));
  const points = levels.table.rows.map(row => Number(latinDigits(row[1])));
  assert.deepEqual(targets, [10, 50, 100]);
  assert.deepEqual(points, [20, 100, 250]);
  assert.equal(points.reduce((sum, n) => sum + n), 370);
  assert.equal(targets.reduce((sum, n) => sum + n), 160);
  assert.match(limits.example, /۸ مورد از ۱۰ مرحله/);
  assert.match(limits.table.rows[1][1], /۵ مرحله/);
  assert.match(limits.table.rows[4][1], /۶ ساعت/);
  assert.deepEqual(display.table.rows.map(row => row[0]), [
    'Locked', 'Available', 'In Progress', 'Completed', 'Pending Verification', 'Claimable', 'Claimed', 'Expired', 'Rejected'
  ]);
  const [models, matches, serverless, activities] = notes;
  assert.equal(models.rows.length, 10);
  assert.deepEqual(matches.rows.map(row => row.slice(1)), [['۲۰', '۲۰'], ['۳۵', '۵۵'], ['۴۰', '۹۵'], ['۱۵', '۱۱۰']]);
  assert.match(matches.text, /۱۰ مورد اضافه/);
  assert.deepEqual(serverless.text.split('مسئولیت سرویس کمپین').map(part => part.split('•').length - 1), [4, 8]);
  assert.match(serverless.text, /شمارش پیشرفت در سرور کمپین به‌تنهایی صحت گزارش بازی را تضمین نمی‌کند/);
  assert.deepEqual(activities.rows.at(-1), ['تکمیل مرحله بدون آسیب', 'نیازمند توسعه', 'خیر', 'نامشخص']);
});

test('Player history preserves the four matches, separate score examples and qualified retention levels', () => {
  const { questions, notes } = model.ready.find(s => s.id === '3.14');
  assert.deepEqual(questions.map(q => q.id), historyIds);
  const [detail, unscored, links, corrections, rank, player, retention] = questions;
  assert.deepEqual(detail.table.rows, model.ready.find(s => s.id === '3.13').notes[1].rows);
  assert.match(detail.example, /۱۰۰ دشمن به ارزش ۵۰ امتیاز/);
  assert.equal(unscored.context.split('•').length - 1, 6);
  assert.equal(rank.context.split('•').length - 1, 5);
  const scores = links.table.rows.map(row => Number(latinDigits(row[2])));
  assert.deepEqual(scores, [20, 100, 150, 270]);
  assert.equal(scores[0] + scores[1] + scores[2], scores[3]);
  assert.deepEqual(corrections.supplement.rows, [
    ['۱۲۰۰', 'معتبر'], ['۱۵۰۰', 'معتبر'], ['۲۰۰۰', 'ابطال‌شده به دلیل تخلف']
  ]);
  assert.match(corrections.supplement.text, /۵۰۰ واحد کاهش/);
  assert.match(rank.example, /ساعت ۱۸.*۵۰۰۰.*رتبه سوم.*رتبه ۲۵.*۴۵۰۰/);
  const changes = player.table.rows.map(row => row[3]);
  assert.deepEqual(changes, ['+۱۰۰', '+۵۰', '+۲۰۰', '−۲۰۰', '+۵۰']);
  assert.equal(changes.reduce((sum, n) => sum + Number(latinDigits(n).replace('−', '-')), 0), 200);
  assert.deepEqual(Object.values(retention.options), retention.table.rows.map(row => row[0]));
  const [types, timeline, boundaries, levels] = notes;
  assert.deepEqual(types.rows.map(row => row[0]), ['Activity History', 'Mission History', 'Score History', 'Admin Action History']);
  assert.deepEqual(timeline.rows, [
    ['۱۰:۰۰', 'Activity', 'کشتن ۴۰ دشمن'], ['۱۰:۱۵', 'Activity', 'کشتن ۶۰ دشمن'],
    ['۱۰:۱۵', 'Mission', 'تکمیل مأموریت ۱۰۰ دشمن'], ['۱۰:۱۶', 'Score', 'دریافت ۵۰ امتیاز'],
    ['۱۲:۰۰', 'Admin Action', 'تأیید تخلف توسط ادمین'], ['۱۲:۰۰', 'Score', 'کسر ۵۰ امتیاز']
  ]);
  assert.deepEqual(new Set(boundaries.rows.flatMap(row => row.slice(1))), new Set(['✓', '—', 'حسب نیاز']));
  assert.deepEqual([1, 2, 3].map(i => levels.rows.filter(row => row[i] === '✅').length), [3, 7, 10]);
  assert.deepEqual(levels.rows[7], ['جزئیات تمامی فعالیت‌های مرتبط', '—', 'محدود', '✅']);
});

test('ID search keeps complete references in questions and free text across the 99/100 boundary', () => {
  const filter = makeFilter(model);
  const answers = { 'Q-03': { text: 'پاسخ Q-۱۰۱' }, 'Q-04': { text: 'مطابق Q-10' } };
  const ids = search => filter(model.questions, { ...clearFilters(), search }, { answers }).map(q => q.id);
  assert.deepEqual(ids('q-۱۰'), ['Q-04', 'Q-10', 'Q-115', 'Q-67', 'Q-76', 'Q-119']);
  assert.deepEqual(ids('Q-101'), ['Q-03', 'Q-119', 'Q-101']);
  assert.deepEqual(ids('q١٠٤'), ['Q-104']);
  assert.deepEqual(ids('Q-100').filter(id => accessIds.includes(id)), accessIds);
});

test('Administration keeps role examples, sensitive actions, audit records and permission matrices separate', () => {
  const { questions, notes } = model.ready.find(s => s.id === '3.15');
  assert.deepEqual(questions.map(q => q.id), accessIds);
  assert.deepEqual(questions.filter(q => q.type === 'single').map(q => q.id), ['Q-97', 'Q-99', 'Q-104']);
  assert.equal(questions.filter(q => q.type === 'multi').length, 5);
  const [, roles, scope, approvals, privacy, bulk, audit] = questions;
  assert.equal(roles.table.rows[0][0], 'Super Admin');
  assert.equal(roles.table.rows.at(-1)[0], 'Game Admin');
  assert.deepEqual(scope.supplement.rows.map(row => row[1]), ['✅', '✅', '✅', '—', 'محدود', '—']);
  assert.equal(approvals.context.split('•').length - 1, 9);
  assert.match(approvals.example, /۱۰۰۰.*رتبه ۱۵.*رتبه ۳.*جایزه/);
  assert.deepEqual(privacy.table.rows[2], ['شماره موبایل', '0912***1234', 'محدود', 'کامل برای برندگان']);
  assert.equal(bulk.context.split('•').length - 1, 7);
  assert.match(bulk.example, /۵۰۰۰ بازیکن/);
  assert.match(audit.text, /Audit History/);
  assert.deepEqual(audit.table.rows.slice(3, 8).map(row => row[1]), ['1001', '۴۵۰۰', '۵۰۰۰', 'جبران امتیاز ثبت‌نشده', 'Ticket-1254']);
  const [capabilities, matrix, levels] = notes;
  assert.deepEqual(capabilities.rows.map(row => latinDigits(row[0]).split(' ')[0]), activeSections.slice(0, 14).map(id => id + '.'));
  assert.deepEqual(matrix.rows[5], ['اصلاح امتیاز', '—', 'درخواست', 'درخواست', '—', 'تأیید']);
  assert.deepEqual(matrix.rows[9], ['مدیریت وضعیت جوایز', '✅', 'مشاهده', '—', '—', '✅']);
  assert.deepEqual([1, 2, 3].map(i => levels.rows.filter(row => row[i] === '✅').length), [5, 9, 12]);
  assert.deepEqual(levels.rows.slice(-2).map(row => row[2]), ['محدود', 'محدود']);
});

test('All sixteen sections cover the planned IDs once, with only the two decisions excluded from progress', () => {
  assert.deepEqual(model.sections.map(s => s.id), activeSections);
  assert.deepEqual(model.ready.map(s => s.id), activeSections);
  assert.deepEqual(model.decisions.map(d => d.id), ['Q-01', 'Q-02']);
  const extra = new Map([['Q-07', 'Q-114'], ['Q-12', 'Q-115'], ['Q-17', 'Q-116'], ['Q-27', 'Q-117'], ['Q-55', 'Q-118'], ['Q-96', 'Q-119']]);
  const expected = Array.from({ length: 111 }, (_, i) => 'Q-' + String(i + 3).padStart(2, '0'))
    .flatMap(id => extra.has(id) ? [id, extra.get(id)] : [id]);
  assert.deepEqual(model.questions.map(q => q.id), expected);
  const state = { name: '', team: '', answers: {} };
  for (const [i, section] of model.ready.entries()) {
    const entry = model.sections[i];
    assert.equal(entry.status, 'ready');
    assert.equal(section.questions[0].id, entry.from);
    assert.deepEqual(entry.extraIds ?? [], extra.has(entry.to) ? [extra.get(entry.to)] : []);
    assert.equal(section.questions.at(-1 - (entry.extraIds?.length ?? 0)).id, entry.to);
    assert.equal(section.questions.at(-1).id, extra.get(entry.to) ?? entry.to);
    for (const q of section.questions) {
      state.answers[q.id] = { picks: [Object.keys(q.options).at(-1)], text: q.id, check: false };
    }
  }
  const saved = pack(model, state);
  assert.deepEqual(Object.keys(saved.answers), expected);
  assert.equal(answeredCount(model.questions, state), 117);
  assert.deepEqual(verify(model, saved), state);
});

test('Notification options, examples, statuses and suggested service levels match the approved data', () => {
  const { questions, notes } = model.ready.find(s => s.id === '3.16');
  assert.deepEqual(questions.map(q => q.id), notificationIds);
  assert.deepEqual(questions.filter(q => q.type === 'single').map(q => q.id), ['Q-107', 'Q-109']);
  assert.equal(questions.filter(q => q.type === 'multi').length, 7);
  assert.equal(questions.reduce((sum, q) => sum + Object.keys(q.options).length, 0), 54);
  const [events, channels, owner, groups, games, inbox, destinations, delivery] = questions;
  assert.deepEqual(Object.keys(events.options), [...'abcdefghijklmno']);
  for (const q of [events, channels]) assert.deepEqual(Object.values(q.options), q.table.rows.map(row => row[0]));
  assert.deepEqual(Object.values(events.options).slice(6, 8), ['رتبه‌بندی', 'تغییر رتبه']);
  assert.deepEqual(Object.values(events.options).slice(-4), ['اعلام نتایج', 'برنده شدن', 'پیگیری جایزه', 'تحویل جایزه']);
  assert.equal(owner.example.split('•').length - 1, 3);
  assert.equal(groups.context.split('•').length - 1, 9);
  assert.match(groups.example, /بازی B، صد امتیاز/);
  assert.match(games.supplement.text, /بازی B.*بازی A/);
  assert.deepEqual(inbox.table.rows.map(row => row[1]), ['خوانده شده', 'خوانده نشده', 'نیازمند اقدام']);
  assert.equal(destinations.table.rows.at(-1)[1], 'صفحه درخواست پشتیبانی');
  assert.equal(new Set(Object.values(delivery.options)).size, 7);
  const [types, process, levels] = notes;
  assert.deepEqual(types.rows.map(r => r[0]), ['Authentication', 'Operational', 'Engagement', 'Marketing']);
  assert.match(process.text, /۲۴ ساعت.*۱۰۰ امتیاز.*۹۰ امتیاز.*۱۱۰ امتیاز/s);
  assert.deepEqual([1, 2, 3].map(i => levels.rows.filter(r => r[i] === '✅').length), [2, 6, 11]);
  assert.deepEqual(levels.rows[6], ['صندوق پیام مشترک', '—', 'اختیاری', '✅']);
});

test('A pending final section cannot be searched, imported or counted in a separate pre-release model', async () => {
  const manifest = JSON.parse(model.files['manifest.json']);
  const last = manifest.sections.at(-1);
  const file = last.file;
  Object.assign(last, { status: 'pending', file: null });
  const prior = await loadContent(path => path === 'manifest.json' ? JSON.stringify(manifest) : model.files[path]);
  assert.equal(prior.files[file], undefined);
  assert.equal(prior.stats.questions, 108);
  assert.deepEqual(makeFilter(prior)(prior.questions, { ...clearFilters(), search: 'q-105' }, { answers: {} }).map(q => q.id), ['Q-114']);
  assert.throws(() => verify(prior, { ...fixture, sections: ['3.16'] }));
  const answers = { 'Q-105': { text: 'آزمایش', picks: [], check: false } };
  const current = pack(model, { name: '', team: '', answers });
  assert.throws(() => verify(prior, { ...current, sections: ['3.15'] }));
});

test('Refuse incompatible project, identifiers, question text, keys, choices and malformed picks', () => {
  const mutations = [
    data => { data.project += 'x'; },
    data => { data.schema = 2; },
    data => { data.sections = ['3.17']; },
    data => { data.answers['Q-114'] = data.answers['Q-03']; },
    data => { data.answers['Q-105'] = data.answers['Q-03']; },
    data => { data.answers['Q-97'] = data.answers['Q-03']; },
    data => { data.answers['Q-90'] = data.answers['Q-03']; },
    data => { data.answers['Q-03'].question += '!'; },
    data => { data.answers['Q-03'].picks[0] = 'z'; },
    data => { data.answers['Q-03'].choices[0] += 'x'; },
    data => { data.answers['Q-03'].picks.push('a'); data.answers['Q-03'].choices.push(model.questions[0].options.a); },
    data => { data.answers['Q-06'].picks = ['a', 'a']; },
    data => { data.answers['Q-05'].check = 'true'; }
  ];
  for (const mutate of mutations) {
    const data = structuredClone(fixture);
    mutate(data);
    assert.throws(() => verify(model, data));
  }
});

test('Migration requires the exact old question, single key and label', () => {
  const q = model.questions[1];
  const [during, all] = q.legacyChoices;
  for (const [id, question, picks, choices] of [
    ['Q-05', q.text, [all.key], [all.label]],
    [q.id, q.text + ' ', [all.key], [all.label]],
    [q.id, q.text, [during.key], [all.label]],
    [q.id, q.text, [all.key], [all.label + ' ']],
    [q.id, q.text, [during.key, 'c'], [during.label, q.options.c]],
    [q.id, q.text, [all.key, 'a'], [all.label, q.options.a]]
  ]) {
    const data = structuredClone(fixture);
    data.answers[id] = { question, picks, choices, text: '', check: false };
    assert.throws(() => verify(model, data));
  }
});

test('Q-08 migrates only exact legacy key and label pairs, keeping notes and flags', () => {
  const q = model.questions.find(item => item.id === 'Q-08');
  assert.deepEqual(Object.keys(q.options), ['a', 'b', 'c', 'd']);
  assert.deepEqual(q.legacyChoices.map(item => item.key), ['c', 'd']);
  for (const { key, label } of q.legacyChoices) {
    const data = structuredClone(fixture);
    data.sections.push('3.2');
    const old = { question: q.text, picks: [key], choices: [label], text: 'توضیح', check: true };
    data.answers[q.id] = old;
    const current = pack(model, verify(model, data));
    assert.deepEqual(current.answers[q.id], { ...old, choices: [q.options[key]] });
    for (const wrong of [{ picks: [key === 'c' ? 'd' : 'c'] }, { choices: [label + ' '] },
      { picks: [key, 'a'], choices: [label, q.options.a] }]) {
      data.answers[q.id] = { ...old, ...wrong };
      assert.throws(() => verify(model, data), /Q-08/);
    }
  }
});

test('Supplemental answers reject unknown keys and types, survive row and column reordering', () => {
  for (const [id, supplement] of [
    ['Q-03', { scoringRuleImpact: 'a' }],
    ['Q-06', { unknown: {} }],
    ['Q-06', { contentResponsibilities: { z: { editor: 'test' } } }],
    ['Q-06', { contentResponsibilities: { a: { owner: 'test' } } }],
    ['Q-06', { contentResponsibilities: { a: { editor: 1 } } }],
    ['Q-06', { contentResponsibilities: { a: { withoutUpdate: 'other' } } }],
    ['Q-06', { contentResponsibilities: [] }],
    ['Q-07', { scoringRuleImpact: ['a'] }],
    ['Q-07', { scoringRuleImpact: 'e' }],
    ['Q-07', { scoringRuleImpact: 'b', hidden: 'test' }]
  ]) {
    const data = structuredClone(fixture);
    data.answers[id].supplement = supplement;
    assert.throws(() => verify(model, data));
  }
  const data = structuredClone(fixture);
  data.answers['Q-06'].supplement = { contentResponsibilities: { a: { editor: 'نمونه', withoutUpdate: 'no' } } };
  data.answers['Q-07'].supplement = { scoringRuleImpact: 'a' };
  const reordered = structuredClone(model);
  for (const q of reordered.questions.filter(q => q.supplement?.response)) {
    const item = q.supplement;
    item.response.rowKeys.reverse();
    item.rows.reverse();
    if (item.response.type === 'table') {
      item.response.columns.reverse();
      item.headers = [item.headers[0], ...item.headers.slice(1).reverse()];
      item.rows = item.rows.map(row => [row[0], ...row.slice(1).reverse()]);
    }
  }
  const state = verify(reordered, data);
  assert.deepEqual(pack(reordered, state), { ...data, sections: activeSections });
});

test('Invalid content reports source and precise field, blocks traversal and broken references', async () => {
  const manifest = 'manifest.json';
  const file = model.sections[0].file;
  async function reject(path, mutate, reason) {
    const item = JSON.parse(model.files[path]);
    mutate(item);
    await assert.rejects(loadContent(name => name === path ? JSON.stringify(item) : model.files[name]),
      error => error.message.includes(path) && reason.test(error.message));
  }
  await reject(manifest, m => { m.sections[0].file = 'sections/../../staging/x.json'; }, /مسیر/);
  await reject(manifest, m => { m.sections[1].from = 'Q-07'; }, /Q-07/);
  await reject(file, s => { s.questions.splice(4, 1); }, /Q-07/);
  await reject(file, s => { s.questions[1].supplement.rows[1].pop(); }, /Q-04\.supplement\.rows\[1\]/);
  await reject(file, s => { s.questions[0].options.a = ''; }, /Q-03\.options\.a/);
  await reject(file, s => { s.notes[0].refs.push('Q-999'); }, /refs/);
  await reject(file, s => { s.questions[1].legacyChoices[0].mapsTo = ['z']; }, /mapsTo/);
  await reject(file, s => { s.questions[3].supplement.response.columns.pop(); }, /columns/);
  await reject(file, s => { s.questions[3].supplement.response.columns[1].key = 'editor'; }, /columns/);
  await reject(file, s => { s.questions[3].supplement.response.columns[2].options = {}; }, /options/);
  await reject(file, s => { s.questions[4].supplement.response.rowKeys[0] = 'b'; }, /rowKeys/);
  await reject(file, s => { s.questions[4].supplement.response.type = 'multi'; }, /response.type/);
});
