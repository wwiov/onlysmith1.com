/* =========================================
   ONLYSMITH — UNLOCK SYSTEM
   js/unlock.js

   Connects the unlock page to Cloudflare.
   Requires a secure POST /redeem endpoint.
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    /* =====================================
       1. CONFIGURATION
    ===================================== */

    const WORKER_URL =
        "https://onlysmith-secure-media.servicescompany456.workers.dev";

    const REDEEM_ENDPOINT = `${WORKER_URL}/redeem`;


    /* =====================================
       2. GET HTML ELEMENTS
    ===================================== */

    const unlockForm =
        document.getElementById("unlock-form");

    const codeInput =
        document.getElementById("unlock-code");

    const unlockButton =
        document.getElementById("unlock-button");

    const buttonText =
        unlockButton?.querySelector(".button-text");

    const buttonLoader =
        unlockButton?.querySelector(".button-loader");

    const messageBox =
        document.getElementById("unlock-message");


    /* =====================================
       3. CHECK REQUIRED ELEMENTS
    ===================================== */

    if (
        !unlockForm ||
        !codeInput ||
        !unlockButton ||
        !messageBox
    ) {
        console.error(
            "ONLYSMITH: Required unlock page elements are missing."
        );
        return;
    }


    /* =====================================
       4. CREATE MEDIA RESULT AREA
    ===================================== */

    const mediaResult = document.createElement("section");

    mediaResult.id = "unlocked-media";
    mediaResult.hidden = true;

    mediaResult.style.marginTop = "24px";
    mediaResult.style.textAlign = "center";

    messageBox.insertAdjacentElement(
        "afterend",
        mediaResult
    );


    /* =====================================
       5. SHOW MESSAGE
    ===================================== */

    function showMessage(message, type) {

        messageBox.textContent = message;

        messageBox.className =
            `unlock-message ${type}`;

        messageBox.hidden = false;
    }


    /* =====================================
       6. BUTTON LOADING STATE
    ===================================== */

    function setLoading(isLoading) {

        unlockButton.disabled = isLoading;
        codeInput.disabled = isLoading;

        if (buttonText) {
            buttonText.hidden = isLoading;
        }

        if (buttonLoader) {
            buttonLoader.hidden = !isLoading;
        }
    }


    /* =====================================
       7. CLEAR PREVIOUS RESULT
    ===================================== */

    function clearPreviousResult() {

        messageBox.hidden = true;
        mediaResult.hidden = true;

        mediaResult.replaceChildren();
    }


    /* =====================================
       8. DISPLAY UNLOCKED MEDIA
    ===================================== */

    function displayUnlockedMedia(asset) {

        if (
            !asset ||
            typeof asset.url !== "string"
        ) {
            throw new Error(
                "The server did not return a valid media URL."
            );
        }

        const parsedUrl = new URL(asset.url);

        // Only allow Cloudinary HTTPS delivery URLs.
        if (
            parsedUrl.protocol !== "https:" ||
            parsedUrl.hostname !== "res.cloudinary.com"
        ) {
            throw new Error(
                "The returned media URL is not trusted."
            );
        }

        const resourceType = asset.resourceType;

        const title = document.createElement("h2");

        title.textContent =
            asset.title || "Your Unlocked Content";

        title.style.marginBottom = "15px";
        title.style.fontSize = "20px";

        const mediaElement =
            resourceType === "video"
                ? document.createElement("video")
                : document.createElement("img");

        mediaElement.src = parsedUrl.href;

        mediaElement.style.display = "block";
        mediaElement.style.width = "100%";
        mediaElement.style.maxWidth = "100%";
        mediaElement.style.margin = "0 auto";
        mediaElement.style.borderRadius = "14px";

        if (resourceType === "video") {

            mediaElement.controls = true;
            mediaElement.playsInline = true;
            mediaElement.preload = "metadata";

        } else if (resourceType === "image") {

            mediaElement.alt = title.textContent;
            mediaElement.loading = "lazy";

        } else {

            throw new Error(
                "The server returned an unsupported media type."
            );
        }

        mediaResult.replaceChildren(
            title,
            mediaElement
        );

        mediaResult.hidden = false;

        mediaResult.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    }


    /* =====================================
       9. VERIFY UNLOCK CODE
    ===================================== */

    async function verifyUnlockCode(code) {

        const response = await fetch(
            REDEEM_ENDPOINT,
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    code: code
                })
            }
        );

        let result;

        try {
            result = await response.json();
        } catch {
            throw new Error(
                "The server returned an invalid response."
            );
        }

        if (!response.ok || result.success !== true) {

            throw new Error(
                result.message ||
                "This unlock code is invalid or unavailable."
            );
        }

        return result;
    }


    /* =====================================
       10. FORM SUBMISSION
    ===================================== */

    unlockForm.addEventListener(
        "submit",
        async (event) => {

            event.preventDefault();

            clearPreviousResult();

            const code =
                codeInput.value.trim();

            if (!code) {

                showMessage(
                    "Please enter your unlock code.",
                    "error"
                );

                codeInput.focus();
                return;
            }

            if (code.length < 6) {

                showMessage(
                    "Please enter a valid unlock code.",
                    "error"
                );

                codeInput.focus();
                return;
            }

            setLoading(true);

            try {

                const result =
                    await verifyUnlockCode(code);

                if (!result.asset) {

                    throw new Error(
                        "The server did not return your purchased content."
                    );
                }

                displayUnlockedMedia(result.asset);

                showMessage(
                    "Your unlock code has been approved. Enjoy your content!",
                    "success"
                );

                // Clear the entered code after successful redemption.
                codeInput.value = "";

            } catch (error) {

                console.error(
                    "ONLYSMITH unlock error:",
                    error
                );

                showMessage(
                    error.message ||
                    "Unable to verify your code. Please try again.",
                    "error"
                );

            } finally {

                setLoading(false);
            }
        }
    );


    /* =====================================
       11. FOOTER YEAR
    ===================================== */

    const yearElement =
        document.getElementById("current-year");

    if (yearElement) {
        yearElement.textContent =
            new Date().getFullYear();
    }


    console.log(
        "ONLYSMITH unlock page initialized."
    );

});

