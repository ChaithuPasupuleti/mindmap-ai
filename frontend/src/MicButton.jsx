import { useEffect, useRef, useState } from "react";

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

export default function MicButton({ onText }) {
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState("");
  const recognitionRef = useRef(null);

  useEffect(() => () => recognitionRef.current?.abort(), []);

  if (!Recognition) return null;

  function toggle() {
    if (listening) {
      recognitionRef.current.stop();
      return;
    }
    const recognition = new Recognition();
    recognition.lang = "en-IN";
    recognition.onresult = (e) => onText(e.results[0][0].transcript.slice(0, 300));
    recognition.onerror = (e) => {
      if (e.error === "not-allowed") setMessage("Allow microphone access.");
      else if (e.error === "no-speech") setMessage("I didn't hear anything.");
      else if (e.error !== "aborted") setMessage("Voice input failed.");
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setMessage("");
    recognition.start();
    setListening(true);
  }

  return (
    <>
      <button type="button" onClick={toggle} style={{ padding: "10px 16px", border: "none" }}>
        {listening ? "⏹ Stop" : "🎤 Speak"}
      </button>
      {message && (
        <span style={{ alignSelf: "center", color: "#fbbf24" }}>{message}</span>
      )}
    </>
  );
}