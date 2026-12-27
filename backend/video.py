import io
import logging
import os
from functools import lru_cache
from typing import Annotated, Literal

from dotenv import load_dotenv
from fastapi import APIRouter, HTTPException, Response
from google import genai
from google.genai import types
from gtts import gTTS
from pydantic import BaseModel, StringConstraints

load_dotenv()
client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
router = APIRouter()
logger = logging.getLogger("uvicorn.error")

Language = Literal["English", "Hindi", "Telugu", "Tamil", "Kannada"]
LANGUAGE_CODES = {"English": "en", "Hindi": "hi", "Telugu": "te", "Tamil": "ta", "Kannada": "kn"}


class VideoRequest(BaseModel):
    topic: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=300)]
    language: Language = "English"


class SpeakRequest(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1500)]
    language: Language = "English"


class Scene(BaseModel):
    title: str
    emoji: str
    screen_text: list[str]
    narration: str


class VideoScript(BaseModel):
    title: str
    example: str
    scenes: list[Scene]


PROMPT = """You are a friendly teacher writing a short explainer video.
Topic: {topic}

Rules:
- Write 5 or 6 scenes.
- Pick ONE simple real-life example and use it throughout.
- Scene 1 must describe only the real-life example. Connect it to the concept from scene 2.
- title, example and screen_text must be in English.
- narration must be in {language}, using its own script.
- Each narration is 2 or 3 short spoken sentences.
- Each scene has one emoji and 2 or 3 screen_text points of under 8 words.
"""


@router.post("/video-script", response_model=VideoScript)
def video_script(body: VideoRequest):
    prompt = PROMPT.format(topic=body.topic, language=body.language)

    for attempt in (1, 2):
        try:
            response = client.models.generate_content(
                model="gemini-3.5-flash-lite",
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=VideoScript,
                ),
            )
            script = response.parsed
            if script and 5 <= len(script.scenes) <= 6:
                return script
            logger.warning("Attempt %s: incomplete script", attempt)
        except Exception:
            logger.exception("Attempt %s: Gemini call failed", attempt)

    raise HTTPException(status_code=502, detail="Could not create the script. Please try again.")


@lru_cache(maxsize=100)
def make_audio(text: str, code: str) -> bytes:
    buffer = io.BytesIO()
    gTTS(text=text, lang=code, timeout=15).write_to_fp(buffer)
    return buffer.getvalue()


@router.post("/speak")
def speak(body: SpeakRequest):
    try:
        audio = make_audio(body.text, LANGUAGE_CODES[body.language])
    except Exception:
        logger.exception("Voice generation failed")
        raise HTTPException(status_code=502, detail="Could not create the voice. Please try again.")
    return Response(content=audio, media_type="audio/mpeg")  



class TranslateRequest(BaseModel):
    texts: list[str]
    language: Language


class Translation(BaseModel):
    texts: list[str]


@router.post("/translate", response_model=Translation)
def translate(body: TranslateRequest):
    import json

    if not 1 <= len(body.texts) <= 8 or any(len(t) > 1500 for t in body.texts):
        raise HTTPException(status_code=422, detail="Send 1 to 8 short texts.")

    prompt = (
        f"Translate each spoken narration line into {body.language}, using its own script. "
        "Keep the meaning and use simple everyday words. "
        f"Return exactly {len(body.texts)} texts in the same order.\n"
        + json.dumps(body.texts, ensure_ascii=False)
    )
    try:
        response = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=Translation,
            ),
        )
        result = response.parsed
        if result and len(result.texts) == len(body.texts) and all(t.strip() for t in result.texts):
            return result
        logger.warning("Incomplete translation")
    except Exception:
        logger.exception("Translation failed")

    raise HTTPException(status_code=502, detail="Could not translate. Please try again.")