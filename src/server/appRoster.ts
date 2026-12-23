import { randomUUID } from "node:crypto";
import { addDays } from "../shared/date";
import { SERVICE_LINES, type PlannerState } from "../shared/types";
import { shiftRow, shiftValue, validShift, type AppGroup, type AppTeam, type CoverageOverrides, type CoverageUpdate, type ProviderId, type RosterChange } from "../shared/appCoverage";


export function groupsFor(state: PlannerState): AppGroup[] {
  return state.appGroups ?? [];
}

export function assertProfileLinks(state: PlannerState, inputs: Array<{ appProviderId?: unknown }>) {
  const ids = new Set(groupsFor(state).flatMap(group => group.providers.map(provider => provider.id)));
  for (const input of inputs) {
    if (input.appProviderId != null && (typeof input.appProviderId !== "string" || !ids.has(input.appProviderId))) {
      throw new CoverageError(400, "Choose an existing APP profile.");
    }
  }
}

function field(raw: unknown, max: number, required = false): string {
  if (raw == null && !required) return "";
  if (typeof raw !== "string" || raw.length > max || /[\r\n]/.test(raw) || (required && !raw.trim())) {
    throw new CoverageError(400, "Check the required fields and their lengths.");
  }
  return raw.trim().replace(/\s+/g, " ");
}

export function updateRoster(state: PlannerState, input: RosterChange): AppGroup[] {
  if (!input || !SERVICE_LINES.includes(input.service) || (input.id !== undefined && !input.id)) {
    throw new CoverageError(400, "Choose an existing service and record.");
  }
  const { service, id } = input;
  const groups = structuredClone(groupsFor(state));
  const name = field(input.name, 64, true);
  const same = (other: string) => other.toLowerCase() === name.toLowerCase();
  if (input.kind === "group") {
    const group = groups.find(item => item.id === id && item.service === service);
    if (id && (!group || group.serviceWide)) throw new CoverageError(400, "Unknown group.");
    if (same("Service-wide") || groups.some(item => item.service === service && item.id !== id && same(item.name))) {
      throw new CoverageError(400, "Choose a different group name for this service.");
    }
    if (group) group.name = name;
    else groups.push({ id: randomUUID(), service, name, providers: [] });
    return groups;
  }
  if (input.kind !== "provider") throw new CoverageError(400, "Invalid roster operation.");
  const label = field(input.label, 100) || name;
  const email = field(input.email, 160) || undefined;
  const phoneNumber = field(input.phoneNumber, 32) || undefined;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new CoverageError(400, "Check the email address.");
  if (phoneNumber && (!/^[+()0-9 .-]+$/.test(phoneNumber) || phoneNumber.replace(/\D/g, "").length < 7)) {
    throw new CoverageError(400, "Check the phone number.");
  }
  let target = groups.find(group => group.service === service && (input.groupId ? group.id === input.groupId : group.serviceWide));
  if (!target) {
    if (input.groupId) throw new CoverageError(400, "Choose a group in this service.");
    target = { id: randomUUID(), service, name: "Service-wide", serviceWide: true, providers: [] };
    groups.push(target);
  }
  if (id) {
    const source = groups.find(group => group.providers.some(person => person.id === id));
    if (!source) throw new CoverageError(400, "Unknown APP profile.");
    source.providers = source.providers.filter(person => person.id !== id);
  }
  if (target.providers.some(person => same(person.name))) throw new CoverageError(400, "That schedule name is already in this group.");
  target.providers.push({ id: id ?? randomUUID(), name, label, email, phoneNumber });
  return groups.filter(group => !group.serviceWide || group.providers.length);
}

