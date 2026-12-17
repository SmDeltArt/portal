const BLANK_VALUE = "";

function normalizeOptions(options = []) {
  const seen = new Set();
  const list = [];
  for (const entry of Array.isArray(options) ? options : []) {
    const value = typeof entry === "string" ? entry : String(entry?.value ?? "");
    if (!value || seen.has(value)) continue;
    seen.add(value);
    list.push({ value, label: typeof entry === "string" ? entry : String(entry?.label ?? value) });
  }
  return list;
}

/**
 * Editable dropdown used across the Library hub: a <select> with an inline
 * "+" that turns the field into a text input to add a new option, and a red
 * "−" that removes the selected option (with an optional async veto callback).
 */
export function createSmartChoiceField({
  options = [],
  value = "",
  placeholder = "Choose…",
  addPlaceholder = "Type a new value…",
  allowBlank = false,
  blankLabel = "— none —",
  ariaLabel = "",
  onChange = () => {},
  onAdd = () => {},
  onRemove = () => true,
} = {}) {
  let items = normalizeOptions(options);
  let current = value || (allowBlank ? BLANK_VALUE : items[0]?.value || "");

  const field = document.createElement("div");
  field.className = "smart-choice-field";

  const select = document.createElement("select");
  select.className = "smart-choice-select";
  if (ariaLabel) select.setAttribute("aria-label", ariaLabel);

  const addButton = document.createElement("button");
  addButton.type = "button";
  addButton.className = "smart-choice-add";
  addButton.title = "Add a new value";
  addButton.setAttribute("aria-label", "Add a new value");
  addButton.textContent = "+";

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.className = "smart-choice-remove";
  removeButton.title = "Remove the selected value";
  removeButton.setAttribute("aria-label", "Remove the selected value");
  removeButton.textContent = "−";

  const input = document.createElement("input");
  input.type = "text";
  input.className = "smart-choice-input";
  input.placeholder = addPlaceholder;
  input.hidden = true;
  if (ariaLabel) input.setAttribute("aria-label", `${ariaLabel} (new value)`);

  const confirmButton = document.createElement("button");
  confirmButton.type = "button";
  confirmButton.className = "smart-choice-confirm";
  confirmButton.title = "Confirm new value";
  confirmButton.setAttribute("aria-label", "Confirm new value");
  confirmButton.textContent = "✓";
  confirmButton.hidden = true;

  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.className = "smart-choice-cancel";
  cancelButton.title = "Cancel";
  cancelButton.setAttribute("aria-label", "Cancel adding a value");
  cancelButton.textContent = "✕";
  cancelButton.hidden = true;

  field.append(select, input, addButton, confirmButton, cancelButton, removeButton);

  function renderOptions() {
    select.replaceChildren();
    if (allowBlank) {
      const blank = document.createElement("option");
      blank.value = BLANK_VALUE;
      blank.textContent = blankLabel;
      select.appendChild(blank);
    } else if (!items.length) {
      const empty = document.createElement("option");
      empty.value = BLANK_VALUE;
      empty.textContent = placeholder;
      empty.disabled = true;
      select.appendChild(empty);
    }
    for (const option of items) {
      const node = document.createElement("option");
      node.value = option.value;
      node.textContent = option.label;
      select.appendChild(node);
    }
    if (!items.some((option) => option.value === current) && !(allowBlank && current === BLANK_VALUE)) {
      current = allowBlank ? BLANK_VALUE : items[0]?.value || "";
    }
    select.value = current;
    removeButton.disabled = !current || !items.some((option) => option.value === current);
  }

  function setMode(adding) {
    select.hidden = adding;
    addButton.hidden = adding;
    removeButton.hidden = adding;
    input.hidden = !adding;
    confirmButton.hidden = !adding;
    cancelButton.hidden = !adding;
    if (adding) {
      input.value = "";
      input.focus();
    } else {
      select.focus();
    }
  }

  function commitAdd() {
    const raw = String(input.value || "").trim();
    if (!raw) {
      setMode(false);
      return;
    }
    const existing = items.find((option) => option.label.toLowerCase() === raw.toLowerCase() || option.value === raw);
    const added = existing || { value: raw, label: raw };
    if (!existing) items = normalizeOptions([...items, added]);
    current = added.value;
    renderOptions();
    setMode(false);
    try { onAdd(added.value, added.label); } catch { /* host may ignore */ }
    onChange(current);
  }

  async function removeCurrent() {
    if (!current) return;
    const removed = current;
    let proceed = true;
    try { proceed = await onRemove(removed); } catch { proceed = false; }
    if (proceed === false) return;
    items = items.filter((option) => option.value !== removed);
    current = allowBlank ? BLANK_VALUE : items[0]?.value || "";
    renderOptions();
    onChange(current);
  }

  select.addEventListener("change", () => {
    current = select.value;
    removeButton.disabled = !current || !items.some((option) => option.value === current);
    onChange(current);
  });
  addButton.addEventListener("click", () => setMode(true));
  confirmButton.addEventListener("click", commitAdd);
  cancelButton.addEventListener("click", () => setMode(false));
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") { event.preventDefault(); commitAdd(); }
    else if (event.key === "Escape") { event.preventDefault(); setMode(false); }
  });
  removeButton.addEventListener("click", () => { void removeCurrent(); });

  renderOptions();

  return {
    element: field,
    getValue: () => current,
    setValue(next) {
      current = next || (allowBlank ? BLANK_VALUE : items[0]?.value || "");
      renderOptions();
    },
    setOptions(next, keep = true) {
      const previous = current;
      items = normalizeOptions(next);
      if (keep && items.some((option) => option.value === previous)) current = previous;
      renderOptions();
    },
    addOption(optionValue, optionLabel) {
      if (!optionValue) return;
      if (!items.some((option) => option.value === optionValue)) {
        items = normalizeOptions([...items, { value: optionValue, label: optionLabel || optionValue }]);
      }
      renderOptions();
    },
    getOptions: () => items.map((option) => ({ ...option })),
    focus: () => select.focus(),
  };
}
