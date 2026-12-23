import type { CasePreferencesAccess } from "../shared/casePreferences";
import type { FormEvent, ReactNode } from "react";
import { useEffect, useState } from "react";
import { Copy, Eye, KeyRound, LogOut, Pencil, Plus, Save, Send, Trash2, Users } from "lucide-react";
import {
  changeMyPassword,
  createUser,
  createUsers,
  deleteUser,
  fetchMyApiKeyStatus,
  fetchUsers,
  resetUserPassword,
  revokeMyApiKey,
  rotateMyApiKey,
  updateUser
} from "./api";
import type { PasswordChangeResponse } from "./api";
import { Attending, Role, ServicePrivilege, ServicePrivileges, UserSummary } from "../shared/types";
import { comparePersonNames } from "../shared/names";

import { AppRosterAdmin } from "./AppRosterAdmin";
import { teamLabel, type AppGroup, type RosterChange, type ProviderId } from "../shared/appCoverage";

function ProviderSelect({ groups, users, value, onChange }: { groups: AppGroup[]; users: UserSummary[]; value?: ProviderId; onChange: (id?: ProviderId) => void }) {
  return <label>Own coverage profile
    <select value={value ?? ""} onChange={event => onChange(event.target.value as ProviderId || undefined)}>
      <option value="">Unlinked · view only</option>
      {groups.filter(group => group.providers.length).map(group =>
        <optgroup key={group.id} label={teamLabel(group)}>
          {group.providers.map(provider => {
            const linked = users.find(user => user.appProviderId === provider.id);
            return <option key={provider.id} value={provider.id} disabled={Boolean(linked && provider.id !== value)}>
              {provider.label}{linked && provider.id !== value ? " · linked" : ""}
            </option>;
          })}
        </optgroup>)}
    </select>
  </label>;
}

type AddPrivilegePreset = "view" | "request" | "edit" | "custom" | "clone";

