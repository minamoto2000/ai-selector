import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import { filterTasks, formatCopy } from '../site/selector.js';
import { generate } from './generate.mjs';

const read = name => readFile(new URL(name, import.meta.url), 'utf8');
const data = JSON.parse(await read('../site/data/recommendations.json'));
const catalog = JSON.parse(await read('./catalog.json'));
const {tasks} = data;
const example = id => tasks.find(item => item.id === id);

test('all approved rows have valid IDs, required fields and official references', () => {
  assert.equal(data.schemaVersion, 1);
  assert.deepEqual(tasks.map(t => t.id), catalog.flatMap(g => g.tasks.map(t => t.id)));
  assert.equal(new Set(tasks.map(t => t.id)).size, tasks.length);
  assert.equal(new Set(tasks.map(t => t.subcategory)).size, catalog.length);
  for (const task of tasks) {
    assert.ok(task.task && task.category && task.rationale && task.humanBoundary.delegate && task.humanBoundary.self);
    assert.ok(Array.isArray(task.keywords) && Array.isArray(task.switchConditions));
    assert.match(task.verifiedAt, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(task.sourceRefs[0].type, 'recommendation');
    assert.equal(task.sourceRefs[0].url, undefined);
    for (const item of [task.primary, task.secondary].filter(Boolean)) {
      assert.ok(item.feature && item.environment && item.provider);
      if (item.reasoning) assert.ok(item.model);
      if (item.mode !== 'ai') assert.equal(item.reasoning, null);
    }
  }
});

test('search supports aliases and normalized text, and intersects domain and service', () => {
  assert.equal(filterTasks(tasks,'仮説の反証','企業理解度の測定','Gemini')[0].id, 'understanding-05');
  assert.ok(filterTasks(tasks,'ｓｑｌ','CS基礎・コーディング選考','').some(t => t.id === 'cs-04'));
  assert.equal(filterTasks(tasks,'存在しない作業','','').length, 0);
  assert.ok(filterTasks(tasks,'提出課題','放送大学','Claude').includes(example('ouj-18')));
});

test('copy preserves both candidates and human boundaries', () => {
  const formal = example('ouj-18');
  assert.equal(formal.primary.mode, 'no-ai');
  assert.equal(formal.secondary, null);
  assert.match(formatCopy(formal), /第一候補  AI不使用/);
  assert.match(formatCopy(formal), /第二候補  設定なし/);
  assert.match(formatCopy(example('ownership-03')), /本人が先に/);
  assert.equal(example('research-03').primary.reasoning, null);
  assert.match(formatCopy(example('research-01')), /Gemini 4 Hydrogen \/ Low/);
});

test('Pages file allowlist and public-only URL checks', async () => {
  const site = new URL('../site/', import.meta.url);
  const names = (await readdir(site, {recursive:true, withFileTypes:true}))
    .filter(entry => !entry.isDirectory()).map(entry => entry.name).sort();
  assert.deepEqual(names,['.nojekyll','app.js','index.html','recommendations.json','selector.js','style.css']);
  const text = await read('../site/data/recommendations.json');
  assert.doesNotMatch(text, /(?:career-management-private|notion\.so|app\.notion\.com|minamoto2000|chatgpt-conversation:|gh[pousr]_[A-Za-z0-9]{20,}|ntn_[A-Za-z0-9]{20,}|BEGIN [A-Z ]*PRIVATE KEY)/i);
  const publicHosts = new Set(['chatgpt.com','chat.openai.com','help.openai.com','learn.chatgpt.com','claude.com','claude.ai','support.claude.com','code.claude.com','gemini.google.com','gemini.google','support.google.com','antigravity.google','notebooklm.google.com','blog.google']);
  for (const url of text.match(/https?:[^"]+/g) ?? []) {
    const parsed = new URL(url);
    assert.ok(parsed.protocol === 'https:' && publicHosts.has(parsed.hostname));
    assert.ok(!parsed.username && !parsed.password);
  }
});

test('generator rejects missing confirmation dates and unapproved table layout', () => {
  assert.throws(() => generate(''), /確認日/);
  assert.throws(() => generate('確認日：2026-12-02'), /分類数/);
});
