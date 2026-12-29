// USA Auction Cars as a location type inside the Car listing model.
// No database needed: pure utils are tested directly, Mongoose model calls
// and ImageKit are mocked, and the catalog services run against the same
// faithful in-memory collection pattern as catalog-pagination.test.js.
import test, { mock, afterEach } from "node:test";
import assert from "node:assert/strict";

process.env.IMAGEKIT_PUBLIC_KEY ||= "test_public";
process.env.IMAGEKIT_PRIVATE_KEY ||= "test_private";
process.env.IMAGEKIT_URL_ENDPOINT ||= "https://ik.imagekit.io/test";

const Car = (await import("../src/models/car.model.js")).default;
const { default: Counter } = await import("../src/models/counter.model.js");
// Registration-number counter: in-memory stand-in for the atomic $inc.
const mockRegistrationCounter = (seq = 1) =>
  mock.method(Counter, "findOneAndUpdate", () => ({
    lean: async () => ({ seq }),
  }));
const ExpenseConfig = (await import("../src/models/expenseConfig.model.js"))
  .default;
const { default: imagekit } = await import("../src/config/imagekit.js");
const { LOCATION_USA_AUCTION, SPECIAL_LOCATIONS, PROVINCES, LOCATIONS } =
  await import("../src/constants/car.constants.js");
const { DEFAULT_EXPENSES, BUYER_FEE_RULE } =
  await import("../src/constants/expenseDefaults.js");
const {
  computeExpenseTotals,
  computeBuyerFee,
  normalizeExpenses,
  EMPTY_EXPENSES,
} = await import("../src/utils/expenseTotals.js");
const service = await import("../src/services/car.service.js");
const expenseConfigService =
  await import("../src/services/expenseConfig.service.js");
const validators = await import("../src/validators/car.validator.js");

afterEach(() => mock.restoreAll());

const baseCreateBody = {
  title: "2021 Toyota Camry",
  brand: "Toyota",
  model: "Camry",
  year: 2021,
  price: 15000,
  province: LOCATION_USA_AUCTION,
};

const runValidation = (middleware, body) =>
  new Promise((resolve, reject) => {
    const req = { body };
    middleware(req, {}, (error) => (error ? reject(error) : resolve(req.body)));
  });

// ── constants & schema ───────────────────────────────────────────────────────

test("USA Auction Cars is a special location, not a province", () => {
  assert.equal(LOCATION_USA_AUCTION, "USA Auction Cars");
  assert.ok(SPECIAL_LOCATIONS.includes(LOCATION_USA_AUCTION));
  assert.ok(LOCATIONS.includes(LOCATION_USA_AUCTION));
  assert.equal(PROVINCES.includes(LOCATION_USA_AUCTION), false);
});

test("car schema carries the auction fields and validates them", () => {
  for (const path of [
    "saleTime",
    "lotNumber",
    "directLink",
    "expenses",
    "expenseTotals",
  ]) {
    assert.ok(Car.schema.path(path), `missing schema path ${path}`);
  }
  const bad = new Car({
    ...baseCreateBody,
    lotNumber: "x".repeat(41),
    directLink: "not-a-url",
    expenses: { copart: { winningBidPrice: -5 } },
  });
  const errors = bad.validateSync()?.errors ?? {};
  assert.match(errors.lotNumber.message, /40 characters/);
  assert.match(errors.directLink.message, /http\(s\) URL/);
  assert.match(
    errors["expenses.copart.winningBidPrice"].message,
    /less than minimum/,
  );
});

test("code expense defaults are grouped USD amounts with a buyer-fee rule", () => {
  assert.deepEqual(Object.keys(DEFAULT_EXPENSES), [
    "copart",
    "usaTransport",
    "afghanistan",
    "other",
  ]);
  assert.deepEqual(Object.keys(DEFAULT_EXPENSES.copart), [
    "winningBidPrice",
    "buyerFee",
    "virtualBidFee",
    "gateFee",
    "environmentalFee",
    "titleMailingFee",
  ]);
  assert.deepEqual(BUYER_FEE_RULE, {
    type: "percentage",
    percentage: 10,
    minAmount: 25,
    maxAmount: 800,
  });
});

// ── expense totals (pure) ────────────────────────────────────────────────────

test("totals count the winning bid exactly once", () => {
  const totals = computeExpenseTotals({
    copart: { winningBidPrice: 5000, buyerFee: 500, gateFee: 100 },
    usaTransport: { oceanShippingFee: 1200 },
    afghanistan: { customsDuty: 800 },
    other: { otherExpenses: 50 },
  });
  assert.equal(totals.totalCopart, 5600);
  assert.equal(totals.totalUsaTransport, 1200);
  assert.equal(totals.totalAfghanistan, 800);
  assert.equal(totals.totalOther, 50);
  assert.equal(totals.totalEstimatedCost, 7650);
});

test("empty and zero expenses total zero", () => {
  assert.deepEqual(computeExpenseTotals({}), {
    totalCopart: 0,
    totalUsaTransport: 0,
    totalAfghanistan: 0,
    totalOther: 0,
    totalEstimatedCost: 0,
  });
  assert.deepEqual(computeExpenseTotals(EMPTY_EXPENSES), {
    totalCopart: 0,
    totalUsaTransport: 0,
    totalAfghanistan: 0,
    totalOther: 0,
    totalEstimatedCost: 0,
  });
});

