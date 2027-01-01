# Daily Bread Online

Bible reader and studies for the Daily Bread reading plan: Torah, Prophets, Writings and Apostles.

Live site: https://dailybreadstudies.github.io/dailybread/

## How it works

- `index.html` + `assets/` — one reader page. It shows today's readings, or a given day with `?d=2026-10-11`.
- `data/days/<date>.json` — one small file per day: Hebrew date, parasha, intro text and the readings
  (e.g. `"ref": "GEN 6:9-22"`, `"PSA 8"`, `"GEN 6:9-7:5"`). List each new date in `data/days/index.json`.
- `data/bsb/<BOOK>.json` — the whole Berean Standard Bible with its section headings, poetry layout
  and translation footnotes, stored in this repository so the site never depends on an outside API.

## The Daily Bread plan

The whole year comes from the journal PDF:

```
python3 tools/journal_to_plan.py DB-5787-inside.pdf tools/plan-5787.json   # read every day from the PDF
python3 tools/make_days.py tools/plan-5787.json                           # check every reference, write the days
```

`tools/plan-5787.json` (one line per day: date, Hebrew date, Torah portion, occasion, readings, and `extra`, the
optional second Apostolic reading in parentheses) can be corrected by hand and rebuilt with `make_days.py`.
A reading can have several parts in one book ("Joshua 3:5–7; 5:2–6:1, 27"). Three misprints in the 5787 journal
are corrected in `journal_to_plan.py` (`CORRECT`). Day files keep any intro text already written.

## Jewish calendar and Shabbat times

The "Today" box and the calendar's Hebrew dates and holidays come live from the
Hebcal.com API (Diaspora schedule; set `HEBCAL_ISRAEL = true` in `assets/reader.js`
to switch). Shabbat times use the visitor's location if they allow it, otherwise
Jerusalem, and can be changed to a city. Hebcal data is CC BY 4.0.

## This Day notes and Today in History

`data/history.csv` is the editable source (open it in Excel or Google Sheets): one row per entry with
`id`, `kind` (`history` = "Today in History", `note` = a "This day" calendar note), `date`, `adar`, `if_missing`,
`text` (shown exactly as written; LORD follows the Divine Name setting) and `comment` (never shown).
`date` is a Hebrew date ("17 Tamuz", "13 Adar", "Adar I 14"), a calendar occasion that moves with the calendar
("Fast of Esther", "Shabbat Zachor", "Yom HaZikaron"; the full list is `EVENTS` in `assets/history.js`) or a
Gregorian date ("29 November"). In a leap year a plain "Adar" entry falls in Adar II unless `adar` is `I`;
`if_missing` handles 30 Cheshvan / 30 Kislev / 30 Adar I in years without them (`next`, `29` or `skip`).
A note for a day Hebcal names (e.g. a fast) replaces Hebcal's description, also in the tap-for-explanation bubble.
After editing:

```
node tools/build_history.mjs            # checks the file, writes data/history.json, lists every date in the plan year
node tools/build_history.mjs 2027-03-01 2027-04-30 --csv dates.csv   # another range, and a spreadsheet of it
```

Dates are worked out in the browser (`assets/history.js`, using the browser's own Hebrew calendar), so the same
file keeps working in later years.

## Daily Bread for Kids

The Kids edition lives in `kids/` (Today, Progress, About) with its own plan in `data/kids/days/`, its own look
(`assets/kids.css`, style in `docs/KIDS-STYLE.md`) and its own settings and progress in the browser (`dbs-kids-…` keys).
It runs on the same `reader.js` (`<body data-edition="kids">`). First-time visitors to `kids/` see the Kids About page.

```
python3 tools/kids_journal_to_plan.py DB_Kids_5787.pdf tools/plan-kids-5787.json   # optional: FIRST_DATE LAST_DATE
python3 tools/make_days.py tools/plan-kids-5787.json data/kids/days
python3 tools/make_kids_pages.py        # after any change to index.html or progress.html
```

The Kids plan takes its Hebrew dates, occasions and Torah portion names from `tools/plan-5787.json`; each day file also
keeps the journal's "Today in History" text (`note`, shown as "Did you know?") and its journaling questions (`prompts`,
shown as "Think about it"). `kids/about.html` is written by hand; its pictures are cut from the journal PDF.

