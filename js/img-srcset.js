// Every site photo has a high quality copy in photos/: a 4K one
// (at least 3840px on its long side), a medium one (-mid) and a 900px one for
// phones. The database still stores the old file names
// ("boat1.jpeg"), so this looks up the better copy by name. Photos that are not
// listed here (new uploads, full web addresses) are used exactly as given.
const PHOTOS = {
    "alia1": 2878,
    "alia2": 3840,
    "alia3": 3840,
    "alia4": 3840,
    "alia5": 2880,
    "boat1": 3840,
    "boat1_2": 3840,
    "boat1_3": 3840,
    "boat1_4": 3840,
    "boat1_5": 2558,
    "boat2_1": 3840,
    "boat2_2": 3840,
    "boat2_3": 3840,
    "boat2_4": 2880,
    "boat3_1": 3840,
    "boat3_2": 2880,
    "boat3_3": 3840,
    "boat3_4": 2880,
    "boat4_1": 3840,
    "boat4_2": 3840,
    "boat4_3": 2880,
    "boat6.1": 2880,
    "boat6.2": 3840,
    "boat6.3": 2880,
    "diving": 2154,
    "dolphin_house": 3840,
    "fishing_trip": 3840,
    "george_owner": 1766,
    "ourfleet_pic": 2160,
    "pavly_owner": 3840,
    "prince1_1": 3840,
    "prince1_2": 3840,
    "prince1_3": 2880,
    "prince1_4": 2880,
    "snorkeling": 2906,
    "sunset_1": 2268,
    "sunset_2": 3840,
    "sunset_3": 2268,
    "sunset_trip": 2880,
    "talah1": 3840,
    "talah2": 3840,
    "talah3": 2880,
    "talah4": 3840,
    "talah5": 2268,
    "white_island": 3840
};

function key(path) {
    const name = String(path || "").trim();
    if (/^(https?:|data:)/.test(name)) return "";
    const k = name.split("?")[0].split(/[\\/]/).pop().toLowerCase().replace(/\.(jpe?g|png|webp)$/, "").replace(/-(400|800|900|1200)$/, "");
    return Object.hasOwn(PHOTOS, k) ? k : "";
}

// The best file we have for a path.
export function best(path) {
    const k = key(path);
    return k ? `photos/${k}.webp` : path;
}

// Tall, narrow photos have a narrower medium copy.
const midWidth = (k) => (PHOTOS[k] > 2400 ? 2000 : 1500);

export function srcsetFor(path) {
    const k = key(path);
    return k ? `photos/${k}-900.webp 900w, photos/${k}-mid.webp ${midWidth(k)}w, photos/${k}.webp ${PHOTOS[k]}w` : "";
}

// Attribute string to splice into an <img>. Empty when there is nothing to add.
export function responsiveAttrs(path, sizes) {
    const srcset = srcsetFor(path);
    return srcset ? ` srcset="${srcset}" sizes="${sizes}"` : "";
}
