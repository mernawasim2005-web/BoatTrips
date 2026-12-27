import { onAuthStateChanged, signOut }
from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import { best, responsiveAttrs } from "./js/img-srcset.js?v=2";

import { collection, getDocs, getDoc, deleteDoc, doc, addDoc, setDoc, updateDoc, deleteField, onSnapshot }
    from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

import { auth, db } from "./firebase.js?v=2";

const adminContent = document.getElementById("admin-content");
const logoutBtn = document.getElementById("logout-btn");

// Owner accounts allowed to open this dashboard.
// Add the owner login email here to lock the dashboard to you only.
const OWNER_EMAILS = ["boattrips.admin@gmail.com"];
const ADMIN_ACCESS_LOCKED = OWNER_EMAILS.length > 0;

let editingTripId = null;
let currentSchedule = [];
let editingBoatId = null;
let editingOperatorId = null;
let allCustomers = [];
let currentSection = "overview";
let editingExpenseId = null;
let currentAddons = [];
let currentBoatImages = [];
let currentBoatOptions = [];
let currentTripGallery = [];
let adminCalendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let adminCalendarBoatId = "";

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

function getOperatorStatus(value) {
    const status = String(value || "active").trim().toLowerCase();
    return ["active", "on_leave", "inactive"].includes(status) ? status : "active";
}

// Stored in every booking made on the website. Keep the value: older bookings use it.
const BOOKING_SOURCE_AQUAVIDA = "AQUAVIDA";
const BOOKING_SOURCE_OPERATOR = "OPERATOR";
const BOOKING_SOURCE_OPERATOR_PREFIX = "operator:";

function getBookingStatus(booking) {
    const status = String(booking.status || "pending").trim().toLowerCase();
    return ["pending", "confirmed", "cancelled"].includes(status) ? status : "pending";
}

function getBookingSource(booking) {
    return String(booking.bookingSource || "").trim().toUpperCase() === BOOKING_SOURCE_OPERATOR
        ? BOOKING_SOURCE_OPERATOR
        : BOOKING_SOURCE_AQUAVIDA;
}

function getBookingSourceLabel(booking) {
    return getBookingSource(booking) === BOOKING_SOURCE_OPERATOR
        ? (booking.sourceOperatorName || "Other operator")
        : "Bahara website";
}

function getBookingSourceSelectValue(booking) {
    return getBookingSource(booking) === BOOKING_SOURCE_OPERATOR
        ? `${BOOKING_SOURCE_OPERATOR_PREFIX}${booking.sourceOperatorId || ""}`
        : BOOKING_SOURCE_AQUAVIDA;
}

function formatScheduleText(slot) {
    return slot.date;
}

function isCancelledBooking(booking) {
    const status = String(booking.status || "").trim().toLowerCase();
    return status === "cancelled" || status === "canceled";
}

function isConfirmedBooking(booking) {
    return String(booking.status || "").trim().toLowerCase() === "confirmed";
}

function getBookingDate(value) {
    if (!value) return null;
    if (typeof value.toDate === "function") return value.toDate();
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

function extractMonthFromScheduleText(scheduleText) {
    if (!scheduleText) return null;
    const match = scheduleText.match(/^(\d{4})-(\d{2})-\d{2}/);
    return match ? `${match[1]}-${match[2]}` : null;
}

async function getActiveBookings() {
    const snapshot = await getDocs(collection(db, "bookings"));
    const bookings = [];
    snapshot.forEach((docSnap) => bookings.push(docSnap.data()));
    // Only active bookings should contribute to an upcoming trip's guest count.
    // Normalizing also covers older records saved as "Cancelled" or "canceled".
    return bookings.filter((booking) => !isCancelledBooking(booking));
}

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "owner-login.html";
        return;
    }

    if (!(await hasAdminAccess(user))) {
        try {
            await signOut(auth);
        } catch (error) {
            console.error("Sign out error:", error);
        }
        window.location.href = "owner-login.html?denied=1";
        return;
    }

    if (liveDataStarted) return;
    setupNav();
    startLiveData();
    showSection(sectionFromAddress());
});

async function hasAdminAccess(user) {
    const email = (user.email || "").toLowerCase();

    if (ADMIN_ACCESS_LOCKED) {
        return OWNER_EMAILS.map((ownerEmail) => ownerEmail.toLowerCase().trim()).includes(email);
    }

    // Not locked yet: only an "admins" document proves admin access.
    try {
        const adminSnap = await getDoc(doc(db, "admins", user.uid));
        const isAdmin = adminSnap.exists() && adminSnap.data().isAdmin === true;
        if (!isAdmin) showAdminAccessWarning();
    } catch (error) {
        console.warn("Admin access check failed:", error);
    }

    return true;
}

function showAdminAccessWarning() {
    if (ADMIN_ACCESS_LOCKED || document.querySelector(".admin-access-warning")) return;

    const warning = document.createElement("div");
    warning.className = "admin-access-warning";
    warning.textContent = "Dashboard is not locked to an owner account yet. Add your login email to OWNER_EMAILS in admin.js.";
    adminContent.parentElement.insertBefore(warning, adminContent);
}

logoutBtn.addEventListener("click", async (e) => {
    e.preventDefault();
    try {
        await signOut(auth);
        window.location.href = "owner-login.html";
    } catch (error) {
        console.error("Logout error:", error);
    }
});

function setupNav() {
    const menu = document.getElementById("admin-menu");
    const sidebar = document.querySelector(".admin-sidebar");
    const setMenu = (open) => {
        sidebar.classList.toggle("is-open", open);
        menu.setAttribute("aria-expanded", String(open));
        menu.textContent = open ? "Close" : "Menu";
    };
    menu.addEventListener("click", () => setMenu(!sidebar.classList.contains("is-open")));
    document.querySelectorAll(".admin-nav-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            setMenu(false);
            activeBookingView = "";
            activeBookingFlag = "";
            openBookings.clear();
            goToSection(btn.dataset.section);
        });
    });
    window.addEventListener("hashchange", () => showSection(sectionFromAddress()));
}

function showSection(section) {
    currentSection = section;
    document.querySelectorAll(".admin-nav-btn").forEach((btn) => {
        if (btn.dataset.section === section) btn.setAttribute("aria-current", "page");
        else btn.removeAttribute("aria-current");
    });

    if (section === "overview") renderOverview();
    if (section === "bookings") renderBookingsSection();
    if (section === "trips") renderTripsSection();
    if (section === "boats") renderBoatsSection();
    if (section === "operators") renderOperatorsSection();
    if (section === "customers") renderCustomersSection();
    if (section === "revenue") renderRevenueSection();
    if (section === "expenses") renderExpensesSection();
    window.scrollTo(0, 0);
}

// The section is kept in the address, so refresh and the back button work.
function sectionFromAddress() {
    const section = location.hash.slice(1);
    return document.querySelector(`.admin-nav-btn[data-section="${CSS.escape(section)}"]`) ? section : "overview";
}

function goToSection(section) {
    if (sectionFromAddress() === section && location.hash) showSection(section);
    else location.hash = section;
}


function renderExpensesSection() {
    adminContent.innerHTML = `
        <header class="page-head">
            <h1>Expenses</h1>
            <div class="acts">
                <label class="month-pick">Month <input type="month" id="expense-month-filter"></label>
                <button type="button" id="add-expense-btn" class="btn btn-main">Add expense</button>
            </div>
        </header>
        <div id="expense-form-container"></div>
        <div class="two">
            <section class="panel" id="net-profit-summary"></section>
            <section class="panel" id="expenses-summary"></section>
        </div>
        <section class="panel">
            <div class="panel-head"><h2>Expenses this month</h2></div>
            <div id="admin-expenses-list"><p class="quiet">Loading expenses...</p></div>
        </section>
    `;

    document.getElementById("expense-month-filter").value = dayFromToday(0).slice(0, 7);
    document.getElementById("expense-month-filter").addEventListener("change", () => {
        loadExpensesList();
        loadNetProfit();
    });
    document.getElementById("add-expense-btn").addEventListener("click", () => {
        editingExpenseId = null;
        showExpenseForm();
    });

    loadExpensesList();
    loadNetProfit();
}

/* ---------------- LIVE DATA ---------------- */

// Bookings, trips, boats, operators and customers stay in sync with the database,
// so a new booking appears here without refreshing the page.
const store = { bookings: null, trips: [], boats: [], operators: [], customers: [] };
let bookingsFailed = false;
let liveDataStarted = false;
let refreshQueued = false;

function startLiveData() {
    if (liveDataStarted) return;
    liveDataStarted = true;

    onSnapshot(collection(db, "bookings"), (snapshot) => {
        const known = store.bookings ? new Set(store.bookings.map((booking) => booking.id)) : null;
        store.bookings = snapshot.docs.map((docSnap) => ({ ...docSnap.data(), id: docSnap.id }));
        bookingsFailed = false;

        const fresh = known ? store.bookings.filter((booking) => !known.has(booking.id)) : [];
        if (fresh.length === 1) notify(`New booking from ${fresh[0].customerName || "a customer"}`, "ok");
        if (fresh.length > 1) notify(`${fresh.length} new bookings`, "ok");
        queueRefresh();
        // These two lists also show booking details, so redraw them once bookings have arrived.
        if (!known && currentSection === "boats") loadBoatsList();
        if (!known && currentSection === "customers") loadCustomersList();
    }, (error) => {
        console.error("Error loading bookings:", error);
        bookingsFailed = true;
        queueRefresh();
    });

    ["trips", "boats", "operators", "customers"].forEach((name) => {
        onSnapshot(collection(db, name), (snapshot) => {
            store[name] = snapshot.docs.map((docSnap) => ({ ...docSnap.data(), id: docSnap.id }));
            queueRefresh();
        }, (error) => console.error(`Error loading ${name}:`, error));
    });
}

function queueRefresh() {
    if (refreshQueued) return;
    refreshQueued = true;
    setTimeout(() => {
        refreshQueued = false;
        paintNavCount();
        if (currentSection === "overview") paintOverview();
        // Never redraw the list while a booking is being edited: it would lose the changes.
        if (currentSection === "bookings" && !document.querySelector(".bk-form[data-dirty]")) paintBookings();
    }, 30);
}

function paintNavCount() {
    const waiting = (store.bookings || []).filter((booking) => bookingView(booking) === "waiting").length;
    document.querySelectorAll(".waiting-count").forEach((badge) => {
        badge.textContent = waiting;
        badge.hidden = waiting === 0;
    });
    document.title = waiting ? `(${waiting}) Bahara Dashboard` : "Bahara Dashboard";
}

function notify(message, tone = "error") {
    const area = document.getElementById("toasts");
    const toast = document.createElement("p");
    toast.className = `toast toast-${tone}`;
    toast.textContent = message;
    area.append(toast);
    setTimeout(() => toast.remove(), 6000);
}

const LOAD_FAILED = (what) => `${what} did not load. Check your internet connection, then refresh the page.`;
const SAVE_FAILED = "Not saved. Check your internet connection and press the button again. What you typed is still here.";

// Shows that a button is working and stops a second press. Returns the undo.
function busy(button, label) {
    if (!button) return () => {};
    const before = button.textContent;
    button.disabled = true;
    button.textContent = label;
    return () => {
        button.disabled = false;
        button.textContent = before;
    };
}

// A message about one field: say it, then put the cursor there.
function askFor(fieldId, message) {
    notify(message);
    document.getElementById(fieldId)?.focus();
}

// Edit forms open above the list. Closing one goes back to the row you came from.
let listPlace = 0;

function openForm(container) {
    container.scrollIntoView({ behavior: "smooth", block: "start" });
}

function rememberPlace(container) {
    listPlace = Math.max(0, window.scrollY - container.offsetHeight);
}

function closeForm(container) {
    container.innerHTML = "";
    window.scrollTo({ top: listPlace, behavior: "instant" });
}

/* ---------------- BOOKING HELPERS ---------------- */

const STATUS_LABELS = { pending: "Waiting", confirmed: "Confirmed", cancelled: "Cancelled" };

function dayKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dayFromToday(days) {
    const date = new Date();
    return dayKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days));
}

// The day the trip takes place, as YYYY-MM-DD. Empty when no date was saved.
function bookingDay(booking) {
    const match = String(booking.tripDate || booking.scheduleText || "").match(/^\d{4}-\d{2}-\d{2}/);
    return match ? match[0] : "";
}

function formatDay(key, options = { weekday: "long", day: "numeric", month: "long" }) {
    if (!key) return "No date";
    return new Date(`${key}T00:00:00`).toLocaleDateString("en-GB", options);
}

function dayTitle(key) {
    if (key === dayFromToday(0)) return `Today, ${formatDay(key, { day: "numeric", month: "long" })}`;
    if (key === dayFromToday(1)) return `Tomorrow, ${formatDay(key, { day: "numeric", month: "long" })}`;
    return formatDay(key);
}

function money(value) {
    return `${Math.round(Number(value) || 0).toLocaleString("en-US")} EGP`;
}

function guests(value) {
    const count = Number(value) || 0;
    return `${count} guest${count === 1 ? "" : "s"}`;
}

function bookingTime(booking) {
    const start = String(booking.startTime || "");
    if (!start || /confirmed/i.test(start)) return "";
    const end = String(booking.endTime || "");
    return end && !/confirmed/i.test(end) ? `${start} - ${end}` : start;
}

function assigned(name) {
    const text = String(name || "").trim();
    return text && text.toLowerCase() !== "not assigned" ? text : "";
}

function statusOf(booking) {
    return isCancelledBooking(booking) ? "cancelled" : getBookingStatus(booking);
}

function statusTag(booking) {
    const status = statusOf(booking);
    return `<span class="tag tag-${status}">${STATUS_LABELS[status]}</span>`;
}

function bookingView(booking) {
    const status = statusOf(booking);
    if (status === "cancelled") return "cancelled";
    if (status === "pending") return "waiting";
    const day = bookingDay(booking);
    return day && day < dayFromToday(0) ? "past" : "upcoming";
}

function phoneDigits(phone) {
    let digits = String(phone || "").replace(/\D/g, "").replace(/^00/, "");
    if (/^01\d{9}$/.test(digits)) digits = `2${digits}`; // Egyptian mobile written locally
    return digits.length >= 10 ? digits : "";
}

function bookingContact(booking) {
    const profile = booking.customerUid ? store.customers.find((customer) => customer.id === booking.customerUid) : null;
    return {
        phone: booking.customerPhone || profile?.phone || "",
        email: booking.customerEmail || profile?.email || ""
    };
}

