import { ServiceDay } from "./ServiceTeams";
import { calendarEventOccursOn } from "../shared/calendarEvents";
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  PencilLine,
  Plus,
  Send,
  Trash2,
  XCircle
} from "lucide-react";
import { CSSProperties, FormEvent, useEffect, useMemo, useState } from "react";
import {
  approveCoverageRequest,
  createCoverageEntry,
  deleteCoverageEntry,
  deleteCoverageRequest,
  denyCoverageRequest,
  submitCoverageRequest,
  updateCoverageEntry
} from "./api";
import {
  getCoverageEntries,
  formatMonthLabel,
  getMonthFromDate,
  getMonthGridDates,
  getResidentColor,
  hasServiceRoundingCoverage,
  isCallDate,
  isResidentCallEligible,
  isRoundingDate,
  isWeekendCoverageRequired
} from "../shared/coverage";
import { addDays, parseLocalDate } from "../shared/date";
import { createId } from "../shared/id";
import { comparePersonNames } from "../shared/names";
import {
  resolveIndependentCallCoverage
} from "../shared/attendingCoverage";
import {
  CALL_POSITIONS,
  CallPosition,
  CoverageChangeRequest,
  CoverageEntry,
  CoverageKind,
  PlannerState,
  Resident,
  ServicePrivileges
} from "../shared/types";
import {
  DEFAULT_SERVICE_LINE,
  serviceDisplayName,
  isResidentOnService,
  servicesMatch
} from "../shared/services";
import { isResidentAvailableForWork } from "../shared/availability";
import {
  getCalendarNightResidentsForDate,
  getResidentLastName,
  getResidentServiceTagsForDate,
  getTodayDate
} from "../shared/rotations";

type MutationRunner = (action: () => Promise<PlannerState | void>, message?: string) => Promise<void>;

interface CalendarTabProps {
  state: PlannerState;
  token: string;
  selectedService: string;
  serviceLines: string[];
  username: string;
  isAdmin: boolean;
  servicePrivileges: ServicePrivileges;
  onMutate: MutationRunner;
}

interface CalendarAccessProps {
  state: PlannerState;
  token: string;
  selectedService: string;
  visibleServices: string[];
  isAdmin: boolean;
  servicePrivileges: ServicePrivileges;
  onMutate: MutationRunner;
}

export function CalendarTab({
  state,
  token,
  selectedService,
  serviceLines,
  username,
  isAdmin,
  servicePrivileges,
  onMutate
}: CalendarTabProps) {
  const [calendarView, setCalendarView] = useState<"main" | "service">("main");
  const [editing, setEditing] = useState(false);
  const [month, setMonth] = useState(() => localStorage.getItem("coverageCalendarMonth") ?? getDefaultCoverageMonth(state));
  const [roundingService, setRoundingService] = useState(() => getDefaultCalendarServices(serviceLines, selectedService)[0] ?? selectedService);
  const visibleServices = useMemo(() => calendarView === "main" ? serviceLines : [roundingService], [calendarView, serviceLines, roundingService]);
  const dates = useMemo(() => getMonthGridDates(month), [month]);
  const serviceLineKey = serviceLines.join("\u0000");
  const visibleResidents = useMemo(
    () => state.residents
      .filter(resident => resident.trainingLevel !== "Student")
      .filter((resident) => calendarView === "main"
        ? isGeneralSurgeryResident(resident)
        : dates.some((date) => residentMatchesServices(resident, visibleServices, date)))
      .sort((left, right) => comparePersonNames(left.name, right.name)),
    [calendarView, dates, state.residents, visibleServices]
  );
  const visibleCoverageEntries = useMemo(
    () => [
      ...state.coverageEntries.filter((entry) => calendarView === "main"
        ? entry.kind === "note"
        : (entry.kind === "rounding" || entry.kind === "off")
          && (entry.residentId || (entry.serviceLine && serviceIsVisible(visibleServices, entry.serviceLine)))
          && coverageEntryMatchesServices(state, entry, visibleServices)),
      ...getVacationCalendarEntries(calendarView === "main" ? visibleResidents : state.residents, dates)
        .filter((entry) => calendarView === "main" || coverageEntryMatchesServices(state, entry, visibleServices)),
      ...getUnavailableCalendarEntries(state, dates)
        .filter((entry) => calendarView === "main"
          ? visibleResidents.some(resident => resident.id === entry.residentId)
          : coverageEntryMatchesServices(state, entry, visibleServices))
    ].filter(entry => !entry.residentId || !state.residents.some(person => person.id === entry.residentId && person.trainingLevel === "Student"))
      .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)),
    [calendarView, dates, state, visibleResidents, visibleServices]
  );
  const callEntries = useMemo(
    () => state.coverageEntries.filter((entry) => entry.kind === "call"),
    [state.coverageEntries]
  );
  const currentResident = useMemo(() => findResidentForUsername(state, username), [state, username]);
  const canEditCalendar = visibleServices.some((service) => canEditService(isAdmin, servicePrivileges, service));
  const canRequestCalendar = visibleServices.some((service) => canRequestService(isAdmin, servicePrivileges, service)) || Boolean(currentResident);
  const editMode = editing && (canEditCalendar || canRequestCalendar);
  useEffect(() => { setEditing(false); }, [calendarView, roundingService, selectedService, username]);
  const pendingCount = state.coverageRequests.filter(
    (request) => request.status === "pending" && coverageRequestMatchesServices(state, request, visibleServices)
  ).length;
  const nightResidents = getCalendarNightResidentsForDate(state.residents, getTodayDate());

  useEffect(() => {
    localStorage.setItem("coverageCalendarMonth", month);
  }, [month]);

  useEffect(() => {
    setRoundingService(getDefaultCalendarServices(serviceLines, selectedService)[0] ?? selectedService);
  }, [selectedService, serviceLineKey, username]);

  return (
    <section className={`coverage-page${editMode ? "" : " calendar-view-mode"}`}>
      <div className="coverage-toolbar">
        <div>
          <p className="eyebrow">{calendarView === "main" ? "Main residency calendar" : `${serviceDisplayName(roundingService)} service rounding calendar`}</p>
          <h2>{formatMonthLabel(month)}</h2>
        </div>
        <div className="coverage-toolbar-actions">
          <button title="Previous month" className="icon-button" onClick={() => setMonth(shiftMonth(month, -1))}>
            <ChevronLeft size={17} />
          </button>
          <input
            aria-label="Coverage month"
            type="month"
            value={month}
            onChange={(event) => setMonth(event.target.value)}
          />
          <button title="Next month" className="icon-button" onClick={() => setMonth(shiftMonth(month, 1))}>
            <ChevronRight size={17} />
          </button>
        </div>
      </div>

      {(canEditCalendar || canRequestCalendar) && <nav className="schedule-mode-tabs" aria-label="Calendar mode">
        <button type="button" aria-pressed={!editMode} onClick={() => setEditing(false)}>View</button>
        <button type="button" aria-pressed={editMode} onClick={() => setEditing(true)}>{canEditCalendar ? "Edit" : "Requests"}</button>
      </nav>}
      <div className="coverage-service-filter">
        <label className="calendar-view-choice">
          Calendar
          <select aria-label="Calendar view" value={calendarView} onChange={(event) => setCalendarView(event.target.value as "main" | "service")}>
            <option value="main">Main residency calendar</option>
            <option value="service">Service rounding calendar</option>
          </select>
        </label>
        {calendarView === "service" && <label className="calendar-view-choice">
          Service
          <select aria-label="Rounding service" value={roundingService} onChange={(event) => setRoundingService(event.target.value)}>
            {serviceLines.map((service) => <option key={service} value={service}>{serviceDisplayName(service)}</option>)}
          </select>
        </label>}
      </div>

      <div className="coverage-summary">
        <div className="coverage-legend">
          {(calendarView === "service" ? visibleResidents : []).map((resident) => (
            <span key={resident.id} className="resident-legend-item">
              <span className="resident-dot" style={{ backgroundColor: getResidentColor(resident) }} />
              {formatResidentName(resident)}
            </span>
          ))}
        </div>
        {calendarView === "main" && <span className="nights-summary">
          🌙 NIGHTS: {nightResidents.length ? nightResidents.map((resident) => getResidentLastName(resident.name)).join(", ") : "None listed"}
        </span>}
        <span className={pendingCount ? "request-count active" : "request-count"}>
          {pendingCount} pending request{pendingCount === 1 ? "" : "s"}
        </span>
      </div>

      <div className="coverage-weekdays" aria-hidden="true">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((weekday) => (
          <span key={weekday}>{weekday}</span>
        ))}
      </div>

      <div className="coverage-calendar-grid">
        {dates.map((date) => (
          <CoverageDay
            key={`${date}-${editMode}-${calendarView}-${roundingService}`}
            calendarView={calendarView}
            editing={editMode}
            state={state}
            token={token}
            selectedService={selectedService}
            visibleServices={visibleServices}
            visibleResidents={visibleResidents}
            coverageEntries={visibleCoverageEntries}
            callEntries={callEntries}
            currentResident={currentResident}
            isAdmin={isAdmin}
            servicePrivileges={servicePrivileges}
            month={month}
            date={date}
            onMutate={onMutate}
          />
        ))}
      </div>
    </section>
  );
}

