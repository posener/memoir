# Memoir: specification

## Memos

- Everything needs a Google sign-in.
- A new memo is recorded with the microphone, or written by hand with "Write", on its left. The two are joined into one button, of
  which only the microphone is red. They are in one row with "Summarize" and "Listen", under the filters. The calendar has only the first two. Claude can add written memos too.
- A written memo uses the same form as a recorded one, with its text first. When it is saved without a summary, one is written
  then. If that fails, it is saved without one. One left with nothing in it is not kept.
- After recording, the transcript is written, then a summary of one to three sentences in the memo's language.
- Transcript and summary can both be edited, before saving and later. "Regenerate" writes the summary again from
  the current transcript, or "Write summary" when there is none, a button with an icon. "Undo" brings the earlier one back. A note shows when the transcript changed after
  the summary was written.
- A memo has a date (today unless changed), an optional time, any number of people and any number of tags. In the form, the box
  that finds or adds a person or a tag stands beside the title, and the choices are below it. Of the people, only those on the memo show until something is typed. Then all
  the people that fit show, and after them the Google contacts that fit and are not in the list, when Google Contacts is connected.
  Choosing a contact adds a person linked to it. Last comes adding what was typed as a new person, unless someone has that name.
- People are the app's own list, added while editing a memo or on the People page. Where the browser allows it
  (Chrome on Android), people can be added from the phone's contacts, with their photo if the contact has one. Editing a person has
  "Choose from contacts", which takes the name and photo of a contact, and "Remove photo". Only the name and a photo of 96 by 96
  dots are kept. The phone gives a contact once, when it is chosen, so this makes no lasting link. Google Contacts does.
- A person's photo shows beside the name on memos, in the form, in the people filter and on the People page. In the last two, someone without
  a photo has the first letter of the name.
- A memo that is not saved yet, recording included, is kept on the device and offered again on the next visit.
- Deleting asks first and cannot be undone.

## Google Contacts

- The People page has "Connect Google Contacts". It takes the person to Google's page and back, to allow reading the contacts
  saved in a Google account, only reading. People are then linked to the one contact with the same name, and so is a person added later.
- A linked person has a contact icon beside the pencil, which opens the contact in Google Contacts in a new tab. The name and photo
  follow the contact. A name that another person in the list already has is not taken.
- In "Edit person" a linked person's name is fixed. There are "Choose another contact" and "Unlink", which keeps the name and
  photo; one unlinked by hand is not linked again by itself. For the others there is "Choose from Google Contacts", instead
  of the phone's contacts once Google Contacts is connected.
- The contacts are read again when People is opened, at most once a day, and with "Check now". This is a short trip to Google's page
  and back, because Memoir keeps no key to the contacts. It is skipped while reading aloud.
- "Disconnect", which asks first, removes all links and keeps names and photos. Connecting is per device, but the links are on all of them.
- Only a linked contact's ID, name, photo and the photo's address are kept. The names, IDs and
  photo addresses of the other contacts are kept on the device until the next check, to offer them in a memo's form. They are never
  sent to the server, and go away with "Disconnect" and signing out.
- The browser asks Google directly, with the People API of the project `memoir-519301`. Google shows a warning that the app is not verified.

## Screen lock

- "Screen lock" in the menu is a switch, off at first and kept on the device. It shows where the device can check who holds it: a
  fingerprint, a face, or the device's own PIN or password. Switching it on or off asks for that check.
- While it is on, Memoir opens covered, with only "Unlock", and asks at once where the browser allows it. It locks again after a minute away:
  out of sight, or in sight while another window or app is in use. Loading the page again within the minute does not ask. A new window
  always asks. Recording and reading aloud go on behind the cover.
- It covers `connect.html` too, so Claude cannot be connected while Memoir is locked.
- It hides the memos, and does not encrypt the copy on the device. Someone who can use the person's Google account on the device can
  still sign in again. The way back in when the check does not work is to clear the site's data and sign in again.
- The check is the browser's (WebAuthn), with a key made on the device. Memoir keeps only the key's ID, on the device. Signing out switches the lock off.

## Views

- Feed: grouped by day, newest first. On one day, memos with a time come first, latest first. A row with the
  year stands above the memos of each year but this one. It sticks below the top bar until the next year takes its place.
