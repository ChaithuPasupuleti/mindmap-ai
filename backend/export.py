import base64
import logging
import subprocess
import tempfile
from pathlib import Path
from typing import Annotated

import imageio_ffmpeg
from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, Field, StringConstraints

from video import LANGUAGE_CODES, Language, make_audio

router = APIRouter()
logger = logging.getLogger("uvicorn.error")


class ExportScene(BaseModel):
    image: Annotated[str, StringConstraints(max_length=4_000_000)]
    narration: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1500)]


class ExportRequest(BaseModel):
    language: Language
    speed: Annotated[float, Field(ge=1, le=2)] = 1.25
    scenes: Annotated[list[ExportScene], Field(min_length=1, max_length=10)]


def ffmpeg(folder: Path, *args: str) -> None:
    command = [imageio_ffmpeg.get_ffmpeg_exe(), "-y", *args]
    result = subprocess.run(command, cwd=folder, capture_output=True, timeout=180)
    if result.returncode != 0:
        raise RuntimeError(result.stderr.decode(errors="ignore")[-800:])


@router.post("/export")
def export_video(body: ExportRequest):
    try:
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            parts = []
            for i, scene in enumerate(body.scenes):
                png = base64.b64decode(scene.image.split(",", 1)[-1])
                (folder / f"{i}.png").write_bytes(png)
                audio = make_audio(scene.narration, LANGUAGE_CODES[body.language])
                (folder / f"{i}.mp3").write_bytes(audio)
                ffmpeg(
                    folder,
                    "-loop", "1", "-framerate", "25", "-i", f"{i}.png",
                    "-i", f"{i}.mp3",
                    "-filter:a", f"atempo={body.speed}",
                    "-c:v", "libx264", "-preset", "veryfast", "-tune", "stillimage",
                    "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-ar", "44100", "-ac", "2",
                    "-shortest",
                    f"{i}.mp4",
                )
                parts.append(f"file '{i}.mp4'")

            (folder / "list.txt").write_text("\n".join(parts))
            ffmpeg(folder, "-f", "concat", "-safe", "0", "-i", "list.txt",
                   "-c", "copy", "-movflags", "+faststart", "out.mp4")
            data = (folder / "out.mp4").read_bytes()
    except Exception:
        logger.exception("Video export failed")
        raise HTTPException(status_code=502, detail="Could not create the MP4.")

    return Response(content=data, media_type="video/mp4")