test("normalizeExpenses coerces, floors negatives and drops unknown fields", () => {
  const normalized = normalizeExpenses({
    copart: { winningBidPrice: "5000", buyerFee: -20, nope: 99 },
    expenseNotes: "  handled with care  ",
    junk: true,
  });
  assert.equal(normalized.copart.winningBidPrice, 5000);
  assert.equal(normalized.copart.buyerFee, 0);
  assert.equal("nope" in normalized.copart, false);
  assert.equal("junk" in normalized, false);
  assert.equal(normalized.expenseNotes, "  handled with care  ");
  assert.equal(normalized.usaTransport.oceanShippingFee, 0);
});

test("buyer fee is clamp(winning bid x 10%, 25, 800)", () => {
  assert.equal(computeBuyerFee(1000), 100);
  assert.equal(computeBuyerFee(100), 25); // below the floor
  assert.equal(computeBuyerFee(10000), 800); // above the cap
  assert.equal(computeBuyerFee(0), 0);
  assert.equal(computeBuyerFee(undefined), 0);
  assert.equal(
    computeBuyerFee(1000, { percentage: 5, minAmount: 10, maxAmount: 40 }),
    40,
  );
});

// ── Joi validation ───────────────────────────────────────────────────────────

test("create validation accepts the USA auction fields", async () => {
  const body = await runValidation(validators.validateCreateCar, {
    ...baseCreateBody,
    saleTime: "2026-11-24T17:00:00.000Z",
    lotNumber: "12345678",
    directLink: "https://www.copart.com/lot/12345678",
    expenses: {
      copart: { winningBidPrice: 5000, buyerFee: 500 },
      expenseNotes: "note",
    },
  });
  assert.equal(body.lotNumber, "12345678");
  assert.equal(body.expenses.copart.winningBidPrice, 5000);
});

test("create validation rejects a bad direct link, negative expense and long lot number", async () => {
  const expect400 = async (patch) => {
    const err = await runValidation(validators.validateCreateCar, {
      ...baseCreateBody,
      ...patch,
    }).catch((e) => e);
    assert.equal(err.statusCode, 400, JSON.stringify(patch));
  };
  await expect400({ directLink: "ftp://example.com/x" });
  await expect400({ directLink: "not a url" });
  await expect400({ lotNumber: "x".repeat(41) });
  await expect400({ expenses: { copart: { buyerFee: -1 } } });
  await expect400({ saleTime: "not a date" });
});

test("update validation accepts USA fields and clears them with an empty string", async () => {
  const body = await runValidation(validators.validateUpdateCar, {
    saleTime: "",
    lotNumber: "",
    directLink: "",
    expenses: { afghanistan: { customsDuty: 800 } },
  });
  assert.equal(body.lotNumber, "");
  assert.equal(body.expenses.afghanistan.customsDuty, 800);
});

test("parseFeaturesField parses the expenses JSON string from multipart", async () => {
  const req = {
    body: {
      features: '["ABS"]',
      expenses: '{"copart":{"winningBidPrice":5000}}',
    },
  };
  await new Promise((resolve) =>
    validators.parseFeaturesField(req, {}, resolve),
  );
  assert.deepEqual(req.body.features, ["ABS"]);
  assert.deepEqual(req.body.expenses, {
    copart: { winningBidPrice: 5000 },
  });

  const bad = { body: { expenses: "{not json" } };
  await new Promise((resolve) =>
    validators.parseFeaturesField(bad, {}, resolve),
  );
  assert.deepEqual(bad.body.expenses, {});
});

// ── catalog exclusion / inclusion (in-memory collection) ────────────────────

const matchesFilter = (doc, filter) => {
  for (const [key, cond] of Object.entries(filter || {})) {
    if (key === "$or") {
      if (!cond.some((sub) => matchesFilter(doc, sub))) return false;
      continue;
    }
    if (key === "$and") {
      if (!cond.every((sub) => matchesFilter(doc, sub))) return false;
      continue;
    }
    const val = doc[key];
    if (cond instanceof RegExp) {
      if (!cond.test(String(val ?? ""))) return false;
    } else if (cond !== null && typeof cond === "object") {
      for (const [op, arg] of Object.entries(cond)) {
        if (op === "$ne" && String(val) === String(arg)) return false;
        if (op === "$gte" && !(val >= arg)) return false;
        if (op === "$lte" && !(val <= arg)) return false;
      }
    } else if (String(val) !== String(cond)) return false;
  }
  return true;
};

const compareDocs = (sort) => (a, b) => {
  for (const [key, dir] of Object.entries(sort || {})) {
    const av = a[key];
    const bv = b[key];
    let cmp;
    if (av instanceof Date && bv instanceof Date) cmp = av - bv;
    else if (typeof av === "number" && typeof bv === "number") cmp = av - bv;
    else cmp = String(av) < String(bv) ? -1 : String(av) > String(bv) ? 1 : 0;
    if (cmp !== 0) return dir === -1 ? -cmp : cmp;
  }
  return 0;
};

