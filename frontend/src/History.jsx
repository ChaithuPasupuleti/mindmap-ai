import { useEffect, useState } from "react";
import { api } from "./api.js";

export default function History({ active, onOpen }) {
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!active) return;
    api("/history")
      .then((res) => res.json())
      .then((data) => {
        setItems(data);
        setError("");
      })
      .catch(() => setError("Could not load history. Is the backend running?"));
  }, [active]);

  async function open(id) {
    try {
      const res = await api(`/history/${id}`);
      onOpen(await res.json());
      setError("");
    } catch {
      setError("Could not open that item.");
    }
  }

  async function remove(id) {
    if (!window.confirm("Delete this item?")) return;
    try {
      await api(`/history/${id}`, "DELETE");
      setItems((prev) => prev.filter((item) => item.id !== id));
      setError("");
    } catch {
      setError("Could not delete that item.");
    }
  }

  return (
    <div style={{ maxWidth: 800, margin: "0 auto", padding: 16 }}>
      {error && <p style={{ color: "#f87171" }}>{error}</p>}
      {!error && items.length === 0 && <p>Nothing saved yet.</p>}
      {items.map((item) => (
        <div
          key={item.id}
          className="scene-card"
          style={{ display: "flex", alignItems: "center", gap: 8, padding: 12, marginBottom: 10, borderRadius: 12 }}
        >
          <div style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
          <strong>{item.kind === "map" ? "🗺️" : "🎬"} {item.topic}{item.language ? ` (${item.language})` : ""}</strong>
            <div style={{ fontSize: 12, color: "#94a3b8" }}>{new Date(item.created_at.replace(" ", "T") + "Z").toLocaleString()}</div>
          </div>
          <button onClick={() => open(item.id)} style={{ padding: "8px 14px", border: "none" }}>
            Open
          </button>
          <button onClick={() => remove(item.id)} style={{ padding: "8px 14px", border: "none" }}>
            Delete
          </button>
        </div>
      ))}
    </div>
  );
}