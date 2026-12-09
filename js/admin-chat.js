/* =========================================
   ONLYSMITH
   ADMIN-CHAT.JS
   PRIVATE CHAT + BOOKING MANAGEMENT
========================================= */

import {
    productionAuth,
    productionAuthReady,
    productionDb
} from "./firebase.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
    addDoc,
    collection,
    doc,
    limitToLast,
    onSnapshot,
    orderBy,
    query,
    serverTimestamp,
    updateDoc
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";


/* =========================================
   1. HTML ELEMENTS
========================================= */

// Statistics
const totalConversations = document.getElementById(
    "admin-total-conversations"
);

const unreadMessages = document.getElementById(
    "admin-unread-messages"
);

const totalBookings = document.getElementById(
    "admin-total-bookings"
);

const pendingBookings = document.getElementById(
    "admin-pending-bookings"
);

// Conversation list
const conversationSearch = document.getElementById(
    "admin-chat-search"
);

const conversationList = document.getElementById(
    "admin-conversation-list"
);

// Selected conversation
const selectedVisitor = document.getElementById(
    "admin-selected-visitor"
);

const selectedStatus = document.getElementById(
    "admin-selected-status"
);

const messagesContainer = document.getElementById(
    "admin-chat-messages"
);

// Reply form
const replyForm = document.getElementById(
    "admin-reply-form"
);

const replyInput = document.getElementById(
    "admin-reply-input"
);

const replyButton = document.getElementById(
    "admin-reply-button"
);

const replyStatus = document.getElementById(
    "admin-reply-status"
);

// Booking management
const bookingsList = document.getElementById(
    "admin-bookings-list"
);

const bookingStatusMessage = document.getElementById(
    "admin-booking-status"
);


/* =========================================
   2. SETTINGS
========================================= */

const MAX_REPLY_LENGTH = 2000;

let adminUser = null;
let verifiedAdmin = false;

let conversations = [];
let bookings = [];

let selectedConversationId = null;

let unsubscribeConversations = null;
let unsubscribeMessages = null;
let unsubscribeBookings = null;

let sendingReply = false;
let updatingBooking = false;


/* =========================================
   3. STATUS DISPLAY
========================================= */

function showStatus(element, message, type = "") {

    if (!element) return;

    element.textContent = message;

    element.classList.remove(
        "success",
        "error"
    );

    if (type) {
        element.classList.add(type);
    }

}


/* =========================================
   4. SAFE ELEMENT CREATION
========================================= */

function createElement(tag, className, text) {

    const element = document.createElement(tag);

    if (className) {
        element.className = className;
    }

    if (text !== undefined && text !== null) {
        element.textContent = String(text);
    }

    return element;

}


/* =========================================
   5. DATE FORMATTING
========================================= */

function formatDate(timestamp) {

    if (!timestamp?.toDate) {
        return "Just now";
    }

    return timestamp.toDate().toLocaleString(
        "en-US",
        {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        }
    );

}


/* =========================================
   6. VERIFY ADMIN ACCESS
========================================= */

async function verifyAdmin(user) {

    if (!user) {

        verifiedAdmin = false;
        adminUser = null;

        showStatus(
            replyStatus,
            "Administrator authentication required.",
            "error"
        );

        return false;

    }

    try {

        const tokenResult = await user.getIdTokenResult(true);

        if (tokenResult.claims.admin !== true) {

            verifiedAdmin = false;
            adminUser = null;

            showStatus(
                replyStatus,
                "You do not have administrator permission.",
                "error"
            );

            return false;

        }

        adminUser = user;
        verifiedAdmin = true;

        console.log(
            "ONLYSMITH Admin Chat: Access verified."
        );

        return true;

    } catch (error) {

        console.error(
            "Admin verification failed:",
            error
        );

        verifiedAdmin = false;
        adminUser = null;

        return false;

    }

}


/* =========================================
   7. LOAD CONVERSATIONS
========================================= */

function loadConversations() {

    if (!verifiedAdmin) return;

    if (!conversationList) return;

    const conversationsRef = collection(
        productionDb,
        "conversations"
    );

    const conversationsQuery = query(
        conversationsRef,
        orderBy("createdAt", "desc")
    );

    unsubscribeConversations = onSnapshot(
        conversationsQuery,

        snapshot => {

            conversations = snapshot.docs.map(item => ({
                id: item.id,
                ...item.data()
            }));

            if (totalConversations) {
                totalConversations.textContent =
                    conversations.length;
            }

            // Read receipts are not implemented yet.
            if (unreadMessages) {
                unreadMessages.textContent = "—";
                unreadMessages.title =
                    "Unread tracking has not been implemented.";
            }

            renderConversations();

            // Keep selected conversation information updated.
            if (selectedConversationId) {

                const selected = conversations.find(
                    item => item.id === selectedConversationId
                );

                if (selected) {
                    updateSelectedConversation(selected);
                }

            }

        },

        error => {

            console.error(
                "Conversation loading error:",
                error
            );

            conversationList.replaceChildren();

            conversationList.appendChild(
                createElement(
                    "p",
                    "admin-chat-empty",
                    "Unable to load conversations. Check Firestore permissions."
                )
            );

        }

    );

}


