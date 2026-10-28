(() => {
  'use strict';

  const STORAGE_KEY = 'peliarena-demo-v3';
  const LANG_KEY = 'peliarena-club-language';
  const TAU = Math.PI * 2;

  const STRINGS = {
    zh: {
      pageTitle: 'Pelican Club · 鹈鹕俱乐部',
      brandSub: 'OPEN-AIR ARENA · 鹈鹕俱乐部',
      navAll: '全部',
      navAllLong: '全部竞技场',
      signKicker: '海风公开赛 · 匿名守擂',
      signFoot: '鹈鹕俱乐部 · 环岛骑行公开赛',
      stageNote: '8 只鸟 · 7 场守擂 · 名字保密',
      demoNotice: 'DEMO · 手绘样本，非模型输出',
      pickThis: '选这只',
      pickWaiting: '等开铃',
      stay: '守擂',
      courseLabel: '环岛赛程',
      localOnly: '本机演示 · 仅存此设备',
      scoreRule: '胜 +1 · 负 −1',
      voteHint: '点一个展台投票',
      seeRegister: '查看俱乐部名册',
      rulesKicker: '俱乐部告示 · 两场之间读',
      rulesTitle: '俱乐部的三条规矩。',
      rule1Title: '一个题目，八只鸟。',
      rule1Body: '每场都出自同一句中文提示词，使用同一套虚构演示样本。',
      rule2Title: '看画，别看名字。',
      rule2Body: '投票时模型保密。投票后只揭晓输家，让它完成一次荒诞离场。',
      rule3Title: '赢的留下，输的起飞。',
      rule3Body: '赢一场 +1，输一场 −1。七场之后解锁名册和完整本地榜单。',
      promptLabel: '统一提示词 · 始终保持中文',
      testNote: '正式测试尚未实现：统一 OpenCode 服务商、平台与 harness，使用同一提示词，公开模型、版本、日期与耗时，并保留未经编辑的 SVG。这里的八张图只是手绘占位样本，不是任何模型的实际输出。',
      registerKicker: '俱乐部名册',
      registerTitle: '完整的本地榜单。',
      lockedTitle: '最后一声铃响前，封存。',
      lockedBody: '完成全部七场骑行，才能打开每只鸟的模型档案和本地积分。',
      lockedNote: '不准偷看 · 不准提前报名字',
      registerFoot: '冠军 = 最后留下的那只鸟；名册按本地积分排序。分数只保存在当前浏览器，不是真实模型评测。',
      footerTag: '海边的小型非官方竞技场。',
      footerNote: '本地演示 · 8 张插画 · 无需登录 · 不对应真实模型',
      dialogKicker: '俱乐部档案 · 演示样本',
      providerLabel: '提供方',
      recordLabel: '战绩',
      scoreLabel: '本地积分',
      generatedLabel: '生成日期',
      notGenerated: '演示样本 · 未生成',
      durationLabel: '生成耗时',
      dialogDisclaimer: '这张图是手绘演示样本。它不是由所示模型生成的，也不能代表该模型的真实能力。',
      dialogPromptLabel: '统一提示词 · 始终中文',
      modelLabel: '演示模型',
      champion: '俱乐部冠军',
      championKicker: '岛上的最后一只鸟',
      championNote: '七场骑行。所有模型档案现在都已公开。',
      viewChampion: '查看冠军档案',
      registerLocked: '锁定 · 08',
      registerOpen: '公开 · 08',
      ticketKicker: '单程离场券',
      ticketTitle: '飞得漂亮。',
      ticketModelLabel: '输家模型',
      ticketNote: '车铃留作纪念。',
      ticketRefund: '退款：0 条鱼',
      ticketAria: '败北票据',
      idleKicker: '下一程 · 等待开赛',
      idleTitle: '两只匿名鹈鹕，等你选一只留下。',
      idleBody: '只看画，不看模型。输家会飞出去，赢家继续守擂。',
      battleKicker: (round, total) => `第 ${round} / ${total} 场 · 匿名投票`,
      battleTitle: '哪一辆更想让你绕岛一圈？',
      battleBody: '投票后揭晓输家模型；赢家继续匿名守擂。赢 +1，输 −1。',
      revealKicker: (round, total) => `第 ${round} / ${total} 场 · 送行`,
      revealTitle: '一只飞走了。',
      revealBody: (winnerNo) => `${winnerNo} 号鸟继续守擂，身份保密。`,
      revealModel: (model) => `输家模型：${model}`,
      skip: '下一位挑战者',
      completeKicker: '7 / 7 · 本轮完成',
      completeTitle: '海风记住了它的名字。',
      completeBody: '所有模型档案已解锁。完整名册就在下方。',
      start: '摇铃开赛',
      replay: '再来一轮',
      startAria: '开始一轮七场匿名对战',
      replayAria: '开始新一轮匿名对战',
      roundTop: (round, total) => `第 ${round} / ${total} 场`,
      streak: (n) => `守擂 ×${n}`,
      challengersLeft: (n) => `${n} 位挑战者等待`,
      allRevealed: '8 位选手已解锁',
      birdWord: (n) => `${String(n).padStart(2, '0')} 号鸟`,
      anonWord: (n) => `匿名 ${String(n).padStart(2, '0')} 号`,
      voteAria: (side) => `给${side === 0 ? '左' : '右'}边的匿名鹈鹕投票`,
      voteClosedAria: (side) => `${side === 0 ? '左' : '右'}边匿名鹈鹕，投票已关闭`,
      championStat: (wins, losses, matches, score) => `本机累计 ${matches} 场 · ${wins} 胜 ${losses} 负 · ${signed(score)} 分`,
      recordValue: (wins, losses, matches) => `${wins} 胜 · ${losses} 负 · ${matches} 场`,
      topScore: '最高积分',
      demoFixture: '演示样本',
      openDossier: (name, model, score) => `打开 ${name} 的档案，${model}，积分 ${signed(score)}`,
      languageLabel: 'EN',
      languageAria: 'Switch to English',
      copyLabel: '复制提示词',
      copied: '已复制到剪贴板',
      copyFailed: '复制失败，请手动选择提示词',
      backToStart: '回到竞技场',
      annBattle: (round, total) => `第 ${round} 场，共 ${total} 场。两只匿名鹈鹕，请选择更喜欢的一张。`,
      annReveal: (loserNo, model, winnerNo) => `${loserNo} 号鸟离场。输家模型：${model}。${winnerNo} 号鸟守擂，身份保密。`,
      annComplete: (name, model) => `全部七场完成。冠军是 ${name}，模型 ${model}。完整名册已解锁。`,
      engineErrorTitle: '共享引擎没有回应。',
      engineErrorBody: '请确认 ../shared/peli.js 已加载。这个页面不会启动自己的假引擎。',
      dialogFallbackPrompt: '请用 SVG 绘制一只正在骑自行车的鹈鹕，并通过 SVG 动画表现蹬踏和车轮转动。',
      scoreUnit: '分',
      menuAll: '全部竞技场'
    },
    en: {
      pageTitle: 'Pelican Club · the open-air pelican arena',
      brandSub: 'OPEN-AIR ARENA · PELICAN CLUB',
      navAll: 'ALL',
      navAllLong: 'All arenas',
      signKicker: 'THE OPEN-AIR ANONYMOUS LEAGUE',
      signFoot: 'PELICAN CLUB · A RIDE-OFF BY THE SEA',
      stageNote: '8 BIRDS · 7 RIDES · NO NAMES',
      demoNotice: 'DEMO · ILLUSTRATED FIXTURES, NOT MODEL OUTPUT',
      pickThis: 'Pick this ride',
      pickWaiting: 'At the bell',
      stay: 'STAYS',
      courseLabel: 'THE CLUB CIRCUIT',
      localOnly: 'LOCAL DEMO · SAVED ON THIS DEVICE',
      scoreRule: 'WIN +1 · LOSE −1',
      voteHint: 'Tap a plinth to choose',
      seeRegister: 'See the club register',
      rulesKicker: 'HOUSE NOTES · READ BETWEEN RIDES',
      rulesTitle: 'Three rules of the club.',
      rule1Title: 'One prompt. Eight birds.',
      rule1Body: 'Every match starts from the same Chinese prompt and the same fictional demo deck.',
      rule2Title: 'Watch the art, not the name.',
      rule2Body: 'Models stay hidden during voting. After your vote, only the loser steps into the light.',
      rule3Title: 'Win, stay. Lose, fly.',
      rule3Body: 'A win is +1, a loss is −1. Seven rides unlock the register and the full local ranking.',
      promptLabel: 'SHARED PROMPT · KEPT IN CHINESE',
      testNote: 'The real test is not built: one OpenCode provider, platform and harness; one exact prompt; model, version, date and duration published; SVG kept unedited. These eight illustrations are handmade placeholders, not model output.',
      registerKicker: 'THE CLUB REGISTER',
      registerTitle: 'The full local ranking.',
      lockedTitle: 'Sealed until the final bell.',
      lockedBody: 'Finish all seven rides to open every model dossier and the local scores.',
      lockedNote: 'NO PEEKING · NO MODEL NAMES',
      registerFoot: 'Champion = last bird standing; the register sorts by local score. Scores live in this browser only, not a real model evaluation.',
      footerTag: 'A small, unofficial arena by the sea.',
      footerNote: 'LOCAL DEMO · 8 ILLUSTRATIONS · NO LOGIN · NO REAL-MODEL CLAIMS',
      dialogKicker: 'CLUB DOSSIER · DEMO FIXTURE',
      providerLabel: 'Provider',
      recordLabel: 'Record',
      scoreLabel: 'Local score',
      generatedLabel: 'Generated',
      notGenerated: 'Demo fixture, not generated',
      durationLabel: 'Duration',
      dialogDisclaimer: 'This drawing is an illustrative demo fixture. It was not produced by the model named here and says nothing about that model’s ability.',
      dialogPromptLabel: 'SHARED PROMPT · ALWAYS CHINESE',
      modelLabel: 'Demo model',
      champion: 'CLUB CHAMPION',
      championKicker: 'THE LAST BIRD ON THE ISLAND',
      championNote: 'Seven rides. Every identity is now public.',
      viewChampion: 'View champion card',
      registerLocked: 'LOCKED · 08',
      registerOpen: 'OPEN · 08',
      ticketKicker: 'ONE-WAY DEPARTURE',
      ticketTitle: 'Flown the coop.',
      ticketModelLabel: "LOSER'S MODEL",
      ticketNote: 'The bell is yours to keep.',
      ticketRefund: 'REFUND: 0 FISH',
      ticketAria: 'Elimination ticket',
      idleKicker: 'THE NEXT RIDE · AT THE STARTING LINE',
      idleTitle: 'Two anonymous pelicans want your vote.',
      idleBody: 'Judge the art, not the model. One bird stays; the other gets launched.',
      battleKicker: (round, total) => `RIDE ${pad(round)} / ${pad(total)} · VOTING OPEN`,
      battleTitle: 'Which ride would you hang in the clubhouse?',
      battleBody: 'The loser’s model is revealed after your vote. The winner stays anonymous. Win +1, lose −1.',
      revealKicker: (round, total) => `RIDE ${pad(round)} / ${pad(total)} · SEND-OFF`,
      revealTitle: 'One bird just left the club.',
      revealBody: (winnerNo) => `Bird ${pad(winnerNo)} stays on. Identity still under wraps.`,
      revealModel: (model) => `Loser’s model: ${model}`,
      skip: 'Next challenger',
      completeKicker: '7 / 7 · ROUND COMPLETE',
      completeTitle: 'The sea breeze remembers.',
      completeBody: 'Every model dossier is open. The full register is just below.',
      start: 'Ring the bell',
      replay: 'Play another round',
      startAria: 'Start a round of seven anonymous face-offs',
      replayAria: 'Start a fresh round of anonymous face-offs',
      roundTop: (round, total) => `RIDE ${pad(round)} / ${pad(total)}`,
      streak: (n) => `DEFENSE ×${n}`,
      challengersLeft: (n) => `${n} CHALLENGERS LEFT`,
      allRevealed: 'ALL 8 REVEALED',
      birdWord: (n) => `BIRD ${pad(n)}`,
      anonWord: (n) => `ANON ${pad(n)}`,
      voteAria: (side) => `Vote for the ${side === 0 ? 'left' : 'right'} anonymous pelican`,
      voteClosedAria: (side) => `${side === 0 ? 'Left' : 'Right'} anonymous pelican, voting closed`,
      championStat: (wins, losses, matches, score) => `Local total: ${matches} rides · ${wins}W ${losses}L · ${signed(score)} pts`,
      recordValue: (wins, losses, matches) => `${wins}W · ${losses}L · ${matches}M`,
      topScore: 'TOP SCORE',
      demoFixture: 'DEMO FIXTURE',
      openDossier: (name, model, score) => `Open ${name}'s dossier, ${model}, score ${signed(score)}`,
      languageLabel: '中文',
      languageAria: '切换到中文',
      copyLabel: 'Copy prompt',
      copied: 'Copied to clipboard',
      copyFailed: 'Copy failed. Select the prompt manually.',
      backToStart: 'Back to the arena',
      annBattle: (round, total) => `Round ${round} of ${total}. Two anonymous pelicans. Vote for the ride you prefer.`,
      annReveal: (loserNo, model, winnerNo) => `Bird ${loserNo} is out. Loser's model: ${model}. Bird ${winnerNo} stays, identity under wraps.`,
      annComplete: (name, model) => `All seven rides complete. Champion: ${name}, model ${model}. The full register is unlocked.`,
      engineErrorTitle: 'The shared engine did not answer.',
      engineErrorBody: 'Check that ../shared/peli.js has loaded. This page will not spin up a fake engine of its own.',
      dialogFallbackPrompt: '请用 SVG 绘制一只正在骑自行车的鹈鹕，并通过 SVG 动画表现蹬踏和车轮转动。',
      scoreUnit: 'pts',
      menuAll: 'All arenas'
    }
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const pad = (n) => String(n).padStart(2, '0');
  const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`;
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const state = {
    lang: readLanguage(),
    snapshot: null,
    previous: null,
    game: null,
    voteLocked: false,
    startLocked: false,
    skipLocked: false,
    focusNextBattle: false,
    activeBirdId: null,
    announcementKey: '',
    cleanup: null,
    dialogRestoreFocus: null,
    feedTimer: null
  };

  const els = {
    battle: $('#battle'),
    slots: [$('#slot0'), $('#slot1')],
    buttons: $$('[data-vote]'),
    arts: [$('#art0'), $('#art1')],
    anonLabels: [$('#anon0'), $('#anon1')],
    pedestals: [$('#pedestal0'), $('#pedestal1')],
    pickLabels: [$('#pick0'), $('#pick1')],
    stays: [$('#stay0'), $('#stay1')],
    ticket: $('#revealTicket'),
    ticketKicker: $('#ticketKicker'),
    ticketFlight: $('#ticketFlight'),
    ticketTitle: $('#ticketTitle'),
    ticketModelLabel: $('#ticketModelLabel'),
    ticketModel: $('#ticketModel'),
    ticketNote: $('#ticketNote'),
    ticketRefund: $('#ticketRefund'),
    roundTop: $('#roundTop'),
    streakNote: $('#streakNote'),
    courseTrack: $('#courseTrack'),
    courseCount: $('#courseCount'),
    championPanel: $('#championPanel'),
    championArt: $('#championArt'),
    championTitle: $('#championTitle'),
    championModel: $('#championModel'),
    championStatline: $('#championStatline'),
    championDetails: $('#championDetails'),
    console: $('#console'),
    consoleKicker: $('#consoleKicker'),
    consoleTitle: $('#consoleTitle'),
    consoleBody: $('#consoleBody'),
    consoleModelReveal: $('#consoleModelReveal'),
    startButton: $('#startButton'),
    startLabel: $('#startLabel'),
    skipButton: $('#skipButton'),
    skipLabel: $('#skipLabel'),
    registerLink: $('#registerLink'),
    voteHint: $('#voteHint'),
    revealTimer: $('#revealTimer'),
    rulesPrompt: $('#rulesPrompt'),
    register: $('#register'),
    registerLock: $('#registerLock'),
    ranking: $('#ranking'),
    registerCount: $('#registerCount'),
    registerFoot: $('#registerFoot'),
    dialog: $('#detailsDialog'),
    detailTitle: $('#detailTitle'),
    detailArt: $('#detailArt'),
    detailModel: $('#detailModel'),
    detailProvider: $('#detailProvider'),
    detailRecord: $('#detailRecord'),
    detailScore: $('#detailScore'),
    detailPrompt: $('#detailPrompt'),
    copyButton: $('#copyButton'),
    copyLabel: $('#copyLabel'),
    copyStatus: $('#copyStatus'),
    closeDetails: $('#closeDetails'),
    announcer: $('#announcer'),
    languageButton: $('[data-action="language"]')
  };

  function readLanguage() {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved === 'zh' || saved === 'en') return saved;
    } catch {}
    return 'zh';
  }

  function saveLanguage(lang) {
    try { localStorage.setItem(LANG_KEY, lang); } catch {}
  }

  function t(key, ...args) {
    const copy = STRINGS[state.lang]?.[key] ?? STRINGS.zh[key];
    return typeof copy === 'function' ? copy(...args) : copy;
  }

  function promptText() {
    return (window.Peli && typeof window.Peli.prompt === 'string')
      ? window.Peli.prompt
      : STRINGS.zh.dialogFallbackPrompt;
  }

  function pointerFocusWithin(element) {
    return element && (element === document.activeElement || element.contains(document.activeElement));
  }

  function focusSilently(element) {
    if (!element || element.hidden || element.disabled) return;
    try { element.focus({ preventScroll: true }); } catch { element.focus(); }
  }

  function applyLanguage() {
    document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
    document.title = t('pageTitle');
    $$('[data-i]').forEach((el) => {
      const key = el.dataset.i;
      if (Object.prototype.hasOwnProperty.call(STRINGS[state.lang], key)) {
        el.textContent = t(key);
      }
    });
    const langLabel = $('[data-language-label]');
    if (langLabel) langLabel.textContent = t('languageLabel');
    if (els.languageButton) {
      els.languageButton.setAttribute('aria-label', t('languageAria'));
      els.languageButton.setAttribute('title', t('languageAria'));
    }
    $$('.variant-nav a[href="../"]').forEach((a) => a.setAttribute('aria-label', t('menuAll')));
    const detailKicker = $('#dialogKicker');
    if (detailKicker) detailKicker.textContent = t('dialogKicker');
    if (els.closeDetails) els.closeDetails.setAttribute('aria-label', state.lang === 'zh' ? '关闭详情' : 'Close details');
    if (els.rulesPrompt) els.rulesPrompt.textContent = promptText();
    if (els.detailPrompt) els.detailPrompt.textContent = promptText();
    if (els.copyLabel) els.copyLabel.textContent = t('copyLabel');
    if (els.ticket) {
      els.ticket.setAttribute('aria-label', t('ticketAria'));
      els.ticketModelLabel.textContent = t('ticketModelLabel');
      els.ticketKicker.textContent = t('ticketKicker');
      els.ticketTitle.textContent = t('ticketTitle');
      els.ticketNote.textContent = t('ticketNote');
      els.ticketRefund.textContent = t('ticketRefund');
    }
    if (els.stays) els.stays.forEach((el) => { el.firstElementChild.textContent = t('stay'); });
    if (state.snapshot) render(state.snapshot, { languageOnly: true });
    if (state.activeBirdId && els.dialog.open) fillDialog(state.activeBirdId);
  }

  function resetTransientUI() {
    if (!els.ticket) return;
    els.ticket.hidden = true;
    els.ticketModel.textContent = '';
    els.slots.forEach((slot) => slot.classList.remove('is-loser', 'is-winner'));
    els.battle.classList.remove('is-entering');
  }

  function setArt(container, bird) {
    if (!container || !bird) return;
    if (container.dataset.birdId === bird.id) return;
    container.innerHTML = bird.svg;
    container.dataset.birdId = bird.id;
    const svg = container.querySelector('svg');
    if (svg) {
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      svg.removeAttribute('role');
      svg.removeAttribute('aria-label');
      svg.querySelectorAll('title, desc').forEach((node) => node.remove());
    }
  }

  function updateSlots(snapshot, phase) {
    const pair = Array.isArray(snapshot.pair) ? snapshot.pair : [];
    pair.slice(0, 2).forEach((bird, side) => {
      const slot = els.slots[side];
      const btn = els.buttons[side];
      const canVote = phase === 'battle';
      setArt(els.arts[side], bird);
      els.anonLabels[side].textContent = t('birdWord', side + 1);
      els.pedestals[side].textContent = t('anonWord', side + 1);
      btn.disabled = !canVote;
      btn.setAttribute('aria-label', canVote ? t('voteAria', side) : t('voteClosedAria', side));
      if (phase === 'idle') {
        els.pickLabels[side].textContent = t('pickWaiting');
      } else if (phase === 'battle') {
        els.pickLabels[side].textContent = t('pickThis');
      }
      slot.dataset.bird = bird.id;
    });
  }

  function markVote(snapshot) {
    els.slots.forEach((slot) => slot.classList.remove('is-loser', 'is-winner'));
    if (snapshot.phase !== 'reveal' || snapshot.loserSide == null) return;
    const loserSide = snapshot.loserSide;
    const winnerSide = loserSide === 0 ? 1 : 0;
    els.slots[loserSide].classList.add('is-loser');
    els.slots[winnerSide].classList.add('is-winner');
  }

  function showTicket(snapshot) {
    if (!snapshot.loser) {
      els.ticket.hidden = true;
      return;
    }
    const loserNo = snapshot.loserSide === 0 ? 1 : 2;
    els.ticket.hidden = false;
    els.ticketModel.textContent = snapshot.loser.model || '—';
    els.ticketFlight.textContent = `FLT ${pad(snapshot.round || 1)}`;
    els.ticketKicker.textContent = t('ticketKicker');
    els.ticketTitle.textContent = t('ticketTitle');
    els.ticketModelLabel.textContent = t('ticketModelLabel');
    els.ticketNote.textContent = t('ticketNote');
    els.ticketRefund.textContent = t('ticketRefund');
    els.ticket.setAttribute('aria-label', `${t('ticketAria')}: ${snapshot.loser.model || ''} · ${t('birdWord', loserNo)}`);
  }

  function setConsolePhase(snapshot) {
    const phase = snapshot.phase;
    const round = snapshot.round || 1;
    const total = snapshot.total || 7;
    if (els.consoleModelReveal) {
      els.consoleModelReveal.hidden = phase !== 'reveal';
      els.consoleModelReveal.textContent = phase === 'reveal' && snapshot.loser
        ? t('revealModel', snapshot.loser.model || '—')
        : '';
    }
    els.startButton.hidden = phase !== 'idle' && phase !== 'complete';
    els.skipButton.hidden = phase !== 'reveal';
    els.registerLink.hidden = phase !== 'complete';
    els.voteHint.hidden = phase !== 'battle';
    els.revealTimer.hidden = phase !== 'reveal';

    if (phase === 'idle') {
      els.consoleKicker.textContent = t('idleKicker');
      els.consoleTitle.textContent = t('idleTitle');
      els.consoleBody.textContent = t('idleBody');
      els.startLabel.textContent = t('start');
      els.startButton.setAttribute('aria-label', t('startAria'));
    } else if (phase === 'battle') {
      els.consoleKicker.textContent = t('battleKicker', round, total);
      els.consoleTitle.textContent = t('battleTitle');
      els.consoleBody.textContent = t('battleBody');
    } else if (phase === 'reveal') {
      const winnerNo = snapshot.loserSide === 0 ? 2 : 1;
      els.consoleKicker.textContent = t('revealKicker', round, total);
      els.consoleTitle.textContent = t('revealTitle');
      els.consoleBody.textContent = t('revealBody', winnerNo);
      els.skipLabel.textContent = t('skip');
    } else if (phase === 'complete') {
      els.consoleKicker.textContent = t('completeKicker');
      els.consoleTitle.textContent = t('completeTitle');
      els.consoleBody.textContent = t('completeBody');
      els.startLabel.textContent = t('replay');
      els.startButton.setAttribute('aria-label', t('replayAria'));
      els.registerLink.firstElementChild.textContent = t('seeRegister');
    }
  }

  function updateCourse(snapshot) {
    const phase = snapshot.phase;
    const current = phase === 'complete' ? 7 : (snapshot.round || 1);
    const completed = phase === 'complete' ? 7 : Math.max(0, Math.min(7, current - 1));
    $$('.course-mark', els.courseTrack).forEach((marker, i) => {
      const step = i + 1;
      marker.classList.toggle('is-done', step <= completed);
      marker.classList.toggle('is-now', phase !== 'idle' && phase !== 'complete' && step === current);
    });
    if (phase === 'complete') {
      els.courseCount.textContent = t('allRevealed');
    } else {
      els.courseCount.textContent = t('challengersLeft', snapshot.remaining);
    }
    if (els.roundTop) {
      els.roundTop.textContent = phase === 'complete'
        ? t('allRevealed')
        : t('roundTop', current, snapshot.total || 7);
    }
    if (els.streakNote) {
      const rank = phase === 'reveal' || phase === 'battle' || phase === 'complete';
      els.streakNote.textContent = rank && snapshot.streak > 1 ? t('streak', snapshot.streak) : '';
    }
  }

  function buildCourse() {
    if (!els.courseTrack) return;
    els.courseTrack.innerHTML = '';
    for (let i = 1; i <= 7; i += 1) {
      const li = document.createElement('li');
      li.className = 'course-mark';
      li.textContent = pad(i);
      els.courseTrack.appendChild(li);
    }
  }

  function hideChampion() {
    if (els.championPanel) els.championPanel.hidden = true;
    if (els.battle) els.battle.hidden = false;
  }

  function clearRanking() {
    if (!els.ranking) return;
    els.ranking.hidden = true;
    els.ranking.innerHTML = '';
    if (els.registerLock) els.registerLock.hidden = false;
    if (els.registerFoot) els.registerFoot.hidden = true;
    if (els.registerCount) els.registerCount.textContent = t('registerLocked');
  }

  function showChampion(snapshot) {
    if (!snapshot.champion) return;
    const bird = snapshot.champion;
    hideChampion();
    els.battle.hidden = true;
    els.championPanel.hidden = false;
    setArt(els.championArt, bird);
    els.championTitle.textContent = state.lang === 'zh' ? bird.nameZh : bird.nameEn;
    els.championModel.textContent = bird.model || '—';
    const scoreRow = snapshot.scores.find((row) => row.bird.id === bird.id);
    const wins = scoreRow ? scoreRow.wins : snapshot.streak;
    const losses = scoreRow ? scoreRow.losses : 0;
    const matches = scoreRow ? scoreRow.matches : 0;
    const score = scoreRow ? scoreRow.score : 0;
    els.championStatline.textContent = t('championStat', wins, losses, matches, score);
    els.championDetails.dataset.birdId = bird.id;
    els.championDetails.setAttribute('aria-label', `${t('viewChampion')}: ${state.lang === 'zh' ? bird.nameZh : bird.nameEn}`);
    renderRanking(snapshot);
  }

  function renderRanking(snapshot) {
    clearRanking();
    if (!snapshot || snapshot.phase !== 'complete' || !Array.isArray(snapshot.scores)) return;
    els.ranking.hidden = false;
    els.registerLock.hidden = true;
    els.registerCount.textContent = t('registerOpen');
    els.registerFoot.hidden = false;
    snapshot.scores.forEach((row, index) => {
      const bird = row.bird;
      const name = state.lang === 'zh' ? bird.nameZh : bird.nameEn;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rank-row';
      btn.dataset.rank = String(index + 1);
      btn.dataset.birdId = bird.id;
      btn.dataset.action = 'details';
      btn.style.setProperty('--row-i', String(index));
      if (snapshot.champion && bird.id === snapshot.champion.id) btn.classList.add('is-champion');
      btn.setAttribute('aria-label', t('openDossier', name, bird.model, row.score));

      const pos = document.createElement('span');
      pos.className = 'rank-position';
      pos.textContent = pad(index + 1);

      const birdCell = document.createElement('span');
      birdCell.className = 'rank-bird';
      const strong = document.createElement('strong');
      strong.textContent = name;
      const small = document.createElement('small');
      if (snapshot.champion && bird.id === snapshot.champion.id) small.textContent = t('champion');
      else if (index === 0) small.textContent = t('topScore');
      else small.textContent = t('demoFixture');
      birdCell.append(strong, small);

      const model = document.createElement('span');
      model.className = 'rank-model';
      model.textContent = bird.model;

      const record = document.createElement('span');
      record.className = 'rank-record';
      record.textContent = t('recordValue', row.wins, row.losses, row.matches);

      const score = document.createElement('span');
      score.className = 'rank-score';
      score.textContent = signed(row.score);

      const arrow = document.createElement('span');
      arrow.className = 'rank-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.innerHTML = '<svg><use href="#icon-arrow"/></svg>';

      btn.append(pos, birdCell, model, record, score, arrow);
      els.ranking.appendChild(btn);
    });
  }

  function announce(message) {
    if (!els.announcer || !message) return;
    if (state.announcementKey === message) return;
    state.announcementKey = message;
    els.announcer.textContent = '';
    requestAnimationFrame(() => { els.announcer.textContent = message; });
  }

  function render(snapshot, options = {}) {
    if (!snapshot) return;
    const previous = state.previous;
    const phase = snapshot.phase;
    const changedPhase = !previous || previous.phase !== phase;
    state.snapshot = snapshot;
    document.body.dataset.phase = phase;

    if (phase !== 'reveal') {
      if (!options.languageOnly) resetTransientUI();
      if (els.ticket) els.ticket.hidden = true;
      els.slots.forEach((slot) => slot.classList.remove('is-loser', 'is-winner'));
    }

    updateSlots(snapshot, phase);
    setConsolePhase(snapshot);
    updateCourse(snapshot);

    if (phase === 'complete') {
      showChampion(snapshot);
    } else {
      hideChampion();
      if (phase === 'reveal') {
        markVote(snapshot);
        showTicket(snapshot);
      } else {
        clearRanking();
      }
    }

    if (phase === 'battle') {
      state.voteLocked = false;
      if (state.focusNextBattle) {
        state.focusNextBattle = false;
        focusSilently(els.buttons[0]);
      }
      if (changedPhase && !options.languageOnly) {
        els.battle.classList.remove('is-entering');
        void els.battle.offsetWidth;
        els.battle.classList.add('is-entering');
        state.feedTimer = setTimeout(() => els.battle.classList.remove('is-entering'), 700);
      }
    }

    if (changedPhase && !options.languageOnly) {
      if (phase === 'battle') {
        announce(t('annBattle', snapshot.round, snapshot.total));
        if (els.skipButton && pointerFocusWithin(els.skipButton)) focusSilently(els.buttons[0]);
      } else if (phase === 'reveal') {
        const loserNo = snapshot.loserSide === 0 ? 1 : 2;
        const winnerNo = loserNo === 1 ? 2 : 1;
        announce(t('annReveal', loserNo, snapshot.loser?.model || '', winnerNo));
        if (pointerFocusWithin(els.buttons[0]) || pointerFocusWithin(els.buttons[1])) {
          focusSilently(els.skipButton);
        }
      } else if (phase === 'complete') {
        const bird = snapshot.champion;
        if (bird) announce(t('annComplete', state.lang === 'zh' ? bird.nameZh : bird.nameEn, bird.model));
      }
    }

    if (state.activeBirdId && els.dialog.open) fillDialog(state.activeBirdId);
    state.previous = snapshot;
  }

  function startGame() {
    if (!state.game || state.startLocked) return;
    if (state.snapshot && state.snapshot.phase !== 'idle' && state.snapshot.phase !== 'complete') return;
    state.startLocked = true;
    state.voteLocked = false;
    if (els.dialog.open) els.dialog.close();
    state.activeBirdId = null;
    state.skipLocked = false;
    try {
      state.game.start();
    } finally {
      state.startLocked = false;
    }
    if (state.snapshot?.phase === 'battle') {
      focusSilently(els.buttons[0]);
    }
  }

  function castVote(side, fromKeyboard = false) {
    if (!state.game || !state.snapshot || state.snapshot.phase !== 'battle' || state.voteLocked) return;
    if (![0, 1].includes(side)) return;
    state.voteLocked = true;
    try {
      const accepted = state.game.vote(side);
      if (!accepted) state.voteLocked = false;
      if (accepted && fromKeyboard) {
        state.focusNextBattle = true;
        focusSilently(els.skipButton);
      }
    } catch (error) {
      state.voteLocked = false;
      console.error(error);
    }
  }

  function skipReveal(fromKeyboard = false) {
    if (!state.game || !state.snapshot || state.snapshot.phase !== 'reveal' || state.skipLocked) return;
    state.skipLocked = true;
    try {
      state.game.advance();
    } finally {
      state.skipLocked = false;
    }
    if (fromKeyboard && state.snapshot?.phase === 'battle') {
      state.focusNextBattle = false;
      focusSilently(els.buttons[0]);
    }
  }

  function fillDialog(birdId) {
    if (!state.game || !window.Peli || !Array.isArray(window.Peli.birds)) return;
    if (!state.snapshot || state.snapshot.phase !== 'complete') return;
    const bird = window.Peli.birds.find((candidate) => candidate.id === birdId);
    if (!bird) return;
    state.activeBirdId = birdId;
    const row = state.snapshot.scores.find((candidate) => candidate.bird.id === birdId);
    const name = state.lang === 'zh' ? bird.nameZh : bird.nameEn;
    els.detailTitle.textContent = name;
    setArt(els.detailArt, bird);
    els.detailModel.textContent = bird.model || '—';
    els.detailProvider.textContent = bird.provider || '—';
    els.detailRecord.textContent = row
      ? t('recordValue', row.wins, row.losses, row.matches)
      : t('recordValue', 0, 0, 0);
    els.detailScore.textContent = row ? signed(row.score) : '0';
    els.detailPrompt.textContent = promptText();
    els.copyLabel.textContent = t('copyLabel');
    els.copyStatus.textContent = '';
    els.dialog.setAttribute('aria-label', `${t('dialogKicker')} · ${name}`);
  }

  function openDetails(birdId) {
    if (!state.snapshot || state.snapshot.phase !== 'complete') return;
    fillDialog(birdId);
    if (typeof els.dialog.showModal === 'function') {
      els.dialog.showModal();
    } else {
      els.dialog.setAttribute('open', '');
    }
  }

  async function copyPrompt() {
    if (!state.snapshot || state.snapshot.phase !== 'complete') return;
    const text = promptText();
    let success = false;
    try {
      success = await window.Peli.copy(text);
    } catch {
      success = false;
    }
    els.copyStatus.textContent = success ? t('copied') : t('copyFailed');
    if (success) {
      els.copyLabel.textContent = t('copied');
      els.copyButton.disabled = true;
      await wait(1400);
      if (!els.dialog.open) return;
      els.copyLabel.textContent = t('copyLabel');
      els.copyButton.disabled = false;
      els.copyStatus.textContent = '';
    } else {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(els.detailPrompt);
      selection.removeAllRanges();
      selection.addRange(range);
    }
  }

  function setLanguage(lang) {
    if (lang !== 'zh' && lang !== 'en') return;
    state.lang = lang;
    saveLanguage(lang);
    applyLanguage();
    if (state.snapshot) {
      announce(lang === 'zh' ? '已切换为中文。' : 'Language switched to English.');
    }
  }

  function bindEvents() {
    els.buttons.forEach((button) => {
      button.addEventListener('click', (event) => castVote(Number(button.dataset.vote), event.detail === 0));
    });

    document.addEventListener('click', (event) => {
      const actionEl = event.target.closest('[data-action]');
      if (!actionEl) return;
      const action = actionEl.dataset.action;
      if (action === 'start') {
        event.preventDefault();
        startGame();
      } else if (action === 'language') {
        event.preventDefault();
        setLanguage(state.lang === 'zh' ? 'en' : 'zh');
      } else if (action === 'skip') {
        event.preventDefault();
        skipReveal(event.detail === 0);
      } else if (action === 'details') {
        event.preventDefault();
        openDetails(actionEl.dataset.birdId || els.championDetails.dataset.birdId);
      } else if (action === 'copy') {
        event.preventDefault();
        copyPrompt();
      } else if (action === 'close-details') {
        event.preventDefault();
        els.dialog.close();
      }
    });

    els.dialog.addEventListener('click', (event) => {
      if (event.target === els.dialog) els.dialog.close();
    });
    els.dialog.addEventListener('close', () => {
      state.activeBirdId = null;
      els.copyStatus.textContent = '';
      els.copyButton.disabled = false;
      els.copyLabel.textContent = t('copyLabel');
    });
    window.addEventListener('pagehide', () => {
      if (state.feedTimer) clearTimeout(state.feedTimer);
      if (state.game) state.game.dispose();
    });
  }

  function showEngineError() {
    if (els.consoleKicker) els.consoleKicker.textContent = 'ENGINE SIGNAL LOST';
    if (els.consoleTitle) els.consoleTitle.textContent = t('engineErrorTitle');
    if (els.consoleBody) els.consoleBody.textContent = t('engineErrorBody');
    if (els.startButton) els.startButton.hidden = true;
    if (els.skipButton) els.skipButton.hidden = true;
    if (els.revealTimer) els.revealTimer.hidden = true;
    if (els.voteHint) els.voteHint.hidden = true;
    if (els.registerLink) els.registerLink.hidden = true;
    els.buttons.forEach((button) => { button.disabled = true; });
    document.body.dataset.phase = 'idle';
  }

  function boot() {
    buildCourse();
    if (!window.Peli || typeof window.Peli.Game !== 'function') {
      showEngineError();
      console.error('Pelican Club: shared engine ../shared/peli.js is not available.');
      return;
    }
    if (els.rulesPrompt) els.rulesPrompt.textContent = promptText();
    bindEvents();
    state.game = new window.Peli.Game({ storageKey: STORAGE_KEY });
    state.cleanup = state.game.subscribe((snapshot) => render(snapshot));
    applyLanguage();
    if (els.consoleModelReveal) els.consoleModelReveal.hidden = true;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
