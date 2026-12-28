export const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function getClientId() {
  let id = localStorage.getItem("mindmapClientId");
  if (!id) {
    id = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem("mindmapClientId", id);
  }
  return id;
}

const CLIENT_ID = getClientId();

export async function api(path, method = "GET", body) {
  const headers = { "X-Client-Id": CLIENT_ID };
  if (body) headers["Content-Type"] = "application/json";
  const res = await fetch(API + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error("server");
  return res;
}