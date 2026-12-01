(() => {
    function addThemeButton() {
        if (document.querySelector(".markdown-reading-toolbar")) {
            return;
        }

        const root = document.documentElement;
        const themeKey = "markdown-reading-view.theme";
        const toolbar = document.createElement("div");
        toolbar.className = "markdown-reading-toolbar";

        const button = document.createElement("button");
        button.type = "button";
        button.className = "markdown-reading-theme-button";
        toolbar.append(button);
        document.body.prepend(toolbar);

        function setTheme(theme) {
            root.dataset.markdownReadingTheme = theme;
            button.textContent = theme === "dark" ? "Light mode" : "Dark mode";
        }

        let theme = "light";
        try {
            if (sessionStorage.getItem(themeKey) === "dark") {
                theme = "dark";
            }
        } catch {
            // Storage can be unavailable in a sandboxed preview.
        }
        setTheme(theme);

        button.addEventListener("click", () => {
            const next = root.dataset.markdownReadingTheme === "dark" ? "light" : "dark";
            setTheme(next);
            try {
                sessionStorage.setItem(themeKey, next);
            } catch {
                // The toggle still works for this page.
            }
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", addThemeButton, { once: true });
    } else {
        addThemeButton();
    }
})();
