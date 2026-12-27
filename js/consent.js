/* What a visitor agreed to, saved with their booking or account.
   Change LEGAL_VERSION whenever terms.html, refunds.html or privacy.html changes,
   so each record shows which text the person accepted. */
export const LEGAL_VERSION = "2026-12-26";

export function consentRecord() {
    return { terms: true, privacy: true, version: LEGAL_VERSION, at: new Date().toISOString() };
}
