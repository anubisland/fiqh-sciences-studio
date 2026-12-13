/* ==========================================================================
   Fiqh Sciences Studio (مختبر علوم الفقه الإسلامي)
   Interactive Application Engine — Pure Vanilla JS (Zero Build, PWA-Ready)
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_KEY = 'fiqh-sciences-studio-progress-v1';
  const THEME_KEY = 'fiqh-sciences-studio-theme';

  const state = {
    data: null,
    activeView: 'overview',
    selectedPillarId: 'ibadat',
    selectedCaseId: null,
    selectedCaseOption: {}, // { [caseId]: optionIndex }
    revealedChecks: {}, // { [caseId]: Set<checkId> }
    explorerMode: 'comparisons',
    comparisonFilter: 'الكل',
    treePath: [],
    treeCurrentNode: null,
    toolsMode: 'zakah',
    checklistChecked: {}, // { [`${chkId}:${idx}`]: boolean }
    practiceMode: 'quiz',
    quizIndex: 0,
    quizAnswered: {},
    flashcardIndex: 0,
    flashcardFlipped: false,
    refSearchQuery: '',
    progress: {
      completedCases: [],
      correctQuizzes: [],
      masteredFlashcards: []
    },
    deferredInstallPrompt: null
  };

  // ---------- Helpers ----------
  const $ = (sel, ctx = document) => (ctx || document).querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from((ctx || document).querySelectorAll(sel));

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatNumber(n) {
    return Number(n || 0).toLocaleString('ar-EG', { maximumFractionDigits: 2 });
  }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        state.progress.completedCases = Array.isArray(parsed.completedCases) ? parsed.completedCases : [];
        state.progress.correctQuizzes = Array.isArray(parsed.correctQuizzes) ? parsed.correctQuizzes : [];
        state.progress.masteredFlashcards = Array.isArray(parsed.masteredFlashcards) ? parsed.masteredFlashcards : [];
      }
    } catch (_) {
      // Ignore storage errors in private mode
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
    } catch (_) {}
    updateHeaderProgress();
  }

  function updateHeaderProgress() {
    if (!state.data) return;
    const totalCases = state.data.caseSimulatorCases.length;
    const totalQuiz = state.data.quizzes.length;
    const totalFc = state.data.flashcards.length;
    const total = totalCases + totalQuiz + totalFc;
    const doneCases = state.progress.completedCases.length;
    const doneQuiz = state.progress.correctQuizzes.length;
    const doneFc = state.progress.masteredFlashcards.length;
    const done = doneCases + doneQuiz + doneFc;
    const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;

    const pctEl = $('#settingsProgressPct');
    const sumEl = $('#settingsProgressSummary');
    const barEl = $('#settingsProgressBar');
    const detEl = $('#settingsProgressDetail');
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (sumEl) sumEl.textContent = `أتممت ${done} من أصل ${total} نشاطاً تعليمياً وتدريبياً.`;
    if (barEl) barEl.style.width = `${pct}%`;
    if (detEl) {
      detEl.textContent = `محاكي المسائل: ${doneCases}/${totalCases} • الاختبارات: ${doneQuiz}/${totalQuiz} • بطاقات المراجعة: ${doneFc}/${totalFc}`;
    }
  }

  // ---------- Theme & PWA ----------
  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    const preferred = saved || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    applyTheme(preferred);

    $('#themeToggleBtn')?.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
    });
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const icon = $('#themeIcon');
    const label = $('#themeLabel');
    if (icon) icon.textContent = theme === 'dark' ? '☀️' : '🌙';
    if (label) label.textContent = theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي';
    const metaTheme = $('#metaThemeColor');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#06100d' : '#FAF8F5');
  }

  function initPWA() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }

    const installBtn = $('#installPwaBtn');
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      if (installBtn) installBtn.hidden = false;
    });

    installBtn?.addEventListener('click', async () => {
      if (!state.deferredInstallPrompt) return;
      state.deferredInstallPrompt.prompt();
      await state.deferredInstallPrompt.userChoice;
      state.deferredInstallPrompt = null;
      installBtn.hidden = true;
    });
  }

  // ---------- Navigation ----------
  function switchView(viewId) {
    state.activeView = viewId;
    $$('.nav-tab').forEach((tab) => {
      const isActive = tab.dataset.view === viewId;
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-selected', String(isActive));
    });

    $$('.view-section').forEach((sec) => {
      const isTarget = sec.id === `view-${viewId}`;
      sec.hidden = !isTarget;
      sec.classList.toggle('active', isTarget);
    });

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function switchSettingsTab(tabName) {
    $$('[data-settings-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.settingsTab === tabName);
    });
    const map = {
      guide: '#settingsPaneGuide',
      sources: '#settingsPaneSources',
      prefs: '#settingsPanePrefs'
    };
    Object.entries(map).forEach(([key, sel]) => {
      const pane = $(sel);
      if (pane) pane.hidden = key !== tabName;
    });
  }

  function syncExplorerSubtabs() {
    $$('[data-explorer-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.explorerMode === state.explorerMode);
    });
    $('#explorerComparisonsPane').hidden = state.explorerMode !== 'comparisons';
    $('#explorerTreePane').hidden = state.explorerMode !== 'tree';
  }

  function syncToolsSubtabs() {
    $$('[data-tools-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.toolsMode === state.toolsMode);
    });
    $('#toolsZakahPane').hidden = state.toolsMode !== 'zakah';
    $('#toolsMawarithPane').hidden = state.toolsMode !== 'mawarith';
    $('#toolsChecklistsPane').hidden = state.toolsMode !== 'checklists';
  }

  function syncPracticeSubtabs() {
    $$('[data-practice-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.practiceMode === state.practiceMode);
    });
    $('#practiceQuizPane').hidden = state.practiceMode !== 'quiz';
    $('#practiceFlashcardsPane').hidden = state.practiceMode !== 'flashcards';
  }

  function initNavigation() {
    $$('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    $$('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        switchView(btn.dataset.jump);
      });
    });

    const modal = $('#settingsModal');
    const openSettings = (tabName = 'guide') => {
      if (!modal) return;
      modal.hidden = false;
      document.body.style.overflow = 'hidden';
      switchSettingsTab(tabName);
      updateHeaderProgress();
    };
    const closeSettings = () => {
      if (!modal) return;
      modal.hidden = true;
      document.body.style.overflow = '';
    };

    $('#openSettingsBtn')?.addEventListener('click', () => openSettings('guide'));
    $('#openGuideQuickBtn')?.addEventListener('click', () => openSettings('guide'));
    $('#closeSettingsBtn')?.addEventListener('click', closeSettings);
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) closeSettings();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal && !modal.hidden) closeSettings();
    });

    $$('[data-settings-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchSettingsTab(btn.dataset.settingsTab));
    });

    const scrollToPillars = () => {
      switchView('overview');
      setTimeout(() => {
        $('#pillarsSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    };
    $('#startLearningPathBtn')?.addEventListener('click', scrollToPillars);
    $('#stepCardPillars')?.addEventListener('click', scrollToPillars);

    $('#resetAllProgressBtn')?.addEventListener('click', () => {
      if (!window.confirm('هل تريد مسح جميع سجلات التقدم المحفوظة محلياً والبدء من جديد؟')) return;
      state.progress = { completedCases: [], correctQuizzes: [], masteredFlashcards: [] };
      state.revealedChecks = {};
      state.selectedCaseOption = {};
      state.quizAnswered = {};
      saveProgress();
      renderCaseLab();
      renderPractice();
    });

    $$('[data-explorer-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.explorerMode = btn.dataset.explorerMode;
        syncExplorerSubtabs();
      });
    });

    $$('[data-tools-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.toolsMode = btn.dataset.toolsMode;
        syncToolsSubtabs();
      });
    });

    $$('[data-practice-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.practiceMode = btn.dataset.practiceMode;
        syncPracticeSubtabs();
      });
    });
  }

  // ---------- VIEW 1: Overview & Methodological Foundation ----------
  const PILLAR_EMOJI = {
    mosque: '🕌',
    coins: '💰',
    family: '🏡',
    gavel: '⚖️'
  };

  function renderOverview() {
    const d = state.data;
    const totalLessons = d.pillars.reduce((acc, p) => acc + p.lessons.length, 0);

    $('#heroStats').innerHTML = `
      <div class="stat-tile"><strong>${d.pillars.length}</strong><span>أركان فقهية</span></div>
      <div class="stat-tile"><strong>${totalLessons}</strong><span>دروس مؤصّلة</span></div>
      <div class="stat-tile"><strong>${d.caseSimulatorCases.length}</strong><span>مسائل تطبيقية</span></div>
      <div class="stat-tile"><strong>${d.references.length}</strong><span>مراجع معتمدة</span></div>
    `;

    const tintClasses = ['tint-emerald', 'tint-gold', 'tint-plum', 'tint-sky'];
    $('#pillarsGrid').innerHTML = d.pillars
      .map((p, idx) => {
        const active = p.id === state.selectedPillarId ? 'active' : '';
        return `
          <button type="button" class="pillar-card ${tintClasses[idx % tintClasses.length]} ${active}" data-pillar-id="${p.id}">
            <div class="pillar-top">
              <span class="pillar-icon">${PILLAR_EMOJI[p.icon] || '📖'}</span>
              <span class="pillar-count">${p.lessons.length} دروس</span>
            </div>
            <h4>${escapeHtml(p.title)}</h4>
            <p>${escapeHtml(p.summary)}</p>
          </button>
        `;
      })
      .join('');

    $$('.pillar-card').forEach((card) => {
      card.addEventListener('click', () => {
        state.selectedPillarId = card.dataset.pillarId;
        renderOverview();
      });
    });

    const selected = d.pillars.find((p) => p.id === state.selectedPillarId) || d.pillars[0];
    stopAllLessonAudio();
    $('#pillarDetailPanel').innerHTML = `
      <div class="pillar-detail-head">
        <div>
          <span class="badge-soft">${escapeHtml(selected.shortTitle)} 🎧</span>
          <h3>${escapeHtml(selected.title)}</h3>
          <p>${escapeHtml(selected.summary)}</p>
        </div>
      </div>
      <div class="lessons-stack">
        ${selected.lessons
          .map(
            (lesson, i) => `
          <article class="lesson-card">
            <div class="lesson-head">
              <span class="lesson-num">الدرس ${i + 1}</span>
              <h4>${escapeHtml(lesson.title)}</h4>
            </div>
            <div class="lesson-audio-player" data-audio-src="./audio/${escapeHtml(lesson.id)}.mp3" aria-label="مشغل الصوت للدرس">
              <div class="audio-player-head">
                <span class="audio-player-title">🎧 استمع للدرس (بصوت شاكر)</span>
                <button type="button" class="audio-speed-btn" title="سرعة القراءة">1x</button>
              </div>
              <div class="audio-controls-row">
                <button type="button" class="audio-play-btn">▶ تشغيل</button>
                <button type="button" class="audio-skip-btn" data-skip="-10" title="رجوع 10 ثوانٍ">↺ 10ث</button>
                <button type="button" class="audio-skip-btn" data-skip="10" title="تقديم 10 ثوانٍ">10ث ↻</button>
                <div class="audio-progress-wrap">
                  <input type="range" class="audio-seek" min="0" max="100" value="0" step="0.1" aria-label="تقدم الصوت" />
                  <span class="audio-time">00:00 / 00:00</span>
                </div>
              </div>
            </div>
            <p class="lesson-summary">${escapeHtml(lesson.summary)}</p>
            <ul class="lesson-points">
              ${lesson.keyPoints.map((pt) => `<li>${escapeHtml(pt)}</li>`).join('')}
            </ul>
            ${
              lesson.evidence
                ? `<div class="lesson-evidence"><strong>الدليل الشرعي:</strong> ${escapeHtml(lesson.evidence)}</div>`
                : ''
            }
            ${
              lesson.verbatimQuote
                ? `<blockquote class="verbatim-quote">
                    <span class="vq-badge">نص حرفي موثق من الشاملة</span>
                    <p>«${escapeHtml(lesson.verbatimQuote)}»</p>
                  </blockquote>`
                : ''
            }
            <div class="citation-tag">
              📚 المرجع: ${escapeHtml(lesson.citation)}
              ${
                lesson.shamelaUrl
                  ? ` — <a href="${escapeHtml(lesson.shamelaUrl)}" target="_blank" rel="noopener noreferrer" class="shamela-link">فتح الصفحة في الشاملة ↗</a>`
                  : ''
              }
            </div>
          </article>
        `
          )
          .join('')}
      </div>
    `;

    bindLessonAudioPlayers($('#pillarDetailPanel'));
    renderMethodologicalFoundation();
  }

  // ---------- Inline Lesson Audio Players ----------
  const AUDIO_RATES = [1, 1.15, 1.3, 0.85];
  let activeAudioInstance = null;
  let activeAudioResetBtn = null;

  function formatAudioTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function stopAllLessonAudio() {
    if (activeAudioInstance) {
      activeAudioInstance.pause();
      activeAudioInstance = null;
    }
    if (activeAudioResetBtn) {
      activeAudioResetBtn.textContent = '▶ تشغيل';
      activeAudioResetBtn = null;
    }
  }

  function bindLessonAudioPlayers(root) {
    if (!root) return;
    $$('.lesson-audio-player', root).forEach((box) => {
      const src = box.dataset.audioSrc;
      const playBtn = $('.audio-play-btn', box);
      const speedBtn = $('.audio-speed-btn', box);
      const seek = $('.audio-seek', box);
      const timeEl = $('.audio-time', box);
      let rateIdx = 0;
      let audio = null;

      const ensureAudio = () => {
        if (audio) return audio;
        audio = new Audio(src);
        audio.preload = 'metadata';
        audio.playbackRate = AUDIO_RATES[rateIdx];
        const sync = () => {
          const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
          const cur = audio.currentTime || 0;
          timeEl.textContent = `${formatAudioTime(cur)} / ${formatAudioTime(dur)}`;
          if (dur > 0) seek.value = String((cur / dur) * 100);
        };
        audio.addEventListener('loadedmetadata', sync);
        audio.addEventListener('timeupdate', sync);
        audio.addEventListener('ended', () => {
          playBtn.textContent = '▶ تشغيل';
          if (activeAudioInstance === audio) {
            activeAudioInstance = null;
            activeAudioResetBtn = null;
          }
        });
        audio.addEventListener('error', () => {
          playBtn.textContent = '⚠ غير متاح';
        });
        return audio;
      };

      playBtn.addEventListener('click', async () => {
        const a = ensureAudio();
        if (a.paused) {
          if (activeAudioInstance && activeAudioInstance !== a) {
            stopAllLessonAudio();
          }
          activeAudioInstance = a;
          activeAudioResetBtn = playBtn;
          try {
            await a.play();
            if (activeAudioInstance === a) {
              playBtn.textContent = '⏸ إيقاف مؤقت';
            } else {
              a.pause();
            }
          } catch (_) {
            if (activeAudioInstance === a) {
              activeAudioInstance = null;
              activeAudioResetBtn = null;
            }
          }
        } else {
          a.pause();
          playBtn.textContent = '▶ تشغيل';
          if (activeAudioInstance === a) {
            activeAudioInstance = null;
            activeAudioResetBtn = null;
          }
        }
      });

      $$('.audio-skip-btn', box).forEach((btn) => {
        btn.addEventListener('click', () => {
          const a = ensureAudio();
          const delta = Number(btn.dataset.skip) || 0;
          const dur = Number.isFinite(a.duration) ? a.duration : 0;
          a.currentTime = Math.max(0, Math.min(dur || 9999, (a.currentTime || 0) + delta));
        });
      });

      speedBtn.addEventListener('click', () => {
        rateIdx = (rateIdx + 1) % AUDIO_RATES.length;
        speedBtn.textContent = `${AUDIO_RATES[rateIdx]}x`;
        if (audio) audio.playbackRate = AUDIO_RATES[rateIdx];
      });

      seek.addEventListener('input', () => {
        const a = ensureAudio();
        const dur = Number.isFinite(a.duration) ? a.duration : 0;
        if (dur > 0) a.currentTime = (Number(seek.value) / 100) * dur;
      });
    });
  }

  function renderMethodologicalFoundation() {
    const mf = state.data.methodologicalFoundation;
    const container = $('#methodologicalFoundationContainer');
    if (!container || !mf) return;

    container.innerHTML = `
      <div class="method-grid">
        <div class="method-card tint-emerald">
          <h4>١. التمييز المنهجي بين «الفقه العملي» و«أصول الفقه»</h4>
          <table class="usul-table">
            <thead>
              <tr>
                <th>وجه المقارنة</th>
                <th>الفقه العملي (علوم الفقه)</th>
                <th>أصول الفقه</th>
              </tr>
            </thead>
            <tbody>
              ${mf.fiqhVsUsul
                .map(
                  (row) => `
                <tr>
                  <td><strong>${escapeHtml(row.aspect)}</strong></td>
                  <td>${escapeHtml(row.fiqh)}</td>
                  <td>${escapeHtml(row.usul)}</td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>

        <div class="method-card">
          <h4>٢. الأحكام التكليفية الخمسة</h4>
          <div class="rulings-grid">
            ${mf.taklifiRulings
              .map(
                (r) => `
              <div class="ruling-chip-card tone-${escapeHtml(r.tone)}">
                <strong>${escapeHtml(r.name)}</strong>
                <p>${escapeHtml(r.definition)}</p>
                <div class="ruling-ex">مثال: ${escapeHtml(r.example)}</div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="method-card">
          <h4>٣. الأحكام الوضعية (الصحة والبطلان والشرط والسبب والمانع)</h4>
          <div class="wadi-grid">
            ${mf.wadiRulings
              .map((w, wIdx) => {
                const wTones = ['tone-emerald', 'tone-danger', 'tone-sky'];
                return `
              <div class="ruling-chip-card ${wTones[wIdx % wTones.length]}">
                <strong>${escapeHtml(w.name)}</strong>
                <p>${escapeHtml(w.summary)}</p>
              </div>
            `;
              })
              .join('')}
          </div>
        </div>
      </div>
    `;
  }

  // ---------- VIEW 2: Interactive Case & Ruling Simulator ----------
  function renderCaseLab() {
    const cases = state.data.caseSimulatorCases;
    if (!state.selectedCaseId && cases.length) {
      state.selectedCaseId = cases[0].id;
    }

    $('#labCaseSelector').innerHTML = cases
      .map((c, idx) => {
        const isActive = c.id === state.selectedCaseId;
        const isDone = state.progress.completedCases.includes(c.id);
        return `
          <button type="button" class="case-pill ${isActive ? 'active' : ''} ${isDone ? 'done' : ''}" data-case-id="${c.id}">
            <span class="case-num">${isDone ? '✓' : idx + 1}</span>
            <span class="case-meta">
              <strong>${escapeHtml(c.title)}</strong>
              <small>${escapeHtml(c.branch)} • ${escapeHtml(c.difficulty)}</small>
            </span>
          </button>
        `;
      })
      .join('');

    $$('.case-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedCaseId = btn.dataset.caseId;
        renderCaseLab();
      });
    });

    const activeCase = cases.find((c) => c.id === state.selectedCaseId) || cases[0];
    if (!state.revealedChecks[activeCase.id]) {
      state.revealedChecks[activeCase.id] = new Set();
    }
    const revealed = state.revealedChecks[activeCase.id];
    const allRevealed = activeCase.checks.every((chk) => revealed.has(chk.id));
    const chosenOption = state.selectedCaseOption[activeCase.id];
    const hasChosen = typeof chosenOption === 'number';

    const verdictClass =
      activeCase.verdictType === 'valid'
        ? 'verdict-sahih'
        : activeCase.verdictType === 'conditional'
        ? 'verdict-hasan'
        : 'verdict-daif';

    $('#labWorkspace').innerHTML = `
      <div class="lab-card">
        <div class="lab-case-header">
          <div>
            <span class="badge-soft">${escapeHtml(activeCase.branch)} • ${escapeHtml(activeCase.difficulty)}</span>
            <h4>${escapeHtml(activeCase.title)}</h4>
          </div>
          <div class="lab-actions-inline">
            <button type="button" class="btn btn-teal btn-sm" id="revealAllChecksBtn">⚡ كشف جميع الضوابط والحكم</button>
            <button type="button" class="btn btn-outline btn-sm" id="resetCaseChecksBtn">🔄 إعادة الفحص</button>
          </div>
        </div>

        <div class="case-scenario-box">
          <p class="scenario-text">${escapeHtml(activeCase.scenario)}</p>
          <p class="scenario-question">❓ ${escapeHtml(activeCase.question)}</p>
        </div>

        <div class="checks-panel" style="margin-bottom: 1.25rem;">
          <div class="checks-head">
            <h5>الخطوة ١: اختر الحكم الفقهي المتوقع</h5>
            <span class="checks-counter">${hasChosen ? (chosenOption === activeCase.correctOptionIndex ? '✓ اختيار صحيح' : 'راجع الضوابط أدناه') : 'لم تختر بعد'}</span>
          </div>
          <div class="sim-options-list">
            ${activeCase.rulingOptions
              .map((opt, idx) => {
                let cls = '';
                if (hasChosen) {
                  if (idx === activeCase.correctOptionIndex) cls = 'selected-correct';
                  else if (idx === chosenOption) cls = 'selected-wrong';
                }
                return `
                  <button type="button" class="sim-option-btn ${cls}" data-sim-opt="${idx}">
                    ${idx + 1}. ${escapeHtml(opt)}
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>

        <div class="checks-panel">
          <div class="checks-head">
            <h5>الخطوة ٢: افحص الشروط والضوابط الفقهية (${revealed.size} / ${activeCase.checks.length})</h5>
            <span class="checks-counter">اضغط على كل ضابط لفحصه</span>
          </div>
          <div class="checks-grid">
            ${activeCase.checks
              .map((chk) => {
                const isRev = revealed.has(chk.id);
                const statusBadge =
                  chk.status === 'pass'
                    ? '<span class="status-tag pass">✓ متحقق</span>'
                    : '<span class="status-tag fail">✕ مختل / مانع</span>';
                return `
                  <div class="check-card ${isRev ? `revealed ${chk.status}` : ''}">
                    <div class="check-card-top">
                      <strong>${escapeHtml(chk.label)}</strong>
                      ${
                        isRev
                          ? statusBadge
                          : `<button type="button" class="btn btn-outline btn-xs" data-reveal-check="${chk.id}">افحص الضابط</button>`
                      }
                    </div>
                    ${
                      isRev
                        ? `<p class="check-detail">${escapeHtml(chk.detail)}</p>`
                        : `<p class="check-placeholder">اضغط «افحص الضابط» لمعرفة أثر هذا الشرط في المسألة.</p>`
                    }
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>

        ${
          allRevealed
            ? `
          <div class="verdict-box ${verdictClass}">
            <div class="verdict-badge">${escapeHtml(activeCase.verdictBadge)}</div>
            <h5>الحكم المعلل: ${escapeHtml(activeCase.verdictTitle)}</h5>
            <p>${escapeHtml(activeCase.verdictExplanation)}</p>
            <div class="lesson-evidence" style="margin-top:0.75rem;">
              <strong>📖 الدليل الشرعي:</strong> ${escapeHtml(activeCase.evidence)}
            </div>
            <p style="margin-top:0.75rem;"><strong>💡 التوجيه والقاعدة الفقهية:</strong> ${escapeHtml(activeCase.juristicReasoning)}</p>
            <div class="citation-tag">📚 المصادر: ${escapeHtml(activeCase.references)}</div>
          </div>
        `
            : `
          <div class="verdict-locked">
            🔒 افحص جميع الضوابط أعلاه (أو اضغط «كشف جميع الضوابط والحكم») لعرض الحكم الشرعي المعلل والأدلة والمراجع.
          </div>
        `
        }
      </div>
    `;

    $$('[data-sim-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedCaseOption[activeCase.id] = Number(btn.dataset.simOpt);
        renderCaseLab();
      });
    });

    $$('[data-reveal-check]').forEach((btn) => {
      btn.addEventListener('click', () => {
        revealed.add(btn.dataset.revealCheck);
        if (activeCase.checks.every((c) => revealed.has(c.id))) {
          markCaseCompleted(activeCase.id);
        }
        renderCaseLab();
      });
    });

    $('#revealAllChecksBtn')?.addEventListener('click', () => {
      activeCase.checks.forEach((c) => revealed.add(c.id));
      markCaseCompleted(activeCase.id);
      renderCaseLab();
    });

    $('#resetCaseChecksBtn')?.addEventListener('click', () => {
      state.revealedChecks[activeCase.id] = new Set();
      delete state.selectedCaseOption[activeCase.id];
      renderCaseLab();
    });
  }

  function markCaseCompleted(caseId) {
    if (!state.progress.completedCases.includes(caseId)) {
      state.progress.completedCases.push(caseId);
      saveProgress();
    }
  }

  // ---------- VIEW 3: Evidence & Juristic Difference Explorer + Decision Tree ----------
  function renderExplorer() {
    const items = state.data.disputeComparisons;
    const categories = ['الكل', ...new Set(items.map((c) => c.category))];

    $('#comparisonFilters').innerHTML = categories
      .map(
        (cat) => `
      <button type="button" class="filter-chip ${cat === state.comparisonFilter ? 'active' : ''}" data-comp-filter="${escapeHtml(cat)}">
        ${escapeHtml(cat)}
      </button>
    `
      )
      .join('');

    $$('[data-comp-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.comparisonFilter = btn.dataset.compFilter;
        renderExplorer();
      });
    });

    const filtered =
      state.comparisonFilter === 'الكل'
        ? items
        : items.filter((c) => c.category === state.comparisonFilter);

    $('#comparisonsList').innerHTML = filtered
      .map(
        (c) => `
      <article class="comparison-card">
        <div class="comparison-head">
          <span class="badge-soft">${escapeHtml(c.category)}</span>
          <h4>${escapeHtml(c.title)}</h4>
        </div>

        <div class="dispute-meta-grid">
          <div class="dispute-pill agreed">
            <strong>🤝 موطن الاتفاق</strong>
            ${escapeHtml(c.agreedPoint)}
          </div>
          <div class="dispute-pill disputed">
            <strong>⚖️ موطن الخلاف</strong>
            ${escapeHtml(c.disputedPoint)}
          </div>
          <div class="dispute-pill reason">
            <strong>🔎 سبب الخلاف الفقهي</strong>
            ${escapeHtml(c.reasonForDispute)}
          </div>
        </div>

        <div class="comparison-columns">
          <div class="comp-side">
            <div class="comp-side-head">
              <h5>${escapeHtml(c.left.title)}</h5>
              <span class="side-tag">${escapeHtml(c.left.tag)}</span>
            </div>
            <ul>${c.left.points.map((pt) => `<li>${escapeHtml(pt)}</li>`).join('')}</ul>
          </div>
          <div class="comp-side">
            <div class="comp-side-head">
              <h5>${escapeHtml(c.right.title)}</h5>
              <span class="side-tag">${escapeHtml(c.right.tag)}</span>
            </div>
            <ul>${c.right.points.map((pt) => `<li>${escapeHtml(pt)}</li>`).join('')}</ul>
          </div>
        </div>

        <div class="comparison-footer">
          <p><strong>💡 الخلاصة والتوجيه المنهجي:</strong> ${escapeHtml(c.synthesis)}</p>
          <div class="citation-tag">📚 المرجع: ${escapeHtml(c.reference)}</div>
        </div>
      </article>
    `
      )
      .join('');

    renderDecisionTree();
  }

  function renderDecisionTree() {
    const tree = state.data.decisionTree;
    if (!state.treeCurrentNode) {
      state.treeCurrentNode = tree.startNode;
    }
    const node = tree.nodes[state.treeCurrentNode];
    const container = $('#decisionTreeContainer');

    const breadcrumbHtml = state.treePath.length
      ? `
      <div class="tree-breadcrumbs">
        ${state.treePath
          .map(
            (step, idx) =>
              `<span class="crumb">س${idx + 1}: <strong>${escapeHtml(step.answerLabel)}</strong></span>`
          )
          .join('<span class="crumb-sep">←</span>')}
      </div>
    `
      : '';

    if (node.type === 'question') {
      container.innerHTML = `
        <div class="tree-header">
          <span class="badge-soft">شجرة التكييف الفقهي التفاعلية</span>
          ${state.treePath.length ? '<button type="button" class="btn btn-outline btn-sm" id="treeRestartBtn">🔄 البدء من جديد</button>' : ''}
        </div>
        ${breadcrumbHtml}
        <div class="tree-question-box">
          <h4>${escapeHtml(node.text)}</h4>
          <p class="tree-hint">💡 ${escapeHtml(node.hint)}</p>
          <div class="tree-actions">
            <button type="button" class="btn btn-teal" id="treeYesBtn">✓ ${escapeHtml(node.yesLabel)}</button>
            <button type="button" class="btn btn-outline" id="treeNoBtn">✕ ${escapeHtml(node.noLabel)}</button>
          </div>
        </div>
      `;

      $('#treeYesBtn')?.addEventListener('click', () => {
        state.treePath.push({ nodeId: state.treeCurrentNode, answerLabel: node.yesLabel });
        state.treeCurrentNode = node.yesNext;
        renderDecisionTree();
      });
      $('#treeNoBtn')?.addEventListener('click', () => {
        state.treePath.push({ nodeId: state.treeCurrentNode, answerLabel: node.noLabel });
        state.treeCurrentNode = node.noNext;
        renderDecisionTree();
      });
    } else {
      const verdictClass =
        node.verdictType === 'valid'
          ? 'verdict-sahih'
          : node.verdictType === 'conditional'
          ? 'verdict-hasan'
          : 'verdict-daif';

      container.innerHTML = `
        <div class="tree-header">
          <span class="badge-soft">نتيجة التكييف الفقهي</span>
          <button type="button" class="btn btn-teal btn-sm" id="treeRestartBtn">🔄 تصنيف مسألة جديدة</button>
        </div>
        ${breadcrumbHtml}
        <div class="verdict-box ${verdictClass}">
          <h4>${escapeHtml(node.title)}</h4>
          <p>${escapeHtml(node.summary)}</p>
          <div class="citation-tag">📚 ${escapeHtml(node.citation)}</div>
        </div>
      `;
    }

    $('#treeRestartBtn')?.addEventListener('click', () => {
      state.treePath = [];
      state.treeCurrentNode = tree.startNode;
      renderDecisionTree();
    });
  }

  // ---------- VIEW 4: Guided Educational Calculators & Checklists ----------
  function renderTools() {
    renderZakahCalculator();
    renderMawarithHelper();
    renderChecklists();
  }

  function renderZakahCalculator() {
    const pane = $('#toolsZakahPane');
    if (!pane) return;

    pane.innerHTML = `
      <div class="tool-card">
        <h4>🪙 حاسبة الزكاة الإرشادية (النقود والذهب وعروض التجارة)</h4>
        <p class="tool-sub">أدخل القيم التقديرية لأموالك التي حال عليها الحول الهجري، مع تعديل سعر غرام الذهب عيار 24 بعملتك المحلية لحساب النصاب (85 غراماً).</p>

        <div class="calc-grid">
          <div class="calc-field">
            <label for="zakahGoldPrice">سعر غرام الذهب عيار 24 (بعملتك)</label>
            <input type="number" id="zakahGoldPrice" class="calc-input" value="300" min="1" step="1" />
          </div>
          <div class="calc-field">
            <label for="zakahCash">النقود والمدخرات البنكية</label>
            <input type="number" id="zakahCash" class="calc-input" value="35000" min="0" step="100" />
          </div>
          <div class="calc-field">
            <label for="zakahGoldGrams">الذهب المدّخر (بالغرام عيار 24)</label>
            <input type="number" id="zakahGoldGrams" class="calc-input" value="0" min="0" step="1" />
          </div>
          <div class="calc-field">
            <label for="zakahTrade">قيمة عروض التجارة (البضائع الجاهزة للبيع)</label>
            <input type="number" id="zakahTrade" class="calc-input" value="0" min="0" step="100" />
          </div>
          <div class="calc-field">
            <label for="zakahDebts">الديون الحالّة عليك (تُخصم عند الجمهور)</label>
            <input type="number" id="zakahDebts" class="calc-input" value="0" min="0" step="100" />
          </div>
        </div>

        <div id="zakahResultContainer"></div>
      </div>
    `;

    const computeZakah = () => {
      const goldPrice = Math.max(1, Number($('#zakahGoldPrice')?.value || 300));
      const cash = Math.max(0, Number($('#zakahCash')?.value || 0));
      const goldGrams = Math.max(0, Number($('#zakahGoldGrams')?.value || 0));
      const trade = Math.max(0, Number($('#zakahTrade')?.value || 0));
      const debts = Math.max(0, Number($('#zakahDebts')?.value || 0));

      const nisab = 85 * goldPrice;
      const totalAssets = cash + goldGrams * goldPrice + trade;
      const netWealth = Math.max(0, totalAssets - debts);
      const reached = netWealth >= nisab;
      const zakahDue = reached ? netWealth * 0.025 : 0;

      $('#zakahResultContainer').innerHTML = `
        <div class="calc-result-box ${reached ? '' : 'below-nisab'}">
          <p class="calc-result-headline">
            ${
              reached
                ? `✓ بلغ المال النصاب الشرعي — الزكاة الواجبة (2.5%): ${formatNumber(zakahDue)}`
                : `ℹ️ صافي المال (${formatNumber(netWealth)}) أقل من النصاب (${formatNumber(nisab)}) — لا تجب الزكاة`
            }
          </p>
          <p style="margin:0; font-size:0.88rem;">
            ${
              reached
                ? 'بشرط تحقق الملك التام ومضيّ حول هجري كامل (سنة قمرية) على بلوغ النصاب، وتُصرف في أحد المصارف الثمانية الواردة في سورة التوبة.'
                : 'لا تجب الزكاة في المال إلا إذا بلغ نصاباً (ما يعادل 85 غراماً من الذهب الخالص) وحال عليه الحول الهجري.'
            }
          </p>
          <div class="calc-breakdown">
            <div class="calc-stat"><span>قيمة النصاب (85 غرام ذهب)</span><strong>${formatNumber(nisab)}</strong></div>
            <div class="calc-stat"><span>إجمالي الأصول الزكوية</span><strong>${formatNumber(totalAssets)}</strong></div>
            <div class="calc-stat"><span>الوعاء الزكوي (بعد الديون)</span><strong>${formatNumber(netWealth)}</strong></div>
            <div class="calc-stat"><span>مقدار الزكاة (ربع العشر)</span><strong>${formatNumber(zakahDue)}</strong></div>
          </div>
        </div>
      `;
    };

    ['#zakahGoldPrice', '#zakahCash', '#zakahGoldGrams', '#zakahTrade', '#zakahDebts'].forEach((sel) => {
      $(sel)?.addEventListener('input', computeZakah);
    });
    computeZakah();
  }

  function renderMawarithHelper() {
    const pane = $('#toolsMawarithPane');
    if (!pane) return;

    pane.innerHTML = `
      <div class="tool-card">
        <h4>📜 مرشد الفرائض والمواريث التعليمي (الورثة الأصول والفروع والزوجان)</h4>
        <p class="tool-sub">نموذج تعليمي يوضح أنصبة أصحاب الفروض والعصبات المباشرين (الزوج/الزوجة، الأب، الأم، الأبناء، البنات) وفق آيات المواريث في سورة النساء، بعد سداد التجهيز والديون والوصية الشرعية.</p>

        <div class="calc-grid">
          <div class="calc-field">
            <label for="mawEstate">صافي التركة القابلة للتوزيع</label>
            <input type="number" id="mawEstate" class="calc-input" value="120000" min="0" step="1000" />
          </div>
          <div class="calc-field">
            <label for="mawSpouse">الزوج أو الزوجة</label>
            <select id="mawSpouse" class="calc-select">
              <option value="none">لا يوجد</option>
              <option value="wife" selected>زوجة (أو زوجات يشتركن)</option>
              <option value="husband">زوج</option>
            </select>
          </div>
          <div class="calc-field">
            <label for="mawFather">الأب</label>
            <select id="mawFather" class="calc-select">
              <option value="no" selected>غير موجود</option>
              <option value="yes">موجود</option>
            </select>
          </div>
          <div class="calc-field">
            <label for="mawMother">الأم</label>
            <select id="mawMother" class="calc-select">
              <option value="yes" selected>موجودة</option>
              <option value="no">غير موجودة</option>
            </select>
          </div>
          <div class="calc-field">
            <label for="mawSons">عدد الأبناء الذكور</label>
            <input type="number" id="mawSons" class="calc-input" value="1" min="0" max="20" />
          </div>
          <div class="calc-field">
            <label for="mawDaughters">عدد البنات الإناث</label>
            <input type="number" id="mawDaughters" class="calc-input" value="2" min="0" max="20" />
          </div>
        </div>

        <div id="mawarithResultContainer"></div>
      </div>
    `;

    const computeMawarith = () => {
      const estate = Math.max(0, Number($('#mawEstate')?.value || 0));
      const spouse = $('#mawSpouse')?.value || 'none';
      const hasFather = $('#mawFather')?.value === 'yes';
      const hasMother = $('#mawMother')?.value === 'yes';
      const sons = Math.max(0, Math.floor(Number($('#mawSons')?.value || 0)));
      const daughters = Math.max(0, Math.floor(Number($('#mawDaughters')?.value || 0)));

      const hasChildren = sons > 0 || daughters > 0;
      const shares = [];

      // 1. Spouse Fard
      if (spouse === 'husband') {
        const frac = hasChildren ? 1 / 4 : 1 / 2;
        shares.push({
          name: 'الزوج',
          fraction: frac,
          label: hasChildren ? 'الربع (1/4)' : 'النصف (1/2)',
          rule: hasChildren ? 'وجود الفرع الوارث (النساء: 12)' : 'عدم وجود الفرع الوارث (النساء: 12)',
          isSpouse: true
        });
      } else if (spouse === 'wife') {
        const frac = hasChildren ? 1 / 8 : 1 / 4;
        shares.push({
          name: 'الزوجة',
          fraction: frac,
          label: hasChildren ? 'الثمن (1/8)' : 'الربع (1/4)',
          rule: hasChildren ? 'وجود الفرع الوارث (النساء: 12)' : 'عدم وجود الفرع الوارث (النساء: 12)',
          isSpouse: true
        });
      }

      // 2. Mother Fard
      if (hasMother) {
        const frac = hasChildren ? 1 / 6 : 1 / 3;
        shares.push({
          name: 'الأم',
          fraction: frac,
          label: hasChildren ? 'السدس (1/6)' : 'الثلث (1/3)',
          rule: hasChildren
            ? 'السدس لوجود الفرع الوارث (النساء: 11)'
            : 'الثلث لعدم وجود فرع وارث ولا جمع من الإخوة (النساء: 11)'
        });
      }

      // 3. Father Fard (1/6 if children exist; may also take residual if only daughters)
      let fatherEntry = null;
      if (hasFather && hasChildren) {
        fatherEntry = {
          name: 'الأب',
          fraction: 1 / 6,
          label: 'السدس (1/6)',
          rule: 'السدس فرضاً لوجود الفرع الوارث (النساء: 11)'
        };
        shares.push(fatherEntry);
      }

      // 4. Daughters Fard (only if no sons)
      if (sons === 0 && daughters > 0) {
        const frac = daughters === 1 ? 1 / 2 : 2 / 3;
        shares.push({
          name: daughters === 1 ? 'البنت الواحدة' : `البنات (${daughters})`,
          fraction: frac,
          label: daughters === 1 ? 'النصف (1/2)' : 'الثلثان (2/3)',
          rule:
            daughters === 1
              ? 'النصف لانفرادها وعدم وجود معصب (النساء: 11)'
              : 'الثلثان لتعددهن وعدم وجود معصب (النساء: 11)'
        });
      }

      // Calculate sum of fixed Fard shares so far
      const fardSum = shares.reduce((acc, s) => acc + s.fraction, 0);
      let residual = Math.max(0, 1 - fardSum);
      let specialNote = '';

      // 5. Ta'sib (Residual)
      if (sons > 0 && residual > 0) {
        const totalParts = sons * 2 + daughters;
        const sonShare = (residual * (sons * 2)) / totalParts;
        const daughterShare = (residual * daughters) / totalParts;

        shares.push({
          name: sons === 1 ? 'الابن' : `الأبناء (${sons})`,
          fraction: sonShare,
          label: 'تعصيباً (للذكر مثل حظ الأنثيين)',
          rule: 'العصبة بالنفس — يأخذون الباقي بعد أصحاب الفروض (النساء: 11)'
        });

        if (daughters > 0) {
          shares.push({
            name: daughters === 1 ? 'البنت (مع أخيها)' : `البنات (${daughters}) مع إخوتهن`,
            fraction: daughterShare,
            label: 'تعصيباً بالغير (للذكر مثل حظ الأنثيين)',
            rule: 'عصبة بالغير مع الأبناء الذكور (النساء: 11)'
          });
        }
        residual = 0;
      } else if (hasFather && residual > 0) {
        if (fatherEntry) {
          fatherEntry.fraction += residual;
          fatherEntry.label = 'السدس فرضاً + الباقي تعصيباً';
          fatherEntry.rule = 'يأخذ السدس فرضاً وما بقي بعد الفروض تعصيباً لعدم وجود ابن ذكر';
        } else {
          shares.push({
            name: 'الأب',
            fraction: residual,
            label: 'الباقي تعصيباً',
            rule: 'أولى رجل ذكر عند عدم وجود الفرع الوارث'
          });
        }
        residual = 0;
      }

      // Check Awl (total > 1)
      const totalAssigned = shares.reduce((acc, s) => acc + s.fraction, 0);
      if (totalAssigned > 1.0001) {
        specialNote = '⚖️ تنبيه فقهي (مسألة عَول): زادت سهام أصحاب الفروض عن أصل المسألة فدخلها العَول، فينقص نصيب كل وارث بنسبة عادلة وفق مذهب جمهور الصحابة والفقهاء.';
        shares.forEach((s) => {
          s.fraction = s.fraction / totalAssigned;
        });
      } else if (residual > 0.0001 && shares.length > 0) {
        specialNote = `ℹ️ يوجد باقٍ من التركة بنسبة ${(residual * 100).toFixed(1)}% (${formatNumber(estate * residual)})؛ يُردّ على أصحاب الفروض النسبية (غير الزوجين) أو يُعطى لأقرب عاصب كالإخوة أو الأعمام عند وجودهم.`;
      }

      if (shares.length === 0) {
        $('#mawarithResultContainer').innerHTML = `
          <div class="calc-result-box below-nisab">
            <p class="calc-result-headline">اختر وارثاً واحداً على الأقل لعرض التوزيع الإرشادي.</p>
          </div>
        `;
        return;
      }

      $('#mawarithResultContainer').innerHTML = `
        <div class="calc-result-box">
          <p class="calc-result-headline">التوزيع الإرشادي لصافي التركة (${formatNumber(estate)})</p>
          ${specialNote ? `<p style="margin:0 0 0.75rem; font-size:0.88rem;">${escapeHtml(specialNote)}</p>` : ''}
          <div class="shares-list">
            ${shares
              .map(
                (s) => `
              <div class="share-row">
                <div>
                  <div class="heir-name">${escapeHtml(s.name)} — <span class="badge-soft">${escapeHtml(s.label)}</span></div>
                  <div class="heir-rule">${escapeHtml(s.rule)}</div>
                </div>
                <div class="heir-amount">
                  ${formatNumber(estate * s.fraction)} <small>(${(s.fraction * 100).toFixed(1)}%)</small>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `;
    };

    ['#mawEstate', '#mawSpouse', '#mawFather', '#mawMother', '#mawSons', '#mawDaughters'].forEach((sel) => {
      $(sel)?.addEventListener('input', computeMawarith);
      $(sel)?.addEventListener('change', computeMawarith);
    });
    computeMawarith();
  }

  function renderChecklists() {
    const pane = $('#toolsChecklistsPane');
    if (!pane) return;

    const chkTints = ['tint-emerald', 'tint-gold', 'tint-plum', 'tint-sky'];
    pane.innerHTML = `
      <div class="checklists-grid">
        ${state.data.checklists
          .map((chk, cIdx) => {
            const doneCount = chk.items.filter((_, idx) => state.checklistChecked[`${chk.id}:${idx}`]).length;
            return `
            <div class="checklist-card ${chkTints[cIdx % chkTints.length]}">
              <div class="checklist-card-head">
                <h4>${escapeHtml(chk.title)}</h4>
                <span class="badge-soft">${doneCount} / ${chk.items.length}</span>
              </div>
              <p style="margin:0; font-size:0.86rem; color:var(--text-muted);">${escapeHtml(chk.note)}</p>
              <ul class="checklist-items">
                ${chk.items
                  .map((item, idx) => {
                    const key = `${chk.id}:${idx}`;
                    const checked = Boolean(state.checklistChecked[key]);
                    return `
                    <li class="checklist-item ${checked ? 'checked' : ''}">
                      <label>
                        <input type="checkbox" data-chk-key="${key}" ${checked ? 'checked' : ''} />
                        <span>${escapeHtml(item)}</span>
                      </label>
                    </li>
                  `;
                  })
                  .join('')}
              </ul>
            </div>
          `;
          })
          .join('')}
      </div>
    `;

    $$('[data-chk-key]').forEach((input) => {
      input.addEventListener('change', () => {
        state.checklistChecked[input.dataset.chkKey] = input.checked;
        renderChecklists();
      });
    });
  }

  // ---------- VIEW 5: Interactive Quizzes & Flashcards ----------
  function renderPractice() {
    renderQuiz();
    renderFlashcards();
  }

  function renderQuiz() {
    const quizzes = state.data.quizzes;
    const q = quizzes[state.quizIndex];
    const answeredIdx = state.quizAnswered[q.id];
    const isAnswered = typeof answeredIdx === 'number';

    $('#practiceQuizPane').innerHTML = `
      <div class="quiz-card">
        <div class="quiz-top">
          <span class="badge-soft">${escapeHtml(q.branch)}</span>
          <span class="quiz-counter">السؤال ${state.quizIndex + 1} من ${quizzes.length} • الصحيحة: ${state.progress.correctQuizzes.length}/${quizzes.length}</span>
        </div>
        <h4 class="quiz-question">${escapeHtml(q.question)}</h4>
        <div class="quiz-options">
          ${q.options
            .map((opt, idx) => {
              let cls = '';
              if (isAnswered) {
                if (idx === q.correctIndex) cls = 'correct';
                else if (idx === answeredIdx) cls = 'wrong';
              }
              return `
                <button type="button" class="quiz-option ${cls}" data-opt-idx="${idx}" ${isAnswered ? 'disabled' : ''}>
                  <span class="opt-letter">${idx + 1}</span>
                  <span>${escapeHtml(opt)}</span>
                </button>
              `;
            })
            .join('')}
        </div>

        ${
          isAnswered
            ? `
          <div class="quiz-feedback ${answeredIdx === q.correctIndex ? 'ok' : 'err'}">
            <strong>${answeredIdx === q.correctIndex ? '✓ إجابة صحيحة وموفقة!' : '✕ راجع الضابط الفقهي:'}</strong>
            <p>${escapeHtml(q.explanation)}</p>
            <div class="citation-tag">📚 المرجع: ${escapeHtml(q.reference)}</div>
          </div>
        `
            : ''
        }

        <div class="quiz-nav">
          <button type="button" class="btn btn-outline" id="quizPrevBtn" ${state.quizIndex === 0 ? 'disabled' : ''}>السابق</button>
          <button type="button" class="btn btn-teal" id="quizNextBtn">${state.quizIndex === quizzes.length - 1 ? 'العودة للأول' : 'السؤال التالي'}</button>
        </div>
      </div>
    `;

    $$('[data-opt-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.optIdx);
        state.quizAnswered[q.id] = idx;
        if (idx === q.correctIndex && !state.progress.correctQuizzes.includes(q.id)) {
          state.progress.correctQuizzes.push(q.id);
          saveProgress();
        }
        renderQuiz();
      });
    });

    $('#quizPrevBtn')?.addEventListener('click', () => {
      if (state.quizIndex > 0) {
        state.quizIndex--;
        renderQuiz();
      }
    });

    $('#quizNextBtn')?.addEventListener('click', () => {
      state.quizIndex = (state.quizIndex + 1) % quizzes.length;
      renderQuiz();
    });
  }

  function renderFlashcards() {
    const cards = state.data.flashcards;
    const card = cards[state.flashcardIndex];
    const isMastered = state.progress.masteredFlashcards.includes(card.id);

    $('#practiceFlashcardsPane').innerHTML = `
      <div class="flashcard-wrap">
        <div class="quiz-top">
          <span class="badge-soft">${escapeHtml(card.category)}</span>
          <span class="quiz-counter">البطاقة ${state.flashcardIndex + 1} من ${cards.length} • المتقنة: ${state.progress.masteredFlashcards.length}/${cards.length}</span>
        </div>

        <button type="button" class="flashcard ${state.flashcardFlipped ? 'flipped' : ''}" id="flashcardBtn" aria-label="اقلب البطاقة">
          <div class="flashcard-face">
            <span class="fc-label">${state.flashcardFlipped ? 'الإجابة والضابط الفقهي' : 'السؤال (اضغط للقلب)'}</span>
            <p class="fc-text">${escapeHtml(state.flashcardFlipped ? card.back : card.front)}</p>
          </div>
        </button>

        <div class="flashcard-controls">
          <button type="button" class="btn btn-outline" id="fcPrevBtn">السابقة</button>
          <button type="button" class="btn ${isMastered ? 'btn-gold' : 'btn-teal'}" id="fcMasterBtn">
            ${isMastered ? '✓ تم إتقانها' : '☆ تحديد كمُتقنة'}
          </button>
          <button type="button" class="btn btn-outline" id="fcNextBtn">التالية</button>
        </div>
      </div>
    `;

    $('#flashcardBtn')?.addEventListener('click', () => {
      state.flashcardFlipped = !state.flashcardFlipped;
      renderFlashcards();
    });

    $('#fcPrevBtn')?.addEventListener('click', () => {
      state.flashcardIndex = (state.flashcardIndex - 1 + cards.length) % cards.length;
      state.flashcardFlipped = false;
      renderFlashcards();
    });

    $('#fcNextBtn')?.addEventListener('click', () => {
      state.flashcardIndex = (state.flashcardIndex + 1) % cards.length;
      state.flashcardFlipped = false;
      renderFlashcards();
    });

    $('#fcMasterBtn')?.addEventListener('click', () => {
      const idx = state.progress.masteredFlashcards.indexOf(card.id);
      if (idx === -1) state.progress.masteredFlashcards.push(card.id);
      else state.progress.masteredFlashcards.splice(idx, 1);
      saveProgress();
      renderFlashcards();
    });
  }

  // ---------- VIEW 6: Authoritative References ----------
  function renderReferences() {
    const query = state.refSearchQuery.trim().toLowerCase();
    const refs = state.data.references.filter((r) => {
      if (!query) return true;
      return (
        r.title.toLowerCase().includes(query) ||
        r.author.toLowerCase().includes(query) ||
        r.category.toLowerCase().includes(query) ||
        r.description.toLowerCase().includes(query)
      );
    });

    const refTints = ['tint-emerald', 'tint-gold', 'tint-plum', 'tint-sky'];
    $('#referencesGrid').innerHTML = refs.length
      ? refs
          .map(
            (r, rIdx) => `
          <article class="ref-card ${refTints[rIdx % refTints.length]}">
            <span class="badge-soft">${escapeHtml(r.category)}</span>
            <h4>${escapeHtml(r.title)}</h4>
            <p class="ref-author">✍️ ${escapeHtml(r.author)}</p>
            <p class="ref-role">${escapeHtml(r.role)}</p>
            <p class="ref-desc">${escapeHtml(r.description)}</p>
            ${
              r.shamelaUrl
                ? `<div class="citation-tag" style="margin-top:0.65rem;"><a href="${escapeHtml(r.shamelaUrl)}" target="_blank" rel="noopener noreferrer" class="shamela-link">📖 تصفح الكتاب في المكتبة الشاملة ↗</a></div>`
                : ''
            }
          </article>
        `
          )
          .join('')
      : `<p class="empty-msg">لا توجد مراجع مطابقة لبحثك.</p>`;

    const modalList = $('#settingsSourcesList');
    if (modalList && !modalList.dataset.populated) {
      modalList.dataset.populated = '1';
      modalList.innerHTML = state.data.references
        .map(
          (r) => `
        <div class="pref-card" style="padding:0.85rem 1rem;">
          <strong>${escapeHtml(r.title)}</strong> — <span style="color:var(--text-muted);">${escapeHtml(r.author)}</span>
          <p style="margin:0.25rem 0 0; font-size:0.85rem;">${escapeHtml(r.role)}</p>
        </div>
      `
        )
        .join('');
    }
  }

  // ---------- Bootstrap ----------
  async function init() {
    initTheme();
    initPWA();
    loadProgress();
    initNavigation();

    $('#refSearchInput')?.addEventListener('input', (e) => {
      state.refSearchQuery = e.target.value;
      renderReferences();
    });

    try {
      const res = await fetch('./data/fiqh-sciences.json');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      state.data = await res.json();

      $('#loadingState').hidden = true;
      $('#view-overview').hidden = false;

      renderOverview();
      renderCaseLab();
      renderExplorer();
      renderTools();
      renderPractice();
      renderReferences();
      updateHeaderProgress();
    } catch (err) {
      $('#loadingState').innerHTML = `
        <p style="color: var(--daif); font-weight: 700;">تعذر تحميل ملف البيانات العلمية (data/fiqh-sciences.json).</p>
        <p style="font-size:0.9rem;">يرجى فتح التطبيق عبر خادم محلي (مثل <code>python -m http.server 8080</code>) أو عبر GitHub Pages.</p>
      `;
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
