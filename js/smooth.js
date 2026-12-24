/* Quiet movement only: text and photos fade in once as you reach them, and the
   header steps aside while you read. With reduced motion switched on, none of
   this runs and every page is simply complete. */
(function () {
    "use strict";
    var root = document.documentElement, body = document.body, bar = document.querySelector(".bar");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    var PICK = [
        ".routes li", ".terms dl > div", ".whole:not(.whole-full) > *", ".voyage", ".fleet-card", ".ask", ".slide",
        ".contact-method", ".contact-form", ".trip-data", ".story-idea", ".shot", ".boat-options-section"
    ].join(",");
    // Headings rise into place from behind their own top edge.
    var RISE = [".deck h2", ".routes h2", ".terms h2", ".whole h2", ".extras h2", ".boat-trips h2", ".boat-charter-banner h2", ".ask h2", ".section-header-compact h2"].join(",");
    var seen = new WeakSet();
    var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
            if (!e.isIntersecting) return;
            var t = e.target;
            io.unobserve(t);
            t.classList.add("is-in");
            setTimeout(function () { t.classList.remove("ease-in", "rise", "is-in"); }, 1300);
        });
    }, { rootMargin: "0px 0px -6% 0px" });
    function scan() {
        document.querySelectorAll(PICK + "," + RISE).forEach(function (el) {
            if (seen.has(el)) return;
            seen.add(el);
            // Anything already on screen just stays there.
            if (el.getBoundingClientRect().top < window.innerHeight * 0.9) return;
            el.classList.add("ease-in");
            if (el.matches(RISE)) el.classList.add("rise");
            io.observe(el);
        });
    }
    scan();
    // Trips and boats arrive from the database a moment later.
    new MutationObserver(function (list) {
        if (list.some(function (m) { return m.addedNodes.length; })) scan();
    }).observe(document.querySelector("main") || body, { childList: true, subtree: true });

    var last = window.scrollY;
    window.addEventListener("scroll", function () {
        var y = window.scrollY;
        if (Math.abs(y - last) < 8) return;
        bar.classList.toggle("is-away", y > last && y > 320 && !bar.classList.contains("is-open"));
        last = y;
    }, { passive: true });
    bar.addEventListener("focusin", function () { bar.classList.remove("is-away"); });

    document.querySelectorAll("video").forEach(function (v) {
        var slow = function () { v.playbackRate = 0.5; };
        v.addEventListener("loadedmetadata", slow);
        v.addEventListener("playing", slow);
    });
})();
