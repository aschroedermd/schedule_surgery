import type { AppShift, PlannerState, ServiceLine } from "./types";
import { serviceDisplayName } from "./services";

export type ProviderId = string;
export interface AppProfile {
  id: string;
  name: string;
  label: string;
  phoneNumber?: string;
  email?: string;
}
export interface AppGroup {
  id: string;
  service: ServiceLine;
  name: string;
  serviceWide?: boolean;
  providers: AppProfile[];
}
export interface AppTeam extends AppGroup {
  coverage: Record<string, AppShift[]>;
  myProviderId?: string;
}
export type RosterChange =
  | { kind: "group"; service: ServiceLine; id?: string; name: string }
  | { kind: "provider"; service: ServiceLine; groupId?: string; id?: string; name: string; label: string; phoneNumber?: string; email?: string };

export function teamLabel(group: AppGroup) {
  return [serviceDisplayName(group.service), group.name].join(" · ");
}
export function myAppTeam(state: PlannerState) {
  return state.appTeams?.find(team => team.myProviderId);
}

export type CoverageEdit = { date: string; expected: string; value: string };
export type CoverageUpdate = { providerId: ProviderId; changes: CoverageEdit[] };
export type CoverageOverrides = Partial<Record<ProviderId, Record<string, string>>>;

// Empty removes a listing, including an imported one. A time range is same-day Eastern.
export function validShift(value: unknown): value is string {
  if (value === "" || value === "off" || value === "working") return true;
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d–([01]\d|2[0-3]):[0-5]\d$/.test(value)
    && value.slice(0, 5) < value.slice(6);
}

export function shiftValue(team: Pick<AppTeam, "coverage">, id: ProviderId, date: string): string {
  const row = team.coverage[date]?.find(item => item.providerId === id);
  return row ? row.off ? "off" : row.hours ?? "working" : "";
}

export function shiftRow(profile: AppProfile, value: string): AppShift {
  const row = { providerId: profile.id, name: profile.name };
  if (value === "off") return { ...row, off: true };
  return value === "working" ? row : { ...row, hours: value };
}

export function easternToday() {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "America/New_York" });
}
