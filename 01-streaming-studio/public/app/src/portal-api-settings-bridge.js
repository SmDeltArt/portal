// The v.beta snapshot uses the separately served Portal release copy.
(() => {
    const url = new URL("http://127.0.0.1:3502/api-settings/?embed=true&version=beta");
    const panelId = "studio-api-settings-panel";
    let panel;
    let opener;
    const preferenceKeys = [
        "externalTtsApi", "openaiTtsModel", "paidTextApi", "freeTextApi",
        "paidImageApi", "freeImageApi", "ttsProvider", "textApiProvider", "imageApiProvider",
    ];

    function isTrustedMessage(event) {
        const frame = panel?.querySelector("iframe");
        return event.origin === url.origin && Boolean(event.source)
            && frame?.contentWindow === event.source;
    }

    function updateLaunchers(open) {
        const label = open ? "Close API Settings" : "Open API Settings";
        for (const launcher of document.querySelectorAll(".delta-clickable, #sidebarApiSettingsBtn")) {
            launcher.setAttribute("aria-expanded", String(open));
            launcher.setAttribute("aria-label", label);
            launcher.setAttribute("title", label);
        }
    }

    function close() {
        if (!panel) return;
        panel.remove();
        panel = null;
        updateLaunchers(false);
        if (opener?.isConnected) opener.focus();
        opener = null;
    }

    function toggle(trigger = document.activeElement) {
        if (panel) {
            close();
            return;
        }
        opener = trigger;
        panel = document.createElement("section");
        panel.id = panelId;
        panel.setAttribute("aria-label", "API Settings");
        const frame = document.createElement("iframe");
        frame.title = "Portal API Settings";
        frame.src = url.href;
        const dismiss = document.createElement("button");
        dismiss.type = "button";
        dismiss.className = "info-close-btn";
        dismiss.setAttribute("aria-label", "Close API Settings");
        dismiss.textContent = "×";
        dismiss.addEventListener("click", close);
        panel.append(frame, dismiss);
        document.body.append(panel);
        updateLaunchers(true);
        dismiss.focus();
    }

    function savePreferences(settings) {
        if (!settings || typeof settings !== "object" || Array.isArray(settings)) return;
        const preferences = Object.fromEntries(preferenceKeys
            .filter(key => typeof settings[key] === "string")
            .map(key => [key, settings[key]]));
        if (!Object.keys(preferences).length) return;
        try {
            const existing = JSON.parse(localStorage.getItem("cadAiApiSettings") || "{}");
            localStorage.setItem("cadAiApiSettings", JSON.stringify({ ...existing, ...preferences }));
        } catch (error) {
            console.warn("Could not save API Settings preferences", error);
        }
    }

    document.addEventListener("DOMContentLoaded", () => updateLaunchers(false), { once: true });
    window.StudioApiSettings = Object.freeze({ toggle, close, isTrustedMessage, savePreferences });
})();
