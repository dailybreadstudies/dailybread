/* Daily Bread Online — interface language (English / Svenska / עברית), Nov 2026; Swedish public since 21 Dec 2026, Hebrew still private.
 *
 * The site is written in English; with Swedish chosen, this script swaps the interface texts it knows
 * (menus, buttons, settings, reading labels, dates) for their Swedish wording, as they appear on the page.
 * Anything not in the list stays in English. The Bible text, notes, maps, finds, trees, This Day in History
 * and the TODAY box are left alone (EXCLUDE). Swedish wording follows the printed journal "Dagligt bröd"
 * (Ariel Media, 3rd Swedish edition 5778/2017–18) where it has it.
 *
 * English and Svenska are open to everyone, signed in or not (21 Dec 2026); עברית shows only for HE_READERS (SHA-256 of
 * the account email, as in tracks.js). The globe and the choice sit in the top
 * bar and at the foot of Reading settings (globe + initials; no Language row at the top of the menu since Nov 2026).
 * Choosing a language also chooses that language's default Bible text (English → DBV, Swedish → Svenska Folkbibeln 98);
 * the reader can then pick another text in Reading settings → Translation.
 *
 * Hebrew (he, Nov 2026 — in progress): the page turns right to left. A small script in the <head> of the pages
 * translated so far (index, progress) sets dir="rtl" before the page paints; this script removes it again if the
 * account may not use Hebrew. Hebrew's default Bible text is the Hebrew Bible (MAM + Delitzsch). The Hebrew wording
 * comes next (HE, from the journal "לחם חוקנו").
 */
