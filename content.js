(() => {
  'use strict';

  const API_BASE = 'https://cartoon-translator.vercel.app';
  const MIN_SIZE = 150; // minimum image dimension in px to show button

  const SOURCE_LANGS = [
    { value: 'auto', label: 'Auto-detect' },
    { value: 'ja', label: 'Japanese' },
    { value: 'ko', label: 'Korean' },
    { value: 'zh', label: 'Chinese (Simplified)' },
    { value: 'zh-TW', label: 'Chinese (Traditional)' },
    { value: 'en', label: 'English' },
  ];

  const TARGET_LANGS = [
    { value: 'ko', label: '한국어 (Korean)' },
    { value: 'en', label: 'English' },
    { value: 'ja', label: 'Japanese' },
    { value: 'zh', label: 'Chinese (Simplified)' },
    { value: 'zh-TW', label: 'Chinese (Traditional)' },
    { value: 'es', label: 'Spanish' },
    { value: 'fr', label: 'French' },
    { value: 'de', label: 'German' },
    { value: 'pt', label: 'Portuguese' },
    { value: 'it', label: 'Italian' },
    { value: 'ru', label: 'Russian' },
    { value: 'ar', label: 'Arabic' },
    { value: 'th', label: 'Thai' },
    { value: 'vi', label: 'Vietnamese' },
    { value: 'id', label: 'Indonesian' },
    { value: 'tr', label: 'Turkish' },
  ];

  // Load saved preferences
  let srcLang = 'auto';
  let tgtLang = 'ko';

  chrome.storage.sync.get(['srcLang', 'tgtLang'], (result) => {
    if (result.srcLang) srcLang = result.srcLang;
    if (result.tgtLang) tgtLang = result.tgtLang;
  });

  // Track processed images to avoid duplicates
  const processed = new WeakSet();

  // SVG icons
  const iconTranslate = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg>`;
  const iconSpinner = `<svg class="ct-spinner" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10" stroke-opacity="0.25"/><path d="M12 2a10 10 0 0 1 10 10" /></svg>`;
  const iconToggle = `↔`;
  const iconDone = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
  const iconError = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;

  function wrapImage(img) {
    if (processed.has(img)) return;
    if (img.naturalWidth < MIN_SIZE || img.naturalHeight < MIN_SIZE) return;
    if (img.closest('.ct-wrapper')) return;

    processed.add(img);

    const wrapper = document.createElement('div');
    wrapper.className = 'ct-wrapper';

    // Copy relevant styles
    const cs = window.getComputedStyle(img);
    wrapper.style.maxWidth = img.offsetWidth ? img.offsetWidth + 'px' : 'auto';
    if (cs.display === 'block') wrapper.style.display = 'block';
    if (cs.float && cs.float !== 'none') wrapper.style.float = cs.float;

    img.parentNode.insertBefore(wrapper, img);
    wrapper.appendChild(img);

    // State
    let translatedSrc = null;
    let showingTranslated = false;
    let panelOpen = false;

    // Translate button
    const btn = document.createElement('button');
    btn.className = 'ct-btn';
    btn.innerHTML = `${iconTranslate} Translate`;
    btn.title = 'Translate with CartoonTranslator';
    wrapper.appendChild(btn);

    // Lang panel
    const panel = document.createElement('div');
    panel.className = 'ct-panel';
    panel.innerHTML = `
      <label>From</label>
      <select class="ct-src-sel">${SOURCE_LANGS.map(l => `<option value="${l.value}"${l.value === srcLang ? ' selected' : ''}>${l.label}</option>`).join('')}</select>
      <label>To</label>
      <select class="ct-tgt-sel">${TARGET_LANGS.map(l => `<option value="${l.value}"${l.value === tgtLang ? ' selected' : ''}>${l.label}</option>`).join('')}</select>
      <button class="ct-panel-go">Translate</button>
    `;
    wrapper.appendChild(panel);

    // Toggle button (shows after translation)
    const toggleBtn = document.createElement('button');
    toggleBtn.className = 'ct-toggle';
    toggleBtn.title = 'Toggle original / translated';
    toggleBtn.textContent = 'Original';
    toggleBtn.style.display = 'none';
    wrapper.appendChild(toggleBtn);

    // Save lang selection changes
    panel.querySelector('.ct-src-sel').addEventListener('change', (e) => {
      srcLang = e.target.value;
      chrome.storage.sync.set({ srcLang });
    });
    panel.querySelector('.ct-tgt-sel').addEventListener('change', (e) => {
      tgtLang = e.target.value;
      chrome.storage.sync.set({ tgtLang });
    });

    // Open/close panel on main button click (if not yet translated)
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (translatedSrc) {
        // Already translated — retranslate
        runTranslation();
        return;
      }
      panelOpen = !panelOpen;
      panel.classList.toggle('ct-open', panelOpen);
    });

    // Close panel when clicking outside
    document.addEventListener('click', () => {
      panelOpen = false;
      panel.classList.remove('ct-open');
    });

    // Go button inside panel
    panel.querySelector('.ct-panel-go').addEventListener('click', (e) => {
      e.stopPropagation();
      panel.classList.remove('ct-open');
      panelOpen = false;
      runTranslation();
    });

    // Toggle original/translated
    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!translatedSrc) return;
      showingTranslated = !showingTranslated;
      img.src = showingTranslated ? translatedSrc : img.dataset.ctOriginal;
      toggleBtn.textContent = showingTranslated ? 'Original' : 'Translated';
    });

    async function runTranslation() {
      // Save current src as original
      const originalSrc = img.src;
      img.dataset.ctOriginal = originalSrc;

      btn.innerHTML = `${iconSpinner} Translating…`;
      btn.className = 'ct-btn ct-loading';
      toggleBtn.style.display = 'none';

      try {
        // Fetch image as blob (handles cross-origin via canvas)
        const blob = await fetchImageAsBlob(img);
        if (!blob) throw new Error('Could not load image');

        const formData = new FormData();
        formData.append('image', blob, 'image.png');
        formData.append('sourceLang', panel.querySelector('.ct-src-sel').value);
        formData.append('targetLang', panel.querySelector('.ct-tgt-sel').value);

        const res = await fetch(`${API_BASE}/api/translate`, {
          method: 'POST',
          body: formData,
        });

        const data = await res.json();

        if (data.success && data.imageUrl) {
          translatedSrc = data.imageUrl;
          showingTranslated = true;
          img.src = translatedSrc;

          btn.innerHTML = `${iconDone} Re-translate`;
          btn.className = 'ct-btn ct-done';

          toggleBtn.style.display = 'block';
          toggleBtn.textContent = 'Original';
        } else {
          throw new Error(data.message || 'No text found');
        }
      } catch (err) {
        btn.innerHTML = `${iconError} ${err.message.slice(0, 30)}`;
        btn.className = 'ct-btn ct-error';
        setTimeout(() => {
          btn.innerHTML = `${iconTranslate} Retry`;
          btn.className = 'ct-btn';
        }, 3000);
      }
    }
  }

  // Fetch image as blob, handling cross-origin via canvas
  async function fetchImageAsBlob(img) {
    // Try direct fetch first
    try {
      const res = await fetch(img.src, { mode: 'cors' });
      if (res.ok) return await res.blob();
    } catch (_) {
      // Fall through to canvas method
    }

    // Canvas method (works for same-origin or images with CORS headers)
    return new Promise((resolve) => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');

      const tempImg = new Image();
      tempImg.crossOrigin = 'anonymous';
      tempImg.onload = () => {
        ctx.drawImage(tempImg, 0, 0);
        canvas.toBlob((blob) => resolve(blob), 'image/png');
      };
      tempImg.onerror = () => resolve(null);
      tempImg.src = img.src;
    });
  }

  // Process all current images
  function processImages() {
    document.querySelectorAll('img').forEach(wrapImage);
  }

  // Watch for dynamically loaded images (infinite scroll, lazy load)
  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.tagName === 'IMG') {
          wrapImage(node);
        } else {
          node.querySelectorAll?.('img').forEach(wrapImage);
        }
      }
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });

  // Also wrap images that load after initial DOM
  document.addEventListener('load', (e) => {
    if (e.target.tagName === 'IMG') wrapImage(e.target);
  }, true);

  processImages();
})();