export function UsersTab({
  groups, initialService, saveRoster,
  token,
  serviceLines,
  attendings,
  onToast
}: {
  groups: AppGroup[];
  initialService: string;
  saveRoster: (change: RosterChange) => Promise<AppGroup[]>;
  token: string;
  serviceLines: string[];
  attendings: Attending[];
  onToast: (message: string) => void;
}) {
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [drafts, setDrafts] = useState<Record<string, UserSummary>>({});
  const [temporaryPasswords, setTemporaryPasswords] = useState<Record<string, string>>({});
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [addDraft, setAddDraft] = useState<{
    entries: string;
    appProviderId?: ProviderId;
    temporaryPassword: string;
    attendingId: string;
    role: Role;
    preset: AddPrivilegePreset;
    cloneFrom: string;
    servicePrivileges: ServicePrivileges;
    canAddContacts: boolean;
    canBuildCall: boolean;
    canUseSalzTrack: boolean;
    casePreferencesAccess: CasePreferencesAccess;
  }>({
    entries: "",
    temporaryPassword: "",
    attendingId: "",
    role: "resident",
    preset: "view",
    cloneFrom: "",
    servicePrivileges: buildPrivileges(serviceLines, "view"),
    canAddContacts: false,
    canBuildCall: false,
    canUseSalzTrack: false,
    casePreferencesAccess: "none"
  });
  const [error, setError] = useState<string | undefined>();
  const sortedUsers = [...users].sort((left, right) => comparePersonNames(left.displayName, right.displayName));
  const sortedAttendings = [...attendings].sort((left, right) => comparePersonNames(left.name, right.name));

  useEffect(() => {
    setDrafts(Object.fromEntries(users.map((user) => [user.username, user])));
  }, [users]);

  useEffect(() => {
    let cancelled = false;
    setLoadingUsers(true);
    setError(undefined);
    fetchUsers(token)
      .then((nextUsers) => {
        if (!cancelled) setUsers(nextUsers);
      })
      .catch((fetchError) => {
        if (!cancelled) setError(fetchError instanceof Error ? fetchError.message : "User list failed to load");
      })
      .finally(() => {
        if (!cancelled) setLoadingUsers(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    setAddDraft((current) => ({
      ...current,
      servicePrivileges: normalizePrivilegesForServices(current.servicePrivileges, serviceLines)
    }));
  }, [serviceLines]);

  async function addUser(event: FormEvent) {
    event.preventDefault();
    await runUsersAction(async () => {
      const entries = parseUserEntries(addDraft.entries);
      if (entries.length === 0) throw new Error("Enter at least one username");
      if (addDraft.role === "app" && addDraft.appProviderId && entries.length > 1) {
        throw new Error("Link one account at a time or leave the profiles unlinked for bulk creation.");
      }
      const servicePrivileges = resolveAddPrivileges();
      const payload = entries.map((entry) => ({
        ...entry,
        role: addDraft.role,
        appProviderId: addDraft.role === "app" ? addDraft.appProviderId : undefined,
        attendingId: addDraft.role === "attending" ? addDraft.attendingId : undefined,
        temporaryPassword: addDraft.temporaryPassword.trim() || undefined,
        servicePrivileges,
        casePreferencesAccess: addDraft.casePreferencesAccess,
        canUseSalzTrack: addDraft.role === "admin" || addDraft.canUseSalzTrack,
        canAddContacts: addDraft.role === "admin" || addDraft.canAddContacts,
        canBuildCall: addDraft.role === "admin" || ((addDraft.role === "resident" || addDraft.role === "attending") && addDraft.canBuildCall)
      }));
      const result =
        payload.length === 1
          ? await createUser(token, payload[0])
          : await createUsers(token, payload);
      const created = "created" in result ? result.created : [{ user: result.user, temporaryPassword: result.temporaryPassword }];
      setUsers(result.users);
      setTemporaryPasswords((current) => ({
        ...current,
        ...Object.fromEntries(
          created
            .filter((creation) => creation.temporaryPassword)
            .map((creation) => [creation.user.username, creation.temporaryPassword as string])
        )
      }));
      setAddDraft((current) => ({ ...current, entries: "", temporaryPassword: "", appProviderId: undefined }));
      onToast(`${created.length} user${created.length === 1 ? "" : "s"} added`);
    });
  }

  async function saveUser(username: string) {
    const draft = drafts[username];
    if (!draft) return;
    await runUsersAction(async () => {
      setUsers(
        await updateUser(token, username, {
          displayName: draft.displayName,
          role: draft.role,
          appProviderId: draft.role === "app" ? draft.appProviderId ?? null : undefined,
          attendingId: draft.attendingId,
          servicePrivileges: draft.servicePrivileges,
          canAddContacts: draft.canAddContacts,
          canBuildCall: draft.canBuildCall,
          canUseSalzTrack: draft.canUseSalzTrack,
          casePreferencesAccess: draft.casePreferencesAccess
        })
      );
      onToast("User saved");
    });
  }

  async function resetPassword(username: string) {
    await runUsersAction(async () => {
      const result = await resetUserPassword(token, username);
      setUsers(result.users);
      setTemporaryPasswords((current) => ({ ...current, [username]: result.temporaryPassword }));
      onToast("Temporary password generated");
    });
  }

  async function removeUser(username: string) {
    if (!window.confirm(`Delete ${username}?`)) return;
    await runUsersAction(async () => {
      setUsers(await deleteUser(token, username));
      setTemporaryPasswords((current) => {
        const next = { ...current };
        delete next[username];
        return next;
      });
      onToast("User deleted");
    });
  }

  async function runUsersAction(action: () => Promise<void>) {
    try {
      setError(undefined);
      await action();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "User action failed");
    }
  }

  function copyTemporaryPasswords() {
    const lines = Object.entries(temporaryPasswords).map(([username, password]) => `${username}: ${password}`);
    void navigator.clipboard.writeText(lines.join("\n"));
    onToast("Temporary passwords copied");
  }

  function resolveAddPrivileges(): ServicePrivileges {
    if (addDraft.role === "app") return buildPrivileges(serviceLines, "view");
    if (addDraft.role === "admin") return buildPrivileges(serviceLines, "edit");
    if (addDraft.preset === "clone") {
      const cloneSource = users.find((user) => user.username === (addDraft.cloneFrom || users[0]?.username));
      return cloneSource ? normalizePrivilegesForServices(cloneSource.servicePrivileges, serviceLines) : buildPrivileges(serviceLines, "view");
    }
    if (addDraft.preset === "custom") return normalizePrivilegesForServices(addDraft.servicePrivileges, serviceLines);
    return buildPrivileges(serviceLines, addDraft.preset);
  }

  return (
    <section className="users-panel">
      <div className="users-header">
        <div>
          <p className="eyebrow">Access</p>
          <h2>Users</h2>
        </div>
      </div>

      {error && <div className="alert danger">{error}</div>}
      <AppRosterAdmin groups={groups} services={serviceLines} initialService={initialService} users={users} save={saveRoster} />
      {loadingUsers && <div className="alert">Loading users...</div>}

      {Object.keys(temporaryPasswords).length > 0 && (
        <section className="temporary-password-panel" aria-label="Temporary passwords">
          <div className="temporary-password-header">
            <strong>Temporary passwords</strong>
            <button type="button" className="secondary-button" onClick={copyTemporaryPasswords}>
              <Copy size={15} />
              Copy All
            </button>
          </div>
          <div className="temporary-password-list">
            {Object.entries(temporaryPasswords).map(([username, password]) => (
              <span key={username}>
                <b>{username}</b>
                <code className="temporary-password">{password}</code>
              </span>
            ))}
          </div>
        </section>
      )}

      <form className="user-add-form" onSubmit={addUser}>
        <label className="usernames-field">
          Users
          <textarea
            aria-label="New users"
            value={addDraft.entries}
            placeholder={"jsmith\napatel, Anika Patel"}
            onChange={(event) => setAddDraft({ ...addDraft, entries: event.target.value })}
          />
        </label>
        <label>
          Role
          <select
            value={addDraft.role}
            onChange={(event) => setAddDraft({ ...addDraft, role: event.target.value as Role })}
          >
            <option value="resident">resident</option>
            <option value="attending">attending</option>
            <option value="app">APP</option>
            <option value="student">student</option>
            <option value="admin">admin</option>
          </select>
        </label>
        {addDraft.role === "app" && <ProviderSelect groups={groups} users={users} value={addDraft.appProviderId}
          onChange={appProviderId => setAddDraft({ ...addDraft, appProviderId })} />}
        {addDraft.role === "attending" && (
          <label>
            Attending
            <select
              aria-label="Linked attending"
              value={addDraft.attendingId}
              required
              onChange={(event) => setAddDraft({ ...addDraft, attendingId: event.target.value })}
            >
              <option value="">Choose attending</option>
              {sortedAttendings.map((attending) => <option key={attending.id} value={attending.id}>{attending.name}</option>)}
            </select>
          </label>
        )}
        <label>
          Temporary password
          <input
            aria-label="Temporary password"
            type="password"
            value={addDraft.temporaryPassword}
            placeholder="Leave blank to generate"
            onChange={(event) => setAddDraft({ ...addDraft, temporaryPassword: event.target.value })}
          />
        </label>
        <label>
          Privileges
          <select
            value={addDraft.role === "app" ? "view" : addDraft.preset}
            disabled={addDraft.role === "admin" || addDraft.role === "app"}
            onChange={(event) => setAddDraft({ ...addDraft, preset: event.target.value as AddPrivilegePreset })}
          >
            <option value="view">View only</option>
            <option value="request">Request all</option>
            <option value="edit">Edit all</option>
            <option value="custom">Custom</option>
            <option value="clone">Clone user</option>
          </select>
        </label>
        {addDraft.preset === "clone" && addDraft.role !== "admin" && addDraft.role !== "app" && (
          <label>
            Copy from
            <select
              value={addDraft.cloneFrom || users[0]?.username || ""}
              onChange={(event) => setAddDraft({ ...addDraft, cloneFrom: event.target.value })}
            >
              {sortedUsers.map((user) => (
                <option key={user.username} value={user.username}>
                  {user.username}
                </option>
              ))}
            </select>
          </label>
        )}
        <button className="primary-button" type="submit" disabled={!addDraft.entries.trim()}>
          <Plus size={16} />
          Add Users
        </button>
        <label className="contact-permission-field">
          <input
            type="checkbox"
            checked={addDraft.role === "admin" || addDraft.canAddContacts}
            disabled={addDraft.role === "admin"}
            onChange={(event) => setAddDraft({ ...addDraft, canAddContacts: event.target.checked })}
          />
          Add contacts without approval
        </label>
        <label className="contact-permission-field">
          <input
            type="checkbox"
            checked={addDraft.role === "admin" || ((addDraft.role === "resident" || addDraft.role === "attending") && addDraft.canBuildCall)}
            disabled={addDraft.role === "admin" || addDraft.role === "student" || addDraft.role === "app"}
            onChange={(event) => setAddDraft({ ...addDraft, canBuildCall: event.target.checked })}
          />
          Advanced editor (Call Builder + Blocks)
        </label>
        <label className="contact-permission-field"><input type="checkbox" checked={addDraft.role === "admin" || addDraft.canUseSalzTrack} disabled={addDraft.role === "admin"} onChange={(event) => setAddDraft({ ...addDraft, canUseSalzTrack: event.target.checked })} />SalzTrack access</label>
        <label>Case card access<select value={addDraft.role === "admin" ? "edit" : addDraft.casePreferencesAccess} disabled={addDraft.role === "admin"} onChange={(event) => setAddDraft({ ...addDraft, casePreferencesAccess: event.target.value as CasePreferencesAccess })}><option value="none">No access</option><option value="view">View case cards</option><option value="edit">View and edit case cards</option></select></label>
        {addDraft.preset === "custom" && addDraft.role !== "admin" && addDraft.role !== "app" && (
          <div className="privilege-grid add-privilege-grid">
            {serviceLines.map((serviceLine) => (
              <label key={serviceLine}>
                <span>{serviceLine}</span>
                <select
                  aria-label={`new users ${serviceLine} privilege`}
                  value={addDraft.servicePrivileges[serviceLine] ?? "view"}
                  onChange={(event) =>
                    setAddDraft({
                      ...addDraft,
                      servicePrivileges: {
                        ...addDraft.servicePrivileges,
                        [serviceLine]: event.target.value as ServicePrivilege
                      }
                    })
                  }
                >
                  <option value="view">view</option>
                  <option value="request">request</option>
                  <option value="edit">edit</option>
                </select>
              </label>
            ))}
          </div>
        )}
      </form>

      <div className="users-table">
        <div className="users-table-head">
          <span>User</span>
          <span>Role</span>
          <span>Privileges</span>
          <span>Password</span>
          <span />
        </div>
        {sortedUsers.map((user) => {
          const draft = drafts[user.username] ?? user;
          return (
            <article key={user.username} className="user-row">
              <div className="user-identity">
                <strong>{user.username}</strong>
                <input
                  aria-label={`${user.username} display name`}
                  value={draft.displayName}
                  onChange={(event) => updateDraft(user.username, { displayName: event.target.value })}
                />
              </div>
              <label className="user-role-field">
                <span>Role</span>
                <select
                  aria-label={`${user.username} role`}
                  value={draft.role}
                  disabled={user.username === "admin"}
                  onChange={(event) => updateDraft(user.username, { role: event.target.value as Role })}
                >
                  <option value="resident">resident</option>
                  <option value="attending">attending</option>
                  <option value="app">APP</option>
                  <option value="student">student</option>
                  <option value="admin">admin</option>
                </select>
              </label>
              {draft.role === "attending" && (
                <label className="user-role-field">
                  <span>Attending</span>
                  <select
                    aria-label={`${user.username} linked attending`}
                    value={draft.attendingId ?? ""}
                    onChange={(event) => updateDraft(user.username, { attendingId: event.target.value || undefined })}
                  >
                    <option value="">Choose attending</option>
                    {sortedAttendings.map((attending) => <option key={attending.id} value={attending.id}>{attending.name}</option>)}
                  </select>
                </label>
              )}
              <div className="user-privileges">
              {draft.role === "app" && <ProviderSelect groups={groups} users={users} value={draft.appProviderId}
                onChange={appProviderId => updateDraft(user.username, { appProviderId })} />}
                <label className="contact-permission-field">
                  <input
                    type="checkbox"
                    checked={draft.role === "admin" || draft.canAddContacts}
                    disabled={draft.role === "admin"}
                    onChange={(event) => updateDraft(user.username, { canAddContacts: event.target.checked })}
                  />
                  Add contacts without approval
                </label>
                <label className="contact-permission-field">
                  <input
                    type="checkbox"
                    checked={draft.role === "admin" || ((draft.role === "resident" || draft.role === "attending") && draft.canBuildCall)}
                    disabled={draft.role === "admin" || draft.role === "student" || draft.role === "app"}
                    onChange={(event) => updateDraft(user.username, { canBuildCall: event.target.checked })}
                  />
                  Advanced editor (Call Builder + Blocks)
                </label>
                <label className="contact-permission-field"><input type="checkbox" aria-label={`${user.username} SalzTrack access`} checked={draft.role === "admin" || draft.canUseSalzTrack === true} disabled={draft.role === "admin"} onChange={(event) => updateDraft(user.username, { canUseSalzTrack: event.target.checked })} />SalzTrack access</label>
                <label>Case card access<select aria-label={`${user.username} case card access`} value={draft.role === "admin" ? "edit" : draft.casePreferencesAccess ?? "none"} disabled={draft.role === "admin"} onChange={(event) => updateDraft(user.username, { casePreferencesAccess: event.target.value as CasePreferencesAccess })}><option value="none">No access</option><option value="view">View case cards</option><option value="edit">View and edit case cards</option></select></label>
                {draft.role === "app" ? <p>Service schedules are view only. A linked APP can publish their own coverage.</p> : <>
                <div className="privilege-presets" aria-label={`${user.username} bulk privileges`}>
                  <button type="button" className="secondary-button" onClick={() => setAllPrivileges(user.username, "edit")}>
                    <Pencil size={14} />
                    All edit
                  </button>
                  <button type="button" className="secondary-button" onClick={() => setAllPrivileges(user.username, "view")}>
                    <Eye size={14} />
                    All view
                  </button>
                  <button type="button" className="secondary-button" onClick={() => setAllPrivileges(user.username, "request")}>
                    <Send size={14} />
                    All request
                  </button>
                </div>
                <div className="privilege-grid">
                  {serviceLines.map((serviceLine) => (
                    <label key={serviceLine}>
                      <span>{serviceLine}</span>
                      <select
                        aria-label={`${user.username} ${serviceLine} privilege`}
                        value={draft.servicePrivileges[serviceLine] ?? "view"}
                        onChange={(event) =>
                          updatePrivileges(user.username, serviceLine, event.target.value as ServicePrivilege)
                        }
                      >
                        <option value="view">view</option>
                        <option value="request">request</option>
                        <option value="edit">edit</option>
                      </select>
                    </label>
                  ))}
                </div>
                </>}
              </div>
              <div className="password-reset">
                <span>{user.mustChangePassword ? "Change required" : "Stored as hash"}</span>
                {temporaryPasswords[user.username] && (
                  <code className="temporary-password">{temporaryPasswords[user.username]}</code>
                )}
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => resetPassword(user.username)}
                >
                  <KeyRound size={15} />
                  Reset
                </button>
                {temporaryPasswords[user.username] && (
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => navigator.clipboard.writeText(temporaryPasswords[user.username])}
                  >
                    Copy
                  </button>
                )}
              </div>
              <div className="user-row-actions">
                <button type="button" className="secondary-button" onClick={() => saveUser(user.username)}>
                  <Save size={15} />
                  Save
                </button>
                <button
                  type="button"
                  title="Delete user"
                  className="icon-button"
                  disabled={user.username === "admin"}
                  onClick={() => removeUser(user.username)}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );

  function updateDraft(username: string, patch: Partial<UserSummary>) {
    setDrafts((current) => ({ ...current, [username]: { ...(current[username] ?? users.find((user) => user.username === username)!), ...patch } }));
  }

  function updatePrivileges(username: string, serviceLine: string, privilege: ServicePrivilege) {
    const draft = drafts[username] ?? users.find((user) => user.username === username);
    if (!draft) return;
    updateDraft(username, {
      servicePrivileges: {
        ...draft.servicePrivileges,
        [serviceLine]: privilege
      }
    });
  }

  function setAllPrivileges(username: string, privilege: ServicePrivilege) {
    updateDraft(username, { servicePrivileges: buildPrivileges(serviceLines, privilege) });
  }
}

function buildPrivileges(serviceLines: string[], privilege: ServicePrivilege): ServicePrivileges {
  return Object.fromEntries(serviceLines.map((serviceLine) => [serviceLine, privilege]));
}

function normalizePrivilegesForServices(privileges: ServicePrivileges, serviceLines: string[]): ServicePrivileges {
  return {
    ...buildPrivileges(serviceLines, "view"),
    ...Object.fromEntries(
      Object.entries(privileges)
        .filter(([serviceLine]) => serviceLines.includes(serviceLine))
        .map(([serviceLine, privilege]) => [serviceLine, privilege === "edit" || privilege === "request" ? privilege : "view"])
    )
  };
}

function parseUserEntries(entries: string): Array<{ username: string; displayName?: string }> {
  return entries
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [username, ...displayNameParts] = line.split(/[,|]/).map((part) => part.trim());
      return {
        username: username ?? "",
        displayName: displayNameParts.join(" ").trim() || undefined
      };
    });
}

export function PasswordChangeRequiredScreen({
  token,
  username,
  onPasswordChanged,
  onSkip,
  onLogout
}: {
  token: string;
  username: string;
  onPasswordChanged: (user: PasswordChangeResponse) => void;
  onSkip: () => Promise<void>;
  onLogout: () => void;
}) {
  const [isSkipping, setIsSkipping] = useState(false);
  const [skipError, setSkipError] = useState<string | undefined>();

  async function skipForNow() {
    try {
      setIsSkipping(true);
      setSkipError(undefined);
      await onSkip();
    } catch (error) {
      setSkipError(error instanceof Error ? error.message : "Unable to skip password change");
      setIsSkipping(false);
    }
  }

  return (
    <main className="login-screen password-change-required-screen">
      <button className="secondary-button temporary-password-logout" type="button" onClick={onLogout}>
        <LogOut size={16} />
        Log out
      </button>
      <div className="password-change-required-panel">
        <PasswordChangeForm
          token={token}
          username={username}
          heading="Change Password"
          copy="Use your temporary or current password, then choose a new one. Or skip for now to continue to the planner."
          onPasswordChanged={onPasswordChanged}
        />
        <p className="muted-copy temporary-password-reminder">
          You will see this screen again each time you sign in until you change your password.
        </p>
        {skipError && <p className="error-text">{skipError}</p>}
        <button className="secondary-button temporary-password-skip" type="button" onClick={skipForNow} disabled={isSkipping}>
          Skip for now
        </button>
      </div>
    </main>
  );
}

export function AccountTab({
  token,
  username,
  onToast,
  onPasswordChanged,
  onOpenTamagotchi,
  onOpenSalzTrack,
  eggLink,
  children
}: {
  token: string;
  username: string;
  onToast: (message: string) => void;
  onPasswordChanged?: (user: PasswordChangeResponse) => void;
  onOpenTamagotchi?: () => void;
  onOpenSalzTrack?: () => void;
  eggLink?: string;
  children?: ReactNode;
}) {
  const [apiKeyCreatedAt, setApiKeyCreatedAt] = useState<string | null>(null);
  const [newApiKey, setNewApiKey] = useState<string | null>(null);
  const [apiKeyBusy, setApiKeyBusy] = useState(false);
  const [apiKeyError, setApiKeyError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setNewApiKey(null);
    fetchMyApiKeyStatus(token)
      .then((status) => { if (!cancelled) setApiKeyCreatedAt(status.createdAt); })
      .catch((error) => { if (!cancelled) setApiKeyError(error instanceof Error ? error.message : "API key status failed to load"); });
    return () => { cancelled = true; };
  }, [token]);

  async function rotateApiKey() {
    setApiKeyBusy(true);
    setApiKeyError(null);
    try {
      const result = await rotateMyApiKey(token);
      setApiKeyCreatedAt(result.createdAt);
      setNewApiKey(result.apiKey);
      onToast("API key created");
    } catch (error) {
      setApiKeyError(error instanceof Error ? error.message : "API key creation failed");
    } finally {
      setApiKeyBusy(false);
    }
  }

  async function revokeApiKey() {
    setApiKeyBusy(true);
    setApiKeyError(null);
    try {
      await revokeMyApiKey(token);
      setApiKeyCreatedAt(null);
      setNewApiKey(null);
      onToast("API key revoked");
    } catch (error) {
      setApiKeyError(error instanceof Error ? error.message : "API key revocation failed");
    } finally {
      setApiKeyBusy(false);
    }
  }

  return (
    <section className="account-panel">
      {(onOpenTamagotchi || eggLink) && (
        <div className="account-easter-egg-row">
          {eggLink ? (
            <a
              className="icon-button account-easter-egg-button"
              href={eggLink}
              title="Open Surgemon"
              aria-label="Open Surgemon"
            >
              🥚
            </a>
          ) : (
            <button
              type="button"
              className="icon-button account-easter-egg-button"
              title="Dr. Nussbaum"
              aria-label="Open Dr. Nussbaum"
              onClick={onOpenTamagotchi}
            >
              🥚
            </button>
          )}
        </div>
      )}
      {onOpenSalzTrack && <button type="button" className="salztrack-launch" onClick={onOpenSalzTrack}><img src="/salztrack/face.png" alt="" /><span><strong>SalzTrack</strong><small>The Salzberg Signal. You would locate him.</small></span><span aria-hidden="true">↗</span></button>}
      {children}
      <div className="editor-panel">
        <p className="eyebrow">API access</p>
        <h2>Personal API key</h2>
        <p>Use this key in the <code>X-API-Key</code> header. It has your current account privileges. Service editors can add cases and assign residents; all accounts can ask the schedule assistant about blocks and call. Rotating replaces your old key immediately.</p>
        <p>{apiKeyCreatedAt ? `Active since ${new Date(apiKeyCreatedAt).toLocaleString()}` : "No active key"}</p>
        {newApiKey && (
          <div className="account-api-key">
            <p>Copy this key now. It will not be shown again.</p>
            <code>{newApiKey}</code>
            <button type="button" className="secondary-button" onClick={() => navigator.clipboard.writeText(newApiKey)}><Copy size={15} /> Copy key</button>
          </div>
        )}
        {apiKeyError && <p className="error-text">{apiKeyError}</p>}
        <div className="user-row-actions">
          <button type="button" className="primary-button" disabled={apiKeyBusy} onClick={rotateApiKey}>{apiKeyCreatedAt ? "Rotate key" : "Create key"}</button>
          {apiKeyCreatedAt && <button type="button" className="secondary-button" disabled={apiKeyBusy} onClick={revokeApiKey}>Revoke key</button>}
        </div>
        <a href="/api/docs" target="_blank" rel="noreferrer">API documentation</a>
      </div>
      <PasswordChangeForm
        token={token}
        username={username}
        heading={username}
        onPasswordChanged={(user) => {
          setApiKeyCreatedAt(null);
          setNewApiKey(null);
          onPasswordChanged?.(user);
          onToast("Password changed");
        }}
      />
    </section>
  );
}

function PasswordChangeForm({
  token,
  username,
  heading,
  copy,
  onPasswordChanged
}: {
  token: string;
  username: string;
  heading: string;
  copy?: string;
  onPasswordChanged: (user: PasswordChangeResponse) => void;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [error, setError] = useState<string | undefined>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      setError(undefined);
      const user = await changeMyPassword(token, currentPassword, nextPassword);
      setCurrentPassword("");
      setNextPassword("");
      onPasswordChanged(user);
    } catch (passwordError) {
      setError(passwordError instanceof Error ? passwordError.message : "Password change failed");
    }
  }

  return (
    <form className="editor-panel" onSubmit={submit}>
      <p className="eyebrow">Account</p>
      <h2>{heading}</h2>
      {copy && <p className="muted-copy">{copy}</p>}
      <p className="muted-copy">{username}</p>
      <label>
        Current or temporary password
        <input value={currentPassword} type="password" onChange={(event) => setCurrentPassword(event.target.value)} />
      </label>
      <label>
        New password
        <input value={nextPassword} type="password" onChange={(event) => setNextPassword(event.target.value)} />
      </label>
      {error && <p className="error-text">{error}</p>}
      <button className="primary-button" type="submit" disabled={!currentPassword || !nextPassword}>
        <Users size={16} />
        Change Password
      </button>
    </form>
  );
}
