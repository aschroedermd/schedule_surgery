// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { it, expect } from "vitest";
import { AppRosterAdmin } from "./AppRosterAdmin";
import { createInitialState } from "../server/sampleData";
import { updateRoster, publishTeam } from "../server/appRoster";
import { SERVICE_LINES } from "../shared/types";
import type { AppGroup } from "../shared/appCoverage";
import { matchesTeam, ServiceDay } from "./ServiceTeams";

it("creates and selects a group, adds a profile and keeps it separate from service-wide coverage", async () => {
  const state = createInitialState();
  const div = document.createElement("div");
  document.body.append(div);
  const root = createRoot(div);
  function Harness() {
    const [groups, setGroups] = useState<AppGroup[]>([]);
    return <AppRosterAdmin groups={groups} services={[...SERVICE_LINES]} initialService="Peds" users={[]}
      save={async change => {
        const next = updateRoster({ ...state, appGroups: groups }, change);
        setGroups(next);
        state.appTeams = next.map(group => publishTeam(group));
        return next;
      }} />;
  }
  async function click(label: string) {
    const target = [...div.querySelectorAll("button")].find(button => button.textContent === label)!;
    await act(async () => target.click());
  }
  function enter(label: string, value: string) {
    const input = [...div.querySelectorAll("label")].find(item => item.textContent?.includes(label))!.querySelector("input")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  try {
    act(() => root.render(<Harness />));
    await click("New group");
    enter("Group name", "Consults");
    await click("Create group");
    const select = div.querySelectorAll("select")[1];
    expect(select.selectedOptions[0].textContent).toContain("Consults");
    enter("Schedule name", "Morgan");
    await click("Add APP");
    const team = state.appTeams![0];
    expect(team.providers[0].name).toBe("Morgan");
    expect(matchesTeam(team, "morgan")).toBe(true);
    act(() => { select.value = ""; select.dispatchEvent(new Event("change", { bubbles: true })); });
    enter("Schedule name", "Garcia");
    await click("Add APP");
    expect(state.appTeams![1].serviceWide).toBe(true);
    const date = "2027-03-23";
    state.appTeams![0].coverage[date] = [{ name: "Morgan", providerId: team.providers[0].id }];
    act(() => root.render(<ServiceDay service="Peds" state={state} date={date} />));
    expect(div.textContent).toContain("Consults APP");
    expect(div.textContent).toContain("Morgan");
    act(() => root.render(<ServiceDay service="Vascular" state={state} date={date} />));
    expect(div.textContent).toBe("");
  } finally {
    act(() => root.unmount());
    div.remove();
  }
});
