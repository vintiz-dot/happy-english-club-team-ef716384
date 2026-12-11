/* HEC reception display: "Top speakers this week".
 *
 * ES5 ONLY (Chromium 38 on the reception TV). Pure: it only builds a scene's
 * HTML from the feed's `top_speakers`, so
 * `scripts/pgtest/reception-speakers.test.mjs` runs it in Node.
 *
 * Owner, 10 Dec 2026: the speaking games (/student/games, Team Showdown in
 * class) show "each class's top speaker of the week on the reception TV".
 * reception-feed names one child per class: the one who SAID the most right
 * answers out loud since Monday (never a score), and only once that is at
 * least five (_lib/reception-speakers.ts). No class has played: no scene.
 *
 * Marked for frames.js with the marks the other scenes use: the cards pop in
 * one after another, the number counts up. Nothing tilts, nothing but
 * transform and opacity moves.
 */
(function (root) {
  "use strict";

  var PER_SCENE = 8; // two rows of four cards

  function clean(list) {
    var out = [];
    for (var i = 0; i < (list || []).length; i++) {
      var s = list[i];
      if (s && s.name && s.class_name && s.said > 0) out.push(s);
    }
    return out;
  }

  function card(s, i, small, h) {
    var days = s.days > 1 ? '<div class="sp-days">Luyện nói ' + h.fmt(s.days) + ' ngày · ' + h.fmt(s.days) + " days of practice</div>" : "";
    return '<div class="sp-card card col' + (small ? " small" : "") + '" data-fx="pop" data-at="' + (8 + i * 4) + '">' +
      '<div class="sp-class">' + h.esc(s.class_name) + "</div>" +
      h.photo(s, small ? 104 : 160) +
      '<div class="sp-name">' + h.esc(s.name) + "</div>" +
      '<div class="sp-n" data-fx="count" data-at="' + (18 + i * 4) + '">' + h.fmt(s.said) + "</div>" +
      '<div class="sp-l">câu tiếng Anh đã nói<span class="en-s">said out loud in English</span></div>' + days + "</div>";
  }

  function html(list, h) {
    var cards = "", small = list.length > 4;
    for (var i = 0; i < list.length; i++) cards += card(list[i], i, small, h);
    return '<div class="col" style="height:100%;-webkit-justify-content:center;justify-content:center">' +
      '<div class="h-md rise" style="text-align:center">Ngôi sao nói tiếng Anh của tuần</div>' +
      '<div class="lead rise d1" style="text-align:center;margin:6px 0 ' + (small ? 18 : 34) + 'px;color:#aebbd6">Each class\'s top speaker in this week\'s speaking games</div>' +
      '<div class="row wrap sp-cards" style="-webkit-justify-content:center;justify-content:center">' + cards + "</div></div>";
  }

  // The scenes for the loop: none until a class has a top speaker.
  function scenes(list, h) {
    var out = [], all = clean(list), pages = h.chunk(all, PER_SCENE);
    for (var p = 0; p < pages.length; p++) {
      out.push({ t: ["Top speakers this week" + (pages.length > 1 ? " (" + (p + 1) + "/" + pages.length + ")" : ""), "Bạn nói tiếng Anh nhiều nhất tuần"],
        html: html(pages[p], h), secs: 1.2 });
    }
    return out;
  }

  root.HEC_SPEAKERS = { PER_SCENE: PER_SCENE, scenes: scenes, html: html };
})(typeof window !== "undefined" ? window : this);
