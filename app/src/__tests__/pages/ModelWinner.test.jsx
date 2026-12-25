import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import ModelWinner from "../../pages/accuracy/ModelWinner";

const MODELS = {
  config_d: { xi: { points: 67 } },
  position_specific: { xi: { points: 93 } },
  baseline: { xi: { points: 90 } },
};
const NAMES = { config_d: "Stats + injuries + news", position_specific: "Position-Specific" };

const winner = (onSelect = vi.fn()) =>
  render(<ModelWinner models={MODELS} names={NAMES} selected="config_d" onSelect={onSelect} />);

describe("ModelWinner", () => {
  it("names the top model and keeps the ranking shut", () => {
    winner();
    expect(screen.getByText(/Top of 3 models this gameweek/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /See the ranking/ })).toHaveAttribute(
      "aria-expanded",
      "false"
    );
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("keeps the ranking mounted but inert once shut again", () => {
    winner();
    const toggle = screen.getByRole("button", { name: /See the ranking/ });
    fireEvent.click(toggle);
    fireEvent.click(toggle);
    // jsdom ignores inert in role queries, so the attribute itself is checked.
    expect(screen.getByRole("list").closest("[inert]")).not.toBeNull();
  });

  it("switches the page to a model clicked in the ranking", () => {
    const onSelect = vi.fn();
    winner(onSelect);
    fireEvent.click(screen.getByRole("button", { name: /See the ranking/ }));
    fireEvent.click(screen.getByRole("button", { name: /baseline/ }));
    expect(onSelect).toHaveBeenCalledWith("baseline");
  });

  it("marks the model on show", () => {
    winner();
    fireEvent.click(screen.getByRole("button", { name: /See the ranking/ }));
    expect(screen.getByRole("button", { name: /Stats \+ injuries \+ news/ })).toHaveAttribute(
      "aria-current",
      "true"
    );
  });
});
