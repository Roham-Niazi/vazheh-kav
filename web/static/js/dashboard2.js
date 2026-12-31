(() => {
    const find = selector => document.querySelector(selector);
    const report = find("#report");
    const status = find("#report-status");
    const tag = find("#tag-select");
    const series = find("#series");
    const colors = { total: "#51cfe7", recommended: "#43d7b1", not_recommended: "#ac9bff", offensive: "#ffab77" };
    const number = new Intl.NumberFormat("fa-IR");
    const percent = new Intl.NumberFormat("fa-IR", { style: "percent", maximumFractionDigits: 1 });
    const sum = values => values.reduce((a, b) => a + b, 0);
    const charts = {};
    let months = 12;
    let dataset;
    let controller;

    function showStatus(state, message) {
        report.hidden = true;
        status.hidden = false;
        status.classList.toggle("loading", state === "loading");
        status.querySelector("p").textContent = message;
        find("#retry").hidden = state !== "error";
        status.querySelector("a").hidden = state !== "empty" || Boolean(tag.value);
    }

    function monthChange(values) {
        const last = values.at(-1);
        const previous = values.at(-2);
        if (!previous) return last ? "ماه جاری " + number.format(last) + " مورد، ماه قبل صفر" : "بدون مورد در دو ماه اخیر";
        if (last === previous) return "ماه جاری برابر با ماه قبل";
        const change = percent.format(Math.abs(last - previous) / previous);
        return "ماه جاری " + change + (last > previous ? " بیشتر" : " کمتر") + " از ماه قبل";
    }

    function drawTrend() {
        const key = series.value;
        const values = dataset.data[key].slice(-months);
        const labels = dataset.labels.slice(-months);
        const canvas = find("#monthly");
        const title = series.selectedOptions[0].textContent;
        canvas.setAttribute("aria-label", title + "، " + labels.map((label, i) => label + "، " + number.format(values[i])).join(" | "));
        const color = colors[key];
        const data = {
            labels,
            datasets: [{
                label: title, data: values, borderColor: color, borderWidth: 2.5,
                fill: true, cubicInterpolationMode: "monotone", pointRadius: 3,
                pointHoverRadius: 5, pointBackgroundColor: color, pointBorderColor: "#122137",
                backgroundColor({ chart }) {
                    if (!chart.chartArea) return color + "15";
                    const { top, bottom } = chart.chartArea;
                    const gradient = chart.ctx.createLinearGradient(0, top, 0, bottom);
                    gradient.addColorStop(0, color + "40");
                    gradient.addColorStop(1, color + "02");
                    return gradient;
                }
            }]
        };
        if (charts.monthly) {
            charts.monthly.data = data;
            charts.monthly.update();
            return;
        }
        charts.monthly = new Chart(canvas, {
            type: "line", data,
            options: {
                maintainAspectRatio: false, locale: "fa-IR",
                interaction: { intersect: false, mode: "index" },
                plugins: { legend: { display: false }, tooltip: { rtl: true } },
                scales: {
                    x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 16 } },
                    y: { beginAtZero: true, ticks: { precision: 0, maxTicksLimit: 6 }, grid: { color: "#26354b" } }
                }
            }
        });
    }

    function drawRing(id, count, total, color) {
        const panel = find("#" + id);
        const values = [count, total - count];
        panel.querySelector(".ring strong").textContent = percent.format(count / total);
        panel.querySelectorAll("dd").forEach((el, i) => {
            el.textContent = number.format(values[i]) + " (" + percent.format(values[i] / total) + ")";
        });
        if (charts[id]) {
            charts[id].data.datasets[0].data = values;
            charts[id].update();
            return;
        }
        charts[id] = new Chart(panel.querySelector("canvas"), {
            type: "doughnut",
            data: { datasets: [{ data: values, backgroundColor: [color, "#435775"], borderWidth: 0 }] },
            options: { cutout: "80%", events: [], plugins: { legend: { display: false }, tooltip: { enabled: false } } }
        });
    }

    function render() {
        if (!dataset) return;
        const totals = {};
        document.querySelectorAll(".metrics article").forEach(card => {
            const key = card.dataset.key;
            const values = dataset.data[key].slice(-months);
            totals[key] = sum(values);
            card.querySelector("strong").textContent = number.format(totals[key]);
            card.querySelector("small").textContent = monthChange(values);
        });
        if (!totals.total) {
            showStatus("empty", "برای این بازه و برچسب، دیدگاهی ثبت نشده است.");
            return;
        }
        status.hidden = true;
        report.hidden = false;
        Chart.defaults.font.family = "IRANSansXFaNum-Regular, Arial, sans-serif";
        Chart.defaults.color = "#a9bad1";
        Chart.defaults.animation.duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 350;
        drawTrend();
        drawRing("purchase", totals.recommended, totals.total, colors.recommended);
        drawRing("offense", totals.offensive, totals.total, colors.offensive);
    }

    async function load() {
        controller?.abort();
        controller = new AbortController();
        const { signal } = controller;
        dataset = null;
        showStatus("loading", "در حال دریافت آمار…");
        try {
            const response = await fetch(location.pathname, {
                method: "POST", signal,
                headers: { "X-CSRFToken": find("[name=csrfmiddlewaretoken]").value },
                body: new URLSearchParams({ tag: tag.value })
            });
            if (!response.ok) throw new Error("Dashboard request failed");
            const result = await response.json();
            if (signal.aborted) return;
            result.data.total = result.data.recommended.map((value, i) => value + result.data.not_recommended[i]);
            dataset = result;
            render();
        } catch (error) {
            if (signal.aborted) return;
            dataset = null;
            showStatus("error", "دریافت آمار ممکن نشد. دوباره تلاش کنید.");
        }
    }

    document.querySelectorAll("[data-months]").forEach(button => {
        button.onclick = () => {
            months = Number(button.dataset.months);
            find('[aria-pressed="true"][data-months]').setAttribute("aria-pressed", "false");
            button.setAttribute("aria-pressed", "true");
            render();
        };
    });
    tag.onchange = load;
    series.onchange = drawTrend;
    find("#retry").onclick = load;
    load();
})();
