import { describe, expect, it } from "vitest";
import { rankModels } from "../../pages/accuracy/rankModels";

const withXi = (points) => ({ xi: { points } });

describe("rankModels", () => {
  const models = {
    config_d: withXi(67),
    position_specific: withXi(93),
    stacked_ensemble: withXi(89),
    baseline: withXi(90),
  };

  it("orders the models by their eleven's score, highest first", () => {
    expect(rankModels(models)).toEqual([
      { id: "position_specific", points: 93, place: 1 },
      { id: "baseline", points: 90, place: 2 },
      { id: "stacked_ensemble", points: 89, place: 3 },
      { id: "config_d", points: 67, place: 4 },
    ]);
  });

  it("gives tied models the same place and skips the next", () => {
    const places = rankModels({ ...models, baseline: withXi(93) }).map((m) => m.place);
    expect(places).toEqual([1, 1, 3, 4]);
  });

  it("leaves out models with no logged eleven", () => {
    expect(rankModels({ ...models, twohead: {} })).toHaveLength(4);
  });

  it("is empty when only one eleven was logged", () => {
    expect(rankModels({ config_d: withXi(67), baseline: {} })).toEqual([]);
    expect(rankModels(undefined)).toEqual([]);
  });
});
