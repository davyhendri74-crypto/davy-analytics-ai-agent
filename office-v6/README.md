# Davy AI Office v6 — Global Command Center

This directory is an isolated staging surface for Davy AI Office v6 in the existing repository. Other projects and the repository root application must remain untouched.

## Current verified state

- `office-v6/index.html` is a static staging/announcement page, **not** the full v6 workspace.
- `office-v6/_headers` supplies baseline browser security headers.
- `.github/workflows/office-v6-check.yml` runs structural and basic secret-pattern checks for changes in this directory.
- The full standalone v6 package is maintained separately as `Davy_AI_Office_v6_Global_Ready_Package.zip`; it has not yet been installed as this directory's production entry point.
- A passing staging check is not a security audit, runtime test, or proof of production readiness.

## Cloudflare Pages staging

Create a **new, separate** Cloudflare Pages project connected to this repository. Do not reuse or modify the existing Game Kebanksentralan Pages project.

Suggested settings:
- Production branch: `main`
- Build command: none (static HTML)
- Build output directory: `office-v6`

With `office-v6` selected as the output directory, the staging page is served at the Pages project's root URL (not automatically at `/office-v6/`). The exact public URL exists only after the project is created and a deployment succeeds. No successful Cloudflare deployment is asserted by this repository documentation.

## Production architecture gates

Cloudflare Pages serves static frontend assets; it does not run the supplied Python backend. Before enabling operational or multi-user use:

1. Review and adapt the full frontend; remove or replace local-only assumptions such as `127.0.0.1`, `localhost`, browser-local persistence, and direct local model endpoints.
2. Deploy backend services separately behind HTTPS. Never expose the local development server directly to the public internet.
3. Implement server-side authentication and authorization (RBAC), tenant/user data isolation, CSRF protections where applicable, input validation, upload size/type limits, rate limits, and secure session handling.
4. Store provider credentials only in server-side environment secrets. Never commit API keys, tokens, private datasets, student records, or local database files.
5. Add auditable access and change logs, retention/deletion controls, encrypted backups, tested restore procedures, monitoring, and incident response.
6. Test supported browsers and mobile devices, accessibility, upload/download flows, model timeouts and failures, concurrency, and backup restoration.
7. Keep student assessment data in a separate protected system; do not expose it through a public staging site.

## Local package

The separately supplied `Davy_AI_Office_v6_Global_Ready_Package.zip` contains the standalone frontend and a Python local backend for local workflows. Follow the package README and install requirements. Its local backend and local model integrations are not cloud services and must not be treated as production endpoints.

## Validation workflow scope

The GitHub Actions workflow is a lightweight repository guard for the staging files. It does not validate the full local package, execute the application in a browser, test AI provider connectivity, perform penetration testing, or deploy Cloudflare Pages.
