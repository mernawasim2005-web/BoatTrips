import { signInWithEmailAndPassword } 
    from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import { auth } from "./firebase.js?v=2";

// Only this account may use the owner login form.
const OWNER_LOGIN_EMAIL = "boattrips.admin@gmail.com";

const WRONG_LOGIN = "This email and password do not match. Check both for typing mistakes. To set a new password, use Forgot password on the My Account page.";
const LOGIN_ERRORS = {
    "auth/too-many-requests": "Too many tries in a row. Wait a few minutes, then try again.",
    "auth/network-request-failed": "You seem to be offline. Check your internet connection, then try again."
};

const form = document.getElementById("login-form");
const submitButton = form.querySelector("[type=submit]");
const errorMessage = document.getElementById("login-error");
const accessNote = document.getElementById("owner-login-note");

if (new URLSearchParams(window.location.search).get("denied") === "1" && accessNote) {
    accessNote.hidden = false;
}

form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value;

    errorMessage.textContent = "";

    if (email.toLowerCase() !== OWNER_LOGIN_EMAIL) {
        errorMessage.textContent = WRONG_LOGIN;
        return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Signing in...";

    try {
        await signInWithEmailAndPassword(auth, email, password);
        window.location.href = "admin.html";
    } catch (error) {
        console.error("Login error:", error);
        errorMessage.textContent = LOGIN_ERRORS[error.code] || WRONG_LOGIN;
        submitButton.disabled = false;
        submitButton.textContent = "Sign in";
        document.getElementById("login-password").focus();
    }
});
