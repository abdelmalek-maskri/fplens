import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useNavigate } from "react-router-dom";
import TransferPlanner from "../../pages/TransferPlanner";
import { getMultiGW, getStatus, getTeam } from "../../lib/api";

vi.mock("../../lib/api", () => ({
  getMultiGW: vi.fn(),
  getStatus: vi.fn(),
  getTeam: vi.fn(),
}));

const player = (element, web_name, team_name, value, predicted) => ({
  element,
  web_name,
  team_name,
  position: "MID",
  value,
  status: "a",
  form: 5,
  predicted,
  fdr: [3, 3, 3],
});

// One weak midfielder and one clearly better, affordable one, so the planner
// always suggests the same single swap.
const MULTI_GW = [
  player(1, "Weak", "AAA", 5.0, [1, 1, 1]),
  player(2, "Strong", "BBB", 5.0, [6, 6, 6]),
];

// Both managers own the same player, which is what lets a stale move replay.
const squad = (manager) => ({
  manager,
  bank: 1.0,
  picks: [{ element: 1, web_name: "Weak", player_position: "MID", team_name: "AAA", value: 5.0 }],
});

function SwitchTeam() {
  const navigate = useNavigate();
  return <button onClick={() => navigate("/transfers?fpl_id=2")}>Switch team</button>;
}

describe("TransferPlanner switching team", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getMultiGW.mockResolvedValue(MULTI_GW);
    getStatus.mockResolvedValue({});
    getTeam.mockImplementation((id) => Promise.resolve(squad(`Manager ${id}`)));
  });

  it("drops moves made on the previous squad", async () => {
    render(
      <MemoryRouter initialEntries={["/transfers?fpl_id=1"]}>
        <SwitchTeam />
        <TransferPlanner />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole("button", { name: "Apply" }));
    expect(screen.getByText("1 made")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Switch team" }));
    await screen.findByRole("button", { name: "Apply" });

    expect(getTeam).toHaveBeenLastCalledWith("2");
    expect(screen.queryByText("1 made")).not.toBeInTheDocument();
  });
});
