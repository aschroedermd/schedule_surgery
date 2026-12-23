import type { SupportConversation } from "../shared/support";
import {
  ClaimRequest,
  CollectionName,
  AttendingCoverageAssignment,
  CallBuilderAssignment,
  CallBuilderConstraint,
  CallBuilderEvaluation,
  CallBuilderSolverSummary,
  CallBuilderSuggestion,
  CallOffRequestPriority,
  CallOffRequestScope,
  DirectoryContact,
  CoverageChangeRequest,
  CoverageEntry,
  PlannerState,
  Role,
  ServicePrivileges,
  SessionUser,
  UserSummary,
  WeekSchedule
} from "../shared/types";

export interface Session extends SessionUser {
  token: string;
}

export interface PasswordChangeResponse extends UserSummary {
  token: string;
}

export interface PasswordChangeSkipResponse {
  token: string;
}

export interface ChatQuota {
  used: number;
  remaining: number;
  limit: number;
  warningThreshold: number;
  unlimited?: boolean;
}

export interface VoiceQuota {
  used: number;
  remaining: number;
  limit: number;
  unlimited?: boolean;
}

export type VoicePreset = 1 | 2 | 3 | 4 | 5;
export type ChatProvider = "openai" | "openrouter";

export interface ChatModelSettings {
  chatProvider: ChatProvider;
  primaryModel: string;
  fallbackModels: string[];
  transcriptionModel: string;
  voiceModel: string;
  voiceName: string;
  elevenLabsModel: string;
  elevenLabsVoiceIds: [string, string, string];
  updatedAt: string | null;
}

export interface ChatConversationMessage {
  role: "user" | "assistant";
  content: string;
}

export async function fetchChatModelSettings(token: string): Promise<ChatModelSettings> {
  return request<ChatModelSettings>("/api/admin/chat-settings", { token });
}

export async function updateChatModelSettings(
  token: string,
  patch: Pick<ChatModelSettings, "chatProvider" | "primaryModel" | "fallbackModels">
): Promise<ChatModelSettings> {
  return request<ChatModelSettings>("/api/admin/chat-settings", {
    method: "PATCH",
    token,
    body: JSON.stringify(patch)
  });
}

export interface ChatLookup {
  tool: string;
  arguments: Record<string, unknown>;
  result: unknown;
}

export interface ChatChoiceOption {
  id: string;
  label: string;
  description?: string;
}

export interface ChatInteraction {
  type: "single_choice";
  prompt: string;
  options: ChatChoiceOption[];
  actionToken?: string;
}

export interface ChatActionResponse {
  message: string;
  stateVersion: number;
  dataUpdatedAt: string;
}

export interface ChatResponse extends ChatQuota {
  responder?: "ai" | "human";
  messageId?: string;
  revision?: number;
  message: string;
  model: string;
  checkedAt: string;
  dataUpdatedAt: string;
  stateVersion: number;
  lookups: ChatLookup[];
  interaction?: ChatInteraction;
}

export interface ChatStreamMeta extends ChatQuota {
  responder?: "ai" | "human";
  checkedAt: string;
  dataUpdatedAt: string;
  stateVersion: number;
}

export class UnauthorizedError extends Error {
  readonly status = 401;

  constructor(message = "Unauthorized") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class ConflictError extends Error {
  readonly status = 409;

  constructor(
    message = "Planner changed; refresh and retry",
    readonly currentVersion?: number
  ) {
    super(message);
    this.name = "ConflictError";
  }
}

export class ApiRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ApiRequestError";
  }
}

let expectedStateVersion: number | undefined;

export function setExpectedStateVersion(version: number | undefined) {
  expectedStateVersion = version;
}

export interface UsersResponse {
  users: UserSummary[];
}

export interface PasswordResetResponse extends UsersResponse {
  user: UserSummary;
  temporaryPassword: string;
}

export interface UserCreationResult {
  user: UserSummary;
  temporaryPassword?: string;
}

export interface UserCreateResponse extends UsersResponse, UserCreationResult {}

export interface BulkUserCreateResponse extends UsersResponse {
  created: UserCreationResult[];
}

export async function login(username: string, password: string): Promise<Session> {
  return request<Session>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password })
  });
}

