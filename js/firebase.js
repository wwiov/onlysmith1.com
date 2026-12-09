/* =========================================
   ONLYSMITH
   FIREBASE.JS — PRODUCTION CONNECTION
   FIRESTORE + REALTIME DATABASE
========================================= */

import { initializeApp } from
"https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";

import {
    getAuth,
    setPersistence,
    browserLocalPersistence
} from
"https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
    getFirestore
} from
"https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

import { getStorage } from
"https://www.gstatic.com/firebasejs/11.10.0/firebase-storage.js";

import { getFunctions } from
"https://www.gstatic.com/firebasejs/11.10.0/firebase-functions.js";

import { getDatabase } from
"https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js";


// =========================================
// 1. FIREBASE CONFIGURATION
// =========================================

const firebaseConfig = {
    apiKey: "AIzaSyBywEl-CzERmx9PJ8fwZg19m9jEKZrRsyk",
    authDomain: "onlysmith.firebaseapp.com",
    projectId: "onlysmith",
    storageBucket: "onlysmith.firebasestorage.app",
    messagingSenderId: "2962500651",
    appId: "1:2962500651:web:418a0996e4c3b972080e6e",
    databaseURL: "https://onlysmith-default-rtdb.firebaseio.com"
};


// =========================================
// 2. INITIALIZE FIREBASE
// =========================================

export const app = initializeApp(firebaseConfig);


// =========================================
// 3. ENVIRONMENT
// =========================================

// Localhost now uses production Firebase.
// No emulator connections are enabled.

export const usingFirebaseEmulators = false;


// =========================================
// 4. AUTHENTICATION
// =========================================

export const auth = getAuth(app);

export const authReady = setPersistence(
    auth,
    browserLocalPersistence
);


// =========================================
// 5. FIRESTORE
// =========================================

export const db = getFirestore(app);


// =========================================
// 6. PRODUCTION CONTENT FIREBASE
// =========================================

const productionApp = initializeApp(
    firebaseConfig,
    "onlysmith-production-content"
);

export const productionDb = getFirestore(productionApp);

export const productionAuth = getAuth(productionApp);

export const productionAuthReady = setPersistence(
    productionAuth,
    browserLocalPersistence
);


// =========================================
// 7. REALTIME DATABASE
// =========================================

export const rtdb = getDatabase(app);


// =========================================
// 8. STORAGE
// =========================================

export const storage = getStorage(app);


// =========================================
// 9. CLOUD FUNCTIONS
// =========================================

export const functions = getFunctions(app);


// =========================================
// 10. CONNECTION STATUS
// =========================================

console.log("--------------------------------");
console.log("ONLYSMITH FIREBASE INITIALIZED");
console.log("Project ID:", firebaseConfig.projectId);
console.log("Environment: PRODUCTION FIREBASE");
console.log("Authentication: Initialized");
console.log("Firestore: Initialized");
console.log("Realtime Database: Initialized");
console.log("Storage: Initialized");
console.log("Cloud Functions: Initialized");
console.log("--------------------------------");

