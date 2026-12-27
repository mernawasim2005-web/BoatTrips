/* Protections every page shares. firebase.js loads this before anything is drawn. */

// Another website must not show our pages inside its own, where it could trick
// people into pressing our buttons. (Allowed on your own computer, for previews.)
if (window.top !== window.self && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    const link = document.createElement("a");
    link.href = location.href;
    link.target = "_top";
    link.textContent = "Open this page on the Bahara website";
    document.body.replaceChildren(link);
    throw new Error("This page cannot be shown inside another website.");
}

// The security policy in each page blocks code written inside HTML, so photos and
// buttons say what they need with data- attributes and it is handled here.
// <img data-fallback="images/x.svg">: shown when the photo cannot load.
document.addEventListener("error", (event) => {
    const img = event.target;
    const fallback = img instanceof HTMLImageElement && img.dataset.fallback;
    if (!fallback || img.getAttribute("src") === fallback) return;
    img.removeAttribute("srcset");
    img.src = fallback;
}, true);

// <button data-reload>: try again.
document.addEventListener("click", (event) => {
    if (event.target.closest?.("[data-reload]")) location.reload();
});
