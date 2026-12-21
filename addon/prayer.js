// Prayer times and morning / evening adhkar (a Couch TV add-on, not part of the upstream project).
//
// A slim glass strip at the top of the screen: the next prayer and how long is left, then today's five
// prayers and sunrise. On the Night look a small card to the left of the clock shows one short dhikr at a
// time during the morning and evening windows. Both hide while Settings or a menu is open.
// Everything is worked out on the TV itself from the sun's position: no network, no account, no
// computer. The place and the method are the constants below. Display only: the page is built with
// textContent, nothing here is run as HTML, followed as a link or asked of any server.
//
// Method: the Moroccan Ministry of Habous and Islamic Affairs uses Fajr 19 degrees and Isha 17 degrees,
// Asr by the standard shadow (1x), and a few minutes of precaution after the sun's noon and sunset.
// The "TUNE" minutes below are the part to calibrate against the official timetable of the town.
(function (root) {
  "use strict";

  var CFG = {
    name: "تيفلت",
    lat: 33.8947, lon: -6.3064,
    tz: "",                             // "" = the TV's own time zone (so every time agrees with the TV clock, Ramadan clock change included)
    fajrAngle: 19, ishaAngle: 17,
    asrFactor: 1,                       // 1 = the usual shadow; 2 = the Hanafi shadow
    // minutes added to the astronomical time, then rounded to the minute. Fitted to the Habous table of the
    // Rabat-Sale-Kenitra region for 11-18 Dec 2026 (Rabat): it matches 47 of 48 times to the minute (one Dhuhr is a minute off).
    tune: { fajr: -0.6, sunrise: -3.2, dhuhr: 5.1, asr: 0, maghrib: 4.2, isha: 0 },
    // the morning adhkar run from Fajr until Dhuhr, the evening adhkar from Asr until Isha
    rotateSeconds: 20,                  // the left card changes every this many seconds
    infoSeconds: 12,                    // the right card (date, countdown, weather, rates) changes every this many seconds
    hijriOffset: 0,                     // days, -2 to 2: the Habous sights the moon, the calendar here is calculated
    awayMinutes: 15                     // how long "it is time for ..." stays after the call to prayer
  };

  var RAD = Math.PI / 180;
  function sin(d) { return Math.sin(d * RAD); }
  function cos(d) { return Math.cos(d * RAD); }
  function tan(d) { return Math.tan(d * RAD); }
  function asin(x) { return Math.asin(x) / RAD; }
  function acos(x) { return Math.acos(Math.max(-1, Math.min(1, x))) / RAD; }
  function atan2(y, x) { return Math.atan2(y, x) / RAD; }
  function fix(a, b) { a = a - b * Math.floor(a / b); return a < 0 ? a + b : a; }

  // the sun's declination and the equation of time (hours) at a Julian day
  function sun(jd) {
    var d = jd - 2451545.0;
    var g = fix(357.529 + 0.98560028 * d, 360);
    var q = fix(280.459 + 0.98564736 * d, 360);
    var L = fix(q + 1.915 * sin(g) + 0.020 * sin(2 * g), 360);
    var e = 23.439 - 0.00000036 * d;
    var ra = fix(atan2(cos(e) * sin(L), cos(L)), 360) / 15;
    return { decl: asin(sin(e) * sin(L)), eqt: q / 15 - fix(ra, 24) };
  }

  // hours (UTC) from noon until the sun is at the given angle below (+) or above (-) the horizon
  function angleHours(angle, lat, decl) {
    var c = (-sin(angle) - sin(lat) * sin(decl)) / (cos(lat) * cos(decl));
    return acos(c) / 15;
  }

  // Julian day of noon UTC on a civil date
  function jdOf(y, m, d) { return Date.UTC(y, m - 1, d, 12) / 86400000 + 2440587.5; }

  // the day's times in ms since 1970, for a civil date (y, m, d): {fajr, sunrise, dhuhr, asr, maghrib, isha}
  function timesFor(y, m, d, cfg) {
    cfg = cfg || CFG;
    var jd = jdOf(y, m, d), lat = cfg.lat, lon = cfg.lon;
    var s0 = sun(jd);
    var noon = 12 - s0.eqt - lon / 15;                       // dhuhr, hours UTC
    function at(hours, fn) {                                   // evaluate the sun again at that hour (one pass is enough)
      var s = sun(jd + (hours - 12) / 24);
      return fn(s);
    }
    var dhuhr = at(noon, function (s) { return 12 - s.eqt - lon / 15; });
    function before(angle) { var h = at(dhuhr - 5, function (s) { return dhuhr - angleHours(angle, lat, s.decl); }); return at(h, function (s) { return dhuhr - angleHours(angle, lat, s.decl); }); }
    function after(angle) { var h = at(dhuhr + 5, function (s) { return dhuhr + angleHours(angle, lat, s.decl); }); return at(h, function (s) { return dhuhr + angleHours(angle, lat, s.decl); }); }
    var sunriseH = (function () { var h = at(dhuhr - 6, function (s) { return dhuhr - angleHours(0.833, lat, s.decl); }); return at(h, function (s) { return dhuhr - angleHours(0.833, lat, s.decl); }); })();
    var sunsetH = (function () { var h = at(dhuhr + 6, function (s) { return dhuhr + angleHours(0.833, lat, s.decl); }); return at(h, function (s) { return dhuhr + angleHours(0.833, lat, s.decl); }); })();
    var fajrH = before(cfg.fajrAngle);
    var ishaH = after(cfg.ishaAngle);
    var asrH = (function () {
      function f(s) { var a = -Math.atan(1 / (cfg.asrFactor + tan(Math.abs(lat - s.decl)))) / RAD; return dhuhr + angleHours(a, lat, s.decl); }
      var h = at(dhuhr + 3, f);
      return at(h, f);
    })();
    var base = Date.UTC(y, m - 1, d);
    var tn = cfg.tune || {};
    function ms(hours, key) {
      var t = base + Math.round((hours * 60) + (tn[key] || 0)) * 60000;   // rounded to the minute
      return t;
    }
    return {
      fajr: ms(fajrH, "fajr"), sunrise: ms(sunriseH, "sunrise"), dhuhr: ms(dhuhr, "dhuhr"),
      asr: ms(asrH, "asr"), maghrib: ms(sunsetH, "maghrib"), isha: ms(ishaH, "isha")
    };
  }

  // ---- the town's civil date and clock, whatever zone the TV is set to ----
  var fmtCache = null;
  function zoneParts(ms, tz) {
    try {
      if (!fmtCache || fmtCache.tz !== tz) {
        fmtCache = { tz: tz, f: new Intl.DateTimeFormat("en-GB", { timeZone: tz || undefined, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) };
      }
      var o = {}, parts = fmtCache.f.formatToParts(new Date(ms));
      for (var i = 0; i < parts.length; i++) o[parts[i].type] = +parts[i].value;
      if (isFinite(o.year) && isFinite(o.month) && isFinite(o.day)) return { y: o.year, m: o.month, d: o.day, h: o.hour % 24, mi: o.minute };
    } catch (e) { /* no Intl or no such zone: the TV's own zone */ }
    var dt = new Date(ms);
    return { y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate(), h: dt.getHours(), mi: dt.getMinutes() };
  }
  function two(n) { return (n < 10 ? "0" : "") + n; }
  function clockOf(ms, tz) {
    var p = zoneParts(ms, tz);
    return two(p.h) + ":" + two(p.mi);
  }

  // the day's times as real instants (the astronomy is UTC; the offset only decides which civil day)
  function dayTimes(ms, cfg) {
    cfg = cfg || CFG;
    var p = zoneParts(ms, cfg.tz);
    return timesFor(p.y, p.m, p.d, cfg);
  }

  var NAMES = { fajr: "الفجر", sunrise: "الشروق", dhuhr: "الظهر", asr: "العصر", maghrib: "المغرب", isha: "العشاء" };
  var ORDER = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];
  var PRAYERS = ["fajr", "dhuhr", "asr", "maghrib", "isha"];

  // what comes next: {key, at} among the five prayers, looking into tomorrow's Fajr after Isha
  function nextPrayer(ms, cfg) {
    cfg = cfg || CFG;
    var today = dayTimes(ms, cfg), i;
    for (i = 0; i < PRAYERS.length; i++) if (today[PRAYERS[i]] > ms) return { key: PRAYERS[i], at: today[PRAYERS[i]], day: today };
    var tomorrow = dayTimes(ms + 86400000, cfg);
    return { key: "fajr", at: tomorrow.fajr, day: today };
  }
  // the prayer whose call was within the last awayMinutes, or ""
  function justNow(ms, cfg) {
    cfg = cfg || CFG;
    var today = dayTimes(ms, cfg), i;
    for (i = 0; i < PRAYERS.length; i++) {
      var t = today[PRAYERS[i]];
      if (ms >= t && ms < t + cfg.awayMinutes * 60000) return PRAYERS[i];
    }
    return "";
  }

  // "ساعة و42 دقيقة" in proper Arabic number forms
  function unit(n, one, two_, few, many) {
    if (n === 1) return one;
    if (n === 2) return two_;
    return n + " " + (n >= 3 && n <= 10 ? few : many);
  }
  function wait(ms) {                                     // used after "بعد", so the dual is in the genitive
    var min = Math.max(1, Math.ceil(ms / 60000)), h = Math.floor(min / 60), m = min % 60, out = [];
    if (h) out.push(unit(h, "ساعة", "ساعتين", "ساعات", "ساعة"));
    if (m) out.push(unit(m, "دقيقة", "دقيقتين", "دقائق", "دقيقة"));
    return out.join(" و");
  }

  // ---- adhkar: the morning ones copied from the islambook.com page the owner supplied (PDF, 15 pages) ----
  // The evening ones come from its evening page (PDF, 14 pages).
  function n_(c) { return c === 1 ? "مرة واحدة" : c === 2 ? "مرتان" : c >= 3 && c <= 10 ? c + " مرات" : c + " مرة"; }
  var MORNING = [
    { t: "أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذَا الْيَوْمِ وَخَيْرَ مَا بَعْدَهُ، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذَا الْيَوْمِ وَشَرِّ مَا بَعْدَهُ، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ", n: n_(1) },
    { t: "اللَّهُمَّ إِنِّي أَصْبَحْتُ أُشْهِدُكَ، وَأُشْهِدُ حَمَلَةَ عَرْشِكَ، وَمَلَائِكَتَكَ، وَجَمِيعَ خَلْقِكَ، أَنَّكَ أَنْتَ اللَّهُ لَا إِلَهَ إِلَّا أَنْتَ وَحْدَكَ لَا شَرِيكَ لَكَ، وَأَنَّ مُحَمَّدًا عَبْدُكَ وَرَسُولُكَ", n: n_(4) },
    { t: "اللَّهُمَّ مَا أَصْبَحَ بِي مِنْ نِعْمَةٍ أَوْ بِأَحَدٍ مِنْ خَلْقِكَ، فَمِنْكَ وَحْدَكَ لَا شَرِيكَ لَكَ، فَلَكَ الْحَمْدُ وَلَكَ الشُّكْرُ", n: n_(1) },
    { t: "اللَّهُمَّ بِكَ أَصْبَحْنَا وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا وَبِكَ نَمُوتُ وَإِلَيْكَ النُّشُورُ", n: n_(1) },
    { t: "أَصْبَحْنَا عَلَى فِطْرَةِ الْإِسْلَامِ، وَعَلَى كَلِمَةِ الْإِخْلَاصِ، وَعَلَى دِينِ نَبِيِّنَا مُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ، وَعَلَى مِلَّةِ أَبِينَا إِبْرَاهِيمَ حَنِيفًا مُسْلِمًا وَمَا كَانَ مِنَ الْمُشْرِكِينَ", n: n_(1) },
    { t: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ، وَمِدَادَ كَلِمَاتِهِ", n: n_(3) },
    { t: "أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ رَبِّ الْعَالَمِينَ، اللَّهُمَّ إِنِّي أَسْأَلُكَ خَيْرَ هَذَا الْيَوْمِ، فَتْحَهُ، وَنَصْرَهُ، وَنُورَهُ وَبَرَكَتَهُ، وَهُدَاهُ، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِيهِ وَشَرِّ مَا بَعْدَهُ", n: n_(1) },
    { t: "اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا", n: n_(1) }
  ];
  var EVENING = [
    { t: "﴿ آمَنَ الرَّسُولُ بِمَا أُنْزِلَ إِلَيْهِ مِنْ رَبِّهِ وَالْمُؤْمِنُونَ ۚ كُلٌّ آمَنَ بِاللَّهِ وَمَلَائِكَتِهِ وَكُتُبِهِ وَرُسُلِهِ لَا نُفَرِّقُ بَيْنَ أَحَدٍ مِنْ رُسُلِهِ ۚ وَقَالُوا سَمِعْنَا وَأَطَعْنَا ۖ غُفْرَانَكَ رَبَّنَا وَإِلَيْكَ الْمَصِيرُ ۝ لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا ۚ لَهَا مَا كَسَبَتْ وَعَلَيْهَا مَا اكْتَسَبَتْ ۗ رَبَّنَا لَا تُؤَاخِذْنَا إِنْ نَسِينَا أَوْ أَخْطَأْنَا ۚ رَبَّنَا وَلَا تَحْمِلْ عَلَيْنَا إِصْرًا كَمَا حَمَلْتَهُ عَلَى الَّذِينَ مِنْ قَبْلِنَا ۚ رَبَّنَا وَلَا تُحَمِّلْنَا مَا لَا طَاقَةَ لَنَا بِهِ ۖ وَاعْفُ عَنَّا وَاغْفِرْ لَنَا وَارْحَمْنَا ۚ أَنْتَ مَوْلَانَا فَانْصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ ﴾", n: "آخر آيتين من البقرة · " + n_(1) },
    { t: "أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذِهِ اللَّيْلَةِ وَخَيْرَ مَا بَعْدَهَا، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذِهِ اللَّيْلَةِ وَشَرِّ مَا بَعْدَهَا، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ", n: n_(1) },
    { t: "اللَّهُمَّ إِنِّي أَمْسَيْتُ أُشْهِدُكَ، وَأُشْهِدُ حَمَلَةَ عَرْشِكَ، وَمَلَائِكَتَكَ، وَجَمِيعَ خَلْقِكَ، أَنَّكَ أَنْتَ اللَّهُ لَا إِلَهَ إِلَّا أَنْتَ وَحْدَكَ لَا شَرِيكَ لَكَ، وَأَنَّ مُحَمَّدًا عَبْدُكَ وَرَسُولُكَ", n: n_(4) },
    { t: "اللَّهُمَّ مَا أَمْسَى بِي مِنْ نِعْمَةٍ أَوْ بِأَحَدٍ مِنْ خَلْقِكَ، فَمِنْكَ وَحْدَكَ لَا شَرِيكَ لَكَ، فَلَكَ الْحَمْدُ وَلَكَ الشُّكْرُ", n: n_(1) },
    { t: "اللَّهُمَّ بِكَ أَمْسَيْنَا وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا وَبِكَ نَمُوتُ وَإِلَيْكَ الْمَصِيرُ", n: n_(1) },
    { t: "أَمْسَيْنَا عَلَى فِطْرَةِ الْإِسْلَامِ، وَعَلَى كَلِمَةِ الْإِخْلَاصِ، وَعَلَى دِينِ نَبِيِّنَا مُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ، وَعَلَى مِلَّةِ أَبِينَا إِبْرَاهِيمَ حَنِيفًا مُسْلِمًا وَمَا كَانَ مِنَ الْمُشْرِكِينَ", n: n_(1) },
    { t: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ، وَمِدَادَ كَلِمَاتِهِ", n: n_(3) },
    { t: "أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ رَبِّ الْعَالَمِينَ، اللَّهُمَّ إِنِّي أَسْأَلُكَ خَيْرَ هَذِهِ اللَّيْلَةِ فَتْحَهَا وَنَصْرَهَا، وَنُورَهَا وَبَرَكَتَهَا، وَهُدَاهَا، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِيهَا وَشَرِّ مَا بَعْدَهَا", n: n_(1) }
  ];
  // said morning and evening alike, in the same words
  var BOTH = [
    { t: "﴿ اللَّهُ لَا إِلَهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ ۚ لَهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ ۗ مَنْ ذَا الَّذِي يَشْفَعُ عِنْدَهُ إِلَّا بِإِذْنِهِ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَيْءٍ مِنْ عِلْمِهِ إِلَّا بِمَا شَاءَ ۚ وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ ۖ وَلَا يَئُودُهُ حِفْظُهُمَا ۚ وَهُوَ الْعَلِيُّ الْعَظِيمُ ﴾", n: "آية الكرسي · " + n_(1) },
    { t: "﴿ قُلْ هُوَ اللَّهُ أَحَدٌ ۝ اللَّهُ الصَّمَدُ ۝ لَمْ يَلِدْ وَلَمْ يُولَدْ ۝ وَلَمْ يَكُنْ لَهُ كُفُوًا أَحَدٌ ﴾", n: "سورة الإخلاص · " + n_(3) },
    { t: "﴿ قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ ۝ مِنْ شَرِّ مَا خَلَقَ ۝ وَمِنْ شَرِّ غَاسِقٍ إِذَا وَقَبَ ۝ وَمِنْ شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ ۝ وَمِنْ شَرِّ حَاسِدٍ إِذَا حَسَدَ ﴾", n: "سورة الفلق · " + n_(3) },
    { t: "﴿ قُلْ أَعُوذُ بِرَبِّ النَّاسِ ۝ مَلِكِ النَّاسِ ۝ إِلَٰهِ النَّاسِ ۝ مِنْ شَرِّ الْوَسْوَاسِ الْخَنَّاسِ ۝ الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ ۝ مِنَ الْجِنَّةِ وَالنَّاسِ ﴾", n: "سورة الناس · " + n_(3) },
    { t: "اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ", n: "سيد الاستغفار · " + n_(1) },
    { t: "رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا", n: n_(3) },
    { t: "حَسْبِيَ اللَّهُ لَا إِلَهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ", n: n_(7) },
    { t: "بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ", n: n_(3) },
    { t: "اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَهَ إِلَّا أَنْتَ. اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْكُفْرِ وَالْفَقْرِ، وَأَعُوذُ بِكَ مِنْ عَذَابِ الْقَبْرِ، لَا إِلَهَ إِلَّا أَنْتَ", n: n_(3) },
    { t: "اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي الدُّنْيَا وَالْآخِرَةِ، اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي دِينِي وَدُنْيَايَ وَأَهْلِي وَمَالِي، اللَّهُمَّ اسْتُرْ عَوْرَاتِي وَآمِنْ رَوْعَاتِي، اللَّهُمَّ احْفَظْنِي مِنْ بَيْنِ يَدَيَّ وَمِنْ خَلْفِي، وَعَنْ يَمِينِي وَعَنْ شِمَالِي، وَمِنْ فَوْقِي، وَأَعُوذُ بِعَظَمَتِكَ أَنْ أُغْتَالَ مِنْ تَحْتِي", n: n_(1) },
    { t: "يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ، أَصْلِحْ لِي شَأْنِي كُلَّهُ وَلَا تَكِلْنِي إِلَى نَفْسِي طَرْفَةَ عَيْنٍ", n: n_(1) },
    { t: "اللَّهُمَّ عَالِمَ الْغَيْبِ وَالشَّهَادَةِ فَاطِرَ السَّمَاوَاتِ وَالْأَرْضِ رَبَّ كُلِّ شَيْءٍ وَمَلِيكَهُ، أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا أَنْتَ، أَعُوذُ بِكَ مِنْ شَرِّ نَفْسِي وَمِنْ شَرِّ الشَّيْطَانِ وَشِرْكِهِ، وَأَنْ أَقْتَرِفَ عَلَى نَفْسِي سُوءًا أَوْ أَجُرَّهُ إِلَى مُسْلِمٍ", n: n_(1) },
    { t: "أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ", n: n_(3) },
    { t: "اللَّهُمَّ إِنَّا نَعُوذُ بِكَ مِنْ أَنْ نُشْرِكَ بِكَ شَيْئًا نَعْلَمُهُ، وَنَسْتَغْفِرُكَ لِمَا لَا نَعْلَمُهُ", n: n_(3) },
    { t: "اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ، وَالْعَجْزِ وَالْكَسَلِ، وَالْجُبْنِ وَالْبُخْلِ، وَضَلَعِ الدَّيْنِ، وَغَلَبَةِ الرِّجَالِ", n: n_(1) },
    { t: "أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ الَّذِي لَا إِلَهَ إِلَّا هُوَ، الْحَيَّ الْقَيُّومَ، وَأَتُوبُ إِلَيْهِ", n: n_(3) },
    { t: "يَا رَبِّ، لَكَ الْحَمْدُ كَمَا يَنْبَغِي لِجَلَالِ وَجْهِكَ، وَلِعَظِيمِ سُلْطَانِكَ", n: n_(3) },
    { t: "اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، عَلَيْكَ تَوَكَّلْتُ، وَأَنْتَ رَبُّ الْعَرْشِ الْعَظِيمِ، مَا شَاءَ اللَّهُ كَانَ، وَمَا لَمْ يَشَأْ لَمْ يَكُنْ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ الْعَلِيِّ الْعَظِيمِ، أَعْلَمُ أَنَّ اللَّهَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ وَأَنَّ اللَّهَ قَدْ أَحَاطَ بِكُلِّ شَيْءٍ عِلْمًا، اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ شَرِّ نَفْسِي، وَمِنْ شَرِّ كُلِّ دَابَّةٍ أَنْتَ آخِذٌ بِنَاصِيَتِهَا، إِنَّ رَبِّي عَلَى صِرَاطٍ مُسْتَقِيمٍ", n: n_(1) },
    { t: "اللَّهُمَّ صَلِّ وَسَلِّمْ وَبَارِكْ عَلَى نَبِيِّنَا مُحَمَّدٍ", n: n_(10) },
    { t: "لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ", n: n_(100) },
    { t: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ", n: n_(100) },
    { t: "أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ", n: n_(100) },
    { t: "اللَّهُمَّ أَحْيِنَا مُسْلِمِينَ، وَتَوَفَّنَا مُسْلِمِينَ، وَأَلْحِقْنَا بِالصَّالِحِينَ", n: "دعاء" },
    { t: "اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ شَرِّ مَا عَمِلْتُ وَمِنْ شَرِّ مَا لَمْ أَعْمَلْ", n: "دعاء" },
    { t: "﴿ رَبَّنَا اغْفِرْ لِي وَلِوَالِدَيَّ وَلِلْمُؤْمِنِينَ يَوْمَ يَقُومُ الْحِسَابُ ﴾", n: "إبراهيم: 41" },
    { t: "اللَّهُمَّ إِنِّي أَسْأَلُكَ الْهُدَى وَالتُّقَى وَالْعَفَافَ وَالْغِنَى", n: "دعاء" },
    { t: "اللَّهُمَّ اكْفِنِي بِحَلَالِكَ عَنْ حَرَامِكَ وَأَغْنِنِي بِفَضْلِكَ عَمَّنْ سِوَاكَ", n: "دعاء" },
    { t: "﴿ رَبِّ اغْفِرْ وَارْحَمْ وَأَنْتَ خَيْرُ الرَّاحِمِينَ ﴾", n: "المؤمنون: 118" },
    { t: "﴿ إِنَّمَا أَشْكُو بَثِّي وَحُزْنِي إِلَى اللَّهِ ﴾", n: "يوسف: 86" }
  ];

  // which adhkar set is on: "morning", "evening" or ""
  function window_(ms, cfg) {
    cfg = cfg || CFG;
    var d = dayTimes(ms, cfg);
    if (ms >= d.fajr && ms < d.dhuhr) return "morning";
    if (ms >= d.asr && ms < d.isha) return "evening";
    return "";
  }
  // a long text is shown in parts that fit the card, one part per turn: "(1 من 3)"
  var PART = 170;
  function cps(str) { return str.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "").length; }   // letters, without the marks
  function split(it) {
    if (cps(it.t) <= PART) return [it];
    var words = it.t.split(" "), chunks = [], cur = "", i;
    var total = Math.ceil(cps(it.t) / PART), target = Math.ceil(cps(it.t) / total * 1.1);
    for (i = 0; i < words.length; i++) {
      var next = cur ? cur + " " + words[i] : words[i];
      if (cur && cps(next) > target) { chunks.push(cur); cur = words[i]; } else cur = next;
    }
    if (cur) chunks.push(cur);
    return chunks.map(function (c, k) { return { t: c, n: it.n + " · (" + (k + 1) + " من " + chunks.length + ")" }; });
  }
  var listCache = {};
  function listFor(which) {
    if (listCache[which]) return listCache[which];
    var out = [], src = (which === "morning" ? MORNING : EVENING).concat(BOTH);
    for (var i = 0; i < src.length; i++) out = out.concat(split(src[i]));
    return (listCache[which] = out);
  }

  // ---- Hijri date and the countdown to Ramadan and the two Eids (worked out on the TV, no network) ----
  // Umm al-Qura calendar from the TV's own Intl. The Moroccan Habous announces each month by sighting the
  // moon, so it can differ by a day: hijriOffset (days, -2 to 2) corrects it.
  var hijriFmt = null;
  function hijriOf(ms, cfg) {
    cfg = cfg || CFG;
    try {
      if (!hijriFmt) hijriFmt = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { timeZone: cfg.tz || undefined, day: "numeric", month: "numeric", year: "numeric" });
      var parts = hijriFmt.formatToParts(new Date(ms + (cfg.hijriOffset || 0) * 86400000)), o = {};
      for (var i = 0; i < parts.length; i++) o[parts[i].type] = parseInt(parts[i].value, 10);
      var y = o.year || o.relatedYear;
      if (isFinite(o.day) && isFinite(o.month) && isFinite(y) && y > 1300 && y < 1700) return { d: o.day, m: o.month, y: y };
    } catch (e) { /* no such calendar on this TV: the arithmetic calendar below */ }
    // the tabular civil calendar (at most a day from Umm al-Qura), worked out from the town's civil date
    var p = zoneParts(ms + ((cfg.hijriOffset || 0) + 1) * 86400000, cfg.tz), jd = Math.floor(Date.UTC(p.y, p.m - 1, p.d) / 86400000) + 2440588;
    var l = jd - 1948440 + 10632, n = Math.floor((l - 1) / 10631), j;
    l = l - 10631 * n + 354;
    j = Math.floor((10985 - l) / 5316) * Math.floor(50 * l / 17719) + Math.floor(l / 5670) * Math.floor(43 * l / 15238);
    l = l - Math.floor((30 - j) / 15) * Math.floor(17719 * j / 50) - Math.floor(j / 16) * Math.floor(15238 * j / 43) + 29;
    var m = Math.floor(24 * l / 709);
    return { d: l - Math.floor(709 * m / 24), m: m, y: 30 * n + j - 30, est: true };
  }
  var HMONTHS = ["", "محرّم", "صفر", "ربيع الأول", "ربيع الآخر", "جمادى الأولى", "جمادى الآخرة", "رجب", "شعبان", "رمضان", "شوّال", "ذو القعدة", "ذو الحجة"];
  function hijriText(h) { return h.d + " " + HMONTHS[h.m] + " " + h.y + " هـ"; }
  function daysWord(n) { return n === 1 ? "يوم" : n === 2 ? "يومين" : n >= 3 && n <= 10 ? n + " أيام" : n + " يومًا"; }
  // the next of Ramadan (1 Ramadan), Eid al-Fitr (1 Shawwal), Eid al-Adha (10 Dhu al-Hijja): {name, days}; days 0 = today
  function nextOccasion(ms, cfg) {
    var day0 = ms, best = null;
    for (var i = 0; i <= 400; i++) {
      var h = hijriOf(day0 + i * 86400000, cfg);
      if (!h) return null;
      var name = h.m === 9 && h.d === 1 ? "رمضان" : h.m === 10 && h.d === 1 ? "عيد الفطر" : h.m === 12 && h.d === 10 ? "عيد الأضحى" : "";
      if (name) { best = { name: name, days: i }; break; }
    }
    return best;
  }

  // ---- a verse or a hadith that changes every few seconds, out of the adhkar hours (written from memory) ----
  var WORDS = [
    { k: "آية", t: "إِنَّ مَعَ الْعُسْرِ يُسْرًا", s: "الشرح: 6" },
    { k: "حديث", t: "إِنَّمَا الْأَعْمَالُ بِالنِّيَّاتِ، وَإِنَّمَا لِكُلِّ امْرِئٍ مَا نَوَى", s: "متفق عليه" },
    { k: "آية", t: "أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ", s: "الرعد: 28" },
    { k: "حديث", t: "مَنْ كَانَ يُؤْمِنُ بِاللَّهِ وَالْيَوْمِ الْآخِرِ فَلْيَقُلْ خَيْرًا أَوْ لِيَصْمُتْ", s: "متفق عليه" },
    { k: "آية", t: "وَمَن يَتَّقِ اللَّهَ يَجْعَل لَّهُ مَخْرَجًا وَيَرْزُقْهُ مِنْ حَيْثُ لَا يَحْتَسِبُ", s: "الطلاق: 2-3" },
    { k: "حديث", t: "لَا يُؤْمِنُ أَحَدُكُمْ حَتَّى يُحِبَّ لِأَخِيهِ مَا يُحِبُّ لِنَفْسِهِ", s: "متفق عليه" },
    { k: "آية", t: "وَقُل رَّبِّ زِدْنِي عِلْمًا", s: "طه: 114" },
    { k: "حديث", t: "تَبَسُّمُكَ فِي وَجْهِ أَخِيكَ صَدَقَةٌ", s: "رواه الترمذي" },
    { k: "آية", t: "فَاذْكُرُونِي أَذْكُرْكُمْ وَاشْكُرُوا لِي وَلَا تَكْفُرُونِ", s: "البقرة: 152" },
    { k: "حديث", t: "خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ", s: "رواه البخاري" },
    { k: "آية", t: "وَلَسَوْفَ يُعْطِيكَ رَبُّكَ فَتَرْضَىٰ", s: "الضحى: 5" },
    { k: "حديث", t: "الْكَلِمَةُ الطَّيِّبَةُ صَدَقَةٌ", s: "متفق عليه" },
    { k: "آية", t: "إِنَّ اللَّهَ مَعَ الصَّابِرِينَ", s: "البقرة: 153" },
    { k: "حديث", t: "الْمُسْلِمُ مَنْ سَلِمَ الْمُسْلِمُونَ مِنْ لِسَانِهِ وَيَدِهِ", s: "متفق عليه" },
    { k: "آية", t: "وَعَسَىٰ أَن تَكْرَهُوا شَيْئًا وَهُوَ خَيْرٌ لَّكُمْ", s: "البقرة: 216" },
    { k: "حديث", t: "أَحَبُّ الْأَعْمَالِ إِلَى اللَّهِ أَدْوَمُهَا وَإِنْ قَلَّ", s: "متفق عليه" },
    { k: "آية", t: "وَمَن يَتَوَكَّلْ عَلَى اللَّهِ فَهُوَ حَسْبُهُ", s: "الطلاق: 3" },
    { k: "حديث", t: "الدِّينُ النَّصِيحَةُ", s: "رواه مسلم" },
    { k: "آية", t: "وَإِذَا سَأَلَكَ عِبَادِي عَنِّي فَإِنِّي قَرِيبٌ ۖ أُجِيبُ دَعْوَةَ الدَّاعِ إِذَا دَعَانِ", s: "البقرة: 186" },
    { k: "حديث", t: "اتَّقِ اللَّهَ حَيْثُمَا كُنْتَ، وَأَتْبِعِ السَّيِّئَةَ الْحَسَنَةَ تَمْحُهَا، وَخَالِقِ النَّاسَ بِخُلُقٍ حَسَنٍ", s: "رواه الترمذي" },
    { k: "آية", t: "رَبِّ اشْرَحْ لِي صَدْرِي وَيَسِّرْ لِي أَمْرِي", s: "طه: 25-26" },
    { k: "حديث", t: "مَنْ لَا يَرْحَمْ لَا يُرْحَمْ", s: "متفق عليه" },
    { k: "حديث", t: "لَا يَرْحَمُ اللَّهُ مَنْ لَا يَرْحَمُ النَّاسَ", s: "رواه البخاري" },
    { k: "آية", t: "رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ", s: "البقرة: 201" },
    { k: "حديث", t: "الطُّهُورُ شَطْرُ الْإِيمَانِ", s: "رواه مسلم" },
    { k: "آية", t: "وَاصْبِرْ وَمَا صَبْرُكَ إِلَّا بِاللَّهِ", s: "النحل: 127" },
    { k: "آية", t: "حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ", s: "آل عمران: 173" }
  ];
  function dayNumber(ms, cfg) { var p = zoneParts(ms, (cfg || CFG).tz); return Math.floor(Date.UTC(p.y, p.m - 1, p.d) / 86400000); }

  // ---- the two things that need the internet: the weather in detail and the dirham's rates ----
  // Free services without a key (Open-Meteo, open.er-api.com). If a call fails the panel is just left out.
  var net = { wx: null, wxAt: 0, wxBusy: false, fx: null, fxAt: 0, fxBusy: false };
  function getJson(url, ok, bad) {
    var done = false, timer = setTimeout(function () { if (!done) { done = true; bad(); } }, 15000);
    try {
      fetch(url).then(function (r) { if (!r.ok) throw new Error("http"); return r.json(); }).then(function (j) {
        if (done) return; done = true; clearTimeout(timer); ok(j);
      }).catch(function () { if (!done) { done = true; clearTimeout(timer); bad(); } });
    } catch (e) { if (!done) { done = true; clearTimeout(timer); bad(); } }
  }
  var WX = { 0: "صافٍ", 1: "صافٍ غالبًا", 2: "غائم جزئيًا", 3: "غائم", 45: "ضباب", 48: "ضباب", 51: "رذاذ", 53: "رذاذ", 55: "رذاذ كثيف", 56: "رذاذ متجمّد", 57: "رذاذ متجمّد",
    61: "مطر خفيف", 63: "مطر", 65: "مطر غزير", 66: "مطر متجمّد", 67: "مطر متجمّد", 71: "ثلج خفيف", 73: "ثلج", 75: "ثلج كثيف", 77: "حبيبات ثلج",
    80: "زخات مطر", 81: "زخات مطر", 82: "زخات غزيرة", 85: "زخات ثلج", 86: "زخات ثلج", 95: "عاصفة رعدية", 96: "عاصفة رعدية وبَرَد", 99: "عاصفة رعدية وبَرَد" };
  function refreshNet() {
    var now = Date.now();
    try { if (root.localStorage && root.localStorage.getItem("tvhome.prayer.net") === "off") return; } catch (e) { /* stay on */ }
    if (typeof fetch !== "function") return;
    if (!net.wxBusy && now - net.wxAt > 20 * 60000) {
      net.wxBusy = true; net.wxAt = now - 15 * 60000;                       // a failure is tried again in 5 minutes
      getJson("https://api.open-meteo.com/v1/forecast?latitude=" + CFG.lat + "&longitude=" + CFG.lon +
        "&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1",
        function (j) { net.wxBusy = false; net.wxAt = Date.now(); net.wx = j && j.current ? j : null; },
        function () { net.wxBusy = false; });
    }
    if (!net.fxBusy && now - net.fxAt > 3 * 3600000) {
      net.fxBusy = true; net.fxAt = now - 3 * 3600000 + 5 * 60000;
      getJson("https://open.er-api.com/v6/latest/USD",
        function (j) { net.fxBusy = false; net.fxAt = Date.now(); net.fx = j && j.rates && j.rates.MAD && j.rates.EUR ? j.rates : null; },
        function () { net.fxBusy = false; });
    }
  }
  function r0(n) { return Math.round(n); }
  function r2(n) { return (Math.round(n * 100) / 100).toFixed(2); }

  // the info card's panels right now: [{tag, main, sub}], only those that have data
  function panels(now) {
    var out = [], h = hijriOf(now);
    if (h) out.push({ id: "hijri", tag: "التاريخ الهجري", main: hijriText(h), sub: h.est ? "حساب تقريبي، قد يختلف يومًا" : "حسب تقويم أم القرى" });
    var oc = h ? nextOccasion(now) : null;
    if (oc) {
      out.push({ id: "occ", tag: "العدّ التنازلي", main: oc.days === 0 ? oc.name + " اليوم" : oc.name + " بعد " + daysWord(oc.days),
        sub: "تقدير فلكي، والإعلان الرسمي برؤية الهلال" });
    }
    var w = net.wx;
    if (w && w.current && isFinite(w.current.temperature_2m)) {
      var c = w.current, d = w.daily || {}, bits = [];
      if (isFinite(c.apparent_temperature)) bits.push("يُحَسّ كـ " + r0(c.apparent_temperature) + "°");
      if (isFinite(c.relative_humidity_2m)) bits.push("رطوبة " + r0(c.relative_humidity_2m) + "%");
      if (isFinite(c.wind_speed_10m)) bits.push("رياح " + r0(c.wind_speed_10m) + " كم/س");
      if (d.temperature_2m_max && d.temperature_2m_min) bits.push("العظمى " + r0(d.temperature_2m_max[0]) + "° والصغرى " + r0(d.temperature_2m_min[0]) + "°");
      out.push({ id: "wx", tag: "الطقس في " + CFG.name, main: r0(c.temperature_2m) + "° · " + (WX[c.weather_code] || ""), sub: bits.join(" · ") });
    }
    var f = net.fx;
    if (f) out.push({ id: "fx", tag: "أسعار الصرف", main: "الدولار " + r2(f.MAD) + " · الأورو " + r2(f.MAD / f.EUR), sub: "بالدرهم المغربي، سعر السوق لا سعر البنك" });
    return out;
  }

  // ---- the strip (top, one line), the left card (adhkar, else a verse or hadith) and the right card (panels) ----
  var el = null, row1 = null, card = null, info = null, tick = 0, rot = 0, rot2 = 0, rotIndex = 0, infoIndex = 0, cardKey = "", infoKey = "";

  function build() {
    if (el || typeof document === "undefined" || !document.body) return;
    el = document.createElement("div");
    el.id = "prayer-strip";
    el.setAttribute("dir", "rtl");
    el.setAttribute("aria-hidden", "true");
    row1 = document.createElement("div"); row1.className = "pr-row1";
    el.appendChild(row1);
    card = document.createElement("div");
    card.id = "prayer-dhikr";
    card.setAttribute("dir", "rtl");
    card.setAttribute("aria-hidden", "true");
    info = document.createElement("div");
    info.id = "prayer-info";
    info.setAttribute("dir", "rtl");
    info.setAttribute("aria-hidden", "true");
    document.body.appendChild(el);
    document.body.appendChild(card);
    document.body.appendChild(info);
  }

  function fill(box, tagText, tagClass, mainText, mainClass, subText) {
    while (box.firstChild) box.removeChild(box.firstChild);
    var wrap = document.createElement("div"); wrap.className = "pr-fade";
    var tag = document.createElement("div"); tag.className = "pr-tag " + tagClass; tag.textContent = tagText;
    var tx = document.createElement("div"); tx.className = mainClass; tx.textContent = mainText;
    wrap.appendChild(tag); wrap.appendChild(tx);
    if (subText) { var ct = document.createElement("div"); ct.className = "pr-count"; ct.textContent = subText; wrap.appendChild(ct); }
    box.appendChild(wrap);
  }

  function paint() {
    if (!el) return;
    var now = Date.now(), nx = nextPrayer(now), day = nx.day, now_ = justNow(now), i;
    var lead = document.createElement("div"); lead.className = "pr-lead";
    var a = document.createElement("b"), b = document.createElement("span");
    if (now_) {
      a.textContent = "حان الآن موعد صلاة " + NAMES[now_];
      b.textContent = CFG.name;
    } else {
      a.textContent = "صلاة " + NAMES[nx.key];
      b.textContent = "بعد " + wait(nx.at - now);
    }
    lead.appendChild(a); lead.appendChild(b);
    var times = document.createElement("div"); times.className = "pr-times";
    for (i = 0; i < ORDER.length; i++) {
      var k = ORDER[i], c = document.createElement("span");
      c.className = "pr-t" + (k === "sunrise" ? " pr-sun" : "") + (k === nx.key && !now_ ? " pr-next" : "") + (k === now_ ? " pr-now" : "");
      var n = document.createElement("b"); n.textContent = NAMES[k];
      var v = document.createElement("i"); v.textContent = clockOf(day[k], CFG.tz);
      c.appendChild(n); c.appendChild(v); times.appendChild(c);
    }
    while (row1.firstChild) row1.removeChild(row1.firstChild);
    row1.appendChild(lead); row1.appendChild(times);

    // left card: the adhkar of the hour, otherwise a verse or hadith; rebuilt only when its text changes (so it fades in once)
    var w = window_(now), key, list, it;
    if (w) {
      list = listFor(w); it = list[rotIndex % list.length]; key = w + ":" + (rotIndex % list.length);
      if (key !== cardKey) { fill(card, w === "morning" ? "أذكار الصباح" : "أذكار المساء", "", it.t, "pr-dhikr", it.n); cardKey = key; }
    } else {
      var at = (dayNumber(now) + rotIndex) % WORDS.length; it = WORDS[at]; key = "w:" + at;
      if (key !== cardKey) { fill(card, it.k === "آية" ? "آية من القرآن" : "حديث شريف", "v", it.t, "pr-dhikr", it.s); cardKey = key; }
    }
    card.className = "on";

    // right card: one panel at a time, out of those that have data
    refreshNet();
    var ps = panels(now);
    if (!ps.length) { info.className = ""; infoKey = ""; return; }
    var p = ps[infoIndex % ps.length], ik = p.id + "|" + p.main + "|" + p.sub;
    if (ik !== infoKey) { fill(info, p.tag, "h", p.main, "pr-main", p.sub); infoKey = ik; }
    info.className = "on";
  }

  function start() {
    if (tick) return;
    try { if (root.localStorage && root.localStorage.getItem("tvhome.prayer") === "off") return; } catch (e) { /* storage is not there: stay on */ }
    build();
    paint();
    tick = setInterval(paint, 15000);                                   // the countdown to the minute
    rot = setInterval(function () { rotIndex++; paint(); }, CFG.rotateSeconds * 1000);
    rot2 = setInterval(function () { infoIndex++; paint(); }, CFG.infoSeconds * 1000);
  }
  function stop() {
    if (tick) clearInterval(tick); if (rot) clearInterval(rot); if (rot2) clearInterval(rot2); tick = 0; rot = 0; rot2 = 0;
    [el, card, info].forEach(function (x) { if (x && x.parentNode) x.parentNode.removeChild(x); });
    el = row1 = card = info = null; cardKey = infoKey = "";
  }

  root.Prayer = { CFG: CFG, timesFor: timesFor, dayTimes: dayTimes, nextPrayer: nextPrayer, justNow: justNow, window: window_, wait: wait, clockOf: clockOf, listFor: listFor, hijriOf: hijriOf, hijriText: hijriText, nextOccasion: nextOccasion, panels: panels, net: net, WORDS: WORDS, start: start, stop: stop, paint: paint, MORNING: MORNING, EVENING: EVENING, BOTH: BOTH };

  if (typeof document !== "undefined") {
    var go = function () { setTimeout(start, 1500); };                  // after the home has drawn
    if (document.readyState === "complete" || document.readyState === "interactive") go();
    else document.addEventListener("DOMContentLoaded", go);
  }
  if (typeof module !== "undefined" && module.exports) module.exports = root.Prayer;
})(typeof window !== "undefined" ? window : globalThis);
