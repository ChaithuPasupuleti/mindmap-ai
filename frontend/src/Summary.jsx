import { useState } from "react";
import { api } from "./api.js";

const TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
const LANGUAGES = ["English", "Hindi", "Telugu", "Tamil", "Kannada"];
const field = { padding: 10 };

function toBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function Summary() {
  const [file, setFile] = useState(null);
  const [length, setLength] = useState("Short");
  const [language, setLanguage] = useState("English");
  const [instruction, setInstruction] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function choose(e) {
    const chosen = e.target.files[0] ?? null;
    setResult(null);
    setError("");
    if (chosen && !TYPES.includes(chosen.type)) {
      setError("Choose a PDF, PNG, JPG or WEBP file.");
      setFile(null);
    } else if (chosen && chosen.size > 8 * 1024 * 1024) {
      setError("The file must be smaller than 8 MB.");
      setFile(null);
    } else {
      setFile(chosen);
    }
  }

  async function summarize() {
    if (!file || loading) return;
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const data = await toBase64(file);
      const res = await api("/summarize", "POST", {
        mime: file.type,
        data,
        length,
        language,
        instruction,
      });
      setResult(await res.json());
    } catch {
      setError("Could not summarize the file. Please try again.");
    }
    setLoading(false);
  }

  return (
    <div style={{ maxWidth: 800, margin: "0 auto", padding: 16 }}>
      <input type="file" accept={TYPES.join(",")} onChange={choose} style={{ ...field, width: "100%" }} />

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
        <select value={length} onChange={(e) => setLength(e.target.value)} style={field}>
          <option>Short</option>
          <option>Medium</option>
          <option>Detailed</option>
        </select>
        <select value={language} onChange={(e) => setLanguage(e.target.value)} style={field}>
          {LANGUAGES.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <input
          value={instruction}
          maxLength={300}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder="Anything specific? (optional)"
          style={{ ...field, flex: 1, minWidth: 200 }}
        />
        <button onClick={summarize} disabled={!file || loading} style={{ padding: "10px 20px", border: "none" }}>
          {loading ? "Reading..." : "Summarize"}
        </button>
      </div>

      {error && <p style={{ color: "#f87171" }}>{error}</p>}

      {result && (
        <div className="scene-card" style={{ marginTop: 16, padding: 20, borderRadius: 16 }}>
          <h2 style={{ marginTop: 0 }}>{result.title}</h2>
          <ul>
            {result.points.map((point, i) => (
              <li key={i} style={{ marginBottom: 8, lineHeight: 1.6 }}>{point}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}