# learning-english-by-singing · KTV 逐字歌詞

把一首 mp3 變成 **KTV 逐字掃光** 的歌詞播放器。
原理：事先用語音對齊把「每個字的時間點」算出來寫成檔案，播放時前端只是按
目前的播放秒數，到哪個字就把它的顏色由左往右掃滿。

```
mp3 (+可選歌詞) ──► transcribe.py ──► data/song.json + data/song.lrc
                                              │
                                    web/ 播放器讀 JSON，綁 <audio> 時鐘逐字掃光
```

## 馬上看效果（不用裝任何東西）

用瀏覽器開 `web/index.html`，點 **「▶ 看範例效果」** → 按播放，
就能看到逐字掃光的 KTV 效果（用內建的 Twinkle Twinkle 示意時間軸）。

> 想用本機 server（才能自動載入 `data/song.json` 與 mp3）：
> ```bash
> python3 -m http.server 8000
> # 開 http://localhost:8000/web/
> ```

## 從你的 mp3 產生逐字歌詞

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# 只有 mp3：自動聽寫 + 逐字對齊
python transcribe.py path/to/song.mp3 --out data/song

# 有歌詞純文字檔（供校對）
python transcribe.py path/to/song.mp3 --lyrics path/to/song.txt --out data/song
```

產出：
- `data/song.json` — 給網頁播放器用的逐字結構
- `data/song.lrc`  — 加強型 LRC（每行帶逐字 `<mm:ss.xx>` 標記），可給其他播放器用

接著把 mp3 放到 `data/`，並在 `song.json` 把 `"audio"` 設成檔名（例如 `"song.mp3"`），
用上面的 http server 開 `web/`，載入歌詞即可同步播放。

## 「部分有歌詞」怎麼處理

WhisperX 會先自動聽寫，產出的 `song.json` 裡每個字都已帶時間。
你只需要**改 JSON 裡的 `"w"` 文字**（時間 `t`/`d` 保留），把聽錯的字、斷句修成你手上的歌詞即可——
時間軸不會跑掉。

## 資料格式

```jsonc
{
  "audio": "song.mp3",            // data/ 底下的音檔名，null 表示只用虛擬時鐘
  "lines": [
    { "start": 0.5, "end": 4.0,   // 整行起訖秒
      "words": [
        { "w": "Twinkle", "t": 0.5, "d": 0.7 }  // 字、起始秒、持續秒
      ]
    }
  ]
}
```

## 檔案

| 路徑 | 作用 |
|------|------|
| `transcribe.py` | mp3 → 逐字 JSON / LRC（WhisperX） |
| `web/index.html` `player.js` `styles.css` | 逐字掃光播放器 |
| `data/song.json` | 範例 / 你的歌詞資料 |
| `requirements.txt` | Python 依賴 |
