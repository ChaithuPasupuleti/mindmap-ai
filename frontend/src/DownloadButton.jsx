import { useState } from "react";
import { api } from "./api.js";

const FONT = "'Segoe UI', 'Nirmala UI', sans-serif";

function wrap(ctx, text, maxWidth) {
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// Draws one scene as a 1280x720 picture
function drawScene(scene) {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext("2d");

  const background = ctx.createLinearGradient(0, 0, 1280, 720);
  background.addColorStop(0, "#1e293b");
  background.addColorStop(1, "#312e81");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 1280, 720);

  ctx.textAlign = "center";
  ctx.fillStyle = "white";
  ctx.font = "110px 'Segoe UI Emoji', sans-serif";
  ctx.fillText(scene.emoji, 640, 150);

  ctx.font = `bold 50px ${FONT}`;
  wrap(ctx, scene.title, 1100).slice(0, 2).forEach((line, i) => {
    ctx.fillText(line, 640, 240 + i * 58);
  });

  ctx.font = `32px ${FONT}`;
  scene.screen_text.slice(0, 3).forEach((line, i) => {
    ctx.fillText(line, 640, 370 + i * 48, 1100);
  });

  // Narration as subtitles, shrinking the text if it is long
  let size = 28;
  let lines;
  do {
    ctx.font = `${size}px ${FONT}`;
    lines = wrap(ctx, scene.narration, 1150);
    size -= 2;
  } while (lines.length > 4 && size >= 18);

  ctx.fillStyle = "#cbd5e1";
  const lineHeight = size + 14;
  lines.forEach((line, i) => {
    ctx.fillText(line, 640, 690 - (lines.length - 1 - i) * lineHeight);
  });

  return canvas.toDataURL("image/png");
}

export default function DownloadButton({ video, title }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function download() {
    setBusy(true);
    setError("");
    try {
      const scenes = video.scenes.map((s) => ({
        image: drawScene(s),
        narration: s.narration,
      }));
      const res = await api("/export", "POST", { language: video.language, speed: video.speed, scenes });
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `${title.replace(/[\\/:*?"<>|]/g, "").trim().slice(0, 60) || "video"}.mp4`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      setError("Download failed. Check the backend terminal.");
    }
    setBusy(false);
  }

  return (
    <>
      <button onClick={download} disabled={busy} style={{ padding: "10px 20px", border: "none" }}>
        {busy ? "Making MP4..." : "Download video"}
      </button>
      {error && <span style={{ color: "#f87171" }}>{error}</span>}
    </>
  );
}