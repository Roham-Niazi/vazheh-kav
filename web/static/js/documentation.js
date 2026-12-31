(() => {
    const feedback = document.querySelector(".doc-feedback");
    let timer;
    document.querySelectorAll("[data-copy]").forEach(button => {
        button.onclick = async () => {
            const source = document.getElementById(button.dataset.copy);
            try {
                await navigator.clipboard.writeText(source.value ?? source.textContent);
                feedback.textContent = "کپی شد";
            } catch {
                feedback.textContent = "کپی خودکار ممکن نشد. متن را دستی کپی کنید.";
            }
            clearTimeout(timer);
            timer = setTimeout(() => { feedback.textContent = ""; }, 3000);
        };
    });
})();
