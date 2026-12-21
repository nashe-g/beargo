# beargo. / Beat My Time

## Track edition

See LAUNCH.md for the first week, device checks and privacy safeguards. Keep the existing environment and infrastructure. There are no new services or migrations for this design update. The Studio accent stored as violet now displays as Track orange so existing editions inherit the new palette.

Make vertical video is available after a recorded run in the original results tab on browsers with canvas recording, Web Audio and MediaRecorder. Export is local and runs in real time. Keep the tab visible. The 720 × 1280 file uses MP4 when the tested codec is available or WebM on other supported devices. It contains the voice recording, game media, answer feedback and a short signoff. It leaves out the background music bed. Browser and destination support varies. Use Share my time to publish the spoiler-free card, challenge link and gated replay. A local export includes spoilers and cannot be revoked after distribution.

## Seven-clue release

Keep the existing Vercel, Neon, Blob and DeepInfra configuration. No new variables are needed. The application creates the score_images table on startup. Back up production before upgrading and test with isolated preview storage.

Published editions retain their original clue counts and completed results. New attempts use the new deadlines. To replace a six-clue edition, duplicate it in Studio, add a seventh clue, rehearse and publish the new edition. Check the date slot before publishing. Existing links still refer to the original edition.

Test both a full 70-second timeout run and a fast run. Check the beat during audio and video clues, replay pause and resume, the animated end card and the Again button. The logo and electronic chime are rendered by the in-app player. Test image sharing on actual target devices and confirm that a private link no longer serves its scorecard.

## For the editing team

This is the live beargo app. Production is already wired:

- Live site: https://beargo.pro
- Studio admin: https://beargo.pro/admin
- Hosting: Vercel project `beargo`, which deploys automatically from the GitHub repo `nashe-g/beargo` on `main`
- Database: Neon Postgres. Production tables live in schema `beargo`
- Media: Vercel Blob store `beargo-media` for Studio uploads and reaction recordings
- Domain: `beargo.pro` stays on this Vercel project

Secrets are **not** in this ZIP. They live only in Vercel Environment Variables: `DATABASE_URL`, `STUDIO_KEY`, `BLOB_READ_WRITE_TOKEN`, `BLOB_ACCESS`, `SECURE_COOKIE`, `EDITOR_TZ` and `DEEPINFRA_API_KEY`. Do not commit those values.

A push to `main` updates the live site. Keep `vercel.json`, `schema.sql`, and the production env names intact unless the change is intentional. After local edits, run `npm install` and `node --test tests.mjs`.

## Camera and mic update

Deploy this project with your current Vercel environment and existing database. This setup change needs no new secrets or migration. Live Beat My Time and Studio Rehearse share one setup screen. The editor’s single-clue voice test still uses just the microphone.

- One tap starts the audio context and requests both devices together. The browser controls the number of permission prompts. Audio setup never waits on an unresolved resume call before requesting access.
- The preview and live levels use the combined capture. Spoken “Ready” starts the countdown. Start game appears after detected speech and a successful DeepInfra response if the command was missed. Explicit negative phrases such as “not ready” do not auto-start.
- Permission, capture initialization, incoming audio and initial silence have separate timeouts. Cancel setup or Try again releases both tracks. Setup failures do not call the begin endpoint. Once the countdown starts, the existing one-attempt rule applies.
- Failure diagnostics appear on screen and in the console. The session storage entry beargoSetupFailure holds only the most recent failure stage and time. No transcript or audio is included.
- Verify on iPhone Chrome and Safari over HTTPS. Try a fresh permission grant, denied access, cancellation, retry, saying “Ready”, and a deliberately unrelated phrase followed by Start game. Check selfie preview, waveform, answers, replay sound and camera release on exit. If Chrome does not ask, check camera and mic permissions for Chrome in iPhone Settings and site permissions inside Chrome. Test from a direct browser tab if opening from an in-app browser.

## DeepInfra voice setup

