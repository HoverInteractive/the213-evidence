/* LAPD investigations: case files, what the officers collected, and a lookup. Gets everything from the Discord bot, which reads what the
   game server wrote, keeps the cases and decides who may see and change them. */
(() => {
  const LOCAL = location.hostname === "localhost" || location.hostname === "127.0.0.1";
  const API = (LOCAL ? "http://localhost:8213" : "https://apply.the213.org") + "/apply";
  const $ = (id) => document.getElementById(id);
  const root = $("main"), nav = $("nav"), who = $("who"), toastBox = $("toast"), find = $("find");
  let main = root;                               // where a page draws itself: the page, next to the list of cases, or the flap over it
  let S = null, kind = "all", folk = "all", desk = "reports";
  let held = false, table_ = {};                 // somebody moves something on a board; how far he was zoomed in and where (by case)
  let shown = null, title = "", view = null, flap = null, bench = null;   // the page on the screen (its hash); over it a piece of evidence and a sheet; the photos on the page itself
  let depth = 0;                                 // how many steps somebody is away from the page under the sheet
  const picked = {}, folded = { arrest: true, cold: true, closed: true };    // the photo somebody was looking at (by case); which lists are shut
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

  const KIND = { blood: "Blood swab", cheek: "Cheek swab", body: "Swab from a body", vehicle: "Vehicle", photo: "Photo", casing: "Casings", print: "Lifted fingerprints", hand: "Fingerprints taken", gun: "Gun", still: "Camera still", shoe: "Lifted shoe print", sole: "Shoe prints taken", tool: "Cast of tool marks", bar: "Tool" };
  const COLOR = { BLK: "BLACK", WHI: "WHITE", SIL: "SILVER", GRY: "GRAY", RED: "RED", BLU: "BLUE", GRN: "GREEN", YEL: "YELLOW", ORG: "ORANGE", BRO: "BROWN", BGE: "BEIGE", PLE: "PURPLE" };
  const STATUS = { scene: ["At the scene"], bagged: ["Sealed"], lab: ["At the lab", "wait"], done: ["Result", "ok"] };
  const CASE = { open: "wait", arrest: "ok", cold: "", closed: "" };
  const tag = (text, kind) => el("span", { class: "tag" + (kind ? ` tag-${kind}` : "") }, text);
  const atLab = (e) => !e.car && !["photo", "hand", "still", "sole"].includes(e.kind);
  const stateTag = (e) => atLab(e) && STATUS[e.status] && tag(...STATUS[e.status]);
  const listed = (a) => a.map((x, i) => (i ? x.charAt(0).toLowerCase() + x.slice(1) : x)).join(", ");
  const roleTag = (role) => tag(role, { Suspect: "bad", Arrested: "bad", Victim: "ok" }[role]);
  const caseTag = (c) => tag(S.statuses[c.status], CASE[c.status]);
  const marker = (e) => e.n && el("span", { class: "no", title: `Marker ${e.n}` }, e.n);
  const SEX = { M: "male", F: "female" };
  const matched = (e) => [...new Set((e.result?.prints || []).map((p) => p.name).filter(Boolean))];
  const ofGun = (g) => (g.gun ? `fired by the gun in ${g.gun}` : g.same.length ? `same gun as in ${g.same.join(", ")}` : "nothing else from this gun");
  const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const ofPrints = (l, name, one) => (!l.length ? null : name.length ? `${l.length > 1 && l.filter((p) => p.name).length < l.length ? `${l.filter((p) => p.name).length} of ${l.length} prints: ${name.join(", ")}` : `${one} ${name.join(", ")}`}` : "No match on file");
  const result = (e) => (!e.result ? null : e.kind === "casing" ? (e.result.guns.length === 1 ? upper(ofGun(e.result.guns[0])) : `Fired by ${e.result.guns.length} guns`)
    : e.kind === "print" ? ofPrints(e.result.prints, matched(e), "Matches") : e.kind === "gun" ? (e.result.same.length ? `Fired the casings in ${e.result.same.join(", ")}` : "No casings on file") + (matched(e).length ? `, prints of ${matched(e).join(", ")}` : "")
    : e.kind === "tool" ? (e.result.tool ? `Made with the ${(e.result.label || "tool").toLowerCase()} in ${e.result.tool}` : e.result.same.length ? `Same tool as in ${e.result.same.join(", ")}` : "No tool on file made these marks")
    : e.kind === "bar" ? (e.result.same.length ? `Left the marks in ${e.result.same.join(", ")}` : "No marks from this tool on file")
    : e.kind === "shoe" ? (e.result.name ? `Shoes of ${e.result.name}` : e.result.same.length ? `Same shoes as in ${e.result.same.join(", ")}` : "No shoes on file left this print")
    : e.kind === "cheek" ? `DNA profile of ${e.result.name || "this person"} is on file`
    : e.result.name ? `Matches ${e.result.name}` : `No match on file, unknown ${SEX[e.result.sex] || "person"}`);
  const carName = (v) => [COLOR[v.color] || v.color, v.model].filter(Boolean).join(" ") || "Vehicle";
  const places = (e) => [...new Set(e.prints.flatMap((p) => p.where))];
  const what = (e) => (e.car ? carName(e.car) : e.gun ? `${e.gun.label}, ${e.gun.serial}` : e.kind === "casing" ? `${many(e.count || 1, "casing")}, ${e.cal}` : e.kind === "print" ? e.spot || [e.from && carName(e.from), listed(places(e))].filter(Boolean).join(": ") : ["hand", "sole"].includes(e.kind) ? [e.name, e.size && `size ${e.size}`].filter(Boolean).join(", ") : e.kind === "still" ? e.cam : e.kind === "shoe" ? [e.spot, `size ${e.size}`].filter(Boolean).join(", ") : e.spot ? e.spot : e.tool ? e.tool.label : null);
  const headline = (e) => what(e) || KIND[e.kind] || "Evidence";
  const src = (e, i) => `${API}/portal/evidence-photo?no=${e.no}&i=${i || 1}&v=${e.photo}`;
  const look = (text) => `#lookup/${encodeURIComponent(text)}`;
  const link = (text) => el("a", { href: look(text) }, text);
  const man = (name) => el("a", { href: `#person/${encodeURIComponent(name)}` }, name);
  const owners = (e) => /^REG TO (.+)$/.exec(e.gun?.file || "")?.[1];
  const wanted = (name) => S.people[name]?.warrants.length > 0;
  function face(name) {
    const p = S.people[name], f = el("span", { class: "face" }, p?.face ? "" : "No photo");
    if (p?.face) {
      const img = el("img", { src: `${API}/portal/evidence-face?name=${encodeURIComponent(name)}&v=${p.face}`, alt: `Photo of ${name}`, loading: "lazy", draggable: "false" });
      img.addEventListener("error", () => img.replaceWith("No photo"));
      f.append(img);
    }
    return f;
  }
  const piece = (no) => S.evidence.find((e) => e.no === no);
  const caseWith = (e) => S.cases.find((c) => c.items.includes(e.no));
  // the police computer: calls, reports, and what is stolen or pawned
  const dr = (n) => n.replace(/^(\d\d)(\d\d)(\d{5})$/, "$1-$2-$3");
  const caseFor = (r) => S.cases.find((c) => c.id === dr(r.dr)) || S.cases.find((c) => r.inc && c.incs.includes(r.inc));
  const reportsOf = (c) => S.cad.reports.filter((r) => dr(r.dr) === c.id || (r.inc && c.incs.includes(r.inc)));
  const toReport = (n) => el("a", { class: "dr", href: `#report/${n}` }, dr(n));
  const toCall = (n) => (S.cad.calls.some((c) => c.num === n) ? el("a", { href: `#call/${n}` }, n) : n);
  const nos = (list) => list.map((e) => e.no).join(" ");   // data-list: what the arrows go through
  const box = (heading, extra, ...kids) => el("section", { class: "box" }, el("div", { class: "head" }, el("h2", {}, heading), extra), ...kids);
  const facts = (list) => el("dl", { class: "facts" }, list.filter(Boolean).map(([k, v]) => el("div", {}, el("dt", {}, k), el("dd", {}, v || "None"))));
  const none = (text) => el("p", { class: "muted" }, text);
  const plate = (text) => (text ? el("a", { class: "plate", href: look(text), title: "Look up this plate" }, text) : el("span", { class: "plate plate-none" }, "No plates"));

  function picture(e, i) {
    if (!e.photo && e.kind !== "gun" && e.prints.length) return el("div", { class: "shot card-of" }, e.prints.slice(0, 2).map((x) => fingerprint(x.seed, x.touch)));
    if (!e.photo && ["shoe", "sole"].includes(e.kind)) return el("div", { class: "shot sole-of" }, el("img", { src: "assets/img/shoe.webp", alt: "Shoe print", draggable: "false" }));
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

  const HOUSE = "459 PC Burglary";
  const GUESS = [[/BFMV/, "459 PC Burglary from a vehicle"], [/459/, HOUSE], [/GTA|10851|STOLEN/, "10851 VC Stolen vehicle"], [/211/, "211 PC Robbery"], [/215/, "215 PC Carjacking"], [/187|HOMICIDE/, "187 PC Homicide"], [/SHOT|SHOOT|245|STAB/, "245 PC Assault with a deadly weapon"], [/BODY|DEAD/, "Death investigation"], [/451|ARSON/, "451 PC Arson"]];
  function newCase(items = [], report) {
    const list = items.map(piece), first = list.at(-1), call = (report && kindOf(report)) || list.map((e) => e.call).find(Boolean) || "";
    const line = (k) => new RegExp(`^${k}: (.+)$`, "m").exec(report?.text || "")?.[1];
    const guess = (report && /BURGLARY(?! FROM (A )?(VEH|MOTOR))/.test(kindOf(report)) ? HOUSE : GUESS.find(([rx]) => rx.test(call.toUpperCase()))?.[1]) || (list.some((e) => e.car) ? "459 PC Burglary from a vehicle" : S.offenses[0]);
    ask("Open a case", "Open case", (d, b) => act({ action: "open", items, ...(report ? { report: report.dr } : {}), ...d }, b),
      field("Offense", select("type", S.offenses, guess)), field("Place", input("place", { value: (report && placeOf(report)) || first?.place || "", required: true, maxlength: 120 })),
      !report && !list.some((e) => e.inc) && field("Incident number", input("incident", { placeholder: "PD27010100000012", maxlength: 24 })),
      field("What happened", el("textarea", { name: "summary", rows: 5, maxlength: 8000 }, [report?.f?.occ ? `Between ${report.f.occ.replace(" - ", " and ")}.` : line("OCCURRED") && `Between ${line("OCCURRED").replace(" TO ", " and ")}.`, (report?.f?.poe || line("ENTRY")) && `Entry: ${(report?.f?.poe || line("ENTRY")).toLowerCase()}.`, report?.f?.mo && upper(report.f.mo.toLowerCase())].filter(Boolean).join(" "))));
  }

  const told = (list) => S.cad.reports.find((r) => r.inc && list.some((e) => e.inc === r.inc) && !caseFor(r));
  function loose() {
    const out = new Map();
    for (const e of S.evidence) if (e.scene && !caseWith(e)) out.set(e.scene, [...(out.get(e.scene) || []), e]);
    return out;
  }
  const mine = (c) => !!S.me.cid && c.lead?.cid === S.me.cid;
  // the left side: what isn't in a case yet, and every case
  function railOf(at) {
    const scenes = [...loose()].slice(0, 20), seen = scenes.map(([, l]) => told(l)), fresh = S.cad.reports.filter((r) => /BURGLARY|^INVESTIGATIVE/.test(kindOf(r)) && !caseFor(r) && !seen.some((x) => x && (x === r || (x.inc && x.inc === r.inc)))).slice(0, 8);
    const pick = (href, heading, sub, extra, pics) => el("a", { class: "pick", href: `#${href}`, "aria-current": href === at ? "true" : null }, pics, el("b", {}, heading, extra), sub.filter(Boolean).map((t) => el("small", {}, t)));
    const part = (heading, n, kids) => n > 0 && [el("h2", {}, heading, el("i", {}, n)), ...kids];
    return [el("button", { class: "btn btn-small rail-new", type: "button", onclick: () => newCase() }, "Open a case"),
      part("Not in a case yet", scenes.length + fresh.length, [...scenes.map(([id, l]) => { const e = l.at(-1); return pick(`scene/${id}`, e.place || "Unknown place", [e.call, [time(e.at), many(l.length, "item")].join(", ")], null, el("span", { class: "mini" }, [...l].reverse().sort((a, b) => !!b.photo - !!a.photo).slice(0, 3).map((x) => picture(x)))); }),
        ...fresh.map((r) => pick(`report/${r.dr}`, placeOf(r) || dr(r.dr), [plain(r.type), `Report ${dr(r.dr)}`]))]),
      ...Object.entries(S.statuses).map(([k, label]) => {
        const some = S.cases.filter((c) => c.status === k).sort((a, b) => mine(b) - mine(a)), rows = () => some.map((c) => pick(c.id, `DR ${c.id}`, [c.type, [c.place, c.lead?.name].filter(Boolean).join(", ")]));
        if (!some.length) return null;
        if (!(k in folded)) return part(label, some.length, rows());
        const d = el("details", { open: !folded[k] || some.some((c) => c.id === at) }, el("summary", {}, label, el("i", {}, some.length)), rows());
        d.addEventListener("toggle", () => { folded[k] = !d.open; });
        return d;
      })];
  }
  // what somebody sees first: his own case, else the newest
  const first = () => (S.cases.find((c) => c.status === "open" && mine(c)) || S.cases.find((c) => c.status === "open"))?.id || (loose().size ? `scene/${[...loose().keys()][0]}` : S.cases[0]?.id);
  function work(at) {
    const on = at === "cases" ? first() : at, top = root.querySelector(".rail")?.scrollTop || 0, rail = el("aside", { class: "rail", "aria-label": "Cases" }, railOf(on)), mid = el("div", { class: "mid" });
    root.replaceChildren(el("div", { class: `work${at === "cases" ? " is-list" : ""}` }, rail, mid));
    rail.scrollTop = top;
    main = mid;
    const c = S.cases.find((x) => x.id === on?.split("/")[0]), l = on?.startsWith("scene/") && S.evidence.filter((e) => e.scene === on.slice(6));
    if (c) casePage(c); else if (l && l.length) caseWith(l[0]) && !l.some((e) => !caseWith(e)) ? casePage(caseWith(l[0])) : scenePage(l.filter((e) => !caseWith(e))); else main.append(none("No cases yet."));
    return c;
  }
  const up = () => el("a", { class: "back is-narrow", href: "#cases" }, "← All cases");
  function scenePage(list) {
    const e = list.at(-1), r = told(list), i = S.cad.calls.find((x) => list.some((y) => y.inc === x.num)), b = makeBench(list, null, e.scene);
    main.replaceChildren(up(), el("section", { class: "case-head" }, el("div", { class: "top" }, el("h1", {}, e.place || "Unknown place"), tag("Not in a case yet", "wait"), el("div", { class: "actions" }, el("button", { class: "btn btn-small", type: "button", onclick: () => newCase(list.map((x) => x.no), r) }, "Open a case"))), facts([["First found", time(e.at)], ["Call", e.call], ["Incident", e.inc && toCall(e.inc)], ["Officers", [...new Set(list.map((x) => x.by))].join(", ")]])), b.el,
      i && callBox(i), ...S.cad.reports.filter((x) => x === r || (x.inc && list.some((e) => e.inc === x.inc) && !caseFor(x))).map(reportBox));
    bench = b;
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
    for (const e of c.items.map(piece)) if (e?.result?.name && e.kind !== "cheek") add(e.result.name, `${e.kind === "shoe" ? "Shoe print" : "DNA match"}, ${e.no}`, "Suspect");
    for (const e of c.items.map(piece)) if (e?.result) for (const name of matched(e)) add(name, e.gun ? `Fingerprint on the gun, ${e.no}` : `Fingerprint match, ${e.no}`, "Suspect");
    for (const v of carsOf(c)) add(v.owner, `Registered owner of ${v.plate}`, "Victim");
    for (const p of S.cad.property) if (p.hit && reportsOf(c).some((r) => r.dr === p.hit)) add(p.who, `Pawned ${p.text || p.key}`, "Suspect");
    for (const n of c.incs) { const i = S.cad.calls.find((x) => x.num === n); if (i?.from?.name?.includes(" ") && !i.from.phone.startsWith("(800)")) add(i.from.name, "Called it in", "Witness"); }
    return [...out.values()];
  }
  // Other cases with the same blood, person or plate in them
  function related(c) {
    const out = new Map(), add = (o, why) => { if (o && o !== c && !c.links.includes(o.id)) out.set(o.id, [...new Set([...(out.get(o.id) || []), why])]); };
    for (const e of c.items.map(piece)) for (const no of e?.result?.same || []) { const x = piece(no); if (x) add(caseWith(x), e.gun ? "same gun" : ["tool", "bar"].includes(e.kind) ? "same tool" : e.kind === "shoe" ? "same shoes" : "same DNA"); }
    for (const e of c.items.map(piece)) { const x = e?.result?.tool && piece(e.result.tool); if (x) add(caseWith(x), e.kind === "shoe" ? "same shoes" : "same tool"); }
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

  // what was taken, and where it turned up
  function gone(c) {
    const some = S.cad.property.filter((p) => p.dr && reportsOf(c).some((r) => r.dr === p.dr) && p.status !== "PAWNED"), seen = (p) => S.cad.property.filter((x) => x.status === "PAWNED" && x.key === p.key && x.hit);
    return some.length ? [box("Stolen property", null, some.map((p) => el("div", { class: "row" }, el("div", {}, el("b", {}, el("a", { class: "serial", href: look(p.key) }, p.key)), el("p", {}, p.desc.replace(/ DR \d{9}$/, "")), seen(p).map((x) => el("p", { class: "hot" }, "Pawned by ", man(x.who), `, ${x.by}, ${x.date}`))))))] : [];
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

    const calls = c.incs.map((n) => S.cad.calls.find((i) => i.num === n)).filter(Boolean), b = items.length ? makeBench(items, c, c.id) : null, cork = el("section", { class: "box is-cork" });
    main.replaceChildren(up(),
      el("section", { class: "case-head" }, el("div", { class: "top" }, el("h1", {}, `DR ${c.id}`), caseTag(c), el("h2", {}, c.type),
        el("div", { class: "actions" }, S.me.supervisor ? small("Assign", assign) : S.me.cid && !c.lead && small("Take this case", (b) => act({ action: "lead", id: c.id, cid: S.me.cid }, b)), c.may && [small("Edit", edit), small("Status", status)], free.length > 0 && small("Add evidence", pick), items.length > 0 && small("Board", () => cork.scrollIntoView({ behavior: "smooth" })))),
        facts([["Place", c.place], ["Detective", c.lead ? `${c.lead.name}, ${c.lead.serial}` : "Nobody yet"], ["Incident", c.incs.length > 0 && c.incs.map((n, i) => [i ? ", " : "", toCall(n)])], ["Opened", `${time(c.at)}, ${c.by.name}`]])),
      b ? b.el : box("Evidence", null, none("Nothing in this case yet.")),
      el("div", { class: "cols" },
        el("div", {},
          c.summary && box("What happened", null, el("p", { class: "write" }, c.summary)),
          box("Notes and timeline", null, noteForm, feedOf(feed))),
        el("div", {},
          box("People", small("Add a person", () => personForm(c)), c.people.map((p) => personRow(c, p)), !c.people.length && !names.length && none("Nobody yet."),
            names.length > 0 && el("div", { class: "maybe" }, names.map((n) => el("div", { class: "row" }, face(n.name), el("div", {}, el("b", {}, man(n.name)), wanted(n.name) && tag("Wanted", "bad"), el("p", {}, n.why)), small("Add", () => personForm(c, { name: n.name, role: n.role })))))),
          ...gone(c),
          (cars.length > 0 || c.may) && box("Vehicles", small("Add a vehicle", addCar), cars.length ? cars.map((v) => el("div", { class: "row" }, plate(v.plate), el("div", {}, el("b", {}, v.no ? el("a", { href: `#${v.no}` }, v.name) : v.name || "Vehicle"), v.hot && el("p", { class: "hot" }, v.hot), v.wrong.length > 0 && el("p", {}, listed(v.wrong)), v.owner && el("p", {}, "Registered to ", man(v.owner)), v.text && el("p", {}, v.text),
            v.vid && c.may && el("p", {}, word("Take out", (b) => act({ action: "carRemove", id: c.id, vid: v.vid }, b)))))) : none("None yet.")),
          ...calls.map(callBox),
          (c.links.length > 0 || rel.length > 0) && box("Connected cases", null, c.links.map((id) => S.cases.find((o) => o.id === id)).filter(Boolean).map((o) => el("div", { class: "row" }, el("div", {}, el("a", { class: "dr", href: `#${o.id}` }, o.id), caseTag(o), el("p", {}, `${o.type}, ${o.place}`)), c.may && word("Remove", (b) => act({ action: "unlink", id: c.id, to: o.id }, b)))),
            rel.length > 0 && el("div", { class: "maybe" }, rel.map(({ c: o, why }) => el("div", { class: "row" }, el("div", {}, el("a", { class: "dr", href: `#${o.id}` }, o.id), el("p", {}, `${o.type}: ${why.join(", ")}`)), small("Link", (b) => act({ action: "link", id: c.id, to: o.id }, b)))))))),
      ...reportsOf(c).map(reportBox), items.length > 0 && cork);
    bench = b;
    if (items.length) boardPage(c, cork);
  }
  let whole = null;                              // the case whose timeline somebody opened in full
  function feedOf(feed) {
    const list = el("ul", { class: "feed" }), rows = feed.map((f) => el("li", { class: f.cls || null }, el("time", {}, time(f.at)), ...f.body)), key = shown;
    list.append(...(whole === key || rows.length < 9 ? rows : rows.slice(0, 8)));
    return [list, list.children.length < rows.length && el("p", {}, word(`Show all ${rows.length}`, (b) => { whole = key; b.parentElement.remove(); list.append(...rows.slice(8)); }))];
  }
  // somebody in a case: everything that is known, nobody has to open anything for it
  function personRow(c, p) {
    const r = S.people[p.name] || {}, P = personOf(p.name), ties = P.items.filter((x) => c.items.includes(x.e.no)), other = P.cases.filter((x) => x.c !== c);
    return el("div", { class: "row is-man" }, face(p.name), el("div", {}, el("b", {}, man(p.name)), roleTag(p.role), wanted(p.name) && tag("Wanted", "bad"),
      el("p", {}, [(p.dob || r.dob) && `Born ${p.dob || r.dob}`, p.phone || r.phone, r.ol && `License ${r.ol}`, r.addr?.replace(/,.*/, "")].filter(Boolean).join(", ")),
      (r.warrants || []).map((w) => el("p", { class: "hot" }, ["Warrant: " + w.offense, w.bail && `bail $${w.bail.toLocaleString("en-US")}`].filter(Boolean).join(", "))), (r.alerts || []).map((a) => el("p", { class: "hot" }, a.text)),
      ties.length > 0 && el("p", { class: "told" }, ties.map((x, i) => [i ? ", " : "", `${x.why.join(", ")} `, el("a", { href: `#${x.e.no}` }, x.e.no)])),
      other.length > 0 && el("p", {}, "Also in ", other.map((x, i) => [i ? ", " : "", el("a", { href: `#${x.c.id}` }, x.c.id), ` (${x.p.role.toLowerCase()})`])),
      p.text && el("p", { class: "told" }, p.text), el("p", {}, word("Change", () => personForm(c, p)), c.may && [" · ", word("Take out", (b) => act({ action: "personRemove", id: c.id, pid: p.id }, b))])));
  }
  const reportBox = (r) => { const b = box(plain(r.type), el("span", { class: "muted" }, toReport(r.dr)), paper(r)); b.classList.add("is-paper"); return b; };
  const callBox = (i) => box("Call", el("span", { class: "muted" }, toCall(i.num)), el("b", {}, i.type), live(i), el("p", { class: "muted" }, [i.loc, time(i.at), i.units.join(", ")].filter(Boolean).join(", ")), i.from && el("p", {}, "Called in by ", i.from.name?.includes(" ") && S.names.includes(i.from.name) ? man(i.from.name) : i.from.name, i.from.phone && `, ${i.from.phone}`), i.text && el("p", { class: "write is-typed" }, i.text));
  const paper = (r) => { const p = LAPDForms.paper({ ...r, ...stamp(r.at) }); p.addEventListener("click", () => p.classList.toggle("is-big")); return el("div", { class: "desk-paper" }, p); };
  const stamp = (at) => { const d = at ? new Date(at * 1000).toLocaleString("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).split(", ") : ["", ""]; return { date: d[0], time: d[1].replace(/^24/, "00") }; };
  const kindOf = (r) => `${r.type} ${r.f?.crime || ""}`.trim(), placeOf = (r) => r.f?.loc || r.f?.aloc || /^LOCATION: (.+)$/m.exec(r.text || "")?.[1];

  // ---------- evidence ----------

  const KINDS = [["all", "All", () => true], ["swabs", "Swabs", (e) => ["blood", "cheek", "body"].includes(e.kind)], ["cars", "Vehicles", (e) => !!e.car], ["prints", "Fingerprints", (e) => ["print", "hand"].includes(e.kind)], ["guns", "Guns and casings", (e) => ["gun", "casing"].includes(e.kind)], ["shoes", "Shoe prints", (e) => ["shoe", "sole"].includes(e.kind)], ["tools", "Tool marks", (e) => ["tool", "bar"].includes(e.kind)], ["photos", "Photos", (e) => e.kind === "photo"], ["stills", "Camera stills", (e) => e.kind === "still"], ["lab", "At the lab", (e) => e.status === "lab"], ["done", "Results", (e) => !!e.result]];
  function evidencePage() {
    const some = S.evidence.filter(KINDS.find((k) => k[0] === kind)[2]);
    const groups = new Map();
    for (const e of some) { const k = caseWith(e)?.id || e.scene || ""; groups.set(k, [...(groups.get(k) || []), e]); }
    const rest = groups.get("");
    if (rest) { groups.delete(""); groups.set("", rest); }
    main.replaceChildren(el("div", { class: "title" }, el("h1", {}, "Evidence")), el("div", { class: "tabs" }, KINDS.map(([k, label, f]) => el("button", { type: "button", "aria-pressed": String(k === kind), onclick: () => { kind = k; evidencePage(); } }, `${label} (${S.evidence.filter(f).length})`))),
      ...(some.length ? [...groups].map(([k, list]) => {
        const c = caseWith(list[0]), e = list.at(-1);
        return el("section", { class: "group" }, el("div", { class: "head" }, c ? el("h2", {}, el("a", { href: `#${c.id}` }, `DR ${c.id}`), el("small", {}, `${c.type}, ${c.place}`)) : k ? el("h2", {}, el("a", { href: `#scene/${k}` }, e.place || "Unknown place"), el("small", {}, [time(e.at), e.call].filter(Boolean).join(", "))) : el("h2", {}, "Other evidence"),
          c ? caseTag(c) : k && small("Open a case", () => { const l = S.evidence.filter((x) => x.scene === k && !caseWith(x)); newCase(l.map((x) => x.no), told(l)); })), el("div", { class: "grid", "data-list": nos(list) }, list.map((x) => card(x, false, c ? c.place : e.place))));
      }) : [none("No evidence yet.")]));
  }

  // ---------- one piece of evidence: photo and everything we know, over the page you're on ----------

  const FINGER = ["Thumb", "Index finger", "Middle finger", "Ring finger", "Little finger"];
  const numbers = (l) => l.map((no, k) => [k ? ", " : "", el("a", { href: `#${no}` }, no)]);
  function lifts(e) {
    const of = (i) => e.result?.prints[i];
    return el("div", { class: "lifts" }, e.prints.map((p, i) => el("figure", {}, fingerprint(p.seed, p.touch), el("figcaption", {}, el("b", {}, e.kind === "hand" ? FINGER[i] : e.gun ? "On the gun" : listed(p.where)),
      e.result && (of(i)?.name ? ["Matches ", man(of(i).name)] : "No match on file"), of(i)?.same.length > 0 && el("div", {}, "Same person: ", numbers(of(i).same))))));
  }
  function stage(f) {
    if (!f.photo) return f.e.prints.length ? lifts(f.e) : f.e.gun || ["shoe", "sole"].includes(f.e.kind) ? picture(f.e) : el("p", {}, "No photo");
    const img = el("img", { src: src(f.e, f.photo), alt: `Photo ${f.photo} of ${f.e.no}`, draggable: "false" });
    const aim = (m) => { const b = img.getBoundingClientRect(), k = img.classList.contains("near") ? 2.4 : 1; if (k === 1) img.style.transformOrigin = `${((m.clientX - b.left) / b.width) * 100}% ${((m.clientY - b.top) / b.height) * 100}%`; };
    img.addEventListener("click", (m) => { aim(m); img.classList.toggle("near"); });
    img.addEventListener("error", () => img.replaceWith(el("p", {}, "No photo")));
    return img;
  }
  // one piece next to its photo: what it is, what the lab says, and where it went
  function pieceOf(e, c, home) {
    const v = e.car || e.from, open = S.cases.filter((o) => o.status === "open"), own = caseWith(e);
    const same = (heading, l) => l.length > 0 && el("p", {}, `${heading} `, numbers(l));
    const join = () => ask("Add to a case", "Add", (d, b) => act({ action: "add", id: d.id, items: [e.no] }, b), field("Case", select("id", open.map((o) => ({ value: o.id, label: `${o.id}, ${o.type}, ${o.place}` })))));
    const guns = (e.result?.guns || []).map((g, i) => el("p", {}, e.result.guns.length > 1 && `Gun ${i + 1}, ${many(g.n, "casing")}: `, g.gun ? [`${g.label}, `, el("a", { class: "serial", href: look(g.serial) }, g.serial), ", ", el("a", { href: `#${g.gun}` }, g.gun)] : "unknown gun", g.same.length > 0 && [", also fired the casings in ", numbers(g.same)]));
    const went = [["Found", e.at], ["photo", e.photo], ["sealed", e.bagAt], ["at the lab", e.labAt], ["result", e.doneAt]].filter(([, t]) => t).map(([k, t], i, l) => `${k} ${i && time(t).slice(0, 10) === time(l[i - 1][1]).slice(0, 10) ? time(t).slice(11) : time(t)}`).join(", ");
    return el("section", { class: "piece" }, el("div", { class: "piece-top" }, marker(e), el("b", {}, e.no), el("span", {}, KIND[e.kind] || "Evidence"), stateTag(e)),
      e.result && el("p", { class: "result" }, result(e)), (!e.spot || e.kind === "shoe") && what(e) && el("p", { class: "told" }, what(e)),
      e.seen.length > 0 && el("ul", { class: "wrong" }, e.seen.map((w) => el("li", {}, w))), e.prints.length > 0 && e.kind !== "hand" && lifts(e),
      e.result && e.kind !== "casing" && e.kind !== "print" && same(e.gun ? "Casings from this gun:" : ["tool", "bar"].includes(e.kind) ? "Same tool:" : e.kind === "shoe" ? "Same shoes:" : "Same DNA:", e.result.same), e.result?.tool && same(e.kind === "shoe" ? "Shoes on file:" : "The tool:", [e.result.tool]), guns,
      e.gun && [el("p", {}, "Serial number ", el("a", { class: "serial", href: look(e.gun.serial) }, e.gun.serial), e.gun.cal && `, ${e.gun.cal}`), e.gun.file && el("p", {}, e.gun.file), e.gun.hot && el("p", { class: "hot" }, e.gun.hot), e.gun.back && el("p", {}, `Given back ${time(e.gun.back)}`)],
      v && el("div", { class: "row" }, plate(v.plate), el("div", {}, el("b", {}, carName(v)), v.hot && el("p", { class: "hot" }, v.hot), v.owner && el("p", {}, "Registered to ", man(v.owner)), v.reg && el("p", {}, `Registration ${v.reg.toLowerCase()}`))), v?.wrong?.length > 0 && el("ul", { class: "wrong" }, v.wrong.map((w) => el("li", {}, w))),
      e.name && el("p", {}, "Person: ", man(e.name)),
      el("p", { class: "went" }, [went, e.by, !(c || home) && e.place].filter(Boolean).join(", ")),
      c ? c.may && el("p", {}, word("Take out of this case", (b) => act({ action: "remove", id: c.id, no: e.no }, b)))
        : own ? el("p", {}, "Case ", el("a", { class: "dr", href: `#${own.id}` }, own.id)) : !e.scene && el("div", { class: "actions" }, small("Open a case", () => newCase([e.no])), open.length > 0 && small("Add to a case", join)));
  }
  // everything of one door, window or drawer lies together
  function spots(list) {
    const out = new Map();
    for (const e of [...list].sort((a, b) => a.at - b.at)) { const k = e.with || e.no; out.set(k, [...(out.get(k) || []), e]); }
    return [...out.values()].map((l) => l.sort((a, b) => !!b.photo - !!a.photo));
  }
  // the light table: all photos to pick from, the chosen one big, and everything about it next to it. id = what it is remembered by
  function makeBench(list, c, id, no) {
    const groups = spots(list), all = groups.map((l) => { const f = l.flatMap((e) => Array.from({ length: e.photo ? Math.max(1, e.photos || 1) : 0 }, (_, i) => ({ e, photo: i + 1 }))); return f.length ? f : [{ e: l.find((e) => e.prints.length || e.gun) || l[0] }]; });
    const btn = (cls, label, sign, d) => el("button", { class: cls, type: "button", "aria-label": label, onclick: () => step(d) }, sign);
    const pic = el("div", { class: "view-pic" }), strip = el("div", { class: "bench-more" }), side = el("div", { class: "bench-side" }), prev = btn("view-step", "Previous", "‹", -1), next = btn("view-step is-next", "Next", "›", 1);
    const short = (l) => { const m = l.map((e) => e.result && (e.result.name || matched(e)[0])).find(Boolean), k = [...new Set(l.filter((e) => e.kind !== "photo").map((e) => KIND[e.kind]))]; return [m && el("small", { class: "is-hit" }, m), el("small", {}, l[0].spot ? (k.length ? listed(k) : "Photo") : KIND[l[0].kind])]; };
    const tiles = el("div", { class: "bench-tiles" }, groups.map((l, g) => el("button", { type: "button", onclick: () => put(g, 0, true) }, picture(l[0]), el("b", {}, l[0].spot || what(l[0]) || l[0].no), short(l))));
    const box_ = el("section", { class: "bench", tabindex: "-1", "aria-label": "Evidence" }, el("div", { class: "bench-pic" }, pic, prev, next, strip), side, groups.length > 1 && tiles);
    let g = -1, f = 0;
    const has = (n) => groups.findIndex((l) => l.some((e) => e.no === n));
    function put(G, F = 0, by) {
      const fresh = G !== g;
      [g, f] = [G, F];
      const l = groups[g], some = all[g], x = some[f];
      pic.replaceChildren(stage(x));
      pic.classList.toggle("is-paper", !x.photo && (x.e.prints.length > 0));
      if (fresh) {
        side.replaceChildren(...[l[0].spot && el("h2", {}, l[0].spot), ...l.map((e) => pieceOf(e, c, !!id))].filter(Boolean));
        side.scrollTop = 0;
        strip.hidden = some.length < 2;
        strip.replaceChildren(...some.map((y, n) => el("button", { type: "button", "aria-label": `Photo ${n + 1}`, onclick: () => put(g, n, true) }, picture(y.e, y.photo))));
        [...tiles.children].forEach((b, n) => b.setAttribute("aria-current", String(n === g)));
      }
      [...strip.children].forEach((b, n) => b.setAttribute("aria-current", String(n === f)));
      prev.disabled = g === 0 && f === 0;
      next.disabled = g === groups.length - 1 && f === some.length - 1;
      if (id) picked[id] = l[0].no;
      for (const d of [1, -1]) { const y = some[f + d] || all[g + d]?.[0]; if (y?.photo) new Image().src = src(y.e, y.photo); }
      if (by) history.replaceState(history.state?.over ? history.state : { page: true, of: shown }, "", `#${l[0].no}`);
      if (by && box_.closest(".view")) { view.no = l[0].no; document.title = `${view.no} · LAPD · THE 213`; }
    }
    function step(d) { const some = all[g]; if (some[f + d]) put(g, f + d, true); else if (groups[g + d]) put(g + d, d < 0 ? all[g + d].length - 1 : 0, true); }
    box_.addEventListener("keydown", (x) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[x.key]; if (d && !/^(INPUT|TEXTAREA|SELECT)$/.test(x.target.tagName)) { x.preventDefault(); step(d); } });
    let from = null;
    pic.addEventListener("touchstart", (x) => { from = x.touches.length === 1 ? x.touches[0].clientX : null; }, { passive: true });
    pic.addEventListener("touchend", (x) => { const d = from === null ? 0 : x.changedTouches[0].clientX - from; from = null; if (Math.abs(d) > 50 && (window.visualViewport?.scale || 1) < 1.05) step(d < 0 ? 1 : -1); });
    put(Math.max(0, has(no || picked[id])));
    return { el: box_, has: (n) => has(n) >= 0, go: (n) => { if (has(n) !== g) put(has(n)); } };
  }
  // evidence that isn't on the page under it: the same light table, over the whole screen
  function open(no) {
    const e = piece(no), ring = view?.ring.includes(no) ? view.ring : document.querySelector(`[data-list~="${no}"]`)?.dataset.list.split(" ") || caseWith(e)?.items || (e.scene ? S.evidence.filter((x) => x.scene === e.scene).map((x) => x.no) : [no]);
    if (view && view.no === no && view.fresh === S) return;
    if (!view) {
      view = { base: depth, box: el("dialog", { class: "view", "aria-label": "Evidence" }) };
      view.box.addEventListener("cancel", (x) => { x.preventDefault(); leave(); });
      document.body.append(view.box);
      view.box.showModal();
    }
    Object.assign(view, { ring, no, fresh: S });
    const b = makeBench(ring.map(piece).filter(Boolean), null, null, no);
    view.box.replaceChildren(el("button", { class: "view-close", type: "button", "aria-label": "Close", onclick: leave }, "×"), b.el);
    b.el.focus({ preventScroll: true });
    document.title = `${no} · LAPD · THE 213`;
  }
  // closed: back to where he was, not a page further
  const under = () => { history.replaceState({ page: true }, "", `#${shown}`); depth = 0; draw(); };
  function leave() { const d = depth - (view?.base || 0); if (history.state?.over && d > 0) history.go(-d); else under(); }
  function leaveSheet() { if (find) find.value = ""; if (history.state?.over) history.go(-depth); else under(); }
  function shut() { if (view) { view.box.close(); view.box.remove(); view = null; } }
  function sheetTo(at, fresh) {
    if (!at) { flap?.el.remove(); flap = null; document.body.classList.remove("has-sheet"); return; }
    if (!flap) {
      const body = el("div", { class: "sheet-in" });
      flap = { body, el: el("aside", { class: "sheet", "aria-label": "Details" }, el("button", { class: "view-close", type: "button", "aria-label": "Close", onclick: leaveSheet }, "×"), body) };
      document.body.append(flap.el);
      document.body.classList.add("has-sheet");
    }
    if (!fresh && flap.at === at) return;
    const top = flap.at === at ? flap.body.scrollTop : 0, was = main, [id, sub = ""] = at.split("/");
    flap.at = at;
    flap.el.classList.toggle("is-doc", id === "report");
    main = flap.body;
    try { if (id === "person") personPage(at.slice(7)); else if (id === "report") reportPage(sub); else if (id === "call") callPage(sub); else main.replaceChildren(...found(at.slice(7))); } finally { main = was; }
    flap.body.scrollTop = top;
  }

  // ---------- people ----------

  const WORD = { BRO: "Brown", BRN: "Brown", BLK: "Black", BLN: "Blond", BLU: "Blue", GRN: "Green", GRY: "Gray", HAZ: "Hazel", RED: "Red", WHI: "White", SDY: "Sandy", BAL: "Bald", MAR: "Maroon", PNK: "Pink", MUL: "Multicolored" };
  const shade = (v) => v && (WORD[v.slice(0, 3)] || upper(v.toLowerCase()));
  const feet = (v) => v && v.replace(/^(\d)-(\d+)$/, (_, a, b) => `${a}'${b.padStart(2, "0")}"`);
  const pounds = (v) => v && (/lb/.test(v) ? v : `${v} lb`);
  const SIDE = ["Suspect", "Arrested", "Person of interest"];
  // why this person is in a piece of evidence
  function tiesTo(e, name) {
    return [e.result?.name === name && e.kind !== "cheek" && (e.kind === "shoe" ? "Shoe print" : "DNA match"), e.name === name && KIND[e.kind], matched(e).includes(name) && (e.gun ? "Fingerprint on the gun" : "Fingerprint match"), (e.car?.owner === name || e.from?.owner === name) && "Registered owner", owners(e) === name && "Gun registered to them"].filter(Boolean);
  }
  function personOf(name) {
    const cases = S.cases.map((c) => ({ c, p: c.people.find((x) => x.name === name) })).filter((x) => x.p), items = S.evidence.map((e) => ({ e, why: tiesTo(e, name) })).filter((x) => x.why.length);
    const files = [...S.cad.calls.flatMap((c) => [c.from?.name === name && { at: c.at, why: "Called 911", c }, c.persons.includes(name) && { at: c.at, why: "On the call", c }]), ...S.cad.reports.filter((r) => r.persons === name).map((r) => ({ at: r.at, why: r.type === "ARREST REPORT" ? "Arrested" : r.type === "BURGLARY" || r.type === "INVESTIGATIVE REPORT" ? "Victim" : "On a report", r })),
      ...S.cad.property.filter((p) => p.who === name).map((p) => ({ at: p.at, why: "Pawned", p }))].filter(Boolean).sort((a, b) => b.at - a.at);
    return { name, cases, items, files, roles: [...new Set(cases.map((x) => x.p.role))], lab: items.some((x) => x.why.some((w) => /match|on the gun|Shoe print$/.test(w))) };
  }
  const FOLK = [["all", "All", () => true], ["side", "Suspects", (p) => p.lab || p.roles.some((r) => SIDE.includes(r))], ["wanted", "Wanted", (p) => wanted(p.name)], ["others", "Victims and witnesses", (p) => p.roles.some((r) => ["Victim", "Witness"].includes(r))]];
  const folks = () => S.folk ||= S.names.map(personOf).filter((p) => p.cases.length || p.items.length || p.files.some((x) => x.r || x.p?.hit));
  function peoplePage() {
    const all = [...folks()].sort((a, b) => FOLK[1][2](b) - FOLK[1][2](a) || a.name.localeCompare(b.name)), some = all.filter(FOLK.find((k) => k[0] === folk)[2]);
    main.replaceChildren(el("div", { class: "title" }, el("h1", {}, "People")), el("div", { class: "tabs" }, FOLK.map(([k, label, f]) => el("button", { type: "button", "aria-pressed": String(k === folk), onclick: () => { folk = k; peoplePage(); } }, `${label} (${all.filter(f).length})`))),
      some.length ? el("div", { class: "folk" }, some.map((p) => el("a", { class: "one", href: `#person/${encodeURIComponent(p.name)}` }, face(p.name), el("div", {}, el("b", {}, p.name), S.people[p.name]?.dob && el("p", {}, `Born ${S.people[p.name].dob}`),
        el("div", { class: "tags" }, wanted(p.name) && tag("Wanted", "bad"), p.roles.map(roleTag), !p.roles.length && p.lab && tag("Lab match", "wait")), el("p", {}, [p.cases.length && many(p.cases.length, "case"), p.items.length && many(p.items.length, "item"), !p.cases.length && !p.items.length && (p.files.some((x) => x.r) ? "Victim in a report" : "Pawned stolen property")].filter(Boolean).join(", ")))))) : none("Nobody here."));
  }
  function personPage(name) {
    if (!S.names.includes(name)) return main.replaceChildren(el("h1", {}, name), none("Nothing on record here."));
    const r = S.people[name] || {}, P = personOf(name), told = P.cases.map((x) => x.p), dob = r.dob || told.map((p) => p.dob).find(Boolean), phones = [...new Set([r.phone, ...told.map((p) => p.phone)].filter(Boolean))];
    const why = new Map(P.items.map((x) => [x.e.no, x.why])), items = P.items.map((x) => x.e).sort((a, b) => b.at - a.at), cars = new Map(), guns = items.filter((e) => e.gun), others = new Map();
    for (const e of items) for (const v of [e.car, e.from]) if (v?.plate && v.owner === name && !cars.has(v.plate)) cars.set(v.plate, { v, e });
    for (const { c } of P.cases) for (const p of c.people) if (p.name !== name) others.set(p.name, [...(others.get(p.name) || []), { c, p }]);
    const inside = S.cases.filter((c) => !P.cases.some((x) => x.c === c) && c.items.some((no) => why.has(no))), notes = S.about[name] || [];
    const write = area("text", { rows: 3, maxlength: 2000, placeholder: "Write a note", "aria-label": "Write a note", required: true });
    const form = el("form", {}, write, el("div", { class: "form-end", style: "margin-top:10px" }, el("button", { class: "btn btn-small", type: "submit" }, "Add note")));
    form.addEventListener("submit", (e) => { e.preventDefault(); act({ action: "about", name, text: write.value }, form.querySelector("button")); });
    const open = S.cases.filter((c) => c.status === "open" && !c.people.some((p) => p.name === name));
    const join = () => ask("Add to a case", "Add", (d, b) => act({ action: "person", name, ...d }, b), field("Case", select("id", open.map((o) => ({ value: o.id, label: `${o.id}, ${o.type}, ${o.place}` })))), field("In this case", select("role", S.roles, P.lab ? "Suspect" : S.roles[0])));
    main.replaceChildren(
      el("section", { class: "case-head person" }, face(name), el("div", {}, el("div", { class: "top" }, el("h1", {}, name), wanted(name) && tag("Wanted", "bad"), P.roles.map(roleTag)),
        facts([["Born", dob], r.sex && ["Sex", { M: "Male", F: "Female" }[r.sex] || r.sex], r.hgt && ["Height", feet(r.hgt)], r.wgt && ["Weight", pounds(r.wgt)], r.hair && ["Hair", shade(r.hair)], r.eyes && ["Eyes", shade(r.eyes)], ["Phone", phones.join(", ")], r.ol && ["License", [r.ol, r.license && r.license.toLowerCase()].filter(Boolean).join(", ")], ["Address", r.addr && link(r.addr.replace(/,.*/, ""))]]),
        open.length > 0 && el("div", { class: "actions" }, small("Add to a case", join)))),
      el("div", { class: "cols" },
        el("div", {},
          (r.warrants?.length > 0 || r.alerts?.length > 0) && el("section", { class: "box alarm" }, r.warrants.map((w) => el("p", {}, el("b", {}, "Warrant: "), [w.offense, w.bail && `bail $${w.bail.toLocaleString("en-US")}`, w.date].filter(Boolean).join(", "))), r.alerts.map((a) => el("p", {}, el("b", {}, "Caution: "), [a.text, a.date].filter(Boolean).join(", ")))),
          box("Cases", null, P.cases.length || inside.length ? [...P.cases.map(({ c, p }) => el("div", { class: "row" }, el("div", {}, el("a", { class: "dr", href: `#${c.id}` }, c.id), caseTag(c), roleTag(p.role), el("p", {}, `${c.type}, ${c.place}`), p.text && el("p", { class: "told" }, p.text)))),
            ...inside.map((c) => el("div", { class: "row" }, el("div", {}, el("a", { class: "dr", href: `#${c.id}` }, c.id), caseTag(c), el("p", {}, `${c.type}, ${c.place}`), el("p", { class: "told" }, [...new Set(c.items.flatMap((no) => why.get(no) || []))].join(", ")))))] : none("Not in a case.")),
          box("Evidence", null, items.length ? el("div", { class: "items", "data-list": nos(items) }, items.map((e) => { const a = card(e, true); a.lastChild.append(el("p", { class: "found" }, why.get(e.no).join(", "))); a.lastChild.querySelectorAll(".found").length > 1 && e.result && a.lastChild.querySelectorAll(".found")[a.lastChild.querySelectorAll(".found").length - 2].remove(); return a; })) : none("Nothing yet."))),
        el("div", {},
          box("Notes", null, form, notes.length > 0 && el("ul", { class: "feed" }, [...notes].reverse().map((n) => el("li", { class: "is-note" }, el("time", {}, time(n.at)), el("b", {}, n.by.name), el("p", {}, n.text), (n.mine || S.me.supervisor) && word("Delete", (b) => act({ action: "aboutRemove", name, nid: n.id }, b)))))),
          cars.size > 0 && box("Vehicles", null, [...cars.values()].map(({ v, e }) => el("div", { class: "row" }, plate(v.plate), el("div", {}, el("b", {}, el("a", { href: `#${e.no}` }, carName(v))), v.hot && el("p", { class: "hot" }, v.hot))))),
          P.files.length > 0 && box("Police computer", null, P.files.slice(0, 20).map(({ why, c, r, p }) => el("div", { class: "row" }, el("div", {}, el("b", {}, r ? toReport(r.dr) : c ? toCall(c.num) : p.text || p.key),
            el("p", { class: p?.hit ? "hot" : null }, r ? `${why}, ${r.type.toLowerCase()}` : c ? `${why}, ${c.type}, ${c.loc}` : [`${why} at ${p.by}`, p.key, p.hit && "stolen"].filter(Boolean).join(", ")), p?.hit && el("p", {}, "Report ", toReport(p.hit)), el("p", {}, time(c?.at || r?.at || p?.at)))))),
          guns.length > 0 && box("Guns", null, guns.map((e) => el("div", { class: "row" }, el("div", {}, el("b", {}, el("a", { class: "serial", href: `#${e.no}` }, e.gun.serial)), el("p", {}, [e.gun.label, ...why.get(e.no)].join(", ")), e.gun.hot && el("p", { class: "hot" }, e.gun.hot))))),
          others.size > 0 && box("In the same cases", null, [...others].map(([n, l]) => el("div", { class: "row" }, face(n), el("div", {}, el("b", {}, man(n)), el("p", {}, l.map(({ c, p }) => `${p.role} in ${c.id}`).join(", ")))))))));
  }

  // ---------- the board of a case: cards on pins, strings between them ----------

  const WIDE = 1640, SIZE = { person: [132, 212], item: [176, 172], car: [150, 112], case: [190, 92], note: [176, 120] };
  function cardsOf(c) {
    const out = new Map(), add = (key, n) => { if (!out.has(key)) out.set(key, { key, ...n }); }, items = c.items.map(piece).filter(Boolean).sort((a, b) => a.at - b.at);
    for (const p of c.people) add(`p:${p.name}`, { kind: "person", name: p.name, role: p.role, label: p.name });
    for (const n of [...namesOf(c).map((x) => x.name), ...items.map((e) => e.name)].filter(Boolean)) add(`p:${n}`, { kind: "person", name: n, label: n });
    for (const e of items) add(`e:${e.no}`, { kind: "item", e, label: `${e.no}, ${headline(e)}` });
    for (const v of carsOf(c)) if (v.plate && !items.some((e) => e.car?.plate === v.plate)) add(`v:${v.plate}`, { kind: "car", v, label: `Plate ${v.plate}` });
    for (const o of c.links.map((id) => S.cases.find((x) => x.id === id))) if (o) add(`c:${o.id}`, { kind: "case", c: o, label: `DR ${o.id}` });
    for (const n of c.board.notes) add(`n:${n.id}`, { kind: "note", n, label: n.text.slice(0, 50) });
    return out;
  }
  // what the lab and the computer say about them: nobody has to draw those
  function provenOf(c, cards) {
    const out = new Map(), items = c.items.map(piece).filter(Boolean), car = (plate) => items.find((e) => e.car?.plate === plate)?.no;
    const tie = (a, b, text) => { if (a === b || !cards.has(a) || !cards.has(b)) return; const k = [a, b].sort().join("|"), had = out.get(k); if (!had) out.set(k, { a, b, text: [text] }); else if (!had.text.includes(text)) had.text.push(text); };
    for (const e of items) {
      const me = `e:${e.no}`, v = e.from?.plate && (car(e.from.plate) ? `e:${car(e.from.plate)}` : `v:${e.from.plate}`);
      if (e.result?.name) tie(me, `p:${e.result.name}`, e.kind === "cheek" ? "DNA taken" : e.kind === "shoe" ? "Shoe print" : "DNA match"); else for (const no of e.result?.same || []) tie(me, `e:${no}`, e.gun ? "Fired by this gun" : ["tool", "bar"].includes(e.kind) ? "Same tool" : e.kind === "shoe" ? "Same shoes" : "Same DNA");
      if (e.result?.tool) tie(me, `e:${e.result.tool}`, e.kind === "shoe" ? "These shoes" : "Made with this tool");
      if (e.name && e.name !== e.result?.name) tie(me, `p:${e.name}`, e.kind === "hand" ? "Fingerprints taken" : e.kind === "sole" ? "Shoe prints taken" : "DNA taken");
      for (const n of matched(e)) tie(me, `p:${n}`, "Fingerprint match");
      for (const g of e.result?.guns || []) if (g.gun) tie(me, `e:${g.gun}`, "Fired by this gun"); else for (const no of g.same) tie(me, `e:${no}`, "Same gun");
      if (v) tie(me, v, "Lifted here");
      if (e.car?.owner) tie(me, `p:${e.car.owner}`, "Registered owner");
      if (owners(e)) tie(me, `p:${owners(e)}`, "Gun registered to them");
    }
    for (const x of cards.values()) if (x.kind === "car" && x.v.owner) tie(x.key, `p:${x.v.owner}`, "Registered owner");
    return [...out.values()];
  }
  // where a card hangs until somebody moves it: people in the middle, evidence above and below them
  function hangAll(cards, at) {
    const l = [...cards.values()], of = (...k) => l.filter((x) => k.includes(x.kind)), items = of("item"), half = items.length > 5 ? Math.ceil(items.length / 2) : items.length;
    let y = 46;
    const rows = (list, gap) => { for (let i = 0; i < list.length; i += 7) { const some = list.slice(i, i + 7), sum = some.reduce((a, x) => a + SIZE[x.kind][0] + gap, -gap); let x = (WIDE - sum) / 2; for (const n of some) { [n.x, n.y] = [x, y]; x += SIZE[n.kind][0] + gap; } y += Math.max(...some.map((n) => SIZE[n.kind][1])) + 76; } };
    rows(items.slice(0, half), 52); rows(of("person", "car"), 96); rows([...items.slice(half), ...of("case")], 52); rows(of("note"), 52);
    for (const n of l) if (at[n.key]) [n.x, n.y] = at[n.key];
  }
  function boardPage(c, host) {
    const cards = cardsOf(c), off = c.board.off.filter((k) => cards.has(k)), gone = off.map((k) => cards.get(k)), V = (table_[c.id] ||= { z: 0, x: 0, y: 0 });
    for (const k of off) cards.delete(k);
    hangAll(cards, c.board.at);
    const lines = [...provenOf(c, cards).map((l) => ({ ...l, text: l.text.join(", ") })), ...c.board.lines.filter((l) => cards.has(l.a) && cards.has(l.b)).map((l) => ({ ...l, own: true }))];
    const SVG = (tag, props) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); return e; };
    const svg = SVG("svg", { class: "strings", "aria-hidden": "true" }), over_ = SVG("svg", { class: "strings is-over", "aria-hidden": "true" }), loose = SVG("path", { class: "is-own" }), face_ = el("div", { class: "cork" }), size = el("div", { class: "cork-size" }, face_), frame = el("div", { class: "board", tabindex: "0", role: "group", "aria-label": `Board of case ${c.id}`, "data-list": nos(c.items.map(piece).filter(Boolean)) }, size);

    const quiet = async (data) => { try { S = await call("evidence-do", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }); } catch (e) { toast(e.message, true); draw(true); } };
    const say = (a, b, l) => ask(l ? "String" : "Connect", "Save", (d, btn) => act({ action: "line", id: c.id, a: a || d.a, b: b || d.b, text: d.text }, btn), ...(a ? [el("p", { class: "pair" }, `${cards.get(a).label} – ${cards.get(b).label}`)] : [pick("From", "a"), pick("To", "b")]),
      field("How are they connected?", input("text", { maxlength: 60, value: l?.text || "" })), l?.may && el("p", {}, word("Cut this string", (x) => act({ action: "lineRemove", id: c.id, lid: l.id }, x).then((ok) => ok && document.querySelector("dialog.dialog[open]")?.close()))));
    const pick = (label, name) => field(label, select(name, [...cards.values()].map((x) => ({ value: x.key, label: x.label }))));
    const middle = () => [Math.round((frame.scrollLeft + frame.clientWidth / 2) / V.z - 88), Math.round((frame.scrollTop + frame.clientHeight / 2) / V.z - 60)].map((n) => Math.max(0, n));
    const addNote = () => ask("Add a note", "Add", (d, b) => act({ action: "card", id: c.id, text: d.text, spot: middle() }, b), field("Note", area("text", { rows: 4, maxlength: 300, required: true })));
    const putBack = () => ask("Put back", "Put back", (d, b) => act({ action: "hang", id: c.id, key: d.key, on: true }, b), field("Card", select("key", gone.map((x) => ({ value: x.key, label: x.label })))));

    const inside = { person: (n) => el("a", { href: `#person/${encodeURIComponent(n.name)}`, draggable: "false" }, face(n.name), el("b", {}, n.name), el("span", { class: "tags" }, n.role ? roleTag(n.role) : tag("Not added yet"), wanted(n.name) && tag("Wanted", "bad"))),
      item: (n) => el("a", { href: `#${n.e.no}`, draggable: "false" }, picture(n.e), el("b", {}, n.e.no), el("small", {}, what(n.e) || KIND[n.e.kind])), car: (n) => el("a", { href: look(n.v.plate), draggable: "false" }, el("span", { class: "plate" }, n.v.plate), el("small", {}, n.v.name || "Vehicle")),
      case: (n) => el("a", { href: `#${n.c.id}`, draggable: "false" }, el("b", {}, `DR ${n.c.id}`), el("small", {}, n.c.type)), note: (n) => el("p", {}, n.n.text, el("small", {}, n.n.by.name)) };
    for (const n of cards.values()) {
      const drop = n.kind === "note" ? n.n.may && ((b) => act({ action: "cardRemove", id: c.id, nid: n.n.id }, b)) : (b) => act({ action: "hang", id: c.id, key: n.key }, b);
      n.el = el("div", { class: `hung is-${n.kind}`, "data-key": n.key, style: `width:${SIZE[n.kind][0]}px` }, inside[n.kind](n), el("button", { class: "pin", type: "button", "aria-label": `Connect ${n.label}`, title: "Connect" }), drop && el("button", { class: "drop", type: "button", "aria-label": `Take ${n.label} off the board`, title: n.kind === "note" ? "Delete" : "Take off the board", onclick: (e) => drop(e.currentTarget) }, "×"));
      face_.append(n.el);
    }
    face_.append(svg);
    for (const l of lines) {
      l.path = SVG("path", { class: l.own ? "is-own" : "is-proven" });
      svg.append(l.path);
      l.tag = l.own ? el("button", { class: "label is-own", type: "button", onclick: () => l.may && say(l.a, l.b, l) }, l.text || "•") : el("span", { class: "label" }, l.text);
      face_.append(l.tag);
    }
    over_.append(loose);
    face_.append(over_);
    const pinAt = (n) => [n.x + SIZE[n.kind][0] / 2, n.y - 2];
    const bend = ([ax, ay], [bx, by]) => { const sag = Math.min(70, Math.hypot(bx - ax, by - ay) * .1); return [(ax + bx) / 2, (ay + by) / 2 + sag]; };
    function strings() {
      const taken = [...cards.values()].map((n) => [n.x + 4, n.y + 14, n.x + SIZE[n.kind][0] - 4, n.y + (n.el.offsetHeight || SIZE[n.kind][1])]);
      for (const l of lines) {
        const a = pinAt(cards.get(l.a)), b = pinAt(cards.get(l.b)), m = bend(a, b), w = Math.min(190, 14 + (l.text || "•").length * 6.6), at = (k) => [0, 1].map((i) => (1 - k) ** 2 * a[i] + 2 * (1 - k) * k * m[i] + k * k * b[i]);
        l.path.setAttribute("d", `M${a} Q${m} ${b}`);
        let best = null;
        for (const k of [.5, .45, .55, .4, .6, .35, .65, .3, .7, .25, .75, .2, .8, .15, .85]) { // where the label covers the least
          const [x, y] = at(k), r = [x - w / 2, y - 11, x + w / 2, y + 11], bad = taken.reduce((s, q) => s + Math.max(0, Math.min(r[2], q[2]) - Math.max(r[0], q[0])) * Math.max(0, Math.min(r[3], q[3]) - Math.max(r[1], q[1])) * (q.label ? 4 : 1), 0);
          if (!best || bad < best.bad - 1) best = { bad, x, y, r };
        }
        taken.push(Object.assign(best.r, { label: true }));
        l.tag.style.left = `${best.x}px`; l.tag.style.top = `${best.y}px`;
      }
    }
    function measure() {
      const h = Math.max(700, frame.clientHeight / V.z, ...[...cards.values()].map((n) => n.y + SIZE[n.kind][1] + 90)), w = Math.max(WIDE, frame.clientWidth / V.z, ...[...cards.values()].map((n) => n.x + SIZE[n.kind][0] + 60));
      face_.style.cssText = `width:${w}px;height:${h}px;transform:scale(${V.z})`;
      size.style.cssText = `width:${w * V.z}px;height:${h * V.z}px`;
      for (const s of [svg, over_]) { s.setAttribute("viewBox", `0 0 ${w} ${h}`); s.setAttribute("width", w); s.setAttribute("height", h); }
    }
    const put = (n) => { n.el.style.left = `${n.x}px`; n.el.style.top = `${n.y}px`; };
    function zoom(k) {
      const old = V.z, mx = frame.scrollLeft + frame.clientWidth / 2, my = frame.scrollTop + frame.clientHeight / 2;
      V.z = Math.max(.35, Math.min(1.6, V.z * k));
      measure();
      frame.scrollLeft = mx * V.z / old - frame.clientWidth / 2; frame.scrollTop = my * V.z / old - frame.clientHeight / 2;
    }
    host.replaceChildren(el("div", { class: "head" }, el("h2", {}, "Board"), el("div", { class: "actions" }, small("Connect", () => say()), small("Add a note", addNote), gone.length > 0 && small(`Put back (${gone.length})`, putBack),
      el("span", { class: "zoom" }, el("button", { class: "btn btn-small btn-plain", type: "button", "aria-label": "Zoom out", onclick: () => zoom(1 / 1.25) }, "−"), el("button", { class: "btn btn-small btn-plain", type: "button", "aria-label": "Zoom in", onclick: () => zoom(1.25) }, "+")))), frame);
    if (!V.z) V.z = Math.max(.62, Math.min(1.1, (frame.clientWidth - 2) / WIDE));
    const first = V.seen !== true;
    measure();
    cards.forEach(put);
    strings();
    if (first) { V.seen = true; V.x = Math.max(0, (face_.offsetWidth * V.z - frame.clientWidth) / 2); }
    frame.scrollLeft = V.x; frame.scrollTop = V.y;
    const fit = new ResizeObserver(() => { if (!frame.isConnected) return fit.disconnect(); measure(); });
    fit.observe(frame);
    frame.addEventListener("scroll", () => { V.x = frame.scrollLeft; V.y = frame.scrollTop; }, { passive: true });
    frame.addEventListener("wheel", (e) => { if (e.ctrlKey) { e.preventDefault(); zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1); } }, { passive: false });

    // pull a card somewhere else, pull a string from a pin to another card, or pull the board itself
    const keyOf = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest(".hung")?.dataset.key;
    frame.addEventListener("pointerdown", (e) => {
      if (e.button || e.target.closest(".drop, .label")) return;
      const key = e.target.closest(".hung")?.dataset.key, n = key && cards.get(key), pin = !!e.target.closest(".pin");
      if (!n && e.pointerType !== "mouse") return;             // a finger scrolls by itself
      const from = [e.clientX, e.clientY], was = n ? [n.x, n.y] : [frame.scrollLeft, frame.scrollTop];
      let moved = false;
      held = true;
      const move = (x) => {
        const dx = x.clientX - from[0], dy = x.clientY - from[1];
        if (!moved && Math.hypot(dx, dy) < 5) return;
        moved = true;
        if (pin) {
          const b = face_.getBoundingClientRect(), to = [(x.clientX - b.left) / V.z, (x.clientY - b.top) / V.z], a = pinAt(n), over = keyOf(x);
          loose.setAttribute("d", `M${a} Q${bend(a, to)} ${to}`);
          for (const q of cards.values()) q.el.classList.toggle("is-goal", q.key === over && q !== n);
        } else if (n) {
          [n.x, n.y] = [Math.max(0, was[0] + dx / V.z), Math.max(10, was[1] + dy / V.z)];
          n.el.classList.add("is-held"); put(n); strings();
        } else { frame.scrollLeft = was[0] - dx; frame.scrollTop = was[1] - dy; }
      };
      const end = (x) => {
        for (const [t, f] of [["pointermove", move], ["pointerup", end], ["pointercancel", end]]) removeEventListener(t, f);
        held = false;
        loose.removeAttribute("d");
        for (const q of cards.values()) q.el.classList.remove("is-goal", "is-held");
        if (!moved) { if (pin && x.type === "pointerup" && e.pointerType !== "mouse") return; return; }
        const stop = (k) => { k.preventDefault(); k.stopPropagation(); };
        addEventListener("click", stop, { capture: true, once: true }); setTimeout(() => removeEventListener("click", stop, true), 60);
        if (x.type === "pointercancel") { if (n && !pin) { [n.x, n.y] = was; put(n); strings(); } return; }
        if (pin) { const to = keyOf(x); if (to && to !== key) say(key, to, c.board.lines.find((l) => [l.a, l.b].includes(key) && [l.a, l.b].includes(to))); }
        else if (n) { measure(); c.board.at[key] = [Math.round(n.x), Math.round(n.y)]; quiet({ action: "move", id: c.id, at: { [key]: c.board.at[key] } }); }
      };
      for (const [t, f] of [["pointermove", move], ["pointerup", end], ["pointercancel", end]]) addEventListener(t, f);
      if (!n) e.preventDefault();
    });
  }

  // ---------- the police computer: reports, calls, property ----------

  const plain = (t) => (/^[A-Z]{2,4}$/.test(t) ? t : upper((t || "").toLowerCase())), named = (s) => (s || "").toLowerCase().replace(/(^| )[a-z]/g, (x) => x.toUpperCase());
  const live = (i) => i.open && tag("Open", "wait");
  const callRow = (i) => el("tr", { onclick: (e) => { if (!e.target.closest("a")) location.hash = `call/${i.num}`; } }, el("td", {}, el("a", { class: "dr", href: `#call/${i.num}` }, i.type), live(i), el("small", {}, i.num)), el("td", {}, i.loc, i.text && el("small", {}, i.text.slice(0, 110))), el("td", {}, i.from?.name?.includes(" ") && !i.from.phone.startsWith("(800)") ? man(i.from.name) : i.from?.name || el("span", { class: "muted" }, "None"), i.from?.phone && el("small", {}, i.from.phone)), el("td", {}, time(i.at)));
  const reportRow = (r) => { const c = caseFor(r); return el("tr", { onclick: (e) => { if (!e.target.closest("a")) location.hash = `report/${r.dr}`; } }, el("td", {}, toReport(r.dr), el("small", {}, plain(r.type))), el("td", {}, placeOf(r) || S.cad.calls.find((i) => i.num === r.inc)?.loc || el("span", { class: "muted" }, "None"), r.persons && el("small", {}, r.persons)), el("td", {}, c ? el("a", { href: `#${c.id}` }, `DR ${c.id}`) : el("span", { class: "muted" }, "No case")), el("td", {}, time(r.at), el("small", {}, named(r.by)))); };
  const goodsRow = (p) => el("tr", { onclick: () => { location.hash = look(p.key).slice(1); } }, el("td", {}, el("a", { class: "serial", href: look(p.key) }, p.key)), el("td", {}, p.text || p.desc.replace(/ DR \d{9}$/, ""), p.who && el("small", {}, p.status === "PAWNED" ? "Pawned by " : "Registered to ", man(p.who))), el("td", {}, tag(p.hit ? "Pawned, stolen" : upper((p.status || "").toLowerCase()), p.hit || p.status === "STOLEN" ? "bad" : "")), el("td", {}, p.dr || p.hit ? toReport(p.dr || p.hit) : p.by, el("small", {}, p.date)));
  const sheet = (heads, rows) => el("div", { class: "table-box" }, el("table", { class: "table" }, el("thead", {}, el("tr", {}, heads.map((h) => el("th", {}, h)))), el("tbody", {}, rows)));
  const DESK = { reports: ["Reports", ["DR number", "Location", "Case", "Taken"], reportRow], calls: ["Calls", ["Call", "Location", "Caller", "Received"], callRow], property: ["Property", ["Serial number or mark", "Property", "Status", "Report"], goodsRow] };
  function deskPage() {
    const [, heads, row] = DESK[desk], some = S.cad[desk].slice(0, 200);
    main.replaceChildren(el("div", { class: "title" }, el("h1", {}, "Police computer")), el("div", { class: "tabs" }, Object.entries(DESK).map(([k, [label]]) => el("button", { type: "button", "aria-pressed": String(k === desk), onclick: () => { desk = k; deskPage(); } }, `${label} (${S.cad[k].length})`))),
      some.length ? sheet(heads, some.map(row)) : none("Nothing here yet."));
  }
  function reportPage(n) {
    const r = S.cad.reports.find((x) => x.dr === n);
    if (!r) return main.replaceChildren(el("h1", {}, dr(n)), none("This report isn't here anymore."));
    const c = caseFor(r), i = S.cad.calls.find((x) => x.num === r.inc), goods = S.cad.property.filter((p) => p.dr === n), pawned = S.cad.property.filter((p) => p.hit === n);
    main.replaceChildren(el("section", { class: "case-head" }, el("div", { class: "top" }, el("h1", {}, `DR ${dr(n)}`)), el("h2", {}, [plain(r.type), r.type !== "BURGLARY" && r.f?.crime].filter(Boolean).join(", ")), facts([["Taken", time(r.at)], ["By", [named(r.by), r.serial].filter(Boolean).join(", ")], ["Incident", r.inc && toCall(r.inc)], r.persons && ["Person", r.persons.includes(" ") ? man(r.persons) : r.persons]]),
      el("div", { class: "actions" }, c ? el("a", { class: "btn btn-small", href: `#${c.id}` }, `Case ${c.id}`) : small("Open a case", () => newCase(S.evidence.filter((e) => r.inc && e.inc === r.inc && !caseWith(e)).map((e) => e.no), r)))),
      box("Report", null, paper(r)), el("div", { class: "cols" }, el("div", {},
        pawned.length > 0 && el("section", { class: "box alarm" }, pawned.map((p) => el("p", {}, el("b", {}, "Pawned: "), p.text || p.key, ", by ", man(p.who), `, ${p.by}, ${p.date}`))),
        goods.length > 0 && box("With a serial number or mark", null, goods.map((p) => el("div", { class: "row" }, el("div", {}, el("b", {}, el("a", { class: "serial", href: look(p.key) }, p.key)), el("p", {}, p.desc.replace(/ DR \d{9}$/, "")))))),
        i && box("Call", null, el("div", { class: "row" }, el("div", {}, el("b", {}, toCall(i.num)), el("p", {}, [i.type, i.loc, time(i.at)].join(", "))))))));
  }
  function callPage(n) {
    const i = S.cad.calls.find((x) => x.num === n);
    if (!i) return main.replaceChildren(el("h1", {}, n), none("This call isn't here anymore."));
    const c = S.cases.find((x) => x.incs.includes(n)), reps = S.cad.reports.filter((r) => r.inc === n), items = S.evidence.filter((e) => e.inc === n), open = S.cases.filter((x) => x.status === "open");
    main.replaceChildren(el("section", { class: "case-head" }, el("div", { class: "top" }, el("h1", {}, i.type), live(i)), el("h2", {}, i.loc), facts([["Incident", i.num], ["Received", time(i.at)], ["Caller", i.from?.name?.includes(" ") && !i.from.phone.startsWith("(800)") ? man(i.from.name) : i.from?.name], i.from?.phone && ["Phone", i.from.phone], ["Units", i.units.join(", ")], i.dispo.length > 0 && ["Result", i.dispo.map((d) => upper(d.toLowerCase())).join(", ")]]),
      el("div", { class: "actions" }, c ? el("a", { class: "btn btn-small", href: `#${c.id}` }, `Case ${c.id}`) : open.length > 0 && small("Add to a case", () => ask("Add to a case", "Add", (d, b) => { const o = S.cases.find((x) => x.id === d.id); return act({ action: "incident", id: o.id, incident: n }, b); }, field("Case", select("id", open.map((o) => ({ value: o.id, label: `${o.id}, ${o.type}, ${o.place}` })))))))),
      el("div", { class: "cols" }, el("div", {}, box("Caller said", null, el("p", { class: "write is-typed" }, i.text || "Nothing.")), items.length > 0 && box("Evidence", null, el("div", { class: "items", "data-list": nos(items) }, items.map((e) => card(e, true))))), el("div", {},
        reps.length > 0 && box("Reports", null, reps.map((r) => el("div", { class: "row" }, el("div", {}, el("b", {}, toReport(r.dr)), el("p", {}, plain(r.type)))))),
        i.persons.length > 0 && box("People", null, i.persons.map((p) => el("div", { class: "row" }, el("div", {}, el("b", {}, S.names.includes(p) ? man(p) : p))))),
        i.vehicles.length > 0 && box("Vehicles", null, i.vehicles.map((v) => el("div", { class: "row" }, plate(v)))))));
  }

  // ---------- lookup ----------

  const words = (...a) => a.flat().filter(Boolean).join(" ").toLowerCase();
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
      if (e.result?.name) { const x = person(e.result.name); if (e.kind === "cheek") x.info.push("DNA on file"); else x.lines.push([e.kind === "shoe" ? "Shoe print, " : "DNA match, ", el("a", { href: `#${e.no}` }, e.no), `, ${e.place || ""}`]); }
      const at = [el("a", { href: `#${e.no}` }, e.no), `, ${e.place || ""}`];
      if (e.kind === "hand" && e.name) person(e.name).info.push("Fingerprints on file");
      for (const name of matched(e)) person(name).lines.push([e.gun ? `Fingerprint on a gun (${e.gun.label}, ${e.gun.serial}), ` : `Fingerprint match, ${listed(e.prints.filter((_, i) => e.result.prints[i]?.name === name).flatMap((p) => p.where))}, `, ...at]);
      if (e.from?.plate) { car(e.from.plate, e.from).lines.push(["Fingerprints lifted, ", ...at]); if (e.from.owner) person(e.from.owner); }
      if (e.gun) { const x = guns.get(e.gun.serial) || { ...e.gun, lines: [] }; guns.set(e.gun.serial, x); x.lines.push(["Handed in, ", ...at, `, ${time(e.at)}`]); for (const no of e.result?.same || []) { const o = piece(no); if (o) x.lines.push([`Fired ${many(o.result?.guns.find((g) => g.gun === e.no)?.n || o.count, "casing")}, `, el("a", { href: `#${no}` }, no), `, ${o.place || ""}`]); } }
      if (e.car?.plate) { const x = car(e.car.plate, e.car), c = caseWith(e); x.at.push(e.place); x.lines.push(["Photographed ", el("a", { href: `#${e.no}` }, e.no), `, ${e.place || ""}, ${time(e.at)}`]); if (c) x.lines.push(["In ", el("a", { href: `#${c.id}` }, `DR ${c.id}`), `, ${c.type}`]); if (e.car.owner) person(e.car.owner).lines.push(["Registered owner of ", el("a", { href: look(e.car.plate) }, e.car.plate), `, ${carName(e.car)}`]); }
    }
    for (const n of S.names) { const x = person(n), r = S.people[n]; if (r?.phone) x.phone.push(r.phone); if (!x.lines.length && !x.info.length && r?.addr) x.info.push(r.addr.replace(/,.*/, "")); }
    const P = [...people.values()].filter((x) => hit(words(x.name, x.phone)) || (bare.length > 3 && x.phone.some((n) => (n || "").replace(/\D/g, "").includes(bare))));
    const V = [...cars.values()].filter((x) => hit(words(x.plate, x.name, x.owner, x.at)) || (bare.length > 2 && x.plate.includes(bare)));
    const G = [...guns.values()].filter((x) => hit(words(x.serial, x.label, x.file, x.cal)) || (bare.length > 3 && x.serial.replace(/[^A-Z0-9]/gi, "").toUpperCase().includes(bare)));
    const C = S.cases.filter((c) => hit(words(c.id, `dr ${c.id}`, c.type, c.place, c.summary, c.incs, c.lead?.name, c.people.map((p) => p.name), c.notes.map((n) => n.text), carsOf(c).map((v) => [v.plate, v.name, v.owner]).flat(), c.items.map((no) => { const e = piece(no); return e && [e.result?.name, matched(e), e.gun?.serial, e.result?.guns.map((g) => g.serial)].flat(); }).flat())));
    const E = S.evidence.filter((e) => hit(words(e.no, KIND[e.kind], e.place, e.by, e.serial, e.inc, e.call, e.name, result(e), what(e), e.cal, e.gun?.serial, e.from?.plate, e.from?.owner, e.result?.guns.map((g) => g.serial), e.car && [e.car.plate, e.car.owner, e.car.wrong])));
    const text = (o) => words(Object.values(o).flat().filter((v) => typeof v === "string"), o.from && Object.values(o.from)), near = (v) => bare.length > 3 && (v || "").toUpperCase().replace(/[^A-Z0-9]/g, "").includes(bare);
    const R = S.cad.reports.filter((r) => hit(words(text(r), dr(r.dr)))), L = S.cad.calls.filter((c) => hit(text(c)) || near(c.from?.phone)), M = S.cad.property.filter((p) => hit(text(p)) || near(p.key));
    const part = (heading, n, body) => n > 0 && el("section", { class: "hits" }, el("h2", { class: "sec" }, heading), body);
    const lines = (l) => l.map((x) => el("p", {}, ...x)), FILED = ["DNA on file", "Fingerprints on file"];
    const all = [part("People", P.length, el("div", { class: "box" }, P.slice(0, 30).map((x) => el("div", { class: "row" }, S.names.includes(x.name) && face(x.name), el("div", {}, el("b", {}, S.names.includes(x.name) ? man(x.name) : x.name), wanted(x.name) && [" ", tag("Wanted", "bad")], FILED.filter((f) => x.info.includes(f)).map((f) => [" ", tag(f, "ok")]), x.info.some((i) => !FILED.includes(i)) && el("p", {}, x.info.filter((i) => !FILED.includes(i)).join(", ")), lines(x.lines)))))),
      part("Vehicles", V.length, el("div", { class: "box" }, V.slice(0, 30).map((x) => el("div", { class: "row" }, plate(x.plate), el("div", {}, el("b", {}, x.name || "Vehicle"), x.hot && el("p", { class: "hot" }, x.hot), x.owner && el("p", {}, "Registered to ", link(x.owner)), lines(x.lines)))))),
      part("Guns", G.length, el("div", { class: "box" }, G.slice(0, 30).map((x) => el("div", { class: "row" }, el("div", {}, el("b", { class: "serial" }, x.serial), el("p", {}, [x.label, x.cal].filter(Boolean).join(", ")), x.file && el("p", {}, x.file), x.hot && el("p", { class: "hot" }, x.hot), lines(x.lines)))))),
      part("Cases", C.length, table(C.slice(0, 40))), part("Property", M.length, sheet(DESK.property[1], M.slice(0, 30).map(goodsRow))), part("Reports", R.length, sheet(DESK.reports[1], R.slice(0, 30).map(reportRow))), part("Calls", L.length, sheet(DESK.calls[1], L.slice(0, 30).map(callRow))), part("Evidence", E.length, el("div", { class: "grid", "data-list": nos(E.slice(0, 40)) }, E.slice(0, 40).map((e) => card(e))))].filter(Boolean);
    return all.length ? all : [none("Nothing found.")];
  }

  // ---------- before you're in ----------

  const login = (label, kind) => el("a", { class: kind, href: `${API}/login?to=evidence`, onclick: () => { if (location.hash) sessionStorage.setItem("evidence-page", location.hash); } }, label);
  function gate() {
    find.hidden = nav.hidden = true;
    main = root;
    const failed = new URLSearchParams(location.search).get("login");
    const card = (heading, ...kids) => main.replaceChildren(el("section", { class: "gate" }, el("h1", {}, heading), ...kids));
    const other = () => el("p", { class: "gate-other" }, `Logged in as ${S.me.discord}. `, login("Use another account"));
    if (S.step === "login") return card("Officer login", el("p", {}, failed ? "The Discord login didn't work. Try again." : "For LAPD officers only."), login("Log in with Discord", "btn btn-discord"));
    if (S.step === "refused") return card("No access", el("p", {}, `${S.reason} This site is only for LAPD officers.`), other());
    card("No access yet", el("p", {}, "You get in here as soon as you're in the officer portal."), el("a", { class: "btn", href: "https://lapd.the213.org/portal.html" }, "Officer portal"), other());
  }

  // people, reports, calls and the lookup come as a flap over the page, evidence on the page itself when it is there. fresh = something changed, everything again
  const OVER = /^(person|report|call|lookup)\//;
  function draw(fresh) {
    who.replaceChildren(...(S.me?.name ? [el("span", {}, S.me.name), el("button", { class: "link", type: "button", onclick: logout }, "Log out")] : []));
    if (S.step !== "in") return gate();
    let at = decodeURIComponent(location.hash.slice(1)) || "cases";
    if (at === "lookup") at = "cases";
    at = at.replace(/\/board$/, "");
    const e = piece(at.toUpperCase()), over = !e && OVER.test(at), st = history.state, on = over ? at : e ? (st ? (st.over ? st.sheet : null) : flap?.at) : null;
    const r = over && at.startsWith("report/") && S.cad.reports.find((x) => x.dr === at.slice(7)), home = () => (e ? caseWith(e)?.id || (e.scene ? `scene/${e.scene}` : "evidence") : r && caseFor(r)?.id) || "cases";
    const to = e || over ? st?.under ?? st?.of ?? shown ?? home() : at;
    if (fresh || to !== shown) page(to);
    sheetTo(on, fresh);
    if (e && !on && bench?.has(e.no)) { shut(); bench.go(e.no); } else if (e) open(e.no); else shut();
    if (!e) document.title = title;
  }
  function page(at) {
    const [id] = at.split("/"), c = S.cases.find((x) => x.id === id), on = ["evidence", "computer", "people"].includes(id) ? id : "cases";
    shown = at;
    bench = null;
    main = root;
    find.hidden = nav.hidden = false;
    nav.replaceChildren(...[["cases", "Cases", S.cases.filter((x) => x.status === "open").length], ["people", "People", folks().length], ["evidence", "Evidence", S.evidence.length], ["computer", "Police computer"]].map(([k, label, n]) => el("a", { href: `#${k}`, "aria-current": k === on ? "page" : null }, label, n !== undefined && el("i", {}, n))));
    root.classList.toggle("is-work", on === "cases");
    title = `${c ? `DR ${c.id}` : { computer: "Police computer", evidence: "Evidence", people: "People", cases: "Investigations" }[on]} · LAPD · THE 213`;
    if (on === "people") peoplePage(); else if (on === "evidence") evidencePage(); else if (on === "computer") deskPage(); else work(at);
  }
  let wait;
  const seek = () => {
    const text = find.value.trim(), busy = flap?.at.startsWith("lookup/");
    if (!text) return busy && leaveSheet();
    if (!busy) { location.hash = look(text); return; }
    history.replaceState(history.state, "", look(text));
    sheetTo(`lookup/${text}`);
  };
  find.addEventListener("input", () => { clearTimeout(wait); wait = setTimeout(seek, 180); });
  find.addEventListener("keydown", (e) => { if (e.key === "Enter") { clearTimeout(wait); seek(); } });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && flap && !view && !document.querySelector("dialog[open]")) { e.preventDefault(); leaveSheet(); } });

  async function logout() {
    try { await fetch(`${API}/portal/do`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "logout" }) }); } finally { location.assign("./"); }
  }
  async function load(quiet) {
    try {
      const out = await call("evidence"), same = quiet && JSON.stringify({ ...out, go: 0 }) === JSON.stringify({ ...S, go: 0 });
      // somebody who is writing or looking something up isn't interrupted
      if (quiet && (same || held || document.querySelector("dialog[open]") || (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && document.activeElement !== find) || [...document.querySelectorAll("textarea")].some((t) => t.value))) return;
      S = out;
      draw(true);
    } catch (e) { if (!quiet) main.replaceChildren(none(e.message)); }
  }
  history.scrollRestoration = "manual";
  addEventListener("hashchange", () => {
    if (!S || S.step !== "in") return;
    const was = shown, from = depth, seen = !!view, base = view?.base;
    pos[was] = scrollY;
    draw();
    if (shown !== was) scrollTo(0, history.state?.page ? pos[shown] || 0 : 0);
    if (view || flap) {
      if (!history.state?.over) history.replaceState({ over: from + 1, under: shown, sheet: flap?.at || null, base: view ? (seen ? base : from) : 0 }, "");
      depth = history.state.over;
      if (view) view.base = history.state.base;
      return;
    }
    depth = 0;
    if (!history.state?.page) history.replaceState({ page: true }, "");
    if (bench && shown === was && /^#E\d/.test(location.hash)) root.querySelector(".bench")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });
  const before = sessionStorage.getItem("evidence-page");
  if (before) { sessionStorage.removeItem("evidence-page"); if (!location.hash) history.replaceState(null, "", before); }
  load();
  setInterval(() => { if (!document.hidden && S?.step === "in") load(true); }, 60e3);
})();
