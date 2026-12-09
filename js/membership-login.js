/* =========================================
   ONLYSMITH
   MEMBERSHIP LOGIN
   FIREBASE EMAIL LINK AUTHENTICATION
========================================= */

import {
    auth,
    authReady
} from "./firebase.js";

import {
    sendSignInLinkToEmail,
    isSignInWithEmailLink,
    signInWithEmailLink
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";


document.addEventListener("DOMContentLoaded", async function () {

    // =========================================
    // 1. CONFIGURATION
    // =========================================

    const EMAIL_STORAGE_KEY = "onlysmith_membership_email";

    const MEMBERSHIP_LOGIN_URL =
        "https://wwiov.github.io/onlysmith1.com/membership-login.html";


    // =========================================
    // 2. PAGE ELEMENTS
    // =========================================

    const loginForm = document.getElementById(
        "membership-login-form"
    );

    const emailInput = document.getElementById(
        "member-email"
    );

    const sendButton = document.getElementById(
        "send-link-btn"
    );

    const messageBox = document.getElementById(
        "login-message"
    );


    if (!loginForm || !emailInput || !sendButton || !messageBox) {
        console.error("Membership login HTML elements are missing.");
        return;
    }


    // =========================================
    // 3. MESSAGE DISPLAY
    // =========================================

    function showMessage(message, type = "success") {

        messageBox.textContent = message;

        messageBox.className = "message " + type;

    }


    function clearMessage() {

        messageBox.textContent = "";
        messageBox.className = "message";

    }


    // =========================================
    // 4. WAIT FOR FIREBASE
    // =========================================

    try {

        await authReady;

    } catch (error) {

        console.error("Firebase initialization error:", error);

        showMessage(
            "Unable to connect to ONLYSMITH authentication. Please try again.",
            "error"
        );

        sendButton.disabled = true;

        return;
    }


    // =========================================
    // 5. SEND FIREBASE EMAIL LINK
    // =========================================

    loginForm.addEventListener("submit", async function (event) {

        event.preventDefault();

        clearMessage();

        const email = emailInput.value.trim().toLowerCase();

        if (!email) {

            showMessage(
                "Please enter your email address.",
                "error"
            );

            return;
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {

            showMessage(
                "Please enter a valid email address.",
                "error"
            );

            return;
        }


        sendButton.disabled = true;
        sendButton.textContent = "Sending login link...";


        try {

            const actionCodeSettings = {

                url: MEMBERSHIP_LOGIN_URL,

                handleCodeInApp: true

            };


            await sendSignInLinkToEmail(
                auth,
                email,
                actionCodeSettings
            );


            // Remember the email on this browser.
            localStorage.setItem(
                EMAIL_STORAGE_KEY,
                email
            );


            showMessage(
                "Your secure login link has been sent. Please check your Gmail inbox and click the link to continue.",
                "success"
            );


            loginForm.reset();


        } catch (error) {

            console.error(
                "Membership email link error:",
                error
            );


            let errorMessage =
                "Unable to send your login link. Please try again.";


            if (error.code === "auth/invalid-email") {

                errorMessage = "The email address is invalid.";

            } else if (error.code === "auth/unauthorized-continue-uri") {

                errorMessage =
                    "The membership login domain is not authorized in Firebase.";

            } else if (error.code === "auth/operation-not-allowed") {

                errorMessage =
                    "Firebase email-link authentication is not enabled.";

            } else if (error.code === "auth/too-many-requests") {

                errorMessage =
                    "Too many attempts. Please wait before trying again.";

            }


            showMessage(
                errorMessage,
                "error"
            );


        } finally {

            sendButton.disabled = false;
            sendButton.textContent = "Send Login Link";

        }

    });


    
    // =========================================
    // 6. VERIFY EMAIL AND CHECK MEMBERSHIP
    // =========================================

    if (isSignInWithEmailLink(auth, window.location.href)) {

        sendButton.disabled = true;
        sendButton.textContent = "Verifying email...";

        try {

            let email = localStorage.getItem(
                EMAIL_STORAGE_KEY
            );

            if (!email) {
                email = window.prompt(
                    "Enter the same email address where you received your ONLYSMITH login link:"
                );
            }

            if (!email || !email.trim()) {
                throw new Error(
                    "Email address is required to complete verification."
                );
            }

            email = email.trim().toLowerCase();

            // Complete Firebase email authentication.
            const result = await signInWithEmailLink(
                auth,
                email,
                window.location.href
            );

            const verifiedEmail = result.user.email;

            localStorage.setItem(
                EMAIL_STORAGE_KEY,
                verifiedEmail
            );

            // Remove authentication parameters from URL.
            window.history.replaceState(
                {},
                document.title,
                MEMBERSHIP_LOGIN_URL
            );

            showMessage(
                "Email verified. Checking your membership...",
                "success"
            );

            // Obtain a fresh Firebase ID token.
            const token = await result.user.getIdToken(true);

            // Ask Cloudflare to check the verified email.
            const response = await fetch(
                "https://onlysmith-secure-media.servicescompany456.workers.dev/membership/status",
                {
                    method: "GET",
                    headers: {
                        "Authorization": `Bearer ${token}`
                    }
                }
            );

            const data = await response.json();

            if (!response.ok || data.success !== true) {
                throw new Error(
                    data.message || "Unable to check membership."
                );
            }

            emailInput.value = verifiedEmail;
            emailInput.disabled = true;

            if (data.active === true) {

                showMessage(
                    "Welcome to ONLYSMITH! Your membership is active. You have access to premium photos and videos until " +
                    new Date(
                        data.membership.expiresAt * 1000
                    ).toLocaleDateString(),
                    "success"
                );

                sendButton.textContent = "Membership Active";

                // Save status for display only.
                // The Worker remains the authority for access.
                sessionStorage.setItem(
                    "onlysmith_membership_active",
                    "true"
                );

            } else {

                showMessage(
                    "Your email has been verified, but we could not find an active membership for this Gmail address. Please check that you used the same email for your membership payment.",
                    "error"
                );

                sendButton.textContent = "Email Verified";

            }

            console.log(
                "ONLYSMITH membership check:",
                data
            );

        } catch (error) {

            console.error(
                "Membership verification error:",
                error
            );

            showMessage(
                error.message ||
                "Unable to verify your membership. Please try again.",
                "error"
            );

            sendButton.disabled = false;
            sendButton.textContent = "Send Login Link";
        }
    }



    // =========================================
    // 7. APP INITIALIZED
    // =========================================

    console.log("--------------------------------");
    console.log("ONLYSMITH MEMBERSHIP LOGIN");
    console.log("Firebase email authentication: Ready");
    console.log("Email link sending: Ready");
    console.log("Email link verification: Ready");
    console.log("--------------------------------");

});