1. Sign in at https://deepinfra.com/dash/keys and create a key that can run inference. Check the account has available credit or billing. Copy the key privately.
2. In Vercel, open the **beargo** project, then **Settings → Environment Variables**. Add `DEEPINFRA_API_KEY` with the raw token (no quotes or Bearer prefix). Enable Production and, if testing on a trusted preview, Preview. Save and deploy the updated source. No client-side key or model variable is used. Keep your existing Neon, Vercel Blob, Studio, cookie and timezone settings.
3. Locally you may use `node --env-file=.env server.mjs` with only the DeepInfra variable in a private .env file. Ordinary `node server.mjs` reads variables exported by your shell. Do not copy empty production settings or secrets into source control.
4. Visit /admin over HTTPS or localhost. Open a draft or duplicate an existing edition for testing. Expand **Test voice** and speak one answer. Use **Rehearse** for an entire round, including deliberate misses and corrections. Check the per-clue speech report before publishing. Its times measure HTTP round trips, excluding silence detection. No public attempt is consumed. Check at least one mobile browser on cellular and Wi-Fi.
5. If setup reports a configuration problem, check the environment scope, key, credit and deployment. Confirm browser camera and microphone permissions. Test with headphones for media clues. Never paste keys into Studio or the browser console.

### How it works

The bundled WebRTC voice detector (libfvad WebAssembly) processes 20 ms mono frames locally using an AudioWorklet. It buffers up to 200 ms before speech, waits for about 240 ms of quiet after the last voiced frame and splits sustained speech at 4.3 seconds. Detected audio, including any nearby sounds, is sent as short 16 kHz WAV files to /api/speech. The server uses DeepInfra's native openai/whisper-large-v3 endpoint. No browser dictation fallback is used for Beat My Time. Legacy /c/ rooms retain the original implementation.

Mic setup, voice checks, rehearsals, guesses, corrections and retries can all generate billable requests. Beargo does not persist the WAV requests or raw transcripts. DeepInfra receives the audio and, for games with three or more distinct answers, a limited list of canonical answers for spelling context. Review provider data handling and billing before launch. Optional shared replays are a separate feature. Rehearsal transcripts are shown locally. Short answers require an exact phrase or Studio alias. Longer answers also allow limited spelling and sound variations. Add explicit aliases for numbers, initials and uncommon pronunciations.

The server validates WAV data, active run ownership or Studio sessions and time limits. It uses database counters for public mic checks (10 per guest per minute), gameplay (64 requests per run per hour), public network traffic (360 per IP per minute) and Studio checks (120 per guest per minute). Apply additional platform-level abuse controls and monitor costs for a public launch. The counters are not a hard spending cap. Clips are processed in spoken order even if responses arrive out of order. At a deadline, pending guesses can finish processing. If a transcription request fails, retry from the same screen within the existing ten-minute attempt window. Do not reload. Transcription and speech timing can still make mistakes.

## First run

1. Extract the ZIP into a **new folder**. Install Node.js 24 if necessary. For voice play, export `DEEPINFRA_API_KEY` into the server environment. Studio editing and automated tests work without it. Run `npm ci` and `npm run build`.
2. In this folder run `node server.mjs`. Keep that terminal running.
3. Open http://localhost:3000/admin and paste the key from the newly created plain text file **data/studio.key**. Never put the key in a URL or send it to players. If STUDIO_KEY is set instead, use its value.
4. Select **New game**. Add a title and short hook. Add a cover photo or keep the running bear. Leave the date blank for an always-available game. Choose today or a future date for an exclusive daily edition. Dates use America/Chicago by default.
5. Upload your first clue, write a text clue, or combine a prompt with an upload. Enter the answer and comma-separated aliases. Build up to seven clues, save the draft, and use **Rehearse**. This opens a phone-sized private preview with the real player. It won't create a score or a link.
6. **Publish** locks the game. Visit http://localhost:3000 in a fresh tab or reload the home page. Play once, then select **Share my time**. Test the link in a different browser profile. A tab with the same guest cookie is still you.
7. For other phones use an HTTPS deployment. A localhost link only works on the device running the server.

The app ships with **zero games**. The first screen says “No drops yet.” The bear is branding. There is no game generator, question fallback, seed pack or practice bot. A static file preview cannot run Studio.

## Studio workflow

