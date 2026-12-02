import { createHash } from 'node:crypto';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const catalog = JSON.parse(await readFile(new URL('scripts/catalog.json', root), 'utf8'));
const output = new URL('site/data/recommendations.json', root);

const sources = {
  chat: ['ChatGPT', 'chat.openai.com', 'https://help.openai.com/en/articles/20001354-gpt-6-and-other-models-in-chatgpt'],
  codex: ['Codex', 'chatgpt.com/codex', 'https://learn.chatgpt.com/docs/model-selection'],
  work: ['ChatGPT Work', 'chatgpt.com', 'https://learn.chatgpt.com/docs/model-selection'],
  claude: ['Claude チャット', 'claude.ai', 'https://support.claude.com/en/articles/8664678-change-the-model-effort-and-thinking-settings'],
  code: ['Claude Code', 'claude.com/product/claude-code', 'https://code.claude.com/docs/en/model-config'],
  gemini: ['Gemini アプリ', 'gemini.google.com', 'https://support.google.com/googleone/answer/18648722?hl=en'],
  antigravity: ['Antigravity', 'antigravity.google', 'https://antigravity.google/docs/models'],
  notebook: ['Gemini Notebook', 'notebooklm.google.com', 'https://support.google.com/gemininotebook/answer/16164461?hl=en'],
  voice: ['ChatGPT Voice／Live', 'chatgpt.com', 'https://help.openai.com/en/articles/20001274-chatgpt-voice'],
  live: ['Gemini Live', 'gemini.google.com', 'https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-3-8-live-gemini-3-8-live-extended-thinking/'],
  openResearch: ['ChatGPT', 'chatgpt.com', 'https://help.openai.com/en/articles/10500283-deep-research-in-chatgpt'],
  googleResearch: ['Gemini アプリ', 'gemini.google.com', 'https://gemini.google/us/subscriptions/?hl=en'],
  automation: ['既存の処理', null, null],
  assist: ['利用可能なAI', null, null],
  human: ['本人', null, null],
};

function setting(key, model, reasoning, feature, mode = 'ai', annotation = null) {
  const [environment, service, reference] = sources[key];
  const provider = ({chat:'ChatGPT',codex:'ChatGPT',work:'ChatGPT',voice:'ChatGPT',openResearch:'ChatGPT',
    googleResearch:'Gemini',gemini:'Gemini',live:'Gemini',notebook:'Gemini',antigravity:'Gemini',
    claude:'Claude',code:'Claude',automation:'自動化',assist:'AI補助',human:'AI不使用'})[key];
  return { mode, provider, environment, model, reasoning, feature, annotation,
    url: service ? `https://${service}` : null, reference };
}

