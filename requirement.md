# 需求與提案 · learning-english-by-singing

> 本文件記錄專案目標、確認過的需求，以及實作提案與後續規劃。
> （與 `requirements.txt` 不同：那是 Python 依賴清單，本檔是需求／設計文件。）

---

## 1. 背景與目標

把一首 **mp3** 變成 **KTV 逐字掃光** 的歌詞播放器，用於「邊唱邊學英文」。

核心觀念：KTV 字幕能跟歌聲同步，不是即時聽歌辨識，而是
**事先把每個字的時間點算好寫進檔案**，播放時前端只按目前播放秒數，
到哪個字就把它的顏色由左往右掃滿。

```
mp3 (+可選歌詞) ──► 語音對齊 ──► 逐字時間軸檔 ──► 網頁播放器逐字掃光
```

---

## 2. 確認過的需求

| 項目 | 決定 | 說明 |
|------|------|------|
| **歌詞來源** | 部分有 | 英文歌詞大致有，但斷句／拼字不確定。先自動聽寫，再用手上文字校對。 |
| **同步粒度** | 逐字掃光 | 真正 KTV 效果：每個字被顏色逐一掃過（word-level timestamps）。 |
| **產出形式** | 完整專案 | 含前端逐字高亮播放器，綁 `<audio>` 的 `currentTime` 播放。 |

### 環境現況
- 平台：macOS (Apple Silicon)，無 NVIDIA GPU → 對齊管線走 CPU。
- 已安裝：`ffmpeg`。
- Python：系統 3.9.6（建議用 venv，勿污染系統）。

---

## 3. 提案架構

兩段式：離線產生時間軸 + 前端播放。

### 3.1 Python 管線 `transcribe.py`
- 用 **WhisperX** 聽寫 + wav2vec2 強制對齊，取得 **word-level timestamps**。
- 對齊不到時間的字（拖音／聽不清）以鄰近時間補齊，避免掉字。
- 輸出兩種格式：
  - `data/<name>.json` — 給網頁播放器用的逐字結構。
  - `data/<name>.lrc` — 加強型 LRC（每行帶逐字 `<mm:ss.xx>`），可餵其他播放器。

### 3.2 網頁播放器 `web/`
- `index.html` / `player.js` / `styles.css`，純前端、無框架。
- **同步機制**：以播放秒數為主時鐘（`audio.currentTime`，或範例的虛擬時鐘），
  每個 `requestAnimationFrame` 找出當前行與字，用 `clip-path: inset(...)`
  由左往右揭露亮色，做出掃光感。
- 附**範例資料**（Twinkle Twinkle），不裝任何套件就能在瀏覽器看到效果。

### 3.3 資料格式
```jsonc
{
  "audio": "song.mp3",            // data/ 下音檔名，null 表示只用虛擬時鐘
  "lines": [
    { "start": 0.5, "end": 4.0,   // 整行起訖秒
      "words": [
        { "w": "Twinkle", "t": 0.5, "d": 0.7 }  // 字、起始秒、持續秒
      ]
    }
  ]
}
```

### 3.4 「部分有歌詞」的工作流
1. 跑 `transcribe.py` 自動聽寫，每個字都已帶時間。
2. 到 `song.json` 改 `"w"` 文字（修聽錯的字、斷句），**保留 `t`/`d`**。
3. 時間軸不變，文字校正後即同步。

---

## 4. 目前進度（已完成）

- [x] `transcribe.py`：WhisperX 聽寫＋逐字對齊，輸出 JSON / 加強型 LRC，缺時間自動補齊。
- [x] `web/`：逐字掃光播放器，支援載入 JSON / mp3，附零安裝範例模式。
- [x] `data/song.json` 範例、`README.md`、`requirements.txt`。
- [x] 基本驗證：JSON、JS、Python 語法檢查 + `build_outputs` 單元測試通過。

---

## 5. 已知限制與後續規劃

### 限制
1. **WhisperX 依賴重**：會帶入 torch 等，首次安裝＋下載模型耗時；CPU 可跑但較慢
   （小模型約 1x 即時）。
2. **`--lyrics` 尚為簡化版**：目前只把聽寫結果輸出供人工校對，
   **還沒做完整 forced alignment**（拿整段提供的歌詞直接強制對齊）。

### 後續可做（待確認優先序）
- [ ] **完整 forced alignment**：拿使用者提供的整段歌詞做強制對齊
      （WhisperX align 餵入自訂 transcript，或接 Montreal Forced Aligner），
      準確度更高、幾乎免人工校對。
- [ ] **人聲分離前處理**：用 Demucs 去伴奏，提升聽寫／對齊準確率。
- [ ] **網頁內建校對編輯器**：直接在播放器上修字、微調時間並存回 JSON。
- [ ] **批次處理**：一次轉多首、產生歌單。
- [ ] 實測：安裝跑通一首真實 mp3，調整模型大小／參數。

---

## 6. 待使用者決定

- 下一步先做哪個：**(a)** 安裝跑通並實測一首 mp3；或 **(b)** 補完完整 forced alignment。
