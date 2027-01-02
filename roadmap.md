# Roadmap

## Birdie card colours and Chennai price (2 January)
- [x] Correct Chennai catalogue price to ₹30,000 without rewriting historical purchases
- [x] Give the dashboard membership card warm ivory and its action golf green with white text
- [x] Desktop/phone signed-in checks verify green/white action and ivory card; simulated Chennai city loads real ₹30,000 catalogue price in checkout; 10 membership/dashboard tests pass and build OK

## Dashboard membership placement (2 January)
- [x] Move Birdie purchase/renewal beside Book a bay with configured plan benefits and unchanged checkout
- [x] Desktop/phone signed-in first purchase and simulated Birdie renewal open existing checkout; both actions visible on the first phone screen; 13 membership/dashboard tests pass and application check is clean
- [ ] Publish dashboard placement when owner requests; no real payment made

## Birdie online purchase and renewal — in progress
- [x] Extend Profile purchase to non-Birdie customers and activate category in atomic paid completion
- [x] 52 focused tests pass for first-time purchase, failed/pending payment, replay and existing renewal; desktop/phone simulated payment checks, actual non-Birdie Profile purchase screen and live non-Birdie price validation passed without a payment or order
- [x] Restore online renewal using shared payment completion, catalogue-backed terms and atomic paid invoice handling
- [x] Configure existing city Birdie catalogue plans for 25 hours / 3 months, editable in General Settings; preserve prices, history and agreed checkout terms
- [x] Focused tests verify captured payments, saved terms, invoice rollback/recovery, duplicates, cancellation and pending completion; desktop/phone member and admin dialogs checked with simulated payment/access
- [x] All 179 test files / 1,604 tests pass after first-time purchase extension; latest application check is clean; service-only completion and activation verified live; extended checkout deployed
- [ ] Owner-led real gateway payment and authorized admin save remain unverified; updated member screen needs publishing

## Bengaluru transactional WhatsApp notifications (31 December)
- [x] Add opt-in preference, private delivery log, fixed four-template sender, and invoice outbox
- [x] Reuse booking confirmation and coaching decision paths; add two-hour reminder processing without affecting bookings or email
- [x] Deploy, schedule, test consent/deduplication/routing and all four templates without customer sends

## Consolidated member record and Member since (22 December)
- [x] Reuse profile editor, coach/corporate/access tools and Finance in Member360; preserve customer-menu actions and return filters
- [x] Add staff-only editable original joining date, derived-history fallback and distinct existing membership validity
- [x] Audit all original fields/actions; 170 files / 1545 tests passed; desktop/375px simulated profile save, Finance, menu and return filters checked; live schema/access guard verified; build OK
- [ ] Real staff saves await an authorized staff session; current account shows Access Denied. Updated frontend needs publishing
- [x] Active purchased plans have a separate audited Edit dates action for start and whole-month validity. It preserves billing, updates recognition, applies the centre's existing expiry setting and never restores closed hours. All 1,557 tests and isolated desktop/phone checks pass; the latest application check is clean.

## Member dashboard wallet and upcoming bookings (22 December)
- [x] Add positive cash/hours/enabled-points wallet cards and one prominent Book a bay action
- [x] Replace dashboard Buy Hours with the next five confirmed primary bookings using existing centre-time display
- [x] 19 focused tests passed; live member dashboard plus sample positive/zero cash and next-five bookings checked at desktop/375px without writes or browser errors; preview build OK
- [ ] Updated dashboard needs publishing

## Rewards visibility and Program Active control (22 December)
- [x] Apply the existing Reward Points and EDGE Rewards visibility settings to dashboard wallet/visit points, profile, staff header, Member360 and the Rewards page
- [x] Replace Program Active true/false text editing with an On/Off switch; preserve stored values, points and balances
- [x] All 1,512 tests passed; signed-in dashboard, profile, Rewards and notifications verified with live off settings and no browser errors. Staff header, Member360 and All Users changes are covered by focused rules/tests but remain visually unchecked with the available non-staff account
- [ ] Publish the updated frontend when owner requests publishing

## Membership configuration, documents and booking corrections (22 December)
- [x] Configurable categories and catalogue-backed plans, including existing-service editing; invoice start/end dates retained and Founder advance credit stays manual
- [x] Private, staff/city-scoped Member360 document upload, view and download; members read only their own category label
- [x] Staff date/time correction with conflicts, old-date checks, audit, linked session moves and Google update/retry; preserve duration and financial history; calendar-sync deployed
- [x] 1,503 full-suite tests passed, then 36 final regressions passed; schema/private bucket/server-only correction verified; desktop/375px simulated category editing, file view/download and UTC date correction verified; build OK
- [ ] Real staff saves and Google correction end-to-end await an authorized staff session: available account shows Access Denied. Founder product price/validity must be set by staff; no customer bookings or financial records changed. Updated frontend needs publishing

## League score precision (21 December)
- [x] Apply at-most-one-decimal display to public screen, member/staff leaderboards, scorecards, totals, feed and season standings; preserve score/rank precision
- [x] Read and updated generated recap/automatic-award labels; deployed league-service. No stored scores, completed rounds or saved awards rewritten
- [x] 130 focused tests passed; build OK. Actual example league and Bangalore filter verified in browser, plus fractional round/cumulative labels and unchanged raw-score ranking
- [ ] Updated frontend needs publishing. Staff views and authenticated recap generation were code-reviewed and covered by shared formatter tests, not exercised end-to-end

