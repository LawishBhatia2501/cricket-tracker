import { test, expect } from "@playwright/test";
import { currentOver } from "../src/utils/currentOver.js";

test("the next over starts empty and keeps extras before the first legal ball", () => {
  const first = Array.from({ length: 6 }, () => ({ runsOffBat: 1 }));
  expect(currentOver(first, 6)).toEqual([]);
  const extras = [{ extraType: "wide" }, { extraType: "no-ball" }];
  expect(currentOver([...first, ...extras], 6)).toEqual(extras);
  const bye = { extraType: "bye" };
  expect(currentOver([...first, ...extras, bye], 7)).toEqual([...extras, bye]);
  expect(currentOver([], 0)).toEqual([]);
});

test("the current over uses the innings total when only recent balls are sent", () => {
  const recent = Array.from({ length: 12 }, (_, id) => ({
    id,
    isValidBall: id !== 9,
  }));
  expect(currentOver(recent, 20)).toEqual(recent.slice(9));
});
