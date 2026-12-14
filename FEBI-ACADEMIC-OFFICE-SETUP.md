# DAVY AI ACADEMIC OFFICE — FEBI Edition

## First deployment

1. Open the Supabase project connected to this repository.
2. Open **SQL Editor** and review/run `supabase-office-operations-v2.sql`. It adds the approval, activity-log, meeting and audit workflow used by the FEBI dashboard. The script is designed with `IF NOT EXISTS` and replaceable policies/triggers, but review it against the live schema before applying.
3. Confirm the existing `run-office-task` Edge Function is deployed and its server-side AI secret is configured. The function already checks `approval_required` and `approval_status` before execution.
4. Wait for GitHub Pages to publish the latest `main` commit.
5. Open `https://davyhendri74-crypto.github.io/davy-analytics-ai-agent/davy-ai-academic-office.html`.
6. Sign in with an existing Supabase Auth account. Create a test task, approve it, then run it. Do not test with confidential student or personnel data.

## New files

- `davy-ai-academic-office.html`: FEBI command center, task queue, approval queue, 12-agent directory, meeting notes and audit view.
- `davy-academic-office.webmanifest`: installable PWA metadata.
- `davy-academic-office-sw.js`: basic static-shell service worker.
- Main `index.html` navigation links to the new dashboard.

## Important integration status

- Web: dashboard source committed; publication depends on GitHub Pages build/deploy completion.
- Android: PWA installation is the first mobile delivery. A native Android wrapper is a later phase.
- WhatsApp: not connected yet. It requires an approved WhatsApp Business Cloud API account, webhook endpoint, verified number and server-side secrets. No WhatsApp messages are sent by this release.
- AI agents: the 12 roles are defined in the dashboard. The current Edge Function is a text-task executor; specialist tools, document OCR, email/calendar actions and external data integrations remain later implementation phases.
- Human approval: new dashboard tasks are inserted with `approval_required=true` and `approval_status='pending'`. The run button is shown only after approval; the Edge Function independently enforces the approval check.

## Security and acceptance checks

- Use least-privilege Supabase RLS; never expose service-role keys or AI provider keys in browser code.
- Test login/logout and cross-account isolation.
- Test pending -> approved -> run -> completed, and pending -> rejected -> blocked.
- Confirm logs are visible only to their owner.
- Treat generated documents and summaries as drafts until a responsible human checks them.
- Do not upload sensitive student/personnel records until access controls, retention and institutional authorization have been reviewed.
