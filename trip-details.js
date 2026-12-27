import { doc, getDoc, getDocs, setDoc, writeBatch, collection, query, where }
    from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { onAuthStateChanged }
from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { db, auth } from "./firebase.js?v=2";
import { best, responsiveAttrs } from "./js/img-srcset.js";
import { storyFor, extrasFor, cardFor } from "./js/trip-stories.js?v=5";
import { cleanPhone } from "./js/phone.js?v=1";
import { altFor } from "./js/photo-alt.js?v=1";
import { consentRecord } from "./js/consent.js?v=1";


const tripId = new URLSearchParams(location.search).get("id") || location.hash.slice(1);

const tripInfo = document.querySelector(".trip-info");

function normalizeImageSource(value, fallback = "images/white_island.jpeg") {
    if (!value) return fallback;

    if (typeof value === "string") {
        const cleaned = value.trim().replace(/\\/g, "/");
        if (!cleaned) return fallback;

        if (cleaned.startsWith("http://") || cleaned.startsWith("https://") || cleaned.startsWith("data:")) {
            return cleaned;
        }

        const localPathParts = cleaned.match(/^[A-Za-z]:\/(?:.*\/)?([^/]+)$/);
        if (localPathParts) return `images/${localPathParts[1]}`;

        const withoutLeadingSlash = cleaned.replace(/^\/+/, "").replace(/^\.\//, "");

        if (!withoutLeadingSlash) return fallback;

        if (withoutLeadingSlash.startsWith("images/")) {
            return withoutLeadingSlash;
        }

        if (withoutLeadingSlash.includes("/")) {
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

function normalizeBoatImageList(opt) {
    const candidates = [];

    if (Array.isArray(opt?.images)) {
        candidates.push(...opt.images);
    }

    if (Array.isArray(opt?.image)) {
        candidates.push(...opt.image);
    }

    if (opt?.image && typeof opt.image !== "string" && !Array.isArray(opt.image)) {
        candidates.push(opt.image);
    }

    if (opt?.image && typeof opt.image === "string") {
        candidates.push(opt.image);
    }

    if (opt?.images && typeof opt.images === "string") {
        candidates.push(opt.images);
    }

    const normalized = candidates
        .map((img) => normalizeImageSource(img, "images/white_island.jpeg"))
        .filter((img, index, arr) => img && arr.indexOf(img) === index);

    return normalized.length > 0 ? normalized : ["images/white_island.jpeg"];
}

let selectedBoat = null;
let selectedScheduleSlot = null;

function getBoatId(boat) {
    return boat?.boatId || boat?.id || boat?.boatID || boat?.boatName;
}

function normalizeBoatName(name) {
    return String(name || "").trim().toLowerCase();
}

if (!tripId) {
    tripInfo.innerHTML = noTrip("Choose a trip first", "This link does not say which trip to open.");
} else {
    try {
        const tripSnap = await getDoc(doc(db, "trips", tripId));

        if (tripSnap.exists()) {
            const trip = tripSnap.data();
            const addons = trip.addons || [];
            const schedule = trip.schedule || [];
            const configuredBoatOptions = trip.boatOptions || [];
            let boatOptions = configuredBoatOptions;

            try {
                const boatsSnapshot = await getDocs(collection(db, "boats"));
                const configuredById = new Map(configuredBoatOptions.map((boat) => [String(getBoatId(boat)), boat]));
                const configuredByName = new Map(configuredBoatOptions.map((boat) => [normalizeBoatName(boat.boatName), boat]));

                boatOptions = boatsSnapshot.docs.map((boatDoc) => {
                    const boat = boatDoc.data();
                    const configured = configuredById.get(boatDoc.id) || configuredByName.get(normalizeBoatName(boat.name));
                    return configured
                        ? {
                            ...configured,
                            boatId: boatDoc.id,
                            boatName: boat.name,
                            images: boat.images || (boat.image ? [boat.image] : configured.images),
                            capacity: boat.capacity || configured.capacity
                        }
                        : {
                            boatId: boatDoc.id,
                            boatName: boat.name,
                            images: boat.images || (boat.image ? [boat.image] : []),
                            capacity: boat.capacity,
                            price: null
                        };
                });

                configuredBoatOptions.forEach((boat) => {
                    if (!boatOptions.some((option) => String(getBoatId(option)) === String(getBoatId(boat)))) {
                        boatOptions.push(boat);
                    }
                });
            } catch (error) {
                console.warn("Could not load the full boat fleet; showing trip boats.", error);
            }
            const getSlotKey = (slot, boatId) => [tripId, boatId, slot.date, slot.startTime || "", slot.endTime || ""].join("|");

            async function getBookedSlotKeys(boatId) {
                const bookedKeys = new Set();

                // Availability is read from the public "bookedSlots" collection so guests
                // never need access to other customers' booking documents.
                let snapshot;
                try {
                    snapshot = await getDocs(query(collection(db, "bookedSlots"), where("tripId", "==", tripId)));
                } catch (error) {
                    console.warn("Booked slots are not readable; showing scheduled times.", error);
                    return bookedKeys;
                }

                snapshot.forEach((slotDoc) => {
                    const slot = slotDoc.data();
                    if (slot.status === "cancelled") return;
                    bookedKeys.add(slotDoc.id);
                });

                return bookedKeys;
            }
            const galleryImages = Array.isArray(trip.gallery)
                ? trip.gallery
                    .map((item) => {
                        if (typeof item === "string") {
                            return { image: item, caption: "" };
                        }
                        return {
                            image: item?.image || item?.src || "",
                            caption: item?.caption || ""
                        };
                    })
                    .filter((item) => item && item.image)
                : [];

            // Build add-ons with their optional images.
            const addonsHTML = addons.map((addon, index) => `
                <label class="addon-item">
                    <input type="checkbox" class="addon-checkbox"
                           data-price="${Number(addon.price) || 0}"
                           data-type="${escapeText(addon.type)}"
                           id="addon-${index}">
                    ${addon.image ? `<img src="${escapeText(best(addon.image))}" alt="" class="addon-image" loading="lazy" decoding="async"${responsiveAttrs(addon.image, "64px")}>` : ""}
                    <span class="addon-details">
                        <span class="addon-name">${escapeText(addon.name)}</span>
                        <span class="addon-price">${Number(addon.price) > 0 ? `+${Number(addon.price)} EGP ${addon.type === "per_person" ? "/ person" : "/ boat"}` : "No extra charge"}</span>
                        ${addon.type === "per_person" ? `<span class="addon-people-label">People adding this ${stepper(`type="number" inputmode="numeric" class="addon-people-count" min="1" value="1" aria-label="People adding ${escapeText(addon.name)}" disabled`)}</span>` : ""}
                    </span>
                </label>
            `).join("");

            const story = storyFor(tripId, trip, galleryImages);
            const extras = extrasFor(addons);

            const shotHTML = (shot) => {
                const src = normalizeImageSource(shot.src);
                const caption = [shot.label ? `<strong>${escapeText(shot.label)}</strong>` : "", escapeText(shot.text || "")].filter(Boolean).join(" ");
                return `
                    <figure class="shot${shot.wide ? " wide" : ""}">
                        <span class="ph"><img src="${escapeText(best(src))}" alt="${escapeText(altFor(src, shot.label || ""))}" loading="lazy" decoding="async"${responsiveAttrs(src, shot.wide ? "(max-width: 900px) 150vw, 100vw" : "(max-width: 900px) 150vw, 60vw")} data-fallback="images/white_island.jpeg"></span>
                        ${caption ? `<figcaption>${caption}</figcaption>` : ""}
                    </figure>
                `;
            };

            const storyHTML = `
                ${story.idea ? `<p class="story-idea">${escapeText(story.idea)}</p>` : ""}
                ${story.shots.length ? `<div class="shots">${story.shots.map(shotHTML).join("")}</div>` : ""}
                ${extras.length ? `
                    <div class="extras${extras.length > 2 ? " many" : ""}">
                        <div class="extras-head">
                            <h2>Add to your day</h2>
                            <p>Optional extras, chosen when you book.</p>
                        </div>
                        <div class="extras-list" tabindex="0" role="group" aria-label="Optional extras">${extras.map(shotHTML).join("")}</div>
                    </div>
                ` : ""}
            `;

            // Prices and guest limits come from the boats that run this trip.
            const priced = boatOptions.filter((boat) => Number(boat.price) > 0);
            const range = (list) => {
                const numbers = list.map(Number).filter((n) => n > 0);
                return numbers.length ? [Math.min(...numbers), Math.max(...numbers)] : null;
            };
            const prices = range(priced.map((boat) => boat.price));
            const guests = range(priced.map((boat) => boat.capacity));
            const facts = [
                ["Departs", "Hurghada"],
                ["Duration", String(trip.duration || "").toLowerCase()],
                ["Guests", guests && `Up to ${guests[1]}${guests[0] === guests[1] ? "" : ", depending on the boat"}`],
                ["Price", prices && `From ${prices[0].toLocaleString("en")} EGP per boat`],
                ["Included", story.included]
            ].filter(([, value]) => value);

                        // Build boat selection cards
            const boatCardsHTML = boatOptions.map((opt, index) => {
                const normalizedImages = normalizeBoatImageList(opt);
                // Inactive slides are display:none, so the browser defers them
                // until the user actually switches to that slide. Only the
                // first one is worth loading eagerly.
                const slidesHTML = normalizedImages.map((img, i) => `
                    <img src="${escapeText(best(img))}" alt="${escapeText(opt.boatName)}, photo ${i + 1} of ${normalizedImages.length}" class="boat-slide ${i === 0 ? "active" : ""}" data-boatopt="${index}" data-slide="${i}" ${i === 0 ? "" : 'loading="lazy" '}decoding="async"${responsiveAttrs(img, "(max-width: 900px) 150vw, 55vw")} data-fallback="images/white_island.jpeg">
                `).join("");
                const thumbnailsHTML = normalizedImages.length > 1 ? `
                    <div class="boat-thumbnails">
                        ${normalizedImages.map((img, i) => `
                            <button type="button" class="boat-thumbnail ${i === 0 ? "active" : ""}" data-boatopt="${index}" data-slide="${i}" aria-label="View image ${i + 1} of ${escapeText(opt.boatName)}">
                                <img src="${escapeText(best(img))}" alt="" loading="lazy" decoding="async"${responsiveAttrs(img, "64px")} data-fallback="images/white_island.jpeg">
                            </button>
                        `).join("")}
                    </div>
                ` : "";

                return `
                    <div class="boat-option-card" data-index="${index}">
                        <div class="boat-option-image">
                            ${slidesHTML}
                            ${normalizedImages.length > 1 ? `
                                <button type="button" class="boat-slide-nav boat-slide-prev" data-boatopt="${index}" aria-label="Previous photo of ${escapeText(opt.boatName)}">&larr;</button>
                                <button type="button" class="boat-slide-nav boat-slide-next" data-boatopt="${index}" aria-label="Next photo of ${escapeText(opt.boatName)}">&rarr;</button>
                            ` : ""}
                        </div>
                        ${thumbnailsHTML}
                        <h4>${escapeText(opt.boatName)}</h4>
                        <p>${opt.price == null ? "Price on request" : `${escapeText(opt.price)} EGP / boat`}</p>
                        <p class="boat-option-capacity">Up to ${escapeText(opt.capacity)} people</p>
                        <button type="button" class="pill choose-boat" aria-pressed="false">Choose ${escapeText(opt.boatName)}</button>
                    </div>
                `;
            }).join("");

            const picked = trip.background || galleryImages[0]?.image || boatOptions[0]?.images?.[0] || "white_island.jpeg";
            const card = cardFor(tripId, trip);
            const cover = normalizeImageSource(card.cover || picked);

            tripInfo.innerHTML = `
                <section class="opener">
                    <img src="${escapeText(best(cover))}"${responsiveAttrs(cover, "(max-width: 900px) 150vw, 100vw")} alt="${escapeText(altFor(cover))}"${card.at ? ` style="object-position:${card.at}"` : ""} fetchpriority="high" decoding="async">
                    <div class="opener-text">
                        <h1>${escapeText(story.title)}</h1>
                        ${story.line ? `<p>${escapeText(story.line)}</p>` : ""}
                        <button type="button" class="pill pill-light" id="to-booking">Book this trip</button>
                    </div>
                </section>

                <div class="trip-data">
                    ${facts.map(([label, value]) => `<p><strong>${label}</strong> ${escapeText(value)}</p>`).join("")}
                </div>

                ${storyHTML}

                <div class="trip-booking-layout">
                    ${boatOptions.length > 0 ? `
                        <div class="boat-options-section">
                            <h3 class="choose-boat-title">Choose your boat</h3>
                            ${boatOptions.length > 1 ? `<div class="boat-tabs" role="group" aria-label="Boats on this trip">
                                ${boatOptions.map((opt, i) => `<button type="button" class="boat-tab" data-index="${i}">${escapeText(opt.boatName)}<span>${opt.price == null ? "Ask for the price" : `${Number(opt.price).toLocaleString("en")} EGP`}</span></button>`).join("")}
                            </div>` : ""}
                            <div class="boat-carousel">
                                <button type="button" class="boat-carousel-nav boat-carousel-prev">Previous boat</button>
                                <div class="boat-options-grid">
                                    ${boatCardsHTML}
                                </div>
                                <button type="button" class="boat-carousel-nav boat-carousel-next">Next boat</button>
                            </div>
                        </div>
                    ` : `<p class="no-slots">No boat is set up for this trip yet. <a href="https://wa.me/201272735606" target="_blank" rel="noopener">Message us on WhatsApp</a> with your date and we will find one for you.</p>`}

                    <form id="booking-form" novalidate aria-label="Book this trip">
                    <ol class="book-steps" aria-label="Your progress">
                        <li data-step-name="boat">Boat</li>
                        <li data-step-name="date">Date</li>
                        <li data-step-name="details">Your details</li>
                    </ol>

                    <div class="selected-boat-box">
                        <strong>Selected boat:</strong>
                        <span id="selected-boat-name">Not selected</span>
                        <button type="button" id="change-boat">${boatOptions.length ? "Choose boat" : ""}</button>
                    </div>

                    <div id="schedule-select-container">
                        <div class="customer-calendar customer-calendar-placeholder">
                            <strong>Choose Trip Date</strong>
                            <p>Choose a boat first. Its free dates will show here.</p>
                        </div>
                    </div>

                    <div class="people-field">
                        <label for="people-count">Number of people</label>
                        ${stepper(`type="number" inputmode="numeric" id="people-count" value="1" min="1" aria-describedby="people-hint"`)}
                    </div>
                    <p class="booking-account-hint" id="people-hint">Choose a boat to see how many guests it takes.</p>

                    ${addons.length > 0 ? `
                        <div class="addons-section">
                            <h4>Optional Add-ons:</h4>
                            ${addonsHTML}
                        </div>
                    ` : ""}

                    <label>
                        Your Name:
                        <input type="text" id="customer-name" placeholder="Enter your full name" autocomplete="name" maxlength="100" required>
                    </label>

                    <label>
                        WhatsApp Number:
                        <input type="tel" id="customer-phone" placeholder="0100 123 4567" autocomplete="tel" maxlength="30" aria-describedby="phone-hint" required>
                    </label>

                    <p class="booking-account-hint" id="phone-hint">We use it to confirm your booking. Outside Egypt, start with your country code, like +44.</p>

                    <p class="booking-account-hint" id="booking-account-hint"></p>

                    <p id="total-price" role="status">Total: 0 EGP</p>

                    <div class="consents" id="booking-consents">
                        <label class="consent">
                            <input type="checkbox" id="consent-terms" required>
                            <span>I accept the <a href="terms.html" target="_blank" rel="noopener">Terms and Conditions<span class="sr-only"> (opens in a new tab)</span></a> and the <a href="refunds.html" target="_blank" rel="noopener">Refund Policy<span class="sr-only"> (opens in a new tab)</span></a>.</span>
                        </label>
                        <label class="consent">
                            <input type="checkbox" id="consent-privacy" required>
                            <span>I agree that Bahara may use my name and WhatsApp number to arrange this trip, and keep them on Google servers outside Egypt, as the <a href="privacy.html" target="_blank" rel="noopener">Privacy Policy<span class="sr-only"> (opens in a new tab)</span></a> explains.</span>
                        </label>
                    </div>

                    <p class="form-note" id="booking-note">You pay nothing on this website. We confirm your booking on WhatsApp.</p>

                        <button type="submit" class="book-btn" id="book-btn">Send booking request</button>

                    <p class="booking-status" id="booking-status" role="alert" tabindex="-1"></p>
                    </form>
                </div>
            `;


            updateBookingAccountHint();
            document.title = `${story.title} | Bahara`;
            document.getElementById("to-booking").addEventListener("click", () => {
                goTo(".trip-booking-layout");
            });
            document.getElementById("change-boat").addEventListener("click", () => goTo(".trip-booking-layout"));
            showNextTrip();

            // Boat card image slideshow navigation
            document.querySelectorAll(".boat-slide-nav").forEach((btn) => {
                btn.addEventListener("click", (e) => {
                    e.stopPropagation(); // prevent selecting the boat when clicking arrows
                    const boatOptIndex = btn.dataset.boatopt;
                    const slides = document.querySelectorAll(`.boat-slide[data-boatopt="${boatOptIndex}"]`);
                    let activeIndex = [...slides].findIndex((s) => s.classList.contains("active"));

                    slides[activeIndex].classList.remove("active");

                    if (btn.classList.contains("boat-slide-next")) {
                        activeIndex = (activeIndex + 1) % slides.length;
                    } else {
                        activeIndex = (activeIndex - 1 + slides.length) % slides.length;
                    }

                    slides[activeIndex].classList.add("active");
                    document.querySelectorAll(`.boat-thumbnail[data-boatopt="${boatOptIndex}"]`).forEach((thumbnail) => {
                        thumbnail.classList.toggle("active", Number(thumbnail.dataset.slide) === activeIndex);
                    });
                });
            });

            document.querySelectorAll(".boat-thumbnail").forEach((thumbnail) => {
                thumbnail.addEventListener("click", (e) => {
                    e.stopPropagation();
                    const boatOptIndex = thumbnail.dataset.boatopt;
                    const slideIndex = Number(thumbnail.dataset.slide);
                    document.querySelectorAll(`.boat-slide[data-boatopt="${boatOptIndex}"]`).forEach((slide) => {
                        slide.classList.toggle("active", Number(slide.dataset.slide) === slideIndex);
                    });
                    document.querySelectorAll(`.boat-thumbnail[data-boatopt="${boatOptIndex}"]`).forEach((item) => {
                        item.classList.toggle("active", item === thumbnail);
                    });
                });
            });

            // Show one large boat card at a time to keep the booking page compact.
            const boatCards = [...document.querySelectorAll(".boat-option-card")];
            let visibleBoatIndex = 0;

            function showBoatCard(index) {
                if (!boatCards.length) return;

                visibleBoatIndex = (index + boatCards.length) % boatCards.length;
                boatCards.forEach((card, cardIndex) => {
                    const isActive = cardIndex === visibleBoatIndex;
                    card.classList.toggle("carousel-active", isActive);
                    card.style.display = isActive ? "block" : "none";
                });
                document.querySelectorAll(".boat-tab").forEach((tab) => {
                    const isActive = Number(tab.dataset.index) === visibleBoatIndex;
                    tab.setAttribute("aria-pressed", String(isActive));
                    if (isActive) tab.parentElement.scrollTo({ left: tab.offsetLeft - parseFloat(getComputedStyle(tab.parentElement).paddingLeft), behavior: "smooth" });
                });
            }

            if (boatCards.length > 0) {
                showBoatCard(0);
                document.querySelectorAll(".boat-tab").forEach((tab) => {
                    tab.addEventListener("click", () => showBoatCard(Number(tab.dataset.index)));
                });
                const prevButton = document.querySelector(".boat-carousel-prev");
                const nextButton = document.querySelector(".boat-carousel-next");

                if (prevButton) {
                    prevButton.addEventListener("click", () => showBoatCard(visibleBoatIndex - 1));
                }

                if (nextButton) {
                    nextButton.addEventListener("click", () => showBoatCard(visibleBoatIndex + 1));
                }
            }

            // Boat selection logic
            document.querySelectorAll(".boat-option-card").forEach((card) => {
                card.addEventListener("click", async (event) => {
                    document.querySelectorAll(".boat-option-card").forEach((c) => {
                        c.classList.toggle("selected", c === card);
                        const name = boatOptions[Number(c.dataset.index)].boatName;
                        c.querySelector(".choose-boat").setAttribute("aria-pressed", String(c === card));
                        c.querySelector(".choose-boat").textContent = c === card ? `${name} is chosen` : `Choose ${name}`;
                    });
                    document.getElementById("change-boat").textContent = "Change boat";

                    const index = parseInt(card.dataset.index);
                    if (selectedBoat === boatOptions[index]) { // already chosen: keep the date
                        if (event.target.closest(".choose-boat") && window.matchMedia("(max-width: 900px)").matches) goTo("#booking-form");
                        return;
                    }
                    const wantedDate = selectedScheduleSlot?.date;
                    selectedBoat = boatOptions[index];
                    selectedScheduleSlot = null;

                    if (selectedBoat.price == null) {
                        document.getElementById("total-price").textContent = "Price on request";
                    }
                    document.getElementById("book-btn").textContent = selectedBoat.price == null
                        ? "Ask for the Price on WhatsApp"
                        : "Send booking request";
                    // Asking for a price stores nothing, so it needs no consent.
                    document.getElementById("booking-consents").hidden = selectedBoat.price == null;
                    document.getElementById("booking-note").hidden = selectedBoat.price == null;
                    say("");

                    document.getElementById("selected-boat-name").textContent = selectedBoat.boatName;
                    document.getElementById("people-count").max = selectedBoat.capacity;
                    const people = document.getElementById("people-count");
                    people.value = Math.min(Number(selectedBoat.capacity) || 99, Math.max(1, parseInt(people.value) || 1));

                    updateTotal();
                    await renderBookingCalendar(wantedDate);
                    updateSteps();

                    // On a phone or tablet the form sits below the boats, so move on to it.
                    if (event.target.closest(".choose-boat") && window.matchMedia("(max-width: 900px)").matches) goTo("#booking-form");
                });
            });

            async function renderBookingCalendar(wantedDate = "") {
                const scheduleContainer = document.getElementById("schedule-select-container");
                const selectedBoatId = getBoatId(selectedBoat);
                const matchingSlots = schedule.filter((slot) =>
                    String(slot.boatId || slot.boatID || slot.id || "") === String(selectedBoatId)
                    || normalizeBoatName(slot.boatName || slot.boat) === normalizeBoatName(selectedBoat.boatName)
                );
                const dateOnlyBooking = matchingSlots.length === 0;

                scheduleContainer.innerHTML = `
                    <div class="customer-calendar">
                        <h4>Choose Trip Date</h4>
                        ${dateOnlyBooking ? `<p class="calendar-note">Choose a date and we will confirm the trip time with you.</p>` : ""}
                        <div class="calendar-month-header">
                            <button type="button" id="previous-month" class="calendar-month-button">Previous<span class="sr-only"> month</span></button>
                            <strong id="calendar-month-label"></strong>
                            <button type="button" id="next-month" class="calendar-month-button">Next<span class="sr-only"> month</span></button>
                        </div>
                        <div class="calendar-weekdays" aria-hidden="true">
                            <span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span>
                        </div>
                        <div id="trip-date-slots" class="trip-date-slots"><p class="calendar-note calendar-wait">Checking which dates are free...</p></div>
                        <p class="calendar-note" id="calendar-key">${dateOnlyBooking ? "Faded dates have passed." : "Faded dates have passed or have no trip."} Crossed-out dates are fully booked.</p>
                        <div id="trip-time-slots" class="trip-time-slots" aria-live="polite">
                            <p class="calendar-note">${dateOnlyBooking ? "No date chosen yet." : "Choose a date to see its times."}</p>
                        </div>
                        <select id="schedule-select" hidden></select>
                    </div>
                `;

                const dateSlots = document.getElementById("trip-date-slots");
                const timeSlots = document.getElementById("trip-time-slots");
                const scheduleSelect = document.getElementById("schedule-select");
                const bookedSlotKeys = await getBookedSlotKeys(selectedBoatId);
                const anyTime = (date) => ({ date, startTime: "To be confirmed", endTime: "To be confirmed" });
                if (!dateSlots.isConnected) return; // another boat was chosen meanwhile
                let chosenDate = "";
                const availableDates = [...new Set(matchingSlots.map((slot) => slot.date))].sort().filter(hasAvailableSlot);
                if (wantedDate && !hasAvailableSlot(wantedDate)) wantedDate = "";
                const firstDate = wantedDate || availableDates[0];
                let displayedMonth = firstDate ? new Date(`${firstDate}T00:00:00`) : new Date();

                function dateKey(date) {
                    const year = date.getFullYear();
                    const month = String(date.getMonth() + 1).padStart(2, "0");
                    const day = String(date.getDate()).padStart(2, "0");
                    return `${year}-${month}-${day}`;
                }

                function slotsForDate(date) {
                    return matchingSlots.filter((slot) => slot.date === date);
                }

                function hasAvailableSlot(date) {
                    if (date < dateKey(new Date())) return false;
                    if (dateOnlyBooking) return !bookedSlotKeys.has(getSlotKey(anyTime(date), selectedBoatId));

                    return slotsForDate(date).some((slot) => !bookedSlotKeys.has(getSlotKey(slot, selectedBoatId)));
                }

                function renderTimes(selectedDate) {
                    chosenDate = selectedDate;
                    if (dateOnlyBooking) {
                        selectedScheduleSlot = {
                            ...anyTime(selectedDate),
                            captainName: "Not assigned"
                        };
                        scheduleSelect.innerHTML = `<option value="selected" selected></option>`;
                        timeSlots.innerHTML = `<p class="calendar-note selected-time-note">${longDate(selectedDate)} is chosen. We will agree the time with you.</p>`;
                        updateSteps();
                        return;
                    }

                    const daySlots = slotsForDate(selectedDate);
                    const availableSlots = daySlots.filter((slot) => !bookedSlotKeys.has(getSlotKey(slot, selectedBoatId)));
                    selectedScheduleSlot = null;
                    scheduleSelect.innerHTML = "";

                    if (availableSlots.length === 0) {
                        timeSlots.innerHTML = `<p class="calendar-note">Every time on this date is booked. Choose another date above.</p>`;
                        return;
                    }

                    timeSlots.innerHTML = `
                        <strong>Available times</strong>
                        <div class="trip-time-options">
                            ${availableSlots.map((slot, index) => `
                                <button type="button" class="trip-time-option" aria-pressed="false" data-slot-index="${index}">
                                    ${escapeText(slot.startTime || "Time to be confirmed")}${slot.endTime ? ` - ${escapeText(slot.endTime)}` : ""}
                                </button>
                            `).join("")}
                        </div>
                    `;

                    timeSlots.querySelectorAll(".trip-time-option").forEach((button, index) => {
                        button.addEventListener("click", () => {
                            selectedScheduleSlot = availableSlots[index];
                            timeSlots.querySelectorAll(".trip-time-option").forEach((item) => {
                                item.classList.toggle("selected", item === button);
                                item.setAttribute("aria-pressed", String(item === button));
                            });
                            scheduleSelect.innerHTML = `<option value="selected" selected></option>`;
                            updateSteps();
                        });
                    });
                    updateSteps();
                }

                function longDate(key) {
                    return new Date(`${key}T00:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
                }

                function renderMonth() {
                    const year = displayedMonth.getFullYear();
                    const month = displayedMonth.getMonth();
                    const firstDay = new Date(year, month, 1).getDay();
                    const daysInMonth = new Date(year, month + 1, 0).getDate();
                    const monthLabel = displayedMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" });

                    document.getElementById("calendar-month-label").textContent = monthLabel;
                    // Months that have passed cannot be booked, so there is nothing to go back to.
                    const back = document.getElementById("previous-month");
                    const atStart = new Date(year, month, 1) <= new Date();
                    back.setAttribute("aria-disabled", String(atStart));
                    back.title = atStart ? "Earlier months have passed" : "";
                    dateSlots.innerHTML = `${Array.from({ length: firstDay }, () => `<span class="calendar-day empty" aria-hidden="true"></span>`).join("")}${Array.from({ length: daysInMonth }, (_, index) => {
                        const date = new Date(year, month, index + 1);
                        const key = dateKey(date);
                        const daySlots = slotsForDate(key);
                        const isAvailable = hasAvailableSlot(key);
                        const isTaken = !isAvailable && (daySlots.length > 0 || (dateOnlyBooking && key >= dateKey(new Date())));
                        const hasSchedule = daySlots.length > 0 || isTaken;
                        return `<button type="button" class="trip-date-slot ${key === chosenDate ? "selected" : ""} ${hasSchedule ? "has-schedule" : ""} ${isTaken ? "fully-booked" : ""}" data-date="${key}" aria-pressed="${key === chosenDate}" aria-label="${date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}${hasSchedule ? (isAvailable ? ", available" : ", booked") : ""}" ${!isAvailable ? "disabled" : ""}>${index + 1}${hasSchedule ? `<span>${isAvailable ? "Available" : "Booked"}</span>` : ""}</button>`;
                    }).join("")}`;

                    dateSlots.querySelectorAll(".trip-date-slot:not(:disabled)").forEach((button) => {
                        button.addEventListener("click", () => {
                            selectedScheduleSlot = null;
                            timeSlots.innerHTML = `<p class="calendar-note">Choose an available time below.</p>`;
                            scheduleSelect.innerHTML = "";
                            dateSlots.querySelectorAll(".trip-date-slot:not(.empty)").forEach((item) => {
                                item.classList.toggle("selected", item === button);
                                item.setAttribute("aria-pressed", String(item === button));
                            });
                            renderTimes(button.dataset.date);
                        });
                    });
                }

                document.getElementById("previous-month").addEventListener("click", (e) => {
                    if (e.currentTarget.getAttribute("aria-disabled") === "true") return;
                    displayedMonth = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() - 1, 1);
                    renderMonth();
                });

                document.getElementById("next-month").addEventListener("click", () => {
                    displayedMonth = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() + 1, 1);
                    renderMonth();
                });

                if (wantedDate) chosenDate = wantedDate;
                renderMonth();
                if (wantedDate) renderTimes(wantedDate);
            }

            // The three steps above the form: what is done and what comes next.
            function updateSteps() {
                const done = {
                    boat: Boolean(selectedBoat),
                    date: Boolean(selectedScheduleSlot),
                    details: Boolean(document.getElementById("customer-name").value.trim() && cleanPhone(document.getElementById("customer-phone").value))
                };
                let next = true;
                document.querySelectorAll(".book-steps li").forEach((item) => {
                    const isDone = done[item.dataset.stepName];
                    item.classList.toggle("is-done", isDone);
                    item.setAttribute("aria-label", `${item.textContent}: ${isDone ? "done" : "to do"}`);
                    if (!isDone && next) { item.setAttribute("aria-current", "step"); next = false; }
                    else item.removeAttribute("aria-current");
                });
            }

            // The minus and plus stop at the limits, and the line below says why.
            function updatePeopleHint() {
                const input = document.getElementById("people-count");
                const people = parseInt(input.value) || 1;
                const most = Number(selectedBoat?.capacity) || 0;
                const [fewer, more] = input.parentElement.querySelectorAll("[data-step]");
                fewer.setAttribute("aria-disabled", String(people <= 1));
                more.setAttribute("aria-disabled", String(Boolean(most) && people >= most));
                document.getElementById("people-hint").textContent = !selectedBoat
                    ? "Choose a boat to see how many guests it takes."
                    : !most ? "" : people >= most
                        ? `${selectedBoat.boatName} takes ${most} guests at most. For a bigger group, choose another boat.`
                        : `${selectedBoat.boatName} takes up to ${most} guests.`;
            }

            updateSteps();
            updatePeopleHint();

            // Calculate total price whenever people count or addons change
            function updateTotal() {
                updatePeopleHint();
                if (!selectedBoat) return;

                if (selectedBoat.price == null) {
                    document.getElementById("total-price").textContent = "Price on request";
                    return;
                }

                const peopleCount = parseInt(document.getElementById("people-count").value) || 1;
                document.querySelectorAll(".addon-people-count").forEach((input) => {
                    input.max = peopleCount;
                    if (parseInt(input.value) > peopleCount) input.value = peopleCount;
                });
                let total = Number(selectedBoat.price); // for the whole boat, however many guests

                document.querySelectorAll(".addon-checkbox:checked").forEach((checkbox) => {
                    const price = parseFloat(checkbox.dataset.price);
                    const type = checkbox.dataset.type;

                    if (type === "per_person") {
                        const addonPeople = parseInt(checkbox.closest(".addon-item").querySelector(".addon-people-count")?.value) || 1;
                        total += price * addonPeople;
                    } else if (type === "per_boat") {
                        total += price;
                    }
                });

                document.getElementById("total-price").textContent = `Total: ${total} EGP`;
            }

            document.getElementById("booking-form").addEventListener("click", (e) => {
                const step = e.target.closest("[data-step]");
                if (!step) return;
                e.preventDefault();
                const input = step.parentElement.querySelector("input");
                const next = (parseInt(input.value) || 1) + Number(step.dataset.step);
                input.value = Math.min(Number(input.max) || 99, Math.max(1, next));
                input.dispatchEvent(new Event("input", { bubbles: true }));
            });

            document.getElementById("booking-form").addEventListener("input", (e) => {
                if (e.target.id === "people-count" || e.target.classList.contains("addon-people-count")) updateTotal();
                // Once a marked field is being corrected, its message has done its job.
                if (e.target.matches("[aria-invalid], .consent input")) say("");
                updateSteps();
            });
            document.getElementById("booking-form").addEventListener("change", (e) => {
                if (e.target.classList.contains("addon-checkbox")) {
                    const addonPeopleInput = e.target.closest(".addon-item").querySelector(".addon-people-count");
                    if (addonPeopleInput) addonPeopleInput.disabled = !e.target.checked;
                    updateTotal();
                }
            });

            // One place for every message about the form, read out by screen readers.
            // The field that needs attention is marked and gets the keyboard focus, with
            // the message right under it. Other messages sit under the button.
            function say(text, field, done = false) {
                const status = document.getElementById("booking-status");
                const place = field?.closest("#schedule-select-container, .selected-boat-box, .people-field, #booking-form label") || document.getElementById("book-btn");
                if (place.nextElementSibling !== status) place.after(status);
                status.textContent = text;
                status.classList.toggle("is-success", done);
                document.querySelectorAll("#booking-form [aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
                if (!field) return;
                if (field.matches("input")) field.setAttribute("aria-invalid", "true");
                field.focus();
            }

            let sending = false;
            document.getElementById("booking-form").addEventListener("submit", async (event) => {
                event.preventDefault();
                if (sending) return;
                say("");

                if (!selectedBoat) {
                    say("Choose a boat first. Tap Choose boat, then the button under the boat you like.", document.getElementById("change-boat"));
                    return;
                }

                if (selectedBoat.price == null) {
                    // No price saved for this boat on this trip: the guest asks for it, nothing is booked.
                    const guestName = document.getElementById("customer-name").value.trim();
                    const extras = [...document.querySelectorAll(".addon-checkbox:checked")]
                        .map((checkbox) => checkbox.closest(".addon-item").querySelector(".addon-name").textContent.trim());
                    const question = [
                        "Hello, I would like to know the price of this trip:",
                        "",
                        guestName ? `Name: ${guestName}` : "",
                        `Trip: ${trip.name}`,
                        `Boat: ${selectedBoat.boatName}`,
                        selectedScheduleSlot ? `Date: ${selectedScheduleSlot.date}` : "",
                        `Number of people: ${parseInt(document.getElementById("people-count").value) || 1}`,
                        extras.length ? `Add-ons: ${extras.join(", ")}` : ""
                    ].filter((line, i) => line || i === 1).join("\n");
                    window.open(`https://wa.me/201272735606?text=${encodeURIComponent(question)}`, "_blank", "noopener");
                    return;
                }

                // In the order the form is read, so the first problem is the first one shown.
                if (!selectedScheduleSlot) {
                    const day = document.querySelector(".trip-date-slot.selected, .trip-date-slot:not(:disabled):not(.empty)");
                    say(document.querySelector(".trip-date-slot.selected") ? "Now choose one of the times for this date." : "Choose a date in the calendar. Dark dates are open.", day || document.getElementById("next-month"));
                    return;
                }

                const peopleInput = document.getElementById("people-count");
                const mostPeople = Number(selectedBoat.capacity) || Infinity;
                if (!(parseInt(peopleInput.value) >= 1) || parseInt(peopleInput.value) > mostPeople) {
                    say(parseInt(peopleInput.value) > mostPeople
                        ? `${selectedBoat.boatName} takes up to ${mostPeople} guests. Lower the number, or choose a bigger boat.`
                        : "Enter how many people are coming, 1 or more.", peopleInput);
                    return;
                }

                const customerName = document.getElementById("customer-name").value.trim();

                if (!customerName) {
                    say("Enter your name so we know who the booking is for.", document.getElementById("customer-name"));
                    return;
                }

                const phoneInput = document.getElementById("customer-phone");
                const customerPhone = cleanPhone(phoneInput.value);

                if (!customerPhone) {
                    say(phoneInput.value.trim()
                        ? "This WhatsApp number does not look complete. Egyptian mobiles have 11 digits, like 0100 123 4567. For other countries, start with the country code, like +44."
                        : "Enter your WhatsApp number so we can confirm your booking.", phoneInput);
                    return;
                }

                const peopleCount = parseInt(document.getElementById("people-count").value) || 1;
                let total = Number(selectedBoat.price); // for the whole boat, however many guests

                let selectedAddons = [];
                document.querySelectorAll(".addon-checkbox:checked").forEach((checkbox) => {
                    const price = parseFloat(checkbox.dataset.price);
                    const type = checkbox.dataset.type;
                    const addonItem = checkbox.closest(".addon-item");
                    const addonName = addonItem.querySelector(".addon-name").textContent.trim();
                    const addonPeople = type === "per_person"
                        ? Math.min(peopleCount, Math.max(1, parseInt(addonItem.querySelector(".addon-people-count")?.value) || 1))
                        : null;

                    if (type === "per_person") {
                        total += price * addonPeople;
                    } else if (type === "per_boat") {
                        total += price;
                    }

                    selectedAddons.push({
                        name: addonName,
                        price,
                        type,
                        peopleCount: addonPeople,
                        total: type === "per_person" ? price * addonPeople : price
                    });
                });

                let scheduleText = "Not specified";
                let captainName = "Not assigned";
                const unticked = ["consent-terms", "consent-privacy"].map((id) => document.getElementById(id)).find((box) => !box.checked);
                if (unticked) {
                    say(unticked.id === "consent-terms" ? "Tick this box to accept the terms. We cannot take a booking without it." : "Tick this box so we may use your name and number to arrange the trip.", unticked);
                    return;
                }

                const bookButton = document.getElementById("book-btn");
                const release = () => { sending = false; bookButton.textContent = "Send booking request"; bookButton.removeAttribute("aria-busy"); };
                sending = true;
                bookButton.textContent = "Sending...";
                bookButton.setAttribute("aria-busy", "true");

                const selectedSlot = selectedScheduleSlot;
                const selectedBoatId = getBoatId(selectedBoat);
                const slotKey = getSlotKey(selectedSlot, selectedBoatId);
                const bookedSlotKeys = await getBookedSlotKeys(selectedBoatId);

                const alreadyTaken = async () => {
                    release();
                    selectedScheduleSlot = null;
                    await renderBookingCalendar();
                    updateSteps();
                    say("Someone has just booked this time. Choose another one and send again; your details are still filled in.", document.querySelector(".trip-date-slot:not(:disabled):not(.empty)"));
                };

                if (bookedSlotKeys.has(slotKey)) {
                    await alreadyTaken();
                    return;
                }

                scheduleText = selectedSlot.date;
                captainName = selectedSlot.captainName || "Not assigned";

                try {
                    const currentUser = auth.currentUser;

                    const bookingRef = doc(collection(db, "bookings"));
                    const booking = {
                        customerName: customerName,
                        customerPhone: customerPhone,
                        customerUid: currentUser ? currentUser.uid : null,
                        tripId: tripId,
                        tripName: trip.name,
                        boatId: selectedBoatId,
                        boatName: selectedBoat.boatName,
                        captainName: captainName,
                        slotKey: slotKey,
                        tripDate: selectedSlot.date,
                        startTime: selectedSlot.startTime || "",
                        endTime: selectedSlot.endTime || "",
                        peopleCount: peopleCount,
                        addons: selectedAddons,
                        scheduleText: scheduleText,
                        totalPrice: total,
                        cost: 0,
                        status: "pending",
                        bookingSource: "AQUAVIDA",
                        consent: consentRecord(),
                        createdAt: new Date().toISOString()
                    };

                    // The booking and the public marker that shows its date as taken are
                    // saved together or not at all, so two guests cannot get the same one.
                    const together = writeBatch(db);
                    together.set(bookingRef, booking);
                    together.set(doc(db, "bookedSlots", slotKey), {
                        tripId: tripId,
                        boatId: selectedBoatId,
                        date: booking.tripDate,
                        startTime: booking.startTime,
                        endTime: booking.endTime,
                        status: "pending",
                        bookingId: bookingRef.id,
                        createdAt: booking.createdAt
                    });

                    try {
                        await together.commit();
                    } catch (refused) {
                        if (refused.code !== "permission-denied") throw refused;
                        if ((await getBookedSlotKeys(selectedBoatId)).has(slotKey)) {
                            await alreadyTaken();
                            return;
                        }
                        // The database still has older rules that do not allow markers.
                        await setDoc(bookingRef, booking);
                    }
                } catch (error) {
                    console.error("Error saving booking:", error);
                    release();
                    say("Your booking was not saved. Check your internet connection and press the button again; your details are still filled in. Or message us on WhatsApp: 0127 273 5606.");
                    return;
                }

                const whatsappNumber = "201272735606";

                let message = `Hello, I would like to book the following trip:\n\n`;
                message += `Name: ${customerName}\n`;
                message += `WhatsApp: ${customerPhone}\n`;
                message += `Trip: ${trip.name}\n`;
                message += `Boat: ${selectedBoat.boatName}\n`;
                message += `Date: ${scheduleText}\n`;
                message += `Number of people: ${peopleCount}\n`;

                if (selectedAddons.length > 0) {
                    message += `Add-ons: ${selectedAddons.map((addon) => `${addon.name}${addon.peopleCount ? ` (${addon.peopleCount} people)` : ""}`).join(", ")}\n`;
                }

                message += `Total Price: ${total} EGP\n\n`;
                message += `Please confirm my booking.`;

                const encodedMessage = encodeURIComponent(message);
                const whatsappURL = `https://wa.me/${whatsappNumber}?text=${encodedMessage}`;

                release();
                say("Your request is saved. Send the message in WhatsApp so we can confirm it. ", null, true);
                document.getElementById("booking-status").insertAdjacentHTML("beforeend", `<a href="${whatsappURL}" target="_blank" rel="noopener">WhatsApp did not open? Open it here.</a>`);
                window.open(whatsappURL, "_blank", "noopener");
            });

        } else {
            tripInfo.innerHTML = noTrip("This trip is no longer listed", "It may have been renamed or removed.");
        }
    } catch (error) {
        console.error("Error loading trip:", error);
        tripInfo.innerHTML = `<div class="notice"><p><strong>This trip did not load.</strong> Check your internet connection, then try again. If it keeps happening, <a href="https://wa.me/201272735606" target="_blank" rel="noopener">message us on WhatsApp</a>.</p><button type="button" class="pill" data-reload>Try again</button></div>`;
    }
}

function noTrip(title, text) {
    return `<div class="notice"><h1>${title}</h1><p>${text} Our other trips are all on one page.</p><a class="pill" href="trips.html">See all trips</a></div>`;
}

// A number with a minus and a plus beside it, so nobody has to type on a phone.
function stepper(inputAttributes) {
    return `<span class="stepper"><button type="button" data-step="-1" aria-label="One fewer">&minus;</button><input ${inputAttributes}><button type="button" data-step="1" aria-label="One more">+</button></span>`;
}

function goTo(selector) {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.querySelector(selector).scrollIntoView({ behavior: calm ? "auto" : "smooth" });
}

function updateBookingAccountHint() {
    const hint = document.getElementById("booking-account-hint");
    const nameInput = document.getElementById("customer-name");
    if (!hint) return;

    const user = auth.currentUser;

    if (user) {
        if (nameInput && !nameInput.value.trim() && user.displayName) {
            nameInput.value = user.displayName;
        }
        hint.innerHTML = `Signed in as ${escapeText(user.email || "")} &middot; this trip will appear in <a href="account.html">My Account</a>.`;
        return;
    }

    hint.innerHTML = `<a href="account.html">Sign in or create an account</a> to keep this trip in My Account.`;
}

// One large photo that leads on to the next trip in the list.
async function showNextTrip() {
    try {
        const trips = (await getDocs(collection(db, "trips"))).docs;
        const here = trips.findIndex((item) => item.id === tripId);
        const next = trips[(here + 1) % trips.length];
        if (!next || next.id === tripId) return;

        const trip = next.data();
        const src = normalizeImageSource(trip.background || trip.gallery?.[0]?.image || trip.gallery?.[0] || trip.boatOptions?.[0]?.images?.[0]);
        const card = cardFor(next.id, trip);
        const cover = card.cover || src;
        tripInfo.insertAdjacentHTML("beforeend", `
            <a class="next-trip" href="trips-details.html?id=${encodeURIComponent(next.id)}">
                <span class="ph"><img src="${escapeText(best(cover))}" alt=""${card.at ? ` style="object-position:${card.at}"` : ""} loading="lazy" decoding="async"${responsiveAttrs(cover, "(max-width: 900px) 150vw, 100vw")}></span>
                <span class="next-text"><span>Next trip</span><strong>${escapeText(storyFor(next.id, trip, []).title)}</strong></span>
            </a>
        `);
    } catch (error) {
        console.warn("Could not load the next trip.", error);
    }
}

function escapeText(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "\"": "&quot;",
        "'": "&#39;"
    }[character]));
}

onAuthStateChanged(auth, () => {
    updateBookingAccountHint();
});

