/* =========================================
   ONLYSMITH
   MEMBERSHIP-PAYMENT.JS
   EMAIL OTP + BITCOIN INVOICE + TXID
   ========================================= */

document.addEventListener("DOMContentLoaded", () => {

    /* =====================================
       1. CONFIGURATION
    ===================================== */

    const WORKER_URL =
        "https://onlysmith-secure-media.servicescompany456.workers.dev";

    const ENDPOINTS = {
        requestOtp: `${WORKER_URL}/otp/request`,
        verifyOtp: `${WORKER_URL}/otp/verify`,
        createInvoice: `${WORKER_URL}/membership/invoice`,
        submitPayment: `${WORKER_URL}/membership/submit`
    };


    /* =====================================
       2. HTML ELEMENTS
    ===================================== */

    const emailInput =
        document.getElementById("customer-email");

    const otpInput =
        document.getElementById("email-otp");

    const requestOtpButton =
        document.getElementById("request-otp-button");

    const verifyOtpButton =
        document.getElementById("verify-otp-button");

    const otpStatus =
        document.getElementById("otp-status");

    const invoiceCreationSection =
        document.getElementById("invoice-creation-section");

    const createInvoiceButton =
        document.getElementById("create-invoice-button");

    const invoiceStatus =
        document.getElementById("invoice-status");

    const invoiceDetailsSection =
        document.getElementById("invoice-details-section");

    const transactionSection =
        document.getElementById("transaction-section");

    const invoiceUsd =
        document.getElementById("invoice-usd");

    const invoiceBtc =
        document.getElementById("invoice-btc");

    const walletInput =
        document.getElementById("btc-wallet");

    const invoiceRate =
        document.getElementById("invoice-rate");

    const invoiceExpiry =
        document.getElementById("invoice-expiry");

    const invoiceCountdown =
        document.getElementById("invoice-countdown");

    const copyWalletButton =
        document.getElementById("copy-wallet");

    const copyBtcButton =
        document.getElementById("copy-btc-amount");

    const paymentForm =
        document.getElementById("membership-payment-form");

    const txidInput =
        document.getElementById("payment-txid");

    const confirmationInput =
        document.getElementById("payment-confirmation");

    const submitButton =
        document.getElementById("submit-membership-payment");

    const messageBox =
        document.getElementById("membership-payment-message");


    /* =====================================
       3. CHECK REQUIRED ELEMENTS
    ===================================== */

    const requiredElements = [
        emailInput,
        otpInput,
        requestOtpButton,
        verifyOtpButton,
        otpStatus,
        invoiceCreationSection,
        createInvoiceButton,
        invoiceStatus,
        invoiceDetailsSection,
        transactionSection,
        invoiceUsd,
        invoiceBtc,
        walletInput,
        invoiceRate,
        invoiceExpiry,
        invoiceCountdown,
        copyWalletButton,
        copyBtcButton,
        paymentForm,
        txidInput,
        confirmationInput,
        submitButton,
        messageBox
    ];

    if (requiredElements.some(element => !element)) {
        console.error(
            "ONLYSMITH: One or more required membership payment elements are missing."
        );

        return;
    }


    /* =====================================
       4. PAYMENT STATE
    ===================================== */

    let verificationToken = null;
    let verifiedEmail = null;
    let currentInvoiceId = null;
    let currentInvoiceExpiry = null;
    let countdownInterval = null;

    let otpVerified = false;
    let invoiceCreated = false;
    let paymentSubmitted = false;


    /* =====================================
       5. MESSAGE HANDLERS
    ===================================== */

    function showMessage(element, message, type = "error") {

        element.textContent = message;

        element.className =
            `membership-payment-message ${type}`;

        element.style.display = "block";
    }


    function hideMessage(element) {

        element.textContent = "";

        element.className =
            "membership-payment-message";

        element.style.display = "none";
    }


    function showGeneralMessage(message, type = "error") {

        showMessage(messageBox, message, type);
    }


    function clearGeneralMessage() {

        hideMessage(messageBox);
    }


    /* =====================================
       6. RESPONSE HANDLER
    ===================================== */

    async function readServerResponse(response) {

        const responseText = await response.text();

        let result;

        try {
            result = JSON.parse(responseText);
        } catch {
            console.error(
                "Non-JSON Worker response:",
                responseText.slice(0, 500)
            );

            throw new Error(
                `Unexpected server response (HTTP ${response.status}).`
            );
        }

        if (!response.ok || !result.success) {

            throw new Error(
                result.message ||
                `Request failed (HTTP ${response.status}).`
            );
        }

        return result;
    }


    /* =====================================
       7. API REQUEST HELPER
    ===================================== */

    async function postJson(url, data) {

        const response = await fetch(url, {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(data)
        });

        return await readServerResponse(response);
    }


    /* =====================================
       8. EMAIL VALIDATION
    ===================================== */

    function getEmail() {

        return emailInput.value
            .trim()
            .toLowerCase();
    }


    function isValidEmail(email) {

        return (
            email.length <= 254 &&
            /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        );
    }


    function isValidOtp(code) {

        return /^\d{6}$/.test(code);
    }


    function isValidTxid(txid) {

        return /^[a-f0-9]{64}$/i.test(txid);
    }


    /* =====================================
       9. BUTTON LOADING
    ===================================== */

    function setButtonLoading(button, loading, loadingText, normalText) {

        button.disabled = loading;

        button.textContent = loading
            ? loadingText
            : normalText;

        if (loading) {
            button.setAttribute("aria-busy", "true");
        } else {
            button.removeAttribute("aria-busy");
        }
    }


    /* =====================================
       10. REQUEST EMAIL OTP
    ===================================== */

    requestOtpButton.addEventListener("click", async () => {

        clearGeneralMessage();
        hideMessage(otpStatus);

        const email = getEmail();

        if (!isValidEmail(email)) {

            showMessage(
                otpStatus,
                "Please enter a valid email address.",
                "error"
            );

            emailInput.focus();
            return;
        }

        setButtonLoading(
            requestOtpButton,
            true,
            "Sending Code...",
            "Send Verification Code"
        );

        try {

            const result = await postJson(
                ENDPOINTS.requestOtp,
                {
                    email: email
                }
            );

            // A new OTP invalidates any previous verification session.
            verificationToken = null;
            verifiedEmail = null;
            otpVerified = false;
            invoiceCreated = false;
            paymentSubmitted = false;
            currentInvoiceId = null;

            invoiceCreationSection.style.display = "none";
            invoiceDetailsSection.style.display = "none";
            transactionSection.style.display = "none";

            otpInput.disabled = false;
            verifyOtpButton.disabled = false;

            showMessage(
                otpStatus,
                result.message ||
                "Your verification code has been sent. Check your email.",
                "success"
            );

            otpInput.focus();

        } catch (error) {

            console.error("OTP request error:", error);

            showMessage(
                otpStatus,
                error.message ||
                "Unable to send your verification code.",
                "error"
            );

        } finally {

            setButtonLoading(
                requestOtpButton,
                false,
                "Sending Code...",
                "Send Verification Code"
            );
        }
    });


    /* =====================================
       11. VERIFY EMAIL OTP
    ===================================== */

    verifyOtpButton.addEventListener("click", async () => {

        hideMessage(otpStatus);

        const email = getEmail();

        const code = otpInput.value.trim();

        if (!isValidEmail(email)) {

            showMessage(
                otpStatus,
                "Please enter a valid email address.",
                "error"
            );

            emailInput.focus();
            return;
        }

        if (!isValidOtp(code)) {

            showMessage(
                otpStatus,
                "Enter your six-digit verification code.",
                "error"
            );

            otpInput.focus();
            return;
        }

        setButtonLoading(
            verifyOtpButton,
            true,
            "Verifying...",
            "Verify Email"
        );

        try {

            const result = await postJson(
                ENDPOINTS.verifyOtp,
                {
                    email: email,
                    code: code
                }
            );

            if (
                typeof result.verificationToken !== "string" ||
                !result.verificationToken
            ) {
                throw new Error(
                    "The server did not return a valid verification token."
                );
            }

            verificationToken = result.verificationToken;
            verifiedEmail = email;
            otpVerified = true;

            emailInput.readOnly = true;
            otpInput.readOnly = true;

            requestOtpButton.disabled = true;
            verifyOtpButton.disabled = true;

            invoiceCreationSection.style.display = "block";

            showMessage(
                otpStatus,
                "Your email has been verified successfully.",
                "success"
            );

            createInvoiceButton.focus();

        } catch (error) {

            console.error("OTP verification error:", error);

            showMessage(
                otpStatus,
                error.message ||
                "Email verification failed.",
                "error"
            );

        } finally {

            verifyOtpButton.removeAttribute("aria-busy");

            if (!otpVerified) {
                verifyOtpButton.disabled = false;
                verifyOtpButton.textContent = "Verify Email";
            } else {
                verifyOtpButton.textContent = "Email Verified";
            }
        }
    });


    /* =====================================
       12. CREATE MEMBERSHIP INVOICE
    ===================================== */

    createInvoiceButton.addEventListener("click", async () => {

        hideMessage(invoiceStatus);
        clearGeneralMessage();

        if (!otpVerified || !verificationToken) {

            showMessage(
                invoiceStatus,
                "Please verify your email before creating an invoice.",
                "error"
            );

            return;
        }

        if (getEmail() !== verifiedEmail) {

            showMessage(
                invoiceStatus,
                "The email address has changed. Please verify it again.",
                "error"
            );

            return;
        }

        setButtonLoading(
            createInvoiceButton,
            true,
            "Creating Invoice...",
            "Create My Bitcoin Invoice"
        );

        try {

            const result = await postJson(
                ENDPOINTS.createInvoice,
                {
                    email: verifiedEmail,
                    verificationToken: verificationToken
                }
            );

            const invoice = result.invoice;

            if (!invoice || !invoice.id) {
                throw new Error(
                    "The server did not return a valid invoice."
                );
            }

            if (
                !Number.isSafeInteger(Number(invoice.amountSats)) ||
                Number(invoice.amountSats) <= 0
            ) {
                throw new Error(
                    "The invoice contains an invalid Bitcoin amount."
                );
            }

            if (
                !Number.isFinite(Number(invoice.expiresAt)) ||
                Number(invoice.expiresAt) <= Math.floor(Date.now() / 1000)
            ) {
                throw new Error(
                    "The returned invoice has already expired."
                );
            }

            if (
                typeof invoice.walletAddress !== "string" ||
                !invoice.walletAddress
            ) {
                throw new Error(
                    "The invoice does not contain a receiving wallet."
                );
            }

            currentInvoiceId = invoice.id;
            currentInvoiceExpiry = Number(invoice.expiresAt);

            invoiceUsd.value =
                `$${Number(invoice.amountUsd).toFixed(2)} USD`;

            invoiceBtc.value =
                invoice.amountBtc ||
                (Number(invoice.amountSats) / 100000000).toFixed(8);

            walletInput.value = invoice.walletAddress;

            invoiceRate.value =
                `$${Number(invoice.btcUsdRate).toLocaleString(
                    "en-US",
                    {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2
                    }
                )} USD per BTC`;

            invoiceExpiry.value =
                new Date(
                    currentInvoiceExpiry * 1000
                ).toLocaleString();

            invoiceCreated = true;

            invoiceDetailsSection.style.display = "block";
            transactionSection.style.display = "block";

            invoiceCreationSection.style.display = "none";

            // The Worker consumes the verification token
            // when it creates the invoice.
            verificationToken = null;

            showMessage(
                invoiceStatus,
                result.message ||
                "Your Bitcoin invoice has been created.",
                "success"
            );

            startInvoiceCountdown();

            invoiceDetailsSection.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });

        } catch (error) {

            console.error("Invoice creation error:", error);

            showMessage(
                invoiceStatus,
                error.message ||
                "Unable to create your Bitcoin invoice.",
                "error"
            );

        } finally {

            createInvoiceButton.disabled = invoiceCreated;

            createInvoiceButton.textContent = invoiceCreated
                ? "Invoice Created"
                : "Create My Bitcoin Invoice";

            createInvoiceButton.removeAttribute("aria-busy");
        }
    });


    /* =====================================
       13. INVOICE COUNTDOWN
    ===================================== */

    function startInvoiceCountdown() {

        if (countdownInterval) {
            clearInterval(countdownInterval);
        }

        updateInvoiceCountdown();

        countdownInterval = setInterval(
            updateInvoiceCountdown,
            1000
        );
    }


    function updateInvoiceCountdown() {

        if (!currentInvoiceExpiry) {
            return;
        }

        const now = Math.floor(Date.now() / 1000);

        const remaining = currentInvoiceExpiry - now;

        if (remaining <= 0) {

            clearInterval(countdownInterval);

            invoiceCountdown.textContent =
                "This invoice has expired. Request a new verification code to create another invoice.";

            invoiceCountdown.className =
                "membership-payment-message error";

            invoiceCountdown.style.display = "block";

            transactionSection.style.display = "none";
            invoiceDetailsSection.style.display = "none";

            invoiceCreated = false;
            currentInvoiceId = null;
            currentInvoiceExpiry = null;

            verificationToken = null;
            verifiedEmail = null;
            otpVerified = false;

            emailInput.readOnly = false;
            emailInput.value = "";

            otpInput.readOnly = false;
            otpInput.value = "";
            otpInput.disabled = true;

            requestOtpButton.disabled = false;
            verifyOtpButton.disabled = true;

            invoiceCreationSection.style.display = "none";

            showMessage(
                otpStatus,
                "Your invoice expired. Verify your email again to create a new invoice.",
                "error"
            );

            return;
        }

        const hours = Math.floor(remaining / 3600);

        const minutes = Math.floor(
            (remaining % 3600) / 60
        );

        const seconds = remaining % 60;

        invoiceCountdown.textContent =
            `Time remaining: ${String(hours).padStart(2, "0")}:` +
            `${String(minutes).padStart(2, "0")}:` +
            `${String(seconds).padStart(2, "0")}`;

        invoiceCountdown.className =
            "membership-payment-message success";

        invoiceCountdown.style.display = "block";
    }


    /* =====================================
       14. COPY TEXT HELPER
    ===================================== */

    async function copyText(value, button, originalText) {

        if (!value) {
            showGeneralMessage(
                "There is nothing to copy.",
                "error"
            );

            return;
        }

        try {

            if (
                navigator.clipboard &&
                window.isSecureContext
            ) {

                await navigator.clipboard.writeText(value);

            } else {

                const temporaryInput =
                    document.createElement("textarea");

                temporaryInput.value = value;

                temporaryInput.style.position = "fixed";
                temporaryInput.style.opacity = "0";

                document.body.appendChild(temporaryInput);

                temporaryInput.select();

                const copied =
                    document.execCommand("copy");

                temporaryInput.remove();

                if (!copied) {
                    throw new Error("Clipboard copy failed.");
                }
            }

            button.textContent = "Copied!";

            setTimeout(() => {
                button.textContent = originalText;
            }, 2000);

        } catch (error) {

            console.error("Clipboard error:", error);

            showGeneralMessage(
                "Unable to copy automatically. Please copy the value manually.",
                "error"
            );
        }
    }


    /* =====================================
       15. COPY BITCOIN WALLET
    ===================================== */

    copyWalletButton.addEventListener("click", () => {

        copyText(
            walletInput.value.trim(),
            copyWalletButton,
            "Copy"
        );
    });


    /* =====================================
       16. COPY BITCOIN AMOUNT
    ===================================== */

    copyBtcButton.addEventListener("click", () => {

        copyText(
            invoiceBtc.value.trim(),
            copyBtcButton,
            "Copy"
        );
    });


    /* =====================================
       17. SUBMIT BITCOIN TRANSACTION
    ===================================== */

    paymentForm.addEventListener("submit", async (event) => {

        event.preventDefault();

        clearGeneralMessage();

        if (submitButton.disabled || paymentSubmitted) {
            return;
        }

        if (!invoiceCreated || !currentInvoiceId) {

            showGeneralMessage(
                "Please create your Bitcoin invoice first.",
                "error"
            );

            return;
        }

        if (
            !currentInvoiceExpiry ||
            currentInvoiceExpiry <= Math.floor(Date.now() / 1000)
        ) {

            showGeneralMessage(
                "Your invoice has expired. Please create a new invoice.",
                "error"
            );

            return;
        }

        const email = getEmail();

        const txid = txidInput.value
            .trim()
            .toLowerCase();

        if (!isValidEmail(email) || email !== verifiedEmail) {

            showGeneralMessage(
                "Your email address does not match the verified email.",
                "error"
            );

            return;
        }

        if (!isValidTxid(txid)) {

            showGeneralMessage(
                "Enter a valid Bitcoin transaction ID containing exactly 64 hexadecimal characters.",
                "error"
            );

            txidInput.focus();
            return;
        }

        if (!confirmationInput.checked) {

            showGeneralMessage(
                "Please confirm that you sent the Bitcoin payment.",
                "error"
            );

            confirmationInput.focus();
            return;
        }

        const paymentData = {
            email: email,
            invoiceId: currentInvoiceId,
            txid: txid
        };

        setButtonLoading(
            submitButton,
            true,
            "Submitting...",
            "Submit Payment Details"
        );

        try {

            const result = await postJson(
                ENDPOINTS.submitPayment,
                paymentData
            );

            paymentSubmitted = true;

            paymentForm.reset();

            txidInput.disabled = true;
            confirmationInput.disabled = true;

            showGeneralMessage(
                result.message ||
                "Your Bitcoin transaction has been submitted for verification.",
                "success"
            );

            submitButton.textContent = "Payment Submitted";
            submitButton.disabled = true;

        } catch (error) {

            console.error(
                "Membership payment submission error:",
                error
            );

            showGeneralMessage(
                error.message ||
                "Unable to submit your Bitcoin transaction.",
                "error"
            );

        } finally {

            if (!paymentSubmitted) {

                submitButton.disabled = false;

                submitButton.textContent =
                    "Submit Payment Details";

                submitButton.removeAttribute("aria-busy");
            }
        }
    });


    /* =====================================
       18. CLEAR MESSAGES WHEN EDITING
    ===================================== */

    emailInput.addEventListener("input", () => {

        hideMessage(otpStatus);
        clearGeneralMessage();

        if (
            otpVerified &&
            getEmail() !== verifiedEmail
        ) {

            verificationToken = null;
            verifiedEmail = null;
            otpVerified = false;

            invoiceCreated = false;
            currentInvoiceId = null;

            invoiceCreationSection.style.display = "none";
            invoiceDetailsSection.style.display = "none";
            transactionSection.style.display = "none";

            emailInput.readOnly = false;
            otpInput.readOnly = false;
            otpInput.disabled = true;

            requestOtpButton.disabled = false;
            verifyOtpButton.disabled = true;
        }
    });


    otpInput.addEventListener("input", () => {

        otpInput.value =
            otpInput.value.replace(/\D/g, "").slice(0, 6);

        hideMessage(otpStatus);
    });


    txidInput.addEventListener("input", clearGeneralMessage);


    confirmationInput.addEventListener(
        "change",
        clearGeneralMessage
    );


    /* =====================================
       19. INITIALIZE PAGE
    ===================================== */

    otpInput.disabled = true;
    verifyOtpButton.disabled = true;

    invoiceCreationSection.style.display = "none";
    invoiceDetailsSection.style.display = "none";
    transactionSection.style.display = "none";

    hideMessage(otpStatus);
    hideMessage(invoiceStatus);
    hideMessage(messageBox);

    console.log(
        "ONLYSMITH membership payment system loaded successfully."
    );

});


