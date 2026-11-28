import { describe, it, expect } from "vitest";
import { bestXi } from "../../pages/accuracy/bestXi";

let id = 0;
const p = (position, actual) => ({ element: ++id, name: `P${id}`, position, actual });
const pool = (gk, def, mid, fwd) => [
  ...gk.map((v) => p("GK", v)),
  ...def.map((v) => p("DEF", v)),
  ...mid.map((v) => p("MID", v)),
  ...fwd.map((v) => p("FWD", v)),
];

describe("bestXi", () => {
  it("picks the formation that scores most, not a fixed one", () => {
    // The forwards are strong and the midfielders are weak, so 3-4-3 beats
    // every shape that fields fewer of them.
    const result = bestXi(pool([5], [4, 4, 4, 1, 1], [1, 1, 1, 1, 1], [9, 9, 9]));
    expect(result.formation).toBe("3-4-3");
  });

  it("doubles the top scorer, because the model's total doubles its captain", () => {
    // 5 + 4+4+4 + 1+1+1+1 + 9+9+9 = 48, and the 9 with the armband adds 9.
    const result = bestXi(pool([5], [4, 4, 4], [1, 1, 1, 1], [9, 9, 9]));
    expect(result.points).toBe(57);
    expect(result.players.filter((x) => x.captain)).toHaveLength(1);
    expect(result.players.find((x) => x.captain).actual).toBe(9);
  });

  it("always fields exactly one goalkeeper and eleven players", () => {
    const result = bestXi(pool([8, 7], [5, 5, 5, 5, 5], [4, 4, 4, 4, 4], [3, 3, 3]));
    expect(result.players).toHaveLength(11);
    expect(result.players.filter((x) => x.position === "GK")).toHaveLength(1);
  });

  it("never fields fewer than three defenders or more than five", () => {
    // Defenders all scored zero, so an unconstrained pick would drop them.
    const result = bestXi(pool([9], [0, 0, 0, 0, 0], [9, 9, 9, 9, 9], [9, 9, 9]));
    const defenders = result.players.filter((x) => x.position === "DEF").length;
    expect(defenders).toBeGreaterThanOrEqual(3);
    expect(defenders).toBeLessThanOrEqual(5);
  });

  it("ignores players with no result yet", () => {
    const withBlank = [...pool([5], [4, 4, 4], [1, 1, 1, 1], [9, 9, 9]), p("FWD", null)];
    expect(bestXi(withBlank).players.every((x) => typeof x.actual === "number")).toBe(true);
  });

  it("returns null rather than a partial eleven when the pool is too small", () => {
    expect(bestXi(pool([5], [1], [1], [1]))).toBeNull();
    expect(bestXi([])).toBeNull();
    expect(bestXi(undefined)).toBeNull();
  });

  it("beats the model's own eleven on the gameweek the site is showing", async () => {
    // Hindsight should win. If it ever does not, the pick is wrong.
    const accuracy = await import("../../../public/accuracy.json");
    const model = accuracy.default.models.config_d;
    expect(bestXi(model.players).points).toBeGreaterThan(model.xi.points);
  });
});