const catalogDocs = [
  {
    _id: "691a2b3c4d5e6f7890ab0001",
    title: "Herat Toyota",
    brand: "Toyota",
    model: "Corolla",
    year: 2015,
    vin: "1HGCM82633A004352",
    province: "Herat",
    isHidden: false,
    featured: false,
    isSold: false,
    createdAt: new Date("2026-01-03T00:00:00Z"),
  },
  {
    _id: "691a2b3c4d5e6f7890ab0002",
    title: "Kabul Toyota",
    brand: "Toyota",
    model: "Camry",
    year: 2020,
    vin: "JTDBR32E642019876",
    province: "Kabul",
    isHidden: false,
    featured: false,
    isSold: false,
    createdAt: new Date("2026-01-02T00:00:00Z"),
  },
  {
    _id: "691a2b3c4d5e6f7890ab0003",
    title: "USA Toyota",
    brand: "Toyota",
    model: "Corolla",
    year: 2018,
    vin: "4T1BF1FK8HU234567",
    province: LOCATION_USA_AUCTION,
    saleTime: new Date("2026-11-24T17:00:00Z"),
    isHidden: false,
    featured: false,
    isSold: false,
    createdAt: new Date("2026-01-01T00:00:00Z"),
  },
  {
    _id: "691a2b3c4d5e6f7890ab0004",
    title: "Dubai Toyota",
    brand: "Toyota",
    model: "Corolla",
    year: 2015,
    vin: "1HGCM82633A009999",
    province: "Dubai",
    isHidden: false,
    featured: false,
    isSold: false,
    createdAt: new Date("2026-01-04T00:00:00Z"),
  },
  {
    _id: "691a2b3c4d5e6f7890ab0005",
    title: "USA Toyota 2",
    brand: "Toyota",
    model: "Corolla",
    year: 2022,
    vin: "5YFBURHE2HP345678",
    province: LOCATION_USA_AUCTION,
    saleTime: new Date("2026-11-25T17:00:00Z"),
    isHidden: false,
    featured: false,
    isSold: false,
    createdAt: new Date("2026-01-05T00:00:00Z"),
  },
];

const installCatalogMocks = (docs) => {
  const queries = [];
  mock.method(Car, "find", (filter) => {
    const q = {
      _filter: filter,
      _sort: null,
      _skip: 0,
      _limit: null,
      select() {
        return q;
      },
      sort(s) {
        q._sort = s;
        return q;
      },
      skip(n) {
        q._skip = n;
        return q;
      },
      limit(n) {
        q._limit = n;
        return q;
      },
      async lean() {
        let out = docs.filter((d) => matchesFilter(d, q._filter));
        out = [...out].sort(compareDocs(q._sort));
        const lim = q._limit ?? out.length;
        return out.slice(q._skip, q._skip + lim);
      },
    };
    queries.push(q);
    return q;
  });
  mock.method(
    Car,
    "countDocuments",
    async (filter) => docs.filter((d) => matchesFilter(d, filter)).length,
  );
  mock.method(Car, "findOne", (filter) => {
    const found = docs.find((d) => matchesFilter(d, filter));
    return {
      select: () => ({ lean: async () => (found ? { ...found } : null) }),
    };
  });
  return { queries };
};

test("public list excludes USA auction cars; admin list includes them", async () => {
  installCatalogMocks(catalogDocs);
  const pub = await service.getAllCarsService({ page: 1, limit: 10 });
  assert.deepEqual(
    pub.cars.map((c) => c._id),
    [
      "691a2b3c4d5e6f7890ab0004",
      "691a2b3c4d5e6f7890ab0001",
      "691a2b3c4d5e6f7890ab0002",
    ],
  );
  const admin = await service.getAllCarsService({ page: 1, limit: 10 }, true, {
    _id: "admin1",
    role: "superadmin",
  });
  assert.equal(admin.cars.length, 5);
});

test("filter without a province excludes USA cars; province=USA returns only them", async () => {
  installCatalogMocks(catalogDocs);
  const all = await service.filterCarsService({ page: 1, limit: 10 });
  assert.deepEqual(
    all.cars.map((c) => c._id),
    [
      "691a2b3c4d5e6f7890ab0004",
      "691a2b3c4d5e6f7890ab0001",
      "691a2b3c4d5e6f7890ab0002",
    ],
  );
  const usa = await service.filterCarsService({
    page: 1,
    limit: 10,
    province: LOCATION_USA_AUCTION,
  });
  assert.deepEqual(
    usa.cars.map((c) => c._id),
    ["691a2b3c4d5e6f7890ab0005", "691a2b3c4d5e6f7890ab0003"],
  );
  const herat = await service.filterCarsService({
    page: 1,
    limit: 10,
    province: "Herat",
  });
  assert.deepEqual(
    herat.cars.map((c) => c._id),
    ["691a2b3c4d5e6f7890ab0001"],
  );
});

test("keyword search never returns USA auction cars", async () => {
  installCatalogMocks(catalogDocs);
  const res = await service.searchCarsService({
    keyword: "Toyota",
    page: 1,
    limit: 10,
  });
  assert.deepEqual(
    res.cars.map((c) => c._id),
    [
      "691a2b3c4d5e6f7890ab0004",
      "691a2b3c4d5e6f7890ab0001",
      "691a2b3c4d5e6f7890ab0002",
    ],
  );
});

// ── admin list province filter (Manage Listings + admin USA view) ───────────

test("admin list with province=USA Auction Cars returns only USA listings", async () => {
  installCatalogMocks(catalogDocs);
  const res = await service.getAllCarsService(
    { page: 1, limit: 10, province: LOCATION_USA_AUCTION },
    true,
    { _id: "admin1", role: "superadmin" },
  );
  assert.deepEqual(
    res.cars.map((c) => c._id),
    ["691a2b3c4d5e6f7890ab0005", "691a2b3c4d5e6f7890ab0003"],
  );
  assert.ok(res.cars.every((c) => c.province === LOCATION_USA_AUCTION));
});

test("admin list without a province is unfiltered by province", async () => {
  installCatalogMocks(catalogDocs);
  const admin = { _id: "admin1", role: "superadmin" };
  const noProvince = await service.getAllCarsService(
    { page: 1, limit: 10 },
    true,
    admin,
  );
  assert.equal(noProvince.cars.length, 5);
  const blankProvince = await service.getAllCarsService(
    { page: 1, limit: 10, province: "   " },
    true,
    admin,
  );
  assert.equal(blankProvince.cars.length, 5);
  const herat = await service.getAllCarsService(
    { page: 1, limit: 10, province: "herat" },
    true,
    admin,
  );
  assert.deepEqual(
    herat.cars.map((c) => c._id),
    ["691a2b3c4d5e6f7890ab0001"],
  );
});

