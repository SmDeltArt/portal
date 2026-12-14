/**
 * SmΔrt API Settings — restricted edition UI wiring.
 * Local Ollama quick start for the embedded Smart Coding Portal panel (?portable=true).
 */
document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("choosePortableOllama")?.addEventListener("click", () => {
    const freeRadio = document.getElementById("freeTextApiRadio");
    const freeSelect = document.getElementById("freeTextApi");
    const textContent = document.getElementById("textApiContent");

    if (freeRadio) {
      freeRadio.checked = true;
      freeRadio.dispatchEvent(new Event("change", { bubbles: true }));
    }
    if (freeSelect) {
      freeSelect.value = "ollama";
      freeSelect.dispatchEvent(new Event("change", { bubbles: true }));
    }
    if (textContent) textContent.style.display = "block";
    document.getElementById("ollamaModelSelector")?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  });
});
