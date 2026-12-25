import logging
import os
from typing import Annotated, Literal

from dotenv import load_dotenv
from fastapi import APIRouter, HTTPException
from google import genai
from google.genai import types
from pydantic import BaseModel, StringConstraints

load_dotenv()
client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
router = APIRouter()
logger = logging.getLogger("uvicorn.error")


class VideoRequest(BaseModel):
    topic: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=300)]
    language: Literal["English", "Hindi", "Telugu", "Tamil", "Kannada"] = "English"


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