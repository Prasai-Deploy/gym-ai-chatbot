# STRIVA V2 architecture

## Staff application

The React/Vite application serves the staff sign-in and workspace. Supabase Auth verifies identity. The Express API resolves the workspace from active organization membership, direct ownership, or the trusted platform role in Auth app metadata. Tenant selectors identify a requested organization and the server authorizes that organization before use.

| Role | Application access |
| --- | --- |
| Organization owner | Gym overview, member records, attendance, trainer assignments, member plans, manual dues, exports, notifications, and operational analytics. Direct gym ownership independently grants access. |
| Trainer | The signed-in trainer’s active assignments and plans for their actively assigned members in the selected gym. |
| Platform super admin | Gym directory, gym setup and initial owner assignment, and scoped gym operations allowed by the staff API. |
| Member | A managed gym record. Existing Auth and profile records are preserved. |

The workspace opens a verified gym based on a staff member’s selection or the server’s default. Switching gyms opens a fresh workspace and changes the role and records to match. Staff sign in with email and password and can request password recovery. The application has no self-service registration page. A valid Auth account alone confers no gym staff access.

## Reusable modules

- Organizations, member profiles and membership records, trainer assignments, attendance, notifications, and operational analytics remain in their existing backend domains.
- Exercise catalogs, workout persistence and validation, nutrition records, and progress calculations remain available for later reuse. Public consumer routes are retired.
- Financial repositories, provider references, and historical ledger data remain preserved. Checkout, subscription routes, financial reports, and provider webhooks are retired in the running application. Protected legacy server code and its dependencies remain outside the active entry point.

## Database dependencies

The gym migrations add tenant-scoped directory and plan-ledger functions, authorization policies, accountless member onboarding, manual fees, export functions, staff-authored member plans, and platform provisioning functions. Staff use the Auth UUID. Members use the gym membership UUID, including members without an Auth account. [Gym backend rollout checklist](reports/GYM-SAAS-DATABASE-READINESS.md)

Historical AI data is still represented by `ai_memory`, `recommendations`, `ai_conversations`, `ai_messages`, `ai_tool_executions`, `ai_agent_memories`, `ai_usage_analytics`, and `ai_consumer_quotas`. Conversation messages and tool execution records reference conversations. Memory and usage records can reference users and organizations. The historical quota RPC and browser-write boundary migration still reference AI tables. Migrations that introduce intelligence tables also contain fitness data models such as recovery logs, goals, and nutrition. Before proposing any future retirement, review installed foreign keys, functions, policies, grants, and retention requirements in an authorized environment.

Express verifies the authenticated staff role and gym selection. Supabase enforces grants, row-level security, and the member and assignment boundaries used by the staff plan functions. The checked-in migration history requires a compatible database baseline. [Rollout and verification status](STRIVA_V2_ROADMAP.md)
