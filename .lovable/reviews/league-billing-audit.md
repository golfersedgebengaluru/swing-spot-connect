# League billing attribution audit — 12 December 2026

- Audited 21 explicitly linked league-registration revenue rows and their documents. 14 named non-member billings total ₹64,000 gross; seven have explicit member identity evidence.
- Bengaluru invoice INV/25-26/FY 2026-2027/1472, ₹4,000, names Sharat Kumar Rao J. Its explicit registration belongs to Fairway Falcons. Retained both facts separately, without asserting the team itself paid or changing the invoice recipient.
- Managed registration captain_user_id can contain the creating admin. Revenue 1474 also contained that creator's user ID. Shared reporting now excludes creator-only identity evidence rather than inflating admin spend. A separately evidenced member remains a member payer.
- Exact registration ID, source_ref and league ID are required; no contact/name/amount matching. Signed reversals inherit the original association. Missing named billing and ambiguous customer evidence remain unresolved.
- Added an authorized security-invoker league billing projection, reused by customer_report. Underlying RLS and existing city/date/as-of reporting boundaries remain in place. Non-member billing has its own exportable list, rather than a customer-link error. Genuine missing tax remains a tax exception.
- No monetary ledger edits, new profiles, invoice recipient/number/date/status changes, payment actions, GST corrections or credit changes.
- 55 focused tests pass. Live temporary-admin UI verifies 14 entries, invoice 1472 recipient/team/₹4,000, absence of its unresolved link warning, CSV and 390px dialog. Temporary admin permission removed. Preview build OK.
- Future exact-linked registrations are classified automatically from existing billing evidence; no new billing selector or company-customer catalogue was introduced. Published frontend awaits owner publishing; reporting operation is already active.
