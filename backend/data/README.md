# Player records

Contains information from [Cricsheet](https://cricsheet.org/) made available under the [Open Data Commons Attribution License v1.0](https://opendatacommons.org/licenses/by/1-0/). The same credit appears inside both generated files.

The two indexes are derived from Cricsheet's JSON deliveries and the people register. Match counts include named players even if they did not bat or bowl. Super overs are excluded. Bowling runs include wides and no-balls and exclude byes and leg byes. The archive covers a subset of the sport. Missing matches, players without an ESPN identifier and [withheld games](https://cricsheet.org/withheld-matches/) can affect totals.

- `careers.json.gz` groups recorded performances by ESPN player ID and format. T20 excludes T20 internationals.
- `matches.json.gz` stores the player lines for games since 2023 with complete ID mappings. The tournament endpoint supplements these with ESPN scorecards for newer games and other competitions.

Rebuild both files from the repository root with Python 3.10 or newer. This is an offline snapshot. Live scores and new tournament results refresh independently.

```sh
curl -fL https://cricsheet.org/downloads/all_json.zip -o /tmp/crictrack-matches.zip
curl -fL https://cricsheet.org/register/people.csv -o /tmp/crictrack-people.csv
python3 backend/scripts/archive.py /tmp/crictrack-matches.zip /tmp/crictrack-people.csv
```

## Interest estimates

The [Popular sort](../src/utils/interest.js) uses a separate snapshot of [Wikimedia user pageviews](https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/) for English Wikipedia team and tournament articles. These are worldwide page requests, not unique viewers of cricket broadcasts. The snapshot covers the last 12 complete months at generation time. For renamed pages the generator uses the largest count among known aliases. The scoring function also weights active games with scores, international fixtures, featured events and knockout rounds. Missing titles add no weight. Schedule order breaks ties.

Run `python3 backend/scripts/interest.py` to refresh `interest.json` offline. Update the date range in the match centre disclosure when refreshing the snapshot.

## ICC rankings

`rankings.json` records the top ten places including ties from the [Cricbuzz ICC tables](https://www.cricbuzz.com/cricket-stats/icc-rankings/men/batting) retrieved on 25 December 2026. It covers batting, bowling and all-rounders in each published format. The API prefers a fresh response and uses the dated file only when the source and recent cached data are unavailable. Player IDs here belong to Cricbuzz.

To refresh the backup, fetch the six `/api/cricket/rankings/{men,women}/{batting,bowling,all-rounder}` endpoints. Check that each returned success with no stale flag before replacing its `formats` and `updated` fields in the file. Run `node --test backend/test/rankings.test.js` from the repository root.
