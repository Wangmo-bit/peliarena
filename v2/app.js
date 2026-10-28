/* PELIARENA · NIGHT CIRCUIT — variant B controller
   Depends only on ../shared/peli.js (window.Peli). No build, no network. */
(() => {
  'use strict';

  const P = window.Peli;
  const LANG_KEY = 'peliarena-night-circuit-lang';
  const FB_PROMPT = '请用 SVG 绘制一只正在骑自行车的鹈鹕，并通过 SVG 动画表现蹬踏和车轮转动。';

  const I18N = {
    zh: {
      /* static */
      proto: '概念原型 · 人工 SVG 演示样本 · 非真实模型输出',
      roundLabel: 'ROUND',
      rulesBtn: '规则',
      arenaKicker: '非官方 AI 鹈鹕竞技场',
      titleCn: '午夜竞速 · 鹈鹕骑行竞技场',
      localDemo: 'LOCAL DEMO · 仅本机演示',
      streakCap: 'WIN STREAK',
      streakCn: '守擂连胜',
      koSub: 'ELIMINATED · 出局',
      champKicker: 'THE LAST RIDER STANDING',
      champTitle: 'CHAMPION',
      scoreLabel: 'SCORE · 得分',
      recordLabel: 'W–L · 战绩',
      matchesLabel: 'MATCHES · 场次',
      champNote: '七场守擂结束。赢家身份现在揭晓，完整榜单同时解锁。',
      seeRankings: '查看完整榜单',
      deckLabel: 'DECK',
      readoutLabel: 'LOCAL VOTES',
      readoutSub: '仅保存在此浏览器',
      promptLabel: 'THE PROMPT · 统一提示词',
      promptNote: '所有作品共用同一道中文提示词。切换界面语言不会改动它；完整作品详情中可复制。',
      howLabel: 'HOW IT WORKS · 玩法',
      rule1: '8 幅人工 SVG 演示作品，7 场匿名二选一。',
      rule2: '赢家 +1 并继续守擂，输家 −1 并揭晓身份。',
      rule3: '全部投完后才解锁完整榜单；分数只存在本机。',
      scopeLabel: 'DEMO SCOPE · 演示范围',
      scopeNote: '这些作品是人工绘制的演示样本，不是 OpenAI、Anthropic、Google 等任何真实模型的输出。',
      scopeLine: '正式测试计划：同一 OpenCode provider/platform/harness、同一提示词、未编辑 SVG，公布模型、版本、日期与耗时。',
      scopeTag: '40 幅 / 39 场正式目标未实现',
      boardTitle: '鹈鹕联赛总榜',
      lockedTitle: '榜单锁定',
      lockedText: '完成全部 7 场投票后解锁。现在不显示任何模型名次。',
      footerNote: '非官方概念原型 · 作品为人工 SVG 演示样本 · 不使用真实模型结果、实时人数或线上投票。',
      rulesTitle: '规则与范围',
      modalRule1: '同一道中文提示词，同一平台生成。正式测试将使用同一 OpenCode provider/platform/harness，并公布模型、供应商、版本、日期与耗时。',
      modalRule2: '洗牌后匿名二选一。赢家 +1 并守擂，输家 −1 并被揭晓；赢家身份保持匿名直到决出冠军。',
      modalRule3: '8 幅演示作品、7 场对决。全部投完后解锁本机榜单；支持复制提示词与再玩一轮。',
      modalRule4: '当前所有 SVG 都是人工演示样本，尚未由任何模型真实生成。正式目标 40 幅 / 39 场未实现。',
      modalFoot: '概念原型 · 非官方项目 · 不复制任何第三方资产或商标。',
      detailKicker: 'RIDER DOSSIER',
      modelLabel: 'MODEL · 模型',
      providerLabel: 'PROVIDER · 平台',
      generatedLabel: 'GENERATED · 生成日期',
      notGenerated: '尚未真实生成',
      durationLabel: 'DURATION · 耗时',
      detailDisclaimer: '演示样本：人工绘制的 SVG，不是任何模型的真实输出。正式测试会公布生成日期、耗时与版本。',
      copy: '复制提示词',
      pickHint: '点选任意一幅作品投票',
      /* dynamic */
      statusIdleLine: 'STANDBY · 等待开场',
      statusIdleCopy: '洗牌，抽出一对匿名作品。赢家守擂，直到决出唯一冠军。',
      statusBattleLine: (round) => `MATCH ${pad(round)} · 选择你更喜欢的一幅`,
      statusBattleCopy: '作品匿名。点击任意一幅投票：赢家 +1 并继续守擂，输家 −1 并揭晓身份。',
      statusRevealLine: (round) => `RESULT ${pad(round)} · 输家揭晓`,
      statusRevealCopy: '赢家 +1 保持匿名继续守擂；输家 −1 身份已揭晓。1.5 秒后自动进入下一场，也可跳过。',
      statusCompleteLine: 'CHAMPION · 冠军揭晓',
      statusCompleteCopy: '七场结束。冠军身份与完整本机榜单已解锁；可查看作品详情、复制提示词或再玩一轮。',
      roleIdle: '开场对阵',
      roleHolder: '擂主',
      roleChallenger: '挑战者',
      roleRiderA: '选手 A',
      roleRiderB: '选手 B',
      roleWinner: '胜者 · 晋级',
      roleLoser: '出局 · 已揭晓',
      ctaIdle: 'STANDBY · 待命',
      ctaBattle: '选这只 · PICK',
      ctaReveal: 'VOTED · 已投',
      ctaComplete: 'CLOSED · 已结束',
      deckIdle: (n) => `${n} 位未出场 · UNDRAWN`,
      deckBattle: (n) => `还有 ${n} 位挑战者 · ${n} LEFT`,
      deckReveal: '输家揭晓 · 赢家保持匿名',
      deckComplete: '牌堆清空 · 7 场完成',
      cmdIdle: { kicker: 'THE DECK IS SHUFFLED', main: '开始抽签', sub: 'SHUFFLE & PLAY' },
      cmdSkip: { kicker: 'LOSER IDENTITY REVEALED', main: '跳过揭晓', sub: 'SKIP REVEAL' },
      cmdComplete: { kicker: 'CIRCUIT COMPLETE', main: '再玩一轮', sub: 'PLAY AGAIN' },
      champProvider: 'DEMO FIXTURE · NOT GENERATED · 演示样本，尚未真实生成',
      identityKicker: 'ELIMINATED · −1 POINT',
      identityMeta: '演示样本 · 尚未真实生成',
      boardStateLocked: 'LOCKED · 锁定',
      boardStateOpen: 'UNLOCKED · 已解锁',
      detailsBtn: '详情',
      rankLabel: (rank) => `第 ${rank} 名`,
      copyOk: '已复制到剪贴板',
      copyFail: '复制失败，请手动选择文本',
      copiedLabel: '已复制',
      copyFailLabel: '复制失败',
      ariaCompIdle: (side) => `匿名作品 ${side}，等待开赛`,
      ariaCompBattle: (side) => `为匿名作品 ${side} 投票`,
      ariaCompWinner: (side) => `作品 ${side} 晋级，身份保持匿名`,
      ariaCompLoser: (side, model) => `作品 ${side} 出局，作者 ${model} 已揭晓`,
      ariaDetails: (model) => `查看 ${model} 的作品详情`,
      ariaClose: '关闭',
      liveIdle: 'NIGHT CIRCUIT 等待开场。8 幅演示作品，7 场匿名对决。',
      liveBattle: (r) => `第 ${r} 场，共 7 场。请选择更喜欢的一幅匿名作品。`,
      liveReveal: (model) => `输家 ${model} 已揭晓，−1 分。赢家 +1 并保持匿名。1.5 秒后可跳过。`,
      liveComplete: (model) => `比赛结束。冠军是 ${model}。完整榜单已解锁。`,
      langAria: 'Switch to English',
      title: 'NIGHT CIRCUIT · PELIARENA — 鹈鹕骑行竞技场',
      rulesAria: '打开规则与范围',
      skipAria: '跳过揭晓并进入下一场'
    },
    en: {
      /* static */
      proto: 'CONCEPT PROTOTYPE · ILLUSTRATIVE SVG FIXTURES · NOT MODEL OUTPUT',
      roundLabel: 'ROUND',
      rulesBtn: 'RULES',
      arenaKicker: 'THE UNOFFICIAL AI PELICAN ARENA',
      titleCn: 'MIDNIGHT VELODROME · AI PELICAN CIRCUIT',
      localDemo: 'LOCAL DEMO · NOT SHARED',
      streakCap: 'WIN STREAK',
      streakCn: 'DEFENDING',
      koSub: 'ELIMINATED',
      champKicker: 'THE LAST RIDER STANDING',
      champTitle: 'CHAMPION',
      scoreLabel: 'SCORE',
      recordLabel: 'W–L',
      matchesLabel: 'MATCHES',
      champNote: 'Seven duels complete. The champion is revealed and the full local table is now unlocked.',
      seeRankings: 'SEE FULL RANKINGS',
      deckLabel: 'DECK',
      readoutLabel: 'LOCAL VOTES',
      readoutSub: 'THIS BROWSER ONLY',
      promptLabel: 'THE PROMPT · 统一提示词',
      promptNote: 'Every artwork shares the exact same Chinese prompt. Switching the interface language never changes it; copy it from any artwork dossier.',
      howLabel: 'HOW IT WORKS',
      rule1: '8 illustrative SVG fixtures. 7 anonymous, head-to-head votes.',
      rule2: 'Winner +1 and stays on. Loser −1 and is revealed only after the vote.',
      rule3: 'The full table unlocks only after all votes are cast. Scores stay in this browser.',
      scopeLabel: 'DEMO SCOPE',
      scopeNote: 'These artworks are hand-made illustrative fixtures, not outputs from OpenAI, Anthropic, Google or any other real model.',
      scopeLine: 'Production test plan: one OpenCode provider/platform/harness, one exact prompt, unedited SVG, with model/provider/version/date/duration published.',
      scopeTag: '40 FIXTURES / 39 DUELS NOT IMPLEMENTED',
      boardTitle: 'THE CIRCUIT TABLE',
      lockedTitle: 'Leaderboard locked',
      lockedText: 'Unlocks after all 7 votes. No model rankings are shown yet.',
      footerNote: 'Unofficial concept prototype. Hand-made SVG demo fixtures. No real model results, live viewer counts or server voting.',
      rulesTitle: 'RULES & SCOPE',
      modalRule1: 'One exact Chinese prompt, one platform. The intended real test uses a single OpenCode provider/platform/harness and publishes model, provider, version, date and duration.',
      modalRule2: 'Shuffle, then pick blind between two artworks. Winner +1 and stays; loser −1 and is revealed. The winner stays anonymous until the final.',
      modalRule3: '8 demo artworks, 7 duels. The local table unlocks only after every vote; prompt copy and replay are supported.',
      modalRule4: 'Every SVG here is a hand-made demo fixture and has not been generated by any model yet. The 40-fixture / 39-duel production target is not implemented.',
      modalFoot: 'Concept prototype · unofficial · no third-party assets or trademarks copied.',
      detailKicker: 'RIDER DOSSIER',
      modelLabel: 'MODEL',
      providerLabel: 'PROVIDER',
      generatedLabel: 'GENERATED',
      notGenerated: 'NOT YET GENERATED',
      durationLabel: 'DURATION',
      detailDisclaimer: 'Demo fixture: a hand-made SVG, not output from any model. The real test will publish generation date, duration and version.',
      copy: 'COPY PROMPT',
      pickHint: 'Pick either artwork to vote',
      /* dynamic */
      statusIdleLine: 'STANDBY · READY TO DRAW',
      statusIdleCopy: 'Shuffle two anonymous artworks into the arena. The winner defends until one champion remains.',
      statusBattleLine: (round) => `MATCH ${pad(round)} · PICK YOUR FAVOURITE`,
      statusBattleCopy: 'Both artworks are anonymous. Click one to vote: winner +1 and defends; loser −1 and is revealed.',
      statusRevealLine: (round) => `RESULT ${pad(round)} · LOSER REVEALED`,
      statusRevealCopy: 'Winner +1, anonymous and defending. Loser −1, identity now revealed. Auto-advance in 1.5s, or skip.',
      statusCompleteLine: 'CHAMPION · REVEALED',
      statusCompleteCopy: 'Seven duels complete. Champion identity and the full local table are unlocked. Details, prompt copy and replay are ready.',
      roleIdle: 'OPENING PAIR',
      roleHolder: 'TITLE HOLDER',
      roleChallenger: 'CHALLENGER',
      roleRiderA: 'RIDER A',
      roleRiderB: 'RIDER B',
      roleWinner: 'WINNER · ADVANCES',
      roleLoser: 'OUT · REVEALED',
      ctaIdle: 'STANDBY · LOCKED',
      ctaBattle: 'PICK THIS',
      ctaReveal: 'VOTED',
      ctaComplete: 'CLOSED',
      deckIdle: (n) => `${n} undrawn · UNDRAWN`,
      deckBattle: (n) => `${n} challengers remain · ${n} LEFT`,
      deckReveal: 'Loser revealed · winner stays anonymous',
      deckComplete: 'Deck cleared · all 7 duels complete',
      cmdIdle: { kicker: 'THE DECK IS SHUFFLED', main: 'SHUFFLE & PLAY', sub: '开始抽签' },
      cmdSkip: { kicker: 'LOSER IDENTITY REVEALED', main: 'SKIP REVEAL', sub: '跳过揭晓' },
      cmdComplete: { kicker: 'CIRCUIT COMPLETE', main: 'PLAY AGAIN', sub: '再玩一轮' },
      champProvider: 'DEMO FIXTURE · NOT GENERATED · 演示样本，尚未真实生成',
      identityKicker: 'ELIMINATED · −1 POINT',
      identityMeta: 'DEMO FIXTURE · NOT GENERATED',
      boardStateLocked: 'LOCKED',
      boardStateOpen: 'UNLOCKED',
      detailsBtn: 'DETAILS',
      rankLabel: (rank) => `RANK ${rank}`,
      copyOk: 'Copied to clipboard',
      copyFail: 'Copy failed — select the text manually',
      copiedLabel: 'COPIED',
      copyFailLabel: 'COPY FAILED',
      ariaCompIdle: (side) => `Anonymous artwork ${side}, waiting for the draw`,
      ariaCompBattle: (side) => `Vote for anonymous artwork ${side}`,
      ariaCompWinner: (side) => `Artwork ${side} advances, identity anonymous`,
      ariaCompLoser: (side, model) => `Artwork ${side} eliminated, by ${model}`,
      ariaDetails: (model) => `Open details for ${model}`,
      ariaClose: 'Close',
      liveIdle: 'Night Circuit is standing by. 8 demo artworks, 7 anonymous duels.',
      liveBattle: (r) => `Match ${r} of 7. Pick your favourite anonymous artwork.`,
      liveReveal: (model) => `Loser ${model} revealed, minus one point. Winner plus one and stays anonymous. Skip in 1.5 seconds.`,
      liveComplete: (model) => `The circuit is complete. Champion: ${model}. Full rankings unlocked.`,
      langAria: '切换至中文',
      title: 'NIGHT CIRCUIT · PELIARENA — AI pelican bike arena',
      rulesAria: 'Open rules and scope',
      skipAria: 'Skip the reveal and advance to the next duel'
    }
  };

  function pad(n) { return String(n).padStart(2, '0'); }

  function getLang() {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved === 'zh' || saved === 'en') return saved;
    } catch (_) { /* ignore */ }
    return 'zh';
  }

  let lang = getLang();
  const t = (key) => {
    const pack = I18N[lang] || I18N.zh;
    return Object.prototype.hasOwnProperty.call(pack, key) ? pack[key] : (I18N.zh[key] || key);
  };

  const byId = (id) => document.getElementById(id);
  const prompt = (P && P.prompt) || FB_PROMPT;

  const nodes = {
    body: document.body,
    html: document.documentElement,
    roundCount: byId('roundCount'),
    roundTrack: byId('roundTrack'),
    langBtn: byId('langBtn'),
    langLabel: byId('langLabel'),
    statusLine: byId('statusLine'),
    statusSub: byId('statusSub'),
    faceoff: byId('faceoff'),
    comps: [byId('comp0'), byId('comp1')],
    roles: [byId('role0'), byId('role1')],
    scores: [byId('score0'), byId('score1')],
    rails: [byId('railScore0'), byId('railScore1')],
    arts: [byId('art0'), byId('art1')],
    standbys: [byId('standby0'), byId('standby1')],
    advances: [byId('advance0'), byId('advance1')],
    identities: [byId('identity0'), byId('identity1')],
    idKickers: [byId('idKicker0'), byId('idKicker1')],
    idModels: [byId('idModel0'), byId('idModel1')],
    idMetas: [byId('idMeta0'), byId('idMeta1')],
    ctas: [byId('cta0'), byId('cta1')],
    stats: [byId('stat0'), byId('stat1')],
    vsText: byId('vsText'),
    streakNum: byId('streakNum'),
    matchChip: byId('matchChip'),
    koLayer: byId('koLayer'),
    championStage: byId('championStage'),
    champModel: byId('champModel'),
    champBirdName: byId('champBirdName'),
    champProvider: byId('champProvider'),
    champScore: byId('champScore'),
    champRecord: byId('champRecord'),
    champMatches: byId('champMatches'),
    champArt: byId('champArt'),
    champStreak: byId('champStreak'),
    deckCount: byId('deckCount'),
    deckNote: byId('deckNote'),
    queue: byId('queue'),
    votesLine: byId('votesLine'),
    commandBtn: byId('commandBtn'),
    cmdKicker: byId('cmdKicker'),
    cmdMain: byId('cmdMain'),
    cmdSub: byId('cmdSub'),
    battleHint: byId('battleHint'),
    boardState: byId('boardState'),
    boardLock: byId('boardLock'),
    rankList: byId('rankList'),
    promptBrief: byId('promptBrief'),
    detailPrompt: byId('detailPrompt'),
    rulesDialog: byId('rulesDialog'),
    detailsDialog: byId('detailsDialog'),
    detailRank: byId('detailRank'),
    detailTitle: byId('detailTitle'),
    detailArt: byId('detailArt'),
    detailModel: byId('detailModel'),
    detailProvider: byId('detailProvider'),
    detailRecord: byId('detailRecord'),
    detailScore: byId('detailScore'),
    copyLabel: byId('copyLabel'),
    copyStatus: byId('copyStatus'),
    live: byId('liveRegion')
  };

  let snap = null;
  let lastPhase = null;
  let lastLang = null;
  let lastPairKey = '';
  let lastQueue = -1;
  let lastQueuePhase = '';
  let lastQueueLang = '';
  let mountedChampId = null;
  let focusNextBattle = false;
  let copyTimer = null;

  if (!P || typeof P.Game !== 'function' || !Array.isArray(P.birds) || P.birds.length < 2) {
    renderEngineError();
    return;
  }

  const game = new P.Game({ storageKey: 'peliarena-demo-v2' });

  function renderEngineError() {
    const line = byId('statusLine');
    const sub = byId('statusSub');
    if (line) line.textContent = 'ENGINE OFFLINE';
    if (sub) {
      sub.textContent = lang === 'zh'
        ? '共享引擎 ../shared/peli.js 未能加载，原型无法开赛。'
        : 'The shared engine ../shared/peli.js did not load, so the prototype cannot start.';
    }
    const btn = byId('commandBtn');
    if (btn) {
      btn.disabled = true;
      btn.hidden = true;
    }
    document.body.dataset.phase = 'error';
  }

  function setLang(next) {
    lang = next === 'en' ? 'en' : 'zh';
    try { localStorage.setItem(LANG_KEY, lang); } catch (_) { /* ignore */ }
    nodes.html.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.title = t('title');
    applyStatic();
    if (snap) render();
  }

  function applyStatic() {
    document.querySelectorAll('[data-i]').forEach((el) => {
      el.textContent = t(el.dataset.i);
    });
    nodes.promptBrief.textContent = prompt;
    nodes.detailPrompt.textContent = prompt;
    const rulePrompt = document.querySelector('#rulesDialog .modal-prompt p');
    if (rulePrompt) rulePrompt.textContent = prompt;
    nodes.langLabel.textContent = lang === 'zh' ? 'EN' : '中文';
    nodes.langBtn.setAttribute('aria-label', t('langAria'));
    const rulesBtn = document.querySelector('[data-action="rules"]');
    if (rulesBtn) rulesBtn.setAttribute('aria-label', t('rulesAria'));
    const closeButtons = document.querySelectorAll('[data-close-dialog]');
    closeButtons.forEach((btn) => {
      if (byId(btn.dataset.closeDialog) === nodes.detailsDialog) {
        btn.setAttribute('aria-label', t('ariaClose') + ' / Close details');
      } else {
        btn.setAttribute('aria-label', t('ariaClose') + ' / Close rules');
      }
    });
  }

  function scoreRow(bird) {
    if (!snap) return { bird, score: 0, wins: 0, losses: 0, matches: 0 };
    return snap.scores.find((row) => row.bird.id === bird.id)
      || { bird, score: 0, wins: 0, losses: 0, matches: 0 };
  }

  function signed(n) {
    const abs = Math.abs(n);
    const body = abs < 10 ? pad(abs) : String(abs);
    if (n > 0) return `+${body}`;
    if (n < 0) return `−${body}`;
    return '+00';
  }

  function record(row) { return `${row.wins}–${row.losses}`; }

  function localizedName(bird) { return lang === 'zh' ? bird.nameZh : bird.nameEn; }

  function holderId() {
    if (!snap || !snap.history || !snap.history.length) return null;
    return snap.history[snap.history.length - 1].winnerId;
  }

  function winnerSide() {
    return snap && snap.phase === 'reveal' && snap.loserSide != null ? 1 - snap.loserSide : null;
  }

  function mountArt(container, bird, prefix) {
    if (!container || !bird || !bird.svg) return;
    container.innerHTML = bird.svg;
    const svg = container.querySelector('svg');
    if (!svg) return;
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.removeAttribute('role');
    svg.removeAttribute('aria-label');
    svg.querySelectorAll('title, desc, metadata').forEach((n) => n.remove());

    /* The fixtures use SVG pattern ids. Namespace them so two copies of the
       same artwork (side + dossier + champion) can coexist without collisions. */
    const idMap = new Map();
    svg.querySelectorAll('[id]').forEach((node) => {
      if (!node.id) return;
      const next = `${prefix}-${node.id}`;
      idMap.set(node.id, next);
      node.id = next;
    });
    if (idMap.size) {
      svg.querySelectorAll('*').forEach((node) => {
        ['fill', 'stroke', 'clip-path', 'mask', 'filter', 'style', 'href', 'xlink:href'].forEach((attr) => {
          const value = node.getAttribute(attr);
          if (!value) return;
          let next = value;
          idMap.forEach((mapped, old) => {
            next = next.split(`url(#${old})`).join(`url(#${mapped})`);
            next = next.split(`#${old}`).join(`#${mapped}`);
          });
          if (next !== value) node.setAttribute(attr, next);
        });
      });
    }
  }

  function render() {
    if (!snap) return;
    const phase = snap.phase;
    const previous = lastPhase;
    const pair = snap.pair;
    const wSide = winnerSide();
    const hId = holderId();

    nodes.body.dataset.phase = phase;
    nodes.body.dataset.vote = wSide == null ? '' : String(wSide);
    nodes.body.dataset.round = String(snap.round);
    nodes.body.dataset.remaining = String(snap.remaining);

    /* Artwork — remounted only when the pair changes, so language changes
       never restart the entrance animation. */
    const pairKey = `${pair[0].id}-${pair[1].id}`;
    if (pairKey !== lastPairKey) {
      mountArt(nodes.arts[0], pair[0], 'side-a');
      mountArt(nodes.arts[1], pair[1], 'side-b');
      lastPairKey = pairKey;
    }

    /* Phase-derived status block */
    if (phase === 'idle') {
      nodes.statusLine.textContent = t('statusIdleLine');
      nodes.statusSub.textContent = t('statusIdleCopy');
    } else if (phase === 'battle') {
      nodes.statusLine.textContent = t('statusBattleLine')(snap.round);
      nodes.statusSub.textContent = t('statusBattleCopy');
    } else if (phase === 'reveal') {
      nodes.statusLine.textContent = t('statusRevealLine')(snap.round);
      nodes.statusSub.textContent = t('statusRevealCopy');
    } else {
      nodes.statusLine.textContent = t('statusCompleteLine');
      nodes.statusSub.textContent = t('statusCompleteCopy');
    }

    /* HUD */
    nodes.roundCount.textContent = phase === 'idle' ? 'STANDBY' : phase === 'complete' ? 'FINAL' : `${pad(snap.round)} / ${pad(snap.total)}`;
    const segments = nodes.roundTrack.children;
    for (let i = 0; i < segments.length; i += 1) {
      const done = i < snap.votes;
      const now = phase === 'battle' && i === snap.round - 1;
      segments[i].classList.toggle('is-done', done);
      segments[i].classList.toggle('is-now', now);
    }
    nodes.votesLine.textContent = `${pad(snap.votes)} / ${pad(snap.total)}`;
    nodes.deckCount.textContent = pad(Math.max(0, snap.remaining));

    if (phase === 'idle') nodes.deckNote.textContent = t('deckIdle')(snap.remaining);
    else if (phase === 'battle') nodes.deckNote.textContent = t('deckBattle')(snap.remaining);
    else if (phase === 'reveal') nodes.deckNote.textContent = t('deckReveal');
    else nodes.deckNote.textContent = t('deckComplete');

    nodes.matchChip.textContent = phase === 'idle' ? '07 DUELS' : phase === 'complete' ? 'FINAL' : phase === 'reveal' ? 'RESULT' : `MATCH ${pad(snap.round)}`;
    nodes.vsText.textContent = phase === 'reveal' ? 'K.O.' : 'VS';
    nodes.streakNum.textContent = pad(snap.streak || 0);

    /* Competitor chrome */
    for (let side = 0; side < 2; side += 1) {
      const bird = pair[side];
      const row = scoreRow(bird);
      const comp = nodes.comps[side];
      const isWinner = phase === 'reveal' && wSide === side;
      const isLoser = phase === 'reveal' && snap.loserSide === side;
      const label = side === 0 ? 'A' : 'B';

      comp.disabled = phase !== 'battle';
      comp.classList.toggle('is-winner', isWinner);
      comp.classList.toggle('is-loser', isLoser);
      comp.classList.toggle('is-hitting', isLoser);

      // Never bias a blind vote with the contestant's accumulated record.
      const shownScore = phase === 'reveal' ? (isWinner ? 1 : -1) : phase === 'complete' ? row.score : null;
      nodes.scores[side].textContent = shownScore === null ? '??' : signed(shownScore);
      nodes.scores[side].classList.toggle('is-neg', shownScore !== null && shownScore < 0);
      nodes.rails[side].textContent = shownScore === null ? '??' : signed(shownScore);
      nodes.stats[side].textContent = phase === 'complete' ? record(row) : (lang === 'zh' ? '战绩封存' : 'RECORD SEALED');

      let role = '';
      let roleClass = '';
      if (phase === 'idle') {
        role = t('roleIdle');
      } else if (phase === 'battle') {
        if (hId == null) role = side === 0 ? t('roleRiderA') : t('roleRiderB');
        else if (bird.id === hId) { role = t('roleHolder'); roleClass = 'is-holder'; }
        else { role = t('roleChallenger'); roleClass = 'is-challenger'; }
      } else if (phase === 'reveal') {
        if (isWinner) { role = t('roleWinner'); roleClass = 'is-winner'; }
        else { role = t('roleLoser'); roleClass = 'is-loser'; }
      } else {
        role = t('roleIdle');
      }
      nodes.roles[side].textContent = role;
      nodes.roles[side].className = `side-role${roleClass ? ` ${roleClass}` : ''}`;

      nodes.ctas[side].textContent = phase === 'battle'
        ? t('ctaBattle')
        : phase === 'reveal'
          ? t('ctaReveal')
          : phase === 'complete' ? t('ctaComplete') : t('ctaIdle');

      /* Identity is only filled during a reveal, and only for the loser. */
      if (isLoser) {
        nodes.idKickers[side].textContent = t('identityKicker');
        nodes.idModels[side].textContent = bird.model;
        nodes.idMetas[side].textContent = `${localizedName(bird)} · ${t('identityMeta')}`;
        nodes.identities[side].setAttribute('aria-hidden', 'false');
      } else {
        nodes.idKickers[side].textContent = '';
        nodes.idModels[side].textContent = '';
        nodes.idMetas[side].textContent = '';
        nodes.identities[side].setAttribute('aria-hidden', 'true');
      }

      let aria = '';
      if (phase === 'idle') aria = t('ariaCompIdle')(label);
      else if (phase === 'battle') aria = t('ariaCompBattle')(label);
      else if (isWinner) aria = t('ariaCompWinner')(label);
      else if (isLoser) aria = t('ariaCompLoser')(label, bird.model);
      else aria = t('ariaCompIdle')(label);
      comp.setAttribute('aria-label', aria);
    }

    /* Knockout broadcast */
    nodes.koLayer.hidden = phase !== 'reveal';
    if (phase === 'reveal') {
      const punchlines = lang === 'zh'
        ? ['不骑了。下海重开。', '车还在，尊严先下线。', '本次骑行，提前杀青。', '建议转战水上项目。']
        : ['BACK TO THE OCEAN.', 'BIKE INTACT. EGO TOTALLED.', 'THAT RIDE GOT CANCELLED.', 'TRY WATER SPORTS NEXT.'];
      const subtitle = nodes.koLayer.querySelector('[data-i="koSub"]');
      if (subtitle) subtitle.textContent = punchlines[(snap.votes - 1) % punchlines.length];
    }

    /* Champion stage */
    const complete = phase === 'complete';
    nodes.faceoff.hidden = complete;
    nodes.championStage.hidden = !complete;
    if (complete && snap.champion) {
      const champ = snap.champion;
      const row = scoreRow(champ);
      nodes.champModel.textContent = champ.model;
      nodes.champBirdName.textContent = localizedName(champ);
      nodes.champProvider.textContent = t('champProvider');
      nodes.champScore.textContent = signed(row.score);
      nodes.champRecord.textContent = record(row);
      nodes.champMatches.textContent = String(row.matches);
      nodes.champStreak.textContent = `×${snap.streak || 0}`;
      if (mountedChampId !== champ.id) {
        mountArt(nodes.champArt, champ, 'champion');
        nodes.champArt.setAttribute('aria-hidden', 'true');
        mountedChampId = champ.id;
      }
    } else {
      nodes.champModel.textContent = '—';
      nodes.champBirdName.textContent = '—';
      nodes.champProvider.textContent = '—';
      nodes.champScore.textContent = '—';
      nodes.champRecord.textContent = '—';
      nodes.champMatches.textContent = '—';
      nodes.champStreak.textContent = '×0';
      if (mountedChampId !== null) {
        nodes.champArt.innerHTML = '';
        mountedChampId = null;
      }
    }

    /* Leaderboard: rows exist only after the run is complete. */
    if (complete) {
      nodes.boardState.textContent = t('boardStateOpen');
      nodes.boardState.classList.add('is-open');
      nodes.boardLock.hidden = true;
      renderBoard();
    } else {
      nodes.boardState.textContent = t('boardStateLocked');
      nodes.boardState.classList.remove('is-open');
      nodes.boardLock.hidden = false;
      nodes.rankList.hidden = true;
      if (nodes.rankList.childElementCount) nodes.rankList.replaceChildren();
      resetDetails();
    }

    renderQueue(phase);
    renderCommand(phase);

    /* Focus management for keyboard users */
    if (phase === 'reveal' && previous === 'battle') {
      nodes.commandBtn.focus({ preventScroll: true });
    } else if (phase === 'battle' && focusNextBattle && (previous === 'idle' || previous === 'reveal' || previous === 'complete')) {
      nodes.comps[0].focus();
      focusNextBattle = false;
    } else if (phase !== 'battle') {
      focusNextBattle = false;
    }

    if (phase !== previous || lastLang !== lang) {
      announce(phase);
    }
    lastPhase = phase;
    lastLang = lang;
  }

  function renderQueue(phase) {
    const count = Math.max(0, snap.remaining);
    if (count === lastQueue && phase === lastQueuePhase && lang === lastQueueLang) return;
    lastQueue = count;
    lastQueuePhase = phase;
    lastQueueLang = lang;

    nodes.queue.replaceChildren();
    nodes.queue.dataset.count = String(count);
    if (count === 0) {
      const empty = document.createElement('span');
      empty.className = 'deck-card-empty';
      empty.textContent = lang === 'zh' ? '牌堆清空 / DECK CLEARED' : 'DECK CLEARED / 牌堆清空';
      nodes.queue.appendChild(empty);
      return;
    }
    for (let i = 0; i < count; i += 1) {
      const card = document.createElement('span');
      card.className = 'deck-card';
      card.style.setProperty('--tilt', `${((i % 3) - 1) * 1.2}deg`);
      nodes.queue.appendChild(card);
    }
  }

  function renderCommand(phase) {
    const btn = nodes.commandBtn;
    if (phase === 'battle') {
      btn.hidden = true;
      btn.removeAttribute('data-action');
      btn.classList.remove('is-skip');
      nodes.battleHint.hidden = false;
      return;
    }

    nodes.battleHint.hidden = true;
    btn.hidden = false;

    if (phase === 'reveal') {
      btn.dataset.action = 'skip';
      btn.classList.add('is-skip');
      btn.setAttribute('aria-label', t('skipAria'));
      setCommandCopy(t('cmdSkip'));
    } else {
      btn.dataset.action = 'start';
      btn.classList.remove('is-skip');
      btn.removeAttribute('aria-label');
      setCommandCopy(phase === 'complete' ? t('cmdComplete') : t('cmdIdle'));
    }
  }

  function setCommandCopy(copy) {
    nodes.cmdKicker.textContent = copy.kicker;
    nodes.cmdMain.textContent = copy.main;
    nodes.cmdSub.textContent = copy.sub;
  }

  function renderBoard() {
    const order = [...snap.scores].sort((a, b) => b.score - a.score || b.wins - a.wins || a.bird.id.localeCompare(b.bird.id));
    const scores = order.map((row) => row.score);
    const min = Math.min(...scores, 0);
    const max = Math.max(...scores, 1);
    const span = Math.max(1, max - min);

    const frag = document.createDocumentFragment();
    order.forEach((row, index) => {
      const line = document.createElement('div');
      line.className = 'rank-row';
      line.dataset.rank = String(index + 1);
      line.setAttribute('role', 'listitem');
      const isChampion = Boolean(snap.champion && snap.champion.id === row.bird.id);
      line.classList.toggle('is-champion', isChampion);

      const num = document.createElement('span');
      num.className = 'rank-num';
      num.textContent = pad(index + 1);
      line.appendChild(num);

      const bird = document.createElement('span');
      bird.className = 'rank-bird';
      const strong = document.createElement('strong');
      strong.textContent = row.bird.model;
      const small = document.createElement('small');
      small.textContent = `${localizedName(row.bird)} · ${row.bird.provider}${isChampion ? (lang === 'zh' ? ' · 冠军' : ' · CHAMPION') : ''}`;
      bird.append(strong, small);
      line.appendChild(bird);

      const bar = document.createElement('span');
      bar.className = 'rank-bar';
      bar.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('i');
      const pct = 8 + ((row.score - min) / span) * 92;
      fill.style.width = `${Math.max(8, Math.min(100, pct)).toFixed(1)}%`;
      bar.appendChild(fill);
      line.appendChild(bar);

      const score = document.createElement('span');
      score.className = `rank-score${row.score < 0 ? ' is-neg' : ''}`;
      score.textContent = signed(row.score);
      line.appendChild(score);

      const rec = document.createElement('span');
      rec.className = 'rank-record';
      rec.textContent = `${row.wins}W · ${row.losses}L`;
      rec.title = `${row.wins} wins · ${row.losses} losses`;
      line.appendChild(rec);

      const details = document.createElement('button');
      details.type = 'button';
      details.className = 'rank-details';
      details.dataset.action = 'details';
      details.dataset.detailId = row.bird.id;
      details.textContent = t('detailsBtn');
      details.setAttribute('aria-label', t('ariaDetails')(row.bird.model));
      line.appendChild(details);

      frag.appendChild(line);
    });

    nodes.rankList.replaceChildren(frag);
    nodes.rankList.hidden = false;
  }

  function announce(phase) {
    if (!nodes.live) return;
    if (phase === 'idle') nodes.live.textContent = t('liveIdle');
    else if (phase === 'battle') nodes.live.textContent = t('liveBattle')(snap.round);
    else if (phase === 'reveal' && snap.loser) nodes.live.textContent = t('liveReveal')(snap.loser.model);
    else if (phase === 'complete' && snap.champion) nodes.live.textContent = t('liveComplete')(snap.champion.model);
  }

  function openDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    const close = dialog.querySelector('[data-close-dialog]');
    if (close) close.focus();
  }

  function closeDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    else dialog.removeAttribute('open');
  }

  function rankOf(bird) {
    const ordered = [...snap.scores].sort((a, b) => b.score - a.score || b.wins - a.wins || a.bird.id.localeCompare(b.bird.id));
    return ordered.findIndex((row) => row.bird.id === bird.id) + 1;
  }

  function openDetails(id) {
    if (!snap || snap.phase !== 'complete') return;
    const row = snap.scores.find((item) => item.bird.id === id);
    if (!row) return;
    const bird = row.bird;
    const rank = rankOf(bird);
    nodes.detailRank.textContent = `${t('rankLabel')(pad(rank))} · ${localizedName(bird)}`;
    nodes.detailTitle.textContent = bird.model;
    nodes.detailModel.textContent = bird.model;
    nodes.detailProvider.textContent = bird.provider;
    nodes.detailRecord.textContent = record(row);
    nodes.detailScore.textContent = signed(row.score);
    nodes.detailPrompt.textContent = prompt;
    mountArt(nodes.detailArt, bird, 'detail');
    nodes.detailArt.setAttribute('aria-label', `${bird.model} — illustrative demo SVG`);
    nodes.copyStatus.textContent = '';
    nodes.copyLabel.textContent = t('copy');
    if (copyTimer) { clearTimeout(copyTimer); copyTimer = null; }
    openDialog(nodes.detailsDialog);
  }

  function resetDetails() {
    if (copyTimer) { clearTimeout(copyTimer); copyTimer = null; }
    if (nodes.detailsDialog.open) closeDialog(nodes.detailsDialog);
    nodes.detailRank.textContent = '—';
    nodes.detailTitle.textContent = '—';
    nodes.detailModel.textContent = '—';
    nodes.detailProvider.textContent = '—';
    nodes.detailRecord.textContent = '—';
    nodes.detailScore.textContent = '—';
    nodes.detailArt.replaceChildren();
    nodes.detailArt.setAttribute('aria-label', 'Illustrative demo SVG artwork');
    nodes.copyStatus.textContent = '';
    nodes.copyLabel.textContent = t('copy');
  }

  async function handleCopy() {
    let ok = false;
    try { ok = await P.copy(prompt); } catch (_) { ok = false; }
    nodes.copyLabel.textContent = ok ? t('copiedLabel') : t('copyFailLabel');
    nodes.copyStatus.textContent = ok ? t('copyOk') : t('copyFail');
    if (copyTimer) clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      nodes.copyLabel.textContent = t('copy');
      nodes.copyStatus.textContent = '';
      copyTimer = null;
    }, 2200);
  }

  function handleStart() {
    if (!snap || (snap.phase !== 'idle' && snap.phase !== 'complete')) return;
    focusNextBattle = true;
    game.start();
  }

  function handleSkip() {
    if (!snap || snap.phase !== 'reveal') return;
    focusNextBattle = true;
    game.advance();
  }

  document.addEventListener('click', (event) => {
    const closeTrigger = event.target.closest('[data-close-dialog]');
    if (closeTrigger) {
      closeDialog(byId(closeTrigger.dataset.closeDialog));
      return;
    }

    const actionEl = event.target.closest('[data-action]');
    if (actionEl) {
      const action = actionEl.dataset.action;
      if (action === 'start') { handleStart(); return; }
      if (action === 'skip') { handleSkip(); return; }
      if (action === 'language') { setLang(lang === 'zh' ? 'en' : 'zh'); return; }
      if (action === 'rules') { openDialog(nodes.rulesDialog); return; }
      if (action === 'details') { openDetails(actionEl.dataset.detailId); return; }
      if (action === 'copy') { handleCopy(); return; }
    }

    const voteEl = event.target.closest('[data-vote]');
    if (voteEl && snap && snap.phase === 'battle' && !voteEl.disabled) {
      game.vote(Number(voteEl.dataset.vote));
    }
  });

  [nodes.rulesDialog, nodes.detailsDialog].forEach((dialog) => {
    if (!dialog) return;
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) closeDialog(dialog);
    });
  });

  if (nodes.detailsDialog) {
    nodes.detailsDialog.addEventListener('close', () => {
      nodes.copyStatus.textContent = '';
      nodes.copyLabel.textContent = t('copy');
    });
  }

  applyStatic();
  nodes.html.lang = lang === 'zh' ? 'zh-CN' : 'en';
  document.title = t('title');
  game.subscribe((next) => {
    snap = next;
    render();
  });

  window.addEventListener('beforeunload', () => {
    game.dispose();
  });
})();
