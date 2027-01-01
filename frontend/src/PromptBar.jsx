import { useEffect, useRef, useState } from "react";

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

const CSS = `
.promptbar { flex: 1 1 100%; min-width: 0; display: flex; align-items: center; gap: 6px;
  padding: 6px 8px 6px 14px; border-radius: 26px; background: rgba(255,255,255,0.07);
  border: 1px solid rgba(255,255,255,0.18); }
.promptbar:focus-within { border-color: #818cf8; }
.promptbar input { flex: 1; min-width: 0; padding: 8px 0; background: transparent;
  border: none !important; outline: none; }
.promptbar input:focus { outline: none; }
.promptbar button.pb { flex: none; width: 40px; height: 40px; padding: 0; border: none;
  display: grid; place-items: center; border-radius: 50% !important; cursor: pointer; }
.promptbar button.pb-mic { background: transparent; }
.promptbar button.pb-mic.on { background: rgba(248,113,113,0.3); }
.promptbar button.pb-send { background: #c8643c; }
.wave { display: flex; align-items: center; gap: 3px; height: 24px; }
.wave i { width: 3px; height: 100%; border-radius: 2px; background: #f87171;
  animation: wave 0.9s ease-in-out infinite; }
.wave i:nth-child(2) { animation-delay: 0.15s; }
.wave i:nth-child(3) { animation-delay: 0.3s; }
.wave i:nth-child(4) { animation-delay: 0.45s; }
.wave i:nth-child(5) { animation-delay: 0.6s; }
@keyframes wave { 0%, 100% { transform: scaleY(0.25); } 50% { transform: scaleY(1); } }
`;

export default function PromptBar({ value, onChange, onSubmit, busy, placeholder }) {
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState("");
  const recognitionRef = useRef(null);

  useEffect(() => () => recognitionRef.current?.abort(), []);

  function toggleMic() {
    if (listening) {
      recognitionRef.current.stop();
      return;
    }
    const recognition = new Recognition();
    recognition.lang = "en-IN";
    recognition.interimResults = true; // show words while you speak
    recognition.onresult = (e) => {
      const words = Array.from(e.results, (r) => r[0].transcript).join("");
      onChange(words.slice(0, 300));
    };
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

  function submit() {
    recognitionRef.current?.abort();
    onSubmit();
  }

  return (
    <>
      <style>{CSS}</style>
      <div className="promptbar">
        <input
          value={value}
          maxLength={300}
          placeholder={listening ? "Listening..." : placeholder}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
        />
        {listening && (
          <span className="wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>
        )}
        {Recognition && (
          <button type="button" className={listening ? "pb pb-mic on" : "pb pb-mic"}
            onClick={toggleMic} aria-label={listening ? "Stop listening" : "Speak"}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2" strokeLinecap="round">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
            </svg>
          </button>
        )}
        <button type="button" className="pb pb-send" onClick={submit}
          disabled={busy || !value.trim()} aria-label="Send">
          {busy ? "…" : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 19V5M6 11l6-6 6 6" />
            </svg>
          )}
        </button>
      </div>
      {message && <div style={{ width: "100%", color: "#fbbf24" }}>{message}</div>}
    </>
  );
}