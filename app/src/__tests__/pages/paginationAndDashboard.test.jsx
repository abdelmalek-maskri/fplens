import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Dashboard from "../../pages/Dashboard";
import Accuracy from "../../pages/Accuracy";

const state = vi.hoisted(() => ({
  fixtures: { data: null, error: null },
  history: null,
  rivalXi: null,
}));

vi.mock("../../hooks", async (importOriginal) => {
  const actual = await importOriginal();
  const predictions = Array.from({ length: 51 }, (_, i) => ({
    element: i + 1,
    web_name: `Player ${i + 1}`,
    team_name: "ARS",
    position: "MID",
    status: "a",
    predicted_points: 51 - i,
    form: 2,
    value: 5,
    selected_by_percent: 1,
    captain_pct: 0,
  }));
  const accuracy = {
    gameweek: 1,
    final: true,
    names: { model: "Model", rival: "Rival" },
    models: {
      model: {
        xi: {
          points: 61,
          average_manager: 55,
          highest: 139,
          players: [
            { element: 1, name: "Keeper", position: "GK", actual: 2, captain: false },
            { element: 2, name: "Back", position: "DEF", actual: 6, captain: false },
            { element: 3, name: "Mid", position: "MID", actual: 10, captain: true },
            { element: 4, name: "Striker", position: "FWD", actual: 1, captain: false },
          ],
        },
        players: Array.from({ length: 51 }, (_, i) => ({
          element: i + 1,
          name: `Result ${i + 1}`,
          predicted: 1,
          actual: 2,
        })),
      },
      rival: { spearman: 0.6, mae: 1.1, count: 1, players: [] },
    },
    // Three weeks, with the model placing 1st, 2nd and 1st, and its eleven
    // ahead of the average in two of them.
    history: [
      // Week 1 has no eleven for the rival, so the "same gameweeks" total
      // covers weeks 2 and 3 only.
      {
        gameweek: 1,
        models: { model: { spearman: 0.7, points: 61 }, rival: { spearman: 0.6 } },
        xi: { points: 61, average_manager: 55 },
      },
      {
        gameweek: 2,
        models: { model: { spearman: 0.5, points: 30 }, rival: { spearman: 0.8, points: 44 } },
        xi: { points: 30, average_manager: 50 },
      },
      {
        gameweek: 3,
        models: { model: { spearman: 0.9, points: 70 }, rival: { spearman: 0.4, points: 20 } },
        xi: { points: 70, average_manager: 48 },
      },
    ],
  };
  return {
    ...actual,
    usePredictions: () => ({ data: { predictions }, models: [], isLoading: false, error: null }),
    useFixtures: () => state.fixtures,
    useAccuracy: () => {
      let data = state.history ? { ...accuracy, history: state.history } : accuracy;
      // A second scored eleven, so the page has a ranking to click.
      if (state.rivalXi) {
        data = {
          ...data,
          models: { ...data.models, rival: { ...data.models.rival, xi: state.rivalXi } },
        };
      }
      return { data, isLoading: false, error: null };
    },
    useGameweek: () => ({ data: null }),
    usePlayerPool: () => ({
      data: { players: [{ id: 3, team: "MCI" }] },
      isLoading: false,
      error: null,
    }),
  };
});

function renderPage(page, path = "/") {
  return render(<MemoryRouter initialEntries={[path]}>{page}</MemoryRouter>);
}

beforeEach(() => {
  state.fixtures = { data: null, error: null };
  state.history = null;
  state.rivalXi = null;
  HTMLElement.prototype.scrollIntoView = vi.fn();
});

describe("paginated tables", () => {
  it.each([
    ["predictions", <Dashboard />, "Player predictions", "Player 51"],
    ["accuracy", <Accuracy />, "Every player, by model", "Result 51"],
  ])("moves to the %s heading after changing page", (_, page, headingName, lastPlayer) => {
    renderPage(page);
    const heading = screen.getByRole("heading", { name: headingName });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText(lastPlayer)).toBeInTheDocument();
    expect(heading).toHaveFocus();
    expect(heading.scrollIntoView).toHaveBeenCalledOnce();
  });
});

