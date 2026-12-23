# Deploying to Render

This is a static single-page app. One build serves the homepage, the customer
site, and the admin panel at `/admin` — no separate admin deployment is needed.

## What is already set up

- `render.yaml` — Render blueprint. Declares the build command, the publish
  folder (`dist`), the two environment variables, and the rewrite rule that
  serves the app for every path (this is what makes `/admin/` open directly).
- `public/_redirects` — SPA fallback file. Render does not read this (it is a
  Netlify/Cloudflare convention); the rewrite rule in `render.yaml` (or a
  dashboard Rewrite Rule) is what matters on Render. It is included so the
  same repo also deploys correctly on those hosts.
- `.env.example` — template naming the two required variables.

## Step-by-step

1. Push this repository to GitHub or GitLab.
2. In Render, click **New → Blueprint** and select the repo. Render reads
   `render.yaml` and creates a Static Site named `eagle-fcu`.
   (Or choose **New → Static Site** and enter the values below by hand.)
3. Before the first build completes, set these two environment variables on
   the service (Environment tab). They are baked into the site at build time,
   so they MUST exist before the build runs — changing them later requires a
   redeploy:
   - `VITE_SUPABASE_URL` — your Supabase project URL
   - `VITE_SUPABASE_ANON_KEY` — your Supabase anon/public key (never the
     service-role key)
   If you used the Blueprint flow, Render will prompt you to fill these in
   because they are marked `sync: false`.
4. Trigger a deploy (or let the initial one run).

### Manual settings (if not using the blueprint)

| Setting         | Value              |
| --------------- | ------------------ |
| Runtime         | Static Site        |
| Build command   | `npm ci && npm run build` |
| Publish directory | `dist`           |
| Rewrite rule    | Source `/*` → Destination `/index.html`, Action: **Rewrite** |

The rewrite rule is required. Without it, direct visits to
`https://your-site.onrender.com/admin/` return 404. The app itself detects
`/admin` in the address and opens the admin panel.

## Supabase stays where it is

The database, sign-in, storage, and the four edge functions
(`log-failed-sign-in`, `admin-password-reset`, `admin-delete-account`,
`market-rates`) run on Supabase and are NOT deployed to Render. Nothing to
migrate; just make sure the two `VITE_` variables point at the live Supabase
project.

## Notes

- `download/` and `build-download.sh` are leftovers from the earlier
  single-file hosting setup and are not needed for Render. They can be
  deleted, or simply ignored — Render only publishes `dist`.
- The first deploy will fail or show a blank page if the `VITE_` variables
  were added after the build ran — just trigger **Manual Deploy → Deploy
  latest commit** once the variables are set.
- After deploying, change the admin password from the admin panel's
  **Change password** tab; the original password was shared in chat and
  should not stay in use on a public URL.
