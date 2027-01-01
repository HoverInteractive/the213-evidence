/* LAPD investigations: case files, what the officers collected, and a lookup. Gets everything from the Discord bot, which reads what the
   game server wrote, keeps the cases and decides who may see and change them. */
(() => {
  const LOCAL = location.hostname === "localhost" || location.hostname === "127.0.0.1";
  const API = (LOCAL ? "http://localhost:8213" : "https://apply.the213.org") + "/apply";
  const $ = (id) => document.getElementById(id);
  const main = $("main"), nav = $("nav"), who = $("who"), toastBox = $("toast");
  let S = null, show = "open", kind = "all";
  let shown = null, title = "", view = null, back = false;   // the page on the screen (its hash), the evidence open over it, and whether somebody goes back to a list
  const pos = {};                                // how far down each page was

  // ---------- helpers ----------

  const el = (tag, props, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === "class") e.className = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (k === "value") e.value = v;
      else if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat(4)) if (kid !== null && kid !== undefined && kid !== false && kid !== "") e.append(kid);
    return e;
  };
  const clock = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", month: "2-digit", day: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const time = (t) => (t ? clock.format(new Date(t * 1000)).replace(",", "") : "");
  const many = (n, one, more) => `${n} ${n === 1 ? one : more || one + "s"}`;

  const KIND = { blood: "Blood swab", cheek: "Cheek swab", body: "Swab from a body", vehicle: "Vehicle", photo: "Photo", casing: "Casings", print: "Lifted fingerprints", hand: "Fingerprints taken", gun: "Gun" };
  const COLOR = { BLK: "BLACK", WHI: "WHITE", SIL: "SILVER", GRY: "GRAY", RED: "RED", BLU: "BLUE", GRN: "GREEN", YEL: "YELLOW", ORG: "ORANGE", BRO: "BROWN", BGE: "BEIGE", PLE: "PURPLE" };
  const STATUS = { scene: ["At the scene"], bagged: ["Sealed"], lab: ["At the lab", "wait"], done: ["Result", "ok"] };
  const CASE = { open: "wait", arrest: "ok", cold: "", closed: "" };
  const tag = (text, kind) => el("span", { class: "tag" + (kind ? ` tag-${kind}` : "") }, text);
  const atLab = (e) => !e.car && !["photo", "hand"].includes(e.kind);
  const stateTag = (e) => atLab(e) && STATUS[e.status] && tag(...STATUS[e.status]);
  const listed = (a) => a.map((x, i) => (i ? x.charAt(0).toLowerCase() + x.slice(1) : x)).join(", ");
  const caseTag = (c) => tag(S.statuses[c.status], CASE[c.status]);
  const marker = (e) => e.n && el("span", { class: "no", title: `Marker ${e.n}` }, e.n);
  const SEX = { M: "male", F: "female" };
  const matched = (e) => [...new Set((e.result?.prints || []).map((p) => p.name).filter(Boolean))];
  const ofGun = (g) => (g.gun ? `fired by the gun in ${g.gun}` : g.same.length ? `same gun as in ${g.same.join(", ")}` : "nothing else from this gun");
  const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const ofPrints = (l, name, one) => (!l.length ? null : name.length ? `${l.length > 1 && l.filter((p) => p.name).length < l.length ? `${l.filter((p) => p.name).length} of ${l.length} prints: ${name.join(", ")}` : `${one} ${name.join(", ")}`}` : "No match on file");
  const result = (e) => (!e.result ? null : e.kind === "casing" ? (e.result.guns.length === 1 ? upper(ofGun(e.result.guns[0])) : `Fired by ${e.result.guns.length} guns`)
    : e.kind === "print" ? ofPrints(e.result.prints, matched(e), "Matches") : e.kind === "gun" ? (e.result.same.length ? `Fired the casings in ${e.result.same.join(", ")}` : "No casings on file") + (matched(e).length ? `, prints of ${matched(e).join(", ")}` : "")
    : e.kind === "cheek" ? `DNA profile of ${e.result.name || "this person"} is on file`
    : e.result.name ? `Matches ${e.result.name}` : `No match on file, unknown ${SEX[e.result.sex] || "person"}`);
  const carName = (v) => [COLOR[v.color] || v.color, v.model].filter(Boolean).join(" ") || "Vehicle";
  const places = (e) => [...new Set(e.prints.flatMap((p) => p.where))];
  const what = (e) => (e.car ? carName(e.car) : e.gun ? `${e.gun.label}, ${e.gun.serial}` : e.kind === "casing" ? `${many(e.count || 1, "casing")}, ${e.cal}` : e.kind === "print" ? [e.from && carName(e.from), listed(places(e))].filter(Boolean).join(": ") : e.kind === "hand" ? e.name : null);
  const headline = (e) => what(e) || KIND[e.kind] || "Evidence";
  const src = (e, i) => `${API}/portal/evidence-photo?no=${e.no}&i=${i || 1}&v=${e.photo}`;
  const look = (text) => `#lookup/${encodeURIComponent(text)}`;
  const link = (text) => el("a", { href: look(text) }, text);
  const piece = (no) => S.evidence.find((e) => e.no === no);
  const caseWith = (e) => S.cases.find((c) => c.items.includes(e.no));
  const nos = (list) => list.map((e) => e.no).join(" ");   // data-list: what the arrows go through
  const box = (heading, extra, ...kids) => el("section", { class: "box" }, el("div", { class: "head" }, el("h2", {}, heading), extra), ...kids);
  const facts = (list) => el("dl", { class: "facts" }, list.filter(Boolean).map(([k, v]) => el("div", {}, el("dt", {}, k), el("dd", {}, v || "None"))));
  const none = (text) => el("p", { class: "muted" }, text);
  const plate = (text) => (text ? el("a", { class: "plate", href: look(text), title: "Look up this plate" }, text) : el("span", { class: "plate plate-none" }, "No plates"));

  function picture(e, i) {
    if (!e.photo && e.kind !== "gun" && e.prints.length) return el("div", { class: "shot card-of" }, e.prints.slice(0, 2).map((x) => fingerprint(x.seed, x.touch)));
    if (!e.photo && e.gun) return el("div", { class: "shot serial-of" }, el("span", {}, e.gun.serial, el("small", {}, e.gun.label)));
    const p = el("div", { class: "shot" }, e.photo ? "" : "No photo");
    if (e.photo) {
      const img = el("img", { src: src(e, i), alt: `Photo of ${e.no}`, loading: "lazy" });
      img.addEventListener("error", () => { img.remove(); p.prepend("No photo"); });
      p.append(img);
    }
    if (!(i > 1) && e.n) p.append(marker(e));
    return p;
  }
  const card = (e, small, at) => el("a", { class: "card", href: `#${e.no}` }, picture(e), el("div", {}, el("h2", {}, e.no, stateTag(e)), what(e) && el("p", { class: "found" }, what(e)),
    el("p", {}, small || e.place === at ? KIND[e.kind] : e.place || KIND[e.kind]), !small && el("p", {}, `${time(e.at)}, ${e.by}`), e.result && el("p", { class: "found" }, result(e))));

  let toastTimer;
  function toast(text, bad) {
    toastBox.textContent = text;
    toastBox.className = "toast" + (bad ? " is-bad" : "");
    if (toastBox.matches(":popover-open")) toastBox.hidePopover();
    toastBox.showPopover();
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastBox.hidePopover(), bad ? 7000 : 3000);
  }
  async function call(path, opts) {
    let res, out;
    try {
      res = await fetch(`${API}/portal/${path}`, { credentials: "include", ...opts });
      out = await res.json();
    } catch { throw new Error("Couldn't reach our server. Try again in a few minutes."); }
    if (!res.ok) throw new Error(out.error || "Something went wrong. Try again in a few minutes.");
    return out;
  }
  async function act(data, button) {
    if (button) button.disabled = true;
    try {
      S = await call("evidence-do", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      if (S.go && location.hash !== `#${S.go}`) { shown = null; location.hash = S.go; } else draw(true);
      return true;
    } catch (e) { toast(e.message, true); return false; } finally { if (button) button.disabled = false; }
  }

  const field = (label, input) => el("label", { class: "field" }, el("span", {}, label), input);
  const input = (name, props) => el("input", { name, type: "text", autocomplete: "off", ...props });
  const area = (name, props) => el("textarea", { name, rows: 5, ...props });
  const select = (name, options, value) => { const s = el("select", { name, required: true }, options.map((o) => el("option", { value: o.value ?? o }, o.label ?? o))); if (value !== undefined) s.value = value; return s; };
  function ask(heading, button, send, ...kids) {
    const d = el("dialog", { class: "dialog" }), b = el("button", { class: "btn", type: "submit" }, button);
    const f = el("form", {}, ...kids, el("div", { class: "form-end" }, b, el("button", { class: "btn btn-plain", type: "button", onclick: () => d.close() }, "Cancel")));
    f.addEventListener("submit", async (e) => { e.preventDefault(); if (await send(Object.fromEntries(new FormData(f)), b)) d.close(); });
    d.append(el("h2", {}, heading), f);
    d.addEventListener("close", () => d.remove());
    document.body.append(d);
    d.showModal();
  }
  const small = (text, onclick) => el("button", { class: "btn btn-small btn-plain", type: "button", onclick: (e) => onclick(e.currentTarget) }, text);
  const word = (text, onclick) => el("button", { class: "text", type: "button", onclick: (e) => onclick(e.currentTarget) }, text);

  // ---------- cases ----------

  const GUESS = [[/459/, "459 PC Burglary from a vehicle"], [/GTA|10851|STOLEN/, "10851 VC Stolen vehicle"], [/211/, "211 PC Robbery"], [/215/, "215 PC Carjacking"], [/187|HOMICIDE/, "187 PC Homicide"], [/SHOT|SHOOT|245|STAB/, "245 PC Assault with a deadly weapon"], [/BODY|DEAD/, "Death investigation"], [/451|ARSON/, "451 PC Arson"]];
  function newCase(items = []) {
    const list = items.map(piece), first = list.at(-1), call = list.map((e) => e.call).find(Boolean) || "";
    const guess = GUESS.find(([rx]) => rx.test(call.toUpperCase()))?.[1] || (list.some((e) => e.car) ? "459 PC Burglary from a vehicle" : S.offenses[0]);
    ask("Open a case", "Open case", (d, b) => act({ action: "open", items, ...d }, b),
      field("Offense", select("type", S.offenses, guess)), field("Place", input("place", { value: first?.place || "", required: true, maxlength: 120 })),
      !list.some((e) => e.inc) && field("Incident number", input("incident", { placeholder: "PD27010100000012", maxlength: 24 })),
      field("What happened", area("summary", { maxlength: 8000 })));
  }

  function casesPage() {
    const loose = new Map();
    for (const e of S.evidence) if (e.scene && !caseWith(e)) loose.set(e.scene, [...(loose.get(e.scene) || []), e]);
    const tabs = [["open", "Open"], ["arrest", "Cleared by arrest"], ["cold", "Cold"], ["closed", "Closed"]], some = S.cases.filter((c) => c.status === show);
    main.replaceChildren(el("div", { class: "title" }, el("h1", {}, "Cases"), el("button", { class: "btn", type: "button", onclick: () => newCase() }, "Open a case")),
      ...(loose.size ? [el("h2", { class: "sec" }, "Not in a case yet"), el("div", { class: "loose" }, [...loose.values()].slice(0, 12).map((list) => {
        const e = list.at(-1), shown = [...list].reverse().sort((a, b) => !!b.photo - !!a.photo).slice(0, 4);
        return el("article", {}, el("div", { class: "strip", "data-list": nos(list) }, shown.map((x) => el("a", { href: `#${x.no}`, "aria-label": x.no }, picture(x)))),
          el("div", { class: "in" }, el("div", {}, el("b", {}, e.place || "Unknown place"), el("small", {}, [time(e.at), many(list.length, "item"), e.call].filter(Boolean).join(", "))), small("Open a case", () => newCase(list.map((x) => x.no)))));
      }))] : []),
      el("div", { class: "tabs" }, tabs.map(([k, label]) => el("button", { type: "button", "aria-pressed": String(k === show), onclick: () => { show = k; casesPage(); } }, `${label} (${S.cases.filter((c) => c.status === k).length})`))),
      some.length ? table(some) : none("No cases here."));
  }
  const table = (list) => el("div", { class: "table-box" }, el("table", { class: "table" }, el("thead", {}, el("tr", {}, ["DR number", "Offense", "Detective", "In the case", "Opened"].map((h) => el("th", {}, h)))),
    el("tbody", {}, list.map((c) => el("tr", { onclick: (e) => { if (!e.target.closest("a")) location.hash = c.id; } }, el("td", {}, el("a", { class: "dr", href: `#${c.id}` }, c.id)), el("td", {}, c.type, el("small", {}, c.place)), el("td", {}, c.lead?.name || el("span", { class: "muted" }, "Nobody")),
      el("td", {}, [c.items.length && many(c.items.length, "item"), c.people.length && many(c.people.length, "person", "people"), c.cars.length && many(c.cars.length, "vehicle")].filter(Boolean).join(", ") || "Nothing yet"), el("td", {}, time(c.at), el("small", {}, c.by.name)))))));

  // Everything in this case that is about a vehicle: photographed ones and plates somebody added
  function carsOf(c) {
    const out = c.items.map(piece).filter((e) => e?.car).map((e) => ({ plate: e.car.plate, name: carName(e.car), wrong: e.car.wrong, owner: e.car.owner, hot: e.car.hot, no: e.no }));
    for (const e of c.items.map(piece)) if (e?.from?.plate && !out.some((x) => x.plate === e.from.plate)) out.push({ plate: e.from.plate, name: carName(e.from), wrong: [], owner: e.from.owner, hot: e.from.hot, no: e.no });
    for (const v of c.cars) {
      const seen = v.plate && S.evidence.find((e) => e.car?.plate === v.plate);
      if (!out.some((x) => x.plate === v.plate)) out.push({ plate: v.plate, name: seen ? carName(seen.car) : "", wrong: [], owner: seen?.car.owner, hot: seen?.car.hot, text: v.text, vid: v.id });
    }
    return out;
  }
  // Names the lab or a plate came up with, not in the case yet
  function namesOf(c) {
    const have = new Set(c.people.map((p) => p.name)), out = new Map();
    const add = (name, why, role) => { if (name && !have.has(name) && !out.has(name)) out.set(name, { name, why, role }); };
    for (const e of c.items.map(piece)) if (e?.result?.name && e.kind !== "cheek") add(e.result.name, `DNA match, ${e.no}`, "Suspect");
    for (const e of c.items.map(piece)) if (e?.result) for (const name of matched(e)) add(name, e.gun ? `Fingerprint on the gun, ${e.no}` : `Fingerprint match, ${e.no}`, "Suspect");
    for (const v of carsOf(c)) add(v.owner, `Registered owner of ${v.plate}`, "Victim");
    return [...out.values()];
  }
  // Other cases with the same blood, person or plate in them
  function related(c) {
    const out = new Map(), add = (o, why) => { if (o && o !== c && !c.links.includes(o.id)) out.set(o.id, [...new Set([...(out.get(o.id) || []), why])]); };
    for (const e of c.items.map(piece)) for (const no of e?.result?.same || []) { const x = piece(no); if (x) add(caseWith(x), e.gun ? "same gun" : "same DNA"); }
    for (const e of c.items.map(piece)) {
      for (const g of e?.result?.guns || []) for (const no of [g.gun, ...g.same]) { const x = no && piece(no); if (x) add(caseWith(x), "same gun"); }
      for (const p of e?.result?.prints || []) for (const no of p.same) { const x = piece(no); if (x) add(caseWith(x), "same fingerprints"); }
    }
    const names = c.people.map((p) => p.name), plates = carsOf(c).map((v) => v.plate).filter(Boolean);
    for (const o of S.cases) {
      for (const p of o.people) if (names.includes(p.name)) add(o, p.name);
      for (const v of carsOf(o)) if (plates.includes(v.plate)) add(o, `plate ${v.plate}`);
    }
    return [...out].map(([id, why]) => ({ c: S.cases.find((o) => o.id === id), why }));
  }

  const personForm = (c, p = {}) => ask(p.id ? p.name : "Add a person", "Save", (d, b) => act({ action: "person", id: c.id, ...d }, b), field("Name", input("name", { value: p.name || "", required: true, maxlength: 80, readonly: !!p.id })), field("In this case", select("role", S.roles, p.role || S.roles[0])),
    el("div", { class: "two" }, field("Date of birth", input("dob", { value: p.dob || "", placeholder: "MM/DD/YYYY", maxlength: 10 })), field("Phone number", input("phone", { value: p.phone || "", maxlength: 20 }))), field("What we know", el("textarea", { name: "text", rows: 5, maxlength: 2000 }, p.text || "")));

  function casePage(c) {
    const items = c.items.map(piece).filter(Boolean).sort((a, b) => a.at - b.at), cars = carsOf(c), names = namesOf(c), rel = related(c), free = S.evidence.filter((e) => !caseWith(e));
    const edit = () => ask(`Case ${c.id}`, "Save", (d, b) => act({ action: "edit", id: c.id, ...d }, b), field("Offense", select("type", S.offenses, c.type)), field("Place", input("place", { value: c.place, required: true, maxlength: 120 })),
      field("Add an incident number", input("incident", { maxlength: 24 })), field("What happened", el("textarea", { name: "summary", rows: 8, maxlength: 8000 }, c.summary)));
    const status = () => ask("Status", "Save", (d, b) => act({ action: "status", id: c.id, ...d }, b), field("Status", select("status", Object.entries(S.statuses).map(([value, label]) => ({ value, label })), c.status)));
    const assign = () => ask("Assign this case", "Assign", (d, b) => act({ action: "lead", id: c.id, ...d }, b), field("Detective", select("cid", [{ value: "", label: "Nobody" }, ...S.officers.map((o) => ({ value: o.cid, label: `${o.name}, ${o.rank}` }))], c.lead?.cid ?? "")));
    const pick = () => ask("Add evidence", "Add", (d, b) => act({ action: "add", id: c.id, items: [d.no] }, b), field("Evidence", select("no", free.map((e) => ({ value: e.no, label: [e.no, headline(e), e.place].filter(Boolean).join(", ") })))));
    const addCar = () => ask("Add a vehicle", "Add", (d, b) => act({ action: "car", id: c.id, ...d }, b), field("Plate", input("plate", { required: true, maxlength: 9 })), field("What we know", area("text", { rows: 3, maxlength: 500 })));

    const feed = [...c.log.map((l) => ({ at: l.at, k: 0, body: [l.what, l.by && ` (${l.by})`] })), ...c.notes.map((n) => ({ at: n.at, k: 1, cls: "is-note", body: [el("b", {}, n.by.name), el("p", {}, n.text), (n.mine || S.me.supervisor) && word("Delete", (b) => act({ action: "noteRemove", id: c.id, nid: n.id }, b))] })),
      ...items.map((e) => ({ at: e.at, k: -1, body: [`${e.no} collected at ${e.place || "an unknown place"} (${e.by})`] })), ...items.filter((e) => e.result).map((e) => ({ at: e.doneAt, k: 0, cls: "is-result", body: [`${e.no}: ${result(e)}`] }))].sort((a, b) => b.at - a.at || b.k - a.k);
    const write = area("text", { rows: 3, maxlength: 6000, placeholder: "Write a note", "aria-label": "Write a note", required: true });
    const noteForm = el("form", {}, write, el("div", { class: "form-end", style: "margin-top:10px" }, el("button", { class: "btn btn-small", type: "submit" }, "Add note")));
    noteForm.addEventListener("submit", (e) => { e.preventDefault(); act({ action: "note", id: c.id, text: write.value }, noteForm.querySelector("button")); });

    main.replaceChildren(el("a", { class: "back", href: "#cases" }, "← All cases"),
      el("section", { class: "case-head" }, el("div", { class: "top" }, el("h1", {}, `DR ${c.id}`), caseTag(c)), el("h2", {}, c.type),
        facts([["Place", c.place], ["Detective", c.lead ? `${c.lead.name}, ${c.lead.serial}` : "Nobody yet"], ["Incident", c.incs.join(", ")], ["Opened", `${time(c.at)}, ${c.by.name}`]]),
        el("div", { class: "actions" }, S.me.supervisor ? small("Assign", assign) : S.me.cid && !c.lead && small("Take this case", (b) => act({ action: "lead", id: c.id, cid: S.me.cid }, b)), c.may && [small("Edit", edit), small("Status", status)])),
      el("div", { class: "cols" },
        el("div", {},
          box("What happened", null, c.summary ? el("p", { class: "write" }, c.summary) : none("Nothing written yet.")),
          box("Evidence", free.length > 0 && small("Add evidence", pick), items.length ? el("div", { class: "items", "data-list": nos(items) }, items.map((e) => card(e, true))) : none("Nothing in this case yet.")),
          box("Notes and timeline", null, noteForm, el("ul", { class: "feed" }, feed.map((f) => el("li", { class: f.cls || null }, el("time", {}, time(f.at)), ...f.body))))),
        el("div", {},
          box("People", small("Add a person", () => personForm(c)),
            c.people.map((p) => el("div", { class: "row" }, el("div", {}, el("b", {}, link(p.name)), tag(p.role, { Suspect: "bad", Arrested: "bad", Victim: "ok" }[p.role]), [p.dob, p.phone].some(Boolean) && el("p", {}, [p.dob && `Born ${p.dob}`, p.phone].filter(Boolean).join(", ")), p.text && el("p", {}, p.text),
              el("p", {}, word("Change", () => personForm(c, p)), c.may && [" · ", word("Take out", (b) => act({ action: "personRemove", id: c.id, pid: p.id }, b))])))), !c.people.length && !names.length && none("Nobody yet."),
            names.length > 0 && el("div", { class: "maybe" }, names.map((n) => el("div", { class: "row" }, el("div", {}, el("b", {}, link(n.name)), el("p", {}, n.why)), small("Add", () => personForm(c, { name: n.name, role: n.role })))))),
          box("Vehicles", small("Add a vehicle", addCar), cars.length ? cars.map((v) => el("div", { class: "row" }, plate(v.plate), el("div", {}, el("b", {}, v.no ? el("a", { href: `#${v.no}` }, v.name) : v.name || "Vehicle"), v.hot && el("p", { class: "hot" }, v.hot), v.wrong.length > 0 && el("p", {}, listed(v.wrong)), v.owner && el("p", {}, "Registered to ", link(v.owner)), v.text && el("p", {}, v.text),
            v.vid && c.may && el("p", {}, word("Take out", (b) => act({ action: "carRemove", id: c.id, vid: v.vid }, b)))))) : none("None yet.")),
          (c.links.length > 0 || rel.length > 0) && box("Connected cases", null, c.links.map((id) => S.cases.find((o) => o.id === id)).filter(Boolean).map((o) => el("div", { class: "row" }, el("div", {}, el("a", { class: "dr", href: `#${o.id}` }, o.id), caseTag(o), el("p", {}, `${o.type}, ${o.place}`)), c.may && word("Remove", (b) => act({ action: "unlink", id: c.id, to: o.id }, b)))),
            rel.length > 0 && el("div", { class: "maybe" }, rel.map(({ c: o, why }) => el("div", { class: "row" }, el("div", {}, el("a", { class: "dr", href: `#${o.id}` }, o.id), el("p", {}, `${o.type}: ${why.join(", ")}`)), small("Link", (b) => act({ action: "link", id: c.id, to: o.id }, b)))))))));
  }

  // ---------- evidence ----------

  const KINDS = [["all", "All", () => true], ["swabs", "Swabs", (e) => ["blood", "cheek", "body"].includes(e.kind)], ["cars", "Vehicles", (e) => !!e.car], ["prints", "Fingerprints", (e) => ["print", "hand"].includes(e.kind)], ["guns", "Guns and casings", (e) => ["gun", "casing"].includes(e.kind)], ["photos", "Photos", (e) => e.kind === "photo"], ["lab", "At the lab", (e) => e.status === "lab"], ["done", "Results", (e) => !!e.result]];
  function evidencePage() {
    const some = S.evidence.filter(KINDS.find((k) => k[0] === kind)[2]);
    const groups = new Map();
    for (const e of some) { const k = caseWith(e)?.id || e.scene || ""; groups.set(k, [...(groups.get(k) || []), e]); }
    const rest = groups.get("");
    if (rest) { groups.delete(""); groups.set("", rest); }
    main.replaceChildren(el("div", { class: "title" }, el("h1", {}, "Evidence")), el("div", { class: "tabs" }, KINDS.map(([k, label, f]) => el("button", { type: "button", "aria-pressed": String(k === kind), onclick: () => { kind = k; evidencePage(); } }, `${label} (${S.evidence.filter(f).length})`))),
      ...(some.length ? [...groups].map(([k, list]) => {
        const c = caseWith(list[0]), e = list.at(-1);
        return el("section", { class: "group" }, el("div", { class: "head" }, c ? el("h2", {}, el("a", { href: `#${c.id}` }, `DR ${c.id}`), el("small", {}, `${c.type}, ${c.place}`)) : k ? el("h2", {}, e.place || "Unknown place", el("small", {}, [time(e.at), e.call].filter(Boolean).join(", "))) : el("h2", {}, "Other evidence"),
          c ? caseTag(c) : k && small("Open a case", () => newCase(S.evidence.filter((x) => x.scene === k && !caseWith(x)).map((x) => x.no)))), el("div", { class: "grid", "data-list": nos(list) }, list.map((x) => card(x, false, c ? c.place : e.place))));
      }) : [none("No evidence yet.")]));
  }

  // ---------- one piece of evidence: photo and everything we know, over the page you're on ----------

  const FINGER = ["Thumb", "Index finger", "Middle finger", "Ring finger", "Little finger"];
  const numbers = (l) => l.map((no, k) => [k ? ", " : "", el("a", { href: `#${no}` }, no)]);
  // what there is to look at: its photos, else the fingerprints, else the gun
  const frames = (e) => [...Array.from({ length: e.photo ? Math.max(1, e.photos || 1) : 0 }, (_, i) => ({ e, photo: i + 1 })), ...(e.prints.length || !e.photo ? [{ e }] : [])];
  function lifts(e) {
    const of = (i) => e.result?.prints[i];
    return el("div", { class: "lifts" }, e.prints.map((p, i) => el("figure", {}, fingerprint(p.seed, p.touch), el("figcaption", {}, el("b", {}, e.kind === "hand" ? FINGER[i] : e.gun ? "On the gun" : listed(p.where)),
      e.result && (of(i)?.name ? ["Matches ", link(of(i).name)] : "No match on file"), of(i)?.same.length > 0 && el("div", {}, "Same person: ", numbers(of(i).same))))));
  }
  function stage(f) {
    if (!f.photo) return f.e.prints.length ? lifts(f.e) : f.e.gun ? picture(f.e) : el("p", {}, "No photo");
    const img = el("img", { src: src(f.e, f.photo), alt: `Photo ${f.photo} of ${f.e.no}`, draggable: "false" });
    const aim = (m) => { const b = img.getBoundingClientRect(), k = img.classList.contains("near") ? 2.4 : 1; if (k === 1) img.style.transformOrigin = `${((m.clientX - b.left) / b.width) * 100}% ${((m.clientY - b.top) / b.height) * 100}%`; };
    img.addEventListener("click", (m) => { aim(m); img.classList.toggle("near"); });
    img.addEventListener("error", () => img.replaceWith(el("p", {}, "No photo")));
    return img;
  }
  function details(e) {
    const c = caseWith(e), open = S.cases.filter((o) => o.status === "open"), v = e.car || e.from, lab = atLab(e);
    const steps = [["Collected", e.at], ["Photographed", e.photo], ["Sealed in a bag", e.bagAt], ["Received by the lab", e.labAt], ["Result", e.doneAt]].filter(([k, t]) => t || (k !== "Photographed" || (e.status === "scene" && e.kind !== "print")) && (k !== "Sealed in a bag" || !e.gun));
    const join = () => ask("Add to a case", "Add", (d, b) => act({ action: "add", id: d.id, items: [e.no] }, b), field("Case", select("id", open.map((o) => ({ value: o.id, label: `${o.id}, ${o.type}, ${o.place}` })))));
    const same = (heading, l) => l.length > 0 && [el("p", {}, heading), el("div", { class: "same" }, l.map((no) => el("a", { href: `#${no}` }, no)))];
    const guns = e.result?.guns.length > 0 && e.result.guns.map((g, i) => el("div", { class: "row" }, el("div", {}, el("b", {}, e.result.guns.length > 1 ? `Gun ${i + 1}, ${many(g.n, "casing")}` : g.gun ? g.label : "Unknown gun"), g.gun && el("p", {}, [e.result.guns.length > 1 && `${g.label}, `, el("a", { class: "serial", href: look(g.serial) }, g.serial), ", ", el("a", { href: `#${g.gun}` }, g.gun)]),
      g.same.length > 0 && el("p", {}, "Also fired the casings in ", numbers(g.same)), !g.gun && !g.same.length && el("p", {}, "Nothing else from this gun on file."))));
    return [lab && box("Lab result", null, el("p", { class: e.result ? "result" : "muted" }, e.result ? result(e) : e.status === "lab" ? "At the lab" : "Not sent to the lab"), e.result && same(e.gun ? "Casings from this gun" : "Same DNA profile", e.result.same), guns),
          box("Case", null, c ? el("div", { class: "row" }, el("div", {}, el("a", { class: "dr", href: `#${c.id}` }, c.id), caseTag(c), el("p", {}, `${c.type}, ${c.place}`)), c.may && word("Take out", (b) => act({ action: "remove", id: c.id, no: e.no }, b)))
            : el("div", { class: "actions" }, small("Open a case", () => newCase([e.no])), open.length > 0 && small("Add to a case", join))),
          e.gun && box("Gun", null, facts([["Type", e.gun.label], ["Serial number", el("a", { class: "serial", href: look(e.gun.serial) }, e.gun.serial)], ["Ammunition", e.gun.cal], ["In the computer", e.gun.file], e.gun.hot && ["Status", e.gun.hot]]), e.gun.back && none(`Given back ${time(e.gun.back)}`)),
          v && box(e.from ? "Lifted from" : "Vehicle", null, el("div", { class: "row" }, plate(v.plate), el("div", {}, el("b", {}, carName(v)), v.hot && el("p", { class: "hot" }, v.hot), v.owner && el("p", {}, "Registered to ", link(v.owner)), v.reg && el("p", {}, `Registration ${v.reg.toLowerCase()}`))),
            v.wrong?.length > 0 && el("div", { class: "row" }, el("ul", { class: "wrong" }, v.wrong.map((w) => el("li", {}, w))))),
          box(v || e.gun ? "Details" : KIND[e.kind] || "Evidence", null, facts([["Item number", e.no], e.n && ["Marker", e.n], e.cal && ["Casings", `${e.count}, ${e.cal}`], ["Incident", e.inc], ["Call", e.call], e.name && ["Person", link(e.name)], ["Place", e.place && link(e.place)], ["Officer", e.by], ["Serial number", e.serial]])),
          lab && box("Chain of custody", null, el("ol", { class: "steps" }, steps.map(([k, t]) => el("li", { class: t ? "done" : null }, k, el("span", {}, time(t))))))].filter(Boolean);
  }
  function open(no, k = 0) {
    const e = piece(no);
    if (!view) {
      const btn = (cls, label, sign, fn) => el("button", { class: cls, type: "button", "aria-label": label, onclick: fn }, sign);
      const v = view = { at: 0, all: [], ring: [], stage: el("div", { class: "view-pic" }), strip: el("div", { class: "view-strip" }), head: el("div", { class: "top" }), side: el("div", { class: "view-info" }), prev: btn("view-step", "Previous", "‹", () => step(-1)), next: btn("view-step is-next", "Next", "›", () => step(1)) };
      v.box = el("dialog", { class: "view", "aria-label": "Evidence" }, el("div", { class: "view-left" }, el("div", { class: "view-stage" }, v.stage, v.prev, v.next), v.strip), el("div", { class: "view-side" }, el("div", { class: "view-head" }, v.head, btn("view-close", "Close", "×", leave)), v.side));
      v.box.addEventListener("cancel", (x) => { x.preventDefault(); leave(); });
      v.box.addEventListener("keydown", (x) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[x.key]; if (d) { x.preventDefault(); step(d); } });
      let from = null;
      v.stage.addEventListener("touchstart", (x) => { from = x.touches.length === 1 ? x.touches[0].clientX : null; }, { passive: true });
      v.stage.addEventListener("touchend", (x) => { const d = from === null ? 0 : x.changedTouches[0].clientX - from; from = null; if (Math.abs(d) > 50 && (window.visualViewport?.scale || 1) < 1.05) step(d < 0 ? 1 : -1); });
      document.body.append(v.box);
      v.box.showModal();
      v.box.querySelector(".view-close").focus({ preventScroll: true });
    }
    const v = view;
    if (!v.ring.includes(no)) v.ring = main.querySelector(`[data-list~="${no}"]`)?.dataset.list.split(" ") || caseWith(e)?.items || (e.scene ? S.evidence.filter((x) => x.scene === e.scene).map((x) => x.no).reverse() : [no]);
    if (v.fresh !== S || !v.all.some((f) => f.e === e)) {
      v.all = v.ring.map(piece).filter(Boolean).flatMap(frames);
      v.strip.hidden = v.all.length < 2;
      v.strip.replaceChildren(...v.all.map((f, n) => el("button", { type: "button", class: n && v.all[n - 1].e !== f.e ? "is-new" : null, "aria-label": f.photo > 1 ? `${f.e.no}, photo ${f.photo}` : f.e.no, onclick: () => step(n - v.at) }, picture(f.e, f.photo))));
    }
    const first = v.all.findIndex((f) => f.e === e);
    v.at = first + Math.min(k, frames(e).length - 1);
    if (v.no !== no || v.fresh !== S) {
      v.head.replaceChildren(...[marker(e), el("h1", {}, no), stateTag(e), what(e) && el("p", {}, what(e))].filter(Boolean));
      v.side.replaceChildren(...details(e));
      if (v.no !== no) v.side.parentElement.scrollTop = v.box.scrollTop = 0;
    }
    [v.no, v.k, v.fresh] = [no, v.at - first, S];
    v.stage.replaceChildren(stage(v.all[v.at]));
    v.stage.classList.toggle("is-paper", !v.all[v.at].photo && e.prints.length > 0);
    v.prev.disabled = v.at === 0;
    v.next.disabled = v.at === v.all.length - 1;
    [...v.strip.children].forEach((b, n) => b.setAttribute("aria-current", String(n === v.at)));
    const on = v.strip.children[v.at];
    if (on) v.strip.scrollLeft = on.offsetLeft - (v.strip.clientWidth - on.clientWidth) / 2;
    for (const f of [v.all[v.at + 1], v.all[v.at - 1]]) if (f?.photo) new Image().src = src(f.e, f.photo);
    document.title = `${no} · LAPD · THE 213`;
  }
  function step(d) {
    const v = view, f = v?.all[v.at + d];
    if (!f) return;
    if (f.e.no !== v.no) history.replaceState(history.state, "", `#${f.e.no}`);
    open(f.e.no, v.at + d - v.all.findIndex((x) => x.e === f.e));
  }
  // closed: where he was, not a page further
  function leave() {
    const d = history.state?.over;
    if (d) return history.go(-d);
    history.replaceState({ page: true }, "", `#${shown.startsWith("lookup/") ? `lookup/${encodeURIComponent(shown.slice(7))}` : shown}`);
    draw();
  }
  function shut() { if (view) { view.box.close(); view.box.remove(); view = null; } }

  // ---------- lookup ----------

  const words = (...a) => a.flat().filter(Boolean).join(" ").toLowerCase();
  function lookupPage(q) {
    const field = el("input", { type: "search", value: q, placeholder: "Name, plate, serial number, address, phone or number", "aria-label": "Look up", autocomplete: "off" });
    let timer;
    const go = () => { const to = field.value.trim() ? look(field.value.trim()) : "#lookup"; if (location.hash !== to) { history.replaceState({ page: true }, "", to); shown = decodeURIComponent(to.slice(1)); fill(field.value.trim()); } };
    field.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(go, 160); });
    const form = el("form", { class: "look", role: "search" }, field), out = el("div", {});
    form.addEventListener("submit", (e) => { e.preventDefault(); go(); });
    const fill = (text) => out.replaceChildren(...found(text));
    main.replaceChildren(el("div", { class: "title" }, el("h1", {}, "Lookup")), form, out);
    fill(q);
    field.focus();
    field.setSelectionRange(q.length, q.length);
  }
  function found(q) {
    const list = q.toLowerCase().split(/\s+/).filter(Boolean), hit = (t) => list.length > 0 && list.every((w) => t.includes(w)), bare = q.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!list.length) return [];
    const people = new Map(), cars = new Map(), guns = new Map();
    const person = (name) => { if (!people.has(name)) people.set(name, { name, info: [], lines: [], phone: [] }); return people.get(name); };
    const car = (p, v) => { if (!cars.has(p)) cars.set(p, { plate: p, name: "", lines: [], at: [] }); const x = cars.get(p); if (v) { x.name ||= carName(v); x.owner ||= v.owner; x.hot ||= v.hot; } return x; };
    for (const c of S.cases) {
      for (const p of c.people) { const x = person(p.name); x.lines.push([`${p.role}, `, el("a", { href: `#${c.id}` }, `DR ${c.id}`), `, ${c.type}`]); x.phone.push(p.phone); if (p.dob && !x.info.includes(`Born ${p.dob}`)) x.info.push(`Born ${p.dob}`); if (p.phone && !x.info.includes(p.phone)) x.info.push(p.phone); }
      for (const v of c.cars) car(v.plate).lines.push(["In ", el("a", { href: `#${c.id}` }, `DR ${c.id}`), `, ${c.type}`]);
    }
    for (const e of S.evidence) {
      if (e.result?.name) { const x = person(e.result.name); if (e.kind === "cheek") x.info.push("DNA on file"); else x.lines.push(["DNA match, ", el("a", { href: `#${e.no}` }, e.no), `, ${e.place || ""}`]); }
      const at = [el("a", { href: `#${e.no}` }, e.no), `, ${e.place || ""}`];
      if (e.kind === "hand" && e.name) person(e.name).info.push("Fingerprints on file");
      for (const name of matched(e)) person(name).lines.push([e.gun ? `Fingerprint on a gun (${e.gun.label}, ${e.gun.serial}), ` : `Fingerprint match, ${listed(e.prints.filter((_, i) => e.result.prints[i]?.name === name).flatMap((p) => p.where))}, `, ...at]);
      if (e.from?.plate) { car(e.from.plate, e.from).lines.push(["Fingerprints lifted, ", ...at]); if (e.from.owner) person(e.from.owner); }
      if (e.gun) { const x = guns.get(e.gun.serial) || { ...e.gun, lines: [] }; guns.set(e.gun.serial, x); x.lines.push(["Handed in, ", ...at, `, ${time(e.at)}`]); for (const no of e.result?.same || []) { const o = piece(no); if (o) x.lines.push([`Fired ${many(o.result?.guns.find((g) => g.gun === e.no)?.n || o.count, "casing")}, `, el("a", { href: `#${no}` }, no), `, ${o.place || ""}`]); } }
      if (e.car?.plate) { const x = car(e.car.plate, e.car), c = caseWith(e); x.at.push(e.place); x.lines.push(["Photographed ", el("a", { href: `#${e.no}` }, e.no), `, ${e.place || ""}, ${time(e.at)}`]); if (c) x.lines.push(["In ", el("a", { href: `#${c.id}` }, `DR ${c.id}`), `, ${c.type}`]); if (e.car.owner) person(e.car.owner).lines.push(["Registered owner of ", el("a", { href: look(e.car.plate) }, e.car.plate), `, ${carName(e.car)}`]); }
    }
    const P = [...people.values()].filter((x) => hit(words(x.name, x.phone)) || (bare.length > 3 && x.phone.some((n) => (n || "").replace(/\D/g, "").includes(bare))));
    const V = [...cars.values()].filter((x) => hit(words(x.plate, x.name, x.owner, x.at)) || (bare.length > 2 && x.plate.includes(bare)));
    const G = [...guns.values()].filter((x) => hit(words(x.serial, x.label, x.file, x.cal)) || (bare.length > 3 && x.serial.replace(/[^A-Z0-9]/gi, "").toUpperCase().includes(bare)));
    const C = S.cases.filter((c) => hit(words(c.id, `dr ${c.id}`, c.type, c.place, c.summary, c.incs, c.lead?.name, c.people.map((p) => p.name), c.notes.map((n) => n.text), carsOf(c).map((v) => [v.plate, v.name, v.owner]).flat(), c.items.map((no) => { const e = piece(no); return e && [e.result?.name, matched(e), e.gun?.serial, e.result?.guns.map((g) => g.serial)].flat(); }).flat())));
    const E = S.evidence.filter((e) => hit(words(e.no, KIND[e.kind], e.place, e.by, e.serial, e.inc, e.call, e.name, result(e), what(e), e.cal, e.gun?.serial, e.from?.plate, e.from?.owner, e.result?.guns.map((g) => g.serial), e.car && [e.car.plate, e.car.owner, e.car.wrong])));
    const part = (heading, n, body) => n > 0 && el("section", { class: "hits" }, el("h2", { class: "sec" }, heading), body);
    const lines = (l) => l.map((x) => el("p", {}, ...x)), FILED = ["DNA on file", "Fingerprints on file"];
    const all = [part("People", P.length, el("div", { class: "box" }, P.slice(0, 30).map((x) => el("div", { class: "row" }, el("div", {}, el("b", {}, x.name), FILED.filter((f) => x.info.includes(f)).map((f) => [" ", tag(f, "ok")]), x.info.some((i) => !FILED.includes(i)) && el("p", {}, x.info.filter((i) => !FILED.includes(i)).join(", ")), lines(x.lines)))))),
      part("Vehicles", V.length, el("div", { class: "box" }, V.slice(0, 30).map((x) => el("div", { class: "row" }, plate(x.plate), el("div", {}, el("b", {}, x.name || "Vehicle"), x.hot && el("p", { class: "hot" }, x.hot), x.owner && el("p", {}, "Registered to ", link(x.owner)), lines(x.lines)))))),
      part("Guns", G.length, el("div", { class: "box" }, G.slice(0, 30).map((x) => el("div", { class: "row" }, el("div", {}, el("b", { class: "serial" }, x.serial), el("p", {}, [x.label, x.cal].filter(Boolean).join(", ")), x.file && el("p", {}, x.file), x.hot && el("p", { class: "hot" }, x.hot), lines(x.lines)))))),
      part("Cases", C.length, table(C.slice(0, 40))), part("Evidence", E.length, el("div", { class: "grid", "data-list": nos(E.slice(0, 40)) }, E.slice(0, 40).map((e) => card(e))))].filter(Boolean);
    return all.length ? all : [none("Nothing found.")];
  }

  // ---------- before you're in ----------

  const login = (label, kind) => el("a", { class: kind, href: `${API}/login?to=evidence`, onclick: () => { if (location.hash) sessionStorage.setItem("evidence-page", location.hash); } }, label);
  function gate() {
    nav.hidden = true;
    const failed = new URLSearchParams(location.search).get("login");
    const card = (heading, ...kids) => main.replaceChildren(el("section", { class: "gate" }, el("h1", {}, heading), ...kids));
    const other = () => el("p", { class: "gate-other" }, `Logged in as ${S.me.discord}. `, login("Use another account"));
    if (S.step === "login") return card("Officer login", el("p", {}, failed ? "The Discord login didn't work. Try again." : "For LAPD officers only."), login("Log in with Discord", "btn btn-discord"));
    if (S.step === "refused") return card("No access", el("p", {}, `${S.reason} This site is only for LAPD officers.`), other());
    card("No access yet", el("p", {}, "You get in here as soon as you're in the officer portal."), el("a", { class: "btn", href: "https://lapd.the213.org/portal.html" }, "Officer portal"), other());
  }

  // the page itself stays as it is while evidence is open over it. fresh = something changed, everything again
  function draw(fresh) {
    who.replaceChildren(...(S.me?.name ? [el("span", {}, S.me.name), el("button", { class: "link", type: "button", onclick: logout }, "Log out")] : []));
    if (S.step !== "in") return gate();
    const at = decodeURIComponent(location.hash.slice(1)) || "cases", e = S.evidence.find((x) => x.no === at.toUpperCase()), to = e ? history.state?.under ?? shown ?? (caseWith(e)?.id || "evidence") : at;
    if (!e) shut();
    if (fresh || to !== shown) page(to);
    if (e) open(e.no, view?.no === e.no ? view.k : 0); else document.title = title;
  }
  function page(at) {
    const c = S.cases.find((x) => x.id === at), on = at === "evidence" ? "evidence" : /^lookup(\/|$)/.test(at) ? "lookup" : "cases";
    shown = at;
    nav.replaceChildren(...[["cases", "Cases", S.cases.filter((x) => x.status === "open").length], ["evidence", "Evidence", S.evidence.length], ["lookup", "Lookup"]].map(([k, label, n]) => el("a", { href: `#${k}`, "aria-current": k === on ? "page" : null }, label, n !== undefined && el("i", {}, n))));
    nav.hidden = false;
    title = `${c ? `DR ${c.id}` : on === "evidence" ? "Evidence" : on === "lookup" ? "Lookup" : "Investigations"} · LAPD · THE 213`;
    if (c) casePage(c); else if (on === "evidence") evidencePage(); else if (on === "lookup") lookupPage(at.slice(7)); else casesPage();
  }

  async function logout() {
    try { await fetch(`${API}/portal/do`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "logout" }) }); } finally { location.assign("./"); }
  }
  async function load(quiet) {
    try {
      const out = await call("evidence"), same = quiet && JSON.stringify({ ...out, go: 0 }) === JSON.stringify({ ...S, go: 0 });
      // somebody who is writing or looking something up isn't interrupted
      if (quiet && (same || document.querySelector("dialog[open]") || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || [...main.querySelectorAll("textarea")].some((t) => t.value))) return;
      S = out;
      draw(true);
    } catch (e) { if (!quiet) main.replaceChildren(none(e.message)); }
  }
  history.scrollRestoration = "manual";
  addEventListener("click", (e) => { if (e.target.closest?.(".back")) back = true; }, true);
  addEventListener("hashchange", () => {
    if (!S) return;
    const was = shown, over = view ? view.over || 0 : 0;
    pos[was] = scrollY;
    draw();
    if (shown !== was) scrollTo(0, view || back || history.state?.page ? pos[shown] || 0 : 0);
    if (view) { if (!history.state?.over) history.replaceState({ over: over + 1, under: shown }, ""); view.over = history.state.over; return; }
    if (!history.state?.page) history.replaceState({ page: true }, "");
    back = false;
  });
  const before = sessionStorage.getItem("evidence-page");
  if (before) { sessionStorage.removeItem("evidence-page"); if (!location.hash) history.replaceState(null, "", before); }
  load();
  setInterval(() => { if (!document.hidden && S?.step === "in") load(true); }, 60e3);
})();