export async function skipPasswordChange(token: string): Promise<PasswordChangeSkipResponse> {
  return request<PasswordChangeSkipResponse>("/api/me/password/skip", {
    method: "POST",
    token
  });
}

export async function fetchSession(token: string): Promise<Omit<Session, "token">> {
  return request<Omit<Session, "token">>("/api/session", { token });
}

export async function updatePreferredVoicePreset(token: string, preferredVoicePreset: VoicePreset): Promise<VoicePreset> {
  const response = await request<{ preferredVoicePreset: VoicePreset }>("/api/me/voice-preset", {
    method: "PATCH",
    token,
    body: JSON.stringify({ preferredVoicePreset })
  });
  return response.preferredVoicePreset;
}

export async function fetchState(token: string): Promise<PlannerState> {
  return request<PlannerState>("/api/state", { token });
}

export async function submitCallOffRequest(
  token: string,
  payload: {
    residentId?: string;
    date: string;
    scope: CallOffRequestScope;
    priority: CallOffRequestPriority;
    reason?: string;
    overrideExistingPriority?: boolean;
  }
): Promise<PlannerState> {
  return request<PlannerState>("/api/call-off-requests", {
    method: "POST",
    token,
    body: JSON.stringify(payload)
  });
}

export async function deleteCallOffRequest(token: string, id: string): Promise<PlannerState> {
  return request<PlannerState>(`/api/call-off-requests/${encodeURIComponent(id)}`, {
    method: "DELETE",
    token
  });
}

export async function generateCallScheduleDraft(
  token: string,
  blockNumber: number,
  options: {
    lockedAssignments?: CallBuilderAssignment[];
    baselineAssignments?: CallBuilderAssignment[];
    builderConstraints?: CallBuilderConstraint[];
  } = {}
): Promise<CallBuilderEvaluation> {
  return request<CallBuilderEvaluation>("/api/call-builder/generate", {
    method: "POST",
    token,
    body: JSON.stringify({ blockNumber, ...options })
  });
}

export async function suggestOptimizedCallSchedule(
  token: string,
  blockNumber: number,
  assignments: CallBuilderAssignment[],
  lockedAssignments: CallBuilderAssignment[] = [],
  builderConstraints: CallBuilderConstraint[] = []
): Promise<CallBuilderSuggestion[]> {
  return request<CallBuilderSuggestion[]>("/api/call-builder/suggest", {
    method: "POST",
    token,
    body: JSON.stringify({ blockNumber, assignments, lockedAssignments, builderConstraints })
  });
}

export async function validateCallScheduleDraft(
  token: string,
  blockNumber: number,
  assignments: CallBuilderAssignment[],
  builderConstraints: CallBuilderConstraint[] = []
): Promise<CallBuilderEvaluation> {
  return request<CallBuilderEvaluation>("/api/call-builder/validate", {
    method: "POST",
    token,
    body: JSON.stringify({ blockNumber, assignments, builderConstraints })
  });
}

export async function saveCallScheduleDraft(
  token: string,
  blockNumber: number,
  assignments: CallBuilderAssignment[],
  solverSummary?: CallBuilderSolverSummary,
  builderConstraints: CallBuilderConstraint[] = []
): Promise<PlannerState> {
  return request<PlannerState>("/api/call-builder/drafts", {
    method: "POST",
    token,
    body: JSON.stringify({ blockNumber, assignments, solverSummary, builderConstraints })
  });
}

export async function setCallScheduleDraftMain(token: string, id: string, isMain: boolean): Promise<PlannerState> {
  return request<PlannerState>(`/api/call-builder/drafts/${encodeURIComponent(id)}`, {
    method: "PATCH",
    token,
    body: JSON.stringify({ isMain })
  });
}

export async function deleteCallScheduleDraft(token: string, id: string): Promise<PlannerState> {
  return request<PlannerState>(`/api/call-builder/drafts/${encodeURIComponent(id)}`, {
    method: "DELETE",
    token
  });
}

export async function fetchChatQuota(token: string): Promise<ChatQuota> {
  return request<ChatQuota>("/api/chat/quota", { token });
}

export async function fetchVoiceQuota(token: string): Promise<VoiceQuota> {
  return request<VoiceQuota>("/api/chat/voice/quota", { token });
}

