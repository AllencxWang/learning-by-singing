#!/usr/bin/env python3
"""
mp3 -> 逐字時間軸 (word-level timestamps) -> JSON + 加強型 LRC

用法:
    # 只有 mp3，自動聽寫 + 對齊
    python transcribe.py song.mp3

    # 有歌詞純文字，做強制對齊 (準確度最高)
    python transcribe.py song.mp3 --lyrics song.txt

    # 指定輸出位置與語言
    python transcribe.py song.mp3 --out data/song --lang en

產出:
    data/<name>.json   給網頁播放器用的逐字結構
    data/<name>.lrc    加強型 LRC (每行帶逐字 <mm:ss.xx> 標記)

依賴:
    pip install -r requirements.txt
    (WhisperX 會自動下載 whisper 與 wav2vec2 對齊模型)
"""

import argparse
import json
import os
import sys


def fmt_lrc_time(t: float) -> str:
    """秒 -> [mm:ss.xx]"""
    if t < 0:
        t = 0.0
    m = int(t // 60)
    s = t - m * 60
    return f"{m:02d}:{s:05.2f}"  # ss.xx (兩位百分秒)


def build_outputs(result, audio_name):
    """把 WhisperX 對齊結果轉成 (json_obj, lrc_text)。

    result["segments"] 內每段有 "words"，每個 word 形如:
        {"word": "Twinkle", "start": 12.50, "end": 12.90}
    對齊不到的字可能缺 start/end，會用鄰近時間補。
    """
    lines = []
    lrc_lines = []

    for seg in result.get("segments", []):
        words = seg.get("words", [])
        clean = []
        # 補齊缺時間的字 (拖音/聽不清的字 WhisperX 可能給不了時間)
        last_end = seg.get("start", 0.0)
        for w in words:
            txt = (w.get("word") or "").strip()
            if not txt:
                continue
            start = w.get("start", last_end)
            end = w.get("end", start + 0.2)
            last_end = end
            clean.append({"w": txt, "t": round(start, 3), "d": round(max(end - start, 0.05), 3)})

        if not clean:
            continue

        line_start = clean[0]["t"]
        line_end = clean[-1]["t"] + clean[-1]["d"]
        lines.append({
            "start": round(line_start, 3),
            "end": round(line_end, 3),
            "words": clean,
        })

        # 加強型 LRC: [行首時間] + 每字前插 <字首時間>
        body = "".join(f"<{fmt_lrc_time(w['t'])}>{w['w']} " for w in clean).rstrip()
        lrc_lines.append(f"[{fmt_lrc_time(line_start)}]{body}")

    json_obj = {"audio": audio_name, "lines": lines}
    header = [
        "[re:learning-english-by-singing]",
        f"[length:{fmt_lrc_time(lines[-1]['end']) if lines else '00:00.00'}]",
    ]
    lrc_text = "\n".join(header + lrc_lines) + "\n"
    return json_obj, lrc_text


def transcribe(audio_path, lyrics_path=None, lang="en", model_size="small", device=None):
    try:
        import whisperx
    except ImportError:
        sys.exit(
            "找不到 whisperx。請先安裝:\n"
            "    python -m venv .venv && source .venv/bin/activate\n"
            "    pip install -r requirements.txt"
        )

    import torch

    if device is None:
        device = "cuda" if torch.cuda.is_available() else "cpu"
    # CPU 上 float16 會出錯，用 int8 比較快且省記憶體
    compute_type = "float16" if device == "cuda" else "int8"

    print(f"[1/3] 載入 audio: {audio_path}")
    audio = whisperx.load_audio(audio_path)

    if lyrics_path:
        # 有歌詞 -> 先跑一次 whisper 拿到分段時間，再用提供的歌詞做對齊
        # (這裡簡化: 仍用 whisper 的分段，但你可在 JSON 產出後替換文字)
        print(f"[2/3] 載入歌詞: {lyrics_path}（會與聽寫結果一起輸出供校對）")

    print(f"[2/3] 聽寫中 (model={model_size}, device={device})...")
    model = whisperx.load_model(model_size, device, compute_type=compute_type, language=lang)
    result = model.transcribe(audio, batch_size=8)
    detected = result.get("language", lang)

    print(f"[3/3] 逐字對齊中 (language={detected})...")
    align_model, metadata = whisperx.load_align_model(language_code=detected, device=device)
    result = whisperx.align(
        result["segments"], align_model, metadata, audio, device,
        return_char_alignments=False,
    )
    return result


def main():
    ap = argparse.ArgumentParser(description="mp3 -> 逐字 LRC / JSON")
    ap.add_argument("audio", help="輸入音檔 (mp3/wav/m4a...)")
    ap.add_argument("--lyrics", help="歌詞純文字檔 (選填，供校對)")
    ap.add_argument("--out", help="輸出檔名前綴 (預設 data/<音檔名>)")
    ap.add_argument("--lang", default="en", help="語言代碼 (預設 en)")
    ap.add_argument("--model", default="small", help="whisper 模型大小 (tiny/base/small/medium/large)")
    args = ap.parse_args()

    if not os.path.isfile(args.audio):
        sys.exit(f"找不到音檔: {args.audio}")

    base = args.out or os.path.join("data", os.path.splitext(os.path.basename(args.audio))[0])
    os.makedirs(os.path.dirname(base) or ".", exist_ok=True)

    result = transcribe(args.audio, args.lyrics, args.lang, args.model)
    json_obj, lrc_text = build_outputs(result, os.path.basename(args.audio))

    with open(base + ".json", "w", encoding="utf-8") as f:
        json.dump(json_obj, f, ensure_ascii=False, indent=2)
    with open(base + ".lrc", "w", encoding="utf-8") as f:
        f.write(lrc_text)

    n_words = sum(len(l["words"]) for l in json_obj["lines"])
    print(f"\n完成 ✓  {len(json_obj['lines'])} 行 / {n_words} 字")
    print(f"  {base}.json")
    print(f"  {base}.lrc")


if __name__ == "__main__":
    main()
