# Security policy

## Reporting a vulnerability

Please report security problems **privately**. Do not open a public issue or pull request for them.

Use GitHub private vulnerability reporting:

1. Open the [Security tab](https://github.com/ishwarkoki/resume-forge/security) of this repository.
2. Choose **Report a vulnerability** (or go straight to the [advisory form](https://github.com/ishwarkoki/resume-forge/security/advisories/new)).
3. Describe what you found, how to reproduce it, and what an attacker could do with it.

If that option is not available to you, open a public issue that says only that you need a private channel to report a security problem. Do not include any details. A maintainer will arrange one.

We aim to acknowledge a report within a few days and to keep you updated until it is fixed. This is a volunteer project, so these are goals, not guarantees. We will credit you in the advisory unless you prefer not to be named.

## What is in scope

Resume Forge has no server. Everything runs in the browser and the static files are served from Cloudflare Workers. The most relevant areas are:

- Leaking a user's API key, resume or job description anywhere other than the AI provider they chose (storage, logs, URLs, third-party requests).
- Weakening the Content-Security-Policy in [`apps/web/public/_headers`](apps/web/public/_headers), or cross-site scripting through resume, job or model output.
- Unsafe handling of uploaded PDFs or imported JSON.
- Supply-chain issues in the build, CI or deploy workflows.

## Supported versions

Only the latest release on `main` (the deployed app) is supported.

## For contributors

- Never commit real resumes, API keys or the contents of `applications/` or `profile/`. CI scans history for verified secrets.
- If you committed a secret by accident, treat it as leaked: revoke it first, then tell a maintainer.