test("manager with province=USA sees only their own USA listings", async () => {
  const docs = [
    {
      _id: "691a2b3c4d5e6f7890ab0011",
      title: "Manager 1 USA",
      brand: "Toyota",
      model: "Camry",
      province: LOCATION_USA_AUCTION,
      createdBy: "manager1",
      isHidden: false,
      featured: false,
      isSold: false,
      createdAt: new Date("2026-01-02T00:00:00Z"),
    },
    {
      _id: "691a2b3c4d5e6f7890ab0012",
      title: "Manager 2 USA",
      brand: "Toyota",
      model: "Camry",
      province: LOCATION_USA_AUCTION,
      createdBy: "manager2",
      isHidden: false,
      featured: false,
      isSold: false,
      createdAt: new Date("2026-01-03T00:00:00Z"),
    },
    {
      _id: "691a2b3c4d5e6f7890ab0013",
      title: "Manager 1 Herat",
      brand: "Toyota",
      model: "Camry",
      province: "Herat",
      createdBy: "manager1",
      isHidden: false,
      featured: false,
      isSold: false,
      createdAt: new Date("2026-01-04T00:00:00Z"),
    },
  ];
  installCatalogMocks(docs);
  const res = await service.getAllCarsService(
    { page: 1, limit: 10, province: LOCATION_USA_AUCTION },
    true,
    { _id: "manager1", role: "manager" },
  );
  assert.deepEqual(
    res.cars.map((c) => c._id),
    ["691a2b3c4d5e6f7890ab0011"],
  );
});

// ── default admin list excludes USA; dashboard still sees everything ────────

test("admin list with excludeUsa=true and no province returns no USA listings", async () => {
  installCatalogMocks(catalogDocs);
  const res = await service.getAllCarsService(
    { page: 1, limit: 10, excludeUsa: "true" },
    true,
    { _id: "admin1", role: "superadmin" },
  );
  assert.deepEqual(
    res.cars.map((c) => c._id),
    [
      "691a2b3c4d5e6f7890ab0004",
      "691a2b3c4d5e6f7890ab0001",
      "691a2b3c4d5e6f7890ab0002",
    ],
  );
  assert.ok(res.cars.every((c) => c.province !== LOCATION_USA_AUCTION));
});

test("admin list without excludeUsa still returns everything (dashboard behaviour)", async () => {
  installCatalogMocks(catalogDocs);
  const admin = { _id: "admin1", role: "superadmin" };
  const noFlag = await service.getAllCarsService(
    { page: 1, limit: 10 },
    true,
    admin,
  );
  assert.equal(noFlag.cars.length, 5);
  // The flag is opt-in: any value other than the string "true" leaves the
  // list unfiltered, so the dashboard totals keep counting USA listings.
  const falseFlag = await service.getAllCarsService(
    { page: 1, limit: 10, excludeUsa: "false" },
    true,
    admin,
  );
  assert.equal(falseFlag.cars.length, 5);
});

test("admin list with province=USA returns only USA listings even with excludeUsa", async () => {
  installCatalogMocks(catalogDocs);
  const res = await service.getAllCarsService(
    { page: 1, limit: 10, province: LOCATION_USA_AUCTION, excludeUsa: "true" },
    true,
    { _id: "admin1", role: "superadmin" },
  );
  assert.deepEqual(
    res.cars.map((c) => c._id),
    ["691a2b3c4d5e6f7890ab0005", "691a2b3c4d5e6f7890ab0003"],
  );
});

// ── admin keyword search: province, VIN, year ───────────────────────────────

test("admin keyword search matches a province name", async () => {
  installCatalogMocks(catalogDocs);
  const admin = { _id: "admin1", role: "superadmin" };
  const herat = await service.getAllCarsService(
    { page: 1, limit: 10, keyword: "herat" },
    true,
    admin,
  );
  assert.deepEqual(
    herat.cars.map((c) => c._id),
    ["691a2b3c4d5e6f7890ab0001"],
  );
  // "USA auction cars" as a keyword matches the USA listings' province
  // in the USA view (province filter set) it finds them; in the default
  // view (excludeUsa) it finds nothing, by design.
  const usaView = await service.getAllCarsService(
    {
      page: 1,
      limit: 10,
      keyword: "usa auction cars",
      province: LOCATION_USA_AUCTION,
    },
    true,
    admin,
  );
  assert.deepEqual(
    usaView.cars.map((c) => c._id),
    ["691a2b3c4d5e6f7890ab0005", "691a2b3c4d5e6f7890ab0003"],
  );
  const defaultView = await service.getAllCarsService(
    { page: 1, limit: 10, keyword: "usa auction cars", excludeUsa: "true" },
    true,
    admin,
  );
  assert.deepEqual(
    defaultView.cars.map((c) => c._id),
    [],
  );
});

test("admin keyword search matches a VIN, full and partial, case-insensitive", async () => {
  installCatalogMocks(catalogDocs);
  const admin = { _id: "admin1", role: "superadmin" };
  const full = await service.getAllCarsService(
    { page: 1, limit: 10, keyword: "1HGCM82633A004352" },
    true,
    admin,
  );
  assert.deepEqual(
    full.cars.map((c) => c._id),
    ["691a2b3c4d5e6f7890ab0001"],
  );
  const partial = await service.getAllCarsService(
    { page: 1, limit: 10, keyword: "a004352" },
    true,
    admin,
  );
  assert.deepEqual(
    partial.cars.map((c) => c._id),
    ["691a2b3c4d5e6f7890ab0001"],
  );
});

