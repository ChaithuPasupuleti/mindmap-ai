import { useEffect, useRef, useState } from "react";
import MicButton from "./MicButton.jsx";
import DownloadButton from "./DownloadButton.jsx";
import SceneStage from "./SceneStage.jsx";
import { api } from "./api.js";

const LANGUAGES = ["English", "Hindi", "Telugu", "Tamil", "Kannada"];
const SPEEDS = [1, 1.25, 1.5];

const field = { padding: 10 };
const button = { padding: "10px 20px", border: "none", cursor: "pointer" };

async function makeAudio(scenes, language) {
  const audio = [];
  for (const s of scenes) {
    const res = await api("/speak", "POST", { text: s.narration, language });
    audio.push(URL.createObjectURL(await res.blob()));
  }
  return audio;
}

export default function VideoPlayer({ active, saved }) {
  const [topic, setTopic] = useState(saved?.topic ?? "");
  const [language, setLanguage] = useState(saved?.data.language ?? "English");
  const [speed, setSpeed] = useState(1.25);
  const [detail, setDetail] = useState("Simple");
  const [video, setVideo] = useState(null);
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [finished, setFinished] = useState(false);
  const [status, setStatus] = useState(saved ? "Making voice..." : "");
  const [error, setError] = useState("");
  const audioRef = useRef(null);

  const count = video ? video.scenes.length : 0;
  const scene = video?.scenes[index];

  // Reopen a saved video without calling Gemini again
  useEffect(() => {
    if (!saved) return;
    let cancelled = false;
    const { scenes, language: savedLanguage } = saved.data;
    makeAudio(scenes, savedLanguage)
      .then((audio) => {
        if (cancelled) {
          audio.forEach((url) => URL.revokeObjectURL(url));
          return;
        }
        setVideo({ scenes, audio, language: savedLanguage });
        setIsPlaying(true);
        setStatus("");
      })
      .catch(() => {
        if (cancelled) return;
        setError("Could not create the voice. Is the backend running?");
        setStatus("");
      });
    return () => {
      cancelled = true;
    };
  }, [saved]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = speed;
    if (active && isPlaying) {
      audio.play().catch((e) => {
        if (e.name !== "AbortError") setIsPlaying(false);
      });
    } else {
      audio.pause();
    }
  }, [video, index, isPlaying, active, speed]);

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
      const res = await api("/video-script", "POST", { topic, language, detail });
      const { scenes } = await res.json();

      setStatus("Making voice...");
      const audio = await makeAudio(scenes, language);
      setVideo({ scenes, audio, language, topic });
      goTo(0);
      setIsPlaying(true);

      try {
        await api("/history", "POST", { kind: "video", topic, data: { scenes, language } });
      } catch {
        setError("Video created, but it could not be saved.");
      }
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

  async function changeLanguage(lang) {
    setLanguage(lang);
    if (!video || status) return;
    const wasPlaying = isPlaying;
    const title = video.topic ?? topic;
    const savedLangs = video.savedLangs ?? [video.language];
    setError("");
    setIsPlaying(false);
    setStatus("Translating...");
    try {
      const res = await api("/translate", "POST", {
        language: lang,
        texts: video.scenes.map((s) => s.narration),
      });
      const { texts } = await res.json();
      const scenes = video.scenes.map((s, i) => ({ ...s, narration: texts[i] }));

      setStatus("Making voice...");
      const audio = await makeAudio(scenes, lang);

      let nextSaved = savedLangs;
      if (!savedLangs.includes(lang)) {
        try {
          await api("/history", "POST", { kind: "video", topic: title, data: { scenes, language: lang } });
          nextSaved = [...savedLangs, lang];
        } catch {
          setError("Translated, but it could not be saved.");
        }
      }

      setVideo({ scenes, audio, language: lang, topic: title, savedLangs: nextSaved });
      setProgress(0);
      setFinished(false);
      setIsPlaying(wasPlaying);
    } catch {
      setError("Could not change the language. Please try again.");
      setLanguage(video.language);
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
    <div style={{ maxWidth: 800, margin: "0 auto", padding: 16 }}>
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
          disabled={!!status}
          onChange={(e) => changeLanguage(e.target.value)}
          style={field}
        >
          {LANGUAGES.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <select value={detail} onChange={(e) => setDetail(e.target.value)} style={field}>
          <option value="Simple">Simple</option>
          <option value="Detailed">Detailed</option>
        </select>
        <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} style={field}>
          {SPEEDS.map((s) => (
            <option key={s} value={s}>{s}x speed</option>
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
            <SceneStage scene={scene} progress={progress} playing={isPlaying && active} />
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

          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: 8, marginTop: 12 }}>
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
            <DownloadButton video={{ ...video, speed }} title={topic} />
          </div>
        </>
      )}
    </div>
  );
}