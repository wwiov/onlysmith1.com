
/* =========================================
   ONLYSMITH
   CHAT.JS — PRIVATE CHAT + BOOKING + EMAIL
========================================= */

import { app } from "./firebase.js";

import {
    initializeApp
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";

import {
    getAuth,
    signInAnonymously,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
    getFirestore,
    addDoc,
    collection,
    doc,
    getDoc,
    onSnapshot,
    orderBy,
    query,
    serverTimestamp,
    limitToLast
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

import emailjs from "https://cdn.jsdelivr.net/npm/@emailjs/browser@4/+esm";


/* =========================================
   1. SEPARATE VISITOR FIREBASE APP
========================================= */

const visitorApp = initializeApp(
    app.options,
    "ONLYSMITHVisitor"
);

const visitorAuth = getAuth(visitorApp);
const visitorDb = getFirestore(visitorApp);


/* =========================================
   2. EMAILJS CONFIGURATION
========================================= */

// Public key is intended for frontend use.
// Never put your EmailJS Private Key here.

const EMAILJS_PUBLIC_KEY = "aFVZY9TlZtwxh1N1";

const EMAILJS_SERVICE_ID = "service_av1vaom";

// Admin receives booking notifications.
const EMAILJS_ADMIN_TEMPLATE_ID = "template_tmv57lh";

// Visitor receives booking confirmation.
const EMAILJS_VISITOR_TEMPLATE_ID = "template_6jj6tjh";


/* =========================================
   3. HTML ELEMENTS
========================================= */

// Visitor details
const visitorDetails = document.getElementById("visitor-details");
const visitorNameInput = document.getElementById("visitor-name");
const startChatButton = document.getElementById("start-chat-btn");
const startChatStatus = document.getElementById("chat-start-status");

// Conversation
const chatConversation = document.getElementById("chat-conversation");
const chatMessages = document.getElementById("chat-messages");

// Message form
const messageForm = document.getElementById("chat-message-form");
const messageInput = document.getElementById("chat-message-input");
const sendMessageButton = document.getElementById("send-message-btn");
const messageStatus = document.getElementById("message-status");

// Booking controls
const bookingToggleButton = document.getElementById("booking-toggle-btn");
const bookingCloseButton = document.getElementById("booking-close-btn");
const bookingFormWrapper = document.getElementById("booking-form-wrapper");
const bookingForm = document.getElementById("booking-form");
const bookingNameInput = document.getElementById("booking-name");
const bookingDateInput = document.getElementById("booking-date");
const bookingSubmitButton = document.getElementById("booking-submit-btn");
const bookingStatus = document.getElementById("booking-status");


/* =========================================
   4. SETTINGS
========================================= */

const STORAGE_KEY = "onlysmith_chat_conversation";

const MAX_NAME_LENGTH = 40;
const MAX_MESSAGE_LENGTH = 2000;

let currentUser = null;
let currentConversationId = null;
let currentVisitorName = "";

let unsubscribeMessages = null;

let chatStarted = false;
let sendingMessage = false;
let sendingBooking = false;


/* =========================================
   5. STATUS DISPLAY
========================================= */

function showStatus(element, message, type = "") {

    if (!element) return;

    element.textContent = message;

    element.classList.remove("success", "error");

    if (type) {
        element.classList.add(type);
    }

}


/* =========================================
   6. WAIT FOR VISITOR AUTH
========================================= */

function waitForVisitorAuth() {

    return new Promise((resolve, reject) => {

        let unsubscribe = () => {};

        unsubscribe = onAuthStateChanged(
            visitorAuth,

            user => {
                unsubscribe();
                resolve(user);
            },

            error => {
                unsubscribe();
                reject(error);
            }
        );

    });

}


/* =========================================
   7. INITIALIZE ANONYMOUS VISITOR
========================================= */

async function initializeVisitor() {

    let user = await waitForVisitorAuth();

    if (!user) {

        const result = await signInAnonymously(visitorAuth);

        user = result.user;

    }

    if (!user || !user.isAnonymous) {

        throw new Error(
            "Anonymous visitor authentication could not be established."
        );

    }

    currentUser = user;

    console.log("ONLYSMITH visitor authentication ready.");

}


/* =========================================
   8. INITIALIZE EMAILJS
========================================= */

emailjs.init({
    publicKey: EMAILJS_PUBLIC_KEY
});


/* =========================================
   9. SEND BOOKING EMAILS
========================================= */

async function sendBookingEmails(bookingData) {

    const templateParams = {

        customer_name: bookingData.customerName,

        customer_email: bookingData.customerEmail,

        requested_service: bookingData.requestedService,

        preferred_date: bookingData.preferredDate,

        preferred_time: bookingData.preferredTime,

        additional_message:
            bookingData.additionalMessage || "No additional details."

    };

    const results = await Promise.allSettled([

        // Notification to ONLYSMITH administrator.
        emailjs.send(
            EMAILJS_SERVICE_ID,
            EMAILJS_ADMIN_TEMPLATE_ID,
            templateParams
        ),

        // Confirmation to the visitor.
        emailjs.send(
            EMAILJS_SERVICE_ID,
            EMAILJS_VISITOR_TEMPLATE_ID,
            templateParams
        )

    ]);

    const adminEmailSent =
        results[0].status === "fulfilled";

    const visitorEmailSent =
        results[1].status === "fulfilled";

    results.forEach((result, index) => {

        if (result.status === "rejected") {

            console.error(
                index === 0
                    ? "Admin booking email failed:"
                    : "Visitor confirmation email failed:",
                result.reason
            );

        }

    });

    return {
        adminEmailSent,
        visitorEmailSent
    };

}


/* =========================================
   10. LOADING BUTTON
========================================= */

function setChatLoading(loading) {

    if (startChatButton) {

        startChatButton.disabled = loading;

        startChatButton.textContent = loading
            ? "Connecting..."
            : "Start Conversation";

    }

    if (visitorNameInput) {
        visitorNameInput.disabled = loading;
    }

}


/* =========================================
   11. RESTORE PREVIOUS CONVERSATION
========================================= */

async function findPreviousConversation() {

    if (!currentUser) return null;

    let savedId = null;

    try {

        savedId = localStorage.getItem(STORAGE_KEY);

    } catch (error) {

        console.warn("Local storage unavailable.");

    }

    if (!savedId) return null;

    try {

        const conversationRef = doc(
            visitorDb,
            "conversations",
            savedId
        );

        const snapshot = await getDoc(conversationRef);

        if (!snapshot.exists()) {
            return null;
        }

        const conversation = snapshot.data();

        if (conversation.ownerUid !== currentUser.uid) {
            return null;
        }

        return savedId;

    } catch (error) {

        console.error(
            "Could not restore conversation:",
            error
        );

        return null;

    }

}


/* =========================================
   12. CREATE CONVERSATION
========================================= */

async function createConversation(visitorName) {

    if (!currentUser || !currentUser.isAnonymous) {

        throw new Error("Visitor authentication is missing.");

    }

    const conversationData = {

        ownerUid: currentUser.uid,

        visitorName: visitorName,

        status: "open",

        createdAt: serverTimestamp()

    };

    const conversationRef = await addDoc(
        collection(visitorDb, "conversations"),
        conversationData
    );

    currentConversationId = conversationRef.id;

    try {

        localStorage.setItem(
            STORAGE_KEY,
            currentConversationId
        );

    } catch (error) {

        console.warn("Could not save conversation reference.");

    }

    return currentConversationId;

}


/* =========================================
   13. DISPLAY MESSAGE
========================================= */

function displayMessage(messageData) {

    const message = document.createElement("div");

    const isVisitor =
        messageData.senderUid === currentUser.uid;

    message.className = isVisitor
        ? "chat-message visitor"
        : "chat-message creator";

    const bubble = document.createElement("div");

    bubble.className = "chat-message-bubble";

    bubble.textContent = messageData.text || "";

    const meta = document.createElement("small");

    meta.className = "chat-message-meta";

    let timeText = "Sending...";

    if (messageData.createdAt?.toDate) {

        timeText = messageData.createdAt
            .toDate()
            .toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit"
            });

    }

    meta.textContent = timeText;

    message.append(bubble, meta);

    chatMessages.appendChild(message);

}


