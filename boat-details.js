import { doc, getDoc, collection, getDocs } 
    from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";
import { db } from "./firebase.js";
import { best, responsiveAttrs } from "./js/img-srcset.js";
import { noteFor, inOrder, isPractical } from "./js/boat-notes.js?v=2";
import { cardFor } from "./js/trip-stories.js?v=3";

const root = document.getElementById("boat-detail-root");


const boatId = new URLSearchParams(location.search).get("id") || location.hash.slice(1);

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (c) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[c]);
}

function normalizeImage(path) {
    if (!path) return "images/boat1.jpeg";
    const str = String(path).trim();
    if (str.startsWith("http://") || str.startsWith("https://") || str.startsWith("data:")) {
        return str;
    }
    return str;
}

// The dashboard used to fill in this list by itself, so a boat that has exactly
// this list was never really described. It is treated as having none.
const AUTO_FACILITIES = "Sun Deck & Loungers, Shaded Lounge, Snorkeling Gear Included, Bluetooth Sound System, Fresh Water Shower, Private Marine Restroom, Professional Captain & Crew, Full Safety & Navigation";

function facilityNames(value) {
    const list = Array.isArray(value) ? value : String(value || "").split(",");
    const names = list.map((item) => String((item && typeof item === "object" ? item.name : item) || "").trim()).filter(Boolean);
    return names.join(", ") === AUTO_FACILITIES ? [] : names;
}

async function loadBoatDetails() {
    if (!boatId) {
        renderNotFound("No boat selected. Please choose a boat from our fleet.");
        return;
    }

    try {
        const boatDocSnap = await getDoc(doc(db, "boats", boatId));

        if (!boatDocSnap.exists()) {
            renderNotFound("The requested boat could not be found or may have been updated.");
            return;
        }

        const boat = boatDocSnap.data();

        // Also fetch trips to find associated trips or showcase available trips for this boat
        let allTrips = [];
        try {
            const tripsSnap = await getDocs(collection(db, "trips"));
            tripsSnap.forEach((tripDoc) => {
                allTrips.push({ id: tripDoc.id, ...tripDoc.data() });
            });
        } catch (tripErr) {
            console.warn("Could not load trips:", tripErr);
        }

        renderBoat(boatDocSnap.id, boat, allTrips);

    } catch (err) {
        console.error("Error loading boat details:", err);
        renderNotFound("Unable to load boat details right now. Please try again later.");
    }
}

function renderNotFound(message) {
    root.innerHTML = `
        <div class="boat-detail-error">
            <span class="boat-error-icon" aria-hidden="true">⛵</span>
            <h2>Boat Not Found</h2>
            <p>${escapeHtml(message)}</p>
            <a href="fleet.html" class="book-btn">Back to Our Fleet</a>
        </div>
    `;
}

