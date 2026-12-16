# AuraTune — fixed responsive web app

## Included features
- Mandatory authentication gate: visitors must sign in or create an account before using the app. The gate cannot be dismissed while signed out.
- Supabase Auth session restoration, email/password sign-up, sign-in and sign-out.
- Music search via the iTunes Search API through the Vercel `/api/search` function.
- Search result artwork, artist/title metadata and playable previews where the catalog provides a preview URL.
- Functional navigation for Home, Search, Library, Playlists, Liked Songs and Discover.
- Audio player with play/pause, previous/next, shuffle, repeat-preview, seek and volume controls.
- Liked tracks saved in this browser/device using localStorage. They are not yet synced between devices or stored in Supabase.
- Responsive desktop, tablet and mobile layouts with overflow safeguards.

## Deploy to Vercel
1. Replace the files in the GitHub repository with the contents of this project.
2. In Vercel → Project → Settings → Environment Variables, add:
   - `SUPABASE_URL` — your Supabase project URL.
   - `SUPABASE_PUBLISHABLE_KEY` — your Supabase publishable/anon key.
3. In Supabase → Authentication → URL Configuration, set the Site URL to your Vercel domain and add the Vercel domain to the allowed redirect URLs.
4. Check the email confirmation setting in Supabase Authentication. If email confirmation is enabled, new users must confirm their email before signing in.
5. Redeploy the project in Vercel.

`vercel.json` is intentionally `{}` so Vercel selects the default Node.js runtime for the API functions.

## Local development
Install the Vercel CLI, create `.env.local` with the two Supabase values, then run `vercel dev`.

## Playback limitations
The app searches the public iTunes catalog and plays the preview audio URL returned for a track. These are typically short samples, not full-song streaming. Some catalog entries do not have a preview. This project does not stream full Spotify tracks.

## Data and security notes
- Liked songs are currently saved locally in the browser, not synchronized to Supabase.
- Playlist mood cards perform catalog searches; full playlist creation and cloud sync are not implemented yet.
- Never put a Supabase secret/service-role key or Spotify client secret in browser code or public environment variables.
- If a secret key was previously shared or committed publicly, rotate it in the provider dashboard.
