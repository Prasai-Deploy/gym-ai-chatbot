# STRIVA V2 gym owner demo

Open the local preview and sign in as `staff@example.test` using `local-test-password`. Select **Forge Floor Gym** from the gym switcher if the preview opens in **Tempo Club**. Everything in this demo is fictional and editable. [Open the owner dashboard](http://127.0.0.1:5290/owner/dashboard)

## Presentation walkthrough

1. **Overview** shows the member count, today's attendance and outstanding fees. Switch to Tempo Club to show that each gym has its own records.
2. **Members** lets the owner add and edit a member, set a renewal date, and preview and confirm a CSV import. Open Ankita Sen's profile to show the existing workout plan or write a new diet plan.
3. **Attendance** lets the owner search for a member and record check-in and check-out. Ankita has a seeded visit. Use another member for a fresh check-in.
4. **Trainers** shows active assignments. Assign or unassign a member and open the trainer roster to see the change.
5. **Fees** lets the owner record a fee due, record an offline payment, and correct it. Karan Patel has a seeded fee due. Use **Analytics** to export the gym's records as CSV.
6. Open a member’s profile and find **Member access**. Save a demo email on the record, generate a code, and copy the member ID and code.
7. In a separate browser profile, open [Activate membership](http://127.0.0.1:5290/member/activate). Sign in as a verified fictional account with the email saved on the record, enter the ID and code, and open **Membership**, **Fees**, **Attendance**, and **Plans**. Return to the owner profile and revoke access. The member’s next request for that gym is denied.

The isolated demo also supports an automated walkthrough with `node backend/scripts/owner-demo-data.mjs --verify` and its local Auth and REST keys. The rehearsal creates fictional records and prints the activated demo member email. Use the local demo password for that account.

Example CSV to save as `demo-members.csv` and upload during the walkthrough.

```csv
name,email,status
Maya Kulkarni,maya@example.test,active
Arjun Desai,arjun@example.test,active
```

## Reset between presentations

From the repository root, run the command below while Docker Desktop and the local STRIVA stack are running. It replaces the isolated demo database with the seeded snapshot and restarts its Auth and REST services. After reset, use a fresh browser session or sign out and back in. All changes made during the demo are discarded by the reset.

```powershell
pwsh -NoProfile -File backend/scripts/reset-owner-demo.ps1 -ConfirmReset
```

The preview uses the local database `striva_owner_demo_20261208` and a separate signing key. Its gateway is bound to loopback on port 5290. The reset checks both the database marker and the stored archive before replacing the database, then applies the member portal migration if needed. Keep the named local database container and its seeded archive for this reset.

## Gym and member API

| Endpoint | Access and result |
| --- | --- |
| `GET /api/v1/organizations/current/staff/access` | An active owner reads the staff directory for the verified gym. |
| `POST /api/v1/organizations/current/staff/:userId/revoke-access` | An active owner deactivates a trainer in the verified gym and receives `endedAssignments`. |
| `POST /api/v1/organizations/current/members/:memberId/portal-access` | An active owner issues a short-lived code for the gym member. |
| `POST /api/v1/member/activate` | A verified member exchanges their gym member ID and code for access. |
| `GET /api/v1/member/gyms` | A member reads their activated gym choices. |

The database stores a digest of each activation code and records audit entries for issuance, activation, and revocation. Codes expire after seven days. The local demo uses real Supabase Auth, the STRIVA Express API, and the compiled frontend.
