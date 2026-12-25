import { useEffect, useState } from "react";
import { API_BASE_URL } from "../services/api";
export function useFeed(path) {
  const [state, set] = useState({});
  const [seed, change] = useState(0);
  useEffect(() => {
    if (path === null) return;
    let timer,
      stopped = false;
    const controller = new AbortController();
    async function update() {
      try {
        const response = await fetch(API_BASE_URL + "/api/cricket" + path, {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(35000),
          ]),
        });
        const result = await response.json();
        if (!result.success || (path === "" && !result.matches?.length))
          throw Error();
        if (!stopped) {
          set({ path, data: result });
          if (path === "" && !result.stale) {
            try {
              sessionStorage.setItem("ct-last-scores", JSON.stringify(result));
            } catch {
              /* Optional cache. */
            }
          }
        }
      } catch {
        if (!stopped)
          set((old) => ({
            path,
            data:
              (old.path === path && old.data) ||
              (path === "" ? lastScores() : null),
            error: true,
          }));
      }
      if (!stopped && !/^\/(player|players|bio)\b/.test(path))
        timer = setTimeout(
          update,
          path.startsWith("/rankings/") ? 3600000 : 45000,
        );
    }
    update();
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [path, seed]);
  return {
    ...(state.path === path ? state : {}),
    retry: () => change((n) => n + 1),
  };
}

function lastScores() {
  try {
    const last = JSON.parse(sessionStorage.getItem("ct-last-scores"));
    if (last?.matches?.length && Date.now() - last.updated < 600000)
      return last;
  } catch {
    /* Browser storage can be disabled. */
  }
  return null;
}