test("admin keyword search matches a 4-digit model year", async () => {
  installCatalogMocks(catalogDocs);
  const admin = { _id: "admin1", role: "superadmin" };
  const res = await service.getAllCarsService(
    { page: 1, limit: 10, keyword: "2015" },
    true,
    admin,
  );
  assert.deepEqual(
    res.cars.map((c) => c._id),
    ["691a2b3c4d5e6f7890ab0004", "691a2b3c4d5e6f7890ab0001"],
  );
  // A 3-digit number is not a year   "199" matches nothing here (no year,
  // VIN, title or province contains it), so the list must come back empty.
  const three = await service.getAllCarsService(
    { page: 1, limit: 10, keyword: "199" },
    true,
    admin,
  );
  assert.deepEqual(
    three.cars.map((c) => c._id),
    [],
  );
});

test("public search matches a 4-digit year and still excludes USA listings", async () => {
  installCatalogMocks(catalogDocs);
  const year = await service.searchCarsService({
    keyword: "2015",
    page: 1,
    limit: 10,
  });
  assert.deepEqual(
    year.cars.map((c) => c._id),
    ["691a2b3c4d5e6f7890ab0004", "691a2b3c4d5e6f7890ab0001"],
  );
  // 2018 exists only on a USA listing, so the public search finds nothing.
  const usaYear = await service.searchCarsService({
    keyword: "2018",
    page: 1,
    limit: 10,
  });
  assert.deepEqual(
    usaYear.cars.map((c) => c._id),
    [],
  );
});

test("featured endpoint never returns USA auction cars", async () => {
  const docs = catalogDocs.map((d) =>
    d._id === "691a2b3c4d5e6f7890ab0003" || d._id === "691a2b3c4d5e6f7890ab0004"
      ? { ...d, featured: true }
      : d,
  );
  installCatalogMocks(docs);
  const res = await service.getFeaturedCarsService(8);
  assert.deepEqual(
    res.cars.map((c) => c._id),
    ["691a2b3c4d5e6f7890ab0004"],
  );
});

test("similar cars stay in their own world: Afghan source, USA source", async () => {
  installCatalogMocks(catalogDocs);
  const afghan = await service.getSimilarCarsService(
    "691a2b3c4d5e6f7890ab0001",
  );
  assert.deepEqual(
    afghan.cars.map((c) => c._id),
    ["691a2b3c4d5e6f7890ab0004"],
  );
  const usa = await service.getSimilarCarsService("691a2b3c4d5e6f7890ab0003");
  assert.deepEqual(
    usa.cars.map((c) => c._id),
    ["691a2b3c4d5e6f7890ab0005"],
  );
});

// ── sale_time sort (aggregation: nulls last) ─────────────────────────────────

test("sale_time sort uses an aggregation with nulls last and strips the helper", async () => {
  const aggregateDocs = [
    {
      _id: "a",
      saleTime: new Date("2026-11-24T17:00:00Z"),
      _saleSort: new Date("2026-11-24T17:00:00Z"),
    },
    { _id: "b", _saleSort: new Date("9999-12-31T00:00:00.000Z") },
  ];
  let capturedPipeline;
  mock.method(Car, "aggregate", async (pipeline) => {
    capturedPipeline = pipeline;
    return aggregateDocs;
  });
  mock.method(Car, "countDocuments", async () => 2);

  const res = await service.filterCarsService({
    page: 1,
    limit: 10,
    province: LOCATION_USA_AUCTION,
    sort: "sale_time",
  });

  assert.equal(capturedPipeline[0].$match.province instanceof RegExp, true);
  assert.deepEqual(capturedPipeline[1].$addFields._saleSort, {
    $ifNull: ["$saleTime", new Date("9999-12-31T00:00:00.000Z")],
  });
  assert.deepEqual(capturedPipeline[2].$sort, { _saleSort: 1, _id: 1 });
  assert.equal(capturedPipeline[4].$skip, 0);
  assert.equal(capturedPipeline[5].$limit, 11);
  assert.deepEqual(
    res.cars.map((c) => c._id),
    ["a", "b"],
  );
  assert.equal("_saleSort" in res.cars[0], false);
  assert.equal(res.pagination.hasNextPage, false);
});

// ── totals are stored on create/update; client totals never persist ──────────

const fakeFiles = (n) =>
  Array.from({ length: n }, (_, i) => ({
    originalname: `p${i}.jpg`,
    mimetype: "image/jpeg",
    size: 10,
    buffer: Buffer.alloc(10, 1),
  }));

test("create stores server-computed totals and normalizes expenses", async () => {
  mock.method(imagekit, "upload", async (_, i) => ({
    url: `https://ik.imagekit.io/t/${Math.random()}.jpg`,
    fileId: `id_${Math.random()}`,
  }));
  let created;
  mockRegistrationCounter();
  mock.method(Car, "create", async (doc) => {
    created = doc;
    return { ...doc, _id: "c1" };
  });

  await service.createCarService(
    {
      ...baseCreateBody,
      saleTime: "2026-11-24T17:00:00.000Z",
      expenses: {
        copart: { winningBidPrice: 5000, buyerFee: "500", gateFee: -10 },
        usaTransport: { oceanShippingFee: 1200 },
      },
      // A hostile client-sent totals object must not survive.
      expenseTotals: { totalCopart: 1, totalEstimatedCost: 999999 },
    },
    fakeFiles(5),
    "admin1",
  );

  assert.equal(created.expenses.copart.winningBidPrice, 5000);
  assert.equal(created.expenses.copart.buyerFee, 500);
  assert.equal(created.expenses.copart.gateFee, 0);
  assert.deepEqual(created.expenseTotals, {
    totalCopart: 5500,
    totalUsaTransport: 1200,
    totalAfghanistan: 0,
    totalOther: 0,
    totalEstimatedCost: 6700,
  });
});