## Invoice add-on linked to an existing booking (21 December)
- [x] Offer an explicit matching confirmed-booking link by customer identity, city, bay and contained timeslot; changing the customer or slot clears the choice
- [x] Extend the existing authorized atomic invoice writer with revalidated booking links, retaining original booking/invoice/hours and one visit; keep add-on coaching details on the new revenue entry for invoice display
- [x] 67 focused invoice, booking-link, membership and duplicate-protection tests passed. Desktop/375px simulated staff browser verified selection, slot-change reset and one ₹1,250 coaching submission. Live function and unchanged authorization verified; preview build OK; no customer records created or changed
- [ ] Real staff invoice save remains unverified: requester's signed-in preview account shows Access Denied. Updated frontend needs publishing

## Three selected policy/storage security findings (15 December)
- [x] Restrict legal-policy reads to published terms/privacy while preserving staff management
- [x] Restrict league/sponsor file listing to owners and existing authorized staff; keep public image URLs and write permissions unchanged
- [x] 21 focused regressions passed; applied rules verified live; anonymous lists return no files, all three published policy versions remain readable, and existing images from both buckets still load. Basic re-scan reports no findings; preview build OK; only the three selected finding statuses updated

## Mobile pages and customer columns (13 December)
- [x] Constrain shared table surfaces and admin page width; unpin customer columns on phones, retain adjacent actions, and provide a persistent horizontal scrollbar independent of device settings
- [x] Constrain shared tabs, dialog height/width and report date filters for narrow screens; no reporting rules or records changed
- [x] Isolated real shared-component browser checks at 320/375/768/1280px verified visible scrollbar click/keyboard movement, no page overflow and long-dialog scrolling; 20 existing staff regression tests passed. Accessible routes showed no phone-width document overflow; preview build OK
- [ ] Full populated staff-page verification blocked: requester account shows Access Denied; no permissions or customer records changed. Updated frontend needs publishing

## Customer summary booking totals (13 December)
- [x] Added lifetime past-confirmed booking total to the summary through the authorized report; retained parent deduplication and included non-member bookings without changing history
- [x] 46 focused tests passed, including all-city/city totals, cancellation/future exclusions, parent deduplication, hours independence, pagination and city-scoped online reconciliation. Live count: Bengaluru 656, Chennai 807; deployed report verified; preview build OK
- [ ] Visual staff-page verification blocked: available signed-in account shows Access Denied; no permissions changed. Updated summary needs publishing

## Repeated account check on browser focus (13 December)
- [x] Reproduced three failures: same-account SIGNED_IN, TOKEN_REFRESHED and USER_UPDATED reopened completed check. Completion is now identity-keyed; account switches and sign-out/relogin still recheck
- [x] Status errors and stalled requests now leave loading after 15 seconds, offer retry and fail closed; 26 focused tests passed, including timeout/retry and new-account cases
- [x] Read global provider routes, Apple/phone ordering, staff role/access gates, parent approval page, shared server helper and booking/checkout/league enforcement call sites plus database eligibility/insert guards; no other focus-reset path found, no server permissions/settings/records changed
- [x] Signed-in browser: one initial status request, three tab/focus cycles generated zero additional requests and no dialog/spinner. Requester's live preview also showed no dialog and zero added age requests on focus; preview build OK. Updated frontend needs publishing for the published site

## Aspirational unnamed ₹2,700 entry (13 December)
- [x] Applied owner-approved corporate name to Chennai revenue referencing /1134; verified saved name and ₹2,700 amount with no individual identity or financial changes; did not fabricate the missing invoice
- [x] Ten focused tests passed; existing named-sale reporting uses the saved name for non-member billing. Staff-screen verification remains blocked by available account access; no permissions changed

## Seven approved booking customer links (13 December)
- [x] Linked Swetha, Murugan coach and phone-matched Sreekesh to their existing profiles; linked four Bengaluru bookings to the confirmed Chennai V C Karthic account
- [x] Guarded identity-only repair verified all seven live links and unchanged revenue fingerprint; 20 focused tests passed for contact matching, account identity, replay, atomic refusal and financial/time preservation. Read-back visits: Swetha 1 Chennai, Sreekesh 1 Chennai, Murugan 2 Chennai, Karthic 7 Bengaluru + 1 Chennai. Duplicate/invalid-session cleanup remains unapproved and untouched
- [ ] Staff-screen read-back blocked: available requester account shows Access Denied; no permissions changed. Live database ownership and visit counts verified

## Booking-based visit tracking (approved 13 December)
- [x] Count every past confirmed booking once in shared reporting; retain city/date scope and parent-booking deduplication
- [x] Route session hours usage through Manual Booking with selected member; keep atomic, replay-safe balance corrections distinct and block new unlinked session deductions
- [x] Reviewed historical hours deductions: no explicit revenue-to-booking references available to repair; staff review/export and verified no-charge historical linking added
- [ ] Historical visit reconstruction requires source session dates/times/bays: Derek’s bulk 10-hour entry and Miyoung’s four entries remain review-only; requested source records
- [ ] Publish updated staff workflow when owner approves publishing; database visit rule is already active
- [x] Focused database/UI regressions passed; staff browser verified Derek’s 8 visits, missing-booking CSV export, member-prefilled Manual Booking and isolated correction save/readback; phone-sized history fits; Miyoung summary confirms 18 visits with member-hours labels; real isolated past booking read back as 1 visit/1-hour deduction, then cancelled and removed with temporary staff access
- [x] Full suite: 1,404 passed initially; retired obsolete service-date form assertion and 13 final focused tests passed; one pre-existing cancellation test compares numeric text -1250 vs -1250.00 (unrelated, no cancellation code changed)

