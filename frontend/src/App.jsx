import { useState, useMemo } from "react";
import { ReactFlow, Background, Controls, Position } from "@xyflow/react";
import dagre from "@dagrejs/dagre";
import "@xyflow/react/dist/style.css";
import MicButton from "./MicButton.jsx";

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
          border: expanded.includes(n.id)
            ? "1px solid #4ade80"
            : "1px solid #38bdf8",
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

export default function App() {
  const [topic, setTopic] = useState("");
  const [mainTopic, setMainTopic] = useState("");
  const [raw, setRaw] = useState({ nodes: [], edges: [] });
  const [expanded, setExpanded] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const graph = useMemo(
    () => layout(raw.nodes, raw.edges, expanded),
    [raw, expanded]
  );

  async function generate() {
    if (!topic.trim()) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("http://127.0.0.1:8000/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic }),
      });
      if (!res.ok) throw new Error("Server error");
      const data = await res.json();
      setRaw({ nodes: data.nodes, edges: data.edges });
      setMainTopic(topic);
      setExpanded([]);
    } catch (e) {
      setError("Something went wrong. Is the backend running?");
    }
    setLoading(false);
  }

  async function expandNode(id, label) {
    if (expanded.includes(id) || loading) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("http://127.0.0.1:8000/expand", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: mainTopic, label }),
      });
      if (!res.ok) throw new Error("Server error");
      const data = await res.json();

      setRaw((prev) => {
        const start = prev.nodes.length;
        const newNodes = data.children.map((c, i) => ({
          id: `n${start + i + 1}`,
          label: c,
        }));
        const newEdges = newNodes.map((n) => ({ source: id, target: n.id }));
        return {
          nodes: [...prev.nodes, ...newNodes],
          edges: [...prev.edges, ...newEdges],
        };
      });
      setExpanded((prev) => [...prev, id]);
    } catch (e) {
      setError("Could not expand that node. Try again.");
    }
    setLoading(false);
  }

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <div style={{ padding: 16, display: "flex", gap: 8 }}>
        <input
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && generate()}
          placeholder="Type a topic..."
          style={{ flex: 1, padding: 10, borderRadius: 8, border: "none" }}
        />
                <MicButton onText={setTopic} />
        <button
          onClick={generate}
          disabled={loading}
          style={{ padding: "10px 20px", borderRadius: 8, border: "none" }}
        >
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