test("update recomputes totals from stored expenses and never resets them to defaults", async () => {
  const doc = new Car({
    ...baseCreateBody,
    expenses: {
      copart: { winningBidPrice: 5000, buyerFee: 500 },
      usaTransport: { oceanShippingFee: 1200 },
    },
    expenseTotals: {
      totalCopart: 5500,
      totalUsaTransport: 1200,
      totalAfghanistan: 0,
      totalOther: 0,
      totalEstimatedCost: 6700,
    },
  });
  doc.save = async () => {
    await doc.validate();
    return doc;
  };
  mock.method(Car, "findById", async () => doc);

  // A price-only edit must keep the stored expenses AND their totals.
  const untouched = await service.updateCarService(
    "665f1c2e8f1b2c0012345678",
    { price: 16000 },
    { _id: "admin1", role: "superadmin" },
  );
  assert.equal(untouched.expenseTotals.totalEstimatedCost, 6700);
  assert.equal(untouched.expenses.copart.winningBidPrice, 5000);

  // An expenses edit replaces the whole object and recomputes.
  const edited = await service.updateCarService(
    "665f1c2e8f1b2c0012345678",
    {
      expenses: {
        copart: { winningBidPrice: 6000 },
        afghanistan: { customsDuty: 800 },
      },
    },
    { _id: "admin1", role: "superadmin" },
  );
  assert.equal(edited.expenses.usaTransport.oceanShippingFee, 0);
  assert.deepEqual(edited.expenseTotals, {
    totalCopart: 6000,
    totalUsaTransport: 0,
    totalAfghanistan: 800,
    totalOther: 0,
    totalEstimatedCost: 6800,
  });
});

// ── expense config service ───────────────────────────────────────────────────

const queryFor = (doc) => ({ lean: async () => doc });

test("effective defaults fall back to code defaults with no DB config", async () => {
  mock.method(ExpenseConfig, "findOne", () => queryFor(null));
  const config = await expenseConfigService.getEffectiveExpenseDefaults();
  assert.deepEqual(config.defaults, DEFAULT_EXPENSES);
  assert.deepEqual(config.buyerFeeRule, BUYER_FEE_RULE);
});

test("effective defaults merge a partial DB config over code defaults", async () => {
  mock.method(ExpenseConfig, "findOne", () =>
    queryFor({
      defaults: { copart: { gateFee: 75 }, usaTransport: {} },
      buyerFeeRule: { percentage: 12 },
    }),
  );
  const config = await expenseConfigService.getEffectiveExpenseDefaults();
  assert.equal(config.defaults.copart.gateFee, 75);
  assert.equal(config.defaults.copart.buyerFee, 0); // code fallback
  assert.equal(config.buyerFeeRule.percentage, 12);
  assert.equal(config.buyerFeeRule.minAmount, 25); // code fallback
});

test("upsert writes only the fields actually sent", async () => {
  let capturedFilter;
  let capturedUpdate;
  mock.method(ExpenseConfig, "findOneAndUpdate", (filter, update) => {
    capturedFilter = filter;
    capturedUpdate = update;
    return queryFor({
      defaults: {
        ...DEFAULT_EXPENSES,
        copart: { ...DEFAULT_EXPENSES.copart, gateFee: 75 },
      },
      buyerFeeRule: BUYER_FEE_RULE,
    });
  });

  const config = await expenseConfigService.upsertExpenseConfig({
    defaults: { copart: { gateFee: 75 } },
  });
  assert.deepEqual(capturedFilter, { key: "default" });
  assert.deepEqual(capturedUpdate, {
    $set: { "defaults.copart.gateFee": 75 },
  });
  assert.equal(config.defaults.copart.gateFee, 75);
});

test("upsert with nothing to update is a 400", async () => {
  const err = await expenseConfigService
    .upsertExpenseConfig({})
    .catch((e) => e);
  assert.equal(err.statusCode, 400);
});

// ── new USA fields: titleType / engineType / interiorColor / address ────────

const newUsaFields = {
  titleType: "salvage",
  engineType: "2.5L 4",
  interiorColor: "Black",
  address: "1234 W Mockingbird Ln, Dallas, TX 75201",
};

test("car schema carries the four new USA fields and validates them", () => {
  for (const path of ["titleType", "engineType", "interiorColor", "address"]) {
    assert.ok(Car.schema.path(path), `missing schema path ${path}`);
  }
  const bad = new Car({
    ...baseCreateBody,
    titleType: "bogus",
    engineType: "x".repeat(121),
    interiorColor: "x".repeat(121),
    address: "x".repeat(201),
  });
  const errors = bad.validateSync()?.errors ?? {};
  assert.match(errors.titleType.message, /one of: clean, salvage, rebuilt/);
  assert.match(errors.engineType.message, /120 characters/);
  assert.match(errors.interiorColor.message, /120 characters/);
  assert.match(errors.address.message, /200 characters/);
  // Every enum value is accepted.
  for (const titleType of [
    "clean",
    "salvage",
    "rebuilt",
    "junk",
    "parts_only",
  ]) {
    const ok = new Car({ ...baseCreateBody, titleType });
    assert.equal(ok.validateSync(), undefined, titleType);
  }
});

test("create validation accepts the four new USA fields", async () => {
  const body = await runValidation(validators.validateCreateCar, {
    ...baseCreateBody,
    ...newUsaFields,
  });
  assert.equal(body.titleType, "salvage");
  assert.equal(body.engineType, "2.5L 4");
  assert.equal(body.interiorColor, "Black");
  assert.equal(body.address, "1234 W Mockingbird Ln, Dallas, TX 75201");
});