## Unnamed corporate billing (12 December)
- [x] Name unnamed corporate revenue using explicit corporate billing evidence; preserve individual names, identities and financial values
- [x] Verified Aspirational invoices 1135 (₹9,900) and 1510 (₹2,100): corporate names on revenue, no member assignment, financial values unchanged; 8 database tests passed
- [ ] Staff-screen verification blocked: requester session has no admin role; direct live database read verified the two names

## Chennai historical zero-GST correction (approved 12 December)
- [x] Corrected Chennai document/header and line GST; retained before-value audit for 286 documents (278 invoices including cancelled documents, 8 credit notes); totals, dates, payments and refund links unchanged
- [x] Prevent GST on future non-registered-city invoice/credit-note writes and line edits; protected city-scoped staff audit with cached actor checks
- [x] 72 focused tests passed; live Chennai staff report confirms zero missing tax and zero GST-document reviews; temporary admin access removed

## Named sales and booking attribution (approved 12 December)
- [x] Repaired Rahul /1001, Lipika /1011 and Ashwin /1120 using unique verified contact and booking evidence; live invoice, booking and revenue links match existing profiles; financial values unchanged
- [x] Kept Jitendra /1246 and Safil /1310 as named non-member merchandise sales; shared reporting supports named casual walk-ins without invented accounts
- [x] Extended shared read-only reporting, preserved genuine identity/tax exceptions; 73 focused tests passed; live staff dialog, named rows, CSV export and 390px layout verified
- [ ] Publish updated labels when owner requests; shared reporting and customer repairs are already active

## League billing attribution (approved 12 December)
- [x] Audited invoice 1472 and all 21 league sales using explicit registration/source links
- [x] Separated 14 named non-member sales (₹64,000 gross) from missing customer links; 7 member-linked sales retained; no documents, amounts, tax, dates or balances changed
- [x] Invoice 1472 retains Sharat Kumar Rao J as billed-to with Fairway Falcons as team; admin creators excluded from payer evidence
- [x] Shared read-only attribution applies to future exact-linked league entries and signed refunds; genuinely unknown or conflicting payers stay unresolved
- [x] 55 focused tests passed; live staff report, invoice 1472 details, CSV export and 390px dialog verified; temporary role removed
- [ ] Publish matching frontend when owner requests; database reporting change is active

## Online booking invoice audit (12 December)
- [x] Reconciled Akira invoices 1139/1140: one online booking and payment, two disconnected manual sales
- [x] Linked 1139 to online payment/booking, cancelled 1140, retired both unsupported manual sales; dates, amounts, tax and booking preserved
- [x] Audited all 22 invoice-less positive sales and 23 same-day/amount groups; no speculative matching
- [ ] Other historical repairs need original payment evidence: 21 Chennai invoice-less entries, Arya 1111/1112 and Sreekesh repeated booking revenue; issued/filed-document corrections require accountant review
- [x] 70 focused tests passed; live staff UI shows one visit, ₹1,779.66 net spend, 1139 issued/1140 cancelled and no missing-tax warning; temporary staff role removed

## Cancellation tax cleanup (approved 12 December)
- [ ] Audit the attached exceptions and repair proven links only
- [ ] Preserve recorded tax for evidenced cancellations and show specific exception reasons
- [ ] Add authorized city/month filing confirmation and expose it in GSTR-1
- [ ] Test signed reversals, date/city scope, filing permissions and member/staff flows
- [ ] Verify and enforce the applicable cancellation charge for both customer credit and refunds (owner confirmed); retained-charge/advance GST rules and historical amount corrections await accountant confirmation

## Selected shared-data access findings (approved 9 December)
- [x] Replaced only the eleven selected unrestricted read policies with publication, active-record, catalogue or verified-member rules; preserved authorized staff reads
- [x] Eighteen focused access tests passed; all eleven live member reads succeeded and public About, Shop and Events rendered; live policies verified and re-scan no longer reports the selected findings
- [x] Updated only the eleven selected findings; two unrelated storage findings remain unchanged

## Selected bay visibility security finding (approved 9 December)
- [x] Limit public and ordinary-member bay reads to active locations; preserve master-admin and assigned-city-admin access to inactive locations
- [x] Four focused policy regressions passed; live rule verified, fresh scan no longer reports the selected finding, and no other findings changed

## Chennai zero-GST reporting and exception review (approved 3 December)
- [x] Apply historical location-based non-GST reporting and prevent GST on new Chennai documents without rewriting issued documents; migrations 0048–0050 applied
- [x] Add read-only, exportable transaction details to customer revenue and tax warnings with authorized location scope; separate issued GST-document review
- [x] Audit excluded sales, refunds, reversals and explicit payer links; repaired four proven credit-note receipt links only, kept signed reversals and uncertain attribution unchanged
- [x] 1,293 tests passed; staff browser verified all three review windows, detail CSV download and Chennai zero missing-tax exclusions; build OK
- [ ] 42 Chennai revenue entries need reliable payer evidence before customer assignment (includes historical test and corporate-looking records); no name/contact guessing
- [x] Owner approved Chennai zero-GST document correction on 12 December; applied with protected before-value audit and financial invariants verified
- [ ] Publish updated warning buttons when owner requests; shared reporting rule is already active

