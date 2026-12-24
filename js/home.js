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

function tripCard({ id, ...t }) {
    const prices = pricesOf(t);
    const card = cardFor(id, t);
    const img = photo(card.card || t.background || t.gallery?.[0]?.image || t.boatOptions?.[0]?.images?.[0]);
    return `<li><a href="trips-details.html?id=${encodeURIComponent(id)}">
        <span class="ph"><img src="${esc(img)}"${responsiveAttrs(img, "(max-width: 900px) 200vw, 70vw")} alt="" loading="lazy" decoding="async" ${soon}></span>
        <h3>${esc(card.title)}</h3><p>${esc(card.line || t.duration)}</p>${prices.length ? `<p>From ${egp(Math.min(...prices))} EGP per person</p>` : ""}</a></li>`;
}

function boatRow({ id, ...b }, i) {
    const known = noteFor(id, b);
    const img = photo(known.photo);
    return `<li><a href="boat-details.html?id=${encodeURIComponent(id)}" data-photo="${esc(img)}" data-note="${esc(known.note)}"${i ? "" : ' class="is-on"'}>
        <img src="${esc(img)}"${responsiveAttrs(img, "92px")} alt="" loading="lazy" decoding="async" ${soon}>
        <span class="boat-name">${esc(b.name)}</span><span class="boat-guests">${b.capacity ? `Up to ${esc(b.capacity)} guests` : ""}</span></a></li>`;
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

load("trips", document.getElementById("home-trips"), tripCard, undefined, (a, b) => rank(a) - rank(b)).then((trips) => {
    const prices = trips.flatMap(pricesOf), hours = tripRange(trips);
    if (prices.length) say("price-line", `From ${egp(Math.min(...prices))} EGP per person${hours ? `, for ${hours} on the Red Sea` : ""}.`);
    say("extras-line", extrasLine(trips));
});
load("boats", document.getElementById("home-boats"), boatRow, (b) => b.status !== "out_of_service").then((boats) => {
    if (boats.length) say("fleet-line", `${capital(inWords(boats.length))} ${boats.length === 1 ? "boat" : "boats"} in Hurghada. ${boats.length === 1 ? "Come aboard." : "Pick yours."}`);
});
