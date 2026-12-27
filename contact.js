const WHATSAPP_NUMBER = "201272735606";

const contactForm = document.getElementById("contact-form");
const contactName = document.getElementById("contact-name");
const contactSubject = document.getElementById("contact-subject");
const contactMessage = document.getElementById("contact-message");
const contactStatus = document.getElementById("contact-status");

function setContactStatus(text, state) {
    contactStatus.textContent = text;
    contactStatus.className = state ? `contact-status is-${state}` : "contact-status";
}

if (contactForm) {
    contactForm.addEventListener("submit", (event) => {
        event.preventDefault();

        const name = contactName.value.trim();
        const message = contactMessage.value.trim();

        if (!name || !message) {
            setContactStatus(name ? "Write your message first, for example the trip, the date and how many guests." : "Enter your name so we know who to answer.", "error");
            (name ? contactMessage : contactName).focus();
            return;
        }

        const subject = contactSubject.value;
        const text = [
            `New ${subject.toLowerCase()} message from the website`,
            "",
            `Name: ${name}`,
            "",
            message
        ].join("\n");

        setContactStatus("Opening WhatsApp with your message...", "success");
        const link = document.createElement("a");
        link.href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
        link.target = "_blank";
        link.rel = "noopener";
        link.textContent = "WhatsApp did not open? Open it here.";
        contactStatus.append(" ", link);
        window.open(link.href, "_blank", "noopener");
    });
}

const presetSubjects = {
    booking: "Trip booking",
    group: "Group or private charter",
    availability: "Boat availability"
};

const requestedSubject = new URLSearchParams(window.location.search).get("subject");
if (requestedSubject && presetSubjects[requestedSubject]) {
    contactSubject.value = presetSubjects[requestedSubject];
}