## Training booking links on first opening (approved 3 December)
- [x] Remove sign-in-account gates from same-day suggestions and manual booking selection in the shared coach/admin session editor
- [x] Rule: coaches and admins can link notes before the first save whether or not the student has a sign-in account; choosing a link remains optional
- [x] 24 focused tests passed, including profile-only/registered first saves, same-day suggestions, admin search, direct student opening and optional unlinked notes; preview build OK
- [x] Read coach workspace, admin Training tab, shared create/edit editor, student search/roster/booking reads, session save/read hooks, member detail view, cancellation function and database session permissions/FK: only the shared editor's two registration gates broke this rule; no history, billing or permissions changed
- [ ] Live coach/admin save verification blocked: available account has no staff access and shows an account-check prompt; no declarations or permissions changed

## Member reusable credit (approved 3 December)
- [ ] Show available customer credit and history in My Bookings
- [ ] Reuse advance ledger for full-credit and split credit/gateway bay bookings, with atomic spending, replay protection and hold release
- [ ] Align paid coaching cancellation with the existing credit/refund choice; show staff refund requests and completion
- [ ] Keep membership cancellations staff-controlled; approved cancellations can choose reusable credit or refund
- [ ] Test authorization, concurrent spending, partial payments, cancellation and recovery; verify signed-in member/admin flow and deploy compatible functions

## Cashfree alongside Razorpay — stage 1 (approved 20 November)
- [x] Admin Payments (both screens): add Cashfree per city (App ID, Secret Key, test/live) and "Use for online payments"; can't switch off or remove the gateway in use
- [x] Bay bookings (members and guests) and hour packages/memberships pay through the city's chosen gateway; server pricing and 10-minute hold kept
- [x] Cashfree payment alerts, confirm step after the payment window, and the unfinished-payment check; late payments for a gone slot refunded through the gateway that took them
- [x] Revenue and hour purchases record the gateway; leagues and quick competitions stay on Razorpay
- [x] Database change applied (both cities still on Razorpay); tests: 1,159 total, all payment tests pass
- [ ] Deploy the 7 changed backend functions (paused to save credits) — then publish the site
- [ ] Owner: Cashfree accounts and keys per city, a test payment in Test Mode, then switch
- [ ] Not yet checked end-to-end against Cashfree's sandbox

## Membership revenue spread (approved 18 November)
- [x] "Valid for (months)" and "Hours included" on catalogue services; "Valid for" on online hour packages; each new sale stores its start/end (staff may pick a later start in person; online starts on sale date)
- [x] Revenue report, dashboard and P&L count memberships month by month before GST (prorated first/last month, equal full months); revenue card shows earned, "received, not yet earned" and membership GST separately; invoices/GST unchanged; past sales unchanged
- [x] Membership hours used soonest-ending first; per-city "Expire unused membership hours" switch (off by default); hourly expiry job
- [x] In-person membership invoices add hours automatically; deleting the invoice removes them
- [x] Cancel membership on the customer profile (refund, one credit note, unused hours removed, retry-safe)
- [x] Tests: 16 spreading rules + 16 database rules; full suite 126 files / 1,104 tests passed
- [ ] Set validity on the Birdie catalogue item and online package (owner to enter months)
- [ ] Staff-screen visual check: preview account has no staff access

## Bookings calendar (approved 12 November)
- [x] Day View moved into Bookings as a Calendar tab (opens first) next to List; Manual Booking button kept at the top; removed from the sidebar (old links open Bookings)
- [x] Clicking a free, open time fills in the city, bay, date and start time in Manual Booking; booked, blocked and closed times are not clickable
- [x] Notification links with filters open on the List tab; pending count shown on the List tab
- [x] 120 files / 1037 tests passed
- [ ] Visual check with a staff account (preview account has no staff access)

## Repeating block-outs (11 November)
- [x] Weekly repeat with chosen days, start date and optional end date; one bay or all bays; booking availability and Day View follow it
- [x] Remove "only this day" or "this and following days"; staff own-city only
- [x] 118 files / 1034 tests passed; live Bengaluru availability unchanged; public access refused
- [ ] Day View visual check: test account lacks staff access
- [ ] Chennai set-up: waiting on answers to the Chennai questions (bookings vs blocks, Mondays, early hours, one-off entries)

## Opening-hours gaps (approved 11 November)
- [x] Server re-checks customer bookings against opening hours, off days and holidays; staff override
- [x] Day View shows each bay's full hours (incl. early access, day-specific hours, holidays) and greys out closed times
- [x] 117 files / 1017 tests passed; functions deployed; live out-of-hours checkouts refused with no hold created
- [ ] Day View visual check: test account lacks staff access

## Security batch 2 (approved 9 November: items 1–3)
- [x] Reward points: one authorized action for staff awards and member redemptions; raw helpers service-only; direct balance edits blocked; live anon/member attempts refused
- [x] Calendar choice: bookings, walk-ins and availability always use the bay's calendar; live Chennai availability unchanged with an outside calendar supplied
- [x] Invoice print/viewer and event pages: stored text escaped/sanitized
- [x] 112 files / 970 tests passed; calendar-sync deployed; site published with the change
- [ ] Decisions pending: coach student assignment (item 4) and public quick-competition records (item 5)