/* =========================================
   14. REAL-TIME MESSAGE LISTENER
========================================= */

function listenForMessages() {

    if (!currentConversationId) return;

    if (unsubscribeMessages) {
        unsubscribeMessages();
    }

    const messagesRef = collection(
        visitorDb,
        "conversations",
        currentConversationId,
        "messages"
    );

    const messagesQuery = query(
        messagesRef,
        orderBy("createdAt", "asc"),
        limitToLast(100)
    );

    unsubscribeMessages = onSnapshot(
        messagesQuery,

        snapshot => {

            chatMessages.replaceChildren();

            if (snapshot.empty) {

                const emptyMessage = document.createElement("p");

                emptyMessage.className = "chat-empty";

                emptyMessage.textContent =
                    "Your conversation has started. Send your first message!";

                chatMessages.appendChild(emptyMessage);

                return;

            }

            snapshot.forEach(documentSnapshot => {

                displayMessage(documentSnapshot.data());

            });

            chatMessages.scrollTop =
                chatMessages.scrollHeight;

        },

        error => {

            console.error("Message listener error:", error);

            showStatus(
                messageStatus,
                "Unable to load messages. Please check your connection and permissions.",
                "error"
            );

        }

    );

}


/* =========================================
   15. START CONVERSATION
========================================= */

