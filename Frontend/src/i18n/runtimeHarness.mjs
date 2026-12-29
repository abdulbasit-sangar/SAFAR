// Child-process harness for runtime.test.js. Boots the REAL app modules via
// Vite's SSR loader with a stubbed DOM + localStorage and prints one JSON
// line. A fresh process per scenario keeps i18next's singleton state clean.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { createServer } from "vite";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);
const scenario = process.env.SCENARIO;
const initialStorage = JSON.parse(process.env.STORAGE || "{}");

// ── stubbed browser globals ──────────────────────────────────────────────────
const store = new Map(Object.entries(initialStorage));
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, v),
};
const meta = {
  content: "",
  setAttribute(_k, v) {
    this.content = v;
  },
};
const head = {
  children: [],
  appendChild(el) {
    this.children.push(el);
  },
};
globalThis.document = {
  documentElement: { lang: "", dir: "" },
  head,
  title: "",
  getElementById: (id) => head.children.find((c) => c.id === id) || null,
  createElement: () => ({}),
  querySelector: (sel) => (sel === 'meta[name="description"]' ? meta : null),
};
const snapshot = () => ({
  lang: document.documentElement.lang,
  dir: document.documentElement.dir,
  title: document.title,
  description: meta.content,
  stored: store.get("safar.language") ?? null,
  rtlFont: !!document.getElementById("rtl-font"),
});

const vite = await createServer({
  root,
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "error",
});
const load = (p) => vite.ssrLoadModule(p);
const req = createRequire(root + "/");
const React = req("react");
const { renderToStaticMarkup } = req("react-dom/server");
const { MemoryRouter, Routes, Route } = req("react-router-dom");
const h = React.createElement;

