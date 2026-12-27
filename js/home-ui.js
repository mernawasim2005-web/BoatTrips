/* Home page interactions: hero slides, trip carousel, fleet preview. */
(function () {
    "use strict";
    var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    /* Hero */
    var hero = document.querySelector(".hero-v2");
    var scenes = [].slice.call(hero.querySelectorAll(".scene"));
    var tabs = [].slice.call(hero.querySelectorAll(".hero-tabs button:not(.hero-pause)"));
    var pause = hero.querySelector(".hero-pause");
    var STEP = 9000, now = 0, timer = 0, stopped = calm;

    function show(i) {
        now = (i + scenes.length) % scenes.length;
        scenes.forEach(function (s, n) { s.classList.toggle("is-on", n === now); s.inert = n !== now; });
        tabs.forEach(function (t, n) {
            t.classList.remove("is-on"); t.setAttribute("aria-pressed", String(n === now));
        });
        void hero.offsetWidth; // restart the progress line
        tabs[now].classList.add("is-on");
        plan();
    }
    function plan() {
        clearTimeout(timer);
        if (!stopped && !document.hidden) timer = setTimeout(function () { show(now + 1); }, STEP);
    }
    function setStopped(v) {
        stopped = v;
        hero.classList.toggle("is-paused", v);
        pause.textContent = v ? "Play" : "Pause";
        pause.setAttribute("aria-label", v ? "Play slideshow" : "Pause slideshow");
        plan();
    }
    tabs.forEach(function (t, n) { t.addEventListener("click", function () { setStopped(true); show(n); }); });
    pause.addEventListener("click", function () { setStopped(!stopped); if (!stopped) show(now); });
    document.addEventListener("visibilitychange", function () { document.hidden ? clearTimeout(timer) : show(now); });
    setStopped(stopped); show(0);

    /* Trip carousel: a native scroller with two buttons */
    var rail = document.getElementById("home-trips");
    var prev = document.querySelector(".rail-prev"), next = document.querySelector(".rail-next");
    function step(d) {
        var card = rail.firstElementChild;
        rail.scrollBy({ left: d * (card.getBoundingClientRect().width + 28), behavior: calm ? "auto" : "smooth" });
    }
    function ends() {
        prev.disabled = rail.scrollLeft < 8;
        next.disabled = rail.scrollLeft + rail.clientWidth > rail.scrollWidth - 8;
        prev.title = prev.disabled ? "This is the first trip" : "";
        next.title = next.disabled ? "This is the last trip" : "";
        prev.parentElement.hidden = rail.scrollWidth <= rail.clientWidth + 8;
    }
    prev.addEventListener("click", function () { step(-1); });
    next.addEventListener("click", function () { step(1); });
    rail.addEventListener("scroll", ends, { passive: true });
    window.addEventListener("resize", ends);
    new MutationObserver(ends).observe(rail, { childList: true });
    ends();

    /* Fleet: pointing at a name shows that boat */
    var list = document.getElementById("home-boats"), big = document.getElementById("boat-photo");
    big.addEventListener("error", function () { if (!/photo-soon/.test(big.src)) big.src = "images/photo-soon.svg"; });
    // Load the next photo first, then let it fade in over the current one.
    function swap(src) {
        var next = new Image();
        next.alt = big.alt; next.id = "boat-photo";
        next.onerror = function () { next.onerror = null; next.src = "images/photo-soon.svg"; };
        next.onload = function () {
            if (!list.querySelector('.is-on[data-photo="' + src + '"]')) return;
            var old = big; big = next; old.removeAttribute("id");
            old.parentNode.append(next);
            setTimeout(function () { old.remove(); }, calm ? 0 : 1000);
        };
        next.src = src;
    }
    function pick(e) {
        var a = e.target.closest && e.target.closest("a[data-photo]");
        if (!a || a.classList.contains("is-on")) return;
        list.querySelectorAll(".is-on").forEach(function (x) { x.classList.remove("is-on"); });
        a.classList.add("is-on");
        swap(a.dataset.photo);
    }
    list.addEventListener("pointerover", pick);
    list.addEventListener("focusin", pick);
})();
