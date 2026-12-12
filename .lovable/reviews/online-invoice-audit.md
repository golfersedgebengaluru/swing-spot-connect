# Online booking invoice audit — 12 December 2026

## Akira Fukuda, Bengaluru, 13 June
- One recorded completed online checkout for ₹2,100, one confirmed Couple booking, 17:00–18:00 IST.
- The online revenue/payment has no invoice. Invoices 1139 and 1140 were manually entered on 16 June, 36 seconds apart, with identical customer, June 13 date, service, amount and GST.
- Each manual invoice introduced another ₹2,100 revenue row without a booking or gateway payment reference. The ledger therefore counts ₹6,300 for the single evidenced ₹2,100 payment.
- Repair: retain 1139 and its original numbers/dates/amounts/tax/lines; link it to the original online payment and booking. Cancel 1140 with an audit note (retain the document; no number recycling). Mark both unsupported manual revenue rows failed with the canonical payment reference in audit metadata. No refund, credit note, customer advance, booking cancellation or gateway operation.
- The warning is accurate: the report requires a payment link, not merely a document bearing the customer's name.

## Wider audit
- Before repair: 22 positive confirmed revenue entries have no invoice: 1 Bengaluru (Akira) and 21 Chennai (9 booking, 6 guest_booking, 2 payment, 4 purchase). Chennai's zero-GST reporting does not mean these have invoice documents.
- Two additional bookings have repeated positive revenue: Arya Rajam, Chennai, 2 June, ₹1,100 (1111 and 1112, created 12 seconds apart); Sreekesh Pai, Chennai, booking on 6 June, ₹1,300 (two revenue rows on 2 June, neither invoiced). Both need offline payment evidence before suppressing a sale. No changes applied to either.
- 23 same-customer/date/amount groups exist including Akira. Matching those fields alone is not proof: several have different booking IDs or distinct Razorpay payment references. No blanket merging, tax guessing or deletion.
- Other invoice-less entries require original receipts/booking attribution before document creation. Issuing new historical invoices using current catalogue GST would be unsafe.

## Recurrence safeguards already active
- The live automatic invoicer locks by revenue ID and the invoice table enforces one invoice per revenue ID.
- The current transactional staff invoice operation requires booking times and rejects an existing customer/bay/start-time booking.
- The original payment predates the June 15 invoicer hotfix. No new catch-all matching by name/date/amount is added.
- This correction does not revise an already-filed GST return; the accountant must review any filed period impacted by the duplicate document.
