(() => {
    const form = document.getElementById("main_card");
    const submit = form.querySelector('[type="submit"]');
    const status = document.getElementById("password-status");
    const [current, next, repeat] = form.querySelectorAll(".ws-field input");

    function message(text, success = false) {
        status.textContent = text;
        status.classList.toggle("saved", success);
    }

    form.addEventListener("input", () => message(""));
    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (submit.disabled) return;
        const currentPassword = current.value.trim();
        const newPassword = next.value.trim();
        const confirmation = repeat.value.trim();
        if (!currentPassword || !newPassword || !confirmation) {
            message("لطفاً هر سه فیلد را پر کنید.");
            return;
        }
        if (newPassword.length < 8) {
            message("رمز جدید باید بدون احتساب فاصله‌های ابتدا و انتها حداقل ۸ کاراکتر باشد.");
            next.focus();
            return;
        }
        if (newPassword !== confirmation) {
            message("رمز عبور جدید و تکرار آن یکسان نیستند.");
            repeat.focus();
            return;
        }
        if (currentPassword === newPassword) {
            message("رمز جدید باید با رمز فعلی متفاوت باشد.");
            next.focus();
            return;
        }
        const body = new URLSearchParams({
            last_password: currentPassword,
            new_password: newPassword,
            csrfmiddlewaretoken: form.elements.csrfmiddlewaretoken.value
        });
        message("");
        form.setAttribute("aria-busy", "true");
        for (const field of form.elements) field.disabled = true;
        try {
            const response = await fetch(form.action, { method: "POST", body });
            if (!response.ok) throw new Error("Request failed");
            const result = await response.json();
            if (result.success) {
                form.reset();
                form.querySelectorAll('[aria-pressed="true"]').forEach(button => {
                    button.disabled = false;
                    button.click();
                });
                // Django rotates the CSRF token when the view logs the user in again.
                const token = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
                if (token) form.elements.csrfmiddlewaretoken.value = token[1];
                message("رمز عبور با موفقیت تغییر کرد.", true);
            } else {
                message(result.msg);
            }
        } catch {
            message("پاسخ سرور دریافت نشد. صفحه را تازه کنید و دوباره وارد حساب شوید.");
        } finally {
            for (const field of form.elements) field.disabled = false;
            form.removeAttribute("aria-busy");
        }
    });
})();
