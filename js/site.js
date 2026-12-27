/* Shared header behaviour for every public page. */
(function () {
    "use strict";
    var bar = document.querySelector(".bar");
    if (!bar) return;
    var menu = bar.querySelector(".bar-menu");
    var here = location.pathname.split("/").pop() || "index.html";
    var parent = { "trips-details.html": "trips.html", "boat-details.html": "fleet.html" }[here] || here;

    bar.querySelectorAll("a[href]").forEach(function (a) {
        if (a.getAttribute("href") === parent) a.setAttribute("aria-current", "page");
    });

    // The open phone menu also offers the quickest way to reach us.
    var chat = document.createElement("a");
    chat.className = "bar-wa";
    chat.href = "https://wa.me/201272735606";
    chat.target = "_blank";
    chat.rel = "noopener";
    chat.innerHTML = "WhatsApp <strong>0127 273 5606</strong>";
    bar.querySelector(".bar-in").append(chat);

    function setOpen(open) {
        bar.classList.toggle("is-open", open);
        document.documentElement.classList.toggle("menu-open", open);
        menu.setAttribute("aria-expanded", String(open));
        menu.textContent = open ? "Close" : "Menu";
    }
    menu.addEventListener("click", function () { setOpen(!bar.classList.contains("is-open")); });
    document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && bar.classList.contains("is-open")) { setOpen(false); menu.focus(); }
    });
    window.matchMedia("(min-width: 901px)").addEventListener("change", function () { setOpen(false); });

    // Going back returns to the same place. Trips and boats arrive after the page
    // does, so wait until the page is tall enough again, unless the visitor moves.
    var spot = "scroll:" + location.pathname + location.search;
    var nav = performance.getEntriesByType("navigation")[0];
    window.addEventListener("pagehide", function () {
        try { sessionStorage.setItem(spot, String(Math.round(window.scrollY))); } catch (e) { /* storage is off */ }
    });
    if (nav && nav.type === "back_forward" && !location.hash) {
        var goal = 0;
        try { goal = Number(sessionStorage.getItem(spot)) || 0; } catch (e) { /* storage is off */ }
        if (goal > 0) {
            var back = function () {
                if (document.documentElement.scrollHeight - window.innerHeight < goal) return;
                window.scrollTo({ top: goal, behavior: "instant" });
            };
            var watch = new ResizeObserver(back), stop = function () { watch.disconnect(); };
            watch.observe(document.body);
            ["wheel", "touchstart", "keydown", "pointerdown"].forEach(function (n) { window.addEventListener(n, stop, { passive: true, once: true }); });
            setTimeout(stop, 5000);
        }
    }

    // Where a page opens on a full photo, the header sits over it until you scroll.
    if (/home-page|has-opener/.test(document.body.className)) {
        var onScroll = function () { bar.classList.toggle("is-solid", window.scrollY > 40); };
        window.addEventListener("scroll", onScroll, { passive: true });
        onScroll();
    }
})();