describe("dashboard fixtures and empty state", () => {
  it("shows an unavailable message when expanded fixtures failed", () => {
    state.fixtures = { data: null, error: new Error("failed") };
    renderPage(<Dashboard />);
    expect(screen.queryByText("Fixtures are currently unavailable.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Fixtures/ }));
    expect(screen.getByText("Fixtures are currently unavailable.")).toBeInTheDocument();
  });

  it("renders available fixtures when expanded", () => {
    state.fixtures = {
      error: null,
      data: {
        currentGw: 1,
        fixtures: { ARS: [{ gw: 1, home: true, opponent: "CHE", atkFdr: 2, defFdr: 3 }] },
      },
    };
    renderPage(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: /Fixtures/ }));
    expect(screen.getByText("CHE")).toBeInTheDocument();
    expect(screen.queryByText("Fixtures are currently unavailable.")).not.toBeInTheDocument();
  });

  it("opens the fixture difficulty key alongside the fixtures", () => {
    // The badges are a digit and a colour. Nothing said what either meant.
    state.fixtures = {
      error: null,
      data: {
        currentGw: 1,
        fixtures: { ARS: [{ gw: 1, home: true, opponent: "CHE", atkFdr: 2, defFdr: 3 }] },
      },
    };
    renderPage(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: /Fixtures/ }));
    expect(screen.getByText(/Fixture difficulty for that team/)).toBeInTheDocument();
    expect(screen.getByText("Very Easy")).toBeInTheDocument();
    expect(screen.getByText("Very Hard")).toBeInTheDocument();
  });

  it("prioritizes search guidance and retains flagged guidance without a search", () => {
    renderPage(<Dashboard />, "/?flagged=1&pos=DEF");
    expect(screen.getByText(/No flagged players in this position/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search players" }), {
      target: { value: "missing" },
    });
    expect(screen.getByText("Try a different search or adjust your filters.")).toBeInTheDocument();
    expect(screen.queryByText(/No flagged players in this position/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search players" }), {
      target: { value: "" },
    });
    expect(screen.getByText(/No flagged players in this position/)).toBeInTheDocument();
  });
});

