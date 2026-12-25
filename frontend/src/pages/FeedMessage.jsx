import { RefreshCw } from "lucide-react";
export function Message({ feed, children }) {
  if (feed.error && !feed.data)
    return (
      <div className="ct-empty" role="alert">
        Data is temporarily unavailable.{" "}
        <button onClick={feed.retry}>Retry</button>
      </div>
    );
  if (!feed.data)
    return (
      <div className="ct-empty" role="status">
        <RefreshCw className="animate-spin" size={18} /> Loading scores…
      </div>
    );
  return (
    <>
      {(feed.error || feed.data.stale) && (
        <p className="ct-alert">
          Showing the last available scores.{" "}
          <button onClick={feed.retry}>Retry</button>
        </p>
      )}
      {children}
    </>
  );
}
