import { describe, it, expect } from "vitest";
import { seasonContext } from "../../pages/accuracy/seasonContext";

describe("seasonContext", () => {
  it("says only what is next when scoring is up to date", () => {
    // The heading already names the scored gameweek, so repeating it here
    // would be noise.
    expect(seasonContext(7, true, 8)).toEqual({
      note: null,
      next: 8,
      inPlay: null,
      unchecked: null,
    });
  });

  it("calls out a gameweek that was played but not checked", () => {
    expect(seasonContext(6, true, 8)).toEqual({
      note: "Gameweek 7 has been played but not checked yet.",
      next: 8,
      inPlay: null,
      unchecked: [7, 7],
    });
  });

  it("ranges several unchecked gameweeks", () => {
    const { note, unchecked } = seasonContext(5, true, 9);
    expect(note).toBe("Gameweeks 6-8 have been played but not checked yet.");
    expect(unchecked).toEqual([6, 8]);
  });

  it("warns about unconfirmed bonus instead of pointing ahead", () => {
    const { note, next } = seasonContext(6, false, 8);
    expect(note).toContain("Bonus points are not confirmed yet");
    expect(next).toBeNull();
  });

  it("points nowhere when the upcoming gameweek is unknown", () => {
    // useGameweek reads the manifest separately, so it can still be loading
    // or have failed when accuracy has arrived.
    expect(seasonContext(7, true, undefined)).toEqual({
      note: null,
      next: null,
      inPlay: null,
      unchecked: null,
    });
  });

  it("points nowhere after the final gameweek of the season", () => {
    expect(seasonContext(38, true, 38)).toEqual({
      note: null,
      next: null,
      inPlay: null,
      unchecked: null,
    });
  });

  describe("once the deadline has gone", () => {
    it("says the gameweek is being played, not that it is next", () => {
      // The state on 2026-11-07: GW9 scored, GW10 kicked off the evening
      // before. The page called GW10 "next" for 20 hours.
      expect(seasonContext(9, true, 10, true)).toEqual({
        note: null,
        next: null,
        inPlay: 10,
        unchecked: null,
      });
    });

    it("still reports gameweeks the scoring run has not caught up with", () => {
      expect(seasonContext(6, true, 8, true)).toEqual({
        note: "Gameweek 7 has been played but not checked yet.",
        next: null,
        inPlay: 8,
        unchecked: [7, 7],
      });
    });
  });
});
