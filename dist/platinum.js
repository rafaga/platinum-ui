/*! Platinum UI: Mac OS 8 style components. No dependencies. MIT license. */
// the block keeps internal classes out of the global namespace; only Platinum is exposed
{
    /* Classic Mac OS "zoom rectangles": outlines that fly from one rectangle to another when a window opens, closes or zooms. */
    class PtZoomRects {
        static duration = 240;
        static trail = 3;

        static get enabled() {
            return document.documentElement.dataset.ptZoomrects !== "false" && !matchMedia("(prefers-reduced-motion: reduce)").matches;
        }

        static pointer = null;

        // remembers where the last click happened, so windows opened from a menu grow from there
        static track() {
            document.addEventListener("pointerdown", (event) => { PtZoomRects.pointer = { x: event.clientX, y: event.clientY }; }, true);
        }

        // rectangle an origin stands for: an element's box, or a small box at the last click (or the top left, for the keyboard)
        static rect(origin) {
            if (origin instanceof Element) return origin.isConnected ? origin.getBoundingClientRect() : null;
            return origin ?? null;
        }

        static fallback() {
            const { x, y } = PtZoomRects.pointer ?? { x: 24, y: 0 };
            return { left: x - 8, top: y - 6, width: 16, height: 12 };
        }

        // target (optional) stays invisible while the outlines move
        constructor(from, to, target) {
            this.from = from;
            this.to = to;
            this.target = target;
            this.start = null;
            if (target) target.style.visibility = "hidden";
            this.boxes = Array.from({ length: PtZoomRects.trail }, () => {
                const box = document.createElement("div");
                box.className = "pt-zoomrect";
                box.hidden = true;
                document.body.append(box);
                return box;
            });
            this.step = (time) => this.frame(time);
            requestAnimationFrame(this.step);
        }

        frame(time) {
            this.start ??= time;
            const progress = Math.min(1, (time - this.start) / PtZoomRects.duration);
            this.boxes.forEach((box, index) => {
                const t = progress - index * 0.1;
                box.hidden = t <= 0 || progress >= 1;
                if (box.hidden) return;
                for (const [property, key] of [["left", "left"], ["top", "top"], ["width", "width"], ["height", "height"]]) {
                    box.style[property] = `${this.from[key] + (this.to[key] - this.from[key]) * t}px`;
                }
            });
            if (progress < 1) {
                requestAnimationFrame(this.step);
                return;
            }
            this.boxes.forEach((box) => box.remove());
            if (this.target) this.target.style.visibility = "";
        }
    }

    class PtWindow {
        static all = [];
        static stack = [];

        constructor(element) {
            this.element = element;
            this.action = null;
            this.utility = element.classList.contains("pt-utility");
            this.dialog = element.classList.contains("is-dialog");
            // only on a desktop can windows be dragged, zoomed and deactivated against each other
            this.floating = element.closest(".pt-desktop") !== null;
            this.build();
            if (!element.id) element.id = `pt-window-${PtWindow.all.length + 1}`;
            PtWindow.all.push(this);
            PtWindow.stack.push(this);
            if (PtWindow.all.length === 1) window.addEventListener("resize", () => PtWindow.keepVisible());

            if (this.floating) {
                element.addEventListener("pointerdown", () => this.activate());
                element.addEventListener("focusin", () => this.activate());
                this.bindDrag(this.title, "move");
                // it also moves by dragging the frame around the content
                this.bindDrag(element, "move");
                const grip = element.querySelector(":scope > .pt-resize");
                if (grip) this.bindDrag(grip, "resize");
            }

            this.bindBox(".pt-box-close", "Close", () => this.hide());
            this.bindBox(".pt-box-zoom", "Zoom", () => this.toggleZoom());
            this.bindBox(".pt-box-shade", "Collapse", (event) => this.collapse(event.altKey));
            this.title.addEventListener("dblclick", (event) => {
                if (document.documentElement.dataset.ptDblclick !== "false") this.collapse(event.altKey);
            });
            if (this.dialog) element.addEventListener("keydown", (event) => PtDialog.pressDefault(element, event));
        }

        // completes the markup: the title bar and the content are enough
        build() {
            const { element } = this;
            this.title = element.querySelector(":scope > .pt-titlebar");
            if (!this.title) {
                this.title = document.createElement("h2");
                this.title.className = "pt-titlebar";
                this.title.textContent = element.dataset.title ?? "";
                element.prepend(this.title);
            }
            if (!this.title.querySelector(":scope > span")) {
                const label = document.createElement("span");
                label.append(...this.title.childNodes);
                this.title.append(label);
            }
            this.inner = element.querySelector(":scope > .pt-window-body");
            if (!this.inner) {
                this.inner = document.createElement("div");
                this.inner.className = "pt-window-body pt-pad";
                this.inner.append(...[...element.childNodes].filter((node) => node !== this.title));
                element.append(this.inner);
            }
            // on a desktop the boxes come enabled; on a regular page you have to ask for them
            const wants = (name) => (element.dataset[name] === undefined ? this.floating : element.dataset[name] !== "false");
            if (wants("close")) this.createBox("close", "");
            // utilities only get a zoom box if requested
            if (this.floating && !this.dialog && (this.utility ? element.dataset.zoom !== undefined && wants("zoom") : wants("zoom"))) {
                this.createBox("zoom", "pt-box-zoom-mark");
                const axis = element.dataset.zoom;
                if (axis === "vertical" || axis === "horizontal") element.querySelector(":scope > .pt-box-zoom").classList.add(`is-${axis}`);
            }
            if (wants("shade")) this.createBox("shade", "pt-box-shade-mark");
            if (this.floating && !this.dialog && element.dataset.resize !== undefined && element.dataset.resize !== "false") {
                const grip = document.createElement("div");
                grip.className = "pt-resize";
                grip.setAttribute("aria-hidden", "true");
                element.append(grip);
            }
        }

        createBox(name, mark) {
            const box = document.createElement("div");
            box.className = `pt-box pt-box-${name}`;
            const face = document.createElement("span");
            face.className = "pt-box-face";
            if (mark) {
                const inner = document.createElement("span");
                inner.className = mark;
                face.append(inner);
            }
            box.append(face);
            this.title.before(box);
        }

        bindDrag(handle, mode) {
            handle.dataset.mode = mode;
            // the frame does not block touch scrolling of the content
            if (handle !== this.element) handle.style.touchAction = "none";
            for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) {
                handle.addEventListener(type, this);
            }
        }

        bindBox(selector, label, run) {
            const box = this.element.querySelector(`:scope > ${selector}`);
            if (!box) return;
            box.setAttribute("role", "button");
            box.setAttribute("aria-label", label);
            box.tabIndex = 0;
            box.addEventListener("click", run);
            box.addEventListener("keydown", (event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                run(event);
            });
        }

        handleEvent(event) {
            const handle = event.currentTarget;
            if (event.type === "pointerdown") {
                if (event.button !== 0 || (handle === this.element && event.target !== handle)) return;
                const style = getComputedStyle(this.element);
                const rect = this.element.getBoundingClientRect();
                const minTop = document.querySelector(".pt-menubar")?.getBoundingClientRect().bottom ?? 0;
                this.action = {
                    mode: handle.dataset.mode,
                    x: event.clientX,
                    y: event.clientY,
                    left: parseFloat(style.left) || 0,
                    top: parseFloat(style.top) || 0,
                    width: this.element.offsetWidth,
                    height: this.inner.offsetHeight,
                    // drag limits: part of the title bar always stays visible
                    minDx: 80 - rect.right,
                    maxDx: window.innerWidth - 80 - rect.left,
                    minDy: minTop - rect.top,
                    maxDy: window.innerHeight - 20 - rect.top,
                };
                handle.setPointerCapture(event.pointerId);
            } else if (event.type === "pointermove" && this.action) {
                const dx = event.clientX - this.action.x;
                const dy = event.clientY - this.action.y;
                if (this.action.mode === "move") {
                    const x = Math.min(Math.max(dx, this.action.minDx), this.action.maxDx);
                    const y = Math.min(Math.max(dy, this.action.minDy), this.action.maxDy);
                    this.element.style.left = `${this.action.left + x}px`;
                    this.element.style.top = `${this.action.top + y}px`;
                } else {
                    this.element.style.width = `${Math.max(200, this.action.width + dx)}px`;
                    this.inner.style.height = `${Math.max(60, this.action.height + dy)}px`;
                }
            } else if (event.type !== "pointermove") {
                this.action = null;
            }
        }

        static keepVisible() {
            for (const { element, floating } of PtWindow.all) {
                if (element.hidden || !floating) continue;
                const rect = element.getBoundingClientRect();
                const style = getComputedStyle(element);
                const dx = Math.min(0, window.innerWidth - 80 - rect.left);
                const dy = Math.min(0, window.innerHeight - 20 - rect.top);
                if (dx) element.style.left = `${(parseFloat(style.left) || 0) + dx}px`;
                if (dy) element.style.top = `${(parseFloat(style.top) || 0) + dy}px`;
            }
        }

        // with Option (Alt) all windows collapse or expand
        collapse(all) {
            const shaded = !this.element.classList.contains("is-shaded");
            for (const win of all ? PtWindow.all : [this]) win.element.classList.toggle("is-shaded", shaded);
            PtSound.play(shaded ? 520 : 780);
        }

        activate() {
            if (!this.floating) return;
            // z-index is recalculated so it never grows enough to cover the menu bar
            PtWindow.stack.splice(PtWindow.stack.indexOf(this), 1);
            PtWindow.stack.push(this);
            PtWindow.stack.forEach((win, index) => {
                win.element.style.zIndex = (win.utility ? 500 : 2) + index;
            });
            // utility windows float and do not deactivate document windows
            if (this.utility) return;
            for (const other of PtWindow.all) {
                if (!other.utility && other.floating) other.element.classList.toggle("is-inactive", other !== this);
            }
        }

        // origin (optional): element the window opens from and closes back to, such as an icon
        show(origin) {
            const wasHidden = this.element.hidden;
            this.element.hidden = false;
            this.element.classList.remove("is-shaded");
            this.activate();
            if (!this.floating) this.element.scrollIntoView({ block: "nearest" });
            if (this.floating) {
                this.origin = origin ?? (wasHidden ? PtZoomRects.fallback() : this.origin);
                if (wasHidden && PtZoomRects.enabled) {
                    new PtZoomRects(PtZoomRects.rect(this.origin), this.element.getBoundingClientRect(), this.element);
                }
            }
            // a modeless dialog opens with the cursor in its first field
            if (this.dialog) this.element.querySelector("input:not([type='checkbox'], [type='radio']), textarea")?.focus();
        }

        hide() {
            const rect = this.element.getBoundingClientRect();
            this.element.hidden = true;
            const to = PtZoomRects.rect(this.origin);
            if (to && this.floating && PtZoomRects.enabled) new PtZoomRects(rect, to);
        }

        toggleZoom() {
            const before = this.element.getBoundingClientRect();
            if (this.restore) {
                this.element.style.width = this.restore.width;
                this.inner.style.height = this.restore.height;
                this.restore = null;
            } else {
                this.restore = { width: this.element.style.width, height: this.inner.style.height };
                const rect = this.element.getBoundingClientRect();
                const height = this.inner.offsetHeight;
                const width = Math.min(rect.width * 1.4, window.innerWidth - rect.left - 8);
                const extra = Math.max(0, Math.min(height * 0.4, window.innerHeight - rect.bottom - 8));
                const axis = this.element.dataset.zoom;
                if (axis !== "vertical") this.element.style.width = `${Math.round(Math.max(width, rect.width))}px`;
                if (axis !== "horizontal") this.inner.style.height = `${Math.round(height + extra)}px`;
            }
            if (this.floating && PtZoomRects.enabled) new PtZoomRects(before, this.element.getBoundingClientRect(), this.element);
        }
    }

    class PtMenu {
        static all = [];

        constructor(element) {
            this.element = element;
            this.button = element.querySelector(":scope > button");
            this.list = element.querySelector(".pt-menu-list");
            PtMenu.all.push(this);

            this.button.setAttribute("aria-haspopup", "true");
            this.setOpen(false);
            this.popup = element.classList.contains("pt-popup");
            this.bevel = element.classList.contains("pt-bevel-menu");
            // with data-hold, a short click triggers the button and holding it opens the menu
            this.hold = this.bevel && element.dataset.hold !== undefined;
            this.held = false;
            this.press = null;
            this.button.addEventListener("click", (event) => {
                // in pop-ups and menu bar menus the pointer is handled on pointerdown; only the keyboard arrives here
                if (this.pressable && event.detail !== 0) return;
                if (this.hold && event.detail !== 0) {
                    if (!this.held) this.button.setAttribute("aria-pressed", String(this.button.getAttribute("aria-pressed") !== "true"));
                    this.held = false;
                    return;
                }
                this.setOpen(this.list.hidden);
                if (this.popup && !this.list.hidden) this.list.querySelector("[aria-checked='true']")?.focus();
            });
            if (this.hold) {
                this.button.addEventListener("pointerdown", (event) => {
                    if (event.button !== 0) return;
                    this.held = false;
                    this.holding = setTimeout(() => {
                        this.held = true;
                        this.setOpen(true);
                    }, 500);
                });
                for (const type of ["pointerup", "pointerleave", "pointercancel"]) {
                    this.button.addEventListener(type, () => clearTimeout(this.holding));
                }
            }
            this.pressable = this.popup || element.classList.contains("pt-menu");
            if (this.pressable) {
                this.button.addEventListener("pointerdown", (event) => this.onPress(event));
                document.addEventListener("pointerup", (event) => this.onRelease(event));
            }
            this.button.addEventListener("pointerenter", () => {
                const sibling = PtMenu.all.some((menu) => menu !== this && !menu.list.hidden
                    && menu.element.closest(".pt-menubar") === element.closest(".pt-menubar"));
                if (sibling && element.classList.contains("pt-menu")) this.setOpen(true);
            });
            this.list.addEventListener("click", (event) => this.choose(event.target.closest("button")));
            element.addEventListener("keydown", (event) => this.onKey(event));
            document.addEventListener("pointerdown", (event) => {
                if (!element.contains(event.target)) this.setOpen(false);
            });
        }

        closeSubmenus() {
            for (const item of this.list.querySelectorAll(".pt-submenu.is-open")) item.classList.remove("is-open");
        }

        setOpen(open) {
            // "sticky" menus close by themselves after 15 seconds without a choice
            clearTimeout(this.timer);
            if (open) this.timer = setTimeout(() => this.setOpen(false), 15000);
            if (!open) this.closeSubmenus();
            if (open) {
                for (const other of PtMenu.all) {
                    if (other !== this) other.setOpen(false);
                }
            }
            this.list.hidden = !open;
            this.element.classList.toggle("is-open", open);
            if (open && this.popup) this.alignSelection();
            if (open && this.bevel) this.alignBeside();
            if (open) PtMenuScroll.fit(this.list);
            this.button.setAttribute("aria-expanded", String(open));
        }

        // the current option appears level with the button (figure 2-7 of the manual)
        alignSelection() {
            const item = this.list.querySelector("[aria-checked='true']") ?? this.list.querySelector("button");
            this.list.style.left = "0px";
            this.list.style.top = "0px";
            this.list.style.minWidth = `${this.button.offsetWidth}px`;
            const origin = this.list.getBoundingClientRect();
            const anchor = this.button.getBoundingClientRect();
            const row = item.getBoundingClientRect();
            const minTop = document.querySelector(".pt-desktop .pt-menubar")?.offsetHeight ?? 0;
            const wanted = anchor.top + (anchor.height - row.height) / 2 - (row.top - origin.top);
            const top = Math.max(minTop, Math.min(wanted, window.innerHeight - origin.height - 2));
            this.list.style.left = `${anchor.left - origin.left}px`;
            this.list.style.top = `${Math.round(top - origin.top)}px`;
        }

        // below the button, or to the right with the is-right class; fixed so the window does not clip it
        alignBeside() {
            this.list.style.left = "0px";
            this.list.style.top = "0px";
            const origin = this.list.getBoundingClientRect();
            const anchor = this.button.getBoundingClientRect();
            const right = this.element.classList.contains("is-right");
            // in the control strip the menu opens upward
            const above = this.element.closest(".pt-controlstrip") !== null;
            const x = Math.min(right ? anchor.right : anchor.left, window.innerWidth - origin.width - 2);
            const y = above ? anchor.top - origin.height + 3 : Math.min(right ? anchor.top : anchor.bottom, window.innerHeight - origin.height - 2);
            this.list.style.left = `${Math.max(0, x) - origin.left}px`;
            this.list.style.top = `${Math.max(0, y) - origin.top}px`;
        }

        onPress(event) {
            if (event.button !== 0) return;
            event.preventDefault();
            if (this.button.hasPointerCapture(event.pointerId)) this.button.releasePointerCapture(event.pointerId);
            this.setOpen(this.list.hidden);
            this.press = this.list.hidden ? null : { time: event.timeStamp, y: event.clientY };
        }

        // press, drag and release chooses; a short click leaves the menu open ("sticky")
        onRelease(event) {
            if (!this.press) return;
            const quick = event.timeStamp - this.press.time < 300 && Math.abs(event.clientY - this.press.y) < 4;
            this.press = null;
            if (quick) return;
            // while dragging along the bar you can release over another menu
            const item = document.elementFromPoint(event.clientX, event.clientY)?.closest("button");
            const owner = item && PtMenu.all.find((menu) => menu.list.contains(item));
            if (owner) owner.choose(item);
            else for (const menu of PtMenu.all) menu.setOpen(false);
        }

        choose(item) {
            if (!item || item.disabled) return;
            if (item.parentElement.classList.contains("pt-submenu")) {
                item.parentElement.classList.add("is-open");
                return;
            }
            if (this.element.classList.contains("pt-popup")) {
                for (const other of this.list.querySelectorAll("button")) {
                    other.setAttribute("aria-checked", String(other === item));
                }
                this.button.textContent = item.textContent;
            }
            this.setOpen(false);
            this.button.focus();
            this.element.dispatchEvent(new CustomEvent("pt-select", { bubbles: true, detail: item.dataset.action ?? item.textContent }));
        }

        onKey(event) {
            if (event.key === "Escape") {
                this.setOpen(false);
                this.button.focus();
                return;
            }
            const focused = document.activeElement;
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                event.preventDefault();
                const parent = focused.parentElement;
                const submenu = focused.closest(".pt-submenu .pt-menu-list")?.parentElement;
                if (event.key === "ArrowRight" && parent.classList.contains("pt-submenu")) {
                    parent.classList.add("is-open");
                    parent.querySelector(":scope > .pt-menu-list button:not(:disabled)").focus();
                } else if (event.key === "ArrowLeft" && submenu) {
                    submenu.classList.remove("is-open");
                    submenu.querySelector(":scope > button").focus();
                } else {
                    this.openNeighbor(event.key === "ArrowRight" ? 1 : -1);
                }
                return;
            }
            if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
            event.preventDefault();
            this.setOpen(true);
            const list = this.list.contains(focused) ? focused.closest(".pt-menu-list") : this.list;
            const items = [...list.querySelectorAll(":scope > li > button:not(:disabled)")];
            const step = event.key === "ArrowDown" ? 1 : -1;
            const current = items.indexOf(focused);
            const next = current < 0 ? (step > 0 ? 0 : items.length - 1) : (current + step + items.length) % items.length;
            items[next]?.focus();
        }

        openNeighbor(step) {
            if (!this.element.classList.contains("pt-menu")) return;
            const menus = PtMenu.all.filter((menu) => menu.element.classList.contains("pt-menu"));
            const next = menus[(menus.indexOf(this) + step + menus.length) % menus.length];
            next.setOpen(true);
            next.button.focus();
        }
    }

    /* Pager of a utility window (figure 5-4): arrows and a page number; the pages are the [data-page] children of the window body. */
    class PtPager {
        constructor(element) {
            this.element = element;
            this.body = element.closest(".pt-window-body");
            this.pages = [...this.body.querySelectorAll("[data-page]")];
            this.header = this.body.querySelector(":scope > .pt-header");
            this.index = 0;
            this.build();
            element.addEventListener("click", this);
            this.show(0);
        }

        build() {
            if (this.element.querySelector("button")) return;
            const make = (name, label) => {
                const button = document.createElement("button");
                button.type = "button";
                button.className = `pt-pager-${name}`;
                button.setAttribute("aria-label", label);
                return button;
            };
            this.element.append(make("prev", "Previous page"), document.createElement("output"), make("next", "Next page"));
        }

        handleEvent(event) {
            const button = event.target.closest("button");
            if (!button || button.disabled) return;
            this.show(this.index + (button.classList.contains("pt-pager-next") ? 1 : -1));
        }

        show(index) {
            this.index = Math.max(0, Math.min(this.pages.length - 1, index));
            this.pages.forEach((page, i) => { page.hidden = i !== this.index; });
            this.element.querySelector("output").textContent = String(this.index + 1);
            this.element.querySelector(".pt-pager-prev").disabled = this.index === 0;
            this.element.querySelector(".pt-pager-next").disabled = this.index === this.pages.length - 1;
            const title = this.pages[this.index]?.dataset.title;
            if (this.header && title) this.header.textContent = title;
        }
    }

    /* Label of a disclosure triangle that changes while it is open: <summary data-label-open="Hide Item Information">Show Item Information</summary>. */
    class PtDisclosure {
        constructor(summary) {
            this.details = summary.parentElement;
            this.summary = summary;
            this.closedLabel = summary.textContent;
            this.details.addEventListener("toggle", this);
            this.sync();
        }

        handleEvent() {
            this.sync();
        }

        sync() {
            this.summary.textContent = this.details.open ? this.summary.dataset.labelOpen : this.closedLabel;
        }
    }

    class PtTabs {
        constructor(element) {
            this.build(element);
            this.tabs = [...element.querySelectorAll(":scope > .pt-tablist > .pt-tab")];
            this.panels = [...element.querySelectorAll(":scope > .pt-tabpanel")];
            this.tabs.forEach((tab, index) => {
                tab.addEventListener("click", () => this.select(index));
                tab.addEventListener("keydown", (event) => {
                    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
                    if (!step) return;
                    const next = (index + step + this.tabs.length) % this.tabs.length;
                    this.select(next);
                    this.tabs[next].focus();
                });
            });
            this.select(0);
        }

        build(element) {
            if (element.querySelector(":scope > .pt-tablist")) return;
            const list = document.createElement("div");
            list.className = "pt-tablist";
            list.setAttribute("role", "tablist");
            for (const panel of element.querySelectorAll(":scope > [data-title]")) {
                const tab = document.createElement("button");
                tab.type = "button";
                tab.className = "pt-tab";
                tab.setAttribute("role", "tab");
                tab.textContent = panel.dataset.title;
                if (panel.dataset.kind) tab.dataset.kind = panel.dataset.kind;
                list.append(tab);
                panel.classList.add("pt-tabpanel");
                panel.setAttribute("role", "tabpanel");
            }
            element.prepend(list);
        }

        select(index) {
            this.tabs.forEach((tab, i) => {
                tab.setAttribute("aria-selected", String(i === index));
                tab.tabIndex = i === index ? 0 : -1;
                this.panels[i].hidden = i !== index;
            });
        }
    }

    class PtIcon {
        static all = [];

        constructor(element) {
            this.element = element;
            this.start = null;
            PtIcon.all.push(this);
            for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel", "dblclick", "keydown",
                "pt-context-open", "pt-context-command"]) {
                element.addEventListener(type, this);
            }
            document.addEventListener("pointerdown", (event) => {
                if (!element.contains(event.target)) element.classList.remove("is-selected");
            });
        }

        handleEvent(event) {
            if (event.type === "pt-context-open") {
                this.element.classList.add("is-selected");
            } else if (event.type === "pt-context-command") {
                if (event.detail !== "open") return;
                this.element.classList.add("is-selected");
                this.open();
            } else if (event.type === "pointerdown" && event.button === 0 && !event.ctrlKey) {
                this.element.classList.add("is-selected");
                this.start = this.measure(event);
                this.element.setPointerCapture(event.pointerId);
            } else if (event.type === "pointermove" && this.start) {
                const { start } = this;
                const dx = Math.min(Math.max(event.clientX - start.x, start.minDx), start.maxDx);
                const dy = Math.min(Math.max(event.clientY - start.y, start.minDy), start.maxDy);
                if (!dx && !dy) return;
                // outside the desktop the icon sits in the page flow: it moves relative to its place
                if (start.isStatic) this.element.style.position = "relative";
                this.element.style.left = `${start.left + dx}px`;
                this.element.style.top = `${start.top + dy}px`;
            } else if (event.type === "pointerup" || event.type === "pointercancel") {
                this.start = null;
            } else if (event.type === "dblclick" || event.key === "Enter") {
                event.preventDefault();
                this.open();
            }
        }

        // initial position and how far it can move without leaving the browser window
        measure(event) {
            const style = getComputedStyle(this.element);
            const rect = this.element.getBoundingClientRect();
            const top = document.querySelector("body.pt-desktop > .pt-menubar")?.offsetHeight ?? 0;
            return {
                x: event.clientX,
                y: event.clientY,
                isStatic: style.position === "static",
                left: parseFloat(style.left) || 0,
                top: parseFloat(style.top) || 0,
                minDx: Math.min(0, -rect.left),
                maxDx: Math.max(0, document.documentElement.clientWidth - rect.right),
                minDy: Math.min(0, top - rect.top),
                maxDy: Math.max(0, document.documentElement.clientHeight - rect.bottom),
            };
        }

        open() {
            Platinum.open(this.element.dataset.open, this.element);
        }
    }

    class PtFinder {
        constructor(element) {
            this.body = element.querySelector("tbody");
            this.table = element.matches(".pt-table") ? element : element.querySelector(".pt-table");
            this.grid = element.querySelector(".pt-files");
            this.headers = [...element.querySelectorAll("th")];
            for (const header of this.headers) {
                if (header.querySelector("button")) continue;
                const button = document.createElement("button");
                button.type = "button";
                button.append(...header.childNodes);
                header.append(button);
            }
            this.headers.forEach((header, column) => {
                header.addEventListener("click", () => this.sort(column));
            });
            this.body.addEventListener("click", (event) => this.select(event.target.closest("tr")));
            this.grid?.addEventListener("click", (event) => this.select(event.target.closest(".pt-file")));
            element.addEventListener("pt-context-open", (event) => this.select(event.target));
            for (const button of element.querySelectorAll("[data-view]")) {
                button.addEventListener("click", () => this.setView(button.dataset.view));
            }
            this.buttons = [...element.querySelectorAll("[data-view]")];
            this.setView("list");
        }

        select(item) {
            for (const other of [...this.body.rows, ...(this.grid?.children ?? [])]) other.classList.toggle("is-selected", other === item);
        }

        setView(view) {
            if (!this.grid) return;
            this.table.hidden = view !== "list";
            this.grid.hidden = view !== "icons";
            for (const button of this.buttons) button.setAttribute("aria-pressed", String(button.dataset.view === view));
        }

        sort(column) {
            const header = this.headers[column];
            const ascending = header.getAttribute("aria-sort") !== "ascending";
            for (const other of this.headers) other.removeAttribute("aria-sort");
            header.setAttribute("aria-sort", ascending ? "ascending" : "descending");
            const rows = [...this.body.rows].sort((a, b) => {
                const left = a.cells[column];
                const right = b.cells[column];
                const order = (left.dataset.value ?? left.textContent)
                    .localeCompare(right.dataset.value ?? right.textContent, "es", { numeric: true });
                return ascending ? order : -order;
            });
            this.body.append(...rows);
        }
    }

    /* Action that repeats while the button stays pressed. */
    class PtRepeat {
        static bind(button, action) {
            return new PtRepeat(button, action);
        }

        constructor(button, action) {
            this.action = action;
            this.timer = null;
            button.addEventListener("pointerdown", (event) => {
                if (event.button !== 0) return;
                this.stop();
                this.action();
                this.timer = setTimeout(() => {
                    this.timer = setInterval(() => this.action(), 80);
                }, 400);
            });
            for (const type of ["pointerup", "pointerleave", "pointercancel", "blur"]) {
                button.addEventListener(type, () => this.stop());
            }
            // keyboard activation
            button.addEventListener("click", (event) => {
                if (event.detail === 0) this.action();
            });
        }

        stop() {
            clearTimeout(this.timer);
            clearInterval(this.timer);
        }
    }

    class PtStepper {
        static createArrows() {
            const arrows = document.createElement("span");
            arrows.className = "pt-stepper-arrows";
            for (const [step, label] of [["up", "Subir"], ["down", "Bajar"]]) {
                const button = document.createElement("button");
                button.type = "button";
                button.dataset.step = step;
                button.setAttribute("aria-label", label);
                arrows.append(button);
            }
            return arrows;
        }

        constructor(element) {
            const input = element.querySelector("input");
            if (!element.querySelector(".pt-stepper-arrows")) element.append(PtStepper.createArrows());
            PtRepeat.bind(element.querySelector("[data-step='up']"), () => this.change(input, 1));
            PtRepeat.bind(element.querySelector("[data-step='down']"), () => this.change(input, -1));
        }

        change(input, direction) {
            if (input.disabled || input.readOnly) return;
            const before = input.value;
            if (direction > 0) input.stepUp();
            else input.stepDown();
            if (input.value === before) return;
            for (const type of ["input", "change"]) input.dispatchEvent(new Event(type, { bubbles: true }));
        }
    }

    class PtClock {
        constructor(element) {
            this.element = element;
            this.update();
            setInterval(() => this.update(), 1000);
        }

        update() {
            this.element.textContent = new Date().toLocaleTimeString(document.documentElement.lang || undefined, { hour: "2-digit", minute: "2-digit" });
        }
    }

    class PtSwitcher {
        constructor(element) {
            this.button = element.querySelector(":scope > button");
            this.list = element.querySelector(".pt-menu-list");
            for (const win of PtWindow.all) {
                const item = document.createElement("li");
                const button = document.createElement("button");
                button.type = "button";
                button.dataset.action = win.element.id;
                button.textContent = win.title.textContent.trim();
                item.append(button);
                this.list.append(item);
            }
            for (const type of ["pointerenter", "focus", "click"]) {
                this.button.addEventListener(type, () => this.refresh());
            }
        }

        refresh() {
            for (const item of this.list.querySelectorAll("button")) {
                const win = PtWindow.all.find((other) => other.element.id === item.dataset.action);
                const active = !win.element.hidden && !win.element.classList.contains("is-inactive");
                item.setAttribute("aria-checked", String(active));
            }
        }
    }

    class PtDialog {
        constructor(element) {
            this.element = element;
            element.addEventListener("keydown", this);
            element.addEventListener("pointerdown", this);
            element.addEventListener("close", () => element.classList.remove("is-keyboard"));
        }

        // Return activates the default button, not the first one in the form
        static pressDefault(container, event) {
            if (event.key !== "Enter" || event.defaultPrevented) return;
            if (!event.target.matches("input, select, .pt-listbox")) return;
            event.preventDefault();
            PtDialog.flash(container.querySelector(".is-default:not(:disabled)"));
        }

        // the button is highlighted eight ticks (1/8 of a second) before acting
        static flash(button) {
            if (!button || button.classList.contains("is-flash")) return;
            button.classList.add("is-flash");
            setTimeout(() => {
                button.classList.remove("is-flash");
                button.click();
            }, 133);
        }

        handleEvent(event) {
            if (event.type === "pointerdown") {
                // click outside a modal dialog: it only beeps
                const rect = this.element.getBoundingClientRect();
                const outside = event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
                if (outside && event.target === this.element) PtSound.play(300);
                return;
            }
            if (event.key === "Tab") this.element.classList.add("is-keyboard");
            if (event.key === "Escape" || (event.key === "." && (event.metaKey || event.ctrlKey))) {
                const cancel = this.element.querySelector("[data-cancel]:not(:disabled), button[value='cancel']:not(:disabled)");
                if (!cancel) return;
                event.preventDefault();
                PtDialog.flash(cancel);
                return;
            }
            PtDialog.pressDefault(this.element, event);
        }
    }

    class PtContextMenu {
        constructor() {
            this.menu = null;
            this.host = null;
            for (const type of ["contextmenu", "click", "pointerdown", "keydown"]) {
                document.addEventListener(type, this);
            }
        }

        handleEvent(event) {
            if (event.type === "contextmenu" || (event.type === "click" && event.ctrlKey)) {
                this.open(event);
            } else if (!this.menu) {
                return;
            } else if (event.type === "pointerdown" && !this.menu.contains(event.target)) {
                this.close();
            } else if (event.type === "click") {
                const item = event.target.closest(".pt-context button");
                if (!item) return;
                if (item.parentElement.classList.contains("pt-submenu")) {
                    item.parentElement.classList.add("is-open");
                    return;
                }
                const host = this.host;
                this.close();
                host.dispatchEvent(new CustomEvent("pt-context-command", { bubbles: true, detail: item.dataset.action }));
                item.dispatchEvent(new CustomEvent("pt-select", { bubbles: true, detail: item.dataset.action }));
            } else if (event.type === "keydown") {
                this.onKey(event);
            }
        }

        open(event) {
            const host = event.target.closest("[data-context]");
            // the desktop only responds over the background, not over windows or other controls
            if (!host || (host === document.body && event.target !== document.body)) return;
            if (!document.getElementById(host.dataset.context)) return;
            event.preventDefault();
            this.close();
            for (const menu of PtMenu.all) menu.setOpen(false);
            this.menu = document.getElementById(host.dataset.context);
            this.host = host;
            // the item stays selected; without help text, "Help" is shown disabled
            host.dispatchEvent(new CustomEvent("pt-context-open", { bubbles: true }));
            this.addHelp().disabled = !host.dataset.help;
            this.menu.hidden = false;
            PtMenuScroll.fit(this.menu);
            this.timer = setTimeout(() => this.close(), 15000);
            // 1 px below and to the right of the click; if it does not fit, to the other side
            const { offsetWidth: width, offsetHeight: height } = this.menu;
            const x = event.clientX + 1 + width > window.innerWidth ? event.clientX - 1 - width : event.clientX + 1;
            const y = Math.min(event.clientY + 1, window.innerHeight - height);
            this.menu.style.left = `${Math.max(0, x)}px`;
            this.menu.style.top = `${Math.max(0, y)}px`;
        }

        // the first item is always "Help" (added if the markup does not have it)
        addHelp() {
            let help = this.menu.querySelector("[data-action='help']") ?? this.menu.querySelector(":scope > li > button");
            if (help && (help.dataset.action === "help" || help.textContent.trim() === "Help")) {
                help.dataset.action = "help";
                return help;
            }
            const item = document.createElement("li");
            help = document.createElement("button");
            help.type = "button";
            help.dataset.action = "help";
            help.textContent = "Help";
            item.append(help);
            const line = document.createElement("li");
            line.append(document.createElement("hr"));
            this.menu.prepend(item, line);
            return help;
        }

        close() {
            clearTimeout(this.timer);
            for (const item of this.menu?.querySelectorAll(".pt-submenu.is-open") ?? []) item.classList.remove("is-open");
            if (this.menu) this.menu.hidden = true;
            this.menu = null;
        }

        onKey(event) {
            if (event.key === "Escape") {
                const host = this.host;
                this.close();
                host.focus();
                return;
            }
            const focused = this.menu.contains(document.activeElement) ? document.activeElement : null;
            if (event.key === "ArrowRight" && focused?.parentElement.classList.contains("pt-submenu")) {
                event.preventDefault();
                focused.parentElement.classList.add("is-open");
                focused.parentElement.querySelector(":scope > .pt-menu-list button:not(:disabled)")?.focus();
                return;
            }
            const submenu = focused?.closest(".pt-submenu > .pt-menu-list")?.parentElement;
            if (event.key === "ArrowLeft" && submenu) {
                event.preventDefault();
                submenu.classList.remove("is-open");
                submenu.querySelector(":scope > button").focus();
                return;
            }
            if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
            event.preventDefault();
            const list = focused?.closest(".pt-menu-list") ?? this.menu;
            const items = [...list.querySelectorAll(":scope > li > button:not(:disabled)")];
            const step = event.key === "ArrowDown" ? 1 : -1;
            const current = items.indexOf(document.activeElement);
            const next = current < 0 ? (step > 0 ? 0 : items.length - 1) : (current + step + items.length) % items.length;
            items[next]?.focus();
        }
    }

    class PtMovableDialog {
        constructor(element) {
            this.element = element;
            this.handle = element.querySelector(".pt-dialog-title");
            this.x = 0;
            this.y = 0;
            this.start = null;
            for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) {
                this.handle.addEventListener(type, this);
            }
        }

        handleEvent(event) {
            if (event.type === "pointerdown" && event.button === 0) {
                const rect = this.element.getBoundingClientRect();
                const minTop = document.querySelector(".pt-menubar")?.offsetHeight ?? 0;
                this.start = {
                    x: event.clientX, y: event.clientY, left: this.x, top: this.y,
                    minDx: 80 - rect.right, maxDx: window.innerWidth - 80 - rect.left,
                    minDy: minTop - rect.top, maxDy: window.innerHeight - 20 - rect.top,
                };
                this.handle.setPointerCapture(event.pointerId);
            } else if (event.type === "pointermove" && this.start) {
                const dx = Math.min(Math.max(event.clientX - this.start.x, this.start.minDx), this.start.maxDx);
                const dy = Math.min(Math.max(event.clientY - this.start.y, this.start.minDy), this.start.maxDy);
                this.x = this.start.left + dx;
                this.y = this.start.top + dy;
                this.element.style.translate = `${this.x}px ${this.y}px`;
            } else if (event.type === "pointerup" || event.type === "pointercancel") {
                this.start = null;
            }
        }
    }

    /* Clock control: fields edited with arrows or by typing. */
    class PtDateControl {
        static labels = { day: "Day", month: "Month", year: "Year", hour: "Hour", minute: "Minute", second: "Second" };

        constructor(element) {
            this.element = element;
            this.readonly = element.dataset.readonly !== undefined;
            this.value = this.parse(element.dataset.value);
            this.build();
            this.parts = [...element.querySelectorAll("[data-part]")];
            this.current = this.parts[0];
            this.typed = "";
            for (const part of this.parts) {
                part.setAttribute("role", "spinbutton");
                part.setAttribute("aria-label", PtDateControl.labels[part.dataset.part]);
                part.setAttribute("aria-readonly", String(this.readonly));
                part.tabIndex = this.readonly ? -1 : 0;
                part.addEventListener("focus", () => {
                    this.current = part;
                    this.typed = "";
                });
                part.addEventListener("pointerdown", () => {
                    if (!this.readonly) part.focus();
                });
                part.addEventListener("keydown", (event) => this.onKey(event));
            }
            for (const [name, delta] of [["up", 1], ["down", -1]]) {
                const button = element.querySelector(`[data-step='${name}']`);
                button.disabled = this.readonly;
                PtRepeat.bind(button, () => this.step(delta));
            }
            this.render();
        }

        // data-value="2026-12-03"
        parse(text) {
            const [year, month, day] = (text ?? "").split("-").map(Number);
            return year ? new Date(year, month - 1, day) : new Date();
        }

        get names() {
            return ["day", "month", "year"];
        }

        get separator() {
            return "/";
        }

        build() {
            if (this.element.querySelector("[data-part]")) return;
            const field = document.createElement("span");
            field.className = "pt-date-field";
            this.names.forEach((name, index) => {
                if (index) field.append(this.separator);
                const part = document.createElement("span");
                part.dataset.part = name;
                field.append(part);
            });
            this.element.append(field, PtStepper.createArrows());
        }

        size(part) {
            return part === "year" ? 4 : 2;
        }

        onKey(event) {
            // combinations are menu shortcuts, not field values
            if (this.readonly || event.altKey || event.ctrlKey || event.metaKey) return;
            const index = this.parts.indexOf(this.current);
            if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                this.step(event.key === "ArrowUp" ? 1 : -1);
            } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                const next = index + (event.key === "ArrowRight" ? 1 : -1);
                this.parts[(next + this.parts.length) % this.parts.length].focus();
            } else if (/^[0-9]$/.test(event.key)) {
                const name = this.current.dataset.part;
                const size = this.size(name);
                this.typed = (this.typed + event.key).slice(-size);
                // the year only applies when complete; day and month do not accept zero
                const number = Number(this.typed);
                const valid = size === 4 ? this.typed.length === 4 : number > 0 || name === "hour" || name === "minute" || name === "second";
                if (valid) this.set(name, number);
                else this.current.textContent = this.typed;
            } else {
                return;
            }
            event.preventDefault();
        }

        step(delta) {
            const part = this.current.dataset.part;
            const { value } = this;
            if (part === "day") {
                const days = new Date(value.getFullYear(), value.getMonth() + 1, 0).getDate();
                this.set(part, ((value.getDate() - 1 + delta + days) % days) + 1);
            } else if (part === "month") {
                this.set(part, ((value.getMonth() + delta + 12) % 12) + 1);
            } else {
                this.set(part, value.getFullYear() + delta);
            }
            this.typed = "";
        }

        set(part, number) {
            let day = this.value.getDate();
            let month = this.value.getMonth();
            let year = this.value.getFullYear();
            if (part === "day") day = number;
            else if (part === "month") month = Math.min(number, 12) - 1;
            else year = number;
            day = Math.min(day, new Date(year, month + 1, 0).getDate());
            this.value.setFullYear(year, month, day);
            this.changed();
        }

        changed() {
            this.render();
            this.element.dispatchEvent(new CustomEvent("pt-change", { bubbles: true, detail: new Date(this.value) }));
        }

        format(name) {
            return String({ day: this.value.getDate(), month: this.value.getMonth() + 1, year: this.value.getFullYear() }[name]);
        }

        render() {
            for (const part of this.parts) {
                part.textContent = this.format(part.dataset.part);
                part.setAttribute("aria-valuenow", Number(part.textContent));
            }
        }
    }

    class PtTimeControl extends PtDateControl {
        // data-value="13:45:00"
        parse(text) {
            const date = new Date();
            const [hour, minute, second] = (text ?? "").split(":").map(Number);
            if (text) date.setHours(hour, minute || 0, second || 0, 0);
            return date;
        }

        get names() {
            return ["hour", "minute", "second"];
        }

        get separator() {
            return ":";
        }

        size() {
            return 2;
        }

        step(delta) {
            const part = this.current.dataset.part;
            const limit = part === "hour" ? 24 : 60;
            this.set(part, (Number(this.format(part)) + delta + limit) % limit);
            this.typed = "";
        }

        set(part, number) {
            if (part === "hour") this.value.setHours(Math.min(number, 23));
            else if (part === "minute") this.value.setMinutes(Math.min(number, 59));
            else this.value.setSeconds(Math.min(number, 59));
            this.changed();
        }

        format(name) {
            const number = { hour: this.value.getHours(), minute: this.value.getMinutes(), second: this.value.getSeconds() }[name];
            return String(number).padStart(2, "0");
        }
    }

    // single-selection groups (palettes) and picture frames
    class PtChoiceGroup {
        constructor(element) {
            const buttons = [...element.querySelectorAll("button")];
            if (!buttons.some((button) => button.hasAttribute("aria-pressed"))) buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === 0)));
            for (const button of buttons) {
                button.addEventListener("click", () => {
                    for (const other of buttons) other.setAttribute("aria-pressed", String(other === button));
                });
            }
        }
    }

    class PtScrollbar {
        static line = 16;

        constructor(view, vertical) {
            this.view = view;
            this.vertical = vertical;
            this.drag = null;
            this.timer = null;

            this.element = document.createElement("div");
            this.element.className = `pt-scrollbar ${vertical ? "is-vertical" : "is-horizontal"}`;
            this.element.setAttribute("aria-hidden", "true");
            this.back = this.createButton(-1);
            this.track = document.createElement("div");
            this.track.className = "pt-track";
            this.thumb = document.createElement("div");
            this.thumb.className = "pt-thumb";
            this.track.append(this.thumb);
            this.element.append(this.back, this.track, this.createButton(1));

            for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) {
                this.track.addEventListener(type, this);
            }
        }

        createButton(direction) {
            const button = document.createElement("button");
            button.type = "button";
            button.tabIndex = -1;
            button.dataset.dir = direction;
            button.addEventListener("pointerdown", (event) => {
                if (event.button !== 0) return;
                event.preventDefault();
                button.setPointerCapture(event.pointerId);
                this.scrollBy(direction * PtScrollbar.line);
                // while the arrow is held down, it repeats
                this.timer = setTimeout(() => {
                    this.timer = setInterval(() => this.scrollBy(direction * PtScrollbar.line), 50);
                }, 300);
            });
            for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
                button.addEventListener(type, () => {
                    clearTimeout(this.timer);
                    clearInterval(this.timer);
                });
            }
            return button;
        }

        get range() {
            return this.vertical ? this.view.scrollHeight - this.view.clientHeight : this.view.scrollWidth - this.view.clientWidth;
        }

        get travel() {
            return Math.max(0, this.vertical ? this.track.clientHeight - 15 : this.track.clientWidth - 15);
        }

        get position() {
            return this.vertical ? this.view.scrollTop : this.view.scrollLeft;
        }

        set position(value) {
            if (this.vertical) this.view.scrollTop = value;
            else this.view.scrollLeft = value;
        }

        scrollBy(delta) {
            this.position += delta;
        }

        handleEvent(event) {
            const pointer = this.vertical ? event.clientY : event.clientX;
            if (event.type === "pointerdown" && event.button === 0 && this.range > 0) {
                event.preventDefault();
                if (event.target === this.thumb) {
                    this.drag = { pointer, position: this.position };
                    this.track.setPointerCapture(event.pointerId);
                } else {
                    // click on the track: advance one page
                    const rect = this.thumb.getBoundingClientRect();
                    const before = pointer < (this.vertical ? rect.top : rect.left);
                    const page = this.vertical ? this.view.clientHeight : this.view.clientWidth;
                    this.scrollBy((before ? -1 : 1) * Math.max(PtScrollbar.line, page - PtScrollbar.line));
                }
            } else if (event.type === "pointermove" && this.drag && this.travel) {
                this.position = this.drag.position + (pointer - this.drag.pointer) * this.range / this.travel;
            } else if (event.type === "pointerup" || event.type === "pointercancel") {
                this.drag = null;
            }
        }

        update() {
            const range = this.range;
            this.element.classList.toggle("is-disabled", range <= 0);
            const offset = range > 0 ? Math.round(this.position / range * this.travel) : 0;
            this.thumb.style.transform = this.vertical ? `translateY(${offset}px)` : `translateX(${offset}px)`;
        }
    }

    class PtScroller {
        constructor(element) {
            const view = element.firstElementChild;
            const placard = element.querySelector(":scope > .pt-placard");
            const mode = element.dataset.scroll;
            view.classList.add("pt-viewport");
            this.bars = [];
            if (mode !== "x") this.bars.push(new PtScrollbar(view, true));
            if (mode !== "y") this.bars.push(new PtScrollbar(view, false));
            for (const bar of this.bars) element.append(bar.element);
            if (placard) this.bars.at(-1).element.prepend(placard);
            if (mode === "both") {
                const corner = document.createElement("div");
                corner.className = "pt-corner";
                element.append(corner);
            }

            view.addEventListener("scroll", () => this.update());
            view.addEventListener("input", () => this.update());
            const observer = new ResizeObserver(() => this.update());
            observer.observe(view);
            for (const child of view.children) observer.observe(child);
            document.fonts.ready.then(() => this.update());
        }

        update() {
            for (const bar of this.bars) bar.update();
        }
    }

    /* Menu shortcuts: data-key (Alt+key) or data-shortcut="Control+Shift+KeyK". */
    class PtShortcuts {
        static glyphs = { Control: "⌃", Alt: "⌥", Shift: "⇧", Meta: "⌘" };

        constructor() {
            document.addEventListener("keydown", this);
        }

        // visible text of a combination: "Meta+KeyE" is shown as ⌘E
        static label(combo) {
            return combo.split("+").map((part) => PtShortcuts.glyphs[part] ?? part.replace(/^(Key|Digit)/, "")).join("");
        }

        static combo(event) {
            const keys = [["ctrlKey", "Control"], ["altKey", "Alt"], ["shiftKey", "Shift"], ["metaKey", "Meta"]]
                .filter(([flag]) => event[flag]).map(([, name]) => name);
            return [...keys, event.code].join("+");
        }

        // fills in the <kbd> of elements that declare data-shortcut
        static decorate(element) {
            let hint = element.querySelector(":scope > kbd");
            if (!hint) {
                hint = document.createElement("kbd");
                element.append(hint);
            }
            hint.textContent = PtShortcuts.label(element.dataset.shortcut);
        }

        handleEvent(event) {
            if (event.defaultPrevented || document.querySelector("dialog[open]")) return;
            let item = document.querySelector(`[data-shortcut="${PtShortcuts.combo(event)}"]:not(:disabled)`);
            // AltGr arrives as Ctrl+Alt, so Ctrl is discarded
            if (!item && event.altKey && !event.ctrlKey && !event.metaKey) item = document.querySelector(`[data-key="${event.code}"]:not(:disabled)`);
            if (!item) return;
            event.preventDefault();
            for (const menu of PtMenu.all) menu.setOpen(false);
            item.dispatchEvent(new CustomEvent("pt-select", { bubbles: true, detail: item.dataset.action }));
        }
    }

    class PtBalloons {
        constructor() {
            this.enabled = false;
            this.balloon = document.createElement("div");
            this.balloon.className = "pt-balloon";
            this.balloon.setAttribute("role", "tooltip");
            this.balloon.hidden = true;
            document.body.append(this.balloon);
            document.addEventListener("pointerover", this);
            document.addEventListener("pointerdown", this);
            document.addEventListener("keydown", this);
            document.addEventListener("pt-context-command", this);
            this.pinned = false;
        }

        toggle() {
            this.pinned = false;
            this.enabled = !this.enabled;
            this.balloon.hidden = true;
            return this.enabled;
        }

        handleEvent(event) {
            if (event.type === "pt-context-command") {
                if (event.detail !== "help" || !event.target.dataset.help) return;
                // the requested balloon stays until the next click or Escape
                this.pinned = true;
                this.show(event.target);
                return;
            }
            if (event.type === "keydown" && event.key !== "Escape") return;
            if (event.type === "pointerover" && this.pinned) return;
            this.pinned = false;
            const target = event.type === "pointerover" ? event.target.closest("[data-help]") : null;
            if (this.enabled && target) this.show(target);
            else this.balloon.hidden = true;
        }

        show(target) {
            this.balloon.hidden = false;
            this.balloon.textContent = target.dataset.help;
            const rect = target.getBoundingClientRect();
            const x = Math.min(rect.left + 12, window.innerWidth - this.balloon.offsetWidth - 4);
            const below = rect.bottom + 6;
            const fits = below + this.balloon.offsetHeight < window.innerHeight;
            this.balloon.style.left = `${Math.max(4, x)}px`;
            this.balloon.style.top = `${fits ? below : rect.top - this.balloon.offsetHeight - 6}px`;
        }
    }

    /* Bevel buttons that behave like checkboxes. */
    class PtToggleGroup {
        constructor(element) {
            for (const button of element.querySelectorAll("button")) {
                if (!button.hasAttribute("aria-pressed")) button.setAttribute("aria-pressed", "false");
                // from the mixed state, the first click turns it on
                button.addEventListener("click", () => {
                    button.setAttribute("aria-pressed", String(button.getAttribute("aria-pressed") !== "true"));
                });
            }
        }
    }

    /* Mixed state: data-mixed on checkboxes and radios. */
    class PtMixed {
        constructor(element) {
            if (element.type === "checkbox") element.indeterminate = true;
            element.addEventListener("change", () => element.removeAttribute("data-mixed"));
            if (element.type !== "radio") return;
            document.addEventListener("change", (event) => {
                if (event.target.type === "radio" && event.target.name === element.name) element.removeAttribute("data-mixed");
            });
        }
    }

    /* Slider with ghost indicator (figure 2-17 of the manual): the value changes on release. */
    class PtSlider {
        constructor(input) {
            this.input = input;
            this.vertical = input.classList.contains("is-vertical");
            // data-live updates while dragging; data-ghost="false" removes the ghost
            this.ghosting = input.dataset.ghost !== "false" && input.dataset.live === undefined;
            this.live = !this.ghosting;
            this.drag = false;
            this.wrap = document.createElement("span");
            this.wrap.className = `pt-slider-wrap${this.vertical ? " is-vertical" : ""}`;
            input.before(this.wrap);
            this.wrap.append(input);
            // the width written on the control moves to its wrapper
            if (!this.vertical && input.style.width) {
                this.wrap.style.width = input.style.width;
                input.style.width = "100%";
            }
            this.ghost = document.createElement("span");
            this.ghost.className = `pt-ghost${input.classList.contains("is-plain") ? " is-plain" : ""}${input.classList.contains("is-up") ? " is-up" : ""}`;
            this.ghost.hidden = true;
            this.wrap.append(this.ghost);
            for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) {
                this.wrap.addEventListener(type, this);
            }
        }

        ratio(event) {
            const rect = this.input.getBoundingClientRect();
            const offset = this.vertical ? rect.bottom - event.clientY : event.clientX - rect.left;
            const length = (this.vertical ? rect.height : rect.width) - 15;
            return Math.min(1, Math.max(0, (offset - 7.5) / length));
        }

        apply(ratio, type) {
            const min = Number(this.input.min || 0);
            const max = Number(this.input.max || 100);
            this.input.value = min + ratio * (max - min);
            this.input.dispatchEvent(new Event(type, { bubbles: true }));
        }

        move(event) {
            const ratio = this.ratio(event);
            if (this.ghosting) {
                this.ghost.hidden = false;
                const length = this.vertical ? this.wrap.offsetHeight : this.input.offsetWidth;
                const position = `${ratio * (length - 15)}px`;
                if (this.vertical) this.ghost.style.bottom = position;
                else this.ghost.style.left = `calc(${this.input.offsetLeft}px + ${position})`;
            }
            if (this.live) this.apply(ratio, "input");
        }

        handleEvent(event) {
            if (this.input.disabled) return;
            if (event.type === "pointerdown" && event.button === 0) {
                event.preventDefault();
                this.input.focus({ focusVisible: false });
                this.wrap.setPointerCapture(event.pointerId);
                this.drag = true;
                this.move(event);
            } else if (event.type === "pointermove" && this.drag) {
                this.move(event);
            } else if (this.drag && (event.type === "pointerup" || event.type === "pointercancel")) {
                this.drag = false;
                this.ghost.hidden = true;
                if (event.type === "pointercancel") return;
                this.apply(this.ratio(event), "input");
                this.input.dispatchEvent(new Event("change", { bubbles: true }));
            }
        }
    }

    /* Group boxes with a checkbox as title. */
    class PtGroup {
        constructor(fieldset) {
            const check = fieldset.querySelector(":scope > legend input[type='checkbox']");
            if (!check) return;
            // a disabled fieldset does not disable what is in its legend
            fieldset.disabled = !check.checked;
            check.addEventListener("change", () => { fieldset.disabled = !check.checked; });
        }
    }

    /* Selectable list: arrows, Home, End and type-to-select. */
    class PtListbox {
        constructor(element) {
            this.element = element;
            this.typed = "";
            this.last = 0;
            const plain = element.matches(".pt-listbox");
            const targets = plain ? [element] : [element.querySelector("tbody"), element.querySelector(".pt-files")];
            for (const target of targets) {
                if (!target) continue;
                target.tabIndex = 0;
                target.addEventListener("keydown", (event) => this.onKey(event));
            }
            if (!plain) return;
            element.setAttribute("role", "listbox");
            for (const item of element.children) item.setAttribute("role", "option");
            element.addEventListener("click", (event) => {
                const item = this.items.find((other) => other.contains(event.target));
                if (item) this.select(item);
            });
            this.mark(this.items.find((item) => item.getAttribute("aria-selected") === "true") ?? this.items[0]);
        }

        get items() {
            if (this.element.matches(".pt-listbox")) return [...this.element.children];
            const grid = this.element.querySelector(".pt-files");
            if (grid && !grid.hidden) return [...grid.children];
            return [...this.element.querySelector("tbody").rows];
        }

        mark(selected) {
            for (const item of this.items) {
                item.classList.toggle("is-selected", item === selected);
                if (this.element.matches(".pt-listbox")) item.setAttribute("aria-selected", String(item === selected));
            }
        }

        select(item) {
            this.mark(item);
            item.scrollIntoView({ block: "nearest", inline: "nearest" });
            this.element.dispatchEvent(new CustomEvent("pt-change", { bubbles: true, detail: item.dataset.pane ?? item.textContent.trim() }));
        }

        onKey(event) {
            const items = this.items;
            const current = items.findIndex((item) => item.classList.contains("is-selected"));
            let next = null;
            if (event.key === "ArrowDown" || event.key === "ArrowRight") next = Math.min(current + 1, items.length - 1);
            else if (event.key === "ArrowUp" || event.key === "ArrowLeft") next = Math.max(current - 1, 0);
            else if (event.key === "Home") next = 0;
            else if (event.key === "End") next = items.length - 1;
            else if (event.key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) {
                // letters typed in a row form the prefix being searched
                this.typed = event.timeStamp - this.last < 1000 ? this.typed + event.key : event.key;
                this.last = event.timeStamp;
                const prefix = this.typed.toLocaleLowerCase();
                next = items.findIndex((item) => item.textContent.trim().toLocaleLowerCase().startsWith(prefix));
            }
            if (next === null || next < 0) return;
            event.preventDefault();
            this.select(items[next]);
        }
    }

    /* Switches sections with a pop-up menu, a list or a button group. */
    class PtPaneSwitch {
        constructor(element) {
            this.element = element;
            this.target = document.getElementById(element.dataset.ptPanes);
            if (!this.target) return;
            element.addEventListener("pt-select", () => this.show(this.chosen()));
            element.addEventListener("pt-change", () => this.show(this.chosen()));
            element.addEventListener("click", () => this.show(this.chosen()));
            this.show(this.chosen());
        }

        chosen() {
            const item = this.element.querySelector("[data-pane][aria-checked='true'], [data-pane][aria-selected='true'], [data-pane][aria-pressed='true']");
            return (item ?? this.element.querySelector("[data-pane]"))?.dataset.pane;
        }

        show(name) {
            for (const pane of this.target.querySelectorAll(":scope > [data-pane]")) pane.hidden = pane.dataset.pane !== name;
        }
    }

    /* Declarative commands: data-pt-open, data-pt-toggle and data-action on menus. */
    class PtCommands {
        constructor(balloons) {
            this.balloons = balloons;
            document.addEventListener("click", this);
            document.addEventListener("pt-select", this);
        }

        handleEvent(event) {
            if (event.type === "click") {
                const opener = event.target.closest("[data-pt-open]");
                if (opener) Platinum.open(opener.dataset.ptOpen, opener);
                const toggler = event.target.closest("[data-pt-toggle]");
                if (toggler) this.toggle(toggler);
                const accent = event.target.closest("[data-set-accent]");
                if (accent) document.documentElement.dataset.ptAccent = accent.dataset.setAccent;
                const highlight = event.target.closest("[data-set-highlight]");
                if (highlight) document.documentElement.dataset.ptHighlight = highlight.dataset.setHighlight;
            } else if (event.detail === "balloons") {
                const state = String(this.balloons.toggle());
                for (const item of document.querySelectorAll("[data-action='balloons'][aria-checked]")) item.setAttribute("aria-checked", state);
            } else if (!event.target.matches(".pt-popup")) {
                Platinum.open(event.detail);
            }
        }

        // data-label-alt toggles the label, e.g. "Show…" and "Hide…"
        toggle(button) {
            const target = document.getElementById(button.dataset.ptToggle);
            if (!target) return;
            target.toggleAttribute("hidden");
            if (button.dataset.labelAlt === undefined) return;
            [button.textContent, button.dataset.labelAlt] = [button.dataset.labelAlt, button.textContent];
        }
    }

    /* System sounds: off unless <html> has data-pt-sound. */
    class PtSound {
        static context = null;

        static play(frequency) {
            if (document.documentElement.dataset.ptSound === undefined || !window.AudioContext) return;
            PtSound.context ??= new AudioContext();
            const { context } = PtSound;
            const tone = context.createOscillator();
            const gain = context.createGain();
            tone.type = "triangle";
            tone.frequency.value = frequency;
            gain.gain.setValueAtTime(0.08, context.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.12);
            tone.connect(gain).connect(context.destination);
            tone.start();
            tone.stop(context.currentTime + 0.12);
        }
    }

    /* Menus taller than the screen: triangles that scroll when the pointer hovers. */
    class PtMenuScroll {
        static instances = new WeakMap();

        static fit(list) {
            // submenus would be clipped, so those menus do not scroll
            if (list.querySelector(".pt-submenu")) return;
            let scroll = PtMenuScroll.instances.get(list);
            const top = list.getBoundingClientRect().top;
            const room = window.innerHeight - 4 - Math.max(0, Math.min(top, 24));
            if (!scroll && list.scrollHeight <= room) return;
            if (!scroll) {
                scroll = new PtMenuScroll(list);
                PtMenuScroll.instances.set(list, scroll);
            }
            scroll.resize(room);
        }

        constructor(list) {
            this.list = list;
            this.timer = null;
            this.before = this.createArrow("is-before", "▲", -16);
            this.after = this.createArrow("is-after", "▼", 16);
            list.prepend(this.before);
            list.append(this.after);
            list.addEventListener("scroll", () => this.update());
        }

        createArrow(name, text, step) {
            const arrow = document.createElement("li");
            arrow.className = `pt-menu-more ${name}`;
            arrow.setAttribute("aria-hidden", "true");
            arrow.textContent = text;
            arrow.addEventListener("pointerenter", () => {
                this.timer = setInterval(() => { this.list.scrollTop += step; }, 60);
            });
            arrow.addEventListener("pointerleave", () => clearInterval(this.timer));
            return arrow;
        }

        resize(room) {
            clearInterval(this.timer);
            this.list.classList.remove("is-long");
            this.list.style.maxHeight = "";
            this.before.hidden = this.after.hidden = true;
            if (this.list.scrollHeight <= room) return;
            this.list.classList.add("is-long");
            this.list.style.maxHeight = `${room}px`;
            const top = this.list.getBoundingClientRect().top;
            if (top + room > window.innerHeight) this.list.style.top = `${(parseFloat(this.list.style.top) || 0) - (top + room - window.innerHeight + 2)}px`;
            this.list.scrollTop = 0;
            this.update();
        }

        update() {
            if (!this.list.classList.contains("is-long")) return;
            this.before.hidden = this.list.scrollTop <= 0;
            this.after.hidden = this.list.scrollTop + this.list.clientHeight >= this.list.scrollHeight - 1;
        }
    }

    /* List view with expandable folders: rows with data-level and data-folder. */
    class PtOutline {
        constructor(table) {
            this.table = table;
            for (const row of this.rows) {
                const cell = row.cells[0];
                const level = Number(row.dataset.level || 0);
                const mark = document.createElement(row.dataset.folder === undefined ? "span" : "button");
                if (mark.tagName === "BUTTON") {
                    mark.type = "button";
                    mark.className = "pt-outline-toggle";
                    mark.setAttribute("aria-label", "Expand");
                    mark.setAttribute("aria-expanded", String(row.dataset.folder === "open"));
                    mark.addEventListener("click", (event) => {
                        event.stopPropagation();
                        this.toggle(row);
                    });
                } else {
                    mark.className = "pt-outline-space";
                }
                mark.style.marginLeft = `${level * 17}px`;
                cell.prepend(mark);
            }
            table.addEventListener("keydown", this);
            this.update();
        }

        get rows() {
            return [...this.table.tBodies[0].rows];
        }

        toggle(row, open) {
            const mark = row.querySelector(".pt-outline-toggle");
            if (!mark) return;
            mark.setAttribute("aria-expanded", String(open ?? mark.getAttribute("aria-expanded") !== "true"));
            this.update();
        }

        // a row is visible if all the folders that contain it are open
        update() {
            const open = [true];
            for (const row of this.rows) {
                const level = Number(row.dataset.level || 0);
                row.hidden = !open[level];
                const mark = row.querySelector(".pt-outline-toggle");
                open[level + 1] = !row.hidden && mark?.getAttribute("aria-expanded") === "true";
            }
        }

        // Command (or Ctrl) with right or left arrow opens or closes the chosen folder
        handleEvent(event) {
            if (!(event.metaKey || event.ctrlKey) || (event.key !== "ArrowRight" && event.key !== "ArrowLeft")) return;
            const row = this.table.querySelector("tr.is-selected");
            if (!row) return;
            event.preventDefault();
            event.stopPropagation();
            this.toggle(row, event.key === "ArrowRight");
        }
    }

    /* Bevel button that opens a slider (figure 2-16). */
    class PtBevelSlider {
        constructor(element) {
            this.button = element.querySelector(":scope > button");
            this.popover = element.querySelector(":scope > .pt-popover");
            if (!this.popover) {
                this.popover = document.createElement("span");
                this.popover.className = "pt-popover";
                // the slider may already be wrapped
                this.popover.append(element.querySelector(":scope > input, :scope > .pt-slider-wrap"));
                element.append(this.popover);
            }
            this.popover.hidden = true;
            this.button.setAttribute("aria-expanded", "false");
            this.button.addEventListener("click", () => this.setOpen(this.popover.hidden));
            element.addEventListener("keydown", (event) => {
                if (event.key !== "Escape") return;
                this.setOpen(false);
                this.button.focus();
            });
            document.addEventListener("pointerdown", (event) => {
                if (!element.contains(event.target)) this.setOpen(false);
            });
        }

        setOpen(open) {
            this.popover.hidden = !open;
            this.button.setAttribute("aria-expanded", String(open));
            if (!open) return;
            this.popover.style.left = "0px";
            this.popover.style.top = "0px";
            const origin = this.popover.getBoundingClientRect();
            const anchor = this.button.getBoundingClientRect();
            const above = anchor.top - origin.height - 2;
            this.popover.style.left = `${anchor.left - origin.left}px`;
            this.popover.style.top = `${(above >= 0 ? above : anchor.bottom + 2) - origin.top}px`;
        }
    }

    /* Picture frames as drop targets: they accept draggable elements with data-kind. */
    class PtDropWell {
        static dragged = null;
        static listening = false;

        constructor(element) {
            this.element = element;
            if (!PtDropWell.listening) {
                PtDropWell.listening = true;
                document.addEventListener("dragstart", (event) => {
                    PtDropWell.dragged = event.target.closest?.("[data-kind]") ?? null;
                    if (PtDropWell.dragged) event.dataTransfer.setData("text/plain", PtDropWell.dragged.dataset.kind);
                });
                document.addEventListener("dragend", () => { PtDropWell.dragged = null; });
            }
            for (const type of ["dragover", "dragleave", "drop"]) element.addEventListener(type, this);
        }

        handleEvent(event) {
            const source = PtDropWell.dragged;
            if (event.type === "dragleave" || !source) {
                this.element.classList.remove("is-over");
                return;
            }
            event.preventDefault();
            this.element.classList.toggle("is-over", event.type === "dragover");
            if (event.type !== "drop") return;
            this.element.dataset.kind = source.dataset.kind;
            this.element.dispatchEvent(new CustomEvent("pt-change", { bubbles: true, detail: source.dataset.kind }));
        }
    }

    /* Control strip: the tab collapses and expands it. */
    class PtControlStrip {
        constructor(element) {
            this.element = element;
            this.modules = [...element.children];
            this.first = 0;
            const parts = [["pt-strip-close", "Close the control strip"], ["pt-strip-arrow", "Previous modules"],
                ["pt-strip-arrow is-right", "Next modules"], ["pt-strip-tab", "Control strip"]].map(([name, label]) => {
                const button = document.createElement("button");
                button.type = "button";
                button.className = `pt-bevel ${name}`;
                button.setAttribute("aria-label", label);
                return button;
            });
            const [close, previous, next, tab] = parts;
            this.parts = parts;
            this.previous = previous;
            this.next = next;
            previous.addEventListener("click", () => this.scroll(-1));
            next.addEventListener("click", () => this.scroll(1));
            tab.setAttribute("aria-expanded", "true");
            for (const button of [close, tab]) {
                button.addEventListener("click", () => {
                    tab.setAttribute("aria-expanded", String(!element.classList.toggle("is-closed")));
                    this.update();
                });
            }
            element.prepend(close, previous);
            element.append(next, tab);
            addEventListener("resize", this);
            this.update();
        }

        handleEvent() {
            this.update();
        }

        scroll(step) {
            this.first += step;
            this.update();
        }

        /* Shows the modules that fit starting from this.first: the limit is data-visible or the window width. */
        update() {
            if (this.element.classList.contains("is-closed")) return;
            for (const module of this.modules) module.hidden = false;
            const widths = this.modules.map((module) => module.offsetWidth);
            const room = document.documentElement.clientWidth - this.parts.reduce((sum, part) => sum + part.offsetWidth, 0);
            const limit = Number(this.element.dataset.visible) || widths.length;
            // last useful position: from it all remaining modules fit (at least one)
            let last = widths.length;
            for (let used = 0; last > 0 && widths.length - last < limit; last -= 1) {
                used += widths[last - 1];
                if (used > room && last < widths.length) break;
            }
            this.first = Math.max(0, Math.min(this.first, last));
            let end = this.first;
            for (let used = 0; end < widths.length && end - this.first < limit; end += 1) {
                used += widths[end];
                if (used > room && end > this.first) break;
            }
            this.modules.forEach((module, index) => { module.hidden = index < this.first || index >= end; });
            this.previous.disabled = this.first === 0;
            this.next.disabled = end === widths.length;
        }
    }

    /* Shortcut the user can redefine (figures 6-8 to 6-11).
       data-value="Meta+KeyE", data-label="Connection", data-for="id of the menu item". */
    class PtShortcutField {
        static all = [];

        constructor(element) {
            this.element = element;
            this.value = element.dataset.value ?? "";
            this.name = element.dataset.label ?? "this control";
            PtShortcutField.all.push(this);
            this.text = document.createElement("span");
            this.text.className = "pt-shortcut-value";
            const button = document.createElement("button");
            button.type = "button";
            button.className = "pt-button";
            button.textContent = "Change…";
            button.addEventListener("click", () => this.ask());
            element.append(this.text, button);
            this.apply(this.value);
        }

        apply(value) {
            this.value = value;
            this.text.textContent = value ? PtShortcuts.label(value) : "None";
            const item = document.getElementById(this.element.dataset.for);
            if (!item || !value) return;
            item.dataset.shortcut = value;
            PtShortcuts.decorate(item);
        }

        createDialog(markup, alert) {
            const dialog = document.createElement("dialog");
            dialog.className = "pt-dialog";
            if (alert) dialog.setAttribute("role", "alertdialog");
            dialog.innerHTML = `<form method="dialog">${markup}</form>`;
            document.body.append(dialog);
            Platinum.init(dialog);
            dialog.addEventListener("close", () => dialog.remove());
            return dialog;
        }

        ask() {
            const dialog = this.createDialog(`<p></p><p class="pt-frame pt-shortcut-feedback" role="status"></p>
                <div class="pt-dialog-actions"><button type="button" class="pt-button" data-cancel>Cancel</button>
                <button type="button" class="pt-button is-default" data-accept>OK</button></div>`);
            dialog.querySelector("p").textContent = `Type the new key combination for ${this.name}.`;
            const feedback = dialog.querySelector(".pt-shortcut-feedback");
            let chosen = this.value;
            feedback.textContent = chosen ? PtShortcuts.label(chosen) : "";
            dialog.querySelector("[data-cancel]").addEventListener("click", () => dialog.close());
            dialog.querySelector("[data-accept]").addEventListener("click", () => {
                dialog.close();
                if (chosen === this.value) return;
                this.apply(chosen);
                this.element.dispatchEvent(new CustomEvent("pt-change", { bubbles: true, detail: chosen }));
            });
            // in capture, before Return or Escape reach the buttons
            dialog.addEventListener("keydown", (event) => {
                if (["Enter", "Escape", "Tab"].includes(event.key) && !event.metaKey && !event.ctrlKey) return;
                if (/^(Control|Shift|Alt|Meta|OS)/.test(event.code)) return;
                event.preventDefault();
                event.stopPropagation();
                const combo = PtShortcuts.combo(event);
                const problem = this.check(event, combo);
                if (problem) {
                    this.warn(problem);
                    return;
                }
                chosen = combo;
                feedback.textContent = PtShortcuts.label(combo);
            }, true);
            dialog.showModal();
        }

        check(event, combo) {
            if (!event.metaKey && !event.ctrlKey && !/^F\d+$/.test(event.code)) return "The combination must include the Command (or Control) key or a function key.";
            const field = PtShortcutField.all.find((other) => other !== this && other.value === combo);
            if (field) return `That combination is already used by ${field.name}.`;
            const item = [...document.querySelectorAll(`[data-shortcut="${combo}"]`)].find((other) => other.id !== this.element.dataset.for);
            if (!item) return "";
            const label = [...item.childNodes].filter((node) => node.nodeName !== "KBD").map((node) => node.textContent).join("").trim();
            return `That combination is already used by “${label}”.`;
        }

        warn(message) {
            const dialog = this.createDialog(`<div class="pt-alert-body"><span class="pt-alert-icon" data-kind="stop"></span><p></p></div>
                <div class="pt-dialog-actions"><button class="pt-button is-default">OK</button></div>`, true);
            dialog.querySelector("p").textContent = message;
            dialog.showModal();
        }
    }

    /* Entry point. Starts by itself when the page loads. */
    class Platinum {
        static components = [
            [".pt-window", PtWindow],
            [".pt-menu, .pt-popup, .pt-bevel-menu", PtMenu],
            [".pt-tabs", PtTabs],
            [".pt-pager", PtPager],
            [".pt-disclosure > summary[data-label-open]", PtDisclosure],
            [".pt-icon", PtIcon],
            [".pt-finder, .pt-table.is-sortable", PtFinder],
            [".pt-stepper", PtStepper],
            [".pt-date", PtDateControl],
            [".pt-time", PtTimeControl],
            [".pt-clock", PtClock],
            [".pt-switcher", PtSwitcher],
            [".pt-dialog", PtDialog],
            [".pt-dialog.is-movable", PtMovableDialog],
            [".pt-palette, .pt-wells, .pt-segmented", PtChoiceGroup],
            [".pt-toggles", PtToggleGroup],
            [".pt-check[data-mixed], .pt-radio[data-mixed]", PtMixed],
            [".pt-slider", PtSlider],
            ["fieldset.pt-group", PtGroup],
            [".pt-listbox, .pt-finder, .pt-table.is-selectable", PtListbox],
            ["[data-pt-panes]", PtPaneSwitch],
            [".pt-scroller", PtScroller],
            [".pt-table.is-outline", PtOutline],
            [".pt-bevel-slider", PtBevelSlider],
            [".pt-well[data-drop]", PtDropWell],
            [".pt-controlstrip", PtControlStrip],
            [".pt-shortcut", PtShortcutField],
        ];
        static instances = new WeakMap();
        static started = false;

        // it can be called again after inserting new markup
        static init(root = document) {
            for (const item of root.querySelectorAll("[data-shortcut]")) PtShortcuts.decorate(item);
            for (const [selector, Component] of Platinum.components) {
                const found = [...root.querySelectorAll(selector)];
                if (root instanceof Element && root.matches(selector)) found.unshift(root);
                for (const element of found) {
                    const made = Platinum.instances.get(element) ?? new Map();
                    if (made.has(Component)) continue;
                    made.set(Component, new Component(element));
                    Platinum.instances.set(element, made);
                }
            }
        }

        // opens a dialog or shows a window by its id
        static open(id, origin) {
            const target = id ? document.getElementById(id) : null;
            if (target instanceof HTMLDialogElement) {
                if (!target.open) target.showModal();
            } else if (target) {
                PtWindow.all.find((win) => win.element === target)?.show(origin);
            }
        }

        static start() {
            if (Platinum.started) return;
            Platinum.started = true;
            new PtContextMenu();
            new PtShortcuts();
            new PtCommands(new PtBalloons());
            PtZoomRects.track();
            Platinum.init();
            PtWindow.all.find((win) => win.floating && !win.utility && !win.element.hidden)?.activate();
        }
    }

    globalThis.Platinum = Platinum;
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => Platinum.start());
    else Platinum.start();
}
