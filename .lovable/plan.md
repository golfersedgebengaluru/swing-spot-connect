# Renew Birdie membership online

## What you'll see
A **Renew Birdie membership** button next to the member's membership on their profile.
Clicking it opens the existing payment window. When payment succeeds, the member gets
25 hours credited once and an invoice - the same outcome the old flow produced.

## What I found
- The online purchase flow still exists and works: all 11 completed purchases credited
  hours, recorded revenue and produced an invoice whose total matched the amount paid.
- The button was removed from the member dashboard on 22 December and nothing replaced it.
- The Birdie package (25 hours, Rs 30,000, active) has **no membership validity** set, so
  completion adds hours but never records a dated membership term. The memberships table
  is empty for that reason.
- The purchase confirmation verifies the payment against the city's *currently active*
  Razorpay account instead of the account recorded for that purchase.

## Changes
1. **Renewal button** on the member's profile membership card, for Birdie members.
   Uses the city's configured Birdie package and the existing checkout path - no new
   payment code.
2. **Dated membership term** - set the Birdie package's validity so a successful renewal
   also records a "valid until" date, and link the package to its catalogue product so
   revenue and the invoice attribute to the right item.
3. **Correct payment account** - the confirmation uses the gateway recorded on the
   purchase, matching the shared finalizer used by the webhook and the recovery job.
4. **Recovery** - abandoned payment windows stay handled by the existing reconciliation
   schedule; the completion function already prevents double crediting.

## Unchanged
Prices, GST treatment, offline membership sales, bay booking checkout, email and WhatsApp
notifications. No new table, function or schedule.

## Verification
- Focused tests: the button shows for Birdie members; the order uses the configured
  package; a verified payment credits hours once, records the term and creates an invoice;
  the confirmation uses the recorded account.
- Signed-in browser check of the profile and the renewal action.
- Full test suite and build.

## Needs your answer
- Renewal validity in months.
- Whether a renewal should also record a dated membership term.