export async function sendChatMessage(
  token: string,
  messages: ChatConversationMessage[],
  serviceLine: string,
  voiceMode = false,
  voicePreset: VoicePreset = 1
): Promise<ChatResponse> {
  return request<ChatResponse>("/api/chat", {
    method: "POST",
    token,
    body: JSON.stringify({ messages, serviceLine, voiceMode, voicePreset })
  });
}

export async function streamChatMessage(
  token: string,
  messages: ChatConversationMessage[],
  serviceLine: string,
  handlers: {
    onDelta: (delta: string) => void;
    onMeta?: (meta: ChatStreamMeta) => void;
    onReset?: () => void;
    onResponder?: (responder: "ai" | "human") => void;
  },
  signal?: AbortSignal,
  voiceMode = false,
  voicePreset: VoicePreset = 1,
  supportTurn?: { revision: number; messageId: string; content: string }
): Promise<ChatResponse> {
  const response = await fetch("/api/chat/stream", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({ messages: supportTurn ? undefined : messages, serviceLine, voiceMode, voicePreset, supportTurn }),
    signal
  });
  if (!response.ok) {
    const payload = await readOptionalJson<{ error?: string }>(response);
    if (response.status === 401) throw new UnauthorizedError(payload?.error);
    throw new ApiRequestError(payload?.error ?? `Request failed: ${response.status}`, response.status);
  }
  if (!response.body) throw new Error("The assistant returned an empty response");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let completed: ChatResponse | undefined;

  function processLine(line: string) {
    const trimmed = line.trim();
    if (!trimmed) return;
    const event = JSON.parse(trimmed) as
      | ({ type: "meta" } & ChatStreamMeta)
      | { type: "delta"; delta: string }
      | { type: "responder"; responder: "ai" | "human" }
      | { type: "heartbeat" }
      | { type: "reset" }
      | ({ type: "complete" } & ChatResponse)
      | { type: "error"; error: string };
    if (event.type === "meta") handlers.onMeta?.(event);
    if (event.type === "delta") handlers.onDelta(event.delta);
    if (event.type === "reset") handlers.onReset?.();
    if (event.type === "responder") handlers.onResponder?.(event.responder);
    if (event.type === "complete") completed = event;
    if (event.type === "error") throw new Error(event.error);
  }

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";
    for (const line of lines) processLine(line);
  }
  buffer += decoder.decode();
  if (buffer.trim()) processLine(buffer);
  if (!completed) throw new Error("The assistant response was interrupted");
  return completed;
}

export async function refreshChatLookups(
  token: string,
  serviceLine: string,
  lookups: ChatLookup[]
): Promise<{ lookups: ChatLookup[]; checkedAt: string; dataUpdatedAt: string; stateVersion: number }> {
  return request("/api/chat/lookups/refresh", {
    method: "POST",
    token,
    body: JSON.stringify({
      serviceLine,
      lookups: lookups.map(({ tool, arguments: lookupArguments }) => ({ tool, arguments: lookupArguments }))
    })
  });
}

export async function commitChatAction(token: string, actionToken: string, supportConversation = false): Promise<ChatActionResponse> {
  return request<ChatActionResponse>(`/api/chat/actions/${encodeURIComponent(actionToken)}/commit`, {
    method: "POST",
    body: JSON.stringify({ supportConversation }),
    token
  });
}

export async function sendChatFeedback(
  token: string,
  rating: "up" | "down",
  excerpt: string
): Promise<{ ok: true }> {
  return request("/api/chat/feedback", {
    method: "POST",
    token,
    body: JSON.stringify({ rating, excerpt: excerpt.slice(0, 240) })
  });
}

export async function transcribeChatAudio(token: string, data: string, format = "wav"): Promise<{ text: string }> {
  return request<{ text: string }>("/api/chat/transcribe", {
    method: "POST",
    token,
    body: JSON.stringify({ data, format })
  });
}

export async function synthesizeChatSpeech(
  token: string,
  input: string,
  voicePreset: VoicePreset
): Promise<{ audio: Blob; quota: VoiceQuota }> {
  const response = await fetch("/api/chat/speech", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({ input, voicePreset })
  });
  if (!response.ok) {
    const payload = await readOptionalJson<{ error?: string }>(response);
    if (response.status === 401) throw new UnauthorizedError(payload?.error);
    throw new ApiRequestError(payload?.error ?? `Request failed: ${response.status}`, response.status);
  }
  const used = Number(response.headers.get("x-voice-used") ?? 0);
  const remaining = Number(response.headers.get("x-voice-remaining") ?? 0);
  const limit = Number(response.headers.get("x-voice-limit") ?? 12);
  return {
    audio: await response.blob(),
    quota: {
      used: Number.isFinite(used) ? used : 0,
      remaining: Number.isFinite(remaining) ? remaining : 0,
      limit: Number.isFinite(limit) ? limit : 12,
      unlimited: response.headers.get("x-voice-unlimited") === "true"
    }
  };
}

