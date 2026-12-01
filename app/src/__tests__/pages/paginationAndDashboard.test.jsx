import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Dashboard from "../../pages/Dashboard";
import Accuracy from "../../pages/Accuracy";

const state = vi.hoisted(() => ({ fixtures: { data: null, error: null } }));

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
    names: { model: "Model" },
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
    },
  };
  return {
    ...actual,
    usePredictions: () => ({ data: { predictions }, models: [], isLoading: false, error: null }),
    useFixtures: () => state.fixtures,
    useAccuracy: () => ({
      data: accuracy,
      isLoading: false,
      error: null,
    }),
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
    fireEvent.change(screen.getByRole("textbox", { name: "Search players" }), {
      target: { value: "missing" },
    });
    expect(screen.getByText("Try a different search or adjust your filters.")).toBeInTheDocument();
    expect(screen.queryByText(/No flagged players in this position/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Search players" }), {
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
    expect(document.getElementById("accuracy-xi-pitch")).toBeNull();
  });

  it("narrows the table to the searched player", () => {
    renderPage(<Accuracy />);
    expect(screen.getByText("Result 1")).toBeInTheDocument();
    expect(screen.getByText("Result 2")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Search players" }), {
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
    fireEvent.change(screen.getByRole("textbox", { name: "Search players" }), {
      target: { value: "result 2" },
    });
    expect(screen.getByText("Result 2")).toBeInTheDocument();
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
