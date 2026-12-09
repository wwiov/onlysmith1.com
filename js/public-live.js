/* =========================================
   ONLYSMITH
   PUBLIC-LIVE.JS
   LIVE PLAYER + VIEWERS + CHAT + LIKES
========================================= */

import {
    productionAuth,
    productionAuthReady,
    productionDb,
    rtdb
} from "./firebase.js";

import {
    onAuthStateChanged,
    signInAnonymously
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
    doc,
    onSnapshot
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

import {
    ref,
    push,
    set,
    remove,
    onValue,
    onDisconnect,
    onChildAdded,
    query,
    limitToLast,
    runTransaction,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js";


document.addEventListener("DOMContentLoaded", async () => {

    // =====================================
    // 1. PAGE ELEMENTS
    // =====================================

    const video = document.getElementById("live-video");
    const placeholder = document.getElementById("video-placeholder");

    const viewerCountElement = document.getElementById("viewer-count");
    const likeCountElement = document.getElementById("like-count");

    const likeButton = document.getElementById("like-button");

    const chatForm = document.getElementById("chat-form");
    const chatInput = document.getElementById("chat-input");
    const chatMessages = document.getElementById("chat-messages");

    const liveBadge = document.querySelector(".live-badge");
    const headerLive = document.querySelector(".header-live");

    const profileName = document.querySelector(".stream-profile h3");
    const profileDescription = document.querySelector(".stream-profile p");

    const chatHeading = document.querySelector(".chat-heading span");
    const liveNotice = document.querySelector(".live-notice");

    if (!video || !placeholder || !viewerCountElement) {
        console.error("ONLYSMITH: Required live page elements are missing.");
        return;
    }


    // =====================================
    // 2. FIREBASE REFERENCES
    // =====================================

    const broadcastRef = doc(
    productionDb,
    "liveBroadcasts",
    "current"
);

    const viewersRef = ref(productionDb, "liveViewers/current");

    const connectionRef = ref(productionDb, ".info/connected");

    const chatRef = ref(rtdb, "liveChat/current/messages");

    const likesRef = ref(rtdb, "liveLikes/current/count");


    // =====================================
    // 3. APPLICATION STATE
    // =====================================

    let currentUser = null;
    let sessionRef = null;

    let isLive = false;
    let databaseConnected = false;
    let presenceRegistered = false;
    let registeringPresence = false;

    let viewerListenerStarted = false;
    let chatListenerStarted = false;
    let likesListenerStarted = false;

    let lastVideoUrl = "";
    let sendingMessage = false;
    let liking = false;


    // =====================================
    // 4. AUTHENTICATION
    // =====================================

    function waitForAuth() {

        return new Promise(resolve => {

            const unsubscribe = onAuthStateChanged(auth, user => {
                unsubscribe();
                resolve(user);
            });

        });

    }


    async function initializeVisitor() {

        await authReady;

        let user = await waitForAuth();

        if (!user) {
            const result = await signInAnonymously(auth);
            user = result.user;
        }

        currentUser = user;

        const visitorSessionsRef = ref(
            rtdb,
            `liveViewers/current/${currentUser.uid}`
        );

        // Each browser tab gets its own session.
        sessionRef = push(visitorSessionsRef);

        console.log("ONLYSMITH visitor authenticated.");

        // If the broadcast is already live and the database
        // connection is ready, register this visitor now.
        await registerViewer();
    }


    // =====================================
    // 5. ENABLE / DISABLE INTERACTIONS
    // =====================================

    function updateInteractionState() {

        const canInteract = isLive && !!currentUser;

        if (chatInput) {
            chatInput.disabled = !canInteract;
            chatInput.placeholder = canInteract
                ? "Write a message..."
                : "Chat is unavailable while offline";
        }

        const sendButton = chatForm?.querySelector(
            'button[type="submit"]'
        );

        if (sendButton) {
            sendButton.disabled = !canInteract || sendingMessage;
        }

        if (likeButton) {
            likeButton.disabled = !canInteract || liking;
        }
    }


    // =====================================
    // 6. REMOVE VIEWER PRESENCE
    // =====================================

    async function removeMyPresence() {

        if (!sessionRef) return;

        try {

            await remove(sessionRef);

            presenceRegistered = false;

            console.log("ONLYSMITH viewer session removed.");

        } catch (error) {

            console.error("Presence removal failed:", error);

        }
    }


    // =====================================
    // 7. REGISTER VIEWER PRESENCE
    // =====================================

    async function registerViewer() {

        if (
            !currentUser ||
            !sessionRef ||
            !isLive ||
            !databaseConnected ||
            presenceRegistered ||
            registeringPresence
        ) {
            return;
        }

        registeringPresence = true;

        try {

            // Automatically remove this session if the
            // browser disconnects unexpectedly.
            await onDisconnect(sessionRef).remove();

            await set(sessionRef, {
                connected: true,
                joinedAt: Date.now()
            });

            presenceRegistered = true;

            console.log("ONLYSMITH viewer registered.");

        } catch (error) {

            console.error("Viewer registration failed:", error);

        } finally {

            registeringPresence = false;

        }
    }


    // =====================================
    // 8. REAL-TIME VIEWER COUNTER
    // =====================================

    function startViewerCounter() {

        if (viewerListenerStarted) return;

        viewerListenerStarted = true;

        onValue(viewersRef, snapshot => {

            if (!isLive) {
                viewerCountElement.textContent = "0";
                return;
            }

            let total = 0;

            snapshot.forEach(userSnapshot => {

                userSnapshot.forEach(sessionSnapshot => {

                    const session = sessionSnapshot.val();

                    if (session?.connected === true) {
                        total++;
                    }

                });

            });

            viewerCountElement.textContent =
                total.toLocaleString();

        }, error => {

            console.error("Viewer counter error:", error);

            viewerCountElement.textContent = "--";

        });
    }


    // =====================================
    // 9. REAL-TIME LIKE COUNTER
    // =====================================

    function startLikesListener() {

        if (likesListenerStarted || !likeCountElement) return;

        likesListenerStarted = true;

        onValue(likesRef, snapshot => {

            const total = Number(snapshot.val()) || 0;

            likeCountElement.textContent =
                total.toLocaleString();

        }, error => {

            console.error("Like counter error:", error);

            likeCountElement.textContent = "--";

        });
    }


    // =====================================
    // 10. LIKE BUTTON
    // =====================================

    if (likeButton) {

        likeButton.addEventListener("click", async () => {

            if (!isLive || !currentUser || liking) return;

            liking = true;
            updateInteractionState();

            try {

                // A transaction prevents simultaneous likes
                // from overwriting each other's increments.
                await runTransaction(likesRef, currentValue => {

                    const currentCount = Number(currentValue) || 0;

                    return currentCount + 1;

                });

                likeButton.classList.add("liked");

                setTimeout(() => {
                    likeButton.classList.remove("liked");
                }, 350);

            } catch (error) {

                console.error("Like submission failed:", error);

                alert("Your like could not be sent. Please try again.");

            } finally {

                liking = false;
                updateInteractionState();

            }

        });

    }


    // =====================================
    // 11. DISPLAY CHAT MESSAGE
    // =====================================

    function displayChatMessage(message) {

        if (!chatMessages || !message) return;

        const wrapper = document.createElement("div");
        wrapper.className = "chat-message";

        const username = document.createElement("strong");

        username.textContent =
            typeof message.username === "string"
                ? message.username
                : "Viewer";

        const content = document.createElement("p");

        content.textContent =
            typeof message.text === "string"
                ? message.text
                : "";

        wrapper.appendChild(username);
        wrapper.appendChild(content);

        chatMessages.appendChild(wrapper);

        // Keep the newest messages visible.
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }


    // =====================================
    // 12. REAL-TIME CHAT LISTENER
    // =====================================

    function startChatListener() {

        if (chatListenerStarted || !chatMessages) return;

        chatListenerStarted = true;

        const recentMessagesQuery = query(
            chatRef,
            limitToLast(100)
        );

        onChildAdded(recentMessagesQuery, snapshot => {

            if (!isLive) return;

            displayChatMessage(snapshot.val());

        }, error => {

            console.error("Live chat listener error:", error);

        });
    }


    // =====================================
    // 13. SEND CHAT MESSAGE
    // =====================================

    if (chatForm) {

        chatForm.addEventListener("submit", async event => {

            event.preventDefault();

            if (
                !isLive ||
                !currentUser ||
                !chatInput ||
                sendingMessage
            ) {
                return;
            }

            const messageText = chatInput.value.trim();

            if (!messageText) return;

            if (messageText.length > 300) {
                alert("Your message is too long.");
                return;
            }

            sendingMessage = true;
            updateInteractionState();

            try {

                const username =
                    `Viewer${currentUser.uid.slice(0, 5)}`;

                const newMessageRef = push(chatRef);

                await set(newMessageRef, {

                    uid: currentUser.uid,

                    username: username,

                    text: messageText,

                    createdAt: serverTimestamp()

                });

                chatInput.value = "";

            } catch (error) {

                console.error("Chat message failed:", error);

                alert("Message could not be sent. Please try again.");

            } finally {

                sendingMessage = false;
                updateInteractionState();

            }

        });

    }


    // =====================================
    // 14. OFFLINE DISPLAY
    // =====================================

    async function showOffline() {

        isLive = false;
        lastVideoUrl = "";

        video.pause();
        video.removeAttribute("src");
        video.load();

        video.style.display = "none";

        placeholder.style.display = "flex";

        placeholder.innerHTML = `
            <div class="play-icon">▶</div>
            <h2>ONLYSMITH LIVE</h2>
            <p>The broadcast is currently offline.</p>
            <small>Please check back soon ❤️</small>
        `;

        if (liveBadge) {
            liveBadge.style.display = "none";
        }

        if (headerLive) {
            headerLive.textContent = "● OFFLINE";
            headerLive.classList.remove("is-live");
        }

        if (profileName) {
            profileName.textContent = "ONLYSMITH";
        }

        if (profileDescription) {
            profileDescription.textContent =
                "Welcome back! Check again when I'm live ❤️";
        }

        if (chatHeading) {
            chatHeading.textContent = "● Offline";
        }

        if (liveNotice) {
            liveNotice.style.display = "block";

            liveNotice.innerHTML = `
                <strong>Broadcast Offline</strong>
                <p>
                    ONLYSMITH is not live right now.
                    Please check back later.
                </p>
            `;
        }

        if (chatMessages) {
            chatMessages.innerHTML = "";
        }

        if (likeCountElement) {
            likeCountElement.textContent = "0";
        }

        viewerCountElement.textContent = "0";

        updateInteractionState();

        await removeMyPresence();
    }


    // =====================================
    // 15. DISPLAY LIVE BROADCAST
    // =====================================

    async function showLive(data) {

        if (!data || !data.videoUrl) {
            await showOffline();
            return;
        }

        isLive = true;

        placeholder.style.display = "none";
        video.style.display = "block";

        video.autoplay = true;
        video.muted = true;
        video.loop = false;
        video.playsInline = true;
        video.controls = false;
video.setAttribute("controlsList", "nodownload noplaybackrate noremoteplayback");
video.disablePictureInPicture = true;
video.disableRemotePlayback = true;
video.addEventListener("contextmenu", event => event.preventDefault());

        if (lastVideoUrl !== data.videoUrl) {

            lastVideoUrl = data.videoUrl;

            video.pause();
            video.src = data.videoUrl;
            video.load();

        }

        if (profileName) {
            profileName.textContent =
                data.title || "ONLYSMITH LIVE";
        }

        if (profileDescription) {
            profileDescription.textContent =
                data.description || "Welcome to my live room ❤️";
        }

        if (liveBadge) {
            liveBadge.style.display = "inline-flex";
        }

        if (headerLive) {
            headerLive.textContent = "● LIVE";
            headerLive.classList.add("is-live");
        }

        if (chatHeading) {
            chatHeading.textContent = "● Online";
        }

        if (liveNotice) {
            liveNotice.style.display = "none";
        }

        updateInteractionState();

        startViewerCounter();
        startLikesListener();
        startChatListener();

        await registerViewer();

        try {

            await video.play();

        } catch (error) {

            console.warn(
                "Autoplay blocked. Viewer can press play.",
                error
            );

        }
    }


    // =====================================
    // 16. REALTIME DATABASE CONNECTION
    // =====================================

    onValue(connectionRef, async snapshot => {

        databaseConnected = snapshot.val() === true;

        console.log(
            "ONLYSMITH Realtime Database:",
            databaseConnected ? "Connected" : "Disconnected"
        );

        if (!databaseConnected) {

            presenceRegistered = false;

            viewerCountElement.textContent =
                isLive ? "--" : "0";

            return;
        }

        if (isLive) {
            await registerViewer();
        }

    }, error => {

        console.error(
            "Realtime Database connection error:",
            error
        );

    });


    // =====================================
    // 17. FIRESTORE BROADCAST LISTENER
    // =====================================

    onSnapshot(broadcastRef, async snapshot => {

        if (!snapshot.exists()) {
            await showOffline();
            return;
        }

        const broadcast = snapshot.data();

        if (
            broadcast.isLive === true &&
            broadcast.videoUrl
        ) {

            await showLive(broadcast);

        } else {

            await showOffline();

        }

    }, error => {

        console.error(
            "Firestore broadcast listener error:",
            error
        );

        placeholder.style.display = "flex";

        placeholder.innerHTML = `
            <h2>Connection Error</h2>
            <p>Unable to connect to the live broadcast.</p>
            <small>Please refresh and try again.</small>
        `;

    });


    // =====================================
    // 18. INITIALIZE VISITOR
    // =====================================

    try {

        await initializeVisitor();

        updateInteractionState();

        console.log(
            "ONLYSMITH public live system initialized."
        );

    } catch (error) {

        console.error(
            "ONLYSMITH visitor initialization failed:",
            error
        );

        placeholder.style.display = "flex";

        placeholder.innerHTML = `
            <h2>Unable to Connect</h2>
            <p>We couldn't connect you to the live room.</p>
            <small>Please refresh and try again.</small>
        `;

    }


    // =====================================
    // 19. PAGE CLEANUP
    // =====================================

    window.addEventListener("pagehide", () => {

        // Firebase onDisconnect() is the primary cleanup.
        // This is an additional best-effort cleanup.

        if (sessionRef && presenceRegistered) {

            remove(sessionRef).catch(error => {
                console.warn("Presence cleanup:", error);
            });

        }

    });

});

