import json
import os

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.genai import types
from pydantic import BaseModel

from video import router as video_router
from history import router as history_router
from export import router as export_router

load_dotenv()
client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(video_router)
app.include_router(history_router)
app.include_router(export_router)


class Topic(BaseModel):
    topic: str


class ExpandRequest(BaseModel):
    topic: str
    label: str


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


@app.get("/")
def home():
    return {"message": "MindMap AI backend is running"}


@app.post("/generate")
def generate(body: Topic):
    try:
        response = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=PROMPT + body.topic,
            config=types.GenerateContentConfig(
                response_mime_type="application/json"
            ),
        )
        return json.loads(response.text)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/expand")
def expand(body: ExpandRequest):
    try:
        response = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=EXPAND_PROMPT.format(topic=body.topic, label=body.label),
            config=types.GenerateContentConfig(
                response_mime_type="application/json"
            ),
        )
        return json.loads(response.text)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))