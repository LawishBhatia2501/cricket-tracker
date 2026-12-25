import { RefreshCw } from "lucide-react";
export function Message({ feed, children, subject = "scores" }) {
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
        <RefreshCw className="animate-spin" size={18} /> Loading {subject}…
      </div>
    );
  return (
    <>
      {(feed.error || feed.data.stale) && (
        <p className="ct-alert">
          Showing the last available {subject}.{" "}
          <button onClick={feed.retry}>Retry</button>
        </p>
      )}
      {children}
    </>
  );
}
