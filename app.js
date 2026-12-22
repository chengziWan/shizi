(function () {
  'use strict';

  var LESSONS = window.LESSONS || [];
  var STROKES = window.STROKE_DATA || {};
  var ALL_CHARS = [];
  LESSONS.forEach(function (l) {
    l.chars.forEach(function (c) { if (ALL_CHARS.indexOf(c.char) < 0) ALL_CHARS.push(c.char); });
  });

  var STORE_KEY = 'zibao_pinyin_progress_v1';
  var state = {
    view: 'home',
    lessonIdx: 0,
    charIdx: 0,
    quizQuestions: [],
    quizIdx: 0,
    quizScore: 0,
    quizLesson: null,
    quizAnswered: false,
    writer: null,
    traceMode: false,
    progress: loadProgress()
  };

  function loadProgress() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var p = JSON.parse(raw);
        return { learned: p.learned || [], best: p.best || {}, stars: p.stars || 0 };
      }
    } catch (e) {}
    return { learned: [], best: {}, stars: 0 };
  }
  function saveProgress() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state.progress)); } catch (e) {}
    updateStarCount();
  }
  function isLearned(ch) { return state.progress.learned.indexOf(ch) >= 0; }
  function markLearned(ch) {
    if (!isLearned(ch)) {
      state.progress.learned.push(ch);
      state.progress.stars += 1;
      saveProgress();
      confetti();
      toast('学会了 ' + ch + '，得到一颗星！');
    }
  }

  var $ = function (sel) { return document.querySelector(sel); };
  var $$ = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };

  function showView(id) {
    state.view = id;
    $$('.view').forEach(function (v) { v.classList.remove('active'); });
    $('#view-' + id).classList.add('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function updateStarCount() { $('#star-count').textContent = state.progress.stars; }
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._timer);
    el._timer = setTimeout(function () { el.classList.remove('show'); }, 2200);
  }
  function confetti() {
    var layer = $('#confetti');
    var colors = ['#ff8a3d', '#35bda8', '#8a7af0', '#ffc857', '#ff6f91'];
    for (var i = 0; i < 26; i++) {
      var bit = document.createElement('i');
      bit.className = 'confetti-bit';
      bit.style.left = (Math.random() * 100) + '%';
      bit.style.top = '-20px';
      bit.style.background = colors[i % colors.length];
      bit.style.animationDelay = (Math.random() * 0.35) + 's';
      bit.style.transform = 'rotate(' + (Math.random() * 180) + 'deg)';
      layer.appendChild(bit);
      setTimeout(function (b) { return function () { b.remove(); }; }(bit), 2200);
    }
  }

  /* ---------------- speech ---------------- */
  // Pre-generated audio is the primary path: works on every phone/tablet browser
  // with no dependency on the device Speech Synthesis API (missing in many
  // mobile in-app browsers). Falls back to the local TTS engine if a file is absent.
  var AUDIO = window.AUDIO_MANIFEST || {};
  var audioPlayer = new Audio();
  audioPlayer.preload = 'auto';

  function audioUrl(text) {
    var name = AUDIO[text];
    if (!name) return null;
    // respect the GitHub Pages sub-path when hosted in a repository
    var base = '';
    var script = document.currentScript;
    if (!script || !script.src) {
      var scripts = document.getElementsByTagName('script');
      script = scripts[scripts.length - 1];
    }
    if (script && script.src) {
      var parts = script.src.split('/');
      parts.pop();
      base = parts.join('/');
    }
    return base + '/audio/' + name;
  }

  // quiet=true means an automatic read-aloud (no user gesture). Mobile browsers
  // block autoplay, so failures here stay silent instead of showing a warning.
  function speak(text, rate, quiet) {
    if (!text) return;
    var url = audioUrl(text);
    if (url) {
      try {
        audioPlayer.pause();
        audioPlayer.src = url;
        audioPlayer.currentTime = 0;
        var p = audioPlayer.play();
        if (p && p.catch) p.catch(function () { speakLocal(text, rate, quiet); });
        return;
      } catch (e) { /* fall through to local TTS */ }
    }
    speakLocal(text, rate, quiet);
  }

  function speakLocal(text, rate, quiet) {
    if (!('speechSynthesis' in window)) {
      if (!quiet) toast('这台设备暂时不能朗读，跟着拼音读一读吧');
      return;
    }
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'zh-CN';
      u.rate = rate || 0.82;
      u.pitch = 1.1;
      var voices = window.speechSynthesis.getVoices();
      var zh = voices.filter(function (v) { return /zh|cmn/i.test(v.lang); })[0];
      if (zh) u.voice = zh;
      window.speechSynthesis.speak(u);
    } catch (e) {}
  }
  window.speechSynthesis && window.speechSynthesis.getVoices();

  // Unlock audio on the first user touch/click so later autoplay works on iOS.
  (function unlockAudio() {
    var done = false;
    function unlock() {
      if (done) return;
      done = true;
      try {
        var s = audioPlayer.cloneNode();
        s.muted = true;
        s.src = audioUrl('一') || '';
        var p = s.play();
        if (p && p.catch) p.catch(function () {});
        setTimeout(function () { s.pause(); }, 400);
      } catch (e) {}
      document.removeEventListener('touchstart', unlock);
      document.removeEventListener('click', unlock);
    }
    document.addEventListener('touchstart', unlock, { passive: true });
    document.addEventListener('click', unlock);
  })();

  /* ---------------- home ---------------- */
  function renderHome() {
    var grid = $('#lesson-grid');
    grid.innerHTML = '';
    LESSONS.forEach(function (lesson, idx) {
      var learnedCount = lesson.chars.filter(function (c) { return isLearned(c.char); }).length;
      var pct = Math.round(learnedCount / lesson.chars.length * 100);
      var card = document.createElement('button');
      card.className = 'lesson-card';
      card.innerHTML =
        '<div class="lesson-no">LEVEL ' + (idx + 1) + '</div>' +
        '<h3>' + lesson.title + '</h3>' +
        '<div class="lesson-chars">' + lesson.chars.slice(0, 6).map(function (c) { return c.char; }).join('') + '</div>' +
        (pct === 100 ? '<div class="badge-done">已通关</div>' : '') +
        '<div class="lesson-foot"><div class="lesson-bar"><i style="width:' + pct + '%"></i></div>' +
        '<span class="lesson-meta">' + learnedCount + '/' + lesson.chars.length + '</span></div>';
      card.addEventListener('click', function () { openLesson(idx, 0); });
      grid.appendChild(card);
    });

    var learned = state.progress.learned;
    $('#learned-summary').textContent = learned.length
      ? '已经认识 ' + learned.length + ' 个字啦，点一点再复习一遍'
      : '还没有学会的字，快去第一课看看吧';
    var strip = $('#learned-strip');
    strip.innerHTML = '';
    if (!learned.length) {
      strip.innerHTML = '<div class="empty-hint">每学会一个字，就会出现在这里。</div>';
    } else {
      learned.slice().reverse().forEach(function (ch) {
        var chip = document.createElement('button');
        chip.className = 'learned-chip';
        chip.textContent = ch;
        chip.addEventListener('click', function () {
          for (var i = 0; i < LESSONS.length; i++) {
            var j = LESSONS[i].chars.findIndex(function (c) { return c.char === ch; });
            if (j >= 0) { openLesson(i, j); return; }
          }
        });
        strip.appendChild(chip);
      });
    }
    updateStarCount();
  }

  function continueLesson() {
    for (var i = 0; i < LESSONS.length; i++) {
      var next = LESSONS[i].chars.findIndex(function (c) { return !isLearned(c.char); });
      if (next >= 0) { openLesson(i, next); return; }
    }
    toast('所有字都学完啦，去闯关复习一下吧');
    startQuiz(null);
  }

  /* ---------------- learn ---------------- */
  function openLesson(lessonIdx, charIdx) {
    state.lessonIdx = lessonIdx;
    state.charIdx = Math.max(0, Math.min(charIdx, LESSONS[lessonIdx].chars.length - 1));
    showView('learn');
    renderChar();
  }

  function renderPictograph(ch) {
    var imgs = $('#pictograph-img');
    var hint = $('#pictograph-hint');
    var big = $('#pictograph-bigchar');
    big.textContent = ch;
    var emoji = (window.PICTO_EMOJI || {})[ch];
    var data = (window.PICTOGRAPHS || {})[ch];
    var preferSvg = (window.PICTO_PREFER_SVG || []).indexOf(ch) >= 0;
    var hasArt = (window.PICTO_HAS_ART || []).indexOf(ch) >= 0;
    if (preferSvg && hasArt && data) {
      imgs.innerHTML = data.svg;
    } else if (emoji) {
      imgs.innerHTML = '<span class="pictograph-emoji">' + emoji + '</span>';
    } else if (data) {
      imgs.innerHTML = data.svg;
    } else {
      imgs.innerHTML = '';
    }
    hint.textContent = data ? data.hint : ('想一想 ' + ch + ' 是什么意思');
  }

  function renderChar() {
    var lesson = LESSONS[state.lessonIdx];
    var item = lesson.chars[state.charIdx];
    $('#learn-lesson-title').textContent = lesson.title;
    $('#learn-progress-title').textContent = '第 ' + (state.charIdx + 1) + ' / ' + lesson.chars.length + ' 个字';
    $('#learn-progress').style.width = ((state.charIdx + 1) / lesson.chars.length * 100) + '%';
    $('#char-pinyin').textContent = item.pinyin;
    $('#ghost-char').textContent = item.char;
    $('#char-word').textContent = item.word;
    $('#word-pinyin').textContent = item.wordPinyin;
    $('#char-sentence').textContent = item.sentence;
    renderPictograph(item.char);
    $('#btn-learned').textContent = isLearned(item.char) ? '已学会，下一个' : '我学会了';
    $('#write-tip').textContent = '点一下“笔顺演示”，看看 ' + item.char + ' 怎么写';
    $('#btn-demo').classList.remove('active');
    $('#btn-trace').classList.remove('active');
    state.traceMode = false;
    $('#writer-target').classList.remove('quiz-active');
    setupWriter(item.char);
    speak(item.char, null, true);
  }

  function setupWriter(ch) {
    var target = $('#writer-target');
    target.innerHTML = '';
    if (state.writer && state.writer.cancelQuiz) { try { state.writer.cancelQuiz(); } catch (e) {} }
    state.writer = null;
    initCanvasFallback(ch);

    if (typeof HanziWriter === 'undefined' || !STROKES[ch]) {
      $('#stroke-count').textContent = '-- 画';
      canvas.style.display = 'block';
      return;
    }
    try {
      state.writer = HanziWriter.create(target, ch, {
        width: 200, height: 200, padding: 4,
        charDataLoader: function (char) {
          return new Promise(function (resolve, reject) {
            var data = STROKES[char];
            if (data) resolve(data); else reject(new Error('no data'));
          });
        },
        showOutline: true, showCharacter: true,
        strokeAnimationSpeed: 1.1, delayBetweenStrokes: 190,
        strokeColor: '#ff8a3d', outlineColor: '#efe4d8',
        highlightColor: '#35bda8',
        renderer: 'svg'
      });
      var n = (STROKES[ch].strokes || []).length;
      $('#stroke-count').textContent = n + ' 画';
      canvas.style.display = 'none';
    } catch (e) {
      $('#stroke-count').textContent = '-- 画';
      canvas.style.display = 'block';
    }
  }

  /* canvas fallback when stroke data is unavailable */
  var canvas = $('#trace-canvas');
  var ctx = canvas.getContext('2d');
  var drawing = false;
  function initCanvasFallback(ch) {
    var wrap = $('#canvas-wrap');
    var rect = wrap.getBoundingClientRect();
    var dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, rect.width * dpr);
    canvas.height = Math.max(1, rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    ctx.strokeStyle = '#f3e8dd';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, rect.width - 2, rect.height - 2);
    ctx.beginPath();
    ctx.moveTo(rect.width / 2, 0); ctx.lineTo(rect.width / 2, rect.height);
    ctx.moveTo(0, rect.height / 2); ctx.lineTo(rect.width, rect.height / 2);
    ctx.stroke();
    ctx.fillStyle = '#f1e7dd';
    ctx.font = Math.min(rect.width, rect.height) * 0.72 + 'px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(ch, rect.width / 2, rect.height / 2);
  }
  function pos(e) {
    var r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  canvas.addEventListener('pointerdown', function (e) {
    if (!state.traceMode) return;
    drawing = true; canvas.setPointerCapture(e.pointerId);
    var p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y);
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!drawing) return;
    var p = pos(e); ctx.lineTo(p.x, p.y);
    ctx.strokeStyle = '#ff8a3d'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.stroke(); ctx.beginPath(); ctx.moveTo(p.x, p.y);
  });
  canvas.addEventListener('pointerup', function () { drawing = false; });
  canvas.addEventListener('pointercancel', function () { drawing = false; });

  function demoStroke() {
    var item = LESSONS[state.lessonIdx].chars[state.charIdx];
    $('#btn-demo').classList.add('active');
    $('#btn-trace').classList.remove('active');
    $('#writer-target').classList.remove('quiz-active');
    state.traceMode = false;
    if (state.writer) {
      $('#write-tip').textContent = '仔细看每一笔从哪里开始';
      state.writer.animateCharacter();
    } else {
      initCanvasFallback(item.char);
      $('#write-tip').textContent = '灰色字样就是 ' + item.char + '，用手指在框里描一描';
    }
  }
  function traceStroke() {
    var item = LESSONS[state.lessonIdx].chars[state.charIdx];
    $('#btn-trace').classList.add('active');
    $('#btn-demo').classList.remove('active');
    $('#writer-target').classList.add('quiz-active');
    state.traceMode = true;
    if (state.writer) {
      $('#write-tip').textContent = '沿着浅色笔画，一笔一笔写出来';
      try {
        state.writer.quiz({
          onComplete: function () { confetti(); toast('写得真好看！'); $('#write-tip').textContent = '全部写对啦，太棒了！'; },
          onMistake: function () { $('#write-tip').textContent = '这一笔再试一次，慢慢来'; }
        });
      } catch (e) { state.traceMode = false; }
    } else {
      initCanvasFallback(item.char);
      $('#write-tip').textContent = '用手指或鼠标沿着灰色字描一描';
    }
  }

  function stepChar(delta) {
    var lesson = LESSONS[state.lessonIdx];
    var next = state.charIdx + delta;
    if (next < 0) { toast('已经是第一个字啦'); return; }
    if (next >= lesson.chars.length) { toast('这一课的字都看完啦，去闯关吧'); return; }
    state.charIdx = next;
    renderChar();
  }

  /* ---------------- quiz ---------------- */
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function buildQuestions(lessonIdx) {
    var pool = lessonIdx === null
      ? LESSONS.reduce(function (acc, l) { return acc.concat(l.chars); }, [])
      : LESSONS[lessonIdx].chars;
    var picked = shuffle(pool).slice(0, 8);
    var types = ['hear', 'pinyin', 'char2py', 'word', 'sentence'];
    return picked.map(function (item, i) {
      var type = types[i % types.length];
      var distractors = shuffle(ALL_CHARS.filter(function (c) { return c !== item.char; })).slice(0, 3);
      var options, promptHtml, kicker, tip;
      if (type === 'char2py') {
        var otherPinyin = shuffle(ALL_CHARS.filter(function (c) { return c !== item.char; }))
          .slice(0, 3).map(function (ch) {
            var found = null;
            LESSONS.some(function (l) { return l.chars.some(function (c) { if (c.char === ch) { found = c.pinyin; return true; } return false; }); });
            return found || ch;
          });
        options = shuffle([item.pinyin].concat(otherPinyin));
        promptHtml = '<span class="qchar">' + item.char + '</span><span class="qpinyin">它的读音是？</span>';
        kicker = '看字 · 选拼音'; tip = '想一想这个字的声母和韵母，再选声调。';
      } else {
        options = shuffle([item.char].concat(distractors));
        if (type === 'hear') {
          promptHtml = '<span class="qpinyin">听一听，是哪个字？</span><button class="btn btn-soft" id="btn-replay">再听一次</button>';
          kicker = '听音 · 选字'; tip = '点“再听一次”可以多听几遍，跟着读一读。';
        } else if (type === 'pinyin') {
          promptHtml = '<span class="qpinyin">' + item.pinyin + '</span><span class="qpinyin">哪个字读作这个音？</span>';
          kicker = '拼音 · 选字'; tip = '先看声母，再看韵母和声调。';
        } else if (type === 'word') {
          var blanked = item.word.split(item.char).join('__');
          promptHtml = '<span class="qpinyin">选一个字，组成词语</span><div>' + blanked + '</div>';
          kicker = '组词 · 选字'; tip = '把选的字放进空格里，读一读通顺吗？';
        } else {
          var s = item.sentence.split(item.char).join('__');
          promptHtml = '<span class="qpinyin">句子里缺了一个字</span><div style="font-size:24px;line-height:1.8">' + s + '</div>';
          kicker = '句子 · 选字'; tip = '先读一读句子，再想想缺的是哪个字。';
        }
      }
      return { item: item, type: type, options: options, answer: type === 'char2py' ? item.pinyin : item.char,
               promptHtml: promptHtml, kicker: kicker, tip: tip };
    });
  }

  function startQuiz(lessonIdx) {
    state.quizLesson = lessonIdx;
    state.quizQuestions = buildQuestions(lessonIdx);
    state.quizIdx = 0;
    state.quizScore = 0;
    showView('quiz');
    renderQuestion();
  }

  function renderQuestion() {
    var q = state.quizQuestions[state.quizIdx];
    state.quizAnswered = false;
    $('#quiz-lesson-title').textContent = state.quizLesson === null ? '随机闯关 · 综合测验'
      : LESSONS[state.quizLesson].title + ' · 闯关测验';
    $('#quiz-progress-title').textContent = '第 ' + (state.quizIdx + 1) + ' / ' + state.quizQuestions.length + ' 题';
    $('#quiz-progress').style.width = (state.quizIdx / state.quizQuestions.length * 100) + '%';
    $('#quiz-tip').textContent = q.tip;
    var small = q.type === 'char2py' ? ' small' : '';
    var html = '<div class="quiz-kicker">' + q.kicker + '</div><div class="question">' + q.promptHtml + '</div>' +
      '<div class="option-grid">' + q.options.map(function (o, i) {
        return '<button class="option' + small + '" data-i="' + i + '">' + o + '</button>';
      }).join('') + '</div><div class="feedback" id="quiz-feedback"></div>' +
      '<div class="quiz-footer"><button class="btn btn-primary" id="btn-next-q" style="display:none">下一题</button></div>';
    $('#quiz-card').innerHTML = html;
    $$('#quiz-card .option').forEach(function (btn) {
      btn.addEventListener('click', function () { answer(btn); });
    });
    $('#btn-next-q').addEventListener('click', nextQuestion);
    var replay = $('#btn-replay');
    if (replay) replay.addEventListener('click', function () { speak(q.item.char); });
    if (q.type === 'hear') setTimeout(function () { speak(q.item.char, null, true); }, 300);
  }

  function answer(btn) {
    if (state.quizAnswered) return;
    var q = state.quizQuestions[state.quizIdx];
    var chosen = q.options[Number(btn.dataset.i)];
    var correct = chosen === q.answer;
    state.quizAnswered = true;
    $$('#quiz-card .option').forEach(function (b) {
      b.style.pointerEvents = 'none';
      var val = q.options[Number(b.dataset.i)];
      if (val === q.answer) b.classList.add('correct');
      else if (b === btn && !correct) b.classList.add('wrong');
    });
    var fb = $('#quiz-feedback');
    if (correct) {
      state.quizScore++;
      fb.textContent = '答对啦！' + q.item.char + '（' + q.item.pinyin + '）';
      fb.className = 'feedback good';
      confetti();
      speak(q.item.char);
    } else {
      fb.textContent = '正确答案是 ' + q.answer + '，再记住它一次吧。';
      fb.className = 'feedback retry';
    }
    $('#btn-next-q').style.display = 'inline-flex';
  }

  function nextQuestion() {
    state.quizIdx++;
    if (state.quizIdx >= state.quizQuestions.length) finishQuiz();
    else renderQuestion();
  }

  function finishQuiz() {
    var total = state.quizQuestions.length;
    var score = state.quizScore;
    var stars = score >= total * 0.9 ? 3 : score >= total * 0.65 ? 2 : 1;
    state.progress.stars += stars;
    if (state.quizLesson !== null) {
      var key = String(state.quizLesson);
      state.progress.best[key] = Math.max(state.progress.best[key] || 0, score);
    }
    saveProgress();
    var starSvg = '<svg viewBox="0 0 24 24"><path d="m12 2.6 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4 6.2 20.5l1.1-6.5L2.6 9.4l6.5-.9z"/></svg>';
    $('#result-stars').innerHTML = [0, 1, 2].map(function (i) {
      return starSvg.replace('<svg', '<svg class="' + (i < stars ? 'on' : '') + '"');
    }).join('');
    $('#result-title').textContent = stars === 3 ? '太棒啦！' : stars === 2 ? '做得不错！' : '继续加油！';
    $('#result-desc').textContent = '你答对了 ' + score + ' / ' + total + ' 题，又得到 ' + stars + ' 颗星。';
    showView('result');
    if (stars >= 2) confetti();
  }

  /* ---------------- events ---------------- */
  $('#btn-home').addEventListener('click', function () { renderHome(); showView('home'); });
  $('#btn-continue').addEventListener('click', continueLesson);
  $('#btn-quick-quiz').addEventListener('click', function () { startQuiz(null); });
  $('#btn-reset').addEventListener('click', function () {
    if (window.confirm('要清空所有学习进度和星星吗？')) {
      state.progress = { learned: [], best: {}, stars: 0 };
      saveProgress(); renderHome(); toast('进度已经清空啦');
    }
  });
  $('#btn-speak-char').addEventListener('click', function () {
    speak(LESSONS[state.lessonIdx].chars[state.charIdx].char);
  });
  $$('[data-speak]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var item = LESSONS[state.lessonIdx].chars[state.charIdx];
      speak(btn.dataset.speak === 'word' ? item.word : item.sentence);
    });
  });
  $('#btn-demo').addEventListener('click', demoStroke);
  $('#btn-trace').addEventListener('click', traceStroke);
  $('#btn-prev-char').addEventListener('click', function () { stepChar(-1); });
  $('#btn-next-char').addEventListener('click', function () { stepChar(1); });
  $('#btn-learned').addEventListener('click', function () {
    var lesson = LESSONS[state.lessonIdx];
    markLearned(lesson.chars[state.charIdx].char);
    if (state.charIdx < lesson.chars.length - 1) { state.charIdx++; renderChar(); }
    else { toast('这一课学完啦，来闯关试试！'); startQuiz(state.lessonIdx); }
  });
  $('#btn-quiz-exit').addEventListener('click', function () { renderHome(); showView('home'); });
  $('#btn-result-again').addEventListener('click', function () { startQuiz(state.quizLesson); });
  $('#btn-result-home').addEventListener('click', function () { renderHome(); showView('home'); });
  window.addEventListener('resize', function () {
    if (state.view === 'learn') setupWriter(LESSONS[state.lessonIdx].chars[state.charIdx].char);
  });

  renderHome();
  updateStarCount();
})();