## Original languages

`data/orig/<BOOK>.json` holds the Hebrew (Miqra according to the Masorah, CC BY-SA 4.0) and Greek
(SBL Greek New Testament, CC BY 4.0) aligned to BSB verse numbers — see `data/orig/LICENSE.md`.

```
git clone --depth 1 --filter=blob:none --sparse https://github.com/bdenckla/MAM-basics /tmp/mam
git -C /tmp/mam sparse-checkout set MAM-for-Sefaria
git clone --depth 1 https://github.com/LogosBible/SBLGNT /tmp/sblgnt
python3 tools/build_originals.py /tmp/mam/MAM-for-Sefaria/csv /tmp/sblgnt/data/sblgnt/text data/orig
```

## Septuagint (Greek Old Testament)

`data/lxx/<BOOK>.json` holds Swete's Septuagint (public domain; digital text GPL-3.0, see `data/lxx/LICENSE.md`),
regrouped under BSB verse numbers. Reading Settings → Original Languages → **Hebrew Bible In: Hebrew · Greek · Both**
(setting `otOrig`). Each file has the Greek per BSB verse (`v`), the Septuagint's own number where it differs (`r`),
verses Swete's text lacks (`miss`), verses printed with another (`with`), Septuagint-only passages shown folded
(`plus`), and for Daniel the Old Greek beside Theodotion (`alt`).

```
git clone --depth 1 https://github.com/eliranwong/LXX-Swete-1930 /tmp/swete
git clone --depth 1 --filter=blob:none --sparse https://github.com/STEPBible/STEPBible-Data /tmp/step
git -C /tmp/step sparse-checkout set Versification
python3 tools/build_lxx.py /tmp/swete /tmp/step/Versification data/lxx
```

The verse matching uses STEPBible's TVTMS tables (CC BY 4.0); where several fit, a word-association check (Greek
words that go with English words across the whole Bible) picks the one whose content matches. Places where the
digital Swete numbers verses differently from every TVTMS pattern are corrected by hand in `tools/lxx-overrides.json`.
Each build writes `tools/lxx-report.txt` (verses to check by eye). Notes where the Apostles quote the Greek wording
are in `data/lxx/quotes.json`; each shows only once `"approved": true` (preview drafts with `?lxxquotes=all`).

## Word study

Word study (`data/words/`) uses STEPBible-Data (TAHOT, TAGNT, TBESH, TBESG; CC BY 4.0), aligned to the text in `data/orig/`:

```
git clone --depth 1 https://github.com/STEPBible/STEPBible-Data /tmp/step
python3 tools/build_words.py /tmp/step
```

## Bible maps

A map button appears beside the verse where a map begins. Tapping it opens the map, its key and notes:
in a column to the left of the text on wide screens, or inside the text column below the verse on phones.

- Maps are live on `index.html`. `maps-test.html` is the same reader, kept for trying changes.
- Maps so far: every major section of Joshua. Joshua 8 and 10 are drawn by hand (`data/maps/josh-8-ai.json`,
  `josh-10-*.json`); the others are built by `python3 tools/build_joshua_maps.py /tmp/obgeo` (edit the map
  definitions in that script and run it again). Tribal areas are drawn around the towns OpenBible.info ties to
  each allotment's verses, not along the boundary descriptions.
- A map can carry `groups`: coloured sets of places (tribes, clans, kings) that the key shows and hides.
- `assets/maps.js` + `assets/maps.css` — the map module. `reader.js` calls `DBMaps.decorate()` after each
  render; without `maps.js` that call does nothing.
- `assets/vendor/maplibre-gl/` — the map engine (MapLibre GL 4.7.1, BSD licence), loaded only when a map opens.
- `data/maps/index.json` — which maps exist and at which verse. `data/maps/<id>.json` — one file per map
  (format described at the top of `tools/check_maps.py`).
- `data/maps/places/<BOOK>.json` — every located city and hill named in each book, from OpenBible.info (CC BY 4.0):

```
git clone --depth 1 https://github.com/openbibleinfo/Bible-Geocoding-Data /tmp/obgeo
python3 tools/build_map_places.py /tmp/obgeo data/maps/places
```

