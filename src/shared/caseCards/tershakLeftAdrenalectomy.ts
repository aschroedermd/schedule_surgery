import type { CasePreferenceInput, PreferenceCategory, PreferenceItem } from "../casePreferences";

// Initial transcription of the user-supplied legacy card and four-port image.
// This factory is used only for explicit import; saved online edits take precedence.
export function tershakLeftAdrenalectomy(): CasePreferenceInput {
  const item = (id: string, category: PreferenceCategory, name: string, notes = "", quantity = 1, group = ""): PreferenceItem =>
    ({ id, category, preferences: [name], notes, quantity, group });
  return {
    id: "", surgeonName: "Dr. Daniel Tershak", procedureName: "Laparoscopic left adrenalectomy", isDefault: false,
    mapPosition: "right-lateral",
    notes: "Lateral approach · left side up. Four-port layout follows the supplied reference image. Yellow-highlighted supplies are pulled to start; pulling does not mean opening. Confirm the large-port size: the reference labels it 10 mm, while the legacy pull sheet lists 12 mm COR47 and 11 mm CTR33. Initial instruments have not been assigned. Type and screen in pre-op per the legacy card. The cropped TAP-block mixture has not been transcribed.",
    contingencies: [],
    items: [
      item("position", "position", "Right lateral decubitus · left side up"),
      item("bean-bag", "position", "Bean bag"),
      item("axillary-roll", "position", "Axillary roll"),
      item("arm-holder", "position", "Allen arm holder"),
      item("pillows", "position", "Pillows", "Lateral-position instructions specify two pillows.", 2),
      { ...item("port-anterior-upper", "trocar", "5 mm fixation trocar · anterior superior", "Applied Medical CFR03 · 5 × 100 mm. Pull to start.", 1), port: { x: 14, y: 44, initial: "" } },
      { ...item("port-anterior-lower", "trocar", "12 mm balloon trocar · anterior inferior", "Applied Medical COR47 · 12 × 100 mm. Pull to start. Reference image labels this site 10 mm; confirm the device and size before opening.", 1), port: { x: 14, y: 68, initial: "" } },
      { ...item("port-mid-flank", "trocar", "5 mm cannula and seal · mid-flank", "Applied Medical CFS02 · 5 × 100 mm. The lateral instructions and user-confirmed four-port count specify two 5 mm sleeves in addition to the 5 mm trocar.", 1), port: { x: 50, y: 61, initial: "" } },
      { ...item("port-posterior", "trocar", "5 mm cannula and seal · posterior", "Applied Medical CFS02 · 5 × 100 mm. Second sleeve; pull to start.", 1), port: { x: 79, y: 70, initial: "" } },
      item("lap-tray", "tray", "Standard laparoscopic instruments · 5 mm × 33 cm", "Legacy shelf: CS-066-02-03 / VAS1202."),
      item("soft-tissue", "tray", "Laparoscopic soft-tissue tray", "Legacy shelf: CS-066-04."),
      item("scope", "scope", "5.5 mm, 30° AIM scope", "Legacy shelf: CS-065-02."),
      item("ligasure", "disposable", "Maryland LigaSure XP · 37 cm", "Covidien LXMJ37S. Pull to start.", 1, "Starting pull"),
      item("clip-applier", "disposable", "Epix universal clip applier · 5 mm", "Applied Medical CA500. Pull to start.", 1, "Starting pull"),
      item("scissors", "disposable", "Direct Drive scissors · 5 mm × 35 cm", "Applied Medical CB030. Pull to start.", 1, "Starting pull"),
      item("retrieval", "disposable", "Specimen retrieval system · 10 mm", "Applied Medical CD001. Pull one to start; legacy card lists an additional unit PRN.", 1, "Starting pull"),
      item("suction-irrigator", "disposable", "Ahto suction–irrigator tube set", "Stryker 250-070-600. Pull to start.", 1, "Starting pull"),
      item("monopolar-cord", "disposable", "Laparoscopic monopolar footswitching cord", "Valleylab E0510. Pull to start.", 1, "Starting pull"),
      item("insufflation-tubing", "disposable", "PneumoSure high-flow insufflation tubing", "Stryker 0620-040-660. Pull to start.", 1, "Starting pull"),
      item("visualization", "disposable", "Clearify visualization system", "Covidien–Medtronic 21-345. Pull to start.", 1, "Starting pull"),
      item("insufflation-needle", "disposable", "Insufflation needle · 120 mm", "Applied Medical C2201. Highlighted: pull to start despite the legacy PRN column.", 1, "Access supplies"),
      item("additional-trocar", "disposable", "11 mm Z-thread trocar · 100 mm", "Applied Medical CTR33. Highlighted: pull to start. Relationship to the large mapped port requires confirmation; do not interpret this as a fifth mapped port.", 1, "Access supplies"),
      item("m-close", "suture", "M-Close fascial closure kit", "New Wave Endo-Surgery 27-101. Pull to start. Fascial suture not specified in the visible source."),
      item("vicryl", "suture", "4-0 Vicryl Plus · PS-2, 18 in", "Ethicon VCP496. Legacy printed quantity; not highlighted.", 2),
      item("dermabond", "suture", "Dermabond Advanced · 0.7 mL", "Ethicon DNX12. Highlighted: pull to start; legacy comment says PRN. Printed quantity two, with a pen mark through the quantity; verify quantity before opening.", 2),
      item("syringe", "disposable", "30 mL Luer-Lok syringe", "BD 309650. Pull to start.", 1, "Field supplies"),
      item("blunt-needle", "disposable", "18 G × 1½ in blunt fill needle", "BD 305180. Pull to start.", 1, "Field supplies"),
      item("undergloves", "disposable", "Size 8 PI indicator undergloves", "Mölnlycke 41680. Pull to start.", 2, "Field supplies"),
      item("irrigation-pump", "other", "Ahto irrigation pump"),
      item("camera", "other", "Stryker 1788 camera and video setup", "Legacy card lists Video A and Video B carts; confirm the room configuration."),
      item("generator", "other", "LigaSure ForceTriad unit"),
      item("suction", "other", "Neptune suction"),
      item("table", "other", "STERIS 4085 slider bed"),
      item("scds", "other", "SCD machine"),
      item("major", "hold", "Major tray", "Hold unopened per legacy instructions.", 1, "Backup trays"),
      item("retractor-pan", "hold", "Retractor pan", "Hold unopened per legacy instructions.", 1, "Backup trays"),
      item("bookwalter-1", "hold", "Bookwalter #1", "Hold unopened per legacy instructions.", 1, "Backup trays"),
      item("bookwalter-2", "hold", "Bookwalter #2", "Hold unopened per legacy instructions.", 1, "Backup trays"),
      item("bypass-tray", "hold", "Laparoscopic gastric bypass tray", "Hold unopened per legacy instructions.", 1, "Backup trays"),
      item("martins-arm", "hold", "Martin’s arm retractor", "Legacy instruction: PLEASE HOLD–PRN.", 1, "Optional adjuncts"),
      item("scope-zero", "hold", "5.5 mm, 0° AIM scope", "Legacy card lists PRN.", 1, "Optional adjuncts"),
      item("extra-retrieval", "hold", "Additional 10 mm specimen retrieval system", "Applied Medical CD001. Additional unit PRN on legacy card.", 1, "Optional adjuncts")
    ]
  };
}
