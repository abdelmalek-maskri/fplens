import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Layout from "../../components/layout/Layout";
import { ROUTE_META } from "../../lib/routeMeta";

vi.mock("../../hooks/useGameweek", () => ({ useGameweek: () => ({ data: null }) }));

const state = vi.hoisted(() => ({ prefetched: 0 }));
vi.mock("../../lib/api", () => ({
  prefetchNews: () => {
    state.prefetched += 1;
  },
}));

// happy-dom has matchMedia but no way to move the viewport, so the listener is
// driven directly. `matches` starts false, i.e. a phone-width screen.
let listeners = [];
let desktop = false;
let idleCallbacks = [];

beforeEach(() => {
  listeners = [];
  desktop = false;
  state.prefetched = 0;
  idleCallbacks = [];
  window.requestIdleCallback = (fn) => idleCallbacks.push(fn);
  window.cancelIdleCallback = () => {};
  window.matchMedia = vi.fn(() => ({
    get matches() {
      return desktop;
    },
    addEventListener: (_, fn) => listeners.push(fn),
    removeEventListener: (_, fn) => {
      listeners = listeners.filter((l) => l !== fn);
    },
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
});

const renderLayout = (route = "/") =>
  render(
    <MemoryRouter initialEntries={[route]}>
      <Layout>
        <p>page</p>
      </Layout>
    </MemoryRouter>
  );

const menuButton = () => screen.getByRole("button", { name: "Toggle menu" });
const crossToDesktop = () =>
  act(() => {
    desktop = true;
    listeners.forEach((fn) => fn({ matches: true }));
  });

describe("mobile drawer", () => {
  it("marks itself a dialog only while open", () => {
    renderLayout();
    const drawer = screen.getByLabelText("Site navigation");
    expect(drawer).not.toHaveAttribute("aria-modal");

    fireEvent.click(menuButton());
    expect(drawer).toHaveAttribute("aria-modal", "true");
    expect(drawer).toHaveAttribute("role", "dialog");
  });

  // Safari does not focus a button when it is clicked, so capturing
  // document.activeElement on open would store <body> and lose focus here.
  it("returns focus to the menu button on close", () => {
    renderLayout();
    fireEvent.click(menuButton());
    expect(menuButton()).not.toHaveFocus();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(menuButton()).toHaveFocus();
  });

  it("does not steal focus before it has ever opened", () => {
    renderLayout();
    expect(menuButton()).not.toHaveFocus();
  });

  // The backdrop is a click-catcher. Naming it put two identical "Close menu"
  // entries in the screen reader's element list with nothing to tell them
  // apart, and a viewport-sized button in the tab order.
  it("leaves exactly one way out named for a screen reader", () => {
    renderLayout();
    fireEvent.click(menuButton());
    expect(screen.getAllByRole("button", { name: "Close menu" })).toHaveLength(1);
  });

  it("still closes when the backdrop is clicked", () => {
    const { container } = renderLayout();
    fireEvent.click(menuButton());
    const backdrop = container.querySelector('[aria-hidden="true"][tabindex="-1"]');
    expect(backdrop).toBeInTheDocument();

    fireEvent.click(backdrop);
    expect(screen.getByLabelText("Site navigation")).not.toHaveAttribute("aria-modal");
  });

  // The backdrop and close button are lg:hidden, so leaving the drawer "open"
  // past that breakpoint keeps aria-modal over a sidebar that is just part of
  // the page, walling a screen reader off from content it can see.
  it("stops being a dialog when the viewport reaches desktop", () => {
    renderLayout();
    fireEvent.click(menuButton());
    expect(screen.getByLabelText("Site navigation")).toHaveAttribute("aria-modal", "true");

    crossToDesktop();
    const drawer = screen.getByLabelText("Site navigation");
    expect(drawer).not.toHaveAttribute("aria-modal");
    expect(drawer).not.toHaveAttribute("role");
  });
});

// The news fetch can take two minutes on a cold instance. Starting it only
// when someone opens that page meant a reader who had been on the site for a
// minute still waited the full time.
describe("news prefetch", () => {
  it("starts the news fetch from the shell, not from the news page", () => {
    renderLayout();
    act(() => idleCallbacks.forEach((fn) => fn()));
    expect(state.prefetched).toBe(1);
  });

  it("waits for idle, so it does not compete with the first paint", () => {
    renderLayout();
    expect(state.prefetched).toBe(0);
  });

  it("falls back to a timer where requestIdleCallback is missing", () => {
    // Safari has none. Without the fallback the prefetch would simply never
    // run there, which is the browser least able to afford the wait.
    window.requestIdleCallback = undefined;
    vi.useFakeTimers();
    renderLayout();
    act(() => vi.advanceTimersByTime(2000));
    vi.useRealTimers();
    expect(state.prefetched).toBe(1);
  });
});

// The site had no heading anywhere: measured on the dashboard, nothing in the
// body was larger than 16px, so nothing could announce itself.
describe("page heading", () => {
  const heading = () => screen.queryByRole("heading", { level: 1 });

  it("names the page it is on", () => {
    renderLayout("/accuracy");
    expect(heading()).toHaveTextContent("Accuracy");
  });

  it("reads its name from the same place as the tab title", () => {
    // One source, so the heading, the tab title and the per-route HTML head
    // cannot drift apart.
    renderLayout("/news");
    expect(heading()).toHaveTextContent(ROUTE_META["/news"].name);
  });

  it("leaves a player's page alone, since that opens with their name", () => {
    renderLayout("/player/42");
    expect(heading()).toBeNull();
  });

  it("leaves an unknown route alone", () => {
    renderLayout("/missing");
    expect(heading()).toBeNull();
  });
});
