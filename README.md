# Idea Quest on Vercel

1. Put this folder in a GitHub repo and import it at vercel.com/new (or run `vercel` with the CLI).
2. In the project: **Storage / Marketplace > Upstash Redis (free) > Create**, connect it to the project.
   This adds the `KV_REST_API_URL` / `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_*`) variables automatically.
3. **Settings > Environment Variables**: add `ADMIN_PASSWORD` = a long password only you know.
4. **Redeploy** (variables only apply to new deployments).

## Using it
- Everyone: open the site, enter name/email, submit ideas, browse and download games. No Claude account needed.
- You (HQ): open `https://YOUR-SITE.vercel.app/#admin`, enter the admin password, then enter the owner
  email set in `public/index.html` (`OWNER=...`). The HQ tab and library editor then appear.
- Keep each game HTML file under about 1 MB (Upstash free tier request limit).
- Submissions are limited to 10 per hour per IP address.
