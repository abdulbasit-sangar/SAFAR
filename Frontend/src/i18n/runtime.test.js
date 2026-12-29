// Runtime behaviour of the localization layer, exercised against the real app
// modules (via Vite SSR in a child process with a stubbed DOM/localStorage).
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const harness = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "runtimeHarness.mjs",
);

const run = (scenario, storage = {}) => {
  const res = spawnSync(process.execPath, [harness], {
    env: {
      ...process.env,
      SCENARIO: scenario,
      STORAGE: JSON.stringify(storage),
    },
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 120_000,
  });
  const line = res.stdout.split("\n").find((l) => l.startsWith("@@RESULT@@"));
  assert.ok(
    line,
    `harness produced no result.\nstdout: ${res.stdout.slice(-500)}\nstderr: ${res.stderr.slice(-800)}`,
  );
  const out = JSON.parse(line.slice("@@RESULT@@".length));
  assert.equal(out.fatal, undefined, out.fatal);
  return out;
};

const text = (html) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

test("English is the default and LTR; the selector switches ps/fa-AF/en and updates <html lang/dir>", () => {
  const out = run("switch");
  assert.deepEqual(
    {
      lang: out.start.lang,
      dir: out.start.dir,
      language: out.start.language,
      stored: out.start.stored,
    },
    { lang: "en", dir: "ltr", language: "en", stored: null }, // defaults; nothing stored until the user chooses
  );
  const [ps, fa, en, ps2] = out.steps;
  assert.deepEqual(
    [ps.ok, ps.lang, ps.dir, ps.stored],
    [true, "ps", "rtl", "ps"],
  );
  assert.deepEqual(
    [fa.ok, fa.lang, fa.dir, fa.stored],
    [true, "fa-AF", "rtl", "fa-AF"],
  );
  assert.deepEqual(
    [en.ok, en.lang, en.dir, en.stored],
    [true, "en", "ltr", "en"],
  );
  assert.deepEqual([ps2.lang, ps2.dir], ["ps", "rtl"]);
  assert.equal(ps.home, "کورپاڼه");
  assert.equal(fa.home, "صفحه اصلی");
  assert.equal(en.home, "Home");
  assert.notEqual(ps.title, en.title, "tab title follows the language");
  assert.match(ps.title, /[\u0600-\u06FF]/);
  assert.ok(
    ps.rtlFont && fa.rtlFont,
    "Arabic-script font requested for RTL languages",
  );
  assert.equal(out.rejected, false, "unsupported languages are refused");
  assert.equal(
    out.afterRejected,
    "ps",
    "a refused switch never overwrites the saved choice",
  );
});

test("a saved language is restored on startup (refresh), including direction", () => {
  for (const [code, dir, home] of [
    ["ps", "rtl", "کورپاڼه"],
    ["fa-AF", "rtl", "صفحه اصلی"],
    ["en", "ltr", "Home"],
  ]) {
    const { state } = run("restore", { "safar.language": code });
    assert.deepEqual(
      [state.language, state.lang, state.dir, state.home],
      [code, code, dir, home],
    );
  }
});

test("missing or corrupt saved language falls back to English, never to a raw key", () => {
  for (const storage of [
    {},
    { "safar.language": "xx" },
    { "safar.language": "" },
  ]) {
    const { state } = run("restore", storage);
    assert.deepEqual(
      [state.language, state.dir, state.home],
      ["en", "ltr", "Home"],
    );
  }
});

