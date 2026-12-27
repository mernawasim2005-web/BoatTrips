/* Home page: live trips and boats from Firestore.
   The HTML already contains a full copy, so the page is complete even
   before (or without) the live data. */
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";
import { db } from "../firebase.js";
import { best, responsiveAttrs } from "./img-srcset.js";
import { altFor } from "./photo-alt.js?v=1";

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[c]);
const photo = (p) => {
    const s = String(p || "").trim();
    if (!s) return "images/photo-soon.svg";
    const b = best(s);
    return b !== s || /^(https?:|data:|images\/)/.test(s) ? b : `images/${s}`;
};
const soon = `onerror="this.onerror=null;this.removeAttribute('srcset');this.src='images/photo-soon.svg'"`;

function tripCard({ id, ...t }) {
    const options = Array.isArray(t.boatOptions) ? t.boatOptions : [];
    const prices = options.map((o) => Number(o.price)).filter((n) => n > 0);
    const img = photo(t.background || t.gallery?.[0]?.image || options[0]?.images?.[0]);
    const facts = [t.duration, prices.length ? `from ${Math.min(...prices).toLocaleString("en")} EGP per boat` : ""].filter(Boolean);
    return `<li class="slide"><a href="trips-details.html?id=${encodeURIComponent(id)}">
        <span class="ph"><img src="${esc(img)}"${responsiveAttrs(img, "(max-width: 700px) 150vw, 1100px")} alt="${esc(altFor(img))}" loading="lazy" decoding="async" ${soon}></span>
        <h3>${esc(t.name)}</h3><p>${esc(facts.join(", "))}</p><span class="pill">View trip</span></a></li>`;
}

function boatRow({ id, ...b }, i) {
    const img = photo(b.images?.[0] || b.image);
    return `<li><a href="boat-details.html?id=${encodeURIComponent(id)}" data-photo="${esc(img)}"${i ? "" : ' class="is-on"'}>
        <img src="${esc(img.replace(/^(photos\/.+)\.webp$/, "$1-900.webp"))}" alt="" loading="lazy" decoding="async" ${soon}>
        <span class="boat-name">${esc(b.name)}</span><span class="boat-guests">${b.capacity ? `Up to ${esc(b.capacity)} guests` : ""}</span></a></li>`;
}

async function load(name, el, render, keep = () => true) {
    try {
        const snap = await getDocs(collection(db, name));
        const rows = snap.docs.map((d) => ({ ...d.data(), id: d.id })).filter(keep);
        if (rows.length) el.innerHTML = rows.map(render).join("");
    } catch (err) {
        console.warn(`Showing the saved ${name} list:`, err);
    }
}

load("trips", document.getElementById("home-trips"), tripCard);
load("boats", document.getElementById("home-boats"), boatRow, (b) => b.status !== "out_of_service");
