# AuraTune — Fixed build

Dark music discovery web app prepared for Vercel + Supabase Auth.

## Important: upload files to the repository root

This ZIP stores the project files at the archive root (not inside an extra nested folder). Extract it and upload/replace `index.html`, `styles.css`, `app.js`, `api/`, `package.json`, `vercel.json`, and the other project files directly in the root of your GitHub repository.

## Vercel environment variables

Set these in Vercel → Project → Settings → Environment Variables, then redeploy:

- `SUPABASE_URL` — your Supabase project URL
- `SUPABASE_PUBLISHABLE_KEY` — your Supabase publishable/anon key

Never put a Supabase secret/service-role key in browser code or in this project.

## Supabase Auth settings

In Supabase → Authentication → URL Configuration:

- Set Site URL to your deployed AuraTune URL.
- Add the deployed URL and its root path as allowed redirect URLs (for example `https://your-domain.vercel.app/`).
- If email confirmation is enabled, new users must confirm their email before signing in. The app displays a message explaining this.

## Features

- Auth gate: users must sign in or register before using the app.
- Search via the serverless `/api/search` endpoint (iTunes Search API).
- Track preview playback when an audio preview exists.
- Queue, next/previous, shuffle, repeat, seek, volume, liked songs.
- Home, Search, Library, Playlists, Liked Songs and Discover navigation.

Music preview availability depends on the catalog. This app does not provide full Spotify playback; it plays available short previews.

## Local development

Install Vercel CLI and run:

```bash
npm install -g vercel
vercel dev
```

## Interaction audit

The build was checked with `node --check` for the client and API JavaScript, and a static control audit verified explicit button types and auth/delegated event wiring. A live test against your own Supabase project still requires your Vercel environment variables and Supabase URL settings.
