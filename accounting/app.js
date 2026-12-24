"use strict";

const questions = window.accountingQuestions;
const cards = window.accountingCards;
const keys = window.accountingKeys;
const papers = window.accountingPapers;
const byId = new Map(questions.map(question => [question.id, question]));
const byPaper = new Map(papers.map(paper => [paper.id, paper]));
const storageKey = "fanzhi-accounting-study-v1";
const releases = [
  ["v0.4.0", "2026-12-24", "教师模拟卷 A–D 四套入库", "新增会计学模拟卷 A、B、C、D 四套共 226 题，其中客观题 145 道、计算分析与分录题 81 道；官方答案有误处已按题面更正并在解析注明。"],
  ["v0.3.2", "2026-12-01", "第一套原卷补齐", "第一套55题全部可练。第二套新增9道客观题，并补齐第40大题15笔分录。"],
  ["v0.3.1", "2026-12-01", "第二套分录与计算扩充", "支持合计与利润填表、负数金额，补充第二套分录和首套职业道德题。"],
  ["v0.3", "2026-11-30", "开放第二套试卷样题", "支持按卷浏览、同考点跨卷练、按卷筛选业务题及跨卷组卷。"],
  ["v0.2.4", "2026-11-30", "补充基础与报表真题", "首套新增 15 道客观题，可按财务报表、会计计量等专题复习。第 14、17 题可从小计算找到。"],
  ["v0.2.3", "2026-11-30", "新增版本记录", "每页右上角显示当前版本。点击可查看历次更新。"],
  ["v0.2.2", "2026-11-30", "补齐首套计算与分录", "A 卷共开放 33 道题、17 张记忆卡。第 36—55 题全部可练。"],
  ["v0.2.1", "2026-11-30", "补充客观题", "新增 8 道客观题，以及期间费用和期末结转两张卡。"],
  ["v0.2", "2026-11-26", "新增填表、利润和分录", "新增 5 道真题，支持两种会计基础逐行核对，并可导出计算与分录专项卷。"],
  ["v0.1.2", "2026-11-26", "统一下拉菜单", "统一专题、题型、考点与借贷方向的下拉样式。"],
  ["v0.1.1", "2026-11-23", "记忆卡双面翻转", "点击卡面翻到答案，再点一次翻回题面。"],
  ["v0.1", "2026-11-23", "第一版开放", "提供 8 道原题和 7 张记忆卡，支持逐题核对、背诵 PDF 和专项组卷。"],
];
const typeName = { single:"单选", multiple:"多选", judgment:"判断", calculation:"计算分析", journal:"业务分录" };
const main = document.getElementById("main");
const notice = document.getElementById("notice");
const empty = text => '<p class="empty">' + escapeHTML(text) + '</p>';
const shownCards = new Set(), shownHints = new Map(), shownAnswers = new Set();
let noticeTimer, activeQuestion = null;
let cardTopic = "", favoriteOnly = false, practiceTopic = "", practiceType = "", practicePaper = "", wrongOnly = false;
let state = { cards:{}, exercises:{}, queue:[] };
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
  if (saved) {
    state.cards = saved.cards || {};
    state.exercises = saved.exercises || {};
    state.queue = Array.isArray(saved.queue) ? [...new Set(saved.queue.filter(id => byId.has(id) && byId.get(id).tracks.length))] : [];
  }
} catch {
  message("无法读取以前的记录，本次仍可练习。");
}

function message(text) {
  notice.textContent = text;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.textContent = ""; }, 3600);
}
function persist() {
  try { localStorage.setItem(storageKey, JSON.stringify(state)); }
  catch { message("浏览器无法保存记录，本次打开期间仍可使用。"); }
}
function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[char]));
}
const e = escapeHTML;
const versionButton = document.getElementById("version-button");
const versionDialog = document.getElementById("version-dialog");
const currentVersion = releases[0][0];
versionButton.textContent = currentVersion;
versionButton.setAttribute("aria-label", "版本记录，当前 " + currentVersion);
document.getElementById("version-history").innerHTML = releases.map(([version, date, title, description], index) =>
  '<li><div class="version-meta"><strong>' + e(version) + '</strong>'
  + (index === 0 ? '<span class="version-current">当前版本</span>' : "")
  + '<time datetime="' + e(date) + '">' + e(date) + '</time></div>'
  + '<h3>' + e(title) + '</h3><p>' + e(description) + '</p></li>'
).join("");
versionButton.addEventListener("click", () => {
  versionDialog.showModal();
  versionDialog.scrollTop = 0;
});
const paperTitle = q => byPaper.get(q.paperId).title;
const questionLabel = q => "第 " + q.originalNumber + (q.subNumber ? "（" + q.subNumber + "）" : "") + " 题";
const questionLink = (q, title = questionLabel(q)) => '<a href="#question/' + q.id + '">' + e(title) + '</a>';
const button = (label, action, data = "", className = "", extra = "") =>
  '<button type="button" class="' + className + '" data-action="' + action + '" data-value="' + e(data) + '" ' + extra + '>' + e(label) + '</button>';
