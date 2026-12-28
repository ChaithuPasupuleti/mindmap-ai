import io
import json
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
MODEL = "gemini-3.5-flash-lite"

Language = Literal["English", "Hindi", "Telugu", "Tamil", "Kannada"]
LANGUAGE_CODES = {"English": "en", "Hindi": "hi", "Telugu": "te", "Tamil": "ta", "Kannada": "kn"}


class VideoRequest(BaseModel):
    topic: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=300)]
    language: Language = "English"
    detail: Literal["Simple", "Detailed"] = "Simple"


class SpeakRequest(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1500)]
    language: Language = "English"


class Actor(BaseModel):
    emoji: str
    name: str
    state: Literal["normal", "working", "broken"]


class Action(BaseModel):
    from_actor: int
    to_actor: int
    item: str
    label: str


class Scene(BaseModel):
    title: str
    emoji: str
    screen_text: list[str]
    narration: str
    actors: list[Actor]
    actions: list[Action]


class VideoScript(BaseModel):
    title: str
    example: str
    scenes: list[Scene]


class TranslateRequest(BaseModel):
    texts: list[str]
    language: Language


class Translation(BaseModel):
    texts: list[str]


PROMPT = """You are a friendly teacher writing a short animated explainer video.
Topic: {topic}

Rules:
- Write {scenes} scenes.
- Pick ONE simple real-life example and use it throughout.
- Scene 1 must describe only the real-life example. Connect it to the concept from scene 2.
- title, example and screen_text must be in English.
- narration must be in {language}, using its own script.
- Each narration is exactly {sentences} short, natural spoken sentences.
- Explain like a teacher talking to a college student: clear and friendly, not childish.
- Keep correct technical terms, and explain each one when it first appears.
- {focus}
- Each scene has one emoji and 2 or 3 screen_text points of under 8 words.

Animation rules, so the viewer understands by watching:
- actors: 2 or 3 people or objects from the example, each with one emoji and an English name of 1 or 2 words.
- Keep the same emoji and name for the same actor in every scene.
- state: "working" if busy, "broken" if failed, otherwise "normal".
- actions: exactly {sentences}, one for each narration sentence, in the same order.
- from_actor and to_actor are positions in that scene's actors list, starting at 0, and must differ.
- item is one emoji of the thing being talked about. label is under 5 English words.
"""

DETAILS = {
    "Simple": {
        "scenes": "5 or 6", "sentences": 2, "allowed": (5, 6),
        "focus": "Cover only the main idea.",
    },
    "Detailed": {
        "scenes": "exactly 10", "sentences": 4, "allowed": (9, 10),
        "focus": "Explain step by step: what it is, why it is needed, each part, how it works, and one common mistake.",
    },
}


def ask_gemini(prompt: str, schema):
    import time
    from google.genai import errors

    models = [MODEL, MODEL, "gemini-3.1-flash-lite"]
    for number, model in enumerate(models, start=1):
        try:
            response = client.models.generate_content(
                model=model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=schema,
                ),
            )
            return response.parsed
        except errors.ServerError:
            if number == len(models):
                raise
            logger.warning("%s is busy, trying again", model)
            time.sleep(3 * number)


@router.post("/video-script", response_model=VideoScript)
def video_script(body: VideoRequest):
    level = DETAILS[body.detail]
    prompt = PROMPT.format(
        topic=body.topic,
        language=body.language,
        scenes=level["scenes"],
        sentences=level["sentences"],
        focus=level["focus"],
    )
    low, high = level["allowed"]

    for attempt in (1, 2):
        try:
            script = ask_gemini(prompt, VideoScript)
            if script and low <= len(script.scenes) <= high:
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


@router.post("/translate", response_model=Translation)
def translate(body: TranslateRequest):
    if not 1 <= len(body.texts) <= 10 or any(len(t) > 1500 for t in body.texts):
        raise HTTPException(status_code=422, detail="Send 1 to 10 short texts.")

    prompt = (
        f"Translate each spoken narration line into {body.language}, using its own script. "
        "Keep the meaning and use natural everyday words. "
        f"Return exactly {len(body.texts)} texts in the same order.\n"
        + json.dumps(body.texts, ensure_ascii=False)
    )
    try:
        result = ask_gemini(prompt, Translation)
        if result and len(result.texts) == len(body.texts) and all(t.strip() for t in result.texts):
            return result
        logger.warning("Incomplete translation")
    except Exception:
        logger.exception("Translation failed")

    raise HTTPException(status_code=502, detail="Could not translate. Please try again.")