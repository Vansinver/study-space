"use strict";

// The visible controls share one popup. The form selects still own the values.
window.accountingSelectMenu = (() => {
  const entries = new WeakMap();
  const popup = document.createElement("div");
  popup.id = "accounting-select-options";
  popup.className = "select-popup";
  popup.setAttribute("role", "listbox");
  popup.hidden = true;
  document.body.append(popup);

  let current = null;
  let activeIndex = -1;
  let nextId = 0;

  function refresh(entry) {
    const item = entry.select.selectedOptions[0];
    entry.value.textContent = item?.textContent || "";
    entry.button.setAttribute("aria-label", entry.label + "：" + entry.value.textContent);
    entry.button.disabled = entry.select.disabled;
  }

  function close() {
    if (!current) return;
    current.button.setAttribute("aria-expanded", "false");
    current.button.removeAttribute("aria-activedescendant");
    popup.hidden = true;
    current = null;
    activeIndex = -1;
  }

  function highlight(index) {
    const row = popup.children[index];
    if (!row) return;
    popup.children[activeIndex]?.classList.remove("is-active");
    activeIndex = index;
    row.classList.add("is-active");
    current.button.setAttribute("aria-activedescendant", row.id);
    const top = row.offsetTop, bottom = top + row.offsetHeight;
    if (top < popup.scrollTop) popup.scrollTop = top - 5;
    else if (bottom > popup.scrollTop + popup.clientHeight) popup.scrollTop = bottom - popup.clientHeight + 5;
  }

  function open(entry) {
    close();
    const { select, button, label } = entry;
    if (select.disabled || !select.options.length) return;
    current = entry;
    popup.setAttribute("aria-label", label);
    popup.replaceChildren(...Array.from(select.options, (item, index) => {
      const row = document.createElement("div");
      row.id = popup.id + "-" + index;
      row.dataset.index = index;
      row.className = "select-option";
      row.setAttribute("role", "option");
      row.setAttribute("aria-selected", String(item.selected));
      row.setAttribute("aria-disabled", String(item.disabled));
      row.textContent = item.textContent;
      return row;
    }));
    popup.hidden = false;
    popup.scrollTop = 0;
    button.setAttribute("aria-expanded", "true");

    const rect = button.getBoundingClientRect();
    const dock = document.querySelector(".mobile-nav")?.getBoundingClientRect();
    const bottomEdge = dock?.height ? dock.top : window.innerHeight;
    const below = bottomEdge - rect.bottom - 16, above = rect.top - 16;
    const useAbove = below < Math.min(248, popup.scrollHeight) && above > below;
    const width = Math.min(Math.max(rect.width, entry.compact ? 90 : 180), window.innerWidth - 24);
    Object.assign(popup.style, {
      width: width + "px",
      left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)) + "px",
      maxHeight: Math.min(300, Math.max(36, useAbove ? above : below)) + "px",
      top: "0px",
    });
    popup.style.top = Math.max(8, useAbove ? rect.top - popup.offsetHeight - 6 : rect.bottom + 6) + "px";
    highlight(select.selectedIndex >= 0 && !select.options[select.selectedIndex].disabled
      ? select.selectedIndex : Array.from(select.options).findIndex(item => !item.disabled));
  }

  function choose(index) {
    if (!current) return;
    const entry = current, { select, button } = entry;
    if (!select.options[index] || select.options[index].disabled) return;
    close();
    button.focus({ preventScroll: true });
    if (select.selectedIndex === index) return;
    select.selectedIndex = index;
    refresh(entry);
    select.dispatchEvent(new Event("input", { bubbles: true }));
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function keydown(event, entry) {
    const isOpen = current === entry;
    if (event.key === "Tab") { close(); return; }
    if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      close();
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (isOpen) choose(activeIndex); else open(entry);
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    if (!isOpen) open(entry);
    if (current !== entry) return;
    const usable = Array.from(entry.select.options).flatMap((item, index) => item.disabled ? [] : [index]);
    if (!usable.length) return;
    if (event.key === "Home") highlight(usable[0]);
    else if (event.key === "End") highlight(usable[usable.length - 1]);
    else if (isOpen) {
      const direction = event.key === "ArrowDown" ? 1 : -1;
      const index = (usable.indexOf(activeIndex) + direction + usable.length) % usable.length;
      highlight(usable[index]);
    }
  }

  function mount(root) {
    close();
    for (const select of root.querySelectorAll("select")) {
      if (entries.has(select)) continue;
      const labelNode = select.labels?.[0];
      const label = select.getAttribute("aria-label") || Array.from(labelNode?.childNodes || [])
        .filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent).join("").trim() || "选择";
      const wrap = document.createElement("span");
      wrap.className = "select-menu";
      const button = document.createElement("button");
      button.type = "button";
      button.id = select.id ? select.id + "-trigger" : "accounting-select-trigger-" + ++nextId;
      button.className = "select-trigger";
      button.setAttribute("role", "combobox");
      button.setAttribute("aria-haspopup", "listbox");
      button.setAttribute("aria-controls", popup.id);
      button.setAttribute("aria-expanded", "false");
      const value = document.createElement("span");
      value.className = "select-value";
      button.append(value);
      const entry = { select, button, label, value, compact: select.dataset.field === "side" };
      entries.set(select, entry);
      select.before(wrap);
      wrap.append(select, button);
      select.hidden = true;
      if (labelNode) labelNode.htmlFor = button.id;
      refresh(entry);
      button.addEventListener("click", () => current === entry ? close() : open(entry));
      button.addEventListener("keydown", event => keydown(event, entry));
      select.addEventListener("change", () => refresh(entry));
    }
  }

  popup.addEventListener("mousedown", event => event.preventDefault());
  popup.addEventListener("click", event => {
    const row = event.target.closest("[data-index]");
    if (row) choose(Number(row.dataset.index));
  });
  document.addEventListener("pointerdown", event => {
    if (current && !current.button.contains(event.target) && !popup.contains(event.target)) close();
  }, true);
  document.addEventListener("focusin", event => {
    if (current && event.target !== current.button && !popup.contains(event.target)) close();
  });
  document.addEventListener("scroll", event => {
    if (current && !popup.contains(event.target)) close();
  }, true);
  window.addEventListener("resize", close);

  return { mount, focus: node => (entries.get(node)?.button || node)?.focus({ preventScroll: true }) };
})();