const distinct = values => [...new Set(values)];
const hasWork = entry => Boolean(entry && (entry.selected?.length || Object.values(entry.amounts || {}).some(Boolean) || entry.rows?.some(row => row.subject || row.amount) || entry.process || entry.note));

function exercise(q) {
  if (state.exercises[q.id]) return state.exercises[q.id];
  const journal = keys[q.id].journal;
  return state.exercises[q.id] = {
    selected:[], amounts:{}, rows: journal ? Array.from({length:2}, () => ({side:"",subject:"",amount:""})) : [],
    process:"", note:"", favorite:false, review:null,
  };
}
function selectOptions(values, selected, firstLabel) {
  return '<option value="">' + e(firstLabel) + '</option>' +
    values.map(value => '<option' + (selected === value ? ' selected' : '') + '>' + e(value) + '</option>').join("");
}
function heading(title, description = "") {
  return '<div class="section-head"><h1>' + e(title) + '</h1>' + (description ? '<p class="lead">' + e(description) + '</p>' : "") + '</div>';
}
function home() {
  return '<section class="hero"><p class="eyebrow">会计学备考 · 本机试用</p><h1>会计学，一步一步</h1><p class="lead">记住考点，做会题目。按你的备考进度选一条路线。</p></section>'
    + '<div class="grid"><section class="panel lane"><p class="eyebrow">' + cards.length + ' 张记忆卡</p><h2>背知识点</h2><p class="muted">翻面自测，收藏易忘的卡片，导出背诵 PDF。</p><a class="button primary" href="#cards">打开记忆卡</a></section>'
    + '<section class="panel lane"><p class="eyebrow">小计算 · 填表 · 会计分录</p><h2>练业务题</h2><p class="muted">逐题作答，核对金额与借贷，也可以选题组卷。</p><a class="button" href="#practice">打开业务练习</a></section></div>'
    + '<section class="panel paper-link"><div><h2>从原卷练起</h2><p class="meta">' + papers.length + ' 套试卷 · 已开放 ' + questions.length + ' 题</p></div><a class="button" href="#papers">打开试卷目录</a></section>';
}
function visibleCards() {
  return cards.filter(card => (!cardTopic || card.topic === cardTopic) && (!favoriteOnly || state.cards[card.id]?.favorite));
}
function cardsPage() {
  const selection = visibleCards();
  return heading("背知识点", "先试着回答，再翻面核对。")
    + '<div class="bar"><div class="actions"><label>专题<select id="card-topic">' + selectOptions(distinct(cards.map(x => x.topic)), cardTopic, "所有专题") + '</select></label>'
    + '<label><input type="checkbox" id="card-favorite"' + (favoriteOnly ? " checked" : "") + '>只看收藏</label></div>'
    + '<div class="actions">' + button("导出背诵 PDF", "card-pdf", "", "primary", selection.length ? "" : "disabled") + '</div></div>'
    + (selection.length ? '<div class="grid">' + selection.map(cardHTML).join("") + '</div>' : empty("当前筛选没有卡片。可切换专题或取消「只看收藏」。"));
}
function cardSources(card) {
  if (card.source) return card.source;
  const linked = card.questions.map(id => byId.get(id));
  return "依据：" + distinct(linked.map(q => q.paperId)).map(id =>
    byPaper.get(id).title + " " + linked.filter(q => q.paperId === id).map(questionLabel).join("、")
  ).join("；");
}
function cardQuestionLinks(card) {
  const linked = card.questions.map(id => byId.get(id));
  const multiPaper = new Set(linked.map(q => q.paperId)).size > 1;
  const featured = linked.filter(q => !linked.some(other => other.id === q.variantOf));
  const bySource = distinct(featured.map(q => q.paperId));
  const representatives = bySource.map(id => featured.find(q => q.paperId === id));
  const shown = multiPaper ? [...new Set([...representatives, ...featured])].slice(0, 4) : featured;
  const hidden = linked.filter(q => !shown.includes(q));
  const rows = multiPaper
    ? distinct(shown.map(q => q.paperId)).map(id => '<p class="meta">' + e(byPaper.get(id).title) + '　'
        + shown.filter(q => q.paperId === id).map(q => questionLink(q, q.studyTitle ? q.studyTitle + "（" + questionLabel(q) + "）" : questionLabel(q))).join("　") + '</p>').join("")
    : '<p class="meta">关联真题　' + shown.map(q => questionLink(q)).join("　") + '</p>';
  return '<div class="card-links">' + rows + (hidden.length ? '<details><summary>查看同考点题（另有 ' + hidden.length + ' 题）</summary>'
    + hidden.map(q => '<p class="meta">' + e(paperTitle(q)) + '　' + questionLink(q,
      q.studyTitle ? q.studyTitle + "（" + questionLabel(q) + "）" : questionLabel(q)) + '</p>').join("") + '</details>' : '') + '</div>';
}
function cardHTML(card) {
  const record = state.cards[card.id] || {};
  const source = cardSources(card);
  const flipped = shownCards.has(card.id);
  const frontId = "front-" + card.id, backId = "back-" + card.id;
  function faceHeader(side) {
    return '<span class="card-face-header"><span class="eyebrow">' + e(card.topic) + '</span><span class="card-side-label">' + side + '</span></span>';
  }
  return '<article class="memory-card" id="card-' + card.id + '">'
    + '<button type="button" class="card-flip' + (flipped ? ' is-flipped' : '') + '" data-action="card-flip" data-value="' + e(card.id) + '" aria-labelledby="' + (flipped ? backId : frontId) + '">'
    + '<span class="card-turn"><span class="card-face card-front" id="' + frontId + '" aria-hidden="' + flipped + '">'
    + faceHeader("题面") + '<strong class="card-question">' + e(card.front) + '</strong><span class="card-turn-label">点击翻到答案</span></span>'
    + '<span class="card-face card-back" id="' + backId + '" aria-hidden="' + !flipped + '">'
    + faceHeader("答案") + '<strong class="card-answer">' + e(card.back) + '</strong><span class="card-note">' + e(card.note) + '</span>'
    + '<span class="meta">' + e(source) + '</span><span class="card-turn-label">点击翻回题面</span></span></span></button>'
    + cardQuestionLinks(card)
    + '<div class="actions">' + button(record.favorite ? "已收藏" : "收藏", "card-favorite", card.id, "compact", 'aria-pressed="' + Boolean(record.favorite) + '"')
    + button("记住了", "card-known", card.id, "compact", 'aria-pressed="' + (record.status === "known") + '"')
    + button("还要复习", "card-review", card.id, "compact", 'aria-pressed="' + (record.status === "review") + '"') + '</div></article>';
}
function listItem(q, mode = "") {
  const record = state.exercises[q.id];
  const badges = [typeName[q.type], q.topic, q.points + " 分"];
  if (mode !== "paper") badges.unshift(paperTitle(q));
  if (mode === "practice" && q.studyTitle) badges.unshift(questionLabel(q));
  if (record?.review?.wrong) badges.push("待复习");
  else if (record?.review) badges.push("已核对");
  else if (hasWork(record)) badges.push("有草稿");
  const queueButton = mode === "practice" ? button(state.queue.includes(q.id) ? "已选入卷" : "加入组卷", "queue-toggle", q.id, "compact", 'aria-pressed="' + state.queue.includes(q.id) + '"') : "";
  return '<li class="item"><div>' + questionLink(q, mode === "practice" && q.studyTitle ? q.studyTitle : questionLabel(q)) + '<p class="meta">' + e(badges.join(" · ")) + '</p></div>' + queueButton + '</li>';
}
function practicePage() {
  const pool = questions.filter(q => q.tracks.length);
  const list = pool.filter(q => (!practiceType || q.tracks.includes(practiceType)) && (!practiceTopic || q.topic === practiceTopic)
    && (!practicePaper || paperTitle(q) === practicePaper)
    && (!wrongOnly || state.exercises[q.id]?.review?.wrong));
  return heading("练业务题", "选一道题开始练，也可以从列表选题组卷。")
    + '<div class="bar"><div class="actions"><label>题型<select id="practice-type">' + selectOptions(distinct(pool.flatMap(q => q.tracks)), practiceType, "全部题型") + '</select></label>'
    + '<label>考点<select id="practice-topic">' + selectOptions(distinct(pool.map(q => q.topic)), practiceTopic, "全部考点") + '</select></label>'
    + '<label>试卷<select id="practice-paper">' + selectOptions(papers.map(p => p.title), practicePaper, "全部试卷") + '</select></label>'
    + '<label><input type="checkbox" id="practice-wrong"' + (wrongOnly ? " checked" : "") + '>只看待复习题</label></div>'
    + '<a class="button primary" href="#queue">组卷（' + state.queue.length + '）</a></div>'
    + (list.length ? '<ul class="list">' + list.map(q => listItem(q, "practice")).join("") + '</ul>' : empty("当前筛选没有匹配的题目。"));
}
function papersPage(id) {
  const paper = byPaper.get(id) || papers[0];
  const available = questions.filter(q => q.paperId === paper.id);
  return heading("历年试卷", paper.title + " · 原卷 " + paper.total + " 个题号 / " + paper.points + " 分 · 已开放 " + available.length + " 题")
    + '<div class="bar"><label>试卷<select id="paper-catalog">' + selectOptions(papers.map(p => p.title), paper.title, "选择试卷") + '</select></label></div>'
    + distinct(available.map(q => q.type)).map(type => '<section class="subgroup"><h2>' + typeName[type] + '</h2><ul class="list">'
      + available.filter(q => q.type === type).map(q => listItem(q, "paper")).join("") + '</ul></section>').join("");
}
function savedPage() {
  const collected = cards.filter(card => state.cards[card.id]?.favorite || state.cards[card.id]?.status);
  const worked = questions.filter(q => state.exercises[q.id]?.favorite || hasWork(state.exercises[q.id]) || state.exercises[q.id]?.review);
  return heading("我的记录", "记忆进度、收藏和作答保存在当前浏览器。")
    + '<section class="subgroup"><h2>记忆卡</h2>'
    + (collected.length ? '<ul class="list">' + collected.map(card => '<li class="item"><div><a href="#cards/' + card.id + '">' + e(card.front) + '</a><p class="meta">'
       + [state.cards[card.id].favorite && "已收藏", state.cards[card.id].status === "known" && "记住了", state.cards[card.id].status === "review" && "还要复习"].filter(Boolean).join(" · ")
       + '</p></div></li>').join("") + '</ul>' : empty("收藏卡片或标记记忆进度后，就能在这里回看。")) + '</section>'
    + '<section class="subgroup"><h2>题目</h2>'
    + (worked.length ? '<ul class="list">' + worked.map(q => listItem(q)).join("") + '</ul>' : empty("作答、核对或收藏过的题目会出现在这里。")) + '</section>';
}
function tableHTML(table, cellHTML = e) {
  if (!table) return "";
  const header = table.rowHeaders
    ? '<colgroup><col></colgroup><colgroup span="2"></colgroup><colgroup span="2"></colgroup><thead><tr><th scope="col" rowspan="2">业务</th>'
      + '<th scope="colgroup" colspan="2">权责发生制</th><th scope="colgroup" colspan="2">收付实现制</th></tr>'
      + '<tr><th scope="col">收入</th><th scope="col">费用</th><th scope="col">收入</th><th scope="col">费用</th></tr></thead>'
    : '<thead><tr>' + table.columns.map(cell => '<th scope="col">' + e(cell) + '</th>').join("") + '</tr></thead>';
  return '<div class="table-wrap' + (table.rowHeaders ? ' fill-grid' : '') + '"><table>' + header + '<tbody>'
    + table.rows.map((row, rowIndex) => '<tr>' + row.map((cell, col) => table.rowHeaders && col === 0
      ? '<th scope="row">' + e(cell) + '</th>'
      : '<td' + (table.spans?.[rowIndex]?.[col] > 1 ? ' colspan="' + table.spans[rowIndex][col] + '"' : "")
        + '>' + cellHTML(cell, rowIndex, col) + '</td>').join("") + '</tr>').join("") + '</tbody></table></div>';
}
function fillTable(q, answers = null) {
  const labels = q.businesses.map((_, index) => index + 1);
  const spans = {};
  if (q.gridSummary) {
    labels.push("合计", "利润");
    spans[labels.length - 1] = [1, 2, 2];
  }
  return {
    columns:q.answerColumns,
    rowHeaders:true, spans,
    rows:labels.map((label, row) => [label, ...Array.from({length:spans[row] ? 2 : 4}, (_, col) =>
      answers ? answers[row][col + 1] ?? "—" : "")]),
  };
}
function questionBody(q) {
  return (q.sharedContext ? '<p class="context"><strong>业务题共同资料</strong><br>' + e(q.sharedContext) + '</p>' : "")
    + '<p>' + e(q.stem) + '</p>' + tableHTML(q.table)
    + (q.tables || []).map(table => '<h3>' + e(table.label) + '</h3>' + tableHTML(table)).join("")
    + (q.businesses ? '<ol class="requirement-list">' + q.businesses.map(line => '<li>' + e(line) + '</li>').join("") + '</ol>' : "")
    + (q.requirements ? '<ol class="requirement-list">' + q.requirements.map(line => '<li>' + e(line) + '</li>').join("") + '</ol>' : "");
}
function journalTable(rows, unit) {
  return { columns:["方向", "科目", "金额（" + unit + "）"], rows };
}
function answerHTML(q) {
  const key = keys[q.id];
  return '<p><strong>参考答案</strong></p>'
    + (key.choice ? '<p>' + key.choice.map(option => e(option + "．" + q.options[option])).join("　") + '</p>' : "")
    + (key.grid ? tableHTML(fillTable(q, key.grid)) + '<p class="meta">单位：' + e(key.unit) + '。— 表示本期不确认。</p>' : "")
    + '<p>' + e(key.explanation) + '</p>' + (key.journal ? tableHTML(journalTable(key.journal, key.unit)) : "");
}
const gridCellName = (row, col) => "grid-" + row + "-" + col;
function gridFields(q, record, unit) {
  const table = fillTable(q);
  return '<section class="subpart"><h3>填写' + (q.gridSummary ? '收入、费用和利润' : '收入和费用') + '（' + e(unit) + '）</h3>'
    + '<p class="meta" id="grid-help">本期不确认的格子留空或填 0。' + (q.gridSummary ? '最后填写合计和两种口径的利润。' : '') + '</p>'
    + tableHTML(table, (_, row, col) => {
      const name = gridCellName(row, col);
      const label = table.rows[row][0];
      const field = table.spans[row] ? ["权责发生制利润","收付实现制利润"][col - 1]
        : (typeof label === "number" ? "业务 " + label : label) + " " + q.answerColumns[col];
      return '<input type="text" ' + (table.spans[row] ? '' : 'inputmode="decimal" ') + 'maxlength="24" data-amount="' + name + '" aria-label="'
        + e(field) + '（' + e(unit) + '）" aria-describedby="grid-help" value="' + e(record.amounts[name]) + '">';
    }) + '</section>';
}
function journalFields(rows, unit) {
  return '<div class="journal-list">' + rows.map((row, i) => '<div class="journal-row"><select data-row="' + i + '" data-field="side" aria-label="第 ' + (i+1)
    + ' 行借贷方向"><option value="">方向</option><option' + (row.side === "借" ? " selected" : "") + '>借</option><option' + (row.side === "贷" ? " selected" : "") + '>贷</option></select>'
    + '<input type="text" maxlength="80" data-row="' + i + '" data-field="subject" aria-label="第 ' + (i+1) + ' 行科目" placeholder="科目及明细" value="' + e(row.subject) + '">'
    + '<input type="text" inputmode="decimal" maxlength="24" data-row="' + i + '" data-field="amount" aria-label="第 ' + (i+1) + ' 行金额" placeholder="' + unit + '" value="' + e(row.amount) + '">'
    + button("移除", "row-remove", i, "compact", 'aria-label="移除第 ' + (i+1) + ' 行"') + '</div>').join("") + '</div>'
    + '<div class="actions">' + button("添加分录行", "row-add", "", "compact", rows.length >= 12 ? 'disabled' : '') + '</div>';
}
function practiceForm(q, record) {
  const key = keys[q.id];
  let fields = "";
  if (key.choice) {
    fields = '<fieldset class="options"><legend>你的选择</legend>' + Object.entries(q.options).map(([id, label]) =>
      '<label><input type="' + (q.type === "multiple" ? "checkbox" : "radio") + '" name="choice" value="' + id + '"'
      + (record.selected.includes(id) ? " checked" : "") + '>' + e(id + "．" + label) + '</label>').join("") + '</fieldset>';
  }
  if (key.amounts) {
    fields += '<section class="subpart"><h3>计算结果（' + key.unit + '）</h3><div class="amounts">'
      + Object.keys(key.amounts).map(name => '<label>' + e(name) + '<input type="text" '
        + (q.signedAmounts?.includes(name) ? '' : 'inputmode="decimal" ') + 'maxlength="24" data-amount="' + e(name) + '" value="' + e(record.amounts[name]) + '"></label>').join("")
      + '</div><label class="subpart" for="process">计算过程</label><textarea id="process" rows="3" maxlength="2500" placeholder="写下你的列式或判断依据">' + e(record.process) + '</textarea></section>';
  }
  if (key.grid) fields += gridFields(q, record, key.unit);
  if (key.journal) fields += '<section class="subpart"><h3>会计分录（' + key.unit + '）</h3>' + journalFields(record.rows, key.unit) + '</section>';
  return '<form id="answer-form">' + fields + '<div class="actions"><button class="primary" type="submit">核对作答</button>'
    + button(shownHints.has(q.id) ? "收起提示" : "给我一个提示", "hint")
    + button(shownAnswers.has(q.id) ? "收起参考答案" : "看参考答案", "answer") + '</div></form>';
}
function questionPage(q) {
  const record = exercise(q);
  const tips = [keys[q.id].hint, ...(keys[q.id].furtherHints || [])];
  const openTips = shownHints.get(q.id) || 0;
  const hint = openTips ? '<div class="hint">' + tips.slice(0, openTips).map(tip => '<p>' + e(tip) + '</p>').join("")
    + (openTips < tips.length ? button("再给一步提示", "hint-next", "", "compact") : "") + '</div>' : "";
  const relatedCards = cards.filter(card => card.questions.includes(q.id));
  const feedback = record.review ? '<div class="feedback" aria-live="polite" id="feedback" data-result="' + (record.review.wrong ? "review" : "correct") + '">' + record.review.lines.map(line => '<p>' + e(line) + '</p>').join("") + '</div>' : "";
  const book = q.book
    ? '<section class="panel"><h2>回归教材</h2><p class="meta">余伦芳《会计学》第 1 版 · 印刷' + e(q.book.label) + '</p><p>' + e(q.book.note) + '</p>'
      + (q.book.image ? button("查看教材原页", "book") : "") + '</section>' : "";
  return heading(questionLabel(q), paperTitle(q) + " · " + typeName[q.type] + " · " + q.points + " 分 · " + q.topic)
    + '<div class="question-layout"><section class="question"><h2>题目</h2>' + questionBody(q) + practiceForm(q, record)
    + hint + feedback
    + (shownAnswers.has(q.id) ? '<div class="answer">' + answerHTML(q) + '</div>' : "")
    + '<div class="subpart"><label for="study-note"><strong>我想留下的</strong></label><textarea id="study-note" rows="2" maxlength="2500" placeholder="写下错因、做题方法或准备复习的内容">' + e(record.note) + '</textarea></div>'
    + '</section><aside class="side"><section class="panel"><h2>本题速记</h2><ul>' + relatedCards.map(card => '<li><a href="#cards/' + card.id + '">' + e(card.front) + '</a></li>').join("") + '</ul>'
    + '</section>' + book + '<section class="panel"><h2>收进我的记录</h2><p class="meta">' + (q.source.printedPage ? '原卷印刷第 ' + q.source.printedPage + ' 页' : '教师模拟卷 · 电子版') + '</p>'
    + '<div class="actions">' + button(record.favorite ? "已收藏" : "收藏本题", "question-favorite", q.id, "compact", 'aria-pressed="' + record.favorite + '"')
    + (q.tracks.length ? button(state.queue.includes(q.id) ? "已选入卷" : "加入组卷", "queue-toggle", q.id, "compact", 'aria-pressed="' + state.queue.includes(q.id) + '"') : "")
    + '</div></section></aside></div>';
}
function queuePage() {
  const items = state.queue.map(id => byId.get(id));
  if (!items.length) return heading("我的练习卷") + empty("还没有选题。") + '<p class="lead"><a href="#practice">返回练业务题选题</a></p>';
  return heading("我的练习卷", "已选 " + items.length + " 题 · 原题合计 " + items.reduce((sum, q) => sum + q.points, 0) + " 分")
    + '<div class="bar"><a href="#practice">继续选题</a><div class="actions">' + button("下载练习卷 PDF", "paper-pdf", "", "primary") + button("下载参考答案 PDF", "key-pdf") + '</div></div>'
    + '<ol class="list queue">' + items.map((q, i) => '<li class="item"><div><p><strong>' + (i+1) + '．</strong>' + questionLink(q) + '</p><p class="meta">' + e(paperTitle(q) + " · " + typeName[q.type] + " · " + q.topic) + '</p></div><div class="actions">'
      + button("上移", "queue-up", q.id, "", i === 0 ? "disabled" : "")
      + button("下移", "queue-down", q.id, "", i === items.length - 1 ? "disabled" : "")
      + button("移出", "queue-toggle", q.id) + '</div></li>').join("") + '</ol>'
    + '<section class="subgroup panel"><h2>卷面预览</h2>' + items.map((q, i) => '<div class="subgroup"><h3>' + (i+1) + '．' + e(questionLabel(q)) + '（' + q.points + ' 分）</h3>'
      + '<p class="meta">' + e(paperTitle(q)) + '</p>' + questionBody(q) + (keys[q.id].grid ? '<p class="meta">填写收入和费用（' + e(keys[q.id].unit) + '）</p>' + tableHTML(fillTable(q)) : "")
      + (keys[q.id].choice ? '<p>' + Object.entries(q.options).map(([id, label]) => e(id + "．" + label)).join("　") + '</p>' : "") + '</div>').join("") + '</section>';
}
function render({ navigate = false, focusAction = null } = {}) {
  const [view, id] = location.hash.slice(1).split("/");
  activeQuestion = view === "question" ? byId.get(id) : null;
  if (navigate && view === "cards" && id) {
    cardTopic = "";
    favoriteOnly = false;
  }
  const pages = {home, cards:cardsPage, practice:practicePage, papers:papersPage, saved:savedPage, queue:queuePage};
  main.innerHTML = activeQuestion ? questionPage(activeQuestion) : (pages[view] || home)(id);
  accountingSelectMenu.mount(main);
  document.querySelectorAll("[data-nav]").forEach(link => {
    if (link.dataset.nav === view || (view === "queue" && link.dataset.nav === "practice")) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  if (navigate) {
    window.scrollTo(0, 0);
    main.focus({ preventScroll:true });
    if (view === "cards" && id) document.getElementById("card-" + id)?.scrollIntoView({ block:"center" });
  } else if (focusAction) {
    [...main.querySelectorAll("[data-action]")].find(b => b.dataset.action === focusAction.action && b.dataset.value === focusAction.value)?.focus({ preventScroll:true });
  }
}

function numberValue(value, signed = false) {
  const text = String(value ?? "").normalize("NFKC").trim().replace(/^−/, "-");
  if (!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(text)) return NaN;
  if (!signed && text.startsWith("-")) return NaN;
  const amount = Number(text.replace(/,/g, ""));
  return Number.isFinite(amount) ? amount : NaN;
}
const journalAliases = new Map([
  ["应交税费增进", "应交税费应交增值税进项税额"],
  ["应交税费增销", "应交税费应交增值税销项税额"],
]);
function accountName(value) {
  const name = value.normalize("NFKC").trim().replace(/[\s\-—–－:：（）()]/g, "");
  return journalAliases.get(name) ?? name.replace(/^(库存商品|生产成本)([AB])产品$/, "$1$2");
}
function check(q, record) {
  const key = keys[q.id], lines = [];
  let wrong = false;
  if (!record.selected.length && !Object.values(record.amounts).some(x => x.trim()) && !record.rows.some(row => row.amount.trim() || row.subject.trim()) && !record.process.trim()) return null;
  if (key.choice) {
    wrong = [...record.selected].sort().join() !== [...key.choice].sort().join();
    return { wrong, lines:[wrong ? "选项还需核对。" + key.hint : "选项正确。"] };
  }
  if (key.amounts) {
    const failed = Object.entries(key.amounts).filter(([name, expected]) => numberValue(record.amounts[name], q.signedAmounts?.includes(name)) !== expected).map(([name]) => name);
    wrong ||= !!failed.length;
    lines.push(failed.length ? "待核对金额：" + failed.join("、") + "。请按题设单位填写。" : "计算结果正确。");
    if (!record.process.trim()) {
      wrong = true;
      lines.push("请补写计算过程。");
    } else lines.push("已保留你写的过程，可展开参考答案逐步自查。");
  }
  if (key.grid) {
    const failed = key.grid.filter((row, index) => row.slice(1).some((expected, col) => {
      const value = (record.amounts[gridCellName(index, col + 1)] ?? "").trim();
      return expected === null ? value !== "" && numberValue(value) !== 0 : numberValue(value, row[0] === "利润") !== expected;
    })).map(row => row[0]);
    wrong ||= failed.length > 0;
    lines.push(failed.length
      ? "已核对正确 " + (key.grid.length - failed.length) + " / " + key.grid.length + " 行。"
        + (q.gridSummary ? " 请再检查：" + failed.map(label => typeof label === "number" ? "业务 " + label : label).join("、") + "。"
          : "请再检查第 " + failed.join("、") + " 行。")
      : q.gridSummary ? "六笔业务、合计和两种口径的利润全部正确。" : "六行金额和确认时点全部正确。");
  }
  if (key.journal) {
    const actual = record.rows.filter(row => row.subject.trim() || row.amount.trim());
    const canonical = (side, subject, amount) => JSON.stringify([side, accountName(subject), amount]);
    const entered = actual.map(row => canonical(row.side, row.subject, numberValue(row.amount))).sort();
    const expected = key.journal.map(row => canonical(...row)).sort();
    if (entered.join("|") === expected.join("|")) lines.push("分录的科目、方向和金额正确。");
    else {
      wrong = true;
      const totals = {借:0, 贷:0};
      actual.forEach(row => { totals[row.side] += numberValue(row.amount); });
      if (!actual.length) lines.push("请填写本题分录。");
      else if (actual.some(row => !row.side || !row.subject.trim() || !Number.isFinite(numberValue(row.amount)))) lines.push("请补齐每行的借贷方向、科目和有效金额。");
      else if (Math.abs(totals.借 - totals.贷) > 0.000001) lines.push("借贷金额不相等，先核对各行方向和金额。");
      else lines.push("借贷金额平衡，仍需核对科目、借贷方向、明细和各行金额。");
    }
  }
  return { wrong, lines };
}

function exportCards() {
  const selection = visibleCards();
  const groups = distinct(selection.map(c => c.topic)).map(topic => ({
    heading:topic, blocks:selection.filter(c => c.topic === topic).map(c => [
      {text:c.front,bold:true}, {text:c.back}, {text:c.note,size:15},
      {text:cardSources(c),size:14},
    ]),
  }));
  if (groups.length) accountingPDF.download("会计学背诵卡", [favoriteOnly ? "我的收藏" : "已核卡片", cardTopic || "全部专题", selection.length + " 张"].join(" · "), groups);
}
function exportPaper(withAnswers) {
  const items = state.queue.map(id => byId.get(id));
  const totalPoints = items.reduce((sum, q) => sum + q.points, 0);
  const groups = [];
  items.forEach((q, i) => {
    const key = keys[q.id];
    const context = withAnswers ? null : q.sharedContext || null;
    if (!groups.length || groups.at(-1).context !== context || groups.at(-1).paperId !== q.paperId) {
      const introduction = context
        ? [{text:"业务题共同资料　" + context.replace(/，每个分录2分，共30分。$/, "。"),size:15}] : [];
      groups.push({context, paperId:q.paperId, introduction, blocks:[]});
    }
    const block = [{text:(i+1) + "．原卷" + questionLabel(q) + " · " + typeName[q.type] + " · " + q.points + " 分",bold:true},
      {text:paperTitle(q),size:14}];
    groups.at(-1).blocks.push(block);
    if (withAnswers) {
      if (key.choice) block.push({text:"正确选项：" + key.choice.join("、"),bold:true});
      if (key.grid) block.push({text:"单位：" + key.unit + "。— 表示本期不确认。",size:15}, {table:fillTable(q, key.grid)});
      block.push({text:key.explanation});
      if (key.journal) block.push({table:journalTable(key.journal,key.unit)});
      return;
    }
    block.push({text:q.stem});
    if (q.table) block.push({table:q.table});
    if (q.pdfTable) block.push({table:q.pdfTable});
    else for (const table of q.tables || []) block.push({text:table.label,size:15}, {table});
    if (q.requirements) q.requirements.forEach((line,index) => block.push({text:(index+1) + "．" + line}));
    if (key.grid) {
      q.businesses.forEach((line,index) => block.push({text:(index+1) + "．" + line}));
      block.push({text:"单位：" + key.unit + "。本期不确认的格子可留空。",size:15}, {table:fillTable(q)});
    }
    if (key.choice) Object.entries(q.options).forEach(([id,label]) => block.push({text:id + "．" + label,size:16}));
    if (key.amounts) block.push({space:q.workLines || ([39,40].includes(q.originalNumber) ? 5 : 3)});
    if (key.journal) {
      const blankRows = Array.from({length:Math.max(4, key.journal.length)}, () => ["","",""]);
      block.push({table:journalTable(blankRows,key.unit)});
    }
  });
  if (groups.length) accountingPDF.download(withAnswers ? "会计学练习卷参考答案" : "会计学专项练习卷",
    (new Set(items.map(q => q.paperId)).size > 1 ? "跨卷专项" : paperTitle(items[0])) + " · " + items.length + " 题 / " + totalPoints + " 分", groups);
}
main.addEventListener("input", event => {
  if (!activeQuestion) return;
  const target = event.target, record = exercise(activeQuestion);
  if (target.name === "choice") record.selected = [...main.querySelectorAll('[name="choice"]:checked')].map(input => input.value);
  else if (target.dataset.amount) record.amounts[target.dataset.amount] = target.value;
  else if (target.dataset.field) record.rows[Number(target.dataset.row)][target.dataset.field] = target.value;
  else if (target.id === "process") record.process = target.value;
  else if (target.id === "study-note") record.note = target.value;
  else return;
  persist();
});
main.addEventListener("change", event => {
  const { id, checked, value } = event.target;
  if (id === "card-topic") cardTopic = value;
  else if (id === "card-favorite") favoriteOnly = checked;
  else if (id === "practice-type") practiceType = value;
  else if (id === "practice-topic") practiceTopic = value;
  else if (id === "practice-paper") practicePaper = value;
  else if (id === "paper-catalog") {
    const paper = papers.find(p => p.title === value);
    if (paper) location.hash = "papers/" + paper.id;
    else render();
    return;
  }
  else if (id === "practice-wrong") wrongOnly = checked;
  else return;
  render();
  accountingSelectMenu.focus(document.getElementById(id));
});
main.addEventListener("submit", event => {
  if (event.target.id !== "answer-form" || !activeQuestion) return;
  event.preventDefault();
  const record = exercise(activeQuestion), result = check(activeQuestion, record);
  if (!result) { message("先填写你的作答。"); return; }
  record.review = result;
  persist();
  render();
  document.getElementById("feedback")?.scrollIntoView({ block:"nearest" });
});
main.addEventListener("click", event => {
  const control = event.target.closest("[data-action]");
  if (!control) return;
  const { action, value } = control.dataset, q = activeQuestion;
  if (action === "card-flip") {
    const flipped = control.classList.toggle("is-flipped");
    if (flipped) shownCards.add(value);
    else shownCards.delete(value);
    const front = control.querySelector(".card-front"), back = control.querySelector(".card-back");
    front.setAttribute("aria-hidden", String(flipped));
    back.setAttribute("aria-hidden", String(!flipped));
    control.setAttribute("aria-labelledby", flipped ? back.id : front.id);
    return;
  }
  if (["card-pdf","paper-pdf","key-pdf"].includes(action)) {
    try {
      if (action === "card-pdf") exportCards();
      else exportPaper(action === "key-pdf");
      message("PDF 已生成。");
    } catch (error) { message(error.message || "暂时无法生成 PDF。"); }
    return;
  }
  if (action === "book") {
    const dialog = document.getElementById("book-dialog");
    const source = dialog.querySelector("img");
    const title = "教材原页 · 印刷" + q.book.label;
    dialog.querySelector("h2").textContent = title;
    source.alt = "余伦芳《会计学》" + title;
    source.src = "assets/" + q.book.image;
    dialog.showModal();
    return;
  }
  if (action === "hint") {
    if (shownHints.has(q.id)) shownHints.delete(q.id); else shownHints.set(q.id, 1);
  } else if (action === "hint-next") {
    const depth = shownHints.get(q.id) || 1;
    shownHints.set(q.id, Math.min(depth + 1, 1 + (keys[q.id].furtherHints?.length || 0)));
  } else if (action === "answer") {
    if (shownAnswers.has(q.id)) shownAnswers.delete(q.id); else shownAnswers.add(q.id);
  } else if (action.startsWith("card-")) {
    const record = state.cards[value] ??= {};
    if (action === "card-favorite") record.favorite = !record.favorite;
    else record.status = action === "card-known" ? "known" : "review";
  } else if (action === "queue-toggle") {
    const index = state.queue.indexOf(value);
    if (index === -1) state.queue.push(value); else state.queue.splice(index,1);
  } else if (action === "queue-up" || action === "queue-down") {
    const i = state.queue.indexOf(value), next = i + (action === "queue-up" ? -1 : 1);
    if (i < 0 || next < 0 || next >= state.queue.length) return;
    [state.queue[i],state.queue[next]] = [state.queue[next],state.queue[i]];
  } else if (action === "question-favorite") {
    const record = exercise(q);
    record.favorite = !record.favorite;
  } else if (action === "row-add" || action === "row-remove") {
    const rows = exercise(q).rows;
    if (action === "row-add") rows.push({side:"",subject:"",amount:""});
    else rows.splice(Number(value),1);
  } else return;
  persist();
  render({ focusAction:{action,value} });
});
window.addEventListener("hashchange", () => render({ navigate:true }));
render({ navigate:true });