export async function fetchSchedule(token: string, weekId: string, serviceLine?: string): Promise<WeekSchedule> {
  return request<WeekSchedule>(`/api/weeks/${weekId}/schedule${buildQuery({ service: serviceLine })}`, { token });
}

export async function runSuggestion(token: string, weekId: string, serviceLine?: string): Promise<PlannerState> {
  return request<PlannerState>(`/api/weeks/${weekId}/suggest${buildQuery({ service: serviceLine })}`, {
    method: "POST",
    token
  });
}

export async function createEntity<T>(token: string, collection: CollectionName, entity: T): Promise<PlannerState> {
  return request<PlannerState>(`/api/entities/${collection}`, {
    method: "POST",
    token,
    body: JSON.stringify(entity)
  });
}

export async function moveCase(token: string, id: string, direction: "up" | "down"): Promise<PlannerState> {
  return request<PlannerState>(`/api/cases/${encodeURIComponent(id)}/move`, {
    method: "POST", token, body: JSON.stringify({ direction })
  });
}

export async function updateEntity<T>(token: string, collection: CollectionName, id: string, patch: Partial<T>): Promise<PlannerState> {
  return request<PlannerState>(`/api/entities/${collection}/${id}`, {
    method: "PATCH",
    token,
    body: JSON.stringify(patch)
  });
}

export async function deleteEntity(token: string, collection: CollectionName, id: string): Promise<PlannerState> {
  return request<PlannerState>(`/api/entities/${collection}/${id}`, {
    method: "DELETE",
    token
  });
}

export async function createAssignment(
  token: string,
  payload: {
    kind: "case" | "block" | "clinic";
    targetId: string;
    residentId?: string;
    manualStudentName?: string;
    newStudent?: import("../shared/students").NewStudentInput;
    locked?: boolean;
  }
): Promise<PlannerState> {
  return request<PlannerState>("/api/assignments", {
    method: "POST",
    token,
    body: JSON.stringify(payload)
  });
}

export async function updateAssignment(token: string, id: string, patch: Record<string, unknown>): Promise<PlannerState> {
  return request<PlannerState>(`/api/assignments/${id}`, {
    method: "PATCH",
    token,
    body: JSON.stringify(patch)
  });
}

export async function deleteAssignment(token: string, id: string): Promise<PlannerState> {
  return request<PlannerState>(`/api/assignments/${id}`, {
    method: "DELETE",
    token
  });
}

export async function createCoverageEntry(token: string, entry: Partial<CoverageEntry>, serviceLine?: string): Promise<PlannerState> {
  return request<PlannerState>("/api/coverage-entries", {
    method: "POST",
    token,
    body: JSON.stringify({ ...entry, serviceLine })
  });
}

export async function updateCoverageEntry(token: string, id: string, patch: Partial<CoverageEntry>, serviceLine?: string): Promise<PlannerState> {
  return request<PlannerState>(`/api/coverage-entries/${id}`, {
    method: "PATCH",
    token,
    body: JSON.stringify({ ...patch, serviceLine })
  });
}

export async function deleteCoverageEntry(token: string, id: string, serviceLine?: string): Promise<PlannerState> {
  return request<PlannerState>(`/api/coverage-entries/${id}${buildQuery({ service: serviceLine })}`, {
    method: "DELETE",
    token
  });
}

export async function createAttendingCoverage(
  token: string,
  assignment: Partial<AttendingCoverageAssignment>
): Promise<PlannerState> {
  return request<PlannerState>("/api/attending-coverage", {
    method: "POST",
    token,
    body: JSON.stringify(assignment)
  });
}