// A ready-written message to the customer, on WhatsApp when we have a number.
function messageLink(booking, className = "btn") {
    const { phone, email } = bookingContact(booking);
    const digits = phoneDigits(phone);
    if (!digits && !email) return "";

    const confirmed = statusOf(booking) === "confirmed";
    const text = [
        `Hello ${booking.customerName || ""},`.replace(" ,", ","),
        confirmed ? "Your Bahara booking is confirmed:" : "Thank you for your booking request with Bahara:",
        "",
        `Trip: ${booking.tripName || "-"}`,
        `Boat: ${assigned(booking.boatName) || "To be confirmed"}`,
        `Date: ${formatDay(bookingDay(booking), { weekday: "long", day: "numeric", month: "long", year: "numeric" })}`,
        `Time: ${bookingTime(booking) || "To be confirmed"}`,
        `Guests: ${Number(booking.peopleCount) || 0}`,
        `Total: ${money(booking.totalPrice)}`
    ].join("\n");
    const href = digits
        ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
        : `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent("Your Bahara booking")}&body=${encodeURIComponent(text)}`;
    return `<a class="${className}" href="${href}" target="_blank" rel="noopener">${digits ? "WhatsApp" : "Email"}</a>`;
}

// Upcoming days on which one boat has more than one booking at the same or an unknown time.
function findClashes() {
    const groups = {};
    (store.bookings || []).forEach((booking) => {
        const day = bookingDay(booking);
        const boat = assigned(booking.boatName);
        if (statusOf(booking) === "cancelled" || !boat || !day || day < dayFromToday(0)) return;
        (groups[`${day}|${boat.toLowerCase()}`] ||= []).push(booking);
    });
    return Object.values(groups).filter((group) => {
        if (group.length < 2) return false;
        const times = group.map(bookingTime);
        return times.some((time) => !time) || new Set(times).size < times.length;
    });
}

const BOOKING_FLAGS = {
    late: "Trip date has passed, never confirmed",
    clash: "Same boat booked twice on one day",
    captain: "Next 7 days, no captain",
    repair: "Boat is not in service",
    cost: "Finished trips with no cost entered"
};

function bookingsWithFlag(flag) {
    const bookings = store.bookings || [];
    const today = dayFromToday(0);
    if (flag === "late") return bookings.filter((b) => statusOf(b) === "pending" && bookingDay(b) && bookingDay(b) < today);
    if (flag === "clash") return findClashes().flat();
    if (flag === "captain") return bookings.filter((b) => statusOf(b) === "confirmed" && bookingDay(b) >= today && bookingDay(b) <= dayFromToday(7) && !assigned(b.captainName));
    if (flag === "repair") {
        const out = new Set(store.boats.filter((boat) => boat.status && boat.status !== "active").map((boat) => String(boat.name || "").trim().toLowerCase()));
        return bookings.filter((b) => statusOf(b) !== "cancelled" && bookingDay(b) >= today && out.has(String(b.boatName || "").trim().toLowerCase()));
    }
    if (flag === "cost") return bookings.filter((b) => bookingView(b) === "past" && !(Number(b.cost) > 0));
    return [];
}

/* ---------------- TODAY ---------------- */

function renderOverview() {
    adminContent.innerHTML = `
        <header class="page-head">
            <div>
                <h1>Today</h1>
                <p>${formatDay(dayFromToday(0), { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
            </div>
        </header>
        <div id="overview-body"><p class="quiet">Loading bookings...</p></div>
    `;
    paintOverview();
}

function paintOverview() {
    const body = document.getElementById("overview-body");
    if (!body) return;
    if (bookingsFailed) {
        body.innerHTML = `<p class="quiet">Bookings could not be loaded. Check your connection and refresh the page.</p>`;
        return;
    }
    if (!store.bookings) return;

    const today = dayFromToday(0);
    const nextWeek = dayFromToday(6);
    const active = store.bookings.filter((booking) => statusOf(booking) !== "cancelled");
    const confirmed = active.filter((booking) => statusOf(booking) === "confirmed");
    // Nearest trip first; requests whose date has already passed go last.
    const isLate = (booking) => Number(Boolean(bookingDay(booking)) && bookingDay(booking) < today);
    const waiting = active
        .filter((booking) => bookingView(booking) === "waiting")
        .sort((a, b) => isLate(a) - isLate(b) || byTripDay(a, b));
    const week = active.filter((booking) => bookingDay(booking) >= today && bookingDay(booking) <= nextWeek);

    // Six months of confirmed revenue, by the day the booking was made (same as the Revenue page).
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, index) => {
        const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
        return { key: dayKey(date).slice(0, 7), label: date.toLocaleDateString("en-GB", { month: "short" }), value: 0 };
    });
    confirmed.forEach((booking) => {
        const made = getBookingDate(booking.createdAt);
        const month = made && months.find((item) => item.key === dayKey(made).slice(0, 7));
        if (month) month.value += Number(booking.totalPrice) || 0;
    });

    const alerts = Object.keys(BOOKING_FLAGS).map((flag) => ({ flag, count: bookingsWithFlag(flag).length })).filter((item) => item.count);
    const alertText = {
        late: (n) => `${n} unconfirmed booking${n === 1 ? "" : "s"} with a trip date that has passed`,
        clash: (n) => `${n} bookings share a boat and a day. Check the times.`,
        captain: (n) => `${n} confirmed trip${n === 1 ? "" : "s"} in the next 7 days without a captain`,
        repair: (n) => `${n} upcoming booking${n === 1 ? "" : "s"} on a boat that is not in service`,
        cost: (n) => `${n} finished trip${n === 1 ? "" : "s"} with no cost entered, so profit looks too high`
    };

    body.innerHTML = `
        <dl class="figures">
            <div><dt>Waiting for you</dt><dd>${waiting.length}</dd></div>
            <div><dt>Trips, next 7 days</dt><dd>${week.length}</dd></div>
            <div><dt>Guests, next 7 days</dt><dd>${week.reduce((sum, booking) => sum + (Number(booking.peopleCount) || 0), 0)}</dd></div>
            <div><dt>Confirmed revenue this month</dt><dd>${money(months[5].value)}</dd><dd class="figure-note">Last month: ${money(months[4].value)}</dd></div>
        </dl>

        <section class="panel">
            <div class="panel-head">
                <h2>Waiting for confirmation</h2>
                ${waiting.length > 5 ? `<button type="button" class="link" data-act="view" data-view="waiting">See all ${waiting.length}</button>` : ""}
            </div>
            ${waiting.length ? waiting.slice(0, 5).map(waitingRow).join("") : `<p class="quiet">Nothing is waiting. New bookings appear here on their own.</p>`}
        </section>

        ${alerts.length ? `
            <section class="panel">
                <div class="panel-head"><h2>Needs a check</h2></div>
                ${alerts.map(({ flag, count }) => `
                    <div class="alert-row">
                        <p>${alertText[flag](count)}</p>
                        <button type="button" class="btn" data-act="flag" data-flag="${flag}">Show</button>
                    </div>
                `).join("")}
            </section>
        ` : ""}

        <section class="panel">
            <div class="panel-head">
                <h2>Next departures</h2>
                <button type="button" class="link" data-act="view" data-view="calendar">Open calendar</button>
            </div>
            ${departures(active)}
        </section>

        <div class="two">
            <section class="panel">
                <div class="panel-head"><h2>Confirmed revenue</h2><span>By booking month, EGP</span></div>
                ${columnChart(months)}
            </section>
            <section class="panel">
                <div class="panel-head"><h2>Most booked trips</h2><span>Guests, all time</span></div>
                ${barList(sumGuests(active, (booking) => booking.tripName || "Unnamed trip"))}
            </section>
        </div>
    `;
}

function byTripDay(a, b) {
    return (bookingDay(a) || "9999").localeCompare(bookingDay(b) || "9999") || bookingTime(a).localeCompare(bookingTime(b));
}

function waitingRow(booking) {
    return `
        <div class="wait-row">
            <div><strong>${escapeHtml(booking.customerName || "Customer")}</strong><span>${escapeHtml(booking.tripName || "Unnamed trip")}</span></div>
            <div><strong>${formatDay(bookingDay(booking), { weekday: "short", day: "numeric", month: "short" })}</strong><span>${escapeHtml(assigned(booking.boatName) || "No boat")}</span></div>
            <div><strong>${money(booking.totalPrice)}</strong><span>${guests(booking.peopleCount)}</span></div>
            <div class="acts">
                <button type="button" class="btn btn-main" data-act="confirm" data-id="${escapeHtml(booking.id)}">Confirm</button>
                ${messageLink(booking)}
                <button type="button" class="btn" data-act="open" data-id="${escapeHtml(booking.id)}">Details</button>
            </div>
        </div>
    `;
}

function departures(active) {
    const from = dayFromToday(0);
    const to = dayFromToday(13);
    const days = {};
    active.filter((booking) => bookingDay(booking) >= from && bookingDay(booking) <= to)
        .sort(byTripDay)
        .forEach((booking) => (days[bookingDay(booking)] ||= []).push(booking));
    if (!Object.keys(days).length) return `<p class="quiet">No trips in the next two weeks. Confirmed bookings show here by day, with the boat and captain.</p>`;

    return Object.entries(days).map(([day, bookings]) => `
        <div class="day">
            <div class="day-head">
                <h3>${dayTitle(day)}</h3>
                <button type="button" class="link" data-act="copyday" data-day="${day}">Copy day plan</button>
            </div>
            ${bookings.map((booking) => `
                <button type="button" class="day-row" data-act="open" data-id="${escapeHtml(booking.id)}">
                    <span><strong>${escapeHtml(assigned(booking.boatName) || "No boat")}</strong>${escapeHtml(booking.tripName || "Unnamed trip")}</span>
                    <span><strong>${escapeHtml(booking.customerName || "Customer")}</strong>${guests(booking.peopleCount)}</span>
                    <span><strong>${escapeHtml(assigned(booking.captainName) || "No captain")}</strong>${escapeHtml(bookingTime(booking) || "Time not set")}</span>
                    ${statusTag(booking)}
                </button>
            `).join("")}
        </div>
    `).join("");
}

// Plain text plan for one day, ready to paste into a WhatsApp group.
async function copyDayPlan(day) {
    const bookings = (store.bookings || []).filter((b) => statusOf(b) !== "cancelled" && bookingDay(b) === day).sort(byTripDay);
    const text = [`Bahara, ${formatDay(day)}`, ...bookings.map((booking) => [
        "",
        `${assigned(booking.boatName) || "No boat"}: ${booking.tripName || "Trip"}`,
        `Time: ${bookingTime(booking) || "not set"}`,
        `Captain: ${assigned(booking.captainName) || "not set"}`,
        `Customer: ${booking.customerName || "-"}, ${guests(booking.peopleCount)}`,
        addonText(booking) ? `Add-ons: ${addonText(booking)}` : "",
        statusOf(booking) === "pending" ? "Not confirmed yet" : ""
    ].filter((line, index) => index === 0 || line).join("\n"))].join("\n");
    try {
        await navigator.clipboard.writeText(text);
        notify("Day plan copied. Paste it into WhatsApp.", "ok");
    } catch (error) {
        console.error("Copy failed:", error);
        notify("Could not copy the plan. Your browser blocked it.");
    }
}

function addonText(booking) {
    return (Array.isArray(booking.addons) ? booking.addons : []).map((addon) => {
        if (!addon || typeof addon !== "object") return String(addon ?? "");
        return `${addon.name || ""}${addon.peopleCount ? ` (${addon.peopleCount} people)` : ""}`;
    }).filter(Boolean).join(", ");
}

function sumGuests(bookings, nameOf) {
    const totals = {};
    bookings.forEach((booking) => {
        const name = nameOf(booking);
        totals[name] = (totals[name] || 0) + (Number(booking.peopleCount) || 0);
    });
    return Object.entries(totals).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 6);
}

function columnChart(items) {
    const top = Math.max(...items.map((item) => item.value), 1);
    if (!items.some((item) => item.value)) return `<p class="quiet">No confirmed revenue in this period yet.</p>`;
    return `
        <ol class="columns">
            ${items.map((item) => `
                <li>
                    <span class="col-value">${Math.round(item.value).toLocaleString("en-US")}</span>
                    <span class="col-track"><i style="height:${(item.value / top) * 100}%"></i></span>
                    <span class="col-label">${escapeHtml(item.label)}</span>
                </li>
            `).join("")}
        </ol>
    `;
}

function barList(items, format = (value) => value.toLocaleString("en-US")) {
    const rows = items.filter((item) => item.value > 0);
    if (!rows.length) return `<p class="quiet">No data yet.</p>`;
    const top = Math.max(...rows.map((item) => item.value));
    return `
        <ol class="bars">
            ${rows.map((item) => `
                <li><span class="bar-name">${escapeHtml(item.name)}</span><span class="bar-value">${format(item.value)}</span><i style="width:${(item.value / top) * 100}%"></i></li>
            `).join("")}
        </ol>
    `;
}

/* ---------------- BOOKINGS ---------------- */

const BOOKING_VIEWS = { waiting: "Waiting", upcoming: "Upcoming", past: "Past", cancelled: "Cancelled", all: "All", calendar: "Calendar" };
let activeBookingView = "";
let activeBookingFlag = "";
const openBookings = new Set();

function openBookingsAt(view, { flag = "", id = "" } = {}) {
    activeBookingView = view;
    activeBookingFlag = flag;
    openBookings.clear();
    if (id) openBookings.add(id);
    if (currentSection === "bookings") renderBookingsSection();
    else goToSection("bookings");
    if (id) setTimeout(() => document.getElementById(`bk-${id}`)?.scrollIntoView({ block: "center" }), 80);
}

function renderBookingsSection() {
    adminContent.innerHTML = `
        <header class="page-head">
            <h1>Bookings</h1>
            <div class="acts">
                <button type="button" class="btn" data-act="export">Download for Excel</button>
                <button type="button" class="btn" data-act="rebuild" title="Marks the times of every active booking as taken on the public website">Refresh website calendar</button>
            </div>
        </header>
        <div class="tabs" id="booking-tabs" role="group" aria-label="Show bookings"></div>
        <div class="filters" id="booking-filters">
            <label>Search <input type="search" id="booking-search" placeholder="Customer, trip, boat or captain"></label>
            <label>Trip date <input type="date" id="booking-date-filter"></label>
            <button type="button" class="link" id="clear-filters-btn">Clear</button>
        </div>
        <div id="admin-bookings-list"><p class="quiet">Loading bookings...</p></div>
        <datalist id="captain-names"></datalist>
    `;
    document.getElementById("booking-search").addEventListener("input", paintBookings);
    document.getElementById("booking-date-filter").addEventListener("change", paintBookings);
    document.getElementById("clear-filters-btn").addEventListener("click", () => {
        document.getElementById("booking-search").value = "";
        document.getElementById("booking-date-filter").value = "";
        activeBookingFlag = "";
        paintBookings();
    });
    paintBookings();
}

