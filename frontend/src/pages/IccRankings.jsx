import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronRight, Trophy } from "lucide-react";
import { Message } from "./FeedMessage";
import { useFeed } from "./useFeed";

const roles = {
  batting: "Batters",
  bowling: "Bowlers",
  "all-rounder": "All-rounders",
};
const formats = { test: "Tests", odi: "ODIs", t20i: "T20Is" };
const defaults = { division: "men", role: "batting", format: "test" };

function choices(params) {
  const division = params.get("division") === "women" ? "women" : "men";
  const role = params.get("role");
  const format = params.get("format");
  return {
    division,
    role: Object.hasOwn(roles, role) ? role : "batting",
    format: ["odi", "t20i"].includes(format)
      ? format
      : division === "men"
        ? "test"
        : "odi",
  };
}

export function IccRankings({ compact = false }) {
  const [params, update] = useSearchParams();
  const [local, setLocal] = useState(defaults);
  const selection = compact ? local : choices(params);
  const { division, role, format } = selection;
  const feed = useFeed("/rankings/" + division + "/" + role);
  const players = feed.data?.formats?.[format] || [];
  const Heading = compact ? "h2" : "h1";
  function change(key, value) {
    const next = { ...selection, [key]: value };
    if (next.division === "women" && next.format === "test")
      next.format = "odi";
    if (compact) setLocal(next);
    else update(next, { replace: true });
  }
  return (
    <section
      className={"ct-panel ct-icc" + (compact ? " ct-icc-preview" : "")}
      aria-label="ICC player rankings"
    >
      <div className="ct-line">
        <Heading>
          <Trophy size={20} />
          ICC rankings
        </Heading>
        <select
          className="ct-select"
          aria-label="Rankings division"
          value={division}
          onChange={(e) => change("division", e.target.value)}
        >
          <option value="men">Men</option>
          <option value="women">Women</option>
        </select>
      </div>
      <div
        className="ct-icc-formats"
        role="group"
        aria-label="International format"
      >
        {Object.entries(formats).map(
          ([key, label]) =>
            (key !== "test" || division === "men") && (
              <button
                key={key}
                aria-pressed={format === key}
                onClick={() => change("format", key)}
              >
                {label}
              </button>
            ),
        )}
      </div>
      <div className="ct-segment" role="group" aria-label="Player role">
        {Object.entries(roles).map(([key, label]) => (
          <button
            key={key}
            aria-pressed={role === key}
            onClick={() => change("role", key)}
          >
            {label}
          </button>
        ))}
      </div>
      <Message feed={feed} subject="rankings">
        <table
          aria-label={division + " · " + formats[format] + " · " + roles[role]}
        >
          <thead>
            <tr>
              <th>Rank</th>
              <th>Player</th>
              <th>Rating</th>
            </tr>
          </thead>
          <tbody>
            {players
              .filter((p) => !compact || p.rank <= 5)
              .map((p) => (
                <tr key={p.id}>
                  <td>{p.rank}</td>
                  <td>
                    <a
                      href={
                        "https://www.cricbuzz.com/profiles/" +
                        p.id +
                        "/" +
                        p.name
                          .toLowerCase()
                          .normalize("NFD")
                          .replace(/[\u0300-\u036f]/g, "")
                          .replace(/[^a-z0-9]+/g, "-")
                      }
                      target="_blank"
                      rel="noreferrer"
                    >
                      {p.name}
                    </a>
                    <small>{p.country}</small>
                  </td>
                  <td>{p.rating}</td>
                </tr>
              ))}
          </tbody>
        </table>
        <div className="ct-line ct-icc-credit">
          <small>
            <a href={feed.data?.source} target="_blank" rel="noreferrer">
              Cricbuzz
            </a>{" "}
            · {feed.data?.stale || feed.error ? "Saved" : "Checked"}{" "}
            {new Date(feed.data?.updated).toLocaleDateString([], {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </small>
          {compact ? (
            <Link to={"/rankings?" + new URLSearchParams(selection)}>
              Top 10 <ChevronRight size={14} />
            </Link>
          ) : (
            <Link to="/leaders">
              Match leaders <ChevronRight size={14} />
            </Link>
          )}
        </div>
      </Message>
    </section>
  );
}