export async function updateAttendingCoverage(
  token: string,
  id: string,
  patch: Partial<Omit<AttendingCoverageAssignment, "startTime" | "endTime" | "endDate" | "attendingId" | "fellowResidentId">> & { startTime?: string | null; endTime?: string | null; endDate?: string | null; attendingId?: string | null; fellowResidentId?: string | null }
): Promise<PlannerState> {
  return request<PlannerState>(`/api/attending-coverage/${id}`, {
    method: "PATCH",
    token,
    body: JSON.stringify(patch)
  });
}

export async function deleteAttendingCoverage(token: string, id: string): Promise<PlannerState> {
  return request<PlannerState>(`/api/attending-coverage/${id}`, { method: "DELETE", token });
}

export async function syncQgendaNow(token: string): Promise<PlannerState> {
  const result = await request<{ state: PlannerState }>("/api/integrations/qgenda/sync", { method: "POST", token });
  return result.state;
}

export async function submitCoverageRequest(
  token: string,
  payload: Partial<CoverageChangeRequest>,
  serviceLine?: string
): Promise<PlannerState> {
  return request<PlannerState>("/api/coverage-requests", {
    method: "POST",
    token,
    body: JSON.stringify({ ...payload, serviceLine })
  });
}

export async function approveCoverageRequest(token: string, id: string, adminNote?: string): Promise<PlannerState> {
  return request<PlannerState>(`/api/coverage-requests/${id}/approve`, {
    method: "POST",
    token,
    body: JSON.stringify({ adminNote })
  });
}

export async function denyCoverageRequest(token: string, id: string, adminNote?: string): Promise<PlannerState> {
  return request<PlannerState>(`/api/coverage-requests/${id}/deny`, {
    method: "POST",
    token,
    body: JSON.stringify({ adminNote })
  });
}

export async function deleteCoverageRequest(token: string, id: string): Promise<PlannerState> {
  return request<PlannerState>(`/api/coverage-requests/${id}`, {
    method: "DELETE",
    token
  });
}

export async function claimCoverage(token: string, claim: ClaimRequest): Promise<PlannerState> {
  return request<PlannerState>("/api/claims", {
    method: "POST",
    token,
    body: JSON.stringify(claim)
  });
}

export async function awardGoldStar(token: string, recipientResidentId: string): Promise<PlannerState> {
  return request<PlannerState>("/api/gold-stars", {
    method: "POST",
    token,
    body: JSON.stringify({ recipientResidentId })
  });
}

export async function getUncoveredMessage(token: string, weekId: string, date?: string, serviceLine?: string): Promise<string> {
  const query = buildQuery({ date, service: serviceLine });
  const result = await request<{ message: string }>(`/api/weeks/${weekId}/uncovered-message${query}`, { token });
  return result.message;
}

export async function fetchUsers(token: string): Promise<UserSummary[]> {
  const result = await request<UsersResponse>("/api/users", { token });
  return result.users;
}

export async function createUser(
  token: string,
  payload: {
    username: string;
    displayName?: string;
    role?: Role;
    appProviderId?: UserSummary["appProviderId"];
    attendingId?: string;
    password?: string;
    temporaryPassword?: string;
    servicePrivileges?: ServicePrivileges;
    canAddContacts?: boolean;
    canBuildCall?: boolean;
    canUseSalzTrack?: boolean;
    casePreferencesAccess?: import("../shared/casePreferences").CasePreferencesAccess;
  }
): Promise<UserCreateResponse> {
  return request<UserCreateResponse>("/api/users", {
    method: "POST",
    token,
    body: JSON.stringify(payload)
  });
}

export async function createUsers(
  token: string,
  users: Array<{
    username: string;
    displayName?: string;
    role?: Role;
    appProviderId?: UserSummary["appProviderId"];
    attendingId?: string;
    password?: string;
    temporaryPassword?: string;
    servicePrivileges?: ServicePrivileges;
    canAddContacts?: boolean;
    canBuildCall?: boolean;
    canUseSalzTrack?: boolean;
    casePreferencesAccess?: import("../shared/casePreferences").CasePreferencesAccess;
  }>
): Promise<BulkUserCreateResponse> {
  return request<BulkUserCreateResponse>("/api/users/bulk", {
    method: "POST",
    token,
    body: JSON.stringify({ users })
  });
}