- Select a calendar day and release time in the displayed editorial time zone. A daily release ends at local midnight. Choose Now to go live as soon as you publish. A future date with Now goes live at midnight of that day. Open games ignore the clock and go live on publish. A date today with a time already past goes live immediately. Take a game down to edit it, then publish again.
- Use the preset theme. Add text, emoji or media with an optional overlaid prompt. Combine zoom, blur, silhouette or pixel reveals across photo clues.
- Drag clues into order or use the arrows. Each clue has its own 5, 8, 10 or 12 second clock. If a player does not answer in time, that clue clock runs out. Expand the notes row for missing answers or alias conflicts.
- Enter alternatives as comma-separated aliases. Expand Test voice for the same English phrase matcher used by the game. Try different pronunciations and add common transcriptions. The typed transcript test also works without microphone access.
- Save before leaving. Rehearse saves a draft automatically and lets you play through a scorecard preview. Rehearsals send speech clips for transcription but never publish a link, count as an attempt or upload a replay. Publishing locks the edition.
- Analytics covers Beat My Time runs. Plays include starts, including abandoned attempts. Think time excludes the pass penalty. Invite conversion counts first-time invite visitors who later completed that edition in the same browser. Replay starts count unique guests starting at least one friend replay, divided by guests offered a replay, including those who still had to play. These are guest counts per edition, not verified identities, full watches or confirmed social sends. Link and playback events only begin after upgrade. The Games list also includes legacy room statistics.

## Directing the round

Publish exactly seven ordered clues. Each has a ten-second deadline. Shorter drafts can be rehearsed. Passing adds two seconds to the time already used. The round ends at 70 seconds including penalties or when the last clue is done. Media clips can end before the clue deadline.

- Photo — try zoom out, gradual focus, or silhouette. Use PNG with transparent surroundings for silhouettes. Opaque photos use a two-tone treatment. Scrub the Studio preview to see any moment and use the circular arrow to restart. Each effect resolves after eight seconds. Use Plain for animated GIFs to keep motion throughout.
- Video — choose a starting second, a clip length and optional mute. Use “what happens next?” with a short cut, or ask players to name a dance without the soundtrack.
- Audio — upload a sound, select a half-second fragment, leave players several seconds to guess. Encourage headphones so the sound does not enter their mic.
- Text — use a short phrase, initials, a quote or visual riddle. A prompt can also accompany any media. Keep prompts and after-answer punchlines short enough for a phone.
- Add optional punchlines for the post-game answer sheet. Hide the answer from cover art, title, prompt and teaser. The cover and teaser are public at release.
- File support: JPEG, PNG, WebP, GIF, MP4, WebM, MP3, M4A, WAV and Ogg. Maximum 32 MiB each. Use browser-compatible encodings e.g. H.264/AAC MP4, MP3 or AAC. The app validates file signatures, not codec compatibility. Check playback in the target browsers. Remove EXIF and private metadata before uploading.
- Clip start and length are **playback controls**, not destructive edits. A zero length uses the available playback up to the timer, with Repeat controlling looping. For a freeze, select a nonzero clip length, disable Repeat and enable Hold last frame. Browser volume adjustment support varies by device. Trims are approximate. Upload pre-cut media if exact timing matters or any part of a file should stay private. Upload only content you have permission to share.
- Use Save draft before navigating away. Studio uses manual saves. Take down a live or scheduled game to edit it, then publish again. Duplicate still copies a published game into a new draft. Delete permanently removes a game and its scores, links and replays. The question bank reuses copies of previously saved clues. Media is a reusable library.
- One scheduled release per local date. The server checks the calendar on each request. No cron service is required. If no daily game is due, any open games are still available. When nothing is available, the lobby shows the next scheduled date if known. Refresh an already open page after publishing.
- Game rows show total starts, finishes and average total time from actual runs, including legacy rooms. These are not unique visitor counts.

## Beat My Time

1. Start from a drop or a personal /p/ link. Invites show the available portrait, category, username, accuracy and adjusted time. Enter a username before granting camera and microphone access.
2. Tap **Enable camera & mic** and allow access to both devices. When the waveform appears, say “Ready” to start. If the transcription service responds but misses the command, tap **Start game**. The game will not start without camera and microphone. Say an English answer, “pass” or “skip”. A red cross and a descending tone signal a wrong guess. Keep trying until the deadline. Use headphones for audio clues. English speech uses DeepInfra. Correct answers and spoken passes are timed at the estimated end of speech. Wrong guesses leave the timer running.
3. One ordered edition, one official attempt per browser guest. The 70-second clock measures active clue time plus penalties, excluding countdown and media loads. The small bar on the clue shows its own deadline. More correct answers wins, then lower adjusted time rounded to a tenth. Equal results tie. Camera and microphone record locally with a setup portrait. After the last clue the recording continues for two seconds.
4. Review your run, compare with any friend who sent you their link and unlock their available replay. Anyone who already finished sees the comparison immediately. Only fresh attempts require an active release. Keep the original tab open until saving completes. Starting consumes the attempt even if abandoned. The server accepts submissions for ten minutes.
5. **Share my time** publishes the score, available portrait, JPEG scorecard and available recording together. Keep the tab open during upload. Local media is lost on reload. Anyone with the link can see the score and image. The shared recording requires completing the same edition and expires after seven days. Making a link private removes shared media. Copies or previews saved by others can remain. **Send image + link** hands the JPEG and caption with the challenge URL to supported share sheets. If the destination drops either, use **Save image** and **Copy caption & link** separately.

