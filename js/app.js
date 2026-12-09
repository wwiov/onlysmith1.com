/* =========================================
   ONLYSMITH
   APP.JS — COMPLETE HOMEPAGE VERSION
   FIREBASE AUTH + CLOUDFLARE D1 STATS
   PHOTO GALLERY + VIDEO GALLERY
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


document.addEventListener("DOMContentLoaded", async function () {

    // =========================================
    // 1. CONFIGURATION
    // =========================================

    const WORKER_URL =
        "https://onlysmith-secure-media.servicescompany456.workers.dev";


    // =========================================
    // 2. AGE VERIFICATION
    // =========================================

    const ageOverlay = document.getElementById("age-overlay");
    const ageConfirm = document.getElementById("age-confirm");
    const ageExit = document.getElementById("age-exit");

    const ageVerified = sessionStorage.getItem(
        "onlysmith_age_verified"
    );

    if (ageOverlay) {

        if (ageVerified === "true") {
            ageOverlay.style.display = "none";
        } else {
            ageOverlay.style.display = "flex";
        }
    }

    if (ageConfirm) {

        ageConfirm.addEventListener("click", function () {

            sessionStorage.setItem(
                "onlysmith_age_verified",
                "true"
            );

            if (ageOverlay) {
                ageOverlay.style.display = "none";
            }

        });
    }

    if (ageExit) {

        ageExit.addEventListener("click", function () {

            sessionStorage.removeItem(
                "onlysmith_age_verified"
            );

            document.body.innerHTML = `
                <div style="
                    min-height:100vh;
                    display:flex;
                    align-items:center;
                    justify-content:center;
                    padding:25px;
                    text-align:center;
                    background:#08090d;
                    color:white;
                    font-family:Arial,sans-serif;
                ">
                    <div>
                        <h1>Access Restricted</h1>
                        <p>You must be 18 or older to access this platform.</p>
                    </div>
                </div>
            `;

        });
    }


    // =========================================
    // 3. MOBILE NAVIGATION
    // =========================================

    const menuToggle = document.getElementById("menu-toggle");
    const mobileNav = document.getElementById("mobile-nav");

    if (menuToggle && mobileNav) {

        menuToggle.addEventListener("click", function () {

            mobileNav.classList.toggle("show");

            const isOpen = mobileNav.classList.contains("show");

            menuToggle.setAttribute(
                "aria-expanded",
                String(isOpen)
            );

            menuToggle.textContent = isOpen ? "✕" : "☰";

        });

        mobileNav.querySelectorAll("a").forEach(link => {

            link.addEventListener("click", function () {

                mobileNav.classList.remove("show");

                menuToggle.textContent = "☰";

                menuToggle.setAttribute(
                    "aria-expanded",
                    "false"
                );

            });

        });
    }


    // =========================================
    // 4. SHARE PROFILE
    // =========================================

    const shareBtn = document.getElementById("share-btn");

    if (shareBtn) {

        shareBtn.addEventListener("click", async function () {

            const shareData = {
                title: "ONLYSMITH",
                text: "Check out ONLYSMITH's official creator profile!",
                url: window.location.href
            };

            try {

                if (navigator.share) {

                    await navigator.share(shareData);

                } else if (navigator.clipboard) {

                    await navigator.clipboard.writeText(
                        window.location.href
                    );

                    alert("Profile link copied!");

                } else {

                    alert("Sharing is not supported in this browser.");

                }

            } catch (error) {

                if (error.name !== "AbortError") {
                    console.error("Share error:", error);
                }
            }

        });
    }


    // =========================================
    // 5. BIOGRAPHY SHOW MORE / LESS
    // =========================================

    const bioText = document.getElementById("creator-bio");
    const bioToggle = document.getElementById("read-more");

    if (bioText && bioToggle) {

        const fullBio = bioText.textContent.trim();
        const maxLength = 130;

        if (fullBio.length > maxLength) {

            bioText.textContent =
                fullBio.substring(0, maxLength) + "...";

            bioToggle.style.display = "inline-block";
            bioToggle.textContent = "Show more";

            let expanded = false;

            bioToggle.addEventListener("click", function () {

                expanded = !expanded;

                if (expanded) {

                    bioText.textContent = fullBio;
                    bioToggle.textContent = "Show less";

                } else {

                    bioText.textContent =
                        fullBio.substring(0, maxLength) + "...";

                    bioToggle.textContent = "Show more";

                }

            });

        } else {

            bioToggle.style.display = "none";

        }
    }


    // =========================================
    // 6. FIREBASE VISITOR AUTHENTICATION
    // =========================================

    async function getVisitor() {

        await authReady;

        if (auth.currentUser) {
            return auth.currentUser;
        }

        const result = await signInAnonymously(auth);

        return result.user;
    }


    // =========================================
    // 7. COUNTER ELEMENTS
    // =========================================

    const likeBtn = document.getElementById("like-btn");
    const followBtn = document.getElementById("follow-btn");

    const likesCount = document.getElementById("likes-count");
    const followersCount = document.getElementById("followers-count");
    const profileViews = document.getElementById("profile-views");

    const photoCount = document.getElementById("photos-count");
    const videoCount = document.getElementById("videos-count");


    // =========================================
    // 8. COUNTER DISPLAY
    // =========================================

    function displayCount(element, value) {

        if (!element) return;

        const count = Math.max(
            0,
            Number(value) || 0
        );

        element.textContent = count.toLocaleString();
    }


    // =========================================
    // 9. CLOUDFLARE WORKER API
    // =========================================

    let visitor = null;

    async function workerRequest(path, options = {}) {

        if (!visitor) {
            throw new Error("Visitor authentication is not ready.");
        }

        const token = await visitor.getIdToken();

        const headers = {
            "Authorization": `Bearer ${token}`,
            ...(options.body ? {
                "Content-Type": "application/json"
            } : {}),
            ...(options.headers || {})
        };

        const response = await fetch(
            `${WORKER_URL}${path}`,
            {
                method: options.method || "GET",
                headers,
                body: options.body
                    ? JSON.stringify(options.body)
                    : undefined
            }
        );

        let data;

        try {
            data = await response.json();
        } catch {
            throw new Error("The server returned an invalid response.");
        }

        if (!response.ok || data.success !== true) {

            throw new Error(
                data.message ||
                `Worker request failed (${response.status}).`
            );
        }

        return data;
    }


    // =========================================
    // 10. GLOBAL STATISTICS FROM D1
    // =========================================

    async function refreshGlobalStats() {

        const data = await workerRequest(
            "/creator/stats"
        );

        displayCount(
            likesCount,
            data.stats.likes
        );

        displayCount(
            followersCount,
            data.stats.followers
        );

        displayCount(
            profileViews,
            data.stats.views
        );

        return data;
    }


    // =========================================
    // 11. LIKE SYSTEM
    // =========================================

    async function initializeLikes() {

        if (!likeBtn) return;

        let isLiked = false;
        let busy = false;

        function updateLikeButton() {

            likeBtn.textContent = isLiked
                ? "♥ Liked"
                : "♡ Like";

            likeBtn.classList.toggle(
                "liked",
                isLiked
            );

            likeBtn.setAttribute(
                "aria-pressed",
                String(isLiked)
            );
        }

        likeBtn.disabled = true;

        try {

            // Read the visitor's saved Like status.
            const stats = await refreshGlobalStats();

            isLiked = stats.visitor.isLiked;

            updateLikeButton();

        } catch (error) {

            console.error(
                "Initial Like status error:",
                error
            );

            throw error;

        } finally {

            likeBtn.disabled = false;

        }

        likeBtn.addEventListener("click", async function () {

            if (busy) return;

            busy = true;
            likeBtn.disabled = true;

            try {

                const nextStatus = !isLiked;

                const result = await workerRequest(
                    "/creator/like",
                    {
                        method: "POST",
                        body: {
                            active: nextStatus
                        }
                    }
                );

                isLiked = result.isLiked;

                updateLikeButton();

                // Refresh the global count from D1.
                await refreshGlobalStats();

            } catch (error) {

                console.error("Like error:", error);

                alert(
                    "Unable to update your Like. Please try again."
                );

            } finally {

                busy = false;
                likeBtn.disabled = false;

            }

        });
    }


    // =========================================
    // 12. FOLLOW SYSTEM
    // =========================================

    async function initializeFollow() {

        if (!followBtn) return;

        let isFollowing = false;
        let busy = false;

        function updateFollowButton() {

            followBtn.textContent = isFollowing
                ? "Following"
                : "♡ Follow";

            followBtn.classList.toggle(
                "active",
                isFollowing
            );

            followBtn.setAttribute(
                "aria-pressed",
                String(isFollowing)
            );
        }

        followBtn.disabled = true;

        try {

            // Read the visitor's saved Follow status.
            const stats = await refreshGlobalStats();

            isFollowing = stats.visitor.isFollowing;

            updateFollowButton();

        } catch (error) {

            console.error(
                "Initial Follow status error:",
                error
            );

            throw error;

        } finally {

            followBtn.disabled = false;

        }

        followBtn.addEventListener("click", async function () {

            if (busy) return;

            busy = true;
            followBtn.disabled = true;

            try {

                const nextStatus = !isFollowing;

                const result = await workerRequest(
                    "/creator/follow",
                    {
                        method: "POST",
                        body: {
                            active: nextStatus
                        }
                    }
                );

                isFollowing = result.isFollowing;

                updateFollowButton();

                // Refresh the global count from D1.
                await refreshGlobalStats();

            } catch (error) {

                console.error("Follow error:", error);

                alert(
                    "Unable to update your Follow status. Please try again."
                );

            } finally {

                busy = false;
                followBtn.disabled = false;

            }

        });
    }


    // =========================================
    // 13. UNIQUE PROFILE VIEWS
    // =========================================

    async function initializeProfileViews() {

        try {

            // D1 uses visitor_uid as the primary key.
            // INSERT OR IGNORE prevents repeat views
            // from the same authenticated visitor.

            await workerRequest(
                "/creator/view",
                {
                    method: "POST"
                }
            );

            // Refresh counts after recording the view.
            await refreshGlobalStats();

        } catch (error) {

            console.error(
                "Profile view registration error:",
                error
            );

        }
    }


    // =========================================
    // 14. INITIALIZE VISITOR AND COUNTERS
    // =========================================

    try {

        visitor = await getVisitor();

        // Record the profile view first.
        await initializeProfileViews();

        // Load Like and Follow status.
        await Promise.all([
            initializeLikes(),
            initializeFollow()
        ]);

    } catch (error) {

        console.error(
            "Visitor initialization error:",
            error
        );

        if (likeBtn) {
            likeBtn.disabled = true;
        }

        if (followBtn) {
            followBtn.disabled = true;
        }

        console.error(
            "Creator statistics could not be initialized."
        );

    }


    // =========================================
    // 15. SAFE HTML TEXT
    // =========================================

    function escapeHTML(value) {

        return String(value ?? "").replace(
            /[&<>"']/g,
            character => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            })[character]
        );
    }


    // =========================================
    // 16. PHOTO GALLERY
    // =========================================

    const photoGallery = document.getElementById(
        "home-photo-gallery"
    );

    if (photoGallery) {

        try {

            const photoQuery = query(
                collection(productionDb, "photos"),
                where("status", "==", "published"),
                where("access", "==", "free")
            );

            const photoSnapshot = await getDocs(photoQuery);

            const photos = [];

            photoSnapshot.forEach(documentSnapshot => {

                photos.push({
                    id: documentSnapshot.id,
                    ...documentSnapshot.data()
                });

            });

            photos.sort((a, b) => {

                const dateA =
                    a.createdAt?.toMillis?.() || 0;

                const dateB =
                    b.createdAt?.toMillis?.() || 0;

                return dateB - dateA;
            });

            displayCount(photoCount, photos.length);

            const latestPhotos = photos.slice(0, 4);

            if (latestPhotos.length === 0) {

                photoGallery.innerHTML = `
                    <p class="gallery-loading">
                        No free photos available yet.
                    </p>
                `;

            } else {

                photoGallery.innerHTML = latestPhotos.map(photo => {

                    const imageURL = escapeHTML(photo.imageUrl);

                    const title = escapeHTML(
                        photo.title || "Untitled Photo"
                    );

                    const description = escapeHTML(
                        photo.description || ""
                    );

                    return `
                        <div class="media-card">

                            <img
                                src="${imageURL}"
                                alt="${title}"
                                loading="lazy"
                            >

                            <span class="free-label">FREE</span>

                            <div class="media-info">
                                <div>
                                    <strong>${title}</strong>
                                    <p>${description}</p>
                                </div>
                            </div>

                        </div>
                    `;

                }).join("");
            }

        } catch (error) {

            console.error("Photo gallery error:", error);

            photoGallery.innerHTML = `
                <p class="gallery-loading">
                    Unable to load photos right now.
                </p>
            `;
        }
    }


    // =========================================
    // 17. VIDEO GALLERY
    // =========================================

    const videoGallery = document.getElementById(
        "home-video-gallery"
    );

    if (videoGallery) {

        try {

            const videoQuery = query(
                collection(productionDb, "videos"),
                where("status", "==", "published"),
                where("access", "==", "free")
            );

            const videoSnapshot = await getDocs(videoQuery);

            const videos = [];

            videoSnapshot.forEach(documentSnapshot => {

                videos.push({
                    id: documentSnapshot.id,
                    ...documentSnapshot.data()
                });

            });

            videos.sort((a, b) => {

                const dateA =
                    a.createdAt?.toMillis?.() || 0;

                const dateB =
                    b.createdAt?.toMillis?.() || 0;

                return dateB - dateA;
            });

            displayCount(videoCount, videos.length);

            const latestVideos = videos.slice(0, 4);

            if (latestVideos.length === 0) {

                videoGallery.innerHTML = `
                    <p class="gallery-loading">
                        No free videos available yet.
                    </p>
                `;

            } else {

                videoGallery.innerHTML = latestVideos.map(videoData => {

                    const videoURL = escapeHTML(videoData.videoUrl);

                    const posterURL = escapeHTML(
                        videoData.thumbnailUrl || ""
                    );

                    const title = escapeHTML(
                        videoData.title || "Untitled Video"
                    );

                    const description = escapeHTML(
                        videoData.description || ""
                    );

                    return `
                        <div class="media-card">

                            <video
                                src="${videoURL}"
                                poster="${posterURL}"
                                controls
                                preload="metadata"
                            ></video>

                            <span class="free-label">FREE</span>

                            <div class="media-info">
                                <div>
                                    <strong>${title}</strong>
                                    <p>${description}</p>
                                </div>
                            </div>

                        </div>
                    `;

                }).join("");
            }

        } catch (error) {

            console.error("Video gallery error:", error);

            videoGallery.innerHTML = `
                <p class="gallery-loading">
                    Unable to load videos right now.
                </p>
            `;
        }
    }


    // =========================================
    // 18. APP INITIALIZED
    // =========================================

    console.log("--------------------------------");
    console.log("ONLYSMITH APP INITIALIZED");
    console.log("Age verification: Ready");
    console.log("Mobile navigation: Ready");
    console.log("Profile sharing: Ready");
    console.log("Biography: Ready");
    console.log("Cloudflare D1 statistics: Connected");
    console.log("Like and Follow: Ready");
    console.log("Unique profile views: Ready");
    console.log("Photo gallery: Ready");
    console.log("Video gallery: Ready");
    console.log("--------------------------------");

});