test("numbers, prices, dates, provinces and API messages format per language", () => {
  const { rows } = run("format");
  // English output is unchanged from before localization.
  assert.equal(rows.en.price, "12,500 AED");
  assert.equal(rows.en.priceUsd, "8,900 $"); // existing display format, unchanged
  assert.equal(rows.en.mileage, "85,000 km");
  assert.equal(rows.en.location, "Jalalabad, Kabul");

  for (const code of ["ps", "fa-AF"]) {
    const r = rows[code];
    // Latin digits (not Arabic-Indic), currency never converted, wrapped in an LTR isolate.
    assert.match(r.price, /^\u2066.*12,500 AED.*\u2069$/, code);
    assert.doesNotMatch(
      r.price + r.mileage + r.date,
      /[\u0660-\u0669\u06F0-\u06F9]/,
      `${code}: no Eastern-Arabic digits`,
    );
    assert.match(r.mileage, /^\u2066.*85,000 km.*\u2069$/);
    assert.equal(
      r.priceUsd.replace(/[\u2066\u2069]/g, ""),
      "8,900 $",
      `${code}: same separators as English`,
    );
    assert.match(r.date, /2026/, `${code}: Gregorian year`);
    // City is free text and kept; the province is translated.
    assert.match(r.location, /^Jalalabad، کابل$/);
    assert.match(r.category, /هرات/);
    assert.match(r.apiKnown, /[\u0600-\u06FF]/);
    assert.match(r.apiPlural, /5/);
    assert.match(r.apiPlural, /[\u0600-\u06FF]/);
    assert.equal(
      r.apiUnknown,
      "A message the backend adds tomorrow",
      "unknown server text is shown as-is, not as a key",
    );
    assert.match(r.validation.email, /[\u0600-\u06FF]/);
    assert.match(r.validation.password, /[\u0600-\u06FF]/);
  }
  assert.equal(rows.en.validation.email, "Email is required");
  assert.notEqual(
    rows.ps.apiKnown,
    rows["fa-AF"].apiKnown,
    "Pashto and Dari are different texts",
  );
});

test("every page renders in all three languages with the right content and no leaked English", () => {
  const out = run("pages");
  const english = out.english.filter(
    (s) =>
      typeof s === "string" &&
      s.length >= 14 &&
      s.includes(" ") &&
      !s.includes("{{"),
  );
  const failures = [];

  for (const code of ["en", "ps", "fa-AF"]) {
    const { html, errors, doc } = out.pages[code];
    assert.deepEqual(errors, {}, `${code}: pages that failed to render`);
    assert.equal(doc.dir, code === "en" ? "ltr" : "rtl");
    for (const [name, markup] of Object.entries(html)) {
      assert.ok(markup.length > 0, `${code}/${name} rendered nothing`);
      const visible = text(markup);
      if (/\bundefined\b|\bnull\b|\[object /.test(visible))
        failures.push(`${code}/${name}: contains undefined/null`);
      if (code === "en") continue;
      // Specs is a fragment and Details is a loading skeleton during SSR: neither has prose to check.
      if (
        !/[\u0600-\u06FF]/.test(visible) &&
        !["Specs", "Details"].includes(name)
      )
        failures.push(`${code}/${name}: no Arabic-script text`);
      for (const s of english)
        if (visible.includes(s))
          failures.push(`${code}/${name}: English leaked → "${s}"`);
    }
  }
  assert.deepEqual(failures, []);

  // Spot checks on content that must be translated while values stay intact.
  const ps = out.pages.ps.html;
  const fa = out.pages["fa-AF"].html;
  assert.match(text(ps.Specs), /1HGCM82633A004352/, "VIN preserved");
  assert.match(text(ps.Specs), /Toyota/, "brand preserved");
  assert.match(text(ps.Specs), /Corolla/, "model preserved");
  assert.match(text(ps.Specs), /کابل/, "province translated");
  assert.match(ps.Specs, /ltr-isolate/, "VIN isolated for bidi");
  assert.match(text(ps.Features), /ایربګونه/);
  assert.match(text(fa.Features), /ایربگ‌ها/);
  assert.match(text(ps.Features), /ABS/);
  assert.match(text(ps.Features), /4x4/);
  assert.match(text(ps.ImageStatusShort), /3 \/ 20/);
  assert.match(text(fa.ImageStatusShort), /حداقل 5/);
  assert.match(text(fa.ImageStatusOk), /7 \/ 20/);
  // The language selector shows the three endonyms and marks the active one.
  for (const code of ["en", "ps", "fa-AF"]) {
    const list = out.pages[code].html.LanguageList;
    assert.match(list, /English/);
    assert.match(list, /پښتو/);
    assert.match(list, /دری/);
    const checked = [
      ...list.matchAll(/<button[^>]*aria-checked="true"[^>]*lang="([^"]+)"/g),
    ].map((m) => m[1]);
    assert.deepEqual(checked, [code]);
  }
  // Navbar exposes the selector control with an accessible label.
  assert.match(out.pages.ps.html.Navbar, /aria-haspopup="listbox"/);
  assert.match(out.pages.ps.html.Navbar, /aria-label="ژبه: پښتو"/);
  assert.match(out.pages["fa-AF"].html.Navbar, /aria-label="زبان: دری"/);
  assert.match(out.pages.en.html.Navbar, /aria-label="Language: English"/);
});

