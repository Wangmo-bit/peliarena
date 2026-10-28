/* PELIARENA / PAPER RIOT — v1 frontend
   Uses the shared window.Peli engine. No build step, no external dependencies. */
(() => {
  'use strict';

  // The prompt is owned by the shared engine; never duplicate its text here.
  const NO_PROMPT = '—';
  const LANG_KEY = 'peliarena-v1-lang';
  const GAME_KEY = 'peliarena-demo-v1';
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const pad2 = n => String(n).padStart(2, '0');

  const I18N = {
    zh: {
      brandSub: 'FIGHT CARD CLUB · 非官方',
      navAria: '原型版本',
      navAll: '全部原型',
      badge: '非官方 · 演示',
      langSwitch: '切换到 English',
      ticker: '同一道题 · {birds} 只鹈鹕 · {fights} 场匿名对决 · 只看画，不看模型 · 赢家守擂 · 输家揭晓 · 本机榜单',
      heroKicker: '第 001 期 · 非官方鹈鹕格斗夜',
      titleZh: '鹈鹕大战',
      heroLede: '同一条提示词，八只鹈鹕，七场匿名对决。只看画，不看模型。',
      dealCta: '发牌 · 开战',
      dealSub: '随机洗牌 · 本机进行',
      dealHint: '随机发牌 · 赢家守擂 · 7 场定冠军',
      statsAria: '演示规模：{birds} 只鹈鹕，{fights} 场对决，1 位冠军',
      statBirds: '只鹈鹕',
      statFights: '场对决',
      statChampion: '位冠军',
      demoTag: 'DEMO',
      prodNote: '正式版目标 40 只 / 39 场，本演示未实现。',
      rulesLink: '先读规则',
      fanSeal: 'SEALED DECK',
      fanBandNote: '8 张 · 本机洗牌',
      stickerBlind: '匿名投票',
      stickerReveal: '模型揭晓',
      arenaKicker: 'THE TABLE / 牌桌',
      arenaTitle: '匿名对决',
      roundWord: 'ROUND',
      roundAria: '第 {round} 场，共 {total} 场',
      deckLabel: '牌堆 DECK',
      meterLeft: '剩余',
      streakLabel: '连胜 STREAK',
      cardHelp: '你的选择立即计分：胜者 +1，败者 −1。每场只揭晓输家的模型。',
      contestantA: 'CONTESTANT A / 首发',
      contestantB: 'CONTESTANT B / 首发',
      defender: 'DEFENDER / 守擂',
      challenger: 'CHALLENGER / 挑战',
      pick: '选它 PICK →',
      winnerTag: 'STAYS / 守擂',
      loserTag: 'OUT / 出局',
      winnerStamp: '守擂 STAYS',
      koSub: '出局 · DEFEATED',
      voteHint: '点一张牌投票 · 只看画',
      scoreRule: '胜者 +1 · 败者 −1',
      voteAriaA: 'A 牌，匿名鹈鹕插画。投票选这张。',
      voteAriaB: 'B 牌，匿名鹈鹕插画。投票选这张。',
      winnerAria: '{card} 牌，本场胜者，继续守擂。',
      loserAria: '{card} 牌，本场出局。输家模型已在下方揭晓。',
      revealTag: 'LOSER REVEALED / 输家揭晓',
      revealLine: '落败的是 {name}。胜者 +1，败者 −1。',
      skip: '跳过揭晓',
      skipAria: '跳过揭晓，直接进入下一场',
      liveIdle: '准备就绪。{birds} 只鹈鹕，{fights} 场对决。',
      liveBattle: '第 {round} 场，共 {total} 场。点一张牌投票。',
      liveReveal: '第 {round} 场：{name} 出局。胜者 +1，败者 −1。',
      liveComplete: '冠军是 {name}。完整榜单已解锁。',
      resultHint: '模型身份只在输家揭晓或最终加冕时公开。',
      sealedKicker: 'THE BOARD / 榜单',
      boardAria: '本机榜单',
      sealedTitle: '榜单封存',
      sealedBody: '打完 7 场，蜡封自己裂开。',
      sealedMeta: 'LOCAL ONLY · 本机数据',
      boardTitle: '本机野榜',
      boardSub: '按累计得分排序 · 仅保存在当前浏览器',
      boardRank: '名次',
      boardCard: '卡片 / 模型',
      boardWins: '胜',
      boardLosses: '负',
      boardMatches: '场',
      boardScore: '得分',
      boardNote: '再次开打会隐藏榜单，但累计分会保留。',
      champKicker: 'THE LAST BIRD STANDING / 最后一只鹈鹕',
      champZh: '冠军',
      champBody: '你把它留到了最后。',
      champScoreLabel: '最终得分',
      champRecord: '{wins} 胜 · {losses} 负 · {matches} 场',
      champDetails: '查看档案',
      replay: '再打一轮',
      replaySub: '累计分保留',
      replayNote: '累计分会保留；新一轮重新洗牌。',
      champLocal: '本机数据 · 无真实模型结果',
      champArtAria: '冠军作品：{name}',
      rulesKicker: 'THE RULES / 规则',
      rulesTitle: '看画，不看名字。',
      rulesLede: '不拼参数，拼眼缘。这张 AI 野榜，由你投出来。',
      r1t: '同一道题',
      r1b: '正式测试会用同一条中文提示词，完整题目印在下方。演示卡是项目自绘的示意 SVG。',
      r2t: '随机对打',
      r2b: '洗牌开局。每场两张匿名卡；赢家守擂，下一只未出场的鹈鹕补位。',
      r3t: '输家揭晓',
      r3b: '每场只揭晓输家的模型。胜者 +1，败者 −1。输家会撕开纸张、盖下 OUT 章。',
      r4t: '打完开榜',
      r4b: '7 场后加冕，解锁完整本机榜单、卡片档案和统一提示词。',
      promptLabel: 'THE PROMPT / 统一提示词',
      promptLocaleNote: '提示词固定为中文，不随界面语言改变。',
      disclosureTitle: '演示声明',
      disclosure: '8 张图均为项目自绘插画示意 SVG，并非 AI 模型生成；模型名称为虚构演示标签；榜单仅存于当前浏览器；40 只 / 39 场的正式测试尚未运行。',
      dossierKicker: 'CARD DOSSIER / 卡片档案',
      dossierTitle: '卡片档案',
      modelLabel: '模型',
      providerLabel: '平台 / 供应商',
      versionLabel: '版本',
      dateLabel: '生成日期',
      durationLabel: '耗时',
      notGenerated: '未生成（演示样本）',
      notGeneratedShort: '—',
      dossierPromptLabel: 'SHARED PROMPT / 统一提示词',
      copy: '复制提示词',
      copied: '已复制',
      copyFail: '复制失败，请手动选择',
      save: '保存 SVG',
      saved: '已开始下载',
      close: '关闭',
      dossierNote: '演示档案：图形为项目自绘示意 SVG；模型名称为虚构标签；未使用真实模型生成，也不代表任何真实测试结果。',
      dossierArtAria: '卡片作品：{name}',
      demoFixture: 'DEMO FIXTURE / 演示样本',
      footerTag: '非官方 · 本地原型 · 无真实 AI 结果',
      footerFine: '所有图形为插画示意 SVG；没有上传、登录、跨用户榜单或真实模型排名。',
      engineMissing: '共享引擎未加载',
      engineMissingBody: '缺少 ../shared/peli.js，或引擎初始化失败。请确认文件存在后刷新。',
      rankAria: '第 {rank} 名，{model}，{nick}，得分 {score}，{wins} 胜 {losses} 负 {matches} 场。打开卡片档案。'
    },
    en: {
      brandSub: 'FIGHT CARD CLUB · UNOFFICIAL',
      navAria: 'Prototype versions',
      navAll: 'All prototypes',
      badge: 'UNOFFICIAL · DEMO',
      langSwitch: 'Switch to Chinese',
      ticker: 'ONE PROMPT · {birds} PELICANS · {fights} BLIND FIGHTS · JUDGE THE ART, NOT THE MODEL · WINNER STAYS · LOSER REVEALED · LOCAL SCORES',
      heroKicker: 'ISSUE NO. 001 · UNOFFICIAL PELICAN FIGHT NIGHT',
      titleZh: 'PELICAN BATTLE',
      heroLede: 'One prompt. Eight pelicans. Seven blind fights. Judge the artwork, not the model.',
      dealCta: 'DEAL · FIGHT',
      dealSub: 'SHUFFLED ON THIS DEVICE',
      dealHint: 'Shuffle · winner stays · 7 fights to a champion',
      statsAria: 'Demo scale: {birds} pelicans, {fights} fights, 1 champion',
      statBirds: 'PELICANS',
      statFights: 'FIGHTS',
      statChampion: 'CHAMPION',
      demoTag: 'DEMO',
      prodNote: 'Production target: 40 birds / 39 fights. Not implemented in this demo.',
      rulesLink: 'Read the rules',
      fanSeal: 'SEALED DECK',
      fanBandNote: '8 CARDS · LOCAL SHUFFLE',
      stickerBlind: 'BLIND VOTE',
      stickerReveal: 'MODEL REVEAL',
      arenaKicker: 'THE TABLE / FIGHT CARD',
      arenaTitle: 'BLIND DUEL',
      roundWord: 'ROUND',
      roundAria: 'Fight {round} of {total}',
      deckLabel: 'DECK',
      meterLeft: 'LEFT',
      streakLabel: 'STREAK',
      cardHelp: "Your pick scores immediately: winner +1, loser −1. Each fight reveals only the loser's model.",
      contestantA: 'CONTESTANT A',
      contestantB: 'CONTESTANT B',
      defender: 'DEFENDER',
      challenger: 'CHALLENGER',
      pick: 'PICK →',
      winnerTag: 'STAYS',
      loserTag: 'OUT',
      winnerStamp: 'STAYS',
      koSub: 'OUT · DEFEATED',
      voteHint: 'Tap a card to vote · judge the art',
      scoreRule: 'WINNER +1 · LOSER −1',
      voteAriaA: 'Card A, anonymous pelican artwork. Vote for this card.',
      voteAriaB: 'Card B, anonymous pelican artwork. Vote for this card.',
      winnerAria: "Card {card}, this fight's winner. It stays.",
      loserAria: "Card {card}, out of this fight. The loser's model is revealed below.",
      revealTag: 'LOSER REVEALED',
      revealLine: '{name} is out. Winner +1, loser −1.',
      skip: 'Skip reveal',
      skipAria: 'Skip the reveal and go to the next fight',
      liveIdle: 'Ready. {birds} pelicans, {fights} fights.',
      liveBattle: 'Fight {round} of {total}. Tap a card to vote.',
      liveReveal: 'Fight {round}: {name} is out. Winner +1, loser −1.',
      liveComplete: 'Champion: {name}. The full board is unlocked.',
      resultHint: 'Model identities stay hidden until a loser is revealed or the champion is crowned.',
      sealedKicker: 'THE BOARD',
      boardAria: 'Local board',
      sealedTitle: 'BOARD SEALED',
      sealedBody: 'Finish all 7 fights. The wax seal breaks itself.',
      sealedMeta: 'LOCAL ONLY · THIS BROWSER',
      boardTitle: 'LOCAL BOARD',
      boardSub: 'Ranked by total score · stored in this browser only',
      boardRank: 'RANK',
      boardCard: 'CARD / MODEL',
      boardWins: 'W',
      boardLosses: 'L',
      boardMatches: 'M',
      boardScore: 'SCORE',
      boardNote: 'Starting again hides the board; accumulated scores stay.',
      champKicker: 'THE LAST BIRD STANDING',
      champZh: 'WINNER',
      champBody: 'You kept it to the last fight.',
      champScoreLabel: 'FINAL SCORE',
      champRecord: '{wins}W · {losses}L · {matches}M',
      champDetails: 'Open dossier',
      replay: 'Play again',
      replaySub: 'SCORES CARRY OVER',
      replayNote: 'Scores carry over. The next round reshuffles.',
      champLocal: 'Local data · no real model results',
      champArtAria: 'Champion artwork: {name}',
      rulesKicker: 'THE RULES',
      rulesTitle: 'Judge the art. Not the name.',
      rulesLede: 'No benchmark numbers. Just your taste. Vote an unofficial AI ranking into existence.',
      r1t: 'ONE PROMPT',
      r1b: 'The real test uses one shared Chinese prompt, printed below. Demo cards are fixture SVGs drawn for this prototype.',
      r2t: 'RANDOM DUELS',
      r2b: 'Shuffle, then fight. The winner stays; the next undrawn pelican steps in.',
      r3t: 'LOSER REVEALED',
      r3b: "Each fight reveals only the loser's model. Winner +1, loser −1. The loser tears and gets stamped OUT.",
      r4t: 'FINISH TO UNLOCK',
      r4b: 'After 7 fights: champion, full local board, dossiers and the shared prompt.',
      promptLabel: 'THE PROMPT / FIXED',
      promptLocaleNote: 'The prompt stays in Chinese in both languages.',
      disclosureTitle: 'DEMO NOTICE',
      disclosure: 'All 8 artworks are fixture SVGs drawn for this prototype, not AI output. Model names are fictional demo labels. Scores live only in this browser. The 40-bird / 39-fight production test has not been run.',
      dossierKicker: 'CARD DOSSIER',
      dossierTitle: 'CARD DOSSIER',
      modelLabel: 'MODEL',
      providerLabel: 'PROVIDER',
      versionLabel: 'VERSION',
      dateLabel: 'GENERATED',
      durationLabel: 'DURATION',
      notGenerated: 'Not generated (demo fixture)',
      notGeneratedShort: '—',
      dossierPromptLabel: 'SHARED PROMPT',
      copy: 'Copy prompt',
      copied: 'Copied',
      copyFail: 'Copy failed — select it manually',
      save: 'Save SVG',
      saved: 'Download started',
      close: 'Close',
      dossierNote: 'Demo dossier: fixture SVG drawn for this prototype. Model names are fictional labels; no real model output or test result is represented.',
      dossierArtAria: 'Card artwork: {name}',
      demoFixture: 'DEMO FIXTURE',
      footerTag: 'UNOFFICIAL · LOCAL PROTOTYPE · NO REAL AI RESULTS',
      footerFine: 'All artwork is illustrative fixture SVG. No uploads, accounts, cross-user board or real model rankings.',
      engineMissing: 'Shared engine not loaded',
      engineMissingBody: 'Missing ../shared/peli.js, or the engine failed to initialise. Check the file and reload.',
      rankAria: 'Rank {rank}, {model}, {nick}, score {score}, {wins} wins, {losses} losses, {matches} matches. Open the card dossier.'
    }
  };

  const state = {
    lang: 'zh',
    snap: null,
    prevPhase: null,
    total: 7,
    birdsCount: 8,
    renderedPairKey: '',
    revealKey: '',
    announcedKey: '',
    lastWinnerId: null,
    champArtId: '',
    dossierArtId: '',
    dialogBird: null,
    copyKind: '',
    copyTimer: 0,
    focusSkipOnReveal: false,
    focusArenaOnBattle: false,
    game: null,
    booted: false
  };

  const el = {};
  let resizeTimer = 0;

  /* ─────────────── text helpers ─────────────── */

  function t(key) {
    const table = I18N[state.lang] || I18N.zh;
    return table[key] != null ? table[key] : (I18N.zh[key] != null ? I18N.zh[key] : key);
  }

  function fmt(template, vars) {
    if (!template) return '';
    return String(template).replace(/\{(\w+)\}/g, (match, key) => {
      return vars && Object.prototype.hasOwnProperty.call(vars, key) ? vars[key] : match;
    });
  }

  function nickname(bird) {
    if (!bird) return '';
    return state.lang === 'zh'
      ? (bird.nameZh || bird.nameEn || bird.model || '')
      : (bird.nameEn || bird.nameZh || bird.model || '');
  }

  function scoreText(score) {
    return score > 0 ? '+' + score : String(score);
  }

  function prefersReduced() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function getBirds() {
    return Array.isArray(window.Peli && window.Peli.birds) ? window.Peli.birds : [];
  }

  function findBird(id) {
    return getBirds().find(b => b.id === id) || null;
  }

  function sharedPrompt() {
    return (window.Peli && typeof window.Peli.prompt === 'string' && window.Peli.prompt)
      ? window.Peli.prompt
      : NO_PROMPT;
  }

  function syncPrompt() {
    const prompt = sharedPrompt();
    if (el.rulesPrompt) el.rulesPrompt.textContent = prompt;
    if (el.dossierPrompt) el.dossierPrompt.textContent = prompt;
    if (el.arenaPrompt) el.arenaPrompt.textContent = prompt;
    return prompt;
  }

  function focusSoon(node) {
    if (!node) return;
    requestAnimationFrame(() => {
      try { node.focus({ preventScroll: true }); } catch (err) { /* no-op */ }
    });
  }

  /* ─────────────── language ─────────────── */

  function readStoredLang() {
    try {
      return localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'zh';
    } catch (err) {
      return 'zh';
    }
  }

  function storeLang() {
    try { localStorage.setItem(LANG_KEY, state.lang); } catch (err) { /* local only */ }
  }

  function updateLangButton() {
    $$('[data-lang-opt]').forEach(node => {
      node.classList.toggle('is-on', node.getAttribute('data-lang-opt') === state.lang);
    });
  }

  function applyI18n() {
    document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
    document.body.dataset.lang = state.lang;

    $$('[data-i]').forEach(node => {
      const key = node.getAttribute('data-i');
      const value = t(key);
      if (value != null) node.textContent = value;
    });
    $$('[data-i-aria]').forEach(node => {
      const key = node.getAttribute('data-i-aria');
      const value = t(key);
      if (value != null) node.setAttribute('aria-label', value);
    });

    document.title = state.lang === 'zh'
      ? 'PELIARENA · 鹈鹕大战 — PAPER RIOT'
      : 'PELIARENA · Pelican Fight Night — PAPER RIOT';

    updateLangButton();
    syncCounts();
    buildTicker();
  }

  function toggleLang() {
    state.lang = state.lang === 'zh' ? 'en' : 'zh';
    storeLang();
    applyI18n();
    refreshDynamic();
  }

  function refreshDynamic() {
    if (!state.snap) return;
    syncPrompt();
    const s = state.snap;
    updateArenaChrome(s);
    updateCardUI(s);
    if (s.phase === 'reveal') updateRevealUI(s);
    if (s.phase === 'complete') {
      renderChampion(s, false);
      renderBoard(s);
    }
    if (state.dialogBird) renderDossier(state.dialogBird);
    if (state.copyKind) el.copyStatus.textContent = t(state.copyKind);
  }

  /* ─────────────── counts / ticker / pips ─────────────── */

  function syncCounts() {
    const birds = getBirds();
    if (birds.length) state.birdsCount = birds.length;
    if (state.snap && Number.isFinite(state.snap.total)) state.total = state.snap.total;
    else state.total = Math.max(1, state.birdsCount - 1);

    if (el.statBirds) el.statBirds.textContent = pad2(state.birdsCount);
    if (el.statFights) el.statFights.textContent = pad2(state.total);
    if (el.fanBandCount) el.fanBandCount.textContent = pad2(state.birdsCount);
    if (el.rallyStamps) {
      el.rallyStamps.setAttribute('aria-label', fmt(t('statsAria'), {
        birds: state.birdsCount,
        fights: state.total
      }));
    }

    if (el.pips && el.pips.children.length !== state.total) buildPips(state.total);
    updatePips(state.snap);
  }

  function buildTicker() {
    if (!el.tickerTrack) return;
    const text = fmt(t('ticker'), {
      birds: pad2(state.birdsCount),
      fights: pad2(state.total)
    });
    el.tickerTrack.replaceChildren();
    for (let i = 0; i < 4; i += 1) {
      const span = document.createElement('span');
      span.textContent = text;
      el.tickerTrack.appendChild(span);
    }
  }

  function buildPips(total) {
    if (!el.pips) return;
    el.pips.replaceChildren();
    for (let i = 0; i < total; i += 1) {
      const pip = document.createElement('span');
      pip.setAttribute('aria-hidden', 'true');
      el.pips.appendChild(pip);
    }
  }

  function updatePips(snap) {
    if (!el.pips) return;
    const round = snap && snap.round ? snap.round : 1;
    const complete = snap && snap.phase === 'complete';
    Array.from(el.pips.children).forEach((pip, index) => {
      const n = index + 1;
      pip.classList.toggle('is-done', complete || n < round);
      pip.classList.toggle('is-now', !complete && n === round);
    });
  }

  function updateArenaChrome(s) {
    if (!s || !el.roundNum) return;
    const round = Math.max(1, Math.min(state.total, s.round || 1));
    el.roundNum.textContent = pad2(round);
    el.roundTotal.textContent = '/ ' + pad2(state.total);
    el.roundAria.textContent = fmt(t('roundAria'), { round, total: state.total });

    const remaining = Number.isFinite(s.remaining) ? Math.max(0, s.remaining) : 0;
    el.deckLeft.textContent = pad2(remaining);
    el.streakVal.textContent = s.streak > 0 ? '×' + s.streak : '—';

    updatePips(s);
  }

  /* ─────────────── artwork injection ─────────────── */

  function setArtLabel(host, label) {
    if (!host) return;
    if (label) {
      host.removeAttribute('aria-hidden');
      host.setAttribute('role', 'img');
      host.setAttribute('aria-label', label);
    } else {
      host.setAttribute('aria-hidden', 'true');
      host.removeAttribute('role');
      host.removeAttribute('aria-label');
    }
  }

  function setArt(host, bird, fit, opts) {
    if (!host) return;
    const options = opts || {};
    host.replaceChildren();
    host.classList.toggle('is-empty', !bird || typeof bird.svg !== 'string');

    if (!bird || typeof bird.svg !== 'string') {
      setArtLabel(host, options.accessible ? (options.label || '') : '');
      return;
    }

    host.innerHTML = bird.svg;
    const svg = host.querySelector('svg');
    if (!svg) {
      host.replaceChildren();
      host.classList.add('is-empty');
      setArtLabel(host, options.accessible ? (options.label || '') : '');
      return;
    }

    // Fixture SVG is trusted, but keep it inert and strip metadata that could leak identity.
    svg.querySelectorAll('script, foreignObject').forEach(node => node.remove());
    svg.querySelectorAll('title').forEach(node => node.remove());
    svg.querySelectorAll('*').forEach(node => {
      Array.from(node.attributes).forEach(attr => {
        const name = attr.name.toLowerCase();
        if (name.startsWith('on') || name === 'title') node.removeAttribute(attr.name);
      });
    });
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    svg.setAttribute('preserveAspectRatio', fit === 'contain' ? 'xMidYMid meet' : 'xMidYMid slice');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.width = '100%';
    svg.style.height = '100%';
    svg.style.display = 'block';

    setArtLabel(host, options.accessible ? (options.label || '') : '');
  }

  /* ─────────────── fan ─────────────── */

  function buildFan(birds) {
    if (!el.fan) return;
    el.fan.replaceChildren();
    const accents = ['var(--tomato)', 'var(--cobalt)', 'var(--ink)', 'var(--saffron)'];

    birds.forEach((bird, i) => {
      const card = document.createElement('div');
      card.className = 'fan-card';
      card.setAttribute('aria-hidden', 'true');
      card.style.setProperty('--accent', accents[i % accents.length]);

      const top = document.createElement('span');
      top.className = 'fan-card__top';
      const topName = document.createElement('span');
      topName.textContent = 'PELIARENA';
      const topNo = document.createElement('i');
      topNo.textContent = 'NO.' + pad2(i + 1);
      top.append(topName, topNo);

      const art = document.createElement('span');
      art.className = 'fan-card__art';
      setArt(art, bird, 'cover');

      const foot = document.createElement('span');
      foot.className = 'fan-card__foot';
      const footNo = document.createElement('b');
      footNo.textContent = pad2(i + 1);
      const footLabel = document.createElement('span');
      footLabel.textContent = 'ILLUSTRATION';
      foot.append(footNo, footLabel);

      card.append(top, art, foot);
      el.fan.appendChild(card);
    });

    requestAnimationFrame(layoutFan);
  }

  function buildFanPlaceholder() {
    if (!el.fan) return;
    el.fan.replaceChildren();
    for (let i = 0; i < 8; i += 1) {
      const card = document.createElement('div');
      card.className = 'fan-card';
      card.setAttribute('aria-hidden', 'true');
      card.style.setProperty('--accent', i % 2 ? 'var(--tomato)' : 'var(--cobalt)');

      const top = document.createElement('span');
      top.className = 'fan-card__top';
      const topName = document.createElement('span');
      topName.textContent = 'PELIARENA';
      const topNo = document.createElement('i');
      topNo.textContent = 'NO.' + pad2(i + 1);
      top.append(topName, topNo);

      const art = document.createElement('span');
      art.className = 'fan-card__art';
      art.style.display = 'grid';
      art.style.placeItems = 'center';
      art.style.color = 'rgba(255,253,246,.28)';
      art.style.fontFamily = 'var(--display)';
      art.style.fontSize = '30px';
      art.textContent = '?';

      const foot = document.createElement('span');
      foot.className = 'fan-card__foot';
      const footNo = document.createElement('b');
      footNo.textContent = pad2(i + 1);
      const footLabel = document.createElement('span');
      footLabel.textContent = 'OFFLINE';
      foot.append(footNo, footLabel);

      card.append(top, art, foot);
      el.fan.appendChild(card);
    }
    requestAnimationFrame(layoutFan);
  }

  function layoutFan() {
    if (!el.fan || !el.fanStage) return;
    const cards = Array.from(el.fan.children);
    if (!cards.length) return;
    const width = el.fanStage.clientWidth;
    if (!width) return;
    const cardW = cards[0].offsetWidth || 120;
    const cardH = cards[0].offsetHeight || 160;
    const half = (cards.length - 1) / 2;
    if (half <= 0) return;

    const maxRot = 24;
    const rad = maxRot * Math.PI / 180;
    const edge = Math.sin(rad) * cardH + Math.cos(rad) * cardW / 2 + 10;
    const maxSpread = (width / 2 - edge) / half;
    const spread = Math.max(14, Math.min(54, maxSpread));

    cards.forEach((card, i) => {
      const d = i - half;
      const rot = (d / half) * maxRot;
      card.style.left = 'calc(50% + ' + (d * spread).toFixed(1) + 'px)';
      card.style.setProperty('--rot', rot.toFixed(2) + 'deg');
      card.style.zIndex = String(20 - Math.round(Math.abs(d) * 2));
      card.style.setProperty('--delay', String(i * 42) + 'ms');
    });
  }

  /* ─────────────── phase render ─────────────── */

  function pairKey(s) {
    if (!s || !Array.isArray(s.pair)) return '';
    return s.pair.map(b => (b && b.id) || '?').join('|');
  }

  function onSnapshot(s) {
    if (!s || !s.phase) return;
    const prev = state.snap;
    state.snap = s;
    if (Number.isFinite(s.total)) state.total = s.total;
    document.body.dataset.phase = s.phase;
    syncCounts();
    renderPhase(s, prev);
    announce(s);
    state.prevPhase = s.phase;
  }

  function renderPhase(s, prev) {
    const phase = s.phase;
    const isIdle = phase === 'idle';
    const isBattle = phase === 'battle';
    const isReveal = phase === 'reveal';
    const isComplete = phase === 'complete';

    el.hero.hidden = !isIdle;
    el.arena.hidden = !(isBattle || isReveal);
    el.finale.hidden = !isComplete;
    el.sealedBoard.hidden = isComplete;
    el.boardOpen.hidden = !isComplete;

    if (!isComplete) {
      el.boardList.replaceChildren();
      clearChampion();
    }

    if (isIdle) renderIdle(s);
    else if (isBattle) renderBattle(s, prev);
    else if (isReveal) renderReveal(s, prev);
    else if (isComplete) renderComplete(s, prev);

    updateArenaChrome(s);
  }

  function renderIdle(s) {
    el.battleFoot.hidden = false;
    el.revealFoot.hidden = true;
    el.skipBtn.hidden = true;
    clearRevealUI();
    cleanupCardEffects();
    state.revealKey = '';
    state.renderedPairKey = '';
    state.lastWinnerId = null;
    state.focusSkipOnReveal = false;
    updateCardUI(s);
    clearChampion();
  }

  function renderBattle(s, prev) {
    el.battleFoot.hidden = false;
    el.revealFoot.hidden = true;
    el.skipBtn.hidden = true;
    clearRevealUI();
    cleanupCardEffects();
    state.revealKey = '';

    const key = pairKey(s);
    if (key !== state.renderedPairKey) {
      setArt(el.art0, s.pair && s.pair[0], 'cover');
      setArt(el.art1, s.pair && s.pair[1], 'cover');
      state.renderedPairKey = key;
      animateDeal();
    }

    updateCardUI(s);
    clearChampion();

    if (state.focusArenaOnBattle) {
      state.focusArenaOnBattle = false;
      focusSoon(el.arenaTitle);
    }
  }

  function renderReveal(s, prev) {
    el.battleFoot.hidden = true;
    el.revealFoot.hidden = false;
    el.skipBtn.hidden = false;

    el.card0.classList.remove('is-dealt');
    el.card1.classList.remove('is-dealt');

    const key = pairKey(s);
    if (key !== state.renderedPairKey) {
      setArt(el.art0, s.pair && s.pair[0], 'cover');
      setArt(el.art1, s.pair && s.pair[1], 'cover');
      state.renderedPairKey = key;
    }

    el.card0.classList.remove('is-winner', 'is-loser', 'is-torn');
    el.card1.classList.remove('is-winner', 'is-loser', 'is-torn');
    el.card0.querySelector('.ko-stamp').classList.remove('is-on');
    el.card1.querySelector('.ko-stamp').classList.remove('is-on');
    el.card0.querySelector('.win-ticket').classList.remove('is-on');
    el.card1.querySelector('.win-ticket').classList.remove('is-on');
    el.card0.querySelectorAll('.tear-piece, .scrap').forEach(node => node.remove());
    el.card1.querySelectorAll('.tear-piece, .scrap').forEach(node => node.remove());

    const loserSide = s.loserSide;
    if (loserSide === 0 || loserSide === 1) {
      const loserCard = loserSide === 0 ? el.card0 : el.card1;
      const winnerCard = loserSide === 0 ? el.card1 : el.card0;
      loserCard.classList.add('is-loser');
      winnerCard.classList.add('is-winner');

      const runKey = String(s.round) + ':' + loserSide + ':' + (s.loser && s.loser.id ? s.loser.id : '');
      if (state.revealKey !== runKey) {
        state.revealKey = runKey;
        playRevealEffects(loserCard, winnerCard, loserSide);
      }
    }

    if (s.winner && s.winner.id) state.lastWinnerId = s.winner.id;
    updateCardUI(s);
    updateRevealUI(s);
    clearChampion();

    if (state.focusSkipOnReveal) {
      state.focusSkipOnReveal = false;
      state.focusArenaOnBattle = true;
      focusSoon(el.skipBtn);
    }
  }

  function renderComplete(s, prev) {
    const wasComplete = prev && prev.phase === 'complete';
    cleanupCardEffects();
    el.revealFoot.hidden = true;
    el.skipBtn.hidden = true;
    state.revealKey = '';
    if (s.champion && s.champion.id) state.lastWinnerId = s.champion.id;
    renderChampion(s, !wasComplete);
    renderBoard(s);

    if (!wasComplete) {
      window.scrollTo({ top: 0, behavior: 'auto' });
      focusSoon(el.finaleTitle);
    }
  }

  /* ─────────────── cards ─────────────── */

  function getCardTag(s, side) {
    if (!s) return side === 0 ? t('contestantA') : t('contestantB');
    if (s.phase === 'reveal') {
      return side === s.loserSide ? t('loserTag') : t('winnerTag');
    }
    if (s.phase === 'battle') {
      const bird = s.pair && s.pair[side];
      if (state.lastWinnerId && bird && bird.id === state.lastWinnerId) return t('defender');
      if (s.round === 1 && !state.lastWinnerId) {
        return side === 0 ? t('contestantA') : t('contestantB');
      }
      return t('challenger');
    }
    return side === 0 ? t('contestantA') : t('contestantB');
  }

  function getCardAria(s, side) {
    const letter = side === 0 ? 'A' : 'B';
    if (s && s.phase === 'reveal') {
      return fmt(t(side === s.loserSide ? 'loserAria' : 'winnerAria'), { card: letter });
    }
    return t(side === 0 ? 'voteAriaA' : 'voteAriaB');
  }

  function updateCardUI(s) {
    if (!el.card0 || !el.card1) return;
    const cards = [el.card0, el.card1];
    cards.forEach((card, side) => {
      const phase = s && s.phase ? s.phase : 'idle';
      card.disabled = phase !== 'battle';
      const tag = side === 0 ? el.tag0 : el.tag1;
      if (tag) tag.textContent = getCardTag(s, side);
      card.setAttribute('aria-label', getCardAria(s, side));
    });
  }

  function animateDeal() {
    const cards = [el.card0, el.card1];
    cards.forEach(card => card.classList.remove('is-dealt'));
    // Force a layout read so the animation can restart on each new pair.
    void el.card0.offsetWidth;
    cards.forEach(card => card.classList.add('is-dealt'));
    window.setTimeout(() => {
      cards.forEach(card => card.classList.remove('is-dealt'));
    }, 620);
  }

  function cleanupCardEffects() {
    [el.card0, el.card1].forEach(card => {
      if (!card) return;
      card.classList.remove('is-winner', 'is-loser', 'is-torn', 'is-dealt');
      card.querySelectorAll('.tear-piece, .scrap').forEach(node => node.remove());
      const ko = card.querySelector('.ko-stamp');
      if (ko) ko.classList.remove('is-on');
      const ticket = card.querySelector('.win-ticket');
      if (ticket) ticket.classList.remove('is-on');
    });
  }

  /* ─────────────── reveal theatre ─────────────── */

  function updateRevealUI(s) {
    if (!el.revealModel) return;
    const loser = s && s.loser ? s.loser : null;
    el.revealModel.textContent = loser ? (loser.model || '—') : '—';
    const meta = [];
    if (loser) {
      meta.push(nickname(loser));
      if (loser.provider) meta.push(loser.provider);
    }
    el.revealMeta.textContent = meta.filter(Boolean).join(' · ');
    el.revealLine.textContent = loser ? fmt(t('revealLine'), { name: loser.model || '' }) : '';
  }

  function clearRevealUI() {
    if (el.revealModel) el.revealModel.textContent = '';
    if (el.revealMeta) el.revealMeta.textContent = '';
    if (el.revealLine) el.revealLine.textContent = '';
  }

  function playRevealEffects(loserCard, winnerCard, loserSide) {
    const ko = loserCard.querySelector('.ko-stamp');
    if (ko) ko.classList.add('is-on');
    const ticket = winnerCard.querySelector('.win-ticket');
    if (ticket) ticket.classList.add('is-on');

    if (prefersReduced()) return;
    playTear(loserCard, loserSide);
    addScraps(loserCard);
  }

  function tearClips() {
    const steps = 12;
    const jitter = [3.1, -2.4, 3.8, -3.2, 2.5, -3.7, 3.3, -2.8, 3.9, -2.6, 2.9, -3.4, 3.5];
    const edge = [];
    for (let i = 0; i <= steps; i += 1) {
      edge.push([(i * 100) / steps, 50 + jitter[i % jitter.length]]);
    }

    const top = ['0% 0%', '100% 0%'];
    for (let i = edge.length - 1; i >= 0; i -= 1) {
      top.push(edge[i][0].toFixed(1) + '% ' + edge[i][1].toFixed(1) + '%');
    }
    top.push('0% 0%');

    const bottom = [];
    for (let i = 0; i < edge.length; i += 1) {
      bottom.push(edge[i][0].toFixed(1) + '% ' + edge[i][1].toFixed(1) + '%');
    }
    bottom.push('100% 100%', '0% 100%');

    return {
      top: 'polygon(' + top.join(',') + ')',
      bottom: 'polygon(' + bottom.join(',') + ')'
    };
  }

  function playTear(card, side) {
    const face = card.querySelector('.card-face');
    if (!face) return;
    const clips = tearClips();

    const top = document.createElement('span');
    top.className = 'tear-piece tear-top';
    top.setAttribute('aria-hidden', 'true');
    top.style.setProperty('--clip-top', clips.top);
    const dir = side === 0 ? -1 : 1;
    top.style.setProperty('--tx', (dir * 70) + '%');
    top.style.setProperty('--ty', '-55%');
    top.style.setProperty('--tr', (dir * -32) + 'deg');
    top.innerHTML = face.outerHTML;

    const bottom = document.createElement('span');
    bottom.className = 'tear-piece tear-bottom';
    bottom.setAttribute('aria-hidden', 'true');
    bottom.style.setProperty('--clip-bottom', clips.bottom);
    bottom.style.setProperty('--bx', (dir * 55) + '%');
    bottom.style.setProperty('--by', '48%');
    bottom.style.setProperty('--br', (dir * 24) + 'deg');
    bottom.innerHTML = face.outerHTML;

    card.append(top, bottom);
    card.classList.add('is-torn');

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        top.classList.add('is-flying');
        bottom.classList.add('is-flying');
      });
    });

    window.setTimeout(() => {
      top.remove();
      bottom.remove();
    }, 1000);
  }

  function addScraps(card) {
    const host = card.querySelector('.scraps');
    if (!host) return;
    const colors = ['var(--cream)', 'var(--saffron)', 'var(--tomato)', 'var(--cobalt)'];
    const count = 7;
    for (let i = 0; i < count; i += 1) {
      const scrap = document.createElement('span');
      scrap.className = 'scrap';
      const angle = (Math.PI * 2 * i) / count + 0.35;
      const distance = 52 + (i % 3) * 24;
      scrap.style.setProperty('--dx', (Math.cos(angle) * distance).toFixed(1) + 'px');
      scrap.style.setProperty('--dy', (Math.sin(angle) * distance - 24).toFixed(1) + 'px');
      scrap.style.setProperty('--dr', (i % 2 ? -1 : 1) * (110 + i * 24) + 'deg');
      scrap.style.background = colors[i % colors.length];
      if (i % 3 === 0) scrap.style.borderRadius = '50%';
      host.appendChild(scrap);
    }
    window.setTimeout(() => host.replaceChildren(), 1000);
  }

  function makeConfetti() {
    if (prefersReduced() || !el.champScraps) return;
    el.champScraps.replaceChildren();
    const colors = ['var(--saffron)', 'var(--tomato)', 'var(--cream)', 'var(--cobalt)'];
    for (let i = 0; i < 14; i += 1) {
      const scrap = document.createElement('span');
      scrap.className = 'champ-scrap';
      scrap.style.left = (4 + Math.random() * 92).toFixed(1) + '%';
      scrap.style.background = colors[i % colors.length];
      scrap.style.setProperty('--delay', Math.round(Math.random() * 250) + 'ms');
      scrap.style.transform = 'rotate(' + Math.round(Math.random() * 90) + 'deg)';
      el.champScraps.appendChild(scrap);
    }
    window.setTimeout(() => {
      if (el.champScraps) el.champScraps.replaceChildren();
    }, 1700);
  }

  /* ─────────────── champion / board ─────────────── */

  function clearChampion() {
    state.champArtId = '';
    if (el.champArt) {
      el.champArt.replaceChildren();
      el.champArt.removeAttribute('role');
      el.champArt.removeAttribute('aria-label');
      el.champArt.setAttribute('aria-hidden', 'true');
    }
    if (el.champModel) el.champModel.textContent = '';
    if (el.champNick) el.champNick.textContent = '';
    if (el.champProvider) el.champProvider.textContent = '';
    if (el.champRecord) el.champRecord.textContent = '';
    if (el.champScore) el.champScore.textContent = '';
    if (el.champDetails) el.champDetails.dataset.bird = '';
    if (el.champScraps) el.champScraps.replaceChildren();
  }

  function renderChampion(s, animate) {
    const bird = s && s.champion;
    if (!bird) return;

    if (state.champArtId !== bird.id) {
      setArt(el.champArt, bird, 'contain', {
        accessible: true,
        label: fmt(t('champArtAria'), { name: bird.model || nickname(bird) })
      });
      state.champArtId = bird.id;
    } else {
      setArtLabel(el.champArt, fmt(t('champArtAria'), { name: bird.model || nickname(bird) }));
    }

    el.champModel.textContent = bird.model || '—';
    el.champNick.textContent = nickname(bird);
    el.champProvider.textContent = bird.provider || '—';

    const row = (s.scores || []).find(item => item.bird && item.bird.id === bird.id) || {
      score: 0, wins: 0, losses: 0, matches: 0
    };
    el.champScore.textContent = scoreText(row.score);
    el.champRecord.textContent = fmt(t('champRecord'), {
      wins: row.wins,
      losses: row.losses,
      matches: row.matches
    });
    el.champDetails.dataset.bird = bird.id;
    el.champDetails.hidden = false;

    if (animate) makeConfetti();
  }

  function renderBoard(s) {
    if (!el.boardList) return;
    el.boardList.replaceChildren();
    const rows = Array.isArray(s.scores) ? s.scores : [];

    rows.forEach((entry, index) => {
      const bird = entry.bird;
      if (!bird) return;
      const rank = index + 1;
      const name = bird.model || '—';
      const nick = nickname(bird);

      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'rank-row';
      row.dataset.rank = String(rank);
      row.dataset.action = 'details';
      row.dataset.bird = bird.id;
      row.setAttribute('aria-label', fmt(t('rankAria'), {
        rank,
        model: name,
        nick,
        score: scoreText(entry.score),
        wins: entry.wins,
        losses: entry.losses,
        matches: entry.matches
      }));

      const rankNo = document.createElement('span');
      rankNo.className = 'rank-no';
      const hash = document.createElement('small');
      hash.textContent = '#';
      const rankDigits = document.createElement('span');
      rankDigits.textContent = pad2(rank);
      rankNo.append(hash, rankDigits);

      const card = document.createElement('span');
      card.className = 'rank-card';
      const art = document.createElement('span');
      art.className = 'rank-art';
      setArt(art, bird, 'cover');
      const meta = document.createElement('span');
      meta.className = 'rank-meta';
      const model = document.createElement('span');
      model.className = 'rank-model';
      model.textContent = name;
      const nickEl = document.createElement('span');
      nickEl.className = 'rank-nick';
      nickEl.textContent = nick;
      const record = document.createElement('span');
      record.className = 'rank-record';
      record.textContent = fmt(t('champRecord'), {
        wins: entry.wins,
        losses: entry.losses,
        matches: entry.matches
      });
      meta.append(model, nickEl, record);
      card.append(art, meta);

      const wins = document.createElement('span');
      wins.className = 'rank-stat';
      wins.textContent = String(entry.wins);
      const losses = document.createElement('span');
      losses.className = 'rank-stat';
      losses.textContent = String(entry.losses);
      const matches = document.createElement('span');
      matches.className = 'rank-stat';
      matches.textContent = String(entry.matches);

      const score = document.createElement('span');
      score.className = 'rank-score' + (entry.score < 0 ? ' is-neg' : '');
      score.textContent = scoreText(entry.score);

      row.append(rankNo, card, wins, losses, matches, score);
      el.boardList.appendChild(row);
    });
  }

  /* ─────────────── dossier dialog ─────────────── */

  function renderDossier(bird) {
    if (!bird) return;
    const label = fmt(t('dossierArtAria'), { name: bird.model || nickname(bird) });
    if (state.dossierArtId !== bird.id) {
      setArt(el.dossierArt, bird, 'contain', { accessible: true, label });
      state.dossierArtId = bird.id;
    } else {
      setArtLabel(el.dossierArt, label);
    }

    el.dossierModel.textContent = bird.model || '—';
    el.dossierNick.textContent = nickname(bird);
    el.dossierProvider.textContent = bird.provider || '—';
    el.dossierPrompt.textContent = sharedPrompt();
    el.saveBtn.hidden = !(window.Peli && typeof window.Peli.saveSvg === 'function');
  }

  function openDossier(birdId) {
    if (!state.snap || state.snap.phase !== 'complete') return;
    const bird = findBird(birdId);
    if (!bird) return;
    closeCopyTimer();
    state.copyKind = '';
    el.copyStatus.textContent = '';
    state.dialogBird = bird;
    state.dossierArtId = '';
    renderDossier(bird);

    if (typeof el.dossier.showModal === 'function') {
      if (!el.dossier.open) el.dossier.showModal();
      focusSoon(el.dossierTitle);
    }
  }

  function closeDossier() {
    if (el.dossier && el.dossier.open) {
      el.dossier.close();
    } else {
      clearDossier();
    }
  }

  function clearDossier() {
    closeCopyTimer();
    state.dialogBird = null;
    state.dossierArtId = '';
    state.copyKind = '';
    if (el.dossierArt) {
      el.dossierArt.replaceChildren();
      el.dossierArt.removeAttribute('role');
      el.dossierArt.removeAttribute('aria-label');
      el.dossierArt.setAttribute('aria-hidden', 'true');
    }
    if (el.dossierModel) el.dossierModel.textContent = '';
    if (el.dossierNick) el.dossierNick.textContent = '';
    if (el.dossierProvider) el.dossierProvider.textContent = '';
    if (el.copyStatus) el.copyStatus.textContent = '';
  }

  function closeCopyTimer() {
    if (state.copyTimer) {
      window.clearTimeout(state.copyTimer);
      state.copyTimer = 0;
    }
  }

  function setCopyFeedback(kind) {
    state.copyKind = kind;
    el.copyStatus.textContent = t(kind);
    closeCopyTimer();
    state.copyTimer = window.setTimeout(() => {
      state.copyKind = '';
      if (el.copyStatus) el.copyStatus.textContent = '';
    }, 2600);
  }

  async function copyPrompt() {
    const prompt = sharedPrompt();
    if (prompt === NO_PROMPT) { setCopyFeedback('copyFail'); return; }
    let ok = false;
    try {
      if (window.Peli && typeof window.Peli.copy === 'function') {
        ok = !!(await window.Peli.copy(prompt));
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(prompt);
        ok = true;
      }
    } catch (err) {
      ok = false;
    }
    setCopyFeedback(ok ? 'copied' : 'copyFail');
  }

  function saveDossierSvg() {
    if (!state.dialogBird || !window.Peli || typeof window.Peli.saveSvg !== 'function') return;
    try {
      window.Peli.saveSvg(state.dialogBird);
      setCopyFeedback('saved');
    } catch (err) {
      setCopyFeedback('copyFail');
    }
  }

  /* ─────────────── announcements ─────────────── */

  function announce(s) {
    if (!s || !el.live) return;
    let key = '';
    let text = '';
    const round = s.round || 1;

    if (s.phase === 'battle') {
      key = 'battle:' + round + ':' + pairKey(s);
      text = fmt(t('liveBattle'), { round, total: state.total });
    } else if (s.phase === 'reveal') {
      key = 'reveal:' + round + ':' + (s.loser && s.loser.id ? s.loser.id : '');
      text = fmt(t('liveReveal'), {
        round,
        name: s.loser && s.loser.model ? s.loser.model : ''
      });
    } else if (s.phase === 'complete') {
      key = 'complete:' + round + ':' + (s.champion && s.champion.id ? s.champion.id : '');
      text = fmt(t('liveComplete'), {
        name: s.champion && s.champion.model ? s.champion.model : ''
      });
    } else {
      key = 'idle';
      text = fmt(t('liveIdle'), {
        birds: pad2(state.birdsCount),
        fights: pad2(state.total)
      });
    }

    if (key === state.announcedKey) return;
    state.announcedKey = key;
    el.live.textContent = text;
  }

  /* ─────────────── actions ─────────────── */

  function startGame(viaKeyboard) {
    if (!state.game) return;
    closeDossier();
    state.lastWinnerId = null;
    state.revealKey = '';
    state.renderedPairKey = '';
    state.announcedKey = '';
    state.focusArenaOnBattle = !!viaKeyboard;
    state.focusSkipOnReveal = false;
    try {
      state.game.start();
    } catch (err) {
      showBootError();
      return;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function castVote(side, viaKeyboard) {
    if (!state.game || !state.snap || state.snap.phase !== 'battle') return;
    if (side !== 0 && side !== 1) return;
    const card = side === 0 ? el.card0 : el.card1;
    if (!card || card.disabled) return;
    state.focusSkipOnReveal = !!viaKeyboard;
    try {
      const accepted = state.game.vote(side);
      if (!accepted) state.focusSkipOnReveal = false;
    } catch (err) {
      state.focusSkipOnReveal = false;
    }
  }

  function skipReveal() {
    if (!state.game || !state.snap || state.snap.phase !== 'reveal') return;
    state.focusArenaOnBattle = true;
    try {
      state.game.advance();
    } catch (err) {
      state.focusArenaOnBattle = false;
    }
  }

  /* ─────────────── events / boot ─────────────── */

  function setupEvents() {
    document.addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const actionEl = target.closest('[data-action]');
      if (actionEl) {
        const action = actionEl.getAttribute('data-action');
        if (action === 'start') {
          event.preventDefault();
          startGame(event.detail === 0);
          return;
        }
        if (action === 'language') {
          event.preventDefault();
          toggleLang();
          return;
        }
        if (action === 'details') {
          const id = actionEl.getAttribute('data-bird');
          if (id) openDossier(id);
          return;
        }
        if (action === 'copy') {
          copyPrompt();
          return;
        }
        if (action === 'save') {
          saveDossierSvg();
          return;
        }
        if (action === 'close') {
          closeDossier();
          return;
        }
        if (action === 'skip') {
          skipReveal();
          return;
        }
      }

      const voteEl = target.closest('[data-vote]');
      if (voteEl) {
        const side = Number(voteEl.getAttribute('data-vote'));
        castVote(side, event.detail === 0);
      }
    });

    el.dossier.addEventListener('click', event => {
      if (event.target !== el.dossier) return;
      const rect = el.dossier.getBoundingClientRect();
      const outside = event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom;
      if (outside) closeDossier();
    });

    el.dossier.addEventListener('close', clearDossier);

    window.addEventListener('resize', () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(layoutFan, 120);
    });

    window.addEventListener('load', layoutFan);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(layoutFan).catch(() => {});
    }
  }

  function showBootError() {
    if (el.bootError) el.bootError.hidden = false;
    $$('[data-action="start"]').forEach(button => { button.disabled = true; });
    $$('[data-vote]').forEach(button => { button.disabled = true; });
    document.body.dataset.phase = 'idle';
  }

  function cacheElements() {
    el.hero = $('#hero');
    el.arena = $('#arena');
    el.finale = $('#finale');
    el.board = $('#board');
    el.boardOpen = $('#boardOpen');
    el.sealedBoard = $('#sealedBoard');
    el.boardList = $('#boardList');
    el.arenaTitle = $('#arenaTitle');
    el.finaleTitle = $('#finaleTitle');
    el.roundNum = $('#roundNum');
    el.roundTotal = $('#roundTotal');
    el.roundAria = $('#roundAria');
    el.pips = $('#pips');
    el.deckLeft = $('#deckLeft');
    el.streakVal = $('#streakVal');
    el.battleFoot = $('#battleFoot');
    el.revealFoot = $('#revealFoot');
    el.skipBtn = $('#skipBtn');
    el.revealModel = $('#revealModel');
    el.revealMeta = $('#revealMeta');
    el.revealLine = $('#revealLine');
    el.card0 = $('#card0');
    el.card1 = $('#card1');
    el.art0 = el.card0 ? el.card0.querySelector('.art') : null;
    el.art1 = el.card1 ? el.card1.querySelector('.art') : null;
    el.tag0 = $('#tag0');
    el.tag1 = $('#tag1');
    el.live = $('#live');
    el.bootError = $('#bootError');
    el.statBirds = $('#statBirds');
    el.statFights = $('#statFights');
    el.fanBandCount = $('#fanBandCount');
    el.rallyStamps = $('.rally-stamps');
    el.tickerTrack = $('#tickerTrack');
    el.fan = $('#fan');
    el.fanStage = $('.fan-stage');
    el.champArt = $('#champArt');
    el.champModel = $('#champModel');
    el.champNick = $('#champNick');
    el.champProvider = $('#champProvider');
    el.champRecord = $('#champRecord');
    el.champScore = $('#champScore');
    el.champDetails = $('#champDetails');
    el.champScraps = $('#champScraps');
    el.dossier = $('#dossier');
    el.dossierTitle = $('#dossierTitle');
    el.dossierArt = $('#dossierArt');
    el.dossierModel = $('#dossierModel');
    el.dossierNick = $('#dossierNick');
    el.dossierProvider = $('#dossierProvider');
    el.dossierPrompt = $('#dossierPrompt');
    el.arenaPrompt = $('#arenaPrompt');
    el.copyBtn = $('#copyBtn');
    el.saveBtn = $('#saveBtn');
    el.copyStatus = $('#copyStatus');
    el.rulesPrompt = $('#rulesPrompt');
    el.langBtn = $('[data-action="language"]');
  }

  function boot() {
    cacheElements();
    state.lang = readStoredLang();
    state.birdsCount = getBirds().length || 8;
    state.total = Math.max(1, state.birdsCount - 1);
    applyI18n();
    setupEvents();

    syncPrompt();

    if (!window.Peli || !Array.isArray(window.Peli.birds) || !window.Peli.birds.length) {
      buildFanPlaceholder();
      showBootError();
      return;
    }

    state.birdsCount = window.Peli.birds.length;
    state.total = Math.max(1, state.birdsCount - 1);
    buildFan(window.Peli.birds);
    syncCounts();
    syncPrompt();

    if (typeof window.Peli.Game !== 'function') {
      showBootError();
      return;
    }

    try {
      state.game = new window.Peli.Game({ storageKey: GAME_KEY });
    } catch (err) {
      showBootError();
      return;
    }

    if (typeof state.game.subscribe !== 'function') {
      showBootError();
      return;
    }

    state.game.subscribe(onSnapshot);
    state.booted = true;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