function parseSetting(cell = '—') {
  const simple = {
    'ChatGPT Voice／Live（指定なし）': ['voice', null, null, '音声対話'],
    'Gemini Live（画面設定）': ['live', null, null, '音声対話（画面設定に従う）'],
    'Gemini Notebook（指定なし）': ['notebook', null, null, '資料に基づく読解・学習'],
    'ChatGPT Deep Research': ['openResearch', null, null, 'Deep Research（機能内設定）'],
    'ChatGPT Deep Research（機能内設定）': ['openResearch', null, null, 'Deep Research（機能内設定）'],
    'Gemini Deep Research': ['googleResearch', null, null, 'Deep Research（機能内設定）'],
    'Gemini Deep Research（機能内設定）': ['googleResearch', null, null, 'Deep Research（機能内設定）'],
    'GitHub Actions / Python': ['automation', null, null, 'GitHub Actions／Python', 'automation'],
    'Python / GitHub Actions': ['automation', null, null, 'Python／GitHub Actions', 'automation'],
    'Python等の既存処理': ['automation', null, null, '既存のPython等', 'automation'],
    '既存自動化を優先': ['automation', null, null, '既存の監視・通知', 'automation'],
    'AIによる構築補助': ['assist', null, null, '構築の補助。モデルは指定なし'],
    'Gemini / ChatGPT定期タスク': ['assist', null, null, 'Gemini／ChatGPTの定期タスク'],
    '本人': ['human', null, null, '本人が実施', 'no-ai'],
    '本人（現行の授業規則を確認）': ['human', null, null, '本人が実施。現行の授業規則を確認', 'no-ai'],
    'AI不使用': ['human', null, null, '本人または既存の処理で実施', 'no-ai'],
    '本人主体': ['human', null, null, '本人が実施。補助・評価は本人の作業後', 'human-first'],
  };
  if (cell === '—') return null;
  if (Object.hasOwn(simple, cell)) return setting(...simple[cell]);

  const prefixes = {
    '本人': '本人が先に回答・作業する',
    '本人の予測': '本人が先に入出力や処理経路を予測する',
    '本人が操作・照合': '本人が先に操作して予測と結果を照合する',
    '本人の仮説': '本人が先に原因仮説を立てる',
    '本人の予測・再現': '本人が先に予測して動作を再現する',
    '本人が欠陥を再現': '本人が先に欠陥を再現する',
    '本人が説明・必要な録音保存': '本人が先に説明し、必要な録音を保存する',
  };
  if (cell.includes(' → ')) {
    const [before, after, extra] = cell.split(' → ');
    if (!Object.hasOwn(prefixes, before) || extra) throw new Error('未確認の本人先行条件');
    return { ...parseSetting(after), annotation: prefixes[before] };
  }
  const match = cell.match(/^(演習未担当の(?:管理側／)?)?(GPT-6\.2|(?:(?:Codex|Work|Codex／Work) )?Sol|Astra|(?:(?:Claude Code|Claude) )?(?:Sonnet|Opus)|(?:(?:Gemini|Antigravity) )?(?:Hydrogen|Neon))・(Instant|Low|Medium|High|Extra high)(.*)$/u);
  if (!match) throw new Error('未確認のモデル設定');
  const [, independent, name, reasoning, suffix] = match;
  const features = {
    '': null, '・検索':'Web検索', '・連携機能':'連携機能', '・MCP':'MCP連携', '・資料連携':'資料連携',
    '・テキスト':'テキスト回答', '・評価':'本人の作業後に評価', '・補助':'補助', '補助':'補助',
    'で保守':'既存の処理の保守', 'で反証':'本人の判断の反証',
    '（実回答・出典照合）':'回答と出典の照合', '（発音等は文字だけで判定しない）':'文字起こしの評価（発音は音声で確認）',
  };
  if (!Object.hasOwn(features, suffix)) throw new Error('未確認の利用機能');
  let [key, model] = ['chat', name];
  if (/(Sol|Astra)$/.test(name)) [key, model] = [name.includes('Work') ? 'work' : 'codex', `GPT-6.2 ${name.split(' ').at(-1)}`];
  if (/(Sonnet|Opus)$/.test(name)) [key, model] = [name.startsWith('Claude Code') ? 'code' : 'claude', `Claude ${name.split(' ').at(-1)} 5.5`];
  if (/(Hydrogen|Neon)$/.test(name)) [key, model] = [name.startsWith('Antigravity') ? 'antigravity' : 'gemini', `Gemini 4 ${name.split(' ').at(-1)}`];
  const permitted = {
    chat:['Instant','Medium','High'], codex:['Low','Medium','High'], work:['Low','Medium','High'],
    claude:['Low','Medium','High','Extra high'], code:['Low','Medium','High','Extra high'],
    gemini:['Low','Medium','High'], antigravity:['Low','Medium','High'],
  };
  if (!permitted[key].includes(reasoning) || (reasoning === 'Extra high' && !model.includes('Opus'))) {
    throw new Error('実行環境に対応しない思考量');
  }
  const feature = features[suffix] ?? ({chat:'通常チャット',codex:'作業環境・コード参照',work:'接続済み作業環境',claude:'通常チャット',
    code:'リポジトリを開いた作業環境',gemini:'通常チャット',antigravity:'プロジェクト作業環境'})[key];
  return setting(key, model, reasoning, feature, 'ai', independent ? '演習を担当していない評価者を使う' : null);
}

