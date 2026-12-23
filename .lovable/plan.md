# One clean member record

## Goal
Make Member360 the single staff-facing member page, reuse existing management tools, and correct “Member since” without changing historical billing, with a separate audited correction for purchased membership validity.

## 1. One entry point
- Replace the separate “Member360” and “View Profile” menu entries with **View Member**, opening the existing Member360 page.
- Keep useful quick actions in the customer list, including Edit Profile, Adjust Hours, Finance and access management. Consolidation must not remove existing capabilities.
- Keep the existing Member360 address so saved links continue to work.

## 2. A simple page layout
Keep the existing page and cards, rather than introducing a new dashboard or tab system.

```text
Member name                 Edit Profile · Finance
Member summary: visits, spending, next booking

Profile: contact, category, city, Joined, Member since, account linked
Memberships and hours
Documents
Bookings
Coaching: assigned coach and existing history
Corporate membership / billing assignment
Access: roles, assigned locations, extended-hours access
Other existing activity, when relevant
```
- Reuse the current profile editor for **Edit Profile** from either screen.
- Include a compact **Finance** action opening the existing customer Finance dialog, retaining invoice documents, cash balance, manual cash credit and refund tools. Do not copy its financial logic into Member360 or duplicate booking history there.
- Reuse the current coach and corporate assignment controls, without copying their save logic.
- Show access information compactly; use the existing access-management dialog for authorized changes rather than creating a second role editor.
- Preserve all roles, including Coach, assigned locations, profile-only/account-linked status and extended-hours status. Retain the existing extended-hours action; account creation and profile-only customers must not be confused with paid membership.
- Keep category display tied to configurable categories and preserve existing category assignment controls. Do not introduce another category-management screen.
- Retain documents, membership cancellation, histories, conditional activity sections and rewards visibility rules.
- Avoid repeating the same contact details or hours totals in multiple cards. Keep membership sale details separate from the current hours balance.
- Keep the page usable on phones, with compact actions and the existing scrollable editing dialogs.

## 3. Correct “Member since”
**Joined** and **Member since** must remain distinct:
- **Joined:** when the profile was created; read-only.
- **Member since:** when the person first became a member; not the date staff entered a record.

Use this order for Member since:
1. A staff-confirmed date, when entered.
2. Otherwise, the earliest date across started membership records and legacy hours purchases, so a newer sale cannot overwrite an older joining date. Exclude voided sales and future membership starts. A subsequently cancelled membership still counts as historical membership.
3. Otherwise, show “Not recorded”. Never infer it from category, cash credit or profile creation.

Add an optional **Member since** date to the shared Edit Profile form, with brief guidance that it corrects original joining history only and that purchased plans use Edit dates under Memberships. Authorized staff can enter or correct a historical date for Founder and other categories. Clearing the correction returns to the recorded-history calculation.
- Accept valid dates no later than today; preserve calendar dates without device-timezone shifts. Display the calculated date when no correction is entered, so staff understand what clearing the field does.
- Member since is lifetime history, independent of the selected reporting city/date range. Continue to apply existing permissions to the records used to calculate it.

Do not edit a membership’s actual term merely to correct this display. Provide a separate **Edit dates** action for active memberships: authorized city staff enter a start date, whole-month validity and required reason; the server checks expected old dates, recalculates the inclusive end date and records before/after values in an audit history. Revenue recognition follows the corrected term, including a start backdated before its sale. Apply the centre’s existing hour-expiry setting if the corrected end is already past; never restore previously closed hours. Sale amount, invoice, payment and GST stay unchanged.

## 4. Safe reuse and minimal technical debt
- Extract the existing profile form and its save operation into shared units used by All Users and Member360. Do not maintain two implementations.
- Reuse the existing coach, corporate and access controls and their permission checks.
- Load current member details and balances using the existing authorized sources, resolving both profile and sign-in identities.
- Share the membership-date calculation in one small tested helper. Reuse the membership read for both the date and membership card where practical.
- Add only one nullable profile field for the staff-confirmed membership date and one audit table for explicit plan-date corrections. No new membership ledger, wallet or general-purpose settings framework.
- Verify existing profile-write permissions before the field is added; enforce authorized staff/city access to date corrections and prevent members from changing it themselves. Do not broaden unrelated profile access.
- Refresh the member page and customer list after successful saves; never show success for a rejected or unsaved update.
- Preserve the originating list's city, search, filters and page when returning from View Member; retain direct links from dashboard and search results. Do not default every return to the members-only list.
- Retain full histories through existing history tools rather than loading all activity merely to show a few preview rows. Use bounded or paged reads and explicit loading/error states for newly touched sections.
- Remove the old View Profile popup only after its management capabilities are available in the consolidated page and all callers are updated.

## 5. Checks before completion
- Staff can open View Member, edit a profile and see the updated details in both the page and list.
- Coach, corporate assignment, access management, documents and histories remain reachable with their existing permissions.
- Verify Finance, manual cash credit, extended-hours controls, profile-only customers, Coach roles, configurable categories and return-to-list filters. Existing Delete User, points actions and other list actions remain untouched; this is not a customer-menu redesign.
- Member since covers Founder/manual dates, recorded membership starts, legacy purchases, future/voided sales, cancelled historical memberships and missing history.
- Changing Member since alone does not change invoices, membership validity, revenue, cash balances or hours. Explicit plan-date correction updates recognition, requires staff authorization and an audit reason, and never restores closed hours.
- Site staff cannot edit members outside their permitted locations; members cannot change the staff-confirmed date.
- Desktop and phone checks, focused tests and the latest application checks pass.

## Out of scope
No automatic Founder cash credit, historical financial backfill, new CRM fields, redesigned invoice flow or automatic changes to existing membership terms.

## Audit and implementation verification
The plan was checked against View Profile, Member360, the customer-list actions, profile editor, Finance dialog, coach/corporate assignment tools, access dialog and membership reader. It now explicitly preserves all information and actions found in those screens.

Before implementation, verify live profile columns and write policies and the authorized membership/history reads. This review inspected code, not this customer's live membership rows; do not infer the reason for an individual missing date or backfill customer records automatically.

## Approval
Approval covers the consolidation, the optional staff-confirmed Member since date and the separate audited plan-date correction described above.
