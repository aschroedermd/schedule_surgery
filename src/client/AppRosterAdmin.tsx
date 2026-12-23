import { useState } from "react";
import { serviceDisplayName } from "../shared/services";
import type { AppGroup, AppProfile, RosterChange } from "../shared/appCoverage";
import type { ServiceLine, UserSummary } from "../shared/types";

const blank = { id: "", name: "", label: "", email: "", phoneNumber: "" };

export function AppRosterAdmin({ groups, services, initialService, users, save }: {
  groups: AppGroup[];
  services: string[];
  initialService: string;
  users: UserSummary[];
  save: (change: RosterChange) => Promise<AppGroup[]>;
}) {
  const [service, setService] = useState(initialService);
  const [groupId, setGroupId] = useState("");
  const [groupName, setGroupName] = useState("");
  const [mode, setMode] = useState<"new" | "rename" | "profile">("profile");
  const [profile, setProfile] = useState(blank);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const local = groups.filter(group => group.service === service);
  const group = local.find(item => groupId ? item.id === groupId : item.serviceWide);
  const source = groups.find(item => item.providers.some(person => person.id === profile.id));
  const moving = source && source.id !== group?.id;
  function reset() {
    setMode("profile");
    setProfile(blank);
    setGroupName("");
    setError("");
    setMessage("");
  }
  function edit(person: AppProfile) {
    reset();
    setProfile({ ...person, phoneNumber: person.phoneNumber ?? "", email: person.email ?? "" });
  }
  return <details className="app-roster-admin">
    <summary>Service groups &amp; APPs</summary>
    <form onSubmit={async event => {
      event.preventDefault();
      if (busy) return;
      setError("");
      setMessage("");
      setBusy(true);
      try {
        const line = service as ServiceLine;
        if (mode === "profile") {
          await save({ ...profile, id: profile.id || undefined, kind: "provider", service: line, groupId: groupId || undefined });
          reset();
          setMessage(profile.id ? "Profile updated." : "Profile added. To enable publishing, link it to an APP login below.");
        } else {
          const updated = await save({ kind: "group", service: line, name: groupName, id: mode === "rename" ? groupId : undefined });
          const saved = updated.find(item => item.service === line && item.name === groupName.trim().replace(/\s+/g, " "));
          if (saved) setGroupId(saved.id);
          reset();
          setMessage(mode === "rename" ? "Group renamed." : "Group created. Add APPs below.");
        }
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "Unable to save the roster.");
      } finally { setBusy(false); }
    }}>
      <fieldset disabled={busy}>
        <div className="roster-fields">
          <label>Service
            <select value={service} onChange={event => {
              setService(event.target.value); setGroupId(""); setMessage(""); setError("");
              if (mode === "rename") reset();
            }}>
              {services.map(line => <option value={line} key={line}>{serviceDisplayName(line)}</option>)}
            </select>
          </label>
          <label>Group
            <select value={groupId} onChange={event => {
              setGroupId(event.target.value); setMessage(""); setError("");
              if (mode !== "profile") reset();
            }}>
              <option value="">Service-wide</option>
              {local.filter(item => !item.serviceWide).map(item =>
                <option key={item.id} value={item.id}>{item.name} ({item.providers.length})</option>)}
            </select>
          </label>
          {!profile.id && mode === "profile" && <>
            <button type="button" className="secondary-button" onClick={() => { reset(); setMode("new"); }}>New group</button>
            {groupId && group && <button type="button" className="secondary-button" onClick={() => {
              reset(); setMode("rename"); setGroupName(group.name);
            }}>Rename group</button>}
          </>}
        </div>
        {mode !== "profile" ? <label>Group name
          <input required maxLength={64} value={groupName} onChange={event => setGroupName(event.target.value)} />
        </label> : <>
          {!profile.id && <div>
            {!group?.providers.length && <p>No APPs listed here yet. Choose a group or add someone service-wide.</p>}
            {group?.providers.map(person => <div key={person.id} className="roster-person">
              <strong>{person.label}</strong>
              <span>{users.find(user => user.appProviderId === person.id)?.username ?? "No linked login"}</span>
              <button type="button" className="secondary-button" onClick={() => edit(person)}>Edit {person.name}</button>
            </div>)}
          </div>}
          <strong>{profile.id ? "Edit APP" : "Add an APP"}</strong>
          <div className="roster-fields">
            <label>Schedule name<input required maxLength={64} value={profile.name} placeholder="Last name"
              onChange={event => setProfile({ ...profile, name: event.target.value })} /></label>
            <label>Full name and credentials<input maxLength={100} value={profile.label} placeholder="Optional"
              onChange={event => setProfile({ ...profile, label: event.target.value })} /></label>
            <label>Work phone<input type="tel" maxLength={32} value={profile.phoneNumber} placeholder="Optional"
              onChange={event => setProfile({ ...profile, phoneNumber: event.target.value })} /></label>
            <label>Work email<input type="email" maxLength={160} value={profile.email} placeholder="Optional"
              onChange={event => setProfile({ ...profile, email: event.target.value })} /></label>
          </div>
          <small>Contact details are visible to all signed-in users, including students.</small>
          {moving && <strong role="alert">Moving this APP will move their entire published schedule, including past shifts. The login stays linked.</strong>}
        </>}
        <div className="app-week-actions">
          <button type="submit" className="primary-button">{busy ? "Saving…" : mode === "new" ? "Create group" :
            mode === "rename" ? "Save name" : moving ? "Move APP and shifts" : profile.id ? "Save APP" : "Add APP"}</button>
          {(mode !== "profile" || profile.id) && <button className="secondary-button" type="button" onClick={reset}>Cancel</button>}
          {message && <span role="status">{message}</span>}
          {error && <span role="alert">{error}</span>}
        </div>
      </fieldset>
    </form>
  </details>;
}