function CoverageDay({
  calendarView,
  editing,
  state,
  token,
  selectedService,
  visibleServices,
  visibleResidents,
  coverageEntries,
  callEntries,
  currentResident,
  isAdmin,
  servicePrivileges,
  month,
  date,
  onMutate
}: CalendarAccessProps & {
  calendarView: "main" | "service";
  editing: boolean;
  visibleResidents: Resident[];
  coverageEntries: CoverageEntry[];
  callEntries: CoverageEntry[];
  currentResident?: Resident;
  month: string;
  date: string;
}) {
  const inMonth = getMonthFromDate(date) === month;
  const dayVisibleResidents = calendarView === "main" ? visibleResidents : visibleResidents.filter((resident) => residentMatchesServices(resident, visibleServices, date));
  const entries = coverageEntries.filter((entry) => entry.date === date);
  const dayCallEntries = getCoverageEntries(callEntries, date, "call");
  const roundingEntries = getCoverageEntries(coverageEntries, date, "rounding");
  const onServiceCallResidents = calendarView === "service" && isRoundingDate(date)
    ? dayVisibleResidents.filter((resident) => dayCallEntries.some((entry) => entry.residentId === resident.id)
      && !roundingEntries.some((entry) => entry.residentId === resident.id))
    : [];
  const required = calendarView === "service" && inMonth && isWeekendCoverageRequired(date);
  const uncoveredRoundingServices = required
    ? visibleServices.filter((serviceLine) => !hasServiceRoundingCoverage(state.coverageEntries, state.residents, date, serviceLine))
    : [];
  const unassigned = uncoveredRoundingServices.length > 0;
  const pendingRequests = state.coverageRequests.filter(
    (request) =>
      request.status === "pending" &&
      requestTouchesDate(state, request, date) &&
      coverageRequestMatchesServices(state, request, visibleServices)
  );
  const canEditVisibleServices = visibleServices.some((serviceLine) =>
    canEditService(isAdmin, servicePrivileges, serviceLine)
  );
  const canCreateForVisibleServices = visibleServices.some((serviceLine) =>
    canRequestService(isAdmin, servicePrivileges, serviceLine)
  );
  const dayNumber = parseLocalDate(date).getDate();
  const [noteDraft, setNoteDraft] = useState({
    residentId: calendarView === "main" ? "" : dayVisibleResidents[0]?.id ?? "",
    kind: (calendarView === "main" ? "note" : "off") as Extract<CoverageKind, "off" | "note">,
    note: ""
  });
  const [showNoteForm, setShowNoteForm] = useState(false);

  useEffect(() => {
    if (calendarView === "main") return;
    if (!noteDraft.residentId) {
      if (dayVisibleResidents[0]) {
        setNoteDraft((current) => ({ ...current, residentId: dayVisibleResidents[0]?.id ?? "" }));
      }
      return;
    }
    if (dayVisibleResidents.some((resident) => resident.id === noteDraft.residentId)) return;
    setNoteDraft((current) => ({ ...current, residentId: dayVisibleResidents[0]?.id ?? "" }));
  }, [dayVisibleResidents, noteDraft.residentId]);

  async function addNote(event: FormEvent) {
    event.preventDefault();
    const entry = {
      ...makeClientCoverageEntry(date, noteDraft.kind, noteDraft.residentId || undefined, noteDraft.note),
      ...(calendarView === "service" ? { serviceLine: visibleServices[0] } : {})
    };
    const serviceLine = resolveEntryMutationService(state, entry, visibleServices, selectedService);
    const canEdit = canEditService(isAdmin, servicePrivileges, serviceLine);
    const canRequest = canRequestService(isAdmin, servicePrivileges, serviceLine);
    if (!canRequest) return;
    const action = canEdit
      ? () => createCoverageEntry(token, entry, serviceLine)
      : () =>
          submitCoverageRequest(
            token,
            {
              action: "create",
              requestedEntry: entry,
              message: `Request ${entry.kind} entry`
            },
            serviceLine
          );
    await onMutate(action, canEdit ? "Calendar note saved" : "Request submitted");
    setNoteDraft((current) => ({ ...current, note: "" }));
    setShowNoteForm(false);
  }

  const otherEntries = entries.filter((entry) => entry.kind === "off" || entry.kind === "note");

  return (
    <article className={`coverage-day${inMonth ? "" : " outside-month"}${unassigned ? " unassigned" : ""}`} data-date={date}>
      <header className="coverage-day-header">
        <strong>{dayNumber}</strong>
        <span className="coverage-day-mobile-date">{formatMobileCoverageDate(date)}</span>
        <div className="coverage-day-flags">
          {pendingRequests.length > 0 && <span className="pending-flag">{pendingRequests.length} pending</span>}
          {unassigned && (
            <span className="unassigned-flag">
              <AlertTriangle size={13} />
              {formatUncoveredRounderLabel(uncoveredRoundingServices)}
            </span>
          )}
        </div>
      </header>

      {calendarView === "service" && <ServiceDay state={state} service={visibleServices[0]} date={date} />}
      {calendarView === "service" && (isRoundingDate(date) || roundingEntries.length > 0) && (
        <div className="coverage-rounding-list">
          {onServiceCallResidents.map((resident) => (
            <div key={resident.id} className="calendar-rounder-summary">
              <span>Round · on call</span><strong>{formatResidentName(resident)}</strong>
            </div>
          ))}
          {roundingEntries.length > 0 && (
            <div className="coverage-slots">
              {roundingEntries.map((entry) => (
                <CoverageSlotSelect
                  viewOnly={!editing}
                  key={entry.id}
                  label="Round"
                  kind="rounding"
                  date={date}
                  entry={entry}
                  state={state}
                  token={token}
                  selectedService={selectedService}
                  visibleServices={visibleServices}
                  visibleResidents={dayVisibleResidents}
                  currentResident={currentResident}
                  isAdmin={isAdmin}
                  servicePrivileges={servicePrivileges}
                  disabled={!inMonth || !canCreateForVisibleServices}
                  allowResidentTrade={inMonth}
                  onMutate={onMutate}
                />
              ))}
            </div>
          )}
          {editing && <AddRounderControl
            date={date}
            state={state}
            token={token}
            selectedService={selectedService}
            visibleServices={visibleServices}
            existingEntries={roundingEntries}
            isAdmin={isAdmin}
            servicePrivileges={servicePrivileges}
            disabled={!inMonth || !canCreateForVisibleServices}
            onMutate={onMutate}
          />}
        </div>
      )}

      {calendarView === "main" && (state.calendarEvents ?? []).filter((event) => calendarEventOccursOn(event, date))
        .sort((a, b) => (a.startTime ?? "").localeCompare(b.startTime ?? "") || a.title.localeCompare(b.title))
        .map((event) => (
          <div key={event.id} className="residency-calendar-event">
            <strong>{event.title}</strong>
            {event.startTime && <span>{event.startTime}{event.endTime ? `–${event.endTime}` : ""}</span>}
            {event.location && <span>{event.location}</span>}
            {event.description && <span>{event.description}</span>}
            {event.meetingUrl && <a href={event.meetingUrl} target="_blank" rel="noopener noreferrer">Join meeting</a>}
          </div>
        ))}
      <div className="coverage-chip-list">
        {otherEntries.map((entry) => (
          <CoverageChip
            key={entry.id}
            entry={entry}
            residents={state.residents}
            compactVacation={calendarView === "main"}
            canDelete={editing && inMonth && !isVacationCalendarEntry(entry) && !entry.id.startsWith("unavailable_calendar_")}
            isVacation={isVacationCalendarEntry(entry)}
            selectedService={selectedService}
            visibleServices={visibleServices}
            state={state}
            isAdmin={isAdmin}
            servicePrivileges={servicePrivileges}
            token={token}
            onMutate={onMutate}
          />
        ))}
      </div>

      {editing && inMonth && canCreateForVisibleServices && !showNoteForm && (
        <button type="button" className="secondary-button coverage-add-note-button" onClick={() => setShowNoteForm(true)}>
          add+
        </button>
      )}

      {editing && inMonth && showNoteForm && (
        <form className="coverage-note-form" onSubmit={addNote}>
          <select
            aria-label="Note resident"
            value={noteDraft.residentId}
            onChange={(event) => setNoteDraft({ ...noteDraft, residentId: event.target.value })}
          >
            <option value="">General</option>
            {dayVisibleResidents.map((resident) => (
              <option key={resident.id} value={resident.id}>
                {formatResidentCoverageOption(resident, date)}
              </option>
            ))}
          </select>
          <select
            aria-label="Note type"
            value={noteDraft.kind}
            onChange={(event) => setNoteDraft({ ...noteDraft, kind: event.target.value as "off" | "note" })}
          >
            {calendarView === "service" && <option value="off">Off</option>}
            {calendarView === "main" && <option value="note">Event / note</option>}
          </select>
          <input
            aria-label="Note"
            value={noteDraft.note}
            placeholder="Note"
            onChange={(event) => setNoteDraft({ ...noteDraft, note: event.target.value })}
          />
          <button title={canEditVisibleServices ? "Add note" : "Request note"} className="icon-button" type="submit">
            <Plus size={15} />
          </button>
        </form>
      )}

      {calendarView === "main" && isCallDate(date) && <CallTeamSummary state={state} entries={dayCallEntries} />}
      {calendarView === "main" && inMonth && <IndependentAttendingCallSummary state={state} date={date} />}
    </article>
  );
}

