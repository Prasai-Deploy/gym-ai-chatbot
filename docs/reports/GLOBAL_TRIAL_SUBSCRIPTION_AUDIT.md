# STRIVA V2 — Global Launch, 14-Day Trial & Subscription Access Audit

**Document ID:** `GLOBAL_TRIAL_SUBSCRIPTION_AUDIT`  
**Audit Date / Local Timestamp:** October 29, 2026, 14:25 IST  
**Audit Mode:** Read-Only Source & Architecture Audit (Zero Schema Alterations, Zero Deployments)  
**Target Environment:** STRIVA V2 Global Self-Service Consumer Subscription Model  
**Safety Checkpoint Tag:** `v2-pause-resumption-audit` (`199df7e1c72ca7b9b6f2a6635f5bdac0d869b74f`)  
**Audit Outcome:** **SAFE TO PROCEED WITH LOCAL IMPLEMENTATION**  

---

## 1. Executive Summary & Audit Baseline

This audit thoroughly inspects the STRIVA V2 codebase to establish the complete technical baseline for the **Global Launch, 14-Day Trial, and Self-Service Subscription Model**.

### Verified Core Findings:
1. **Additive Schema & Foundation Already Present:**  
   The database foundation for 14-day server-authoritative trials and Razorpay subscriptions was designed and migrated additively in [`backend/supabase/migrations/phase_7b_trial_foundation.sql`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/supabase/migrations/phase_7b_trial_foundation.sql) and hardened in [`backend/supabase/migrations/phase_11_prelaunch_hardening.sql`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/supabase/migrations/phase_11_prelaunch_hardening.sql). The trigger function `public.handle_new_user()` provisions newly created Supabase Auth users with `tier = 'pro'`, `status = 'trialing'`, `provider = 'razorpay'`, and `trial_ends_at = NOW() + INTERVAL '14 days'` using `ON CONFLICT (user_id) DO NOTHING`.
