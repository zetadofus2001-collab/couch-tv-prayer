# couch-tv-prayer

An add-on for [Couch TV](https://github.com/Seagey/couch-tv) (MIT): prayer times, adhkar, Hijri date,
Ramadan and Eid countdown, a rotating verse or hadith, detailed weather and MAD exchange rates on the TV home.
Arabic, made for Tiflet, Morocco. Not part of the upstream project.

- `couch-tv-home-prayer.apk` — Couch TV 0.13.38 with the add-on built in (signed with a debug key, so uninstall the
  original Couch TV before installing it; the in-app updater is switched off).
- `addon/prayer.js`, `addon/prayer.css` — the add-on. Copy both into `tv-home/web/` of the Couch TV source.
- `addon/index.html.patch` — the two lines for `tv-home/web/index.html` (`git apply`).

Build: apply the patch, then `tv-home/android/gradlew -p tv-home/android assembleRelease -PupdateRepo=`.

Notes
- Prayer times are calculated on the TV (Fajr 19°, Isha 17°, Asr standard shadow) and the `CFG.tune` offsets were fitted to
  the official Habous table for the Rabat-Salé-Kénitra region (11-18 Dec 2026): 47 of 48 times match to the minute for Rabat.
  Tiflet is computed from its own coordinates (about 2 minutes before Rabat). Check a few days against the Habous
  timetable for Tiflet and adjust `CFG.tune` if needed.
- Morning adhkar are copied from the islambook.com page supplied by the owner. The evening set still has only two
  items (from memory) plus the adhkar said both morning and evening: add islambook's evening page.
- Verses and hadiths of the day were written from memory: review them.
- Hijri date uses the Umm al-Qura calendar; set `CFG.hijriOffset` if it differs from the announced date.
- Weather (Open-Meteo) and rates (open.er-api.com) need internet; a card is simply left out if a call fails.
- Switch everything off: `localStorage tvhome.prayer = "off"`; only the web cards: `tvhome.prayer.net = "off"`.
