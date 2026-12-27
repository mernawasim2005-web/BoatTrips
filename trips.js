import { collection, getDocs } 
from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";

import { db } from "./firebase.js";
import { best, responsiveAttrs } from "./js/img-srcset.js";
import { altFor } from "./js/photo-alt.js?v=1";

const tripContainer = document.getElementById("trip-container");

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[c]);

function normalizeImageSource(value, fallback = "images/white_island.jpeg") {
    if (!value) return fallback;

    if (typeof value === "string") {
        const cleaned = value.trim().replace(/\\/g, "/");
        if (!cleaned) return fallback;

        if (cleaned.startsWith("http://") || cleaned.startsWith("https://") || cleaned.startsWith("data:")) {
            return cleaned;
        }

        const localPathParts = cleaned.match(/^[A-Za-z]:\/(?:.*\/)?([^/]+)$/);
        if (localPathParts) return localPathParts[1];

        const withoutLeadingSlash = cleaned.replace(/^\/+/, "").replace(/^\.\//, "");

        if (withoutLeadingSlash.startsWith("images/")) {
            return withoutLeadingSlash;
        }

        return `images/${withoutLeadingSlash}`;
    }

    if (typeof value === "object") {
        const nested = value.url || value.src || value.image || value.path || value.link;
        return nested ? normalizeImageSource(nested, fallback) : fallback;
    }

    return fallback;
}

function getTripMainImage(trip) {
    if (trip?.background) {
        return normalizeImageSource(trip.background, "images/white_island.jpeg");
    }

    const candidates = [];

    if (Array.isArray(trip?.gallery)) {
        trip.gallery.forEach((item) => {
            if (typeof item === "string") candidates.push(item);
            else if (item) candidates.push(item.image || item.src || item.url || item.path);
        });
    }

    if (Array.isArray(trip?.boatOptions)) {
        trip.boatOptions.forEach((option) => {
            if (Array.isArray(option?.images)) candidates.push(...option.images);
            if (option?.image) candidates.push(option.image);
            if (Array.isArray(option?.image)) candidates.push(...option.image);
        });
    }

    const image = candidates.find((value) => Boolean(value));
    return normalizeImageSource(image, "images/white_island.jpeg");
}

try {
    const snapshot = await getDocs(collection(db, "trips"));
    // Offline, Firebase answers with an empty list instead of an error.
    if (snapshot.empty && snapshot.metadata?.fromCache) throw new Error("offline");

    if (snapshot.empty) {
        tripContainer.innerHTML = `<div class="notice"><p><strong>New trips are on the way.</strong> Nothing is listed right now, but we still run private trips. Tell us your date and group size and we will plan one with you.</p><a class="pill" href="contact.html?subject=booking">Plan a trip with us</a></div>`;
    } else {
        tripContainer.innerHTML = snapshot.docs.map((doc) => {
            const trip = doc.data();
            const tripImage = getTripMainImage(trip);

            const options = Array.isArray(trip.boatOptions) ? trip.boatOptions : [];
            const prices = options.map((o) => Number(o.price)).filter((n) => n > 0);
            const facts = [
                trip.duration,
                trip.location,
                prices.length ? `From ${Math.min(...prices).toLocaleString("en")} EGP per boat` : ""
            ].filter(Boolean);

            return `
                <a class="voyage" href="trips-details.html?id=${encodeURIComponent(doc.id)}">
                    <span class="ph"><img src="${esc(best(tripImage))}" alt="${esc(altFor(tripImage))}" decoding="async"${responsiveAttrs(tripImage, "(max-width: 900px) 150vw, 66vw")}
                         onerror="this.onerror=null;this.removeAttribute('srcset');this.src='images/white_island.jpeg';"></span>
                    <span class="voyage-text">
                        <h2>${esc(trip.name)}</h2>
                        ${facts.map((f) => `<span class="fact">${esc(f)}</span>`).join("")}
                        <span class="pill">View trip</span>
                    </span>
                </a>
            `;
        }).join("");
    }
    tripContainer.classList.add("is-loaded");
    tripContainer.setAttribute("aria-busy", "false");
} catch (error) {
    console.error("Error loading trips:", error);
    tripContainer.innerHTML = `<div class="notice"><p><strong>Our trips did not load.</strong> Check your internet connection, then try again. If it keeps happening, <a href="https://wa.me/201272735606" target="_blank" rel="noopener">message us on WhatsApp</a>.</p><button type="button" class="pill" onclick="location.reload()">Try again</button></div>`;
    tripContainer.classList.add("is-loaded");
    tripContainer.setAttribute("aria-busy", "false");
}