- Genesis 10, **The Table of Nations** (`data/maps/gen-10-nations.json`, edited by hand): a wide map (`"world": true`)
  with the peoples of Japheth, Ham and Shem and Nimrod's cities as coloured groups; each dot has a certainty (`c`: 2 likely,
  1 possible, 0 uncertain), a region (`m`) and a short note with the evidence (`note`). Wide maps use the seas, lakes and
  great rivers in `data/maps/base/world.json` (Natural Earth, public domain), built by `python3 tools/build_world_water.py`
  (instructions at the top of the script).
- Check every map before publishing: `python3 tools/check_maps.py`
- Background maps (terrain, street, satellite) are set in one place at the top of `assets/maps.js`.
- Ancient view extras, shared by every map: rivers and wadis from OpenStreetMap (OpenFreeMap vector tiles,
  seasonal ones dashed), and `data/maps/base/ancient.json` (built by `python3 tools/build_ancient_roads.py`) with the main ancient road corridors (drawn through
  OpenBible.info sites, approximate between cities) and labels with the biblical names of the main streams.

### Story maps (Genesis, Matthew)

`tools/build_story_maps.py` holds hand-drawn maps outside Joshua: Abram's journey (Genesis 11:31–12:20, a wide
"world" map), Abram and Lot part (Genesis 13), the war of the kings (Genesis 14), around the Sea of Galilee (Matthew 13–14) and the northern
journeys (Matthew 15–17). A map can sit at more than one passage: `also: [{c, v, range, links}]` in the map
file and its index entry gives it a button and tappable names in each. Symbol types added: boat, loaves, keys, mount.

### Book maps (Matthew)

