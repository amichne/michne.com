(() => {
    for (const figure of document.querySelectorAll(".kast-figure")) {
        const groups = Array.from(figure.querySelectorAll(".k-control"));
        for (const group of groups) {
            group.hidden = false;
            group.addEventListener("click", (event) => {
                const button = event.target.closest("button");
                if (!button || button.getAttribute("aria-pressed") === "true") return;
                group.querySelector("[aria-pressed=true]").setAttribute("aria-pressed", "false");
                button.setAttribute("aria-pressed", "true");
                const view = groups
                    .map((g) => g.querySelector("[aria-pressed=true]").dataset.option)
                    .join("");
                for (const panel of figure.querySelectorAll("[data-view]"))
                    panel.hidden = panel.dataset.view !== view;
            });
        }
    }
})();