export function publishTeam(group: AppGroup, overrides: CoverageOverrides = {}, owner?: string, contacts = false): AppTeam {
  const coverage: AppTeam["coverage"] = {};
  for (const profile of group.providers) {
    const days = overrides[profile.id] ?? {};
    for (const [date, value] of Object.entries(days)) {
      if (value) (coverage[date] ??= []).push(shiftRow(profile, value));
    }
  }
  return {
    ...group, coverage,
    providers: group.providers.map(({ id, name, label, phoneNumber, email }) =>
      contacts ? { id, name, label, phoneNumber, email } : { id, name, label }),
    myProviderId: group.providers.some(profile => profile.id === owner) ? owner : undefined
  };
}

export class CoverageError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function applyCoverageUpdate(overrides: CoverageOverrides | undefined, owner: ProviderId | undefined, body: unknown, groups: AppGroup[]) {
  const input = body as Partial<CoverageUpdate> | null;
  const group = groups.find(item => item.providers.some(person => person.id === owner));
  if (!owner || !group || input?.providerId !== owner) {
    throw new CoverageError(403, "You can only edit your linked APP profile.");
  }
  const { changes } = input;
  if (Object.keys(input).length !== 2 || !Array.isArray(changes) || !changes.length || changes.length > 7) {
    throw new CoverageError(400, "Send one to seven coverage changes.");
  }
  const team = publishTeam(group, overrides);
  const days = { ...overrides?.[owner] };
  const seen = new Set<string>();
  for (const change of changes) {
    const { date, expected, value } = change ?? {};
    if (!change || Object.keys(change).length !== 3 || typeof date !== "string" ||
        !/^20\d\d-\d\d-\d\d$/.test(date) || addDays(date, 0) !== date || seen.has(date) ||
        !validShift(value) || !validShift(expected)) {
      throw new CoverageError(400, "Check the dates and hours. End time must be later on the same day.");
    }
    if (shiftValue(team, owner, date) !== expected) {
      throw new CoverageError(409, "Your coverage changed elsewhere. Review the latest schedule before saving.");
    }
    seen.add(date);
    days[date] = value;
  }
  return { ...overrides, [owner]: days };
}

// First-time import only. Never overwrite a roster or an APP's published changes.
export function bootstrapCcvs(state: PlannerState, input: { providers: AppGroup["providers"]; shifts: CoverageOverrides }) {
  if (groupsFor(state).some(group => group.id === "ccvs" ||
      (group.service === "Vascular" && group.name.toLowerCase() === "ccvs"))) {
    throw new CoverageError(409, "CCVS is already configured.");
  }
  if (!Array.isArray(input?.providers) || !input.providers.length || input.providers.length > 50 || !input.shifts) {
    throw new CoverageError(400, "Provide the initial roster and shifts.");
  }
  let appGroups: AppGroup[] = [...groupsFor(state), { id: "ccvs", name: "CCVS", service: "Vascular", providers: [] }];
  const appCoverageOverrides = { ...state.appCoverageOverrides };
  for (const person of input.providers) {
    if (!person || typeof person.id !== "string" || !/^ccvs-[a-z0-9-]{1,50}$/.test(person.id) ||
        appGroups.some(group => group.providers.some(row => row.id === person.id)) || appCoverageOverrides[person.id]) {
      throw new CoverageError(400, "Invalid or existing CCVS profile.");
    }
    appGroups = updateRoster({ ...state, appGroups }, {
      service: "Vascular", kind: "provider", groupId: "ccvs", name: person.name, label: person.label,
      phoneNumber: person.phoneNumber, email: person.email
    });
    appGroups.at(-1)!.providers.at(-1)!.id = person.id;
    const days: Record<string, string> = {};
    for (const [date, value] of Object.entries(input.shifts[person.id] ?? {})) {
      if (!/^20\d\d-\d\d-\d\d$/.test(date) || addDays(date, 0) !== date || !validShift(value)) {
        throw new CoverageError(400, "Invalid initial shift.");
      }
      days[date] = value;
    }
    appCoverageOverrides[person.id] = days;
  }
  return { ...state, appGroups, appCoverageOverrides };
}
