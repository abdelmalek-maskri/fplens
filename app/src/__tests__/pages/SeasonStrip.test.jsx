import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import SeasonStrip from "../../pages/accuracy/SeasonStrip";

// The state on 2026-12-15: GW14 scored, GW15 played over the weekend and not
// scored yet, GW16 next. Kickoffs at midday so dates hold in any time zone.
const CALENDAR = {
  15: { from: "2026-12-12T12:00:00Z", to: "2026-12-14T12:00:00Z" },
  16: { from: "2026-12-19T12:30:00Z", to: "2026-12-21T12:00:00Z" },
};
const NOW = Date.parse("2026-12-15T09:00:00Z");

const strip = (context, calendar = CALENDAR) =>
  render(
    <MemoryRouter>
      <SeasonStrip
        context={context}
        calendar={calendar}
        deadline="2026-12-19T11:00:00Z"
        now={NOW}
      />
    </MemoryRouter>
  ).container.textContent;

describe("SeasonStrip", () => {
  it("dates the gameweek played but not checked", () => {
    const text = strip({ note: "x", next: 16, inPlay: null, unchecked: [15, 15] });
    expect(text).toContain(
      "Gameweek 15 was played Sat 12 to Mon 14 Dec. Results are not checked yet."
    );
  });

  it("says a gameweek still running will be checked once it ends", () => {
    const text = strip(
      { note: "x", next: 17, inPlay: null, unchecked: [16, 16] },
      {
        16: { from: "2026-12-19T12:00:00Z", to: "2026-12-21T12:00:00Z" },
      }
    );
    expect(text).toContain(
      "Gameweek 16 is being played Sat 19 to Mon 21 Dec. Results will show once it ends."
    );
    expect(text).not.toContain("·");
  });

  it("gives the next gameweek its deadline, with a way to its predictions", () => {
    const text = strip({ note: null, next: 16, inPlay: null, unchecked: null });
    expect(text).toMatch(/Gameweek 16 is next, deadline Sat 19 Dec at \d\d:\d\d\./);
    expect(screen.getByRole("link", { name: "See its predictions →" })).toBeInTheDocument();
  });

  it("says when a gameweek in play ends", () => {
    const text = strip({ note: null, next: null, inPlay: 16, unchecked: null });
    expect(text).toContain("Gameweek 16 is being played and ends Mon 21 Dec.");
  });

  it("leaves dates out when the file has no calendar yet", () => {
    // accuracy.json written before the job recorded kickoffs.
    const text = strip({ note: "x", next: 16, inPlay: null, unchecked: [15, 15] }, null);
    expect(text).toContain("Gameweek 15 has been played. Results are not checked yet.");
  });

  it("centres one half when the other has nothing to say", () => {
    // Scoring caught up: only the next gameweek is left, and on the right edge
    // it looked as if the left half had failed to load.
    render(
      <MemoryRouter>
        <SeasonStrip
          context={{ note: null, next: 16, inPlay: null, unchecked: null }}
          calendar={CALENDAR}
          deadline="2026-12-19T11:00:00Z"
          now={NOW}
        />
      </MemoryRouter>
    );
    const link = screen.getByRole("link", { name: "See its predictions →" });
    expect(link.parentElement).toHaveClass("justify-center");
    expect(link.parentElement).not.toHaveClass("sm:ml-auto");
  });

  it("keeps the two halves apart when both have something to say", () => {
    strip({ note: "x", next: 16, inPlay: null, unchecked: [15, 15] });
    const link = screen.getByRole("link", { name: "See its predictions →" });
    expect(link.parentElement).toHaveClass("sm:ml-auto", "sm:border-l");
  });

  it("renders nothing when there is nothing to say", () => {
    expect(strip({ note: null, next: null, inPlay: null, unchecked: null })).toBe("");
  });

  describe("matches", () => {
    const MATCHES = {
      16: [
        {
          home: "ARS",
          away: "CHE",
          kickoff: "2026-12-19T12:30:00Z",
          home_score: 2,
          away_score: 1,
          home_scorers: [
            { name: "Saka", goals: 1, own_goal: false },
            { name: "Colwill", goals: 1, own_goal: true },
          ],
          away_scorers: [{ name: "Palmer", goals: 1, own_goal: false }],
          home_assists: [{ name: "Ødegaard", assists: 1 }],
          away_assists: [],
          finished: true,
        },
        {
          home: "LIV",
          away: "MUN",
          kickoff: "2026-12-20T12:00:00Z",
          home_score: 0,
          away_score: 0,
          finished: false,
        },
        {
          home: "EVE",
          away: "FUL",
          kickoff: "2026-12-21T12:00:00Z",
          home_score: null,
          away_score: null,
          finished: false,
        },
      ],
    };
    const RUNNING = { 16: { from: "2026-12-19T12:30:00Z", to: "2026-12-21T12:00:00Z" } };

    const withMatches = (context, matches = MATCHES) =>
      render(
        <MemoryRouter>
          <SeasonStrip
            context={context}
            calendar={RUNNING}
            matches={matches}
            updatedAt="2026-12-20T12:00:00Z"
            deadline="2026-12-26T11:00:00Z"
            now={NOW}
          />
        </MemoryRouter>
      );

    it("keeps them closed until asked", () => {
      withMatches({ note: "x", next: 17, inPlay: null, unchecked: [16, 16] });
      const button = screen.getByRole("button", { name: /Matches/ });
      expect(button).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByText("ARS")).not.toBeInTheDocument();
    });

    it("shows scores for played matches and kickoff times for the rest", () => {
      withMatches({ note: "x", next: 17, inPlay: null, unchecked: [16, 16] });
      fireEvent.click(screen.getByRole("button", { name: /Matches/ }));

      expect(screen.getByRole("button", { name: /Hide matches/ })).toHaveAttribute(
        "aria-expanded",
        "true"
      );
      expect(screen.getByText("ARS")).toBeInTheDocument();
      expect(screen.getByText(/2 : 1/)).toBeInTheDocument();
      // A score while the match is unfinished is only as new as the last run.
      expect(screen.getByText("in progress")).toBeInTheDocument();
      // Not started: a time, not a 0 : 0.
      expect(screen.getAllByText(/: /)).toHaveLength(2);
      expect(screen.getByText(/Scores as of Sun 20 Dec at/)).toBeInTheDocument();
    });

    it("lists goals and assists apart under each side, own goals marked", () => {
      withMatches({ note: "x", next: 17, inPlay: null, unchecked: [16, 16] });
      fireEvent.click(screen.getByRole("button", { name: /Matches/ }));

      const home = within(screen.getByRole("list", { name: "ARS goals" }));
      expect(home.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
        "Saka",
        "Colwill (OG)",
      ]);
      const away = within(screen.getByRole("list", { name: "CHE goals" }));
      expect(away.getByText("Palmer")).toBeInTheDocument();
      // Assists are a list of their own, so a reader never takes one for a goal.
      const assists = within(screen.getByRole("list", { name: "ARS assists" }));
      expect(assists.getByText("Ødegaard")).toBeInTheDocument();
      expect(screen.queryByRole("list", { name: "CHE assists" })).not.toBeInTheDocument();
      // A 0-0 and a match not started have no scorers to list.
      expect(screen.queryByRole("list", { name: "LIV goals" })).not.toBeInTheDocument();
    });

    it("offers them for a gameweek in play once its deadline has gone", () => {
      withMatches({ note: null, next: null, inPlay: 16, unchecked: null });
      expect(screen.getByRole("button", { name: /Matches/ })).toBeInTheDocument();
    });

    it("opens the gameweek in play too when an earlier one is still unchecked", () => {
      // GW15 played but not scored, GW16 already under way: both lists.
      const both = {
        15: [{ ...MATCHES[16][0], home: "BRE", away: "NEW" }],
        16: MATCHES[16],
      };
      withMatches({ note: "x", next: null, inPlay: 16, unchecked: [15, 15] }, both);
      expect(screen.getAllByRole("button", { name: /Matches/ })).toHaveLength(1);
      fireEvent.click(screen.getByRole("button", { name: /Matches/ }));
      expect(screen.getByText("Gameweek 15")).toBeInTheDocument();
      expect(screen.getByText("Gameweek 16")).toBeInTheDocument();
      expect(screen.getByText("BRE")).toBeInTheDocument();
      expect(screen.getByText("LIV")).toBeInTheDocument();
    });

    it("offers no button when the file has no matches for that gameweek", () => {
      withMatches({ note: "x", next: 17, inPlay: null, unchecked: [16, 16] }, null);
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });
  });
});