test("USA rows show address location, remaining price and a WhatsApp bidding button; cards/specs never show the province as a location", () => {
  const out = run("usaRows");
  // Strip the LTR-isolate marks formatPrice/compactPrice wrap amounts in.
  const clean = (html) => text(html).replace(/[\u2066\u2069]/g, "");
  const labels = {
    en: {
      remaining: "Remaining price",
      call: "Call for Bidding",
      exterior: "Exterior",
      interior: "Interior",
      titleType: "Title Type",
      address: "Address",
    },
    ps: {
      remaining: "پاتې بیه",
      call: "د داوطلبۍ لپاره اړیکه ونیسئ",
      exterior: "بهرنۍ",
      interior: "داخلي",
      titleType: "د سند ډول",
      address: "پته",
    },
    "fa-AF": {
      remaining: "قیمت باقی‌مانده",
      call: "برای داوطلبی تماس بگیرید",
      exterior: "بیرونی",
      interior: "داخلی",
      titleType: "نوع سند",
      address: "آدرس",
    },
  };
  // The USA page heading is the localized category title, not the English
  // province name in every language.
  const headings = {
    en: "USA Auction Cars",
    ps: "د امریکا د لیلام موټر",
    "fa-AF": "موترهای حراج امریکا",
  };
  for (const code of ["en", "ps", "fa-AF"]) {
    const r = out.rows[code];
    const L = labels[code];
    const row = clean(r.row);
    // The row: estimated total, remaining (7600 − 5000 winning bid), and
    // no static price anywhere.
    assert.ok(row.includes("7,600 $"), `${code}/row: estimated total`);
    assert.ok(
      row.includes("2,600 $"),
      `${code}/row: remaining price is total minus winning bid`,
    );
    assert.ok(!row.includes("5,000 $"), `${code}/row: static price leaked`);
    assert.ok(row.includes(L.remaining), `${code}/row: remaining label`);
    assert.ok(row.includes(L.call), `${code}/row: call-for-bidding label`);
    assert.ok(row.includes("45,000 km"), `${code}/row: mileage with unit`);
    assert.ok(row.includes("5N1DR2MN4LC123456"), `${code}/row: VIN`);
    assert.ok(row.includes("68353936"), `${code}/row: lot number`);
    assert.ok(row.includes("Nov 24, 2026"), `${code}/row: sale time`);
    assert.ok(row.includes("3.5L V6"), `${code}/row: engine type`);
    assert.ok(
      row.includes(L.exterior) && row.includes("White"),
      `${code}/row: exterior colour`,
    );
    assert.ok(
      row.includes(L.interior) && row.includes("Black"),
      `${code}/row: interior colour`,
    );
    // Location is the entered address, never the province label.
    assert.ok(
      row.includes("123 Main St, Pittsburgh, PA"),
      `${code}/row: address as location`,
    );
    assert.ok(
      !row.includes("USA Auction Cars"),
      `${code}/row: province leaked as location`,
    );
    // The remaining price is red (the project's text-danger token) and the
    // bidding button opens the business WhatsApp in a new tab with a
    // message naming the car and its lot.
    assert.ok(
      r.row.includes("text-danger"),
      `${code}/row: remaining price is red`,
    );
    // Provider chip: the auction provider renders next to the lot chip,
    // in the same wrapping chip row; a car without one shows no chip.
    const provider = { en: "Copart", ps: "کوپارټ", "fa-AF": "کوپارت" }[code];
    assert.ok(r.row.includes(provider), `${code}/row: provider chip`);
    assert.ok(
      r.row.includes("flex flex-wrap gap-2"),
      `${code}/row: lot + provider chips share a wrapping row`,
    );
    assert.ok(
      !text(r.rowNoProvider).includes(provider),
      `${code}/rowNoProvider: no provider chip without a provider`,
    );
    // Compact row: narrower photo, tighter padding, smaller title and
    // prices, shorter button (class tokens only   the SSR harness has no
    // layout engine, so no pixel measurements).
    for (const token of [
      "sm:w-52",
      "lg:w-60",
      "p-3 sm:p-4",
      "text-base",
      "h-9",
    ]) {
      assert.ok(r.row.includes(token), `${code}/row: compact class ${token}`);
    }
    for (const token of ["sm:w-72", "lg:w-80", "sm:p-5", "h-11"]) {
      assert.ok(
        !r.row.includes(token),
        `${code}/row: old roomy class ${token} is gone`,
      );
    }
    assert.ok(
      r.row.includes("https://wa.me/93770957493?text="),
      `${code}/row: WhatsApp link`,
    );
    assert.ok(
      r.row.includes('target="_blank"'),
      `${code}/row: WhatsApp opens in a new tab`,
    );
    assert.ok(
      r.row.includes('rel="noopener noreferrer"'),
      `${code}/row: WhatsApp link rel`,
    );
    assert.ok(
      r.row.includes("Nissan%20Pathfinder"),
      `${code}/row: message names the car`,
    );
    assert.ok(r.row.includes("68353936"), `${code}/row: message names the lot`);
    assert.ok(
      r.row.includes('href="/cars/usa1"'),
      `${code}/row: links to the detail page`,
    );
    // No address → the location reads "USA".
    const rowNoAddress = clean(r.rowNoAddress);
    assert.ok(
      !rowNoAddress.includes("USA Auction Cars"),
      `${code}/rowNoAddress: province leaked as location`,
    );
    assert.ok(
      rowNoAddress.includes("USA"),
      `${code}/rowNoAddress: location falls back to USA`,
    );
    assert.ok(
      rowNoAddress.includes("2,600 $"),
      `${code}/rowNoAddress: remaining price unchanged`,
    );
    // Cards (both variants) and the spec table follow the same location rule.
    assert.ok(
      clean(r.cardUsa).includes("123 Main St, Pittsburgh, PA"),
      `${code}/cardUsa: address`,
    );
    assert.ok(
      !clean(r.cardUsa).includes("USA Auction Cars"),
      `${code}/cardUsa: province leaked`,
    );
    assert.ok(
      !clean(r.cardUsaNoAddress).includes("USA Auction Cars"),
      `${code}/cardUsaNoAddress: province leaked`,
    );
    assert.ok(
      clean(r.cardUsaNoAddress).includes("USA"),
      `${code}/cardUsaNoAddress: USA fallback`,
    );
    const specs = clean(r.specsUsa);
    assert.ok(
      specs.includes("123 Main St, Pittsburgh, PA"),
      `${code}/specsUsa: address`,
    );
    assert.ok(
      !specs.includes("USA Auction Cars"),
      `${code}/specsUsa: province leaked`,
    );
    assert.ok(
      specs.includes("3.5L V6"),
      `${code}/specsUsa: engine type, not cc`,
    );
    assert.ok(
      !specs.includes("3,500 cc"),
      `${code}/specsUsa: cc engine leaked for USA car`,
    );
    assert.ok(
      specs.includes(L.interior) && specs.includes("Black"),
      `${code}/specsUsa: interior row`,
    );
    assert.ok(
      !clean(r.specsUsaNoAddress).includes("USA Auction Cars"),
      `${code}/specsUsaNoAddress: province leaked`,
    );
    assert.ok(
      clean(r.specsUsaNoAddress).includes("USA"),
      `${code}/specsUsaNoAddress: USA fallback`,
    );
    // The shared helper: address (or "USA") for USA cars, carLocation otherwise.
    assert.equal(
      r.helperUsa,
      "123 Main St, Pittsburgh, PA",
      `${code}: helper returns the address`,
    );
    assert.equal(
      r.helperUsaNoAddress,
      "USA",
      `${code}: helper falls back to USA`,
    );
    assert.equal(
      r.helperNormal,
      code === "en" ? "Kabul, Kabul" : "Kabul، کابل",
      `${code}: helper keeps carLocation for non-USA cars`,
    );
    assert.notEqual(
      r.helperUsa,
      r.legacyUsa,
      `${code}: helper differs from carLocation for USA cars`,
    );
    // A non-USA card still shows its static price; the USA page mounts
    // (heading) and the non-USA page still renders the card grid.
    assert.ok(
      clean(r.normalCard).includes("$ 12,500"),
      `${code}/normalCard: static price`,
    );
    assert.ok(
      clean(r.usaPage).includes(headings[code]),
      `${code}/usaPage: heading`,
    );
    assert.ok(
      r.normalPage.includes("grid-cols-1"),
      `${code}/normalPage: card grid`,
    );
    // New locale keys resolve in this language (no raw-key fallback).
    assert.ok(
      !r.row.includes("remainingPrice") && !r.row.includes("callForBidding"),
      `${code}/row: raw key leaked`,
    );
  }
  // The details Auction Information panel (Address + Title Type rows) lives
  // inside CarDetailsPage, which only renders it after its fetch effect
  // SSR never runs effects, so it is covered by code (label("titleType", …)
  // with the options.json fallback) rather than by this harness.
});