`tools/build_book_maps.py` makes one general map per book: *The Land of Israel in the First Century* for Matthew
(`mat-land`). Its index entry has `"bookwide": true`, so its place and region names are tappable in every chapter
of the book; a chapter with its own map keeps that map's links, and the book map links the rest. Tapping a name
opens the book map beside the text (or below the paragraph on phones) and flies to it. Places come in four
groups: named in the book (found in its BSB text), named elsewhere in the Gospels, Herod's cities, palaces and
fortresses, and other places of the time. Regions (Galilee, Judea, Idumea, Perea, Decapolis, Philip's lands…)
have their own labels and notes (`regions`, replacing the Old Testament ones); `aliases` point text forms such as
"Gadarenes" or "Samaritans" to a place or region. Add MRK, LUK or JHN to `BOOKS` to give that Gospel the same map.

### Book map (Judges)

`tools/build_judges_land.py` makes *The Land in the Days of the Judges* (`jdg-land`), on the same pattern as Joshua's
book map (`tools/build_joshua_land.py`): every place named in Judges (red, from `data/maps/places/JDG.json` plus a few
springs, hills and rocks added by hand), other places of the time (black), tribe labels and the lands around Israel.
Where two places share a name, the text form "Mizpah of Gilead" has its own dot, and `except` keeps "Mizpah" in
10:17–11:34 and "Aijalon" in 12:12 from opening the wrong one. Peoples (Ammonites, Philistines, Midian) are labels
on the map but are not tappable in the text, since they are named on almost every page of the book.

### Story maps (Judges)

`tools/build_judges_maps.py` holds eight hand-drawn Judges maps, in the same format as `tools/build_story_maps.py`:
the judges and the oppressors (2:11, also at 3:7, 10:1 and 12:8; the judges are two coloured groups at their homes),
Ehud (3:12), Deborah and Barak (4–5), Gideon (6–8), Jephthah (10:17–12:7), Samson (13–16), the Danites' move north (18)
and the war against Benjamin (19–21). Each map's `except` keeps a name from linking where it means a person or another
place (Gilead in 11:1–2, the second Aroer in 11:33). Names a story map leaves out are linked to the book map.

### Acts maps

`tools/build_acts_maps.py` holds the Acts maps, one per BSB section (so far: Paul returns to Antioch, 18:18–22; Paul's journey to Jerusalem, 20:1–21:17, also at 21:1). They are
wide maps (`"world": true`) drawn on a detailed coastline: `"sea": "sea-med"` loads `data/maps/base/sea-med.json`, Natural
Earth's 1:10m ocean for Italy to Mesopotamia, built by `python3 tools/build_detail_sea.py /tmp/nev/geojson` (instructions at
the top of the script), in place of the coarser sea in `world.json`. Routes are written as a few waypoints and drawn as smooth
curves; the script checks that every sea leg stays on water and every land leg on land, and stops if one crosses the coast
(towns a leg passes through are allowed to sit on the shore, and the silted harbours of Ephesus and Miletus get a wider margin).
Regions are the Roman provinces (Achaia, Asia, Galatia, Cilicia, Syria, Judea…).

**Drafts.** `map-draft.html?m=<id>` (unlisted, noindex, linked from nowhere) opens one map full screen. Drafts are
written by the build scripts (`DRAFTS` in `tools/build_acts_maps.py`) with `"draft": true` and are never put in
`index.json`, so editing a draft never changes the public map. `act-18-draft` started as a copy of `act-18-return`.
A draft with `"base": true` is a bare base map for tracing in design software: no labels, key, numbers or arrows (only the
map-style and 3D tools), the named places as small black dots, and the routes as thin solid red lines that stop a few
pixels short of the dots (`BASE_GAP` in maps.js). `act-18-draft` and `act-20-draft` are bases. A tiny Hide/Show button under
3D (map-draft.html only) hides the route lines, the scale line and the other tools, leaving just the map and the dots.

**Flat maps.** `viking-draft` (30 Dec 2026) is a draft MapLibre cannot draw: a conic Europe with a corner inset for Greenland and
Newfoundland at a smaller scale. `tools/build_flat_maps.py` projects everything (Natural Earth coast, lakes, rivers, relief), adds
the routes from `tools/viking-routes.json` (the red lines and arrows traced from John's example, in canvas units; `stops` = places a line breaks around), and writes `data/maps/viking-draft.json`
(`"flat": true`) and `data/maps/base/viking-draft-relief.webp`. `map-draft.html` hands it to `assets/flatmap.js` (SVG; the ids are
listed in `FLAT` there). The route colour (`ROUTE_COLOR`) and `baseWidth` are set in the build script. The places on John's example key (symbols, Swedish
names, label sides) are `KEY_PLACES`, drawn at a constant size on screen; the key at the bottom right (`KEY` in flatmap.js) hides or shows every kind of thing, in all stages. The bar at the bottom steps through
ten stages (`stages()` in flatmap.js; arrow keys and presentation clickers work too): a blank map with Jerusalem, the homeland filling in, the routes
growing out of it, the raided land with the Viking centres, the land settled in Europe, Iceland with
Greenland and America, three closer views (western Mediterranean, eastern Mediterranean, the Russian side: `out['views']` in the build script),
and everything with all names. The dots, or keys 1-9 and 0, jump to a stage. Names of regions, peoples and seas, the
years and the trade routes come from `tools/viking-names.json` (canvas units); trade routes, years and churches are off until "Fler detaljer" in the key.
Battles, raids, sieges and fortified towns in the east (`EVENTS`, `EAST_TOWNS`; photo positions in `tools/viking-east.json`) come in the closer views only
(`ev`). Swords are red for a victory, black for a defeat, one of each for Rus against Rus. "Fler slag i Kievriket" (`x`) and the years belong to "Fler detaljer".
Sea names are placed by `seas()` in the build script: the roomiest water, clear of coasts, routes and symbols; one shows only at a zoom where it fits,
and only the Atlantic and Mediterranean in the whole view. On phones symbols, lines and names keep one small size at every zoom, and names
come in steps (`FAR`, `KNOWN` in flatmap.js). The title is set in Caesar Dressing (`assets/fonts`, SIL Open Font Licence).
A click on the title shows the map's link as a QR code. One clock drives everything, so back is forward in reverse; `spread()` in the build script works out when each route and place is reached.
A second flat map, `red-streams` ("De röda strömmarna", `red_streams()` in the build script), uses the same land with nothing on it but Jerusalem:
four stages after Gunnar Brudeli's vision: the Nordic countries turn red, four streams go out to Israel (what the first one brushes past turns red),
the streams broaden, all the land fills. The red areas and the streams were read off John's own illustrations into `tools/red-streams.json`;
`LASTS` and `TIMES` in the build script set the pace, `spec.fills` in flatmap.js how each stage's red comes in.
Modern reservoirs are left out and the
Aral Sea is drawn as it was before the 1960s.

## Archaeology finds

A small button beside a verse opens a card about an archaeological find: a picture or two, key facts and a
short note. On wide screens it opens in the free space left of the text (the text does not move); on phones,
below the verse. Loaded on `index.html`, which shows only finds marked ready with their photo licence checked;
`maps-test.html` shows every entry. Each image can carry `credit` and `licence`, shown in the caption.

- `data/finds/index.json` lists each find and the verses it belongs to; `data/finds/<id>.json` holds the card.
- Each card has a plain `title` that says what it shows for the Bible reader ("Mesha king of Moab") and a
  `subtitle` with the object's scholarly name ("The Mesha Stele (Moabite Stone)"); `index.json` repeats both.
- Very wide screens: the photos fill the space left of the text and the words the space right of it (same
  `DBMaps.splitLayout` as maps and trees). Otherwise one column left of the text, or below the verse on phones.
  Tapping a photo opens the full-size viewer (`DBLightbox` in `assets/illus.js`), with arrows when there are several.
- In that wide layout the active photo fills the left margin from the window's edge, top to bottom, zooms in gently,
  and fades out before the verse buttons; caption and credit sit over it in small white text. The photo is cropped to
  the tall column: an image can carry `focus` (a CSS object-position such as `"30% 50%"`) to choose what stays in view.
- Pictures are shown from Wikimedia Commons by file name, with a link to each file page (author and licence).
  Check each file's licence on Commons before going live: public domain, CC BY or CC BY-SA, credited.
- Card text is our own wording, with a link to the Wikipedia article for more.
- `finds-library.html` is the working overview of every entry: photos, verses, status and photo-licence check.
  Each entry has `status` (`draft`, `review`, `ready`) and `photoChecked`; `index.json` repeats both.
  The public site shows a find only when it is `ready` and `photoChecked` is true; the test page shows all.
- `data/finds/ideas.json` lists finds suggested for later.

## Family trees

`assets/trees.js` and `assets/trees.css` add a family-tree button beside the verse where a genealogy
begins. On wide screens the tree opens in the free space left of the text (the text column does not move);
on phones it opens as a sheet from the bottom. Names in the passage are tappable (dotted underline on hover
only): a tap shows that person in the tree and highlights the line back to the first ancestor; tapping the
name in the tree opens a card with the Hebrew (and, in the Gospels, Greek) name, verses, notes, Jewish
tradition and scholarship. The reader's Hebrew-names setting applies inside the tree too.

Trees: Genesis 4–5, 10, 11 and 22, 25, 29–30 and 35, 36 (Esau; the Horites), 46; Exodus 6; Ruth 4;
1 Chronicles 1, 2, 3, 4, 5, 6:1–15, 6:16–53, 7, 8:1–28, 9:1–34; Saul's family (1 Samuel 14; 1 Chronicles 8:29–40;
9:35–44); Matthew 1; Luke 3. A tree may have several first ancestors, and verses may be given as "BOOK c:v"
when a tree draws on more than one book.