- Calendar: a month, with up to three dots on a day with memos. Choosing a day lists its memos below.
  Tapping the month above it shows the twelve months, and tapping the year shows twelve years, to jump to one. Those with
  memos have a dot, and the arrows go to other years.
- Both views can be filtered by people and tags, each a drop-down with checkboxes that stays open while choosing. A memo
  shows when it has any of the chosen people and any of the chosen tags. Tapping a person or tag on a memo filters by it alone.
- The magnifier beside the filters opens a search box. It keeps the memos that have all the typed words, or parts of words, in the
  transcript, the summary, the people or the tags, in both views and together with the filters.
- The page of one memo shows its date, summary, people and tags, and the transcript on a card.
- The feed, the calendar, the rows of the menu and the buttons of the recording page have icons. The two views show only the icon. The app's
  own icon stands before its name in the top bar.
- The top bar stays in sight while scrolling: the one with the views and the menu, and the one with Back on other screens.
- The hamburger button slides the menu in from the side, and a tap beside it closes it. It has People, Tags, the
  text size, the text font, "Keep screen on" and "Screen lock". At the bottom are installing, connecting Claude and who is signed in, with a sign out button beside the name.
- People and Tags are lists with the number of memos beside each name. Choosing one shows only its memos in the feed. The
  small pencil beside it changes its name, everywhere it is used (a linked person's name comes from the contact). A person can also be removed there; the memos stay.
- Two people cannot have the same name. Giving a tag the name of another one joins the two, after asking.
- The text size is small, medium (at first) or large, and is kept on the device. The smaller it is, the closer the
  feed is set, so more memos fit on a screen.
- The app is in one font, Assistant. The summaries and transcripts of memos can be in another, chosen in the menu and kept on the
  device. All the fonts offered have Hebrew and Latin letters, and come from Google Fonts.
- "Keep screen on" is a switch, off at first and kept on the device. While it is on, the screen does not turn off by itself as
  long as Memoir is in front. It shows only where the browser can do this, and a phone may refuse, such as when its battery is low.
- The summary and transcript of a memo mostly in Hebrew or Arabic stand on the right, also when they start with an English name:
  in the feed, the calendar, its own page and the edit boxes. Summaries of many memos do too. The date, the time, the headings,
  the people and the tags stay on the left. Light and dark follow the device.

## Summarizing and listening

- The buttons "Summarize" and "Listen", under the filters in the feed, work on the memos the filter and the search show, or on all of them when there is neither.
- Summarize opens a page with one summary of about 150 words or less, put together by subject, in the language of most of
  the memos. It is not saved. "Read aloud" reads it. When the memos are too long together, the newest are sent in full and
  older ones by their summaries; the page says how many are covered when some are left out.
- Listen reads the summaries of the memos one after another, newest first, each after its date. A memo without a summary has its
  transcript read. The player at the bottom has back,
  play or pause, next and stop. It is there only while reading or paused, on every screen, and goes away at the end. Back starts the memo again, or goes to the one
  before within its first three seconds. Recording stops it.
- The voice is the device's own (the browser's speech synthesis), because recordings are not kept. The language is told by
  the letters: Hebrew, Arabic, Russian and others by their own, and Latin letters by the device's language. When the device
  has no voice for it, the player says so.

## Installing

- The menu has "Install as an app" until Memoir is installed, on phones and computers. On a phone the sign-in page has it too.
  The feed does not. In Chrome it opens the browser's own install prompt, and shows only when the browser offers one. On iPhone and iPad it explains Add to Home
  Screen, and "It is installed" puts it away, because the browser cannot tell.
- The `id` in `manifest.webmanifest` is `/memoir/`, and must stay so. Browsers read it from the root of the address, so `./` is the same
  app as any other of posener.github.io that says `./`, such as chessopenings, and Chrome opened Memoir in that one's window.
- When the app is opened again after a new version was published, it loads the new one by itself, except while recording,
  editing, reading aloud, or with a summary or dialog open.

## Recording

- Recorded in pieces of one to two and a half minutes, cut at a pause, and written down while recording goes on.
- The names in the person's People list go to the speech model with each piece, as a hint for recognising and spelling
  them. The hint is short (about 400 letters): people in the most memos come first, then the newest.
