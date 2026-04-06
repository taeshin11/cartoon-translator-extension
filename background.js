// Service worker — minimal, just handles install
chrome.runtime.onInstalled.addListener(() => {
  // Set default language preferences
  chrome.storage.sync.get(['srcLang', 'tgtLang'], (result) => {
    if (!result.srcLang) chrome.storage.sync.set({ srcLang: 'auto' });
    if (!result.tgtLang) chrome.storage.sync.set({ tgtLang: 'ko' });
  });
});
