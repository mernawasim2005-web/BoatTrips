import "./js/page-safety.js?v=1";
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";


// These values are meant to be public: they only say which Firebase project to use.
// What protects the data is firestore.rules. Never put a password, a private key or
// a service account file in this folder.
//
// No measurementId on purpose: this site does not use Google Analytics. Adding it
// means asking visitors for cookie consent first (see cookies.html).
const firebaseConfig = {
  apiKey: "AIzaSyAusRP1hB59S-m3aRbOfaWg-T-B8wR4xF0",
  authDomain: "boat-trips-system.firebaseapp.com",
  projectId: "boat-trips-system",
  storageBucket: "boat-trips-system.firebasestorage.app",
  messagingSenderId: "336863107594",
  appId: "1:336863107594:web:9877cef32c135a33139df3"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
// Email and password only, so the pop-up sign-in code from Google is not loaded.
const auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence]
});

export { app, db, auth };