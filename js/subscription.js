
/* =========================================
   ONLYSMITH
   SUBSCRIPTION.JS
   BITCOIN MEMBERSHIP PAYMENT
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    /* =====================================
       1. CONFIGURATION
    ===================================== */

    const API_URL =
        "https://onlysmith-secure-media.servicescompany456.workers.dev";

    const MEMBERSHIP_PRICE = 35;

    /* =====================================
       2. GET HTML ELEMENTS
    ===================================== */

    const paymentForm = document.getElementById(
        "membership-payment-form"
    );

    const emailInput = document.getElementById(
        "customer-email"
    );

    const btcAmountInput = document.getElementById(
        "btc-amount"
    );

    const transactionInput = document.getElementById(
        "transaction-id"
    );

    const confirmationInput = document.getElementById(
        "payment-confirm"
    );

    const walletInput = document.getElementById(
        "bitcoin-address"
    );

    const copyWalletButton = document.getElementById(
        "copy-wallet-btn"
    );

    const submitButton = document.getElementById(
        "submit-payment-btn"
    );

    const paymentMessage = document.getElementById(
        "payment-message"
    );

    if (
        !paymentForm ||
        !emailInput ||
        !btcAmountInput ||
        !transactionInput ||
        !confirmationInput ||
        !walletInput ||
        !submitButton ||
        !paymentMessage
    ) {
        console.error(
            "ONLYSMITH: One or more subscription form elements are missing."
        );
        return;
    }

    /* =====================================
       3. MEMBERSHIP STATE
    ===================================== */

    let verificationToken = null;
    let currentInvoice = null;
    let busy = false;

    /* =====================================
       4. CREATE EMAIL VERIFICATION AREA
    ===================================== */

    const verificationSection = document.createElement("section");

    verificationSection.className = "email-verification-section";

    verificationSection.innerHTML = `
        <div class="form-heading">
            Verify Your Email
        </div>

        <p>
            Verify the Gmail address you intend to use
            for your ONLYSMITH membership.
        </p>

        <button
            type="button"
            id="request-otp-btn"
            class="submit-payment-button"
        >
            Send Verification Code
        </button>

        <div
            id="otp-entry-area"
            style="display:none; margin-top:20px;"
        >
            <div class="form-group">
                <label for="membership-otp">
                    Enter Your 6-Digit Code
                </label>

                <input
                    type="text"
                    id="membership-otp"
                    inputmode="numeric"
                    autocomplete="one-time-code"
                    maxlength="6"
                    placeholder="Enter verification code"
                >
            </div>

            <button
                type="button"
                id="verify-otp-btn"
                class="submit-payment-button"
            >
                Verify Email
            </button>
        </div>

        <p
            id="otp-message"
            class="payment-message"
            aria-live="polite"
        ></p>
    `;

    paymentForm.parentNode.insertBefore(
        verificationSection,
        paymentForm
    );

    const requestOtpButton = document.getElementById(
        "request-otp-btn"
    );

    const verifyOtpButton = document.getElementById(
        "verify-otp-btn"
    );

    const otpEntryArea = document.getElementById(
        "otp-entry-area"
    );

    const otpInput = document.getElementById(
        "membership-otp"
    );

    const otpMessage = document.getElementById(
        "otp-message"
    );

    /* =====================================
       5. INITIAL PAYMENT FORM STATE
    ===================================== */

    paymentForm.style.display = "none";

    btcAmountInput.readOnly = true;
    btcAmountInput.value = "";

    walletInput.readOnly = true;
    walletInput.value = "";

    submitButton.disabled = true;

    /* =====================================
       6. MESSAGE HANDLER
    ===================================== */

    function showMessage(element, message, type) {

        element.textContent = message;

        element.className = "payment-message " + type;
    }

    function clearMessage(element) {

        element.textContent = "";
        element.className = "payment-message";
    }

    /* =====================================
       7. API REQUEST HELPER
    ===================================== */

    async function apiRequest(path, data) {

        const response = await fetch(
            API_URL + path,
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(data)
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
                result.message || "Something went wrong."
            );
        }

        return result;
    }

    /* =====================================
       8. REQUEST EMAIL OTP
    ===================================== */

    requestOtpButton.addEventListener(
        "click",
        async () => {

            if (busy) return;

            const email = emailInput.value
                .trim()
                .toLowerCase();

            if (!email || !emailInput.checkValidity()) {

                showMessage(
                    otpMessage,
                    "Please enter a valid email address.",
                    "error"
                );

                emailInput.focus();

                return;
            }

            busy = true;

            requestOtpButton.disabled = true;
            requestOtpButton.textContent = "Sending Code...";

            clearMessage(otpMessage);

            try {

                const result = await apiRequest(
                    "/otp/request",
                    {
                        email: email
                    }
                );

                otpEntryArea.style.display = "block";

                showMessage(
                    otpMessage,
                    result.message ||
                    "Verification code sent. Check your email.",
                    "success"
                );

                otpInput.focus();

            } catch (error) {

                showMessage(
                    otpMessage,
                    error.message,
                    "error"
                );

            } finally {

                busy = false;

                requestOtpButton.disabled = false;

                requestOtpButton.textContent =
                    "Send Verification Code";
            }
        }
    );

    /* =====================================
       9. VERIFY EMAIL OTP
    ===================================== */

    verifyOtpButton.addEventListener(
        "click",
        async () => {

            if (busy) return;

            const email = emailInput.value
                .trim()
                .toLowerCase();

            const code = otpInput.value.trim();

            if (!/^\d{6}$/.test(code)) {

                showMessage(
                    otpMessage,
                    "Enter the complete 6-digit verification code.",
                    "error"
                );

                otpInput.focus();

                return;
            }

            busy = true;

            verifyOtpButton.disabled = true;
            verifyOtpButton.textContent = "Verifying...";

            clearMessage(otpMessage);

            try {

                const result = await apiRequest(
                    "/otp/verify",
                    {
                        email: email,
                        code: code
                    }
                );

                if (!result.verificationToken) {

                    throw new Error(
                        "Email verification token was not returned."
                    );
                }

                verificationToken = result.verificationToken;

                showMessage(
                    otpMessage,
                    "Email verified successfully. Creating your Bitcoin invoice...",
                    "success"
                );

                await createMembershipInvoice(email);

            } catch (error) {

                verificationToken = null;

                showMessage(
                    otpMessage,
                    error.message,
                    "error"
                );

            } finally {

                busy = false;

                verifyOtpButton.disabled = false;
                verifyOtpButton.textContent = "Verify Email";
            }
        }
    );

    /* =====================================
       10. CREATE MEMBERSHIP INVOICE
    ===================================== */

    async function createMembershipInvoice(email) {

        const result = await apiRequest(
            "/membership/invoice",
            {
                email: email,
                verificationToken: verificationToken
            }
        );

        if (!result.invoice || !result.invoice.id) {

            throw new Error(
                "The membership invoice could not be created."
            );
        }

        currentInvoice = result.invoice;

        verificationToken = null;

        const invoice = currentInvoice;

        if (
            !invoice.walletAddress ||
            !invoice.amountBtc ||
            !Number.isFinite(Number(invoice.amountBtc))
        ) {
            throw new Error(
                "The server returned incomplete invoice details. Please contact support."
            );
        }

        walletInput.value = invoice.walletAddress;

        btcAmountInput.value =
            Number(invoice.amountBtc).toFixed(8) + " BTC";

        paymentForm.style.display = "block";

        submitButton.disabled = false;

        showMessage(
            otpMessage,
            "Your email is verified. Your $35 membership invoice is ready. Send the exact BTC amount shown below.",
            "success"
        );

        paymentForm.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    /* =====================================
       11. COPY BITCOIN WALLET
    ===================================== */

    if (copyWalletButton) {

        copyWalletButton.addEventListener(
            "click",
            async () => {

                const wallet = walletInput.value.trim();

                if (!wallet) {

                    alert(
                        "Your Bitcoin invoice has not been created yet."
                    );

                    return;
                }

                try {

                    await navigator.clipboard.writeText(wallet);

                    copyWalletButton.textContent = "Copied!";

                    setTimeout(() => {

                        copyWalletButton.textContent = "Copy";

                    }, 2000);

                } catch {

                    walletInput.select();

                    alert(
                        "Please copy the wallet address manually."
                    );
                }
            }
        );
    }

    /* =====================================
       12. SUBMIT BITCOIN TRANSACTION
    ===================================== */

    paymentForm.addEventListener(
        "submit",
        async (event) => {

            event.preventDefault();

            if (busy) return;

            if (!currentInvoice || !currentInvoice.id) {

                showMessage(
                    paymentMessage,
                    "Please verify your email and create an invoice first.",
                    "error"
                );

                return;
            }

            const email = emailInput.value
                .trim()
                .toLowerCase();

            const txid = transactionInput.value.trim();

            if (!/^[a-fA-F0-9]{64}$/.test(txid)) {

                showMessage(
                    paymentMessage,
                    "Enter a valid 64-character Bitcoin transaction ID.",
                    "error"
                );

                transactionInput.focus();

                return;
            }

            if (!confirmationInput.checked) {

                showMessage(
                    paymentMessage,
                    "Please confirm that you have sent the Bitcoin payment.",
                    "error"
                );

                return;
            }

            busy = true;

            submitButton.disabled = true;
            submitButton.textContent = "Submitting...";

            clearMessage(paymentMessage);

            try {

                const result = await apiRequest(
                    "/membership/submit",
                    {
                        email: email,
                        invoiceId: currentInvoice.id,
                        txid: txid
                    }
                );

                showMessage(
                    paymentMessage,
                    result.message ||
                    "Your payment submission has been received and is awaiting verification.",
                    "success"
                );

                transactionInput.value = "";

                confirmationInput.checked = false;

                currentInvoice = null;

                paymentForm.querySelectorAll(
                    "input, textarea"
                ).forEach((field) => {

                    field.disabled = true;

                });

                submitButton.textContent = "Payment Submitted";

            } catch (error) {

                showMessage(
                    paymentMessage,
                    error.message,
                    "error"
                );

                submitButton.disabled = false;
                submitButton.textContent = "Submit Payment";

            } finally {

                busy = false;
            }
        }
    );

});