async function startConversation() {

    if (chatStarted) return;

    const visitorName = visitorNameInput.value.trim();

    if (!visitorName) {

        showStatus(
            startChatStatus,
            "Please enter your name.",
            "error"
        );

        visitorNameInput.focus();

        return;

    }

    if (visitorName.length > MAX_NAME_LENGTH) {

        showStatus(
            startChatStatus,
            "Your name must be 40 characters or fewer.",
            "error"
        );

        return;

    }

    setChatLoading(true);

    showStatus(
        startChatStatus,
        "Connecting to ONLYSMITH..."
    );

    try {

        await initializeVisitor();

        currentVisitorName = visitorName;

        currentConversationId =
            await findPreviousConversation();

        if (!currentConversationId) {

            await createConversation(visitorName);

        }

        chatStarted = true;

        visitorDetails.hidden = true;

        chatConversation.hidden = false;

        if (bookingNameInput) {
            bookingNameInput.value = visitorName;
        }

        listenForMessages();

        showStatus(
            messageStatus,
            "You're connected. Send your message!",
            "success"
        );

        messageInput.focus();

        console.log(
            "ONLYSMITH conversation:",
            currentConversationId
        );

    } catch (error) {

        console.error("Could not start chat:", error);

        showStatus(
            startChatStatus,
            error.message || "Unable to start chat. Please try again.",
            "error"
        );

        setChatLoading(false);

    }

}


/* =========================================
   16. SEND CHAT MESSAGE
========================================= */

async function sendMessage(event) {

    event.preventDefault();

    if (!chatStarted || !currentUser || !currentConversationId) {

        showStatus(
            messageStatus,
            "Please start your conversation first.",
            "error"
        );

        return;

    }

    if (sendingMessage) return;

    const messageText = messageInput.value.trim();

    if (!messageText) return;

    if (messageText.length > MAX_MESSAGE_LENGTH) {

        showStatus(
            messageStatus,
            "Your message is too long.",
            "error"
        );

        return;

    }

    sendingMessage = true;

    sendMessageButton.disabled = true;

    try {

        const messagesRef = collection(
            visitorDb,
            "conversations",
            currentConversationId,
            "messages"
        );

        await addDoc(messagesRef, {

            senderUid: currentUser.uid,

            senderRole: "visitor",

            text: messageText,

            createdAt: serverTimestamp()

        });

        messageInput.value = "";

        showStatus(messageStatus, "");

        messageInput.focus();

    } catch (error) {

        console.error("Message sending error:", error);

        showStatus(
            messageStatus,
            "Message could not be sent. Please try again.",
            "error"
        );

    } finally {

        sendingMessage = false;

        sendMessageButton.disabled = false;

    }

}