## Low-effort reliability fixes (approved 6 November)
- [x] Restrict legacy cancellation to internal service calls; verified live anon/member denial and service access; existing paid-cancellation regressions pass
- [ ] Verify real CI runs and merge enforcement: GitHub connection exposes no repositories; existing test/build workflow unchanged, migration-drift automation separate
- [x] Make manual invoice creation/deletion transactional, with explicit booking attribution, rollback and replay tests; leave historical outstanding/deferred entries unchanged
- [x] Restore transactional site-admin city assignment with internal-only access, city validation and rollback tests
- [x] Surface and persist email failures without rolling back confirmed bookings or adding automatic retries; deployed notification sender and calendar-sync
- [x] Full regression suite: 109 files / 938 tests passed; preview build OK; verified current database permissions and unchanged outstanding invoice balances
- [ ] Authorized live invoice/staff-operation end-to-end checks: requesting-user screen shows Access Denied; sandbox database role cannot execute new RPCs or assume authenticated role; no real financial records altered
- [ ] Separate approval for deep-scan findings: scan reports checkout/finalization authorization and pricing, email authorization, and unsafe HTML rendering risks; not included in this five-fix release

## Atomic paid-booking cancellation (approved)
- [x] Commit cancellation, loyalty reversal, signed refund, credit note and advance credit in one authorized transaction
- [x] Route member and admin paid cancellations through it; run calendar cleanup only after commit and report actual credit outcomes
- [x] Test rollback, retries, simultaneous submissions, ownership, cancellation boundaries and unchanged manual/hour-only flows; 108 files / 915 tests passed, preview build OK
- [x] Deploy calendar-sync and verify server-only permissions; do not repair historical financial exceptions automatically
- [ ] Live paid-cancellation end-to-end verification blocked: requesting user's history contains no eligible paid booking; no real customer booking cancelled or synthetic financial records added

## Member booking timezone display (approved)
- [x] Resolve each member booking's timezone from its bay calendar without exposing calendar identifiers
- [x] Align desktop, mobile and CSV dates/times and timezone labels; leave booking instants and cancellation rules unchanged
- [x] 106 files / 894 tests passed; preview build OK; signed-in real-history desktop/mobile and CSV verified under Korea device timezone without overflow or runtime errors; Russell's exact noon–2PM instants covered by regression

## Users report alignment (approved)
- [x] Align Visits and personal net spend with explicit date bounds; default to all activity, with matching sorting and export
- [x] Use the top-level city as the only directory location selector; preserve authorized customer access and account-wide balances
- [x] Distinguish membership type from customer status; unify next-booking display and clarify booking-history revenue
- [x] Focused and full regressions: 105 files / 884 tests passed; preview build OK
- [ ] Authorized Users visual/end-to-end verification blocked: requesting-user session shows Access Denied; no privileges changed

## Customer Finance correction (approved)
- [x] Show invoices and credit notes only; retain separate advance history and shared lifetime spend
- [x] Restore Rohan's ₹25,000 Birdie invoice …/1582 dated 3 November 2026 against the existing payment, without granting hours or posting revenue again; remove recycled number and retain August purchase in notes
- [x] Verify invoice/tax/payment link and unchanged 11 revenue rows totaling ₹40,053.76 and 25 purchased / 15.75 used hours; 103 files / 874 tests pass
- [ ] Authorized Finance screen verification: requesting user's signed-in session still shows Access Denied; no privileges changed

## Users totals audit (approved)
- [x] Audit Zaheen's visits and all invoice/payment attribution: 11 paid bookings; 818 issued invoices all linked with matching amounts/dates; five orphan manual-revenue entries and eight partial/unpaid invoices identified, not changed
- [x] Replace directory period visits/spend with total columns and aligned sorting; recognize paid booking revenue/invoice evidence and invoice/hours customer ownership without double-counting
- [x] Establish Rohan Pada's earliest 25-hour purchase: 2 August 2026, 13:04 IST; exact tier assignment and initial payment remain unsupported by retained records
- [x] Run regressions: 102 files / 869 tests passed; live evidence confirms 11 Zaheen visits; preview build OK
- [ ] Staff-screen verification: requesting-user session still shows Access Denied; no privileges changed
- [ ] Historical finance exception resolution: Rohan's ₹25,000 Birdie invoice restored; remaining four invoice-less entries require source confirmation

## Actionable dashboard (approved)
- [x] Replace Top Members with short renewal and inactive-repeat customer views using shared authorized reporting
- [x] Mark evidenced first visits at the booking's location; preserve unknown guest history as unknown
- [x] Link customer rows to Member360 and the existing full reports; leave booking/payment workflows unchanged
- [x] Run rule and navigation regressions, including city boundaries and unknown/ambiguous guest history: 102 files / 860 tests passed; preview build OK
- [ ] Verify authorized desktop/mobile dashboard, first-arrival markers and full-report links: requesting-user session still shows Access Denied; no privileges were changed

## CRM Phase 3 — awaiting approval
- [x] Prepare customer notes, assigned follow-ups and due-list proposal without application changes
- [x] Reassess necessity of general notes against the user's priority: essential centre operations and staff ease of use, without bells and whistles
- [ ] Agree whether a minimal follow-up list solves an actual staff need before implementation; the earlier notes proposal is not approved

