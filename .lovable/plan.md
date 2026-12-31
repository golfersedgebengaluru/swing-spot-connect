# Birdie online renewal

## Approved scope
1. Put **Renew and pay online** beside the member’s Birdie membership details, including expired memberships.
2. Use the city’s catalogue-backed Birdie plan for price, hours, tax and validity. Start validity at **3 months**, editable by authorized admins through the existing membership plan editor. Avoid separately editable copies of these values in online packages.
3. Show the amount, included hours and validity before payment. Record the agreed terms when checkout starts; later admin edits must not change an in-flight or completed purchase.
4. Verify payment using the account recorded for that purchase. Reuse and align the existing completion path across immediate confirmation, payment alerts and recovery.
5. After verified successful payment, credit hours once, record the dated membership term and generate the paid invoice. Verify invoice creation rather than treating a silent missing invoice as completion. Keep recoverable failures visible without duplicate credits or invoices.
6. Reuse the existing recovery schedule when the customer closes the payment window. Preserve historical purchases, existing balances, offline sales and the current optional hour-expiry setting.

## Verification
Test admin validity edits, saved checkout terms, successful and failed payments, duplicate callbacks, delayed recovery, gateway switches and invoice failure. Check the member screen on desktop and phone and run the relevant tests and application checks.

## Delivery checks
The approved renewal is implemented and the existing city Birdie plans start at 3 months. Captured-payment, atomic invoice/credit and saved-term tests pass; desktop and phone dialogs have been checked with simulated payment and admin access. All 179 test files / 1,601 tests pass and the application check is clean. A real gateway payment and authorized admin save remain owner-led checks; the updated member screen needs publishing.
