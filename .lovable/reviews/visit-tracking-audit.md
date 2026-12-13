# Visit tracking audit and approved repair

## Applied rules
- The shared visit rule counts each past confirmed booking, regardless of payment method, including member hours and Birdie membership. Cancelled, rejected, pending and future bookings remain excluded; parent-linked participants remain one visit and existing city/date filters remain intact.
- Session hours usage opens the existing Manual Booking flow with the selected member and hours payment preselected. Balance corrections remain separate and never create a visit.
- Staff balance corrections commit the balance and audit entry atomically, are location-authorized and replay-safe, and refuse insufficient balances. Direct browser balance writes are blocked before any partial update.
- Historical hours history reads both customer identity keys and flags deductions without a booking. Staff can export the review and explicitly link a matching existing past booking without deducting again. Paid, already-linked, wrong-customer and mismatched-hours/date bookings are refused; the staff actor/time is retained.
- Member360 and booking history identify member-hours versus monetary/corporate billing from explicit evidence.

## Retained historical gaps
- Derek: 8 existing visits. One unlinked 10-hour deduction contains dates without years and cannot safely create bookings.
- Miyoung Gu: 18 existing visits. Four unlinked deductions total 44.75 hours. Notes include duplicated dates and a coaching adjustment; her dated 15 May deduction still needs the session time and bay before any missing booking can be reconstructed.
- Overall: 133 historical unlinked deductions across 35 identity keys (the earlier audit resolved 33 customer profiles plus two unresolved entries). These are review entries, not 133 additional visits.
- No unlinked deduction currently has an explicit matching booking reference in its revenue entry, so no automatic historical repair was justified.
- Existing customer balances, documents and financial entries have not been altered by this fix.

## Verification
- Database regressions cover inclusion/exclusion, no-charge linking, identity and location boundaries, mismatch refusal, corrections, replay safety and rollback.
- Staff browser verified Derek’s 8 visits, missing-booking review and CSV export, and member-prefilled Manual Booking.
- Historical reconstruction awaits source session evidence rather than inferring times or inventing attendance.

- Live Miyoung Member360 confirms 18 visits, member-hours labels and a 390px review dialog without horizontal overflow.
- An isolated past hours-paid booking read back through staff UI as one visit and one 1-hour linked deduction. Normal cancellation removed its Google event; all test booking/hour records and temporary staff role were removed.
- Full suite initially returned 1,404 passed / 2 failed. The obsolete service-date form assertion was retired in favor of behavioral database coverage, and 13 final focused tests passed. The remaining unrelated cancellation-test failure compares numeric text `-1250` with `-1250.00`; cancellation code was not changed.