- If writing down fails, the recording stays on the device and "Try again" sends it again.
- If the server cannot read the browser's audio format, the piece is sent again as WAV.

## Claude

- Memoir is a custom connector for Claude, at `https://memoir.chess-e72.workers.dev/mcp`.
- "Connect to Claude" in the menu opens `connect.html`. Its button opens Claude's form for adding a connector, filled in. The
  person presses Add and Connect there, and then Allow back on `connect.html`, signed in to Memoir. Claude has no way to skip
  these. The page also gives the address, for when the form does not open.
- Once connected, the menu says "Connected to Claude" with a Disconnect button beside it, which asks first. `connect.html` can
  disconnect it too. Signing out of the app
  does not disconnect it.
- Claude can do all that the app can with the data: search, read, add, edit and delete memos, and add, rename and remove
  people and tags. It cannot record, and it uses none of the day's AI requests, because it writes summaries itself.
- Deleting memos, removing a person, joining two tags, and changing more than 5 memos at once first answer with a preview
  and a code, and change nothing. Claude is told to ask the person, and to send the code only when they agree.
- A memo that changed on a device in the same moment is left alone, and Claude is told.
- Only Claude's own return addresses are accepted. Its tokens work only at `/mcp`, and the app's do not work there. An access
  token lasts an hour. A connection not used for 400 days ends.

## Account and server

- Sign-in works the same way as in posener/chessopenings: a trip to Google's page and back, no client secret. Memoir has
  its own Google Cloud project, `memoir-519301`, whose client lists `https://posener.github.io/memoir/` as a redirect
  address. The client's ID is in `store.js` and in `sync/cloudflare.config.ts`, and must be the same in both.
- Google's consent screen links to `about.html` as the home page, which says what Memoir does and what it uses from a Google account, and
  to `privacy.html`. Keep both true when what is stored or read changes: Google checks them.
- Google checks that `posener.github.io` is the owner's with a tag on the home page of the repository `posener/posener.github.io`.
- `sync/` is its own Cloudflare Worker, `memoir`, with its own D1 database. It stores Google's account number,
  hashed session tokens, hashed tokens of Claude's connections, memos, people and a daily count of AI requests. No email, account name or recording.
- Speech to text is Whisper large v3 turbo and summaries are Gemma 4, both on Workers AI. An account may make 400
  requests a day.
- The device keeps a copy of memos and people. Changes are saved there first, then sent. The newer copy of a
  record wins. Signing out clears the device.
- Browsers may call the server only from the live site, or from port 8767 on the local machine.
- Storage keys start with `memoir.`, because other apps share the address posener.github.io.

## Files

| File | What it does |
| --- | --- |
| `app.js` | screens |
| `about.html` | the public home page, also for Google's review |
| `privacy.html` | what is stored, for people signing in |
| `store.js` | account, the device's copy, sync |
| `connect.html`, `connect.js` | letting Claude in, and disconnecting it |
| `lock.js` | the screen lock |
| `recorder.js` | microphone |
| `speaker.js` | reading aloud |
| `lib.js` | small functions without a page |
| `check.js` | checks of `lib.js` and the server |
| `sync/` | the server; `sync/dev.js` runs it locally with made-up speech and summaries |
| `sync/src/claude.js`, `tools.js` | what Claude signs in to, and what it can do |

## Checking and publishing

- Run `node check.js` after any change (Node 22.13 or later).
- To try it locally: `node sync/dev.js`, serve this folder on port 8767, and set localStorage `memoir.server` to
  `"http://localhost:8787"`.
- The repository is public. Keep secrets and personal data out of it.
- A push to `main` updates the live site.
- A push to `main` that changes `sync/` or `lib.js`, which the server uses too, also publishes the server, with `.github/workflows/server.yml`: new files in
  `sync/migrations/` are applied first, then the Worker is deployed. It uses the repository secret `CLOUDFLARE_API_TOKEN`,
  which may edit Workers and D1 in the Cloudflare account. Without the secret it publishes nothing and says so.
- By hand, from `sync/`: `npx cf d1 migrations apply <database id>`, then `npx cf deploy`.