function filteredBookings() {
    const query = (document.getElementById("booking-search")?.value || "").trim().toLowerCase();
    const date = document.getElementById("booking-date-filter")?.value || "";
    const source = activeBookingFlag
        ? bookingsWithFlag(activeBookingFlag)
        : store.bookings.filter((booking) => activeBookingView === "all" || bookingView(booking) === activeBookingView);
    const list = source.filter((booking) => {
        if (date && bookingDay(booking) !== date) return false;
        if (!query) return true;
        const { phone, email } = bookingContact(booking);
        return [booking.customerName, booking.tripName, booking.boatName, booking.captainName, phone, email]
            .some((field) => String(field || "").toLowerCase().includes(query));
    });
    // Nearest trip first, except for lists that look back.
    list.sort(byTripDay);
    if (!activeBookingFlag && ["past", "cancelled", "all"].includes(activeBookingView)) list.reverse();
    return list;
}

function paintBookings() {
    const container = document.getElementById("admin-bookings-list");
    if (!container) return;
    if (bookingsFailed) {
        container.innerHTML = `<p class="quiet">Bookings could not be loaded. Check your connection and refresh the page.</p>`;
        return;
    }
    if (!store.bookings) return;

    const counts = { all: store.bookings.length };
    store.bookings.forEach((booking) => { counts[bookingView(booking)] = (counts[bookingView(booking)] || 0) + 1; });
    if (!activeBookingView) activeBookingView = counts.waiting ? "waiting" : "upcoming";

    document.getElementById("booking-tabs").innerHTML = Object.entries(BOOKING_VIEWS).map(([view, label]) => `
        <button type="button" data-act="view" data-view="${view}" aria-pressed="${!activeBookingFlag && view === activeBookingView}">${label}${view === "calendar" ? "" : ` <span>${counts[view] || 0}</span>`}</button>
    `).join("");
    document.getElementById("captain-names").innerHTML = [...new Set(store.bookings.map((booking) => assigned(booking.captainName)).filter(Boolean))]
        .map((name) => `<option value="${escapeHtml(name)}"></option>`).join("");

    const isCalendar = activeBookingView === "calendar" && !activeBookingFlag;
    document.getElementById("booking-filters").hidden = isCalendar;
    if (isCalendar) {
        paintCalendar(container);
        return;
    }

    const bookings = filteredBookings();
    container.innerHTML = `
        ${activeBookingFlag ? `<p class="flag-note">Showing: ${BOOKING_FLAGS[activeBookingFlag]} <button type="button" class="link" data-act="view" data-view="all">Show all bookings</button></p>` : ""}
        ${bookings.length ? bookings.map(bookingRow).join("") : `<p class="quiet">${emptyBookings()}</p>`}
    `;
}

// The total comes from the guest's browser, where it could have been changed. For a
// waiting website request, work it out again from your own prices.
function priceWarning(booking) {
    if (statusOf(booking) !== "pending" || getBookingSource(booking) !== BOOKING_SOURCE_AQUAVIDA) return "";
    const trip = store.trips.find((item) => item.id === booking.tripId);
    const boat = (trip?.boatOptions || []).find((option) => option.boatId === booking.boatId);
    if (!(Number(boat?.price) > 0)) return "";
    const listed = (Array.isArray(booking.addons) ? booking.addons : []).reduce((sum, chosen) => {
        const addon = (trip.addons || []).find((item) => String(item.name).trim() === chosen?.name);
        const people = addon?.type === "per_person" ? Math.max(1, Number(chosen.peopleCount) || 1) : 1;
        return sum + (Number(addon?.price) || 0) * people;
    }, Number(boat.price));
    return (Number(booking.totalPrice) || 0) < listed ? `<p class="flag-note">Check the price: your price list gives ${money(listed)} for this booking.</p>` : "";
}

function bookingRow(booking) {
    const id = escapeHtml(booking.id);
    const status = statusOf(booking);
    const isOpen = openBookings.has(booking.id);
    return `
        <article class="bk" id="bk-${id}">
            <div class="bk-main">
                <div><strong>${formatDay(bookingDay(booking), { day: "numeric", month: "short", year: "numeric" })}</strong><span>${escapeHtml(bookingTime(booking) || (bookingDay(booking) ? formatDay(bookingDay(booking), { weekday: "long" }) : "Not set"))}</span></div>
                <div><strong>${escapeHtml(booking.customerName || "Customer")}</strong><span>${escapeHtml(booking.tripName || "Unnamed trip")}</span></div>
                <div><strong>${escapeHtml(assigned(booking.boatName) || "No boat")}</strong><span>${escapeHtml(assigned(booking.captainName) || "No captain")}</span></div>
                <div><strong>${money(booking.totalPrice)}</strong><span>${guests(booking.peopleCount)}</span></div>
                ${statusTag(booking)}
                <div class="acts">
                    ${status === "pending" ? `<button type="button" class="btn btn-main" data-act="confirm" data-id="${id}">Confirm</button>` : ""}
                    ${status === "cancelled" ? "" : messageLink(booking)}
                    <button type="button" class="btn" data-act="toggle" data-id="${id}" aria-expanded="${isOpen}">${isOpen ? "Close" : "Details"}</button>
                </div>
            </div>
            ${priceWarning(booking)}
            ${isOpen ? bookingPanel(booking) : ""}
        </article>
    `;
}

function bookingPanel(booking) {
    const id = escapeHtml(booking.id);
    const status = statusOf(booking);
    const { phone, email } = bookingContact(booking);
    const addons = addonText(booking);
    const profit = (Number(booking.totalPrice) || 0) - (Number(booking.cost) || 0);
    const boatName = assigned(booking.boatName);
    const boatKnown = store.boats.some((boat) => boat.name === boatName);
    const boats = [...store.boats].sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
    return `
        <div class="bk-panel">
            <dl class="facts">
                <div><dt>Phone</dt><dd>${phone ? `<a href="tel:${escapeHtml(phone)}">${escapeHtml(phone)}</a>` : "Not given"}</dd></div>
                <div><dt>Email</dt><dd>${email ? escapeHtml(email) : "Not given"}</dd></div>
                <div><dt>Add-ons</dt><dd>${addons ? escapeHtml(addons) : "None"}</dd></div>
                <div><dt>Booked on</dt><dd>${formatAdminDateTime(booking.createdAt)}</dd></div>
                <div><dt>Came from</dt><dd>${escapeHtml(getBookingSourceLabel(booking))}</dd></div>
                <div><dt>Profit</dt><dd>${money(profit)}${Number(booking.cost) > 0 ? "" : " (no cost entered)"}</dd></div>
            </dl>
            <form class="bk-form" data-id="${id}">
                <label>Trip date <input type="date" name="day" value="${bookingDay(booking)}"></label>
                <label>Boat
                    <select name="boat">
                        <option value="">Not assigned</option>
                        ${boatName && !boatKnown ? `<option value="keep" selected>${escapeHtml(boatName)}</option>` : ""}
                        ${boats.map((boat) => `<option value="${escapeHtml(boat.id)}" ${boat.name === boatName ? "selected" : ""}>${escapeHtml(boat.name)}</option>`).join("")}
                    </select>
                </label>
                <label>Captain <input type="text" name="captain" list="captain-names" value="${escapeHtml(assigned(booking.captainName))}"></label>
                <label>Came from <select name="source">${buildBookingSourceOptions(booking, store.operators)}</select></label>
                <label>Price (EGP) <input type="number" name="price" min="0" step="any" value="${Number(booking.totalPrice) || 0}"></label>
                <label>Your cost (EGP) <input type="number" name="cost" min="0" step="any" value="${Number(booking.cost) || 0}"></label>
                <div class="bk-form-end">
                    <button type="submit" class="btn btn-main">Save changes</button>
                    ${status === "cancelled"
                        ? `<button type="button" class="btn" data-act="restore" data-id="${id}">Restore booking</button>`
                        : `<button type="button" class="btn" data-act="cancel" data-id="${id}">Cancel booking</button>`}
                    <button type="button" class="btn btn-danger" data-act="delete" data-id="${id}">Delete permanently</button>
                </div>
            </form>
        </div>
    `;
}

function emptyBookings() {
    if (!(store.bookings || []).length) return "No bookings yet. When a guest sends a request on the website it appears here by itself, waiting for you to confirm it.";
    if (activeBookingView === "waiting") return "Nothing is waiting. New requests from the website appear here for you to confirm.";
    return "No bookings match. Try another tab above, or clear the search and filters.";
}

function buildBookingSourceOptions(booking, operators) {
    const currentValue = getBookingSourceSelectValue(booking);
    const options = [`<option value="${BOOKING_SOURCE_AQUAVIDA}">Bahara website</option>`];
    let found = currentValue === BOOKING_SOURCE_AQUAVIDA;

    [...operators]
        .sort((first, second) => String(first.name || "").localeCompare(String(second.name || "")))
        .forEach((operator) => {
            const value = `${BOOKING_SOURCE_OPERATOR_PREFIX}${operator.id}`;
            if (value === currentValue) found = true;
            options.push(`<option value="${escapeHtml(value)}" ${value === currentValue ? "selected" : ""}>${escapeHtml(operator.name || "Unnamed operator")}</option>`);
        });
    if (!found) options.push(`<option value="${escapeHtml(currentValue)}" selected>${escapeHtml(getBookingSourceLabel(booking))}</option>`);
    return options.join("");
}

function findBooking(id) {
    return (store.bookings || []).find((booking) => booking.id === id);
}

// The public website reads these markers to show a time as taken.
async function publishSlot(booking) {
    if (!booking.slotKey) return;
    await setDoc(doc(db, "bookedSlots", booking.slotKey), {
        tripId: booking.tripId || "",
        boatId: booking.boatId || "",
        date: bookingDay(booking),
        startTime: booking.startTime || "",
        endTime: booking.endTime || "",
        status: booking.status || "pending",
        bookingId: booking.id,
        createdAt: booking.createdAt || new Date().toISOString()
    }, { merge: true });
}

async function releaseSlot(booking) {
    if (!booking.slotKey) return;
    const stillTaken = (store.bookings || []).some((other) =>
        other.id !== booking.id && other.slotKey === booking.slotKey && statusOf(other) !== "cancelled");
    if (!stillTaken) await deleteDoc(doc(db, "bookedSlots", booking.slotKey));
}

// Runs a change, reports the result and keeps the button from being pressed twice.
async function runChange(button, success, change) {
    const release = busy(button, "Working...");
    try {
        await change();
        notify(success, "ok");
        return true;
    } catch (error) {
        console.error("Booking change failed:", error);
        notify("Nothing was changed. Check your internet connection and press the button again.");
        return false;
    } finally {
        release();
    }
}

function confirmBooking(booking, button) {
    return runChange(button, `${booking.customerName || "Booking"} is confirmed.`, () => updateDoc(doc(db, "bookings", booking.id), {
        status: "confirmed",
        bookingSource: getBookingSource(booking),
        confirmedAt: new Date().toISOString()
    }));
}

function cancelBooking(booking, button) {
    if (!confirm(`Cancel the booking for ${booking.customerName || "this customer"}? The time opens up again on the website.`)) return;
    return runChange(button, "Booking cancelled.", async () => {
        await updateDoc(doc(db, "bookings", booking.id), { status: "cancelled" });
        await releaseSlot(booking);
    });
}

function restoreBooking(booking, button) {
    return runChange(button, "Booking restored. It is waiting for confirmation.", async () => {
        await updateDoc(doc(db, "bookings", booking.id), { status: "pending" });
        await publishSlot({ ...booking, status: "pending" });
    });
}

function deleteBooking(booking, button) {
    if (!confirm(`Delete the booking for ${booking.customerName || "this customer"} permanently? This cannot be undone.`)) return;
    return runChange(button, "Booking deleted.", async () => {
        await deleteDoc(doc(db, "bookings", booking.id));
        await releaseSlot(booking);
    });
}

async function saveBooking(form) {
    const booking = findBooking(form.dataset.id);
    if (!booking) return;
    const values = new FormData(form);
    const day = values.get("day");
    const boatValue = values.get("boat");
    const source = values.get("source");
    const updates = {
        captainName: String(values.get("captain")).trim() || "Not assigned",
        totalPrice: Number(values.get("price")) || 0,
        cost: Number(values.get("cost")) || 0
    };

    if (day && day !== bookingDay(booking)) {
        updates.tripDate = day;
        updates.scheduleText = day;
    }
    if (boatValue !== "keep") {
        const boat = store.boats.find((item) => item.id === boatValue);
        const name = boat ? boat.name : "Not assigned";
        if (name !== (assigned(booking.boatName) || "Not assigned")) {
            updates.boatName = name;
            updates.boatId = boat ? boat.id : "";
        }
    }
    if (source !== getBookingSourceSelectValue(booking)) {
        const isOperator = source.startsWith(BOOKING_SOURCE_OPERATOR_PREFIX);
        updates.bookingSource = isOperator ? BOOKING_SOURCE_OPERATOR : BOOKING_SOURCE_AQUAVIDA;
        updates.sourceOperatorId = isOperator ? source.slice(BOOKING_SOURCE_OPERATOR_PREFIX.length) : deleteField();
        updates.sourceOperatorName = isOperator ? form.elements.source.selectedOptions[0].textContent.trim() : deleteField();
    }

    // A new day or boat also moves the "taken" marker on the public calendar.
    const moved = booking.slotKey && (updates.tripDate || updates.boatId !== undefined);
    const next = { ...booking, ...updates };
    if (moved) {
        next.slotKey = [booking.tripId, next.boatId, bookingDay(next), booking.startTime, booking.endTime].join("|");
        updates.slotKey = next.slotKey;
    }

    const saved = await runChange(form.querySelector("[type=submit]"), "Changes saved.", async () => {
        await updateDoc(doc(db, "bookings", booking.id), updates);
        if (moved && statusOf(booking) !== "cancelled") {
            await releaseSlot(booking);
            if (next.boatId) await publishSlot(next);
        }
    });
    if (saved) {
        delete form.dataset.dirty;
        queueRefresh();
    }
}

