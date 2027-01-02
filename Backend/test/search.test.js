// Public keyword search (searchCarsService).
//
// Verifies: every word must match somewhere (AND across words, OR across
// fields), city/colour/fuel/transmission/body type are searchable,
// Pashto/Dari synonyms map to the stored English values, sponsored cars
// are included, and hidden / USA Auction cars stay excluded.
//
// The Car model is replaced with a faithful in-memory collection that
// applies the real filter semantics of the query the service builds.

import test, { mock, afterEach } from "node:test";
import assert from "node:assert/strict";

process.env.IMAGEKIT_PUBLIC_KEY ||= "test_public";
process.env.IMAGEKIT_PRIVATE_KEY ||= "test_private";
process.env.IMAGEKIT_URL_ENDPOINT ||= "https://ik.imagekit.io/test";

const Car = (await import("../src/models/car.model.js")).default;
const { searchCarsService } = await import("../src/services/car.service.js");

afterEach(() => mock.restoreAll());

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
        if (op === "$in" && !arg.map(String).includes(String(val)))
          return false;
      }
    } else if (String(val) !== String(cond)) return false;
  }
  return true;
};

const docs = [
  {
    _id: "car1",
    title: "Clean family car",
    brand: "Toyota",
    model: "Corolla",
    year: 2022,
    province: "Herat",
    city: "Herat City",
    color: "White",
    fuelType: "Diesel",
    transmission: "Automatic",
    bodyType: "Sedan",
    vin: "JTDBR32E642019876",
    isHidden: false,
    featured: true, // sponsored   must still be findable by search
    createdAt: new Date("2026-01-04T00:00:00Z"),
  },
  {
    _id: "car2",
    title: "Toyota Camry",
    brand: "Toyota",
    model: "Camry",
    year: 2020,
    province: "Kabul",
    city: "Kabul",
    color: "Black",
    fuelType: "Petrol",
    transmission: "Manual",
    bodyType: "Sedan",
    vin: "4T1BF1FK8HU234567",
    isHidden: false,
    featured: false,
    createdAt: new Date("2026-01-03T00:00:00Z"),
  },
  {
    _id: "car3",
    title: "Hidden Toyota Corolla",
    brand: "Toyota",
    model: "Corolla",
    year: 2022,
    province: "Herat",
    city: "Herat City",
    color: "White",
    fuelType: "Diesel",
    transmission: "Automatic",
    bodyType: "Sedan",
    vin: "JTDBR32E642019999",
    isHidden: true,
    featured: false,
    createdAt: new Date("2026-01-02T00:00:00Z"),
  },
  {
    _id: "car4",
    title: "USA Toyota Corolla",
    brand: "Toyota",
    model: "Corolla",
    year: 2022,
    province: "USA Auction Cars",
    city: "",
    color: "White",
    fuelType: "Diesel",
    transmission: "Automatic",
    bodyType: "Sedan",
    vin: "JTDBR32E642018888",
    isHidden: false,
    featured: false,
    createdAt: new Date("2026-01-01T00:00:00Z"),
  },
  {
    _id: "car5",
    title: "Honda Accord Dubai",
    brand: "Honda",
    model: "Accord",
    year: 2021,
    province: "Dubai",
    city: "Dubai",
    color: "Silver",
    fuelType: "Petrol",
    transmission: "Automatic",
    bodyType: "Coupe",
    vin: "1HGCM82633B009352",
    isHidden: false,
    featured: false,
    createdAt: new Date("2026-01-05T00:00:00Z"),
  },
  {
    _id: "car6",
    title: "Honda Accord Herat",
    brand: "Honda",
    model: "Accord",
    year: 2021,
    province: "Afghanistan",
    city: "Herat",
    color: "Silver",
    fuelType: "Petrol",
    transmission: "Automatic",
    bodyType: "Coupe",
    vin: "1HGCM82633B009353",
    isHidden: false,
    featured: false,
    createdAt: new Date("2026-01-06T00:00:00Z"),
  },
  {
    _id: "car7",
    title: "Honda Accord On Way",
    brand: "Honda",
    model: "Accord",
    year: 2021,
    province: "From Dubai to Herat",
    city: "",
    color: "Silver",
    fuelType: "Petrol",
    transmission: "Automatic",
    bodyType: "Coupe",
    vin: "1HGCM82633B009354",
    isHidden: false,
    featured: false,
    createdAt: new Date("2026-01-07T00:00:00Z"),
  },
];

