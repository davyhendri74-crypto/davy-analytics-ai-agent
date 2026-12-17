# Supabase backend — Davy AI Office v6

Project: DAVY AI ACADEMIC OFFICE
Project ref: nvqetzkpbgjnxroibroc
Region: ap-southeast-1

## Deployed service

- Function: `office-api`
- URL: `https://nvqetzkpbgjnxroibroc.supabase.co/functions/v1/office-api`
- Version: 1
- Platform JWT verification: enabled
- Handler authentication: `withSupabase({ auth: "user" })`
- Supported routes: `GET /health`, `GET /v1/session`
- All other routes return 404; non-GET methods return 405.

## Security boundary

The function requires an authenticated Supabase user. Do not disable JWT verification for user data routes. The function currently has no database writes, AI provider calls, file uploads, or privileged admin operations. No service-role/secret key is stored in this repository.

CORS is currently permissive for browser preflight compatibility; before production frontend launch, replace wildcard origin with the exact approved production and staging origins. The authenticated handler still validates the user session.

## Remaining production work

1. Resolve Supabase database tool authentication and inspect existing schema before creating migrations.
2. Implement role assignment using trusted `app_metadata` or a protected membership table; never trust user-editable `user_metadata` for authorization.
3. Add tenant-aware tables with RLS and ownership policies.
4. Add AI gateway only after server-side provider secrets and per-user quotas are configured.
5. Add audit events, rate limiting, request IDs, retention policy, backups, and restore tests.
6. Connect the full v6 frontend after replacing localhost-only integrations with this cloud API.
7. Restrict CORS to exact deployed frontend origins and run security/performance advisors.

## Deploy

Deploy the `office-api` function from this directory using Supabase CLI or the Supabase dashboard. Keep secrets in Supabase Edge Function Secrets, never in Git.
