// personalized.html, "Personalized" (user, Dec 14, 2026): pick a scroll gun, initials (3 capitals) or a name, where it
// goes and the font, and see it drawn on that gun's own listing photo. Add to Cart puts it in the cart as an item of its
// own (addPersonal in script.js, which also has the prices); it is ordered at checkout like any gun, and the order in the
// GDE app has the choices and the two preview pictures.
//   Slide, side and top: the scroll runs right up to the letters and only the letters are cut out of it, as bright bare metal
//   with an outline in the color of the gun's own engraved lines there (user, Dec 14; the sanded top was dropped the same day).
//   Barrel: the engraving takes the place of the caliber text (user, Dec 14).
//   The gun lies perfectly level and the preview opens on the full gun and stays there (user, Dec 14). Also his, Dec 14: more
//   fonts, italic where the font has one, gold letters on every gun, and sliders
//   for the size, the place along the slide, the place up or down (rise) and the outline (line, in mm).
// Numbers in GUNS are pixels on the 2400 x 1350 level photos; those, the bare-metal pictures and their x, y come from
// ../personalized_metal.py. The choices are checked again in api/_personalize.js: change both together.
(() => {
  const form = document.querySelector("#personalForm");
  if (!form) return;
  const W = 2400, H = 1350;

  const CUT = { ink: [34, 35, 38], floor: [72, 74, 78], shine: .6 }; // engraving on the plain barrel
  // at = the middle of the engraving, w x h = the room the normal size fills, most = the room the largest size may fill
  // (it also limits how far the engraving moves up or down),
  // room = how far along the slide (photo x) the engraving may be moved.
  const GUNS = {
    "scroll-engraved-pearl": { name: "Scroll Engraved Pearl", note: "Polished steel",
      left: { ink: [77, 69, 68], metal: [680, 185], at: [1099, 270], room: [694, 1506], w: 800, h: 108, most: [800, 132] },
      rear: { ink: [92, 88, 82], metal: [423, 583], at: [642, 676], room: [440, 888], w: 141, h: 83, most: [150, 190] },
      front: { ink: [92, 88, 82], metal: [1257, 590], at: [1678, 682], room: [1292, 2094], w: 790, h: 87, most: [790, 124] },
      barrel: { metal: [909, 636], at: [1104, 685], room: [930, 1248], w: 235, h: 47, most: [305, 66] } },
    "gold-accent-scroll": { name: "Gold Accent Scroll", note: "Steel, pebbled background",
      left: { ink: [101, 96, 93], metal: [680, 197], at: [1109, 282], room: [694, 1506], w: 800, h: 108, most: [800, 132] },
      rear: { ink: [21, 18, 13], metal: [427, 587], at: [644, 680], room: [444, 905], w: 141, h: 83, most: [150, 190] },
      front: { ink: [42, 39, 33], metal: [1269, 598], at: [1696, 687], room: [1305, 2142], w: 790, h: 87, most: [790, 124] },
      barrel: { metal: [924, 643], at: [1110, 690], room: [945, 1260], w: 235, h: 47, most: [305, 66] } },
    // goldLine = the outline of gold letters, when it isn't the color of the engraved lines (user, Dec 14: dark gold on the blue)
    "blue-scroll-engraved": { name: "Nitrate Blue Scrolls", note: "Nitrate blue", goldLine: [94, 77, 50],
      left: { ink: [42, 74, 102], metal: [680, 197], at: [1108, 283], room: [694, 1506], w: 800, h: 108, most: [800, 132] },
      rear: { ink: [28, 40, 66], light: "rgba(140,205,245,.42)", metal: [423, 604], at: [636, 695], room: [440, 895], w: 141, h: 83, most: [150, 190] },
      front: { ink: [52, 60, 82], light: "rgba(140,205,245,.42)", metal: [1257, 603], at: [1687, 693], room: [1298, 2150], w: 790, h: 87, most: [790, 124] },
      barrel: { metal: [916, 655], at: [1099, 701], room: [937, 1254], w: 235, h: 47, most: [305, 66] } }
  };
  const PLACES = {
    left: { photo: "side", mm: 8.35, label: { name: "Left side of the slide", initials: "Left side of the slide" }, note: { name: "Up to 25 letters", initials: "In the middle of the scroll" }, max: 25 },
    front: { photo: "top", mm: 10.7, label: { name: "Top of the slide", initials: "Top of the slide, front" }, note: { name: "Up to 25 letters", initials: "Reads along the slide" }, max: 25 },
    rear: { photo: "top", mm: 10.7, label: { initials: "Top of the slide, rear" }, note: { initials: "Faces you when you hold the gun" } },
    barrel: { photo: "top", mm: 10.7, label: { initials: "On the barrel" }, note: { initials: "In place of the caliber text" } }
  };
  const ORDER = { name: ["left", "front"], initials: ["left", "rear", "front", "barrel"] };
  // italic = the font has a true italic (the italic choice only shows for these). thick = how much is added to its strokes, as a
  // part of the letter size: Great Vibes is too thin for the scroll without it (user, Dec 14).
  const FONTS = {
    classic: { label: "Classic", family: "EB Garamond", weight: 700, italic: true },
    elegant: { label: "Elegant", family: "Playfair Display", weight: 700, italic: true },
    modern: { label: "Modern", family: "Montserrat", weight: 600, italic: true },
    slab: { label: "Slab", family: "Arvo", weight: 700, italic: true },
    roman: { label: "Roman", family: "Cinzel", weight: 700 },
    block: { label: "Block", family: "Oswald", weight: 600 },
    monogram: { label: "Monogram", family: "Cinzel Decorative", weight: 700 },
    english: { label: "Old English", family: "Manufacturing Consent", weight: 400 },
    gothic: { label: "Gothic", family: "UnifrakturMaguntia", weight: 400 },
    script: { label: "Script", family: "Playball", weight: 400 },
    calligraphy: { label: "Calligraphy", family: "Great Vibes", weight: 400, thick: .04 },
    signature: { label: "Signature", family: "Dancing Script", weight: 700 },
    brush: { label: "Brush", family: "Kaushan Script", weight: 400 },
    western: { label: "Western", family: "Rye", weight: 400 },
    deco: { label: "Art Deco", family: "Limelight", weight: 400 },
    stencil: { label: "Stencil", family: "Stardos Stencil", weight: 700 }
  };
  // The barrel is silver on every gun, the blue one too, so there the free choice is Silver (user, Dec 14).
  const freeMetal = () => (state.place === "barrel" ? "Silver" : "Same metal as the gun");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (s) => document.querySelector(s);
  const input = $("#pzText"), canvas = $("#pzCanvas"), view = canvas.getContext("2d");

  // ---- choices
  const wanted = new URLSearchParams(location.search).get("gun");
  const state = { gun: Object.hasOwn(GUNS, wanted || "") ? wanted : "scroll-engraved-pearl", kind: "name", place: "left", font: "classic", italic: false, color: "steel", size: 1, move: 0, rise: 0, line: .2, close: false, texts: { name: "", initials: "" } };
  const max = () => (state.kind === "initials" ? 3 : PLACES[state.place].max);
  const typed = () => state.texts[state.kind].replace(/\s+/g, " ").trim();
  const slanted = () => state.italic && !!FONTS[state.font].italic;
  const letters = (s) => [...s]; // counts an accented letter as one

  const radios = (box, name, rows, now) => {
    box.innerHTML = rows.map(([value, inner]) => `<label><input type="radio" name="${name}" value="${value}"${value === now ? " checked" : ""}><span>${inner}</span></label>`).join("");
  };
  radios($("#pzGuns"), "gun", Object.entries(GUNS).map(([k, g]) => [k, `<img src="assets/listings/${k}/${k}-01-phone.jpg" alt=""><b>${g.name}</b><small>${g.note}</small>`]), state.gun);
  const showPlaces = () => radios($("#pzPlaces"), "place", ORDER[state.kind].map((k) => [k, `<b>${PLACES[k].label[state.kind]}</b><small>${PLACES[k].note[state.kind]}</small>`]), state.place);
  radios($("#pzFonts"), "font", Object.entries(FONTS).map(([k, f]) => [k, `<i style="font-family:'${f.family}',serif;font-weight:${f.weight}${f.thick ? `;-webkit-text-stroke:${f.thick * .6}em currentColor` : ""}"></i><small>${f.label}</small>`]), state.font);
  const showFonts = () => { // each font shows the customer's own letters
    const short = letters(typed() || (state.kind === "name" ? "Name" : "ABC")).slice(0, 10).join("");
    document.querySelectorAll("#pzFonts i").forEach((i) => { i.textContent = short; i.style.fontSize = letters(short).length > 7 ? "1.1rem" : "1.45rem"; });
    document.querySelectorAll("#pzFonts input").forEach((r) => {
      r.checked = r.value === state.font;
      r.parentNode.querySelector("i").style.fontStyle = state.italic && FONTS[r.value].italic ? "italic" : "normal";
    });
    const can = !!FONTS[state.font].italic, box = $("#pzItalic");
    box.disabled = !can; box.checked = slanted();
    $("#pzItalicNote").textContent = can ? "" : "Not available in this font";
  };
  const showText = () => {
    const name = state.kind === "name", used = letters(typed()).length, over = used > max();
    $("#pzTextLabel").textContent = name ? "Type the name" : "Type the initials";
    input.placeholder = name ? "e.g. GDE Collectibles" : "e.g. GDE";
    input.setAttribute("autocapitalize", name ? "words" : "characters");
    $("#pzCount").className = `pz-count${over ? " over" : ""}`;
    $("#pzCount").innerHTML = `<span>${over ? `Only ${max()} letters fit here. Please shorten it.` : name ? "Spelled exactly as you want it" : "Up to 3 capital letters"}</span><span>${used} of ${max()}</span>`;
  };
  let tall = 0, capped = false, shift = 0, free = 0, lift = 0, loose = 0; // mm: height of the engraving, how far it was moved (+ = toward the muzzle) and the room for it, the same up or down (+ = up in the photo; on the top that is the gun's left side)
  const plainBarrel = () => state.place === "barrel" && state.color !== "gold"; // dark letters on the barrel have no outline
  const showSize = () => {
    const note = (id, left, right) => { $(id).innerHTML = `<span>${left}</span><span>${right}</span>`; };
    note("#pzSizeNote", capped ? "The largest that fits here" : "Smaller or bigger", `About ${tall.toFixed(0)} mm tall`);
    $("#pzMove").disabled = free < 4;
    note("#pzMoveNote", free < 4 ? "It fills the space. Make it smaller to move it." : "Drag to move it", free < 4 ? "" : Math.abs(shift) < .5 ? "Centered" : `${Math.abs(shift).toFixed(0)} mm toward the ${shift > 0 ? "front" : "back"}`);
    const rear = state.place === "rear", stuck = loose < .4; // rear: the letters are turned, so up or down is side to side
    $("#pzMoveLabel").textContent = rear ? "Position, forward or back" : "Position, left or right";
    $("#pzRiseLabel").textContent = rear ? "Position, side to side" : "Position, up or down";
    $("#pzRise").disabled = stuck;
    note("#pzRiseNote", stuck ? "It fills the space. Make it smaller to move it." : "Drag to move it", stuck ? "" : Math.abs(lift) < .05 ? "Centered" : `${Math.abs(lift).toFixed(1)} mm ${rear ? `toward the ${lift > 0 ? "left" : "right"}` : lift > 0 ? "higher" : "lower"}`);
    $("#pzLine").disabled = plainBarrel();
    note("#pzLineNote", plainBarrel() ? "Only with gold letters on the barrel" : "Thinner or thicker", plainBarrel() ? "" : state.line ? `${state.line.toFixed(2).replace(/0$/, "")} mm` : "No outline");
  };
  const gunPrice = () => priceNumber(products[state.gun].price);
  const details = () => `${FONTS[state.font].label}${slanted() ? " italic" : ""} font, ${state.color === "gold" ? "gold letters" : state.place === "barrel" ? "silver letters" : "same metal as the gun"}, ${PLACES[state.place].label[state.kind].replace(/^./, (c) => c.toLowerCase())}`;
  // The extras on the cards, and how the price adds up above Add to Cart (user, Dec 14).
  const showSummary = () => {
    const t = typed(), row = (label, value, cls = "") => `<div${cls}><dt>${label}</dt><dd>${value}</dd></div>`;
    document.querySelectorAll("[data-add]").forEach((el) => {
      const k = el.dataset.add, price = k === "steel" ? 0 : k === "gold" ? PERSONAL_PRICES.gold[state.kind] : PERSONAL_PRICES[k];
      el.textContent = price ? `+ ${usdWhole(price)}` : "Free";
    });
    $("#pzSummary").innerHTML = `${t ? `<b>${esc(t)}</b>` : state.kind === "name" ? "Your name" : "Your initials"}<br>${esc(details())}`;
    const extras = personalAddOns(state), total = extras.reduce((sum, a) => sum + a.price, gunPrice());
    $("#pzTotal").innerHTML = row(esc(GUNS[state.gun].name), usdWhole(gunPrice())) + extras.map((a) => row(a.label, `+ ${usdWhole(a.price)}`)).join("")
      + (state.color === "gold" ? "" : row(state.place === "barrel" ? "Silver letters" : "Letters in the same metal", "Free")) + row("Shipping and insurance", "Included") + row("Total", usdWhole(total), ' class="sum"');
    const sold = !isBuyable(products[state.gun]), button = form.querySelector('button[type="submit"]');
    button.disabled = sold; button.textContent = sold ? "Sold Out" : "Add to Cart";
  };

  // ---- pictures and drawing
  const images = {};
  const load = (src) => (images[src] ||= new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => { delete images[src]; reject(new Error("picture")); };
    img.src = src;
  }));
  const sheet = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return c; };
  const full = sheet(), scratch = sheet();
  const fx = full.getContext("2d"), sx = scratch.getContext("2d");
  const rgb = (c) => `rgb(${c.join(",")})`;

  const fontOf = (f, size, italic) => `${italic && f.italic ? "italic " : ""}${f.weight} ${size}px "${f.family}"`;
  // The size that fits the place (times the customer's size), and where to start so the letters sit centred on it.
  const fit = (text, f, box, size, italic, edge) => { // edge = the outline, kept inside the place too
    fx.font = fontOf(f, 200, italic);
    const m = fx.measureText(text);
    const fat = 200 * (f.thick || 0), w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight + fat, h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent + fat;
    const want = Math.min(box.w / w, box.h / h) * size, most = Math.min(box.most[0] / w, (box.most[1] - edge) / h), k = Math.min(want, most);
    return { font: fontOf(f, 200 * k, italic), x: (m.actualBoundingBoxLeft + fat / 2 - w / 2) * k, y: (m.actualBoundingBoxAscent + fat / 2 - h / 2) * k, fat: fat * k, w: w * k, h: h * k, capped: want > most * 1.001 };
  };
  const put = (ctx, text, t, box, turn, dx, dy, how) => {
    ctx.save();
    ctx.translate(box.at[0] + dx, box.at[1] + dy);
    ctx.rotate(turn * Math.PI / 180);
    ctx.font = t.font; ctx.lineJoin = "round"; ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
    ctx[how](text, t.x, t.y);
    if (how === "fillText" && t.fat) { ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = t.fat; ctx.strokeText(text, t.x, t.y); }
    ctx.restore();
  };

  let textWidth = 0;
  // Loads what a choice needs, then returns the function that paints it on `full`.
  async function draw(gun, place, text, look) {
    const spot = GUNS[gun][place], mm = PLACES[place].mm, f = FONTS[look.font], italic = look.italic, gold = look.color === "gold";
    const [photo, metal] = await Promise.all([
      load(`assets/personalized/${gun}-${PLACES[place].photo}-full.jpg?v=3`),
      load(`assets/personalized/${gun}-${place}.jpg?v=3`),
      document.fonts.load(fontOf(f, 40, italic), text).catch(() => {})
    ]);
    return () => {
      fx.drawImage(photo, 0, 0, W, H);
      const turn = place === "rear" ? 90 : 0, barrel = place === "barrel"; // rear: the tops of the letters point to the muzzle
      const line = look.line * mm, t = fit(text, f, spot, look.size, italic, barrel && !gold ? 0 : Math.max(0, line - .2 * mm) * 2);
      // moved along the slide: from the middle up to either end of its room
      const half = (turn ? t.h : t.w) / 2 + Math.max(0, line - .2 * mm), [x, y] = spot.at;
      const back = Math.max(0, x - half - spot.room[0]), ahead = Math.max(0, spot.room[1] - half - x);
      const dx = (back + ahead) / mm < 4 ? 0 : look.move < 0 ? look.move * back : look.move * ahead;
      // up or down, inside the height the largest size may fill; rear: to the right is the gun's right side, down in the photo
      const spare = Math.max(0, (turn ? spot.most[0] - t.w : spot.most[1] - t.h) / 2 - Math.max(0, line - .2 * mm));
      const dy = spare * 2 / mm < .4 ? 0 : (turn ? 1 : -1) * look.rise * spare, box = { ...spot, at: [x + dx, y + dy] };
      textWidth = t.w; tall = t.h / mm; capped = t.capped;
      shift = (place === "left" ? -dx : dx) / mm; free = (back + ahead) / mm; lift = -dy / mm; loose = spare * 2 / mm; // the muzzle is on the left in the side photo, on the right in the top photo
      if (barrel) fx.drawImage(metal, ...box.metal);
      sx.globalCompositeOperation = "source-over"; sx.clearRect(0, 0, W, H);
      if (gold || !barrel) {
        fx.strokeStyle = rgb((gold && GUNS[gun].goldLine) || (barrel ? CUT.ink : box.ink)); fx.lineWidth = line * 2 + t.fat; // half of it is under the letters
        if (line) put(fx, text, t, box, turn, 0, 0, "strokeText");
        sx.fillStyle = "#000"; put(sx, text, t, box, turn, 0, 0, "fillText"); // the letters, then the metal only inside them
        sx.globalCompositeOperation = "source-in"; sx.drawImage(metal, ...box.metal);
        sx.globalCompositeOperation = "source-atop";
        if (gold) { // gold like the gun's own gold parts, keeping some of the light on the metal under it
          const across = turn ? [box.at[0] + t.h / 2, 0, box.at[0] - t.h / 2, 0] : [0, box.at[1] - t.h / 2, 0, box.at[1] + t.h / 2];
          const shade = sx.createLinearGradient(...across);
          [[0, "#f7dc97"], [.35, "#e3b656"], [.62, "#c98f2e"], [.82, "#e0b252"], [1, "#f3d48a"]].forEach(([at, c]) => shade.addColorStop(at, c));
          sx.globalAlpha = .86; sx.fillStyle = shade; sx.fillRect(box.at[0] - 600, box.at[1] - 200, 1200, 400); sx.globalAlpha = 1;
        } else if (box.light) { sx.fillStyle = box.light; sx.fillRect(box.at[0] - 600, box.at[1] - 200, 1200, 400); } // bright letters on the blue top
      } else {
        const c = CUT, d = .8;
        fx.fillStyle = `rgba(255,255,255,${c.shine})`; put(fx, text, t, box, turn, 1.1 * d, 1.3 * d, "fillText"); // lit lower edge
        sx.fillStyle = rgb(c.ink); put(sx, text, t, box, turn, 0, 0, "fillText");                                  // shaded upper edge
        sx.globalCompositeOperation = "source-atop";
        sx.fillStyle = rgb(c.floor); put(sx, text, t, box, turn, 1.5 * d, 1.7 * d, "fillText");                    // bottom of the cut
      }
      fx.drawImage(scratch, 0, 0);
    };
  }
  const look = () => ({ font: state.font, italic: slanted(), color: state.color, size: state.size, move: state.move, rise: state.rise, line: state.line });

  // What part of the photo the close-up shows. Rear: turned, as you see it holding the gun.
  const closeUp = (place, aspect, small) => {
    const box = GUNS[state.gun][place];
    if (place === "rear") { const h = 500; return { x: box.metal[0] - 8, y: box.at[1], w: h * aspect, h, turned: true }; }
    const base = { left: small ? 900 : 1120, front: small ? 900 : 1120, barrel: small ? 440 : 600 }[place];
    const w = Math.max(base, textWidth * 1.12), h = w / aspect;
    const x = Math.min(Math.max(box.at[0] - w / 2, 0), W - w), y = Math.min(Math.max(box.at[1] - h / 2, 0), H - h);
    return { x, y, w, h };
  };
  function show(target, ctx, close, small) {
    const cw = target.width, ch = target.height, aspect = cw / ch;
    ctx.imageSmoothingQuality = "high"; ctx.fillStyle = "#050506"; ctx.fillRect(0, 0, cw, ch);
    if (!close) { const s = Math.min(cw / W, ch / H); ctx.drawImage(full, (cw - W * s) / 2, (ch - H * s) / 2, W * s, H * s); return; }
    const c = closeUp(state.place, aspect, small);
    if (!c.turned) { ctx.drawImage(full, c.x, c.y, c.w, c.h, 0, 0, cw, ch); return; }
    const s = ch / c.h;
    ctx.save(); ctx.translate(cw / 2, ch); ctx.rotate(-Math.PI / 2); ctx.scale(s, s); ctx.drawImage(full, -c.x, -c.y); ctx.restore();
  }

  const paintView = () => {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.max(320, Math.round(r.width * dpr)), ch = Math.max(137, Math.round(r.height * dpr));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    show(canvas, view, state.close, r.width < 620);
    canvas.classList.toggle("is-close", state.close);
    document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.view === "close") === state.close)));
  };
  let turn = 0, ready = false, sending = false;
  async function update(keepNote = false) {
    if (sending) return;
    const mine = ++turn, t = typed(), text = letters(t || (state.kind === "name" ? "Your Name" : "ABC")).slice(0, max()).join("").trim();
    const badge = $("#pzBadge");
    showText(); showSummary();
    form.dataset.gun = state.gun; form.dataset.place = state.place;
    $("#pzFree").textContent = freeMetal();
    const note = form.querySelector(".form-message");
    if (note && !keepNote) note.textContent = ""; // an old error goes once something changes
    try {
      const paint = await draw(state.gun, state.place, text, look());
      if (mine !== turn) return; // a newer choice is already on its way
      paint(); ready = true; paintView(); showSize();
      badge.textContent = !t ? `Example. Type ${state.kind === "name" ? "your name" : "your initials"} to see it here.` : state.place === "rear" && state.close ? "Your view, holding the gun" : "";
      badge.hidden = !badge.textContent;
      canvas.setAttribute("aria-label", `${GUNS[state.gun].name} with ${text} engraved, ${PLACES[state.place].label[state.kind].toLowerCase()}`);
    } catch {
      if (mine !== turn) return;
      badge.hidden = false; badge.textContent = "The picture didn't load. Please reload the page.";
    }
  }

  form.addEventListener("change", (e) => {
    const { name, value } = e.target;
    if (name === "italic") { state.italic = e.target.checked; showFonts(); update(); return; }
    if (!["gun", "kind", "place", "font", "color"].includes(name)) return;
    state[name] = value;
    if (name === "font") showFonts();
    if (name === "place" || name === "kind") { state.move = state.rise = 0; $("#pzMove").value = $("#pzRise").value = 0; } // a new place starts centered
    if (name === "kind") {
      if (!ORDER[value].includes(state.place)) state.place = "left";
      if (value === "initials" && state.font === "classic") state.font = "monogram";
      else if (value === "name" && state.font === "monogram") state.font = "classic";
      input.value = state.texts[value]; showPlaces(); showFonts();
    }
    update();
  });
  // Letters with accents, spaces and . ' ’ & - are fine in a name; initials are capital letters only.
  const tidy = (s) => state.kind === "name" ? letters(s.normalize("NFC").replace(/[^\p{L}\p{M} .'’&-]/gu, "").replace(/ {2,}/g, " ").replace(/^ /, "")).slice(0, 25).join("")
    : letters(s.normalize("NFC").replace(/[^\p{L}]/gu, "").toLocaleUpperCase("en-US")).slice(0, 3).join("");
  let composing = false;
  const onType = () => {
    const clean = tidy(input.value);
    if (clean !== input.value) {
      const at = Math.max(0, input.selectionStart - (input.value.length - clean.length));
      input.value = clean; input.setSelectionRange(at, at);
    }
    state.texts[state.kind] = clean;
    showFonts(); update();
  };
  input.addEventListener("compositionstart", () => { composing = true; });
  input.addEventListener("compositionend", () => { composing = false; onType(); });
  input.addEventListener("input", () => { if (!composing) onType(); });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); input.blur(); } });
  const slider = (id, set) => $(id).addEventListener("input", (e) => { set(Number(e.target.value)); update(); });
  slider("#pzSize", (v) => { state.size = v / 100; });
  slider("#pzMove", (v) => { state.move = Math.abs(v) < 5 ? 0 : v / 100; }); // catches the middle
  slider("#pzRise", (v) => { state.rise = Math.abs(v) < 5 ? 0 : v / 100; });
  slider("#pzLine", (v) => { state.line = v / 100; });
  const setView = (close) => { state.close = close; update(); };
  document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view === "close")));
  canvas.addEventListener("click", () => setView(!state.close));
  new ResizeObserver(() => { if (ready) paintView(); }).observe(canvas);

  radios($("#pzColors"), "color", [["steel", `<b><em class="pz-dot"></em><span id="pzFree">${freeMetal()}</span></b><em class="pz-add" data-add="steel"></em>`], ["gold", `<b><em class="pz-dot gold"></em>Gold</b><em class="pz-add" data-add="gold"></em>`]], state.color);
  showPlaces(); showFonts(); update();
  setTimeout(showSummary, 2500); // live prices arrive a moment after the page (script.js, /api/catalog)

  // ---- Add to Cart
  const picture = (close) => {
    const c = document.createElement("canvas"); c.width = 1200; c.height = 675;
    show(c, c.getContext("2d"), close, false);
    return c.toDataURL("image/jpeg", .82).split(",")[1];
  };
  const msg = form.querySelector(".form-message");
  let added = null; // { id, key } of the design just put in the cart: pressing again opens the cart, not a second gun
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (sending) return;
    const fail = (text, field) => { msg.className = "form-message error"; msg.textContent = text; field?.focus?.(); };
    const text = typed();
    if (!text) return fail(state.kind === "name" ? "Type the name to engrave." : "Type the initials to engrave.", input);
    if (letters(text).length > max()) return fail(`Only ${max()} letters fit there. Please shorten it.`, input);
    if (!/\p{L}/u.test(text)) return fail("Type at least one letter.", input);
    const design = { gun: state.gun, kind: state.kind, place: state.place, font: state.font, italic: slanted(), color: state.color, text, summary: details() };
    const key = JSON.stringify([design, look()]);
    if (added?.key === key && getCart().includes(added.id)) return showCart();
    if (getCart().filter((id) => products[id]?.personal).length >= PERSONAL_MOST) return fail(`Your cart has ${PERSONAL_MOST} personalized guns, the most for one order. Please check out first, or call us at 1-786-473-9020.`);
    sending = true;
    try {
      const paint = await draw(design.gun, design.place, text, look());
      turn++; paint(); // the pictures kept show exactly what is ordered
      Object.assign(design, { heightMm: Math.round(tall * 10) / 10, moveMm: Math.round(shift * 10) / 10, riseMm: Math.round(lift * 10) / 10, lineMm: plainBarrel() ? 0 : state.line, pictures: [picture(true), picture(false)] });
      const id = addPersonal(design);
      if (!id) throw new Error("cart");
      added = { id, key };
      sending = false; await update();
      msg.className = "form-message"; msg.textContent = "Added to your cart.";
      showCart();
    } catch {
      sending = false; update(true);
      fail("This could not be added to your cart. Please try again, or call us at 1-786-473-9020.");
    }
  });
})();