const out = {};
try {
  const { initI18n, setLanguage } = await load("/src/i18n/index.js");
  const i18n = (await load("/src/i18n/index.js")).default;

  if (scenario === "switch") {
    await initI18n();
    out.start = { ...snapshot(), language: i18n.language };
    out.steps = [];
    for (const code of ["ps", "fa-AF", "en", "ps"]) {
      const ok = await setLanguage(code);
      out.steps.push({
        code,
        ok,
        language: i18n.language,
        home: i18n.t("nav.home", { ns: "layout" }),
        ...snapshot(),
      });
    }
    out.rejected = await setLanguage("fr");
    out.afterRejected = snapshot().stored;
  }

  if (scenario === "restore") {
    await initI18n();
    out.state = {
      ...snapshot(),
      language: i18n.language,
      home: i18n.t("nav.home", { ns: "layout" }),
    };
  }

  if (scenario === "format") {
    await initI18n();
    const fmt = await load("/src/shared/utils/format.js");
    const msgs = await load("/src/services/api/apiMessages.js");
    out.rows = {};
    for (const code of ["en", "ps", "fa-AF"]) {
      await setLanguage(code);
      out.rows[code] = {
        price: fmt.formatPrice(12500, "AED"),
        priceUsd: fmt.formatPrice(8900, "USD"),
        mileage: fmt.formatMileage(85000, "km"),
        date: fmt.formatDate("2026-03-15T00:00:00Z"),
        location: fmt.carLocation({ city: "Jalalabad", province: "Kabul" }),
        category: fmt.carLocation({ province: "From America to Herat" }),
        apiKnown: msgs.localizeApiMessage("Invalid email or password"),
        apiPlural: msgs.localizeApiMessage(
          "Upload at least 5 images to publish this listing.",
        ),
        apiUnknown: msgs.localizeApiMessage(
          "A message the backend adds tomorrow",
        ),
        validation: (
          await load("/src/shared/utils/validators.js")
        ).validateLoginForm({ email: "", password: "" }),
      };
    }
  }

  if (scenario === "usaPrice") {
    await initI18n();
    const { AuthProvider } = await load("/src/store/auth/AuthContext.jsx");
    const { ToastProvider } = await load("/src/store/ui/ToastContext.jsx");
    const { FavoritesProvider } = await load(
      "/src/store/favorites/FavoritesContext.jsx",
    );
    const { CarCard } = await load("/src/shared/components/CarCard.jsx");
    const { SpecsGrid } = await load(
      "/src/features/catalog/details/SpecsGrid.jsx",
    );
    const wrap = (el, entry = "/") =>
      h(
        MemoryRouter,
        { initialEntries: [entry] },
        h(
          ToastProvider,
          null,
          h(AuthProvider, null, h(FavoritesProvider, null, el)),
        ),
      );
    const render = (el) => renderToStaticMarkup(wrap(el));
    // Static price 5000 vs estimated total 7600: the two must never be
    // confused in the assertions, and the mileage (45,000 km) must not
    // collide with either formatted amount.
    const usaExpenses = {
      copart: { winningBidPrice: 5000, buyerFee: 500 },
      usaTransport: { oceanShippingFee: 1200 },
      afghanistan: { customsDuty: 800 },
      other: { otherExpenses: 100 },
    };
    const usaCar = {
      _id: "usa1",
      brand: "Nissan",
      model: "Pathfinder",
      year: 2020,
      price: 5000,
      currency: "USD",
      mileage: 45000,
      mileageUnit: "km",
      condition: "Used",
      fuelType: "Petrol",
      bodyType: "SUV",
      transmission: "Automatic",
      engineCC: 3500,
      province: "USA Auction Cars",
      city: "",
      vin: "5N1DR2MN4LC123456",
      color: "White",
      images: [],
      saleTime: "2026-11-24T17:00:00Z",
      lotNumber: "68353936",
      directLink:
        "https://www.copart.com/lot/68353936/clean-title-2020-nissan-pathfinder-s-pa-pittsburgh-south",
      expenses: usaExpenses,
      expenseTotals: { totalEstimatedCost: 7600 },
    };
    const normalCar = {
      _id: "n1",
      brand: "Toyota",
      model: "Corolla",
      year: 2022,
      price: 12500,
      currency: "USD",
      mileage: 12000,
      mileageUnit: "km",
      condition: "Used",
      fuelType: "Petrol",
      bodyType: "Sedan",
      transmission: "Automatic",
      engineCC: 1800,
      province: "Kabul",
      city: "Kabul",
      vin: "1HGCM82633A004352",
      color: "White",
      images: [],
    };
    out.cards = {};
    for (const code of ["en", "ps", "fa-AF"]) {
      await setLanguage(code);
      out.cards[code] = {
        usaCompact: render(h(CarCard, { car: usaCar, variant: "compact" })),
        usaDefault: render(h(CarCard, { car: usaCar, variant: "default" })),
        // No stored totals: the card must compute the same total from expenses.
        usaNoStoredCompact: render(
          h(CarCard, {
            car: { ...usaCar, expenseTotals: undefined },
            variant: "compact",
          }),
        ),
        normalCompact: render(
          h(CarCard, { car: normalCar, variant: "compact" }),
        ),
        normalDefault: render(
          h(CarCard, { car: normalCar, variant: "default" }),
        ),
        specsUsa: render(h(SpecsGrid, { car: usaCar })),
        specsNormal: render(h(SpecsGrid, { car: normalCar })),
      };
    }
  }

  if (scenario === "usaRows") {
    await initI18n();
    const { AuthProvider } = await load("/src/store/auth/AuthContext.jsx");
    const { ToastProvider } = await load("/src/store/ui/ToastContext.jsx");
    const { FavoritesProvider } = await load(
      "/src/store/favorites/FavoritesContext.jsx",
    );
    const { CarCard } = await load("/src/shared/components/CarCard.jsx");
    const { UsaAuctionRow } = await load(
      "/src/shared/components/UsaAuctionRow.jsx",
    );
    const { SpecsGrid } = await load(
      "/src/features/catalog/details/SpecsGrid.jsx",
    );
    const FilterResultsPage = (
      await load("/src/features/catalog/filters/FilterResultsPage.jsx")
    ).default;
    const fmt = await load("/src/shared/utils/format.js");
    const wrap = (el, entry = "/") =>
      h(
        MemoryRouter,
        { initialEntries: [entry] },
        h(
          ToastProvider,
          null,
          h(AuthProvider, null, h(FavoritesProvider, null, el)),
        ),
      );
    const render = (el) => renderToStaticMarkup(wrap(el));
    // Same money split as usaPrice (total 7600, winning bid 5000) so the
    // remaining price must be exactly 2600; the address / engine type /
    // interior colour / title type are the new public-display fields.
    const usaCar = {
      _id: "usa1",
      brand: "Nissan",
      model: "Pathfinder",
      year: 2020,
      price: 5000,
      currency: "USD",
      mileage: 45000,
      mileageUnit: "km",
      condition: "Used",
      fuelType: "Petrol",
      bodyType: "SUV",
      transmission: "Automatic",
      engineCC: 3500,
      engineType: "3.5L V6",
      province: "USA Auction Cars",
      city: "",
      address: "123 Main St, Pittsburgh, PA",
      titleType: "Clean",
      auctionProvider: "copart",
      vin: "5N1DR2MN4LC123456",
      color: "White",
      interiorColor: "Black",
      images: [],
      saleTime: "2026-11-24T17:00:00Z",
      lotNumber: "68353936",
      directLink:
        "https://www.copart.com/lot/68353936/clean-title-2020-nissan-pathfinder-s-pa-pittsburgh-south",
      expenses: {
        copart: { winningBidPrice: 5000, buyerFee: 500 },
        usaTransport: { oceanShippingFee: 1200 },
        afghanistan: { customsDuty: 800 },
        other: { otherExpenses: 100 },
      },
      expenseTotals: { totalEstimatedCost: 7600 },
    };
    const normalCar = {
      _id: "n1",
      brand: "Toyota",
      model: "Corolla",
      year: 2022,
      price: 12500,
      currency: "USD",
      mileage: 12000,
      mileageUnit: "km",
      condition: "Used",
      fuelType: "Petrol",
      bodyType: "Sedan",
      transmission: "Automatic",
      engineCC: 1800,
      province: "Kabul",
      city: "Kabul",
      vin: "1HGCM82633A004352",
      color: "White",
      images: [],
    };
    out.rows = {};
    for (const code of ["en", "ps", "fa-AF"]) {
      await setLanguage(code);
      const usaNoAddress = { ...usaCar, address: "" };
      const usaNoProvider = { ...usaCar, auctionProvider: undefined };
      out.rows[code] = {
        row: render(h(UsaAuctionRow, { car: usaCar })),
        rowNoProvider: render(h(UsaAuctionRow, { car: usaNoProvider })),
        rowNoAddress: render(h(UsaAuctionRow, { car: usaNoAddress })),
        cardUsa: render(h(CarCard, { car: usaCar, variant: "compact" })),
        cardUsaNoAddress: render(
          h(CarCard, { car: usaNoAddress, variant: "default" }),
        ),
        specsUsa: render(h(SpecsGrid, { car: usaCar })),
        specsUsaNoAddress: render(h(SpecsGrid, { car: usaNoAddress })),
        normalCard: render(h(CarCard, { car: normalCar, variant: "compact" })),
        // The list itself only renders once the fetch effect runs, which
        // SSR never does   so the page render here proves the USA page
        // mounts with the row branch wired in (heading + no crash), while
        // the rows-vs-grid switch itself is covered by the row renders
        // above plus the branch in FilterResultsPage.jsx.
        usaPage: render(
          h(FilterResultsPage, {
            fixedProvince: "USA Auction Cars",
            fixedTitle: "USA Auction Cars",
          }),
        ),
        normalPage: render(h(FilterResultsPage, {})),
        helperUsa: fmt.publicCarLocation(usaCar),
        helperUsaNoAddress: fmt.publicCarLocation(usaNoAddress),
        helperNormal: fmt.publicCarLocation(normalCar),
        // carLocation itself is unchanged: the admin row still sees the province.
        legacyUsa: fmt.carLocation(usaCar),
      };
    }
  }

  if (scenario === "usaForm") {
    await initI18n();
    const { AuthProvider } = await load("/src/store/auth/AuthContext.jsx");
    const { ToastProvider } = await load("/src/store/ui/ToastContext.jsx");
    const { ListingFormSections } = await load(
      "/src/features/admin/listing-form/ListingFormSections.jsx",
    );
    const CreateListingPage = (
      await load("/src/features/admin/create-listing/CreateListingPage.jsx")
    ).default;
    const { EMPTY_EXPENSES } = await load("/src/shared/utils/expenseTotals.js");
    const wrap = (el, entry = "/") =>
      h(
        MemoryRouter,
        { initialEntries: [entry] },
        h(ToastProvider, null, h(AuthProvider, null, el)),
      );
    const render = (el) => renderToStaticMarkup(wrap(el));
    const noop = () => {};
    // Same shape as CreateListingPage's INITIAL_FORM, filled so every
    // section renders with values (edit-load parity is covered by
    // listingFormModel.test.js; here the point is which fields render).
    const baseForm = {
      title: "2020 Nissan Pathfinder",
      brand: "Nissan",
      model: "Pathfinder",
      year: "2020",
      price: "7600",
      currency: "USD",
      province: "Herat",
      city: "",
      mileage: "45000",
      mileageUnit: "km",
      fuelType: "Petrol",
      bodyType: "SUV",
      transmission: "Automatic",
      condition: "Used",
      engineCC: "3500",
      color: "White",
      vin: "5N1DR2MN4LC123456",
      sellerPhone: "",
      sellerWhatsapp: "",
      sellerLocation: "",
      description: "",
      importedDate: "2024-01-01",
      saleTime: "",
      lotNumber: "68353936",
      directLink: "https://www.copart.com/lot/68353936",
      titleType: "clean",
      engineType: "3.5L V6",
      interiorColor: "Black",
      address: "123 Main St, Pittsburgh, PA",
      auctionProvider: "copart",
      expenses: EMPTY_EXPENSES(),
      features: [],
    };
    const usaForm = { ...baseForm, province: "USA Auction Cars" };
    const options = {
      brands: ["Nissan"],
      modelsByBrand: { Nissan: ["Pathfinder"] },
      years: ["2020"],
      currencies: [{ code: "USD", symbol: "$" }],
      engineCC: ["3500"],
      fuelTypes: ["Petrol"],
      bodyTypes: ["SUV"],
      transmissions: ["Automatic"],
      conditions: ["Used"],
      mileageUnits: ["km", "miles"],
      provinces: ["Herat", "Kabul"],
      locationGroups: {
        provinces: ["Herat", "Kabul"],
        specialLocations: ["USA Auction Cars"],
      },
      featureGroups: [],
    };
    const sectionProps = (form) => ({
      form,
      setForm: noop,
      fieldErrors: {},
      setFieldErrors: noop,
      options,
      optionsLoading: false,
    });
    out.form = {};
    for (const code of ["en", "ps", "fa-AF"]) {
      await setLanguage(code);
      out.form[code] = {
        usa: render(h(ListingFormSections, sectionProps(usaForm))),
        normal: render(h(ListingFormSections, sectionProps(baseForm))),
        // No signed-in admin in the harness, so the page renders with its
        // default form (Herat)   the "Add USA Auction Car" button shows.
        // The button's hidden-when-USA state cannot be exercised here:
        // the province only becomes USA via the draft-restore effect or a
        // user picking the location, and SSR runs neither.
        create: render(h(CreateListingPage)),
      };
    }
  }

  if (scenario === "pages") {
    await initI18n();
    const { AuthProvider } = await load("/src/store/auth/AuthContext.jsx");
    const { ToastProvider } = await load("/src/store/ui/ToastContext.jsx");
    const { FavoritesProvider } = await load(
      "/src/store/favorites/FavoritesContext.jsx",
    );
    const pages = {
      Home: "/src/features/catalog/home/HomePage.jsx",
      Listings: "/src/features/catalog/filters/FilterResultsPage.jsx",
      Search: "/src/features/catalog/search/SearchResultsPage.jsx",
      Favorites: "/src/features/catalog/favorites/FavoritesPage.jsx",
      Login: "/src/features/auth/login/LoginPage.jsx",
      Register: "/src/features/auth/register/RegisterPage.jsx",
      SellerSignUp: "/src/features/auth/seller-register/SellerSignUpForm.jsx",
      Forgot: "/src/features/auth/forgot-password/ForgotPasswordPage.jsx",
      Dashboard: "/src/features/admin/dashboard/DashboardPage.jsx",
      Sellers: "/src/features/admin/sellers/SellersPage.jsx",
      ManageListings:
        "/src/features/admin/manage-listings/ManageListingsPage.jsx",
      CreateListing: "/src/features/admin/create-listing/CreateListingPage.jsx",
      NotFound: "/src/app/router/NotFoundPage.jsx",
      Navbar: "/src/app/layout/Navbar.jsx",
      Footer: "/src/app/layout/Footer.jsx",
      AdminSidebar: "/src/app/layout/AdminSidebar.jsx",
      LanguageList: "/src/shared/components/LanguageSwitcher.jsx",
    };
    const wrap = (el, entry = "/") =>
      h(
        MemoryRouter,
        { initialEntries: [entry] },
        h(
          ToastProvider,
          null,
          h(AuthProvider, null, h(FavoritesProvider, null, el)),
        ),
      );
    const render = async (name, file) => {
      const mod = await load(file);
      const C = mod.default ?? mod.Navbar ?? mod.Footer ?? mod.AdminSidebar;
      if (name === "LanguageList")
        return renderToStaticMarkup(
          wrap(h(mod.LanguageSwitcher, { variant: "list" })),
        );
      if (name === "AdminSidebar")
        return renderToStaticMarkup(wrap(h(mod.AdminSidebar, {})));
      return renderToStaticMarkup(
        wrap(h(C), name === "Search" ? "/search?keyword=Toyota" : "/"),
      );
    };
    // CarDetailsPage needs a route param
    const details = await load(
      "/src/features/catalog/details/CarDetailsPage.jsx",
    );
    const specs = await load("/src/features/catalog/details/SpecsGrid.jsx");
    const status = await load("/src/shared/components/ImageCountStatus.jsx");
    const features = await load("/src/shared/components/FeaturesList.jsx");

    out.pages = {};
    for (const code of ["en", "ps", "fa-AF"]) {
      await setLanguage(code);
      out.pages[code] = { ...{ doc: snapshot() }, html: {}, errors: {} };
      for (const [name, file] of Object.entries(pages)) {
        try {
          out.pages[code].html[name] = await render(name, file);
        } catch (e) {
          out.pages[code].errors[name] = String(e?.message || e).slice(0, 200);
        }
      }
      try {
        out.pages[code].html.Details = renderToStaticMarkup(
          wrap(
            h(
              Routes,
              null,
              h(Route, { path: "/cars/:id", element: h(details.default) }),
            ),
            "/cars/abc123",
          ),
        );
        const car = {
          brand: "Toyota",
          model: "Corolla",
          year: 2022,
          price: 15000,
          currency: "USD",
          mileage: 12000,
          mileageUnit: "km",
          condition: "Used",
          fuelType: "Petrol",
          bodyType: "Sedan",
          transmission: "Automatic",
          engineCC: 1800,
          province: "Kabul",
          city: "Kabul",
          vin: "1HGCM82633A004352",
          color: "White",
        };
        out.pages[code].html.Specs = renderToStaticMarkup(
          wrap(h(specs.SpecsGrid, { car })),
        );
        out.pages[code].html.Features = renderToStaticMarkup(
          wrap(
            h(features.FeaturesList, {
              featureGroups: [
                {
                  group: "Safety",
                  features: ["Airbags", "ABS", "360° Camera"],
                },
                { group: "Off-Road & Drive", features: ["4x4"] },
              ],
              selectedFeatures: ["Airbags", "ABS", "360° Camera", "4x4"],
            }),
          ),
        );
        out.pages[code].html.ImageStatusShort = renderToStaticMarkup(
          h(status.ImageCountStatus, { count: 3, needsPublish: true }),
        );
        out.pages[code].html.ImageStatusOk = renderToStaticMarkup(
          h(status.ImageCountStatus, { count: 7, needsPublish: true }),
        );
      } catch (e) {
        out.pages[code].errors.Extras = String(e?.message || e).slice(0, 200);
      }
    }
    // English strings (for the leak check in the test)
    const fs = await import("node:fs");
    const ns = [
      "common",
      "layout",
      "home",
      "catalog",
      "auth",
      "admin",
      "validation",
      "options",
    ];
    out.english = [];
    const walk = (o) =>
      Object.values(o).forEach((v) =>
        typeof v === "object" ? walk(v) : out.english.push(v),
      );
    for (const n of ns)
      walk(
        JSON.parse(fs.readFileSync(`${root}/src/locales/en/${n}.json`, "utf8")),
      );
  }
} catch (e) {
  out.fatal = String(e?.stack || e).slice(0, 800);
}
await vite.close();
// Large output + process.exit() can truncate a piped stdout; exit on flush.
process.stdout.write("@@RESULT@@" + JSON.stringify(out) + "\n", () =>
  process.exit(0),
);
