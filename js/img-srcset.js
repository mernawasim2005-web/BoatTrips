// Every site photo has a high quality copy in photos/: a large one and a
// 900px one for phones. The database still stores the old file names
// ("boat1.jpeg"), so this looks up the better copy by name. Photos that are not
// listed here (new uploads, full web addresses) are used exactly as given.
const PHOTOS = {
    "alia1": 1404,
    "alia2": 2200,
    "alia3": 2200,
    "alia4": 2200,
    "alia5": 1500,
    "boat1": 2085,
    "boat1_2": 2114,
    "boat1_3": 2200,
    "boat1_4": 2200,
    "boat1_5": 1500,
    "boat2_1": 2200,
    "boat2_2": 2200,
    "boat2_3": 2200,
    "boat2_4": 1500,
    "boat3_1": 2200,
    "boat3_2": 1500,
    "boat3_3": 2200,
    "boat3_4": 1500,
    "boat4_1": 2200,
    "boat4_2": 2200,
    "boat4_3": 1500,
    "boat6.1": 1500,
    "boat6.2": 2200,
    "boat6.3": 1500,
    "diving": 1212,
    "dolphin_house": 2160,
    "fishing_trip": 2200,
    "george_owner": 1060,
    "ourfleet_pic": 1080,
    "pavly_owner": 2200,
    "prince1_1": 2200,
    "prince1_2": 2200,
    "prince1_3": 1500,
    "prince1_4": 1500,
    "snorkeling": 1324,
    "sunset_1": 1500,
    "sunset_2": 2200,
    "sunset_3": 1500,
    "sunset_trip": 1323,
    "talah1": 2200,
    "talah2": 2200,
    "talah3": 1500,
    "talah4": 2200,
    "talah5": 1500,
    "white_island": 1764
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

export function srcsetFor(path) {
    const k = key(path);
    return k ? `photos/${k}-900.webp 900w, photos/${k}.webp ${PHOTOS[k]}w` : "";
}

// Attribute string to splice into an <img>. Empty when there is nothing to add.
export function responsiveAttrs(path, sizes) {
    const srcset = srcsetFor(path);
    return srcset ? ` srcset="${srcset}" sizes="${sizes}"` : "";
}
