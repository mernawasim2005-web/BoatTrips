// What each general photo shows, for people who cannot see it.
// Boat photos are described by the boat's name where they are used.
const ALT = {
    snorkeling: "Reef fish over coral in shallow water",
    diving: "Diver beside a coral reef among orange fish",
    dolphin_house: "Three dolphins leaping at sunset",
    white_island: "White sandbank and turquoise shallows from above",
    fishing_trip: "Fishing rod over the side of a boat, with the sun low over the sea",
    sunset_trip: "Sun setting over the sea, seen past a boat railing",
    sunset_1: "Sunset seen past the wheel of a boat",
    sunset_2: "Low sun over calm water",
    sunset_3: "Spray beside a boat at dusk",
    ourfleet_pic: "A boat cutting through deep blue water, seen from above",
    boat1: "A boat with a blue canopy on turquoise water"
};

export function altFor(path, fallback = "") {
    const name = String(path || "").split("?")[0].split(/[\\/]/).pop().toLowerCase()
        .replace(/\.\w+$/, "").replace(/-(400|800|900|1200)$/, "");
    return Object.hasOwn(ALT, name) ? ALT[name] : fallback;
}
