import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Watchlist from "../../pages/Watchlist";

const state = vi.hoisted(() => ({ watched: [] }));
const added = vi.hoisted(() => []);

const player = (element, web_name, over = {}) => ({
  element,
  web_name,
  team_name: "ARS",
  position: "MID",
  status: "a",
  predicted_points: 5,
  form: 4,
  value: 8,
  transfers_in: 1000,
  selected_by_percent: 10,
  opponent_name: "LIV",
  ...over,
});

vi.mock("../../hooks", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useWatchlist: () => ({
      data: {
        allPlayers: [
          player(1, "Cheap", { value: 4, predicted_points: 6, form: 2, transfers_in: 10 }),
          player(2, "Hot", { form: 9, transfers_in: 500 }),
          player(3, "Popular", { transfers_in: 90000 }),
          player(4, "Spare"),
        ],
        players: state.watched,
      },
      isLoading: false,
      error: null,
      add: (id) => added.push(id),
      remove: () => {},
      watchIds: state.watched.map((p) => p.element),
    }),
  };
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <Watchlist />
    </MemoryRouter>
  );

beforeEach(() => {
  state.watched = [];
  added.length = 0;
});

describe("watchlist empty state", () => {
  // It used to be one grey sentence telling the reader to "add a player
  // above", pointing at a collapsed panel on the far side of the page.
  it("offers the search itself rather than pointing at another control", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Search for a player" }));
    expect(screen.getByLabelText("Search player or team")).toBeInTheDocument();
  });

  it("drops its own button once the search is open, leaving one way in", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Search for a player" }));
    expect(screen.queryByRole("button", { name: "Search for a player" })).toBeNull();
  });
});

describe("watchlist columns", () => {
  it("names the unit in every header, not just the column", () => {
    state.watched = [player(4, "Spare")];
    renderPage();
    // "Predicted", "Next" and "Owned" named three columns holding points, an
    // opponent and a percentage, and said so for none of them.
    for (const header of ["Pred. pts", "Opponent", "Owned %"]) {
      expect(screen.getAllByText(header).length).toBeGreaterThan(0);
    }
  });
});

describe("worth a look", () => {
  const card = (name) => screen.getByText(name).closest(".card");

  it("ranks each card by its own measure", () => {
    renderPage();
    const first = (label) => within(card(label)).getAllByRole("button")[0];
    expect(first("In form")).toHaveAccessibleName("Watch Hot");
    expect(first("Best value")).toHaveAccessibleName("Watch Cheap");
    expect(first("Most transferred in")).toHaveAccessibleName("Watch Popular");
  });

  it("says what each card measures, because the three measure different things", () => {
    renderPage();
    expect(within(card("Best value")).getByText(/points for each £m/)).toBeInTheDocument();
  });

  it("labels the figure beside each name", () => {
    renderPage();
    expect(within(card("In form")).getByText("Pred. pts")).toBeInTheDocument();
  });

  it("adds the player whose Watch button was pressed", () => {
    renderPage();
    // The same player can head more than one card, so this picks the button
    // inside a named card rather than the only one on the page.
    fireEvent.click(within(card("Most transferred in")).getByLabelText("Watch Popular"));
    expect(added).toContain(3);
  });
});

// All three from review on #67, and all three only show up at phone width.
describe("narrow screens", () => {
  const TRACK = "grid-cols-[minmax(9rem,1fr)_6rem_5rem_6rem_6rem_2.5rem]";

  beforeEach(() => {
    state.watched = [player(4, "Spare")];
  });

  // "Owned %" rather than "Pred. pts": the latter also heads every suggestion
  // card, so it does not identify this table.
  const header = () => screen.getByText("Owned %").closest("div");
  const row = () => screen.getByText("Spare").closest(".grid");

  it("puts the table in a scroll container, so the page does not scroll sideways", () => {
    // The fixed columns come to 29.25rem before the name gets anything, which
    // is wider than a phone. Something has to absorb that.
    renderPage();
    expect(header().closest(".overflow-x-auto")).not.toBeNull();
  });

  it("scrolls the header with the rows rather than away from them", () => {
    renderPage();
    expect(header().closest(".overflow-x-auto")).toBe(row().closest(".overflow-x-auto"));
  });

  it("keeps header and rows on one track definition", () => {
    renderPage();
    expect(header().className).toContain(TRACK);
    expect(row().className).toContain(TRACK);
  });
});

describe("worth a look alignment", () => {
  it("puts Pred. pts over the number, not over the Watch button", () => {
    renderPage();
    const header = screen.getByText("In form").closest(".card").querySelector(".border-b");
    // justify-between pushed the label to the card's right edge, which is
    // where the button sits. The header reserves the button's width instead.
    expect(header.className).not.toContain("justify-between");
    expect(header.lastElementChild).toHaveAttribute("aria-hidden", "true");
    expect(header.lastElementChild).toHaveTextContent("+ Watch");
  });
});
