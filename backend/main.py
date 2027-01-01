import json
import logging
import os
from typing import Annotated

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.genai import types
from pydantic import BaseModel, StringConstraints

from export import router as export_router
from history import router as history_router
from limits import limit_requests
from summarize import router as summarize_router
from video import router as video_router

load_dotenv()
client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
logger = logging.getLogger("uvicorn.error")

app = FastAPI()

# The limiter is added first, so CORS headers are also sent on "limit reached" replies
app.middleware("http")(limit_requests)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", os.getenv("FRONTEND_URL", "").rstrip("/")],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(video_router)
app.include_router(history_router)
app.include_router(export_router)
app.include_router(summarize_router)

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]


class Topic(BaseModel):
    topic: Text


class ExpandRequest(BaseModel):
    topic: Text
    label: Text


PROMPT = """You are a mind map generator.
Return ONLY JSON in this exact format:
{
  "nodes": [{"id": "1", "label": "Main topic"}],
  "edges": [{"source": "1", "target": "2"}]
}
Rules:
- Node 1 is the main topic.
- Create 8 to 12 nodes in total, with short labels (max 4 words).
- Every other node must connect to a parent node using an edge.
Topic: """

EXPAND_PROMPT = """You are a mind map expander.
Main topic of the whole map: {topic}
Expand this node: {label}
Return ONLY JSON in this exact format:
{{"children": ["Sub topic 1", "Sub topic 2", "Sub topic 3"]}}
Rules:
- Give 3 to 5 sub-topics.
- Each label is short (max 4 words).
- Do not repeat the node name itself.
"""


def ask_json(prompt: str):
    try:
        response = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=prompt,
            config=types.GenerateContentConfig(response_mime_type="application/json"),
        )
        return json.loads(response.text)
    except Exception:
        logger.exception("Gemini call failed")
        raise HTTPException(status_code=502, detail="The AI request failed. Please try again.")


@app.get("/")
def home():
    return {"message": "MindMap AI backend is running"}


@app.post("/generate")
def generate(body: Topic):
    return ask_json(PROMPT + body.topic)


@app.post("/expand")
def expand(body: ExpandRequest):
    return ask_json(EXPAND_PROMPT.format(topic=body.topic, label=body.label))