export async function updateUser(
  token: string,
  username: string,
  patch: { appProviderId?: UserSummary["appProviderId"] | null; displayName?: string; role?: Role; attendingId?: string; servicePrivileges?: ServicePrivileges; canAddContacts?: boolean; canBuildCall?: boolean; canUseSalzTrack?: boolean; casePreferencesAccess?: import("../shared/casePreferences").CasePreferencesAccess }
): Promise<UserSummary[]> {
  const result = await request<UsersResponse>(`/api/users/${encodeURIComponent(username)}`, {
    method: "PATCH",
    token,
    body: JSON.stringify(patch)
  });
  return result.users;
}

export function saveAppRoster(token: string, version: number, change: import("../shared/appCoverage").RosterChange) {
  return request<PlannerState>("/api/admin/app-roster", {
    token, method: "POST", headers: { "x-state-version": String(version) }, body: JSON.stringify(change)
  });
}

export function publishAppCoverage(token: string, update: import("../shared/appCoverage").CoverageUpdate) {
  return request<PlannerState>("/api/me/app-coverage", {
    token, method: "PATCH", body: JSON.stringify(update)
  });
}

export async function submitContact(
  token: string,
  contact: Pick<DirectoryContact, "name" | "phoneNumber" | "category" | "directoryType"> & {
    alternatePhoneNumbers?: string[];
    aliases?: string[];
    facility?: DirectoryContact["facility"];
    building?: string;
    importance?: DirectoryContact["importance"];
    organization?: string;
  }
): Promise<PlannerState> {
  return request<PlannerState>("/api/contacts", {
    method: "POST",
    token,
    body: JSON.stringify(contact)
  });
}

export async function updateContact(
  token: string,
  id: string,
  contact: Pick<DirectoryContact, "name" | "phoneNumber" | "category" | "directoryType"> & {
    alternatePhoneNumbers?: string[];
    aliases?: string[];
    facility?: DirectoryContact["facility"];
    building?: string;
    importance?: DirectoryContact["importance"];
    organization?: string;
  }
): Promise<PlannerState> {
  return request<PlannerState>(`/api/contacts/${encodeURIComponent(id)}`, {
    method: "PATCH",
    token,
    body: JSON.stringify(contact)
  });
}

export async function approveContactRequest(token: string, id: string): Promise<PlannerState> {
  return request<PlannerState>(`/api/contact-requests/${encodeURIComponent(id)}/approve`, { method: "POST", token });
}

export async function rejectContactRequest(token: string, id: string): Promise<PlannerState> {
  return request<PlannerState>(`/api/contact-requests/${encodeURIComponent(id)}/reject`, { method: "POST", token });
}

export async function deleteContact(token: string, id: string): Promise<PlannerState> {
  return request<PlannerState>(`/api/contacts/${encodeURIComponent(id)}`, { method: "DELETE", token });
}

export async function deleteUser(token: string, username: string): Promise<UserSummary[]> {
  const result = await request<UsersResponse>(`/api/users/${encodeURIComponent(username)}`, {
    method: "DELETE",
    token
  });
  return result.users;
}

export async function resetUserPassword(token: string, username: string): Promise<PasswordResetResponse> {
  return request<PasswordResetResponse>(`/api/users/${encodeURIComponent(username)}/password`, {
    method: "PATCH",
    token
  });
}

export async function changeMyPassword(token: string, currentPassword: string, nextPassword: string): Promise<PasswordChangeResponse> {
  return request<PasswordChangeResponse>("/api/me/password", {
    method: "PATCH",
    token,
    body: JSON.stringify({ currentPassword, nextPassword })
  });
}

export interface ApiKeyStatus {
  createdAt: string | null;
}

export async function fetchMyApiKeyStatus(token: string): Promise<ApiKeyStatus> {
  return request<ApiKeyStatus>("/api/me/api-key", { token });
}

export async function rotateMyApiKey(token: string): Promise<ApiKeyStatus & { apiKey: string }> {
  return request<ApiKeyStatus & { apiKey: string }>("/api/me/api-key", { method: "POST", token });
}

export async function revokeMyApiKey(token: string): Promise<ApiKeyStatus> {
  return request<ApiKeyStatus>("/api/me/api-key", { method: "DELETE", token });
}