/* =========================================
   8. DISPLAY CONVERSATIONS
========================================= */

function renderConversations() {

    if (!conversationList) return;

    conversationList.replaceChildren();

    const searchTerm = (
        conversationSearch?.value || ""
    ).trim().toLowerCase();

    const filtered = conversations.filter(item => {

        const name = (
            item.visitorName || "Visitor"
        ).toLowerCase();

        return name.includes(searchTerm);

    });

    if (filtered.length === 0) {

        conversationList.appendChild(
            createElement(
                "p",
                "admin-chat-empty",
                searchTerm
                    ? "No matching visitors found."
                    : "No conversations yet."
            )
        );

        return;

    }

    filtered.forEach(conversation => {

        const button = createElement(
            "button",
            "conversation-item"
        );

        button.type = "button";

        button.dataset.conversationId = conversation.id;

        if (
            conversation.id === selectedConversationId
        ) {
            button.classList.add("active");
        }

        const avatar = createElement(
            "span",
            "conversation-avatar",
            (conversation.visitorName || "V")
                .trim()
                .charAt(0)
                .toUpperCase()
        );

        const details = createElement(
            "span",
            "conversation-details"
        );

        const name = createElement(
            "strong",
            "conversation-name",
            conversation.visitorName || "Visitor"
        );

        const status = createElement(
            "small",
            "conversation-preview",
            conversation.status || "open"
        );

        details.append(name, status);

        const date = createElement(
            "small",
            "conversation-date",
            formatDate(conversation.createdAt)
        );

        button.append(
            avatar,
            details,
            date
        );

        button.addEventListener("click", () => {

            selectConversation(conversation.id);

        });

        conversationList.appendChild(button);

    });

}


/* =========================================
   9. UPDATE SELECTED VISITOR
========================================= */

function updateSelectedConversation(conversation) {

    if (selectedVisitor) {

        selectedVisitor.textContent =
            conversation.visitorName || "Visitor";

    }

    if (selectedStatus) {

        selectedStatus.textContent =
            conversation.status || "open";

        selectedStatus.className =
            "admin-selected-status";

        selectedStatus.classList.add(
            String(conversation.status || "open").toLowerCase()
        );

    }

}


/* =========================================
   10. SELECT CONVERSATION
========================================= */

function selectConversation(conversationId) {

    if (!verifiedAdmin) return;

    const conversation = conversations.find(
        item => item.id === conversationId
    );

    if (!conversation) return;

    
selectedConversationId = conversationId;

// Enable the admin reply controls.
if (replyInput) {
    replyInput.disabled = false;
}

if (replyButton) {
    replyButton.disabled = false;
}

updateSelectedConversation(conversation);

renderConversations();

showStatus(replyStatus, "");


    if (messagesContainer) {
        messagesContainer.replaceChildren();
    }

    if (unsubscribeMessages) {

        unsubscribeMessages();

        unsubscribeMessages = null;

    }

    const messagesRef = collection(
        productionDb,
        "conversations",
        conversationId,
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

            messagesContainer?.replaceChildren();

            if (snapshot.empty) {

                messagesContainer?.appendChild(
                    createElement(
                        "p",
                        "admin-chat-empty",
                        "No messages in this conversation yet."
                    )
                );

                return;

            }

            snapshot.forEach(documentSnapshot => {

                displayAdminMessage(
                    documentSnapshot.data()
                );

            });

            if (messagesContainer) {

                messagesContainer.scrollTop =
                    messagesContainer.scrollHeight;

            }

        },

        error => {

            console.error(
                "Message loading error:",
                error
            );

            showStatus(
                replyStatus,
                "Unable to load this conversation's messages.",
                "error"
            );

        }

    );

}


/* =========================================
   11. DISPLAY ADMIN CHAT MESSAGE
========================================= */