/* =========================================
   17. OPEN AND CLOSE BOOKING FORM
========================================= */

function openBookingForm() {

    if (!chatStarted) return;

    bookingFormWrapper.hidden = false;

    bookingToggleButton.setAttribute(
        "aria-expanded",
        "true"
    );

    showStatus(bookingStatus, "");

    bookingForm.scrollIntoView({
        behavior: "smooth",
        block: "nearest"
    });

}

function closeBookingForm() {

    bookingFormWrapper.hidden = true;

    bookingToggleButton.setAttribute(
        "aria-expanded",
        "false"
    );

}


/* =========================================
   18. SET MINIMUM BOOKING DATE
========================================= */

function setMinimumBookingDate() {

    if (!bookingDateInput) return;

    const now = new Date();

    const year = now.getFullYear();

    const month = String(now.getMonth() + 1).padStart(2, "0");

    const day = String(now.getDate()).padStart(2, "0");

    bookingDateInput.min = `${year}-${month}-${day}`;

}

setMinimumBookingDate();


/* =========================================
   19. SUBMIT BOOKING REQUEST
========================================= */

async function submitBooking(event) {

    event.preventDefault();

    if (!chatStarted || !currentUser || !currentConversationId) {

        showStatus(
            bookingStatus,
            "Please start your conversation first.",
            "error"
        );

        return;

    }

    if (sendingBooking) return;

    if (!bookingForm.reportValidity()) return;

    const customerName =
        document.getElementById("booking-name").value.trim();

    const customerEmail =
        document.getElementById("booking-email").value.trim();

    const requestedService =
        document.getElementById("booking-service").value.trim();

    const preferredDate =
        document.getElementById("booking-date").value;

    const preferredTime =
        document.getElementById("booking-time").value;

    const additionalMessage =
        document.getElementById("booking-message").value.trim();

    if (
        !customerName ||
        !customerEmail ||
        !requestedService ||
        !preferredDate ||
        !preferredTime
    ) {

        showStatus(
            bookingStatus,
            "Please complete all required fields.",
            "error"
        );

        return;

    }

    if (customerName.length > MAX_NAME_LENGTH) {

        showStatus(
            bookingStatus,
            "Your name must be 40 characters or fewer.",
            "error"
        );

        return;

    }

    if (additionalMessage.length > MAX_MESSAGE_LENGTH) {

        showStatus(
            bookingStatus,
            "Your additional message is too long.",
            "error"
        );

        return;

    }

    // Prevent past dates.
    const today = new Date();

    today.setHours(0, 0, 0, 0);

    const selectedDate = new Date(
        `${preferredDate}T00:00:00`
    );

    if (
        Number.isNaN(selectedDate.getTime()) ||
        selectedDate < today
    ) {

        showStatus(
            bookingStatus,
            "Please select today or a future date.",
            "error"
        );

        return;

    }

    sendingBooking = true;

    bookingSubmitButton.disabled = true;

    bookingSubmitButton.textContent = "Submitting Request...";

    showStatus(
        bookingStatus,
        "Saving your booking request..."
    );

    let bookingSaved = false;

    try {

        const bookingData = {

            ownerUid: currentUser.uid,

            customerName: customerName,

            customerEmail: customerEmail,

            requestedService: requestedService,

            preferredDate: preferredDate,

            preferredTime: preferredTime,

            additionalMessage: additionalMessage,

            status: "pending",

            createdAt: serverTimestamp()

        };

        // 1. Save booking to Firestore first.
        const bookingRef = await addDoc(
            collection(visitorDb, "bookings"),
            bookingData
        );

        bookingSaved = true;

        console.log(
            "ONLYSMITH booking saved:",
            bookingRef.id
        );

        // 2. Send both emails independently.
        const emailResults = await sendBookingEmails(
            bookingData
        );

        // 3. Send booking notification into private chat.
        try {

            await addDoc(
                collection(
                    visitorDb,
                    "conversations",
                    currentConversationId,
                    "messages"
                ),
                {

                    senderUid: currentUser.uid,

                    senderRole: "visitor",

                    text:
                        `📅 Booking request submitted: ${requestedService} | ${preferredDate} at ${preferredTime}. Please check the booking request in the admin dashboard.`,

                    createdAt: serverTimestamp()

                }
            );

        } catch (chatError) {

            console.error(
                "Booking chat notification failed:",
                chatError
            );

        }

        // 4. Display accurate result.
        if (
            emailResults.adminEmailSent &&
            emailResults.visitorEmailSent
        ) {

            showStatus(
                bookingStatus,
                "Your booking was received! A confirmation email has been sent to your email address.",
                "success"
            );

        } else if (emailResults.visitorEmailSent) {

            showStatus(
                bookingStatus,
                "Your booking was saved and your confirmation email was sent. Our team will review your request.",
                "success"
            );

        } else {

            showStatus(
                bookingStatus,
                "Your booking was saved successfully. Email delivery could not be confirmed, but ONLYSMITH can review your request.",
                "success"
            );

        }

        // 5. Reset booking form.
        bookingForm.reset();

        if (bookingNameInput) {
            bookingNameInput.value = currentVisitorName;
        }

        setMinimumBookingDate();

    } catch (error) {

        console.error(
            "Booking submission error:",
            error
        );

        if (bookingSaved) {

            showStatus(
                bookingStatus,
                "Your booking was saved, but another step failed. Please do not submit it again immediately. Contact ONLYSMITH if needed.",
                "error"
            );

        } else {

            showStatus(
                bookingStatus,
                "Your booking request could not be saved. Please try again.",
                "error"
            );

        }

    } finally {

        sendingBooking = false;

        if (bookingSubmitButton) {

            bookingSubmitButton.disabled = false;

            bookingSubmitButton.textContent =
                "Send Booking Request →";

        }

    }

}