function renderBoat(id, boat, trips) {
    document.title = `${boat.name || "Boat"} | Bahara Red Sea Fleet`;

    // Process images
    let images = [];
    if (Array.isArray(boat.images) && boat.images.length > 0) {
        images = boat.images.map(normalizeImage);
    } else if (boat.image) {
        images = [normalizeImage(boat.image)];
    } else {
        images = ["images/boat1.jpeg"];
    }

    images = inOrder(id, boat, images);
    // The rest of the photos, large, further down the page.
    const plates = images.slice(1).filter((image) => !isPractical(image));

    const photos = images.map((i) => ({ src: best(i), set: responsiveAttrs(i, "(max-width: 900px) 300vw, 64vw") }));

    // Only what is recorded for this boat. Nothing is shown when nothing is known.
    const facilities = facilityNames(boat.facilities);

    // Find associated trips (trips that list this boat, or all active trips)
    const normalizedBoatName = String(boat.name || "").toLowerCase().trim();
    let relevantTrips = trips.filter((t) => {
        if (!t) return false;
        if (Array.isArray(t.boatOptions)) {
            return t.boatOptions.some((bo) => 
                String(bo.boatId || bo.id || "").toLowerCase() === id.toLowerCase() ||
                String(bo.boatName || "").toLowerCase().includes(normalizedBoatName)
            );
        }
        return false;
    });

    // If no explicit link in boatOptions, recommend the top active trips
    const runsTrips = relevantTrips.length > 0;
    if (!runsTrips) relevantTrips = trips.slice(0, 3);

    const guests = boat.capacity ? `Up to ${boat.capacity} guests` : "";
    const aboutBoat = boat.description?.trim()
        || `${noteFor(id, boat).note} ${boat.name || "This boat"} ${boat.capacity ? `takes up to ${boat.capacity} guests and ` : ""}departs from Hurghada. Send us your date on WhatsApp and we will check it for you.`.trim();
    const statusLabel = {
        active: "Available for Charter",
        maintenance: "Scheduled Maintenance",
        out_of_service: "Out of Service"
    }[boat.status] || "Available for Charter";

    const statusClass = boat.status === "maintenance" ? "badge-maintenance" : 
                        (boat.status === "out_of_service" ? "badge-inactive" : "badge-active");

    const whatsappMessage = encodeURIComponent(`Hello Bahara! I would like to inquire about booking the boat "${boat.name || 'Private Boat'}" for a trip in the Red Sea.`);

    root.innerHTML = `
        <div class="boat-detail-container">
            <!-- Breadcrumb Navigation -->
            <nav class="boat-breadcrumb" aria-label="Breadcrumb">
                <a href="fleet.html">Our Fleet</a>
                <span class="breadcrumb-separator">/</span>
                <span class="breadcrumb-current">${escapeHtml(boat.name || "Boat Details")}</span>
            </nav>

            <!-- Hero Section: Gallery + Summary Card -->
            <section class="boat-hero-grid">
                <!-- Gallery Left -->
                <div class="boat-gallery-block">
                    <div class="boat-main-image-wrap">
                        <img id="boat-main-image" src="${photos[0].src}"${photos[0].set} onerror="this.removeAttribute('srcset');if(!/photo-soon/.test(this.src))this.src='images/photo-soon.svg'" alt="${escapeHtml(boat.name)}" class="boat-main-image" fetchpriority="high">
                        <h1 class="boat-title">${escapeHtml(boat.name || "Red Sea Boat")}</h1>
                        <span class="boat-status-tag ${statusClass}">${escapeHtml(statusLabel)}</span>
                        ${images.length > 1 ? `
                            <button id="boat-gallery-prev" class="gallery-nav-btn prev" aria-label="Previous image">&larr;</button>
                            <button id="boat-gallery-next" class="gallery-nav-btn next" aria-label="Next image">&rarr;</button>
                        ` : ""}
                    </div>

                    ${images.length > 1 ? `
                        <div class="boat-thumbs-row" id="boat-thumbs-row" role="tablist" aria-label="Boat photos">
                            ${images.map((img, idx) => `
                                <button type="button" class="boat-thumb-item ${idx === 0 ? "active" : ""}" data-index="${idx}" aria-label="Photo ${idx + 1} of ${images.length}"></button>
                            `).join("")}
                        </div>
                    ` : ""}
                </div>

                <nav class="subbar" aria-label="On this page">
                    <strong>${escapeHtml(boat.name || "Boat")}</strong>
                    <a href="#overview">Overview</a>
                    ${plates.length ? '<a href="#photos">Photos</a>' : ""}
                    ${facilities.length ? '<a href="#on-board">On board</a>' : ""}
                    ${relevantTrips.length ? '<a href="#trips">Trips</a>' : ""}
                    <a class="pill pill-solid" href="https://wa.me/201272735606?text=${whatsappMessage}" target="_blank" rel="noopener">Enquire now</a>
                </nav>

                <!-- Summary -->
                <div class="boat-summary-card depth" id="overview">
                    <span class="boat-summary-eyebrow">Bahara fleet</span>
                    <div class="boat-badge-row">
                        ${guests ? `<span class="boat-pill-badge capacity-pill">${escapeHtml(guests)}</span>` : ""}
                        ${boat.length ? `<span class="boat-pill-badge">${escapeHtml(boat.length)}</span>` : ""}
                        ${boat.year ? `<span class="boat-pill-badge">Built ${escapeHtml(boat.year)}</span>` : ""}
                    </div>

                    <p class="boat-short-desc">
                        ${escapeHtml(aboutBoat)}
                    </p>

                    <!-- Key Spec Highlights -->
                    <div class="boat-highlights-grid">
                        ${guests ? `<div class="highlight-item">
                            <span class="highlight-label">Capacity</span>
                            <span class="highlight-val">${escapeHtml(guests)}</span>
                        </div>` : ""}
                        ${boat.length ? `<div class="highlight-item">
                            <span class="highlight-label">Length</span>
                            <span class="highlight-val">${escapeHtml(boat.length)}</span>
                        </div>` : ""}
                        ${boat.engine ? `<div class="highlight-item">
                            <span class="highlight-label">Engine</span>
                            <span class="highlight-val">${escapeHtml(boat.engine)}</span>
                        </div>` : ""}
                        ${boat.year ? `<div class="highlight-item">
                            <span class="highlight-label">Year built</span>
                            <span class="highlight-val">${escapeHtml(boat.year)}</span>
                        </div>` : ""}
                        <div class="highlight-item">
                            <span class="highlight-label">Departs from</span>
                            <span class="highlight-val">Hurghada</span>
                        </div>
                    </div>

                    <!-- Action Buttons -->
                    <div class="boat-action-buttons">
                        <a href="https://wa.me/201272735606?text=${whatsappMessage}" target="_blank" rel="noopener" class="book-btn boat-inquire-btn">
                            Enquire on WhatsApp
                        </a>
                    </div>
                </div>
            </section>

            ${plates.length ? `<section class="plates${plates.length % 2 ? "" : " is-even"}" id="photos" aria-label="Photos">
                ${plates.map((image, i) => `<figure class="plate${i ? "" : " full"}"><span class="ph"><img src="${escapeHtml(best(image))}"${responsiveAttrs(image, i ? "(max-width: 700px) 200vw, 70vw" : "(max-width: 900px) 300vw, 100vw")} alt="" loading="lazy" decoding="async" onerror="this.closest('figure').remove()"></span></figure>`).join("")}
            </section>` : ""}

            ${facilities.length ? `<section class="boat-facilities-section" id="on-board">
                <div class="section-header-compact">
                    <h2>On board</h2>
                </div>

                <div class="facilities-grid">
                    ${facilities.map((name) => `
                        <div class="facility-card">
                            <div class="facility-info">
                                <h3>${escapeHtml(name)}</h3>
                            </div>
                        </div>
                    `).join("")}
                </div>
            </section>` : ""}

            ${relevantTrips.length ? `<section class="boat-trips" id="trips">
                <h2>${runsTrips ? `Trips on ${escapeHtml(boat.name || "this boat")}` : "Our trips"}</h2>
                ${relevantTrips.length > 1 ? '<ul class="rail">' : ""}${relevantTrips.map((t) => {
                    const mine = (t.boatOptions || []).find((o) => String(o.boatId || o.id || "") === id);
                    const card = cardFor(t.id, t);
                    const pic = card.card || t.background || t.gallery?.[0]?.image || mine?.images?.[0] || images[0];
                    const facts = [t.duration, mine?.price ? `${Number(mine.price).toLocaleString("en")} EGP per person` : ""].filter(Boolean).join(", ");
                    if (relevantTrips.length === 1) return `<a class="voyage" href="trips-details.html?id=${encodeURIComponent(t.id)}">
                        <span class="ph"><img src="${escapeHtml(best(pic))}"${responsiveAttrs(pic, "(max-width: 900px) 300vw, 66vw")} alt="" loading="lazy" decoding="async"></span>
                        <span class="voyage-text"><h3>${escapeHtml(card.title)}</h3><span class="fact">${escapeHtml(facts)}</span><span class="pill">View trip</span></span></a>`;
                    return `<li class="slide"><a href="trips-details.html?id=${encodeURIComponent(t.id)}">
                        <span class="ph"><img src="${escapeHtml(best(pic))}"${responsiveAttrs(pic, "(max-width: 700px) 300vw, 1100px")} alt="" loading="lazy" decoding="async"></span>
                        <h3>${escapeHtml(card.title)}</h3><p>${escapeHtml(facts)}</p></a></li>`;
                }).join("")}${relevantTrips.length > 1 ? "</ul>" : ""}
            </section>` : ""}

            <!-- Final Inquiry Banner -->
            <section class="boat-charter-banner">
                <div class="banner-inner">
                    <h2>Charter ${escapeHtml(boat.name || "this boat")}</h2>
                    <p>Send us your date and how many you are, and we will help you plan the day.</p>
                    <a href="https://wa.me/201272735606?text=${whatsappMessage}" target="_blank" rel="noopener" class="book-btn banner-btn">
                        Enquire on WhatsApp
                    </a>
                </div>
            </section>
        </div>
    `;

    // Interactive gallery logic
    let activeIndex = 0;
    const mainImg = document.getElementById("boat-main-image");
    const thumbButtons = document.querySelectorAll(".boat-thumb-item");
    const prevBtn = document.getElementById("boat-gallery-prev");
    const nextBtn = document.getElementById("boat-gallery-next");

    function updateActiveSlide(newIdx) {
        if (newIdx < 0) newIdx = images.length - 1;
        if (newIdx >= images.length) newIdx = 0;
        activeIndex = newIdx;

        if (mainImg) {
            mainImg.style.opacity = 0;
            const show = () => {
                const set = photos[activeIndex].set.match(/srcset="([^"]+)"/);
                if (set) mainImg.srcset = set[1]; else mainImg.removeAttribute("srcset");
                mainImg.src = photos[activeIndex].src;
                (mainImg.decode ? mainImg.decode() : Promise.resolve()).catch(() => {}).then(() => { mainImg.style.opacity = 1; });
            };
            clearTimeout(updateActiveSlide.timer);
            updateActiveSlide.timer = setTimeout(show, 260);
        }

        thumbButtons.forEach((btn, idx) => {
            btn.classList.toggle("active", idx === activeIndex);
        });
    }

    thumbButtons.forEach((btn) => {
        btn.addEventListener("click", () => {
            const idx = parseInt(btn.dataset.index, 10);
            updateActiveSlide(idx);
        });
    });

    if (prevBtn) {
        prevBtn.addEventListener("click", () => updateActiveSlide(activeIndex - 1));
    }
    if (nextBtn) {
        nextBtn.addEventListener("click", () => updateActiveSlide(activeIndex + 1));
    }
}

loadBoatDetails();

