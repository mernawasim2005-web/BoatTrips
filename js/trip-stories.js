// The words and photo order for each trip page, told like a case study:
// one line, the idea, then the day in pictures.
//
// The dashboard stays in charge. A story is only used while the trip's gallery
// is still the one it was written for ("was" holds how each caption began), and
// a short title only while the trip keeps its old name. Change either in the
// dashboard and the page shows the dashboard's version.
//
// Photos: { src, wide, label, text }. Leave label and text out for no caption.
// boat("id") gives a boat's current name and guest limit.

const BOAT_1 = "60KOn42jCI9XpjgplSdZ";
const VIGA = "LAS9gQfqJdabGxJTmVF7";
const BOAT_3 = "AlkRVafYYm5f7eu1cqrY";
const BOAT_4 = "nUKZ7t3bsD50PCSU8652";
const TALAH = "YZq2tX6lgKyxFODrHXIf";
const ALIA = "wBlLojeV8Z9vFW20WlTM";

const STORIES = {
    // White Island
    bqaOk5yTJHpBYngbUC1d: {
        name: "Snorkeling / White island Trip",
        was: ["🌊 Snorkeling Adventure", "🤿 Discover the Red Sea", "🐬 Dolphin House"],
        title: "White Island",
        then: "boat1_2.jpeg",
        hours: 4,
        line: "Four hours of clear shallows and white sand.",
        idea: "We go for the water: pale, shallow and easy to swim in. There is time to snorkel, time to do nothing, and a look for dolphins along the way.",
        shots: (boat) => [
            { src: "boat1_2.jpeg", wide: true, ...boat(BOAT_1) },
            { src: "snorkeling.jpeg", label: "Snorkeling", text: "Part of the trip, not an extra." },
            { src: "boat1_4.jpeg" }
        ]
    },
    // Fishing
    "5NJtAQJBb70e7jGZHBr3": {
        name: "Fishing Trip",
        was: [],
        title: "Fishing",
        then: "boat2_2.jpeg",
        hours: 6,
        cover: { was: "fishing_trip", now: "boat2_1.jpeg", at: "50% 100%" },
        line: "Six hours on open water with a line down.",
        idea: "Six hours is long enough to find a good spot and stay there. Bait, line and weights are included, so there is less to pack.",
        included: "Bait, line and weights",
        shots: (boat) => [
            { src: "boat2_2.jpeg", wide: true, ...boat(VIGA) },
            { src: "ourfleet_pic.jpeg" },
            { src: "boat4_1.jpeg", ...boat(BOAT_4) }
        ]
    },
    // Sunset
    IYmGSTzFiECnJjbFY9PP: {
        name: "Sunset Trip",
        was: ["Prime viewing position", "Calm evening waters", "The wind takes over"],
        title: "Sunset",
        film: { src: "trips-waves-video.mp4", still: "images/trips-poster.jpg" },
        hours: 2,
        cover: { was: "sunset_trip", now: "sunset_2.jpeg", card: "sunset_1.jpeg" },
        line: "Two hours on calm evening water.",
        idea: "One plan, and nothing else on it: leave before the light turns, find open water, and watch the sun go down from the deck.",
        shots: (boat) => [
            { src: "sunset_1.jpeg", ...boat(TALAH) },
            { src: "sunset_3.jpeg" },
            { src: "alia4.jpeg", wide: true, ...boat(ALIA) }
        ]
    },
    // Transportation
    wuLojLPAzNthJj8xcrP8: {
        name: "Transportation Trip",
        was: [],
        title: "Transportation",
        then: "boat3_1.jpeg",
        hours: 6,
        cover: { was: "", now: "prince1_4.jpeg", at: "50% 20%" },
        line: "Six hours with a boat and crew.",
        idea: "For getting somewhere by sea, rather than sightseeing on it. Choose a boat and a date, and we will confirm the details with you.",
        shots: (boat) => [
            { src: "boat3_1.jpeg", wide: true, ...boat(BOAT_3) },
            { src: "boat1_3.jpeg", ...boat(BOAT_1) },
            { src: "boat4_2.jpeg", ...boat(BOAT_4) }
        ]
    }
};

const same = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();

const stem = (path) => String(path || "").split(/[\\/]/).pop().toLowerCase().replace(/(-\d+)?\.\w+$/, "");
const hoursOf = (trip) => parseFloat(trip.duration) || 0;

// Short title, one line and cover photo for a trip in a list. The cover is one
// of our own photos, used only while the dashboard still has the old stock one.
export function cardFor(id, trip) {
    const story = Object.hasOwn(STORIES, id) ? STORIES[id] : null;
    const ours = story?.cover && stem(trip.background) === story.cover.was ? story.cover : null;
    return {
        title: story && same(trip.name, story.name) ? story.title : trip.name,
        line: story && same(trip.name, story.name) && hoursOf(trip) === story.hours ? story.line : "",
        cover: ours ? ours.now : "",
        card: ours ? ours.card || ours.now : "",
        then: story && same(trip.name, story.name) ? story.then || "" : "", // second photo in the opening on Home
        film: ours && story.film ? story.film.src : "",
        still: ours && story.film ? story.film.still : "",
        at: ours?.at || "" // which part of the cover stays in view behind a title
    };
}

// "two to six hours", from the trips themselves. Empty if any trip has no length in hours.
export function tripRange(trips) {
    const words = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
    const all = trips.map((trip) => (/hour/i.test(trip.duration || "") ? hoursOf(trip) : 0));
    if (!all.length || all.some((n) => !n)) return "";
    const [low, high] = [Math.min(...all), Math.max(...all)];
    const say = (n) => words[n] || String(n);
    return low === high ? `${say(low)} hours` : `${say(low)} to ${say(high)} hours`;
}

// The story for one trip: ours when it still fits, otherwise built from the
// trip's own gallery and description.
export function storyFor(id, trip, gallery, boats) {
    const story = Object.hasOwn(STORIES, id) ? STORIES[id] : null;
    const fits = story && gallery.length === story.was.length
        && story.was.every((start, i) => String(gallery[i].caption || "").trim().startsWith(start));

    if (!fits) {
        return {
            title: story && same(trip.name, story.name) ? story.title : trip.name,
            line: "",
            idea: trip.description || "",
            shots: gallery.map((item, i) => ({ src: item.image, wide: i % 3 === 0, text: item.caption }))
        };
    }

    const boat = (boatId) => {
        const found = boats.find((b) => b.boatId === boatId);
        if (!found) return {};
        return { label: found.boatName, text: found.capacity ? `Takes up to ${found.capacity} guests.` : "" };
    };
    return { ...story, title: same(trip.name, story.name) ? story.title : trip.name, shots: story.shots(boat) };
}

// Paid extras with a photo, priced from the trip itself so they never go stale.
export function extrasFor(addons) {
    return addons.filter((a) => a.image).map((a) => {
        const name = String(a.name || "").trim();
        const price = Number(a.price);
        const cost = price > 0
            ? `Optional, ${price.toLocaleString("en")} EGP per ${a.type === "per_person" ? "person" : "boat"}.`
            : "Optional, at no extra charge.";
        const dolphins = /dolphin/i.test(name);
        return {
            src: a.image,
            label: /^dolphin house$/i.test(name) ? "Dolphin House" : name.charAt(0).toUpperCase() + name.slice(1).toLowerCase(),
            text: dolphins ? `${cost} Sightings are never guaranteed.` : cost
        };
    });
}
