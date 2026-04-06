const srcSel = document.getElementById('srcLang');
const tgtSel = document.getElementById('tgtLang');
const savedBadge = document.getElementById('savedBadge');

// Load saved preferences
chrome.storage.sync.get(['srcLang', 'tgtLang'], (result) => {
  if (result.srcLang) srcSel.value = result.srcLang;
  if (result.tgtLang) tgtSel.value = result.tgtLang;
});

function save() {
  chrome.storage.sync.set({
    srcLang: srcSel.value,
    tgtLang: tgtSel.value,
  });
  savedBadge.classList.add('show');
  setTimeout(() => savedBadge.classList.remove('show'), 1500);
}

srcSel.addEventListener('change', save);
tgtSel.addEventListener('change', save);
