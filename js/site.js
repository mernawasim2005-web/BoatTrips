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

    // Where a page opens on a full photo, the header sits over it until you scroll.
    if (/home-page|has-opener/.test(document.body.className)) {
        var onScroll = function () { bar.classList.toggle("is-solid", window.scrollY > 40); };
        window.addEventListener("scroll", onScroll, { passive: true });
        onScroll();
    }
})();