function AddRounderControl({
  date,
  state,
  token,
  selectedService,
  visibleServices,
  existingEntries,
  isAdmin,
  servicePrivileges,
  disabled,
  onMutate
}: {
  date: string;
  state: PlannerState;
  token: string;
  selectedService: string;
  visibleServices: string[];
  existingEntries: CoverageEntry[];
  isAdmin: boolean;
  servicePrivileges: ServicePrivileges;
  disabled: boolean;
  onMutate: MutationRunner;
}) {
  const rounderServiceLine = resolveRoundingMutationService(visibleServices, selectedService);
  const canCreateRounder = !disabled && canRequestService(isAdmin, servicePrivileges, rounderServiceLine);
  const assignedResidentIds = useMemo(
    () => new Set(existingEntries.map((entry) => entry.residentId).filter((residentId): residentId is string => Boolean(residentId))),
    [existingEntries]
  );
  const availableResidents = useMemo(
    () =>
      state.residents
        .filter((resident) => resident.trainingLevel !== "Student" && isResidentOnService(resident, rounderServiceLine, date)
          && !assignedResidentIds.has(resident.id) && isResidentAvailableForWork(state, resident, date))
        .sort((a, b) => comparePersonNames(a.name, b.name)),
    [assignedResidentIds, date, rounderServiceLine, state]
  );
  const [showPicker, setShowPicker] = useState(false);
  const [residentFilter, setResidentFilter] = useState("");
  const filteredResidents = useMemo(() => {
    const normalizedFilter = normalizeResidentSearch(residentFilter);
    if (!normalizedFilter) return availableResidents;
    return availableResidents.filter((resident) => residentMatchesSearch(resident, normalizedFilter));
  }, [availableResidents, residentFilter]);

  async function addRounder(residentId: string) {
    if (!canCreateRounder) return;
    const entry = {
      ...makeClientCoverageEntry(date, "rounding", residentId, ""),
      serviceLine: rounderServiceLine
    };
    const canEdit = canEditService(isAdmin, servicePrivileges, rounderServiceLine);
    const canRequest = canRequestService(isAdmin, servicePrivileges, rounderServiceLine);
    if (!canRequest) return;
    const action = canEdit
      ? () => createCoverageEntry(token, entry, rounderServiceLine)
      : () =>
          submitCoverageRequest(
            token,
            {
              action: "create",
              requestedEntry: entry,
              message: "Request rounding assignment"
            },
            rounderServiceLine
          );
    await onMutate(action, canEdit ? "Rounder added" : "Request submitted");
    setShowPicker(false);
    setResidentFilter("");
  }

  if (!canCreateRounder) return null;

  return (
    <div className={`coverage-add-rounder${showPicker ? " expanded" : ""}`}>
      <button className="secondary-button coverage-add-rounder-trigger" type="button" onClick={() => setShowPicker(true)}>
        +round
      </button>
      {showPicker && (
        <div className="coverage-rounder-picker">
          <div className="coverage-rounder-picker-header">
            <input
              aria-label="Filter round residents"
              value={residentFilter}
              placeholder="Find resident"
              autoFocus
              onChange={(event) => setResidentFilter(event.target.value)}
            />
            <button
              title="Close rounder picker"
              className="icon-button"
              type="button"
              onClick={() => {
                setShowPicker(false);
                setResidentFilter("");
              }}
            >
              <XCircle size={13} />
            </button>
          </div>
          <div className="coverage-rounder-options">
            {filteredResidents.map((resident) => (
              <button key={resident.id} className="coverage-rounder-option" type="button" onClick={() => addRounder(resident.id)}>
                <strong>{formatResidentName(resident)}</strong>
                <span>{formatResidentServiceHint(resident, date)}</span>
              </button>
            ))}
            {filteredResidents.length === 0 && <span className="coverage-rounder-empty">No matches</span>}
          </div>
        </div>
      )}
    </div>
  );
}

