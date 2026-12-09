/* =========================================
   ONLYSMITH
   ADMIN-AUTH.JS
========================================= */

import {
    productionAuth,
    productionAuthReady
} from "./firebase.js";

import {
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";


// =========================================
// 1. GET HTML ELEMENTS
// =========================================

const loginForm = document.getElementById("admin-login-form");
const emailInput = document.getElementById("admin-email");
const passwordInput = document.getElementById("admin-password");
const loginBtn = document.getElementById("login-btn");
const loginMessage = document.getElementById("login-message");


// =========================================
// 2. DISPLAY MESSAGES
// =========================================

function showMessage(message, success = false) {

    loginMessage.textContent = message;

    loginMessage.style.color = success
        ? "#20d58a"
        : "#ff6477";

}


// =========================================
// 3. CHECK ADMIN AUTHORIZATION
// =========================================

async function isAuthorizedAdmin(user) {

    const token = await user.getIdTokenResult(true);

    return token.claims.admin === true;

}


// =========================================
// 4. CHECK EXISTING LOGIN
// =========================================

await productionAuthReady;

onAuthStateChanged(productionAuth, async (user) => {

    if (!user) return;

    try {

        const authorized = await isAuthorizedAdmin(user);

        if (authorized) {

            window.location.replace("admin.html");

        } else {

            await signOut(productionAuth);

            showMessage(
                "This account is not authorized to access the admin dashboard."
            );

        }

    } catch (error) {

        console.error("Admin authorization error:", error);

        showMessage("Unable to verify administrator access.");

    }

});


// =========================================
// 5. ADMIN LOGIN
// =========================================

loginForm.addEventListener("submit", async function (event) {

    event.preventDefault();

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {

        showMessage("Please enter your email and password.");

        return;

    }

    loginBtn.disabled = true;
    loginBtn.textContent = "Signing in...";

    showMessage("Checking administrator credentials...", true);

    try {

        const credentials = await signInWithEmailAndPassword(
            productionAuth,
            email,
            password
        );

        const user = credentials.user;

        const authorized = await isAuthorizedAdmin(user);

        if (!authorized) {

            await signOut(productionAuth);

            throw new Error("ADMIN_NOT_AUTHORIZED");

        }

        showMessage("Login successful. Opening dashboard...", true);

        window.location.replace("admin.html");

    } catch (error) {

        console.error("Admin login error:", error);

        if (error.message === "ADMIN_NOT_AUTHORIZED") {

            showMessage(
                "Your account does not have administrator permission."
            );

        } else if (
            error.code === "auth/invalid-credential" ||
            error.code === "auth/user-not-found" ||
            error.code === "auth/wrong-password"
        ) {

            showMessage("Incorrect email or password.");

        } else if (error.code === "auth/too-many-requests") {

            showMessage("Too many attempts. Please try again later.");

        } else if (error.code === "auth/network-request-failed") {

            showMessage("Network error. Check your internet connection.");

        } else {

            showMessage("Login failed. Please try again.");

        }

    } finally {

        loginBtn.disabled = false;
        loginBtn.textContent = "Sign In";

    }

});