- `tools/build_trees.py` holds every tree except Genesis 10 (people, parents, verses, notes) and writes
  `data/trees/<id>.json` and `data/trees/index.json`. It looks up each name's Hebrew or Greek in
  `data/words/` and checks every Hebrew name against the Hebrew text in `data/orig/` (using this passage's
  spelling where it differs). Edit the tree there and run `python3 tools/build_trees.py`.
- `data/trees/gen-10-nations.json` (the Table of Nations) is edited by hand.
- `data/trees/index.json`: each tree's `anchors` (verse where the button sits, and the verse range whose
  names are linked) and `status` (`ready` shows on the public site; anything else only on `maps-test.html`).
- Person fields: `id`, `n` (BSB name), `p` (parent id), `v` (verses, "c:v"), `g` (short line in the tree),
  `kind`, `sex: "f"`, `rel` ("wife" = drawn dotted with her children under her; "from" = dashed),
  `count` (with a tree-level `count` legend), `he`, `gr`, `tr`, `cert`, `trad`, `sch`, `note`, `forms`
  (other spellings in the text), `kin` (overrides "son of …"). Tree fields: `compact` (an only child stays
  in its parent's column, for long single lines), `branches` (coloured groups; `branchToggle: false` for
  labels only), `col`, `intro`, `countNote`, `sources`.

