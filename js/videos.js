/* =========================================
   ONLYSMITH
   VIDEOS.JS
   FIREBASE + CLOUDINARY + CLOUDFLARE D1
========================================= */

import {
    auth,
    authReady,
    productionDb
} from "./firebase.js";

import {
    signInAnonymously
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
    collection,
    getDocs,
    query,
    where
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";


document.addEventListener("DOMContentLoaded", () => {

    /* =====================================
       1. HTML ELEMENTS
    ===================================== */

    const videosGrid = document.getElementById("videos-grid");
    const videosEmpty = document.getElementById("videos-empty");
    const videoCount = document.getElementById("video-count");

    const videoViewer = document.getElementById("video-viewer");
    const videoPlayer = document.getElementById("video-player");
    const videoViewerTitle = document.getElementById("video-viewer-title");
    const videoViewerDescription = document.getElementById("video-viewer-description");
    const videoViewerClose = document.getElementById("video-viewer-close");

    const yearElement = document.getElementById("videos-year");

    const followButton = document.getElementById("follow-btn");
    const likeButton = document.getElementById("like-btn");

    const likesCount = document.getElementById("likes-count");
    const followersCount = document.getElementById("followers-count");
    const profileViews = document.getElementById("profile-views");


    /* =====================================
       2. SETTINGS
    ===================================== */

    const VIDEOS_COLLECTION = "videos";
    const VIDEO_PREVIEWS_COLLECTION = "videoPreviews";

    const WORKER_URL =
        "https://onlysmith-secure-media.servicescompany456.workers.dev";

    let freeVideos = [];
    let premiumVideos = [];
    let allVideos = [];

    let currentFilter = "all";

    let isLiked = false;
    let isFollowing = false;

    let visitorPromise = null;

    if (yearElement) {
        yearElement.textContent = new Date().getFullYear();
    }


    /* =====================================
       3. GENERAL HELPERS
    ===================================== */

    function safeText(value, fallback = "") {
        if (typeof value !== "string") {
            return fallback;
        }

        return value.trim() || fallback;
    }


    function validUrl(value) {
        if (typeof value !== "string" || !value.trim()) {
            return false;
        }

        try {
            const url = new URL(value);

            return (
                url.protocol === "https:" ||
                url.protocol === "http:"
            );

        } catch {
            return false;
        }
    }


    function showMessage(message) {
        if (!videosEmpty) return;

        videosEmpty.hidden = false;

        const heading = videosEmpty.querySelector("h3");
        const paragraph = videosEmpty.querySelector("p");

        if (heading) {
            heading.textContent = message;
        }

        if (paragraph) {
            paragraph.textContent = "";
        }
    }


    function hideMessage() {
        if (videosEmpty) {
            videosEmpty.hidden = true;
        }
    }


    function formatCount(value) {
        const number = Number(value);

        return Number.isFinite(number)
            ? number.toLocaleString()
            : "0";
    }


    /* =====================================
       4. FIREBASE VISITOR AUTHENTICATION
    ===================================== */

    async function getVisitor() {

        await authReady;

        if (auth.currentUser) {
            return auth.currentUser;
        }

        if (!visitorPromise) {

            visitorPromise = signInAnonymously(auth)
                .then(result => result.user)
                .catch(error => {
                    visitorPromise = null;
                    throw error;
                });
        }

        return visitorPromise;
    }


    /* =====================================
       5. CLOUDFLARE WORKER REQUEST
    ===================================== */

    async function workerRequest(path, options = {}) {

        const visitor = await getVisitor();

        const token = await visitor.getIdToken();

        const headers = {
            Authorization: `Bearer ${token}`
        };

        if (options.body) {
            headers["Content-Type"] = "application/json";
        }

        const response = await fetch(
            `${WORKER_URL}${path}`,
            {
                method: options.method || "GET",
                headers,
                ...(options.body
                    ? { body: JSON.stringify(options.body) }
                    : {})
            }
        );

        const data = await response.json().catch(() => ({}));

        if (!response.ok || !data.success) {
            throw new Error(
                data.message || `Request failed (${response.status})`
            );
        }

        return data;
    }


    /* =====================================
       6. CREATOR ENGAGEMENT DISPLAY
    ===================================== */

    function updateEngagementDisplay(data) {

        const stats = data.stats || {};
        const visitor = data.visitor || {};

        if (likesCount) {
            likesCount.textContent = formatCount(stats.likes);
        }

        if (followersCount) {
            followersCount.textContent = formatCount(stats.followers);
        }

        if (profileViews) {
            profileViews.textContent = formatCount(stats.views);
        }

        isLiked = visitor.isLiked === true;
        isFollowing = visitor.isFollowing === true;

        updateEngagementButtons();
    }


    function updateEngagementButtons() {

        if (likeButton) {

            likeButton.textContent = isLiked
                ? "♥ Liked"
                : "♡ Like";

            likeButton.setAttribute(
                "aria-pressed",
                String(isLiked)
            );
        }

        if (followButton) {

            followButton.textContent = isFollowing
                ? "✓ Following"
                : "♡ Follow";

            followButton.setAttribute(
                "aria-pressed",
                String(isFollowing)
            );
        }
    }


    async function refreshEngagementStats() {

        const data = await workerRequest("/creator/stats");

        updateEngagementDisplay(data);

        return data;
    }


    /* =====================================
       7. LIKE ACTION
    ===================================== */

    async function toggleLike() {

        if (!likeButton) return;

        likeButton.disabled = true;

        try {

            const nextState = !isLiked;

            const data = await workerRequest(
                "/creator/like",
                {
                    method: "POST",
                    body: {
                        active: nextState
                    }
                }
            );

            if (data.stats && data.visitor) {
                updateEngagementDisplay(data);
            } else {
                await refreshEngagementStats();
            }

        } catch (error) {

            console.error(
                "ONLYSMITH: Like request failed:",
                error
            );

            alert("Unable to update your Like. Please try again.");

        } finally {

            likeButton.disabled = false;
        }
    }


    /* =====================================
       8. FOLLOW ACTION
    ===================================== */

    async function toggleFollow() {

        if (!followButton) return;

        followButton.disabled = true;

        try {

            const nextState = !isFollowing;

            const data = await workerRequest(
                "/creator/follow",
                {
                    method: "POST",
                    body: {
                        active: nextState
                    }
                }
            );

            if (data.stats && data.visitor) {
                updateEngagementDisplay(data);
            } else {
                await refreshEngagementStats();
            }

        } catch (error) {

            console.error(
                "ONLYSMITH: Follow request failed:",
                error
            );

            alert("Unable to update Follow. Please try again.");

        } finally {

            followButton.disabled = false;
        }
    }


    /* =====================================
       9. INITIALIZE ENGAGEMENT
    ===================================== */

    async function initializeEngagement() {

        if (!likeButton && !followButton &&
            !likesCount && !followersCount && !profileViews) {
            return;
        }

        if (likeButton) {
            likeButton.addEventListener("click", toggleLike);
        }

        if (followButton) {
            followButton.addEventListener("click", toggleFollow);
        }

        try {

            await refreshEngagementStats();

            // Worker counts a visitor only once per Firebase UID.
            await workerRequest(
                "/creator/view",
                {
                    method: "POST"
                }
            );

            await refreshEngagementStats();

        } catch (error) {

            console.error(
                "ONLYSMITH: Engagement initialization failed:",
                error
            );
        }
    }


    /* =====================================
       10. LOAD FREE VIDEOS
    ===================================== */

    async function loadFreeVideos() {

        const videosQuery = query(
            collection(productionDb, VIDEOS_COLLECTION),
            where("status", "==", "published"),
            where("access", "==", "free")
        );

        const snapshot = await getDocs(videosQuery);

        freeVideos = snapshot.docs.map(documentSnapshot => ({
            id: documentSnapshot.id,
            ...documentSnapshot.data(),
            access: "free"
        }));

        console.log(
            "ONLYSMITH: Free videos loaded:",
            freeVideos.length
        );
    }


    /* =====================================
       11. LOAD PUBLIC PREMIUM PREVIEWS
    ===================================== */

    async function loadPremiumVideoPreviews() {

        const previewsQuery = query(
            collection(productionDb, VIDEO_PREVIEWS_COLLECTION),
            where("status", "==", "published")
        );

        const snapshot = await getDocs(previewsQuery);

        premiumVideos = snapshot.docs.map(documentSnapshot => ({
            id: documentSnapshot.id,
            ...documentSnapshot.data(),
            access: "paid"
        }));

        console.log(
            "ONLYSMITH: Premium video previews loaded:",
            premiumVideos.length
        );
    }


    /* =====================================
       12. LOAD ALL VIDEOS
    ===================================== */

    async function loadVideos() {

        if (!videosGrid) {
            console.error(
                "ONLYSMITH: videos-grid element not found."
            );
            return;
        }

        videosGrid.replaceChildren();

        showMessage("Loading videos...");

        try {

            console.log(
                "ONLYSMITH: Loading video gallery..."
            );

            await Promise.all([
                loadFreeVideos(),
                loadPremiumVideoPreviews()
            ]);

            allVideos = [
                ...freeVideos,
                ...premiumVideos
            ];

            allVideos.sort((a, b) => {

                const dateA = a.createdAt?.toMillis
                    ? a.createdAt.toMillis()
                    : 0;

                const dateB = b.createdAt?.toMillis
                    ? b.createdAt.toMillis()
                    : 0;

                return dateB - dateA;
            });

            if (videoCount) {
                videoCount.textContent = allVideos.length;
            }

            if (allVideos.length === 0) {

                showMessage("No published videos available yet.");

                return;
            }

            hideMessage();

            renderVideos();

        } catch (error) {

            console.error(
                "ONLYSMITH: Video loading error:",
                error
            );

            showMessage(
                "Unable to load videos. Please refresh the page."
            );
        }
    }


    /* =====================================
       13. CREATE VIDEO CARD
    ===================================== */

    function createVideoCard(video) {

        const card = document.createElement("article");

        card.className = "video-card";

        const isPremium = video.access === "paid";

        const title = safeText(
            video.title,
            "Untitled Video"
        );

        const description = safeText(
            video.description,
            "Watch this video from ONLYSMITH."
        );

        /* THUMBNAIL */

        const thumbnail = document.createElement("div");

        thumbnail.className = "video-card-thumbnail";

        const thumbnailUrl =
            video.thumbnailUrl || video.previewUrl || "";

        if (validUrl(thumbnailUrl)) {

            const image = document.createElement("img");

            image.src = thumbnailUrl;
            image.alt = title;
            image.loading = "lazy";

            image.onerror = () => {
                image.style.display = "none";

                thumbnail.classList.add(
                    "video-thumbnail-placeholder"
                );
            };

            thumbnail.appendChild(image);

        } else {

            thumbnail.classList.add(
                "video-thumbnail-placeholder"
            );
        }

        /* ACCESS LABEL */

        const accessLabel = document.createElement("span");

        accessLabel.className = isPremium
            ? "video-access-label paid"
            : "video-access-label free";

        accessLabel.textContent = isPremium
            ? "PREMIUM"
            : "FREE";

        thumbnail.appendChild(accessLabel);

        /* VIDEO INFORMATION */

        const info = document.createElement("div");

        info.className = "video-card-info";

        const heading = document.createElement("h3");

        heading.textContent = title;

        const paragraph = document.createElement("p");

        paragraph.textContent = description;

        const footer = document.createElement("div");

        footer.className = "video-card-footer";

        const button = document.createElement("button");

        button.type = "button";

        /* PREMIUM VIDEO */

        if (isPremium) {

            card.classList.add("premium-video");

            button.className = "video-unlock-button";

            button.textContent = "Unlock Video";

            button.addEventListener("click", () => {

                const params = new URLSearchParams({
                    collection: VIDEOS_COLLECTION,
                    assetId: video.id
                });

                window.location.href =
                    `unlock.html?${params.toString()}`;
            });

            // Never read or load the original premium video URL.

        } else {

            /* FREE VIDEO */

            button.className = "video-watch-button";

            button.textContent = "Watch Video";

            if (!validUrl(video.videoUrl)) {

                button.disabled = true;

                button.textContent = "Video Unavailable";

            } else {

                button.addEventListener("click", () => {
                    openVideo(video);
                });
            }
        }

        footer.appendChild(button);

        info.appendChild(heading);
        info.appendChild(paragraph);
        info.appendChild(footer);

        card.appendChild(thumbnail);
        card.appendChild(info);

        return card;
    }


    /* =====================================
       14. RENDER VIDEOS
    ===================================== */

    function renderVideos() {

        if (!videosGrid) return;

        videosGrid.replaceChildren();

        const filteredVideos = allVideos.filter(video => {

            if (currentFilter === "free") {
                return video.access === "free";
            }

            if (currentFilter === "paid") {
                return video.access === "paid";
            }

            return (
                video.access === "free" ||
                video.access === "paid"
            );
        });

        if (filteredVideos.length === 0) {

            showMessage(
                "No videos found in this category."
            );

            return;
        }

        hideMessage();

        filteredVideos.forEach(video => {
            videosGrid.appendChild(
                createVideoCard(video)
            );
        });
    }


    /* =====================================
       15. FILTER BUTTONS
    ===================================== */

    const filterButtons = document.querySelectorAll(
        ".video-filter"
    );

    filterButtons.forEach(button => {

        button.addEventListener("click", () => {

            filterButtons.forEach(item => {

                item.classList.remove("active");

                item.setAttribute(
                    "aria-pressed",
                    "false"
                );
            });

            button.classList.add("active");

            button.setAttribute(
                "aria-pressed",
                "true"
            );

            currentFilter =
                button.dataset.filter || "all";

            renderVideos();
        });
    });


    /* =====================================
       16. OPEN FREE VIDEO
    ===================================== */

    function openVideo(video) {

        if (!videoViewer || !videoPlayer) {

            console.error(
                "ONLYSMITH: Video viewer elements are missing."
            );

            alert(
                "The video player could not be found on this page."
            );

            return;
        }

        if (video.access !== "free") {

            alert(
                "This video requires premium access."
            );

            return;
        }

        if (!validUrl(video.videoUrl)) {

            alert(
                "This video is currently unavailable."
            );

            return;
        }

        if (videoViewerTitle) {

            videoViewerTitle.textContent = safeText(
                video.title,
                "ONLYSMITH Video"
            );
        }

        if (videoViewerDescription) {

            videoViewerDescription.textContent =
                safeText(video.description);
        }

        videoPlayer.pause();

        videoPlayer.src = video.videoUrl;

        videoPlayer.load();

        videoViewer.hidden = false;

        videoViewer.classList.add("active");

        videoViewer.setAttribute(
            "aria-hidden",
            "false"
        );

        document.body.style.overflow = "hidden";

        const playPromise = videoPlayer.play();

        if (playPromise) {

            playPromise.catch(error => {

                console.warn(
                    "ONLYSMITH: Video playback could not start:",
                    error
                );
            });
        }
    }


    /* =====================================
       17. CLOSE VIDEO VIEWER
    ===================================== */

    function closeVideo() {

        if (!videoViewer || !videoPlayer) return;

        videoPlayer.pause();

        videoPlayer.removeAttribute("src");

        videoPlayer.load();

        videoViewer.classList.remove("active");

        videoViewer.setAttribute(
            "aria-hidden",
            "true"
        );

        videoViewer.hidden = true;

        document.body.style.overflow = "";
    }


    if (videoViewerClose) {

        videoViewerClose.addEventListener(
            "click",
            closeVideo
        );
    }


    if (videoViewer) {

        videoViewer.addEventListener("click", event => {

            if (event.target === videoViewer) {
                closeVideo();
            }
        });
    }


    document.addEventListener("keydown", event => {

        if (
            event.key === "Escape" &&
            videoViewer &&
            !videoViewer.hidden
        ) {
            closeVideo();
        }
    });


    window.addEventListener("pagehide", () => {

        if (videoPlayer) {
            videoPlayer.pause();
        }

        document.body.style.overflow = "";
    });


    /* =====================================
       18. START VIDEOS PAGE
    ===================================== */

    loadVideos();

    initializeEngagement();

});



