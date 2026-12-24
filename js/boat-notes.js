// One true line about each boat, and the photo that shows it.
//
// Every note only says what can be seen in that photo. It is used while the
// boat still has the photo in the dashboard. Replace the photo there and the
// page falls back to the boat's first photo, with no note.
const NOTES = {
    "60KOn42jCI9XpjgplSdZ": { photo: "boat1.jpeg", note: "Long and open, with a blue canopy over the wheel." }, // Boat 1
    AlkRVafYYm5f7eu1cqrY: { photo: "boat3_1.jpeg", note: "A yacht with a shaded front deck." }, // Boat 3
    LAS9gQfqJdabGxJTmVF7: { photo: "boat2_2.jpeg", note: "Open seating in burnt orange, under a cream canopy." }, // Viga
    YZq2tX6lgKyxFODrHXIf: { photo: "talah1.jpeg", note: "A small speedboat with a turquoise stripe." }, // TALAH
    bwOgtKq0dXTXUy8nH4M8: { photo: "prince1_1.jpeg", wide: "prince1_4.jpeg", note: "A yacht with a long saloon and a shaded top deck." }, // Prince 1
    nUKZ7t3bsD50PCSU8652: { photo: "boat4_1.jpeg", note: "Turquoise cushions under a wide canopy." }, // Boat 4
    oxX9ZRzWCnjH79pH8Ubx: { photo: "boat6.2.jpeg", note: "Open all round, with a roof over the wheel." }, // Boat 6
    wBlLojeV8Z9vFW20WlTM: { photo: "alia1.jpeg", wide: "alia4.jpeg", note: "A wide wooden deck at the back, and a shaded deck above." } // ALIA
};

const file = (path) => String(path || "").split(/[\\/]/).pop().toLowerCase();

export function noteFor(id, boat) {
    const images = Array.isArray(boat.images) && boat.images.length ? boat.images : [boat.image].filter(Boolean);
    const known = Object.hasOwn(NOTES, id) ? NOTES[id] : null;
    const match = known && images.find((image) => file(image) === known.photo);
    return match ? { photo: match, note: known.note } : { photo: images[0] || "", note: "" };
}

// Photos of the toilet are useful, but never the ones to open with.
export const isPractical = (path) => /^(alia5|boat1_5)\./.test(file(path));

// A boat's photos in the order to show them: its best one first,
// then the one to show full width, practical ones last.
export function inOrder(id, boat, images) {
    const first = file(noteFor(id, boat).photo);
    const wide = Object.hasOwn(NOTES, id) ? NOTES[id].wide : "";
    const place = (image) => (isPractical(image) ? 3 : file(image) === first ? 0 : file(image) === wide ? 1 : 2);
    return [...images].sort((a, b) => place(a) - place(b));
}

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
    "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];

// 8 becomes "eight". Larger numbers stay as figures.
export const inWords = (n) => WORDS[n] || String(n);
export const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