function CoverageSlotSelect({
  label,
  kind,
  date,
  entry,
  viewOnly = false,
  state,
  token,
  selectedService,
  visibleServices,
  visibleResidents,
  currentResident,
  isAdmin,
  servicePrivileges,
  disabled,
  allowResidentTrade,
  onMutate
}: {
  label: string;
  kind: "call" | "rounding";
  date: string;
  entry?: CoverageEntry;
  state: PlannerState;
  token: string;
  selectedService: string;
  visibleServices: string[];
  visibleResidents: Resident[];
  currentResident?: Resident;
  viewOnly?: boolean;
  isAdmin: boolean;
  servicePrivileges: ServicePrivileges;
  disabled: boolean;
  allowResidentTrade: boolean;
  onMutate: MutationRunner;
}) {
  const resident = state.residents.find((candidate) => candidate.id === entry?.residentId);
  const residentOptions =
    kind === "rounding"
      ? visibleResidents.filter(
          (residentOption) =>
            residentOption.id === entry?.residentId || isResidentAvailableForWork(state, residentOption, date)
        )
      : visibleResidents.filter(
          (residentOption) => residentOption.id === entry?.residentId || isResidentCallEligible(residentOption)
        );
  const style = resident
    ? ({
        "--resident-color": getResidentColor(resident)
      } as CSSProperties)
    : undefined;
  const [showTradeForm, setShowTradeForm] = useState(false);
  const [tradeDraft, setTradeDraft] = useState({
    targetResidentId: "",
    swapEntryId: "",
    message: ""
  });
  const canTradeOwnEntry = Boolean(
    allowResidentTrade &&
      entry &&
      currentResident &&
      entry.residentId === currentResident.id &&
      isTradeableCoverageKind(entry.kind)
  );
  const tradeResidentOptions = useMemo(
    () =>
      state.residents
        .filter(
          (residentOption) =>
            residentOption.id !== currentResident?.id &&
            (kind !== "call" || isResidentCallEligible(residentOption))
        )
        .sort((a, b) => {
          const serviceDelta =
            Number(isResidentOnService(b, selectedService, date)) -
            Number(isResidentOnService(a, selectedService, date));
          if (serviceDelta !== 0) return serviceDelta;
          return comparePersonNames(a.name, b.name);
        }),
    [currentResident?.id, date, kind, selectedService, state.residents]
  );
  const swapEntryOptions = useMemo(
    () =>
      tradeDraft.targetResidentId && entry
        ? state.coverageEntries
            .filter(
              (candidate) =>
                candidate.id !== entry.id &&
                candidate.kind === entry.kind &&
                candidate.residentId === tradeDraft.targetResidentId
            )
            .sort((a, b) => a.date.localeCompare(b.date))
        : [],
    [entry, state.coverageEntries, tradeDraft.targetResidentId]
  );

  useEffect(() => {
    if (!showTradeForm) return;
    if (tradeResidentOptions.some((residentOption) => residentOption.id === tradeDraft.targetResidentId)) return;
    setTradeDraft((current) => ({
      ...current,
      targetResidentId: tradeResidentOptions[0]?.id ?? "",
      swapEntryId: ""
    }));
  }, [showTradeForm, tradeDraft.targetResidentId, tradeResidentOptions]);

  useEffect(() => {
    if (!tradeDraft.swapEntryId) return;
    if (swapEntryOptions.some((swapEntry) => swapEntry.id === tradeDraft.swapEntryId)) return;
    setTradeDraft((current) => ({ ...current, swapEntryId: "" }));
  }, [swapEntryOptions, tradeDraft.swapEntryId]);

  async function changeResident(residentId: string) {
    if (disabled) return;
    if (!entry && !residentId) return;

    const serviceLine = entry
      ? resolveEntryMutationService(state, entry, visibleServices, selectedService)
      : resolveResidentMutationService(state, residentId, visibleServices, selectedService, date);
    const canEdit = canEditService(isAdmin, servicePrivileges, serviceLine);
    const canRequest = canRequestService(isAdmin, servicePrivileges, serviceLine);
    if (!canRequest) return;

    if (canEdit) {
      if (!residentId && entry) {
        await onMutate(() => deleteCoverageEntry(token, entry.id, serviceLine), "Calendar assignment cleared");
        return;
      }
      if (entry) {
        await onMutate(() => updateCoverageEntry(token, entry.id, { residentId }, serviceLine), "Calendar assignment saved");
        return;
      }
      await onMutate(() => createCoverageEntry(token, { date, kind, residentId, note: "" }, serviceLine), "Calendar assignment saved");
      return;
    }

    if (!residentId && entry) {
      await onMutate(
        () =>
          submitCoverageRequest(
            token,
            { action: "delete", entryId: entry.id, message: `Request clearing ${kind}` },
            serviceLine
          ),
        "Request submitted"
      );
      return;
    }

    if (residentId) {
      const requestedEntry = entry
        ? { ...entry, residentId }
        : makeClientCoverageEntry(date, kind, residentId, "");
      await onMutate(
        () =>
          submitCoverageRequest(
            token,
            {
              action: entry ? "update" : "create",
              entryId: entry?.id,
              requestedEntry,
              message: `Request ${kind} assignment`
            },
            serviceLine
          ),
        "Request submitted"
      );
    }
  }

  async function sendTradeRequest(event: FormEvent) {
    event.preventDefault();
    if (!entry || !currentResident || !tradeDraft.targetResidentId) return;
    const serviceLine = resolveEntryMutationService(state, entry, visibleServices, selectedService);
    await onMutate(
      () =>
        submitCoverageRequest(
          token,
          {
            requestType: "resident-trade",
            action: "update",
            entryId: entry.id,
            targetResidentId: tradeDraft.targetResidentId,
            swapEntryId: tradeDraft.swapEntryId || undefined,
            message: tradeDraft.message.trim()
          },
          serviceLine
        ),
      "Trade request sent"
    );
    setShowTradeForm(false);
    setTradeDraft((current) => ({ ...current, swapEntryId: "", message: "" }));
  }

  if (viewOnly) {
    const person = state.residents.find((candidate) => candidate.id === entry?.residentId);
    return <div className="calendar-rounder-summary" style={style}><span>{label}</span><strong>{person ? formatResidentName(person) : "Unassigned"}</strong>{entry?.note && <em>{entry.note}</em>}</div>;
  }

  return (
    <div className={`coverage-slot-wrapper${showTradeForm ? " expanded" : ""}`} style={style}>
      <div className="coverage-slot-row">
        <label className="coverage-slot-select">
          <span>{label}</span>
          <select
            data-coverage-kind={kind}
            value={entry?.residentId ?? ""}
            disabled={disabled}
            onChange={(event) => changeResident(event.target.value)}
          >
            <option value="">Unassigned</option>
            {residentOptions.map((residentOption) => (
              <option key={residentOption.id} value={residentOption.id}>
                {formatResidentCoverageOption(residentOption, date)}
              </option>
            ))}
          </select>
        </label>
        {canTradeOwnEntry && (
          <button
            type="button"
            title="Request trade"
            className="icon-button"
            onClick={() => setShowTradeForm((current) => !current)}
          >
            <ArrowRightLeft size={14} />
          </button>
        )}
      </div>
      {showTradeForm && canTradeOwnEntry && (
        <form className="coverage-trade-form" onSubmit={sendTradeRequest}>
          <select
            aria-label="Trade resident"
            value={tradeDraft.targetResidentId}
            onChange={(event) => setTradeDraft({ ...tradeDraft, targetResidentId: event.target.value, swapEntryId: "" })}
          >
            {tradeResidentOptions.map((residentOption) => (
              <option key={residentOption.id} value={residentOption.id}>
                {formatResidentCoverageOption(residentOption, date)}
              </option>
            ))}
          </select>
          <select
            aria-label="Swap entry"
            value={tradeDraft.swapEntryId}
            onChange={(event) => setTradeDraft({ ...tradeDraft, swapEntryId: event.target.value })}
          >
            <option value="">Cover my {kind}</option>
            {swapEntryOptions.map((swapEntry) => (
              <option key={swapEntry.id} value={swapEntry.id}>
                Swap for {formatMobileCoverageDate(swapEntry.date)}
              </option>
            ))}
          </select>
          <input
            aria-label="Trade note"
            value={tradeDraft.message}
            placeholder="Note"
            onChange={(event) => setTradeDraft({ ...tradeDraft, message: event.target.value })}
          />
          <button title="Send trade request" className="icon-button" type="submit" disabled={!tradeDraft.targetResidentId}>
            <Send size={14} />
          </button>
        </form>
      )}
    </div>
  );
}