test("USA form hides Price/Currency/Condition/Imported Date, moves Title Type + Engine Type + colours into Specifications, and no longer offers an Add USA Auction Car button", () => {
  const out = run("usaForm");
  // Labels are asserted as exact <label> fragments on the raw markup:
  // the bare words collide elsewhere (e.g. "Price" inside "Winning Bid
  // Price", "Condition" inside the description placeholder), and Price
  // is required so its label is followed by the "*" span, not </label>.
  const L = {
    en: {
      price: "Price",
      currency: "Currency",
      condition: "Condition",
      importedDate: "Imported Date",
      engineCc: "Engine (cc)",
      titleType: "Title Type",
      engineType: "Engine Type",
      exteriorColor: "Exterior Color",
      interiorColor: "Interior Color",
      color: "Color",
      auctionProvider: "Auction",
      selAuction: "Select auction provider",
      selTitle: "Select title type",
      auctionSection: "Auction Information",
      button: "Add USA Auction Car",
    },
    ps: {
      price: "بیه",
      currency: "اسعار",
      condition: "حالت",
      importedDate: "د واردولو نېټه",
      engineCc: "انجن (سي سي)",
      titleType: "د سرلیک ډول",
      engineType: "د انجن ډول",
      exteriorColor: "بهرنۍ رنګ",
      interiorColor: "د دننه رنګ",
      color: "رنګ",
      auctionProvider: "لیلام",
      selAuction: "د لیلام شرکت وټاکئ",
      selTitle: "د سرلیک ډول وټاکئ",
      auctionSection: "د لیلام معلومات",
      button: "د امریکا د لیلام موټر اضافه کړئ",
    },
    "fa-AF": {
      price: "قیمت",
      currency: "واحد پول",
      condition: "وضعیت",
      importedDate: "تاریخ واردات",
      engineCc: "انجن (سی‌سی)",
      titleType: "نوع سند مالکیت",
      engineType: "نوع انجن",
      exteriorColor: "رنگ بیرونی",
      interiorColor: "رنگ داخلی",
      color: "رنگ",
      auctionProvider: "حراج",
      selAuction: "برگزارکننده حراج را انتخاب کنید",
      selTitle: "انتخاب نوع سند مالکیت",
      auctionSection: "معلومات حراج",
      button: "افزودن موتر حراج امریکا",
    },
  };
  const hasLabel = (html, s) => html.includes(`>${s}</label>`);
  const hasPriceLabel = (html, s) => html.includes(`>${s}<span`);
  for (const code of ["en", "ps", "fa-AF"]) {
    const f = out.form[code];
    const l = L[code];
    // USA form: the four hidden fields are gone …
    assert.ok(
      !hasPriceLabel(f.usa, l.price),
      `${code}/usa: price label hidden`,
    );
    assert.ok(
      !hasLabel(f.usa, l.currency),
      `${code}/usa: currency label hidden`,
    );
    assert.ok(
      !hasLabel(f.usa, l.condition),
      `${code}/usa: condition label hidden`,
    );
    assert.ok(
      !hasLabel(f.usa, l.importedDate),
      `${code}/usa: imported-date label hidden`,
    );
    assert.ok(
      !hasLabel(f.usa, l.engineCc),
      `${code}/usa: cc engine select replaced`,
    );
    assert.ok(
      !hasLabel(f.usa, l.color),
      `${code}/usa: plain Color label relabelled`,
    );
    // … and the USA-only fields are present, with Title Type / Engine
    // Type / Interior Color in Specifications and the Auction provider
    // select in Auction Information (address + sale time + lot + link
    // stay in that section).
    for (const key of [
      "titleType",
      "engineType",
      "exteriorColor",
      "interiorColor",
      "auctionProvider",
    ]) {
      assert.ok(hasLabel(f.usa, l[key]), `${code}/usa: ${key} label present`);
    }
    assert.ok(
      f.usa.includes(l.selAuction),
      `${code}/usa: auction provider placeholder option`,
    );
    assert.ok(
      f.usa.includes(l.selTitle),
      `${code}/usa: title type placeholder option`,
    );
    assert.ok(f.usa.includes("2.5L 4"), `${code}/usa: engine type placeholder`);
    assert.ok(
      text(f.usa).includes(l.auctionSection),
      `${code}/usa: auction section present`,
    );
    assert.ok(
      f.usa.includes("123 Main St, Pittsburgh, PA"),
      `${code}/usa: address value kept`,
    );
    // Normal form: everything the USA form hides is back, the cc Engine
    // select is back, and no USA-only field appears.
    assert.ok(
      hasPriceLabel(f.normal, l.price),
      `${code}/normal: price label present`,
    );
    for (const key of [
      "currency",
      "condition",
      "importedDate",
      "engineCc",
      "color",
    ]) {
      assert.ok(
        hasLabel(f.normal, l[key]),
        `${code}/normal: ${key} label present`,
      );
    }
    for (const key of [
      "titleType",
      "engineType",
      "exteriorColor",
      "interiorColor",
      "auctionProvider",
    ]) {
      assert.ok(!hasLabel(f.normal, l[key]), `${code}/normal: no ${key} label`);
    }
    assert.ok(
      !f.normal.includes(l.selAuction),
      `${code}/normal: no auction provider placeholder`,
    );
    assert.ok(
      !text(f.normal).includes(l.auctionSection),
      `${code}/normal: no auction section`,
    );
    // Create Listing page renders (default Herat location) with no
    // "Add USA Auction Car" button: USA cars are created by picking
    // USA Auction Cars in the Location field instead.
    assert.ok(
      !text(f.create).includes(l.button),
      `${code}/create: add-USA button removed`,
    );
  }
});

