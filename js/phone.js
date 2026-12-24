/* Turns whatever a guest types into one clean number, like +201272735606.
   Egyptian mobiles work as people write them here; any other number needs its
   country code. Returns "" when the number cannot be right. */
export function cleanPhone(value) {
    let text = String(value || "")
        .replace(/[\u0660-\u0669]/g, (d) => d.charCodeAt(0) - 0x0660)
        .replace(/[\u06F0-\u06F9]/g, (d) => d.charCodeAt(0) - 0x06F0)
        .replace(/\(0\)/g, "")
        .trim();
    if (/[^\d\s+().\-\/\u200e\u200f\u202a-\u202e\u2066-\u2069]/.test(text)) return "";

    let digits = text.replace(/\D/g, "");
    const international = text.includes("+") || digits.startsWith("00");
    digits = digits.replace(/^00/, "");

    if (!international) {
        if (/^01[0125]\d{8}$/.test(digits)) return `+2${digits}`;
        if (/^1[0125]\d{8}$/.test(digits)) return `+20${digits}`;
        // Without a + it can only be a full number if it is long and has no leading 0.
        if (digits.startsWith("0") || digits.length < 11) return "";
    }

    digits = digits.replace(/^200(?=1)/, "20");
    if (digits.startsWith("20")) return /^201[0125]\d{8}$/.test(digits) ? `+${digits}` : "";
    return /^[1-9]\d{9,14}$/.test(digits) ? `+${digits}` : "";
}
