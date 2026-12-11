# YouTube playlist publishing

MERET publishes to YouTube through the official YouTube Data API v3. This is the supported route for creating playlists from the video IDs present in Takeout. A playlist created on YouTube should be visible in YouTube Music under the same Google account, but YouTube does not guarantee that every video is available as a music item in every region or account.

## One-time Google Cloud setup

1. Open the Google Cloud Console and create or select a project.
2. Enable YouTube Data API v3 for that project.
3. Configure the OAuth consent screen. While the app is in Testing, add the Google account that will use MERET as a test user.
4. Create an OAuth client ID with application type Web application.
5. Add these authorised JavaScript origins:
   - https://cryogenicdeadfrost.github.io
   - http://localhost:5173
   - http://127.0.0.1:5173
6. Copy the client ID ending in .apps.googleusercontent.com into the YouTube publisher panel in MERET.

The client ID is public application configuration, not a client secret. Never put a client secret in Vite environment variables or browser code. Do not configure an OAuth redirect URI for this popup token flow; configure the JavaScript origins instead.

## What MERET requests

The browser uses Google Identity Services and requests the YouTube management scope. Google presents its own consent dialog. MERET receives a short-lived access token and keeps it in memory only. Reloading the page or closing the tab clears the token. No refresh token is requested or stored.

The current GitHub Pages app is a static frontend and has no secure backend for authorization-code exchange or refresh-token storage. A later multi-user production integration should use the authorization-code flow with a backend, after reviewing Google's verification requirements.

## Publishing behavior

- MERET creates a private YouTube playlist.
- It inserts original video IDs from Takeout sequentially, preserving generated order.
- Duplicate video IDs in the proposed playlist are inserted once.
- Tracks without original video IDs are not guessed. The user can search YouTube Music, inspect the candidate, and paste a YouTube URL or 11-character video ID into the manual review field.
- The manual resolver accepts supported YouTube and youtu.be URL formats and validates the ID shape. It does not prove that the selected video is the correct recording; the user must verify it.
- Individual insertion failures are reported. A partial playlist remains available through its result link.
- The created playlist URL uses music.youtube.com. Availability in YouTube Music depends on the underlying video.

Google may display an unverified-app warning until the OAuth consent configuration and verification process are completed. API quota, account restrictions, and regional availability can also prevent publishing. MERET surfaces API errors instead of claiming a playlist was created.
