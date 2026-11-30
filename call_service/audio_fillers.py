import asyncio
import os
import wave

from google import genai
from google.genai import types
from loguru import logger
from pipecat.frames.frames import TTSAudioRawFrame

from config import settings

FILLER_TEXTS: dict[str, str] = {
    "create_user":       "One moment, let me get you set up.",
    "create_ticket":     "One moment, creating that ticket for you.",
    "get_ticket_status": "One moment, pulling up your ticket.",
    "update_ticket":     "One moment, updating that ticket.",
    "search_kb":         "One moment, looking that up.",
    "email_kb_article":  "One moment, sending that to your email.",
    "default":           "One moment.",
}

_SAMPLE_RATE = 24000
_FILLER_DIR = os.path.join(os.path.dirname(__file__), "audio", "fillers")

# In-memory cache: (voice, tool_name) → raw PCM bytes
_cache: dict[tuple[str, str], bytes] = {}


def _wav_path(voice: str, tool_name: str) -> str:
    return os.path.join(_FILLER_DIR, voice, f"{tool_name}.wav")


def _write_wav(path: str, pcm: bytes) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(_SAMPLE_RATE)
        wf.writeframes(pcm)


def _read_wav(path: str) -> bytes:
    with wave.open(path, "rb") as wf:
        return wf.readframes(wf.getnframes())


def _generate_one(voice: str, tool_name: str, text: str) -> None:
    """Call Gemini TTS and save WAV to disk. Skips if file already exists."""
    path = _wav_path(voice, tool_name)
    if os.path.exists(path):
        return
    client = genai.Client(api_key=settings.GOOGLE_API_KEY)
    response = client.models.generate_content(
        model="gemini-2.5-flash-preview-tts",
        contents=text,
        config=types.GenerateContentConfig(
            response_modalities=["AUDIO"],
            speech_config=types.SpeechConfig(
                voice_config=types.VoiceConfig(
                    prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=voice)
                )
            ),
        ),
    )
    # Despite audio/L16 MIME type, the google-genai SDK returns the bytes
    # already in little-endian (native) order. Write directly — no swap needed.
    pcm = response.candidates[0].content.parts[0].inline_data.data
    _write_wav(path, pcm)
    logger.info(f"Filler generated: {voice}/{tool_name}.wav")


def _load_cache(voices: list[str]) -> None:
    for voice in voices:
        for tool_name in FILLER_TEXTS:
            path = _wav_path(voice, tool_name)
            if os.path.exists(path):
                _cache[(voice, tool_name)] = _read_wav(path)
    logger.info(f"Filler cache loaded: {len(_cache)} clip(s)")


async def generate_all(voices: list[str]) -> None:
    """Generate filler WAV files for all voices x tools at startup.

    Runs Gemini TTS calls in a thread pool so the event loop is not blocked.
    Skips files that already exist on disk — safe to call on every restart.
    """
    loop = asyncio.get_event_loop()
    for voice in voices:
        for tool_name, text in FILLER_TEXTS.items():
            try:
                await loop.run_in_executor(None, _generate_one, voice, tool_name, text)
            except Exception as e:
                logger.warning(f"Filler generation failed ({voice}/{tool_name}): {e}")
    _load_cache(voices)


_NO_FILLER_TOOLS = {"end_conversation"}


def get_filler_frames(tool_name: str, voice: str) -> list[TTSAudioRawFrame]:
    """Return a pre-loaded filler frame for the given tool and voice.

    Falls back to the 'default' clip if no tool-specific clip is cached.
    Returns an empty list for tools that should have no filler (e.g. end_conversation).
    """
    if tool_name in _NO_FILLER_TOOLS:
        return []
    pcm = _cache.get((voice, tool_name)) or _cache.get((voice, "default"))
    if not pcm:
        return []
    return [TTSAudioRawFrame(audio=pcm, sample_rate=_SAMPLE_RATE, num_channels=1)]
