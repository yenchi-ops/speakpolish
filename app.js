(() => {
  'use strict';

  const STORAGE_KEYS = {
    SETTINGS: 'speakpolish_settings_v1',
    HISTORY: 'speakpolish_history_v1',
    THEME: 'speakpolish_theme_v1',
    TIP_DISMISSED: 'speakpolish_tip_dismissed_v1'
  };

  const TONE_LABELS = {
    natural: '自然道地',
    casual: '日常口語',
    professional: '商務專業',
    concise: '精簡俐落',
    academic: '學術正式'
  };

  const TONE_INSTRUCTIONS = {
    natural: 'Natural, idiomatic, fluent everyday English as a native speaker would say it.',
    casual: 'Warm, relaxed, conversational English suitable for friends or chat.',
    professional: 'Polite, clear, polished business English suitable for work emails or meetings.',
    concise: 'Crisp, direct, and concise English with unnecessary wordiness removed.',
    academic: 'Formal, precise, well-structured academic English.'
  };

  const TYPE_LABELS = {
    grammar: '文法',
    vocabulary: '單字',
    naturalness: '道地表達',
    punctuation: '標點',
    spelling: '拼字',
    style: '風格'
  };

  const SPEED_STEPS = [0.75, 0.9, 1.0, 1.15, 1.3];

  const SAMPLES = [
    'I am very interesting about this job and I want to discuss with you about the salary and working time.',
    'Sorry for late reply, I was too busy yesterday so I forget to send you the file that you need.',
    'Could you please help me to check if this schedule is okay for you? If not, we can change to another day.'
  ];

  const DEFAULT_SETTINGS = {
    provider: 'languagetool',
    geminiKey: '',
    geminiModel: 'gemini-2.5-flash',
    openaiKey: '',
    openaiBase: 'https://api.openai.com/v1',
    openaiModel: 'gpt-4o-mini',
    ttsEngine: 'webspeech',
    ttsAccent: 'en-US',
    ttsVoiceURI: '',
    openaiTtsVoice: 'nova',
    edgeTtsVoice: 'en-US-AriaNeural',
    ttsRate: 1.0
  };

  const state = {
    settings: loadSettings(),
    history: loadHistory(),
    tone: 'natural',
    viewMode: 'clean',
    isPolishing: false,
    currentResult: null,
    serverCapabilities: {
      available: false,
      edgeTts: false,
      serverPolish: false,
      serverProviderName: ''
    },
    tts: {
      status: 'idle', // idle | loading | playing | paused
      loop: false,
      audioUrl: null,
      audioCacheKey: '',
      chunks: [],
      chunkIndex: 0,
      voices: []
    },
    sampleIndex: 0
  };

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  const els = {
    engineBadge: $('engine-badge'),
    engineBadgeText: $('engine-badge-text'),
    historyBtn: $('history-btn'),
    themeBtn: $('theme-btn'),
    themeMoon: $('theme-icon-moon'),
    themeSun: $('theme-icon-sun'),
    settingsBtn: $('settings-btn'),
    apiTipBanner: $('api-tip-banner'),
    openSettingsInline: $('open-settings-inline'),
    dismissTipBtn: $('dismiss-tip-btn'),

    inputText: $('input-text'),
    charCount: $('char-count'),
    sampleBtn: $('sample-btn'),
    pasteBtn: $('paste-btn'),
    clearBtn: $('clear-btn'),
    polishBtn: $('polish-btn'),
    polishBtnText: $('polish-btn-text'),
    polishSpinner: document.querySelector('#polish-btn .btn-spinner'),

    resultSection: $('result-section'),
    tabClean: $('tab-clean'),
    tabDiff: $('tab-diff'),
    resultToneBadge: $('result-tone-badge'),
    polishedCleanView: $('polished-clean-view'),
    polishedDiffView: $('polished-diff-view'),

    playBtn: $('play-btn'),
    playIcon: $('play-icon'),
    pauseIcon: $('pause-icon'),
    playBtnText: $('play-btn-text'),
    stopBtn: $('stop-btn'),
    loopBtn: $('loop-btn'),
    speedBtn: $('speed-btn'),
    ttsStatusText: $('tts-status-text'),
    quickVoiceBtn: $('quick-voice-btn'),
    copyBtn: $('copy-btn'),
    reuseBtn: $('reuse-btn'),
    ttsAudio: $('tts-audio'),

    notesSection: $('notes-section'),
    overallFeedback: $('overall-feedback'),
    changesContainer: $('changes-container'),
    changesList: $('changes-list'),
    vocabContainer: $('vocab-container'),
    vocabList: $('vocab-list'),

    settingsModal: $('settings-modal'),
    closeSettingsBtn: $('close-settings-btn'),
    saveSettingsBtn: $('save-settings-btn'),
    providerServerBtn: $('provider-server-btn'),
    geminiSettings: $('gemini-settings'),
    openaiSettings: $('openai-settings'),
    languagetoolSettings: $('languagetool-settings'),
    geminiKey: $('gemini-key'),
    geminiModel: $('gemini-model'),
    openaiKey: $('openai-key'),
    openaiBase: $('openai-base'),
    openaiModel: $('openai-model'),
    ttsEngine: $('tts-engine'),
    ttsEdgeOption: $('tts-edge-option'),
    webspeechTtsSettings: $('webspeech-tts-settings'),
    openaiTtsSettings: $('openai-tts-settings'),
    edgeTtsSettings: $('edge-tts-settings'),
    ttsAccent: $('tts-accent'),
    ttsVoice: $('tts-voice'),
    openaiTtsVoice: $('openai-tts-voice'),
    edgeTtsVoice: $('edge-tts-voice'),
    ttsRate: $('tts-rate'),
    ttsRateValue: $('tts-rate-value'),

    historyModal: $('history-modal'),
    closeHistoryBtn: $('close-history-btn'),
    clearHistoryBtn: $('clear-history-btn'),
    historyEmpty: $('history-empty'),
    historyList: $('history-list'),

    toast: $('toast')
  };

  // --- Initialization ---
  init();

  async function init() {
    initTheme();
    bindEvents();
    updateInputStats();
    initVoices();
    await detectServerCapabilities();
    syncEngineBadge();
    updateTipBanner();
    syncSpeedButton();
    registerServiceWorker();
  }

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS) || '{}');
      return { ...DEFAULT_SETTINGS, ...saved };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettingsToStorage() {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(state.settings));
  }

  function loadHistory() {
    try {
      const arr = JSON.parse(localStorage.getItem(STORAGE_KEYS.HISTORY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function saveHistoryToStorage() {
    localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(state.history.slice(0, 30)));
  }

  function initTheme() {
    const saved = localStorage.getItem(STORAGE_KEYS.THEME);
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = saved || (prefersDark ? 'dark' : 'light');
    applyTheme(theme);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    els.themeMoon.classList.toggle('hidden', theme === 'dark');
    els.themeSun.classList.toggle('hidden', theme !== 'dark');
    localStorage.setItem(STORAGE_KEYS.THEME, theme);
  }

  async function detectServerCapabilities() {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1200);
      const res = await fetch('./api/capabilities', { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) return;
      const data = await res.json();
      state.serverCapabilities = {
        available: true,
        edgeTts: Boolean(data.edge_tts),
        serverPolish: Boolean(data.server_polish),
        serverProviderName: data.server_provider || ''
      };
      if (data.edge_tts) {
        els.ttsEdgeOption.disabled = false;
        els.ttsEdgeOption.textContent = 'Edge 神經網路語音（本機伺服器・極自然）';
      }
      if (data.server_polish) {
        els.providerServerBtn.classList.remove('hidden');
      }
    } catch {
      // Static hosting mode (no Python backend) - completely normal
    }
  }

  function registerServiceWorker() {
    const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || isLocal)) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  // --- Event Bindings ---
  function bindEvents() {
    els.themeBtn.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme');
      applyTheme(current === 'dark' ? 'light' : 'dark');
    });

    els.engineBadge.addEventListener('click', () => openSettings());
    els.settingsBtn.addEventListener('click', () => openSettings());
    els.openSettingsInline.addEventListener('click', () => openSettings());
    els.closeSettingsBtn.addEventListener('click', closeSettings);
    els.settingsModal.addEventListener('click', (e) => {
      if (e.target === els.settingsModal) closeSettings();
    });

    els.dismissTipBtn.addEventListener('click', () => {
      localStorage.setItem(STORAGE_KEYS.TIP_DISMISSED, '1');
      els.apiTipBanner.classList.add('hidden');
    });

    els.historyBtn.addEventListener('click', openHistory);
    els.closeHistoryBtn.addEventListener('click', closeHistory);
    els.historyModal.addEventListener('click', (e) => {
      if (e.target === els.historyModal) closeHistory();
    });
    els.clearHistoryBtn.addEventListener('click', () => {
      state.history = [];
      saveHistoryToStorage();
      renderHistory();
      showToast('已清除全部紀錄');
    });

    // Input tools
    els.inputText.addEventListener('input', updateInputStats);
    els.inputText.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handlePolish();
      }
    });

    els.sampleBtn.addEventListener('click', () => {
      els.inputText.value = SAMPLES[state.sampleIndex % SAMPLES.length];
      state.sampleIndex += 1;
      updateInputStats();
      els.inputText.focus();
    });

    els.pasteBtn.addEventListener('click', async () => {
      try {
        const text = await navigator.clipboard.readText();
        if (text) {
          els.inputText.value = text;
          updateInputStats();
          showToast('已貼上剪貼簿文字');
        } else {
          showToast('剪貼簿目前沒有文字');
        }
      } catch {
        showToast('瀏覽器不允許直接讀取剪貼簿，請長按輸入框貼上');
      }
    });

    els.clearBtn.addEventListener('click', () => {
      els.inputText.value = '';
      updateInputStats();
      els.inputText.focus();
    });

    // Tone selection
    document.querySelectorAll('.tone-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tone-pill').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.tone = btn.dataset.tone;
      });
    });

    els.polishBtn.addEventListener('click', handlePolish);

    // Result tabs
    els.tabClean.addEventListener('click', () => setViewMode('clean'));
    els.tabDiff.addEventListener('click', () => setViewMode('diff'));

    // Audio controls
    els.playBtn.addEventListener('click', handlePlayPause);
    els.stopBtn.addEventListener('click', stopAudio);
    els.loopBtn.addEventListener('click', () => {
      state.tts.loop = !state.tts.loop;
      els.loopBtn.classList.toggle('active', state.tts.loop);
      els.loopBtn.setAttribute('aria-pressed', String(state.tts.loop));
      els.ttsAudio.loop = state.tts.loop;
      showToast(state.tts.loop ? '已開啟單句循環跟讀' : '已關閉循環');
    });

    els.speedBtn.addEventListener('click', () => {
      const idx = SPEED_STEPS.findIndex((s) => Math.abs(s - state.settings.ttsRate) < 0.03);
      const next = SPEED_STEPS[(idx + 1) % SPEED_STEPS.length];
      state.settings.ttsRate = next;
      saveSettingsToStorage();
      syncSpeedButton();
      els.ttsAudio.playbackRate = next;
      if (state.tts.status === 'playing' && state.settings.ttsEngine === 'webspeech') {
        // Restart current chunk smoothly at new rate
        const text = state.currentResult?.polished;
        if (text) speakText(text);
      }
    });

    els.quickVoiceBtn.addEventListener('click', () => {
      openSettings(true);
    });

    els.copyBtn.addEventListener('click', async () => {
      if (!state.currentResult?.polished) return;
      try {
        await navigator.clipboard.writeText(state.currentResult.polished);
        showToast('已複製修飾後的英文！');
      } catch {
        showToast('複製失敗，請長按文字手動複製');
      }
    });

    els.reuseBtn.addEventListener('click', () => {
      if (!state.currentResult?.polished) return;
      els.inputText.value = state.currentResult.polished;
      updateInputStats();
      els.inputText.scrollIntoView({ behavior: 'smooth', block: 'center' });
      showToast('已帶回輸入框');
    });

    // Audio element listeners
    els.ttsAudio.addEventListener('ended', () => {
      if (!state.tts.loop) {
        setTtsStatus('idle', '播放完畢');
      }
    });
    els.ttsAudio.addEventListener('pause', () => {
      if (els.ttsAudio.ended) return;
      if (state.tts.status === 'playing') {
        setTtsStatus('paused', '已暫停');
      }
    });
    els.ttsAudio.addEventListener('play', () => {
      setTtsStatus('playing', '播放中...');
    });
    els.ttsAudio.addEventListener('error', () => {
      if (state.tts.status !== 'idle') {
        setTtsStatus('idle', '音訊載入失敗');
      }
    });

    // Settings modal interactions
    document.querySelectorAll('.provider-card').forEach((card) => {
      card.addEventListener('click', () => {
        selectProviderInModal(card.dataset.provider);
      });
    });

    document.querySelectorAll('.eye-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = $(btn.dataset.target);
        target.type = target.type === 'password' ? 'text' : 'password';
      });
    });

    document.querySelectorAll('.preset-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const target = $(chip.dataset.fill);
        target.value = chip.dataset.value;
      });
    });

    els.ttsEngine.addEventListener('change', syncTtsSubsettingsInModal);
    els.ttsAccent.addEventListener('change', () => populateVoiceDropdown(els.ttsAccent.value));
    els.ttsRate.addEventListener('input', () => {
      els.ttsRateValue.textContent = `${Number(els.ttsRate.value).toFixed(2).replace(/\.00$/, '.0')}x`;
    });

    els.saveSettingsBtn.addEventListener('click', handleSaveSettings);
  }

  function updateInputStats() {
    const val = els.inputText.value;
    const chars = val.length;
    const words = val.trim() ? val.trim().split(/\s+/).length : 0;
    els.charCount.textContent = `${chars} 字元 / ${words} 字`;
  }

  function syncEngineBadge() {
    const p = state.settings.provider;
    let label = '免費文法模式';
    if (p === 'gemini') {
      label = state.settings.geminiKey ? `Gemini (${state.settings.geminiModel})` : 'Gemini (未填 Key)';
    } else if (p === 'openai') {
      label = state.settings.openaiKey || isLocalOpenAIBase() ? `AI (${state.settings.openaiModel})` : 'OpenAI (未填 Key)';
    } else if (p === 'server') {
      label = `伺服器 (${state.serverCapabilities.serverProviderName || 'AI'})`;
    }
    els.engineBadgeText.textContent = label;
  }

  function isLocalOpenAIBase() {
    const b = (state.settings.openaiBase || '').toLowerCase();
    return b.includes('localhost') || b.includes('127.0.0.1');
  }

  function updateTipBanner() {
    const dismissed = localStorage.getItem(STORAGE_KEYS.TIP_DISMISSED) === '1';
    const hasAi =
      (state.settings.provider === 'gemini' && Boolean(state.settings.geminiKey)) ||
      (state.settings.provider === 'openai' && (Boolean(state.settings.openaiKey) || isLocalOpenAIBase())) ||
      (state.settings.provider === 'server' && state.serverCapabilities.serverPolish);
    els.apiTipBanner.classList.toggle('hidden', dismissed || hasAi);
  }

  function syncSpeedButton() {
    const rate = Number(state.settings.ttsRate) || 1.0;
    els.speedBtn.textContent = `${rate.toFixed(2).replace(/0$/, '')}x`;
  }

  // --- Settings Modal ---
  let modalProvider = state.settings.provider;

  function openSettings(scrollToTts = false) {
    modalProvider = state.settings.provider;
    selectProviderInModal(modalProvider);

    els.geminiKey.value = state.settings.geminiKey || '';
    els.geminiModel.value = state.settings.geminiModel || 'gemini-2.5-flash';
    els.openaiKey.value = state.settings.openaiKey || '';
    els.openaiBase.value = state.settings.openaiBase || 'https://api.openai.com/v1';
    els.openaiModel.value = state.settings.openaiModel || 'gpt-4o-mini';

    els.ttsEngine.value = state.settings.ttsEngine || 'webspeech';
    if (els.ttsEngine.value === 'edge' && !state.serverCapabilities.edgeTts) {
      els.ttsEngine.value = 'webspeech';
    }
    els.ttsAccent.value = state.settings.ttsAccent || 'en-US';
    populateVoiceDropdown(els.ttsAccent.value, state.settings.ttsVoiceURI);
    els.openaiTtsVoice.value = state.settings.openaiTtsVoice || 'nova';
    els.edgeTtsVoice.value = state.settings.edgeTtsVoice || 'en-US-AriaNeural';
    els.ttsRate.value = String(state.settings.ttsRate || 1.0);
    els.ttsRateValue.textContent = `${Number(els.ttsRate.value).toFixed(2).replace(/\.00$/, '.0')}x`;
    syncTtsSubsettingsInModal();

    els.settingsModal.classList.remove('hidden');
    if (scrollToTts) {
      setTimeout(() => {
        els.ttsEngine.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 120);
    }
  }

  function closeSettings() {
    els.settingsModal.classList.add('hidden');
  }

  function selectProviderInModal(provider) {
    modalProvider = provider;
    document.querySelectorAll('.provider-card').forEach((card) => {
      card.classList.toggle('active', card.dataset.provider === provider);
    });
    els.geminiSettings.classList.toggle('hidden', provider !== 'gemini');
    els.openaiSettings.classList.toggle('hidden', provider !== 'openai');
    els.languagetoolSettings.classList.toggle('hidden', provider !== 'languagetool');
  }

  function syncTtsSubsettingsInModal() {
    const engine = els.ttsEngine.value;
    els.webspeechTtsSettings.classList.toggle('hidden', engine !== 'webspeech');
    els.openaiTtsSettings.classList.toggle('hidden', engine !== 'openai');
    els.edgeTtsSettings.classList.toggle('hidden', engine !== 'edge');
  }

  function handleSaveSettings() {
    state.settings = {
      ...state.settings,
      provider: modalProvider,
      geminiKey: els.geminiKey.value.trim(),
      geminiModel: els.geminiModel.value.trim() || 'gemini-2.5-flash',
      openaiKey: els.openaiKey.value.trim(),
      openaiBase: (els.openaiBase.value.trim() || 'https://api.openai.com/v1').replace(/\/+$/, ''),
      openaiModel: els.openaiModel.value.trim() || 'gpt-4o-mini',
      ttsEngine: els.ttsEngine.value,
      ttsAccent: els.ttsAccent.value,
      ttsVoiceURI: els.ttsVoice.value,
      openaiTtsVoice: els.openaiTtsVoice.value,
      edgeTtsVoice: els.edgeTtsVoice.value,
      ttsRate: Number(els.ttsRate.value) || 1.0
    };

    // Reset cached audio if voice settings changed
    revokeCachedAudio();
    saveSettingsToStorage();
    syncEngineBadge();
    syncSpeedButton();
    updateTipBanner();
    closeSettings();
    showToast('設定已儲存');
  }

  // --- Polishing Logic ---
  async function handlePolish() {
    const text = els.inputText.value.trim();
    if (!text) {
      showToast('請先輸入英文內容');
      els.inputText.focus();
      return;
    }

    stopAudio();
    setPolishingState(true);

    try {
      const result = await runPolishEngine(text, state.tone);
      state.currentResult = {
        id: Date.now(),
        original: text,
        tone: state.tone,
        ...result,
        createdAt: new Date().toISOString()
      };
      revokeCachedAudio();
      renderResult(state.currentResult);
      pushHistory(state.currentResult);
      els.resultSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (err) {
      console.error(err);
      showToast(err.message || '修飾失敗，請檢查網路或 API 設定');
    } finally {
      setPolishingState(false);
    }
  }

  function setPolishingState(loading) {
    state.isPolishing = loading;
    els.polishBtn.disabled = loading;
    els.polishSpinner.classList.toggle('hidden', !loading);
    els.polishBtnText.textContent = loading ? '正在潤飾文法與單字...' : '✨ 修飾文法與單字';
  }

  async function runPolishEngine(text, tone) {
    const p = state.settings.provider;

    if (p === 'gemini') {
      if (!state.settings.geminiKey) {
        throw new Error('請先在「設定」填入 Gemini API Key，或切換為免費模式');
      }
      return polishWithGemini(text, tone);
    }

    if (p === 'openai') {
      if (!state.settings.openaiKey && !isLocalOpenAIBase()) {
        throw new Error('請先在「設定」填入 OpenAI API Key，或切換為免費模式');
      }
      return polishWithOpenAI(text, tone);
    }

    if (p === 'server' && state.serverCapabilities.serverPolish) {
      return polishWithServer(text, tone);
    }

    return polishWithLanguageTool(text);
  }

  function buildPolishPrompt(text, tone) {
    const toneDesc = TONE_INSTRUCTIONS[tone] || TONE_INSTRUCTIONS.natural;
    return [
      'You are an expert English writing coach helping a Traditional Chinese speaker improve their English.',
      `Target style/tone: ${toneDesc}`,
      'Task:',
      '1. Fix all grammar, tense, article, preposition, spelling, and punctuation mistakes.',
      '2. Upgrade awkward or overly basic wording into natural, idiomatic English matching the target tone, while preserving the user\'s original meaning.',
      '3. Explain the key improvements clearly in Traditional Chinese (繁體中文).',
      '',
      'Return ONLY valid JSON with this exact schema:',
      '{',
      '  "polished": "the complete polished English text",',
      '  "overall_feedback": "1-2 sentences of concise encouragement and overall advice in Traditional Chinese",',
      '  "changes": [',
      '    {',
      '      "original": "exact short snippet from input",',
      '      "improved": "corresponding improved snippet",',
      '      "type": "grammar | vocabulary | naturalness | punctuation",',
      '      "reason": "short explanation in Traditional Chinese"',
      '    }',
      '  ],',
      '  "vocabulary_upgrades": [',
      '    {',
      '      "basic": "basic word or phrase",',
      '      "upgraded": "more natural or advanced alternative",',
      '      "meaning": "Traditional Chinese meaning & usage tip"',
      '    }',
      '  ]',
      '}',
      '',
      'User English text:',
      `"""${text}"""`
    ].join('\n');
  }

  function extractJson(rawText) {
    const trimmed = (rawText || '').trim();
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
    try {
      return JSON.parse(candidate);
    } catch {
      const start = candidate.indexOf('{');
      const end = candidate.lastIndexOf('}');
      if (start !== -1 && end > start) {
        return JSON.parse(candidate.slice(start, end + 1));
      }
      throw new Error('AI 回傳格式無法解析，請再試一次');
    }
  }

  function normalizePolishPayload(data, fallbackOriginal) {
    return {
      polished: (data.polished || fallbackOriginal || '').trim(),
      overall_feedback: (data.overall_feedback || '').trim(),
      changes: Array.isArray(data.changes) ? data.changes : [],
      vocabulary_upgrades: Array.isArray(data.vocabulary_upgrades) ? data.vocabulary_upgrades : []
    };
  }

  async function polishWithGemini(text, tone) {
    const model = encodeURIComponent(state.settings.geminiModel || 'gemini-2.5-flash');
    const key = encodeURIComponent(state.settings.geminiKey);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: buildPolishPrompt(text, tone) }] }],
        generationConfig: {
          temperature: 0.3,
          responseMimeType: 'application/json'
        }
      })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error?.message || `Gemini API 錯誤 (${res.status})`);
    }

    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new Error('Gemini 沒有回傳內容，請稍後再試');
    }
    return normalizePolishPayload(extractJson(rawText), text);
  }

  async function polishWithOpenAI(text, tone) {
    const base = (state.settings.openaiBase || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const url = `${base}/chat/completions`;
    const headers = { 'Content-Type': 'application/json' };
    if (state.settings.openaiKey) {
      headers.Authorization = `Bearer ${state.settings.openaiKey}`;
    }

    const body = {
      model: state.settings.openaiModel || 'gpt-4o-mini',
      temperature: 0.3,
      messages: [
        { role: 'system', content: 'You are an expert English grammar and vocabulary coach. Always reply with valid JSON only.' },
        { role: 'user', content: buildPolishPrompt(text, tone) }
      ],
      response_format: { type: 'json_object' }
    };

    let res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    if (res.status === 400) {
      // Some OpenAI-compatible servers don't support response_format
      delete body.response_format;
      res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error?.message || `OpenAI API 錯誤 (${res.status})`);
    }

    const rawText = data.choices?.[0]?.message?.content;
    if (!rawText) {
      throw new Error('AI 沒有回傳內容，請稍後再試');
    }
    return normalizePolishPayload(extractJson(rawText), text);
  }

  async function polishWithServer(text, tone) {
    const res = await fetch('./api/polish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, tone })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `伺服器錯誤 (${res.status})`);
    }
    return normalizePolishPayload(data, text);
  }

  async function polishWithLanguageTool(text) {
    const lang = state.settings.ttsAccent === 'en-GB' ? 'en-GB' : 'en-US';
    const params = new URLSearchParams({ text, language: lang });
    const res = await fetch('https://api.languagetool.org/v2/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString()
    });
    if (!res.ok) {
      throw new Error(`LanguageTool 檢查失敗 (${res.status})`);
    }
    const data = await res.json();
    const matches = Array.isArray(data.matches) ? data.matches : [];

    // Filter non-overlapping matches with replacements
    const sorted = [...matches]
      .filter((m) => Array.isArray(m.replacements) && m.replacements.length > 0)
      .sort((a, b) => a.offset - b.offset);

    const accepted = [];
    let lastEnd = -1;
    for (const m of sorted) {
      if (m.offset >= lastEnd) {
        accepted.push(m);
        lastEnd = m.offset + m.length;
      }
    }

    let polished = text;
    for (let i = accepted.length - 1; i >= 0; i--) {
      const m = accepted[i];
      const replacement = m.replacements[0].value;
      polished = polished.slice(0, m.offset) + replacement + polished.slice(m.offset + m.length);
    }

    const changes = accepted.map((m) => ({
      original: text.slice(m.offset, m.offset + m.length) || '(缺漏)',
      improved: m.replacements[0].value,
      type: m.rule?.issueType === 'misspelling' ? 'spelling' : 'grammar',
      reason: m.message || m.shortMessage || '建議修正'
    }));

    return {
      polished,
      overall_feedback:
        changes.length === 0
          ? '基礎文法與拼字檢查沒有發現明顯錯誤！（若需進階道地用字潤飾，建議於設定填入 Gemini 或 OpenAI Key）'
          : `共發現 ${changes.length} 處基礎文法或拼字建議（免費模式僅檢查基礎錯誤，進階語氣與單字升級可於設定啟用 AI API）。`,
      changes,
      vocabulary_upgrades: []
    };
  }

  // --- Render Result & Diff ---
  function renderResult(item) {
    els.resultSection.classList.remove('hidden');
    els.resultToneBadge.textContent = TONE_LABELS[item.tone] || '自然道地';

    els.polishedCleanView.textContent = item.polished;
    els.polishedDiffView.innerHTML = buildWordDiffHtml(item.original, item.polished);
    setViewMode(state.viewMode);

    // Notes
    const hasFeedback = Boolean(item.overall_feedback);
    const hasChanges = item.changes && item.changes.length > 0;
    const hasVocab = item.vocabulary_upgrades && item.vocabulary_upgrades.length > 0;

    if (!hasFeedback && !hasChanges && !hasVocab) {
      els.notesSection.classList.add('hidden');
    } else {
      els.notesSection.classList.remove('hidden');

      els.overallFeedback.classList.toggle('hidden', !hasFeedback);
      els.overallFeedback.textContent = item.overall_feedback || '';

      els.changesContainer.classList.toggle('hidden', !hasChanges);
      els.changesList.innerHTML = '';
      (item.changes || []).forEach((c) => {
        const li = document.createElement('li');
        li.className = 'change-item';
        const tag = TYPE_LABELS[c.type] || '修改';
        li.innerHTML = `
          <div class="change-pair">
            <span class="tag">${escapeHtml(tag)}</span>
            <span class="orig-word">${escapeHtml(c.original || '')}</span>
            <span>→</span>
            <span class="new-word">${escapeHtml(c.improved || '')}</span>
          </div>
          <div class="change-reason">${escapeHtml(c.reason || '')}</div>
        `;
        els.changesList.appendChild(li);
      });

      els.vocabContainer.classList.toggle('hidden', !hasVocab);
      els.vocabList.innerHTML = '';
      (item.vocabulary_upgrades || []).forEach((v) => {
        const li = document.createElement('li');
        li.className = 'vocab-item';
        li.innerHTML = `
          <div class="change-pair">
            <span class="tag">單字升級</span>
            <span class="orig-word">${escapeHtml(v.basic || '')}</span>
            <span>→</span>
            <span class="new-word">${escapeHtml(v.upgraded || '')}</span>
          </div>
          <div class="change-reason">${escapeHtml(v.meaning || '')}</div>
        `;
        els.vocabList.appendChild(li);
      });
    }

    setTtsStatus('idle', '點擊左側按鈕即可播放語音');
  }

  function setViewMode(mode) {
    state.viewMode = mode;
    const isDiff = mode === 'diff';
    els.tabClean.classList.toggle('active', !isDiff);
    els.tabDiff.classList.toggle('active', isDiff);
    els.tabClean.setAttribute('aria-selected', String(!isDiff));
    els.tabDiff.setAttribute('aria-selected', String(isDiff));
    els.polishedCleanView.classList.toggle('hidden', isDiff);
    els.polishedDiffView.classList.toggle('hidden', !isDiff);
  }

  function buildWordDiffHtml(origText, newText) {
    if (origText === newText) {
      return escapeHtml(newText);
    }
    const tokenRegex = /\s+|[A-Za-z0-9'’-]+|[^\sA-Za-z0-9'’-]+/g;
    const a = origText.match(tokenRegex) || [];
    const b = newText.match(tokenRegex) || [];

    // Guard for very long essays so mobile UI stays instant
    if (a.length * b.length > 160000) {
      return `<del>${escapeHtml(origText)}</del> <ins>${escapeHtml(newText)}</ins>`;
    }

    const n = a.length;
    const m = b.length;
    const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));

    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        if (a[i] === b[j]) {
          dp[i][j] = dp[i + 1][j + 1] + 1;
        } else {
          dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
        }
      }
    }

    const ops = [];
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (a[i] === b[j]) {
        ops.push({ type: 'eq', val: a[i] });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        ops.push({ type: 'del', val: a[i] });
        i++;
      } else {
        ops.push({ type: 'ins', val: b[j] });
        j++;
      }
    }
    while (i < n) ops.push({ type: 'del', val: a[i++] });
    while (j < m) ops.push({ type: 'ins', val: b[j++] });

    // Merge consecutive same-op chunks for cleaner <del>/<ins> pills
    let html = '';
    let idx = 0;
    while (idx < ops.length) {
      const curType = ops[idx].type;
      let buf = '';
      while (idx < ops.length && ops[idx].type === curType) {
        buf += ops[idx].val;
        idx++;
      }
      if (curType === 'eq') {
        html += escapeHtml(buf);
      } else if (curType === 'del') {
        if (buf.trim()) html += `<del>${escapeHtml(buf)}</del>`;
      } else {
        html += buf.trim() ? `<ins>${escapeHtml(buf)}</ins>` : escapeHtml(buf);
      }
    }
    return html;
  }

  // --- TTS / Audio Playback ---
  function initVoices() {
    if (!('speechSynthesis' in window)) return;
    const refresh = () => {
      const all = window.speechSynthesis.getVoices() || [];
      state.tts.voices = all.filter((v) => /^en([-_]|$)/i.test(v.lang));
      if (els.settingsModal && !els.settingsModal.classList.contains('hidden')) {
        populateVoiceDropdown(els.ttsAccent.value, els.ttsVoice.value || state.settings.ttsVoiceURI);
      }
    };
    refresh();
    window.speechSynthesis.addEventListener('voiceschanged', refresh);
  }

  function populateVoiceDropdown(accent, selectedURI = '') {
    els.ttsVoice.innerHTML = '';
    let list = state.tts.voices;
    if (accent && accent !== 'all') {
      const filtered = list.filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(accent.toLowerCase()));
      if (filtered.length > 0) list = filtered;
    }

    if (list.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = '系統預設英語語音';
      els.ttsVoice.appendChild(opt);
      return;
    }

    // Put higher-quality / natural voices first
    const sorted = [...list].sort((a, b) => {
      const score = (v) => (/natural|enhanced|premium|siri|google|aria|guy|jenny|samantha|daniel/i.test(v.name) ? 0 : 1);
      return score(a) - score(b);
    });

    const autoOpt = document.createElement('option');
    autoOpt.value = '';
    autoOpt.textContent = `自動選擇最佳語音 (${accent === 'all' ? 'EN' : accent})`;
    els.ttsVoice.appendChild(autoOpt);

    sorted.forEach((v) => {
      const opt = document.createElement('option');
      opt.value = v.voiceURI;
      opt.textContent = `${v.name} (${v.lang})`;
      els.ttsVoice.appendChild(opt);
    });

    if (selectedURI && sorted.some((v) => v.voiceURI === selectedURI)) {
      els.ttsVoice.value = selectedURI;
    }
  }

  function pickBestWebSpeechVoice() {
    const voices = state.tts.voices;
    if (!voices.length) return null;
    if (state.settings.ttsVoiceURI) {
      const exact = voices.find((v) => v.voiceURI === state.settings.ttsVoiceURI);
      if (exact) return exact;
    }
    const accent = state.settings.ttsAccent === 'all' ? 'en-US' : state.settings.ttsAccent;
    const pool = voices.filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(accent.toLowerCase()));
    const candidates = pool.length ? pool : voices;
    return (
      candidates.find((v) => /natural|enhanced|premium|siri|google|samantha|daniel/i.test(v.name)) ||
      candidates[0]
    );
  }

  function handlePlayPause() {
    const text = state.currentResult?.polished;
    if (!text) return;

    const engine = state.settings.ttsEngine;
    if (engine === 'webspeech') {
      if (state.tts.status === 'playing') {
        stopAudio(); // Restarting cleanly is more reliable than pause() across mobile Safari/Android
        setTtsStatus('idle', '已暫停（點擊可重播）');
        return;
      }
      speakText(text);
      return;
    }

    // HTMLAudioElement engines (openai / edge)
    if (state.tts.status === 'playing') {
      els.ttsAudio.pause();
      setTtsStatus('paused', '已暫停');
      return;
    }
    if (state.tts.status === 'paused' && els.ttsAudio.src) {
      els.ttsAudio.playbackRate = state.settings.ttsRate || 1.0;
      els.ttsAudio.play().catch(() => {});
      return;
    }
    speakText(text);
  }

  async function speakText(text) {
    stopAudio(false);
    const engine = state.settings.ttsEngine;

    if (engine === 'openai') {
      await playOpenAITts(text);
      return;
    }
    if (engine === 'edge' && state.serverCapabilities.edgeTts) {
      await playEdgeTts(text);
      return;
    }
    playWebSpeech(text);
  }

  function playWebSpeech(text) {
    if (!('speechSynthesis' in window)) {
      showToast('此瀏覽器不支援內建語音播放');
      return;
    }

    window.speechSynthesis.cancel();
    const chunks = splitIntoSentences(text);
    state.tts.chunks = chunks;
    state.tts.chunkIndex = 0;

    const voice = pickBestWebSpeechVoice();
    const rate = state.settings.ttsRate || 1.0;
    const lang = state.settings.ttsAccent === 'all' ? 'en-US' : state.settings.ttsAccent;

    const speakNext = () => {
      if (state.tts.status !== 'playing') return;
      if (state.tts.chunkIndex >= state.tts.chunks.length) {
        if (state.tts.loop) {
          state.tts.chunkIndex = 0;
        } else {
          setTtsStatus('idle', '播放完畢');
          return;
        }
      }

      const chunk = state.tts.chunks[state.tts.chunkIndex];
      const utt = new SpeechSynthesisUtterance(chunk);
      utt.lang = voice?.lang || lang;
      if (voice) utt.voice = voice;
      utt.rate = rate;

      utt.onend = () => {
        if (state.tts.status !== 'playing') return;
        state.tts.chunkIndex += 1;
        speakNext();
      };
      utt.onerror = () => {
        setTtsStatus('idle', '語音播放中斷');
      };

      window.speechSynthesis.speak(utt);
    };

    setTtsStatus('playing', `瀏覽器語音播放中 (${voice ? voice.lang : lang})`);
    speakNext();
  }

  async function playOpenAITts(text) {
    if (!state.settings.openaiKey && !isLocalOpenAIBase()) {
      showToast('請先在設定填入 OpenAI API Key');
      openSettings(true);
      return;
    }

    const cacheKey = `openai:${state.settings.openaiTtsVoice}:${text}`;
    if (state.tts.audioUrl && state.tts.audioCacheKey === cacheKey) {
      playAudioUrl(state.tts.audioUrl, 'OpenAI 自然語音播放中');
      return;
    }

    setTtsStatus('loading', '正在生成 OpenAI 自然語音...');
    try {
      const base = (state.settings.openaiBase || 'https://api.openai.com/v1').replace(/\/+$/, '');
      const headers = { 'Content-Type': 'application/json' };
      if (state.settings.openaiKey) headers.Authorization = `Bearer ${state.settings.openaiKey}`;

      const res = await fetch(`${base}/audio/speech`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: 'tts-1',
          voice: state.settings.openaiTtsVoice || 'nova',
          input: text
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error?.message || `語音生成失敗 (${res.status})`);
      }

      const blob = await res.blob();
      revokeCachedAudio();
      state.tts.audioUrl = URL.createObjectURL(blob);
      state.tts.audioCacheKey = cacheKey;
      playAudioUrl(state.tts.audioUrl, 'OpenAI 自然語音播放中');
    } catch (err) {
      setTtsStatus('idle', '語音生成失敗');
      showToast(err.message || 'OpenAI 語音生成失敗');
    }
  }

  async function playEdgeTts(text) {
    const cacheKey = `edge:${state.settings.edgeTtsVoice}:${text}`;
    if (state.tts.audioUrl && state.tts.audioCacheKey === cacheKey) {
      playAudioUrl(state.tts.audioUrl, 'Edge 神經網路語音播放中');
      return;
    }

    setTtsStatus('loading', '正在生成 Edge 自然語音...');
    try {
      const res = await fetch('./api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          voice: state.settings.edgeTtsVoice || 'en-US-AriaNeural'
        })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Edge TTS 失敗 (${res.status})`);
      }
      const blob = await res.blob();
      revokeCachedAudio();
      state.tts.audioUrl = URL.createObjectURL(blob);
      state.tts.audioCacheKey = cacheKey;
      playAudioUrl(state.tts.audioUrl, 'Edge 神經網路語音播放中');
    } catch (err) {
      setTtsStatus('idle', '語音生成失敗');
      showToast(err.message || 'Edge 語音生成失敗');
    }
  }

  function playAudioUrl(url, label) {
    els.ttsAudio.src = url;
    els.ttsAudio.loop = state.tts.loop;
    els.ttsAudio.playbackRate = state.settings.ttsRate || 1.0;
    setTtsStatus('playing', label);
    els.ttsAudio.play().catch(() => {
      setTtsStatus('idle', '請再點擊一次播放鍵');
    });
  }

  function stopAudio(resetStatus = true) {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (!els.ttsAudio.paused) {
      els.ttsAudio.pause();
    }
    els.ttsAudio.currentTime = 0;
    state.tts.chunks = [];
    state.tts.chunkIndex = 0;
    if (resetStatus) {
      setTtsStatus('idle', '已停止');
    }
  }

  function setTtsStatus(status, message) {
    state.tts.status = status;
    els.ttsStatusText.textContent = message;

    const isPlaying = status === 'playing';
    const isLoading = status === 'loading';
    els.playIcon.classList.toggle('hidden', isPlaying);
    els.pauseIcon.classList.toggle('hidden', !isPlaying);
    els.stopBtn.classList.toggle('hidden', status === 'idle');

    if (isLoading) {
      els.playBtnText.textContent = '載入語音中...';
    } else if (isPlaying) {
      els.playBtnText.textContent = state.settings.ttsEngine === 'webspeech' ? '停止 / 重播' : '暫停播放';
    } else if (status === 'paused') {
      els.playBtnText.textContent = '繼續播放';
    } else {
      els.playBtnText.textContent = '播放語音';
    }
  }

  function revokeCachedAudio() {
    if (state.tts.audioUrl) {
      URL.revokeObjectURL(state.tts.audioUrl);
      state.tts.audioUrl = null;
      state.tts.audioCacheKey = '';
    }
  }

  function splitIntoSentences(text) {
    const parts = text
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return parts.length ? parts : [text];
  }

  // --- History ---
  function pushHistory(entry) {
    state.history.unshift(entry);
    state.history = state.history.slice(0, 30);
    saveHistoryToStorage();
  }

  function openHistory() {
    renderHistory();
    els.historyModal.classList.remove('hidden');
  }

  function closeHistory() {
    els.historyModal.classList.add('hidden');
  }

  function renderHistory() {
    els.historyList.innerHTML = '';
    const isEmpty = state.history.length === 0;
    els.historyEmpty.classList.toggle('hidden', !isEmpty);
    els.clearHistoryBtn.classList.toggle('hidden', isEmpty);

    state.history.forEach((item) => {
      const li = document.createElement('li');
      li.className = 'history-item';
      const timeStr = formatTime(item.createdAt);
      li.innerHTML = `
        <div class="history-top">
          <span class="tag">${escapeHtml(TONE_LABELS[item.tone] || '自然道地')}</span>
          <span>${escapeHtml(timeStr)}</span>
        </div>
        <div class="history-polished">${escapeHtml(item.polished)}</div>
        <div class="history-original">原文：${escapeHtml(item.original)}</div>
        <div class="history-actions">
          <button type="button" class="chip-btn history-load-btn">查看結果</button>
          <button type="button" class="chip-btn history-play-btn">🔊 播放</button>
        </div>
      `;

      li.querySelector('.history-load-btn').addEventListener('click', () => {
        els.inputText.value = item.original;
        updateInputStats();
        state.currentResult = item;
        revokeCachedAudio();
        renderResult(item);
        closeHistory();
      });

      li.querySelector('.history-play-btn').addEventListener('click', () => {
        state.currentResult = item;
        revokeCachedAudio();
        renderResult(item);
        closeHistory();
        speakText(item.polished);
      });

      els.historyList.appendChild(li);
    });
  }

  // --- Helpers ---
  function formatTime(iso) {
    try {
      const d = new Date(iso);
      return d.toLocaleString('zh-TW', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return '';
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  let toastTimer = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.add('hidden');
    }, 2600);
  }
})();