export function subscribeToStateEvents(
  token: string,
  onState: (event: { version: number; updatedAt: string }) => void,
  onUnauthorized: () => void
): () => void {
  const events = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);
  events.addEventListener("state", (event) => {
    const parsed = JSON.parse((event as MessageEvent).data) as { version: number; updatedAt: string };
    onState(parsed);
  });
  events.onerror = () => {
    if (events.readyState === EventSource.CLOSED) onUnauthorized();
  };
  return () => events.close();
}

function buildQuery(params: Record<string, string | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) query.set(key, value);
  }
  const text = query.toString();
  return text ? `?${text}` : "";
}

async function request<T>(url: string, init: RequestInit & { token?: string } = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json");
  if (init.token) {
    headers.set("authorization", `Bearer ${init.token}`);
  }
  if (init.method && init.method !== "GET" && expectedStateVersion) {
    headers.set("x-state-version", String(expectedStateVersion));
  }

  const response = await fetch(url, {
    ...init,
    headers
  });

  if (!response.ok) {
    const payload = await readOptionalJson<{ error?: string; currentVersion?: number }>(response);
    if (response.status === 401) {
      throw new UnauthorizedError(payload?.error);
    }
    if (response.status === 409) {
      throw new ConflictError(payload?.error, payload?.currentVersion);
    }
    throw new ApiRequestError(payload?.error ?? `Request failed: ${response.status}`, response.status);
  }

  return readJson<T>(response, url);
}

async function readOptionalJson<T>(response: Response): Promise<T | undefined> {
  const text = await response.text().catch(() => "");
  if (!text.trim()) return undefined;
  try {
    return JSON.parse(text) as T;
  } catch {
    return undefined;
  }
}

async function readJson<T>(response: Response, url: string): Promise<T> {
  const text = await response.text();
  if (!text.trim()) {
    throw new Error(`Empty response from ${url}`);
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`Invalid JSON response from ${url}`);
  }
}

export function fetchSupportConversation(token: string) {
  return request<SupportConversation>("/api/chat/support/conversation", { token });
}
export function clearSupportConversation(token: string, revision: number) {
  return request<SupportConversation>("/api/chat/support/conversation", { token, method: "DELETE", body: JSON.stringify({ revision }) });
}
export function updateSupportPresence(token: string, tabId: string, active: boolean, serviceLine?: string) {
  return request<SupportConversation>("/api/chat/support/presence", { token, method: "POST", body: JSON.stringify({ tabId, active, serviceLine }) });
}
export function fetchSupportSessions(token: string) {
  return request<SupportConversation[]>("/api/chat/support/admin", { token });
}
export function supportAdminAction(token: string, id: string, action: "claim" | "heartbeat" | "release" | "reply", leaseToken: string, extra: { text?: string; requestId?: string } = {}) {
  return request<SupportConversation | { ok: true }>(`/api/chat/support/admin/${encodeURIComponent(id)}/${action}`, {
    token, method: "POST", body: JSON.stringify({ leaseToken, ...extra })
  });
}

export function cancelSupportAction(token: string, actionToken: string) {
  return request<SupportConversation>("/api/chat/support/cancel-action", { token, method: "POST", body: JSON.stringify({ actionToken }) });
}

export async function clearTargetAssignments(token: string, kind: "case" | "block" | "clinic", targetId: string, residentId?: string): Promise<PlannerState> {
  return request<PlannerState>(`/api/assignment-targets/${kind}/${targetId}`, { method: "DELETE", token, body: JSON.stringify({ residentId }) });
}

export function locateSalz(token: string, code: string) {
  return request<import("../shared/salzTrack").SalzTrackLocation>("/api/salztrack/locate", {
    token, method: "POST", body: JSON.stringify({ code })
  });
}


export function fetchSalzPosition(token: string, signal?: AbortSignal) {
  return request<import("../shared/salzTrack").SalzPosition>("/api/salztrack/position", { token, signal });
}
export function updateSalzPosition(token: string, editorToken: string, change: import("../shared/salzTrack").SalzPositionChange) {
  return request<import("../shared/salzTrack").SalzPosition>("/api/salztrack/position", {
    token, method: "PATCH", headers: { "X-SalzTrack-Editor": editorToken }, body: JSON.stringify(change)
  });
}
export function closeSalzEditor(token: string, editorToken: string) {
  return fetch("/api/salztrack/editor", { method: "DELETE", headers: { Authorization: `Bearer ${token}`, "X-SalzTrack-Editor": editorToken } });
}
