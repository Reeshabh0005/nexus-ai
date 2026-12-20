import { useEffect, useState } from "react";

export const API = import.meta.env.VITE_API_URL || "http://localhost:3001";

export async function health() {
  const r = await fetch(`${API}/api/health`);
  if (!r.ok) throw new Error("offline");
  return r.json();
}

export async function analyze(payload) {
  let res;
  try {
    res = await fetch(`${API}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error("Cannot reach the NEXUS server. Make sure it is running on port 3001.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data.result;
}

export const uid = () =>
  (globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2));

const KEY = "nexus-history-v1";

export function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || [];
  } catch {
    return [];
  }
}

export function saveHistory(entry) {
  const list = [entry, ...loadHistory()].slice(0, 50);
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {}
  window.dispatchEvent(new Event("nexus-history"));
}

export function clearHistory() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
  window.dispatchEvent(new Event("nexus-history"));
}

export function useHistory() {
  const [h, setH] = useState(loadHistory);
  useEffect(() => {
    const f = () => setH(loadHistory());
    window.addEventListener("nexus-history", f);
    return () => window.removeEventListener("nexus-history", f);
  }, []);
  return h;
}