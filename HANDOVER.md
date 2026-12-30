# Daily Bread Online — handover notes

Read this first when continuing work on the site in a new chat.

**Owner:** John Enarson (Ariel Media). **Live:** https://dailybreadstudies.github.io/dailybread/ (GitHub Pages, repo
`dailybreadstudies/dailybread`, branch `main`). Planned domain: **dailybread.online** (not yet connected).
Purpose: a free companion site for the **Daily Bread** Messianic one-year Bible reading plan (5787: 4 Oct 2026 – 24 Oct 2027),
helping readers read the whole Bible in a year and pointing gently to the printed journal (arielmedia.shop/collections/dailybread).

**Working agreement:** change, test in a browser (Playwright, desktop + phone + dark), then commit and push to `main`;
GitHub Pages publishes in a minute or two. Always `git pull` first — other sessions (e.g. the Bible-maps work) also push here.

## Pages
- `index.html` — **Today** (the daily readings). First-time visitors to the home page are sent to About once (`dbs-visited`).
- `contact.html` — **Contact** form (linked from every footer: “If you find a mistake, please let us know”). Sends through Web3Forms
  (account arielmedia@thewatchman.org, free plan: 250 messages/month, 30 days of history in its dashboard). When dailybread.online is
  connected, add the new address to the form's settings at web3forms.com. `contact.html?from=…` pre-fills “Where”.
- `progress.html` — **Progress** (same reader script, `data-page="progress"`).
- `about.html` — **About**: full-width scrolling page with its own `<style>`; journal photo `assets/img/journal*.jpg` with parallax.
- `listen.html` — **Listen**: the Daily Bread for Busy Moms podcast (today's episode with its readings, recent episodes,
  podcast-app links, Patreon).
- `learn.html` — **Learn**, in the About page style (full-width sections, reveal on scroll): hero; Study tools (9 icon tiles:
  languages, word study, maps, family trees, archaeology, calendar, whole Bible, listen, progress); *Messiah in the Torah*
  (arielmedia.shop/products/torah-2vol-set-te, assets/img/messiah-in-the-torah.webp + .png fallback, transparent, 760px wide, live "This week: <portion> … Volume I/II");
  Daily Bread Torah Class over the photo assets/img/torah-class-wide.jpg (larsenarson.com/torah; one lesson per portion;
  **$29/month and the 2-week trial are written in the page — update if they change**). Planned next: Introduction to the Bible.
- `kids/torah-portions.html` (Dec 2026): the Kids copy, made by `tools/make_kids_pages.py` (`python3 tools/make_kids_pages.py torah-portions.html` makes just that page) — Kids look, the table alone: no commentary column, no week's commentary, no book band; the week is marked from data/kids/days. The portion's name on Kids Today (and over the Torah reading) opens it, in every language.
- After the Torah reading on Today (Classic only), one quiet line: "Go deeper into <portion> with … Messiah in the Torah … Torah Class".
- `torah-portions.html?d=DATE` — **Torah Portions** (Dec 2026): the journal's table of all 54 portions (meaning, Torah, standard Haftarah, suggested
  Apostles; dotted bracket = may be read together), written straight in the page from the 5787 journal pp. 11–14; every passage opens in the Bible reader as only that selection, on one page with its range as the title (the whole Torah portion too: `./?r=GEN.44.18-47.27`, `GEN.12-17`; `./?r=ISA.42.5-43.10`, parts joined by `_`: `ISA.27.6-28.13_29.22-23`; `parseSelection`/`renderSelection` in reader.js; English numbering). Not in the menu: opened from the
  portion's name on Today (dotted underline; Kids has its own copy, below). assets/portions.js marks that day's row (both rows of a double portion, none in a
  feast week), shows that week's commentary teaser at the foot when data/commentary.json has one, and puts a book icon in the last column
  for every portion in commentary.json (→ `read.html?p=vayigash`, the article by portion name, without a date). Then an ad for the two-volume set.
- `maps-test.html` — copy of index for trying map changes (keep its settings panel and blessings in step with index).
- Shared top bar on all pages: John's SVG wordmark (assets/img/logo-dark.svg, inlined in each page, fill = theme heading colour, 15px tall; on phones the logo is centred with the menu below it) + TODAY · PROGRESS · LISTEN · LEARN · ABOUT · KIDS (+ GIVE; right end reserved for future sign-in). The menu is written into
  every Classic page by `python3 tools/set_menu.py` (edit MENU there). On phones it takes two rows (TODAY PROGRESS LISTEN LEARN /
  ABOUT KIDS GIVE, top bar 122px); passage search is hidden from 701–880px. Passage search ("Go to … Gen 1", `#quick-go`) sits at the right end of the top bar on desktop only (scrolls away with it; hidden on phones). The Bible / calendar / A/א buttons stay pinned.

## Listen to the readings (BSB audio)
- Today: the LISTEN row closing the readings list has a dropdown (chevron after the name) to choose **Daily Bread for Busy
  Moms** or **Berean Standard Bible by Bob Souer**; the choice is remembered (`src` in `localStorage['dbs-podcast']`).
  With the BSB, play runs all the day's readings in turn in the docked player ("Torah · Genesis 18:15–33"), and the reading
  being read is marked in the list. On a day without a podcast episode the row offers the BSB alone (no dropdown).
- The day's readings play as **one track**: `measure()` in podcast.js reads each chapter file's length (from its
  header), then the seek bar, times, back 15 s and lock-screen skip run across all of them; ⏮ ⏭ beside play jump to the
  previous/next reading (⏮ once = start of this reading, twice = the one before), and a small break in the bar marks where
  each reading begins. Until the lengths are in (or if one fails) it falls back to one file at a time. On phones the
  multi-reading player has two rows (title + bar, then buttons).
- Where you stopped is remembered per day (and per Bible chapter) in `localStorage['dbs-podcast'].pos['q:day:DATE']`
  ({ i: file, t: seconds in it, T/L: place and length of the whole }); play resumes there, and the LISTEN row then reads
  "Apostles · 6 min left". Listening to the end clears it.
- Swedish: the row reads "Ljudbibel 4 läsningar (SFB98)" (`kind`/`short` in the spec; SFB98/SFB15, plus "dramatiserad"), the
  dropdown keeps the full names. Changing the recording's edition (98 ↔ 2015) also changes the Bible text when that is a
  Folkbibeln; the 1917 and the DBV stay, and changing the text never changes the recording (`chooseSvAudio`, 23 Dec 2026).
- Bible reader (`?r=GEN.1`): a ▶ after the chapter heading plays that chapter.
- Audio: public-domain BSB read by Bob Souer (CC0), straight from OpenBible.com
  (`https://openbible.com/audio/souer/BSB_01_Gen_019.mp3`: book number, OpenBible code — TIT is `Tts` — 3-digit chapter).
  Code: `audioItems` in assets/reader.js builds the list; `DBPodcast.toggleQueue` / `listenItem(date, spec)` in podcast.js play it.
- Readings that start or stop inside a chapter start/stop at an **estimate**: share of the chapter's read-aloud text before
  that verse × the file's length, starting `LEAD` (5 s) early, stopping `TAIL` (2 s) late; the last `FADE` (1 s, real time at any speed) fades out smoothly (a 30 ms timer near the end, eased curve) so listeners hear the cut is approximate. No fade-in at starts. iPhone/iPad ignore `audio.volume`, so there it simply stops.
  Section headings and cross-references are not counted (`SILENT` in reader.js).