const guidance = [
  ['情報収集には検索、事業課題の検討には根拠の照合と反証を使う。','検索や一次資料の参照が必要なら、それが使える候補を選ぶ。','資料の整理、比較、仮説の検討。','公式資料で資格・締切を確認し、事実と仮説を区別して適合性を判断する。'],
  ['説明の練習から始め、事実・因果・具体性を順に検証する。','事実の食い違いには一次資料を使う。録音が必要なら音声と保存を確認する。','質問作成、深掘り、事実照合、回答への評価。','資料を閉じて先に自分の言葉で説明する。必要な録音は自分で保存する。'],
  ['通常の練習・再測定と、因果や証拠を検査する深掘りで設定を使い分ける。','因果・整合性が残る場合は反証を追加する。','質問、整理、表現の添削、回答へのフィードバック。','実体験・判断・成果を自分で提示し、測定中は自分で答える。'],
  ['初稿の整理と、根拠・競合との差・本人の貢献の監査を使い分ける。','求人情報や志望理由の前提が曖昧なら、採用元の一次資料を確認する。','構成、練習質問、事実や整合性の照合。','本人の経験と志望理由を確認し、提出内容と送信先を自分で確定する。'],
  ['コードの動作を確かめる監査と、本人の説明・再現を測る演習を分ける。','最終判定には演習を担当していない評価者を使う。','関連ファイルの特定、検証の補助、本人の回答後の指摘。','予測、操作、説明、原因特定や白紙実装を本人が先に行う。'],
  ['設計の反証、コードに接続する検証、定型処理を作業に合わせて使い分ける。','コードや実行環境への接続が必要なら、対象にアクセスできる候補を使う。','代替案、レビュー、合意済みの委任範囲の作業。','要件、設計判断、コア実装、テスト観点を自分で決めて結果を確認する。'],
  ['初回理解・復習と、本人が自力で解く測定を分ける。','説明で解消しない場合は、手元の実行結果や公式資料で検証する。','概念説明、類題作成、解答後の誤答分析。','初回解答、白紙実装、閉資料での説明を自力で行う。'],
  ['資料の根拠を追う読解と、自力で説明・計算する練習を使い分ける。','教材との食い違いは原資料で確認する。正式課題では授業側の指示に従う。','資料の整理、概念の補足、練習用類題と振り返り。','講義の視聴、自力での再現、単独作成義務のある課題・試験を本人が行う。'],
  ['語義の確認、文章構成の評価、音声練習を技能に合わせて使い分ける。','発音は音声で確認する。公式スコアが必要なら公式の測定を使う。','例文、表現比較、想起テスト、弱点の診断補助。','想起・読解・発話・記述を自分でも行い、推定採点と公式スコアを区別する。'],
  ['要件の確認には一次資料、出願書類には内容の整合性と表現の確認を使う。','情報が変わり得る場合は、対象プログラムの公式資料に戻る。','要件比較、構成、推敲、事実監査。','適用される要件、本人の事実、出願判断を自分で確認する。'],
  ['判断や反証にAIを使い、再現可能な計算・同期は既存の処理を優先する。','接続や書込権限に不足があれば、アクセス可能な環境を選ぶ。','事実取得、比較、矛盾の指摘、更新補助。','正本と更新権限を確認し、方針と優先順位を決定する。'],
];

