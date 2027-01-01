import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import VideoPlayer from "./VideoPlayer.jsx";
import History from "./History.jsx";
import Summary from "./Summary.jsx";

function Root() {
  const [tab, setTab] = useState("map");
  const [openedMap, setOpenedMap] = useState(null);
  const [openedVideo, setOpenedVideo] = useState(null);

  function openItem(item) {
    const opened = { ...item, openedAt: Date.now() };
    if (item.kind === "map") {
      setOpenedMap(opened);
      setTab("map");
    } else {
      setOpenedVideo(opened);
      setTab("video");
    }
  }

  const tabButton = (name, label) => (
    <button className={tab === name ? "tab on" : "tab"} onClick={() => setTab(name)}>
      {label}
    </button>
  );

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
      <header className="topbar">
        <h1 className="brand">MindMap AI</h1>
        <nav style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {tabButton("map", "Mind Map")}
          {tabButton("video", "Video")}
          {tabButton("summary", "Summarize")}
          {tabButton("history", "History")}
        </nav>
      </header>
      <div style={{ flex: 1, position: "relative", overflow: "hidden" }}>
        <div style={panel("map")} inert={tab !== "map"}>
          <App key={openedMap?.openedAt ?? "new"} saved={openedMap} />
        </div>
        <div style={panel("video")} inert={tab !== "video"}>
          <VideoPlayer
            key={openedVideo?.openedAt ?? "new"}
            saved={openedVideo}
            active={tab === "video"}
          />
        </div>
        <div style={panel("summary")} inert={tab !== "summary"}>
          <Summary />
        </div>
        <div style={panel("history")} inert={tab !== "history"}>
          <History active={tab === "history"} onOpen={openItem} />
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