const installMocks = () => {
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
        out = [...out].sort((a, b) => b.createdAt - a.createdAt);
        const lim = q._limit ?? out.length;
        return out.slice(q._skip, q._skip + lim);
      },
    };
    return q;
  });
  mock.method(
    Car,
    "countDocuments",
    async (filter) => docs.filter((d) => matchesFilter(d, filter)).length,
  );
};

const searchIds = async (keyword) => {
  const res = await searchCarsService({ keyword, page: 1, limit: 10 });
  return res.cars.map((c) => c._id);
};

test("multi-word search matches each word in a different field", async () => {
  installMocks();
  assert.deepEqual(await searchIds("Toyota Corolla 2022 Herat"), ["car1"]);
  assert.deepEqual(await searchIds("corolla white diesel"), ["car1"]);
  // Every word must match: no car is both a Corolla and in Kabul.
  assert.deepEqual(await searchIds("Corolla Kabul"), []);
});

test("city, colour, fuel, transmission and body type are searchable", async () => {
  installMocks();
  assert.deepEqual(await searchIds("Kabul"), ["car2"]);
  assert.deepEqual(await searchIds("black"), ["car2"]);
  assert.deepEqual(await searchIds("petrol manual"), ["car2"]);
  assert.deepEqual(await searchIds("sedan"), ["car1", "car2"]);
});

test("Pashto and Dari synonyms match the stored English values", async () => {
  installMocks();
  assert.deepEqual(await searchIds("ډیزل"), ["car1"]); // Pashto: diesel
  assert.deepEqual(await searchIds("دیزل اتومات"), ["car1"]); // Dari: diesel automatic
  assert.deepEqual(await searchIds("سپین"), ["car1"]); // Pashto: white
  assert.deepEqual(await searchIds("سفید"), ["car1"]); // Dari: white
  assert.deepEqual(await searchIds("پطرول دستی"), ["car2"]); // Dari: petrol manual
});

test("sponsored cars are included; hidden and USA cars are not", async () => {
  installMocks();
  // car1 is featured/sponsored and is the only visible Corolla match.
  assert.deepEqual(await searchIds("Corolla"), ["car1"]);
  assert.deepEqual(await searchIds("Toyota"), ["car1", "car2"]);
});

test("partial, case-insensitive and VIN matching still work", async () => {
  installMocks();
  assert.deepEqual(await searchIds("coro"), ["car1"]);
  assert.deepEqual(await searchIds("TOYOTA CAMRY"), ["car2"]);
  assert.deepEqual(await searchIds("a004352"), []);
  assert.deepEqual(await searchIds("2019876"), ["car1"]);
});

test("regex characters in the keyword are treated literally", async () => {
  installMocks();
  assert.deepEqual(await searchIds("Toyota.*"), []);
  await assert.rejects(
    () => searchCarsService({ keyword: "   ", page: 1, limit: 10 }),
    /Search keyword is required/,
  );
});

test("category scope searches only inside the selected tab", async () => {
  installMocks();
  const scoped = async (keyword, category) =>
    (
      await searchCarsService({ keyword, category, page: 1, limit: 10 })
    ).cars.map((c) => c._id);
  assert.deepEqual(await scoped("Honda", "dubai"), ["car5"]);
  assert.deepEqual(await scoped("Honda", "imported"), ["car6"]);
  assert.deepEqual(await scoped("Honda", "on-the-way"), ["car7"]);
  assert.deepEqual(await scoped("Corolla", "usa-auction"), ["car4"]);
  assert.deepEqual(await scoped("Corolla", "dubai"), []);
  // All / unknown category keeps the original behaviour (no USA cars).
  assert.deepEqual(await scoped("Corolla", "all"), ["car1"]);
  assert.deepEqual(await scoped("Corolla", "nonsense"), ["car1"]);
});
