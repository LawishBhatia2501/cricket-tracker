const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const base = process.env.TEST_ORIGIN || "http://127.0.0.1:5000";
const key = randomUUID().slice(0, 8);
let token;
async function api(path, body, status = 200) {
  const res = await fetch(base + "/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  assert.equal(res.status, status, path + " " + (data.message || ""));
  return data;
}
test("group match, scoring, extras, stale updates, chase and career figures", async () => {
  const email = "qa-" + key + "@example.org",
    password = randomUUID();
  await api("auth/register", { email, password, name: "A" + key }, 201);
  token = (await api("auth/login", { email, password })).token;
  assert.equal((await api("auth/me")).user.email, email);
  const groupId = (await api("groups", { name: "Test " + key }, 201)).group._id;
  assert.equal((await api("groups")).groups[0]._id, groupId);
  const players = (await api("groups/" + groupId + "/players")).players;
  for (const letter of ["B", "C", "D"]) {
    const { player } = await api("players", { name: letter + key }, 201);
    await api("groups/" + groupId + "/players", { playerId: player._id });
    players.push(player);
  }
  const ids = players.map((p) => p._id);
  assert.equal(ids.length, 4);
  const matchId = (
    await api(
      "match/upcoming",
      {
        groupId,
        team1Name: "East",
        team2Name: "West",
        team1PlayerIds: ids.slice(0, 2),
        team2PlayerIds: ids.slice(2),
        totalOvers: 1,
      },
      201,
    )
  ).match._id;
  await api("match/" + matchId + "/start", {});
  let revision;
  async function command(event, payload = {}) {
    const result = await api("events", {
      event,
      payload: { matchId, ...payload },
      revision,
    });
    revision = result.revision;
    const state = result.events.find((e) => e.name === "matchState")?.data;
    assert.ok(state, event + " needs state");
    return state;
  }
  await command("joinMatch");
  await command("tossResult", { tossWinner: "East", tossChoice: "bat" });
  const open = (s, n, b) =>
    command("setOpeners", {
      striker: s + key,
      nonStriker: n + key,
      bowler: b + key,
    });
  await open("A", "B", "C");
  const stale = revision;
  const wide = await command("delivery", {
    runs: 0,
    extraType: "wide",
    extraRuns: 1,
  });
  assert.equal(wide.totalRuns, 1);
  assert.equal(wide.ballsBowled, 0);
  await api(
    "events",
    { event: "delivery", payload: { matchId, runs: 6 }, revision: stale },
    409,
  );
  assert.equal((await command("undo_delivery")).totalRuns, 0);
  const ball = (runs) => command("delivery", { runs, extraRuns: 0 });
  assert.equal((await ball(4)).totalRuns, 4);
  let state;
  for (let n = 0; n < 5; n++) state = await ball(0);
  assert.equal(state.targetScore, 5);
  await open("C", "D", "A");
  const final = await ball(6);
  assert.equal(final.status, "completed");
  assert.equal(final.totalRuns, 6);
  assert.match(final.result.message, /West/);
  assert.equal(
    (await api("match/completed?groupId=" + groupId)).matches.length,
    1,
  );
  const stats = (await api("players/by-group/" + groupId)).players;
  assert.equal(stats.find((p) => p.name === "C" + key).batting.runs, 6);
  assert.equal(stats.find((p) => p.name === "A" + key).batting.runs, 4);
  await api(
    "events",
    { event: "delivery", payload: { matchId, runs: 4 } },
    409,
  );
});

test("quick match isolates users, counts the all-out delivery and prevents double-scoring", async () => {
  const account = async () =>
    (
      await api(
        "auth/register",
        {
          email: randomUUID() + "@example.org",
          name: "Scorer",
          password: randomUUID(),
        },
        201,
      )
    ).token;
  const owner = (token = await account());
  const { matchId } = await api(
    "quick",
    {
      overs: 2,
      teams: [
        { name: "North", players: ["N1", "N2"] },
        { name: "South", players: ["S1", "S2"] },
      ],
    },
    201,
  );
  token = await account();
  await api("match/" + matchId, undefined, 403);
  await api("events", { event: "joinMatch", payload: { matchId } }, 403);
  token = owner;
  const request = (event, data = {}, revision) =>
    api("events", { event, payload: { matchId, ...data }, revision });
  const { revision } = await request("joinMatch");
  await request("delivery", { runs: 1 }, revision);
  await api(
    "events",
    { event: "delivery", payload: { matchId, runs: 1 }, revision },
    409,
  );
  const out = await request("delivery", {
    runs: 0,
    isWicket: true,
    wicketType: "bowled",
    dismissedBatter: "N2",
    dismissedPlayerType: "striker",
  });
  const state = out.events.find((e) => e.name === "matchState").data;
  assert.equal(state.innings1.overs, 0.2);
  assert.equal(state.targetScore, 2);
  await request("setOpeners", {
    striker: "S1",
    nonStriker: "S2",
    bowler: "N1",
  });
  const ended = await request("delivery", {
    runs: 0,
    isWicket: true,
    wicketType: "bowled",
    dismissedBatter: "S1",
    dismissedPlayerType: "striker",
  });
  const result = ended.events.find((e) => e.name === "matchState").data;
  assert.equal(result.status, "completed");
  assert.match(result.result.message, /North won/);
});