function displayAdminMessage(messageData) {

    if (!messagesContainer) return;

    const isCreator =
        messageData.senderRole === "creator";

    const message = createElement(
        "div",
        isCreator
            ? "admin-chat-message creator"
            : "admin-chat-message visitor"
    );

    const sender = createElement(
        "strong",
        "admin-chat-sender",
        isCreator ? "ONLYSMITH" : "Visitor"
    );

    const bubble = createElement(
        "div",
        "admin-chat-bubble",
        messageData.text || ""
    );

    const time = createElement(
        "small",
        "admin-chat-time",
        formatDate(messageData.createdAt)
    );

    message.append(
        sender,
        bubble,
        time
    );

    messagesContainer.appendChild(message);

}


/* =========================================
   12. SEND ADMIN REPLY
========================================= */

async function sendAdminReply(event) {

    event.preventDefault();

    if (!verifiedAdmin || !adminUser) {

        showStatus(
            replyStatus,
            "Administrator access required.",
            "error"
        );

        return;

    }

    if (!selectedConversationId) {

        showStatus(
            replyStatus,
            "Select a conversation first.",
            "error"
        );

        return;

    }

    if (sendingReply) return;

    const text = replyInput?.value.trim();

    if (!text) return;

    if (text.length > MAX_REPLY_LENGTH) {

        showStatus(
            replyStatus,
            "Your reply cannot exceed 2000 characters.",
            "error"
        );

        return;

    }

    sendingReply = true;

    if (replyButton) {
        replyButton.disabled = true;
    }

    try {

        const messagesRef = collection(
            productionDb,
            "conversations",
            selectedConversationId,
            "messages"
        );

        await addDoc(messagesRef, {

            senderUid: adminUser.uid,

            senderRole: "creator",

            text: text,

            createdAt: serverTimestamp()

        });

        replyInput.value = "";

        showStatus(
            replyStatus,
            "Reply sent successfully.",
            "success"
        );

    } catch (error) {

        console.error(
            "Admin reply error:",
            error
        );

        showStatus(
            replyStatus,
            "Unable to send reply. Please try again.",
            "error"
        );

    } finally {

        sendingReply = false;

        if (replyButton) {
            replyButton.disabled = false;
        }

    }

}


/* =========================================
   13. LOAD BOOKINGS
========================================= */

function loadBookings() {

    if (!verifiedAdmin) return;

    if (!bookingsList) return;

    const bookingsRef = collection(
        productionDb,
        "bookings"
    );

    const bookingsQuery = query(
        bookingsRef,
        orderBy("createdAt", "desc")
    );

    unsubscribeBookings = onSnapshot(
        bookingsQuery,

        snapshot => {

            bookings = snapshot.docs.map(item => ({
                id: item.id,
                ...item.data()
            }));

            if (totalBookings) {
                totalBookings.textContent = bookings.length;
            }

            const pendingCount = bookings.filter(
                item => item.status === "pending"
            ).length;

            if (pendingBookings) {
                pendingBookings.textContent = pendingCount;
            }

            renderBookings();

        },

        error => {

            console.error(
                "Booking loading error:",
                error
            );

            bookingsList.replaceChildren();

            const row = document.createElement("tr");
            const cell = document.createElement("td");

            cell.colSpan = 7;

            cell.textContent =
                "Unable to load bookings. Check Firestore permissions.";

            row.appendChild(cell);

            bookingsList.appendChild(row);

        }

    );

}


/* =========================================
   14. DISPLAY BOOKINGS
========================================= */

function renderBookings() {

    if (!bookingsList) return;

    bookingsList.replaceChildren();

    if (bookings.length === 0) {

        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 7;

        cell.textContent = "No booking requests yet.";

        row.appendChild(cell);

        bookingsList.appendChild(row);

        return;

    }

    bookings.forEach(booking => {

        const row = document.createElement("tr");

        // Customer name
        const nameCell = createElement(
            "td",
            "",
            booking.customerName || "Not provided"
        );

        // Email
        const emailCell = createElement(
            "td",
            "",
            booking.customerEmail || "Not provided"
        );

        // Requested service
        const serviceCell = createElement(
            "td",
            "",
            booking.requestedService || "Not provided"
        );

        // Preferred date
        const dateCell = createElement(
            "td",
            "",
            booking.preferredDate || "Not provided"
        );

        // Preferred time
        const timeCell = createElement(
            "td",
            "",
            booking.preferredTime || "Not provided"
        );

        // Status
        const statusCell = document.createElement("td");

        const statusLabel = createElement(
            "span",
            `booking-status ${String(
                booking.status || "pending"
            ).toLowerCase()}`,
            booking.status || "pending"
        );

        statusCell.appendChild(statusLabel);

        // Actions
        const actionsCell = document.createElement("td");

        const actionsWrapper = createElement(
            "div",
            "booking-actions"
        );

        if (booking.status === "pending") {

            const approveButton = createElement(
                "button",
                "booking-action-btn approve",
                "Approve"
            );

            approveButton.type = "button";

            approveButton.addEventListener("click", () => {

                updateBookingStatus(
                    booking.id,
                    "approved"
                );

            });

            const declineButton = createElement(
                "button",
                "booking-action-btn decline",
                "Decline"
            );

            declineButton.type = "button";

            declineButton.addEventListener("click", () => {

                updateBookingStatus(
                    booking.id,
                    "declined"
                );

            });

            actionsWrapper.append(
                approveButton,
                declineButton
            );

        } else {

            actionsWrapper.appendChild(
                createElement(
                    "span",
                    "booking-action-complete",
                    "Reviewed"
                )
            );

        }

        actionsCell.appendChild(actionsWrapper);

        row.append(
            nameCell,
            emailCell,
            serviceCell,
            dateCell,
            timeCell,
            statusCell,
            actionsCell
        );

        bookingsList.appendChild(row);

    });

}


