import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import VideoPlayer from "./VideoPlayer.jsx";

function Root() {
  const [tab, setTab] = useState("map");

  const tabStyle = (name) => ({
    padding: "8px 20px",
    borderRadius: 8,
    border: "none",
    cursor: "pointer",
    color: "white",
    background: tab === name ? "#2563eb" : "#1e293b",
  });

  const panel = (name) => ({
    position: "absolute",
    top: 0,
    bottom: 0,
    width: "100%",
    left: tab === name ? 0 : "-300%",
    overflow: "auto",
  });

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", gap: 8, padding: "8px 16px 0" }}>
        <button style={tabStyle("map")} onClick={() => setTab("map")}>
          Mind Map
        </button>
        <button style={tabStyle("video")} onClick={() => setTab("video")}>
          Video
        </button>
      </div>
      <div style={{ flex: 1, position: "relative", overflow: "hidden" }}>
        <div style={panel("map")} inert={tab !== "map"}>
          <App />
        </div>
        <div style={panel("video")} inert={tab !== "video"}>
          <VideoPlayer active={tab === "video"} />
        </div>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Root />
  </StrictMode>
);