## All Users action visibility (approved column-only change)
- [x] Review the existing three-dot menu, hours/points actions and advance deposit entry
- [x] Confirm with user that actions exist off-screen; recommend column reorganization rather than rebuilding workflows
- [x] Move Actions beside User; pin both columns while scrolling; keep menus, filters, exports and handlers unchanged
- [x] Run focused customer regressions: 10 tests passed; preview build OK
- [ ] Verify menu visually with authorized admin access: requesting-user session still shows Access Denied

## CRM execution planning
- [x] Tighten the proposed CRM plan around the smallest reportable release and present it for approval

## CRM reporting foundation (approved Phases 1 and 2)
- [x] Audit online-customer coverage without historical writes: all 211 completed online guest bookings have explicit payment-order/booking/profile links; seven email mismatches are not missing customers
- [x] Inspect deployed account-claim behavior and test dual-key reporting continuity; actual signup/duplicate-merge end-to-end remains unverified
- [x] Add authorized shared customer summaries and strict location filtering
- [x] Add directory presets, period filters and complete safe exports; align Member360/Finance summaries
- [x] Run rule/regression tests: 101 files / 852 tests passed; preview build OK; live non-admin RPC denies with 403
- [ ] Verify authorized admin/city-admin reporting and real account-claim end-to-end: available requesting-user session has neither role; browser correctly shows Access Denied
- [x] Stop before follow-up workflows, booking-source writes and historical identity repairs; no missing online-guest customer links found

## Corporate multi-account registration and booking
- [ ] Add secure memberships, atomic registration/assignment, and explicit session attribution
- [ ] Convert registration, member management, booking choice, monthly billing and calendar labels
- [ ] Verify legacy attribution, account-claim compatibility and city permissions
- [ ] Run focused/full tests and verify authorized admin end-to-end flow

## Auditor-focused GSTR-1 export
- [x] Verify current official HSN/report requirements and document supported scope
- [x] Consolidate HSN by supply type, code, rate and UQC; add signed invoice-line breakdown
- [x] Add review exceptions and reconciliation without changing historical invoices; correct B2CL routing and recorded document ranges
- [x] Cover grouping, discounts, credits, missing metadata and workbook integration; full regression: 97 files / 814 tests, current preview build OK
- [ ] Live financial export verification: blocked because requesting user's available session has no admin/report access; browser correctly denies access
- [ ] Filing readiness: auditor must confirm official HSN descriptions, historical goods UQC, turnover digit requirements and applicability of unmodelled return sections listed in Filing Notes; source data is unavailable and must not be invented

## Pass 3 — refunds & cancellations (done)
- [x] `record_refund` RPC: negative amounts, source_ref idempotency, over-refund guard, inherits city/currency/product/customer
- [x] Insert trigger: refunds must be negative, sales may not be
- [x] Stop writing zero-value refund revenue rows (hours-only cancellations)
- [x] Backfill: 22 positive refunds flipped negative, 154 zero-value refund rows removed, city/month nets unchanged
- [x] Unify member + admin cancellation disposition logic (one shared routine, errors surfaced)
- [x] Credit note + advance written together; store credit refused for guest sales (no account)
- [x] Invoice cancellation reverses the linked revenue, dated to the credit note
- [x] Reports: signed refunds in summary, dashboard, P&L, revenue list
- [x] Tests: RPC contract, shared writer, cancellation paths, invoice cancellation, report arithmetic

## City guardrail (done)
- [x] `record_revenue` resolves the city from the booking/bay, then the member's preferred city, and refuses a paid sale if it still can't
- [x] Table trigger blocks any non-zero row with a blank city (last defence, zero-value rows unaffected)
- [x] 11 legacy zero-value blank-city rows deleted; 0 remain
- [x] Tests: writer + trigger contract, live rejection/recovery checks

## Pass 4 — product & tax-code stamping (done)
- [x] HSN/SAC codes trimmed on products and invoice lines; a normaliser keeps them clean (no more " 999652" phantom GSTR-1 row)
- [x] One shared resolver decides which product a sale was for (metadata → bay pricing → hour package → league → itemised invoice)
- [x] Revenue rows stamped with the product on insert and when a booking/hours link appears later
- [x] Invoice lines inherit HSN/SAC and item type from their product
- [x] New taxable products must carry a code; an existing code cannot be cleared (form check + database guard)
- [x] Manual invoice refuses to save a taxable line with no code
- [x] Backfill: sales without a product 649 → 42, uncoded invoice lines 390 → 231 (only 26 of them taxable); amounts, cities and dates untouched
- [x] Tests: pure tax-code helpers, migration contract (resolver, triggers, backfill, revokes)

## August 2026 code fill — Bengaluru only (done)
- [x] Bengaluru is the only GST-registered city and August is the only unfiled GSTR-1, so the fill is scoped to that city and month
- [x] Re-runnable, date + city scoped `backfill_invoice_line_tax_codes(from, to, city)` — codes only, never amounts/dates/numbers
- [x] "500 coaching" catalogue item given the standard coaching code; its Bengaluru August line filled
- [x] Chennai lines that were briefly filled have been reverted (not GST registered)
- [x] Bengaluru August: 0 of 48 invoice lines now missing a code
- [x] Tests: scope, idempotency, code-only guarantee, browser revoke

