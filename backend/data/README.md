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
