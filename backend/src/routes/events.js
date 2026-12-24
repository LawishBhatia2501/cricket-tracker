const router = require("express").Router();
const matchHandlers = require("../sockets/matchSocket");
const Match = require("../models/Match");
const Group = require("../models/Group");
const { withMatchLock } = require("../config/postgres");
const readEvents = new Set(["joinMatch", "join_match"]);
const commands = new Set([
  "toss_flip_started",
  "toss_flip_result",
  "tossResult",
  "setOpeners",
  "setNewBatter",
  "setNewBowler",
  "swapStriker",
  "benchBatter",
  "benchAndReplace",
  "overBreakCommit",
  "delivery",
  "umpire_update",
  "complete_match",
  "undo_delivery",
]);

function reject(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}

// Reuse the same match engine for the long-running server and Vercel functions.
// All emitted events stay request-local. Other tabs subscribe by reading snapshots.
router.post("/", require("../middleware/authMiddleware"), async (req, res) => {
  try {
    const { event, payload, revision } = req.body;
    const matchId = event === "join_match" ? payload : payload?.matchId;
    if (
      (!readEvents.has(event) && !commands.has(event)) ||
      typeof matchId !== "string" ||
      !/^[a-f0-9]{24}$/i.test(matchId)
    )
      reject("Invalid match command");
    const execute = async () => {
      const match = await Match.findById(matchId).lean();
      if (!match) reject("Match not found", 404);
      if (
        !(await Group.exists({
          _id: match.groupId,
          "members.user": req.user._id,
        }))
      )
        reject("Join the group to see this match", 403);
      const version = match.updatedAt.toISOString();
      if (readEvents.has(event) && version === revision)
        return { events: [], revision };
      if (commands.has(event)) {
        if (match.status === "completed") reject("The match is complete", 409);
        if (revision && version !== revision)
          reject(
            "The score changed. Check the last ball before scoring again.",
            409,
          );
        if (event === "tossResult" && match.status !== "toss")
          reject("Toss already recorded", 409);
        if (
          event === "setOpeners" &&
          (!["innings", "innings_complete"].includes(match.status) ||
            !payload.striker ||
            !payload.bowler ||
            !payload.nonStriker ||
            payload.striker === payload.nonStriker)
        )
          reject("Select two batters and a bowler");
        if (event === "delivery" || event === "umpire_update") {
          const ball = event === "delivery" ? payload : payload.deliveryData;
          if (
            match.status !== "live" ||
            match.current.overBreakPending ||
            !match.current.bowler?.name ||
            !match.current.striker?.name ||
            !match.current.nonStriker?.name
          )
            reject("Finish selecting the players first", 409);
          if (
            ![ball?.runs ?? ball?.runsOffBat ?? 0, ball?.extraRuns ?? 0].every(
              (n) => Number.isInteger(n) && n >= 0 && n <= 7,
            )
          )
            reject("Invalid delivery");
        }
      }
      const events = [];
      const handlers = new Map();
      const emit = (name, data) => events.push({ name, data });
      const socket = {
        user: req.user,
        join() {},
        on: (name, handler) => handlers.set(name, handler),
        emit,
      };
      matchHandlers({
        on: (_, handler) => handler(socket),
        to: () => ({ emit }),
      });
      await handlers.get(event)(payload);
      const failure = events.find((e) =>
        ["error", "matchError"].includes(e.name),
      );
      if (failure) reject(failure.data.message, 409);
      if (!events.length)
        reject("Unable to apply that change. Refresh the match.", 409);
      const current = readEvents.has(event)
        ? match
        : await Match.findById(matchId).select("updatedAt").lean();
      if (event === "undo_delivery") {
        events.push({name:"fullTimeline",data:{matchId,timeline:match.timeline.slice(0,-1)}});
      }
      return { events, revision: current.updatedAt.toISOString() };
    };
    const result =
      commands.has(event) && !process.env.MONGODB_URI
        ? await withMatchLock(matchId, execute)
        : await execute();
    res.json({ success: true, ...result });
  } catch (error) {
    if (!error.status)
      console.error("Scoring command failed", error.name, error.message);
    res
      .status(error.status || 500)
      .json({
        success: false,
        message: error.status ? error.message : "Could not save this score",
      });
  }
});
module.exports = router;
