import { collection, getDocs } 
    from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";

import { db } from "./firebase.js";
import { best, responsiveAttrs } from "./js/img-srcset.js";
import { noteFor, inOrder, inWords, capital } from "./js/boat-notes.js?v=2";

const fleetContainer = document.getElementById("fleet-container");
const standaloneBoatsPage = fleetContainer?.dataset.standalone === "true";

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
    // If not starting with images/ and it's a relative filename without folder
    if (!str.includes("/") && !str.includes("\\")) {
        return str;
    }
    return str;
}

try {
    const snapshot = await getDocs(collection(db, "boats"));

    const activeBoats = [];
    snapshot.forEach((docSnap) => {
        const boat = docSnap.data();
        if (boat.status !== "out_of_service") {
            activeBoats.push({
                id: docSnap.id,
                ...boat
            });
        }
    });

    if (activeBoats.length === 0) {
        fleetContainer.innerHTML = `
            <div class="fleet-empty-state">
                <p>No boats are currently available to show. Please check back soon or contact technical support.</p>
            </div>
        `;
    } else {
        const sizes = activeBoats.map((boat) => Number(boat.capacity)).filter((n) => n > 0);
        const line = document.getElementById("fleet-line");
        if (line && sizes.length) {
            const [low, high] = [Math.min(...sizes), Math.max(...sizes)];
            line.textContent = `${capital(inWords(activeBoats.length))} ${activeBoats.length === 1 ? "boat" : "boats"}, for ${low === high ? `up to ${inWords(high)} people` : `${inWords(low)} people or ${inWords(high)}`}`;
        }
        fleetContainer.innerHTML = activeBoats.map((boat, boatIndex) => {
            let images = [];
            if (Array.isArray(boat.images) && boat.images.length > 0) {
                images = boat.images.map(normalizeImage);
            } else if (boat.image) {
                images = [normalizeImage(boat.image)];
            } else {
                images = ["images/boat1.jpeg"];
            }

            images = inOrder(boat.id, boat, images);

            const imagesHTML = images.map((img, i) => `
                <img src="${best(img)}"${responsiveAttrs(img, "(max-width: 900px) 300vw, 48vw")} alt="${escapeHtml(boat.name)}" loading="lazy" decoding="async"
                     class="fleet-slide ${i === 0 ? "active" : ""}" 
                     data-boat="${boatIndex}" data-index="${i}"
                     onerror="this.onerror=null;this.removeAttribute('srcset');this.src='images/photo-soon.svg';">
            `).join("");

            const specs = [
                                boat.length ? `Length ${escapeHtml(boat.length)}` : "",
                boat.engine ? `Engine ${escapeHtml(boat.engine)}` : "",
                boat.year ? `Year ${escapeHtml(boat.year)}` : ""
            ].filter(Boolean);

            const specsHTML = specs.length
                ? `<div class="fleet-specs">${specs.map((spec) => `<span>${spec}</span>`).join("")}</div>`
                : "";

            const descriptionText = boat.description && boat.description.trim() 
                ? escapeHtml(boat.description) 
                : escapeHtml(noteFor(boat.id, boat).note);

            return `
                <div class="fleet-card modern-fleet-card" data-boat-id="${boat.id}" data-guests="${Number(boat.capacity) || ""}">
                    <div class="fleet-card-header">
                        <h3 class="fleet-card-title">${escapeHtml(boat.name || "Red Sea Boat")}</h3>
                        <span class="fleet-capacity-pill">${boat.capacity ? `Up to ${boat.capacity} guests` : "Private"}</span>
                    </div>
                    <div class="fleet-image">
                        ${imagesHTML}
                        ${images.length > 1 ? `
                            <button class="fleet-nav fleet-prev" data-boat="${boatIndex}" aria-label="Previous photo">&larr;</button>
                            <button class="fleet-nav fleet-next" data-boat="${boatIndex}" aria-label="Next photo">&rarr;</button>
                            <div class="fleet-slide-indicator">
                                <span class="active-slide-num">1</span> / ${images.length}
                            </div>
                        ` : ""}
                        <span class="fleet-status-badge">Available for Charter</span>
                    </div>

                    <div class="fleet-card-body">
                        ${descriptionText ? `<p class="fleet-card-desc">${descriptionText}</p>` : ""}

                        ${specsHTML}

                        

                        ${standaloneBoatsPage ? "" : `<div class="fleet-card-actions">
                            <a href="boat-details.html?id=${boat.id}" class="book-btn fleet-view-btn">
                                View boat
                            </a>
                        </div>`}
                    </div>
                </div>
            `;
        }).join("");

        // Show only the boats that fit the group. Groups come from the boats themselves.
        const filter = document.getElementById("fleet-filter");
        const groups = [["All boats", 0, Infinity], ["Up to 6 guests", 1, 6], ["7 to 10", 7, 10], ["More than 10", 11, Infinity]]
            .filter(([, low, high]) => !low || sizes.some((n) => n >= low && n <= high));
        if (filter && groups.length > 2) {
            filter.innerHTML = groups.map(([label], i) => `<label><input type="radio" name="guests" value="${i}"${i ? "" : " checked"}>${label}</label>`).join("");
            filter.hidden = false;
            filter.addEventListener("change", (e) => {
                const [, low, high] = groups[Number(e.target.value)];
                fleetContainer.querySelectorAll(".fleet-card").forEach((card) => {
                    const guests = Number(card.dataset.guests) || 0;
                    card.hidden = !!low && !(guests >= low && guests <= high);
                    card.classList.remove("ease-in");
                });
            });
        }

        // Slideshow logic
        document.querySelectorAll(".fleet-nav").forEach((btn) => {
            btn.addEventListener("click", (e) => {
                e.stopPropagation();
                const boatIndex = btn.dataset.boat;
                const slides = document.querySelectorAll(`.fleet-slide[data-boat="${boatIndex}"]`);
                const card = btn.closest(".fleet-card");
                const indicator = card ? card.querySelector(".active-slide-num") : null;
                
                let activeIndex = [...slides].findIndex((s) => s.classList.contains("active"));
                if (activeIndex === -1) activeIndex = 0;

                slides[activeIndex].classList.remove("active");

                if (btn.classList.contains("fleet-next")) {
                    activeIndex = (activeIndex + 1) % slides.length;
                } else {
                    activeIndex = (activeIndex - 1 + slides.length) % slides.length;
                }

                slides[activeIndex].classList.add("active");
                if (indicator) {
                    indicator.textContent = activeIndex + 1;
                }
            });
        });
    }

    fleetContainer.classList.add("is-loaded");
    fleetContainer.setAttribute("aria-busy", "false");

} catch (error) {
    console.error("Error loading fleet:", error);
    fleetContainer.innerHTML = "<p class='fleet-error'>Failed to load our fleet. Please try again later.</p>";
    fleetContainer.classList.add("is-loaded");
    fleetContainer.setAttribute("aria-busy", "false");
}