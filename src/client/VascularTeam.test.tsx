import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { publishTeam } from "../server/appRoster";
import { ccvsCoverage as coverage, initialGroup, initialShifts } from "../server/fixtures/appCoverage";
import { AppDay, matchesTeam, TeamInfo } from "./ServiceTeams";

const team = publishTeam(initialGroup, initialShifts);

it("keeps holiday exceptions distinct from single-provider Tuesdays and missing dates", () => {
  expect(Object.keys(coverage)).toHaveLength(20);
  expect(Object.values(coverage).flat().filter(row => row.off)).toHaveLength(6);
  for (const date of ["2026-12-22", "2026-12-29"]) {
    expect(coverage[date]).toEqual([{ name: "Taylor", hours: "08:00–15:30" }, { name: "Morgan" }]);
  }
  for (const date of ["2027-01-05", "2027-01-12"]) {
    expect(coverage[date]).toEqual([{ name: "Taylor", hours: "08:00–15:30" }]);
  }
  for (const date of ["2026-12-25", "2027-01-01"]) {
    expect(renderToStaticMarkup(<AppDay team={team} date={date} />)).toContain("Morgan off");
  }
  for (const date of ["2026-12-20", "2026-12-26", "2027-01-16", "2027-01-18"]) {
    expect(renderToStaticMarkup(<AppDay team={team} date={date} />)).toBe("");
  }
});

it("shows only the selected week and supports team and provider searches", () => {
  const html = renderToStaticMarkup(<TeamInfo team={team} monday="2026-12-28" expanded />);
  expect(html).toContain("2027-01-01");
  expect(html).not.toContain("2026-12-25");
  expect(html).not.toContain("tel:");
  for (const query of ["jsc", "jefferson", "vascular", "morgan", "taylor", "drougas"]) {
    expect(matchesTeam(team, query)).toBe(true);
  }
});

it("explains shared resident coverage and offers a CCVS-only contact card", () => {
  const team = publishTeam({ ...initialGroup, providers: [
    { ...initialGroup.providers[1], phoneNumber: "540-555-0100", email: "np@example.org" }
  ] }, {}, undefined, true);
  const html = renderToStaticMarkup(<TeamInfo team={team} expanded />);
  expect(html).toContain("Vasc residents cover both vascular groups");
  expect(html).toContain("Only CCVS APP shifts are shown");
  expect(html).toContain("tel:+15405550100");
  expect(html).toContain("mailto:np@example.org");
  expect(decodeURIComponent(html)).toContain("EMAIL;TYPE=WORK:np@example.org");
  for (const query of ["keely", "keeley", "vasc", "5405550100", "np@example.org"]) {
    expect(matchesTeam(team, query)).toBe(true);
  }
});
