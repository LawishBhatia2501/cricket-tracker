import { API_BASE_URL } from "./api";

// Scoring changes are serialized. Never replay a write after network loss.
export function createMatchSocket(token) {
  const listeners = new Map();
  let closed = false,
    revision,
    matchId,
    polling = false;
  let queue = Promise.resolve();
  const notify = (name, data) => {
    if (!closed) listeners.get(name)?.forEach((fn) => fn(data));
  };
  async function send(event, payload) {
    if (closed) return;
    try {
      const response = await fetch(API_BASE_URL + "/api/events", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({ event, payload, revision }),
        signal: AbortSignal.timeout(15000),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "Match unavailable");
      revision = body.revision;
      for (const { name, data } of body.events) notify(name, data);
    } catch (error) {
      revision = undefined;
      notify("matchError", { message: error.message });
      notify("connect_error", error);
    }
  }
  const tick = () => {
    if (document.hidden || closed || polling) return;

    if (!matchId) return;
    polling = true;
    queue = queue
      .then(() => send("joinMatch", { matchId }))
      .finally(() => {
        polling = false;
      });
  };
  const timer = setInterval(tick, 5000);
  document.addEventListener("visibilitychange", tick);
  const connection = {
    connected: false,
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
      return connection;
    },
    off(event, fn) {
      if (fn) listeners.get(event)?.delete(fn);
      else listeners.delete(event);
      return connection;
    },
    emit(event, payload) {
      if (event === "joinMatch" || event === "join_match")
        matchId = payload.matchId || payload;
      queue = queue.then(() => send(event, payload));
    },
    disconnect() {
      closed = true;
      connection.connected = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      listeners.clear();
    },
  };
  queueMicrotask(() => {
    if (!closed) {
      connection.connected = true;
      notify("connect");
    }
  });
  return connection;
}
