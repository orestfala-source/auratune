# AuraTune — responsive web app

This version addresses the visible layout overflow, safer search response parsing, account-gated playback, and playable track previews.

## What works
- Responsive layout for desktop, tablet and mobile.
- Music search through Apple's public iTunes Search API via `/api/search`.
- Track artwork, artist/title and playable preview when the catalog provides a `previewUrl` (usually a short sample, not the full song).
- Sign up/sign in with Supabase Auth. Listening is gated until a user is signed in.
- Player controls, seeking and volume for available previews.
- Vercel functions use the default Node runtime. `vercel.json` intentionally contains no explicit runtime declaration.

## Deploy to Vercel
1. Upload/replace the project files in your GitHub repository.
2. In Vercel → Project → Settings → Environment Variables, add:
   - `SUPABASE_URL` — your Supabase project URL.
   - `SUPABASE_PUBLISHABLE_KEY` — your Supabase publishable/anon key.
3. In Supabase → Authentication → URL Configuration, set the Site URL to your Vercel domain and add that domain to the allowed redirect URLs.
4. Redeploy from Vercel.

The site can still search without Supabase configured, but sign-in and the playback gate require the two Supabase variables.

## Local development
Install the Vercel CLI, then run `vercel dev` from this folder. Create `.env.local` with the two Supabase values above.

## Playback and catalog notes
This version uses iTunes song search because its catalog response can include a preview audio URL. Previews are short samples and are not full-song streaming. Some tracks have no preview; the interface reports that rather than pretending playback started. Spotify's catalog/search API does not itself grant full-track playback, so this build does not claim to stream full Spotify tracks.

## Security
Never put a Supabase `service_role`/secret key or Spotify client secret in browser code or public environment variables. If a secret key was previously pasted into a chat or committed to a public repository, rotate it in the provider dashboard.
