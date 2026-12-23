import { useState } from "react";
import { easternToday, type AppTeam } from "../shared/appCoverage";
import { isResidentOnService, serviceDisplayName } from "../shared/services";
import { getResidentTimeOff } from "../shared/availability";
import { addDays, displayDate, getMondayForDate, getWeekDates } from "../shared/date";
import type { PlannerState } from "../shared/types";
import { buildVCard, makeTelephoneUrl, vCardFilename } from "./vcard";

const attendings = "Brandt, Conlee, Drougas, Swanson";
const teamName = "Carilion Clinic Vascular Surgery";
const holidays: Record<string, string> = { "2026-12-25": "Christmas", "2027-01-01": "New Year’s Day" };

export function matchesTeam(team: AppTeam, query: string) {
  const digits = query.replace(/\D/g, "");
  const fields = [team.name, team.service, serviceDisplayName(team.service), "APP coverage"];
  if (team.id === "ccvs") fields.push(teamName, attendings, "CCVS JSC Jefferson");
  if (team.service === "Vascular") fields.push("Keely", "Keeley");
  for (const person of team.providers) {
    if (digits.length >= 3 && person.phoneNumber?.replace(/\D/g, "").includes(digits)) return true;
    fields.push(person.label, person.name, person.email ?? "", person.phoneNumber ?? "");
  }
  return fields.some(value => value.toLowerCase().includes(query));
}

export function ServiceTeams({ state, service, monday, expanded }: {
  state: PlannerState; service: string; monday: string; expanded?: boolean;
}) {
  return <>{state.appTeams?.filter(team => team.service === service).map(team =>
    <TeamInfo key={team.id} team={team} state={state} monday={monday} expanded={expanded} />)}</>;
}

export function ServiceDay({ state, service, date }: { state: PlannerState; service: string; date: string }) {
  return <>{state.appTeams?.filter(team => team.service === service).map(team =>
    <AppDay key={team.id} team={team} date={date} />)}</>;
}

export function AppDay({ team, date }: { team: AppTeam; date: string }) {
  const shifts = team.coverage[date];
  if (!shifts) return null;
  return <div className="ccvs-day">
    <strong>{team.name} APP{holidays[date] && ' · ' + holidays[date]}</strong>
    {shifts.map(shift => <span key={shift.providerId} className={shift.off ? "ccvs-off" : undefined}>
      {shift.name}{shift.off ? " off" : shift.hours ? ' ' + shift.hours : " · working"}
    </span>)}
  </div>;
}

export function TeamInfo({ team, monday, state, expanded }: {
  team: AppTeam; monday?: string; state?: PlannerState; expanded?: boolean;
}) {
  const today = easternToday();
  const [browse, setBrowse] = useState(today);
  const start = monday ?? getMondayForDate(browse);
  const dates = getWeekDates(start, false);
  const [selection, setSelection] = useState("");
  const focus = !monday ? browse : dates.includes(selection) ? selection : dates.includes(today) ? today : start;
  const service = serviceDisplayName(team.service);
  const roster = state?.residents.filter(person => person.trainingLevel !== "Student" &&
    isResidentOnService(person, team.service, focus)).map(person => {
      const off = getResidentTimeOff(state, person, focus);
      return person.name + (off ? " (" + off.kind + ")" : "");
    });
  return <details className="ccvs-info" open={expanded}>
    <summary>{service}
      <span>{team.name} · APP contacts &amp; coverage</span>
    </summary>
    <div className="ccvs-body">
      {team.id === "ccvs" && <>
        <div className="keely-scope">
          <strong>Vasc residents cover both vascular groups.</strong>{" "}
          Each group manages its own APP and attending schedules. Only {team.name} APP shifts are shown here.
        </div>
        <div><strong>{teamName} (CCVS / JSC / Jefferson)</strong><br />Attendings · {attendings}</div>
        <div>CCVS guidelines are in the APP workroom, CST 4th floor.</div>
      </>}
      {team.providers.map(person => {
        const card = person.phoneNumber && { id: person.id, name: person.label, category: team.name,
          organization: team.id === "ccvs" ? teamName : service, phoneNumber: person.phoneNumber, email: person.email };
        return <div className="ccvs-contact" key={person.id}>
          <strong>{person.label}</strong>
          {person.phoneNumber && <a href={makeTelephoneUrl(person.phoneNumber)}>{person.phoneNumber}</a>}
          {person.email && <a href={'mailto:' + person.email}>{person.email}</a>}
          {card && <a download={vCardFilename(card)} href={"data:text/vcard;charset=utf-8," + encodeURIComponent(buildVCard(card))}>
            Save contact
          </a>}
        </div>;
      })}
      {!team.providers.length && <small>No APPs listed for this group.</small>}
      {!monday && <div className="app-week-actions">
        <button type="button" className="secondary-button" onClick={() => setBrowse(addDays(browse, -7))}>Previous</button>
        <input type="date" aria-label={service + " coverage date"} value={browse}
          onChange={event => { if (event.target.value) setBrowse(event.target.value); }} />
        <button type="button" className="secondary-button" onClick={() => setBrowse(addDays(browse, 7))}>Next</button>
        <button type="button" className="secondary-button" onClick={() => setBrowse(today)}>Today</button>
      </div>}
      <strong>Published {team.name} coverage · {start.slice(0, 4)} · Eastern</strong>
      <div className="ccvs-grid">
        {dates.map(date => <button type="button" key={date} aria-pressed={date === focus}
          onClick={() => monday ? setSelection(date) : setBrowse(date)}>
          <time dateTime={date}>{date === today && "Today · "}{displayDate(date)}</time>
          {team.coverage[date] ? <AppDay team={team} date={date} /> : <small>No entry</small>}
        </button>)}
      </div>
      {roster && <div aria-live="polite"><strong>{service} rotation · {displayDate(focus)}</strong>
        <div>{roster.join(" · ") || "No residents listed"}</div>
      </div>}
      <small>Rotation names do not establish who is on duty. Check Call for the attending. “Off” applies only to the person listed.</small>
    </div>
  </details>;
}
