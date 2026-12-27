/* Made for thumbs: swipe between boat photos, tap a photo to open the boat, and on
   phones one bar at the bottom that holds the next step for the page you are on. */
(function () {
    "use strict";
    var WHATSAPP = "https://wa.me/201272735606";
    var PHOTOS = ".fleet-image, .boat-main-image-wrap, .boat-option-image";
    var NEXT = ".fleet-next, .gallery-nav-btn.next, .boat-slide-next";
    var PREV = ".fleet-prev, .gallery-nav-btn.prev, .boat-slide-prev";

    var box = null, startX = 0, startY = 0, swipedAt = 0;
    document.addEventListener("touchstart", function (e) {
        box = e.touches.length === 1 ? e.target.closest(PHOTOS) : null;
        if (box) { startX = e.touches[0].clientX; startY = e.touches[0].clientY; }
    }, { passive: true });
    document.addEventListener("touchcancel", function () { box = null; }, { passive: true });
    document.addEventListener("touchend", function (e) {
        if (!box) return;
        var dx = e.changedTouches[0].clientX - startX, dy = e.changedTouches[0].clientY - startY;
        var button = Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5 && box.querySelector(dx < 0 ? NEXT : PREV);
        box = null;
        if (button) { swipedAt = Date.now(); button.click(); }
    }, { passive: true });

    document.addEventListener("click", function (e) {
        var photo = e.target.closest(".fleet-image");
        if (!photo || e.target.closest("button") || Date.now() - swipedAt < 400) return;
        var link = photo.closest(".fleet-card").querySelector(".fleet-view-btn");
        if (link) link.click();
    });

    /* The bar. It stays away while the same button is already on screen. */
    var text = function (selector) { var el = document.querySelector(selector); return el ? el.textContent.trim() : ""; };
    var PAGES = {
        "index.html": {
            hide: ".hero-v2, .trips-rail, .charter .pill",
            fill: function () {
                var prices = (text("#home-trips").match(/from [\d,]+ EGP/g) || []).map(function (p) { return Number(p.replace(/\D/g, "")); });
                return { note: prices.length ? "From " + Math.min.apply(null, prices).toLocaleString("en") + " EGP" : "Boat trips", sub: prices.length ? "per boat" : "", label: "See the trips", href: "trips.html" };
            }
        },
        "fleet.html": {
            hide: ".opener, .charter .pill",
            fill: function () { return { note: "Not sure?", sub: "We can help", label: "Ask on WhatsApp", href: WHATSAPP + "?text=Hello%20Bahara,%20which%20boat%20would%20suit%20us?" }; }
        },
        "boat-details.html": {
            hide: ".boat-inquire-btn, .banner-btn",
            fill: function () {
                var link = document.querySelector(".boat-inquire-btn");
                return link && { note: text(".boat-title"), sub: text(".capacity-pill"), label: "Book on WhatsApp", href: link.href };
            }
        },
        "trips-details.html": {
            hide: "#to-booking, .trip-booking-layout",
            fill: function () {
                var go = document.getElementById("to-booking"), price = text(".trip-data").match(/From [\d,]+ EGP/);
                return go && { note: price ? price[0] : text(".opener h1"), sub: price ? "per boat" : "", label: "Book this trip", press: function () { go.click(); } };
            }
        }
    };
    var page = PAGES[location.pathname.split("/").pop() || "index.html"];
    if (!page) return;

    var bar = document.createElement("div");
    bar.className = "action-bar";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Next step");
    bar.innerHTML = '<p><strong></strong><span></span></p><a class="pill"></a>';
    document.body.append(bar);
    document.body.classList.add("has-action-bar");
    var button = bar.querySelector("a");
    var phone = window.matchMedia("(max-width: 700px)"), now = null, waiting = false;

    button.addEventListener("click", function (e) {
        if (now && now.press) { e.preventDefault(); now.press(); }
    });
    function onScreen(el) {
        var r = el.getBoundingClientRect();
        return r.height > 0 && r.bottom > 60 && r.top < window.innerHeight - 70;
    }
    function paint() {
        waiting = false;
        if (!phone.matches) return;
        now = page.fill();
        var show = !!now && !Array.prototype.some.call(document.querySelectorAll(page.hide), onScreen);
        if (now) {
            bar.querySelector("strong").textContent = now.note;
            bar.querySelector("span").textContent = now.sub;
            button.textContent = now.label;
            button.href = now.href || "#booking-form";
            if (/^https:\/\/wa\.me/.test(now.href || "")) { button.target = "_blank"; button.rel = "noopener"; }
        }
        bar.classList.toggle("is-shown", show);
    }
    function ask() { if (!waiting) { waiting = true; requestAnimationFrame(paint); } }
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    new MutationObserver(function (list) {
        if (list.some(function (m) { return !bar.contains(m.target); })) ask();
    }).observe(document.body, { childList: true, subtree: true });
    ask();
})();
