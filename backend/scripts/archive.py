"""Build the offline player index from Cricsheet's all_json.zip and people.csv.

Run with Python 3.10+. See data/README.md for attribution and coverage.
"""
import csv
import gzip
import json
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

OUTPUT = Path(__file__).resolve().parents[1] / "data"
CREDIT = "Contains information from Cricsheet (https://cricsheet.org/) made available under the ODC Attribution License v1.0 (https://opendatacommons.org/licenses/by/1-0/)."
BOWLER_WICKETS = {"bowled", "caught", "caught and bowled", "lbw", "stumped", "hit wicket"}


def performance(game):
    # Include players who neither batted nor bowled. Super overs are tiebreakers.
    figures = {p: dict(matches=1, runs=0, balls=0, outs=0, fours=0, sixes=0,
                       wickets=0, conceded=0, deliveries=0, catches=0, stumpings=0)
               for team in game["info"]["players"].values() for p in team}
    for innings in game["innings"]:
        if innings.get("super_over"):
            continue
        for over in innings.get("overs", []):
            for ball in over["deliveries"]:
                extras = ball.get("extras", {})
                bat = figures.get(ball["batter"])
                bowl = figures.get(ball["bowler"])
                runs = ball["runs"]["batter"]
                if bat:
                    bat["runs"] += runs
                    bat["balls"] += "wides" not in extras
                    if not ball["runs"].get("non_boundary"):
                        bat["fours"] += runs == 4
                        bat["sixes"] += runs == 6
                if bowl:
                    bowl["conceded"] += runs + extras.get("wides", 0) + extras.get("noballs", 0)
                    bowl["deliveries"] += "wides" not in extras and "noballs" not in extras
                for wicket in ball.get("wickets", []):
                    kind = wicket["kind"]
                    out = figures.get(wicket["player_out"])
                    if out and kind not in {"retired hurt", "retired not out"}:
                        out["outs"] += 1
                    if bowl and kind in BOWLER_WICKETS:
                        bowl["wickets"] += 1
                    if bowl and kind == "caught and bowled":
                        bowl["catches"] += 1
                    if kind in {"caught", "stumped"}:
                        for f in wicket.get("fielders", []):
                            if f.get("name") in figures and not f.get("substitute"):
                                figures[f["name"]]["catches" if kind == "caught" else "stumpings"] += 1
    return figures


def write(name, value):
    data = json.dumps(dict(credit=CREDIT, **value), separators=(",", ":")).encode()
    (OUTPUT / name).write_bytes(gzip.compress(data, compresslevel=6, mtime=0))


def build(archive, register):
    with open(register, encoding="utf-8-sig") as csvfile:
        ids = {p["identifier"]: p["key_cricinfo"] for p in csv.DictReader(csvfile)
               if p["key_cricinfo"].isdigit()}
    careers, games = {}, {}
    last, count = "", 0
    with zipfile.ZipFile(archive) as source:
        for key in sorted(source.namelist()):
            if not key.endswith(".json"):
                continue
            game = json.loads(source.read(key))
            info = game["info"]
            if not info.get("players") or not any(i.get("overs") for i in game.get("innings", [])):
                continue
            date = info["dates"][-1]
            last = max(date, last)
            count += 1
            rows = []
            scores = performance(game)
            fmt = info["match_type"]
            if fmt == "T20" and info.get("team_type") == "international":
                fmt = "T20I"
            for team, names in info["players"].items():
                for name in names:
                    pid = ids.get(info["registry"]["people"].get(name))
                    if not pid:
                        continue
                    player = careers.setdefault(pid, dict(name=name, first=date, last=date, formats={}))
                    player["first"] = min(player["first"], date)
                    if date >= player["last"]:
                        player.update(name=name, last=date)
                    totals = player["formats"].setdefault(fmt, defaultdict(int))
                    for field, value in scores[name].items():
                        totals[field] += value
                    rows.append(dict(id=pid, team=team, **scores[name]))
            # Recent tournament tables can be built without making a request per game.
            if date >= "2023-01-01" and len(rows) == len(scores):
                games[key[:-5]] = rows
    if count < 10000 or len(careers) < 5000:
        raise ValueError("Incomplete Cricsheet downloads")
    write("careers.json.gz", dict(through=last, players=careers, matches=count))
    write("matches.json.gz", dict(games=games))
    print(last, count, "matches,", len(careers), "players,", len(games), "indexed scorecards")


if __name__ == "__main__":
    build(*sys.argv[1:])
