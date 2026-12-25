"""Refresh the Popular sort's public interest signals from Wikimedia Pageviews."""
import json
import datetime
import urllib.request
import urllib.parse
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

countries = ("India", "Australia", "England", "Pakistan", "New Zealand", "South Africa",
             "West Indies", "Sri Lanka", "Bangladesh", "Afghanistan", "Zimbabwe",
             "Ireland", "Nepal", "Netherlands", "Scotland", "Canada", "Namibia",
             "Oman", "Thailand", "United Arab Emirates")
clubs = ("Chennai Super Kings", "Mumbai Indians", "Kolkata Knight Riders",
         "Royal Challengers Bengaluru", "Sunrisers Hyderabad", "Punjab Kings",
         "Delhi Capitals", "Rajasthan Royals", "Gujarat Titans", "Lucknow Super Giants",
         "Sydney Sixers", "Brisbane Heat", "Hobart Hurricanes", "Sydney Thunder",
         "Perth Scorchers", "Melbourne Stars", "Melbourne Renegades", "Adelaide Strikers",
         "Lahore Qalandars", "Multan Sultans", "Karachi Kings", "Peshawar Zalmi",
         "Quetta Gladiators", "Islamabad United")
teams = {team: team + " national cricket team" for team in countries}
teams.update({team+" Women": team + " women's national cricket team" for team in countries[:15]})
teams.update({club: club for club in clubs})
teams["United States of America"] = "United States national cricket team"
competitions = {
    "8048":"Indian Premier League", "8044":"Big Bash League",
    "8604":"ICC Men's T20 World Cup", "19430":"ICC World Test Championship",
    "21282":"Women's Premier League (cricket)", "8634":"ICC Women's T20 World Cup",
    "8679":"Pakistan Super League", "21284":"Women's Big Bash League",
    "8037":"ICC Champions Trophy", "8039":"Cricket World Cup",
    "8584":"Women's Cricket World Cup", "20957":"Asia Cup",
    "8368":"Under-19 Cricket World Cup", "20921":"International League T20",
    "8623":"Caribbean Premier League", "21266":"Major League Cricket",
    "8653":"Bangladesh Premier League", "21275":"SA20", "8053":"T20 Blast",
    "8890":"Vijay Hazare Trophy", "8661":"Syed Mushtaq Ali Trophy", "8050":"Ranji Trophy",
}
today = datetime.date.today().replace(day=1)
start = today.replace(year=today.year-1)
end = today - datetime.timedelta(days=1)
def views(title):
    slug = urllib.parse.quote(title.replace(" ", "_"), safe="")
    url = ("https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/"
           f"en.wikipedia.org/all-access/user/{slug}/monthly/{start:%Y%m%d}/{end:%Y%m%d}")
    request = urllib.request.Request(url,headers={"User-Agent":"CricTrack/1.0 (https://github.com/LawishBhatia2501/cricket-tracker)"})
    try:
        with urllib.request.urlopen(request,timeout=12) as response:
            items=json.load(response)["items"]
            return sum(item["views"] for item in items)
    except OSError as error:
        print(title, error)
        return 0

# Redirect pages often have few views. Use the most read title for renamed pages.
aliases = {team:[team+" cricket team"] for team in ("England","West Indies","Ireland")}
aliases.update({team+" Women":[team+" women's cricket team"] for team in ("England","West Indies","Ireland")})
aliases.update({"8604":["T20 World Cup","Men's T20 World Cup"],
                "19430":["World Test Championship"],
                "8634":["Women's T20 World Cup"],
                "8368":["Under-19 Men's Cricket World Cup"]})

result = {"start":start.isoformat(),"end":end.isoformat()}
with ThreadPoolExecutor(4) as pool:
    for category,mapping in (("teams", teams), ("competitions", competitions)):
        values = dict(zip(mapping, pool.map(views,mapping.values())))
        for key,titles in aliases.items():
            if key in mapping:
                values[key]=max([values[key], *pool.map(views,titles)])
        result[category]={k:v for k,v in values.items() if v}
        print(category, len(result[category]))
        if len(result[category]) < len(values)*0.85:
            raise RuntimeError("Insufficient coverage. Keeping the existing snapshot.")
Path(__file__).resolve().parents[1].joinpath("data/interest.json").write_text(json.dumps(result,indent=2)+"\n")