2. **Authoritative Server-Side Decision Point (`EntitlementService`):**  
   The server already possesses a dedicated, purely read-only evaluation engine: [`backend/src/modules/billing/services/EntitlementService.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/modules/billing/services/EntitlementService.ts). It parses database state into discrete entitlement states (`TRIAL`, `ACTIVE`, `GRACE_PERIOD`, `EXPIRED`, `CANCELLED`, `DEMO`) and enforces hard cutoffs when `nowMs >= trialEndMs`.
3. **Backend Middleware Enforcement Active:**  
   Premium consumer domain modules—AI Coach ([`backend/src/modules/ai/routes.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/modules/ai/routes.ts)), Workout ([`backend/src/modules/workout/routes.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/modules/workout/routes.ts)), Nutrition ([`backend/src/modules/nutrition/routes.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/modules/nutrition/routes.ts)), and Progress ([`backend/src/modules/progress/routes.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/modules/progress/routes.ts))—are already guarded by [`requireActiveEntitlement`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/middleware/entitlement.middleware.ts). When expired, they throw `SubscriptionRequiredError` (HTTP 403).
4. **Essential Free Areas Preserved:**  
   Profile, Fitness, Preferences, Settings ([`backend/src/modules/identity/routes.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/modules/identity/routes.ts)), Billing status/checkout ([`backend/src/modules/billing/routes.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/modules/billing/routes.ts)), and Auth signout are protected strictly by `requireAuth` and never block an expired user from managing their profile or purchasing a subscription.
5. **Obsolete B2B Gate Identified & Isolated:**  
   A frontend remnant from the legacy gym approval model was identified in [`src/lib/httpInterceptor.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/src/lib/httpInterceptor.ts#L9-L16) and [`src/pages/MembershipRequired.tsx`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/src/pages/MembershipRequired.tsx#L92-L100). It forcefully redirects users to an obsolete screen stating: *"Your account has not yet been activated by your gym administrator"*. This directly conflicts with the global self-service model and must be remediated.
6. **Razorpay Pricing & Crypto Signatures Verified:**  
   Server-side pricing is strictly hardcoded to ₹799/month and ₹6,999/year in [`backend/src/modules/billing/providers/RazorpayProvider.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/modules/billing/providers/RazorpayProvider.ts#L8-L11). Verification uses HMAC SHA-256 with `crypto.timingSafeEqual`. However, the Razorpay Checkout client-side script (`https://checkout.razorpay.com/v1/checkout.js`) is missing from the frontend asset tree, preventing the client modal from opening unless injected.

---

## 2. Audit of Access, Registration & Membership Model

### 2.1 Registration & Authentication Lifecycle
- **Registration Entry Point:**  
  [**`src/components/Login.tsx`**](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/src/components/Login.tsx#L51-L73) executes `supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: '${window.location.origin}/auth/callback' } })`.  
  *Finding [VERIFIED]:* Any individual with a valid Google account can register or authenticate globally without an invite code or administrator pre-approval.
- **Callback Processing:**  
  [**`src/pages/AuthCallback.tsx`**](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/src/pages/AuthCallback.tsx#L13-L45) captures the session from the URL hash, rehydrates [`AuthContext.tsx`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/src/context/AuthContext.tsx), and navigates to `/v3/dashboard`.
- **Database User Provisioning:**  
  [**`backend/supabase/migrations/phase_11_prelaunch_hardening.sql`**](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/supabase/migrations/phase_11_prelaunch_hardening.sql#L141-L179) defines the canonical `public.handle_new_user()` trigger on `auth.users`:
  ```sql
  INSERT INTO public.profiles (id, email, full_name, avatar_url) ... ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.v2_fitness_profiles (id) VALUES (NEW.id) ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.user_preferences (id) VALUES (NEW.id) ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.member_settings (id) VALUES (NEW.id) ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.subscriptions (
      user_id, tier, interval, status, provider,
      trial_started_at, trial_ends_at, current_period_start, current_period_end, cancel_at_period_end
  ) VALUES (
      NEW.id, 'pro', 'monthly', 'trialing', 'razorpay',
      NOW(), NOW() + INTERVAL '14 days', NOW(), NOW() + INTERVAL '14 days', FALSE
  ) ON CONFLICT (user_id) DO NOTHING;
  ```
  *Finding [VERIFIED]:* Successful registration provisions identity, preferences, and exactly one 14-day trial in `'trialing'` status atomically.

### 2.2 Legacy Gates & Obsolete Restrictions (To Be Removed)
- **`src/lib/httpInterceptor.ts` (Lines 9–16, 36–43):**
  Intercepts any API response error message matching `"Access denied by administrator"`, `"Membership required"`, or `"Inactive member"` and abruptly executes:
  ```ts
  window.location.href = "/membership-required";
  ```
  *Finding [VERIFIED]:* In a global self-service model, an expired trial or missing subscription should render [`SubscriptionRequired.tsx`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/src/design-system/billing/SubscriptionRequired.tsx) or route to `/pricing`. Trapping users on `/membership-required` breaks the self-service checkout flow.
- **`src/pages/MembershipRequired.tsx` (Lines 91–100):**
  Displays: *"Please Join the Gym to Access Your Account. Your account has not yet been activated by your gym administrator."*  
  *Finding [VERIFIED]:* This page is an obsolete artifact of the legacy gym owner approval flow and must be updated to direct users to STRIVA self-service membership plans.

### 2.3 Required Security Controls (To Remain Intact)
- **Verified JWT Authentication ([`backend/src/middleware/auth.middleware.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/middleware/auth.middleware.ts)):**  
  Derives user identity exclusively from Supabase JWT signature (`supabase.auth.getUser(token)`). Never trusts client headers or spoofed identities.
- **Administrative Role Isolation ([`backend/src/middleware/auth.middleware.ts#L43-L90`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/middleware/auth.middleware.ts#L43-L90)):**  
  Admin routes (`/api/v1/admin/*`, `/admin/*`) require `ALLOWED_ADMIN_ROLES` (`'Platform Super Admin'`, `'Organization Owner'`, `'Gym Manager'`). Rejects ordinary members regardless of subscription tier.
- **PostgreSQL Row Level Security (RLS):**  
  Enabled across `profiles`, `subscriptions`, `invoices`, `feature_usage`, `payment_events`, `v2_workout_sessions`, `v2_nutrition_logs`. Users can only select their own rows (`auth.uid() = user_id`).

---

## 3. Audit of Trial Enforcement & Abuse Vectors

### 3.1 Server-Authoritative Trial Enforcement
- **Trial Storage Invariants ([`public.subscriptions`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/supabase/migrations/phase_7b_trial_foundation.sql#L10-L16)):**
  - `status`: Enum `'trialing'`, `'active'`, `'past_due'`, `'canceled'`, `'incomplete'`, `'free'`.
  - `trial_started_at`: Server timestamp (`NOW()`).
  - `trial_ends_at`: Server timestamp (`NOW() + INTERVAL '14 days'`).
  - `chk_subscriptions_trial_dates`: Database constraint enforcing `trial_ends_at >= trial_started_at`.
- **Server Decision Logic ([`EntitlementService.ts#L132-L169`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/modules/billing/services/EntitlementService.ts#L132-L169)):**
  - If `nowMs < trialEndMs`: Returns `state: 'TRIAL'`, `hasAccess: true`, `daysRemaining: Math.ceil(...)`.
  - If `nowMs >= trialEndMs`: Returns `state: 'EXPIRED'`, `hasAccess: false`, `reason: 'TRIAL_PERIOD_EXPIRED'`.
  *Finding [VERIFIED]:* The server never accepts client-provided start/end dates or claims of eligibility.

### 3.2 Trial Abuse Vector Analysis

| Abuse Vector | Vulnerability Status | Technical Evidence & Mitigation |
|---|---|---|
| **Client Date Manipulation** | **IMMUNE [VERIFIED]** | Client system clock has zero effect. Dates are evaluated on the backend against server `new Date()`. |
| **API Parameter Tampering** | **IMMUNE [VERIFIED]** | No endpoint accepts `trial_ends_at` or `status` in payload. Updates only occur through trigger or verified Razorpay webhook. |
| **Concurrent Signup Race** | **IMMUNE [VERIFIED]** | `subscriptions.user_id` has a PostgreSQL `UNIQUE` constraint. `ON CONFLICT (user_id) DO NOTHING` serializes simultaneous requests. |
| **Re-login / Session Refresh** | **IMMUNE [VERIFIED]** | Trigger runs strictly `AFTER INSERT ON auth.users`. Subsequent logins trigger `onAuthStateChange` which performs read-only lookups. |
| **Email Address Modification** | **IMMUNE [VERIFIED]** | `subscriptions` is keyed to immutable UUID `auth.users.id`. Updating email in Supabase Auth does not change the user UUID. |
| **Profile Deletion & Re-creation** | **SUSPECTED RISK [PARTIAL]** | In Supabase, if a user profile record in `public.profiles` is deleted, `public.subscriptions` remains intact (subscriptions references `auth.users(id)`, not `profiles(id)`). However, if an account is deleted from `auth.users` via admin API, cascading delete removes the subscription row. |
| **Disposable / Multi-Email Signups** | **ACCOUNT-LEVEL ONLY [KNOWN LIMITATION]** | Signing up with `user+1@gmail.com` or a secondary Google account creates a new `auth.users` UUID, yielding a fresh 14-day trial. |

> [!IMPORTANT]
> **Account-Level vs. Person-Level Enforcement:**  
> The current system provides **strong account-level trial enforcement** guaranteed by PostgreSQL unique constraints and immutable trigger logic.  
> It does **not** provide complete person-level abuse prevention against users creating multiple distinct Google accounts. True person-level enforcement requires:
> 1. SMS/OTP phone verification with deduplication.
> 2. Payment card validation (₹1 refundable auth hold).
> 3. Device fingerprinting telemetry.  
> These measures are documented for future product roadmap consideration and must not be falsely claimed as solved by email verification alone.

---

## 4. Audit of Payments, Plans & Razorpay Integration

### 4.1 Plan Architecture & Server Pricing
- **Hardcoded Invariant Pricing:**
  ```ts
  export const STRIVA_PRICING: Record<BillingInterval, number> = {
    monthly: 799,   // ₹799/month
    yearly: 6999,   // ₹6,999/year (~₹583/month, ~27% discount)
  };
  ```
  *Finding [VERIFIED]:* Located in [`backend/src/modules/billing/providers/RazorpayProvider.ts#L8-L11`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/modules/billing/providers/RazorpayProvider.ts#L8-L11). Amount is multiplied by 100 on the server to generate paise (`79900` and `699900`). The client cannot specify or override the price.

### 4.2 Checkout & Subscription Creation
- **Backend Implementation:**  
  [`BillingController.createRazorpayCheckout`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/modules/billing/controllers/BillingController.ts#L69-L94) calls [`BillingService.createRazorpayCheckout`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/modules/billing/services/BillingService.ts#L151-L175).  
  Calls Razorpay REST API `POST https://api.razorpay.com/v1/subscriptions` with `plan_id`, `total_count`, and user metadata notes.
- **Frontend Missing Script Gap:**  
  [`src/features/billing/pages/PricingPage.tsx#L68`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/src/features/billing/pages/PricingPage.tsx#L68) checks `if (window.Razorpay)`. However, `https://checkout.razorpay.com/v1/checkout.js` is not loaded anywhere in `index.html` or dynamically imported.  
  *Finding [VERIFIED GAP]:* Razorpay modal will not open in the browser without loading the SDK script.

### 4.3 Cryptographic Verification & Webhooks
- **Payment Verification:**  
  [`RazorpayProvider.verifyPaymentSignature`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/modules/billing/providers/RazorpayProvider.ts#L124-L141) verifies `razorpay_payment_id|razorpay_subscription_id` against `RAZORPAY_KEY_SECRET` using `crypto.timingSafeEqual`.
- **Webhook Verification:**  
  [`RazorpayProvider.verifyWebhookSignature`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/src/modules/billing/providers/RazorpayProvider.ts#L146-L162) verifies raw request body against `RAZORPAY_WEBHOOK_SECRET`.
- **Idempotency Store:**  
  [`public.payment_events`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/supabase/migrations/phase_7a_billing.sql#L55-L64) stores `event_id` with `UNIQUE` constraint. Duplicate webhook events return `{ processed: false, reason: 'IDEMPOTENT_DUPLICATE' }` without re-executing state transitions.
- **Entitlement Transitions:**  
  - `subscription.charged` / verify: Sets `status = 'active'`, updates `current_period_start` and `current_period_end`.
  - `subscription.halted` / `payment.failed`: Sets `status = 'past_due'` (triggers 3-day grace period in EntitlementService).
  - `subscription.cancelled`: Sets `status = 'canceled'` (preserves paid access until `current_period_end`).

### 4.4 Outstanding Production Prerequisites
1. `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` must be set in Hostinger production `.env`.
2. Razorpay Dashboard Webhook URL must be configured to point to `https://stirva.space/api/v1/billing/webhook/razorpay` with active subscription event subscriptions.
3. Razorpay Plan IDs (`plan_striva_monthly`, `plan_striva_annual`) must be configured in Razorpay dashboard or created via API.

---

## 5. Existing Tests Baseline & Validation

The test suite was executed locally to establish the baseline before any modifications:

| Test Suite | Tests Run | Result | Evidence |
|---|---|---|---|
| **Backend Unit Tests** | 110 tests across 8 suites | **110 PASSED, 0 FAILED** | [`backend/tests/unit/`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/tests/unit/) |
| **Backend Security Tests** | 643 tests across 39 suites | **643 PASSED, 0 FAILED** | [`backend/tests/security/`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/backend/tests/security/) |
| **Full Workspace Build** | Vite Frontend + TSC Backend | **BUILD PASSED (Exit Code 0)** | Built in 6.39s (Frontend) + clean backend build |
| **Disposable PG (5433)** | Staging database checks | Skipped cleanly (Disposable PG container offline) | Expected behavior; mocked tests pass |

---

## 6. Required Changes & Prioritized Implementation Plan

### 6.1 Required Changes Summary
1. **Frontend Interceptor Cleanup:**  
   Update [`src/lib/httpInterceptor.ts`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/src/lib/httpInterceptor.ts) to remove abrupt redirection to `/membership-required`. Unentitled requests should be allowed to propagate or redirect to `/pricing`.
2. **Membership Required Route Alignment:**  
   Update [`src/pages/MembershipRequired.tsx`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/src/pages/MembershipRequired.tsx) or redirect `/membership-required` to `/pricing` with clear consumer subscription options.
3. **Razorpay Checkout SDK Integration:**  
   Dynamically load or embed `https://checkout.razorpay.com/v1/checkout.js` in [`src/features/billing/pages/PricingPage.tsx`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/src/features/billing/pages/PricingPage.tsx) so the Razorpay modal initializes reliably.
4. **Login & Registration Messaging:**  
   Update [`src/components/Login.tsx`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/src/components/Login.tsx) to clearly state that new users receive a 14-day free trial on signup with instant activation.
5. **Billing Page Enhancements:**  
   Ensure [`src/features/billing/pages/BillingDashboard.tsx`](file:///c:/Users/priyanashu/Downloads/CHATBOT_PROJECT/src/features/billing/pages/BillingDashboard.tsx) clearly distinguishes between active trial (`X days remaining`), active paid subscription, past due grace period, and expired trial states.
6. **Automated Trial Lifecycle & Repeat Claim Tests:**  
   Add explicit unit/security tests verifying:
   - Atomic 14-day trial grant on signup.
   - Non-reset of trial on login, profile update, or session refresh.
   - Expired trial blocks premium endpoints while preserving profile/billing.
   - Forged payment signatures and invalid webhook HMACs fail closed.

---

## 7. Audit Sign-Off

```
========================================================================================
AUDIT STATUS: PHASE A PASS — READY FOR LOCAL IMPLEMENTATION
========================================================================================
```

All essential architectural areas, database triggers, entitlement middleware, Razorpay providers, route guards, and UI components were directly inspected. Implementation of Phase B can proceed safely in the local repository without altering production or executing production database migrations.

