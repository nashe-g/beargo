# beargo. / Studio edition

## First run

1. Extract the ZIP into a **new folder**. Install Node.js 24 if necessary. Local play needs no external API key. Run `npm install` once so production adapters are available.
2. In this folder run `node server.mjs`. Keep that terminal running.
3. Open http://localhost:3000/admin and paste the key from the newly created plain text file **data/studio.key**. Never put the key in a URL or send it to players. If STUDIO_KEY is set instead, use its value.
4. Select **New game**. Add a title and short hook. Add a cover photo or keep the crowned bear. Leave the date blank for an always-available game. Choose today or a future date for an exclusive daily edition. Dates use America/Chicago by default.
5. Upload your first clue, write a text clue, or combine a prompt with an upload. Enter the answer and comma-separated aliases. Add more clues, save the draft, and use **Playtest**. This opens a private tab with the real player. It won't create a score or a link.
6. **Publish** locks the game. Visit http://localhost:3000 in a fresh tab or reload the home page. Play a founding round, then select **Defend my crown**. Test the link in a different browser profile. A tab with the same guest cookie is still you.
7. For other phones use an HTTPS deployment. A localhost link only works on the device running the server.

The app ships with **zero games**. The first screen says “No drops yet.” The bear is branding. There is no game generator, question fallback, seed pack or practice bot. A static file preview cannot run Studio.

## Directing the round

Write 1–24 clues in any order. Choose a 3, 5, 8, 10 or 12 second clock per clue. A miss or pass costs the full clue time. A short clip can stop before that clock runs out. Everyone gets the same ordered edition.

- Photo — try zoom out, gradual focus, or silhouette. Use PNG with transparent surroundings for silhouettes. Opaque photos become rectangles under the silhouette filter. Animated GIFs also work.
- Video — choose a starting second, a clip length and optional mute. Use “what happens next?” with a short cut, or ask players to name a dance without the soundtrack.
- Audio — upload a sound, select a half-second fragment, leave players several seconds to guess. Encourage headphones so the sound does not enter their mic.
- Text — use a short phrase, initials, a quote or visual riddle. A prompt can also accompany any media. Keep prompts and after-answer punchlines short enough for a phone.
- Add a punchline to hold the answer reveal a little longer. Hide the answer from cover art, title, prompt and teaser. The cover and teaser are public at release.
- File support: JPEG, PNG, WebP, GIF, MP4, WebM, MP3, M4A, WAV and Ogg. Maximum 32 MiB each. Use browser-compatible encodings e.g. H.264/AAC MP4, MP3 or AAC. The app validates file signatures, not codec compatibility. Check playback in the target browsers. Remove EXIF and private metadata before uploading.
- Clip start and length are **playback controls**, not destructive edits. A zero length uses the available playback up to the timer, looping from the beginning for shorter clips with zero offset. Trims are approximate. Upload pre-cut media if exact timing matters or any part of a file should stay private. Upload only content you have permission to share.
- Use Save draft before navigating away. Studio uses manual saves. Duplicate a published game to revise it. The question bank reuses copies of previously saved clues. Media is a reusable library. Archive removes a game from the feed. Existing rooms keep their original snapshots and media.
- One scheduled release per local date. The server checks the calendar on each request. No cron service is required. If no daily game is due, any open games are still available. When nothing is available, the lobby shows the next scheduled date if known. Refresh an already open page after publishing.
- Game rows show total starts, finishes and average total time from actual runs, including reuse across rooms. These are not unique visitor counts.

## Player flow

Speak in English or type. Calibration asks for “bear” then “ready”. Say “skip” or “pass” to forfeit a clue. Speech recognition depends on browser and connectivity. Your browser may use an online transcription provider. The keyboard alternative automatically accepts a matching answer. Enter clears a wrong guess. Avoid aliases that overlap other phrases.