function CallTeamSummary({ state, entries }: { state: PlannerState; entries: CoverageEntry[] }) {
  const surgeryEntries = entries.filter((entry) => !isIcuCallEntry(state, entry));
  const icuEntries = entries.filter((entry) => isIcuCallEntry(state, entry));
  const surgeryNames = formatCallEntryNames(state, getOrderedSurgeryCallEntries(surgeryEntries));

  return (
    <div className="coverage-call-team">
      <span>Call: {surgeryNames}</span>
      {icuEntries.length > 0 && <span>SCC: {formatCallEntryNames(state, icuEntries)}</span>}
    </div>
  );
}

function IndependentAttendingCallSummary({ state, date }: { state: PlannerState; date: string }) {
  const summary = getCalendarAttendingCallSummary(state, date);
  if (!summary) return null;

  return (
    <div className="coverage-independent-call" aria-label="ACS, practice, pediatric, vascular, and NRV surgeons on call">
      <span>{summary}</span>
    </div>
  );
}

const CALENDAR_INDEPENDENT_CALL_LINES = ["Practice", "Pediatrics", "Vascular", "NRV"] as const;

export function getCalendarAttendingCallSummary(state: PlannerState, date: string): string | undefined {
  const acsName = getCoverageClinicianInitialAndLastName(state, getAcsCallAssignment(state, date));
  const independentNames = CALENDAR_INDEPENDENT_CALL_LINES.map((line) => {
    const day = resolveIndependentCallCoverage(state.attendingCoverageAssignments, line, date, "day");
    const night = resolveIndependentCallCoverage(state.attendingCoverageAssignments, line, date, "night");
    const dayName = getCoverageClinicianInitialAndLastName(state, day?.assignment);
    const nightName = getCoverageClinicianInitialAndLastName(state, night?.assignment);
    return dayName && nightName && dayName !== nightName
      ? `${dayName}/${nightName}`
      : nightName ?? dayName;
  });

  if (!acsName && independentNames.every((name) => !name)) return undefined;
  return [acsName, ...independentNames].map((name) => name ?? "—").join(", ");
}

function getAcsCallAssignment(
  state: PlannerState,
  date: string
): PlannerState["attendingCoverageAssignments"][number] | undefined {
  const assignment = state.attendingCoverageAssignments.find(
    (candidate) =>
      candidate.date === date &&
      candidate.line === "ACS" &&
      candidate.shift === "night" &&
      candidate.role === "primary"
  );
  if (assignment) return assignment;

  const legacyEntry = state.coverageEntries.find((entry) => entry.date === date && entry.kind === "attending-call");
  if (!legacyEntry) return undefined;
  return {
    id: legacyEntry.id,
    date,
    line: "ACS",
    shift: "night",
    role: "primary",
    attendingId: legacyEntry.nightAttendingId ?? legacyEntry.dayAttendingId,
    source: "manual",
    note: "",
    createdAt: "",
    updatedAt: ""
  };
}

function getCoverageClinicianInitialAndLastName(
  state: PlannerState,
  assignment: PlannerState["attendingCoverageAssignments"][number] | undefined
): string | undefined {
  if (!assignment) return undefined;
  const clinician = assignment.attendingId
    ? state.attendings.find((candidate) => candidate.id === assignment.attendingId)
    : state.residents.find((candidate) => candidate.id === assignment.fellowResidentId);
  return clinician ? formatClinicianInitialAndLastName(clinician.name) : undefined;
}

function formatClinicianInitialAndLastName(name: string): string {
  const nameParts = name.trim().split(/\s+/).filter(
    (part) => !/^(dr\.?|md|do|mbbs|mph|facs)$/i.test(part.replace(/[,.]/g, ""))
  );
  if (nameParts.length <= 1) return nameParts[0] ?? name.trim();
  return `${nameParts[0][0].toUpperCase()}. ${nameParts.at(-1)}`;
}

function getOrderedSurgeryCallEntries(entries: CoverageEntry[]): CoverageEntry[] {
  const entriesByPosition = new Map<CallPosition, CoverageEntry[]>();
  const unpositionedEntries: CoverageEntry[] = [];
  for (const entry of entries) {
    if (entry.callPosition) {
      entriesByPosition.set(entry.callPosition, [...(entriesByPosition.get(entry.callPosition) ?? []), entry]);
    } else {
      unpositionedEntries.push(entry);
    }
  }

  return [...CALL_POSITIONS.flatMap((position) => entriesByPosition.get(position) ?? []), ...unpositionedEntries];
}

function formatCallEntryNames(state: PlannerState, entries: CoverageEntry[]): string {
  if (entries.length === 0) return "None listed";
  const residents = entries
    .map((entry) => state.residents.find((candidate) => candidate.id === entry.residentId))
    .filter((resident): resident is Resident => Boolean(resident));
  if (residents.length === 0) return "None listed";
  return residents.map((resident) => getResidentLastName(resident.name)).join(", ");
}

function isIcuCallEntry(state: PlannerState, entry: CoverageEntry): boolean {
  if (isIcuNote(entry.note)) return true;
  const resident = state.residents.find((candidate) => candidate.id === entry.residentId);
  return resident ? isResidentOnService(resident, "ICU", entry.date) : false;
}

function isIcuNote(note: string): boolean {
  return /\b(icu|scc)\b/i.test(note);
}

