import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import MyTeam from "../../pages/MyTeam";

const asked = vi.hoisted(() => []);

vi.mock("../../hooks", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useFixtures: () => ({ data: null, error: null }),
    useTeam: (id) => {
      asked.push(id);
      return { data: null, isLoading: false, error: null };
    },
  };
});

const renderPage = (route = "/my-team") =>
  render(
    <MemoryRouter initialEntries={[route]}>
      <MyTeam />
    </MemoryRouter>
  );

const idBox = () => screen.getByLabelText("FPL Team ID");

beforeEach(() => {
  localStorage.clear();
  asked.length = 0;
});

// A saved ID used to load the moment the page opened, so arriving here meant
// watching a fetch nobody had asked for, with an ID already in the box.
describe("my team entry", () => {
  it("does not load a remembered team on arrival", () => {
    localStorage.setItem("fpl_id", "3935276");
    renderPage();
    expect(asked).toEqual([null]);
  });

  it("leaves the box empty for the reader to fill", () => {
    localStorage.setItem("fpl_id", "3935276");
    renderPage();
    expect(idBox()).toHaveValue("");
  });

  it("still loads an ID that came from the address bar", () => {
    // Someone following a link they chose, which is a decision already made.
    renderPage("/my-team?fpl_id=3935276");
    expect(asked).toContain("3935276");
  });

  it("loads the ID that was typed, once it is submitted", () => {
    renderPage();
    fireEvent.change(idBox(), { target: { value: "3935276" } });
    expect(asked).not.toContain("3935276");

    fireEvent.click(screen.getByRole("button", { name: "Load" }));
    expect(asked).toContain("3935276");
  });

  it("keeps a remembered team one click away under Recent", () => {
    localStorage.setItem(
      "fpl_id_history",
      JSON.stringify([{ id: "3935276", manager: "A Manager", teamName: "A Team", time: 1 }])
    );
    renderPage();
    fireEvent.click(screen.getByText("A Team"));
    expect(asked).toContain("3935276");
  });
});
