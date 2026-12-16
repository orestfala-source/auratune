# AuraTune — stability update

## Features
- Login / registration gate is visible immediately on page load.
- Supabase email/password sign-up, sign-in, session persistence and sign-out.
- Music search via the iTunes Search API through `/api/search`.
- Search works from the right-hand search panel, top search field, and Search page.
- Search results include artwork and playable preview buttons when previews exist.
- Audio player: play/pause, next/previous, shuffle, repeat, seek, volume and queue notice.
- Navigation: Home, Search, Library, Playlists, Liked Songs and Discover.
- Liked tracks saved in local browser storage per signed-in user.
- Responsive desktop, tablet and mobile layout with overflow safeguards.

## Vercel environment variables
Set these in Project → Settings → Environment Variables:
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`

Then redeploy. `vercel.json` is `{}` so Vercel uses its default Node.js function runtime.

## Supabase setup
In Supabase → Authentication → URL Configuration:
- Set Site URL to your deployed Vercel domain.
- Add the Vercel domain to Redirect URLs.

If email confirmation is enabled, new users must confirm their email before signing in.

## Local development
Install Vercel CLI, create `.env.local` with the two Supabase variables, then run `vercel dev`.

## Music playback limitations
The app searches the public iTunes catalog. It can play only the preview audio URL returned for a track; previews are usually short samples and some tracks have no preview. This app does not stream full Spotify tracks.

## Data notes
- Liked tracks are stored in this browser/device, not synced to Supabase or other devices.
- Playlist mood cards search the catalog; full cloud playlist creation/sync is not implemented.
- Never expose Supabase secret/service-role keys in browser code or public environment variables.
- Rotate any secret key that was previously shared or committed publicly.
