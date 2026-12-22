# One clean member record

## Goal
Make Member360 the single staff-facing member page, reuse existing management tools, and correct “Member since” without changing historical billing or membership terms.

## 1. One entry point
- Replace the separate “Member360” and “View Profile” menu entries with **View Member**, opening the existing Member360 page.
- Keep useful quick actions in the customer list, including Edit Profile, Adjust Hours, Finance and access management. Consolidation must not remove existing capabilities.
- Keep the existing Member360 address so saved links continue to work.

## 2. A simple page layout
Keep the existing page and cards, rather than introducing a new dashboard or tab system.

```text
Member name                          Edit Profile
Member summary: visits, spending, next booking

Profile: contact, category, city, Joined, Member since
Memberships and hours
Documents
Bookings
Coaching: assigned coach and existing history
Corporate membership / billing assignment
Access: roles, assigned locations, extended-hours access
Other existing activity, when relevant
```
- Reuse the current profile editor for **Edit Profile** from either screen.
- Reuse the current coach and corporate assignment controls, without copying their save logic.
- Show access information compactly; use the existing access-management dialog for authorized changes rather than creating a second role editor.
- Retain documents, membership cancellation, histories, conditional activity sections and rewards visibility rules.
- Avoid repeating the same contact details or hours totals in multiple cards. Keep membership sale details separate from the current hours balance.
- Keep the page usable on phones, with compact actions and the existing scrollable editing dialogs.

## 3. Correct “Member since”
**Joined** and **Member since** must remain distinct:
- **Joined:** when the profile was created; read-only.
- **Member since:** when the person first became a member; not the date staff entered a record.

Use this order for Member since:
1. A staff-confirmed date, when entered.
2. Otherwise, the earliest started membership’s start date, excluding voided sales and future starts. A subsequently cancelled membership still counts as historical membership.
3. Otherwise, the earliest legacy hours-purchase date, preserving useful older history.
4. Otherwise, show “Not recorded”. Never infer it from category, cash credit or profile creation.

Add an optional **Member since** date to the shared Edit Profile form, with brief guidance: “Original membership joining date; does not change billing or plan validity.” Authorized staff can enter or correct a historical date for Founder and other categories. Clearing the correction returns to the recorded-history calculation.

Do not edit a membership’s actual term merely to correct this display. Existing invoice start-date and duration handling stays unchanged.

## 4. Safe reuse and minimal technical debt
- Extract the existing profile form and its save operation into shared units used by All Users and Member360. Do not maintain two implementations.
- Reuse the existing coach, corporate and access controls and their permission checks.
- Load current member details and balances using the existing authorized sources, resolving both profile and sign-in identities.
- Share the membership-date calculation in one small tested helper. Reuse the membership read for both the date and membership card where practical.
- Add only one nullable profile field for the staff-confirmed membership date. No new membership table, wallet or general-purpose settings framework.
- Verify existing profile-write permissions before the field is added; enforce authorized staff/city access to date corrections and prevent members from changing it themselves. Do not broaden unrelated profile access.
- Refresh the member page and customer list after successful saves; never show success for a rejected or unsaved update.
- Remove the old View Profile popup only after its management capabilities are available in the consolidated page and all callers are updated.

## 5. Checks before completion
- Staff can open View Member, edit a profile and see the updated details in both the page and list.
- Coach, corporate assignment, access management, documents and histories remain reachable with their existing permissions.
- Member since covers Founder/manual dates, recorded membership starts, legacy purchases, future/voided sales, cancelled historical memberships and missing history.
- Changing Member since does not change invoices, membership validity, revenue, cash balances or hours.
- Site staff cannot edit members outside their permitted locations; members cannot change the staff-confirmed date.
- Desktop and phone checks, focused tests and the latest application checks pass.

## Out of scope
No automatic Founder cash credit, historical financial backfill, new CRM fields, redesigned invoice flow or automatic changes to existing membership terms.

## Approval
Approval covers the consolidation and the optional staff-confirmed Member since date described above. No application code or records have been changed for this plan.
