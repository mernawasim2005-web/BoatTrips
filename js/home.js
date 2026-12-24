/* Home page: live trips and boats from Firestore.
   The HTML already contains a full copy, so the page is complete even
   before (or without) the live data. */
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";
import { db } from "../firebase.js";
import { best, responsiveAttrs } from "./img-srcset.js";
import { noteFor, inWords, capital } from "./boat-notes.js?v=1";
import { cardFor, tripRange } from "./trip-stories.js?v=2";

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[c]);
const photo = (p) => {
    const s = String(p || "").trim();
    if (!s) return "images/photo-soon.svg";
    const b = best(s);
    return b !== s || /^(https?:|data:|images\/)/.test(s) ? b : `images/${s}`;
};
const soon = `onerror="this.onerror=null;this.removeAttribute('srcset');this.src='images/photo-soon.svg'"`;
const egp = (n) => n.toLocaleString("en");
const pricesOf = (t) => (Array.isArray(t.boatOptions) ? t.boatOptions : []).map((o) => Number(o.price)).filter((n) => n > 0);

const fromPrice = (t) => { const prices = pricesOf(t); return prices.length ? `From ${egp(Math.min(...prices))} EGP` : ""; };

function tripSlide({ id, ...t }, i) {
    const card = cardFor(id, t);
    const img = photo(card.cover || t.background || t.gallery?.[0]?.image || t.boatOptions?.[0]?.images?.[0]);
    return `<article class="lead-slide${i ? "" : " is-on"}">
        <img src="${esc(img)}"${responsiveAttrs(img, "(max-width: 900px) 250vw, 100vw")} alt=""${card.at ? ` style="object-position:${card.at}"` : ""}${i ? ' loading="lazy" fetchpriority="low"' : ""} decoding="async" ${soon}>
        <div class="lead-text"><h2>${esc(card.title)}</h2>${fromPrice(t) ? `<p>${fromPrice(t)} per person</p>` : ""}<a class="pill pill-light" href="trips-details.html?id=${encodeURIComponent(id)}" aria-label="See the ${esc(card.title)} trip">See this trip</a></div></article>`;
}

function tripTab({ id, ...t }, i) {
    const card = cardFor(id, t);
    const img = photo(card.cover || t.background || t.gallery?.[0]?.image || t.boatOptions?.[0]?.images?.[0]);
    return `<button type="button" aria-pressed="${!i}"><img src="${esc(img.replace(/^(photos\/.+)\.webp$/, "$1-900.webp"))}" alt="" decoding="async" ${soon}><span>${esc(card.title)}</span></button>`;
}

function tripRow({ id, ...t }) {
    return `<li><a href="trips-details.html?id=${encodeURIComponent(id)}"><h3>${esc(cardFor(id, t).title)}</h3><span>${esc(String(t.duration || "").toLowerCase())}</span><span>${fromPrice(t)}</span></a></li>`;
}

function boatCard({ id, ...b }) {
    const img = photo(noteFor(id, b).photo);
    return `<li><a href="boat-details.html?id=${encodeURIComponent(id)}">
        <span class="ph"><img src="${esc(img)}"${responsiveAttrs(img, "(max-width: 700px) 200vw, 50vw")} alt="" loading="lazy" decoding="async" ${soon}></span>
        <h3>${esc(b.name)}</h3><p>${b.capacity ? `Up to ${esc(b.capacity)} guests` : ""}</p><span class="pill">View boat</span></a></li>`;
}

// "Diving, 400 to 450 EGP per person." for every paid extra, from the trips themselves.
function extrasLine(trips) {
    const extras = new Map();
    for (const addon of trips.flatMap((t) => (Array.isArray(t.addons) ? t.addons : []))) {
        const price = Number(addon.price), name = String(addon.name || "").trim();
        if (!name || !(price > 0)) continue;
        const key = `${name.toLowerCase()}|${addon.type}`;
        extras.set(key, [...(extras.get(key) || []), price]);
    }
    return [...extras].map(([key, prices]) => {
        const [name, type] = key.split("|");
        const label = name === "additional hour" ? "An extra hour" : name === "dolphin house" ? "Dolphin House" : capital(name);
        const [low, high] = [Math.min(...prices), Math.max(...prices)];
        return `${label}, ${low === high ? egp(low) : `${egp(low)} to ${egp(high)}`} EGP per ${type === "per_person" ? "person" : "boat"}.`;
    }).join(" ");
}

async function load(name, el, render, keep = () => true, order = () => 0) {
    try {
        const snap = await getDocs(collection(db, name));
        const rows = snap.docs.map((d) => ({ ...d.data(), id: d.id })).filter(keep).sort(order);
        if (rows.length) el.innerHTML = rows.map(render).join("");
        return rows;
    } catch (err) {
        console.warn(`Showing the saved ${name} list:`, err);
        return [];
    }
}

const say = (id, text) => { if (text) document.getElementById(id).textContent = text; };
// White Island and Sunset lead; anything new follows in the order it was added.
const LEAD = ["bqaOk5yTJHpBYngbUC1d", "IYmGSTzFiECnJjbFY9PP"];
const rank = (t) => (LEAD.includes(t.id) ? LEAD.indexOf(t.id) : LEAD.length);

load("trips", document.getElementById("home-trips"), tripRow, undefined, (a, b) => rank(a) - rank(b)).then((trips) => {
    // The opening already shows these trips. Only draw it again if something has changed.
    const slides = document.getElementById("lead-slides"), fresh = document.createElement("div");
    fresh.innerHTML = trips.map(tripSlide).join("");
    const gist = (el) => [...el.querySelectorAll("img, a, h2, p")].map((x) => x.getAttribute("src") || x.getAttribute("href") || x.textContent).join("|");
    if (trips.length && gist(fresh) !== gist(slides)) {
        slides.innerHTML = fresh.innerHTML;
        document.getElementById("lead-tabs").innerHTML = trips.map(tripTab).join("");
        document.dispatchEvent(new Event("lead-changed"));
    }

    const prices = trips.flatMap(pricesOf), hours = tripRange(trips);
    if (prices.length) say("price-line", `From ${egp(Math.min(...prices))} EGP per person${hours ? `, for ${hours} on the Red Sea` : ""}.`);
    say("extras-line", extrasLine(trips));
});
load("boats", document.getElementById("home-boats"), boatCard, (b) => b.status !== "out_of_service").then((boats) => {
    document.dispatchEvent(new Event("deck-changed"));
    if (boats.length) say("fleet-line", `${capital(inWords(boats.length))} ${boats.length === 1 ? "boat" : "boats"} in Hurghada. ${boats.length === 1 ? "Come aboard." : "Pick yours."}`);
});