## Updating an existing installation

Preserve the database and Blob store. Back up before deployment. The schema adds performances, footage, score_images and pulse_events tables and indexes automatically on server startup. This update also creates a voice_limits counter table and requires DEEPINFRA_API_KEY for voice. New scores are independent of legacy /c/ rooms, which retain their original rules and links. Use a preview deployment with isolated storage first. Test a published drop in two guest profiles, including mic access, replay playback after completing the game, private link revocation and an existing room. Verify on mobile Safari and Chrome with actual devices. No production changes are made by extracting this archive.

## Operation

- Local play keeps the whole data directory private, backed up and persistent. It contains the SQLite database, media and optional Studio key file. To back up locally stop the app, copy that directory, then restart. Restore together with the matching code version. Do not mix a production database with test data.
- Production on Vercel uses Neon for rooms, scores, Studio sessions and metadata, and Vercel Blob for Studio files and reaction recordings. Set `DATABASE_URL` to the Neon pooled connection string, `STUDIO_KEY`, `BLOB_READ_WRITE_TOKEN`, `BLOB_ACCESS` matching the store, `SECURE_COOKIE=1` and `EDITOR_TZ`. Tables are created in schema `beargo`. Run `npm run migrate` if you want to apply the schema before the first request. The first request also applies it.
- Studio files up to 32 MiB upload from the browser straight to Blob. The Vercel Function only issues a short-lived token, so the 4.5 MB Function body limit does not apply. New replays use encrypted chunks up to 2 MB per request through the app, with a 24 MB total limit. Replay keys live in the database. The player downloads the entire recording before playback. Browser recording format and playback support vary.
- Camera and microphone use the browser APIs on `https://beargo.pro`.
- The default host is 127.0.0.1, port 3000. Configure HOST, PORT, DATA_DIR and EDITOR_TZ as needed. Set STUDIO_KEY to a long random secret (minimum 16 characters) for managed deployments. Otherwise the first start creates a private key in DATA_DIR. To rotate, stop the server, change the secret and restart. Admin sessions last eight hours and survive restarts when they are stored in the database.
- Example Docker run for local testing:
  
      docker build -t beargo .
      docker run --rm -p 127.0.0.1:3000:3000 -v beargo-data:/app/data beargo

  For hosting put the app behind HTTPS, pass a protected STUDIO_KEY, set SECURE_COOKIE=1 and limit access to Studio. Allow 32 MiB upload bodies and HTTP range requests. Serve from the origin root. Do not serve the data directory or source tree. No automatic hosting or public deployment is included.
- Run `node --test tests.mjs` for an isolated integration test. Optional FIXTURES points at a folder with test.mp4 and test.wav to cover those uploads as well. Tests create and discard their own temporary content. Verify camera, speech, sound permissions and the Rehearse flow on real devices before launch.

## Boundaries

Local play is a single-host pilot for trusted groups. SQLite transactions protect score updates, private media stays on local disk, and reaction data stays in SQLite. Production uses Neon transactions with row locks for crowns, durable Studio sessions, and Blob object storage for media. There is still no transcoding, malware scanner, robust anti-cheat, moderation suite or age assurance. The client receives aliases and reports timings. Browser guests can reset their identity. Do not award real prizes. Before broad public use add stronger identity, reporting/moderation, abuse controls, deletion and retention tooling, privacy and child-safety review, verified speech timing and appropriate infrastructure.


Scores and shared photos persist until removed or administratively deleted. Shared recordings stop being accessible after seven days. Storage cleanup runs on server startup and periodically on the local server. Long-lived serverless instances can defer physical cleanup. Keep the guest cookie to manage your links.

The character sticker was created for this app. Paw icon supplied by the owner. Poppins and DM Sans include license notices in public/fonts.

