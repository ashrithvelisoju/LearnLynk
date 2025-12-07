# LearnLynk Technical Assessment

This repository contains the complete solution for the LearnLynk technical assessment, demonstrating proficiency in Supabase Postgres, Edge Functions, and Next.js development.

## Project Structure

```
├── backend/
│   ├── schema.sql                    # Task 1: Database schema
│   ├── rls_policies.sql              # Task 2: Row-Level Security policies
│   └── edge-functions/
│       └── create-task/
│           └── index.ts              # Task 3: Edge Function
├── frontend/
│   └── pages/
│       └── dashboard/
│           └── today.tsx             # Task 4: Today's Tasks page
└── app/                              # Working demo (MongoDB simulation)
```

## Task Solutions

### Task 1 — Database Schema (`backend/schema.sql`)

Creates three core tables with:
- **leads**: Prospective student records with owner and team assignments
- **applications**: Student applications linked to leads via FK
- **tasks**: Follow-up tasks linked to applications with type constraint

Features:
- Standard fields (id, tenant_id, created_at, updated_at)
- FK relationships: `applications.lead_id → leads.id`, `tasks.application_id → applications.id`
- Type enum constraint: `tasks.type IN ('call', 'email', 'review')`
- Check constraint: `tasks.due_at >= tasks.created_at`
- 8+ performance indexes for typical queries
- Auto-update triggers for `updated_at`

### Task 2 — Row-Level Security (`backend/rls_policies.sql`)

Implements comprehensive RLS policies:

**SELECT Policy for Leads:**
- Counselors see leads they own OR leads assigned to their teams
- Admins see all leads in their tenant

**INSERT Policy for Leads:**
- Counselors and Admins can create leads in their tenant

**Helper Functions:**
- `auth.user_id()` - Extract user ID from JWT
- `auth.user_role()` - Extract role from JWT
- `auth.tenant_id()` - Extract tenant ID from JWT
- `auth.user_team_ids()` - Get all team IDs for current user

### Task 3 — Edge Function (`backend/edge-functions/create-task/index.ts`)

Deno TypeScript function that:
- Accepts POST requests with JSON body
- Validates `application_id` (valid UUID)
- Validates `task_type` (call, email, or review)
- Validates `due_at` (valid future ISO 8601 timestamp)
- Returns `{ success: true, task_id: "..." }` on success
- Returns 400 for validation errors with details
- Returns 500 for internal errors
- Includes CORS support

### Task 4 — Frontend Page (`frontend/pages/dashboard/today.tsx`)

Next.js + TypeScript page that:
- Fetches tasks due today (status ≠ completed)
- Displays: type, application_id, due_at, status
- "Mark Complete" button updates task in Supabase
- Optimistic UI updates
- Auto-refresh every 5 minutes
- Loading, error, and empty states
- Responsive design with Tailwind CSS

---

## Stripe Answer

To implement a Stripe Checkout flow for application fees:

1. **Create payment_requests row**: When an admin initiates payment collection, insert a row in `payment_requests` with `application_id`, `amount`, `currency`, and `status: 'pending'`. This happens BEFORE calling Stripe to maintain an audit trail.

2. **Call Stripe Checkout**: Create a Stripe Checkout Session via the API with `mode: 'payment'`, the fee amount, success/cancel URLs, and `metadata: { application_id, payment_request_id }`. Redirect the student to the returned `session.url`.

3. **Store from Checkout Session**: Save `stripe_session_id` and `stripe_payment_intent_id` to the `payment_requests` row for reconciliation. Optionally store `checkout_url` and `expires_at`.

4. **Webhook handling**: Configure a webhook endpoint to listen for `checkout.session.completed` and `payment_intent.succeeded` events. Verify webhook signatures using `stripe.webhooks.constructEvent()`. On success, update `payment_requests.status = 'completed'` and record `paid_at` timestamp.

5. **Update application after payment**: In the webhook handler, after confirming payment, update the `applications` table: set `payment_status = 'paid'`, `payment_amount`, and `payment_date`. This triggers any downstream workflows (e.g., move application to "submitted" status, send confirmation email).

---

## Working Demo

The `/app` directory contains a working Next.js demo using MongoDB to simulate the Supabase functionality. Visit `/dashboard/today` to see the Today's Tasks page in action.

### Running the Demo

```bash
cd app
yarn install
yarn dev
```

The demo includes:
- API endpoints mirroring Edge Function behavior
- MongoDB collections simulating the schema
- Seed data for testing
- Full CRUD operations for tasks

---

## Technical Decisions

1. **UUID over ObjectId**: Using UUIDs for all primary keys ensures compatibility with Supabase and easier JSON serialization.

2. **Check Constraints**: Database-level validation for task types and due_at constraints ensures data integrity regardless of application layer.

3. **Optimistic UI**: The frontend updates immediately on "Mark Complete" for better UX, with rollback on error.

4. **RLS Helper Functions**: Centralized JWT extraction functions simplify policy definitions and maintenance.

5. **Index Strategy**: Composite indexes on (tenant_id, *) for all tables support typical multi-tenant queries efficiently.

---

## Assumptions & TODOs

### Assumptions:
- JWT claims contain `user_id`, `role`, and `tenant_id`
- `users`, `teams`, and `user_teams` tables exist per specification
- Service role key is available for Edge Functions
- Task assignee defaults to the application's lead owner

### TODOs (if more time):
- [ ] Add pagination to today's tasks
- [ ] Implement real-time subscriptions for task updates
- [ ] Add task priority field
- [ ] Email notifications for overdue tasks
- [ ] Unit tests for Edge Function validation
- [ ] E2E tests for dashboard page