## Later
- [ ] 124 catalogue items still have no HSN/SAC (all zero-rated bar one) — codes need to be confirmed per item, not guessed
- [ ] Chennai historical lines left uncoded on purpose (city not GST registered)
- [ ] 3 hour packages have no linked catalogue item, so those purchases stay untagged
- [ ] Decision needed: should coaching be taxed at 18%?


- [x] Sales by SKU report (category + vendor drill-down, complete CSV export)
- [x] products.vendor_id (optional, physical products only)
- [ ] CRM features derived from the same revenue ledger (later)

## Gateway credential isolation (in progress)
- [x] Deploy authenticated server-only gateway status and credential-management operation
- [x] Move platform, city, and QC admin payment screens to the server-only operation
- [x] Regression-test role boundaries, secret-free responses, sanitized errors, and unchanged live/test settings
- [x] Re-authorize the target gateway scope on every update before blank-retain credential merging
- [x] Treat omitted is_test_mode as unchanged; only an explicitly supplied boolean may change it
- [ ] Verify preview admin flows; available test account is not an admin; await authorized platform/city/QC accounts and owner-led real-user live payment and webhook verification
- [x] Isolated revocation: all direct payment_gateways privileges removed from anon and authenticated; direct reads return 401/403
- [ ] Separately isolate admin_config.admin_password after its replacement path is verified

## Reconciliation endpoint authentication (in progress)
- [ ] Require a dedicated shared-secret header before any payment reconciliation logic runs
- [ ] Update both active five-minute production schedules to send the secret
- [ ] Add CI-suite regression tests for missing, incorrect, and valid authentication
- [ ] Verify deployed missing/wrong-secret calls return 401 and authenticated cron calls succeed
- [ ] Follow-up decision: keep or consolidate the duplicate cron jobs `reconcile-pending-payments-every-5-min` and `reconcile-pending-payments-every-5min` after stability is confirmed

## Password reset abuse protection (approved)
- [x] Use `pg_advisory_xact_lock` inside the atomic limiter function transaction; never use session-scoped `pg_advisory_lock`
- [ ] Reuse only the restored `rate_limit_attempts` table for hashed-email cooldown and hashed-IP limiting
- [ ] Suppress reset emails for OAuth-only accounts, preserve uniform HTTP 200 success responses, redact logs, and allowlist redirects
- [ ] Add and run the six approved regression cases, then run the full test suite
- [ ] Deploy the database function and password-reset endpoint, then verify no `anon` or `authenticated` table/function grant exists
- [x] Restore the originally designed `rate_limit_attempts` table in production with service-only access

## Razorpay webhook dead writes
- [x] Remove the four dead `orders`/`bookings` payment-column update attempts
- [x] Log errors returned by every remaining database update in the webhook
- [x] Run the full regression suite and report the pass count (88 files, 756 tests)

## GitHub Actions CI and migration drift detection
- [ ] Before creating any production connection secret, identify whether a dedicated read-only migration-ledger role already exists
- [ ] If absent, report the proposed role and exact minimal grants before making database or workflow changes
- [x] Existing credential-free workflow runs tests and production compilation on pushes/pull requests to main
- [ ] Verify real GitHub runs and required `Test and build` merge check; Hari's GitHub API returns no accessible repositories, so provider-side enforcement is unverified
- [ ] Add the separate scheduled read-only migration-ledger comparison only after the restricted role is approved

## Product vendor persistence
- [x] Review the proposed vendor persistence and CSV design for clean, scalable architecture
- [x] Expose the existing product vendor link through the safe catalogue view without adding a table
- [x] Preserve the vendor through save, refresh, reopen, and resave
- [x] Display the saved vendor in product rows
- [x] Export vendor ID/name and safely resolve CSV imports by ID or exact name and city
- [x] Add view, form-persistence, ambiguity, and CSV round-trip regression coverage

## Members consolidation and Member360 (done)
- [x] Merge Members into All Users with URL-backed type filtering and compatibility redirects
- [x] Consolidate hours adjustment/history while preserving offline revenue recording
- [x] Add the authorized, dual-key Member360 page using existing data only
- [x] Add regression coverage and mobile-layout safeguards (91 files, 778 tests; authenticated preview access correctly denied for the available non-admin account)

## Training and self-directed logs (done)
- [x] Add explicit self-directed/coach-directed session classification and immutable ownership
- [x] Enforce private self-directed access while preserving coach, student, and city-admin rules
- [x] Add `/training` routes, Training labels, My Training, Coach Sessions, and completed-log flow
- [x] Suppress coaching notifications and all billing/booking effects for self-directed logs
- [x] Add regression coverage to the existing `npm test` CI command and confirm the test total increases
- [x] Run the full suite, production build, and mobile/authenticated browser verification (93 files, 783 tests)

## Training audit corrections (done)
- [x] Complete the visible Training rename and correct the audited security, validation, error-state, testing, and documentation gaps
- [x] Keep coaches in their existing student workspace; do not add My Training or Start Training to the coach experience
- [x] Deny coach accounts at `/training`, `/training/start`, and the underlying self-directed database operation; verified with a real coach account
- [x] Verify production trusted snapshots against an active focus/drill using an isolated QA account, then delete the QA record

