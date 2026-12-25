import { useEffect, useState } from "react";

const SCENE_MS = 7000;
const LANGUAGES = ["English", "Hindi", "Telugu", "Tamil", "Kannada"];

const field = { padding: 10, borderRadius: 8, border: "none" };
const button = { ...field, padding: "10px 20px", cursor: "pointer" };

export default function VideoPlayer({ active }) {
  const [topic, setTopic] = useState("");
  const [language, setLanguage] = useState("English");
  const [script, setScript] = useState(null);
  const [time, setTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const count = script ? script.scenes.length : 0;
  const total = count * SCENE_MS;
  const index = script ? Math.min(Math.floor(time / SCENE_MS), count - 1) : 0;
  const scene = script?.scenes[index];
  const finished = total > 0 && time >= total;
  const running = active && isPlaying && !finished;

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(
      () => setTime((t) => Math.min(t + 100, total)),
      100
    );
    return () => clearInterval(timer);
  }, [running, total]);

  async function createVideo() {
    if (loading) return;
    if (topic.trim().length < 2) {
      setError("Type a topic with at least 2 characters.");
      return;
    }
    setLoading(true);
    setError("");
    setScript(null);
    setIsPlaying(false);
    try {
      const res = await fetch("http://127.0.0.1:8000/video-script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, language }),
      });
      if (res.ok) {
        setScript(await res.json());
        setTime(0);
        setIsPlaying(true);
      } else {
        setError("Could not create the video. Please try again.");
      }
    } catch {
      setError("Cannot reach the backend. Is it running?");
    }
    setLoading(false);
  }

  function togglePlay() {
    if (finished) {
      setTime(0);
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
        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          style={field}
        >
          {LANGUAGES.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <button onClick={createVideo} disabled={loading} style={button}>
          {loading ? "Writing..." : "Create video"}
        </button>
      </div>

      {error && <p style={{ color: "#f87171" }}>{error}</p>}

      {scene && (
        <>
          <div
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
                width: `${(time / total) * 100}%`,
              }}
            />
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              gap: 8,
              marginTop: 12,
            }}
          >
            <button
              onClick={() => setTime((index - 1) * SCENE_MS)}
              disabled={index === 0}
              style={button}
            >
              Previous
            </button>
            <button onClick={togglePlay} style={button}>
              {finished ? "Replay" : isPlaying ? "Pause" : "Play"}
            </button>
            <button
              onClick={() => setTime((index + 1) * SCENE_MS)}
              disabled={index === count - 1}
              style={button}
            >
              Next
            </button>
            <span>{index + 1} / {count}</span>
          </div>
        </>
      )}
    </div>
  );
}