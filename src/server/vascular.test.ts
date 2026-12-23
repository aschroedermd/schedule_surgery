import { describe, expect, it } from "vitest";
import { applyCoverageUpdate, publishTeam } from "./appRoster";
import { initialGroup, initialShifts } from "./fixtures/appCoverage";
import type { CoverageOverrides } from "../shared/appCoverage";
function publishedCoverage(overrides?: CoverageOverrides) {
  return publishTeam(initialGroup, overrides ?? initialShifts).coverage;
}
import { createInitialState } from "./sampleData";
import { MemoryStateStore } from "./store";

describe("APP publishing", () => {
  const providerId = "ccvs-morgan";
  const date = "2026-12-22";
  const edit = { date, expected: "working", value: "07:15–16:30" };
  const body = { providerId, changes: [edit] };

  it("keeps the other APP, persists removals and detects stale updates", async () => {
    const appCoverageOverrides = applyCoverageUpdate(initialShifts, providerId, body, [initialGroup]);
    const store = new MemoryStateStore(createInitialState());
    await store.save({ ...await store.load(), appCoverageOverrides });
    const saved = (await store.load()).appCoverageOverrides;
    expect(publishedCoverage(saved)[date]).toEqual([
      { providerId: "ccvs-taylor", name: "Taylor", hours: "08:00–15:30" }, { providerId: "ccvs-morgan", name: "Morgan", hours: edit.value }
    ]);
    expect(() => applyCoverageUpdate(saved, providerId, body, [initialGroup])).toThrow(/changed elsewhere/);
    const next = applyCoverageUpdate(saved, providerId, { providerId, changes: [
      { date, expected: edit.value, value: "" },
      { date: "2027-01-24", expected: "", value: "off" }
    ] }, [initialGroup]);
    expect(publishedCoverage(next)[date]).toEqual([{ providerId: "ccvs-taylor", name: "Taylor", hours: "08:00–15:30" }]);
    expect(publishedCoverage(next)["2027-01-24"]).toEqual([{ providerId: "ccvs-morgan", name: "Morgan", off: true }]);
    expect(publishedCoverage()[date]).toHaveLength(2);
  });

  it("rejects unlinked, cross-profile and malformed updates atomically", () => {
    for (const id of [undefined, "ccvs-taylor"] as const) {
      expect(() => applyCoverageUpdate({}, id, body, [initialGroup])).toThrow(/linked/);
    }
    for (const change of [
      { date: "2026-02-30" }, { date }, { value: "22:00–03:00" }, { value: "24:00–25:00" },
      { value: "09:00–09:00" }, { name: "Taylor" }, { note: "text" }
    ]) {
      const original = structuredClone(initialShifts);
      const changes = [edit, { date: "2026-12-23", expected: "off", value: "working", ...change }];
      expect(() => applyCoverageUpdate(original, providerId, { providerId, changes }, [initialGroup])).toThrow();
      expect(original).toEqual(initialShifts);
    }
  });
});

it("imports private CCVS data once and leaves unrelated profiles intact", async () => {
  const { bootstrapCcvs, updateRoster } = await import("./appRoster");
  const state = createInitialState();
  state.appGroups = updateRoster(state, { kind: "group", service: "ICU", name: "Nights" });
  const input = { providers: initialGroup.providers, shifts: initialShifts };
  const seeded = bootstrapCcvs(state, input);
  expect(seeded.appGroups[0].name).toBe("Nights");
  expect(seeded.appGroups[1]).toMatchObject(initialGroup);
  expect(seeded.appCoverageOverrides).toEqual(initialShifts);
  expect(() => bootstrapCcvs(seeded, input)).toThrow(/already configured/);
});
