# AuraTune — Vercel + Supabase + Spotify

A dark music discovery website based on the supplied AuraTune UI prototype. This package adds Supabase email/password authentication and a server-side Spotify catalog search endpoint.

## 1. Configure Vercel environment variables

In Vercel → Project → Settings → Environment Variables, add:

- `SUPABASE_URL` — your Supabase project URL
- `SUPABASE_PUBLISHABLE_KEY` — your `sb_publishable_...` key
- `SPOTIFY_CLIENT_ID` — Spotify app Client ID
- `SPOTIFY_CLIENT_SECRET` — Spotify app Client Secret (server only)

Do not add Supabase Secret/service-role keys to the browser. Do not commit `.env` files. The Spotify Client Secret is used only by `/api/spotify-search`.

For local development, copy `.env.example` to `.env` and fill it with your own values. Install Vercel CLI (`npm i -g vercel`) and run `vercel dev`.

## 2. Configure Supabase

1. Open Supabase → SQL Editor.
2. Run `sql/schema.sql`.
3. In Authentication → URL Configuration, set your deployed Vercel URL as Site URL and add it to Redirect URLs.
4. Email/password auth is used by the sign-in dialog.

The schema creates profiles, playlists, playlist tracks, liked songs, listening history and settings with row-level security. The current UI integration wires sign-up/sign-in/sign-out; persistent CRUD for playlists and likes can be added against these tables next.

## 3. Configure Spotify

1. Create an app in https://developer.spotify.com/dashboard.
2. Add the Client ID and Client Secret as Vercel environment variables.
3. The `/api/spotify-search?q=...` serverless function searches Spotify's track catalog using the Client Credentials flow.

Spotify search results link to Spotify. This does **not** provide unrestricted full-track playback. Use Spotify's approved playback/embed options and comply with the current Spotify Developer Terms and app-mode restrictions. Do not download or proxy Spotify audio.

## 4. Deploy

1. Push this folder to a GitHub repository.
2. Import the repository in https://vercel.com/new.
3. Add the environment variables above.
4. Deploy. Vercel serves `index.html`, CSS and JavaScript and deploys the `/api` functions.

## Notes

- Never put `sb_secret_...`, service-role keys, or Spotify Client Secret in frontend JavaScript.
- Rotate any secret that has been pasted into a chat, source file, screenshot or public repository.
- Spotify API access, rate limits and available endpoints depend on Spotify's current developer policies and app eligibility.
- The included audio player still supports local audio imports. Spotify search is a catalog search, not a full-track streaming bypass.
