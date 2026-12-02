function normalize(value) {
  return value.normalize('NFKC').toLocaleLowerCase('ja').trim();
}

export function filterTasks(tasks, query, domain, service) {
  const terms = normalize(query).split(/\s+/u).filter(Boolean);
  return tasks.filter(item => {
    if (domain && item.subcategory !== domain) return false;
    if (service && item.primary.mode === 'ai' &&
        ![item.primary.provider, item.secondary?.provider].includes(service)) return false;
    const fields = [item.task, item.category, item.subcategory, ...item.keywords];
    const searchable = normalize(fields.join(' '));
    return terms.every(term => searchable.includes(term));
  });
}

export function formatCopy(item) {
  const format = setting => setting
    ? [...new Set([setting.provider, setting.environment, setting.model, setting.reasoning, setting.feature, setting.annotation])].filter(Boolean).join(' / ')
    : '設定なし';
  return [
    item.task,
    `第一候補  ${format(item.primary)}`,
    `第二候補  ${format(item.secondary)}`,
    `推奨理由  ${item.rationale}`,
    `切替条件  ${item.switchConditions.join(' ') || '指定なし'}`,
    `AIに委任してよい範囲  ${item.humanBoundary.delegate}`,
    `本人が行う範囲  ${item.humanBoundary.self}`,
    `最終確認日  ${item.verifiedAt}（JST）`,
  ].join('\n');
}
