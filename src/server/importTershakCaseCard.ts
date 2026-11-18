// Explicit one-time import through the authenticated API. Never overwrites online edits.
// Usage (inside the deployed app): npx tsx src/server/importTershakCaseCard.ts http://127.0.0.1:8787
import { loadEnv } from "./env";
import { validateCasePreference } from "./casePreferencesStore";
import { preferenceNameKey, type CasePreferenceCard } from "../shared/casePreferences";
import { tershakLeftAdrenalectomy } from "../shared/caseCards/tershakLeftAdrenalectomy";

loadEnv();
const base = process.argv[2] ?? "http://127.0.0.1:8787";
const key = process.env.ADMIN_API_KEY;
if (!key) throw new Error("ADMIN_API_KEY is required for the explicit case-card import");
const input = validateCasePreference(tershakLeftAdrenalectomy());
async function request(route: string, body?: unknown) {
  const response = await fetch(new URL(route, base), {
    method: body ? "POST" : "GET",
    headers: { "X-API-Key": key!, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000)
  });
  if (!response.ok) throw new Error(`Case-card request failed with HTTP ${response.status}`);
  return response.json();
}
const { cards } = await request("/api/case-preferences") as { cards: CasePreferenceCard[] };
const surgeonAliases = new Set([preferenceNameKey(input.surgeonName), "tershak"]);
const existing = cards.find((card) => !card.isDefault && surgeonAliases.has(preferenceNameKey(card.surgeonName)) && preferenceNameKey(card.procedureName) === preferenceNameKey(input.procedureName));
if (existing) {
  console.log(`Existing Tershak card preserved: ${existing.id} (revision ${existing.revision})`);
  console.log(`${process.env.PUBLIC_BASE_URL ?? base}/?section=case-cards&card=${encodeURIComponent(existing.id)}`);
} else {
  const { card } = await request("/api/case-preferences", { card: input }) as { card: CasePreferenceCard };
  const saved = (await request("/api/case-preferences") as { cards: CasePreferenceCard[] }).cards.find((entry) => entry.id === card.id);
  if (!saved || saved.mapPosition !== input.mapPosition || saved.items.filter((entry) => entry.port).length !== 4) throw new Error("Saved case card did not match the imported four-port setup");
  console.log(`Created and verified Tershak card: ${saved.id} (revision ${saved.revision})`);
  console.log(`${process.env.PUBLIC_BASE_URL ?? base}/?section=case-cards&card=${encodeURIComponent(saved.id)}`);
}
