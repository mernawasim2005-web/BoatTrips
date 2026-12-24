/* Home page: the full-screen trips at the top, and the row of boats under them. */
(function () {
    "use strict";
    var calm = window.matchMedia("(prefers-reduced-motion: reduce)");

    /* One trip at a time. The tab along the bottom fills up while its photo is on
       screen. Moves on by itself every 8 seconds until someone picks or pauses. */
    var lead = document.getElementById("lead"), tabs = document.getElementById("lead-tabs"), pause = document.getElementById("lead-pause");
    var paused = calm.matches, startX = null, startY = 0;
    var all = function (selector) { return Array.prototype.slice.call(lead.querySelectorAll(selector)); };

    // A film only loads and plays while it is the one on screen.
    function run(film, on) {
        if (!on || paused || lead.classList.contains("is-off")) return film.pause();
        film.muted = true;
        film.playbackRate = 0.6;
        var going = film.play();
        if (going) going.catch(function () { /* The still photo stays instead. */ });
    }
    function films() { all(".lead-slide").forEach(function (s) { var f = s.querySelector("video"); if (f) run(f, s.classList.contains("is-on")); }); }

    function show(i) {
        var slides = all(".lead-slide");
        i = (i + slides.length) % slides.length;
        slides.forEach(function (s, n) {
            s.classList.toggle("is-on", n === i);
            var film = s.querySelector("video");
            if (film) run(film, n === i);
        });
        all(".lead-tabs button").forEach(function (b, n) {
            b.setAttribute("aria-pressed", String(n === i));
            if (n === i && tabs.scrollWidth > tabs.clientWidth) tabs.scrollTo({ left: b.offsetLeft - 22, behavior: calm.matches ? "auto" : "smooth" });
        });
    }
    function now() { return all(".lead-slide").findIndex(function (s) { return s.classList.contains("is-on"); }); }
    function setPaused(on) {
        paused = on;
        lead.classList.toggle("is-paused", on);
        films();
        pause.textContent = on ? "Play" : "Pause";
        pause.setAttribute("aria-label", on ? "Play the changing photos" : "Pause the changing photos");
    }
    tabs.addEventListener("click", function (e) {
        var b = e.target.closest("button");
        if (b) { setPaused(true); show(all(".lead-tabs button").indexOf(b)); }
    });
    // The filling line is the clock, so what you see and when it moves always agree.
    tabs.addEventListener("animationend", function (e) { if (e.animationName === "lead-fill" && !paused) show(now() + 1); });
    pause.addEventListener("click", function () { setPaused(!paused); });
    lead.addEventListener("focusin", function (e) { if (e.target.matches(".lead-text a:focus-visible")) setPaused(true); });
    lead.addEventListener("touchstart", function (e) {
        startX = e.target.closest(".lead-foot") ? null : e.touches[0].clientX; startY = e.touches[0].clientY;
    }, { passive: true });
    lead.addEventListener("touchend", function (e) {
        if (startX === null) return;
        var dx = e.changedTouches[0].clientX - startX, dy = e.changedTouches[0].clientY - startY;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) { show(now() + (dx < 0 ? 1 : -1)); setPaused(true); }
    }, { passive: true });
    document.addEventListener("lead-changed", function () { show(0); });
    new IntersectionObserver(function (seen) { lead.classList.toggle("is-off", !seen[0].isIntersecting); films(); }).observe(lead);
    setPaused(paused);

    /* The boats: drag, swipe or use the arrows. */
    var row = document.getElementById("home-boats"), next = document.getElementById("deck-next"), prev = document.getElementById("deck-prev");
    var two = function (n) { return (n < 10 ? "0" : "") + n; };
    function count() {
        var cards = row.children, step = cards.length > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : 1;
        var end = row.scrollWidth - row.clientWidth, atEnd = row.scrollLeft >= end - 4;
        var i = atEnd ? cards.length : Math.min(cards.length, Math.round(row.scrollLeft / step) + 1);
        document.getElementById("deck-now").textContent = two(i);
        document.getElementById("deck-all").textContent = two(cards.length);
        document.getElementById("deck-line").style.width = (i / cards.length) * 100 + "%";
        prev.disabled = row.scrollLeft < 4;
        next.disabled = atEnd;
    }
    function move(way) {
        var step = row.children.length > 1 ? row.children[1].offsetLeft - row.children[0].offsetLeft : row.clientWidth;
        row.scrollBy({ left: way * step * Math.max(1, Math.floor(row.clientWidth / step) - 1), behavior: calm.matches ? "auto" : "smooth" });
    }
    next.addEventListener("click", function () { move(1); });
    prev.addEventListener("click", function () { move(-1); });
    row.addEventListener("scroll", function () { requestAnimationFrame(count); }, { passive: true });
    window.addEventListener("resize", count);
    document.addEventListener("deck-changed", count);
    count();
})();
