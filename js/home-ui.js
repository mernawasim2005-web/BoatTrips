/* Home page: pointing at a boat's name shows that boat and says one thing about it. */
(function () {
    "use strict";
    var list = document.getElementById("home-boats"), big = document.getElementById("boat-photo");
    var caption = document.getElementById("boat-caption");
    if (!list || !big) return;

    function show(a) {
        var src = a.dataset.photo, next = new Image();
        next.alt = a.querySelector(".boat-name").textContent;
        next.onerror = function () { next.onerror = null; next.src = "images/photo-soon.svg"; };
        // Load the next photo first, then let it fade in over the current one.
        next.onload = function () {
            if (!a.classList.contains("is-on")) return;
            var old = big;
            big = next; old.removeAttribute("id"); next.id = "boat-photo";
            old.parentNode.append(next);
            setTimeout(function () { old.remove(); }, 500);
            var name = document.createElement("strong");
            name.textContent = next.alt;
            caption.replaceChildren(name, " " + (a.dataset.note || ""));
        };
        next.src = src;
    }
    function pick(e) {
        if (e.pointerType === "touch") return; // on a phone a tap opens the boat
        var a = e.target.closest && e.target.closest("a[data-photo]");
        if (!a || a.classList.contains("is-on")) return;
        list.querySelectorAll(".is-on").forEach(function (x) { x.classList.remove("is-on"); });
        a.classList.add("is-on");
        show(a);
    }
    list.addEventListener("pointerover", pick);
    list.addEventListener("focusin", pick);
})();
