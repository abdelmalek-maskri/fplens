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

  describe("average line", () => {
    const withAverage = (average) =>
      Object.fromEntries(
        Object.entries(MODELS).map(([id, m]) => [id, { xi: { ...m.xi, average_manager: average } }])
      );
    const open = (models) => {
      render(<ModelWinner models={models} names={NAMES} selected="config_d" onSelect={vi.fn()} />);
      fireEvent.click(screen.getByRole("button", { name: /See the ranking/ }));
      return [...screen.getByRole("list", { hidden: true }).children];
    };

    it("sits between the models that beat the average manager and the rest", () => {
      const rows = open(withAverage(80));
      expect(rows.map((li) => li.textContent.match(/^\d+|Average manager/)[0])).toEqual([
        "1",
        "2",
        "Average manager",
        "3",
      ]);
      expect(screen.getByRole("button", { name: /Position-Specific/ })).toHaveTextContent(
        "+13 above the average manager"
      );
      expect(screen.getByRole("button", { name: /Stats \+ injuries \+ news/ })).toHaveTextContent(
        "−13 below the average manager"
      );
    });

    it("leaves a model on exactly the average uncoloured, below the line", () => {
      const rows = open(withAverage(90));
      expect(rows[1].textContent).toMatch(/Average manager/);
      expect(screen.getByRole("button", { name: /baseline/ })).toHaveTextContent(
        "±0 level with the average manager"
      );
    });

    it("goes at the bottom when every model beat the average", () => {
      const rows = open(withAverage(50));
      expect(rows.at(-1).textContent).toMatch(/Average manager · 50 pts/);
    });

    it("is left out when FPL has not published the average", () => {
      open(MODELS);
      expect(screen.queryByText(/Average manager/)).toBeNull();
      expect(screen.queryByText(/average manager/)).toBeNull();
    });
  });
});