/* =========================================
   20. EVENT LISTENERS
========================================= */

if (startChatButton) {

    startChatButton.addEventListener(
        "click",
        startConversation
    );

}

if (visitorNameInput) {

    visitorNameInput.addEventListener("keydown", event => {

        if (event.key === "Enter") {

            event.preventDefault();

            startConversation();

        }

    });

}

if (messageForm) {

    messageForm.addEventListener(
        "submit",
        sendMessage
    );

}

if (bookingToggleButton) {

    bookingToggleButton.addEventListener(
        "click",
        openBookingForm
    );

}

if (bookingCloseButton) {

    bookingCloseButton.addEventListener(
        "click",
        closeBookingForm
    );

}

if (bookingForm) {

    bookingForm.addEventListener(
        "submit",
        submitBooking
    );

}


/* =========================================
   21. CLEANUP
========================================= */

window.addEventListener("pagehide", () => {

    if (unsubscribeMessages) {

        unsubscribeMessages();

        unsubscribeMessages = null;

    }

});


/* =========================================
   22. CHECK PAGE ELEMENTS
========================================= */

const requiredElements = [

    visitorDetails,
    visitorNameInput,
    startChatButton,
    chatConversation,
    chatMessages,
    messageForm,
    messageInput,
    sendMessageButton,
    bookingToggleButton,
    bookingCloseButton,
    bookingFormWrapper,
    bookingForm,
    bookingNameInput,
    bookingDateInput,
    bookingSubmitButton,
    bookingStatus

];

if (requiredElements.some(element => !element)) {

    console.error(
        "Some ONLYSMITH chat or booking HTML elements are missing."
    );

} else {

    console.log(
        "ONLYSMITH chat and booking page initialized."
    );

}

console.log("ONLYSMITH EmailJS integration initialized.");