function CoverageChip({
  entry,
  residents,
  canDelete,
  isVacation,
  compactVacation = false,
  selectedService,
  visibleServices,
  state,
  isAdmin,
  servicePrivileges,
  token,
  onMutate
}: {
  entry: CoverageEntry;
  residents: Resident[];
  canDelete: boolean;
  isVacation: boolean;
  compactVacation?: boolean;
  selectedService: string;
  visibleServices: string[];
  state: PlannerState;
  isAdmin: boolean;
  servicePrivileges: ServicePrivileges;
  token: string;
  onMutate: MutationRunner;
}) {
  const resident = residents.find((candidate) => candidate.id === entry.residentId);
  const style = {
    "--resident-color": getResidentColor(resident)
  } as CSSProperties;
  const residentName = resident ? formatResidentName(resident) : "General";
  const [showActions, setShowActions] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState({
    residentId: entry.residentId ?? "",
    kind: entry.kind as Extract<CoverageKind, "off" | "note">,
    note: entry.note
  });
  const entryServiceLine = resolveEntryMutationService(state, entry, visibleServices, selectedService);
  const canEdit = canEditService(isAdmin, servicePrivileges, entryServiceLine);
  const canRequest = canRequestService(isAdmin, servicePrivileges, entryServiceLine);

  useEffect(() => {
    setEditDraft({
      residentId: entry.residentId ?? "",
      kind: entry.kind as Extract<CoverageKind, "off" | "note">,
      note: entry.note
    });
  }, [entry.id, entry.kind, entry.note, entry.residentId]);

  async function deleteEntry() {
    if (!canDelete) return;
    const action = canEdit
      ? () => deleteCoverageEntry(token, entry.id, entryServiceLine)
      : () =>
          submitCoverageRequest(
            token,
            {
              action: "delete",
              entryId: entry.id,
              message: `Request removing ${entry.kind}`
            },
            entryServiceLine
          );
    await onMutate(action, canEdit ? "Calendar entry removed" : "Request submitted");
    setShowActions(false);
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault();
    const nextEntry = {
      ...entry,
      kind: editDraft.kind,
      residentId: editDraft.residentId || undefined,
      note: editDraft.note.trim()
    };
    const serviceLine = editDraft.residentId
      ? resolveResidentMutationService(state, editDraft.residentId, visibleServices, selectedService, entry.date)
      : entryServiceLine;
    const canEditTarget = canEditService(isAdmin, servicePrivileges, serviceLine);
    const canRequestTarget = canRequestService(isAdmin, servicePrivileges, serviceLine);
    if (!canRequestTarget) return;
    const action = canEditTarget
      ? () => updateCoverageEntry(token, entry.id, nextEntry, serviceLine)
      : () =>
          submitCoverageRequest(
            token,
            {
              action: "update",
              entryId: entry.id,
              requestedEntry: nextEntry,
              message: `Request editing ${entry.kind}`
            },
            serviceLine
          );
    await onMutate(action, canEditTarget ? "Calendar entry updated" : "Request submitted");
    setIsEditing(false);
    setShowActions(false);
  }

  return (
    <div className={`coverage-chip ${entry.kind}${isVacation && compactVacation ? " compact-vacation" : ""}${showActions || isEditing ? " expanded" : ""}`} style={style}>
      <div className="coverage-chip-main">
        <span>{isVacation ? "VAC" : entry.kind}</span>
        <strong>{residentName}</strong>
        {!(isVacation && compactVacation) && (entry.note || isVacation) && <em>{isVacation ? "Vacation" : entry.note}</em>}
      </div>
      {canDelete && (canEdit || canRequest) && (
        <button
          title={canEdit ? "Edit entry" : "Request edit"}
          className="icon-button"
          onClick={() => {
            setShowActions((current) => !current);
            setIsEditing(false);
          }}
        >
          <PencilLine size={13} />
        </button>
      )}
      {showActions && !isEditing && (
        <div className="coverage-chip-actions">
          <button type="button" className="secondary-button" onClick={() => setIsEditing(true)}>
            <PencilLine size={14} />
            Edit
          </button>
          <button type="button" className="secondary-button" onClick={deleteEntry}>
            <Trash2 size={14} />
            Delete
          </button>
        </div>
      )}
      {isEditing && (
        <form className="coverage-chip-edit-form" onSubmit={saveEdit}>
          <select
            aria-label="Edit entry resident"
            value={editDraft.residentId}
            onChange={(event) => setEditDraft({ ...editDraft, residentId: event.target.value })}
          >
            <option value="">General</option>
            {residents.map((residentOption) => (
              <option key={residentOption.id} value={residentOption.id}>
                {formatResidentCoverageOption(residentOption, entry.date)}
              </option>
            ))}
          </select>
          <select
            aria-label="Edit entry type"
            value={editDraft.kind}
            onChange={(event) => setEditDraft({ ...editDraft, kind: event.target.value as "off" | "note" })}
          >
            <option value="off">Off</option>
            <option value="note">Note</option>
          </select>
          <input
            aria-label="Edit entry note"
            value={editDraft.note}
            placeholder="Note"
            onChange={(event) => setEditDraft({ ...editDraft, note: event.target.value })}
          />
          <div className="coverage-chip-edit-actions">
            <button type="button" className="secondary-button" onClick={() => setIsEditing(false)}>
              Cancel
            </button>
            <button type="submit" className="primary-button">
              Save
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export function RequestsTab({
  state,
  token,
  username,
  isAdmin,
  servicePrivileges,
  onMutate
}: {
  state: PlannerState;
  token: string;
  username: string;
  isAdmin: boolean;
  servicePrivileges: ServicePrivileges;
  onMutate: MutationRunner;
}) {
  const sortedRequests = [...state.coverageRequests].sort((a, b) => {
    if (a.status !== b.status) return a.status === "pending" ? -1 : b.status === "pending" ? 1 : 0;
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  if (sortedRequests.length === 0) {
    return (
      <section className="requests-empty">
        <Clock3 size={20} />
        <strong>No requests</strong>
      </section>
    );
  }

  return (
    <section className="requests-list">
      {sortedRequests.map((coverageRequest) => {
        const canResolve = canResolveRequest(state, coverageRequest, username, isAdmin, servicePrivileges);
        const canShowActions = (canResolve && coverageRequest.status === "pending") || isAdmin;

        return (
          <article key={coverageRequest.id} className={`request-item ${coverageRequest.status}`}>
            <div className="request-main">
              <span className={`request-status ${coverageRequest.status}`}>{formatRequestStatus(coverageRequest)}</span>
              <strong>{describeRequest(state, coverageRequest)}</strong>
              <p>{coverageRequest.message || "No extra note"}</p>
              {coverageRequest.requesterName && <span>From {coverageRequest.requesterName}</span>}
              <span>{new Date(coverageRequest.createdAt).toLocaleString()}</span>
            </div>
            {canShowActions && (
              <div className="request-actions">
                {canResolve && coverageRequest.status === "pending" && (
                  <>
                    <button
                      className="secondary-button"
                      onClick={() => onMutate(() => denyCoverageRequest(token, coverageRequest.id), "Request denied")}
                    >
                      <XCircle size={16} />
                      Deny
                    </button>
                    <button
                      className="primary-button"
                      onClick={() => onMutate(() => approveCoverageRequest(token, coverageRequest.id), "Request approved")}
                    >
                      <CheckCircle2 size={16} />
                      {isResidentTradeRequest(coverageRequest) ? "Accept" : "Approve"}
                    </button>
                  </>
                )}
                {isAdmin && (
                  <button
                    className="secondary-button"
                    onClick={() => onMutate(() => deleteCoverageRequest(token, coverageRequest.id), "Request removed")}
                  >
                    <Trash2 size={16} />
                    Delete
                  </button>
                )}
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}

function makeClientCoverageEntry(
  date: string,
  kind: CoverageKind,
  residentId: string | undefined,
  note: string
): CoverageEntry {
  const now = new Date().toISOString();
  return {
    id: createId("cover"),
    date,
    kind,
    residentId,
    note: note.trim(),
    createdAt: now,
    updatedAt: now
  };
}

function isGeneralSurgeryResident(resident: Resident): boolean {
  const program = `${resident.sourceProgram ?? ""} ${resident.sourceProgramAbbreviation ?? ""}`.toLowerCase();
  if (program.includes("plastic") || /\bplsx\b/.test(program)) return false;
  return resident.rosterKind === "primary" || (!resident.rosterKind && !program.trim());
}

function getUnavailableCalendarEntries(state: PlannerState, dates: string[]): CoverageEntry[] {
  return state.residents.filter(resident => resident.trainingLevel !== "Student").flatMap((resident) => (resident.unavailable ?? []).flatMap((block) => dates
    .filter((date) => block.date <= date && date <= (block.endDate ?? block.date)
      && !state.coverageEntries.some((entry) => entry.kind === "off" && entry.residentId === resident.id && entry.date === date))
    .map((date) => ({
      id: `unavailable_calendar_${resident.id}_${block.id}_${date}`,
      date,
      kind: "off" as const,
      residentId: resident.id,
      note: `${block.label}${block.startTime || block.endTime ? ` (${block.startTime ?? ""}–${block.endTime ?? ""})` : ""}`,
      createdAt: "",
      updatedAt: ""
    }))));
}

function getVacationCalendarEntries(residents: Resident[], dates: string[]): CoverageEntry[] {
  const visibleDates = new Set(dates);
  return residents.filter(resident => resident.trainingLevel !== "Student").flatMap((resident) =>
    (resident.vacation ?? []).flatMap((vacation) => {
      const entries: CoverageEntry[] = [];
      for (const date of dates) {
        if (!visibleDates.has(date) || date < vacation.startDate || date > vacation.endDate) continue;
        entries.push({
          id: `vacation_calendar_${resident.id}_${vacation.id}_${date}`,
          date,
          kind: "off",
          residentId: resident.id,
          note: "Vacation",
          createdAt: "",
          updatedAt: ""
        });
      }
      return entries;
    })
  );
}

function isVacationCalendarEntry(entry: CoverageEntry): boolean {
  return entry.id.startsWith("vacation_calendar_");
}

function requestTouchesDate(state: PlannerState, coverageRequest: CoverageChangeRequest, date: string): boolean {
  if (coverageRequest.requestedEntry?.date === date) return true;
  if (!coverageRequest.entryId) return false;
  return state.coverageEntries.some((entry) => entry.id === coverageRequest.entryId && entry.date === date);
}

function coverageRequestMatchesServices(
  state: PlannerState,
  coverageRequest: CoverageChangeRequest,
  visibleServices: string[]
): boolean {
  const entry = state.coverageEntries.find((candidate) => candidate.id === coverageRequest.entryId);
  if (
    coverageRequest.requestedEntry?.kind === "call" ||
    coverageRequest.requestedEntry?.kind === "attending-call" ||
    entry?.kind === "call" ||
    entry?.kind === "attending-call"
  ) return true;
  if (coverageRequest.serviceLine) return serviceIsVisible(visibleServices, coverageRequest.serviceLine);
  if (coverageRequest.requestedEntry) return coverageEntryMatchesServices(state, coverageRequest.requestedEntry, visibleServices);
  return entry ? coverageEntryMatchesServices(state, entry, visibleServices) : true;
}

function coverageEntryMatchesServices(state: PlannerState, entry: CoverageEntry, visibleServices: string[]): boolean {
  if (entry.kind === "call" || entry.kind === "attending-call") return true;
  if (entry.kind === "rounding" && entry.serviceLine) return serviceIsVisible(visibleServices, entry.serviceLine);
  if (!entry.residentId) return true;
  const resident = state.residents.find((candidate) => candidate.id === entry.residentId);
  return resident ? residentMatchesServices(resident, visibleServices, entry.date) : true;
}

function residentMatchesServices(resident: Resident, visibleServices: string[], date?: string): boolean {
  return visibleServices.some((serviceLine) => isResidentOnService(resident, serviceLine, date));
}

function serviceIsVisible(visibleServices: string[], serviceLine: string): boolean {
  return visibleServices.some((candidate) => servicesMatch(candidate, serviceLine));
}

function getDefaultCalendarServices(serviceLines: string[], selectedService: string): string[] {
  const defaultService =
    serviceLines.find((serviceLine) => servicesMatch(serviceLine, selectedService)) ??
    serviceLines.find((serviceLine) => servicesMatch(serviceLine, DEFAULT_SERVICE_LINE));
  return defaultService ? [defaultService] : serviceLines.slice(0, 1);
}

function formatUncoveredRounderLabel(uncoveredServices: string[]): string {
  if (uncoveredServices.length === 1) return `No ${uncoveredServices[0]} rounder`;
  return `${uncoveredServices.length} services need rounders`;
}

function resolveRoundingMutationService(visibleServices: string[], selectedService: string): string {
  return visibleServices.find((serviceLine) => servicesMatch(serviceLine, selectedService)) ?? visibleServices[0] ?? selectedService;
}

function resolveEntryMutationService(
  state: PlannerState,
  entry: CoverageEntry,
  visibleServices: string[],
  selectedService: string
): string {
  if (entry.kind === "rounding" && entry.serviceLine) return entry.serviceLine;
  return resolveResidentMutationService(state, entry.residentId, visibleServices, selectedService, entry.date);
}

function resolveResidentMutationService(
  state: PlannerState,
  residentId: string | undefined,
  visibleServices: string[],
  selectedService: string,
  date?: string
): string {
  const resident = residentId ? state.residents.find((candidate) => candidate.id === residentId) : undefined;
  if (resident) {
    const visibleMatch = visibleServices.find((serviceLine) => isResidentOnService(resident, serviceLine, date));
    if (visibleMatch) return visibleMatch;
    if (isResidentOnService(resident, selectedService, date)) return selectedService;
    const residentServiceTag = getResidentServiceTagsForDate(resident, date)[0];
    if (residentServiceTag) return residentServiceTag;
  }
  return visibleServices.find((serviceLine) => servicesMatch(serviceLine, selectedService)) ?? visibleServices[0] ?? selectedService;
}

function canEditService(isAdmin: boolean, servicePrivileges: ServicePrivileges, serviceLine: string): boolean {
  return isAdmin || servicePrivileges[serviceLine] === "edit";
}

function canRequestService(isAdmin: boolean, servicePrivileges: ServicePrivileges, serviceLine: string): boolean {
  const privilege = servicePrivileges[serviceLine];
  return canEditService(isAdmin, servicePrivileges, serviceLine) || privilege === "request";
}

function describeRequest(state: PlannerState, coverageRequest: CoverageChangeRequest): string {
  if (coverageRequest.requestType === "assignment-change") {
    const change = coverageRequest.requestedAssignmentChange;
    const surgeryCase = change ? state.cases.find((candidate) => candidate.id === change.targetId) : undefined;
    const resident = change?.residentId ? state.residents.find((candidate) => candidate.id === change.residentId) : undefined;
    return `${capitalize(coverageRequest.action)} case coverage${resident ? ` for ${formatResidentName(resident)}` : ""}${surgeryCase ? ` on ${surgeryCase.procedureLabel}` : ""}`;
  }
  if (coverageRequest.requestType === "case-order-change") {
    const change = coverageRequest.requestedCaseOrderChange;
    const surgeryCase = change ? state.cases.find((candidate) => candidate.id === change.caseId) : undefined;
    return `Move ${surgeryCase?.procedureLabel ?? "OR case"} to case #${change?.order ?? "?"}`;
  }
  if (coverageRequest.requestType === "clinic-session-change") {
    const change = coverageRequest.requestedClinicSessionChange;
    const clinic = change ? state.clinicSessions.find((candidate) => candidate.id === change.clinicId) : undefined;
    const attending = clinic?.attendingId
      ? state.attendings.find((candidate) => candidate.id === clinic.attendingId)
      : undefined;
    const time = clinic && change
      ? `${clinic.startTime}-${clinic.endTime} to ${change.startTime ?? clinic.startTime}-${change.endTime ?? clinic.endTime}`
      : "requested times";
    const type = change?.isProcedure === undefined
      ? ""
      : ` and make it a ${change.isProcedure ? "procedure clinic" : "clinic"}`;
    return `Update ${attending?.name ?? clinic?.service ?? "clinic session"} on ${clinic?.date ?? "the scheduled date"} from ${time}${type}`;
  }
  if (isResidentProfileRequest(coverageRequest)) {
    return describeResidentProfileRequest(state, coverageRequest);
  }
  if (isResidentVacationRequest(coverageRequest)) {
    return describeResidentVacationRequest(state, coverageRequest);
  }
  if (isResidentTradeRequest(coverageRequest)) {
    return describeResidentTradeRequest(state, coverageRequest);
  }
  if (coverageRequest.action === "delete") {
    const entry = state.coverageEntries.find((candidate) => candidate.id === coverageRequest.entryId);
    return entry ? `Delete ${describeEntry(state, entry)}` : "Delete calendar entry";
  }
  if (coverageRequest.requestedEntry) {
    return `${capitalize(coverageRequest.action)} ${describeEntry(state, coverageRequest.requestedEntry)}`;
  }
  return "Calendar request";
}

function describeResidentProfileRequest(state: PlannerState, coverageRequest: CoverageChangeRequest): string {
  const resident = coverageRequest.targetResidentId
    ? state.residents.find((candidate) => candidate.id === coverageRequest.targetResidentId)
    : undefined;
  const requestedName = coverageRequest.requestedResidentProfile?.name;
  const requestedAliases = coverageRequest.requestedResidentProfile?.aliases ?? [];
  const aliasText = requestedAliases.length ? ` · aliases: ${requestedAliases.join(", ")}` : "";
  return `Update ${resident ? formatResidentName(resident) : "resident"}${requestedName ? ` to ${requestedName}` : ""}${aliasText}`;
}

function describeResidentVacationRequest(state: PlannerState, coverageRequest: CoverageChangeRequest): string {
  const resident = coverageRequest.targetResidentId
    ? state.residents.find((candidate) => candidate.id === coverageRequest.targetResidentId)
    : undefined;
  const vacation = coverageRequest.requestedResidentVacation?.vacation ?? [];
  const dates = vacation.map((block) => `${block.startDate} to ${block.endDate}`).join(", ");
  return `Update vacation for ${resident ? formatResidentName(resident) : "resident"}${dates ? ` · ${dates}` : ""}`;
}

function describeResidentTradeRequest(state: PlannerState, coverageRequest: CoverageChangeRequest): string {
  const requester = coverageRequest.requesterResidentId
    ? state.residents.find((resident) => resident.id === coverageRequest.requesterResidentId)
    : undefined;
  const target = coverageRequest.targetResidentId
    ? state.residents.find((resident) => resident.id === coverageRequest.targetResidentId)
    : undefined;
  const requesterName = requester ? formatResidentName(requester) : coverageRequest.requesterName ?? "Requester";
  const targetName = target ? formatResidentName(target) : "requested resident";
  const source = coverageRequest.requestedEntry;
  const swap = coverageRequest.swapRequestedEntry;
  if (!source) return "Resident trade request";
  if (!swap) return `${requesterName} asks ${targetName} to cover ${source.kind} on ${source.date}`;
  return `${requesterName} ${source.kind} on ${source.date} for ${targetName} ${swap.kind} on ${swap.date}`;
}

function describeEntry(state: PlannerState, entry: CoverageEntry): string {
  if (entry.kind === "attending-call") {
    const dayName = state.attendings.find((attending) => attending.id === entry.dayAttendingId)?.name ?? "Unknown attending";
    const nightName = state.attendings.find((attending) => attending.id === entry.nightAttendingId)?.name ?? "Unknown attending";
    return dayName === nightName
      ? `attending call for ${dayName} on ${entry.date}`
      : `attending call for ${dayName} (day) / ${nightName} (night) on ${entry.date}`;
  }
  const resident = state.residents.find((candidate) => candidate.id === entry.residentId);
  const residentName = resident ? formatResidentName(resident) : "General";
  const note = entry.note ? ` (${entry.note})` : "";
  return `${residentName} ${formatCoverageKindLabel(entry).toLowerCase()} on ${entry.date}${note}`;
}

function formatCoverageKindLabel(entry: CoverageEntry): string {
  return entry.kind === "attending-call" ? "Attending call" : entry.kind;
}

function formatRequestStatus(coverageRequest: CoverageChangeRequest): string {
  if (isResidentTradeRequest(coverageRequest) && coverageRequest.status === "approved") return "accepted";
  return coverageRequest.status;
}

function canResolveRequest(
  state: PlannerState,
  coverageRequest: CoverageChangeRequest,
  username: string,
  isAdmin: boolean,
  servicePrivileges: ServicePrivileges
): boolean {
  if (isResidentProfileRequest(coverageRequest) || isResidentVacationRequest(coverageRequest)) return isAdmin;
  if (isResidentTradeRequest(coverageRequest) && coverageRequestTargetsUsername(state, coverageRequest, username)) {
    return true;
  }
  if (isAdmin) return true;
  if (coverageRequest.serviceLine) return servicePrivileges[coverageRequest.serviceLine] === "edit";
  return Object.values(servicePrivileges).some((privilege) => privilege === "edit");
}

function coverageRequestTargetsUsername(
  state: PlannerState,
  coverageRequest: CoverageChangeRequest,
  username: string
): boolean {
  const resident = findResidentForUsername(state, username);
  return Boolean(resident && coverageRequest.targetResidentId === resident.id);
}

function isResidentTradeRequest(coverageRequest: CoverageChangeRequest): boolean {
  return coverageRequest.requestType === "resident-trade";
}

function isResidentProfileRequest(coverageRequest: CoverageChangeRequest): boolean {
  return coverageRequest.requestType === "resident-profile";
}

function isResidentVacationRequest(coverageRequest: CoverageChangeRequest): boolean {
  return coverageRequest.requestType === "resident-vacation";
}

function isTradeableCoverageKind(kind: CoverageKind): boolean {
  return kind === "call" || kind === "rounding";
}

function findResidentForUsername(state: PlannerState, username: string): Resident | undefined {
  const normalized = normalizeUsername(username);
  return state.residents.find((resident) => normalizeUsername(resident.username ?? "") === normalized);
}

function normalizeUsername(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function formatResidentName(resident: Pick<Resident, "name" | "emoji">): string {
  return resident.emoji ? `${resident.emoji} ${resident.name}` : resident.name;
}

function formatResidentServiceHint(resident: Resident, date: string): string {
  const serviceTags = getResidentServiceTagsForDate(resident, date);
  return [serviceTags[0] ?? "no service", formatResidentSourceTag(resident)].filter(Boolean).join(" · ");
}

function residentMatchesSearch(resident: Resident, normalizedFilter: string): boolean {
  return normalizeResidentSearch(
    [
      resident.name,
      resident.username,
      resident.sourceProgram,
      resident.sourceProgramAbbreviation,
      ...(resident.aliases ?? [])
    ].filter(Boolean).join(" ")
  ).includes(normalizedFilter);
}

function formatResidentCoverageOption(resident: Resident, date: string): string {
  return `${formatResidentName(resident)} (${formatResidentServiceHint(resident, date)})`;
}

function formatResidentSourceTag(resident: Pick<Resident, "rosterKind" | "sourceProgramAbbreviation">): string {
  if (resident.rosterKind !== "off-service") return "";
  return resident.sourceProgramAbbreviation || "off-service";
}

function normalizeResidentSearch(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function getDefaultCoverageMonth(state: PlannerState): string {
  if (state.coverageEntries.some((entry) => entry.date.startsWith("2026-07"))) return "2026-07";
  const firstEntry = [...state.coverageEntries].sort((a, b) => a.date.localeCompare(b.date))[0];
  if (firstEntry) return getMonthFromDate(firstEntry.date);
  return new Date().toISOString().slice(0, 7);
}

function shiftMonth(month: string, delta: number): string {
  const [year, monthNumber] = month.split("-").map(Number);
  const shifted = new Date(year, monthNumber - 1 + delta, 1);
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, "0")}`;
}

function formatMobileCoverageDate(date: string): string {
  return parseLocalDate(date).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric"
  });
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