test("create validation rejects an invalid titleType and over-long new fields", async () => {
  const expect400 = async (patch) => {
    const err = await runValidation(validators.validateCreateCar, {
      ...baseCreateBody,
      ...patch,
    }).catch((e) => e);
    assert.equal(err.statusCode, 400, JSON.stringify(patch));
  };
  await expect400({ titleType: "bogus" });
  await expect400({ titleType: "clean title" });
  await expect400({ engineType: "x".repeat(121) });
  await expect400({ interiorColor: "x".repeat(121) });
  await expect400({ address: "x".repeat(201) });
});

test("update validation accepts the new USA fields and clears them with an empty string", async () => {
  const body = await runValidation(validators.validateUpdateCar, {
    titleType: "",
    engineType: "",
    interiorColor: "",
    address: "",
  });
  assert.equal(body.titleType, "");
  assert.equal(body.engineType, "");
  assert.equal(body.interiorColor, "");
  assert.equal(body.address, "");
});

test("create saves the four new USA fields and leaves totals untouched", async () => {
  mock.method(imagekit, "upload", async (_, i) => ({
    url: `https://ik.imagekit.io/t/${Math.random()}.jpg`,
    fileId: `id_${Math.random()}`,
  }));
  let created;
  mockRegistrationCounter();
  mock.method(Car, "create", async (doc) => {
    created = doc;
    return { ...doc, _id: "c2" };
  });

  await service.createCarService(
    { ...baseCreateBody, ...newUsaFields },
    fakeFiles(5),
    "admin1",
  );

  assert.equal(created.titleType, "salvage");
  assert.equal(created.engineType, "2.5L 4");
  assert.equal(created.interiorColor, "Black");
  assert.equal(created.address, "1234 W Mockingbird Ln, Dallas, TX 75201");
  // No expenses were sent, so the totals stay at zero   the new fields
  // do not disturb the totals rule or the price.
  assert.deepEqual(created.expenseTotals, {
    totalCopart: 0,
    totalUsaTransport: 0,
    totalAfghanistan: 0,
    totalOther: 0,
    totalEstimatedCost: 0,
  });
  assert.equal(created.price, 15000);
});

test("update edits the four new USA fields and clears them with an empty string", async () => {
  const doc = new Car({ ...baseCreateBody, ...newUsaFields });
  doc.save = async () => {
    await doc.validate();
    return doc;
  };
  mock.method(Car, "findById", async () => doc);
  const admin = { _id: "admin1", role: "superadmin" };
  const id = "665f1c2e8f1b2c0012345678";

  const edited = await service.updateCarService(
    id,
    {
      titleType: "rebuilt",
      engineType: "3.5L V6",
      interiorColor: "Beige",
      address: "5000 E 7th St, Dallas, TX 75201",
    },
    admin,
  );
  assert.equal(edited.titleType, "rebuilt");
  assert.equal(edited.engineType, "3.5L V6");
  assert.equal(edited.interiorColor, "Beige");
  assert.equal(edited.address, "5000 E 7th St, Dallas, TX 75201");
  // Totals are untouched by a fields-only edit (no expenses stored).
  assert.equal(edited.expenseTotals.totalEstimatedCost, 0);

  const cleared = await service.updateCarService(
    id,
    { titleType: "", engineType: "", interiorColor: "", address: "" },
    admin,
  );
  assert.equal(cleared.titleType, undefined);
  assert.equal(cleared.engineType, undefined);
  assert.equal(cleared.interiorColor, undefined);
  assert.equal(cleared.address, undefined);
});

test("USA public list returns the four new fields on its cars", async () => {
  const docs = [
    {
      _id: "691a2b3c4d5e6f7890ab0021",
      title: "USA Toyota",
      brand: "Toyota",
      model: "Camry",
      year: 2021,
      province: LOCATION_USA_AUCTION,
      saleTime: new Date("2026-11-24T17:00:00Z"),
      ...newUsaFields,
      isHidden: false,
      featured: false,
      isSold: false,
      createdAt: new Date("2026-01-01T00:00:00Z"),
    },
  ];
  installCatalogMocks(docs);
  const usa = await service.filterCarsService({
    page: 1,
    limit: 10,
    province: LOCATION_USA_AUCTION,
  });
  assert.equal(usa.cars.length, 1);
  assert.equal(usa.cars[0].titleType, "salvage");
  assert.equal(usa.cars[0].engineType, "2.5L 4");
  assert.equal(usa.cars[0].interiorColor, "Black");
  assert.equal(usa.cars[0].address, "1234 W Mockingbird Ln, Dallas, TX 75201");
});

// ── auctionProvider (fifth USA field) + hidden-fields case ───────────────────

test("car schema carries auctionProvider and validates its enum", () => {
  assert.ok(
    Car.schema.path("auctionProvider"),
    "missing schema path auctionProvider",
  );
  const bad = new Car({ ...baseCreateBody, auctionProvider: "ebay" });
  const errors = bad.validateSync()?.errors ?? {};
  assert.match(errors.auctionProvider.message, /one of: copart, iaai, other/);
  // Every enum value is accepted.
  for (const provider of ["copart", "iaai", "other"]) {
    const ok = new Car({ ...baseCreateBody, auctionProvider: provider });
    assert.equal(ok.validateSync(), undefined, provider);
  }
});

test("create validation accepts auctionProvider and rejects an invalid value", async () => {
  const body = await runValidation(validators.validateCreateCar, {
    ...baseCreateBody,
    auctionProvider: "iaai",
  });
  assert.equal(body.auctionProvider, "iaai");
  const err = await runValidation(validators.validateCreateCar, {
    ...baseCreateBody,
    auctionProvider: "ebay",
  }).catch((e) => e);
  assert.equal(err.statusCode, 400);
});