## Hebrew New Testament (Delitzsch)

For the Apostles readings, Original Languages can show the Greek, the Hebrew of Franz Delitzsch, or both (menu: "Apostles In").
`data/orig-hent/` is built from https://github.com/HebrewNewTestament/HebDelitzsch (Delitzsch 1885; vowel pointing
© 2003 Streams in the Negev, free for non-commercial use — see `data/orig-hent/LICENSE.md`):

```
git clone --depth 1 https://github.com/HebrewNewTestament/HebDelitzsch /tmp/hd
python3 tools/build_hebnt.py /tmp/hd/base.osis data/orig-hent
```

Word study is not available on the Hebrew New Testament (no tagged data); the Greek line keeps it.

## Your study (private study tracks)

Extra reading for the site owner's own account only (`READERS` in `assets/tracks.js` holds the SHA-256 of the account
email, so the address is not in the code). Four tracks, each a chapter at a time with no dates, so they never fall behind:
Devotional (Murray, *With Christ in the School of Prayer*), Second Temple Literature (1 Enoch, 1 Maccabees — marked as already read — and 2 Maccabees, both WEB),
Rabbinics (Pirkei Avot one mishnah at a time, then the whole Mishnah chapter by chapter), Early Christian Writings
(1 Clement, Odes of Solomon, Shepherd of Hermas, Polycarp, Didache). `study.html` is the reading page; Dig deeper, the
Dig deeper box on Today and Progress get a "Your study" part. Marks: `localStorage['dbs-tracks']`, synced as `tracks` in
the account's progress row by `assets/account.js`. The Odes of Solomon are The Nuhra Version (2021), Zinner and Mattison,
public domain (translation only; the annotations are copyrighted and left out), parsed from `pdftotext -layout` of their PDF.
A book marked `pending` in `data/tracks/index.json` is passed over by its track until it is added.

```
python3 tools/build_tracks.py --book ~/src/The-Book --sm ~/src/bible_databases_deuterocanonical \
  --ebible ~/src/ebible --murray ~/src/ochorus --mishnah ~/src/mishnah --odes ~/src/odes-nuhra-2021.txt --enoch ~/src/enoch-palmer-2026.xml --clement ~/src/1clement-lightfoot.html   # sources: see the script's header
```

## Bible commentary for the study readers (Dig deeper)

```
python3 tools/build_commentaries.py --henry ~/src/mhenry-concise --ryle ~/src/ryle.xml   # see the script's header
```

## Rebuilding the BSB data

The BSB text comes from https://github.com/usfm-bible/examples.bsb (USFM).

```
git clone --depth 1 https://github.com/usfm-bible/examples.bsb /tmp/bsb
python3 tools/build_bsb.py /tmp/bsb data/bsb
```

Scripture quotations are from the Berean Standard Bible (BSB), which has been dedicated to the public domain.

## Map layout on very wide screens

When there is room on both sides of the text (about 1400 px and wider), a map opens in two columns and the text
does not move: the title and the map fill the space left of the text from top to bottom, and the key, notes and
sources fill the space right of it (`splitLayout()` in assets/maps.js; `body.dbm-split` in assets/maps.css). Family trees
use the same layout (`body.dbt-split`): the tree on the left, its title, introduction, notes and sources on the right. Narrower
desktops keep the single left column, and phones the map below the verse. Opening an illustration closes a two-column
map, and opening a map closes an illustration, since both use the right-hand space.

## Illustrations and the full-size viewer

`assets/illus.js` adds an illustration button (an opened-up box) beside a verse listed in `data/illus/index.json`
(id, title, ref, book, c, v, status, src, small, width, height, alt, caption, credit, links; images in `data/illus/img/`, a full
size and a ~900 px margin size). On wide screens the illustration sits in the free space right of the text, beside its
verse; on phones, below the verse. Tapping the picture opens the standard full-size viewer: a white sheet almost the
size of the screen with the label in its top-left margin (`DBLightbox.open({ src, title, ref, alt, credit })`, for any
full-size photo or graphic). First illustration: Noah's ark at Genesis 6:14.

## Updating scripts and styles

After changing anything in `assets/`, run `python3 tools/stamp_assets.py`. It adds `?v=<hash>` to the
script and stylesheet links in every page, so browsers load the new file at once instead of a cached copy.
