/* =========================================
   ONLYSMITH
   LIVE.JS — PRERECORDED VIDEO BROADCAST
   FIREBASE AUTH + FIRESTORE + STORAGE

   Maximum upload: 50.50 MB
========================================= */

import {
    productionAuth,
    productionAuthReady,
    productionDb,
    storage
} from "./firebase.js";

import {
    onAuthStateChanged,
    getIdTokenResult
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
    doc,
    setDoc,
    onSnapshot,
    serverTimestamp,
    deleteField
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

import {
    ref,
    uploadBytesResumable,
    getDownloadURL
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-storage.js";


document.addEventListener("DOMContentLoaded", async () => {

    // =====================================
    // 1. HTML ELEMENTS
    // =====================================

    const videoInput = document.getElementById("live-video-upload");
    const videoPreview = document.getElementById("live-video-preview");

    const startButton = document.getElementById("start-live-btn");
    const stopButton = document.getElementById("stop-live-btn");

    const statusDot = document.getElementById("live-status-dot");
    const statusText = document.getElementById("live-status-text");

    const currentTitle = document.getElementById("live-current-title");
    const currentState = document.getElementById("live-current-state");

    const message = document.getElementById("live-message");
    const progressText = document.getElementById("live-upload-progress");

    // Maximum: 50.50 MB
    const MAX_FILE_SIZE = 50.50 * 1024 * 1024;

    const LIVE_COLLECTION = "liveBroadcasts";
    const LIVE_DOCUMENT = "current";

    const liveRef = doc(
        productionDb,
        LIVE_COLLECTION,
        LIVE_DOCUMENT
    );

    // =====================================
    // 2. APPLICATION STATE
    // =====================================

    let currentUser = null;
    let isAdmin = false;
    let isLive = false;
    let isProcessing = false;

    let selectedFile = null;
    let localPreviewUrl = null;
    let broadcastUnsubscribe = null;

    // =====================================
    // 3. HELPER FUNCTIONS
    // =====================================

    function showMessage(text, type = "") {
        if (!message) return;

        message.textContent = text;
        message.className = type;
    }

    function updateProgress(text) {
        if (progressText) {
            progressText.textContent = text;
        }
    }

    function safeText(value, fallback = "") {
        if (typeof value !== "string") return fallback;
        return value.trim() || fallback;
    }

    function updateButtons() {

        if (startButton) {
            startButton.disabled =
                !isAdmin ||
                isProcessing ||
                isLive ||
                !selectedFile;
        }

        if (stopButton) {
            stopButton.disabled =
                !isAdmin ||
                isProcessing ||
                !isLive;
        }

        if (videoInput) {
            videoInput.disabled =
                !isAdmin ||
                isProcessing ||
                isLive;
        }
    }

    function clearLocalPreview() {

        if (localPreviewUrl) {
            URL.revokeObjectURL(localPreviewUrl);
            localPreviewUrl = null;
        }

        if (videoPreview) {
            videoPreview.replaceChildren();

            const placeholder = document.createElement("p");
            placeholder.textContent =
                "Select a video to preview it here.";

            videoPreview.appendChild(placeholder);
        }
    }

    // =====================================
    // 4. ADMIN AUTHENTICATION
    // =====================================

    async function verifyAdmin() {

        await productionAuthReady;

        currentUser = await new Promise(resolve => {

            const unsubscribe = onAuthStateChanged(
                productionAuth,
                user => {
                    unsubscribe();
                    resolve(user);
                }
            );

        });

        if (!currentUser) {
            showMessage(
                "Please log in as administrator.",
                "error"
            );

            return false;
        }

        try {

            const tokenResult = await getIdTokenResult(
                currentUser,
                true
            );

            isAdmin = tokenResult.claims.admin === true;

            if (!isAdmin) {
                showMessage(
                    "Access denied. Administrator privileges required.",
                    "error"
                );

                return false;
            }

            console.log("ONLYSMITH administrator verified.");

            return true;

        } catch (error) {

            console.error("Admin verification error:", error);

            showMessage(
                "Unable to verify administrator.",
                "error"
            );

            return false;
        }
    }

    // =====================================
    // 5. VIDEO FILE VALIDATION
    // =====================================

    function validateVideo(file) {

        if (!file) {
            return "Please select a video from your computer.";
        }

        if (!file.type.startsWith("video/")) {
            return "Please select a valid video file.";
        }

        if (file.size > MAX_FILE_SIZE) {
            return "Video exceeds the 50.50 MB upload limit.";
        }

        if (file.size === 0) {
            return "This video file is empty.";
        }

        return "";
    }

    // =====================================
    // 6. VIDEO PREVIEW
    // =====================================

    function previewSelectedVideo(file) {

        clearLocalPreview();

        if (!file || !videoPreview) return;

        localPreviewUrl = URL.createObjectURL(file);

        const player = document.createElement("video");

        player.src = localPreviewUrl;
        player.controls = true;
        player.muted = true;
        player.playsInline = true;
        player.preload = "metadata";

        player.style.width = "100%";
        player.style.maxHeight = "420px";
        player.style.borderRadius = "12px";

        videoPreview.replaceChildren(player);
    }

    // =====================================
    // 7. FILE SELECTION
    // =====================================

    if (videoInput) {

        videoInput.addEventListener("change", () => {

            const file = videoInput.files?.[0] || null;

            selectedFile = null;

            if (!file) {
                clearLocalPreview();
                updateButtons();
                return;
            }

            const validationError = validateVideo(file);

            if (validationError) {

                videoInput.value = "";

                clearLocalPreview();

                showMessage(validationError, "error");

                updateProgress("");

                updateButtons();

                return;
            }

            selectedFile = file;

            previewSelectedVideo(file);

            const sizeMB = (
                file.size / (1024 * 1024)
            ).toFixed(2);

            showMessage(
                "Video selected successfully. Ready to broadcast.",
                "success"
            );

            updateProgress(
                `${file.name} — ${sizeMB} MB`
            );

            updateButtons();
        });
    }

    // =====================================
    // 8. UPLOAD VIDEO TO FIREBASE STORAGE
    // =====================================

    async function uploadLiveVideo(file) {

        const validationError = validateVideo(file);

        if (validationError) {
            throw new Error(validationError);
        }

        const safeFileName = file.name
            .replace(/[^a-zA-Z0-9._-]/g, "_");

        const filePath =
            `liveBroadcasts/${currentUser.uid}/` +
            `${Date.now()}_${safeFileName}`;

        const storageRef = ref(storage, filePath);

        const uploadTask = uploadBytesResumable(
            storageRef,
            file,
            {
                contentType: file.type,
                customMetadata: {
                    uploadedBy: currentUser.uid,
                    purpose: "ONLYSMITH live broadcast"
                }
            }
        );

        const downloadURL = await new Promise(
            (resolve, reject) => {

                uploadTask.on(

                    "state_changed",

                    snapshot => {

                        const percent = Math.round(
                            (
                                snapshot.bytesTransferred /
                                snapshot.totalBytes
                            ) * 100
                        );

                        updateProgress(
                            `Uploading live video: ${percent}%`
                        );
                    },

                    error => reject(error),

                    async () => {

                        try {

                            const url = await getDownloadURL(
                                uploadTask.snapshot.ref
                            );

                            resolve({
                                url,
                                path: filePath
                            });

                        } catch (error) {
                            reject(error);
                        }
                    }
                );
            }
        );

        return downloadURL;
    }

    // =====================================
    // 9. BROADCAST STATUS DISPLAY
    // =====================================

    function updateStatus(data) {

        isLive = data?.isLive === true;

        if (isLive) {

            statusDot?.classList.add("online");

            if (statusText) {
                statusText.textContent =
                    "Broadcast Status: LIVE";
            }

            if (currentTitle) {
                currentTitle.textContent =
                    safeText(data.title, "ONLYSMITH LIVE");
            }

            if (currentState) {
                currentState.textContent = "LIVE";
            }

            showMessage(
                "Your prerecorded broadcast is LIVE.",
                "success"
            );

        } else {

            statusDot?.classList.remove("online");

            if (statusText) {
                statusText.textContent =
                    "Broadcast Status: Offline";
            }

            if (currentTitle) {
                currentTitle.textContent =
                    "No active broadcast";
            }

            if (currentState) {
                currentState.textContent = "Offline";
            }
        }

        updateButtons();
    }

    // =====================================
    // 10. START BROADCAST
    // =====================================

    async function startLive() {

        if (!isAdmin || isProcessing || isLive) return;

        const file = selectedFile;

        const validationError = validateVideo(file);

        if (validationError) {
            showMessage(validationError, "error");
            return;
        }

        const confirmation = confirm(
            `Upload and broadcast "${file.name}"?\n\n` +
            "Maximum upload size: 50.50 MB."
        );

        if (!confirmation) return;

        isProcessing = true;
        updateButtons();

        showMessage("Preparing your live broadcast...");
        updateProgress("Starting upload...");

        try {

            // Upload the separate live video file.
            const uploaded = await uploadLiveVideo(file);

            showMessage(
                "Upload complete. Publishing your broadcast..."
            );

            // Use the server timestamp as the broadcast start.
            await setDoc(liveRef, {

                isLive: true,

                title: "ONLYSMITH LIVE",

                description:
                    "Welcome to ONLYSMITH LIVE ❤️",

                videoUrl: uploaded.url,

                storagePath: uploaded.path,

                fileName: file.name,

                fileSize: file.size,

                contentType: file.type,

                startedAt: serverTimestamp(),

                updatedAt: serverTimestamp(),

                startedBy: currentUser.uid

            });

            console.log(
                "ONLYSMITH prerecorded broadcast started."
            );

            showMessage(
                "Your broadcast is now LIVE!",
                "success"
            );

            updateProgress(
                "Your video has been uploaded and published."
            );

            // Prevent accidentally starting another upload.
            selectedFile = null;

            if (videoInput) {
                videoInput.value = "";
            }

            clearLocalPreview();

        } catch (error) {

            console.error("Start broadcast error:", error);

            showMessage(
                error.message ||
                "Unable to upload or start the broadcast.",
                "error"
            );

            updateProgress(
                "Upload or broadcast failed. Please try again."
            );

        } finally {

            isProcessing = false;
            updateButtons();
        }
    }

    // =====================================
    // 11. STOP BROADCAST
    // =====================================

    async function stopLive() {

        if (!isAdmin || isProcessing || !isLive) return;

        const confirmation = confirm(
            "Are you sure you want to stop the live broadcast?"
        );

        if (!confirmation) return;

        isProcessing = true;
        updateButtons();

        showMessage("Stopping your broadcast...");

        try {

            await setDoc(liveRef, {

                isLive: false,

                videoUrl: deleteField(),
                title: deleteField(),
                description: deleteField(),
                storagePath: deleteField(),
                fileName: deleteField(),
                fileSize: deleteField(),
                contentType: deleteField(),
                startedAt: deleteField(),

                updatedAt: serverTimestamp(),
                endedAt: serverTimestamp(),
                endedBy: currentUser.uid

            }, { merge: true });

            showMessage(
                "Your broadcast has ended.",
                "success"
            );

            updateProgress("");

            console.log("ONLYSMITH broadcast stopped.");

        } catch (error) {

            console.error("Stop broadcast error:", error);

            showMessage(
                "Unable to stop the broadcast. Check permissions.",
                "error"
            );

        } finally {

            isProcessing = false;
            updateButtons();
        }
    }

    // =====================================
    // 12. BUTTON EVENTS
    // =====================================

    startButton?.addEventListener("click", startLive);

    stopButton?.addEventListener("click", stopLive);

    // =====================================
    // 13. REAL-TIME BROADCAST LISTENER
    // =====================================

    function listenForBroadcast() {

        if (broadcastUnsubscribe) {
            broadcastUnsubscribe();
        }

        broadcastUnsubscribe = onSnapshot(

            liveRef,

            snapshot => {

                updateStatus(
                    snapshot.exists() ? snapshot.data() : null
                );

            },

            error => {

                console.error(
                    "Broadcast listener error:",
                    error
                );

                showMessage(
                    "Unable to synchronize broadcast status.",
                    "error"
                );
            }
        );
    }

    // =====================================
    // 14. INITIALIZE
    // =====================================

    try {

        const verified = await verifyAdmin();

        if (!verified) {

            if (videoInput) videoInput.disabled = true;
            if (startButton) startButton.disabled = true;
            if (stopButton) stopButton.disabled = true;

            return;
        }

        listenForBroadcast();

        updateButtons();

        console.log(
            "ONLYSMITH prerecorded live management initialized."
        );

    } catch (error) {

        console.error(
            "Live management initialization error:",
            error
        );

        showMessage(
            "Live management could not initialize.",
            "error"
        );
    }

    // =====================================
    // 15. CLEANUP
    // =====================================

    window.addEventListener("pagehide", () => {

        if (broadcastUnsubscribe) {
            broadcastUnsubscribe();
        }

        if (localPreviewUrl) {
            URL.revokeObjectURL(localPreviewUrl);
        }
    });

});