- The audio is the stock BSB: it does not follow the emendations (e.g. Gehenna) or the Messianic filter.
  Classic only for now (Kids pages don't load podcast.js).

## Daily Bread for Kids (kids/)
- Same reader, Kids look: `kids/index.html` + `kids/progress.html` are generated from the Classic pages by
  `tools/make_kids_pages.py` (run it after editing index.html/progress.html); `kids/about.html` by hand.
- Menu: Classic shows TODAY · PROGRESS · LISTEN · LEARN · ABOUT · KIDS; Kids shows TODAY · PROGRESS · ABOUT · CLASSIC (+ GIVE).
- Plan: the whole 5787 Kids year is loaded (4 Oct 2026 – 24 Oct 2027, 386 days).
- Style: `docs/KIDS-STYLE.md` (black to read, jungle teal to tap, golden yellow for here/well done, berry for holy days; Baloo 2).
- Defaults for a new reader (reader.js `settings`): Auto, Serif, Justified Text on, Verse Numbers on, Margin Subtitles on, LORD, original languages off, Apostles in Greek, Messianic Filter on, Hebrew Names off. Saved settings are kept. Kids: the journal says Yeshua, Messiah, Torah. Reading-plan options hidden.

## Podcast (Daily Bread for Busy Moms)
- The podcast follows the plan day by day (titles like "Sunday 18 Oct - 7 Cheshvan", out the evening before).
- `.github/workflows/podcast.yml` runs `tools/fetch_podcast.py` every two hours and commits `data/podcast/moms.json`
  (date → title, mp3, length). Run it by hand from the Actions tab ("Podcast episodes" → Run workflow).
- `assets/podcast.js/.css`: a LISTEN row closes the readings list on Today when the day has an episode; playing docks a
  player at the bottom (pause, back 15 s, speed 0.75–2× incl. 0.85 and 1.15, remembers where you stopped, lock-screen controls). Not shown on Kids.
  A Kids podcast can reuse it with its own feed file.

## Code
- `assets/history.js` — when each history entry / calendar note falls (shared with `tools/build_history.mjs`).
- `assets/reader.js` — everything on Today/Progress (one IIFE). `assets/reader.css` — all styles and colour tokens
  (Light, **Sepia**, Dark, Auto via `data-theme`). `assets/maps.js/.css` — Bible maps (separate work stream).
- Data: `data/bsb/` (BSB text + notes), `data/days/<date>.json` + `data/days/index.json` (days **and** each day's
  readings as `plan`), `data/orig/` (Hebrew MAM + Greek SBLGNT with textual notes), `data/words/` (STEPBible word study),
  `data/maps/`. Rebuild commands are in `README.md`; the whole 5787 plan (4 Oct 2026 – 24 Oct 2027, 386 days) is loaded from
  the journal PDF: `tools/journal_to_plan.py` → `tools/plan-5787.json` → `tools/make_days.py` (see README).
- Hebcal (Today info, special days, Shabbat/candle times) is fetched live in the browser; it cannot be reached from the
  build workspace, so tests mock it with Playwright routes.

## Today page, top to bottom (current design)
1. Date title "14 Oct. / 3 Cheshvan" (‹ › for previous/next day); bold + accent on Shabbat/Yom Tov.
2. Weekday line in small sans caps ("SHABBAT" on Saturdays) + special days after a comma ("MONDAY, ROSH CHODESH DAY 2");
   tapping a special day shows Hebcal's explanation in a bubble.
3. "Torah Portion: Noach (Noah)".
4. Readings list: circle (tap = mark/unmark complete) · SECTION · reference (tap = open reading); references aligned.
5. "Today" box (always labelled Today / Today in History, whatever date is shown; Hebcal, Shabbat/candle lighting "for Shabbat" or for the festival) + John's own calendar notes
   (they replace Hebcal's description for the same day), then **"Today in History"** entries (long ones clamp to
   3 lines with "more"). Source: `data/history.csv` -> `node tools/build_history.mjs` -> `data/history.json`;
   date logic in `assets/history.js` (see README).
6. "Take a moment to pray before reading the Scriptures." ⓘ + collapsible **Traditional Blessings** (remembered);
   last blessing indented "Jewish disciples pray:" ⓘ. Hebrew blessing lines always show, whatever Original Languages is set to (John, 26 Dec 2026).
6b. The Torah reading's italic subtitle starts with "Fourth reading from the Torah Portion · …": `reading` (1–7) on the Torah
   portion in each day file, set by `tools/make_days.py` (counted through the days of a weekly portion; not on Pesach, Shavuot,
   Rosh HaShanah, Yom Kippur, Sukkot or Vezot HaBracha, whose readings are festival readings).
6c. **Chazak** (26 Dec 2026): under the last verse of the Torah reading that completes a book: "Chazak, Chazak, v'nitchazek" (italic,
   the "Well done!" style), its English and one line about it. Always shown, not only when marked complete; Classic and Kids, Swedish and
   Hebrew too. Found from the passage (`TORAH_ENDS`, `endsTorahBook` in reader.js), so new plans need nothing: Vayechi, Pekudei,
   Bechukotai, Massei on Shabbat, and Deuteronomy on Simchat Torah.
7. Each reading ends with Previous · **Mark <Section> Complete** · Next (soft blue when complete; then auto-advances
   to the next unfinished reading after ~1 s), plus the journal line after the last reading.

**Copy-text / ebook pills (Dec 2026):** "Copy the text of the day’s readings" and "The day as an ebook" (open to everyone on the Classic site since 13 Dec 2026; the ebook adds the personal study tracks only for the study-track accounts, as before; both always give the Bible text in the DBV, whatever translation is chosen — the licensed texts are for reading on the site only: with another text shown, the day is opened as `index.html?d=…&dbv=1` in a hidden frame (`dbvPage`, `window.DBDay` in reader.js; `FORCE_DBV` makes `useSfb()` false there, nothing saved)) are two
faded pills at the very foot of Today, under the credits (`#day-tools`, filled by reader.js with the day header; in the
Bible view only "Copy the text": the passage on the page with its translation notes at the end, `bibleCopyText`), no longer icons beside each reading’s heading / the last reading. Both begin with the day’s opening (`dayIntro` in reader.js: the date, the week's Torah portion and its meaning (`portionLine`), the Today box, Today in History, the calendar intro, and “Remember to take a moment to pray and bless God before reading the Scriptures.”, followed by the middle, Messianic blessing in English, `messianicBlessing`, 25 Dec 2026) — the ebook as a first chapter “Today”. In the ebook each reading is followed by a chapter “Translation Notes” (skippable in ebook apps): each note as `41:45 "Pharaoh gave Yosef the name Zaphenath-paneah" gloss`, the quoted words being the clause around the note's marker (reader.js `notePhrase`: back to the last . ; ! ?, or past commas until six words). The small copy icon beside the last reading (copies the day’s references) stays.

## Day complete → Dig deeper
When every reading of a day is marked complete, “Well done!” (in the blue `--done` colour; Kids: “Great job!” in teal)
appears right under the “All 4 readings done” line, followed by one line: readings complete · Review your progress · the journal sentence (Dec 2026: the Dig deeper options box was dropped; the last reading's **Dig deeper** button leads on). Earlier: below a rule a **Dig deeper** link (the last reading’s “Return to Start” button is now “Dig deeper” too): *Word study* opens
`deeper.html?d=DATE` (Kids: `kids/deeper.html`, made by `tools/make_kids_pages.py`; page script `assets/deeper.js`).
There, one Hebrew word (Torah) and one Greek word (Apostles/Gospels) are shown as flashcards (see below): only the word
(no transliteration), so the reader can practise reading it and guess, then turning the card shows the transliteration, the gloss, a short definition
(Hebrew only), the verse with the word marked, how often it is used, a link to the reading and STEPBible. Words are picked
per day by `python3 tools/build_word_picks.py` → `data/word-picks.json`, `data/kids/word-picks.json`; choose a word by
hand in `tools/word-picks-fixed.json`. **Safe for all ages (Oct 2026):** the picker never takes a word whose meaning is sexual or bodily, and the verse shown with it must be clean too (no lying with, prostitution, adultery, discharges, nakedness …); Kids are stricter (also circumcision, womb, pregnancy, drunkenness, gore). Rules: `UNSAFE_GLOSS`/`UNSAFE_VERSE`/`KIDS_*` in build_word_picks.py; block a Strong's number by hand in `tools/word-picks-blocked.json`. Re-running keeps every pick that still passes (so decks stay stable; `--fresh` re-picks all). Hand-chosen words in word-picks-fixed.json skip the check. Readers' decks drop any word no longer in the picks (practice.js). **Commentary** (Classic only): in weeks listed in `data/commentary.json` (keyed by the parasha name in the day files),
the page also shows one section of Lars Enarson’s *Messiah in the Torah*, Vol. I (Hebrew words in it are wrapped by `hebrewize()` in deeper.js as `<bdi class="cm-he">`: SBL Hebrew, 1.14em, line-height 1 so line spacing is unchanged), ending with a short note pointing to
the book and the Torah Class (learn.html). The Dig deeper box then shows a second option, “Commentary”
(`deeper.html?d=DATE#commentary`). Weeks without an entry show only the word study. Now filled: Lech Lecha (“Abraham Was
a Soul Winner”), Vayera (“The Binding of Isaac”, first part), Chayei Sarah (“Sarah’s Death”), Toldot (“The Birth Right”),
Vayetze (“God’s Unshakable Promise to Jacob”), Vayishlach (“Jacob Wrestles with God”), Vayeshev (“Joseph Is Rejected
by His Brothers”), Miketz (“Joseph Is Exalted”),
and for the rest of Genesis Beresheet (“The Messiah Is the Beginning”), Noach (“The Days of Noah and the Last Days”),
Vayigash (“Joseph Makes Himself Known”), Vayechi (“Jacob Lives”), taken from the textbook PDF with pdftotext -layout; check Hebrew words by hand when adding more.
**Drafts (Dec 2026):** Exodus from Mishpatim to Pekudei waits in `data/commentary-drafts.json` (Shmot, Va’era, Bo, Beshalach and Yitro went public 26 Dec 2026), shown only on John's account (`assets/drafts.js`, loaded before article.js, deeper.js and portions.js). To publish a portion, move its entry to `data/commentary.json`. `"image": ""` = no picture yet (plain dark banner and teaser). Pictures so far: Shmot bricks, Va’era nile, Bo passover, Beshalach marah, Yitro sinai.

**Word study = flashcards (Oct 2026):** the word study is one flashcard box (`#deeper`, driven by `assets/practice.js`;
deeper.js only builds each word's back: the verse in English and Hebrew/Greek, count, links). The day's two words come first:
front = the word ("Can you read it?"), tap/Space turns it, then *Not yet* / *I knew it*. The page always opens on these two cards (a word already answered today is shown again without changing its schedule). When both are answered, the same box
shows the reader's deck: stats, direction (Both ways / To English / From English), the reviews due, “Practise anyway”, “See this
day’s two words again” and “Add the words from earlier days of the plan”. Deck in localStorage `dbs-words` (Kids
`dbs-kids-words`; not in the account sync yet). Each word is two cards: Hebrew/Greek → English, and English → Hebrew/Greek,
which opens once the first way is known. Leitner boxes: Got it → next review after 1, 3, 7, 14, 30, 60 days; Again → box 1,
repeated later in the session. Up to 10 new words a day (Kids 5). Keys: Space turns, 1/← Again, 2/→ Got it.
“Practise anyway” and “See … again” leave the schedule unchanged.
The big meaning on a card comes from `tools/card-glosses.txt` (two or three words where the word has them, e.g. ethnos: “Gentile, nation”; edit there, then run `tools/build_card_glosses.py`), falling back to the lexicon's one-word gloss. New picks need a line there.

**Learn = Dig deeper (Dec 2026):** LEARN in the menu now opens deeper.html (tools/set_menu.py); learn.html only redirects there
(#messiah-in-the-torah and #torah-class → #torah, #this-week → #commentary). The old Learn page's "Study tools" section (with the Joshua 8 map behind it) now closes the page.
The page opens with the header ("Learn" · "Go deeper in the Word.") and the Daily Dose of Hebrew & Greek on one photo (#words-top), a short rule between them, then the sections below; after the commentary teaser,
**Go further in the Torah** (`#torah`, everyone on Classic incl. Your study accounts, not Kids): *Messiah in the Torah* (book in a
16:9 frame) and the Daily Bread Torah Class (Lars in a 16:9 video-thumbnail frame, assets/img/torah-class-wide.jpg) side by side,
stacked below 760px; **the $29/month price and the two-week trial are written there — update if they change**. Your study's
cards come last.

**Layout (Dec 2026):** deeper.html is styled like the About/Learn pages (its own inline styles, `body.dp-rich`), top to bottom:
1. **Daily Dose of Hebrew & Greek** (`#words-top`): the rotating dark photo with the heading on the left and the flashcard box
   (`#deeper`, practice.js) on the right, the card lying on a small deck (`.fc-stack`, the cards still to come tilted behind it);
   the deck's numbers and direction switch are light on the photo. Stacks below 860px.
2. **This week's commentary** (`#commentary`, weeks with an entry): a teaser like Learn's (photo card, title, the first sentences,
   "Read the excerpt"), which opens the excerpt as its own article: `read.html?d=DATE&a=weekly`.
3. Your study accounts then get **Your study** (`#study`): portrait cards (assets/article.css `.pc`, 3 per row, picture filling the card, title on its foot)
   for the day's Henry/Ryle commentaries (→ `read.html?d=DATE&a=prophets|writings|apostles`) and the four tracks (→ `study.html#n`),
   with reading times from the word counts and a "Completed" badge on tracks read today.
Photos: the word study rotates by day: deeper-archaeology every other day, between deeper-scribe, deeper-scribe2 and deeper-scrolls; the commentary
uses the portion’s `image` in data/commentary.json (Lech Lecha caravan, Vayera ram, Chayei Sarah mourning, Toldot Esau, Vayetze Bethel, Vayishlach wrestling, Vayeshev Joseph, Miketz chariot, Beresheet light, Noach ark, Vayigash embrace, Vayechi Goshen); optional `"pos"` sets the background position (e.g. `"50% 22%"`,
else deeper-scrolls. Each photo is a 1920 px JPG (quality ~70–74) plus a 960 px `-sm` version for phones. To add a
portion photo: save both sizes in assets/img/ and set `"image"` (and optionally `"em"`, the words of the title in italics).

**Articles (Dec 2026):** `read.html` shows one article: a full-width banner (photo with gentle parallax, eyebrow, title, "from"
line, switches) then one reading column with a drop cap, then "Next in your study" (up to three cards, unread first) for the
Your study accounts, and "Back to Dig deeper". `a=weekly`: Lars Enarson's excerpt (assets/article.js, everyone; ids cm-eyebrow,
cm-hero-title, cm-hero-from, cm-body kept for the copy button and the ebook). `a=prophets|writings|apostles`: Henry/Ryle
(assets/tracks.js `commentaryArticle`, private). Shared styles: assets/article.css. Today's Dig deeper box and Learn link
straight to the weekly article. The day's ebook reads the four read.html pages and study.html in hidden frames.

## Your study (private study tracks, Oct 2026)
Only for John's and Sofia's accounts (emails stored only as SHA-256 hashes, `READERS` in `assets/tracks.js`; each has her/his own progress; 1 Maccabees and the Didache pre-read are John's only). `study.html` shows four
tracks like Today's readings (#1–#4, tabs at the top, no checklist; "Mark Chapter/Lesson/Mishnah Complete" at the bottom,
then on to the next track). A track stays on the unit marked today until tomorrow ("Next time: … Read it now →" reads ahead).
Messianic Filter switch on Devotional, Early Christian and 1–2 Maccabees (index.json book flag `filter`; the same `messianic` setting as the Bible text); Hebrew switch on
Rabbinics (Vilna text). Dig deeper gets a "Your study" section and hero button; the Dig deeper box on Today gets "Your study";
Progress gets "Your study" (book bars per track, recently read). Never counted in the plan's catch-up. Data in `data/tracks/`,
built by `tools/build_tracks.py` (README). 1 Enoch: David Robert Palmer (2026, public domain; from ch. 40 mostly Laurence), 106 chapters in his numbering (48A, two 104s),
with his notes after each chapter; the markers open them in a bubble like the Bible's translation notes (hover / tap). Odes of Solomon: The Nuhra Version (2021), public domain, set out line by line (Syriac where Coptic/Greek also survive).
Private Bible commentary on Dig deeper (same accounts): after the Lars commentary, one section each for the day's Prophets
(or Haftarah), Writings and Apostles reading (not the optional 5th): Matthew Henry's Concise Commentary (data/comm/henry, all
books; lyteword/mhenry-concise lacks 2 Kings 1), and for the Gospels J. C. Ryle's Expository Thoughts (data/comm/ryle,
expositions with Ryle's own italics kept, typographic quotes; his notes on Luke and John in data/comm/ryle/notes/, a closed
"Ryle's notes on verses …" under each passage, loaded when opened); the sections touching the reading's verses; Messianic Filter switch; About card at the
bottom. Built by tools/build_commentaries.py. With the Messianic Filter on, Henry, Ryle and Murray (only) also say "disciple(s)" for "Christian(s)" as a noun
(tracks.js `disciples`); "Christian" as an adjective, Christianity and Christendom are left as written. They also capitalize God's Temple
(tracks.js `TEMPLE_RE`, not pagan temples, His body, or believers as the temple of the Holy Spirit), and leave "Gospel" as a book name
(John’s Gospel, the Gospel of Luke, this Gospel: `BOOK_GOSPEL`). Pictures: `COMM_IMAGES` in tracks.js (olive tree, canyon, lake; empty = dark placeholder). Since Dec 2026 each commentary is its own article (read.html, above), linked from a card on Dig deeper.
Murray is book `prayer`: each lesson in two parts, cut at the paragraph nearest the middle (66 units); old `murray:N`
marks become `prayer:2N-1` and `prayer:2N` (tracks.js `migrate`, account.js `norm`).
**study.html as articles (Dec 2026):** each track opens on its own full-width banner (`.ar-hero` from assets/article.css; the painted picture from `BANNERS`, its focus in `BANNER_POS`) with the track · book · n of N, the title and the switches on it, the text below in the commentaries' 40rem column and size (drop cap where it opens with plain prose), the About card in the right margin from 1280px (after the text below that; the (i) on the banner opens it, X closes it, remembered in `dbs-tracks-prefs.aboutClosed`, shared with the Henry/Ryle articles, which work the same way), then "Next in your study" cards; no page title or tabs. (Before: each track had a painted banner (`BANNERS` in tracks.js → assets/img/study-<track>.jpg + -sm), full width under the top bar,
full strength with a dark wash and light headings (title set lower), fading into the page above the tools and text.)
Each book has an About card (`data/tracks/about.json`, written by hand, 100–170 words with a translation note), styled like an
illustration card: right margin from 1240px, after the text below that; X closes it, the (i) after "1 Enoch · 5 of 108" opens it
(remembered in `dbs-tracks-prefs.aboutClosed`). 1 Maccabees (KJV) sits between 1 Enoch and 2 Maccabees and was marked read
before the tracks began (`PRE_READ` in tracks.js marks its chapters "before", not a date, so they stay out of the day log). Progress has "On your shelf": four shelves (one per track) drawn like the Bible's, spines on the same
words scale as the Bible (index.json `uw` = words per unit), the Mishnah as its six orders.

**Pirkei Avot in threes (Dec 2026):** book `avot3` (was `avot`, one mishnah a unit): three mishnayot a reading, each chapter
in threes with its last reading taking the remainder (3–5), 34 readings (`groups` in data/tracks/index.json, made by
tools/build_tracks.py). Old `avot:N` marks become `avot3:G` when every mishnah of the reading was marked (tracks.js `migrate`,
also run on synced progress through account.js `norm`).

**Bible commentaries marked Studied (Dec 2026):** each Henry/Ryle article ends with "Mark as Studied", which marks every
section shown (`henry:1SA.18.1`, `ryle:MRK.12.28`: book.chapter.first verse) in the tracks' store (synced with the account).
Studied commentaries get the "Completed" badge on their cards, and appear in Progress → Your study → Recently read (one line
per commentary on a chapter and day, "Bible commentary", linking to the chapter). John (Dec 2026): track them for now, decide
later how to show them; a ready "Bible commentaries" shelf (`commShelves` in tracks.js: the Bible's four shelves, Henry on each
book, Ryle on the Gospels, filling from the sections studied) is kept in the code but not shown. Sizes: data/comm/sizes.json from
`python3 tools/build_comm_sizes.py` (run after build_commentaries.py).

## Swedish Bible text — Svenska 1917 (YouVersion Platform, Nov 2026 — private test)

- Reading Settings → Bible Text → **Translation: BSB · SV 1917**. Shown only to the accounts in `SFB_READERS` in
  assets/reader.js (SHA-256 of the email, like the study tracks).
- YouVersion Platform app "Daily Bread Online" (account: The Watchman International, Inc, non-commercial).
  App key in `YV.key` — YouVersion app keys are not secrets. Swedish Bibles open to the key: SK73 (161),
  SKB Svenska Kärnbibeln (1111), SVEN Svenska 1917 (166). Svenska Folkbibeln 98 is NOT on the platform (only in
  YouVersion's own app); `SWE.sfb98` is ready with `id: null` in case Stiftelsen Svenska Folkbibeln adds it.
- Text fetched live per chapter from `https://api.youversion.com/v1/bibles/{id}/passages/{BOOK}.{c}?format=html`,
  kept in memory for the visit only; nothing stored in the repo. `yvChapter()` converts YouVersion's USFM-class HTML
  to the BSB chapter shape. The platform's 1917 has no paragraphs (one block per chapter, psalms as prose), so
  `sfbReflow()` lays its verses into the BSB's paragraph breaks and puts poetry one verse per line (`flow: true`).
  Its footnotes come as `.yv-n.x` and are shown as Translation Notes.
- With a Swedish text: Swedish book names (`SV_BOOKS`), a credit line under each reading. Hebrew Names (English list)
  is not applied. The Messianic Filter uses its own Swedish rules (`svMessianic`, John's wording Nov 2026):
  Jesus → Jeshua (Jesu → Jeshuas), Kristus → Messias (Kristi → Messias’), evangelium → glada budskapet,
  Judas → Juda, Maria → Mirjam; lagen → Toran, lagens → Torans, possessive + lag ("Guds lag", "hans lag") → Torah
  (not Esther, not Rom 7:21, not "syndens lag" etc.); God's Temple capitalized (`SV_TEMPLE_SKIP` for pagan temples and believers as the temple).
  Döpa/dop and dödsriket are left as they are. Gehenna: in the 12 verses with γέεννα in the Greek, "helvetet" →
  Gehenna, only with the Messianic filter on (`SV_GEHENNA`). Reference previews, audio and word study stay BSB.
  If YouVersion can't be reached, the BSB is shown with a one-line notice.
- Divine Name works on the 1917 (public domain): HERREN/HERRE/HERRENS are wrapped in .lord when converted and
  become ADONAI/ADONAIS or HASHEM/HASHEMS; the Swedish blessings follow the same setting.
- Bible Brain structured text: texts with `json: true` (SFB98, ESV, NKJV, NASB) load the "-json" fileset (SOFRIA,
  `sofriaChapter()`): the publisher's own paragraphs, poetry, section titles (margin titles allowed) and footnotes
  (Translation Notes); NKJV's set has cross-references only (left out) and no divine-name small caps. Falls back to the
  plain verses + BSB layout if the structured file can't be had. SFB 2015 has no structured set (plain + BSB layout).
- Hebrew NT choice (Reading settings → Hebrew NT: Delitzsch · 1995, shown when a Hebrew NT is on): the Bible Society in
  Israel's 1995 Modern Hebrew NT (Bible Brain HBRHMTN_ET), fetched per chapter (`loadOrigH95`), footer credit added.
- Bible Brain texts (SFB98, SFB 2015, ESV, NKJV, NASB 1995; English interface lists only the English ones): fetched through the Supabase function `bible-text` (key in its secret
  BIBLE_BRAIN_KEY); plain verses laid out in the BSB's paragraphs; no filters (licensed). Hidden until `fileset` is set.
- **13 Dec 2026 (John): the English texts (ESV, NKJV, NASB) and the Translation menu are open to every signed-in account**; **since 16 Dec 2026 to everyone, signed in or not** (`transOk()` returns true in reader.js; `sweOk` keeps the Swedish and Hebrew texts on SFB_READERS only). The menu's "Daily Bread Version (DBV)" name and DBV credit line follow the menu. Still John-only: Swedish/Hebrew texts, Hebrew rows, Hebrew NT 1995.

## Interface language — English / Svenska (assets/i18n.js, Nov 2026)

- **21 Dec 2026 (John): English/Svenska, the Swedish texts (1917, SFB98, SFB15) and the Swedish audio Bible are public**, signed in or not. Hebrew (עברית interface, Hebrew texts, Hebrew rows, 1995 NT) stays on John's account: `HE_READERS` in i18n.js, `SFB_READERS`/`sfbOk` in reader.js.

- Globe next to the account button (top bar) and the same globe + initials ("EN") at the foot of Reading settings
  (the Language row at the top of the menu was removed at John's request, Nov 2026). Only the
  accounts in `READERS` in assets/i18n.js see them (same SHA-256 check as the study tracks).
- Choosing a language reloads the page and sets that language's default Bible text (English → DBV, Swedish →
  Svenska 1917); Reading settings → Translation (a dropdown: Daily Bread Version (DBV) — the working title of the revised BSB — with "Adapted from the Berean Standard Bible (BSB).", then the Swedish texts and the ESV)
  can then mix them. First visit follows the browser's language. Stored in localStorage `dbs-lang`.
- How it works: the site stays written in English; with Swedish on, i18n.js swaps known interface texts (SV, SV_ATTR,
  SV_PATTERNS, SV_PARASHA) as they appear, via a MutationObserver. Unknown texts stay English. EXCLUDE keeps it out
  of the Bible text, notes, maps, finds, trees, history and the TODAY box; INCLUDE lets the reading subtitle and the
  blessings heading through. Book names follow the Bible text, not the interface.
- Swedish wording follows the printed journal "Dagligt bröd" (3rd Swedish ed., 5778): Tora / Profeterna / Skrifterna /
  Apostlarna / Haftara, "Veckans Toratext", the portions' Swedish meanings, "27 Nov." dates.
- Hebrew (עברית) is being added as the third interface language: see "Hebrew edition" below.
- Not translated yet (round 2+): TODAY blurbs, This Day in History, maps, finds, trees, Dig deeper, About pages,
  Kids, holiday/event names, account panel, private study tracks' book titles.
- The 1917 has no margin titles (its one heading per chapter stays under the chapter title).
- **Round 2 (21 Dec 2026):** the TODAY box, This Day in History, the archaeology cards and the Kids About page in Swedish.
  - This Day in History and the calendar notes: column `text_sv` in data/history.csv → `sv` in history.json
    (`node tools/build_history.mjs`). Wording from the journal "Dagligt bröd" (DBSE 5778) where it has the entry,
    brought in line with today's English; Bible quotes from SFB98 as in the journal, the rest translated in the same style.
  - Shabbat/Yom Tov blurbs: `about_sv` in the day files (make_days.py keeps it across rebuilds).
  - Hebcal days, Hanukkah, the portion line, Shabbat times and Shabbat Mevarchim: Swedish sentences in reader.js
    (`svFriendlyEvent`, `svHanukkah`, `svTodayLine`, `mevarchimLine(…, sv)`); HERREN follows the Divine Name setting.
    reader.js waits for `DBI18N.ready` (i18n.js is deferred) before drawing the box.
  - Archaeology: each find's `sv` object (title, subtitle, kind, verse, p, facts, captions) and `title_sv` in
    data/finds/index.json; finds.js `localize()`; Wikipedia links stay English.
  - Kids About: data/i18n/kids-about-sv.html, swapped in by i18n.js like the Swedish About page.
  - Kids daily texts (21 Dec 2026): `note_sv` and `about_sv` in data/kids/days (make_days.py keeps both); the journal
    questions in reader.js `KIDS_PROMPTS_SV`; labels "Visste du att?" and "Fundera på".
  - How-to guide: data/i18n/guide-sv.json (English element HTML → Swedish), swapped in place by i18n.js so the videos keep
    working. Weekday-line holiday names: reader.js `svShortEvent`. The finds library is an editor's page and stays English.
  - Still English: maps, family trees, word study, Dig deeper/Learn and the commentary (hidden in Swedish; Lars's
    commentary already exists in Swedish, so don't translate it), the finds library page.

## Hebrew edition (עברית, right to left — started Nov 2026, private test)

Restore point before this work: branch **`backup/before-rtl`** (= main at 7ae96ed, 26 Nov 2026).

**Scope agreed (round 1, John's account only, like Swedish):** Hebrew interface with `dir="rtl"`; Hebrew as a real
Bible text choice (not "Original Languages: Only"): Tanakh = MAM with paragraphs (petuchot/setumot, to be added to
data/orig; until then the DBV paragraphs), Apostles = **Delitzsch by default**, the 1995 Bible Society NT as an option;
Original Languages becomes a "Parallel" row (DBV / Greek under the Hebrew); Messianic Filter, Hebrew Names and margin
subtitles hidden for the Hebrew text; Hebrew book names; Hebrew date first; holiday names from Hebcal's Hebrew mode;
blessings in Hebrew only. Not in round 1: TODAY blurbs, This Day in History, maps, finds, trees, Dig deeper, About/
Learn/Listen, Kids, study tracks, sign-up copy, audio (LISTEN stays English BSB, labelled English).
- **Wording source:** the Hebrew journal *לחם חוקנו* (תשע״ח 2017–18, 1st Hebrew ed., translated by "אות"); John's
  copy is the PDF Lechem_chukenu_5778_03.pdf (not in the repo). Today's English governs where they differ.
- Section labels from the journal: **תורה · נביאים · כתובים · שליחים** (in running text: כתבי השליחים (הברית החדשה)).
- References as in the journal: chapter in Hebrew letters, verse in digits: מלכים א ח 54–66, דברים ח 3; מתי ד 4.
- **Divine Name in the Hebrew text — three options (John, 26 Nov 2026):** with vowels (יְהוָה), without (יהוה), and ה׳.
- Later (not round 1): a Diaspora / Israel reading-plan switch, set to **Israel by default for Hebrew**.

**Step 1 done (26 Nov 2026): direction-neutral CSS.** `reader.css`, `podcast.css`, `tracks.css`, `kids.css` were
rewritten by `python3 tools/css_logical.py <files>` from left/right to start/end (margin/padding/border-inline-*,
inset-inline-*, text-align start/end, float inline-start). English looks exactly the same (139 page states compared
pixel by pixel, `tools/rtl-check/`). Kept physical on purpose: rules for Hebrew elements (they are already rtl inside
an English page, so start/end would flip them: `.he`, `*-he`, `.vp-orig`, `.hebrew-*`, word-study lemmas …, see
`RTL_SEL`), `left/right: 50%` centring, the bubble arrow (`--arrow-x`, measured by script from the left; marked
`/* physical */`), four-value shorthands and transforms (switch thumbs `translateX(16px)` will need an rtl rule).
Not yet converted: `maps.css`, `finds.css`, `trees.css`, `illus.css` — their side panels are placed by script in
pixels; decide per panel (mirror, or keep the map itself `dir="ltr"`). Script-set `style.left` on bubbles too.
**Step 2 done (26 Nov 2026): right to left for the Hebrew interface.**
- The globe menu and Reading settings → Language now offer English · Svenska · **עברית** (still only READERS in
  i18n.js). Hebrew's default text is the DBV until the Hebrew Bible text is in (`DEFAULT_TEXT.he`). No Hebrew wording
  yet (step 4), so the interface is still English, laid out right to left.
- A small script in the `<head>` of **index.html, progress.html, maps-test.html** sets `<html dir="rtl" data-rtl>`
  before the page paints when `dbs-lang` is `he` (not under kids/). i18n.js removes it if the account may not use
  Hebrew. Other pages stay left to right until they are translated (their own inline styles are still physical).
  Add a page by copying that script (after the Light/Dark one) once its text is translated.
- `reader.css` → "Right to left" (end of file): a non-Hebrew Bible text stays ltr as a block (`.scripture`,
  `.footnote-list`: verses, margin titles, map pins keep their English places); mixed snippets get
  `unicode-bidi: plaintext` (references, date, book buttons, chapter heading, podcast length, catch-up links,
  footnote bubbles) so "1 Samuel 8" and "18 min" read right; references sit next to their labels
  (`.dp-ref { text-align: right }`); switch knobs slide the other way (also `.st-toggle` in tracks.css); the podcast
  dock stays ltr like media players in Hebrew apps. ‹ › arrows mirror by themselves (Unicode), so the calendar and date
  arrows needed nothing; ← → in texts don't, so the Hebrew wording must use the right arrow.
- Maps, finds, trees and illustrations stay where they are (side panel on the left) for now.
- Note: `tools/make_kids_pages.py` currently writes a different Kids footer than the committed kids/index.html and
  kids/progress.html (the "Did you know?" credit ends up inside `#credit-text`, which the reader replaces for other
  translations). The committed Kids pages were kept; check that script before regenerating them.
- Test: `tools/rtl-check/` (English unchanged: 139 states) plus forced-rtl screenshots.
**Step 3 done (26 Nov 2026): the Hebrew Bible as a reading text** — Translation → "עברית · Hebrew" (`SWE.he`,
`local: true`, only for SFB_READERS like the other translations); choosing the עברית interface selects it.
- Built in the browser from the site's own data (`heChapter` in reader.js): Tanakh = MAM (data/orig) with its own
  paragraphs — the petucha/setuma spans in the data: פ ends a paragraph, ס becomes a gap (`.se-gap`), the letters are
  not shown; Psalms, Proverbs, Job, Lamentations (`HE_POETIC`) and the Apostles take the DBV's paragraphs/poetry
  (`sfbReflow`). Apostles = Delitzsch (data/orig-hent) or the 1995 NT (Bible Brain, `heH95`); Hebrew NT row.
  Versification follows the English (data/orig is aligned to the BSB; psalm titles are verse 0), so e.g. Joel/Malachi
  and the psalm-title verses are numbered as in English.
- Kept raw, applied when drawn (`heMarks`): Hebrew Marks (vowels / + cantillation) and the **Divine Name** setting
  `heDivine`: `pointed` (as MAM writes it), `plain` (יהוה), `hashem` (ה׳, also inside words: לה׳). Regex `HE_YHWH`.
- Verse markers in the Hebrew text: Hebrew letters in Heebo, as Sefaria (א … יא, טו, טז; `heNum`), or numerals —
  Reading settings → Verse Markers (`heVerseNums`: letters | digits, default letters). The setting also governs the
  references and chapter headings: letters → Sefaria style with geresh/gershayim (בראשית ל״ד:א׳–ל״ה:י״א, תהילים קי״ט;
  `heRefS`, `heNumG`); numerals → the journal's style below.
- Book names from the journal (`HE_BOOKS`); references journal-style (`heRef`): chapter in letters, verse in digits
  (בראשית לד 1–לה 11, תהילים מח); in-text chapter numbers in letters (`heNum`). Word study tap works on the Tanakh.
- With the Hebrew text the settings show Divine Name (יְהוָה · יהוה · ה׳), Hebrew Marks, Hebrew NT in Bible Text and hide
  Original Languages, Names & Terms (filters are moot), Margin Subtitles and the English divine-name row; no
  Translation Notes box. Footer credit `SWE.he.foot` (en/sv/he).
- Fonts: **Shofar** (Culmus, Yoram Gnat; GPL 2 + font exception; assets/fonts/shofar/ with LICENSE and README; WOFF
  converted unchanged from the built .ttf in EzerIT/BibleOL, since the Culmus GitHub repo has only .sfd sources)
  for the Hebrew reading text (`--bible-he`); **Heebo** (Google Fonts, OFL) as the interface sans when `html[data-rtl]`.
  The Hebrew lines under the English verses still use SBL Hebrew (`--hebrew`) — switch them to Shofar too if wanted.
- Not yet: "Parallel" (DBV under the Hebrew verses).

**Translation menu (26 Nov 2026):** names as John set them: Daily Bread Version (DBV), English Standard Version (ESV),
New King James Version (NKJV), New American Standard (NAS95), Hebrew (עברית in the Hebrew interface); a plain dropdown
(name + chevron, no box).

**Hebrew interface, first round (26 Nov 2026, John's notes):**
- i18n.js now has one dictionary per language (`DICT.sv`, `DICT.he`: `HE`, `HE_ATTR`, `HE_PATTERNS`), wording from the
  journal *לחם חוקנו* where it has it. Covered: top menu, Today's top (date "ט״ז בכסלו / 26 בנובמבר" — Hebrew date first,
  journal style, `heHeader`; weekday; "פרשת וישלח" `HE_PARASHA`; the reading list labels תורה נביאים כתובים שליחים הפטרה),
  prayer line and its (i), section labels (Hebrew only), the Torah reading's subtitle, Mark complete/Prev/Next, the
  settings panel, calendar, footer basics. Special days use Hebcal's Hebrew names (reader.js `dayEventsHtml`).
- Blessings: the Hebrew alone, under "ברכות" with the journal's headings (`heBlessings`); shown whatever Original
  Languages is set to.
- Today box in Hebrew: "היום" + Hebcal's Hebrew names; candle lighting "הדלקת נרות לשבת: … · צאת השבת: …". John's own
  English calendar notes, the Shabbat "about" paragraphs and Today in History are hidden in the Hebrew interface until
  they are translated.
- **Listen is hidden in Hebrew** (menu, the LISTEN row, ▶ beside chapters, the player) until there is a Hebrew audio Bible.
- Type in Hebrew: every sans → **Heebo**, self-hosted (assets/fonts/heebo/, OFL, subset from google/fonts to the Hebrew
  letters only, `size-adjust: 115%` — John: Heebo runs ~15% small; Latin in the same text stays Inter); every serif keeps
  its Latin face for English words and sets Hebrew in **Shofar Demi-Bold** (`'Shofar'`). No letter-spacing or italics.
- **Shofar Demi-Bold has no usable cantillation** (its te'amim glyphs are misplaced, an incomplete build: 16 GPOS lookups
  against 60 in the Regular). So: vowels only → **Demi-Bold** (`'Shofar'`, the real bold) for the Bible text, blessings
  and the Hebrew under the verses; **cantillation on → Regular** (`'Shofar Text'`, html.cant-on). No synthetic bold
  (tried 26 Nov 2026; John found it not good). Demi-Bold leaves out the meteg in the blessings (harmless).
- **Hebrew Font setting** (`heFont`, html[data-hefont]): Shofar · SBL — in the Hebrew text's rows and beside Hebrew Marks
  under Original Languages (only SFB_READERS for now). Not chosen: Shofar for the Hebrew text and Hebrew blessings, SBL
  under the English verses (as before). A choice applies to all three.
- Wordmark in Hebrew: **לחם חוקנו** in Shofar Demi-Bold, key blue, replacing the DAILY BREAD SVG (CSS only:
  `html[data-rtl] .tb-logo::after`; 25px, 28px on phones ≈ the SVG's height). Dec 2026.
- Not yet in Hebrew: Progress page details, Dig deeper, About/Learn, account pages, the "Go deeper into … Messiah in the
  Torah" line, the day-complete box's longer texts.

**Reading progress rail (Dec 2026, John's pick):** a small cluster of faint ticks fixed at the reading-start edge (left; right in Hebrew),
vertically centred, like the Claude chat rail (ticks 13×3px, current 22px). Hidden on phones, portrait and landscape (John, Dec 2026): iPad and desktop only. One tick per 5 verses (bigger groups in long chapters, never more than 16 ticks: Psalm 119 =
16 ticks of 11 verses). Read ticks `--accent-line`, unread `--rule`, current one longer in `--accent-faint` (kept deliberately pale).
Current verse = last verse number above 35% of the screen height; the last tick when the end of the reading is in view. Shown only for a
reading over ~1.4 screens with 10+ verses, while its text is on screen; works on Today and the Bible view. Code: end of reader.js
(`.vrail`), styles at the end of reader.css. Not clickable (could be made tappable later).

## Settings menu (A/א)
Redesigned Nov 2026 (a live preview at the top was tried and removed at John's request): Display (Text Size, Appearance as colour swatches, Font row = typeface Aa/Aa + alignment icons, setting `justify`),
Bible Text, Original Languages (Show: Off/Below/Only; Hebrew Bible / Apostles fold open under it only when on; Hebrew Marks
only while Hebrew is shown), Names & Terms, Reading Plan (last; `section.sp-plan`, removed on Kids by make_kids_pages.py), and a
foot with the Guide link and **Reset to defaults** (keeps the reading plan, place and open/closed states). All right-hand
controls share one width (`--sp-ctl`). The panel markup is the same in index.html, progress.html (no Margin Subtitles) and maps-test.html.
Older notes:
Reading Plan: **Apostolic Scriptures Twice a Year** (off by default) adds the journal's reading in ( ) as a fifth reading;
the two are then labelled Gospels (Matthew–Acts) / Epistles (Romans–Revelation). The optional reading is always last in
a day (index entry `[label, ref, 1]`, day file `"optional": true`), so progress numbering never shifts. It counts for
catch-up / full days only from `settings.apostlesSince` (the day it was turned on).
Page: Text Size, Appearance (Light/Sepia/Dark/Auto), Typeface, Justified Text (switch).
Bible Text: Verse Numbers (switch, on by default — hidden numbers stay in the DOM for maps/notes), Divine Name
(LORD/ADONAI/HASHEM), Original Languages (Off/Under Verses/Only) + Hebrew Marks.
Names & Terms: Messianic Filter, Hebrew Names.
Hebrew Names also changes the names of books named after a person (`HEB_BOOKS` in reader.js: Yehoshua, Shmuel, Yeshayahu, Mattityahu …) in the Bible browser, headings and Today's references. Descriptive titles (Genesis, Judges, Kings, Psalms …) stay in English by John's decision (Nov 2026); their Hebrew titles (`HEB_TITLES`) are only accepted in the Go to box. The Bible browser opens a book's chapters in place under its row (`toggleChapters`).
- Original Languages → "Hebrew Bible In": Hebrew (MAM) / Greek (Septuagint, Swete, `data/lxx/`, GPL-3.0) / Both; setting `otOrig`
  (Nov 2026). Under each verse the Greek shows the LXX number in small grey type where it differs ("LXX 22:1"); a verse Swete's
  text lacks shows "— not in the Septuagint"; Septuagint-only passages (Esther additions, Dan 3:24–90, Susanna before Dan 1,
  Bel after Dan 12, 1 Kgs 12:24a–z, Job 42:17a–e, Ps 151 …) are folded "Septuagint only · N verses"; Daniel shows Theodotion
  with a "Show the Old Greek" switch (`showOG`). No word study for the Greek OT (no free tagged text). Build: README "Septuagint";
  hand corrections `tools/lxx-overrides.json`; review list `tools/lxx-report.txt`. Apostles-quote notes `data/lxx/quotes.json`
  (38 notes, all approved and live 14 Nov 2026; a new one shows once `"approved": true`, drafts preview with `?r=ISA.7&lxxquotes=all`).
  Hebrew Psalm 13 fixed the same day (its Hebrew title is verse 1: `PSALM_TITLE_VERSES` in tools/build_originals.py); the whole
  Hebrew Psalter was checked against STEPBible TVTMS and no other psalm differs. Restore point before this work: branch `backup/before-lxx`.
- Original Languages → "Apostles In": Greek (SBLGNT) / Hebrew (Delitzsch, `data/orig-hent/`, non-commercial licence) / Both; setting `ntOrig`.


## Progress
- **Your Bible** (new): every reading marked complete counts its verses (union, so re-reading doesn't double count),
  weighted by words using `data/bible-size.json` ([verses, words] per chapter, built by `python3 tools/build_sizes.py`).
  Circle = whole Bible, 4 section arcs sized by text length, pale = unread, full colour = read (positioned by verse);
  hover/tap a book on the circle shows it in the middle. Then section bars, then "By book" bars drawn to each book's length.
  Section colours (validated for colour-blindness): Torah rust, Prophets teal, Writings gold, Apostles indigo (`--bb0..3`).
- Bible reader: "Mark <Book> <c> Read" under each chapter → `progress.chapters['GEN.1'] = date`; shown as read (disabled)
  when this year's completed daily readings already cover the whole chapter.
  Selections (`?r=GEN.44.18-47.27`) have the same button; the mark goes in the same list under the selection's own key
  (`progress.chapters['GEN.44.18-47.27']`, read back by `markRef`), so it syncs and archives like a chapter and counts just its verses.
  A chapter or selection whose verses are all covered by other marks also shows as read.
- Years: `PLAN_YEAR` (5787). A date's year = the loaded plan's year if inside PLAN_START..PLAN_END, else Hebrew year with
  1–22 Tishrei counting to the year before. On load, marks from earlier years move to `progress.archive[year]`
  (readings stored with their passages) and show under "Past years". When the 5788 plan is loaded, update
  PLAN_START/PLAN_END/PLAN_YEAR in reader.js.
- **On the shelf** (bottom of Progress, after By book): all books as spines on four shelves (`SHELVES` in reader.js: traditional groups,
  Eastern order, Samuel, Kings, Chronicles 1 & 2 as single volumes, one leaning book per shelf). Thickness = length of text;
  spines fill from the bottom as read; a tap opens the book. On Kids the 10 books stand out.
- Page order: stats → To catch up → Day by day → Your Bible (blurb, circle, sections) → By book (blurb, all 66 books
  folded behind "Show all 66 books") → Past years → privacy note + "Clear this year's progress".
Stored in the browser (and, when signed in, synced to Supabase by assets/account.js): `localStorage['dbs-progress'] = { read: { 'YYYY-MM-DD': [1,2,4] }, since }` (reading numbers
in the day's order). Progress page: year bar, totals, by-section bars, catch-up list (links open the exact reading),
"pick up from today", day-by-day dots, clear all. Calendar shows ✓ / faint ✓ / ring.

## John's preferences (keep)
- Transliteration "Beresheet" (never Bereshit); his Hebrew style: Ado-nai, ha-olam, Yisrael, Yeshua, "ch" for chet.
- Minimal, airy, brown accent; no clutter; text set exactly as he words it; don't push the journal aggressively.
- Removed on purpose: Ariel Media mark above the date, unfoldingWord study notes, "Name style" option, "Day N of 386" line on Today, Hebrew in the readings list.

## Preparing next year's plan (5788) — checklist
- Load the new Classic plan (journal PDF → `tools/plan-5788.json` → `make_days.py`) and the Kids plan (`kids_journal_to_plan.py` → `make_days.py … data/kids/days`).
- Update `PLAN_START`, `PLAN_END`, `PLAN_YEAR` in `assets/reader.js`.
- Update the fixed year text on both About pages: `about.html` (“The current study year 5787 runs from Oct 4, 2026 – Oct 24, 2027”)
  and `kids/about.html` (“The reading plan covers October 4, 2026 – October 24, 2027 (Simchat Torah 5787 through Simchat Torah 5788)”).
  Also check the Kids journal product link (`dailybread2027boys`) and any “15 years strong!” style counts.

## Section icons on Today (Dec 2026 — John's and Sofia's accounts only)
Fine-line drawings above each section, to break up the text: Today (sunrise over the Judean hills, above the date), Today in
History (Jerusalem: wall, gate and houses, a little wider than the rest: `WIDE` in sections.js; the Temple front it had first is kept in `tools/section-icons/spare.json`), Blessings (oil lamp), Torah/Maftir (the scroll lying open at an angle; the upright one is in spare.json too), Prophets/Haftarah (shofar in the shape John showed: blunt tip, deep belly, slanted bell; the plain one is in spare.json), Writings (kinnor), Apostles (a Galilee fishing boat seen from the side, John's choice of 30 Dec 2026: long low hull, wind-swept square sail, never seen from above, mast not above the yard; the first boat is in spare.json),
Commentary (menorah, above the line about *Messiah in the Torah* after the Torah reading), the printed journal (above the journal line).
`assets/sections.js` adds them beside what reader.js draws (MutationObserver; the icon of a reading follows its book) and
`assets/sections.css` styles them, all under `html.sec-icons`. Nobody else downloads the drawings (`data/section-icons.json`).
Jerusalem stands once, above the Today box, for Today and Today in History together; it shows when either of them does (Dec 2026).
The **Theme** menu decides whether they show (see Pastel below). To open them to everyone: let `allowed()` in sections.js resolve true. Drawings are made by `tools/section-icons/build.py`; after a
change raise `V` in sections.js. Design choices (John): one colour, no circle around them, no crosses, nothing like the Dome of the Rock.

## Pastel and the Theme menu (Dec 2026 — public since 21 Dec 2026)
**21 Dec 2026 (John): the Theme menu (Clean · Line Art · Illuminated Pastel) and the story pictures are open to everyone, signed in or not.** Everyone starts on Clean (and Reset goes back to Clean), in every language, John's account included.
Settings menu → Display → **Theme**, one dropdown: **Clean** (no section drawings; what everyone else sees) · **Line Art** (the fine-line drawings) ·
**Illuminated Pastel**. It replaced the Classic/Pastel choice and the Illustrations switch (19 Dec 2026). Light, Sepia, Dark and Auto (`data-theme`) work with all three.
`assets/pastel.js` (in the `<head>` of every Classic page, after the Light/Dark script) sets `html[data-look]` and, for Pastel, `html[data-palette="pastel"]`,
checks the account and adds the menu row; kept per device in `localStorage['dbs-look']`; before a choice is made, and after "Reset to defaults", John has Line Art and Sofia Clean (`READERS` and `base` in pastel.js; the same `READERS` in sections.js).
The illustrations beside the verses (illus.js) show in all three themes, like maps and finds.
`assets/pastel.css` holds the colours only (the reader.css tokens, plus a few rules).
Main colour: pastel periwinkle (`--p-main`, with indigo text on it) for buttons and chosen options; John found the first version's deep apricot
too harsh, so do not bring burnt orange back. `--accent` is a soft indigo for links and small text, the labels a little darker than his list (at least 4.5:1);
`--p-apricot` is his apricot for underlines, checks and play. "Mark … Complete" turns soft peach when done.
Progress has its own pastel set (21 Dec 2026, John: the theme should reach the circle, bars and shelves too): `--bb0–3` Torah rose, Prophets periwinkle, Writings honey stone, Apostles sky (warm/cool in turn, red on Torah, checked for colour blindness; Sepia deeper, Dark lighter), unread parts at 30% (`--bb-pale`), shelf spines outlined in a deeper shade of their own colour with dark titles when full. The maps (`--dbm-*`) are left alone; Bible text is neutral. The dark block is written twice (Dark, and Auto
on a dark device): change both. Not on Kids (make_kids_pages.py drops it). A new Classic page needs the pastel.css link and the pastel.js script.
To open it to everyone, see the note at the top of pastel.js. 
**Pastel pictures (19 Dec 2026):** six of John's painted pictures replace the line drawings in Pastel: blessings (lamp), torah (scroll), prophets (shofar),
writings (harp), apostles (boat), commentary (menorah). All in pastel.css as backgrounds of `.sec-ic` (a little larger: 150 × 124), files in
`assets/img/pastel/` (the lamp has a `-dark` copy with a fainter glow). **Landscape of the day** (Pastel, Today): `.day-land`, added by sections.js, one picture per weekday of the day shown (`assets/img/pastel/days/0.webp` = Sunday … `6.webp` = Shabbat, John's own choice, 19 Dec 2026, full-quality files from midjourney.com/@techniquemabible, used with permission per John; the big Second Temple is for Shabbat; each day has its own background-position in pastel.css). To swap one: replace the file and raise its `?v=` in pastel.css.
Behind each of the nine lies a pale ink blot (`.sec-ic::before`, shapes `blot-*.svg` from `tools/pastel-art/blots.py`, colours `--p-blot`, `--p-blot2`; John wants them subtle). Today / Today in History (history.webp): books, scrolls and an hourglass, 19 Dec 2026, wider than the rest, with its own rules and a long blot; John's earlier Jerusalem picture is kept as `spare-jerusalem.webp` (Classic still has the Jerusalem line drawing). The journal came the same day, so the set is complete (the sunrise is replaced by the landscape). To change or add one: run `tools/pastel-art/prepare.py`, then add the name to the rules (raise `?v=` when replacing a picture).

## Ideas discussed, not built yet
- **Sign-in, progress sync and the Ariel Media email list: full plan agreed in `docs/SIGN-IN-PLAN.md`** (start once dailybread.online is connected).
- Four section progress bars across the whole year (needs the full plan loaded).
- History file: 222 rows = John's Word v1 (Sivan–Tishrei) + every Today in History / Calendar Note from the 5787 journal PDF (DB-5787-inside-v6), split into single events. Journal is the reference.
- Connect dailybread.online (DNS at John's registrar).
- Highlights/notes may come later.

## Domain
The site's address is **https://dailybread.study** (registered at Porkbun, Oct 2026; auto-renew on). DNS at Porkbun:
four A records for the root (185.199.108.153, .109.153, .110.153, .111.153) and a CNAME `www` → dailybreadstudies.github.io.
The `CNAME` file in the repo root tells GitHub Pages to serve the site there; the old dailybreadstudies.github.io/dailybread
address redirects to it. In GitHub → Settings → Pages, "Enforce HTTPS" should be ticked. (dailybread.online was caught by a
domain investor when it expired in Oct 2026 and is listed on GoDaddy.)

## Ideas on hold
- **Read aloud (AI voice), Oct 2026: on hold.** Options looked at: the browser's built-in speech (free, follows the Messianic
  and Hebrew-names settings, needs a small pronunciation list for Sephardic names); ElevenLabs audio recorded once for the
  whole BSB (about $215–430 one-time, files on Cloudflare R2, fixed wording); ElevenLabs on demand or Audio Native (not a
  good fit). John wanted a male voice with the site's translation and terms; the Busy Moms podcast is a women's ministry.

## Guide (guide.html)
- "How to use Daily Bread": one section per tool, each with a short silent clip of the real reader and a "Try it" link.
  First three: Your progress, Original languages, Bible maps. Linked from Learn (study-tool names and "New here?").
- Clips live in assets/guide/ (.mp4 + .webm + .jpg poster), recorded by tools/guide/record_clips.py (see its header).
- "Try it" links use ?try=progress|orig|maps: reader.js makes that button pulse three times (.try-pulse in reader.css).

## Story pictures in the Bible text (Dec 2026 — Illuminated Pastel theme, John's and Sofia's accounts)
- `assets/story.js` / `assets/story.css`, data `data/story/index.json` + WebPs. Esther is the trial book: 31 pictures. Layout rules are in the
  comment at the top of story.js; side and size come from the picture's shape and the real page widths, never from the index.
- Crowded chapters: `place()` tries smaller sizes (down to 50%) until every picture stays near its verse.
- New picture: `python3 tools/story/cut.py <painting.png> <id> --mode trace|frame --seed N` (trace = paint floating on plain paper, frame = painted to
  the edges or a portrait on a coloured ground), then add an entry to the index in Bible order with the fields from `<id>.json`.
- `blot.py` / `back.py` are the first version of the same steps (Esther 5:5 only).


### Swedish maps (Dec 2026)
- All map texts are translated in `data/maps/i18n/sv.json` = {names: English place name → Swedish, text: English string → Swedish}. The map JSON files themselves stay English; `assets/maps.js` (`svMapData`, `localizeSpec`, `svFeatures`, `T()`) swaps in the Swedish at load when the interface is Swedish.
- When an English map string changes or a new map is added, the Swedish lookup misses and that string shows in English until it is added to `text` in sv.json. Place names come from `names`; Hebrew-names mode still wins.
- Base-map labels (brooks/rivers in ancient.json streams, regions, ancient roads, world rivers, Nile branches) are in sv.json too (21 Dec 2026); `water.nile` and a map's own `waterNames` are now localized as well.
- Place links in a **Swedish Bible text** (21 Dec 2026): reader.js `sfbDecorate` marks a reading `data-tlang="sv"`; `linkPlacesIn` then links the Swedish names from sv.json `names` (plus the genitive s) instead of the English. English texts are untouched. Places with an English-context `need` rule stay plain in Swedish.
- Swedish spelling: Jeshua, Messias, Toran, HERREN; Folkbibeln-style place names (Efesus, Milet, Kios, Sikem, Betel…). Verse ranges show as "v." not "vv.".

### Swedish family trees (Dec 2026)
- All 24 trees are translated in `data/trees/i18n/sv.json` = {names: English name → Folkbibeln form, text: English tree text → Swedish}. The tree JSON files stay English. `assets/trees.js` (`svData`, `localize`, `T()`) swaps the Swedish in at load when the interface is Swedish.
- The Swedish names are for display only (`p.svn`): the English `p.n` and `forms` still link the names in the Bible text. With the Hebrew-names setting on, Hebrew forms win as before.
- An English tree text that changes, or a new tree, shows in English in Swedish until it is added to `text` in sv.json.
- **Name links in a Swedish Bible text** (21 Dec 2026): with a reading marked `data-tlang="sv"`, trees.js links by Swedish spellings only: the English name (often the same in the 1917), the Folkbibeln form from `names`, and `textForms` {tree id: {person id: [Svenska 1917 forms]}} (e.g. Matthew 1: Fares, Esrom, Naasson, Boes, Jobed, Jessai, Roboam, Osias; Luke 3: Falek, Kainam). Genitive s/’ is included in the link (Davids, Urias’). Words like Er/Hur/Hela are not linked at the start of a sentence (`SV_STOP`). `tools/trees_sv1917_forms.py` proposes forms for a new tree from the 1917 text (review its list by hand). English links are unchanged.

### Swedish Torah portions page and portion meanings (Dec 2026)
- torah-portions.html is translated in place by `svPages()` in assets/i18n.js (title, lead, notes, table heads, book names, meanings from SV_PARASHA, Swedish book abbreviations in the reading links). The commentary column and the week's commentary are hidden in Swedish (reader.css, html.i18n-sv). The foot has two bands in Swedish, as in English: Lars Enarson's Swedish monthly course Messias i Toran (thewatchman.se/larjungaskap/veckans-tora/) with the video picture from Learn (torah-class-wide.jpg), then the English two-volume set (no Swedish edition) with the shelf photo, linked to the Swedish webshop (butik.arielmedia.se/products/messiah-in-the-torah-2-vol-set).
- The portion meaning in a chapter's sub-line (`.sr-mean`, "Vayechi (He Lived)") is translated from SV_PARASHA.
