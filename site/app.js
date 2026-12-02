import { filterTasks, formatCopy } from './selector.js';

const byId = id => document.getElementById(id);
const search = byId('search');
const domain = byId('domain');
const task = byId('task');
const service = byId('service');
const matches = byId('matches');
const output = byId('result');
const details = byId('details');
const notice = byId('clipboard-status');
const dialog = byId('copy-dialog');
const copyText = byId('copy-text');
const storageKey = 'ai-selector.selection.v1';
let tasks = [];
let selected;

function savedState() {
  try { return JSON.parse(localStorage.getItem(storageKey)) ?? {}; }
  catch { return {}; }
}

function saveState() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({search:search.value, domain:domain.value, task:task.value, service:service.value}));
  } catch { /* Embedded browsers may restrict storage. */ }
}

function options(select, placeholder, choices, value) {
  select.replaceChildren(new Option(placeholder, ''), ...choices.map(([id, label]) => new Option(label,id)));
  select.value = choices.some(([id]) => id === value) ? value : '';
}

function renderCard(label, setting, activeService) {
  const card = byId('recommendation').content.cloneNode(true);
  card.querySelector('.rank').textContent = label;
  card.querySelector('.provider').textContent = setting?.mode === 'human-first' ? '本人が先に実施' : setting?.provider ?? '設定なし';
  const model = card.querySelector('.model');
  const reasoning = card.querySelector('.reasoning');
  const feature = card.querySelector('.feature');
  const annotation = card.querySelector('.annotation');
  const link = card.querySelector('a');
  model.textContent = setting?.model ?? '';
  reasoning.textContent = setting?.reasoning ?? '';
  reasoning.hidden = !setting?.reasoning;
  model.parentElement.hidden = !setting?.model && !setting?.reasoning;
  feature.textContent = setting ? [...new Set([setting.environment, setting.feature])].filter(Boolean).join(' · ') : '第二候補の指定はありません。';
  const note = setting?.annotation ?? (setting?.mode === 'ai' && !setting.reasoning ? '思考量の固定指定なし' : '');
  const otherService = activeService && setting?.mode === 'ai' && ![activeService, 'AI補助'].includes(setting.provider);
  annotation.textContent = [note, otherService ? '絞り込み対象外の候補' : ''].filter(Boolean).join('。');
  annotation.hidden = !annotation.textContent;
  if (setting?.url) {
    link.href = setting.url;
    link.textContent = `${setting.environment}を開く`;
    link.hidden = false;
  }
  return card;
}

function renderResult() {
  const next = tasks.find(item => item.id === task.value);
  if (next?.id !== selected?.id) details.open = false;
  selected = next;
  output.hidden = !selected;
  notice.textContent = '';
  if (!selected) return;
  byId('task-name').textContent = selected.task;
  byId('recommendations').replaceChildren(
    renderCard('第一候補', selected.primary, service.value),
    renderCard('第二候補', selected.secondary, service.value),
  );
  const items = [
    ['推奨理由', selected.rationale],
    ['切替条件', selected.switchConditions.join(' ') || '切替条件の指定なし。'],
    ['AIに委任してよい範囲', selected.humanBoundary.delegate],
    ['本人が行う範囲', selected.humanBoundary.self],
  ];
  byId('explanations').replaceChildren(...items.flatMap(([label, value]) => {
    const title = document.createElement('dt');
    const description = document.createElement('dd');
    title.textContent = label;
    description.textContent = value;
    return [title, description];
  }));
  const candidates = [selected.primary, selected.secondary];
  byId('sources').replaceChildren(...selected.sourceRefs.map(ref => {
    const element = document.createElement(ref.url ? 'a' : 'span');
    if (ref.url) {
      element.href = ref.url;
      element.target = '_blank';
      element.rel = 'noopener noreferrer';
    }
    const environment = candidates.find(value => value?.reference === ref.url)?.environment;
    element.textContent = ref.url ? `${environment}の公式資料` : `${ref.label}（推奨の出典）`;
    return element;
  }));
  byId('metadata').textContent = `最終確認日 ${selected.verifiedAt}（JST） · ${selected.confidence}。設定の提供状況は利用画面で確認。`;
}

function update(previous = task.value) {
  const results = filterTasks(tasks, search.value, domain.value, service.value);
  options(task, results.length ? '選択してください' : '該当する作業なし', results.map(item => [item.id,item.task]), previous);
  task.disabled = results.length === 0;
  matches.textContent = results.length ? `${results.length} 件の作業` : '条件に合う作業がありません。';
  renderResult();
  saveState();
}

async function load() {
  const response = await fetch('./data/recommendations.json');
  if (!response.ok) throw new Error('data load failed');
  const data = await response.json();
  if (data.schemaVersion !== 1 || !Array.isArray(data.tasks) || !data.tasks.length) throw new Error('invalid data');
  tasks = data.tasks;
  const saved = savedState();
  search.value = typeof saved.search === 'string' ? saved.search : '';
  const domains = [...new Map(tasks.map(item => [item.subcategory, item.category === item.subcategory ? item.category : `${item.category} / ${item.subcategory}`]))];
  options(domain, 'すべての領域', domains, saved.domain);
  const providers = [...new Set(tasks.flatMap(item => [item.primary,item.secondary]).filter(item => item?.mode === 'ai' && item.url).map(item => item.provider))].sort();
  options(service, 'すべてのサービス', providers.map(provider => [provider,provider]), saved.service);
  domain.disabled = false;
  service.disabled = false;
  update(saved.task);
}

search.addEventListener('input', () => { if (tasks.length) update(); });
domain.addEventListener('change', () => update());
service.addEventListener('change', () => update());
task.addEventListener('change', () => { renderResult(); saveState(); });
byId('reset').addEventListener('click', () => {
  search.value = domain.value = service.value = '';
  if (tasks.length) update('');
  try { localStorage.removeItem(storageKey); } catch { /* Storage may be restricted. */ }
  search.focus();
});
byId('copy').addEventListener('click', async () => {
  if (!selected) return;
  const value = formatCopy(selected);
  try {
    await navigator.clipboard.writeText(value);
    notice.textContent = '推奨設定をコピーしました。';
  } catch {
    copyText.value = value;
    dialog.showModal();
    copyText.select();
  }
});
byId('close-dialog').addEventListener('click', () => dialog.close());
load().catch(() => { matches.textContent = '設定を読み込めませんでした。ページを再読み込みしてください。'; });
