/* The feel of the site: a soft glide under the mouse wheel, photographs that
   open and drift as you reach them, headings that rise word by word, and the
   water scenes that slide over one another. With reduced motion switched on,
   none of this runs and every page is simply complete. */
(function () {
    "use strict";
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var root = document.documentElement, body = document.body, bar = document.querySelector(".bar");
    var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
    root.classList.add("has-motion");

    /* ---- Headings, one word at a time ---- */
    var HEADS = ".scene h1,.scene h2,.sec h2,.charter h2,.opener h1,.voyage h2,.after h2,.boat-title,.boat-trips h2,.extras h2,.choose-boat-title,.section-header-compact h2," +
        ".fleet-section-title,.fleet-charter-cta h3,.about-split-text h2,.our-team>h2,.why-us>h2";
    function split(el, cls) {
        if (el.children.length || !el.textContent.trim()) return;
        var words = el.textContent.trim().split(/\s+/);
        el.textContent = "";
        words.forEach(function (word, i) {
            var out = document.createElement("span"), inn = document.createElement("span");
            out.className = cls; inn.textContent = word; inn.style.setProperty("--i", i);
            out.append(inn);
            el.append(out, i < words.length - 1 ? " " : "");
        });
    }
    var say = document.querySelector(".say p"), lit = [];
    if (say) { split(say, "lw"); lit = [].slice.call(say.querySelectorAll(".lw")); }

    /* ---- Things that arrive once ---- */
    var PICK = [
        ".sec-head > :not(h2)", ".slide", ".boats li", ".fleet-v2 figure", ".below li > div > *", ".why > div", ".charter > div > :not(h2)",
        ".opener-text > :not(h1)", ".voyage", ".say .traits li", ".after p", ".fleet-card", ".fleet-section-subtitle", ".about-split-text > :not(h2)", ".about-split-media",
        ".feature-card", ".team-card", ".contact-method", ".contact-form",
        ".trip-data", ".story-idea", ".shot", ".extras-head > p", ".next-text", ".boat-options-section", ".boat-gallery-block",
        ".boat-summary-card", ".section-header-compact p", ".spec-card", ".facility-card", ".experience-card", ".banner-inner", ".foot-in > div"
    ].join(",");
    var seen = new WeakSet();
    var io = new IntersectionObserver(function (entries) {
        var step = 0;
        entries.forEach(function (e) {
            var t = e.target;
            if (!e.isIntersecting) return;
            io.unobserve(t);
            if (t.classList.contains("heading")) { t.classList.add("is-in"); return; }
            var d = Math.min(step++, 6) * 110;
            t.style.setProperty("--d", d + "ms");
            t.classList.add("is-in");
            setTimeout(function () { t.classList.remove("ease-in", "is-in"); t.style.removeProperty("--d"); }, 2100 + d);
        });
    }, { rootMargin: "0px 0px -9% 0px" });

    /* ---- Photographs that drift inside their frames ---- */
    var frames = [];
    function scan() {
        document.querySelectorAll(HEADS).forEach(function (h) {
            if (seen.has(h)) return;
            seen.add(h);
            split(h, "w");
            if (!h.closest(".scene") && h.querySelector(".w")) { h.classList.add("heading"); io.observe(h); }
        });
        document.querySelectorAll(PICK).forEach(function (el) {
            if (seen.has(el)) return;
            seen.add(el);
            el.classList.add("ease-in");
            io.observe(el);
        });
        frames = [].slice.call(document.querySelectorAll(".slide .ph,.voyage .ph,.fleet-v2 figure,.charter,.about-split-media,.fleet-image,.shot .ph,.next-trip .ph,.team-photo"));
        frames.forEach(function (f) { f.classList.add("drift"); });
        hero = document.querySelector(".hero-v2,.opener");
        charters = [].slice.call(document.querySelectorAll(".charter"));
        queue();
    }

    var hero, charters = [];
    var layers = [].slice.call(document.querySelectorAll(".below li"));
    var asked = false;
    function queue() { if (!asked) { asked = true; requestAnimationFrame(paint); } }
    function paint() {
        asked = false;
        var vh = window.innerHeight, y = window.scrollY;
        if (hero && y < vh * 1.2) hero.style.setProperty("--p", clamp(y / hero.offsetHeight, 0, 1).toFixed(4));
        frames.forEach(function (f) {
            var r = f.getBoundingClientRect();
            if (r.bottom < -80 || r.top > vh + 80 || !r.height) return;
            f.style.setProperty("--y", clamp((r.top + r.height / 2 - vh / 2) / ((vh + r.height) / 2), -1, 1).toFixed(4));
        });
        charters.forEach(function (c) { c.style.setProperty("--open", clamp((vh - c.getBoundingClientRect().top) / (vh * 0.8), 0, 1).toFixed(4)); });
        layers.forEach(function (l, i) {
            var top = l.getBoundingClientRect().top, over = layers[i + 1];
            if (top > vh * 1.2) return;
            l.style.setProperty("--in", clamp(top / vh, 0, 1).toFixed(4));
            l.style.setProperty("--under", over ? clamp(1 - over.getBoundingClientRect().top / vh, 0, 1).toFixed(4) : 0);
        });
        if (say) {
            var s = say.getBoundingClientRect(), p = clamp((vh * 0.86 - s.top) / (s.height + vh * 0.34), 0, 1) * (lit.length + 5);
            lit.forEach(function (w, i) { w.style.opacity = (0.16 + 0.84 * clamp((p - i) / 5, 0, 1)).toFixed(3); });
        }
    }
    scan();
    // Trips and boats arrive from the database a moment later.
    new MutationObserver(function (list) {
        if (list.some(function (m) { return m.addedNodes.length; })) scan();
    }).observe(document.querySelector("main") || body, { childList: true, subtree: true });
    window.addEventListener("resize", queue);
    window.addEventListener("load", queue);
    requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.add("is-ready"); }); });

    /* ---- Header steps aside while you read ---- */
    var last = window.scrollY;
    window.addEventListener("scroll", function () {
        queue();
        var y = window.scrollY;
        if (Math.abs(y - last) < 8) return;
        bar.classList.toggle("is-away", y > last && y > 320 && !bar.classList.contains("is-open"));
        last = y;
    }, { passive: true });
    bar.addEventListener("focusin", function () { bar.classList.remove("is-away"); });

    /* ---- The glide: mouse and trackpad only, touch keeps its own ---- */
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
        var goal = 0, at = 0, gliding = false, then = 0;
        var glide = function (t) {
            if (!gliding) return;
            var dt = clamp(t - then, 4, 50); then = t;
            // Something else moved the page (keyboard, a link, the scrollbar): let it.
            if (Math.abs(window.scrollY - at) > 3) { gliding = false; return; }
            at += (goal - at) * (1 - Math.exp(-dt / 150));
            if (Math.abs(goal - at) < 0.4) { at = goal; gliding = false; }
            window.scrollTo({ top: at, behavior: "instant" });
            if (gliding) requestAnimationFrame(glide);
        };
        var ownScroll = function (n, d) { // a list, text box or panel that can still scroll by itself
            for (; n && n !== body && n !== root; n = n.parentElement) {
                if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY) &&
                    (d < 0 ? n.scrollTop > 0 : n.scrollTop + n.clientHeight < n.scrollHeight - 1)) return true;
            }
            return false;
        };
        window.addEventListener("wheel", function (e) {
            if (e.ctrlKey || e.shiftKey || e.defaultPrevented || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
            if (root.classList.contains("menu-open") || ownScroll(e.target, e.deltaY)) return;
            e.preventDefault();
            var d = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? window.innerHeight : 1);
            if (!gliding) { at = goal = window.scrollY; }
            goal = clamp(goal + d, 0, root.scrollHeight - window.innerHeight);
            if (!gliding) { gliding = true; then = performance.now(); requestAnimationFrame(glide); }
        }, { passive: false });
        ["pointerdown", "keydown"].forEach(function (n) { window.addEventListener(n, function () { gliding = false; }, { passive: true }); });
    }

    document.querySelectorAll("video").forEach(function (v) {
        var slow = function () { v.playbackRate = 0.5; };
        v.addEventListener("loadedmetadata", slow);
        v.addEventListener("playing", slow);
    });
})();