export function generate(markdown) {
  const verifiedAt = markdown.match(/^確認日[：:]\s*(?:<date start=")?(\d{4}-\d{2}-\d{2})/mu)?.[1];
  if (!verifiedAt || !Number.isFinite(Date.parse(verifiedAt))) throw new Error('Manualの確認日が見つからない');
  const tables = new Map();
  let section;
  let tableOpen = false;
  for (const line of markdown.replace(/^\uFEFF/u, '').split(/\r?\n/u)) {
    if (line.startsWith('# ')) section = undefined;
    const heading = line.match(/^## (4\.\d+)\s/u);
    if (heading) {
      section = heading[1];
      if (tables.has(section)) throw new Error('第4節の重複セクション');
      tables.set(section, []);
      tableOpen = false;
    }
    if (!section) continue;
    if (line.startsWith('| 作業 | 第一候補（モデル・思考量） | 代替候補（モデル・思考量） |')) {
      tableOpen = true;
      continue;
    }
    if (!line.startsWith('| ')) tableOpen = false;
    if (!tableOpen || line.startsWith('| --- |')) continue;
    const cells = line.trim().slice(1,-1).split(/(?<!\\)\|/u).map(cell => cell.trim());
    if (cells.length !== 3) throw new Error('作業表の列数が不正');
    tables.get(section).push(cells);
  }
  if (tables.size !== catalog.length) throw new Error('第4節の分類数が公開カタログと一致しない');
  const tasks = catalog.flatMap((group, index) => {
    const unpublishedRows = new Map();
    for (const [title, primary, secondary] of tables.get(group.section) ?? []) {
      const key = createHash('sha256').update(title.normalize('NFC')).digest('hex').slice(0,20);
      if (unpublishedRows.has(key)) throw new Error(`作業が重複 ${group.section}`);
      unpublishedRows.set(key, [primary, secondary]);
    }
    if (unpublishedRows.size !== group.tasks.length) throw new Error(`公開用作業名を再確認 ${group.section}`);
    return group.tasks.map(({key, id, task, keywords}) => {
      const row = unpublishedRows.get(key);
      if (!row) throw new Error(`公開用作業名を再確認 ${id}`);
      let primary;
      let secondary;
      try {
        [primary, secondary] = row.map(parseSetting);
      } catch (error) {
        throw new Error(`${id} ${error.message}`);
      }
      const [rationale, condition, delegate, self] = guidance[index];
      const noAI = primary.mode === 'no-ai';
      const humanFirst = primary.mode === 'human-first' || Boolean(primary.annotation?.startsWith('本人が先に'));
      return {
        id, category:group.category, subcategory:group.subcategory, task, keywords, primary, secondary,
        rationale: noAI ? '本人が行う工程として指定されている。' : humanFirst ? '本人の作業を先に行い、その結果を基に検証する。' : rationale,
        switchConditions: secondary ? [humanFirst ? '代替も本人の作業後に使う。' : '利用枠・権限・必要な機能が合わない場合は第二候補を確認する。', condition] : [],
        humanBoundary: { delegate: noAI ? 'AIへの委任なし。' : primary.mode === 'human-first' ? '完了後の補助・評価に限る。' : delegate,
          self: noAI ? primary.feature : primary.annotation?.startsWith('本人が先に') ? `${primary.annotation}。${self}` : self },
        confidence: 'Manualの暫定推奨', verifiedAt,
        sourceRefs: [{ label:`AI Manual §${group.section}`, type:'recommendation' },
          ...[...new Set([primary.reference, secondary?.reference].filter(Boolean))].map(url => ({label:'製品の公式資料', type:'product', url}))],
      };
    });
  });
  return { schemaVersion:1, tasks };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  if (!process.argv[2]) throw new Error('AI ManualのMarkdownファイルを指定する');
  const data = generate(await readFile(process.argv[2], 'utf8'));
  const temp = new URL(`site/data/recommendations.${process.pid}.tmp`, root);
  await writeFile(temp, `${JSON.stringify(data)}\n`, {flag:'wx'});
  await rename(temp, output);
  console.log(`${data.tasks.length} 件の公開用設定を生成`);
}
