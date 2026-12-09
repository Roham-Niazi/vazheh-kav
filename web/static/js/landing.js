(() => {
    const form = document.getElementById("demo-form");
    if (!form) return;
    const input = document.getElementById("text_input");
    const button = document.getElementById("demo-submit");
    const result = document.getElementById("demo-result");
    const error = document.getElementById("demo-error");
    const loading = document.getElementById("demo-loading");
    const percent = new Intl.NumberFormat("fa-IR", { style: "percent", maximumFractionDigits: 1 });
    let pending = false;
    const setText = (id, value) => { document.getElementById(id).textContent = value; };

    function renderResult(data) {
        const recommendation = data.predictions.recommendation;
        const offensive = data.predictions.offensivity;
        const moderation = data.moderation;
        const lexicon = moderation.signals.lexicon;
        const highRisk = moderation.risk_level === "high_risk";
        const review = moderation.action === "review";
        for (const value of [recommendation.recommended_probability, offensive.offensive_probability]) {
            if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
                throw new Error("Invalid analysis response");
            }
        }
        if (!Array.isArray(lexicon.matched_terms)) throw new Error("Invalid lexicon response");
        document.getElementById("demo-decision").dataset.action = moderation.action;
        document.getElementById("demo-decision-icon").className = review ? "fas fa-flag" : "fas fa-check";
        setText("demo-decision-title", review ? "نیازمند بررسی" : "پیشنهاد تأیید اولیه");
        const reasons = [];
        if (lexicon.flagged) reasons.push("واژه‌ای از فهرست ناسزا شناسایی شد.");
        if (highRisk) reasons.push("مدل، دیدگاه را توهین‌آمیز تشخیص داده است.");
        setText("demo-decision-reason", reasons.length ? reasons.join(" ") : "مدل و واژه‌نامه مورد مشکوکی تشخیص ندادند.");
        setText("demo-recommendation-label", recommendation.label === "recommended" ? "پیشنهاد می‌کند" : "پیشنهاد نمی‌کند");
        setText("demo-offensive-label", offensive.label === "offensive" ? "توهین‌آمیز" : "غیرتوهین‌آمیز");
        setText("demo-recommendation-value", percent.format(recommendation.recommended_probability));
        setText("demo-offensive-value", percent.format(offensive.offensive_probability));
        document.getElementById("demo-recommendation-bar").style.width = (recommendation.recommended_probability * 100) + "%";
        document.getElementById("demo-offensive-bar").style.width = (offensive.offensive_probability * 100) + "%";
        setText("demo-risk", highRisk ? "ریسک مدل: بالا" : "ریسک مدل: پایین");
        document.getElementById("demo-risk").dataset.risk = moderation.risk_level;
        setText("demo-lexicon-status", lexicon.flagged ? "واژهٔ مشکوک شناسایی شد" : "تطبیقی پیدا نشد");
        const terms = document.getElementById("demo-matched-terms");
        terms.replaceChildren();
        for (const term of lexicon.matched_terms) {
            const chip = document.createElement("span");
            chip.className = "vk-demo-term";
            chip.textContent = term;
            terms.appendChild(chip);
        }
        terms.hidden = !lexicon.matched_terms.length;
        result.hidden = false;
    }

    input.addEventListener("input", () => {
        result.hidden = true;
        error.hidden = true;
        input.removeAttribute("aria-invalid");
    });

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (pending) return;
        result.hidden = true;
        error.hidden = true;
        const text = input.value.trim();
        if (!text) {
            error.textContent = "لطفاً ابتدا متن دیدگاه را وارد کنید.";
            error.hidden = false;
            input.setAttribute("aria-invalid", "true");
            input.focus();
            return;
        }
        pending = true;
        button.disabled = true;
        input.readOnly = true;
        form.setAttribute("aria-busy", "true");
        loading.hidden = false;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 90000);
        try {
            const response = await fetch(form.action, {
                method: "POST",
                headers: { "X-CSRFToken": form.querySelector("[name=csrfmiddlewaretoken]").value },
                body: new URLSearchParams({ text }),
                credentials: "same-origin",
                signal: controller.signal,
            });
            if (!response.ok) {
                error.textContent = response.status === 400
                    ? "لطفاً متنی قابل تحلیل وارد کنید؛ متن نباید فقط شامل نشانه‌ها یا نام کاربری باشد."
                    : "تحلیل انجام نشد. لطفاً دوباره تلاش کنید.";
                error.hidden = false;
                return;
            }
            renderResult(await response.json());
        } catch (exception) {
            error.textContent = exception.name === "AbortError"
                ? "تحلیل بیش از حد طول کشید. لطفاً دوباره تلاش کنید."
                : "دریافت نتیجه ممکن نشد. اتصال خود را بررسی و دوباره تلاش کنید.";
            error.hidden = false;
        } finally {
            clearTimeout(timeout);
            pending = false;
            button.disabled = false;
            input.readOnly = false;
            loading.hidden = true;
            form.removeAttribute("aria-busy");
        }
    });
})();