test("USA auction cards and spec table show the estimated total with a short hint, not the static price", () => {
  const out = run("usaPrice");
  // Strip the LTR-isolate marks formatPrice/compactPrice wrap amounts in.
  const clean = (html) => text(html).replace(/[\u2066\u2069]/g, "");
  const hints = {
    en: "Estimated total",
    ps: "اټکلی ټولټال",
    "fa-AF": "مجموع تخمینی",
  };
  for (const code of ["en", "ps", "fa-AF"]) {
    const c = out.cards[code];
    const hint = hints[code];
    // USA cards: the estimated total in both variants, the short hint, and
    // no static price anywhere on the card.
    for (const key of ["usaCompact", "usaDefault", "usaNoStoredCompact"]) {
      const visible = clean(c[key]);
      assert.ok(visible.includes(hint), `${code}/${key}: missing hint`);
      assert.ok(
        !visible.includes("estimatedTotal"),
        `${code}/${key}: raw key leaked`,
      );
    }
    assert.ok(
      clean(c.usaCompact).includes("$ 7,600"),
      `${code}/usaCompact: total`,
    );
    assert.ok(
      clean(c.usaDefault).includes("7,600 $"),
      `${code}/usaDefault: total`,
    );
    assert.ok(
      clean(c.usaNoStoredCompact).includes("$ 7,600"),
      `${code}/usaNoStoredCompact: total computed from expenses when none stored`,
    );
    assert.ok(
      !clean(c.usaCompact).includes("$ 5,000"),
      `${code}/usaCompact: static price leaked`,
    );
    assert.ok(
      !clean(c.usaDefault).includes("5,000 $"),
      `${code}/usaDefault: static price leaked`,
    );
    // Non-USA cards are untouched: static price, no hint.
    assert.ok(
      clean(c.normalCompact).includes("$ 12,500"),
      `${code}/normalCompact: price`,
    );
    assert.ok(
      clean(c.normalDefault).includes("12,500 $"),
      `${code}/normalDefault: price`,
    );
    assert.ok(
      !clean(c.normalCompact).includes(hint),
      `${code}/normalCompact: hint leaked`,
    );
    assert.ok(
      !clean(c.normalDefault).includes(hint),
      `${code}/normalDefault: hint leaked`,
    );
    // Spec table on the details page: USA shows the total, non-USA the price.
    assert.ok(clean(c.specsUsa).includes("7,600 $"), `${code}/specsUsa: total`);
    assert.ok(
      !clean(c.specsUsa).includes("5,000 $"),
      `${code}/specsUsa: static price leaked`,
    );
    assert.ok(
      clean(c.specsNormal).includes("12,500 $"),
      `${code}/specsNormal: price`,
    );
  }
});
