// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { createInitialState } from "../server/sampleData";
import { publishTeam } from "../server/appRoster";
import { initialGroup, initialShifts } from "../server/fixtures/appCoverage";
import { AppCoverageEditor } from "./AppCoverageEditor";

it("previews only blank dates, protects holiday exceptions and blocks stale drafts", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-23T15:00:00Z"));
  const div = document.createElement("div");
  document.body.append(div);
  const root = createRoot(div);
  const publish = vi.fn(async () => {});
  const onDirty = vi.fn();
  const state = createInitialState();
  function render(changed = false) {
    const team = publishTeam(initialGroup, { ...initialShifts, "ccvs-morgan": { ...initialShifts["ccvs-morgan"], "2026-12-15": "08:00–16:00", "2026-12-16": "working",
      "2026-12-22": changed ? "working" : "" } }, "ccvs-morgan");
    act(() => root.render(<AppCoverageEditor state={{ ...state, appTeams: [team] }}
      publish={publish} onDirty={onDirty} />));
  }
  function button(label: string) {
    return [...div.querySelectorAll("button")].find(item => item.textContent?.includes(label))!;
  }
  try {
    render();
    act(() => button("Copy last week").click());
    expect(onDirty).toHaveBeenLastCalledWith(true);
    expect(div.querySelectorAll('input[type="time"]')).toHaveLength(2);
    expect(div.querySelectorAll("select")[2].value).toBe("off");
    render(true);
    expect(button("Publish 1 change").disabled).toBe(true);
    act(() => button("Discard draft").click());
    const select = div.querySelector("select")!;
    act(() => { select.value = "off"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    await act(async () => button("Publish 1 change").click());
    expect(publish).toHaveBeenCalledWith({ providerId: "ccvs-morgan", changes: [
      { date: "2026-12-21", expected: "working", value: "off" }
    ] });
    expect(div.textContent).toContain("Coverage published");
  } finally {
    act(() => root.unmount());
    div.remove();
    vi.useRealTimers();
  }
});
