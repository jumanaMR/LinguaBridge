// ===== LinguaBridge — Classroom Translator App =====

(function () {
  'use strict';

  // --- DOM Elements ---
  const $ = (id) => document.getElementById(id);
  const inputEn = $('input-en');
  const inputAr = $('input-ar');
  const sendEn = $('send-en');
  const sendAr = $('send-ar');
  const micEn = $('mic-en');
  const micAr = $('mic-ar');
  const messagesEl = $('messages');
  const welcomeEl = $('welcome');
  const statusDot = $('status')?.querySelector('.dot');
  const statusText = $('status');
  const btnClear = $('btn-clear');
  const toastEl = $('toast');

  // --- Translation via MyMemory API (free, no key needed) ---
  async function translateText(text, fromLang, toLang) {
    const langPair = `${fromLang}|${toLang}`;
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${langPair}`;
    
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('Translation service unavailable');
      const data = await res.json();
      if (data.responseStatus === 200 && data.responseData?.translatedText) {
        let translated = data.responseData.translatedText;
        // MyMemory sometimes returns all-caps for short phrases
        if (translated === translated.toUpperCase() && toLang === 'en') {
          translated = translated.charAt(0).toUpperCase() + translated.slice(1).toLowerCase();
        }
        return translated;
      }
      throw new Error('No translation returned');
    } catch (err) {
      // Fallback: try LibreTranslate mirror
      try {
        const res2 = await fetch('https://libretranslate.de/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ q: text, source: fromLang, target: toLang, format: 'text' })
        });
        const data2 = await res2.json();
        if (data2.translatedText) return data2.translatedText;
      } catch (_) { /* fall through */ }
      
      showToast('Translation failed — check your internet connection', 'error');
      return null;
    }
  }

  // --- Language Detection ---
  function detectLanguage(text) {
    const arabicRegex = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
    const arabicChars = (text.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
    const latinChars = (text.match(/[a-zA-Z]/g) || []).length;
    if (arabicChars > latinChars) return 'ar';
    if (latinChars > 0) return 'en';
    return arabicRegex.test(text) ? 'ar' : 'en';
  }

  // --- Time Formatter ---
  function timeNow() {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  // --- Toast Notifications ---
  function showToast(msg, type = 'info') {
    const div = document.createElement('div');
    div.className = `toast-msg ${type}`;
    div.textContent = msg;
    toastEl.appendChild(div);
    setTimeout(() => { div.style.opacity = '0'; setTimeout(() => div.remove(), 300); }, 3500);
  }

  // --- Render Message ---
  function addMessage(original, translated, lang) {
    welcomeEl.classList.add('hidden');
    const isEn = lang === 'en';
    const group = document.createElement('div');
    group.className = 'msg-group';

    // Original label
    const label1 = document.createElement('div');
    label1.className = `msg-label ${isEn ? 'right' : ''}`;
    label1.textContent = isEn ? '🇬🇧 ENGLISH · ORIGINAL' : '🇸🇦 عربي · أصلي';

    // Original bubble
    const bubble1 = document.createElement('div');
    bubble1.className = `msg-bubble ${isEn ? 'original-en' : 'original-ar'}`;
    bubble1.textContent = original;

    // Translation label
    const label2 = document.createElement('div');
    label2.className = `msg-label ${!isEn ? 'right' : ''}`;
    label2.textContent = isEn ? '🇸🇦 عربي · ترجمة' : '🇬🇧 ENGLISH · TRANSLATION';

    // Translation bubble
    const bubble2 = document.createElement('div');
    bubble2.className = `msg-bubble ${isEn ? 'trans-ar' : 'trans-en'}`;
    bubble2.textContent = translated || '...';

    // Actions (speak button + copy)
    const actions = document.createElement('div');
    actions.className = `msg-actions ${!isEn ? 'right' : ''}`;
    
    const speakBtn = document.createElement('button');
    speakBtn.className = 'msg-action-btn';
    speakBtn.title = 'Listen';
    speakBtn.textContent = '🔊';
    speakBtn.onclick = () => speak(translated, isEn ? 'ar' : 'en');

    const copyBtn = document.createElement('button');
    copyBtn.className = 'msg-action-btn';
    copyBtn.title = 'Copy';
    copyBtn.textContent = '📋';
    copyBtn.onclick = () => {
      navigator.clipboard.writeText(translated).then(() => showToast('Copied!', 'success'));
    };

    actions.appendChild(speakBtn);
    actions.appendChild(copyBtn);

    // Time
    const time = document.createElement('div');
    time.className = `msg-time ${isEn ? 'right' : ''}`;
    time.textContent = timeNow();

    group.append(label1, bubble1, label2, bubble2, actions, time);
    messagesEl.appendChild(group);
    group.scrollIntoView({ behavior: 'smooth', block: 'end' });

    return bubble2; // to update if translation is async
  }

  // --- Send Message ---
  async function sendMessage(text, sourceLang) {
    if (!text.trim()) return;
    const targetLang = sourceLang === 'en' ? 'ar' : 'en';

    setStatus('Translating...', true);
    
    // Show message immediately with placeholder
    const bubble = addMessage(text, '⏳ Translating...', sourceLang);

    const translated = await translateText(text, sourceLang, targetLang);
    if (translated) {
      bubble.textContent = translated;
      // Auto-speak the translation
      speak(translated, targetLang);
    } else {
      bubble.textContent = '⚠️ Translation failed';
    }

    setStatus('Ready', false);
  }

  // --- Text-to-Speech ---
  function speak(text, lang) {
    if (!text || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === 'ar' ? 'ar-SA' : 'en-US';
    utter.rate = 0.9;
    utter.pitch = 1;
    
    // Try to find a good voice
    const voices = speechSynthesis.getVoices();
    const match = voices.find(v => v.lang.startsWith(lang));
    if (match) utter.voice = match;
    
    speechSynthesis.speak(utter);
  }

  // Preload voices
  if (speechSynthesis.onvoiceschanged !== undefined) {
    speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices();
  }

  // --- Speech Recognition ---
  function createRecognizer(lang) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return null;
    const rec = new SpeechRecognition();
    rec.lang = lang === 'ar' ? 'ar-SA' : 'en-US';
    rec.continuous = false;
    rec.interimResults = true;
    return rec;
  }

  let activeRec = null;

  function startListening(lang) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      showToast('Speech recognition not supported in this browser. Use Chrome.', 'error');
      return;
    }

    // Stop any active recording
    if (activeRec) {
      activeRec.stop();
      activeRec = null;
      micEn.classList.remove('recording');
      micAr.classList.remove('recording');
      return;
    }

    const rec = createRecognizer(lang);
    const micBtn = lang === 'en' ? micEn : micAr;
    const inputEl = lang === 'en' ? inputEn : inputAr;
    activeRec = rec;

    micBtn.classList.add('recording');
    setStatus('🎤 Listening...', true);

    rec.onresult = (e) => {
      const transcript = Array.from(e.results).map(r => r[0].transcript).join('');
      inputEl.value = transcript;
      autoGrow(inputEl);
      updateSendBtn(lang);
    };

    rec.onerror = (e) => {
      micBtn.classList.remove('recording');
      activeRec = null;
      setStatus('Ready', false);
      if (e.error === 'not-allowed') {
        showToast('Microphone access denied. Enable it in browser settings.', 'error');
      } else if (e.error === 'network') {
        showToast('Network error — check your internet connection.', 'error');
      } else {
        showToast(`Speech error: ${e.error}`, 'error');
      }
    };

    rec.onend = () => {
      micBtn.classList.remove('recording');
      activeRec = null;
      setStatus('Ready', false);
      // Auto-send if we got text
      if (inputEl.value.trim()) {
        handleSend(lang);
      }
    };

    try {
      rec.start();
    } catch (err) {
      showToast('Could not start microphone.', 'error');
      micBtn.classList.remove('recording');
      activeRec = null;
      setStatus('Ready', false);
    }
  }

  // --- Status ---
  function setStatus(text, busy) {
    if (statusText) {
      const dot = statusText.querySelector('.dot');
      const span = statusText.childNodes[statusText.childNodes.length - 1];
      if (dot) {
        dot.style.background = busy ? '#f59e0b' : '#10b981';
        dot.style.boxShadow = busy ? '0 0 8px #f59e0b' : '0 0 8px #10b981';
      }
      if (span) span.textContent = ' ' + text;
    }
  }

  // --- Input Handling ---
  function autoGrow(el) {
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 80) + 'px';
  }

  function updateSendBtn(lang) {
    if (lang === 'en') sendEn.disabled = !inputEn.value.trim();
    else sendAr.disabled = !inputAr.value.trim();
  }

  function handleSend(lang) {
    const input = lang === 'en' ? inputEn : inputAr;
    const text = input.value.trim();
    if (!text) return;
    
    // Auto-detect language for safety
    const detected = detectLanguage(text);
    sendMessage(text, detected);
    input.value = '';
    input.style.height = 'auto';
    updateSendBtn(lang);
  }

  // --- Event Listeners ---
  inputEn.addEventListener('input', () => { autoGrow(inputEn); updateSendBtn('en'); });
  inputAr.addEventListener('input', () => { autoGrow(inputAr); updateSendBtn('ar'); });

  inputEn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend('en'); }
  });
  inputAr.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend('ar'); }
  });

  sendEn.addEventListener('click', () => handleSend('en'));
  sendAr.addEventListener('click', () => handleSend('ar'));

  micEn.addEventListener('click', () => startListening('en'));
  micAr.addEventListener('click', () => startListening('ar'));

  btnClear.addEventListener('click', () => {
    messagesEl.innerHTML = '';
    welcomeEl.classList.remove('hidden');
    showToast('Chat cleared', 'info');
  });

  // --- Online / Offline ---
  window.addEventListener('offline', () => showToast('You are offline — translations need internet.', 'error'));
  window.addEventListener('online', () => showToast('Back online!', 'success'));

  // Focus English input by default
  inputEn.focus();

})();