## Auto-gift endpoint authorization (complete)
- [x] Derive the gift recipient only from a validated signed-in user session
- [x] Reject missing, anonymous, invalid, service-role, and other non-user tokens before privileged database access
- [x] Key both rule-limit checks and gift/notification writes from the same validated user ID
- [x] Test anonymous denial, privileged-token denial, forged-user denial, and the legitimate sign-in path
- [x] Deploy, run the full regression suite and build, then confirm resolution with a fresh security scan

## Quick Competition entry ownership (approved scope)
- [x] Reconfirm the live `qc_entries` row count (0 rows); no legacy-row transition is required
- [x] Replace editable-phone ownership with validated authenticated user identity
- [x] Add a hashed, high-entropy guest claim flow with no direct guest table access
- [x] Secure create, retry, payment verification, and status retrieval without changing payment accounting
- [x] Test cross-user phone impersonation, own-entry access, and cross-guest isolation
- [x] Deploy, verify production policies/grants and isolated QA paths, then run full regression/build/security scan

## All Users column sorting (approved)
- [x] Add whitelisted server-side sorting (_sort/_dir) to the shared customer report; unknown values last, name tiebreaker, invalid keys rejected
- [x] Make every Users table column except Actions clickable with direction indicators; export follows the same ordering
- [x] Run rule and regression tests: 102 files / 865 tests passed; preview build OK
- [ ] Verify sorting visually with authorized admin access: requesting-user session still shows Access Denied
- [answered] Q: current payment hold — none today

## App calendar as booking record of truth (approved plan)
- [x] 1. Bay types + Bunker hours settings + bay-type pricing (database, admin screens, all booking screens)
- [x] 2. App availability, 10-min payment holds, auto bay choice by type; checkout closes at 10 min; late payment books if free, else refunds
- [x] 3. Staff Day View (all bays) with block-outs
- [x] 4. "Not on Google yet" markers with retry; per-city switch in Locations
- [ ] Publish the site (pricing screen on live site needs it)
- [ ] Gurugram go-live: Bunker/Standard prices, payment account, invoice/GST profile (owner to supply), then switch on app calendar
- [ ] Chennai/Bengaluru: re-enter Google-only blocks as app block-outs, then switch each city
- [ ] Visual check of Day View with a staff account (current preview account has no staff access)

## Adjust Hours dialog is hours-only (approved)
- [x] Remove Paid By and Amount Collected from the Adjust Hours dialog; Add Hours confirms on hours + reason + note
- [x] Drop the now-unreachable offline hours-sale ledger write from that dialog (members buy hours by gateway; cash sales go through Finance)
- [x] Tests: dialog render guard + revenue single-writer rule; 119 files / 1033 tests passed; build OK
- [ ] Visual check in the live Users screen with an admin account (minted preview session is not an admin)

## Simple age declaration and parental consent (approved 27 November)
- [x] One post-sign-in age/terms step for email, Google and Apple; email sign-up no longer asks for birth date
- [x] Reuse parent approval page with expiring single-use links, reliable email outcomes and resend limits
- [x] Protect consent records and block incomplete member writes without changing guests, staff or paid recovery
- [x] Run focused and full regressions, then exercise adult and parent-approval flows; 136 app files / 1,202 tests and 36 server tests passed
- [ ] Real parent-inbox delivery remains unverified; the provider correctly rejected the temporary example.com address and the UI reported the failure honestly

## Booking headcounts (approved 30 November)
- [x] Persist headcounts through customer/staff bookings and all payment recovery paths; preserve backward-compatible missing values
- [x] Align Google descriptions, participant add-ons, dashboard and staff views without guessing legacy group sizes
- [x] Full regressions: 139 files / 1,225 tests passed; real four-person test booking reads back through staff UI and Google, add-on makes five then cancellation restores four; dashboard and mobile checked; test calendar entries removed
- [x] Deploy six affected functions; correct 92 historical Couple/Group Google entries, including Anita and Toshinori; preserve contacts, amounts and event times
- [ ] Historical booking 486a801f-1253-4a44-85fa-92c800482baf has a missing Google event (404); left untouched rather than recreating a past booking
- [ ] Publish updated staff/member screens when owner requests publishing; existing live requests remain compatible

## Consistent GST reporting (approved 29 November)
- [x] Shared read-only recorded-tax projection for admin revenue, breakdowns and customer spend; disclose missing tax evidence and exclude non-money hours usage from exceptions
- [x] Align dashboard, Revenue, P&L, customer summaries/sorting/exports, booking revenue and catalogue selling values; retain gross member payments/documents/balances
- [x] Test mixed GST, refunds, memberships, dates, identity and city scope; 138 files / 1,213 tests passed, signed-in dashboard/Revenue/P&L/Finance/CSV verified and mobile checked
- [ ] Expense/cost GST recoverability requires owner's answer; keep recorded costs and label profit/margins provisional until confirmed
- [ ] Publish matching report labels when owner requests publishing; reporting database calculations already applied

## League registration emails (approved 30 November)
- [x] Correct captain/admin paid totals using recorded GST; add durable event/template/recipient claims across paid, free and managed registration emails
- [x] Full regressions: 140 files / 1,236 tests passed; actual captain/admin templates rendered on desktop/mobile; live concurrent current/legacy calls deduplicated without sending new notices
- [x] Deploy email sender, league service, Razorpay webhook and payment reconciler; existing payments and original notices unchanged
