import { collection, getDocs } 
from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";

import { db } from "./firebase.js";
import { best, responsiveAttrs } from "./js/img-srcset.js";
import { cardFor, tripRange } from "./js/trip-stories.js?v=2";
import { inWords, capital } from "./js/boat-notes.js?v=1";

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

    if (snapshot.empty) {
        tripContainer.innerHTML = "<p>No trips available right now.</p>";
    } else {
        const trips = snapshot.docs.map((doc) => doc.data());
        const places = new Set(trips.map((trip) => trip.location).filter(Boolean));
        const hours = tripRange(trips);
        document.getElementById("trips-line").textContent = trips.length === 1
            ? "One trip from Hurghada"
            : `${capital(inWords(trips.length))} trips${hours ? `, ${hours}` : ""}`;

        tripContainer.innerHTML = snapshot.docs.map((doc) => {
            const trip = doc.data();
            const card = cardFor(doc.id, trip);
            const tripImage = card.cover ? normalizeImageSource(card.cover) : getTripMainImage(trip);

            const options = Array.isArray(trip.boatOptions) ? trip.boatOptions : [];
            const prices = options.map((o) => Number(o.price)).filter((n) => n > 0);
            const facts = [
                card.line || trip.duration,
                places.size > 1 ? trip.location : "",
                prices.length ? `From ${Math.min(...prices).toLocaleString("en")} EGP per person` : ""
            ].filter(Boolean);

            return `
                <a class="voyage" href="trips-details.html?id=${encodeURIComponent(doc.id)}">
                    <span class="ph"><img src="${esc(best(tripImage))}" alt="" decoding="async"${responsiveAttrs(tripImage, "(max-width: 900px) 300vw, 66vw")}
                         onerror="this.onerror=null;this.removeAttribute('srcset');this.src='images/white_island.jpeg';"></span>
                    <span class="voyage-text">
                        <h2>${esc(card.title)}</h2>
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
    tripContainer.innerHTML = "<p>Failed to load trips. Please try again later.</p>";
    tripContainer.classList.add("is-loaded");
    tripContainer.setAttribute("aria-busy", "false");
}