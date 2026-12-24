// One true line about each boat, and the photo that shows it.
//
// Every note only says what can be seen in that photo. It is used while the
// boat still has the photo in the dashboard. Replace the photo there and the
// page falls back to the boat's first photo, with no note.
const NOTES = {
    "60KOn42jCI9XpjgplSdZ": { photo: "boat1_3.jpeg", note: "A blue canopy over the wheel, and a round table to sit at." }, // Boat 1
    AlkRVafYYm5f7eu1cqrY: { photo: "boat3_1.jpeg", note: "A yacht with a shaded front deck." }, // Boat 3
    LAS9gQfqJdabGxJTmVF7: { photo: "boat2_3.jpeg", note: "Orange quilted seats, looking out over the back." }, // Viga
    YZq2tX6lgKyxFODrHXIf: { photo: "talah1.jpeg", note: "A small speedboat with a turquoise stripe." }, // TALAH
    bwOgtKq0dXTXUy8nH4M8: { photo: "prince1_2.jpeg", note: "A wooden saloon with a red flowered carpet." }, // Prince 1
    nUKZ7t3bsD50PCSU8652: { photo: "boat4_1.jpeg", note: "Turquoise cushions under a wide canopy." }, // Boat 4
    oxX9ZRzWCnjH79pH8Ubx: { photo: "boat6.2.jpeg", note: "Open all round, with a roof over the wheel." }, // Boat 6
    wBlLojeV8Z9vFW20WlTM: { photo: "alia4.jpeg", note: "A long top deck with benches, tables and slatted shade." } // ALIA
};

const file = (path) => String(path || "").split(/[\\/]/).pop().toLowerCase();

export function noteFor(id, boat) {
    const images = Array.isArray(boat.images) && boat.images.length ? boat.images : [boat.image].filter(Boolean);
    const known = Object.hasOwn(NOTES, id) ? NOTES[id] : null;
    const match = known && images.find((image) => file(image) === known.photo);
    return match ? { photo: match, note: known.note } : { photo: images[0] || "", note: "" };
}

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
    "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];

// 8 becomes "eight". Larger numbers stay as figures.
export const inWords = (n) => WORDS[n] || String(n);
export const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
