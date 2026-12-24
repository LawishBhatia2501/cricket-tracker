const router = require("express").Router();
const Group = require("../models/Group");
const Match = require("../models/Match");
const Player = require("../models/Player");
const Stats = require("../models/GroupPlayerStats");
const { transaction } = require("../config/postgres");

router.post("/", require("../middleware/authMiddleware"), async (req, res) => {
  const { teams, overs } = req.body;
  const valid = (s) => typeof s === "string" && !!s.trim() && s.length <= 40;
  if (
    !Number.isInteger(overs) ||
    overs < 1 ||
    overs > 50 ||
    !Array.isArray(teams) ||
    teams.length !== 2 ||
    !teams.every(
      (t) =>
        valid(t?.name) &&
        Array.isArray(t.players) &&
        t.players.length >= 2 &&
        t.players.length <= 11 &&
        t.players.every(valid),
    )
  ) {
    return res
      .status(400)
      .json({
        success: false,
        message: "Enter two teams with 2–11 players and 1–50 overs.",
      });
  }
  const names = teams
    .flatMap((t) => t.players)
    .map((n) => n.trim().toLowerCase());
  if (
    new Set(names).size !== names.length ||
    teams[0].name.trim().toLowerCase() === teams[1].name.trim().toLowerCase()
  ) {
    return res
      .status(400)
      .json({
        success: false,
        message:
          "Use distinct team and player names. Add initials for players who share a name.",
      });
  }
  const create = async () => {
    const user = req.user._id;
    const group = new Group({
      name: teams.map((t) => t.name.trim()).join(" vs "),
      createdBy: user,
      members: [{ user, role: "admin" }],
    });
    const sides = [],
      playerStats = [];
    for (const team of teams) {
      const players = [];
      for (const value of team.players) {
        const name = value.trim();
        const player = await Player.create({ name });
        const playerId = player._id;
        players.push({ playerId, name });
        playerStats.push({
          playerId,
          name,
          team: sides.length ? "team2" : "team1",
        });
        group.playerPool.push(playerId);
        await Stats.create({ groupId: group._id, playerId, name });
      }
      sides.push({ name: team.name.trim(), players });
    }
    await group.save();
    const match = await Match.create({
      groupId: group._id,
      team1: sides[0],
      team2: sides[1],
      totalOvers: overs,
      status: "live",
      playerStats: playerStats.map((p) => ({
        ...p,
        didBat: sides[0].players.slice(0, 2).some((x) => x.name === p.name),
        didBowl: p.name === sides[1].players[0].name,
      })),
      current: {
        battingTeam: "team1",
        striker: sides[0].players[0],
        nonStriker: sides[0].players[1],
        bowler: sides[1].players[0],
      },
    });
    return { groupId: group._id, groupName: group.name, matchId: match._id };
  };
  try {
    const result = process.env.MONGODB_URI
      ? await create()
      : await transaction(create);
    res.status(201).json({ success: true, ...result });
  } catch (error) {
    console.error("Quick match", error.name);
    res
      .status(500)
      .json({
        success: false,
        message: "Could not start your match. Please try again.",
      });
  }
});
module.exports = router;
