import { useEffect, useState } from "react";
import { addDays, displayDate, getMondayForDate, getWeekDates } from "../shared/date";
import { myAppTeam, teamLabel, easternToday, shiftValue, validShift, type CoverageEdit, type CoverageUpdate } from "../shared/appCoverage";
import type { PlannerState } from "../shared/types";
import { TeamInfo } from "./ServiceTeams";

export function AppCoverageEditor({ state, publish, onDirty }: {
  state: PlannerState;
  publish: (update: CoverageUpdate) => Promise<void>;
  onDirty: (dirty: boolean) => void;
}) {
  const today = easternToday();
  const [monday, setMonday] = useState(() => getMondayForDate(today));
  const [draft, setDraft] = useState<Record<string, CoverageEdit>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const team = myAppTeam(state);
  const id = team?.myProviderId;
  const dates = getWeekDates(monday, false);
  const changes = Object.values(draft);
  const dirty = changes.length > 0;
  useEffect(() => {
    onDirty(dirty);
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true; };
    if (dirty) window.addEventListener("beforeunload", warn);
    return () => { window.removeEventListener("beforeunload", warn); onDirty(false); };
  }, [dirty, onDirty]);

  const profile = team?.providers.find(person => person.id === id);
  if (!team || !id || !profile) return <section className="my-schedule-page">
    <p>To publish your own coverage, ask an admin to link your APP profile in Users.</p>
    {state.appTeams?.map(item => <TeamInfo key={item.id} state={state} team={item} />)}
  </section>;

  const current = (date: string) => shiftValue(team, id, date);
  const shown = (date: string) => draft[date]?.value ?? current(date);
  const conflict = changes.some(change => current(change.date) !== change.expected);
  const invalid = changes.some(change => !validShift(change.value));
  function changeDays(values: Record<string, string>) {
    const next = { ...draft };
    for (const [date, value] of Object.entries(values)) {
      const expected = draft[date]?.expected ?? current(date);
      if (value === expected) delete next[date];
      else next[date] = { date, value, expected };
    }
    setDraft(next);
    setMessage("");
  }
  function fillBlanks(previous: boolean) {
    const values: Record<string, string> = {};
    for (const date of previous ? dates : dates.slice(0, 5)) {
      if (shown(date) || draft[date]) continue;
      const value = previous ? current(addDays(date, -7)) : "working";
      if (value) values[date] = value;
    }
    changeDays(values);
    if (!Object.keys(values).length) setMessage("No blank dates to fill from this selection.");
  }
  return <section className="my-schedule-page">
    <form className="app-week" onSubmit={async event => {
      event.preventDefault();
      if (!dirty || invalid || conflict || saving) return;
      setSaving(true);
      try {
        await publish({ providerId: id, changes });
        setDraft({});
        setMessage("Coverage published to " + teamLabel(team) + ".");
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Unable to publish. Your changes are still here.");
      } finally { setSaving(false); }
    }}>
      <div><p className="eyebrow">{teamLabel(team)}</p><h2>{profile.label} · My coverage</h2></div>
      <fieldset disabled={saving || dirty} className="app-week-actions">
        <button type="button" className="secondary-button" onClick={() => setMonday(addDays(monday, -7))}>Previous</button>
        <input type="date" aria-label="Week containing date" value={monday} min="2000-01-03" max="2099-12-27"
          onChange={event => { if (event.target.value && event.target.validity.valid) setMonday(getMondayForDate(event.target.value)); }} />
        <button type="button" className="secondary-button" onClick={() => setMonday(addDays(monday, 7))}>Next</button>
        <button type="button" className="secondary-button" onClick={() => setMonday(getMondayForDate(today))}>This week</button>
      </fieldset>
      <fieldset disabled={saving || conflict} className="app-week-body">
        <div className="app-week-actions">
          <button className="secondary-button" type="button" onClick={() => fillBlanks(true)}>Copy last week into blanks</button>
          <button className="secondary-button" type="button" onClick={() => fillBlanks(false)}>Fill blank weekdays as working</button>
        </div>
        <small>Eastern time · Same-day shifts. “No entry” removes your listing. Only published changes are shared.</small>
        {dates.map(date => {
          const value = shown(date);
          const timed = value.includes("–");
          const [start, end] = timed ? value.split("–") : ["", ""];
          const label = displayDate(date);
          const other = team.coverage[date]?.filter(row => row.providerId !== id);
          return <div className="app-shift" key={date} data-changed={Boolean(draft[date])}>
            <div><strong>{date === today && "Today · "}{label}</strong>
              {other?.map(row => <small key={row.name}>{row.name} {row.off ? "off" : row.hours ?? "working"}</small>)}
            </div>
            <select aria-label={label + " coverage"} value={timed ? "timed" : value}
              onChange={event => changeDays({ [date]: event.target.value === "timed" ? "–" : event.target.value })}>
              <option value="">No entry</option>
              <option value="working">Working</option>
              <option value="timed">Set hours</option>
              <option value="off">Off</option>
            </select>
            {timed && <div className="app-shift-times">
              <input aria-label={label + " start"} type="time" required value={start}
                onChange={event => changeDays({ [date]: event.target.value + "–" + end })} />
              <span>to</span>
              <input aria-label={label + " end"} type="time" required value={end}
                onChange={event => changeDays({ [date]: start + "–" + event.target.value })} />
            </div>}
            {draft[date] && <small>{value ? "Changed" : "Will remove"}</small>}
          </div>;
        })}
      </fieldset>
      {conflict && <strong role="alert">Your published schedule changed. Discard this draft to review the latest entries below.</strong>}
      {invalid && <span role="alert">Enter both times with the end later than the start.</span>}
      <div className="app-week-actions">
        <button type="submit" className="primary-button" disabled={saving || !dirty || invalid || conflict}>
          {saving ? "Publishing…" : dirty ? `Publish ${changes.length} change${changes.length === 1 ? "" : "s"}` : "Publish changes"}
        </button>
        {dirty && <button type="button" className="secondary-button" disabled={saving}
          onClick={() => { setDraft({}); setMessage(""); }}>Discard draft</button>}
        <span role="status">{message}</span>
      </div>
    </form>
    <TeamInfo state={state} team={team} monday={monday} expanded />
  </section>;
}
