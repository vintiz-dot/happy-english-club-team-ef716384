// Previews only: ?demo=1 shows made-up data; the packaged TV app never ships demo-feed.js.
if (/[?&]demo=1/.test(location.search)) document.write('<script src="demo-feed.js"><\/script>');

// Previews only: ?clock=seek hands the page's time to whoever draws the preview (Remotion
// Studio and its renders: remotion/src/TvScreen.tsx). A render takes about a second of
// real time for each frame, so everything the page moves by its own timers and CSS
// animations (the ticker, an album's slides and pans, the header clock) ran about three
// times too fast in the videos, and jumped, because four tabs render in turn (owner,
// 11 Dec 2026: "The video you showed me was running too fast"). With this clock, time
// stands still until __hecClock.set(ms) moves it: every timer due by then runs, in order,
// and every CSS animation and transition is put where it would be at that moment. The
// same frame number gives the same picture in every tab. Time only goes forward: going
// back moves the animations but leaves what the timers did (reload to start again).
// The packaged TV app never ships this file.
(function (w) {
  if (!/[?&]clock=seek/.test(w.location.search)) return;
  var doc = w.document, RealDate = w.Date;
  // the header clock starts on a round ten minutes, the same in every tab of one render
  var epoch = Math.floor(RealDate.now() / 600000) * 600000;
  var now = 0, seq = 0, timers = [], frames = [], known = [], born = [];
  var later = w.setTimeout; // the real one: only to show an error a timer threw

  // ---- the time of day
  function Clock(a, b, c, d, e, f, g) {
    var n = arguments.length;
    if (!(this instanceof Clock)) return new RealDate(epoch + now).toString();
    if (n === 0) return new RealDate(epoch + now);
    if (n === 1) return new RealDate(a);
    return new RealDate(a, b, n > 2 ? c : 1, n > 3 ? d : 0, n > 4 ? e : 0, n > 5 ? f : 0, n > 6 ? g : 0);
  }
  Clock.prototype = RealDate.prototype;
  Clock.now = function () { return epoch + now; };
  Clock.parse = RealDate.parse;
  Clock.UTC = RealDate.UTC;
  w.Date = Clock;
  if (w.performance) { try { w.performance.now = function () { return now; }; } catch (e) {} }

  // ---- timers
  function add(fn, ms, every, args) {
    ms = +ms || 0;
    var t = { id: ++seq, fn: fn, due: now + Math.max(every ? 1 : 0, ms), every: every ? Math.max(1, ms) : 0, args: args };
    timers.push(t);
    return t.id;
  }
  function drop(id) { for (var i = 0; i < timers.length; i++) if (timers[i].id === id) { timers.splice(i, 1); return; } }
  w.setTimeout = function (fn, ms) { return add(fn, ms, false, [].slice.call(arguments, 2)); };
  w.setInterval = function (fn, ms) { return add(fn, ms, true, [].slice.call(arguments, 2)); };
  w.clearTimeout = drop;
  w.clearInterval = drop;
  w.requestAnimationFrame = w.webkitRequestAnimationFrame = function (fn) { frames.push({ id: ++seq, fn: fn }); return seq; };
  w.cancelAnimationFrame = w.webkitCancelAnimationFrame = function (id) { for (var i = 0; i < frames.length; i++) if (frames[i].id === id) { frames.splice(i, 1); return; } };

  // ---- CSS animations and transitions: stopped, then placed by hand
  // Asking for the list also makes the browser work out the styles, so a change of class
  // made by the timer that just ran starts its transition at that timer's moment.
  function note(at) {
    if (!doc.getAnimations) return;
    var list = doc.getAnimations(), i, k, keep = [], keepBorn = [];
    for (i = 0; i < list.length; i++) {
      k = known.indexOf(list[i]);
      if (k < 0) { try { list[i].pause(); } catch (e) {} keep.push(list[i]); keepBorn.push(at); }
      else { keep.push(known[k]); keepBorn.push(born[k]); }
    }
    known = keep; born = keepBorn;
  }
  function place(ms) {
    for (var i = 0; i < known.length; i++) { try { known[i].currentTime = Math.max(0, ms - born[i]); } catch (e) {} }
  }
  function fail(e) { later.call(w, function () { throw e; }, 0); }

  function set(ms) {
    ms = +ms || 0;
    var guard = 0, i, best, t;
    while (ms >= now && guard++ < 200000) {
      best = -1;
      for (i = 0; i < timers.length; i++) {
        if (timers[i].due <= ms && (best < 0 || timers[i].due < timers[best].due || (timers[i].due === timers[best].due && timers[i].id < timers[best].id))) best = i;
      }
      if (best < 0) break;
      t = timers[best];
      if (t.due > now) now = t.due;
      if (t.every) t.due += t.every; else timers.splice(best, 1);
      try { if (typeof t.fn === "function") t.fn.apply(w, t.args); } catch (e) { fail(e); }
      note(now);
    }
    if (ms > now) now = ms;
    var run = frames; frames = [];
    for (i = 0; i < run.length; i++) { try { run[i].fn.call(w, now); } catch (e2) { fail(e2); } }
    note(now);
    // going back (Remotion Studio's timeline): the animations follow, the timers stay
    place(ms);
    return now;
  }

  w.__hecClock = { set: set, now: function () { return now; } };
})(window);