The first score sets the crown. Each friend faces the champion who held it at their start. A challenger has one attempt per room and ten minutes to finish. If another friend wins mid-run, the personal duel still counts against the original opponent. Transferring the crown requires beating the latest best total. Ties favor the incumbent. New starts close after 24 hours. Existing valid attempts may settle later. Daily performances are reused across separate links to the same edition, without copying recording consent. Leaving mid-game can consume the attempt.

Freeze Frame uses silent sampled photos or an avatar, with a neutral seal at estimated first speech. Timing is estimated from mic energy, browser recognition or typing. Longer games have two blind-score checkpoints. On the results page tap the biggest swing or a shared miss for a one-clue replay. Use the full replay to hear approved recordings, which start muted. Leave a preset sticker, download a portrait crown poster or send the stable link to friends. Refresh to see new challengers or stickers.

## Operation

- Local play keeps the whole data directory private, backed up and persistent. It contains the SQLite database, media and optional Studio key file. To back up locally stop the app, copy that directory, then restart. Restore together with the matching code version. Do not mix a production database with test data.
- Production on Vercel uses Neon for rooms, scores, Studio sessions and metadata, and Vercel Blob for Studio files and reaction recordings. Set `DATABASE_URL` to the Neon pooled connection string, `STUDIO_KEY`, `BLOB_READ_WRITE_TOKEN`, `BLOB_ACCESS` matching the store, `SECURE_COOKIE=1` and `EDITOR_TZ`. Tables are created in schema `beargo`. Run `npm run migrate` if you want to apply the schema before the first request. The first request also applies it.
- Studio files up to 32 MiB upload from the browser straight to Blob. The Vercel Function only issues a short-lived token, so the 4.5 MB Function body limit does not apply. Reaction recordings follow the same path when Blob is configured.
- Camera and microphone use the browser APIs on `https://beargo.pro`.
- The default host is 127.0.0.1, port 3000. Configure HOST, PORT, DATA_DIR and EDITOR_TZ as needed. Set STUDIO_KEY to a long random secret (minimum 16 characters) for managed deployments. Otherwise the first start creates a private key in DATA_DIR. To rotate, stop the server, change the secret and restart. Admin sessions last eight hours and survive restarts when they are stored in the database.
- Example Docker run for local testing:
  
      docker build -t beargo .
      docker run --rm -p 127.0.0.1:3000:3000 -v beargo-data:/app/data beargo

  For hosting put the app behind HTTPS, pass a protected STUDIO_KEY, set SECURE_COOKIE=1 and limit access to Studio. Allow 32 MiB upload bodies and HTTP range requests. Serve from the origin root. Do not serve the data directory or source tree. No automatic hosting or public deployment is included.
- Use a fresh data directory for v2. Back up any previous instance and keep it separate for legacy links. The original built-in pack rooms are not exposed by v2. No old player recordings or scores are in this ZIP.
- Run `node --test tests.mjs` for an isolated integration test. Optional FIXTURES points at a folder with test.mp4 and test.wav to cover those uploads as well. Tests create and discard their own temporary content. Verify camera, speech, mobile keyboard, sound permissions and the Playtest flow on real devices before launch.

## Boundaries

Local play is a single-host pilot for trusted groups. SQLite transactions protect score updates, private media stays on local disk, and reaction data stays in SQLite. Production uses Neon transactions with row locks for crowns, durable Studio sessions, and Blob object storage for media. There is still no transcoding, malware scanner, robust anti-cheat, moderation suite or age assurance. The client receives aliases and reports timings. Browser guests can reset their identity. Do not award real prizes. Before broad public use add stronger identity, reporting/moderation, abuse controls, deletion and retention tooling, privacy and child-safety review, verified speech timing and appropriate infrastructure.

Names, scores, Studio uploads and reactions persist. Any holder of an invitation can participate. Camera frames and audio sharing are separate opt-ins, off by default. Paired players can replay shared media. Recordings expire after seven days with hourly cleanup and can be removed sooner from the player's results. Avoid private or sensitive media. No automated posting to social networks.

The character sticker was created for this app. Paw icon supplied by the owner. Poppins and DM Sans include license notices in public/fonts.
