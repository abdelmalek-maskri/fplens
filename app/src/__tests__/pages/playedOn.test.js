import { describe, expect, it } from "vitest";
import { playedOn } from "../../pages/accuracy/playedOn";

// Midday kickoffs, so the dates hold in any time zone the tests run in.
describe("playedOn", () => {
  it("names the month once when the gameweek stays inside it", () => {
    expect(playedOn({ from: "2026-12-05T12:30:00Z", to: "2026-12-07T12:00:00Z" })).toEqual({
      verb: "Played",
      dates: "Sat 5 to Mon 7 Dec",
    });
  });

  it("names both months when the gameweek crosses into the next", () => {
    expect(playedOn({ from: "2026-11-28T12:30:00Z", to: "2026-12-01T12:00:00Z" })).toEqual({
      verb: "Played",
      dates: "Sat 28 Nov to Tue 1 Dec",
    });
  });

  it("gives one day when every match was on it", () => {
    expect(playedOn({ from: "2026-12-05T12:00:00Z", to: "2026-12-05T13:00:00Z" })).toEqual({
      verb: "Played",
      dates: "Sat 5 Dec",
    });
  });

  it("falls back to the deadline for results scored before kickoffs were recorded", () => {
    expect(playedOn(undefined, "2026-12-05T11:00:00Z")).toEqual({
      verb: "Played from",
      dates: "Sat 5 Dec",
    });
  });

  it("says nothing rather than print an invalid date", () => {
    expect(playedOn(null, undefined)).toBeNull();
  });
});
