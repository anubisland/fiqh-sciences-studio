"""Generate Arabic lesson audio for Fiqh Sciences Studio
(ar-EG-ShakirNeural @ -8%, clean chunked synthesis with pronunciation fixes)."""
import asyncio
import json
import os
import re
import subprocess
import sys
import edge_tts
import imageio_ffmpeg

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCRIPTS_DIR = os.path.join(ROOT, "scripts")
AUDIO_DIR = os.path.join(ROOT, "audio")
WORK_DIR = os.path.join(SCRIPTS_DIR, "_work")
os.makedirs(AUDIO_DIR, exist_ok=True)
os.makedirs(WORK_DIR, exist_ok=True)

FF = imageio_ffmpeg.get_ffmpeg_exe()
VOICE = "ar-EG-ShakirNeural"
RATE = "-8%"

with open(os.path.join(ROOT, "data", "fiqh-sciences.json"), encoding="utf-8") as f:
    DATA = json.load(f)

with open(os.path.join(SCRIPTS_DIR, "pronunciation_dict.json"), encoding="utf-8") as f:
    PRON_DICT = json.load(f)


def fix_pronunciation(text: str) -> str:
    for src, dst in PRON_DICT.items():
        text = text.replace(src, dst)
    text = re.sub(r"[<>&•←→↗◈✓◎]", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def run_ff(*args):
    subprocess.run([FF, "-y", "-loglevel", "error", *args], check=True)


def split_sentences(text: str, max_len: int = 750) -> list[str]:
    raw_parts = [p.strip() for p in re.split(r"(?<=[.؟!؛:])\s+", text.strip()) if p.strip()]
    chunks = []
    buf = ""
    for p in raw_parts:
        if buf and len(buf) + len(p) + 1 > max_len:
            chunks.append(buf)
            buf = p
        else:
            buf = f"{buf} {p}".strip() if buf else p
    if buf:
        chunks.append(buf)
    return chunks or [text]


async def tts_chunk(chunk: str, out_path: str, sem: asyncio.Semaphore):
    if os.path.exists(out_path) and os.path.getsize(out_path) > 400:
        return
    async with sem:
        for attempt in range(12):
            try:
                tmp = out_path + ".tmp"
                await edge_tts.Communicate(chunk, VOICE, rate=RATE).save(tmp)
                if os.path.exists(tmp) and os.path.getsize(tmp) > 400:
                    os.replace(tmp, out_path)
                    await asyncio.sleep(1.2)
                    return
            except Exception as exc:
                if attempt == 11:
                    raise RuntimeError(f"TTS failed for {out_path}: {exc}") from exc
            await asyncio.sleep(min(2.5 + attempt * 1.5, 12.0))


async def build_lesson(pillar_title: str, lesson: dict, sem: asyncio.Semaphore):
    lesson_id = lesson["id"]
    out_mp3 = os.path.join(AUDIO_DIR, f"{lesson_id}.mp3")
    if os.path.exists(out_mp3) and os.path.getsize(out_mp3) > 1000:
        print(f"SKIP {lesson_id} (exists, {round(os.path.getsize(out_mp3)/1024)} KB)", flush=True)
        return

    parts_text = [
        f"مِنْ رُكْنِ {pillar_title}: {lesson['title']}.",
        lesson["summary"],
        "أَبْرَزُ الأَحْكَامِ وَالضَّوَابِطِ الفِقْهِيَّةِ: " + " ".join(lesson.get("keyPoints", [])),
    ]
    if lesson.get("evidence"):
        parts_text.append(f"الدَّلِيلُ الشَّرْعِيُّ: {lesson['evidence']}.")
    if lesson.get("verbatimQuote"):
        parts_text.append(f"وَمِنَ النُّصُوصِ الفِقْهِيَّةِ المُوَثَّقَةِ: {lesson['verbatimQuote']}.")
    if lesson.get("citation"):
        parts_text.append(f"المَرْجِعُ الفِقْهِيُّ: {lesson['citation']}.")

    full_text = fix_pronunciation(" ".join(parts_text))
    chunks = split_sentences(full_text, max_len=750)

    wavs = []
    for ci, chunk in enumerate(chunks):
        raw_mp3 = os.path.join(WORK_DIR, f"{lesson_id}_c{ci}.mp3")
        wav = os.path.join(WORK_DIR, f"{lesson_id}_c{ci}.wav")
        await tts_chunk(chunk, raw_mp3, sem)
        run_ff("-i", raw_mp3, "-ar", "24000", "-ac", "1", wav)
        wavs.append((raw_mp3, wav))

    sil = os.path.join(WORK_DIR, "sil.wav")
    if not os.path.exists(sil):
        run_ff("-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", "0.45", sil)

    lst = os.path.join(WORK_DIR, f"{lesson_id}.txt")
    with open(lst, "w", encoding="utf-8") as f:
        for _, wav in wavs:
            f.write(f"file '{wav.replace(os.sep, '/')}'\nfile '{sil.replace(os.sep, '/')}'\n")

    run_ff("-f", "concat", "-safe", "0", "-i", lst, "-b:a", "48k", out_mp3)

    for raw_mp3, wav in wavs:
        if os.path.exists(raw_mp3):
            os.remove(raw_mp3)
        if os.path.exists(wav):
            os.remove(wav)
    if os.path.exists(lst):
        os.remove(lst)

    kb = round(os.path.getsize(out_mp3) / 1024)
    print(f"OK {lesson_id}.mp3 ({kb} KB)", flush=True)


async def main():
    sem = asyncio.Semaphore(1)
    total = 0
    for pillar in DATA["pillars"]:
        for lesson in pillar["lessons"]:
            await build_lesson(pillar["title"], lesson, sem)
            total += 1
    print("ALL_DONE", total, flush=True)


if __name__ == "__main__":
    asyncio.run(main())
