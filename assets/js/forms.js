/* LAPD report forms, drawn after the real ones at the real measurements: Investigative Report 03.01.00 and Arrest Report 05.02.00 (09/16/2022),
   Follow-up Investigation 03.14.00 (10/13) and the narrative sheet that goes with them. One file for the police computer (lapd_mdc), the station
   computers and the investigations site.
   LAPDForms.paper(report)        -> the filled-in form
   LAPDForms.begin(type, start)   -> what is known already: { f, text }
   LAPDForms.fill(type, values, start) -> the form to fill in: { el, values() -> { f, text, persons } }
   report: { dr, type, text, f: { box: text or rows }, inc, date, time, at, name, serial, by, persons } */
window.LAPDForms = (() => {
  const W = 1700, H = 2200;                                  // the sheet, 200 to the inch
  const FACE = 'Arial, "Liberation Sans", Helvetica, sans-serif', TYPE = '"Times New Roman", "Liberation Serif", Times, serif';
  const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; for (const k of kids.flat(3)) if (k !== null && k !== undefined && k !== false) e.append(k); return e; };
  const at = (e, x0, y0, x1, y1) => { Object.assign(e.style, { left: `${x0}px`, top: `${y0}px`, width: `${x1 - x0}px`, height: `${y1 - y0}px` }); return e; };

  // ---- what a form is made of ----
  class Sheet {
    constructor(c, dx = 100, dy = 90) { this.c = c; this.dx = dx; this.dy = dy; this.el = el("div", "pg"); }
    box(x0, y0, x1, y1, cls = "") { this.el.append(at(el("div", `b ${cls}`), x0 + this.dx - 1, y0 + this.dy - 1, x1 + this.dx + 1, y1 + this.dy + 1)); return this; }
    line(x0, y0, x1, y1) { const e = at(el("div", "ln"), x0 + this.dx, y0 + this.dy, Math.max(x1, x0 + 2) + this.dx, Math.max(y1, y0 + 2) + this.dy); this.el.append(e); return this; }
    // printed text. o: s size, b bold, i italic, w width to wrap in, a align, r turned 90 degrees (reads upwards), d turned the other way, lh line height
    say(x, y, t, o = {}) {
      const e = el("div", "t" + (o.b ? " bold" : "") + (o.i ? " ital" : ""));
      String(t).split("\n").forEach((l, n) => { if (n) e.append(el("br")); e.append(l); });
      Object.assign(e.style, { left: `${x + this.dx}px`, top: `${y + this.dy}px`, fontSize: `${this.small && (o.s || 14.5) <= 14.5 ? this.small : o.s || 14.5}px` });
      if (o.lh) e.style.lineHeight = `${o.lh}px`;
      if (o.w) { e.style.width = `${o.w}px`; e.style.whiteSpace = "normal"; }
      if (o.a) { e.style.textAlign = o.a; if (o.a === "center" && !o.w) e.style.transform = "translateX(-50%)"; }
      if (o.r) { e.style.transformOrigin = "0 0"; e.style.transform = "rotate(-90deg)"; e.style.textAlign = "center"; }
      if (o.d) { e.style.transformOrigin = "0 0"; e.style.transform = "rotate(90deg)"; }
      this.el.append(e); return this;
    }
    // a place to write. o: lines, fixed, s size, a align, who/car prefix (pick somebody or a car that is on the call)
    put(x0, y0, x1, y1, k, o = {}) {
      const c = this.c, v = c.f[k] === undefined || c.f[k] === null ? "" : String(c.f[k]); let e;
      if (c.edit && !o.fixed) {
        e = el(o.lines ? "textarea" : "input", "v"); e.value = v; e.spellcheck = false; e.autocomplete = "off"; e.maxLength = o.lines ? 600 : 160; e.setAttribute("aria-label", o.label || k);
        e.addEventListener("input", () => { const a = e.selectionStart, b = e.selectionEnd; e.value = e.value.toUpperCase(); e.setSelectionRange(a, b); fit(e); });
        if (o.who || o.car) pick(c, e, o);
        c.out[k] = () => e.value.trim(); c.at[k] = e;
      } else { e = el("div", "v" + (o.lines ? " wrap" : ""), v); if (c.edit) c.out[k] = () => v; }
      if (o.s) e.style.fontSize = `${o.s}px`; if (o.a) e.style.textAlign = o.a; if (o.lh) e.style.lineHeight = `${o.lh}px`;
      e.dataset.s = o.s || 22; this.el.append(at(e, x0 + this.dx, y0 + this.dy, x1 + this.dx, y1 + this.dy)); return this;
    }
    // a box with its printed name in the corner and room to write under it
    cell(x0, y0, x1, y1, label, k, o = {}) { this.box(x0, y0, x1, y1); return this.in(x0, y0, x1, y1, label, k, o); }
    in(x0, y0, x1, y1, label, k, o = {}) {
      if (label) this.say(x0 + (o.lx ?? 8), y0 + 5, label, { s: o.ls });
      if (k) this.put(x0 + (o.vx ?? 8), y0 + (o.vy ?? 21), x1 - 5, y1 - 2, k, { ...o, s: o.vs, label });
      return this;
    }
    // a box to tick: several of one k are kept together as 'A|B'; o.one: only one of them
    tick(x, y, k, name, o = {}) {
      const c = this.c, z = o.z || 21, set = c.ticks[k] ||= { on: new Set(String(c.f[k] || "").split("|").filter(Boolean)), all: [] };
      const b = el(c.edit ? "button" : "div", "ck" + (set.on.has(name) ? " on" : "")); set.all.push([name, b]);
      if (c.edit) {
        b.type = "button"; b.setAttribute("aria-label", o.label || name); b.setAttribute("aria-pressed", String(set.on.has(name)));
        b.addEventListener("click", () => { if (set.on.has(name)) set.on.delete(name); else { if (o.one) set.on.clear(); set.on.add(name); } for (const [n, e] of set.all) { e.classList.toggle("on", set.on.has(n)); e.setAttribute("aria-pressed", String(set.on.has(n))); } });
        c.out[k] = () => set.all.map(([n]) => n).filter((n) => set.on.has(n)).join("|");
      }
      this.el.append(at(b, x + this.dx, y + this.dy, x + z + this.dx, y + z + this.dy)); return this;
    }
  }
  // what doesn't fit gets smaller, like a typed form
  function fit(e) {
    let s = Number(e.dataset.s); e.style.fontSize = `${s}px`;
    const over = () => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 3;
    while (s > 13 && over()) e.style.fontSize = `${--s}px`;
  }
  // everybody and every car on the call, under the box somebody is typing in
  function pick(c, e, o) {
    let list;
    const shut = () => { list?.remove(); list = null; };
    const show = () => {
      shut();
      const q = e.value.toUpperCase(), rows = (o.who ? c.people : c.cars).filter((p) => !q || p.label.includes(q)).slice(0, 6);
      if (!rows.length || (rows.length === 1 && rows[0].label === q)) return;
      list = el("div", "known", rows.map((p) => { const b = el("button", "", p.label); b.type = "button"; b.addEventListener("mousedown", (ev) => { ev.preventDefault(); const set = o.who ? p.as(o.who, o.full) : p.as(o.car); for (const [k, v] of Object.entries(set)) if (c.at[k]) { c.at[k].value = v || ""; fit(c.at[k]); } shut(); }); return b; }));
      Object.assign(list.style, { left: e.style.left, top: `${parseFloat(e.style.top) + parseFloat(e.style.height) + 4}px`, minWidth: e.style.width });
      e.parentElement.append(list);
    };
    e.addEventListener("focus", show); e.addEventListener("input", show); e.addEventListener("blur", shut);
  }

  // ---- 03.01.00 INVESTIGATIVE REPORT ----
  function investigative(c) {
    const s = new Sheet(c), b = { b: true };
    s.say(118, 1, "Page", { s: 16 }).line(168, 20, 218, 21).put(168, -5, 218, 20, "page", { fixed: true, s: 17, a: "center" }).say(226, 1, "of", { s: 16 }).line(246, 20, 301, 21).put(246, -5, 301, 20, "pages", { fixed: true, s: 17, a: "center" }).say(312, 1, "03.01.00 (09/16/2022)", { s: 16 });
    s.say(831, -28, "Los Angeles Police Department", { s: 23, b: true, a: "center" }).say(828, -4, "INVESTIGATIVE REPORT", { s: 24.5, b: true, a: "center" }).say(1031, -25, "UCR CODE", { s: 19, b: true }).say(1031, -1, "CC:", { s: 19, b: true }).line(1070, 18, 1154, 19).put(1070, -6, 1154, 18, "cc", { s: 18 });
    s.tick(1174, -28, "multi", "COMBINED EVID. REPORT", { z: 24 }).say(1208, -24, "COMBINED EVID. REPORT").tick(1174, -2, "multi", "MULTIPLE DRS ON THIS REPORT", { z: 24 }).say(1208, 4, "MULTIPLE DRS ON THIS REPORT");
    [["TRANSIT SERVICES\nBUREAU", 200, 219], ["SECURITY\nSERVICES DIV", 413, 433], ["CTSOB\nMAJOR\nCRIMES", 576, 598], ["SHOTS\nFIRED", 735, 758], ["USE OF\nFORCE", 900, 929], ["NARCOTICS\nSTOLEN -\nGND", 1105, 1130], ["GND/GIT", 1260, 1282], ["FIREARM STOLEN/\nLOST - DSVD & R&I\nCRIME PROPERTY TT SUPVR", 1594, 1617], ["CHILD ABUSE\nJUVENILE DIV", 1796, 1820], ["EXTRA COPIES", 2060, 0]].forEach(([t, y, by]) => { const n = t.split("\n").length; s.say(n === 3 ? 12 : n === 2 ? 20 : 30, y, t, { s: 16, b: true, r: true, lh: 21 }); if (by) s.tick(25, by, "copies", t.replace(/\n/g, " "), { z: 42 }); });
    s.line(40, 1905, 41, 1945).put(20, 1905, 76, 1932, "xcopies", { s: 20, a: "center" });
    s.box(80, 27, 517, 232, "thick").say(305, 40, "CASE SCREENING FACTOR(S)", { s: 23, b: true, a: "center" });
    ["SUSPECT/VEHICLE NOT SEEN", "PRINTS OR OTHER EVIDENCE NOT PRESENT", "MO NOT DISTINCT", "PROPERTY LOSS LESS THAN $5,000", "NO SERIOUS INJURY TO VICTIM", "ONLY ONE VICTIM INVOLVED"].forEach((t, i) => s.tick(106, 79 + i * 24.8, "screen", t).say(139, 83 + i * 24.8, t));
    s.say(518 + 15, 21, "REPORT OF:").line(517, 73, 928, 74).put(612, 30, 926, 71, "crime", { s: 24 });
    s.cell(928, 25, 1027, 73, "INVEST DIV.", "div").cell(1027, 25, 1258, 73, "INC #", "inc", { lx: 14, vx: 14, fixed: true }).cell(1258, 25, 1463, 73, "DR #", "dr", { fixed: true });
    s.box(80, 232, 517, 309).say(89, 240, "PREMISES", { s: 22, b: true }).say(224, 245, "(SPECIFIC TYPE)").tick(437, 243, "atm", "ATM", { z: 20 }).say(458, 246, "ATM", { s: 16, b: true }).put(90, 268, 512, 306, "premises");
    s.box(517, 73, 570, 309).say(528, 216, "VICTIM", { s: 23, b: true, r: true });
    s.cell(570, 73, 1003, 129, "LAST NAME, FIRST, MIDDLE (OR NAME OF BUSINESS)", "v_name", { who: "v_", full: true }).cell(1003, 73, 1065, 129, "SEX", "v_sex", { lx: 17, vx: 17 }).cell(1065, 73, 1133, 129, "DESC", "v_desc", { lx: 15, vx: 15 }).cell(1133, 73, 1196, 129, "HT", "v_ht", { lx: 22 }).cell(1196, 73, 1259, 129, "WT", "v_wt", { lx: 21 }).cell(1259, 73, 1322, 129, "AGE", "v_age", { lx: 17, vx: 17 }).cell(1322, 73, 1463, 129, "DOB", "v_dob", { lx: 47 });
    s.cell(570, 129, 1187, 180, "ADDRESS").say(579, 152, "R -").put(606, 146, 1115, 178, "v_addr").say(1122, 134, "ZIP").put(1108, 148, 1184, 178, "v_zip").cell(1187, 129, 1395, 180, "PHONE", "v_phone").cell(1395, 129, 1463, 180, "X", null, { lx: 29 }).tick(1415, 157, "v_x", "R", { z: 19 });
    s.box(570, 180, 1187, 214).say(579, 189, "B -").put(606, 181, 1184, 212, "v_baddr").box(1187, 180, 1395, 214).put(1195, 181, 1392, 212, "v_bphone").box(1395, 180, 1463, 214).tick(1415, 187, "v_x", "B", { z: 19 });
    s.cell(570, 214, 1187, 247, "E-MAIL ADDRESS").put(712, 215, 1184, 246, "v_mail").cell(1187, 214, 1463, 247, "CELL PHONE").put(1292, 215, 1460, 246, "v_cell");
    s.cell(570, 247, 903, 309, "DR. LIC. NO. (IF NONE, OTHER ID & NO.)", "v_dl").cell(903, 247, 1151, 309, "FOREIGN LANGUAGE SPOKEN", "v_lang", { lx: 3 }).cell(1151, 247, 1463, 309, "OCCUPATION", "v_occ", { lx: 11, vx: 11 });
    s.box(80, 309, 215, 502).say(89, 310, "ENTRY", { s: 22, b: true }); ["FRONT", "REAR", "SIDE", "ROOF", "FLOOR", "OTHER"].forEach((t, i) => s.tick(105, 337 + i * 26.6, "entry", t).say(139, 341 + i * 26.6, t));
    s.box(80, 309, 593, 502).line(215, 375, 593, 375).line(215, 435, 593, 435).say(174, 314, "459/BFV POINT OF ENTRY").say(442, 314, "POINT OF EXIT").put(223, 331, 436, 373, "poe").put(442, 331, 590, 373, "pox").in(218, 375, 593, 435, "METHOD", "method", { lx: 9 }).in(218, 435, 593, 502, "INSTRUMENT/TOOL USED", "tool", { lx: 9 });
    s.cell(593, 309, 1131, 375, "LOCATION OF OCCURRENCE", "loc", { lx: 10, vx: 10 }).say(859, 314, "SAME AS  V'S").tick(986, 312, "same", "RES.", { one: true }).say(1014, 314, "RES.").tick(1061, 312, "same", "BUS.", { one: true }).say(1088, 314, "BUS.").cell(1131, 309, 1260, 375, "R.D.", "rd", { lx: 32, vx: 32 });
    s.box(1260, 309, 1463, 375).say(1274, 316, "PRINTS BY PREL. INV.").say(1268, 338, "ATTEMPT").say(1268, 357, "OBTAINED"); [["p_att", 331], ["p_obt", 351]].forEach(([k, y]) => s.tick(1353, y, k, "Y", { one: true, z: 19 }).say(1379, y + 5, "Y").tick(1418, y, k, "N", { one: true, z: 19 }).say(1443, y + 7, "N"));
    s.cell(593, 375, 1115, 435, "DATE & TIME OF OCCURRENCE", "occ", { lx: 10, vx: 10 }).cell(1115, 375, 1463, 435, "DATE & TIME REPORTED TO PD", "rep", { lx: 19, vx: 19 });
    s.cell(593, 435, 1046, 502, "TYPE PROPERTY STOLEN/LOST/DAMAGED", "tprop", { lx: 10, vx: 10 }).tick(912, 438, "given", "03.04.00 GIVEN").say(935, 441, "03.04.00 GIVEN");
    [["STOLEN/LOST", 1046, 1181, "lost"], ["RECOVERED", 1181, 1306, "recov"], ["EST. DAMAGED\nARSON / VAND.", 1306, 1463, "dmg"]].forEach(([t, a, z, k]) => s.box(a, 435, z, 502).say(a + 10, 441, t, { lh: 12.5 }).say(a + 9, 476, "$", { s: 18, b: true }).put(a + 24, 470, z - 3, 500, k));
    s.cell(80, 502, 593, 557, "", "v_veh", { vy: 24, car: "v_veh" }).say(87, 503, "VICT'S VEH.", { s: 22, b: true }).say(222, 507, "(IF INVOLVED) YEAR, MAKE, TYPE, COLOR, LIC. NO.", { s: 14.8 }).cell(593, 502, 1025, 557, "NOTIFICATION(S) (PERSON & DIVISION)", "notif").cell(1025, 502, 1463, 557, "CONNECTED REPORT(S) (TYPE & DR #)", "conn", { lx: 14, vx: 14 });
    s.box(80, 557, 1463, 676).say(85, 560, "MO", { s: 24, b: true }).say(128, 563, "IF LONG FORM, LIST UNIQUE ACTIONS.  IF SHORT FORM, DESCRIBE SUSPECT'S ACTIONS IN BRIEF PHRASES, INCLUDING WEAPON USED.  DO NOT REPEAT ABOVE INFO BUT CLARIFY\nREPORT AS NECESSARY.  IF ANY OF THE MISSING ITEMS ARE POTENTIALLY IDENTIFIABLE, ITEMIZE AND DESCRIBE ALL ITEMS MISSING IN THIS  INCIDENT IN THE NARRATIVE.", { s: 14.6, lh: 21 }).line(80, 638, 1463, 639).put(90, 605, 1458, 675, "mo", { lines: true, lh: 35, s: 23 });
    s.box(80, 676, 1463, 718); [["THREAT OF\nSCHOOL VIOLENCE", 262, 355], ["TRANSIT-RELATED\nINCIDENT", 514, 599], ["MANDATORY MARSY'S RIGHTS\nCARD PROVIDED TO THE VICTIM", 815, 961], ["MOTIVATED BY\nHATRED/PREJUDICE", 1120, 1210], ["DOMESTIC\nVIOLENCE", 1347, 1395]].forEach(([t, x, k]) => s.say(x, 679, t, { s: 16.5, b: true, a: "center", lh: 18.5 }).tick(k, 681, "flags", t.replace("\n", " "), { z: 32 }));
    s.box(80, 718, 254, 823).say(89, 753, "REPORTING\nEMPLOYEE(S)", { s: 23, b: true, lh: 29 }).box(254, 718, 780, 786).box(254, 786, 780, 823).say(263, 726, "INITIALS, LAST NAME").say(546, 726, "SERIAL NO.").say(672, 726, "DIV./DETAIL");
    [[745, 784, 1], [788, 821, 2]].forEach(([y, z, n]) => s.put(263, y, 540, z, `me${n}`).put(546, y, 666, z, `ser${n}`).put(672, y, 777, z, `div${n}`));
    s.box(780, 718, 1463, 786).say(857, 733, "PERSON\nREPORTING", { s: 17.5, b: true, a: "center", lh: 21 }).say(929, 726, "SIGNATURE").put(929, 744, 1455, 784, "rp").say(1160, 727, "OR RECEIVED BY PHONE").tick(1356, 723, "phoned", "RECEIVED BY PHONE").box(780, 786, 1463, 823).say(786, 796, "NOTE:").say(850, 788, "IF SHORT FORM AND VICTIM/PR ARE NOT THE SAME, ENTER PR INFORMATION\nIN INVOLVED PERSONS SECTION.", { lh: 18 });
    s.say(96, 829, "Complete below sections if any CASE SCREENING FACTOR(S) boxes are not checked.", { s: 17.5, b: true, i: true });
    s.box(80, 853, 176, 912).say(88, 858, "SUSP'S\nVEHICLE", { s: 17, b: true, lh: 21 }).cell(176, 853, 277, 912, "YEAR", "sv_year", { lx: 13, vx: 13 }).cell(277, 853, 488, 912, "MAKE", "sv_make", { lx: 10, vx: 10, car: "sv_" }).say(417, 858, "MODEL").cell(488, 853, 581, 912, "TYPE", "sv_type").cell(80, 912, 277, 970, "COLOR(S)", "sv_color").cell(277, 912, 581, 970, "VEH. LIC. NO.", "sv_lic", { lx: 10, vx: 10 }).say(505, 916, "STATE").put(505, 933, 578, 968, "sv_state");
    s.box(581, 853, 780, 970).say(625, 858, "INTERIOR").say(588, 888, "COLOR:").put(645, 877, 777, 908, "sv_int").line(581, 912, 780, 912); ["1  BUCKET SEATS", "2  DAMAGED INSIDE"].forEach((t, i) => s.tick(593, 916 + i * 24, "sv_ints", t).say(618, 922 + i * 22, t, { s: 15.5 }));
    s.box(780, 853, 975, 970).say(835, 855, "EXTERIOR"); ["1  CUSTOM WHEELS", "2  PAINTED INSCRIPT", "3  LEVEL ALTERED", "4  RUST/PRIMER", "5  CUSTOM PAINT", "6  VINYL TOP"].forEach((t, i) => s.tick(789, 871 + i * 16.4, "sv_ext", t, { z: 14 }).say(810, 872 + i * 16.4, t, { s: 11.7 }));
    [["BODY", 1085, 975, 1223, "sv_body", ["1  DAMAGE", "2  MODIFIED", "3  STICKER", "4  LEFT"], 986, 1114], ["WINDOWS", 1306, 1223, 1463, "sv_win", ["1  DAMAGE", "2  CUST.", "3  CURTAINS", "4  LEFT"], 1230, 1355]].forEach(([t, x, a, z, k, l, p, q]) => { s.box(a, 853, z, 970).say(x, 855, t); [...l, "5  RIGHT", "6  FRONT", "7  REAR"].forEach((n, i) => { const g = i < 4 ? p : q, y = 885 + (i % 4) * 18.6; s.tick(g, y, k, n, { z: 14 }).say(g + 22, y + 1, n, { s: 12 }); }); });
    [[970, 1022, 1080, 1, 1016], [1080, 1137, 1195, 2, 1137]].forEach(([a, m, z, n, t]) => {
      const p = `s${n}_`; s.box(80, a, 120, z).say(87, t, `S-${n}`);
      [["SEX", 120, 167, "sex", 12], ["DESC", 167, 239, "desc", 15], ["HAIR", 239, 311, "hair", 20], ["EYES", 311, 383, "eyes", 18], ["HEIGHT", 383, 475, "ht", 8], ["WEIGHT", 475, 578, "wt", 9], ["AGE", 578, 656, "age", 10]].forEach(([l, x0, x1, k, lx]) => s.cell(x0, a, x1, m, l, p + k, { lx }));
      s.box(656, a, 1463, m).in(656, a, 805, m, "CLOTHING", p + "cloth", { lx: 11 }).in(805, a, 1463, m, "NAME,  ADDRESS, DOB,  IF KNOWN; NAME,  BKG. NO., CHARGE, IF ARRESTED.", p + "name", { who: p });
      s.cell(120, m, 766, z, "PERSONAL ODDITIES (UNUSUAL FEATURES, SCARS, TATTOOS, ETC.)", p + "odd").box(766, m, 1463, z).say(776, m + 15, "WEAPON", { s: 15 }).say(870, m + 4, "(VERBAL THREATS, BODILY FORCE, SIMULATED GUN, ETC.  IF KNIFE OR GUN, DESCRIBE FULLY.)", { s: 12 }).put(870, m + 18, 1458, z - 2, p + "weap");
    });
    s.box(80, 1195, 1463, 1241).say(106, 1211, "INVOLVED PERSON(S)", { s: 16.7, b: true }).say(338, 1200, "W - WITNESS;      R - PERSON RPTG.;      S - PERSON SECURING (459);     D - PERSON DISCOVERING (459);       P - PARENT;\nCP - CONTACT PERSON (DOMESTIC VIOLENCE)", { s: 15, lh: 19.5 });
    [[1241, 1291, 1324, 1359], [1359, 1416, 1450, 1483], [1483, 1548, 1580, 1614]].forEach((y, i) => person(s, `i${i + 1}_`, y));
    s.box(80, 1614, 213, 1670).say(151, 1621, "COMBINED\nEVID. RPT.", { s: 16.2, b: true, a: "center", lh: 21 }).box(213, 1614, 859, 1670).say(234, 1622, "USE THIS SECTION IN LIEU OF PROPERTY REPORT IF NO GUN AND NO MORE THAN\nTHREE ITEMS OF EVIDENCE.", { lh: 18 }).box(859, 1614, 1165, 1670).say(874, 1628, "LOC. EVID. BKD.").put(992, 1618, 1162, 1668, "evloc").box(1165, 1614, 1463, 1670).say(1190, 1627, "10.10.00 GIVEN?").tick(1333, 1625, "evgiven", "Y", { one: true }).say(1362, 1628, "Y").tick(1394, 1625, "evgiven", "N", { one: true }).say(1423, 1628, "N");
    const cols = [[80, 144, "ITEM", "item", 15], [144, 219, "QUAN.", "quan", 12], [219, 335, "ARTICLE", "article", 10], [335, 525, "SERIAL NO.", "serial", 12], [525, 680, "BRAND/DRUG\nWEIGHT  UNITS", "brand", 18], [680, 912, "MODEL NO.", "model", 22], [912, 1463, "MISC.", "misc", 27]], ys = [1670, 1707, 1747, 1786, 1826];
    for (const [x0, x1, l, k, lx] of cols) { s.box(x0, 1670, x1, 1707).say(x0 + lx, 1676, l, { lh: 14 }); [1, 2, 3].forEach((n) => s.box(x0, ys[n], x1, ys[n + 1]).put(x0 + 6, ys[n] + 2, x1 - 4, ys[n + 1] - 1, `e${n}_${k}`)); }
    s.box(80, 1826, 1463, 1907).say(94, 1846, "NARRATIVE", { s: 17, b: true }).say(194, 1840, "USE THE FOLLOWING HEADINGS TO DOCUMENT ALL INFORMATION REGARDING THE INVESTIGATION: ADDITIONAL PERSONS INVOLVED (separated by type); SOURCE OF ACTIVITY; INVESTIGATION; ARREST; INJURY/MEDICAL\nTREATMENT; PHOTOS, RECORDINGS, VIDEOS, DICV, BWV, AND DIGITAL IMAGING; BOOKING; EVIDENCE; CANVASSING, ADDITIONAL; COLLISION SUMMARY; PROPERTY STOLEN/LOST/RECOVERED/DAMAGED; AND COURT\nINFORMATION.  NOTE: ANY OF THESE HEADINGS MAY BE OMITTED IF NOT APPLICABLE.  SEE GENERAL REPORTING INSTRUCTIONS- FIELD NOTEBOOK DIVIDER, FORM 18.30.00, AND INVESTIGATIVE REPORT-FIELD NOTEBOOK\nDIVIDER, FORM 18.30.01, FOR FURTHER INFO.", { s: 11.4, lh: 14.3 });
    s.box(80, 1907, 891, 1959).say(91, 1910, "VICTIM\nINDEMNIFICATION\nINFORMATION  (IF APPLICABLE)", { lh: 16.5 }).put(330, 1912, 886, 1956, "indem").box(891, 1907, 1463, 1959).say(913, 1910, "IS ANY OF THE VICTIM'S PROPERTY MARKED WITH AN OWNER APPLIED\nIDENTIFICATION NUMBER?\nIF YES, EXPLAIN IN NARRATIVE.", { lh: 16.5 }).say(1203, 1935, "YES").tick(1242, 1929, "marked", "YES", { one: true, z: 24 }).say(1312, 1935, "NO").tick(1343, 1929, "marked", "NO", { one: true, z: 24 });
    s.box(80, 1959, 195, 2071, "thick").say(141, 1978, "APPROVAL\nAND\nREVIEW", { s: 17, b: true, a: "center", lh: 21 }).box(195, 1959, 840, 2015).box(195, 2015, 840, 2071).box(840, 1959, 1463, 2071);
    s.in(200, 1959, 522, 2015, "SUPERVISOR APPROVING", "sup").in(519, 1959, 660, 2015, "SERIAL NO.", "supser").in(658, 1959, 838, 2015, "DIVISION", "supdiv").in(200, 2015, 522, 2071, "DATE & TIME REPRODUCED", "repro").in(519, 2015, 660, 2071, "CLERK", "clerk").in(658, 2015, 838, 2071, "DIVISION", "repdiv");
    s.say(863, 1970, "DETECTIVE SUPERVISOR REVIEWING").put(863, 1988, 1260, 2018, "dsup").say(1272, 1972, "SERIAL NO.").put(1268, 1988, 1435, 2018, "dsupser").line(1267, 2019, 1435, 2020).say(1186, 2047, "CATEGORY").put(1276, 2036, 1435, 2062, "cat").line(1276, 2064, 1435, 2065);
    return [s];
  }
  function person(s, p, [a, r, m, z]) {
    s.box(80, a, 121, z).put(82, a + 30, 120, z - 30, p + "code", { a: "center" }).box(121, a, 680, r).in(121, a, 444, r, "NAME", p + "name", { who: p, full: true }).in(436, a, 486, r, "SEX", p + "sex").in(486, a, 588, r, "DESC", p + "desc").in(580, a, 680, r, "DOB", p + "dob", { lx: 17, vx: 0, vs: 20 });
    s.cell(121, r, 451, z, "DR. LIC. NO. (IF NONE, LIST OTHER ID & NO. )", p + "dl", { ls: 14 }).cell(451, r, 680, z, "FOREIGN LANGUAGE SPOKEN", p + "lang", { ls: 14 });
    s.box(680, a, 1243, r).say(718, a + 5, "ADDRESS").say(686, a + 29, "R -").put(712, a + 20, 1028, r - 1, p + "addr").say(1033, a + 5, "CITY").put(1033, a + 20, 1172, r - 1, p + "city", { s: 20 }).say(1183, a + 5, "ZIP").put(1180, a + 20, 1241, r - 1, p + "zip", { s: 19 }).cell(1243, a, 1463, r, "PHONE", p + "phone", { lx: 12, vx: 12 });
    s.box(680, r, 1243, m).say(686, r + 8, "B -").put(712, r + 1, 1240, m - 1, p + "baddr").box(1243, r, 1463, m).put(1255, r + 1, 1460, m - 1, p + "bphone").cell(680, m, 1184, z, "E-MAIL ADDRESS").put(818, m + 1, 1181, z - 1, p + "mail").cell(1184, m, 1463, z, "CELL PHONE").put(1288, m + 1, 1460, z - 1, p + "cell");
  }

  // ---- 05.02.00 ARREST REPORT ----
  function arrest(c) {
    const s = new Sheet(c); s.small = 11.8; s.el.classList.add("fine");
    s.say(23, 13, "BKG.\nNO.", { lh: 15 }).cell(61, 9, 205, 55, "BOOKING NO.", "bkg").cell(205, 9, 255, 55, "U.O.", "uo", { lx: 12, vx: 12 }).cell(255, 9, 338, 55, "LOC. BKD.", "locbkd", { ls: 13.5 }).box(338, 9, 425, 55).cell(425, 9, 719, 55, "DRIVER'S LIC. NO.", "a_dl").say(611, 14, "STATE").put(611, 30, 667, 54, "a_dlst").cell(670, 9, 719, 55, "MT", "mt", { lx: 16, vx: 16 });
    s.line(18, 55, 61, 55).line(18, 55, 18, 497).line(18, 497, 61, 497).say(23, 72, "-->", { b: true }).say(29, 488, "DR", { s: 16, b: true, r: true });
    s.cell(61, 55, 338, 105, "ARRESTEE'S LAST NAME", "a_last", { who: "a_" }).cell(338, 55, 528, 105, "FIRST", "a_first").cell(528, 55, 670, 105, "MIDDLE", "a_mid").cell(670, 55, 719, 105, "SUF.", "a_suf");
    s.cell(61, 105, 719, 143, "ADDRESS").put(132, 107, 590, 142, "a_addr").say(590, 110, "APT. NO.").put(655, 107, 716, 142, "a_apt").cell(61, 143, 719, 180, "CITY").put(108, 145, 590, 179, "a_city").say(590, 148, "STATE").put(642, 145, 716, 179, "a_state");
    [["SEX", 61, 145, "sex"], ["DESCENT", 145, 228, "desc"], ["HAIR", 228, 296, "hair"], ["EYES", 296, 387, "eyes"], ["HEIGHT", 387, 478, "ht"], ["WEIGHT", 478, 547, "wt"], ["BIRTHDATE", 547, 675, "dob"], ["AGE", 675, 719, "age"]].forEach(([l, a, z, k]) => s.cell(a, 180, z, 230, l, "a_" + k, { lx: 7, vx: 7 }));
    s.cell(61, 230, 228, 330, "VEH. LIC. NO.", "a_plate", { car: "a_", vy: 30, }).cell(228, 230, 296, 330, "STATE", "a_plst", { vy: 30 }).cell(296, 230, 387, 330, "R.D.", "a_rd", { vy: 30 }).box(387, 230, 719, 330).say(404, 235, "AKA: LAST-").put(486, 231, 716, 262, "aka1").say(430, 271, "FIRST-").put(486, 264, 716, 296, "aka2").say(388, 302, "OR NICKNAME").put(486, 297, 716, 328, "aka3");
    s.cell(61, 330, 373, 376, "BIRTHPLACE (CITY/ COUNTY/ STATE/ COUNTRY)", "a_born", { ls: 13.5 }).cell(373, 330, 507, 376, "PROB. INV. UNIT", "unit").cell(507, 330, 662, 376, "JUV. DETAINED AT", "juvat").cell(662, 330, 719, 376, "AD. CHG", "adchg", { lx: 4, ls: 13.5 });
    s.cell(61, 376, 175, 424, "DIVISION", "div").cell(175, 376, 373, 424, "DETAIL ARRESTING", "detail").cell(373, 376, 502, 424, "DATE ARRESTED", "adate", { ls: 14 }).cell(502, 376, 611, 424, "TIME ARR.", "atime").cell(611, 376, 719, 424, "TIME BKD.", "btime");
    s.cell(61, 424, 493, 497, "LOCATION OF ARREST", "aloc", { vy: 26 }).cell(493, 424, 719, 459, "BAIL").put(545, 426, 716, 458, "bail").cell(493, 459, 719, 497, "TOTAL\nBAIL").put(545, 461, 716, 496, "tbail").line(535, 424, 535, 497);
    s.cell(61, 497, 113, 547, "TYP", "typ", { one: true }).cell(113, 497, 288, 547, "CHARGE & CODE", "charge").cell(288, 497, 549, 547, "DEFINITION", "defin").cell(549, 497, 719, 547, "WARRANT NO.", "warr");
    s.box(719, 9, 779, 547).box(779, 9, 839, 547).tick(737, 30, "rpts", "EVID. RPT.", { z: 24 }).tick(797, 30, "rpts", "CRIME RPT.", { z: 24 }).say(748, 58, "EVID.\nRPT.", { a: "center", lh: 15 }).say(810, 58, "CRIME\nRPT.", { a: "center", lh: 15 }).say(770, 112, "IF MULTI. ARREST EVID. BKD. TO:", { b: true, s: 14, d: true }).say(831, 112, "VICTIM'S NAME", { b: true, s: 14, d: true });
    s.say(1091, 15, "ARREST REPORT", { s: 24, b: true, a: "center" }).say(1323, 4, "UCR CODE\nCC:", { s: 19, b: true, lh: 23 }).line(1363, 48, 1463, 49).put(1363, 24, 1463, 47, "cc", { s: 20 });
    [["DR", "dr", "INC #", "inc", 55, 95], ["J", "j", "CII", "cii", 95, 138], ["MAIN", "main", "FBI", "fbi", 138, 182], ["CDC #", "cdc", "PROBATION #", "probn", 182, 224]].forEach(([a, k, d, q, y, z]) => s.box(839, y, 1158, z).say(848, y + 11, a).put(900, y + 2, 1155, z - 2, k, { fixed: k === "dr" }).box(1158, y, 1466, z).say(1167, y + 11, d).put(q === "probn" ? 1275 : 1215, y + 2, 1463, z - 2, q, { fixed: q === "inc" }));
    s.box(839, 224, 1466, 287, "grey").box(839, 287, 1466, 547).say(909, 320, "ADMONITION OF RIGHTS", { s: 26, b: true }).say(1230, 327, "(WHEN APPLICABLE)", { s: 16.9 }).say(909, 354, "THE ADMONITION OF RIGHTS WAS READ VERBATIM PER\nFORM 15.03.00 BY:", { s: 16.7, lh: 21 }).line(909, 434, 1394, 435).put(912, 402, 1318, 433, "adm").put(1323, 402, 1440, 433, "admser").say(915, 442, "NAME").say(1323, 442, "SERIAL NO.");
    [["UNDERSTOOD RIGHTS?", "und", 474], ["RIGHTS INVOKED?", "inv", 498], ["STATEMENT MADE?", "stm", 526]].forEach(([t, k, y]) => s.say(915, y + 1, t).tick(1172, y, k, "YES", { one: true, z: 19 }).say(1199, y + 2, "YES").tick(1280, y, k, "NO", { one: true, z: 19 }).say(1306, y + 2, "NO"));
    [["TRANSIT SERVICES\nBUREAU", 770, 796], ["SHOTS\nFIRED", 965, 985], ["USE OF\nFORCE", 1180, 1222], ["GIT", 1300, 1318]].forEach(([t, y, by]) => s.say(t.includes("\n") ? 12 : 22, y, t, { s: 15, b: true, r: true, lh: 20 }).tick(20, by, "copies", t.replace("\n", " "), { z: 24 })); s.say(14, 1612, "EXTRA\nCOPY TO:", { s: 15, b: true, r: true, lh: 20 }).put(0, 1622, 58, 1650, "xcopies", { s: 18 });
    s.cell(61, 547, 1299, 600, "ADDITIONAL CHARGES  (ON ADDL. WARRS. LIST NO., COURT, AND BAIL, INCL. P.A.)", "addchg").cell(1299, 547, 1466, 600, "SOCIAL SECURITY NO.");
    s.cell(61, 600, 207, 656, "ARRAIGN. DATE", "ardate").cell(207, 600, 313, 656, "TIME", "artime").cell(313, 600, 465, 656, "COURT", "court").cell(465, 600, 1147, 656, "LOCATION CRIME COMMITED", "loc").cell(1147, 600, 1252, 656, "R.D.", "rd").cell(1252, 600, 1466, 656, "RESIDENCE PHONE NO.", "a_phone");
    s.cell(61, 656, 1466, 692, "EMPLOYER / SCHOOL").put(215, 658, 1462, 691, "a_emp").cell(61, 692, 419, 730, "OCCUPATION /\nGRADE").put(175, 694, 416, 729, "a_occ").cell(419, 692, 1466, 730, "PHY. ODD.").put(510, 694, 1462, 729, "a_odd").cell(61, 730, 697, 783, "CLOTHING WORN", "a_cloth").cell(697, 730, 1466, 783, "EXACT LOCATION / DISPOSITION ARRESTEE'S VEHICLE", "a_veh").say(1355, 735, "HOLD FOR:").put(1355, 751, 1462, 781, "hold");
    s.cell(61, 783, 571, 836, "LIST CONNECTING RPTS. BY TYPE & IDENTIFYING NOS.", "conn").cell(571, 783, 1466, 836, "VEHICLE USED (YEAR, MAKE, MODEL, TYPE, COLORS, LIC. NO., ID MARKS)", "used", { car: "used" }).say(1379, 788, "PASSENGERS").say(1401, 802, "M").say(1434, 802, "F").tick(1400, 818, "pass", "M", { z: 15 }).tick(1429, 818, "pass", "F", { z: 15 });
    s.cell(61, 836, 571, 892, "COMPLAINTS / EVID. OF ILLNESS / INJ-BY WHOM TREATED", "ill").cell(571, 836, 1030, 892, "DRIVING VEH. (DIR & NAME OF STREET) AT OR BETWEEN STREETS", "drv", { ls: 14 }).cell(1030, 836, 1157, 892, "RETAINED").cell(1157, 836, 1466, 892, "").say(1394, 841, "DEPOSITED").say(1037, 864, "$", { s: 18, b: true }).put(1052, 856, 1154, 890, "ret").say(1166, 864, "$", { s: 18, b: true }).put(1182, 856, 1462, 890, "dep");
    s.box(61, 892, 1466, 932).say(66, 893, "INVOLVED PERSONS", { s: 26, b: true }); [["Code:", 375, 904, 17, 1], ["V:", 436, 904, 17, 1], ["VICTIM", 455, 907], ["W:", 519, 904, 17, 1], ["WITNESS", 544, 907], ["P/A:", 614, 904, 17, 1], ["ARRESTING\nPRIVATE PERS.", 652, 897], ["TO:", 763, 904, 17, 1], ["TRUE\nOWNER", 798, 897], ["R:", 869, 904, 17, 1], ["PERSON\nRPTG.", 892, 897], ["459:", 960, 904, 17, 1], ["S - PERSON SECURING\nD - PERSON DISCOVERING", 1001, 897], ["JUV:", 1176, 904, 17, 1], ["P - BOTH PARENTS\nG - GUARDIAN", 1218, 901]].forEach(([t, x, y, z, b]) => s.say(x, y, t, { s: z || 13.5, b, lh: 15 }));
    [[932, 989, 1022, 1056], [1056, 1093, 1126, 1159], [1159, 1195, 1229, 1261]].forEach(([a, r, m, z], i) => {
      const p = `i${i + 1}_`, one = !i, vy = one ? 22 : 2; s.box(61, a, 102, z).put(63, a + 30, 101, z - 30, p + "code", { a: "center" }).box(102, a, 641, z);
      if (one) s.say(108, 936, "NAME").say(338, 936, "V & W'S").say(397, 936, "SEX").say(452, 936, "DESCENT").say(519, 936, "D.O.B.").say(652, 936, "ADDRESS").say(1029, 936, "CITY").say(1234, 936, "ZIP").say(1310, 936, "PHONE").say(1449, 936, "X");
      s.put(108, a + vy, 388, r - 2, p + "name", { who: p, full: true }).box(391, a, 444, r).put(396, a + vy, 442, r - 2, p + "sex").box(444, a, 513, r).put(450, a + vy, 511, r - 2, p + "desc").box(513, a, 641, r).put(518, a + vy, 639, r - 2, p + "dob", { s: 21 }).say(108, r + 4, "DRIVER LICENSE NO. (IF NONE, LIST OTHER ID & NO.)").put(108, r + 22, 636, z - 2, p + "dl");
      s.box(641, a, 1303, r).say(648, a + (one ? 30 : 10), "R").put(670, a + vy, 1025, r - 1, p + "addr").put(1029, a + vy, 1230, r - 1, p + "city").put(1232, a + vy, 1301, r - 1, p + "zip", { s: 20 }).box(1303, a, 1443, r).put(1308, a + vy, 1441, r - 1, p + "phone", { s: 20 }).box(1443, a, 1466, r).tick(1446, r - 24, p + "x", "R", { z: 16 });
      s.box(641, r, 1303, m).say(648, r + 9, "B").put(670, r + 1, 1300, m - 1, p + "baddr").box(1303, r, 1443, m).put(1308, r + 1, 1441, m - 1, p + "bphone", { s: 20 }).box(1443, r, 1466, m).tick(1446, r + 8, p + "x", "B", { z: 16 });
      s.cell(641, m, 1195, z, "E-MAIL ADDRESS").put(778, m + 1, 1192, z - 1, p + "mail").cell(1195, m, 1466, z, "CELL PHONE").put(1300, m + 1, 1463, z - 1, p + "cell");
    });
    s.box(61, 1261, 286, 1320).say(66, 1262, "COMBINED\nCRIME REPORT", { s: 26, b: true, lh: 29 }).box(286, 1261, 582, 1320).say(291, 1268, "IF MULTI. ARRESTEES THIS SECTION & ABOVE\nCRIME RPT. CHECK BOX IS COMPLETED ON ONLY\nONE FACE SHEET", { s: 13, lh: 14.5 }).cell(582, 1261, 1066, 1320, "TYPE OFFENSE", "crime").cell(1066, 1261, 1466, 1320, "VICT'S OCCUPATION", "v_occ");
    s.cell(61, 1320, 444, 1381, "DATE AND TIME CRIME  OCCURRED", "occ").cell(444, 1320, 723, 1381, "TYPE PROPERTY", "tprop").cell(723, 1320, 873, 1381, "TOTAL").cell(873, 1320, 1007, 1381, "EST. DAMAGE").say(730, 1354, "$", { s: 18, b: true }).put(746, 1345, 870, 1379, "lost").say(879, 1354, "$", { s: 18, b: true }).put(895, 1345, 1004, 1379, "dmg").cell(1007, 1320, 1466, 1381, "TYPE OF PREMISES", "premises");
    s.cell(61, 1381, 539, 1438, "459 / BFV ONLY-POINT AND METHOD OF ENTRY", "poe").cell(539, 1381, 903, 1438, "WEAPON / FORCE / INSTRUMENT USED", "tool").cell(903, 1381, 1466, 1438, "TFV / BFV ONLY-VICT'S VEH. (YR., MAKE, TYPE. LIC.)", "v_veh", { car: "v_veh" }).cell(61, 1438, 1466, 1491, "MO (UNIQUE ACTIONS)", "mo");
    s.box(61, 1491, 1466, 1539); [["THREAT OF\nSCHOOL VIOLENCE", 63, 89], ["TRANSIT-RELATED\nINCIDENT", 249, 275], ["GANG\nRELATED", 755, 781], ["MOTIVATED BY\nHATRED / PREJUDICE", 870, 896], ["DOMESTIC\nVIOLENCE", 1070, 1096], ["MANDATORY MARSY'S RIGHTS\nCARD PROVIDED TO THE VICTIM", 1196, 1219]].forEach(([t, k, x]) => s.tick(k, 1503, "flags", t.replace("\n", " "), { z: 18 }).say(x, 1498, t, { s: 14.8, b: true, lh: 17 })); s.say(416, 1518, "PREMISES:", { s: 15.5, b: true }).line(508, 1532, 745, 1533).put(510, 1508, 743, 1531, "tprem", { s: 19 });
    s.box(61, 1539, 227, 1600).say(66, 1541, "COMBINED\nEVID. RPT.", { s: 26, b: true, lh: 30 }).box(227, 1539, 491, 1600).say(233, 1549, "USE THIS SECTION IN LIEU OF PROPERTY\nREPORT OF ONLY ONE ARRESTEE, NO GUN,\nAND NO MORE THAN 2 ITEMS OF EVID.", { s: 13, lh: 14.5 }).cell(491, 1539, 617, 1600, "LOC. EVID. BKD.", "evloc").box(617, 1539, 726, 1600).say(624, 1546, "10.10.00 GIVEN?", { s: 14 }).tick(629, 1573, "evgiven", "Y", { one: true, z: 18 }).say(652, 1575, "Y").tick(677, 1573, "evgiven", "N", { one: true, z: 18 }).say(704, 1575, "N").box(726, 1539, 824, 1600).say(774, 1553, "Preliminary\nDrug Test", { s: 15.5, b: true, a: "center", lh: 17 });
    s.cell(824, 1539, 1111, 1600, "SUPV. / INV. OFCR TESTING", "dt1").say(1037, 1544, "SERIAL NO.").put(1037, 1560, 1109, 1598, "dt1s").cell(1111, 1539, 1466, 1600, "WITNESS OFCR.", "dt2").say(1393, 1544, "SERIAL NO.").put(1393, 1560, 1463, 1598, "dt2s");
    for (const [x0, x1, l, k] of [[61, 122, "ITEM", "item"], [122, 177, "QUAN.", "quan"], [177, 327, "ARTICLE", "article"], [327, 495, "SERIAL NO. / TYPE TEST\n                              OF DRUG", "serial"], [495, 647, "BRAND/ DRUG WEIGHT\n                                 UNITS", "brand"], [647, 863, "MODEL NO. / DRUG TEST\n                                RESULT", "model"], [863, 1466, "MISC.", "misc"]]) s.box(x0, 1600, x1, 1663).say(x0 + 6, 1603, l, { s: 13, lh: 13 }).put(x0 + 6, 1629, x1 - 3, 1662, `e1_${k}`).box(x0, 1663, x1, 1700).put(x0 + 6, 1665, x1 - 3, 1699, `e2_${k}`);
    s.box(61, 1700, 245, 1816).say(66, 1710, "APPROVAL/\nREPORTING\nOFFICERS", { s: 27, b: true, lh: 32 }).box(245, 1700, 639, 1756).box(245, 1756, 639, 1816).in(243, 1700, 560, 1756, "SUPERVISOR APPROVING REPORT", "sup").in(558, 1700, 638, 1756, "SERIAL NO.", "supser").in(243, 1756, 480, 1816, "DATE & TIME REPRODUCED", "repro").in(480, 1756, 530, 1816, "DIV.", "repdiv").in(528, 1756, 638, 1816, "CLERK", "clerk").box(639, 1700, 770, 1816).say(706, 1716, "RAP SHEET\nATTACHED?", { s: 16.5, b: true, a: "center", lh: 17.5 }).tick(660, 1775, "rap", "Y", { one: true }).say(686, 1779, "Y").tick(711, 1775, "rap", "N", { one: true }).say(738, 1779, "N");
    [[1700, 1756, 1], [1756, 1816, 2]].forEach(([y, z, n]) => s.box(770, y, 1085, z).box(1085, y, 1323, z).box(1323, y, 1466, z).put(777, y + 20, 1005, z - 2, `me${n}`).put(1010, y + 20, 1083, z - 2, `ser${n}`).put(1092, y + 20, 1320, z - 2, `div${n}`).put(1330, y + 20, 1463, z - 2, `vac${n}`)); s.say(777, 1705, "REPORTING OFFICER(S)").say(1010, 1706, "SERIAL NO.").say(1092, 1706, "DIV. & DETAIL").say(1330, 1706, "VACATION").say(870, 1761, "(P.P. ARREST OFCR. BKG. EVID. IF LISTED ON THIS PAGE)", { s: 13.5 });
    s.box(61, 1816, 1041, 1873).say(83, 1831, "JUVENILE DISPO.", { s: 18.7, b: true }).say(272, 1831, "Petition Request:", { s: 14.9, b: true }); [["DETAINED", 417, 443], ["RELEASED", 536, 564], ["NON-BOOK", 657, 685], ["NON-BOOK WARR.", 785, 812]].forEach(([t, k, x]) => s.tick(k, 1830, "juv", t, { z: 19 }).say(x, 1834, t)); s.cell(1041, 1816, 1466, 1873, "INVEST. OFCR.", "iofc").say(1335, 1825, "SERIAL NO.").put(1335, 1840, 1426, 1871, "iser").say(1430, 1825, "DIV.").put(1428, 1840, 1464, 1871, "idiv", { s: 18 });
    s.cell(61, 1873, 396, 1948, "FINAL CHARGE, IF DIFFERENT THAN ORIGINAL\n  (SECTION, CODE & DEFINITION)", "fchg", { vy: 38, ls: 14 }).cell(396, 1873, 773, 1948, "IF REFERRED, AGENCY & PERSON ACCEPTING REFERRAL", "refer", { ls: 13.5 }).box(773, 1873, 1041, 1948).say(786, 1884, "PROPERTY BOOKED?", { s: 14 }).tick(923, 1879, "pbk", "Y", { one: true, z: 18 }).say(949, 1881, "Y").tick(980, 1879, "pbk", "N", { one: true, z: 18 }).say(1006, 1881, "N").say(786, 1912, "IF YES, 10.08.00\nCOMPLETED?", { s: 14, lh: 14 }).tick(923, 1919, "pcd", "Y", { one: true, z: 18 }).say(949, 1921, "Y").tick(980, 1919, "pcd", "N", { one: true, z: 18 }).say(1006, 1921, "N");
    [["SUPERVISOR APPROVING", "jsup", 1873, 1929, "SERIAL NO."], ["JUV. COORD. REVIEWING", "jco", 1929, 1985, "SERIAL NO."], ["DATE / TIME DISPO. REPROD.", "jdt", 1985, 2042, "DIV. / CLERK"]].forEach(([t, k, y, z, u]) => s.cell(1041, y, 1466, z, t, k, { lx: 5 }).say(u === "SERIAL NO." ? 1393 : 1386, y + 5, u).put(1386, y + 21, 1463, z - 2, k + "s"));
    s.box(61, 1948, 1041, 2042); [245, 449, 664, 867].forEach((x) => s.line(x, 1948, x, 2042)); [[87, 113, 140, "11|C & R", "11|ACTION SUSP.", "14|PROVED ADULT"], [255, 278, 306, "13|EXON-INNOCENT", "12|REL-INSUF. EVID.", "03|COMMUNITY SERVICE"], [457, 486, 515, "04|CYA", "03|PROBATION", "05|OTH. LAW ENF. AGENCY"], [672, 698, 722, "18|JUV. TRF. MISD.", "17|FIRE DEPT.", "10|DEPT. MENTAL HEALTH"], [876, 901, 926, "16|DCFS", "|OTHER"]].forEach(([n, k, x, ...l]) => l.forEach((t, i) => { const [d, w] = t.split("|"), y = 1956 + i * 29.5; s.say(n, y + 2, d, { s: 14 }).tick(k, y, "jdis", w, { z: 17 }).say(x, y + 2, w, { s: 14 }); }));
    s.say(79, 2054, "05.02.00 (09/16/2022 WORKING)", { s: 15 }).say(701, 2049, "ARREST REPORT", { s: 24, b: true, a: "center" });
    return [s];
  }

  // ---- 03.14.00 FOLLOW-UP INVESTIGATION (its own room for the narrative) ----
  function followup(c) {
    const k = 1700 / 1365, s = new Sheet(c, 0, 0), x = (v) => (v - 20) * k, y = (v) => (v - 10) * k, B = (a, b, d, e, cls) => s.box(x(a), y(b), x(d), y(e), cls), P = (a, b, d, e, key, o) => s.put(x(a), y(b), x(d), y(e), key, o), T = (a, b, t, o = {}) => s.say(x(a), y(b), t, { s: 15, ...o });
    const C = (a, b, d, e, label, key, o = {}) => { B(a, b, d, e); T(o.c ? (a + d) / 2 : a + 9, b + 5, label, { a: o.c && "center", lh: 15, ...o.t }); if (key) P(a + 9, b + (o.vy || 19), d - 4, e - 2, key, { a: o.c && "center", ...o }); };
    T(79, 55, "LOS ANGELES POLICE DEPARTMENT", { s: 20, b: true }).say(x(79), y(74), "FOLLOW-UP INVESTIGATION", { s: 25, b: true }); B(718, 50, 991, 94, "thick"); T(855, 58, "CORONER CASE NUMBER", { s: 20, a: "center" }); P(724, 73, 986, 93, "coroner", { a: "center" }); s.tick(x(1109), y(54), "multi", "MULTIPLE", { z: 44 }); T(1158, 69, "MULTIPLE", { s: 21, b: true });
    C(79, 99, 261, 150, "DATE THIS REPORT", "done"); C(261, 99, 431, 150, "DATE ORIGINAL RPT.", "odate"); C(431, 99, 1043, 150, "SPECIFIC TYPE OF ORIGINAL RPT.  (ADW, TFV, EVID., ARREST/BURG., ETC.)", "crime"); C(1043, 99, 1134, 150, "RD", "rd"); C(1134, 99, 1344, 150, "DR NO.", "dr", { fixed: !c.edit });
    C(79, 150, 623, 205, "VICTIM BOOKED TO / ARRESTEE  (AS ON ORIGINAL REPORT)", "v_name", { who: "v_" }); C(623, 150, 904, 205, "IF RECLASSIFYING TO HOMICIDE\n             SEX / DESCENT  / AGE"); T(633, 186, "VICT'S"); P(690, 180, 901, 204, "hom"); C(904, 150, 1113, 205, "BKG NO. (SUPPL. TO ARREST)", "bkg"); C(1113, 150, 1344, 205, "WORK FOLDER\nPERIOD ORIG. RPT | INDEX NO.", "folder", { c: true, vy: 30 });
    B(79, 205, 1344, 237, "thick"); T(85, 208, "CASE STATUS", { s: 20, b: true }); [["1", "CLEARED BY ARREST", 247, 266, 292], ["2", "CLEARED OTHER", 517, 536, 562], ["3", "REPORT UNFOUNDED", 747, 767, 792], ["4", "INVESTIGATION CONTINUED", 1022, 1042, 1067]].forEach(([n, t, a, b, d]) => { T(a, 211, n, { s: 20, b: true }); s.tick(x(b), y(211), "status", t, { one: true, z: 23 }); T(d, 212, t, { s: 16 }); });
    B(79, 237, 1344, 258); T(711, 241, "Use this section only to add or correct info - do not repeat info from previous reports.  Exception:  Complete entire suspect info if making final disposition.", { s: 15.5, b: true, a: "center" });
    B(79, 258, 201, 327); T(138, 269, "DATE\nOCCURRED", { s: 20, b: true, a: "center", lh: 24 }); C(201, 258, 401, 327, "CHANGE TO - ON OR BETWEEN\n        MO   DAY   YEAR   TIME", "from", { vy: 34, t: { s: 14 } }); B(401, 258, 431, 327); T(408, 283, "&", { s: 20, b: true }); C(431, 258, 632, 327, "\n       MO   DAY   YEAR   TIME", "to", { vy: 34, t: { s: 14 } }); C(632, 258, 923, 327, "TYPE ORIGINAL REPORT - CHANGE TO", "ctype", { c: true }); C(923, 258, 1055, 327, "RD- CHG. TO", "crd"); C(1055, 258, 1194, 327, "DR NO. CHG. TO", "cdr"); C(1194, 258, 1344, 327, "INV DIV CHG TO", "cdiv");
    B(79, 327, 201, 387); T(195, 335, "PROPERTY\nVALUE:", { s: 19, b: true, lh: 23 }).el.lastChild.style.transform = "translateX(-100%)"; C(201, 327, 352, 387, "ADDITIONAL LOSS", "lost", { c: true }); C(352, 327, 513, 387, "PARTIAL RECOVERY", "recov", { c: true }); C(513, 327, 692, 387, "TOTAL RECOVERY", "trecov", { c: true }); C(692, 327, 952, 387, "DELETED FROM ORIG. RPT.", "deleted", { c: true }); C(952, 327, 1052, 387, "DESCRIPTION\nCHANGE", null, { c: true, t: { s: 13.5 } }); s.tick(x(993), y(357), "dchange", "DESCRIPTION CHANGE"); C(1052, 327, 1344, 387, "ITEM NOS. RECOVERED/DELETED\n(ON MULTI. RPTS. USE NARRATIVE)", "itemnos", { c: true, vy: 31 });
    [[387, 423, 473], [473, 511, 552], [552, 589, 632]].forEach(([a, m, z], i) => { const p = `s${i + 1}_`; B(79, a, 111, z); T(95, a + 9, `S-\n${i + 1}`, { s: 18, b: true, a: "center", lh: 36 }); [["SEX", 111, 159, "sex"], ["DESC", 159, 232, "desc"], ["HAIR", 232, 292, "hair"], ["EYES", 292, 357, "eyes"], ["HEIGHT", 357, 438, "ht"], ["WEIGHT", 438, 525, "wt"], ["DOB", 525, 632, "dob"], ["AGE", 632, 690, "age"]].forEach(([t, b, d, q]) => C(b, a, d, z, t, p + q, { c: true, vy: 32 })); C(690, a, 1344, m, "NAME & ADDRESS (OR NAME & CHARGE, IF ARRESTED)", p + "name", { who: p, vy: 17 }); C(690, m, 1161, z, "ACTION TAKEN", p + "act", { vy: 17 }); B(1161, m, 1344, z); ["MNU#", "CII#", "BKG#"].forEach((t, n) => { s.tick(x(1174 + n * 54), y(m + 4), p + "idk", t, { z: 14, one: true }); T(1190 + n * 53, m + 4, t, { s: 13 }); }); P(1167, m + 18, 1340, z - 2, p + "id"); });
    B(79, 632, 1344, 656, "thick"); T(90, 638, "NARRATIVE  (USE BELOW COLUMNS FOR MULTIPLE REPORTS ONLY)", { s: 20 }); B(79, 656, 1344, 678); [["P/T/D", 79, 139], ["MULTIPLE RPT:  DR NOS.", 139, 370], ["TYPE OF CRIME", 370, 591], ["RD", 591, 660], ["VICTIM'S NAME", 660, 1061], ["DATE ORIG. RPT.", 1061, 1212], ["VALUE", 1212, 1344]].forEach(([t, a, z]) => { T((a + z) / 2, 663, t, { a: "center" }); if (a > 79) s.box(x(a) - 2, y(656), x(a) + 1, y(688), "ink"); });
    B(79, 678, 1344, 1597); s.room = [x(95), y(700), x(1332), y(1590)];
    B(79, 1597, 1344, 1633); T(146, 1602, "WAS PROPERTY BOOKED IN CONJUNCTION\n        WITH THIS REPORT OR INCIDENT?", { lh: 17 }); T(690, 1609, "IF YES, HAS 10.06.00 BEEN COMPLETED?"); [[467, "NO", "pbk", 491], [545, "YES", "pbk", 569], [1092, "NO", "pcd", 1116], [1168, "YES", "pcd", 1192]].forEach(([a, t, q, b]) => { s.tick(x(a), y(1600), q, t, { one: true, z: 23 }); T(b, 1608, t, { s: 19 }); });
    B(79, 1633, 690, 1677); B(79, 1677, 690, 1723); B(690, 1633, 1344, 1677); B(690, 1677, 1344, 1723);
    T(91, 1637, "SUPERVISOR  APPROVING"); P(91, 1651, 465, 1676, "sup"); T(471, 1637, "SERIAL NO."); P(471, 1651, 686, 1676, "supser"); T(91, 1680, "DATE & TIME REPRODUCED"); P(91, 1694, 350, 1722, "repro"); T(355, 1680, "DIVISION"); P(355, 1694, 475, 1722, "repdiv"); T(480, 1680, "CLERK"); P(480, 1694, 686, 1722, "clerk");
    [[1633, 1], [1677, 2]].forEach(([a, n]) => { T(694, a + 4, "REPORTING OFFICER(S)"); P(700, a + 17, 1060, a + 43, `me${n}`); T(1065, a + 4, "SERIAL NO."); P(1065, a + 17, 1220, a + 43, `ser${n}`); T(1224, a + 4, "DIVISION"); P(1224, a + 17, 1341, a + 43, `div${n}`); });
    T(81, 1725, "03.14.00 (10/13)"); T(704, 1727, "FOLLOW-UP INVESTIGATION", { b: true, s: 16, a: "center" }); T(919, 1726, "INC#", { b: true, s: 18 }); P(965, 1722, 1344, 1744, "inc", { fixed: true, s: 20 });
    return [s];
  }

  // ---- 10.01.00 PROPERTY REPORT: its columns are the real ones (Manual 5/030.40), the boxes over them are ours ----
  function property(c) {
    const s = new Sheet(c, 0, 0);
    s.say(115, 52, "Los Angeles Police Department", { s: 21, b: true }).say(115, 77, "PROPERTY REPORT", { s: 29, b: true }).say(1526, 92, "10.01.00", { s: 16 }).tick(620, 74, "pkind", "EVIDENCE", { z: 26, one: true }).say(656, 78, "EVIDENCE", { s: 18, b: true }).tick(800, 74, "pkind", "FOUND PROPERTY", { z: 26, one: true }).say(836, 78, "FOUND PROPERTY", { s: 18, b: true }).tick(1050, 74, "pkind", "SAFEKEEPING", { z: 26, one: true }).say(1086, 78, "SAFEKEEPING", { s: 18, b: true });
    s.cell(115, 120, 700, 186, "INVESTIGATIVE UNIT", "unit").cell(700, 120, 1130, 186, "INC #", "inc", { fixed: true }).cell(1130, 120, 1591, 186, "DR #", "dr", { fixed: true }).cell(115, 186, 840, 252, "LOCATION PROPERTY FOUND / TAKEN FROM", "loc").cell(840, 186, 1130, 252, "DATE & TIME", "occ").cell(1130, 186, 1591, 252, "LOC. EVID. BKD.", "evloc").cell(115, 252, 840, 318, "PERSON PROPERTY TAKEN FROM / ARRESTEE", "v_name", { who: "v_" }).cell(840, 252, 1591, 318, "CONNECTING REPORT(S) (TYPE & DR #)", "conn");
    s.cell(115, 2000, 840, 2066, "REPORTING OFFICER(S)", "me1").say(560, 2005, "SERIAL NO.").put(560, 2021, 690, 2064, "ser1").say(700, 2005, "DIV./DETAIL").put(700, 2021, 836, 2064, "div1").cell(840, 2000, 1591, 2066, "SUPERVISOR APPROVING", "sup").say(1310, 2005, "SERIAL NO.").put(1310, 2021, 1586, 2064, "supser").box(115, 318, 1591, 2000);
    s.room = [130, 400, 1576, 1990]; s.cols = [318, 384]; return [s];
  }
  // ---- CHP 180 VEHICLE REPORT: the names of the boxes are from the CHP's own guide, where they stand is ours ----
  function impound(c) {
    const s = new Sheet(c, 0, 0), R = (y, h, l) => l.forEach(([a, z, t, k, o]) => s.cell(a, y, z, y + h, t, k, o));
    s.say(115, 52, "STATE OF CALIFORNIA", { s: 15 }).say(115, 72, "VEHICLE REPORT", { s: 29, b: true }).say(1591, 84, "CHP 180", { s: 18, b: true }).el.lastChild.style.transform = "translateX(-100%)";
    R(112, 62, [[115, 560, "REPORTING DEPARTMENT", "dept"], [560, 760, "LOCATION CODE", "lcode"], [760, 1130, "DATE / TIME OF REPORT", "rep"], [1130, 1591, "FILE NO.", "dr", { fixed: true }]]); R(174, 62, [[115, 760, "LOCATION TOWED / STOLEN FROM", "loc"], [760, 960, "ODOMETER READING", "odo"], [960, 1130, "LOG NO.", "inc", { fixed: true }], [1130, 1591, "DATE / TIME DISPATCH NOTIFIED", "disp"]]);
    R(236, 62, [[115, 230, "YEAR", "c_year"], [230, 480, "MAKE", "c_make", { car: "c_" }], [480, 740, "MODEL", "c_model"], [740, 900, "BODY TYPE", "c_body"], [900, 1090, "COLOR", "c_color"], [1090, 1350, "LICENSE NO.", "c_lic"], [1350, 1470, "MONTH / YEAR", "c_exp", { ls: 13 }], [1470, 1591, "STATE", "c_state"]]); R(298, 62, [[115, 760, "VEHICLE IDENTIFICATION NO.", "c_vin"], [760, 1090, "ENGINE NO.", "c_eng"], [1090, 1591, "VALUATION BY", "c_val"]]);
    R(360, 92, [[115, 853, "REGISTERED OWNER", "c_owner", { lines: true }], [853, 1591, "LEGAL OWNER", "c_legal", { lines: true }]]); s.box(115, 452, 1591, 496); ["STORED", "IMPOUNDED", "RELEASED", "RECOVERED"].forEach((t, i) => s.tick(140 + i * 300, 462, "vstat", t, { z: 24 }).say(174 + i * 300, 465, t, { s: 18, b: true }));
    R(496, 62, [[115, 700, "TOWING / STORAGE CONCERN", "tow"], [700, 1591, "STORAGE AUTHORITY / REASON", "auth"]]); R(558, 62, [[115, 853, "TOWED TO / STORED AT", "stored"], [853, 1222, "CONDITION", "cond"]]); s.box(1222, 558, 1591, 620); [["AIRBAG?", "airb", 562], ["DRIVEABLE?", "drive", 582], ["VIN SWITCHED?", "vsw", 602]].forEach(([t, k, y]) => s.say(1232, y, t).tick(1400, y - 1, k, "YES", { one: true, z: 16 }).say(1424, y, "YES").tick(1490, y - 1, k, "NO", { one: true, z: 16 }).say(1514, y, "NO"));
    R(620, 62, [[115, 560, "DATE / TIME OF OCCURRENCE", "occ"], [560, 930, "DATE / TIME REPORTED", "srep"], [930, 1260, "NAME OF REPORTING PARTY (R/P)", "v_name", { who: "v_" }], [1260, 1591, "LAST DRIVER OF VEHICLE", "last"]]); s.box(115, 682, 1591, 712).say(125, 689, "REMARKS", { s: 16, b: true }).box(115, 712, 1591, 2000); R(2000, 66, [[115, 760, "SIGNATURE OF OFFICER TAKING REPORT", "me1"], [760, 960, "I.D. NO.", "ser1"], [960, 1591, "SUPERVISOR", "sup"]]);
    s.room = [130, 722, 1576, 1990]; return [s];
  }

  // ---- the narrative sheet (the sheet that goes behind the 03.01.00): items at the top, then the story ----
  const COLS = [["item", "ITEM\nNO.", 115, 193], ["quan", "QUAN.", 193, 284], ["article", "ARTICLE", 284, 491], ["serial", "SERIAL NO.", 491, 663], ["brand", "BRAND", 663, 861], ["model", "MODEL NO.", 861, 1048], ["misc", "MISC. DESCRIPTION (COLOR, SIZE,\nINSCRIPTIONS, CALIBER, REVOLVER, ETC.)", 1048, 1416], ["value", "DOLLAR VALUE", 1416, 1591]];
  const PCOLS = COLS.slice(0, 7).map((x, i) => (i === 6 ? [x[0], x[1], x[2], 1591] : x));
  const heads = (s, cols, y, z) => cols.forEach(([, t, a, b]) => s.box(a, y, b, z).say(t.startsWith("MISC") ? a + 8 : (a + b) / 2, y + (t.includes("\n") ? 17 : 27), t, { s: t.startsWith("MISC") ? 14.5 : 17, b: true, a: t.startsWith("MISC") ? undefined : "center", lh: t.startsWith("MISC") ? 22 : 24 }));
  function continuation(c, type) {
    const s = new Sheet(c, 0, 0);
    if (type === "follow") { s.say(117, 50, "PAGE", { s: 22 }).put(176, 42, 215, 74, "page", { fixed: true, s: 24, a: "center" }).say(219, 50, "OF", { s: 22 }).put(252, 42, 290, 74, "pages", { fixed: true, s: 24, a: "center" }).say(853, 46, "FOLLOW-UP INVESTIGATION", { s: 25, b: true, a: "center" }).say(1310, 50, "DR#", { s: 22 }).put(1366, 42, 1600, 74, "dr", { fixed: true, s: 25 }).box(115, 82, 1591, 2100, "thick"); s.room = [150, 130, 1556, 2080]; return s; }
    s.box(115, 135, 284, 217).say(124, 158, "Page", { s: 19, b: true }).line(180, 181, 241, 182).put(180, 152, 241, 181, "page", { fixed: true, a: "center" }).say(158, 192, "of", { s: 19, b: true }).line(180, 214, 241, 215).put(180, 186, 241, 214, "pages", { fixed: true, a: "center" });
    s.cell(284, 135, 920, 217, "", "crime2", { fixed: true, vy: 34, vx: 14 }).say(294, 150, "TYPE OF REPORT", { s: 18, b: true }).cell(920, 135, 1209, 217, "", "bkg", { fixed: true, vy: 34, vx: 14 }).say(926, 150, "BOOKING NO.", { s: 18, b: true }).cell(1209, 135, 1591, 217, "", "dr", { fixed: true, vy: 34, vx: 14 }).say(1214, 150, "DR NO.", { s: 18, b: true });
    heads(s, COLS, 217, 303); s.box(115, 303, 1591, 2057); s.box(115, 135, 1591, 2057, "thick"); s.room = [132, 318, 1576, 2045]; s.items = COLS; return s;
  }

  // ---- the story over as many sheets as it takes ----
  const pen = document.createElement("canvas").getContext("2d"), LH = 32, SIZE = 26;
  function wrap(text, width, size = SIZE, face = TYPE) {
    pen.font = `${size}px ${face}`; const out = [];
    for (const line of String(text || "").split("\n")) {
      let now = "";
      for (const word of line.split(/(?<= )/)) { if (now && pen.measureText((now + word).trimEnd()).width > width) { out.push(now.trimEnd()); now = ""; } let w = word; while (pen.measureText(w).width > width) { let n = w.length; while (pen.measureText(w.slice(0, n)).width > width) n--; out.push(w.slice(0, n)); w = w.slice(n); } now += w; }
      out.push(now.trimEnd());
    }
    return out;
  }
  const HEAD = /^(ADDITIONAL( PERSONS INVOLVED)?|SOURCE OF ACTIVITY|INVESTIGATION|ARREST|INJUR(Y|IES)\/MEDICAL TREATMENT|PHOTOS, RECORDINGS, VIDEOS, DICV, BWV, AND DIGITAL IMAGING|BOOKING|EVIDENCE|CANVASSING|COLLISION SUMMARY|PROPERTY [A-Z/]+|COURT INFORMATION|CRIME SUMMARY|FOLLOW-UP INVESTIGATION|CASE STATUS|SUPPLEMENTAL|REMARKS):?$/;
  const rowLines = (r, cols) => cols.map(([k, , a, b]) => wrap(r[k] || "", b - a - 14, 21, FACE));
  function story(c, first, kind) {
    const sheets = [...first], lines = wrap(c.f.text, 1400); while (lines.length && !lines.at(-1)) lines.pop();
    let s = first.at(-1), y = 0, items = Array.isArray(c.f.items) ? [...c.f.items] : [];
    const open = (q) => { s = q; y = s.room[1]; s.write = []; }, next = () => { const q = continuation(c, kind); sheets.push(q); open(q); };
    if (s.room) { open(s); if (s.cols) heads(s, PCOLS, ...s.cols); } else if (lines.length || items.length) next(); else return sheets;
    const cols = s.cols ? PCOLS : COLS;
    for (const r of items) { const l = rowLines(r, cols), h = Math.max(...l.map((x) => x.length)) * 25 + 7; if (y + h > s.room[3]) next(); l.forEach((t, i) => { const e = el("div", "goods", t.map((x) => el("div", "", x || " "))); s.el.append(at(e, cols[i][2] + 8, y, cols[i][3] - 4, y + h)); }); y += h; }
    if (items.length) y += 18;
    for (const t of lines) { if (y + LH > s.room[3]) next(); if (t || y > s.room[1]) { const e = at(el("div", "w" + (HEAD.test(t) ? " hd" : ""), t || " "), s.room[0], y, s.room[2], y + LH); s.el.append(e); y += LH; } }
    return sheets;
  }
  // the same sheet to write on: rows for the items, one long page for the story
  function desk(c, first, kind) {
    let s = first.at(-1); const sheets = [...first]; if (!s.room) { s = continuation(c, kind); sheets.push(s); }
    if (s.cols) heads(s, PCOLS, ...s.cols);
    const cols = s.cols ? PCOLS : s.items, own = s.el, flow = at(el("div", "flow"), cols ? 115 : s.room[0], s.room[1], cols ? 1591 : s.room[2], s.room[3]); flow.style.height = "auto"; flow.style.minHeight = `${s.room[3] - s.room[1]}px`;
    if (cols) {
      const got = [], box = el("div", "items"); box.style.gridTemplateColumns = cols.map(([, , a, b]) => `${b - a}px`).join(" ");
      const add = (r = {}) => { const o = {}; got.push(o); for (const [k, t] of cols) { const e = el("input", "v"); e.value = r[k] || ""; e.maxLength = 200; e.spellcheck = false; e.autocomplete = "off"; e.dataset.s = 21; e.setAttribute("aria-label", t.replace("\n", " ")); e.addEventListener("input", () => { const a = e.selectionStart; e.value = e.value.toUpperCase(); e.setSelectionRange(a, a); fit(e); if (got.at(-1) === o && got.length < 40) add(); }); o[k] = e; box.append(e); } };
      for (const r of Array.isArray(c.f.items) ? c.f.items : []) add(r); const n = s.cols ? 6 : 2; while (got.length < n || Object.values(got.at(-1)).some((e) => e.value)) add();
      c.out.items = () => got.map((o) => Object.fromEntries(Object.entries(o).map(([k, e]) => [k, e.value.trim()]).filter(([, v]) => v))).filter((o) => Object.keys(o).length); flow.append(box);
    }
    const t = el("textarea", "story"); t.value = c.f.text || ""; t.maxLength = 6000; t.spellcheck = false; t.setAttribute("aria-label", "Narrative"); flow.append(t); own.append(flow); c.out.text = () => t.value; c.story = t;
    // the sheet gets longer with the story; what is printed under it moves along
    const foot = [...own.children].filter((e) => parseFloat(e.style.top) >= s.room[3] - 2 && e !== flow), tall = [...own.children].filter((e) => e !== flow && !foot.includes(e) && parseFloat(e.style.top) + parseFloat(e.style.height || 0) >= s.room[3]).map((e) => [e, parseFloat(e.style.height)]), was = foot.map((e) => parseFloat(e.style.top)); let more = 0;
    c.grow = () => { t.style.height = "auto"; const need = t.offsetTop + Math.max(t.scrollHeight + 10, 300), m = Math.max(0, need - (s.room[3] - s.room[1])); t.style.height = `${Math.max(t.scrollHeight + 10, s.room[3] - s.room[1] - t.offsetTop)}px`; if (m === more) return; more = m; own.style.height = `${H + m}px`; foot.forEach((e, i) => { e.style.top = `${was[i] + m}px`; }); tall.forEach(([e, h]) => { e.style.height = `${h + m}px`; }); c.size?.(); };
    t.addEventListener("input", () => c.grow());
    return sheets;
  }

  const FORMS = { "INVESTIGATIVE REPORT": [investigative, ""], "ARREST REPORT": [arrest, ""], "FOLLOW UP": [followup, "follow"], "PROPERTY REPORT": [property, ""], "VEHICLE IMPOUND": [impound, ""], BURGLARY: [investigative, ""] };
  const nice = (n) => (/^\d{9}$/.test(n || "") ? n.replace(/^(\d\d)(\d\d)(\d{5})$/, "$1-$2-$3") : n || "");
  // every sheet is drawn at its real size and then made as wide as the page has room for
  function mount(c, sheets) {
    sheets.forEach((s, i) => s.el.querySelectorAll(".v").forEach((e) => { if (e.dataset.page) e.textContent = i + 1; }));
    const box = el("div", "lapd-paper" + (c.edit ? " is-edit" : ""), sheets.map((s) => el("div", "leaf", s.el)));
    const wide = new Map(); let seen = false;
    c.size = () => { for (const s of sheets) { const q = s.el.parentElement, k = q.clientWidth / W; if (!k) continue; s.el.style.transform = `scale(${k})`; q.style.height = `${(parseFloat(s.el.style.height) || H) * k}px`; } };
    const look = new ResizeObserver(() => requestAnimationFrame(() => {
      let other = false; for (const s of sheets) { const n = s.el.parentElement.clientWidth; if (n !== wide.get(s)) { wide.set(s, n); other = n > 0; } }
      if (!other) return; c.size(); if (!seen) { seen = true; box.querySelectorAll(".pg .v").forEach(fit); c.grow?.(); }
    }));
    for (const s of sheets) look.observe(s.el.parentElement);
    return box;
  }
  const draw = (type, c) => { const [form, kind] = FORMS[type] || [null, ""], first = form ? form(c) : [continuation(c, "")]; return c.edit ? desk(c, first, kind) : story(c, first, kind); };
  const count = (type, f) => { const c = { edit: false, f, ticks: {}, at: {}, out: {} }; return draw(type, c).length; };
  const number = (sheets) => sheets.forEach((s, i) => { s.el.querySelectorAll("[data-pg]").forEach((e) => { e.textContent = e.dataset.pg === "page" ? i + 1 : sheets.length; }); });

  function paper(r) {
    const when = r.date ? `${r.date} ${(r.time || "").slice(0, 5).replace(":", "")}` : "", f = { ...(r.f || {}) }, type = FORMS[r.type] && r.f ? r.type : "";
    const c = { edit: false, ticks: {}, at: {}, out: {}, f: { done: when.slice(0, 10), rep: when, me1: r.name || r.by || "", ser1: r.serial || "", ...f, text: r.text || "", dr: r.type === "FOLLOW UP" && f.dr ? f.dr : nice(r.dr), inc: r.inc || "", crime2: [r.type, f.crime].filter((x, i, l) => x && l.indexOf(x) === i).join(" - ") } };
    c.f.page = "·"; c.f.pages = "·"; const sheets = draw(type, c); tag(sheets); number(sheets); return mount(c, sheets);
  }
  const tag = (sheets) => sheets.forEach((s) => { let n = 0; s.el.querySelectorAll(".v").forEach((e) => { if (e.textContent === "·") e.dataset.pg = n++ ? "pages" : "page"; }); });
  // headings nobody wrote anything under are left out, as the form says
  function tidy(text) {
    const out = [], l = String(text || "").replace(/[ \t]+$/gm, "").split("\n");
    for (let i = 0; i < l.length; i++) { if (HEAD.test(l[i].trim())) { let n = i + 1; while (n < l.length && !l[n].trim()) n++; if (n >= l.length || HEAD.test(l[n].trim())) { i = n - 1; continue; } } out.push(l[i]); }
    return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  function fill(type, values, start = {}) {
    const c = { edit: true, ticks: {}, at: {}, out: {}, f: { crime2: type, ...values.f, text: values.text || "", inc: values.f?.inc || start.inc?.num || "", dr: values.f?.dr || "", page: "·", pages: "·" }, people: people(start), cars: cars(start) };
    const sheets = draw(type, c); tag(sheets); number(sheets); const box = mount(c, sheets);
    return { el: box, story: c.story, values() {
      const f = {}; for (const [k, g] of Object.entries(c.out)) { const v = g(); if (k !== "text" && v && v.length) f[k] = v; }
      for (const k of ["page", "pages", "crime2", "inc", ...(type === "FOLLOW UP" ? [] : ["dr"])]) delete f[k];
      const turn = (n) => (/^[^,]+, \S/.test(n || "") ? n.replace(/^([^,]+), ([^,]+?)( [A-Z])?$/, "$2 $1") : n || ""), who = type === "ARREST REPORT" ? [f.a_first, f.a_last].filter(Boolean).join(" ") : turn(f.v_name);
      return { f, text: tidy(c.out.text()), persons: who }; } };
  }

  // ---- what the computer knows already ----
  const age = (dob) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dob || ""); if (!m) return ""; const n = new Date(), a = n.getFullYear() - m[3] - (n < new Date(n.getFullYear(), m[1] - 1, m[2]) ? 1 : 0); return a > 0 && a < 120 ? String(a) : ""; };
  const ft = (h) => { const m = /^(\d)'?-?\s*(\d{1,2})"?$/.exec(h || ""); return m ? m[1] + m[2].padStart(2, "0") : h || ""; };
  function people(S) {
    const l = [], i = S.inc; if (!i) return l;
    const add = (p) => { const last = p.last || "", first = p.first || "", name = last ? `${last}, ${first}` : p.name || ""; if (!name || l.some((x) => x.label === name)) return;
      l.push({ label: name, p, as: (k) => { const base = { [k + "sex"]: p.sex, [k + "desc"]: p.desc, [k + "ht"]: ft(p.hgt), [k + "wt"]: p.wgt, [k + "hair"]: p.hair, [k + "eyes"]: p.eyes, [k + "age"]: age(p.dob), [k + "dob"]: p.dob, [k + "dl"]: p.ol, [k + "phone"]: p.phone }; const [street, city, st] = String(p.addr || "").split(",").map((x) => x.trim());
        if (k === "a_") return { ...base, a_last: last, a_first: first, a_addr: street, a_city: city, a_state: st, a_dlst: p.ol ? "CA" : "" }; if (/^s\d_$/.test(k)) return { ...base, [k + "name"]: [name, street, city, p.dob].filter(Boolean).join(", ") }; return { ...base, [k + "name"]: name, [k + "addr"]: k === "v_" ? [street, city].filter(Boolean).join(", ") : street, [k + "city"]: city }; } }); };
    (i.persons || []).forEach(add); if (i.pr?.name) { const w = i.pr.name.trim().split(/\s+/), known = l.find((x) => x.label === `${w.at(-1)}, ${w.slice(0, -1).join(" ")}`); if (!known) add({ last: w.length > 1 ? w.at(-1) : "", first: w.slice(0, -1).join(" "), name: i.pr.name, phone: i.pr.phone, addr: i.pr.addr }); }
    return l;
  }
  const cars = (S) => (S.inc?.vehicles || []).map((v) => { const all = [v.year, v.make, v.model, v.color, v.plate].filter(Boolean).join(", "); return { label: [v.plate, v.color, v.model].filter(Boolean).join(" "), v, as: (k) => (k === "sv_" ? { sv_year: v.year, sv_make: [v.make, v.model].filter(Boolean).join(" "), sv_color: v.color, sv_lic: v.plate, sv_state: "CA" } : k === "c_" ? { c_year: v.year, c_make: v.make, c_model: v.model, c_color: v.color, c_lic: v.plate, c_state: "CA", c_vin: v.vin, c_owner: v.owner } : k === "a_" ? { a_plate: v.plate, a_plst: "CA" } : { [k]: all }) }; });
  const STORY = { "INVESTIGATIVE REPORT": ["SOURCE OF ACTIVITY", "INVESTIGATION", "INJURY/MEDICAL TREATMENT", "PHOTOS, RECORDINGS, VIDEOS, DICV, BWV, AND DIGITAL IMAGING", "EVIDENCE", "CANVASSING", "ADDITIONAL", "COURT INFORMATION"], "ARREST REPORT": ["SOURCE OF ACTIVITY", "INVESTIGATION", "ARREST", "INJURY/MEDICAL TREATMENT", "PHOTOS, RECORDINGS, VIDEOS, DICV, BWV, AND DIGITAL IMAGING", "BOOKING", "EVIDENCE", "ADDITIONAL", "COURT INFORMATION"], "FOLLOW UP": ["CRIME SUMMARY", "FOLLOW-UP INVESTIGATION", "CASE STATUS"], "TRAFFIC COLLISION": ["SOURCE OF ACTIVITY", "COLLISION SUMMARY", "INVESTIGATION", "INJURY/MEDICAL TREATMENT", "ADDITIONAL"] };
  const code = (t) => (/^\d{3,5}/.test(t || "") ? t : "");
  function begin(type, S) {
    const i = S.inc, me = S.me || {}, hour = (t) => String(t || "").slice(0, 5).replace(":", ""), f = { me1: me.name, ser1: me.serial, div1: [me.div || "SOW", me.cs && !/DESK/.test(me.cs) ? me.cs : ""].filter(Boolean).join(" "), div: me.div || "SOW", me2: me.partner || "" };
    const P = people(S), C = cars(S), pr = i?.pr?.name ? P.find((x) => x.p.name === i.pr.name || i.pr.name.toUpperCase() === `${x.p.first} ${x.p.last}`.trim()) : null, rest = P.filter((x) => x !== pr), now = `${S.date || ""} ${hour(S.time)}`.trim();
    if (i) {
      const loc = [i.loc, i.apt].filter(Boolean).join(" "), when = `${i.date} ${hour(i.time)}`; Object.assign(f, { loc, rd: i.beat || "", occ: when, rep: when });
      if (type === "INVESTIGATIVE REPORT") { f.crime = code(i.type); if (pr) { Object.assign(f, pr.as("v_")); f.rp = i.pr.name; f.phoned = "RECEIVED BY PHONE"; } rest.slice(0, 3).forEach((p, n) => Object.assign(f, p.as(`i${n + 1}_`))); }
      if (type === "ARREST REPORT") { if (rest[0]) Object.assign(f, rest[0].as("a_")); if (pr) Object.assign(f, pr.as("i1_"), { i1_code: "R" }); Object.assign(f, { aloc: loc, crime: code(i.type), adate: S.date, atime: hour(i.came || S.time), detail: me.cs || "", adm: me.name, admser: me.serial }); if (C[0]) f.used = C[0].as("used").used; }
      if (type === "VEHICLE IMPOUND") { if (C[0]) Object.assign(f, C[0].as("c_")); f.vstat = "IMPOUNDED"; f.disp = when; f.occ = ""; }
      if (type === "FOLLOW UP") { f.odate = i.date; f.crime = code(i.type); }
    }
    if (type === "VEHICLE IMPOUND") { f.dept = "LOS ANGELES POLICE DEPARTMENT"; f.rep = now; }
    if (type === "FOLLOW UP") { f.done = S.date; f.status = "INVESTIGATION CONTINUED"; }
    if (type === "PROPERTY REPORT") { f.pkind = "EVIDENCE"; f.evloc = "SOW PROPERTY"; f.items = (Array.isArray(S.evidence) ? S.evidence : []).map((e, n) => ({ item: String(n + 1), quan: String(e.quan || 1), article: e.article, serial: e.serial, brand: e.brand, model: e.model, misc: e.misc })); }
    if (type === "INVESTIGATIVE REPORT" && S.evidence?.length && S.evidence.length <= 3) { f.multi = "COMBINED EVID. REPORT"; f.evloc = "SOW PROPERTY"; S.evidence.forEach((e, n) => { for (const [k, v] of Object.entries({ item: String(n + 1), quan: String(e.quan || 1), article: e.article, serial: e.serial, brand: e.brand, model: e.model, misc: e.misc })) if (v) f[`e${n + 1}_${k}`] = v; }); }
    // only the first line, the rest is the officer's own
    const day = (d) => { const m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(d || ""); return m ? `${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][m[1] - 1]} ${Number(m[2])}, ${m[3]}` : d; };
    const cap = (n) => String(n || "").toLowerCase().replace(/(^|[\s'-])([a-z])/g, (x, a, b) => a + b.toUpperCase()), rank = /Detective|Sergeant|Lieutenant|Captain|Commander|Chief/.exec(cap(me.rank))?.[0] || "Officer", last = (n) => cap(String(n || "").trim().split(/[,\s]+/).at(/,/.test(n) ? 0 : -1));
    const us = me.name ? (me.partner ? `my partner, Officer ${last(me.partner)}, and I, ${rank} ${last(me.name)}, Serial No. ${me.serial},` : `I, ${rank} ${last(me.name)}, Serial No. ${me.serial},`) : "I", unit = me.cs && !/DESK/.test(me.cs) ? ` assigned to Unit ${me.cs},` : "";
    const line = i && ["INVESTIGATIVE REPORT", "ARREST REPORT", "TRAFFIC COLLISION"].includes(type) ? `On ${day(i.date)}, at ${hour(i.time)} hours, ${us}${unit} received a radio call of ${/^[AEIOU]/i.test(i.type) ? "an" : "a"} ${i.type} at ${[i.loc, i.apt].filter(Boolean).join(" ")}.${i.came ? ` We arrived at ${hour(i.came)} hours.`.replace("We", me.partner ? "We" : "I") : ""}` : "";
    const text = STORY[type] ? STORY[type].map((h, n) => `${h}:\n${n ? "" : line}`).join("\n\n") : "";
    for (const k of Object.keys(f)) if (f[k] === undefined || f[k] === null || f[k] === "") delete f[k];
    return { f, text };
  }

  // ---- writing one: the kind of report, the call it is about, the form, file it ----
  // o: ask(action, p) -> answer of the police computer, types, num (the call), type, report (an own report to correct), done(dr), shut(), filed(text)
  const drafts = {};                                          // what was started and not filed yet stays until it is
  const title = (t) => t.toLowerCase().replace(/\b[a-z]/g, (x) => x.toUpperCase());
  function writer(o) {
    let type = o.report?.type || o.type || o.types[0], num = o.num || "", start = null, form = null, before = "", busy = false;
    const tabs = el("div", "wr-tabs"), call = el("select", "wr-call"), file = el("button", "wr-file", o.report ? "Save" : "File Report"), close = el("button", "wr-shut", "Close"), err = el("div", "wr-err"), page = el("div", "wr-page"), box = el("div", "wr", el("div", "wr-bar", tabs, call, err, file, close), page);
    err.setAttribute("role", "alert"); call.setAttribute("aria-label", "Incident"); file.type = close.type = "button";
    const id = () => `${o.report?.dr || num}|${type}`, keep = () => { if (form) { const v = form.values(); if (JSON.stringify(v) !== before) drafts[id()] = { f: v.f, text: form.story.value }; } };
    const show = () => {
      tabs.replaceChildren(...(o.report ? [type] : o.types).map((t) => { const b = el("button", t === type ? "on" : "", title(t)); b.type = "button"; b.setAttribute("aria-pressed", String(t === type)); b.onclick = () => { if (t === type) return; keep(); type = t; show(); }; return b; }));
      const first = o.report ? { f: { ...(o.report.f || {}), inc: o.report.inc }, text: o.report.text } : begin(type, start);
      form = fill(type, first, start); before = JSON.stringify(form.values());
      if (drafts[id()]) form = fill(type, drafts[id()], start);
      page.replaceChildren(form.el); page.scrollTop = 0; err.textContent = "";
    };
    const load = async () => {
      const r = await o.ask("reportStart", { num }); if (!r?.ok) { err.textContent = r?.err || "NO CONNECTION"; return; } start = { ...r, me: r.who, inc: r.call };
      const l = start.list || [], row = (i) => { const e = el("option", "", `${i.num.slice(-4)}  ${i.type}  ${i.loc}`); e.value = i.num; return e; }, none = el("option", "", "No incident"); none.value = "";
      call.replaceChildren(none, ...[["Open", l.filter((i) => i.open)], ["Closed", l.filter((i) => !i.open)]].filter(([, x]) => x.length).map(([t, x]) => { const g = el("optgroup", "", x.map(row)); g.label = t; return g; }));
      if (num && !l.some((i) => i.num === num) && start.inc) call.append(row(start.inc)); call.value = start.inc ? num : ""; call.disabled = !!o.report; show();
    };
    call.onchange = () => { keep(); num = call.value; load(); };
    page.addEventListener("input", () => { clearTimeout(page.t); page.t = setTimeout(keep, 400); });
    close.onclick = () => { keep(); o.shut(); };
    file.onclick = async () => {
      if (busy || !form) return; const v = form.values();
      if ((!v.text && !(type === "PROPERTY REPORT" && v.f.items) && !(type === "VEHICLE IMPOUND" && v.f.c_lic)) || (!o.report && v.text && !/^(PROP|VEH)/.test(type) && v.text === JSON.parse(before).text)) { err.textContent = "NARRATIVE REQUIRED"; form.story.focus(); form.story.scrollIntoView({ block: "center" }); return; }
      busy = true; file.disabled = true; const r = await o.ask("report", { type, text: v.text, f: v.f, persons: v.persons, num, dr: o.report?.dr }); busy = false; file.disabled = false;
      if (!r?.ok) { err.textContent = r?.err || "NO CONNECTION"; return; }
      clearTimeout(page.t); delete drafts[id()]; form = null; o.done(r.dr);
    };
    load(); return box;
  }
  // reading one: me = the serial number of who looks, his own report he can correct
  function reader(r, o) {
    const b = [], add = (t, fn, cls) => { const e = el("button", cls, t); e.type = "button"; e.onclick = fn; b.push(e); };
    if (o.correct && r.serial && r.serial === o.me) add("Correct", () => o.correct(r), "wr-file"); add("Close", o.shut, "wr-shut");
    return el("div", "wr", el("div", "wr-bar", el("b", "wr-name", `DR ${nice(r.dr)}`), el("span", "wr-kind", title(r.type)), el("span", "wr-err"), b), el("div", "wr-page", paper(r)));
  }
  return { paper, fill, begin, tidy, count, writer, reader, title, nice, has: (t) => !!FORMS[t] };
})();