test("update validation accepts auctionProvider and clears it with an empty string", async () => {
  const body = await runValidation(validators.validateUpdateCar, {
    auctionProvider: "copart",
  });
  assert.equal(body.auctionProvider, "copart");
  const cleared = await runValidation(validators.validateUpdateCar, {
    auctionProvider: "",
  });
  assert.equal(cleared.auctionProvider, "");
});

// Hidden-fields case: the USA form hides condition, engineCC, importedDate
// and currency, and the price auto-fill sends 0 when the expense total is 0.
// None of those needs a backend change   price is required but min 0, and
// the other four are optional in both the Joi create schema and the model.
test("USA create with price 0 and no hidden fields passes validation", async () => {
  const body = await runValidation(validators.validateCreateCar, {
    title: "2021 Toyota Camry",
    brand: "Toyota",
    model: "Camry",
    year: 2021,
    price: 0,
    province: LOCATION_USA_AUCTION,
    expenses: { copart: { winningBidPrice: 0 } },
  });
  assert.equal(body.price, 0);
  assert.equal("condition" in body, false);
  assert.equal("engineCC" in body, false);
  assert.equal("importedDate" in body, false);
  assert.equal("currency" in body, false);
});

test("model accepts a USA car with price 0 and no hidden fields", () => {
  const car = new Car({
    title: "2021 Toyota Camry",
    brand: "Toyota",
    model: "Camry",
    year: 2021,
    price: 0,
    province: LOCATION_USA_AUCTION,
  });
  assert.equal(car.validateSync(), undefined);
});

test("create saves a USA car with price 0, no hidden fields, and auctionProvider", async () => {
  mock.method(imagekit, "upload", async () => ({
    url: `https://ik.imagekit.io/t/${Math.random()}.jpg`,
    fileId: `id_${Math.random()}`,
  }));
  let created;
  mockRegistrationCounter();
  mock.method(Car, "create", async (doc) => {
    created = doc;
    return { ...doc, _id: "c3" };
  });

  await service.createCarService(
    {
      title: "2021 Toyota Camry",
      brand: "Toyota",
      model: "Camry",
      year: 2021,
      price: 0,
      province: LOCATION_USA_AUCTION,
      auctionProvider: "copart",
      expenses: {},
    },
    fakeFiles(5),
    "admin1",
  );

  assert.equal(created.price, 0);
  assert.equal(created.auctionProvider, "copart");
  assert.equal("condition" in created, false);
  assert.equal("engineCC" in created, false);
  assert.equal("importedDate" in created, false);
  assert.equal("currency" in created, false);
  // All-zero expenses stay at zero   the new field does not disturb totals.
  assert.deepEqual(created.expenseTotals, {
    totalCopart: 0,
    totalUsaTransport: 0,
    totalAfghanistan: 0,
    totalOther: 0,
    totalEstimatedCost: 0,
  });
});

test("update edits auctionProvider and clears it with an empty string", async () => {
  const doc = new Car({ ...baseCreateBody, auctionProvider: "copart" });
  doc.save = async () => {
    await doc.validate();
    return doc;
  };
  mock.method(Car, "findById", async () => doc);
  const admin = { _id: "admin1", role: "superadmin" };
  const id = "665f1c2e8f1b2c0012345678";

  const edited = await service.updateCarService(
    id,
    { auctionProvider: "iaai" },
    admin,
  );
  assert.equal(edited.auctionProvider, "iaai");

  const cleared = await service.updateCarService(
    id,
    { auctionProvider: "" },
    admin,
  );
  assert.equal(cleared.auctionProvider, undefined);
});

test("USA public list projection includes auctionProvider", async () => {
  const docs = [
    {
      _id: "691a2b3c4d5e6f7890ab0022",
      title: "USA Toyota",
      brand: "Toyota",
      model: "Camry",
      year: 2021,
      province: LOCATION_USA_AUCTION,
      auctionProvider: "iaai",
      isHidden: false,
      featured: false,
      isSold: false,
      createdAt: new Date("2026-01-01T00:00:00Z"),
    },
  ];
  // Same query-chain shape as installCatalogMocks, but the select() records
  // the projection string so the test proves the field is actually selected.
  let capturedProjection = null;
  mock.method(Car, "find", (filter) => {
    const q = {
      _limit: null,
      select(projection) {
        capturedProjection = projection;
        return q;
      },
      sort() {
        return q;
      },
      skip() {
        return q;
      },
      limit(n) {
        q._limit = n;
        return q;
      },
      async lean() {
        const out = docs.filter((d) => matchesFilter(d, filter));
        const lim = q._limit ?? out.length;
        return out.slice(0, lim);
      },
    };
    return q;
  });
  mock.method(
    Car,
    "countDocuments",
    async (filter) => docs.filter((d) => matchesFilter(d, filter)).length,
  );

  const usa = await service.filterCarsService({
    page: 1,
    limit: 10,
    province: LOCATION_USA_AUCTION,
  });
  assert.equal(usa.cars.length, 1);
  assert.equal(usa.cars[0].auctionProvider, "iaai");
  assert.match(capturedProjection, /(^|\s)auctionProvider(\s|$)/);
});

test("a normal (non-USA) car still requires price", async () => {
  const err = await runValidation(validators.validateCreateCar, {
    title: "2015 Toyota Corolla",
    brand: "Toyota",
    model: "Corolla",
    year: 2015,
    province: "Herat",
  }).catch((e) => e);
  assert.equal(err.statusCode, 400);
});