/* =========================================
   15. APPROVE OR DECLINE BOOKING
========================================= */

async function updateBookingStatus(bookingId, newStatus) {

    if (!verifiedAdmin) {

        showStatus(
            bookingStatusMessage,
            "Administrator access required.",
            "error"
        );

        return;

    }

    if (updatingBooking) return;

    if (!["approved", "declined"].includes(newStatus)) {
        return;
    }

    const booking = bookings.find(
        item => item.id === bookingId
    );

    if (!booking) {

        showStatus(
            bookingStatusMessage,
            "Booking request not found.",
            "error"
        );

        return;

    }

    if (booking.status !== "pending") {

        showStatus(
            bookingStatusMessage,
            "This booking has already been reviewed.",
            "error"
        );

        return;

    }

    const actionText =
        newStatus === "approved"
            ? "approve"
            : "decline";

    const confirmed = window.confirm(
        `Are you sure you want to ${actionText} this booking?`
    );

    if (!confirmed) return;

    updatingBooking = true;

    showStatus(
        bookingStatusMessage,
        "Updating booking..."
    );

    try {

        const bookingRef = doc(
            productionDb,
            "bookings",
            bookingId
        );

        await updateDoc(bookingRef, {

            status: newStatus,

            reviewedAt: serverTimestamp(),

            reviewedBy: adminUser.uid

        });

        showStatus(
            bookingStatusMessage,
            `Booking ${newStatus} successfully.`,
            "success"
        );

    } catch (error) {

        console.error(
            "Booking update error:",
            error
        );

        showStatus(
            bookingStatusMessage,
            "Could not update this booking. Please try again.",
            "error"
        );

    } finally {

        updatingBooking = false;

    }

}


/* =========================================
   16. SEARCH CONVERSATIONS
========================================= */

if (conversationSearch) {

    conversationSearch.addEventListener(
        "input",
        renderConversations
    );

}


/* =========================================
   17. REPLY FORM EVENT
========================================= */

if (replyForm) {

    replyForm.addEventListener(
        "submit",
        sendAdminReply
    );

}


/* =========================================
   18. INITIALIZE ADMIN CHAT
========================================= */

async function initializeAdminChat() {

    try {

        await productionAuthReady;

        onAuthStateChanged(productionAuth, async user => {

            // Prevent private data from loading for visitors.
            if (!user) {

                verifiedAdmin = false;

                return;

            }

            const accessGranted = await verifyAdmin(user);

            if (!accessGranted) return;

            loadConversations();

            loadBookings();

        });

    } catch (error) {

        console.error(
            "Admin chat initialization failed:",
            error
        );

    }

}


/* =========================================
   19. CLEANUP
========================================= */

window.addEventListener("pagehide", () => {

    if (unsubscribeConversations) {
        unsubscribeConversations();
        unsubscribeConversations = null;
    }

    if (unsubscribeMessages) {
        unsubscribeMessages();
        unsubscribeMessages = null;
    }

    if (unsubscribeBookings) {
        unsubscribeBookings();
        unsubscribeBookings = null;
    }

});


/* =========================================
   20. CHECK HTML ELEMENTS
========================================= */

const requiredElements = [

    conversationList,
    selectedVisitor,
    selectedStatus,
    messagesContainer,
    replyForm,
    replyInput,
    replyButton,
    bookingsList

];

if (requiredElements.some(element => !element)) {

    console.error(
        "Some ONLYSMITH admin chat or booking HTML elements are missing. Check admin.html."
    );

} else {

    console.log(
        "ONLYSMITH Admin Chat and Booking Manager initialized."
    );

}


/* =========================================
   START
========================================= */

initializeAdminChat();

