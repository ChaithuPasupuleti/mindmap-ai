import { useEffect, useRef, useState } from "react";
import MicButton from "./MicButton.jsx";
const API = "http://127.0.0.1:8000";
const LANGUAGES = ["English", "Hindi", "Telugu", "Tamil", "Kannada"];

const field = { padding: 10, borderRadius: 8, border: "none" };
const button = { ...field, padding: "10px 20px", cursor: "pointer" };

async function post(path, body) {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error("server");
  return res;
}

export default function VideoPlayer({ active }) {
  const [topic, setTopic] = useState("");
  const [language, setLanguage] = useState("English");
  const [video, setVideo] = useState(null);
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [finished, setFinished] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const audioRef = useRef(null);

  const count = video ? video.scenes.length : 0;
  const scene = video?.scenes[index];

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (active && isPlaying) {
      audio.play().catch((e) => {
        if (e.name !== "AbortError") setIsPlaying(false);
      });
    } else {
      audio.pause();
    }
  }, [video, index, isPlaying, active]);

  useEffect(() => {
    return () => video?.audio.forEach((url) => URL.revokeObjectURL(url));
  }, [video]);

  function goTo(i) {
    setIndex(i);
    setProgress(0);
    setFinished(false);
  }

  async function createVideo() {
    if (status) return;
    if (topic.trim().length < 2) {
      setError("Type a topic with at least 2 characters.");
      return;
    }
    setError("");
    setVideo(null);
    setIsPlaying(false);
    setStatus("Writing script...");
    try {
      const res = await post("/video-script", { topic, language });
      const script = await res.json();

      setStatus("Making voice...");
      const audio = [];
      for (const s of script.scenes) {
        const speech = await post("/speak", { text: s.narration, language });
        audio.push(URL.createObjectURL(await speech.blob()));
      }

      setVideo({ scenes: script.scenes, audio, language });
      goTo(0);
      setIsPlaying(true);
    } catch (e) {
      setError(
        e.message === "server"
          ? "Could not create the video. Please try again."
          : "Cannot reach the backend. Is it running?"
      );
    } finally {
      setStatus("");
    }
  }

  function handleEnded() {
    if (index < count - 1) {
      goTo(index + 1);
    } else {
      setProgress(1);
      setIsPlaying(false);
      setFinished(true);
    }
  }

  function togglePlay() {
    if (finished) {
      goTo(0);
      setIsPlaying(true);
    } else {
      setIsPlaying(!isPlaying);
    }
  }

  return (
    <div style={{ maxWidth: 800, margin: "0 auto", padding: 16, color: "white" }}>
      <style>{`@keyframes fadeIn {
        from { opacity: 0; transform: translateY(12px); }
        to { opacity: 1; transform: none; }
      }`}</style>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <input
          value={topic}
          maxLength={300}
          onChange={(e) => setTopic(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && createVideo()}
          placeholder="What should I explain?"
          style={{ ...field, flex: 1, minWidth: 200 }}
        />
        <select value={language} onChange={(e) => setLanguage(e.target.value)} style={field}>
          {LANGUAGES.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select> 
        <MicButton onText={setTopic} />
        <button onClick={createVideo} disabled={!!status} style={button}>
          {status || "Create video"}
        </button>
      </div>

      {error && <p style={{ color: "#f87171" }}>{error}</p>}

      {scene && (
        <>
          {language !== video.language && (
            <p style={{ color: "#fbbf24" }}>Click Create video to hear it in {language}.</p>
          )}

          <audio
            ref={audioRef}
            src={video.audio[index]}
            onEnded={handleEnded}
            onTimeUpdate={(e) => {
              const { currentTime, duration } = e.currentTarget;
              if (duration > 0) setProgress(Math.min(currentTime / duration, 1));
            }}
          />

          <div
            className="scene-card"
            key={index}
            style={{
              marginTop: 16,
              padding: 24,
              minHeight: 280,
              borderRadius: 16,
              textAlign: "center",
              background: "linear-gradient(135deg, #1e293b, #312e81)",
              animation: "fadeIn 0.6s ease",
            }}
          >
            <div style={{ fontSize: 72 }}>{scene.emoji}</div>
            <h2>{scene.title}</h2>
            {scene.screen_text.map((line, i) => (
              <p key={i} style={{ fontSize: 18, margin: 8 }}>{line}</p>
            ))}
          </div>

          <p style={{ textAlign: "center", color: "#cbd5e1", lineHeight: 1.6 }}>
            {scene.narration}
          </p>

          <div style={{ height: 6, borderRadius: 3, background: "#334155" }}>
            <div
              style={{
                height: "100%",
                borderRadius: 3,
                background: "#38bdf8",
                width: `${((index + progress) / count) * 100}%`,
              }}
            />
          </div>

          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 8, marginTop: 12 }}>
            <button onClick={() => goTo(index - 1)} disabled={index === 0} style={button}>
              Previous
            </button>
            <button onClick={togglePlay} style={button}>
              {finished ? "Replay" : isPlaying ? "Pause" : "Play"}
            </button>
            <button onClick={() => goTo(index + 1)} disabled={index === count - 1} style={button}>
              Next
            </button>
            <span>{index + 1} / {count}</span>
          </div>
        </>
      )}
    </div>
  );
}