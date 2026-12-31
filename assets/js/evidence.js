/* LAPD evidence. Gets everything from the Discord bot, which reads what the game server wrote and decides who may see it. */
(() => {
  const LOCAL = location.hostname === "localhost" || location.hostname === "127.0.0.1";
  const API = (LOCAL ? "http://localhost:8213" : "https://apply.the213.org") + "/apply";
  const $ = (id) => document.getElementById(id);
  const main = $("main"), nav = $("nav"), who = $("who");
  let S = null, find = "";

  const el = (tag, props, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === "class") e.className = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat(3)) if (kid !== null && kid !== undefined && kid !== false) e.append(kid);
    return e;
  };
  const clock = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", month: "2-digit", day: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const time = (t) => (t ? clock.format(new Date(t * 1000)).replace(",", "") : "");

  const KIND = { blood: "Blood swab", cheek: "Cheek swab", body: "Swab from a body" };
  const STATUS = { scene: ["At the scene"], bagged: ["Sealed"], lab: ["At the lab", "wait"], done: ["Result", "ok"] };
  const tag = (e) => { const [text, kind] = STATUS[e.status] || [e.status]; return el("span", { class: "tag" + (kind ? ` tag-${kind}` : "") }, text); };
  const marker = (e) => e.n && el("span", { class: "no", title: `Marker ${e.n}` }, e.n);
  const SEX = { M: "male", F: "female" };
  const result = (e) => (!e.result ? null : e.kind === "cheek" ? `DNA profile of ${e.result.name || "this person"} is on file`
    : e.result.name ? `Matches ${e.result.name}` : `No match on file, unknown ${SEX[e.result.sex] || "person"}`);
  const picture = (e) => {
    const box = el("div", { class: "shot" }, e.photo ? "" : "No photo");
    if (e.photo) {
      const img = el("img", { src: `${API}/portal/evidence-photo?no=${e.no}&v=${e.photo}`, alt: `Photo of ${e.no}`, loading: "lazy" });
      img.addEventListener("error", () => { img.remove(); box.prepend("No photo"); });
      box.append(img);
    }
    return box;
  };

  // ---------- pages ----------

  const PAGES = [["", "All", () => true], ["lab", "At the lab", (e) => e.status === "lab"], ["results", "Results", (e) => e.status === "done"]];

  const text = (e) => [e.no, e.n && `marker ${e.n}`, KIND[e.kind], e.place, e.by, e.serial, e.inc, e.call, e.name, result(e), e.result?.same.join(" ")].filter(Boolean).join(" ").toLowerCase();
  function list(page) {
    const words = find.toLowerCase().split(/\s+/).filter(Boolean);
    const some = S.evidence.filter((e) => page[2](e) && words.every((w) => text(e).includes(w)));
    main.replaceChildren(some.length ? el("div", { class: "grid" }, some.map((e) => {
      const p = picture(e);
      if (e.n) p.append(marker(e));
      return el("a", { class: "card", href: `#${e.no}` }, p, el("div", {}, el("h2", {}, e.no, tag(e)), el("p", {}, e.place || KIND[e.kind]), el("p", {}, `${time(e.at)}, ${e.by}`), e.result && el("p", { class: "found" }, result(e))));
    })) : el("p", { class: "muted" }, find ? "Nothing found." : "No evidence yet."));
  }

  function item(e) {
    const steps = [["Collected", e.at], ["Photographed", e.photo], ["Sealed in a bag", e.bagAt], ["Received by the lab", e.labAt], ["Result", e.doneAt]].filter(([k, t]) => t || k !== "Photographed" || e.status === "scene");
    const shot = picture(e);
    shot.classList.add("big");
    if (e.photo) shot.append(el("a", { href: `${API}/portal/evidence-photo?no=${e.no}&v=${e.photo}`, target: "_blank", rel: "noopener", "aria-label": "Open the photo" }));
    main.replaceChildren(el("a", { class: "back", href: "#" }, "← All evidence"), el("div", { class: "top" }, marker(e), el("h1", {}, e.no), tag(e)),
      el("div", { class: "cols" },
        el("div", {}, el("section", { class: "box" }, el("h2", {}, "Lab result"),
          el("p", { class: e.result ? "result" : "muted" }, e.result ? result(e) : e.status === "lab" ? "At the lab" : "Not sent to the lab"),
          e.result?.same.length > 0 && [el("p", {}, "Same DNA profile"), el("div", { class: "same" }, e.result.same.map((no) => el("a", { href: `#${no}` }, no)))]), shot),
        el("div", {},
          el("section", { class: "box" }, el("h2", {}, KIND[e.kind] || "Swab"), el("dl", { class: "facts" },
            [["Item number", e.no], ["Marker", e.n], ["Incident", e.inc], ["Call", e.call], e.name && ["Person", e.name], ["Place", e.place], ["Officer", e.by], ["Serial number", e.serial]].filter(Boolean)
              .map(([k, v]) => el("div", {}, el("dt", {}, k), el("dd", {}, v || "None"))))),
          el("section", { class: "box" }, el("h2", {}, "Chain of custody"), el("ol", { class: "steps" }, steps.map(([k, t]) => el("li", { class: t ? "done" : null }, k, el("span", {}, time(t)))))))));
  }

  // ---------- before you're in ----------

  const login = (label, kind) => el("a", { class: kind, href: `${API}/login?to=evidence`, onclick: () => { if (location.hash) sessionStorage.setItem("evidence-page", location.hash); } }, label);
  function gate() {
    nav.hidden = true;
    const failed = new URLSearchParams(location.search).get("login");
    const card = (heading, ...kids) => main.replaceChildren(el("section", { class: "gate" }, el("h1", {}, heading), ...kids));
    const other = () => el("p", { class: "gate-other" }, `Logged in as ${S.me.discord}. `, login("Use another account"));
    if (S.step === "login") return card("Officer login", el("p", {}, failed ? "The Discord login didn't work. Try again." : "For LAPD officers only."), login("Log in with Discord", "btn"));
    if (S.step === "refused") return card("No access", el("p", {}, `${S.reason} Evidence is only for LAPD officers.`), other());
    card("No access yet", el("p", {}, "You get in here as soon as you're in the officer portal."), el("a", { class: "btn", href: "https://lapd.the213.org/portal.html" }, "Officer portal"), other());
  }

  function draw() {
    who.replaceChildren(...(S.me?.name ? [el("span", {}, S.me.name), el("button", { class: "link", type: "button", onclick: logout }, "Log out")] : []));
    if (S.step !== "in") return gate();
    const at = decodeURIComponent(location.hash.slice(1)), one = S.evidence.find((e) => e.no === at.toUpperCase());
    const page = PAGES.find((p) => p[0] === at) || PAGES[0];
    if (!nav.children.length) {
      const box = el("input", { type: "search", placeholder: "Number, place, officer or name", "aria-label": "Search evidence" });
      box.addEventListener("input", () => { find = box.value; if (S.evidence.some((e) => `#${e.no}` === location.hash)) location.hash = ""; else list(PAGES.find((p) => `#${p[0]}` === (location.hash || "#")) || PAGES[0]); });
      nav.append(el("span", { style: "display:contents" }), box);
    }
    nav.firstChild.replaceChildren(...PAGES.map((p) => el("a", { href: `#${p[0]}`, "aria-current": !one && p === page ? "page" : null }, p[1], el("i", {}, S.evidence.filter(p[2]).length))));
    nav.hidden = false;
    document.title = `${one ? one.no : "Evidence"} · LAPD · THE 213`;
    if (one) item(one); else list(page);
  }

  async function logout() {
    try { await fetch(`${API}/portal/do`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "logout" }) }); } finally { location.assign("./"); }
  }
  async function load(quiet) {
    try {
      const res = await fetch(`${API}/portal/evidence`, { credentials: "include" }), out = await res.json();
      if (!res.ok) throw new Error(out.error || "Something went wrong. Try again in a few minutes.");
      const same = quiet && JSON.stringify(out) === JSON.stringify(S);
      S = out;
      if (!same) draw();
    } catch (e) {
      if (!quiet) main.replaceChildren(el("p", { class: "muted" }, e instanceof TypeError || e instanceof SyntaxError ? "Couldn't reach our server. Try again in a few minutes." : e.message));
    }
  }
  addEventListener("hashchange", () => { if (S) { draw(); scrollTo(0, 0); } });
  const before = sessionStorage.getItem("evidence-page");
  if (before) { sessionStorage.removeItem("evidence-page"); if (!location.hash) history.replaceState(null, "", before); }
  load();
  setInterval(() => { if (!document.hidden && S?.step === "in") load(true); }, 60e3);
})();
