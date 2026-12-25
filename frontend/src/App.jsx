import { useState, useMemo } from "react";
import { ReactFlow, Background, Controls, Position } from "@xyflow/react";
import dagre from "@dagrejs/dagre";
import "@xyflow/react/dist/style.css";
import MicButton from "./MicButton.jsx";
import { api } from "./api.js";

function layout(nodes, edges, expanded) {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: "LR" });
  nodes.forEach((n) => g.setNode(n.id, { width: 160, height: 44 }));
  edges.forEach((e) => g.setEdge(e.source, e.target));
  dagre.layout(g);

  return {
    nodes: nodes.map((n) => {
      const p = g.node(n.id);
      return {
        id: n.id,
        data: { label: n.label },
        position: { x: p.x - 80, y: p.y - 22 },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        style: {
          background: "#1e293b",
          color: "white",
          border: expanded.includes(n.id) ? "1px solid #4ade80" : "1px solid #38bdf8",
          borderRadius: 10,
          width: 160,
          cursor: "pointer",
        },
      };
    }),
    edges: edges.map((e) => ({
      id: `${e.source}-${e.target}`,
      source: e.source,
      target: e.target,
      animated: true,
    })),
  };
}

export default function App({ saved }) {
  const [topic, setTopic] = useState(saved?.topic ?? "");
  const [mainTopic, setMainTopic] = useState(saved?.topic ?? "");
  const [raw, setRaw] = useState(
    saved ? { nodes: saved.data.nodes, edges: saved.data.edges } : { nodes: [], edges: [] }
  );
  const [expanded, setExpanded] = useState(saved?.data.expanded ?? []);
  const [itemId, setItemId] = useState(saved?.id ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const graph = useMemo(() => layout(raw.nodes, raw.edges, expanded), [raw, expanded]);

  async function generate() {
    if (loading || !topic.trim()) return;
    setLoading(true);
    setError("");
    try {
      const res = await api("/generate", "POST", { topic });
      const { nodes, edges } = await res.json();
      if (!Array.isArray(nodes) || !Array.isArray(edges)) throw new Error("server");
      setRaw({ nodes, edges });
      setMainTopic(topic);
      setExpanded([]);
      setItemId(null);
      try {
        const savedRes = await api("/history", "POST", {
          kind: "map",
          topic,
          data: { nodes, edges, expanded: [] },
        });
        setItemId((await savedRes.json()).id);
      } catch {
        setError("Map created, but it could not be saved.");
      }
    } catch {
      setError("Could not create the map. Check the backend and try again.");
    }
    setLoading(false);
  }

  async function expandNode(id, label) {
    if (expanded.includes(id) || loading) return;
    setLoading(true);
    setError("");
    try {
      const res = await api("/expand", "POST", { topic: mainTopic, label });
      const data = await res.json();
      const newNodes = data.children.map((c, i) => ({
        id: `n${raw.nodes.length + i + 1}`,
        label: c,
      }));
      const next = {
        nodes: [...raw.nodes, ...newNodes],
        edges: [...raw.edges, ...newNodes.map((n) => ({ source: id, target: n.id }))],
      };
      const nextExpanded = [...expanded, id];
      setRaw(next);
      setExpanded(nextExpanded);
      if (itemId) {
        api(`/history/${itemId}`, "PUT", { data: { ...next, expanded: nextExpanded } })
          .catch(() => setError("Expanded, but the change was not saved."));
      }
    } catch {
      setError("Could not expand that node. Try again.");
    }
    setLoading(false);
  }

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <div style={{ padding: 16, display: "flex", flexWrap: "wrap", gap: 8 }}>
        <input
          value={topic}
          maxLength={300}
          onChange={(e) => setTopic(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && generate()}
          placeholder="Type a topic..."
          style={{ flex: 1, minWidth: 200, padding: 10 }}
        />
        <MicButton onText={setTopic} />
        <button onClick={generate} disabled={loading} style={{ padding: "10px 20px", border: "none" }}>
          {loading ? "Thinking..." : "Generate"}
        </button>
      </div>
      {error && <p style={{ color: "#f87171", margin: "0 16px" }}>{error}</p>}
      {raw.nodes.length > 0 && (
        <p style={{ color: "#94a3b8", margin: "0 16px" }}>
          Click any box to expand it with sub-topics.
        </p>
      )}
      <div style={{ flex: 1 }}>
        <ReactFlow
          key={raw.nodes.length}
          nodes={graph.nodes}
          edges={graph.edges}
          onNodeClick={(e, node) => expandNode(node.id, node.data.label)}
          fitView
        >
          <Background />
          <Controls />
        </ReactFlow>
      </div>
    </div>
  );
}