// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { CaseCardView, CasePreferencesTab } from "./CasePreferencesTab";
import { rudderowExample } from "../shared/casePreferences";
import { tershakLeftAdrenalectomy } from "../shared/caseCards/tershakLeftAdrenalectomy";
import { fetchCasePreferenceCards, saveCasePreferenceCard } from "./casePreferencesApi";
vi.mock("./casePreferencesApi", () => ({ fetchCasePreferenceCards: vi.fn(), saveCasePreferenceCard: vi.fn(), deleteCasePreferenceCard: vi.fn() }));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let root: Root, container: HTMLDivElement;
beforeEach(() => { container = document.createElement("div"); document.body.append(container); root = createRoot(container); vi.clearAllMocks(); });
afterEach(() => { act(() => root.unmount()); container.remove(); });
it("shows ordered alternatives and removes closure alternatives under the bypass contingency", () => {
  act(() => root.render(<CaseCardView card={rudderowExample()} />));
  const details = container.querySelector<HTMLDetailsElement>("details")!;
  expect(details.open).toBe(false);
  expect(details.querySelector("ol")?.textContent).toContain("Choice 2M-CLOSE with 0 Vicryl");
  act(() => container.querySelector<HTMLButtonElement>(".cp-contingency-toggle")!.click());
  act(() => container.querySelector<HTMLInputElement>('.cp-scenario input')!.click());
  expect(container.querySelector(".cp-replaced")?.textContent).toContain("12 mm Hasson port");
  expect(container.querySelector(".cp-removed")?.textContent).toContain("Carter Thompson");
  expect(container.querySelector("details")).toBeNull();
  act(() => container.querySelector<HTMLInputElement>(".cp-scenario input")!.click());
  expect(container.querySelector("details")).not.toBeNull();
});
it("blocks pull checks for conflicting contingencies and resets checks when a scenario changes", () => {
  const card = rudderowExample();
  card.contingencies.push({ id: "overlap", name: "Other entry", conditions: [], changes: [{ id: "change", action: "remove", itemId: "entry" }] });
  act(() => root.render(<CaseCardView card={card} />));
  act(() => container.querySelector<HTMLInputElement>(".cp-pull-check input")!.click());
  expect(container.querySelector(".cp-setup-summary")?.textContent).toContain("1 / 10 ready");
  act(() => container.querySelector<HTMLButtonElement>(".cp-contingency-toggle")!.click());
  act(() => container.querySelector<HTMLInputElement>(".cp-scenario input")!.click());
  expect(container.querySelector(".cp-setup-summary")?.textContent).toContain("0 / 9 ready");
  act(() => container.querySelectorAll<HTMLInputElement>(".cp-scenario input")[1].click());
  expect(container.querySelector('[role="alert"]')?.textContent).toContain("Resolve overlapping");
  expect(Array.from(container.querySelectorAll<HTMLInputElement>(".cp-pull-check input")).every((input) => input.disabled)).toBe(true);
});
it("keeps viewing access free of editing actions", async () => {
  vi.mocked(fetchCasePreferenceCards).mockResolvedValue([{ ...rudderowExample(), id: "card", revision: 1, updatedAt: "2026-10-13T12:00:00Z", updatedBy: "admin" }]);
  await act(async () => root.render(<CasePreferencesTab token="test" canEdit={false} attendings={[]} onToast={() => {}} />));
  act(() => container.querySelector<HTMLButtonElement>(".cp-card-result")!.click());
  expect(container.textContent).toContain("Laparoscopic appendectomy");
  const print = vi.spyOn(window, "print").mockImplementation(() => {});
  const printButton = Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.trim() === "Print card");
  act(() => printButton!.click());
  expect(print).toHaveBeenCalledOnce();
  print.mockRestore();
  expect(container.querySelector(".cp-item-content .cp-print-only")?.textContent).toContain("M-CLOSE");
  expect(container.textContent).not.toContain("Edit card");
  expect(container.textContent).not.toContain("New case card");
});
it("preserves the editor draft after a failed save", async () => {
  vi.mocked(fetchCasePreferenceCards).mockResolvedValue([{ ...rudderowExample(), id: "card", revision: 1, updatedAt: "2026-10-13T12:00:00Z", updatedBy: "admin" }]);
  vi.mocked(saveCasePreferenceCard).mockRejectedValue(new Error("Another editor changed this card"));
  await act(async () => root.render(<CasePreferencesTab token="test" canEdit attendings={[]} onToast={() => {}} />));
  act(() => container.querySelector<HTMLButtonElement>(".cp-card-result")!.click());
  act(() => Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find((button) => button.textContent?.includes("Edit card"))!.click());
  await act(async () => container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  expect(container.querySelector('[role="alert"]')?.textContent).toContain("Another editor");
  expect(container.querySelector<HTMLInputElement>('input[list="cp-surgeons"]')?.value).toContain("Rudderow");
});
it("opens only the instrument selected for editing and keeps alternatives ordered", async () => {
  vi.mocked(fetchCasePreferenceCards).mockResolvedValue([{ ...rudderowExample(), id: "card", revision: 1, updatedAt: "2026-10-13T12:00:00Z", updatedBy: "admin" }]);
  await act(async () => root.render(<CasePreferencesTab token="test" canEdit attendings={[]} onToast={() => {}} />));
  act(() => container.querySelector<HTMLButtonElement>(".cp-card-result")!.click());
  act(() => Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find((button) => button.textContent?.includes("Edit card"))!.click());
  const editors = container.querySelectorAll<HTMLDetailsElement>(".cp-edit-item");
  expect(Array.from(editors).every((editor) => !editor.open)).toBe(true);
  act(() => editors[7].querySelector<HTMLElement>("summary")!.click());
  expect(editors[7].open).toBe(true);
  expect(editors[0].open).toBe(false);
  const fields = editors[7].querySelectorAll<HTMLInputElement>(".cp-preference-input input");
  expect(fields[0].value).toContain("Carter Thompson");
  expect(fields[1].value).toContain("M-CLOSE");
  act(() => editors[7].querySelector<HTMLButtonElement>('[aria-label="Move choice 2 up"]')!.click());
  expect(editors[7].querySelector<HTMLInputElement>(".cp-preference-input input")?.value).toContain("M-CLOSE");
  expect(container.querySelector(".cp-preview details summary")?.textContent).toContain("M-CLOSE");
});
it("collapses the contingency list without deactivating selections and keeps removed rows in their original group", () => {
  act(() => root.render(<CaseCardView card={rudderowExample()} />));
  expect(container.querySelector(".cp-scenario")).toBeNull();
  const button = container.querySelector<HTMLButtonElement>(".cp-contingency-toggle")!;
  expect(button.getAttribute("aria-expanded")).toBe("false");
  act(() => button.click());
  expect(button.getAttribute("aria-pressed")).toBe("true");
  act(() => container.querySelector<HTMLInputElement>(".cp-scenario input")!.click());
  act(() => button.click());
  expect(container.querySelector(".cp-scenario")).toBeNull();
  expect(container.querySelector(".cp-active-scenario")?.textContent).toContain("Roux-en-Y");
  expect(container.querySelector(".cp-replaced")?.textContent).toContain("Hasson");
  const removed = container.querySelector(".cp-removed")!;
  expect(removed.closest(".cp-item-group")?.querySelector("h5")?.textContent).toBe("Closure");
  expect(removed.textContent).toContain("Do not pull");
  expect(removed.querySelector("details")).toBeNull();
  expect(container.textContent).not.toContain("Pull checks are temporary");
  expect(container.textContent).not.toContain("Select all applicable situations");
  expect(container.textContent).toContain("4-0 Vicryl");
  expect(container.textContent).toContain("Dermabond glue");
  act(() => button.click());
  expect(container.querySelector<HTMLInputElement>(".cp-scenario input")?.checked).toBe(true);
});
it("offers templates and only real surgeon cards in the copy picker", async () => {
  const own = { ...rudderowExample(), id: "own", revision: 1, updatedAt: "2026-10-13T12:00:00Z", updatedBy: "admin" };
  const fallback = { ...own, id: "default", isDefault: true, surgeonName: "", procedureName: "Laparoscopic cholecystectomy" };
  vi.mocked(fetchCasePreferenceCards).mockResolvedValue([own, fallback]);
  await act(async () => root.render(<CasePreferencesTab token="test" canEdit attendings={[]} onToast={() => {}} />));
  act(() => Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find((button) => button.textContent?.trim() === "New case card")!.click());
  expect(container.querySelector(".cp-template-options")?.textContent).toContain("Laparoscopic");
  expect(container.querySelector(".cp-template-options")?.textContent).toContain("Empty");
  act(() => Array.from(container.querySelectorAll<HTMLButtonElement>(".cp-template-options button")).find((button) => button.textContent?.includes("Copy from other card"))!.click());
  expect(container.querySelectorAll(".cp-copy-picker .cp-card-result")).toHaveLength(1);
  expect(container.querySelector(".cp-copy-picker")?.textContent).not.toContain("cholecystectomy");
  act(() => container.querySelector<HTMLButtonElement>(".cp-copy-picker .cp-card-result")!.click());
  expect(container.querySelector<HTMLInputElement>('input[list="cp-surgeons"]')?.value).toBe("");
  expect(container.querySelector<HTMLInputElement>('input[list="cp-procedures"]')?.value).toBe("Laparoscopic appendectomy");
});
it("uses a flagged default when browsing a surgeon and customizes it without editing the shared default", async () => {
  const fallback = { ...rudderowExample(), id: "default", isDefault: true, surgeonName: "", revision: 1, updatedAt: "2026-10-13T12:00:00Z", updatedBy: "admin" };
  // A real surgeon's existing card supplies their library identity.
  const own = { ...fallback, id: "own", isDefault: false, surgeonName: "Dr. Example Surgeon", procedureName: "Other procedure" };
  vi.mocked(fetchCasePreferenceCards).mockResolvedValue([fallback, own]);
  await act(async () => root.render(<CasePreferencesTab token="test" canEdit attendings={[]} onToast={() => {}} />));
  act(() => Array.from(container.querySelectorAll<HTMLButtonElement>(".cp-browse-switch button")).find((button) => button.textContent === "By surgeon")!.click());
  const inherited = Array.from(container.querySelectorAll<HTMLButtonElement>(".cp-card-result")).find((button) => button.textContent?.includes("Laparoscopic appendectomy"))!;
  expect(inherited.textContent).toContain("Default");
  act(() => inherited.click());
  expect(container.querySelector(".cp-case-heading .cp-default-flag")?.textContent).toBe("Default card");
  expect(container.querySelector(".cp-card-toolbar")?.textContent).not.toContain("Copy card");
  act(() => Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find((button) => button.textContent?.includes("Customize for surgeon"))!.click());
  expect(container.querySelector<HTMLInputElement>('input[list="cp-surgeons"]')?.value).toBe("Dr. Example Surgeon");
  expect(container.querySelector<HTMLInputElement>(".cp-default-choice input")?.checked).toBe(false);
});

it("opens a shared robotic card and keeps port labels stable across conditional changes", async () => {
  const { casePreferenceTemplate } = await import("../shared/casePreferences");
  const card = { ...casePreferenceTemplate("robotic"), surgeonName: "Test surgeon", id: "robotic", revision: 1, updatedAt: "2026-11-15", updatedBy: "editor" };
  card.contingencies.push({ id: "switch", name: "Alternative setup", conditions: [], changes: [
    { id: "remove-arm", action: "remove", itemId: "arm-1" },
    { id: "swap", action: "replace", itemId: "arm-2", quantity: 1, preferences: ["Camera port"], notes: "", port: { x: 70, y: 30, initial: "Alternate scope" } }
  ] });
  vi.mocked(fetchCasePreferenceCards).mockResolvedValue([card]);
  window.history.replaceState(null, "", "?section=case-cards&card=robotic");
  try {
    await act(async () => root.render(<CasePreferencesTab token="test" canEdit={false} attendings={[]} onToast={() => {}} />));
    expect(container.querySelectorAll(".cp-port-pin")).toHaveLength(4);
    expect(container.querySelector(".cp-port-map")?.getAttribute("data-position")).toBe("supine");
    act(() => container.querySelector<HTMLButtonElement>(".cp-contingency-toggle")!.click());
    act(() => container.querySelector<HTMLInputElement>(".cp-scenario input")!.click());
    const first = container.querySelector<HTMLButtonElement>(".cp-port-pin")!;
    expect(first.textContent).toBe("2");
    expect(first.style.left).toBe("70%");
    expect(container.querySelector(".cp-port-legend")?.textContent).toContain("Alternate scope");
    act(() => first.click());
    expect(container.querySelector(".cp-port-legend button")?.getAttribute("aria-pressed")).toBe("true");
  } finally { window.history.replaceState(null, "", "/"); }
});

it("edits and saves lateral map position without moving the supplied ports", async () => {
  const card = { ...tershakLeftAdrenalectomy(), id: "tershak", revision: 1, updatedAt: "2026-11-18", updatedBy: "editor" };
  vi.mocked(fetchCasePreferenceCards).mockResolvedValue([card]);
  vi.mocked(saveCasePreferenceCard).mockImplementation(async (_token, draft) => ({ ...draft, revision: 2, updatedAt: "2026-11-18", updatedBy: "editor" }));
  await act(async () => root.render(<CasePreferencesTab token="test" canEdit attendings={[]} onToast={() => {}} />));
  act(() => container.querySelector<HTMLButtonElement>(".cp-card-result")!.click());
  expect(container.querySelector(".cp-port-map svg")?.getAttribute("aria-label")).toContain("Right lateral decubitus · left side up");
  expect(container.querySelectorAll(".cp-port-pin")).toHaveLength(4);
  act(() => Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find((button) => button.textContent?.includes("Edit card"))!.click());
  const position = Array.from(container.querySelectorAll<HTMLSelectElement>("select")).find((select) => select.closest("label")?.textContent?.startsWith("Map position"))!;
  act(() => { position.value = "left-lateral"; position.dispatchEvent(new Event("change", { bubbles: true })); });
  expect(container.querySelector(".cp-preview .cp-port-map svg")?.getAttribute("aria-label")).toContain("Left lateral decubitus · right side up");
  expect(container.querySelector('.cp-preview .cp-port-map svg g')?.getAttribute("transform")).toBe("translate(300 0) scale(-1 1)");
  await act(async () => container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  const saved = vi.mocked(saveCasePreferenceCard).mock.calls[0][1];
  expect(saved.mapPosition).toBe("left-lateral");
  expect(saved.items.filter((item) => item.port)).toEqual(card.items.filter((item) => item.port));
  expect(container.querySelector(".cp-port-map")?.getAttribute("data-position")).toBe("left-lateral");
  expect(container.querySelector(".cp-map-position")?.textContent).toBe("Left lateral decubitus · right side up");
});