async function rebuildWebsiteCalendar(button) {
    if (!confirm("Mark the times of every active booking as taken on the public website?")) return;
    const bookings = store.bookings.filter((booking) => statusOf(booking) !== "cancelled" && booking.slotKey);
    await runChange(button, `Website calendar refreshed for ${bookings.length} booking${bookings.length === 1 ? "" : "s"}.`, async () => {
        for (const booking of bookings) await publishSlot(booking);
    });
}

function exportBookings() {
    if (!store.bookings) return;
    const bookings = activeBookingView === "calendar" && !activeBookingFlag ? [...store.bookings].sort(byTripDay) : filteredBookings();
    const cell = (value) => {
        let text = String(value ?? "");
        // Stops a spreadsheet from running text that a visitor typed as a formula.
        if (typeof value !== "number" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
        return `"${text.replace(/"/g, '""')}"`;
    };
    const rows = [["Trip date", "Time", "Customer", "Phone", "Email", "Trip", "Boat", "Captain", "Guests", "Add-ons", "Price EGP", "Cost EGP", "Status", "Came from", "Booked on"]];
    bookings.forEach((booking) => {
        const { phone, email } = bookingContact(booking);
        const made = getBookingDate(booking.createdAt);
        rows.push([bookingDay(booking), bookingTime(booking), booking.customerName, phone, email, booking.tripName, assigned(booking.boatName), assigned(booking.captainName),
            Number(booking.peopleCount) || 0, addonText(booking), Number(booking.totalPrice) || 0, Number(booking.cost) || 0, STATUS_LABELS[statusOf(booking)], getBookingSourceLabel(booking), made ? dayKey(made) : ""]);
    });
    const file = new Blob(["\ufeff" + rows.map((row) => row.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = `bahara-bookings-${dayFromToday(0)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    notify(`Downloaded ${bookings.length} booking${bookings.length === 1 ? "" : "s"}.`, "ok");
}

function paintCalendar(container) {
    const year = adminCalendarMonth.getFullYear();
    const month = adminCalendarMonth.getMonth();
    const boat = store.boats.find((item) => item.id === adminCalendarBoatId);
    const sameBoat = (item) => !boat || item.boatId === boat.id
        || String(item.boatName || "").trim().toLowerCase() === String(boat.name || "").trim().toLowerCase();
    const days = {};
    store.bookings.filter((booking) => statusOf(booking) !== "cancelled" && sameBoat(booking)).sort(byTripDay)
        .forEach((booking) => (days[bookingDay(booking)] ||= []).push(booking));
    const taken = new Set(store.bookings.filter((booking) => statusOf(booking) !== "cancelled").map((booking) => booking.slotKey));
    const free = {};
    store.trips.forEach((trip) => (trip.schedule || []).filter(sameBoat).forEach((slot) => {
        const key = [trip.id, slot.boatId, slot.date, slot.startTime, slot.endTime].join("|");
        if (!taken.has(key)) (free[slot.date] ||= []).push(`${slot.startTime ? `${slot.startTime} ` : ""}${trip.name || "Trip"}`);
    }));

    const cells = Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, index) => {
        const key = dayKey(new Date(year, month, index + 1));
        const bookings = days[key] || [];
        const slots = free[key] || [];
        return `
            <div class="cal-day${key === dayFromToday(0) ? " is-today" : ""}${bookings.length || slots.length ? "" : " is-empty"}">
                <span class="cal-num"><b>${index + 1}</b><span>${formatDay(key, { weekday: "long" })}</span></span>
                ${bookings.map((booking) => `
                    <button type="button" class="cal-item cal-${statusOf(booking)}" data-act="open" data-id="${escapeHtml(booking.id)}">
                        <strong>${escapeHtml(assigned(booking.boatName) || "No boat")}</strong>${escapeHtml(booking.customerName || "Customer")}, ${Number(booking.peopleCount) || 0}
                    </button>
                `).join("")}
                ${slots.map((slot) => `<span class="cal-item cal-free">Free: ${escapeHtml(slot)}</span>`).join("")}
            </div>
        `;
    }).join("");

    container.innerHTML = `
        <div class="cal-bar">
            <div class="acts">
                <button type="button" class="btn" data-act="month" data-step="-1">Previous</button>
                <h2 aria-live="polite">${adminCalendarMonth.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</h2>
                <button type="button" class="btn" data-act="month" data-step="1">Next</button>
            </div>
            <label>Boat
                <select id="admin-calendar-boat">
                    <option value="">All boats</option>
                    ${store.boats.map((item) => `<option value="${escapeHtml(item.id)}" ${item.id === adminCalendarBoatId ? "selected" : ""}>${escapeHtml(item.name)}</option>`).join("")}
                </select>
            </label>
            <p class="cal-key"><span class="tag tag-confirmed">Confirmed</span> <span class="tag tag-pending">Waiting</span></p>
        </div>
        <div class="cal-week" aria-hidden="true"><span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span></div>
        <div class="cal-grid">${`<span class="cal-pad"></span>`.repeat(new Date(year, month, 1).getDay())}${cells}</div>
        <p class="quiet cal-none">Days without bookings are hidden on small screens.</p>
    `;
    document.getElementById("admin-calendar-boat").addEventListener("change", (event) => {
        adminCalendarBoatId = event.target.value;
        paintBookings();
    });
}

/* Every button in the Today and Bookings sections is handled here. */
adminContent.addEventListener("click", (event) => {
    const button = event.target.closest("[data-act]");
    if (!button) return;
    const { act, id, view, flag, day, step } = button.dataset;

    if (act === "view") return openBookingsAt(view);
    if (act === "flag") return openBookingsAt("all", { flag });
    if (act === "copyday") return copyDayPlan(day);
    if (act === "export") return exportBookings();
    if (act === "rebuild") return rebuildWebsiteCalendar(button);
    if (act === "month") {
        adminCalendarMonth = new Date(adminCalendarMonth.getFullYear(), adminCalendarMonth.getMonth() + Number(step), 1);
        return paintBookings();
    }

    const booking = findBooking(id);
    if (!booking) return;
    if (act === "open") return openBookingsAt(bookingView(booking), { id });
    if (act === "confirm") return confirmBooking(booking, button);
    if (act === "cancel") return cancelBooking(booking, button);
    if (act === "restore") return restoreBooking(booking, button);
    if (act === "delete") return deleteBooking(booking, button);
    if (act === "toggle") {
        if (openBookings.has(id)) openBookings.delete(id);
        else openBookings.add(id);
        const row = document.getElementById(`bk-${id}`);
        row.outerHTML = bookingRow(booking);
        document.querySelector(`#bk-${CSS.escape(id)} [data-act="toggle"]`).focus();
        queueRefresh();
    }
});
adminContent.addEventListener("input", (event) => {
    const form = event.target.closest(".bk-form");
    if (form) form.dataset.dirty = "1";
});
adminContent.addEventListener("submit", (event) => {
    if (!event.target.matches(".bk-form")) return;
    event.preventDefault();
    saveBooking(event.target);
});

function renderTripsSection() {
    adminContent.innerHTML = `
        <header class="page-head">
            <h1>Trips</h1>
            <button type="button" id="add-trip-btn" class="btn btn-main">Add trip</button>
        </header>
        <div id="trip-form-container"></div>
        <div id="admin-trip-details"></div>
        <div id="admin-trips-list"><p class="quiet">Loading trips...</p></div>
        <section class="panel">
            <div class="panel-head"><h2>How trips are doing</h2><span>All time, cancelled bookings left out</span></div>
            <div id="trip-performance-chart"><p class="quiet">Loading...</p></div>
        </section>
    `;

    document.getElementById("add-trip-btn").addEventListener("click", () => {
        editingTripId = null;
        currentSchedule = [];
        showTripForm();
    });

    loadTripsList();
    loadTripPerformanceChart();
}

function renderBoatsSection() {
    adminContent.innerHTML = `
        <header class="page-head">
            <h1>Boats</h1>
            <button type="button" id="add-boat-btn" class="btn btn-main">Add boat</button>
        </header>
        <div id="boat-form-container"></div>
        <div id="admin-boat-details"></div>
        <div id="admin-boats-list"><p class="quiet">Loading boats...</p></div>
        <section class="panel">
            <div class="panel-head"><h2>How boats are doing</h2><span>All time, cancelled bookings left out</span></div>
            <div id="boat-performance-chart"><p class="quiet">Loading...</p></div>
        </section>
    `;

    document.getElementById("add-boat-btn").addEventListener("click", () => {
        editingBoatId = null;
        showBoatForm();
    });

    loadBoatsList();
    loadBoatPerformanceChart();
}

function renderOperatorsSection() {
    adminContent.innerHTML = `
        <header class="page-head">
            <h1>Operators</h1>
            <button type="button" id="add-operator-btn" class="btn btn-main">Add operator</button>
        </header>
        <div id="operator-summary-grid"></div>
        <div id="operator-form-container"></div>
        <div id="admin-operators-list"><p class="quiet">Loading operators...</p></div>
        <section class="panel">
            <div class="panel-head"><h2>Bookings brought by operators</h2><span>All time, cancelled bookings left out</span></div>
            <div id="operator-performance-chart"><p class="quiet">Loading...</p></div>
        </section>
    `;

    document.getElementById("add-operator-btn").addEventListener("click", () => {
        editingOperatorId = null;
        showOperatorForm();
    });

    loadOperatorsList();
}

function renderCustomersSection() {
    adminContent.innerHTML = `
        <header class="page-head"><h1>Customers</h1></header>
        <div id="customer-summary-grid"></div>
        <div class="filters">
            <label>Search <input type="search" id="customer-search" placeholder="Name, email or phone"></label>
        </div>
        <div id="admin-customers-list"><p class="quiet">Loading customers...</p></div>
    `;

    document.getElementById("customer-search").addEventListener("input", renderCustomersList);

    loadCustomersList();
}

async function loadCustomersList() {
    const listContainer = document.getElementById("admin-customers-list");
    if (!listContainer) return;

    try {
        const snapshot = await getDocs(collection(db, "customers"));
        allCustomers = snapshot.docs
            .map((customerDoc) => ({
                id: customerDoc.id,
                ...customerDoc.data()
            }))
            .filter((customer) => !OWNER_EMAILS.map((ownerEmail) => ownerEmail.toLowerCase().trim()).includes(String(customer.email || "").toLowerCase()));

        renderCustomerSummary(allCustomers);
        renderCustomersList();
    } catch (error) {
        console.error("Error loading customers:", error);
        const summaryGrid = document.getElementById("customer-summary-grid");
        if (summaryGrid) summaryGrid.innerHTML = "";
        listContainer.innerHTML = `<p class="quiet">${error.code === "permission-denied" ? "The database does not allow this list yet. Publish the Firestore rules for the customers collection, then refresh the page." : LOAD_FAILED("Customers")}</p>`;
    }
}

function renderCustomerSummary(customers) {
    const summaryGrid = document.getElementById("customer-summary-grid");
    if (!summaryGrid) return;

    const month = 30 * 24 * 60 * 60 * 1000;
    const recent = (value) => {
        const date = getBookingDate(value);
        return Boolean(date) && Date.now() - date.getTime() <= month;
    };
    summaryGrid.innerHTML = `
        <dl class="figures">
            <div><dt>Accounts</dt><dd>${customers.length}</dd></div>
            <div><dt>Joined in the last 30 days</dt><dd>${customers.filter((customer) => recent(customer.createdAt)).length}</dd></div>
            <div><dt>Signed in, last 30 days</dt><dd>${customers.filter((customer) => recent(customer.lastLoginAt)).length}</dd></div>
            <div><dt>Have booked a trip</dt><dd>${customers.filter((customer) => customerBookings(customer).length).length}</dd></div>
        </dl>
    `;
}

function customerBookings(customer) {
    return (store.bookings || []).filter((booking) => booking.customerUid === customer.id && statusOf(booking) !== "cancelled");
}

function renderCustomersList() {
    const listContainer = document.getElementById("admin-customers-list");
    if (!listContainer) return;

    const query = (document.getElementById("customer-search")?.value || "").trim().toLowerCase();
    const joined = (customer) => getBookingDate(customer.createdAt)?.getTime() || 0;
    const customers = allCustomers
        .filter((customer) => !query || [customer.displayName, customer.email, customer.phone]
            .some((field) => String(field || "").toLowerCase().includes(query)))
        .sort((a, b) => joined(b) - joined(a));

    if (!customers.length) {
        listContainer.innerHTML = `<p class="quiet">${allCustomers.length ? "No customers match. Try part of a name, email or phone number." : "No customer accounts yet. Guests appear here when they create an account on the website. Guests who book without one are on the Bookings page."}</p>`;
        return;
    }

    listContainer.innerHTML = customers.map((customer) => {
        const bookings = customerBookings(customer);
        const spent = bookings.filter(isConfirmedBooking).reduce((sum, booking) => sum + (Number(booking.totalPrice) || 0), 0);
        const digits = phoneDigits(customer.phone);
        return `
            <article class="item">
                <div class="item-text">
                    <h3>${escapeHtml(customer.displayName || "Unnamed customer")}</h3>
                    <p>${[customer.email, customer.phone].filter(Boolean).map(escapeHtml).join(", ") || "No contact details"}</p>
                    <p>Joined ${formatAdminDate(customer.createdAt)}. Last sign-in: ${customer.lastLoginAt ? formatAdminDateTime(customer.lastLoginAt) : "never"}.</p>
                </div>
                <p class="item-side"><strong>${bookings.length} booking${bookings.length === 1 ? "" : "s"}</strong>${money(spent)} confirmed</p>
                <div class="acts">
                    ${digits ? `<a class="btn" href="https://wa.me/${digits}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
                    ${customer.email ? `<a class="btn" href="mailto:${encodeURIComponent(customer.email)}">Email</a>` : ""}
                </div>
            </article>
        `;
    }).join("");
}

function formatAdminDate(value) {
    const date = getBookingDate(value);
    if (!date) return "-";
    return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function formatAdminDateTime(value) {
    const date = getBookingDate(value);
    if (!date) return "-";
    return `${formatAdminDate(value)}, ${date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
}

async function loadOperatorsList() {
    const listContainer = document.getElementById("admin-operators-list");
    if (!listContainer) return;

    try {
        const snapshot = await getDocs(collection(db, "operators"));
        const operators = snapshot.docs.map((operatorDoc) => ({
            id: operatorDoc.id,
            ...operatorDoc.data()
        }));

        renderOperatorProfileAnalytics(operators);
        loadOperatorPerformanceChart(operators);

        if (!operators.length) {
            listContainer.innerHTML = `<p class="quiet">No operators yet. Operators are partners who send you bookings. Press Add operator, then choose them under "Came from" on a booking to see what each one brings in.</p>`;
            return;
        }

        listContainer.innerHTML = operators.map((operator) => {
            const statusLabel = {
                active: "Active",
                on_leave: "On leave",
                inactive: "Inactive"
            }[getOperatorStatus(operator.status)];
            return `
                <article class="item">
                        <div class="item-text">
                            <h3>${escapeHtml(operator.name)}</h3>
                            <p>${[operator.phone, operator.email].filter(Boolean).map(escapeHtml).join(", ") || "No contact details"}</p>
                            ${operator.notes ? `<p>${escapeHtml(operator.notes)}</p>` : ""}
                            ${operator.details ? `<details><summary>Packages and prices</summary><p class="operator-details">${escapeHtml(operator.details)}</p></details>` : ""}
                        </div>
                        <span class="tag ${getOperatorStatus(operator.status) === "active" ? "tag-confirmed" : "tag-pending"}">${statusLabel}</span>
                        <div class="acts">
                            ${phoneDigits(operator.phone) ? `<a class="btn" href="https://wa.me/${phoneDigits(operator.phone)}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
                            <button type="button" class="btn edit-operator-btn" data-id="${escapeHtml(operator.id)}">Edit</button>
                            <button type="button" class="btn btn-danger delete-operator-btn" data-id="${escapeHtml(operator.id)}">Delete</button>
                        </div>
                    </article>
            `;
        }).join("");

        document.querySelectorAll(".edit-operator-btn").forEach((button) => {
            button.addEventListener("click", () => editOperator(button.dataset.id));
        });
        document.querySelectorAll(".delete-operator-btn").forEach((button) => {
            button.addEventListener("click", () => deleteOperator(button.dataset.id, button));
        });
    } catch (error) {
        console.error("Error loading operators:", error);
        listContainer.innerHTML = "<p>Failed to load operators.</p>";
    }
}

function renderOperatorProfileAnalytics(operators) {
    const summary = document.getElementById("operator-summary-grid");
    if (!summary) return;
    const count = (status) => operators.filter((operator) => getOperatorStatus(operator.status) === status).length;
    summary.innerHTML = `
        <dl class="figures">
            <div><dt>Operators</dt><dd>${operators.length}</dd></div>
            <div><dt>Active</dt><dd>${count("active")}</dd></div>
            <div><dt>On leave</dt><dd>${count("on_leave")}</dd></div>
            <div><dt>Confirmed revenue</dt><dd id="operator-confirmed-revenue">0 EGP</dd></div>
        </dl>
    `;
}

async function loadOperatorPerformanceChart(operators) {
    const container = document.getElementById("operator-performance-chart");
    if (!container) return;

    const revenueCard = document.getElementById("operator-confirmed-revenue");
    if (!operators.length) {
        container.innerHTML = "<p>Add operators to start tracking performance.</p>";
        return;
    }

    try {
        const bookingsSnapshot = await getDocs(collection(db, "bookings"));
        const operatorKeysByName = new Map();
        const stats = {};

        operators.forEach((operator) => {
            const name = String(operator.name || "Unnamed operator").trim();
            const normalizedName = name.toLowerCase();
            const matchingIds = operatorKeysByName.get(normalizedName) || [];
            matchingIds.push(operator.id);
            operatorKeysByName.set(normalizedName, matchingIds);
            stats[operator.id] = { name, revenue: 0, bookings: 0 };
        });

        bookingsSnapshot.forEach((bookingDoc) => {
            const booking = bookingDoc.data();
            if (isCancelledBooking(booking)) return;
            const captainName = String(booking.captainName || "").trim().toLowerCase();
            const hasBookingSource = typeof booking.bookingSource === "string" && booking.bookingSource.trim();
            const operatorId = booking.sourceOperatorId
                || (!hasBookingSource ? operatorKeysByName.get(captainName)?.[0] : "");
            if (!operatorId || !stats[operatorId]) return;
            stats[operatorId].bookings++;
            if (isConfirmedBooking(booking)) {
                stats[operatorId].revenue += Number(booking.totalPrice) || 0;
            }
        });

        const performanceRows = Object.values(stats).filter((row) => row.bookings > 0);
        const confirmedRevenue = performanceRows.reduce((total, row) => total + row.revenue, 0);

        revenueCard.textContent = `${confirmedRevenue.toLocaleString()} EGP`;
        const performanceStats = Object.fromEntries(
            Object.entries(stats).filter(([, row]) => row.bookings > 0)
        );
        renderPerformanceChart(container, performanceStats, 7, "Operator");
    } catch (error) {
        console.error("Error loading operator performance:", error);
        container.innerHTML = `<p class="quiet">${LOAD_FAILED("Operator results")}</p>`;
    }
}

function showOperatorForm(operator = null) {
    const formContainer = document.getElementById("operator-form-container");
    rememberPlace(formContainer);
    // A new operator starts with the price list of the one added last, ready to edit.
    const latest = [...store.operators].sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))[0];
    const details = operator ? operator.details || "" : latest?.details || "";
    const status = getOperatorStatus(operator?.status);
    formContainer.innerHTML = `
        <form id="operator-form" class="admin-form">
            <h4>${editingOperatorId ? "Edit Operator" : "Add Operator"}</h4>
            <label>Name: <input type="text" id="operator-name" value="${escapeHtml(operator?.name || "")}" required></label>
            <label>Phone: <input type="tel" id="operator-phone" value="${escapeHtml(operator?.phone || "")}"></label>
            <label>Email: <input type="email" id="operator-email" value="${escapeHtml(operator?.email || "")}"></label>
            <label>Status:
                <select id="operator-status">
                    <option value="active" ${status === "active" ? "selected" : ""}>Active</option>
                    <option value="on_leave" ${status === "on_leave" ? "selected" : ""}>On leave</option>
                    <option value="inactive" ${status === "inactive" ? "selected" : ""}>Inactive</option>
                </select>
            </label>
            <label>Packages / details: <textarea id="operator-details" rows="10">${escapeHtml(details)}</textarea></label>
            <label>Notes: <textarea id="operator-notes">${escapeHtml(operator?.notes || "")}</textarea></label>
            <div>
                <button type="submit" class="btn btn-main">${editingOperatorId ? "Update Operator" : "Add Operator"}</button>
                <button type="button" id="cancel-operator-form-btn" class="btn">Cancel</button>
            </div>
        </form>
    `;

    document.getElementById("cancel-operator-form-btn").addEventListener("click", () => {
        closeForm(formContainer);
        editingOperatorId = null;
    });
    document.getElementById("operator-form").addEventListener("submit", handleOperatorFormSubmit);
    openForm(formContainer);
}

async function handleOperatorFormSubmit(event) {
    event.preventDefault();
    const operator = {
        name: document.getElementById("operator-name").value.trim(),
        phone: document.getElementById("operator-phone").value.trim(),
        email: document.getElementById("operator-email").value.trim(),
        status: document.getElementById("operator-status").value,
        details: document.getElementById("operator-details").value.trim(),
        notes: document.getElementById("operator-notes").value.trim(),
        updatedAt: new Date().toISOString()
    };

    if (!operator.name) {
        askFor("operator-name", "Enter the operator's name.");
        return;
    }

    const release = busy(event.target.querySelector("[type=submit]"), "Saving...");
    try {
        if (editingOperatorId) {
            await updateDoc(doc(db, "operators", editingOperatorId), operator);
        } else {
            await addDoc(collection(db, "operators"), { ...operator, createdAt: new Date().toISOString() });
        }
        editingOperatorId = null;
        closeForm(document.getElementById("operator-form-container"));
        notify("Operator saved.", "ok");
        loadOperatorsList();
    } catch (error) {
        console.error("Error saving operator:", error);
        notify(SAVE_FAILED);
        release();
    }
}

async function editOperator(operatorId) {
    try {
        const snapshot = await getDocs(collection(db, "operators"));
        const operatorDoc = snapshot.docs.find((item) => item.id === operatorId);
        if (!operatorDoc) return;
        editingOperatorId = operatorId;
        showOperatorForm(operatorDoc.data());
    } catch (error) {
        console.error("Error loading operator:", error);
        notify(LOAD_FAILED("The operator"));
    }
}

function nameOf(list, id, fallback) {
    return store[list].find((item) => item.id === id)?.name || fallback;
}

async function deleteOperator(operatorId, button) {
    if (!confirm(`Delete the operator "${nameOf("operators", operatorId, "without a name")}"? Their bookings stay. To pause them instead, edit them and set the status to Inactive. Deleting cannot be undone.`)) return;

    const deleted = await runChange(button, "Operator deleted.", () => deleteDoc(doc(db, "operators", operatorId)));
    if (deleted) loadOperatorsList();
}

function renderRevenueSection() {
    adminContent.innerHTML = `
        <header class="page-head">
            <div><h1>Revenue</h1><p>Confirmed bookings only, counted on the day they were made.</p></div>
        </header>
        <div id="admin-revenue"><p class="quiet">Loading revenue...</p></div>
        <section class="panel">
            <div class="panel-head"><h2>Revenue by month</h2><span>Last 12 months with bookings, EGP</span></div>
            <div id="revenue-over-time-chart"><p class="quiet">Loading...</p></div>
        </section>
        <div id="revenue-tables"></div>
    `;
    loadRevenue();
}


/* ---------------- TRIPS ---------------- */

async function loadTripsList() {
    const listContainer = document.getElementById("admin-trips-list");

    try {
        const snapshot = await getDocs(collection(db, "trips"));

        if (snapshot.empty) {
            listContainer.innerHTML = `<p class="quiet">No trips yet. Press Add trip, then give it a boat and a price: guests can only book a trip that has a price.</p>`;
            return;
        }

        listContainer.innerHTML = snapshot.docs.map((docSnap) => {
            const trip = docSnap.data();
            const id = escapeHtml(docSnap.id);
            const boats = trip.boatOptions || [];
            const prices = boats.map((boat) => Number(boat.price)).filter((price) => price > 0);
            return `
                <article class="item">
                    ${itemPhoto(trip.background || boats[0]?.images?.[0])}
                    <div class="item-text">
                        <h3>${escapeHtml(trip.name || "Unnamed trip")}</h3>
                        <p>${[trip.location, trip.duration].filter(Boolean).map(escapeHtml).join(", ")}</p>
                        <p>${boats.length} boat${boats.length === 1 ? "" : "s"}${prices.length ? `, from ${money(Math.min(...prices))} per boat` : `. <strong>No price set, so it cannot be booked.</strong>`}</p>
                    </div>
                    <div class="acts">
                        <button type="button" class="btn details-trip-btn" data-id="${id}">Details</button>
                        <button type="button" class="btn edit-trip-btn" data-id="${id}">Edit</button>
                        <a class="btn" href="trips-details.html?id=${encodeURIComponent(docSnap.id)}" target="_blank" rel="noopener">See on website</a>
                        <button type="button" class="btn btn-danger delete-trip-btn" data-id="${id}">Delete</button>
                    </div>
                </article>
            `;
        }).join("");

        document.querySelectorAll(".details-trip-btn").forEach((btn) => btn.addEventListener("click", () => showTripDetails(btn.dataset.id)));
        document.querySelectorAll(".edit-trip-btn").forEach((btn) => btn.addEventListener("click", () => editTrip(btn.dataset.id)));
        document.querySelectorAll(".delete-trip-btn").forEach((btn) => btn.addEventListener("click", () => deleteTrip(btn.dataset.id, btn)));
    } catch (error) {
        console.error("Error loading trips:", error);
        listContainer.innerHTML = `<p class="quiet">${LOAD_FAILED("Trips")}</p>`;
    }
}

function photoSource(path) {
    const text = String(path || "").trim();
    if (!text) return "images/photo-soon.svg";
    const better = best(text);
    return better !== text || /^(https?:|data:|images\/)/.test(text) ? better : `images/${text}`;
}

function itemPhoto(path, alt = "", className = "item-photo", sizes = "160px") {
    return `<img class="${className}" src="${escapeHtml(photoSource(path))}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async"${path ? responsiveAttrs(path, sizes) : ""} data-fallback="images/photo-soon.svg">`;
}

async function showTripDetails(tripId) {
    const detailsContainer = document.getElementById("admin-trip-details");
    if (!detailsContainer) return;

    rememberPlace(detailsContainer);
    detailsContainer.innerHTML = `<section class="panel">Loading trip details...</section>`;

    try {
        const tripsSnapshot = await getDocs(collection(db, "trips"));
        const tripDocument = tripsSnapshot.docs.find((tripDoc) => tripDoc.id === tripId);
        if (!tripDocument) {
            detailsContainer.innerHTML = "<p>Trip details are no longer available.</p>";
            return;
        }

        const trip = tripDocument.data();
        const bookings = (await getActiveBookings()).filter((booking) => booking.tripId === tripId);
        const schedule = Array.isArray(trip.schedule) ? trip.schedule : [];
        const bookedGuests = bookings.reduce((total, booking) => total + (Number(booking.peopleCount) || 0), 0);
        const scheduleDemand = schedule.map((slot) => ({
            slot,
            booked: bookings
                .filter((booking) => booking.scheduleText === formatScheduleText(slot) || booking.tripDate === slot.date)
                .reduce((total, booking) => total + (Number(booking.peopleCount) || 0), 0)
        }));
        const maxScheduledGuests = Math.max(...scheduleDemand.map((item) => item.booked), 1);
        const scheduleBars = scheduleDemand.length ? scheduleDemand.map(({ slot, booked }) => {
            const width = (booked / maxScheduledGuests) * 100;
            return `
                <div class="status-chart-row">
                    <div class="status-chart-meta"><span>${escapeHtml(slot.date)} | ${escapeHtml(slot.boatName || "Boat not assigned")}</span><strong>${booked} guests</strong></div>
                    <div class="status-chart-track"><span class="status-chart-bar trip-detail-bar" style="width:${width}%"></span></div>
                </div>
            `;
        }).join("") : "<p>No schedule has been added to this trip.</p>";

        detailsContainer.innerHTML = `
            <section class="panel">
                <div class="panel-head">
                    <h2>${escapeHtml(trip.name || "Trip details")}</h2>
                    <button type="button" class="btn close-trip-details" aria-label="Close trip details">Close</button>
                </div>
                <dl class="facts">
                    <div><dt>Location</dt><dd>${escapeHtml(trip.location || "Not set")}</dd></div>
                    <div><dt>Duration</dt><dd>${escapeHtml(trip.duration || "Not set")}</dd></div>
                    <div><dt>Guests booked</dt><dd>${bookedGuests}</dd></div>
                </dl>
                <p class="trip-details-description">${escapeHtml(trip.description || "No description has been added.")}</p>
                <h3>Scheduled departures</h3>
                <div class="status-chart">${scheduleBars}</div>
            </section>
        `;

        detailsContainer.querySelector(".close-trip-details").addEventListener("click", () => {
            closeForm(detailsContainer);
        });
        detailsContainer.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) {
        console.error("Error loading trip details:", error);
        detailsContainer.innerHTML = `<p class="quiet">${LOAD_FAILED("This trip")}</p>`;
    }
}

async function showTripForm(trip = null) {
    const formContainer = document.getElementById("trip-form-container");
    rememberPlace(formContainer);

       currentSchedule = trip?.schedule ? [...trip.schedule] : [];
    currentAddons = trip?.addons ? [...trip.addons] : [];
    currentBoatOptions = trip?.boatOptions ? [...trip.boatOptions] : [];
    currentTripGallery = Array.isArray(trip?.gallery)
        ? trip.gallery.map((item) => {
            if (typeof item === "string") return { image: item, caption: "" };
            return {
                image: item?.image || item?.src || "",
                caption: item?.caption || ""
            };
        })
        : [];

        formContainer.innerHTML = `
        <form id="trip-form" class="admin-form">
            <label>Name: <input type="text" id="trip-name" value="${escapeHtml(trip?.name || "")}" required></label>
            <label>Location: <input type="text" id="trip-location" value="${escapeHtml(trip?.location || "")}" required></label>
            <label>Duration: <input type="text" id="trip-duration" value="${escapeHtml(trip?.duration || "")}" required></label>
            <label>Description: <textarea id="trip-description" rows="5">${escapeHtml(trip?.description || "")}</textarea></label>
            <label>Background Image Path: <input type="text" id="trip-background" value="${escapeHtml(trip?.background || "")}" placeholder="images/white-island-bg.jpeg"></label>

            <div class="schedule-section">
                <h4>Available Boats & Pricing</h4>
                <div id="boat-options-list"></div>

                <div class="schedule-add-row">
                    <label>Boat <select id="new-boatoption-select">
                        <option value="">Choose a boat</option>
                    </select></label>
                    <label>Price per boat (EGP) <input type="number" min="0" id="new-boatoption-price"></label>
                    <label>Guests it takes <input type="number" min="1" id="new-boatoption-capacity"></label>
                    <button type="button" id="add-boatoption-btn" class="btn">Add</button>
                </div>
            </div>

            <div class="schedule-section">
                <h4>Trip Photo Gallery</h4>
                <div id="trip-gallery-list"></div>

                <div class="schedule-add-row">
                    <label>Photo file <input type="text" id="new-gallery-image" placeholder="images/diving.jpeg"></label>
                    <label>Caption <input type="text" id="new-gallery-caption"></label>
                    <button type="button" id="add-gallery-image-btn" class="btn">Add</button>
                </div>
            </div>

            <div class="schedule-section">
                <h4>Optional Add-ons</h4>
                <div id="addons-list"></div>

                               <div class="schedule-add-row">
                    <label>Add-on name <input type="text" id="new-addon-name" placeholder="e.g. Diving"></label>
                    <label>Charged <select id="new-addon-type">
                        <option value="per_person">Per person</option>
                        <option value="per_boat">Per boat</option>
                    </select></label>
                    <label>Price (EGP) <input type="number" min="0" id="new-addon-price"></label>
                </div>
                <div class="schedule-add-row">
                    <label>Photo file (optional) <input type="text" id="new-addon-image" placeholder="images/diving.jpeg"></label>
                    <label>Short description (optional) <input type="text" id="new-addon-description"></label>
                    <button type="button" id="add-addon-btn" class="btn">Add</button>
                </div>
            </div>

            <div>
                <button type="submit" class="btn btn-main">${editingTripId ? "Update Trip" : "Add Trip"}</button>
                <button type="button" id="cancel-form-btn" class="btn">Cancel</button>
            </div>
        </form>
    `;


                   renderBoatOptionsList();
    populateBoatOptionSelect();
    renderAddonsList();
    renderTripGalleryList();

    document.getElementById("add-boatoption-btn").addEventListener("click", addBoatOption);
    document.getElementById("add-addon-btn").addEventListener("click", addAddon);
    document.getElementById("add-gallery-image-btn").addEventListener("click", addGalleryImage);


    document.getElementById("cancel-form-btn").addEventListener("click", () => {
        closeForm(formContainer);
        editingTripId = null;
        currentSchedule = [];
    });

    document.getElementById("trip-form").addEventListener("submit", handleTripFormSubmit);
    openForm(formContainer);
}

function renderAddonsList() {
    const addonsList = document.getElementById("addons-list");

    if (currentAddons.length === 0) {
        addonsList.innerHTML = "<p class='no-slots'>No add-ons yet. These are paid extras a guest can tick, like diving.</p>";
        return;
    }

        addonsList.innerHTML = currentAddons.map((addon, index) => `
        <div class="schedule-slot">
            <span>Add-on: ${escapeHtml(addon.name)} | ${escapeHtml(addon.price)} EGP ${addon.type === "per_person" ? "/ person" : "/ boat"} ${addon.image ? `| Image: ${escapeHtml(addon.image)}` : ""}</span>
            <button type="button" class="remove-addon-btn" data-index="${index}">Remove</button>
        </div>
    `).join("");

    document.querySelectorAll(".remove-addon-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const index = parseInt(btn.dataset.index);
            currentAddons.splice(index, 1);
            renderAddonsList();
        });
    });
}

function addAddon() {
    const name = document.getElementById("new-addon-name").value.trim();
    const type = document.getElementById("new-addon-type").value;
    const price = parseFloat(document.getElementById("new-addon-price").value);
    const image = document.getElementById("new-addon-image").value.trim();
    const description = document.getElementById("new-addon-description").value.trim();

    if (!name || isNaN(price)) {
        askFor(name ? "new-addon-price" : "new-addon-name", name ? "Enter a price for this add-on. Use 0 if it is free." : "Enter a name for this add-on, like Diving.");
        return;
    }

    currentAddons.push({ name, type, price, image, description });
    renderAddonsList();

    document.getElementById("new-addon-name").value = "";
    document.getElementById("new-addon-price").value = "";
    document.getElementById("new-addon-image").value = "";
    document.getElementById("new-addon-description").value = "";
}

function renderBoatOptionsList() {
    const list = document.getElementById("boat-options-list");

    if (currentBoatOptions.length === 0) {
        list.innerHTML = "<p class='no-slots'>No boats yet. Choose a boat and its price below. Without one, this trip cannot be booked.</p>";
        return;
    }

    list.innerHTML = currentBoatOptions.map((opt, index) => `
        <div class="schedule-slot">
            <span>Boat: ${escapeHtml(opt.boatName)} | ${escapeHtml(opt.price)} EGP / boat | Capacity: ${escapeHtml(opt.capacity)}</span>
            <button type="button" class="remove-boatoption-btn" data-index="${index}">Remove</button>
        </div>
    `).join("");

    document.querySelectorAll(".remove-boatoption-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const index = parseInt(btn.dataset.index);
            currentBoatOptions.splice(index, 1);
            renderBoatOptionsList();
        });
    });
}

async function populateBoatOptionSelect() {
    const select = document.getElementById("new-boatoption-select");

    try {
        const snapshot = await getDocs(collection(db, "boats"));
        let options = `<option value="">Choose a boat</option>`;

        snapshot.forEach((docSnap) => {
    const boat = docSnap.data();
    const images = boat.images && boat.images.length > 0 ? boat.images : (boat.image ? [boat.image] : []);
    options += `<option value="${docSnap.id}" data-name="${escapeHtml(boat.name)}" data-capacity="${escapeHtml(boat.capacity || "")}" data-images="${escapeHtml(JSON.stringify(images))}">${escapeHtml(boat.name)}</option>`;
});

        select.innerHTML = options;

        select.addEventListener("change", () => {
            const selected = select.options[select.selectedIndex];
            const capacity = selected.dataset.capacity;
            if (capacity) {
                document.getElementById("new-boatoption-capacity").value = capacity;
            }
        });
    } catch (error) {
        console.error("Error loading boats for options:", error);
    }
}

function addBoatOption() {
    const select = document.getElementById("new-boatoption-select");
    const boatId = select.value;

    if (!boatId) {
        askFor("new-boatoption-select", "Choose a boat from the list first.");
        return;
    }

    const selected = select.options[select.selectedIndex];
    const boatName = selected.dataset.name;
    const images = JSON.parse(selected.dataset.images || "[]");
    const price = parseFloat(document.getElementById("new-boatoption-price").value);
    const capacity = parseInt(document.getElementById("new-boatoption-capacity").value);

    if (isNaN(price) || isNaN(capacity)) {
        askFor(isNaN(price) ? "new-boatoption-price" : "new-boatoption-capacity", isNaN(price) ? "Enter the price for the whole boat, in EGP." : "Enter how many guests this boat takes.");
        return;
    }

    currentBoatOptions.push({ boatId, boatName, images, price, capacity });
    renderBoatOptionsList();

    select.value = "";
    document.getElementById("new-boatoption-price").value = "";
    document.getElementById("new-boatoption-capacity").value = "";
}

function renderTripGalleryList() {
    const list = document.getElementById("trip-gallery-list");

    if (currentTripGallery.length === 0) {
        list.innerHTML = "<p class='no-slots'>No photos yet. Add the file name of a photo in the images folder, like images/diving.jpeg.</p>";
        return;
    }

    list.innerHTML = currentTripGallery.map((item, index) => `
        <div class="schedule-slot">
            <span>Image: ${escapeHtml(item.image || "No image")} ${item.caption ? `| Caption: ${escapeHtml(item.caption)}` : ""}</span>
                <button type="button" class="remove-gallery-image-btn" data-index="${index}">Remove</button>
        </div>
    `).join("");

    document.querySelectorAll(".remove-gallery-image-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const index = parseInt(btn.dataset.index);
            currentTripGallery.splice(index, 1);
            renderTripGalleryList();
        });
    });
}

function addGalleryImage() {
    const path = document.getElementById("new-gallery-image").value.trim();
    const caption = document.getElementById("new-gallery-caption").value.trim();

    if (!path) {
        askFor("new-gallery-image", "Enter the photo's file name, like images/diving.jpeg.");
        return;
    }

    currentTripGallery.push({ image: path, caption });
    renderTripGalleryList();

    document.getElementById("new-gallery-image").value = "";
    document.getElementById("new-gallery-caption").value = "";
}

async function editTrip(tripId) {
    try {
        const snapshot = await getDocs(collection(db, "trips"));
        let tripData = null;

        snapshot.forEach((docSnap) => {
            if (docSnap.id === tripId) {
                tripData = docSnap.data();
            }
        });

        if (tripData) {
    editingTripId = tripId;
    await showTripForm(tripData);
}
    } catch (error) {
        console.error("Error loading trip for edit:", error);
        notify(LOAD_FAILED("The trip"));
    }
}

async function handleTripFormSubmit(e) {
    e.preventDefault();

            const tripData = {
        name: document.getElementById("trip-name").value,
        location: document.getElementById("trip-location").value,
        duration: document.getElementById("trip-duration").value,
        description: document.getElementById("trip-description").value,
        background: document.getElementById("trip-background").value,
        boatOptions: currentBoatOptions,
        schedule: currentSchedule,
        addons: currentAddons,
        gallery: currentTripGallery
    
    
    };

    const release = busy(e.target.querySelector("[type=submit]"), "Saving...");
    try {
        if (editingTripId) {
            await updateDoc(doc(db, "trips", editingTripId), tripData);
        } else {
            await addDoc(collection(db, "trips"), tripData);
        }

        closeForm(document.getElementById("trip-form-container"));
        notify("Trip saved. The website shows it now.", "ok");
        editingTripId = null;
        currentSchedule = [];
        currentAddons = [];
        currentBoatOptions = [];
        currentTripGallery = [];
        loadTripsList();

        
    } catch (error) {
        console.error("Error saving trip:", error);
        notify(SAVE_FAILED);
        release();
    }
}

async function deleteTrip(tripId, button) {
    if (!confirm(`Delete the trip "${nameOf("trips", tripId, "without a name")}"? It disappears from the website, with its prices and photos list. Bookings already made stay. This cannot be undone.`)) return;

    const deleted = await runChange(button, "Trip deleted.", () => deleteDoc(doc(db, "trips", tripId)));
    if (deleted) loadTripsList();
}

function renderPerformanceChart(container, stats, resultLimit = 7) {
    if (!container) return;
    const rows = Object.values(stats);
    const top = (metric) => rows.map((row) => ({ name: row.name, value: row[metric] })).sort((a, b) => b.value - a.value).slice(0, resultLimit);
    if (!rows.some((row) => row.bookings)) {
        container.innerHTML = `<p class="quiet">No bookings to show yet.</p>`;
        return;
    }
    container.innerHTML = `
        <div class="two two-plain">
            <div><h3>Confirmed revenue</h3>${barList(top("revenue"), money)}</div>
            <div><h3>Bookings</h3>${barList(top("bookings"))}</div>
        </div>
    `;
}

async function loadTripPerformanceChart() {
    const container = document.getElementById("trip-performance-chart");
    if (!container) return;

    try {
        const [tripsSnapshot, bookingsSnapshot] = await Promise.all([
            getDocs(collection(db, "trips")),
            getDocs(collection(db, "bookings"))
        ]);
        const tripIdsByName = {};
        const stats = {};
        tripsSnapshot.forEach((tripDoc) => {
            const tripName = tripDoc.data().name || "Unnamed trip";
            tripIdsByName[String(tripName).trim().toLowerCase()] = tripDoc.id;
            stats[tripDoc.id] = { name: tripName, revenue: 0, bookings: 0 };
        });
        bookingsSnapshot.forEach((bookingDoc) => {
            const booking = bookingDoc.data();
            if (isCancelledBooking(booking)) return;
            const bookingTripName = String(booking.tripName || "").trim().toLowerCase();
            const key = stats[booking.tripId]
                ? booking.tripId
                : tripIdsByName[bookingTripName];
            if (!key) return;
            stats[key].bookings++;
            if (isConfirmedBooking(booking)) stats[key].revenue += Number(booking.totalPrice) || 0;
        });
        renderPerformanceChart(container, stats, Object.keys(stats).length, "Trip");
    } catch (error) {
        console.error("Error loading trip performance:", error);
        container.innerHTML = "<p>Failed to load trip performance.</p>";
    }
}

/* ---------------- BOATS ---------------- */

async function loadBoatsList() {
    const listContainer = document.getElementById("admin-boats-list");

    try {
        const snapshot = await getDocs(collection(db, "boats"));

        if (snapshot.empty) {
            listContainer.innerHTML = `<p class="quiet">No boats yet. Press Add boat. Boats in service show on the website fleet page.</p>`;
            return;
        }

        listContainer.innerHTML = snapshot.docs.map((docSnap) => {
            const boat = docSnap.data();
            const id = escapeHtml(docSnap.id);
            const images = boat.images?.length ? boat.images : (boat.image ? [boat.image] : []);
            const status = { active: "In service", maintenance: "Maintenance", out_of_service: "Out of service" }[boat.status] || "Status not set";
            const next = (store.bookings || []).filter((booking) => statusOf(booking) !== "cancelled" && bookingDay(booking) >= dayFromToday(0)
                && (booking.boatId === docSnap.id || (!booking.boatId && booking.boatName === boat.name))).sort(byTripDay)[0];
            return `
                <article class="item">
                    ${itemPhoto(images[0])}
                    <div class="item-text">
                        <h3>${escapeHtml(boat.name || "Unnamed boat")}</h3>
                        <p>${guests(boat.capacity)}, ${images.length} photo${images.length === 1 ? "" : "s"}</p>
                        <p>Next trip: ${next ? formatDay(bookingDay(next)) : "none booked"}</p>
                    </div>
                    <span class="tag ${boat.status === "active" ? "tag-confirmed" : "tag-pending"}">${status}</span>
                    <div class="acts">
                        <button type="button" class="btn details-boat-btn" data-id="${id}">Details</button>
                        <button type="button" class="btn edit-boat-btn" data-id="${id}">Edit</button>
                        <a class="btn" href="boat-details.html?id=${encodeURIComponent(docSnap.id)}" target="_blank" rel="noopener">See on website</a>
                        <button type="button" class="btn btn-danger delete-boat-btn" data-id="${id}">Delete</button>
                    </div>
                </article>
            `;
        }).join("");

        document.querySelectorAll(".details-boat-btn").forEach((btn) => btn.addEventListener("click", () => showBoatDetails(btn.dataset.id)));
        document.querySelectorAll(".edit-boat-btn").forEach((btn) => btn.addEventListener("click", () => editBoat(btn.dataset.id)));
        document.querySelectorAll(".delete-boat-btn").forEach((btn) => btn.addEventListener("click", () => deleteBoat(btn.dataset.id, btn)));
    } catch (error) {
        console.error("Error loading boats:", error);
        listContainer.innerHTML = `<p class="quiet">${LOAD_FAILED("Boats")}</p>`;
    }
}

async function showBoatDetails(boatId) {
    const detailsContainer = document.getElementById("admin-boat-details");
    if (!detailsContainer) return;

    rememberPlace(detailsContainer);
    detailsContainer.innerHTML = `<section class="panel">Loading boat details...</section>`;

    try {
        const boatsSnapshot = await getDocs(collection(db, "boats"));
        const boatDocument = boatsSnapshot.docs.find((boatDoc) => boatDoc.id === boatId);
        if (!boatDocument) {
            detailsContainer.innerHTML = "<p>Boat details are no longer available.</p>";
            return;
        }

        const boat = boatDocument.data();
        const images = boat.images && boat.images.length > 0 ? boat.images : (boat.image ? [boat.image] : []);
        const bookings = (await getActiveBookings()).filter((booking) =>
            String(booking.boatId || "") === String(boatId)
            || (!booking.boatId && booking.boatName === boat.name)
        );
        const guestsByTrip = {};
        bookings.forEach((booking) => {
            const tripName = booking.tripName || "Unassigned trip";
            guestsByTrip[tripName] = (guestsByTrip[tripName] || 0) + (Number(booking.peopleCount) || 0);
        });
        const tripDemand = Object.entries(guestsByTrip).sort((a, b) => b[1] - a[1]).slice(0, 5);
        const maxTripGuests = Math.max(...tripDemand.map((trip) => trip[1]), 1);
        const statusLabel = {
            active: "In service",
            maintenance: "Maintenance",
            out_of_service: "Out of service"
        }[boat.status] || boat.status || "Not set";
        const galleryHTML = images.length ? images.map((image, index) => `
            <button type="button" class="boat-detail-photo-button" data-src="${escapeHtml(photoSource(image))}" data-alt="${escapeHtml(boat.name)} photo ${index + 1}">
                ${itemPhoto(image, `${boat.name} photo ${index + 1}`, "boat-detail-photo", "300px")}
            </button>
        `).join("") : "<p>No photos have been added to this boat.</p>";
        const demandHTML = tripDemand.length ? tripDemand.map(([tripName, guests]) => `
            <div class="status-chart-row">
                <div class="status-chart-meta"><span>${escapeHtml(tripName)}</span><strong>${guests} guests</strong></div>
                <div class="status-chart-track"><span class="status-chart-bar boat-detail-bar" style="width:${(guests / maxTripGuests) * 100}%"></span></div>
            </div>
        `).join("") : "<p>No booking demand data for this boat yet.</p>";

        detailsContainer.innerHTML = `
            <section class="panel">
                <div class="panel-head">
                    <h2>${escapeHtml(boat.name || "Boat details")}</h2>
                    <button type="button" class="btn close-boat-details" aria-label="Close boat details">Close</button>
                </div>
                <dl class="facts">
                    <div><dt>Status</dt><dd>${escapeHtml(statusLabel)}</dd></div>
                    <div><dt>Capacity</dt><dd>${escapeHtml(boat.capacity || "Not set")} guests</dd></div>
                    <div><dt>Guests booked</dt><dd>${bookings.reduce((total, booking) => total + (Number(booking.peopleCount) || 0), 0)}</dd></div>
                    <div><dt>Engine</dt><dd>${escapeHtml(boat.engine || "Not set")}</dd></div>
                    <div><dt>Length</dt><dd>${escapeHtml(boat.length || "Not set")}</dd></div>
                    <div><dt>Year built</dt><dd>${escapeHtml(boat.year || "Not set")}</dd></div>
                </dl>
                <h3>Boat photos</h3>
                <div class="boat-details-gallery">${galleryHTML}</div>
                <h3>Guest demand by trip</h3>
                <div class="status-chart">${demandHTML}</div>
            </section>
        `;

        detailsContainer.querySelector(".close-boat-details").addEventListener("click", () => {
            closeForm(detailsContainer);
        });
        detailsContainer.querySelectorAll(".boat-detail-photo-button").forEach((button) => {
            button.addEventListener("click", () => openBoatPhoto(button.dataset.src, button.dataset.alt));
        });
        detailsContainer.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) {
        console.error("Error loading boat details:", error);
        detailsContainer.innerHTML = "<p>Failed to load boat details.</p>";
    }
}

function openBoatPhoto(source, altText) {
    const viewer = document.createElement("div");
    viewer.className = "boat-photo-viewer";
    viewer.innerHTML = `
        <button type="button" class="boat-photo-viewer-close" aria-label="Close enlarged photo">Close</button>
        <img src="${escapeHtml(source)}" alt="${escapeHtml(altText)}">
    `;
    document.body.appendChild(viewer);

    const closeViewer = () => viewer.remove();
    viewer.querySelector(".boat-photo-viewer-close").addEventListener("click", closeViewer);
    viewer.addEventListener("click", (event) => {
        if (event.target === viewer) closeViewer();
    });
}

async function loadBoatPerformanceChart() {
    const container = document.getElementById("boat-performance-chart");
    if (!container) return;

    try {
        const [boatsSnapshot, bookingsSnapshot] = await Promise.all([
            getDocs(collection(db, "boats")),
            getDocs(collection(db, "bookings"))
        ]);
        const boatIdsByName = {};
        const stats = {};
        boatsSnapshot.forEach((boatDoc) => {
            const boat = boatDoc.data();
            boatIdsByName[String(boat.name || "").trim().toLowerCase()] = boatDoc.id;
            stats[boatDoc.id] = { name: boat.name || "Unnamed boat", revenue: 0, bookings: 0 };
        });
        bookingsSnapshot.forEach((bookingDoc) => {
            const booking = bookingDoc.data();
            if (isCancelledBooking(booking)) return;
            const bookingBoatName = String(booking.boatName || "").trim().toLowerCase();
            const key = stats[booking.boatId]
                ? booking.boatId
                : boatIdsByName[bookingBoatName];
            if (!key) return;
            stats[key].bookings++;
            if (isConfirmedBooking(booking)) stats[key].revenue += Number(booking.totalPrice) || 0;
        });
        renderPerformanceChart(container, stats, Object.keys(stats).length, "Boat");
    } catch (error) {
        console.error("Error loading boat performance:", error);
        container.innerHTML = `<p class="quiet">${LOAD_FAILED("Boat results")}</p>`;
    }
}

function showBoatForm(boat = null) {
    const formContainer = document.getElementById("boat-form-container");
    rememberPlace(formContainer);
    currentBoatImages = boat?.images ? [...boat.images] : (boat?.image ? [boat.image] : []);

    // An older version of this form filled in this list by itself. A boat that still
    // has exactly this list shows an empty box, so only real facilities get saved.
    const autoFacilities = "Sun Deck & Loungers, Shaded Lounge, Snorkeling Gear Included, Bluetooth Sound System, Fresh Water Shower, Private Marine Restroom, Professional Captain & Crew, Full Safety & Navigation";
    const savedFacilities = Array.isArray(boat?.facilities) ? boat.facilities.join(", ") : (boat?.facilities || "");
    const facilitiesStr = savedFacilities === autoFacilities ? "" : savedFacilities;

    formContainer.innerHTML = `
        <form id="boat-form" class="admin-form">
            <h4>Basic Info</h4>

            <label>Boat Name: <input type="text" id="boat-name" value="${escapeHtml(boat?.name || "")}" required></label>
            <label>Capacity: <input type="number" id="boat-capacity" value="${escapeHtml(boat?.capacity)}" required></label>
            <label>Status:
                <select id="boat-status">
                    <option value="active" ${boat?.status === "active" ? "selected" : ""}>In service</option>
                    <option value="maintenance" ${boat?.status === "maintenance" ? "selected" : ""}>Maintenance</option>
                    <option value="out_of_service" ${boat?.status === "out_of_service" ? "selected" : ""}>Out of service</option>
                </select>
            </label>

            <h4>Technical Details (customers see engine, length and year if you fill them in)</h4>

            <label>Engine: <input type="text" id="boat-engine" value="${escapeHtml(boat?.engine || "")}" placeholder="e.g. Twin Yamaha 250HP"></label>
            <label>Length: <input type="text" id="boat-length" value="${escapeHtml(boat?.length || "")}" placeholder="e.g. 14 meters"></label>
            <label>Year Built: <input type="text" id="boat-year" value="${escapeHtml(boat?.year || "")}" placeholder="e.g. 2022"></label>
            <label>Maintenance Notes: <textarea id="boat-notes">${escapeHtml(boat?.notes || "")}</textarea></label>

            <h4>Public Info (shown to customers)</h4>

            <label>Facilities &amp; Amenities (comma-separated):
                <input type="text" id="boat-facilities" value="${escapeHtml(facilitiesStr)}" placeholder="Only what this boat really has, or leave empty">
            </label>

            <div class="schedule-section">
                <h4>Photos</h4>
                <div id="boat-images-list"></div>

                <div class="schedule-add-row">
                    <label>Photo file or web address <input type="text" id="new-boat-image" placeholder="images/boat1.jpeg"></label>
                    <button type="button" id="add-boat-image-btn" class="btn">Add Photo</button>
                </div>

                <div class="presets">
                    <span>Quick add preset photo:</span>
                    <button type="button" class="quick-photo-btn" data-src="images/boat1.jpeg">Boat 1</button>
                    <button type="button" class="quick-photo-btn" data-src="images/boat2_1.jpeg">Boat 2</button>
                    <button type="button" class="quick-photo-btn" data-src="images/boat3_1.jpeg">Boat 3</button>
                    <button type="button" class="quick-photo-btn" data-src="images/boat4_1.jpeg">Boat 4</button>
                    <button type="button" class="quick-photo-btn" data-src="images/talah1.jpeg">Talah</button>
                    <button type="button" class="quick-photo-btn" data-src="images/alia1.jpeg">Alia</button>
                    <button type="button" class="quick-photo-btn" data-src="images/prince1_1.jpeg">Prince 1</button>
                </div>
            </div>

            <label>Description: 
                <textarea id="boat-description" placeholder="A comfortable, spacious vessel perfect for Red Sea island excursions and private snorkeling trips...">${escapeHtml(boat?.description || "")}</textarea>
            </label>

            <div>
                <button type="submit" class="btn btn-main">${editingBoatId ? "Update Boat" : "Add Boat"}</button>
                <button type="button" id="cancel-boat-form-btn" class="btn">Cancel</button>
            </div>
        </form>
    `;

    renderBoatImagesList();
    document.getElementById("add-boat-image-btn").addEventListener("click", addBoatImage);

    document.querySelectorAll(".quick-photo-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const src = btn.dataset.src;
            if (!currentBoatImages.includes(src)) {
                currentBoatImages.push(src);
                renderBoatImagesList();
            }
        });
    });

    document.getElementById("cancel-boat-form-btn").addEventListener("click", () => {
        closeForm(formContainer);
        editingBoatId = null;
    });

    document.getElementById("boat-form").addEventListener("submit", handleBoatFormSubmit);
    openForm(formContainer);
}

function renderBoatImagesList() {
    const list = document.getElementById("boat-images-list");

    if (currentBoatImages.length === 0) {
        list.innerHTML = "<p class='no-slots'>No photos yet. Add one below. The first photo is the one guests see in the fleet list.</p>";
        return;
    }

    list.innerHTML = currentBoatImages.map((imgPath, index) => `
        <div class="schedule-slot">
            ${itemPhoto(imgPath, "", "slot-photo", "64px")}
            <span>${escapeHtml(imgPath)}</span>
            <button type="button" class="remove-boat-image-btn" data-index="${index}">Remove</button>
        </div>
    `).join("");

    document.querySelectorAll(".remove-boat-image-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            currentBoatImages.splice(Number(btn.dataset.index), 1);
            renderBoatImagesList();
        });
    });
}

function addBoatImage() {
    const path = document.getElementById("new-boat-image").value.trim();

    if (!path) {
        askFor("new-boat-image", "Enter the photo's file name, like images/boat1.jpeg, or a full web address.");
        return;
    }

    currentBoatImages.push(path);
    renderBoatImagesList();

    document.getElementById("new-boat-image").value = "";
}

async function editBoat(boatId) {
    try {
        const snapshot = await getDocs(collection(db, "boats"));
        let boatData = null;

        snapshot.forEach((docSnap) => {
            if (docSnap.id === boatId) {
                boatData = docSnap.data();
            }
        });

        if (boatData) {
            editingBoatId = boatId;
            showBoatForm(boatData);
        }
    } catch (error) {
        console.error("Error loading boat for edit:", error);
        notify(LOAD_FAILED("The boat"));
    }
}

async function handleBoatFormSubmit(e) {
    e.preventDefault();

    const facilitiesInput = document.getElementById("boat-facilities");
    const facilitiesList = facilitiesInput 
        ? facilitiesInput.value.split(",").map((s) => s.trim()).filter(Boolean)
        : [];

    const boatData = {
        name: document.getElementById("boat-name").value.trim(),
        capacity: parseInt(document.getElementById("boat-capacity").value, 10) || 0,
        status: document.getElementById("boat-status").value,
        engine: document.getElementById("boat-engine").value.trim(),
        length: document.getElementById("boat-length").value.trim(),
        year: document.getElementById("boat-year").value.trim(),
        notes: document.getElementById("boat-notes").value.trim(),
        images: currentBoatImages,
        facilities: facilitiesList,
        description: document.getElementById("boat-description").value.trim()
    };

    const release = busy(e.target.querySelector("[type=submit]"), "Saving...");
    try {
        if (editingBoatId) {
            await updateDoc(doc(db, "boats", editingBoatId), boatData);
        } else {
            await addDoc(collection(db, "boats"), boatData);
        }

        closeForm(document.getElementById("boat-form-container"));
        notify("Boat saved. The website shows it now.", "ok");
        editingBoatId = null;
        loadBoatsList();

    } catch (error) {
        console.error("Error saving boat:", error);
        notify(SAVE_FAILED);
        release();
    }
}

async function deleteBoat(boatId, button) {
    if (!confirm(`Delete the boat "${nameOf("boats", boatId, "without a name")}"? Its details and photos list are lost, but bookings already made stay. To hide it from the fleet page for a while, edit it and set the status to Out of service. Deleting cannot be undone.`)) return;

    const deleted = await runChange(button, "Boat deleted. Trips that list it still show it: edit those trips to remove it.", () => deleteDoc(doc(db, "boats", boatId)));
    if (deleted) loadBoatsList();
}

async function loadRevenue() {
    const summary = document.getElementById("admin-revenue");
    const chart = document.getElementById("revenue-over-time-chart");
    const tables = document.getElementById("revenue-tables");

    try {
        const snapshot = await getDocs(collection(db, "bookings"));
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const periods = [
            { label: "Today", from: startOfToday, revenue: 0, cost: 0 },
            { label: "This week", from: startOfWeek, revenue: 0, cost: 0 },
            { label: "This month", from: startOfMonth, revenue: 0, cost: 0 },
            { label: "All time", from: null, revenue: 0, cost: 0 }
        ];
        const byTrip = {};
        const byBoat = {};
        const byMonth = {};
        const add = (group, key, revenue, cost) => {
            group[key] ||= { revenue: 0, cost: 0 };
            group[key].revenue += revenue;
            group[key].cost += cost;
        };

        snapshot.forEach((docSnap) => {
            const booking = docSnap.data();
            if (!isConfirmedBooking(booking)) return;
            const revenue = Number(booking.totalPrice) || 0;
            const cost = Number(booking.cost) || 0;
            const made = getBookingDate(booking.createdAt);
            periods.forEach((period) => {
                if (period.from && !(made && made >= period.from)) return;
                period.revenue += revenue;
                period.cost += cost;
            });
            add(byTrip, booking.tripName || "Unnamed trip", revenue, cost);
            add(byBoat, assigned(booking.boatName) || "No boat", revenue, cost);
            if (made) add(byMonth, dayKey(made).slice(0, 7), revenue, cost);
        });

        summary.innerHTML = `
            <dl class="figures">
                ${periods.map((period) => `<div><dt>${period.label}</dt><dd>${money(period.revenue)}</dd><dd class="figure-note">Profit: ${money(period.revenue - period.cost)}</dd></div>`).join("")}
            </dl>
        `;

        const monthLabel = (key, options) => new Date(`${key}-01T00:00:00`).toLocaleDateString("en-GB", options);
        chart.innerHTML = columnChart(Object.entries(byMonth).sort((a, b) => a[0].localeCompare(b[0])).slice(-12)
            .map(([key, data]) => ({ label: monthLabel(key, { month: "short", year: "2-digit" }), value: data.revenue })));

        const byRevenue = (group) => Object.entries(group).sort((a, b) => b[1].revenue - a[1].revenue);
        const months = Object.entries(byMonth).sort((a, b) => b[0].localeCompare(a[0]))
            .map(([key, data]) => [monthLabel(key, { month: "long", year: "numeric" }), data]);
        tables.innerHTML = moneyTable("By trip", "Trip", byRevenue(byTrip)) + moneyTable("By boat", "Boat", byRevenue(byBoat)) + moneyTable("By month", "Month", months);
    } catch (error) {
        console.error("Error loading revenue:", error);
        summary.innerHTML = `<p class="quiet">Revenue could not be loaded. Refresh the page to try again.</p>`;
    }
}

function moneyTable(title, nameLabel, rows) {
    return `
        <section class="panel">
            <div class="panel-head"><h2>${title}</h2></div>
            ${rows.length ? `
                <div class="table-wrap"><table>
                    <thead><tr><th scope="col">${nameLabel}</th><th scope="col">Revenue</th><th scope="col">Cost</th><th scope="col">Profit</th><th scope="col">Margin</th></tr></thead>
                    <tbody>${rows.map(([name, data]) => `
                        <tr><th scope="row">${escapeHtml(name)}</th><td data-label="Revenue">${money(data.revenue)}</td><td data-label="Cost">${money(data.cost)}</td><td data-label="Profit">${money(data.revenue - data.cost)}</td><td data-label="Margin">${data.revenue > 0 ? Math.round((data.revenue - data.cost) / data.revenue * 100) : 0}%</td></tr>
                    `).join("")}</tbody>
                </table></div>
            ` : `<p class="quiet">No data yet.</p>`}
        </section>
    `;
}

/* ---------------- EXPENSES ---------------- */

async function loadExpensesList() {
    const listContainer = document.getElementById("admin-expenses-list");
    const summaryContainer = document.getElementById("expenses-summary");
    const selectedMonth = document.getElementById("expense-month-filter").value;

    try {
        const snapshot = await getDocs(collection(db, "expenses"));

        let expenses = [];
        snapshot.forEach((docSnap) => {
            expenses.push({ id: docSnap.id, ...docSnap.data() });
        });

        // Filter by selected month
        expenses = expenses.filter((exp) => exp.month === selectedMonth);

        if (expenses.length === 0) {
            listContainer.innerHTML = `<p class="quiet">No expenses for this month. Press Add expense for fuel, salaries or marina rent and it is taken off your net profit.</p>`;
            summaryContainer.innerHTML = `<div class="panel-head"><h2>By category</h2></div><p class="quiet">Nothing recorded yet.</p>`;
            return;
        }

        let html = "";
        let totalExpenses = 0;
        const byCategory = {};

        expenses.forEach((exp) => {
            totalExpenses += exp.amount || 0;
            byCategory[exp.category] = (byCategory[exp.category] || 0) + (exp.amount || 0);

            html += `
                <div class="line">
                    <span><strong>${escapeHtml(exp.category || "Other")}</strong>${exp.notes ? ` ${escapeHtml(exp.notes)}` : ""}</span>
                    <b>${money(exp.amount)}</b>
                    <div class="acts">
                        <button type="button" class="btn edit-expense-btn" data-id="${escapeHtml(exp.id)}">Edit</button>
                        <button type="button" class="btn btn-danger delete-expense-btn" data-id="${escapeHtml(exp.id)}">Delete</button>
                    </div>
                </div>
            `;
        });

        listContainer.innerHTML = html;

        const categoryRowsHTML = Object.entries(byCategory).map(([cat, amount]) => `
            <div class="line">
                <span>${escapeHtml(cat)}</span>
                <span>${amount.toLocaleString()} EGP</span>
            </div>
        `).join("");

        summaryContainer.innerHTML = `
            <div class="panel-head"><h2>By category</h2><span>${money(totalExpenses)} in total</span></div>
            ${categoryRowsHTML}
        `;

        document.querySelectorAll(".edit-expense-btn").forEach((btn) => {
            btn.addEventListener("click", () => editExpense(btn.dataset.id));
        });

        document.querySelectorAll(".delete-expense-btn").forEach((btn) => {
            btn.addEventListener("click", () => deleteExpense(btn.dataset.id, btn));
        });

    } catch (error) {
        console.error("Error loading expenses:", error);
        listContainer.innerHTML = `<p class="quiet">${LOAD_FAILED("Expenses")}</p>`;
    }
}

async function loadNetProfit() {
    const container = document.getElementById("net-profit-summary");
    const selectedMonth = document.getElementById("expense-month-filter").value;

    try {
        const [bookingsSnap, expensesSnap] = await Promise.all([
            getDocs(collection(db, "bookings")),
            getDocs(collection(db, "expenses"))
        ]);

        let tripRevenue = 0, tripCost = 0;
        bookingsSnap.forEach((docSnap) => {
            const b = docSnap.data();
            if (!isConfirmedBooking(b)) return;
            if (extractMonthFromScheduleText(b.scheduleText) === selectedMonth) {
                tripRevenue += b.totalPrice || 0;
                tripCost += b.cost || 0;
            }
        });

        let totalExpenses = 0;
        expensesSnap.forEach((docSnap) => {
            const exp = docSnap.data();
            if (exp.month === selectedMonth) totalExpenses += exp.amount || 0;
        });

        const netProfit = tripRevenue - tripCost - totalExpenses;

        container.innerHTML = `
            <div class="panel-head"><h2>Net profit</h2><span>Confirmed trips taking place this month</span></div>
            <div class="line">
                <span>Trip Revenue</span>
                <span>${tripRevenue.toLocaleString()} EGP</span>
            </div>
            <div class="line">
                <span>Trip Costs</span>
                <span>${tripCost.toLocaleString()} EGP</span>
            </div>
            <div class="line">
                <span>Monthly Expenses</span>
                <span>${totalExpenses.toLocaleString()} EGP</span>
            </div>
            <div class="line line-total">
                <span><strong>Net Profit</strong></span>
                <span><strong>${netProfit.toLocaleString()} EGP</strong></span>
            </div>
        `;
    } catch (error) {
        console.error("Error computing net profit:", error);
        container.innerHTML = `<p class="quiet">${LOAD_FAILED("Net profit")}</p>`;
    }
}

function showExpenseForm(expense = null) {
    const formContainer = document.getElementById("expense-form-container");
    rememberPlace(formContainer);
    const selectedMonth = document.getElementById("expense-month-filter").value;

    formContainer.innerHTML = `
        <form id="expense-form" class="admin-form">
            <label>Category:
                <select id="expense-category">
                    <option value="Marina Rent" ${expense?.category === "Marina Rent" ? "selected" : ""}>Marina Rent</option>
                    <option value="Captain Salaries" ${expense?.category === "Captain Salaries" ? "selected" : ""}>Captain Salaries</option>
                    <option value="Maintenance" ${expense?.category === "Maintenance" ? "selected" : ""}>Maintenance</option>
                    <option value="Fuel" ${expense?.category === "Fuel" ? "selected" : ""}>Fuel</option>
                    <option value="Other" ${expense?.category === "Other" ? "selected" : ""}>Other</option>
                </select>
            </label>
            <label>Amount (EGP): <input type="number" id="expense-amount" value="${escapeHtml(expense?.amount || "")}" required></label>
            <label>Month: <input type="month" id="expense-month" value="${escapeHtml(expense?.month || selectedMonth)}" required></label>
            <label>Notes: <input type="text" id="expense-notes" value="${escapeHtml(expense?.notes || "")}" placeholder="Optional details"></label>

            <div>
                <button type="submit" class="btn btn-main">${editingExpenseId ? "Update Expense" : "Add Expense"}</button>
                <button type="button" id="cancel-expense-form-btn" class="btn">Cancel</button>
            </div>
        </form>
    `;

    document.getElementById("cancel-expense-form-btn").addEventListener("click", () => {
        closeForm(formContainer);
        editingExpenseId = null;
    });

    document.getElementById("expense-form").addEventListener("submit", handleExpenseFormSubmit);
    openForm(formContainer);
}

async function editExpense(expenseId) {
    try {
        const snapshot = await getDocs(collection(db, "expenses"));
        let expenseData = null;

        snapshot.forEach((docSnap) => {
            if (docSnap.id === expenseId) {
                expenseData = docSnap.data();
            }
        });

        if (expenseData) {
            editingExpenseId = expenseId;
            showExpenseForm(expenseData);
        }
    } catch (error) {
        console.error("Error loading expense for edit:", error);
        notify(LOAD_FAILED("The expense"));
    }
}

async function handleExpenseFormSubmit(e) {
    e.preventDefault();

    const expenseData = {
        category: document.getElementById("expense-category").value,
        amount: parseFloat(document.getElementById("expense-amount").value),
        month: document.getElementById("expense-month").value,
        notes: document.getElementById("expense-notes").value
    };

    const release = busy(e.target.querySelector("[type=submit]"), "Saving...");
    try {
        if (editingExpenseId) {
            await updateDoc(doc(db, "expenses", editingExpenseId), expenseData);
        } else {
            await addDoc(collection(db, "expenses"), expenseData);
        }

        closeForm(document.getElementById("expense-form-container"));
        notify("Expense saved.", "ok");
        editingExpenseId = null;
        loadExpensesList();
        loadNetProfit();

    } catch (error) {
        console.error("Error saving expense:", error);
        notify(SAVE_FAILED);
        release();
    }
}

async function deleteExpense(expenseId, button) {
    const line = button.closest(".line");
    if (!confirm(`Delete this expense: ${line.querySelector("strong").textContent}, ${line.querySelector("b").textContent}? It is added back to your net profit. This cannot be undone.`)) return;

    const deleted = await runChange(button, "Expense deleted.", () => deleteDoc(doc(db, "expenses", expenseId)));
    if (!deleted) return;
    loadExpensesList();
    loadNetProfit();
}