(function () {
  'use strict';
  var HE_READERS = ['301fb8e297be6804fe1d29bf3fc1c0cbc65e92409cb1a8578fc8f880398b1a80'];   // John: Hebrew is still private
  var heOk = false;   // English and Svenska are open to everyone since 21 Dec 2026
  var LKEY = 'dbs-lang';
  var DEFAULT_TEXT = { en: 'bsb', sv: 'sfb98', he: 'he' };   // he: the Hebrew Bible (MAM + Delitzsch), reader.js SWE.he
  var LANGS = [['en', 'English'], ['sv', 'Svenska'], ['he', 'עברית']];
  var LABEL_LANG = { en: 'Language', sv: 'Språk', he: 'שפה' }, LABEL_IFACE = { en: 'Interface language', sv: 'Gränssnittets språk', he: 'שפת הממשק' };
  var EXCLUDE = '.scripture, .chapter-sub, .footnote-list, .vp-orig, .history-box, .today-box, .calendar-intro, .bless-apparatus, ' +
    '.tc-apparatus, .credits, .dbm, .dbf, .dbt, .dbi, .acct-email, .ap-name, .bp-books, .bp-book, script, style, textarea, [data-no-i18n]';

  var INCLUDE = '.sub-reading, .bless-apparatus > summary';   // inside an excluded area, but interface text
  function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function store(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }

  // ── Swedish ──
  var SV = {
    // top bar and footer
    'Today': 'Idag', 'Progress': 'Framsteg', 'Listen': 'Lyssna', 'Learn': 'Lär', 'About': 'Om', 'Kids': 'Junior', 'Daily Bread for Kids': 'Dagligt bröd Junior', 'Classic': 'Klassisk', 'Daily Bread for Kids journal': 'dagboken Daily Bread for Kids', 'Give': 'Ge',
    'Sign in': 'Logga in', 'Daily Bread Online': 'Dagligt bröd online', 'Loading today’s readings…': 'Hämtar dagens läsningar…',
    'About Daily Bread': 'Om Dagligt bröd', 'Support this ministry': 'Stöd tjänsten', 'Privacy': 'Integritet', 'more': 'mer',
    // the day
    'Sunday': 'Söndag', 'Monday': 'Måndag', 'Tuesday': 'Tisdag', 'Wednesday': 'Onsdag', 'Thursday': 'Torsdag', 'Friday': 'Fredag', 'Saturday': 'Lördag',
    'Torah Portion:': 'Veckans Toratext:',
    'Torah': 'Torah', 'Prophets': 'Profeterna', 'Writings': 'Skrifterna', 'Apostles': 'Apostlarna', 'Haftarah': 'Haftara',
    'Synagogue': 'Synagogan', 'Morning': 'Morgon', 'Afternoon': 'Eftermiddag', 'Evening': 'Kväll',
    'Take a moment to pray before reading the Scriptures.': 'Ta en stund och be innan du läser Skriften.',
    'Traditional Blessings': 'Traditionella välsignelser',
    'Torah studies (all Scripture included) is of even higher importance than prayer and should be done daily. Since it is a commandment (see Dt. 6:6–7) and a spiritual undertaking, it is customary in Israel to first pray and bless God before reading. These blessings are considered to cover all Scripture reading and studies for the rest of the day.':
      'Torastudier (hela Skriften inkluderad) är till och med viktigare än bön och bör göras varje dag. Eftersom det är ett bud och en andlig gärning att studera Skriften (se 5 Mos. 6:6–7) är det sed i Israel att först be och välsigna Gud innan man läser. Dessa välsignelser anses gälla för all skriftläsning och alla studier under resten av dagen.',
    'Maftir means “concluding.” It is a closing reading from the Torah, often a special passage for Shabbat, a feast or another special day.':
      'Maftir betyder ”avslutande”. Det är en avslutande läsning ur Toran, ofta ett särskilt avsnitt för sabbaten, en högtid eller en annan särskild dag.',
    'About Maftir': 'Om maftir',
    'The Apostle Shaul (Paul) writes, “Then what advantage has the Jew? Or what is the benefit of circumcision? Great in every respect. First of all, that they were entrusted with the oracles of God” (Rom. 3:1–2). Jews therefore pray this blessing.':
      'Aposteln Shaul (Paulus) skriver: ”Vilket företräde har då juden, eller vilken nytta har omskärelsen? Ett stort företräde på allt sätt. Först och främst att Guds ord har anförtrotts åt dem” (Rom. 3:1–2). Judar ber därför denna välsignelse.',
    'Translation Notes': 'Översättningsnoter', '← Previous': '← Föregående', 'Next →': 'Nästa →',
    'Go deeper into': 'Gå djupare i', 'with the commentary': 'med kommentaren', 'and the weekly': 'och den veckovisa',
    'Be strong, and may we be strengthened.': 'Var stark, och må vi bli styrkta.',
    'We have completed a whole book of the Torah! This is the traditional Hebrew blessing.':
      'Vi har läst klart en hel bok i Toran! Detta är den traditionella hebreiska välsignelsen.',
    'Dig deeper →': 'Gräv djupare →',
    'Studies find we understand more when we read on paper, and remember more when we write by hand. The printed':
      'Studier visar att vi förstår mer när vi läser på papper och minns mer när vi skriver för hand. Den tryckta',
    'Daily Bread journal': 'dagboken Dagligt bröd', 'follows this plan day by day.': 'följer den här planen dag för dag.',
    '← Back to today’s Daily Bread': '← Tillbaka till dagens Dagligt bröd', 'Bible': 'Bibeln', 'Go': 'Gå',
    // settings
    'Reading settings': 'Läsinställningar', 'Display': 'Visning', 'Text Size': 'Textstorlek', 'Font': 'Typsnitt', 'Paragraphs': 'Stycken',
    'Appearance': 'Utseende', 'Light': 'Ljust', 'Dark': 'Mörkt', 'Bible Text': 'Bibeltext', 'Translation': 'Översättning',
    'Adapted from the Berean Standard Bible (BSB).': 'Bearbetad från Berean Standard Bible (BSB).', 'Verse Numbers': 'Versnummer', 'Margin Subtitles': 'Rubriker i marginalen',
    'Divine Name': 'Guds namn', 'Lord': 'Herren', 'Original Languages': 'Grundtext', 'Show': 'Visa', 'Off': 'Av', 'Below': 'Under',
    'Only': 'Endast', 'Hebrew Bible': 'Tanach', 'Hebrew': 'Hebreiska', 'Greek': 'Grekiska', 'Both': 'Båda',
    'Hebrew Marks': 'Hebreiska tecken', 'Vowels': 'Vokaler', '+ Cantillation': '+ Kantillation', 'Names & Terms': 'Namn och termer',
    'Messianic Filter': 'Messianskt filter',   // its description shows the words of the chosen Bible text, so it is not translated
    'Hebrew Names': 'Hebreiska namn', 'Reading Plan': 'Läsplan',
    'Apostolic Scriptures Twice a Year': 'De Apostoliska Skrifterna två gånger om året',
    'Reads the Gospels and Epistles every day': 'Läser evangelierna och breven varje dag',
    'How to use the reader': 'Så använder du läsaren', 'Reset to defaults': 'Återställ standardinställningar',
    'Language': 'Språk', 'Hebrew NT': 'Hebreiska NT',
    // calendar
    'Sun': 'Sön', 'Mon': 'Mån', 'Tue': 'Tis', 'Wed': 'Ons', 'Thu': 'Tor', 'Fri': 'Fre', 'Sat': 'Lör',
    'read': 'läst', 'holiday or Rosh Chodesh': 'högtid eller Rosh Chodesh',
    // progress
    'Your Progress': 'Dina framsteg', 'Your progress will appear here.': 'Dina framsteg visas här.',
    'At the end of each reading, tap': 'I slutet av varje läsning trycker du på',
    'and so on. This page then shows what you have read, section by section, and anything left to catch up.':
      'och så vidare. Den här sidan visar sedan vad du har läst, avsnitt för avsnitt, och vad som återstår att ta igen.',
    'See how it works': 'Se hur det fungerar', 'Go to today’s reading': 'Gå till dagens läsning',
    'Your progress is saved in this browser, on this device: nothing is sent to us, and clearing your browser data erases it.':
      'Dina framsteg sparas i den här webbläsaren, på den här enheten: inget skickas till oss, och om du rensar webbläsarens data raderas de.',
    'to keep it in step on all your devices.': 'för att hålla dem i takt på alla dina enheter.',
    'Your account': 'Ditt konto', 'Account': 'Konto', 'Your study': 'Dina studier', 'only on your account': 'bara på ditt konto',
    'Your own reading beyond the plan, one chapter at a time and never behind.': 'Din egen läsning utöver planen, ett kapitel i taget och aldrig efter.',
    'Open Your study →': 'Öppna Dina studier →', 'On your shelf': 'I din bokhylla', 'Book by book': 'Bok för bok', 'done': 'klart',
    'Nothing marked yet. Open': 'Inget markerat än. Öppna', 'and mark a chapter complete when you finish it.': 'och markera ett kapitel som läst när du är klar.',
    'Your books, as thick as they are long on the same scale as the Bible above. The Mishnah stands as its six orders. Each spine fills from the bottom as you read; tap a book to open it.':
      'Dina böcker, lika tjocka som de är långa, i samma skala som Bibeln ovan. Mishna står som sina sex ordningar. Varje bokrygg fylls nerifrån när du läser; tryck på en bok för att öppna den.',
    // The Progress page: the Bible (Dec 2026)
    'readings complete': 'lästa avsnitt', 'full days': 'hela dagar', 'full day': 'hel dag', 'to catch up': 'att hämta in',
    'To catch up': 'Att hämta in', 'All caught up.': 'Du är ikapp.', 'Pick up from today': 'Börja om från idag',
    'Older readings will no longer count as missed.': 'Äldre läsningar räknas inte längre som missade.',
    'Catch up from the beginning': 'Hämta in från början', 'Day by day': 'Dag för dag', 'Your Bible': 'Din Bibel',
    'Every reading you mark complete, and every chapter you mark read in the Bible reader, fills in its verses here. The circle is the whole Bible, each part drawn to the length of its text, so you can watch the Scriptures fill in as the year goes by. Touch a part of the circle to see that book.':
      'Varje läsning du markerar som läst, och varje kapitel du markerar som läst i Bibeln, fyller i sina verser här. Cirkeln är hela Bibeln, där varje del är ritad efter textens längd, så att du kan se Skriften fyllas i under året. Tryck på en del av cirkeln för att se den boken.',
    'of the Bible': 'av Bibeln', 'By book': 'Bok för bok',
    'From Obadiah’s single chapter to the hundred and fifty Psalms, each bar is drawn to the length of its book and fills in as you read.':
      'Från Obadjas enda kapitel till Psaltarens hundrafemtio psalmer är varje stapel ritad efter bokens längd och fylls i när du läser.',
    'Hide the books': 'Dölj böckerna', 'On the shelf': 'På bokhyllan',
    'Every book of the Bible as it stands on the shelf, as thick as it is long. Each spine fills from the bottom as you read it. Tap a book to open it.':
      'Bibelns alla böcker som de står i bokhyllan, lika tjocka som de är långa. Varje bokrygg fylls nerifrån när du läser. Tryck på en bok för att öppna den.',
    'PROPHETS': 'PROFETERNA', 'WRITINGS': 'SKRIFTERNA', 'APOSTLES': 'APOSTLARNA',
    'Former Prophets': 'Tidigare profeter', 'Latter Prophets': 'Senare profeter', 'The Twelve': 'De tolv', 'Five Megillot': 'De fem bokrullarna',
    'Gospels': 'Evangelierna', 'General Letters': 'De allmänna breven', 'Paul’s Letters': 'Paulus brev',
    'Clear this year’s progress': 'Rensa årets framsteg', 'Past years': 'Tidigare år', 'Your progress will appear here.': 'Dina framsteg visas här.',
    'At the end of each reading, tap': 'I slutet av varje läsning trycker du på', 'and so on.': 'och så vidare.',
    'and so on. This page then shows what you have read, section by section, and anything left to catch up.': 'och så vidare. Den här sidan visar sedan vad du har läst, del för del, och vad som återstår att hämta in.',
    'Go to today’s reading': 'Gå till dagens läsning',
    'If Daily Bread is helping you, you can help keep it free for others.': 'Om Dagligt bröd är till hjälp för dig kan du hjälpa till att hålla det gratis för andra.',
    'Clement': 'Klemens', '1 Clement': '1 Klemens', 'Hermas': 'Hermas',
    // Study tracks on the Progress page (titles stay in English inside the books themselves)
    'Devotional': 'Andakt', 'DEVOTIONAL': 'ANDAKT', 'School of Prayer': 'Bönens skola', 'SCHOOL OF PRAYER': 'BÖNENS SKOLA', 'With Christ in the School of Prayer': 'Med Kristus i bönens skola', 'WITH CHRIST IN THE SCHOOL OF PRAYER': 'MED KRISTUS I BÖNENS SKOLA', 'Second Temple Literature': 'Litteratur från andra templets tid', 'SECOND TEMPLE LITERATURE': 'LITTERATUR FRÅN ANDRA TEMPLETS TID', '1 Enoch': '1 Henok', '1 ENOCH': '1 HENOK', '1 Maccabees': '1 Mackabeerboken', '1 MACCABEES': '1 MACKABEERBOKEN', '2 Maccabees': '2 Mackabeerboken', '2 MACCABEES': '2 MACKABEERBOKEN', 'Rabbinics': 'Rabbinsk litteratur', 'RABBINICS': 'RABBINSK LITTERATUR', 'The Mishnah': 'Mishna', 'THE MISHNAH': 'MISHNA', 'Early Christian Writings': 'Tidiga kristna skrifter', 'EARLY CHRISTIAN WRITINGS': 'TIDIGA KRISTNA SKRIFTER', '1 Clement': '1 Klemens', '1 CLEMENT': '1 KLEMENS', 'First Clement': 'Första Klemensbrevet', 'FIRST CLEMENT': 'FÖRSTA KLEMENSBREVET', 'Odes of Solomon': 'Salomos oden', 'ODES OF SOLOMON': 'SALOMOS ODEN', 'The Odes of Solomon': 'Salomos oden', 'THE ODES OF SOLOMON': 'SALOMOS ODEN', 'The Shepherd of Hermas': 'Hermas Herden', 'THE SHEPHERD OF HERMAS': 'HERMAS HERDEN', 'Polycarp': 'Polykarpos', 'POLYCARP': 'POLYKARPOS', 'Polycarp to the Philippians': 'Polykarpos brev till filipperna', 'POLYCARP TO THE PHILIPPIANS': 'POLYKARPOS BREV TILL FILIPPERNA', 'The Didache': 'Didache', 'THE DIDACHE': 'DIDACHE',
    // Reading settings, Hebrew (Dec 2026)
    'Hebrew Font': 'Hebreiskt typsnitt', 'Verse Markers': 'Versmarkeringar',
    // footers
    'Contact': 'Kontakt', 'Guide': 'Guide', 'Published by': 'Utgiven av', '· Published by': '· Utgiven av',  'Daily Bread Online · Published by': 'Dagligt bröd online · Utgiven av', 'Daily Bread for Kids · Published by': 'Dagligt bröd Junior · Utgiven av',
    // Give
    'Help keep': 'Hjälp oss hålla', 'free for everyone.': 'gratis för alla.',
    'Daily Bread Online has no subscriptions, no advertising and no tracking. It is made possible by readers who give, so that anyone, anywhere, can read through the whole Bible this year.':
      'Dagligt bröd online har inga prenumerationer, ingen reklam och ingen spårning. Det är möjligt tack vare läsare som ger, så att vem som helst, var som helst, kan läsa igenom hela Bibeln i år.',
    'Helps keep Daily Bread Online free for every reader.': 'Hjälper till att hålla Dagligt bröd online gratis för alla läsare.',
    'Helps the site keep growing, with new maps, word studies and features.': 'Hjälper webbplatsen att fortsätta växa, med nya kartor, ordstudier och funktioner.',
    'Helps bring Daily Bread to more readers, in print and online.': 'Hjälper till att nå fler läsare med Dagligt bröd, i tryck och på nätet.',
    'Any amount is welcome. To give regularly, choose a monthly gift on the giving page.': 'Alla belopp är välkomna. Vill du ge regelbundet väljer du en månadsgåva på gåvosidan.',
    'PayPal, Venmo or card · opens PayPal’s secure giving page': 'PayPal, Venmo eller kort · öppnar PayPals säkra gåvosida',
    'On your phone?': 'På mobilen?', 'Scan to give with PayPal, Venmo or card.': 'Skanna för att ge med PayPal, Venmo eller kort.',
    'Where your gift goes': 'Vart din gåva går',
    'Gifts support the ministry of Daily Bread and Ariel Media, a publishing ministry of The Watchman International, Inc.: keeping this website free for everyone, developing new study features, and the work of teaching the whole Bible from Israel.':
      'Gåvorna stöder tjänsten Dagligt bröd och Ariel Media, en förlagstjänst inom The Watchman International, Inc.: att hålla den här webbplatsen gratis för alla, att utveckla nya studiefunktioner och arbetet med att undervisa hela Bibeln från Israel.',
    'Tax-deductible': 'Avdragsgill (USA)',
    'The Watchman International, Inc. is a 501(c)(3) nonprofit organization in Lake Mills, Iowa. Gifts from US donors are tax-deductible as allowed by law.':
      'The Watchman International, Inc. är en allmännyttig organisation, 501(c)(3), i Lake Mills, Iowa, USA. Gåvor från givare i USA är avdragsgilla enligt lag.',
    'Thank you for standing with us. May the Lord bless you as you read his Word every day.': 'Tack för att du står med oss. Må Herren välsigna dig när du läser hans Ord varje dag.',
    // Contact
    'Write to us.': 'Skriv till oss.', 'Found a mistake, have a question or a suggestion?': 'Har du hittat ett fel, har du en fråga eller ett förslag?',
    'Name': 'Namn', 'Email': 'E-post', 'A mistake on the site': 'Ett fel på webbplatsen', 'A question': 'En fråga', 'A suggestion': 'Ett förslag',
    'The printed journals': 'De tryckta dagböckerna', 'Something else': 'Något annat', 'Where': 'Var', '(optional: the day, passage or page)': '(valfritt: dagen, avsnittet eller sidan)',
    'Message': 'Meddelande', 'Leave this empty': 'Lämna tomt', 'Send message': 'Skicka meddelande',
    'Your message is sent by email to Ariel Media. We use your address only to reply, and nothing is stored on this site.':
      'Ditt meddelande skickas med e-post till Ariel Media. Vi använder din adress bara för att svara, och ingenting sparas på webbplatsen.',
    // Sign in and the account (assets/account.js)
    'Sign in · optional': 'Logga in · frivilligt', 'Your progress,': 'Dina framsteg,', 'on every device.': 'på alla enheter.',
    'Reading never needs an account. Sign in to keep your progress in step on your phone, tablet and computer. No password: we email you a code.':
      'Du behöver aldrig ett konto för att läsa. Logga in för att hålla dina framsteg i takt på mobilen, surfplattan och datorn. Inget lösenord: vi mejlar dig en kod.',
    'Sign in to keep your reading progress in step on your phone, tablet and computer. No password: we email you a code.':
      'Logga in för att hålla dina läsframsteg i takt på mobilen, surfplattan och datorn. Inget lösenord: vi mejlar dig en kod.',
    'What is the Daily Bread family?': 'Vad är Dagligt bröd-familjen?',
    'Daily Bread Online is given freely by Ariel Media, the ministry that publishes the printed Daily Bread journals. Friends who join get occasional news by email, such as when next year’s journal is ready.':
      'Dagligt bröd online ges fritt av Ariel Media, tjänsten som ger ut de tryckta Dagligt bröd-dagböckerna. Vänner som går med får nyheter då och då med e-post, till exempel när nästa års dagbok är klar.',
    'It costs nothing, and it helps more than you’d think: it is how a free ministry stays in touch with the people it serves. You can leave with one click from any email, or in your account.':
      'Det kostar ingenting och hjälper mer än man tror: det är så en gratis tjänst håller kontakten med dem den tjänar. Du kan gå ur med ett klick i vilket mejl som helst, eller i ditt konto.',
    'Join the Daily Bread family': 'Gå med i Dagligt bröd-familjen', 'You’re in the Daily Bread family': 'Du är med i Dagligt bröd-familjen',
    'Everything here is given freely. Friends of Ariel Media get occasional news. It costs nothing and helps more than you’d think. Unsubscribe anytime.':
      'Allt här ges fritt. Ariel Medias vänner får nyheter då och då. Det kostar ingenting och hjälper mer än man tror. Avsluta när du vill.',
    'Occasional news from Ariel Media, such as when next year’s journal is ready. It costs nothing and helps more than you’d think. Unsubscribe anytime.':
      'Nyheter då och då från Ariel Media, till exempel när nästa års dagbok är klar. Det kostar ingenting och hjälper mer än man tror. Avsluta när du vill.',
    'Email me a code': 'Mejla mig en kod', 'Sending…': 'Skickar…', 'Signing in…': 'Loggar in…', 'Signed in': 'Inloggad', 'Sign out': 'Logga ut',
    'Your account': 'Ditt konto', 'Account': 'Konto', 'account.': 'konto.', 'Your': 'Ditt',
    'Reading never needs an account. We keep your email address and reading progress, stored in the EU, to sync it.':
      'Du behöver aldrig ett konto för att läsa. Vi sparar din e-postadress och dina läsframsteg, lagrade inom EU, för att synka dem.',
    'Sign in with your email to see your account.': 'Logga in med din e-post för att se ditt konto.',
    'Check your email': 'Kolla din e-post', 'Enter your code': 'Skriv in din kod', 'We sent a six-digit code to': 'Vi har skickat en sexsiffrig kod till',
    '. You can also tap the button in that email.': '. Du kan också trycka på knappen i det mejlet.',
    'Send a new code': 'Skicka en ny kod', 'Use a different email': 'Använd en annan e-postadress',
    'Reading progress': 'Läsframsteg', 'Daily Bread family': 'Dagligt bröd-familjen', 'Family': 'Familjen', 'Your data': 'Dina uppgifter',
    'Your progress syncs on every device where you sign in.': 'Dina framsteg synkas på varje enhet där du loggar in.',
    'Your progress is kept in step on every device where you sign in with this email.': 'Dina framsteg hålls i takt på varje enhet där du loggar in med den här e-postadressen.',
    'Sync now': 'Synka nu', 'See your progress': 'Se dina framsteg', 'Syncing…': 'Synkar…', 'Loading…': 'Hämtar…',
    'Could not sync just now.': 'Kunde inte synka just nu.',
    'We keep your email address, your reading progress and your email-list choice, stored in the EU, and nothing else.':
      'Vi sparar din e-postadress, dina läsframsteg och ditt val om e-postlistan, lagrade inom EU, och ingenting annat.',
    'Delete my account': 'Radera mitt konto', 'Your account has been deleted.': 'Ditt konto har raderats.',
    'Your progress is saved on this device.': 'Dina framsteg sparas på den här enheten.', 'to keep it in step on all your devices.': 'för att hålla dem i takt på alla dina enheter.',
    'A new code is on its way.': 'En ny kod är på väg.', 'Please check the email address.': 'Kontrollera e-postadressen.',
    'Please wait a minute before asking for another code.': 'Vänta en minut innan du ber om en ny kod.',
    'Could not reach the server. Check your connection and try again.': 'Kunde inte nå servern. Kontrollera anslutningen och försök igen.',
    'Something went wrong. Please try again.': 'Något gick fel. Försök igen.',
    'That code is not right or has expired. Check the latest email, or send a new code.': 'Koden stämmer inte eller har gått ut. Kolla det senaste mejlet, eller skicka en ny kod.',
    'That sign-in link has expired. Please ask for a new code.': 'Inloggningslänken har gått ut. Be om en ny kod.',
    'You are offline. Changes will sync when you are back online.': 'Du är offline. Ändringarna synkas när du är uppkopplad igen.',
    'Delete your Daily Bread account? Your synced progress is removed from our servers. Progress on this device stays. This cannot be undone. (If you joined the Daily Bread family, the unsubscribe link in any of our emails takes you off the list.)':
      'Radera ditt Dagligt bröd-konto? Dina synkade framsteg tas bort från våra servrar. Framstegen på den här enheten finns kvar. Det går inte att ångra. (Om du gått med i Dagligt bröd-familjen tar avregistreringslänken i något av våra mejl bort dig från listan.)'
  };
  // Labels, hover texts and placeholders
  var SV_ATTR = {
    'Daily Bread Online, today’s reading': 'Dagligt bröd online, dagens läsning', 'Daily Bread for Kids, today’s reading': 'Dagligt bröd Junior, dagens läsning', 'Main': 'Huvudmeny',
    'Sign in to sync your progress across devices': 'Logga in för att synka dina framsteg mellan enheter',
    'Your account · progress synced on all your devices': 'Ditt konto · framstegen synkas på alla dina enheter',
    'The books of the Bible on four shelves': 'Bibelns böcker på fyra hyllor',
    'Go to a Bible passage, for example Genesis 1 or John 3:16': 'Gå till ett bibelställe, till exempel 1 Mos 1 eller Joh 3:16',
    'Go to … Gen 1': 'Gå till … 1 Mos 1', 'Go to a passage': 'Gå till ett bibelställe', 'Go to… e.g. John 3:16': 'Gå till… t.ex. Joh 3:16',
    'Previous day': 'Föregående dag', 'Next day': 'Nästa dag', 'Today’s readings': 'Dagens läsningar',
    'Copy all of today’s Scripture readings': 'Kopiera alla dagens bibelläsningar', 'Copy the day’s readings': 'Kopiera dagens läsningar',
    'Play the day’s readings, read by Bob Souer': 'Spela upp dagens läsningar, lästa av Bob Souer (engelska)',
    'Why pray first?': 'Varför be först?', 'Bible': 'Bibeln', 'Bible: open any book and chapter': 'Bibeln: öppna valfri bok och kapitel',
    'Calendar': 'Kalender', 'Calendar: choose a day': 'Kalender: välj en dag',
    'Reading settings: text, appearance, divine name and wording': 'Läsinställningar: text, utseende, Guds namn och ordval',
    'Reading settings': 'Läsinställningar', 'Close settings': 'Stäng inställningarna', 'Smaller text': 'Mindre text', 'Larger text': 'Större text',
    'Typeface': 'Typsnitt', 'Serif': 'Antikva', 'Sans serif': 'Sanserif', 'Text alignment': 'Textjustering', 'Align left': 'Vänsterjustera',
    'Paragraph layout': 'Styckeformat', 'Spaced paragraphs': 'Stycken med mellanrum', 'Indented paragraphs': 'Indragna stycken', 'Verse by verse': 'Vers för vers',
    'Justified': 'Marginaljustera', 'Appearance': 'Utseende', 'Follows your device': 'Följer din enhet', 'Divine name': 'Guds namn',
    'Original language text': 'Grundtext', 'Under each verse': 'Under varje vers', 'Original language only': 'Bara grundtexten',
    'Original language of the Hebrew Bible readings': 'Grundtext för läsningarna ur Tanach',
    'The Septuagint (LXX), the ancient Greek translation': 'Septuaginta (LXX), den forntida grekiska översättningen',
    'Original language of the Apostles readings': 'Grundtext för läsningarna ur Apostlarna',
    'Delitzsch’s Hebrew New Testament': 'Delitzschs hebreiska Nya testamente', 'Hebrew marks': 'Hebreiska tecken',
    'Vowels and cantillation marks (te’amim)': 'Vokaler och kantillationstecken (teamim)', 'Bible translation': 'Bibelöversättning',
    'Previous chapter': 'Föregående kapitel', 'Next chapter': 'Nästa kapitel', 'Close': 'Stäng', 'Previous month': 'Föregående månad',
    'Next month': 'Nästa månad', 'Close calendar': 'Stäng kalendern', 'Torah': 'Torah', 'Prophets': 'Profeterna', 'Writings': 'Skrifterna',
    'Apostles': 'Apostlarna', 'Haftarah': 'Haftara', 'Interface language': 'Gränssnittets språk',
    'Your study books on four shelves': 'Dina studieböcker på fyra hyllor',
    'Hebrew New Testament': 'Hebreiska Nya testamentet', 'Bible Society in Israel, 1995 (modern Hebrew)': 'Bibelsällskapet i Israel, 1995 (modern hebreiska)',
    'Divine name in the Hebrew text': 'Guds namn i den hebreiska texten', 'With vowels': 'Med vokaler', 'Without vowels': 'Utan vokaler',
    'Vowels only': 'Endast vokaler', 'Hebrew font': 'Hebreiskt typsnitt', 'Verse markers in the Hebrew text': 'Versmarkeringar i den hebreiska texten',
    'Hebrew letters': 'Hebreiska bokstäver', 'Numerals': 'Siffror', 'Suggested gifts': 'Förslag på gåvor', 'Close': 'Stäng',
    'Your email address': 'Din e-postadress', 'Six-digit code': 'Sexsiffrig kod', 'Account': 'Konto',
    'Your account · progress synced on all your devices': 'Ditt konto · framstegen synkas på alla dina enheter',
    'The books of the Bible on four shelves': 'Bibelns böcker på fyra hyllor'
  };
  // The Torah portions' meanings, from the journal where it has them
  var SV_PARASHA = {
    'In the Beginning': 'I begynnelsen', 'Noah': 'Noa', 'Go Forth': 'Gå', 'He Appeared': 'Han uppenbarade sig', 'Sarah’s Life': 'Saras liv',
    'Generations': 'Generationer', 'He Went Out': 'Han gick ut', 'He Sent': 'Han sände', 'He Settled': 'Han bosatte sig', 'At the End': 'Vid slutet',
    'He Drew Near': 'Han närmade sig', 'He Lived': 'Han levde', 'Names': 'Namnen', 'I Appeared': 'Jag uppenbarade mig', 'Come': 'Kom',
    'When He Sent': 'När han sände', 'Jethro': 'Jetro', 'Judgments': 'Lagar', 'Heave Offering': 'Offerdel', 'You Shall Command': 'Du skall befalla',
    'When You Count': 'När du räknar', 'He Assembled': 'Han samlade', 'Countings': 'Beräkningar', 'He Called': 'Han kallade', 'Command': 'Befall',
    'Eighth': 'Åttonde', 'She Will Conceive': 'Hon blir havande', 'Leper': 'Den spetälske', 'Passover': 'Påskhögtiden', 'After the Death': 'Efter döden',
    'Holy': 'Heliga', 'Speak': 'Tala', 'On the Mountain': 'På berget', 'In My Statutes': 'I mina stadgar', 'In the Wilderness': 'I öknen',
    'Feast of Weeks': 'Veckohögtiden', 'Take Up': 'Lyft upp', 'When You Set Up': 'När du sätter upp', 'Send': 'Sänd', 'Korah': 'Kora',
    'Statute–Balak': 'Stadgan–Balak', 'Phinehas': 'Pinehas', 'Tribes–Journeys': 'Stammar–Resor', 'Words': 'Ord', 'I Pleaded': 'Jag vädjade',
    'Consequence': 'Om', 'See': 'Se', 'Judges': 'Domare', 'When You Go Out': 'När du går ut', 'When You Come In': 'När du kommer',
    'Standing–He Went': 'Ni står–Han gick', 'Feast of Trumpets': 'Basunhögtiden', 'Listen': 'Lyssna', 'Day of Atonement': 'Försoningsdagen',
    'Tabernacles': 'Lövhyddohögtiden', 'This Is the Blessing': 'Detta är välsignelsen'
  };
  Object.keys(SV_PARASHA).forEach(function (k) { SV['(' + k + ')'] = '(' + SV_PARASHA[k] + ')'; });
  var MON_SHORT = { Jan: 'Jan.', Feb: 'Feb.', Mar: 'Mars', Apr: 'Apr.', May: 'Maj', Jun: 'Juni', Jul: 'Juli', Aug: 'Aug.', Sep: 'Sep.', Oct: 'Okt.', Nov: 'Nov.', Dec: 'Dec.' };
  var MON_LONG = { January: 'januari', February: 'februari', March: 'mars', April: 'april', May: 'maj', June: 'juni', July: 'juli',
    August: 'augusti', September: 'september', October: 'oktober', November: 'november', December: 'december' };
  var LABEL = { Torah: 'Torah', Prophets: 'Profeterna', Writings: 'Skrifterna', Apostles: 'Apostlarna', Haftarah: 'Haftara', Maftir: 'Maftir',
    'Rosh Chodesh': 'Rosh Chodesh', Synagogue: 'Synagogan', Morning: 'Morgon', Afternoon: 'Eftermiddag', Evening: 'Kväll' };
  function lab(x) { return LABEL[x] || x; }
  // Texts with a changing part
  var SV_WD = { Mon: 'mån', Tue: 'tis', Wed: 'ons', Thu: 'tor', Fri: 'fre', Sat: 'lör', Sun: 'sön' };
  function sp(n) { return String(n).replace(/,/g, '\u00a0'); }   // 31,102 → 31 102
  function svName(x) { return SV[x] || x.replace(/ \(Mishnah\)$/, ' (Mishna)'); }
  var SV_PATTERNS = [
    [/^(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\.?$/, function (m, d, mo) { return d + ' ' + MON_SHORT[mo]; }],
    [/^(January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})$/, function (m, mo, y) { return MON_LONG[mo] + ' ' + y; }],
    [/^Mark (.+) Complete$/, function (m, x) { return 'Markera ' + lab(x) + ' som läst'; }],
    [/^Mark (.+) complete$/, function (m, x) { return 'Markera ' + lab(x) + ' som läst'; }],
    [/^Mark (.+) Read$/, function (m, x) { return 'Markera ' + x + ' som läst'; }],
    [/^(\d+) of (\d+)$/, '$1 av $2'],
    [/^(First|Second|Third|Fourth|Fifth|Sixth|Seventh) reading from the Torah Portion$/, function (m, o) {
      return { First: 'Första', Second: 'Andra', Third: 'Tredje', Fourth: 'Fjärde', Fifth: 'Femte', Sixth: 'Sjätte', Seventh: 'Sjunde' }[o] + ' avsnittet ur veckans Toratext'; }],
    [/^(\d+) readings?$/, function (m, n) { return n + (n === '1' ? ' läsning' : ' läsningar'); }],
    [/^(\d{4}) · Day (\d+) of (\d+)$/, '$1 · Dag $2 av $3'],
    [/^(\d+)% of the year$/, '$1 % av året'],
    [/^Listen to (.+)$/, 'Lyssna på $1 (engelska)'],
    [/^(.+) · not started$/, function (m, x) { return svName(x) + ' · inte påbörjad'; }],
    [/^(.+) · coming$/, function (m, x) { return svName(x) + ' · kommer'; }],
    [/^(.+) · ([<\d.]+)% read$/, function (m, x, n) { return svName(x) + ' · ' + n + ' % läst'; }],
    // the Progress page (Dec 2026)
    [/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) (\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)$/, function (m, w, d, mo) { return SV_WD[w] + ' ' + d + ' ' + MON_SHORT[mo].toLowerCase(); }],
    [/^Mark all of (\w+) (\d{1,2}) (\w+) as read$/, function (m, w, d, mo) { return 'Markera hela ' + (SV_WD[w] || w) + ' ' + d + ' ' + (MON_SHORT[mo] || mo).toLowerCase() + ' som läst'; }],
    [/^([\d,]+) of ([\d,]+) verses$/, function (m, a, b) { return sp(a) + ' av ' + sp(b) + ' verser'; }],
    [/^([\d,]+) of ([\d,]+) verses · (\d+) books$/, function (m, a, b, n) { return sp(a) + ' av ' + sp(b) + ' verser · ' + n + ' böcker'; }],
    [/^(\d{4}) · by length of text$/, '$1 · efter textens längd'],
    [/^Show all (\d+) books$/, 'Visa alla $1 böcker'],
    [/^under 1% of the Bible read$/, 'under 1 % av Bibeln läst'],
    [/^([\d.]+)% of the Bible read$/, '$1 % av Bibeln läst'],
    [/^Show all (\d+) days$/, 'Visa alla $1 dagar'],
    [/^(\d+) started$/, '$1 påbörjade'],
    [/^(.+): (\d+) chapters?, ([\d,]+) verses?$/, function (m, x, c, v) { return x + ': ' + c + ' kapitel, ' + sp(v) + ' verser'; }],
    [/^· Count every reading since the study year began on (\d+) (\w+)(?: \((\d+) more to catch up\))?\.$/, function (m, d, mo, n) {
      return '· Räkna med varje läsning sedan läsåret började den ' + d + ' ' + (MON_LONG[mo] || mo) + (n ? ' (' + n + ' till att hämta in)' : '') + '.'; }],
    [/^(Torah|Prophets|Writings|Apostles|Haftarah|Gospels): (.+)$/, function (m, x, r) { return lab(x) + ': ' + r; }],
    [/^Signed in(?: as (\S+))?\. Your progress is kept with your account, so it is the same on every device where you sign in and is not lost if you clear your browser data\. We keep only your email address and your reading progress\.$/,
      function (m, e) { return 'Inloggad' + (e ? ' som ' + e : '') + '. Dina framsteg sparas med ditt konto, så de är desamma på varje enhet där du loggar in och försvinner inte om du rensar webbläsarens data. Vi sparar bara din e-postadress och dina läsframsteg.'; }],
    [/^Signed in as (\S+) · your progress is kept in step on all your devices\.$/, 'Inloggad som $1 · dina framsteg hålls i takt på alla dina enheter.'],
    [/^Your progress is synced · just now$/, 'Dina framsteg är synkade · nyss'],
    [/^(\d+) min left$/, '$1 min kvar'],
    [/^(.+) · (\d+) min left$/, function (m, x, n) { return lab(x) + ' · ' + n + ' min kvar'; }],
    [/^(.+) · Resume$/, function (m, x) { return lab(x) + ' · Fortsätt'; }],
    [/^Your progress is synced · (\d+) min ago$/, 'Dina framsteg är synkade · för $1 min sedan'],
    [/^Your progress is synced · (.+)$/, 'Dina framsteg är synkade · $1']
  ];

  // The blessings before reading (Traditional Blessings), from the journal "Dagligt bröd"; the Hebrew is kept as it is.
  // The first blessing is filled out to match the full Hebrew (the journal's is shorter).
  var L = function (w) { return '<span class="lord">' + w + '</span>'; };
  var SV_BLESSINGS = [
    '<span class="lead">Välsignad</span> är du, ' + L('Herre') + ', vår Gud, världens konung, som har helgat oss genom sina bud och befallt oss ' +
      'att fördjupa oss i Torans ord. ' + L('Herre') + ', vår Gud, låt orden i din Torah vara ljuvliga i vår mun och i ditt folk Israels hus mun, ' +
      'så att vi och våra efterkommande, och efterkommandena till ditt folk Israels hus, alla känner ditt namn och studerar din Torah för dess egen skull. ' +
      'Välsignad är du, ' + L('Herre') + ', som lär sitt folk Israel Torah.',
    '<span class="lead">Välsignad</span> är du, ' + L('Herre') + ', vår Gud, världens konung, som ger sanningens Torah och glädjebudskapet om frälsning ' +
      'till sitt folk Israel och till alla folk genom sin Son Jeshua Messias, vår Mästare. Välsignad är du, ' + L('Herre') + ', som ger Toran.',
    '<span class="lead">Välsignad</span> är du, ' + L('Herre') + ', vår Gud, världens konung, som har utvalt oss bland alla folk och givit oss sin Torah. ' +
      'Välsignad är du, ' + L('Herre') + ', som ger Toran.'
  ];
  var SV_WHO = { 'For all believers in Messiah:': 'För alla troende i Messias:', 'Jewish disciples pray:': 'Judiska lärjungar ber:' };
  function svBlessings(root) {
    (root.querySelectorAll ? root : document).querySelectorAll('.blessings-section:not([data-sv])').forEach(function (sec) {
      sec.setAttribute('data-sv', '');
      var title = sec.querySelector('.blessings-title');
      if (title) title.textContent = 'Välsignelser';
      sec.querySelectorAll('.blessing').forEach(function (bl, i) {
        if (!SV_BLESSINGS[i]) return;
        var who = bl.querySelector('.blessing-who'), he = bl.querySelector('.hebrew-blessing');
        if (who && who.firstChild && who.firstChild.nodeType === 3) {
          var k = who.firstChild.nodeValue.trim();
          if (SV_WHO[k]) who.firstChild.nodeValue = SV_WHO[k] + ' ';
        }
        Array.prototype.slice.call(bl.childNodes).forEach(function (n) { if (n !== who && n !== he) bl.removeChild(n); });
        var tmp = document.createElement('span');
        tmp.innerHTML = SV_BLESSINGS[i] + ' ';
        while (tmp.firstChild) bl.insertBefore(tmp.firstChild, he || null);
      });
      // the Divine Name setting (Reading settings) applies to the Swedish blessings too
      var st = {};
      try { st = JSON.parse(load((document.body.getAttribute('data-edition') === 'kids' ? 'dbs-kids-' : 'dbs-') + 'settings') || '{}') || {}; } catch (e) { /* ignore */ }
      var word = { adonai: 'Adonai', hashem: 'HaShem' }[st.divineName];
      sec.querySelectorAll('.lord').forEach(function (el) { el.setAttribute('data-orig', 'Herre'); if (word) el.textContent = word; });
    });
  }


  // ── Hebrew (עברית): wording from the Hebrew journal "לחם חוקנו" (תשע״ח) where it has it; the English governs ──
  var HE = {
    // top bar and footer
    'Today': 'היום', 'Progress': 'התקדמות', 'Listen': 'האזנה', 'Learn': 'לימוד', 'About': 'אודות', 'Kids': 'ילדים', 'Give': 'תרומה',
    'Sign in': 'כניסה', 'Daily Bread Online': 'לחם חוקנו', 'Loading today’s readings…': 'טוען את קריאות היום…',
    'About Daily Bread': 'אודות לחם חוקנו', 'Support this ministry': 'תמכו בשירות', 'Privacy': 'פרטיות', 'more': 'עוד',
    // the day
    'Sunday': 'יום ראשון', 'Monday': 'יום שני', 'Tuesday': 'יום שלישי', 'Wednesday': 'יום רביעי', 'Thursday': 'יום חמישי',
    'Friday': 'יום שישי', 'Saturday': 'שבת', 'Shabbat': 'שבת',
    'Torah': 'תורה', 'Prophets': 'נביאים', 'Writings': 'כתובים', 'Apostles': 'שליחים', 'Haftarah': 'הפטרה', 'Maftir': 'מפטיר',
    'Gospels': 'בשורות', 'Epistles': 'איגרות', 'Rosh Chodesh': 'ראש חודש',
    'Synagogue': 'בית הכנסת', 'Morning': 'בוקר', 'Afternoon': 'אחר הצהריים', 'Evening': 'ערב',
    'Take a moment to pray before reading the Scriptures.': 'הקדישו רגע לתפילה לפני קריאת הכתובים.',
    'Traditional Blessings': 'ברכות', 'Blessings': 'ברכות',
    'Torah studies (all Scripture included) is of even higher importance than prayer and should be done daily. Since it is a commandment (see Dt. 6:6–7) and a spiritual undertaking, it is customary in Israel to first pray and bless God before reading. These blessings are considered to cover all Scripture reading and studies for the rest of the day.':
      'ללימוד התורה (כל הכתובים בכלל זה) יש חשיבות גדולה יותר אפילו מזו של התפילה, ויש ללמוד מדי יום. הואיל וזוהי מצווה (ראה דברים ו 6–7) ועבודה רוחנית, נהוג בישראל להתפלל ולברך את ה׳ לפני הקריאה. ברכות אלה מתייחסות לכל הקריאה והלימוד בכתובים במשך היום כולו.',
    'Maftir means “concluding.” It is a closing reading from the Torah, often a special passage for Shabbat, a feast or another special day.':
      'מפטיר פירושו ״המסיים״. זוהי קריאה מסיימת מן התורה, לרוב קטע מיוחד לשבת, לחג או ליום מיוחד אחר.',
    'About Maftir': 'על המפטיר',
    'The Apostle Shaul (Paul) writes, “Then what advantage has the Jew? Or what is the benefit of circumcision? Great in every respect. First of all, that they were entrusted with the oracles of God” (Rom. 3:1–2). Jews therefore pray this blessing.':
      'שאול השליח כותב: ״אם כן, מה יתרונו של היהודי או מה התועלת אשר במילה? הרבה, על כל פנים; ראשית כל, בידיהם הופקדו דברי אלוהים״ (אל הרומים ג 1–2). משום כך מתפללים היהודים ברכה זו.',
    'Translation Notes': 'הערות תרגום', '← Previous': '→ הקודם', 'Next →': 'הבא ←',
    'Chazak, Chazak, v\u2019nitchazek': 'חֲזַק חֲזַק וְנִתְחַזֵּק',
    'We have completed a whole book of the Torah! This is the traditional Hebrew blessing.':
      'סיימנו ספר שלם מן התורה! זו הברכה המסורתית.',
    'Dig deeper →': 'להעמיק ←', 'Dig deeper': 'להעמיק', 'Well done!': 'כל הכבוד!', 'Word study': 'לימוד מילים', 'Commentary': 'פירוש',
    'Review your progress': 'להתקדמות שלכם', 'A Hebrew word and a Greek word from today’s reading': 'מילה בעברית ומילה ביוונית מקריאות היום',
    'One Hebrew and one Greek word from today’s readings': 'מילה בעברית ומילה ביוונית מקריאות היום',
    'Marked as read. Tap again to undo.': 'סומן כנקרא. הקישו שוב לביטול.',
    'Studies find we understand more when we read on paper, and remember more when we write by hand. The printed':
      'מחקרים מראים שאנו מבינים יותר כשאנו קוראים על נייר, וזוכרים יותר כשאנו כותבים ביד. היומן המודפס',
    'Daily Bread journal': 'לחם חוקנו', 'follows this plan day by day.': 'מלווה את התוכנית הזו יום אחר יום.',
    '← Back to today’s Daily Bread': '→ חזרה לקריאות היום', 'Bible': 'הכתובים', 'Go': 'עבור',
    // settings
    'Reading settings': 'הגדרות קריאה', 'Display': 'תצוגה', 'Text Size': 'גודל טקסט', 'Font': 'גופן', 'Paragraphs': 'פסקאות',
    'Appearance': 'מראה', 'Light': 'בהיר', 'Dark': 'כהה', 'Sepia': 'ספיה', 'Auto': 'אוטומטי', 'Bible Text': 'נוסח הכתובים', 'Translation': 'תרגום',
    'Adapted from the Berean Standard Bible (BSB).': 'מעובד מתוך Berean Standard Bible (BSB).', 'Verse Numbers': 'מספרי פסוקים', 'Margin Subtitles': 'כותרות בשוליים',
    'Divine Name': 'שם ה׳', 'Lord': 'Lord', 'Original Languages': 'שפות המקור', 'Show': 'הצגה', 'Off': 'כבוי', 'Below': 'מתחת',
    'Only': 'בלבד', 'Hebrew Bible': 'תנ״ך', 'Hebrew': 'עברית', 'Greek': 'יוונית', 'Both': 'שתיהן',
    'Hebrew Marks': 'סימני ניקוד', 'Vowels': 'ניקוד', '+ Cantillation': 'ניקוד וטעמים', 'Names & Terms': 'שמות ומונחים',
    'Messianic Filter': 'מסנן משיחי', 'Hebrew Names': 'שמות עבריים', 'Reading Plan': 'תוכנית קריאה',
    'Apostolic Scriptures Twice a Year': 'כתבי השליחים פעמיים בשנה',
    'Reads the Gospels and Epistles every day': 'קריאה בבשורות ובאיגרות בכל יום',
    'How to use the reader': 'איך משתמשים בקורא', 'Reset to defaults': 'איפוס הגדרות', 'Language': 'שפה', 'Hebrew NT': 'הברית החדשה', 'Hebrew Font': 'גופן עברי', 'Verse Markers': 'סימון פסוקים',
    // calendar
    'Sun': 'א׳', 'Mon': 'ב׳', 'Tue': 'ג׳', 'Wed': 'ד׳', 'Thu': 'ה׳', 'Fri': 'ו׳', 'Sat': 'ש׳',
    'read': 'נקרא', 'holiday or Rosh Chodesh': 'חג או ראש חודש',
    // progress
    'Your Progress': 'ההתקדמות שלך', 'Your progress will appear here.': 'ההתקדמות שלך תופיע כאן.',
    'See how it works': 'איך זה עובד', 'Go to today’s reading': 'לקריאת היום',
    'Your account': 'החשבון שלך', 'Account': 'חשבון', 'Your study': 'הלימוד שלך', 'only on your account': 'רק בחשבון שלך'
  };
  var HE_ATTR = {
    'Daily Bread Online, today’s reading': 'לחם חוקנו, קריאת היום', 'Main': 'תפריט ראשי',
    'Sign in to sync your progress across devices': 'היכנסו כדי לסנכרן את ההתקדמות בין המכשירים',
    'Your account · progress synced on all your devices': 'החשבון שלך · ההתקדמות מסונכרנת בכל המכשירים',
    'Go to a Bible passage, for example Genesis 1 or John 3:16': 'מעבר לקטע בכתובים, למשל בראשית 1 או יוחנן 3:16',
    'Go to … Gen 1': 'מעבר אל … בראשית 1', 'Go to a passage': 'מעבר לקטע', 'Go to… e.g. John 3:16': 'מעבר אל… למשל יוחנן 3:16',
    'Previous day': 'היום הקודם', 'Next day': 'היום הבא', 'Today’s readings': 'קריאות היום',
    'Copy all of today’s Scripture readings': 'העתקת כל קריאות היום', 'Copy the day’s readings': 'העתקת קריאות היום',
    'Why pray first?': 'למה להתפלל קודם?', 'About this blessing': 'על ברכה זו', 'Bible: open any book and chapter': 'הכתובים: פתיחת כל ספר ופרק',
    'Calendar': 'לוח שנה', 'Calendar: choose a day': 'לוח שנה: בחירת יום',
    'Reading settings: text, appearance, divine name and wording': 'הגדרות קריאה: טקסט, מראה, שם ה׳ וניסוח',
    'Close settings': 'סגירת ההגדרות', 'Smaller text': 'טקסט קטן יותר', 'Larger text': 'טקסט גדול יותר',
    'Typeface': 'גופן', 'Serif': 'סריף', 'Sans serif': 'ללא סריף', 'Text alignment': 'יישור טקסט', 'Align left': 'יישור לצד',
    'Paragraph layout': 'פריסת פסקאות', 'Spaced paragraphs': 'פסקאות מרווחות', 'Indented paragraphs': 'פסקאות מוזחות', 'Verse by verse': 'פסוק אחר פסוק',
    'Justified': 'יישור לשני הצדדים', 'Follows your device': 'לפי המכשיר', 'Divine name': 'שם ה׳',
    'Bible translation': 'תרגום', 'Previous chapter': 'הפרק הקודם', 'Next chapter': 'הפרק הבא', 'Close': 'סגירה',
    'Previous month': 'החודש הקודם', 'Next month': 'החודש הבא', 'Close calendar': 'סגירת לוח השנה', 'Interface language': 'שפת הממשק',
    'Divine name in the Hebrew text': 'שם ה׳ בטקסט העברי', 'With vowels': 'בניקוד', 'Without vowels': 'בלי ניקוד', 'HaShem': 'השם',
    'Vowels only': 'ניקוד בלבד', 'Vowels and cantillation marks (te’amim)': 'ניקוד וטעמי המקרא', 'Hebrew New Testament': 'הברית החדשה בעברית',
    'Franz Delitzsch, 1885': 'פרנץ דליטש, 1885', 'Hebrew font': 'גופן עברי', 'Verse markers in the Hebrew text': 'סימון הפסוקים בטקסט העברי', 'Hebrew letters': 'אותיות', 'Numerals': 'ספרות', 'Bible Society in Israel, 1995 (modern Hebrew)': 'החברה לכתבי הקודש בישראל, 1995 (עברית בת זמננו)'
  };
  // The Torah portions and months, in Hebrew
  var HE_PARASHA = {
    'Beresheet': 'בראשית', 'Noach': 'נח', 'Lech Lecha': 'לך לך', 'Vayera': 'וירא', 'Chayei Sarah': 'חיי שרה', 'Toldot': 'תולדות',
    'Vayetze': 'ויצא', 'Vayishlach': 'וישלח', 'Vayeshev': 'וישב', 'Miketz': 'מקץ', 'Vayigash': 'ויגש', 'Vayechi': 'ויחי',
    'Shmot': 'שמות', 'Va’era': 'וארא', 'Bo': 'בא', 'Beshalach': 'בשלח', 'Yitro': 'יתרו', 'Mishpatim': 'משפטים', 'Trumah': 'תרומה',
    'Tetzaveh': 'תצוה', 'Ki Tisa': 'כי תשא', 'Vayak’hel': 'ויקהל', 'Pekudei': 'פקודי', 'Vayikra': 'ויקרא', 'Tzav': 'צו',
    'Shmini': 'שמיני', 'Tazria': 'תזריע', 'Metzora': 'מצורע', 'Acharei Mot': 'אחרי מות', 'Kedoshim': 'קדושים', 'Emor': 'אמור',
    'Behar': 'בהר', 'Bechukotai': 'בחוקותי', 'Bamidbar': 'במדבר', 'Nasso': 'נשא', 'Beha’alotcha': 'בהעלותך', 'Shlach': 'שלח',
    'Korach': 'קרח', 'Chukat–Balak': 'חוקת–בלק', 'Pinchas': 'פינחס', 'Mattot–Massei': 'מטות–מסעי', 'Dvarim': 'דברים',
    'Va’etchanan': 'ואתחנן', 'Ekev': 'עקב', 'Re’eh': 'ראה', 'Shoftim': 'שופטים', 'Ki Tetze': 'כי תצא', 'Ki Tavo': 'כי תבוא',
    'Nitzavim–Vayelech': 'נצבים–וילך', 'Ha’azinu': 'האזינו', 'Vezot HaBracha': 'וזאת הברכה', 'Pesach': 'פסח', 'Shavuot': 'שבועות',
    'Rosh HaShanah': 'ראש השנה', 'Yom Kippur': 'יום כיפור', 'Sukkot': 'סוכות'
  };
  var HE_HMON = { Tishrei: 'תשרי', Cheshvan: 'חשוון', Kislev: 'כסלו', Tevet: 'טבת', Shvat: 'שבט', Adar: 'אדר', 'Adar I': 'אדר א׳',
    'Adar II': 'אדר ב׳', Nisan: 'ניסן', Iyar: 'אייר', Sivan: 'סיוון', Tamuz: 'תמוז', Av: 'אב', Elul: 'אלול' };
  var HE_GMON = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
  var EN_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // A day of the month in Hebrew letters: ט״ז, כ׳
  function heDay(n) {
    var ones = 'אבגדהוזחט', tens = 'יכל', s;
    if (n === 15) s = 'טו'; else if (n === 16) s = 'טז';
    else s = (n >= 10 ? tens.charAt(Math.floor(n / 10) - 1) : '') + (n % 10 ? ones.charAt(n % 10 - 1) : '');
    return s.length > 1 ? s.slice(0, -1) + '״' + s.slice(-1) : s + '׳';
  }
  var HE_LABEL = { Torah: 'תורה', Prophets: 'נביאים', Writings: 'כתובים', Apostles: 'שליחים', Haftarah: 'הפטרה', Maftir: 'מפטיר',
    Gospels: 'בשורות', Epistles: 'איגרות', 'Rosh Chodesh': 'ראש חודש', Synagogue: 'בית הכנסת', Morning: 'בוקר', Afternoon: 'אחר הצהריים', Evening: 'ערב' };
  var HE_ORD = { First: 'הראשונה', Second: 'השנייה', Third: 'השלישית', Fourth: 'הרביעית', Fifth: 'החמישית', Sixth: 'השישית', Seventh: 'השביעית' };
  var HE_PATTERNS = [
    [/^(January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})$/, function (m, mo, y) {
      return HE_GMON[EN_MON.indexOf(mo.slice(0, 3))] + ' ' + y; }],
    [/^Mark (.+) [Cc]omplete$/, function (m, x) { return 'סיום קריאה: ' + (HE_LABEL[x] || x); }],
    [/^Mark (.+) Read$/, function (m, x) { return 'סיום קריאה: ' + x; }],
    [/^(\d+) of (\d+)$/, '$1 מתוך $2'],
    [/^(First|Second|Third|Fourth|Fifth|Sixth|Seventh) reading from the Torah Portion$/, function (m, o) { return 'הקריאה ' + HE_ORD[o] + ' בפרשת השבוע'; }],
    [/^All (\d+) readings complete$/, 'כל $1 הקריאות הושלמו'],
    [/^(\d+) readings?$/, function (m, n) { return n === '1' ? 'קריאה אחת' : n + ' קריאות'; }],
    [/^(\d{4}) · Day (\d+) of (\d+)$/, '$1 · יום $2 מתוך $3'],
    [/^(\d+)% of the year$/, '$1% מהשנה']
  ];
  // The top of the day: the date (Hebrew date first, as in the journal: "כ״ג בתשרי / 13 באוקטובר") and the portion
  function all(base, sel) {   // the matching elements in base, base itself included
    var list = Array.prototype.slice.call(base.querySelectorAll(sel));
    if (base.matches && base.matches(sel)) list.unshift(base);
    return list;
  }
  function heHeader(root) {
    var base = root.querySelectorAll ? root : document;
    all(base, '.page-date-text:not([data-he])').forEach(function (el) {
      var sp = el.querySelectorAll('.nw');
      if (!sp.length) return;
      var g = sp[0].textContent.trim().match(/^(\d{1,2}) ([A-Za-z]{3})/);
      var h = sp[1] && sp[1].textContent.trim().match(/^(\d{1,2}) (.+)$/);
      var gs = g ? g[1] + ' ב' + HE_GMON[EN_MON.indexOf(g[2])] : sp[0].textContent;
      var hs = h ? heDay(+h[1]) + ' ב' + (HE_HMON[h[2]] || h[2]) : '';
      el.setAttribute('data-he', '');
      el.innerHTML = (hs ? '<span class="nw">' + hs + '</span> / ' : '') + '<span class="nw">' + gs + '</span>';
    });
    all(base, '.page-parsha:not(.page-weekday):not([data-he])').forEach(function (el) {
      var em = el.querySelector('.parsha-name em');
      if (!em || !/^Torah Portion/.test(el.textContent)) return;
      var name = em.textContent.trim();
      el.setAttribute('data-he', '');
      var pn = em.parentNode;      // kept as it is: on Today it links to the table of portions
      pn.textContent = HE_PARASHA[name] || name;
      el.textContent = 'פרשת ';
      el.appendChild(pn);
    });
    // the reading's subtitle: "הקריאה השביעית בפרשת וישב" (the Hebrew name only, no gloss)
    all(base, '.sr-parsha:not([data-he])').forEach(function (el) {
      var name = el.getAttribute('data-name'), what = el.parentNode.querySelector('.sr-what');
      el.setAttribute('data-he', '');
      if (what) what.textContent = what.textContent.replace(/ בפרשת השבוע$/, ' בפרשת');
      el.textContent = HE_PARASHA[name] || name;
    });
    all(base, '.division-label:not([data-he])').forEach(function (el) {
      var t = el.firstChild;
      if (t && t.nodeType === 3 && HE_LABEL[t.nodeValue.trim()]) { t.nodeValue = HE_LABEL[t.nodeValue.trim()] + ' '; el.setAttribute('data-he', ''); }
    });
  }
  // The blessings: the Hebrew alone (as in the journal), with the journal's headings for who prays them
  var HE_WHO = { 'For all believers in Messiah:': 'לכל המאמינים במשיח:', 'Jewish disciples pray:': 'תלמידים יהודים מתפללים:' };
  function heBlessings(root) {
    all(root.querySelectorAll ? root : document, '.blessings-section:not([data-he])').forEach(function (sec) {
      sec.setAttribute('data-he', '');
      var title = sec.querySelector('.blessings-title');
      if (title) title.textContent = 'ברכות';
      sec.querySelectorAll('.blessing').forEach(function (bl) {
        var who = bl.querySelector('.blessing-who'), he = bl.querySelector('.hebrew-blessing');
        if (!he) return;
        if (who && who.firstChild && who.firstChild.nodeType === 3) {
          var k = who.firstChild.nodeValue.trim();
          if (HE_WHO[k]) who.firstChild.nodeValue = HE_WHO[k] + ' ';
        }
        Array.prototype.slice.call(bl.childNodes).forEach(function (n) { if (n !== who && n !== he) bl.removeChild(n); });
        bl.setAttribute('lang', 'he');
      });
    });
  }

  // ── State ──
  var lang = 'en', allowed = false;
  var DICT = { sv: { t: SV, a: SV_ATTR, p: SV_PATTERNS, extra: svBlessings },
               he: { t: HE, a: HE_ATTR, p: HE_PATTERNS, extra: function (r) { heHeader(r); heBlessings(r); } } };
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function check() {
    var a = null;
    try { a = JSON.parse(load('dbs-auth') || 'null'); } catch (e) { /* ignore */ }
    var e = a && a.email;
    if (!e || !window.crypto || !crypto.subtle || !window.TextEncoder) return Promise.resolve(true);
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(e).trim().toLowerCase()))
      .then(function (b) { heOk = HE_READERS.indexOf(hex(b)) >= 0; return true; }).catch(function () { return true; });
  }

  // Choosing a language: remember it, switch the Bible text to that language's default, and reload
  function setLang(l) {
    store(LKEY, l);
    var kids = document.body && document.body.getAttribute('data-edition') === 'kids';
    var skey = (kids ? 'dbs-kids-' : 'dbs-') + 'settings', s = {};
    try { s = JSON.parse(load(skey) || '{}') || {}; } catch (e) { s = {}; }
    s.version = DEFAULT_TEXT[l] || 'bsb';
    store(skey, JSON.stringify(s));
    location.reload();
  }

  // ── Translating the page ──
  function tr(t) {
    var key = t.trim().replace(/\s+/g, ' '), D = DICT[lang];   // wrapped lines in the HTML count as single spaces
    if (!key || !D) return null;
    var out = D.t[key];
    if (out === undefined) {
      for (var i = 0; i < D.p.length; i++) {
        var p = D.p[i];
        if (p[0].test(key)) { out = key.replace(p[0], p[1]); break; }
      }
    }
    if (out === undefined || out === key) return null;
    return t.match(/^\s*/)[0] + out + t.match(/\s*$/)[0];   // keep the spaces around it
  }
  function trAttr(v) {
    var k = v.trim(), D = DICT[lang];
    if (!D) return null;
    if (D.a[k] !== undefined) return D.a[k];
    if (D.t[k] !== undefined) return D.t[k];
    for (var i = 0; i < D.p.length; i++) if (D.p[i][0].test(k)) return k.replace(D.p[i][0], D.p[i][1]);
    return null;
  }
  function translate(root) {
    if (!root || root.nodeType !== 1 && root.nodeType !== 9) return;
    var base = root.nodeType === 9 ? root.body : root;
    if (!base || (base.closest && base.closest(EXCLUDE) && !base.closest(INCLUDE) && !base.querySelector(INCLUDE))) return;
    var w = document.createTreeWalker(base, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) { var p = n.parentElement; return p && (p.closest(INCLUDE) || !p.closest(EXCLUDE)) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT; }
    });
    var n, todo = [];
    while ((n = w.nextNode())) {
      var pm = lang === 'sv' && n.parentElement.classList.contains('sr-mean') && SV_PARASHA[n.nodeValue.trim()];   // "Vayechi (He Lived)" under a chapter
      var t = pm || tr(n.nodeValue); if (t !== null) todo.push([n, t]);
    }
    todo.forEach(function (x) { x[0].nodeValue = x[1]; });
    DICT[lang].extra(base.querySelectorAll ? base : document);
    var els = [base].concat(Array.prototype.slice.call(base.querySelectorAll('[aria-label],[title],[placeholder]')));
    els.forEach(function (el) {
      if (!el.getAttribute || el.closest(EXCLUDE)) return;
      ['aria-label', 'title', 'placeholder'].forEach(function (a) {
        var v = el.getAttribute(a);
        if (!v) return;
        var t = trAttr(v);
        if (t !== null && t !== v) el.setAttribute(a, t);
      });
    });
  }
  var pending = [], scheduled = false;
  function schedule(node) {
    pending.push(node);
    if (scheduled) return;
    scheduled = true;
    (window.requestAnimationFrame || setTimeout)(function () {
      scheduled = false;
      var list = pending; pending = [];
      list.forEach(function (x) { translate(x.nodeType === 3 ? x.parentElement : x); });
      addControls();
    });
  }

  // ── The globe (top bar) and the Language row (Reading settings) ──
  var GLOBE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z"/></svg>';
  function menuHtml() {
    return LANGS.filter(function (l) { return l[0] !== 'he' || heOk || lang === 'he'; }).map(function (l) {
      return '<button type="button" role="menuitemradio" data-lang="' + l[0] + '" aria-checked="' + (lang === l[0]) + '"' +
        (l[0] === 'he' ? ' lang="he"' : '') + '>' + l[1] + '</button>';
    }).join('');
  }
  // The globe with the language's initials and its menu: in the top bar, and at the foot of Reading settings
  function langControl(cls) {
    var wrap = document.createElement('div');
    wrap.className = 'tb-lang' + (cls ? ' ' + cls : '');
    wrap.setAttribute('data-no-i18n', '');
    wrap.innerHTML = '<button type="button" class="tb-lang-btn" aria-haspopup="menu" aria-expanded="false" aria-label="' +
      LABEL_LANG[lang] + '" title="' + LABEL_LANG[lang] + '">' + GLOBE +
      '<span class="tb-lang-code">' + lang.toUpperCase() + '</span></button><div class="tb-lang-menu" role="menu" hidden>' + menuHtml() + '</div>';
    var btn = wrap.querySelector('.tb-lang-btn'), menu = wrap.querySelector('.tb-lang-menu');
    function close() { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      menu.hidden = !menu.hidden;
      btn.setAttribute('aria-expanded', String(!menu.hidden));
    });
    menu.addEventListener('click', function (e) {
      e.stopPropagation();
      var b = e.target.closest('[data-lang]');
      if (b && b.getAttribute('data-lang') !== lang) setLang(b.getAttribute('data-lang'));
      else close();
    });
    document.addEventListener('click', close);
    return wrap;
  }
  function addControls() {
    if (!allowed) return;
    var end = document.querySelector('.tb-end');
    if (end && !end.querySelector('.tb-lang')) {
      var acct = end.querySelector('.tb-acct');
      end.insertBefore(langControl(), acct || end.querySelector('.tb-give') || null);
    }
    var foot = document.querySelector('#settings-panel .sp-foot');
    if (foot && !foot.querySelector('.tb-lang')) foot.appendChild(langControl('sp-foot-lang'));
  }

  // ── Whole pages in Swedish (Dec 2026) ──
  // The About page is written out in Swedish in data/i18n/about-sv.html (with the journal at arielmedia.se); it takes
  // the place of the English sections and footer. Learn and Listen are English only, so the top menu leaves them out
  // (reader.css, html.i18n-sv); links into Learn from the commentary notes still work.
  function svPages() {
    var page = (location.pathname.split('/').pop() || 'index.html');
    document.querySelectorAll('a[href="https://arielmedia.shop"], a[href^="https://arielmedia.shop/collections/dailybread"]').forEach(function (a) {
      a.href = 'https://arielmedia.se';   // Ariel Media's Swedish webshop
    });
    if (page === 'privacy.html') {   // the Swedish privacy page (data/i18n/privacy-sv.html) goes inside <main>
      document.title = 'Integritet · Dagligt bröd online';
      var main = document.querySelector('main.pv');
      if (!main) return;
      document.documentElement.classList.add('i18n-swap');
      fetch('data/i18n/privacy-sv.html').then(function (r) { if (!r.ok) throw r.status; return r.text(); }).then(function (html) {
        main.innerHTML = html;
        main.setAttribute('data-no-i18n', '');
      }).catch(function () { /* stays in English */ }).then(function () { document.documentElement.classList.remove('i18n-swap'); });
      return;
    }
    if (page === 'torah-portions.html') {   // the table of Torah portions (Dec 2026): translated in place; Lars Enarson's English commentary and the English book are left out (reader.css)
      document.title = 'Veckans Toratexter · ' + (/\/kids\//.test(location.pathname) ? 'Dagligt bröd Junior' : 'Dagligt bröd online');
      var PM = {};
      Object.keys(SV_PARASHA).forEach(function (k) { PM[k.toLowerCase()] = SV_PARASHA[k]; });
      ['He Went:Han gick', 'Standing:Ni står', 'Statute:Stadgan', 'Balak:Balak', 'Tribes:Stammar', 'Journeys:Resor'].forEach(function (x) { x = x.split(':'); PM[x[0].toLowerCase()] = x[1]; });
      var BK = { 'Acts': 'Apg.', 'Am.': 'Am.', 'Amos': 'Amos', 'Col.': 'Kol.', 'Deuteronomy': '5 Mos.', 'Eph.': 'Ef.', 'Exodus': '2 Mos.', 'Eze.': 'Hes.', 'Gal.': 'Gal.',
        'Genesis': '1 Mos.', 'Heb.': 'Hebr.', 'Hos.': 'Hos.', 'Isa.': 'Jes.', 'Jas.': 'Jak.', 'Jer.': 'Jer.', 'Jn.': 'Joh.', 'Joel': 'Joel', 'Jos.': 'Jos.',
        'Judah (Jude)': 'Jud.', 'Judges': 'Dom.', 'Leviticus': '3 Mos.', 'Lk.': 'Luk.', 'Luke': 'Luk.', 'Mal.': 'Mal.', 'Micah': 'Mika', 'Mk.': 'Mark.', 'Mt.': 'Matt.',
        'Numbers': '4 Mos.', 'Phil.': 'Fil.', 'Rev.': 'Upp.', 'Ro.': 'Rom.', 'Zec.': 'Sak.', '1 Cor.': '1 Kor.', '1 Jn.': '1 Joh.', '1 Ki.': '1 Kung.', '1 Pet.': '1 Petr.',
        '1 Sam.': '1 Sam.', '1 Thess.': '1 Tess.', '1 Tim.': '1 Tim.', '2 Cor.': '2 Kor.', '2 Ki.': '2 Kung.', '2 Pet.': '2 Petr.', '2 Sam.': '2 Sam.' };
      var bkRe = new RegExp('^(' + Object.keys(BK).sort(function (a, b) { return b.length - a.length; }).map(function (k) { return k.replace(/[.()]/g, '\\$&'); }).join('|') + ')(?= ?[\\d\\[])');
      var BOOKS_SV = { 'Genesis': '1 Mosebok', 'Exodus': '2 Mosebok', 'Leviticus': '3 Mosebok', 'Numbers': '4 Mosebok', 'Deuteronomy': '5 Mosebok' };
      var tp = document.querySelector('main');
      if (!tp) return;
      var q = function (sel, html) { var e = tp.querySelector(sel); if (e) e.innerHTML = html; };
      q('.tp-h', 'Veckans <em>Toratexter</em>');
      q('.tp-lead', 'Här är en översikt över varje veckas Toratext, som kallas <em>parasha</em> och läses i varje synagoga i hela världen varje sabbat (se <a href="./?r=ACT.15.21">Apg. 15:21</a>). Den läses tillsammans med den tillhörande texten från Profeterna, som kallas <em>haftara</em> (se <a href="./?r=LUK.4.16">Luk. 4:16</a>). Här finns också förslag på texter från apostlarna. Dessa vanliga läsningar kan ändras vid särskilda sabbater och högtider.');
      q('.tp-head .tp-note', '<i aria-hidden="true"></i>Texter som är kopplade med en prickad linje kan läsas tillsammans som en dubbel text, beroende på om det är skottår eller inte.');
      var brk = tp.querySelectorAll('.tp-brk');
      if (brk[0]) brk[0].innerHTML = 'Versnumreringen skiljer sig på några ställen mellan engelska och hebreiska utgåvor av Bibeln. Tabellen följer versnumren i de flesta engelska översättningar, med motsvarande hebreiska verser inom hakparentes&nbsp;[&nbsp;].';
      if (brk[1]) brk[1].innerHTML = 'De traditionella synagogläsningarna följer den askenasiska traditionen. De messianska läsningarna från apostlarna är förslag och följer ingen etablerad tradition.';
      tp.querySelectorAll('.tp-en').forEach(function (e) { var k = e.textContent.trim(); if (BOOKS_SV[k]) e.textContent = BOOKS_SV[k]; });
      tp.querySelectorAll('.tp-table thead').forEach(function (th) {
        th.innerHTML = '<tr><th scope="col">Namn</th><th scope="col">Betydelse</th><th scope="col">Torah</th><th scope="col">Haftara</th><th scope="col">Apostlarna</th>' + (th.querySelector('.tp-c') ? '<th scope="col" class="tp-c">Kommentar</th>' : '') + '</tr>';
      });
      tp.querySelectorAll('td.tp-m').forEach(function (td) {
        td.innerHTML = td.innerHTML.split(/(<[^>]+>)/).map(function (part) {
          if (part.charAt(0) === '<') return part;
          return part.replace(/[A-Za-z’' ]+/g, function (w) { var k = w.trim().toLowerCase(); return PM[k] ? w.replace(w.trim(), PM[k]) : w; });
        }).join('');
      });
      tp.querySelectorAll('.tp-table a[href^="./?r="]').forEach(function (a) {
        var t = a.firstChild;
        if (t && t.nodeType === 3) t.nodeValue = t.nodeValue.replace(bkRe, function (m) { return BK[m]; });
      });
      // At the foot, as in English: a light band with a picture card (in English, this week's commentary; here Lars Enarson's
      // Swedish monthly course, with the video picture from Learn), then the dark band for the English two-volume set
      // (no Swedish edition) as sold in Ariel Media's Swedish webshop
      var ad = tp.querySelector('.tp-ad');
      if (ad) {
        var VT = 'https://www.thewatchman.se/larjungaskap/veckans-tora/', SET = 'https://butik.arielmedia.se/products/messiah-in-the-torah-2-vol-set';
        var course = document.createElement('section');
        course.className = 'tp-cm tp-cm-sv';
        course.innerHTML = '<div class="tp-in"><a class="tp-img" href="' + VT + '" rel="noopener" tabindex="-1" aria-hidden="true"><span class="tp-play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span></a><div>' +
          '<p class="tp-k">Bibelkurs · Lars Enarson</p><h2 class="tp-t"><a href="' + VT + '" rel="noopener">Messias i <em>Toran</em></a></h2>' +
          '<p class="tp-x">En ettårig bibelkurs på nätet om de fem Moseböckerna, med videolektioner och skrivna kommentarer till varje veckas Toratext.</p>' +
          '<p class="tp-f">Kursen följer samma upplägg som Dagligt bröd. Lektionerna kommer med e-post varje måndag, och du kan börja när som helst under året. Den första lektionen är gratis.</p>' +
          '<a class="tp-btn" href="' + VT + '" rel="noopener">Läs mer och anmäl dig</a></div></div>';
        ad.parentNode.insertBefore(course, ad);
        ad.classList.add('tp-ad-book');
        ad.querySelectorAll('a[href*="torah-2vol-set"]').forEach(function (a) { a.href = SET; });
        var btx = ad.querySelector('.tp-ad-tx');
        if (btx) btx.innerHTML = '<p class="tp-k">Torakommentar · Lars Enarson</p><h2 class="tp-t">Messiah in the <em>Torah</em></h2>' +
          '<p class="tp-p">1 300 sidor kommentar till varje veckas Toratext och de fem högtiderna, i två inbundna band på engelska, skrivna under tolv år med ett enda mål: lärjungaskap till Jeshua.</p>' +
          '<a class="tp-btn" href="' + SET + '" rel="noopener">Köp de två banden</a>';
      }
      tp.setAttribute('data-no-i18n', '');
      return;
    }
    if (page === 'guide.html') {   // the How-to guide (Dec 2026): data/i18n/guide-sv.json maps each English element's HTML to Swedish
      document.title = 'Så använder du Dagligt bröd online';
      fetch('data/i18n/guide-sv.json').then(function (r) { if (!r.ok) throw r.status; return r.json(); }).then(function (map) {
        document.querySelectorAll('body > section.ab-sec').forEach(function (sec) {
          sec.querySelectorAll('h1, h2, p, li, figcaption, a.ab-btn').forEach(function (el) {
            var k = el.innerHTML.replace(/\s+/g, ' ').trim();
            if (map[k]) el.innerHTML = map[k];
          });
          sec.querySelectorAll('video[aria-label]').forEach(function (v) {
            var cap = v.closest('figure') && v.closest('figure').querySelector('figcaption');
            if (cap) v.setAttribute('aria-label', cap.textContent);
          });
          sec.setAttribute('data-no-i18n', '');
        });
      }).catch(function () { /* stays in English */ });
      return;
    }
    if (page !== 'about.html') return;
    var kidsAbout = /\/kids\//.test(location.pathname);   // Dagligt bröd Junior's About page (data/i18n/kids-about-sv.html, Dec 2026)
    if (kidsAbout) {
      document.title = 'Om Dagligt bröd Junior';
      var mk = document.querySelector('meta[name="description"]');
      if (mk) mk.setAttribute('content', 'Dagligt bröd Junior: en messiansk bibelläsningsplan på ett år för barn, med Toran och evangelierna varje dag och den bibliska kalendern.');
    } else
    document.title = 'Om Dagligt bröd online';
    var me = document.querySelector('meta[name="description"]');
    if (me && !kidsAbout) me.setAttribute('content', 'Vi hjälper Messias lärjungar att dagligen studera hela Guds Ord. Dagligt bröd är en messiansk genomläsningsplan av hela Bibeln på ett år som följer veckans Toratext och den bibliska hebreiska kalendern.');
    document.documentElement.classList.add('i18n-swap');   // reader.css keeps the English sections hidden meanwhile
    fetch(kidsAbout ? '../data/i18n/kids-about-sv.html' : 'data/i18n/about-sv.html').then(function (r) { if (!r.ok) throw r.status; return r.text(); }).then(function (html) {
      var old = document.querySelectorAll('body > section.ab-sec, body > footer.ab-foot');
      var tpl = document.createElement('template');
      tpl.innerHTML = html;
      old[0].parentNode.insertBefore(tpl.content, old[0]);
      old.forEach(function (el) { el.remove(); });
      if (location.hash) { var t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
      if (window.abReveal) window.abReveal();
    }).catch(function () { /* stays in English */ }).then(function () {
      document.documentElement.classList.remove('i18n-swap');
    });
  }

  // ── Start ──
  var readyDone, ready = new Promise(function (r) { readyDone = r; });   // resolves once the language is known (reader.js waits for it)
  window.DBI18N = { lang: function () { return lang; }, ready: ready, t: function (x) { var r = allowed ? tr(x) : null; return r === null ? x : r; } };
  function unRtl() { document.documentElement.removeAttribute('dir'); document.documentElement.removeAttribute('data-rtl'); }
  check().then(function (ok) {
    allowed = ok;
    if (!ok) { unRtl(); readyDone(); return; }
    var saved = load(LKEY);
    if (!saved) {   // first time: follow the browser's language, with that language's Bible text
      var nav = (navigator.languages && navigator.languages[0]) || navigator.language || '';
      if (/^sv\b/i.test(nav)) { setLang('sv'); return; }
      store(LKEY, 'en');
      saved = 'en';
    }
    if (saved === 'he' && !heOk) { store(LKEY, 'en'); saved = 'en'; }   // Hebrew is still private
    lang = saved === 'sv' || (saved === 'he' && heOk) ? saved : 'en';
    readyDone();
    addControls();
    if (lang !== 'he') unRtl();
    if (!DICT[lang]) return;
    document.documentElement.lang = lang;
    document.documentElement.classList.add('i18n-' + lang);   // reader.css hides Listen and Learn (English only) for sv
    if (lang === 'sv') svPages();
    translate(document);
    new MutationObserver(function (list) {
      list.forEach(function (m) {
        if (m.type === 'attributes') { schedule(m.target); return; }
        m.addedNodes.forEach(function (n) { if (n.nodeType === 1 || n.nodeType === 3) schedule(n); });
      });
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-label', 'title', 'placeholder'] });
  });
})();