describe("Dashboard row disclosure", () => {
  const renderDashboard = () =>
    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

  it("exposes each row's detail as a button a keyboard can reach", () => {
    renderDashboard();
    const toggle = screen.getByRole("button", { name: /Why Player 1 is predicted/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("reports the row as expanded once opened", () => {
    renderDashboard();
    const toggle = screen.getByRole("button", { name: /Why Player 1 is predicted/ });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
  });

  it("links each player name to their page", () => {
    renderDashboard();
    const links = screen.getAllByRole("link", { name: "Player 1" });
    expect(links.length).toBeGreaterThan(0);
    links.forEach((a) => expect(a).toHaveAttribute("href", "/player/1"));
  });
});

describe("Dashboard panels", () => {
  // Fixtures, Differentials, Goals vs xG and Price Watch were two different
  // mechanisms: a disclosure above the table and a tab strip below it, with
  // fifty rows in between. These assert they now behave as one accordion.
  const chip = (name) => screen.getByRole("button", { name: new RegExp(`^${name}`) });

  it("starts with every panel closed", () => {
    renderPage(<Dashboard />);
    for (const name of ["Fixtures", "Differentials", "Goals vs xG", "Price Watch"]) {
      expect(chip(name)).toHaveAttribute("aria-expanded", "false");
    }
  });

  it("opens a panel on click and closes it on a second click", () => {
    renderPage(<Dashboard />);
    fireEvent.click(chip("Differentials"));
    expect(chip("Differentials")).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(chip("Differentials"));
    expect(chip("Differentials")).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps only one panel open at a time", () => {
    renderPage(<Dashboard />);
    fireEvent.click(chip("Differentials"));
    fireEvent.click(chip("Price Watch"));
    expect(chip("Price Watch")).toHaveAttribute("aria-expanded", "true");
    expect(chip("Differentials")).toHaveAttribute("aria-expanded", "false");
  });

  it("opens the panel named in the address bar, so a link can point at one", () => {
    renderPage(<Dashboard />, "/?panel=xg");
    expect(chip("Goals vs xG")).toHaveAttribute("aria-expanded", "true");
  });

  it("sits above the table rather than below it", () => {
    // The whole point of the move: a reader should not have to pass fifty
    // rows and a pagination bar to find out these panels exist.
    renderPage(<Dashboard />, "/?panel=differentials");
    const panel = document.getElementById("dashboard-panel");
    const table = screen.getByRole("heading", { name: "Player predictions" });
    expect(panel.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("Accuracy XI pitch and search", () => {
  it("keeps the pitch behind a button, because it is 520px of page", () => {
    renderPage(<Accuracy />);
    const button = screen.getByRole("button", { name: /The 11 that this model chose/ });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(document.getElementById("accuracy-xi-pitch")).toBeNull();
  });

  it("expands to the pitch and collapses again on a second click", () => {
    renderPage(<Accuracy />);
    const button = screen.getByRole("button", { name: /The 11 that this model chose/ });
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById("accuracy-xi-pitch")).not.toBeNull();
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "false");
    // Kept mounted so it can slide shut, and inert so nothing in it is reachable.
    expect(document.getElementById("accuracy-xi-pitch").closest("[inert]")).not.toBeNull();
  });

  it("narrows the table to the searched player", () => {
    renderPage(<Accuracy />);
    expect(screen.getByText("Result 1")).toBeInTheDocument();
    expect(screen.getByText("Result 2")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search players" }), {
      target: { value: "result 2" },
    });
    expect(screen.getByText("Result 2")).toBeInTheDocument();
    expect(screen.queryByText("Result 1")).not.toBeInTheDocument();
  });

  it("returns to page one when a search is typed", () => {
    // Searching from page 3 would otherwise land on an empty page, because
    // the matches fit on page 1 and the page number does not reset.
    renderPage(<Accuracy />);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Result 51")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search players" }), {
      target: { value: "result 2" },
    });
    expect(screen.getByText("Result 2")).toBeInTheDocument();
  });
});

describe("Accuracy ranking opens a model's team", () => {
  it("switches to the clicked model, opens its eleven and scrolls to it", () => {
    state.rivalXi = {
      points: 70,
      average_manager: 55,
      highest: 139,
      players: [{ element: 9, name: "Rival Keeper", position: "GK", actual: 3, captain: true }],
    };
    renderPage(<Accuracy />);
    // The rival tops the week, so the page opens on it with both pitches shut.
    expect(screen.getByText("Rival picked")).toBeInTheDocument();
    const chose = screen.getByRole("button", { name: /The 11 that this model chose/ });
    expect(chose).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(screen.getByRole("button", { name: /See the ranking/ }));
    fireEvent.click(screen.getByRole("button", { name: /^2\s*Model/ }));

    expect(screen.getAllByText("Model picked").length).toBeGreaterThan(0);
    expect(chose).toHaveAttribute("aria-expanded", "true");
    const section = document.getElementById("accuracy-xi-pitch").closest("[tabindex='-1']");
    expect(section.scrollIntoView).toHaveBeenCalled();
    expect(section).toHaveFocus();
  });
});

describe("Accuracy comparison track", () => {
  // The track is meant to be what the eye lands on, so its figures carry
  // weight classes rather than being the smallest text on the page.
  const track = () => screen.getByText("average").closest("div");

  it("prints the average and the best as figures on the track", () => {
    renderPage(<Accuracy />);
    expect(screen.getByText("average")).toBeInTheDocument();
    expect(screen.getByText("best")).toBeInTheDocument();
    expect(screen.getByText("0")).toBeInTheDocument();
  });

  it("pins the average to its own position rather than the middle", () => {
    // 55 of 139 is 39.6%. Laid out by the flex it would sit at 50% whatever
    // the value was, which is worse than no label: it would claim a position.
    renderPage(<Accuracy />);
    const pinned = screen.getByText("average").parentElement;
    expect(pinned.style.left).toBe("39.568345323741006%");
  });

  it("gives the figures more weight than the words beside them", () => {
    renderPage(<Accuracy />);
    const avg = within(track()).getByText("55");
    expect(avg.className).toMatch(/font-bold/);
    expect(avg.className).toMatch(/text-base/);
  });
});

describe("Accuracy pitch kits", () => {
  // Every shirt rendered in the neutral grey because the accuracy log carried
  // no club. It does now, and the predictions file covers a snapshot written
  // before it did.
  it("falls back to the predictions file when the log has no club", () => {
    renderPage(<Accuracy />);
    fireEvent.click(screen.getByRole("button", { name: /The 11 that this model chose/ }));
    // Element 3 is the captain in the mock XI and has no team on its row.
    const card = screen.getByText("Mid").parentElement;
    expect(card.querySelector("svg").textContent).toBe("MCI");
  });
});

describe("Accuracy model selector placement", () => {
  // It governs the totals, the track, both pitches and the table, so it
  // belongs with the page heading rather than looking like a table filter.
  it("sits above the result, not down beside the table", () => {
    renderPage(<Accuracy />);
    const picker = screen.getByRole("combobox");
    const tableHeading = screen.getByRole("heading", { name: "Every player, by model" });
    const after = picker.compareDocumentPosition(tableHeading) & Node.DOCUMENT_POSITION_FOLLOWING;
    expect(after).toBeTruthy();
  });

  it("stays reachable for a model with no logged eleven", () => {
    // The result block does not render without an XI. If the selector lived
    // inside it, picking such a model would remove the only way back.
    renderPage(<Accuracy />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "model" } });
    expect(screen.getByRole("combobox")).toBeInTheDocument();
  });
});

// From review on #67. Neither child of the header row can shrink: the segment
// group holds four labels and the selector holds a model name.
describe("dashboard header at phone width", () => {
  const segment = () => screen.getByRole("button", { name: /^Fixtures/ });

  it("lets the header row wrap", () => {
    renderPage(<Dashboard />);
    const row = segment().closest(".flex.flex-wrap.items-center.justify-between");
    expect(row).not.toBeNull();
  });

  it("lets the segment group itself wrap, since the row cannot split it", () => {
    renderPage(<Dashboard />);
    // The wrap lives in the shared .segmented class now, and jsdom applies no
    // stylesheet, so this asserts the group uses that class. That the class
    // itself wraps is checked against the built CSS, not here.
    expect(segment().parentElement.className).toContain("segmented");
  });
});

// One gameweek says very little: an eleven can be well chosen and still land a
// badly. The job has been writing this record since its first run and the page
// never read it.
describe("season history", () => {
  const toggle = () => screen.getByRole("button", { name: /all season/ });
  const open = () => {
    renderPage(<Accuracy />);
    fireEvent.click(toggle());
  };
  const figure = (label) =>
    screen.getAllByText(label).find((el) => el.className.includes("uppercase"))
      .previousElementSibling.textContent;

  it("stays behind a button, like the two pitches", () => {
    renderPage(<Accuracy />);
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Gameweeks it beat the average")).toBeNull();
  });

  it("leads with figures rather than a paragraph", () => {
    open();
    expect(figure("Scored by this model's eleven")).toBe("100pts");
    expect(figure("Scored by the average manager")).toBe("98pts");
    expect(figure("Gameweeks it beat the average")).toBe("1 of 2");
  });

  // The average manager used to be summed over whichever gameweeks the chosen
  // model had an eleven for, so switching models moved the yardstick as well
  // as the figure being measured.
  it("holds the average manager still when the model changes", () => {
    open();
    const card = document.getElementById("accuracy-season");
    const average = () => figure("Scored by the average manager");

    expect(average()).toBe("98pts");
    fireEvent.change(within(card).getByRole("combobox"), { target: { value: "rival" } });
    expect(average()).toBe("98pts");
  });

  it("gives the headline the same total as the model's own bar", () => {
    open();
    const totals = screen.getByLabelText("Each model's total over the same gameweeks");
    expect(totals.textContent).toContain(
      figure("Scored by this model's eleven").replace("pts", "")
    );
  });

  it("totals every model over the weeks they all have, not their own best run", () => {
    // The rival has no eleven in week 1, so a total over all three weeks would
    // let the model win by turning up rather than by scoring.
    open();
    expect(screen.getByText("Every model, same 2 gameweeks.")).toBeInTheDocument();
    const totals = screen.getByLabelText("Each model's total over the same gameweeks");
    expect(totals.textContent).toContain("100");
    expect(totals.textContent).toContain("64");
  });

  it("says the elevens were never actually played", () => {
    open();
    expect(screen.getByText(/No one played these elevens/)).toBeInTheDocument();
  });

  it("names the two colours rather than leaving them to be guessed", () => {
    open();
    // getByText matches the Swatch wrapper, and the colour chip is its first
    // child rather than a sibling.
    const legend = screen.getByText("Average manager");
    expect(legend.firstElementChild.className).toContain("bg-info-500");
  });
});

describe("season history model selector", () => {
  const open = () => {
    renderPage(<Accuracy />);
    fireEvent.click(screen.getByRole("button", { name: /all season/ }));
  };

  it("has its own, since the page's sits a long scroll above", () => {
    open();
    const inCard = within(document.getElementById("accuracy-season"));
    expect(inCard.getByRole("combobox")).toBeInTheDocument();
  });

  // The season card used to sit inside the block that renders this gameweek's
  // eleven, so choosing a model with none took the card and its own selector
  // down together, leaving no way back.
  it("survives a model that has no eleven for the current gameweek", () => {
    open();
    const card = document.getElementById("accuracy-season");
    fireEvent.change(within(card).getByRole("combobox"), { target: { value: "rival" } });
    expect(document.getElementById("accuracy-season")).not.toBeNull();
  });

  it("drives the same choice as the one at the top of the page", () => {
    open();
    const card = document.getElementById("accuracy-season");
    fireEvent.change(within(card).getByRole("combobox"), { target: { value: "rival" } });

    // Both selectors now read "rival", and the card's figures follow it: the
    // rival's 44 + 20 over the two weeks it has an eleven for.
    for (const select of screen.getAllByRole("combobox")) {
      expect(select).toHaveValue("rival");
    }
    const caption = screen
      .getAllByText("Scored by this model's eleven")
      .find((el) => el.className.includes("uppercase"));
    // The rival's 44 + 20 over the two weeks every model has an eleven for.
    expect(caption.previousElementSibling.textContent).toBe("64pts");
  });
});

// A gameweek arrives before FPL has published its average, or with no eleven
// logged for the default model, and the file carries a null either way.
describe("season history with an incomplete gameweek", () => {
  const withWeeks = (history) => {
    state.history = history;
    renderPage(<Accuracy />);
    fireEvent.click(screen.getByRole("button", { name: /all season/ }));
  };

  const full = (gw) => ({
    gameweek: gw,
    models: { model: { spearman: 0.7, points: 50 }, rival: { spearman: 0.6, points: 40 } },
    xi: { points: 50, average_manager: 45 },
  });

  it("skips a gameweek whose average FPL has not published", () => {
    withWeeks([full(1), { ...full(2), xi: { points: 50, average_manager: null } }]);
    // Week 2 is dropped rather than summed, so the average stays week 1's 45.
    const average = screen
      .getAllByText("Scored by the average manager")
      .find((el) => el.className.includes("uppercase"));
    expect(average.previousElementSibling.textContent).toBe("45pts");
  });

  it("skips a gameweek with no eleven block at all", () => {
    withWeeks([full(1), { ...full(2), xi: null }]);
    const average = screen
      .getAllByText("Scored by the average manager")
      .find((el) => el.className.includes("uppercase"));
    expect(average.previousElementSibling.textContent).toBe("45pts");
  });

  it("shows nothing rather than NaN when no gameweek is usable", () => {
    withWeeks([{ ...full(1), xi: null }]);
    expect(screen.queryByText("Scored by the average manager")).toBeNull();
  });
});
