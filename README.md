# Memoir

Voice memos that write themselves down.

**Open it:** https://posener.github.io/memoir/

- Sign in with Google.
- Tap the red button and talk. The recording becomes a transcript and a short summary.
- Edit either one, or have the summary written again from the edited transcript.
- Choose the date, a time if you like, the people it is about, and tags.
- Read your memos as a feed, newest first, or in a calendar that marks the days with memos. Filter by people and tags.
- Get one summary of all the memos about a person or a tag, or have them read aloud.

It installs as an app: on a phone, tap **Install as an app** on the home page. It opens offline with the memos kept on the device.

The page is plain HTML, CSS and JavaScript with no build step. The server in `sync/` is a Cloudflare Worker with a D1 database. It uses Workers AI to write transcripts and summaries, and it does not keep recordings.
