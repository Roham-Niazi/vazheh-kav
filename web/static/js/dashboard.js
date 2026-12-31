(() => {
    const menu = document.getElementById("workspace-menu");
    const toggle = document.getElementById("menu-toggle");
    const close = document.getElementById("menu-close");
    const shade = document.getElementById("menu-shade");
    const mobile = window.matchMedia("(max-width: 991px)");

    function showMenu(open) {
        menu.hidden = !open;
        toggle.setAttribute("aria-expanded", String(open));
        shade.hidden = !open || !mobile.matches;
        document.querySelector(".ws-main").inert = !shade.hidden;
        document.body.classList.toggle("menu-overlay", !shade.hidden);
    }

    toggle.onclick = () => {
        showMenu(menu.hidden);
        if (!shade.hidden) close.focus();
    };
    close.onclick = shade.onclick = () => {
        showMenu(false);
        toggle.focus();
    };
    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && !shade.hidden) close.click();
    });
    mobile.addEventListener("change", () => showMenu(!mobile.matches));
    showMenu(!mobile.matches);

    document.querySelectorAll(".ws-field button[aria-controls]").forEach(button => {
        const input = document.getElementById(button.getAttribute("aria-controls"));
        button.onclick = () => {
            const reveal = input.type === "password";
            input.type = reveal ? "text" : "password";
            button.setAttribute("aria-pressed", String(reveal));
            button.querySelector("i").className = reveal ? "bi bi-eye-slash" : "bi bi-eye";
        };
    });
})();
