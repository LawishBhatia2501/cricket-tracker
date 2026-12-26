export function isValidBall(ball) {
  if (typeof ball?.isValidBall === "boolean") return ball.isValidBall;
  return ball.extraType !== "wide" && ball.extraType !== "no-ball";
}

// The feed can contain just the last twelve deliveries. Count backwards from
// the innings total so a truncated timeline still starts at the correct ball.
export function currentOver(timeline, ballsBowled) {
  let remaining = ballsBowled % 6;
  let first = timeline.length;
  while (first > 0) {
    if (isValidBall(timeline[first - 1])) {
      if (remaining === 0) break;
      remaining--;
    }
    first--;
  }
  return timeline.slice(first);
}
