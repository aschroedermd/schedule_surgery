import type { AppGroup, CoverageOverrides } from "../../shared/appCoverage";
import { getWeekDates } from "../../shared/date";
import type { AppShift } from "../../shared/types";

// Synthetic holiday fixture. Each row is Monday–Friday only.
// A blank time means no hours were supplied. Never infer overnight or call coverage.
const morgan: AppShift = { name: "Morgan" };
const off: AppShift = { name: "Morgan", off: true };
const taylor: AppShift = { name: "Taylor", hours: "08:00–15:30" };

function week(monday: string, days: [AppShift[], AppShift[], AppShift[], AppShift[], AppShift[]]) {
  return getWeekDates(monday).map((date, index) => [date, days[index]] as const);
}

export const ccvsCoverage = Object.fromEntries([
  ...week("2026-12-21", [[morgan], [taylor, morgan], [off], [off], [off]]),
  ...week("2026-12-28", [[morgan], [taylor, morgan], [off], [off], [off]]),
  ...week("2027-01-04", [[morgan], [taylor], [morgan], [morgan], [morgan]]),
  ...week("2027-01-11", [[morgan], [taylor], [morgan], [morgan], [morgan]])
]);

export const ccvsContact = {
  phoneNumber: "540-555-0100",
  email: "test@example.org"
};

export const initialGroup: AppGroup = {
  id: "ccvs", name: "CCVS", service: "Vascular",
  providers: [
    { id: "ccvs-taylor", name: "Taylor", label: "Taylor" },
    { id: "ccvs-morgan", name: "Morgan", label: "Test Morgan, NP", ...ccvsContact }
  ]
};

// Convert test rows to the stored representation. Subsequent edits and moves follow immutable IDs.
export const initialShifts: CoverageOverrides = {};
for (const [date, shifts] of Object.entries(ccvsCoverage)) {
  for (const shift of shifts) {
    const provider = initialGroup.providers.find(person => person.name === shift.name)!;
    (initialShifts[provider.id] ??= {})[date] = shift.off ? "off" : shift.hours ?? "working";
  }
}
