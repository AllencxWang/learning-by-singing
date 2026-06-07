// KTV 逐字歌詞播放器
// 同步原理: 以「目前播放秒數」為主時鐘 (audio.currentTime，或範例的虛擬時鐘)，
// 每個動畫影格 (requestAnimationFrame) 找出對應的行與字，並用 clip-path 做掃光。

const els = {
  lyrics: document.getElementById('lyrics'),
  audio: document.getElementById('audio'),
  jsonInput: document.getElementById('json-input'),
  audioInput: document.getElementById('audio-input'),
  demoBtn: document.getElementById('demo-btn'),
  virtual: document.getElementById('virtual-controls'),
  vPlay: document.getElementById('v-play'),
  vTime: document.getElementById('v-time'),
};

let song = null;          // { audio, lines:[{start,end,words:[{w,t,d}]}] }
let lineEls = [];         // 每行 DOM
let wordFills = [];       // 對應每行每字的 .fill 元素 (二維)
let activeLine = -1;

// ---- 時鐘來源 ----
// 真實模式用 <audio>；範例模式用虛擬時鐘 (不需要 mp3 也能看效果)
let virtualMode = false;
let vStart = 0;           // performance.now() 起算
let vPaused = true;
let vElapsed = 0;

function now() {
  return performance.now() / 1000;
}

function currentTime() {
  if (virtualMode) {
    return vPaused ? vElapsed : vElapsed + (now() - vStart);
  }
  return els.audio.currentTime || 0;
}

// ---- 渲染 ----
function renderLyrics(data) {
  song = data;
  els.lyrics.innerHTML = '';
  lineEls = [];
  wordFills = [];
  activeLine = -1;

  data.lines.forEach((line) => {
    const lineEl = document.createElement('div');
    lineEl.className = 'line';
    const fills = [];

    line.words.forEach((word) => {
      const wEl = document.createElement('span');
      wEl.className = 'word';
      // 底層字 (含尾隨空白)，保留原樣間距
      wEl.textContent = word.w + ' ';
      // 上層掃光字
      const fill = document.createElement('span');
      fill.className = 'fill';
      fill.textContent = word.w + ' ';
      wEl.appendChild(fill);
      lineEl.appendChild(wEl);
      fills.push(fill);
    });

    els.lyrics.appendChild(lineEl);
    lineEls.push(lineEl);
    wordFills.push(fills);
  });
}

// ---- 每影格更新 ----
function findLineIndex(t) {
  // 線性掃描即可 (歌詞行數不多)；回傳目前該唱的行
  for (let i = 0; i < song.lines.length; i++) {
    const ln = song.lines[i];
    if (t < ln.end) return t >= ln.start ? i : i - 1; // 行間空檔回傳上一行
  }
  return song.lines.length - 1;
}

function tick() {
  if (song) {
    const t = currentTime();
    if (virtualMode) els.vTime.textContent = t.toFixed(1) + 's';

    const idx = findLineIndex(t);
    if (idx !== activeLine) {
      lineEls.forEach((el, i) => {
        el.classList.toggle('active', i === idx);
        el.classList.toggle('done', i < idx);
      });
      if (idx >= 0 && lineEls[idx]) {
        lineEls[idx].scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
      activeLine = idx;
    }

    // 只更新當前行的逐字掃光 (其餘行靠 .done class 一次填滿)
    if (idx >= 0) {
      const words = song.lines[idx].words;
      const fills = wordFills[idx];
      for (let j = 0; j < words.length; j++) {
        const w = words[j];
        let p; // 0~1 進度
        if (t <= w.t) p = 0;
        else if (t >= w.t + w.d) p = 1;
        else p = (t - w.t) / w.d;
        // clip-path inset: 右邊裁掉 (1-p)，由左往右揭露
        fills[j].style.clipPath = `inset(0 ${((1 - p) * 100).toFixed(2)}% 0 0)`;
      }
    }
  }
  requestAnimationFrame(tick);
}

// ---- 載入歌詞 JSON ----
function loadJsonFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      renderLyrics(JSON.parse(reader.result));
    } catch (e) {
      alert('JSON 解析失敗: ' + e.message);
    }
  };
  reader.readAsText(file);
}

async function tryAutoload() {
  // 開啟頁面時嘗試自動抓 ../data/song.json (用本機 server 開啟時可用)
  try {
    const res = await fetch('../data/song.json');
    if (res.ok) {
      const data = await res.json();
      renderLyrics(data);
      if (data.audio) els.audio.src = '../data/' + data.audio;
    }
  } catch (_) { /* 直接開檔 (file://) 時會失敗，忽略 */ }
}

// ---- 事件 ----
els.jsonInput.addEventListener('change', (e) => {
  if (e.target.files[0]) {
    virtualMode = false;
    els.virtual.classList.add('hidden');
    loadJsonFile(e.target.files[0]);
  }
});

els.audioInput.addEventListener('change', (e) => {
  if (e.target.files[0]) {
    virtualMode = false;
    els.virtual.classList.add('hidden');
    els.audio.src = URL.createObjectURL(e.target.files[0]);
  }
});

els.demoBtn.addEventListener('click', () => {
  renderLyrics(DEMO_SONG);
  virtualMode = true;
  vElapsed = 0;
  vPaused = true;
  els.virtual.classList.remove('hidden');
  els.audio.classList.add('hidden');
});

els.vPlay.addEventListener('click', () => {
  if (vPaused) { vStart = now(); vPaused = false; }
  else { vElapsed += now() - vStart; vPaused = true; }
});

// ---- 範例資料 (Twinkle Twinkle Little Star，時間軸為示意) ----
const DEMO_SONG = {
  audio: null,
  lines: [
    { start: 0.5, end: 4.0, words: [
      { w: 'Twinkle', t: 0.5, d: 0.7 }, { w: 'twinkle', t: 1.3, d: 0.7 },
      { w: 'little', t: 2.2, d: 0.6 }, { w: 'star', t: 3.0, d: 0.9 } ] },
    { start: 4.2, end: 8.0, words: [
      { w: 'How', t: 4.2, d: 0.5 }, { w: 'I', t: 4.8, d: 0.4 },
      { w: 'wonder', t: 5.3, d: 0.7 }, { w: 'what', t: 6.1, d: 0.5 },
      { w: 'you', t: 6.7, d: 0.5 }, { w: 'are', t: 7.3, d: 0.7 } ] },
    { start: 8.2, end: 12.0, words: [
      { w: 'Up', t: 8.2, d: 0.6 }, { w: 'above', t: 8.9, d: 0.7 },
      { w: 'the', t: 9.7, d: 0.4 }, { w: 'world', t: 10.2, d: 0.6 },
      { w: 'so', t: 10.9, d: 0.5 }, { w: 'high', t: 11.5, d: 0.5 } ] },
    { start: 12.2, end: 16.5, words: [
      { w: 'Like', t: 12.2, d: 0.6 }, { w: 'a', t: 12.9, d: 0.3 },
      { w: 'diamond', t: 13.3, d: 0.8 }, { w: 'in', t: 14.2, d: 0.4 },
      { w: 'the', t: 14.7, d: 0.4 }, { w: 'sky', t: 15.2, d: 1.0 } ] },
  ],
};

// 啟動
tryAutoload();
requestAnimationFrame(tick);
