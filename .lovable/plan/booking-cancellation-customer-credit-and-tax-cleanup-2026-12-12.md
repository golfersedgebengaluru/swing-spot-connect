# Booking cancellation, customer credit and tax cleanup

## Outcome
Make cancelled bookings reconcile across the customer's balance, refunds, invoices, customer spending and GSTR-1. Fix the misleading tax warnings without treating cancellations as new sales or silently rewriting historical documents.

## 1. Audit and classify before changing records
- Review the 10 attached Bengaluru exceptions and all other cancelled-booking exceptions using the same checks.
- For each booking, show the original payment and invoice, cancellation date, retained charge, refund or customer credit, credit note and any later use of that credit.
- Separate fully reversed test pairs, actual customer cancellations, missing document links, duplicate documents and incomplete refund records. Do not delete offsetting entries just because they net to zero.
- Specifically reconcile imsu lee's ₹5,600 cancellation with the previously recorded ₹5,040 refund and ₹560 retention before proposing any adjustment.
- Resolve Akira's ₹2,100 payment against the existing invoice/booking evidence before creating or linking another document; do not assume another payment was received.
- Keep Olivia's valid purchase unchanged and CN/1060 removed, as instructed. Do not re-create the disputed correction.
- Produce a proposed correction list with before/after totals; only proven link repairs proceed automatically during the approved implementation. Amount changes, uncertain payer assignments and historical document corrections require explicit approval.

## 2. Define one cancellation calculation
- Start with the amount actually paid, including recorded GST. Customer credit is money owed to the customer, not GST-exclusive revenue.
- Calculate the authorised cancellation charge and refundable/creditable amount once, then use that result everywhere.
- Cash refund and reusable customer credit are alternative dispositions of the same entitlement, never two independent awards. Restore previously spent credit appropriately when a booking used split payment.
- Keep unpaid invoice reversals distinct from paid refunds: an unpaid document must not create customer money.
- Preserve the original recorded tax rates, amounts, billing city and signs; Chennai remains zero-GST throughout its history.
- Pending decision: whether your full-value credit instruction before filing waives existing cancellation charges. Do not change charge policy until answered.

## 3. Handle filing status explicitly
- Treat the 5th of the following month as your usual filing checkpoint, not proof that a return has been filed and not a statutory deadline asserted by the app.
- Add a simple city/month filing record with actual status, date, reference and who confirmed it. Unknown status requires staff review; never infer it from today's date or a downloaded workbook.
- Before filing, include the original supply and the valid reversal consistently so a full cancellation nets to zero and a partial cancellation retains only the appropriate charge. Keep document numbers and audit history; do not automatically erase issued invoices.
- After filing, preserve the filed-period documents and put authorised credit-note adjustments into the appropriate later reporting period, subject to accountant confirmation of applicable GST rules.
- Keep customer entitlement separate from tax filing: a filed return must not by itself strand the customer's credit or refund. Filing status determines the tax-correction process, not whether money owed disappears.
- Require accountant confirmation for treatment of retained cancellation charges, reusable advances and subsequent redemption, including any advance-tax obligations. Do not assume parking money as credit automatically eliminates every GST liability.

## 4. Correct reporting without guessing tax
- Stop equating a cancelled invoice with missing tax information. Where an issued reversal proves the cancellation, retain the original invoice's recorded tax as historical evidence and apply the linked reversal exactly once.
- Use the authorised refund/credit amount and recorded original tax allocation; never deduct both a ledger refund and its credit note from the same spending total.
- Keep refundable customer credit separate from spend and earned revenue. When redeemed, settle the new invoice from the existing credit and recognise the new supply once, without counting the credit deposit as another sale.
- Fully reversed test pairs must contribute zero spending; partially refunded bookings must retain the verified remaining amount.
- Continue to exclude corporate-paid activity from personal spend and keep unresolved customer attribution visible.
- Replace the generic warning with specific reasons: no invoice linked, linked invoice cancelled without a supported reversal, multiple eligible documents, inconsistent tax totals, missing credit-note link or unresolved customer identity. Show documents, amounts and the evidence needed for each repair.

## 5. Keep member and staff work simple
- Reuse the existing credit balance, cancellation choice, refund requests and staff finance views; no separate wallet or new membership process.
- Show paid amount, cancellation charge, customer credit/refund amount and refund completion status clearly.
- Staff see the same amounts plus document links and filing status. A refund request is not shown as money already returned.
- Use one authorised, atomic cancellation operation for booking status, ledger reversal, credit-note creation and credit/refund disposition. Replays cannot award twice; failed operations leave all financial records unchanged.

## Verification and rollout
- Test full refund, full credit, partial refund with retention, split-credit payments, unpaid cancellations, credit redemption, repeated requests, simultaneous requests, and transaction rollback.
- Test original and reversal in the same month and different months; filed, unfiled and unknown periods; Bengaluru tax and Chennai zero tax; exact cancellation pairs from the attachment.
- Reconcile gross payments, customer balances, GST, net spending and revenue separately before and after the repairs.
- Exercise member cancellation and staff refund/credit workflows end-to-end with test accounts. Confirm the customer's balance reads back correctly and no real refund is claimed without evidence.
- Run the relevant existing tests. Release compatible payment-handling changes and the matching site together.

## Low technical debt and cost
Reuse the existing ledgers and reporting projection, use batch exception reads rather than per-customer requests, and add only the minimal filing-status record and shared cancellation logic. No AI processing, new payment provider or recurring audit polling.

## Approval boundary
This is a plan only: no application code or financial records are changed. Implementation depends on plan approval, the cancellation-charge answer and accountant guidance where tax treatment is not established.
