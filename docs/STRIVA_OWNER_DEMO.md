# STRIVA V2 gym owner demo

Open the local preview and sign in as `staff@example.test` using `local-test-password`. Select **Forge Floor Gym** from the gym switcher if the preview opens in **Tempo Club**. Everything in this demo is fictional and editable. [Open the owner dashboard](http://127.0.0.1:5290/owner/dashboard)

## Presentation walkthrough

1. **Overview** shows the member count, today's attendance and outstanding fees. Switch to Tempo Club to show that each gym has its own records.
2. **Members** lets the owner add and edit a member, set a renewal date, and preview and confirm a CSV import. Open Ankita Sen's profile to show the existing workout plan or write a new diet plan.
3. **Attendance** lets the owner search for a member and record check-in and check-out. Ankita has a seeded visit. Use another member for a fresh check-in.
4. **Trainers** shows active assignments. Assign or unassign a member and open the trainer roster to see the change.
5. **Fees** lets the owner record a fee due, record an offline payment, and correct it. Karan Patel has a seeded fee due. Use **Analytics** to export the gym's records as CSV.
6. **Staff** shows active access and pending invitations. Create a trainer invitation for `trainer.invite@example.test`, copy the link, and open it in a separate browser profile or private window. Sign in there with `local-test-password` and accept the invitation. Assign a member from the owner workspace, then refresh the trainer workspace to show the assigned roster. Revoke the trainer from **Staff** to end access and active assignments for this gym.

For a shorter demonstration, sign in as `trainer.asha@example.test` with the same local password to show an existing trainer's assigned-member view. Invite links are copied and shared by the owner. Acceptance requires a verified staff account matching the invitation email. The demo already has a verified trainer account for that step.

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

The preview uses the local database `striva_owner_demo_20261208` and a separate signing key. Its gateway is bound to loopback on port 5290. The reset checks both the database marker and the stored archive before replacing the database. Keep the named local database container and its seeded archive for this reset.

## Staff access API

| Endpoint | Access and result |
| --- | --- |
| `GET /api/v1/organizations/current/staff/access` | An active owner reads staff and unexpired pending trainer invitations for the verified gym. The response omits invitation secrets. |
| `POST /api/v1/organizations/current/staff/invitations` | An active owner supplies `email`. A successful response returns the one-time token, invitation ID, and expiration. |
| `POST /api/v1/organizations/invitations/accept-trainer` | A signed-in account supplies `token`. The server checks that the verified email matches and returns `organizationId` on success. Acceptance activates the trainer's gym membership. |
| `POST /api/v1/organizations/current/staff/:userId/revoke-access` | An active owner revokes a trainer in the verified gym and receives `endedAssignments`. The trainer's login and other gym memberships are preserved. |

The database stores an invitation digest, validates the owner or recipient within each operation, and records an audit entry for each successful change. Invitations expire after seven days. The local demo exercises these endpoints with real Supabase Auth, the STRIVA Express API and the compiled frontend.
