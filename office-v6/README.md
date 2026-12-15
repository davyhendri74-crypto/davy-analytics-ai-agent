# Davy AI Office v6 — Global Command Center

This directory is the isolated deployment surface for Davy AI Office v6 inside the existing `davy-analytics-ai-agent` repository.

## Deployment status
- A lightweight public staging landing page is present at `office-v6/index.html`.
- The full standalone v6 application package remains a separate artifact and must be installed here as the production application entry point after reviewing its local-backend dependencies.
- The existing root application and other repository paths are intentionally untouched.
- Do not publish credentials, API keys, private datasets, student records, or local database files.

## Cloudflare Pages
Create a Pages project connected to this repository:
- Production branch: `main`
- Build command: none
- Build output directory: `office-v6`
- Root URL path: `/office-v6/`

The public staging URL will be the Pages project URL with `/office-v6/` appended. The exact URL is not known until the Pages project is created and its first deployment succeeds.

## Production hardening before public use
1. Replace the staging landing page with the reviewed full v6 frontend.
2. Move document ingestion and Python-only functions to a secured backend service; Pages serves static assets only.
3. Add authentication, role-based authorization, server-side secret storage, rate limits, audit logs, backups, and privacy controls.
4. Test browser compatibility, mobile layout, file handling, model connectivity, and restore procedures.
5. Keep student assessment data in a separate protected system; do not expose it through this public site.

## Local application
Use the separately supplied `Davy_AI_Office_v6_Global_Ready_Package.zip` for the local Python backend and offline workflow. Follow its README and install requirements before starting the backend.
