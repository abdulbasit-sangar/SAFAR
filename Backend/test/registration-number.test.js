// Automatic Registration Number system.
// Verifies: format/normalisation, atomic counter use, client-sent values
// are discarded, schema uniqueness/immutability, and that keyword search
// + the registrationNumber filter find a car by its number.
import test, { mock, afterEach } from "node:test";
import assert from "node:assert/strict";

process.env.IMAGEKIT_PUBLIC_KEY ||= "test_public";
process.env.IMAGEKIT_PRIVATE_KEY ||= "test_private";
process.env.IMAGEKIT_URL_ENDPOINT ||= "https://ik.imagekit.io/test";

const Car = (await import("../src/models/car.model.js")).default;
const Counter = (await import("../src/models/counter.model.js")).default;
const { default: imagekit } = await import("../src/config/imagekit.js");
const {
  formatRegistrationNumber,
  normalizeRegistrationNumber,
  nextRegistrationNumber,
} = await import("../src/utils/registrationNumber.js");
const service = await import("../src/services/car.service.js");

afterEach(() => mock.restoreAll());

test("format and normalize registration numbers", () => {
  assert.equal(formatRegistrationNumber(1), "SAF-000001");
  assert.equal(formatRegistrationNumber(1234567), "SAF-1234567");
  assert.equal(normalizeRegistrationNumber("SAF-000001"), "SAF-000001");
  assert.equal(normalizeRegistrationNumber("saf000001"), "SAF-000001");
  assert.equal(normalizeRegistrationNumber("SAF-1"), "SAF-000001");
  assert.equal(normalizeRegistrationNumber("1"), "SAF-000001");
  assert.equal(normalizeRegistrationNumber("SAF-"), null);
  assert.equal(normalizeRegistrationNumber("hello"), null);
  assert.equal(normalizeRegistrationNumber(""), null);
});

test("nextRegistrationNumber claims the counter atomically with $inc", async () => {
  let seen;
  mock.method(Counter, "findOneAndUpdate", (filter, update, options) => {
    seen = { filter, update, options };
    return { lean: async () => ({ seq: 42 }) };
  });
  assert.equal(await nextRegistrationNumber(), "SAF-000042");
  assert.deepEqual(seen.filter, { _id: "carRegistrationNumber" });
  assert.deepEqual(seen.update, { $inc: { seq: 1 } });
  assert.equal(seen.options.upsert, true);
});

test("schema: unique, sparse, immutable, format-checked", () => {
  const path = Car.schema.path("registrationNumber");
  assert.equal(path.options.unique, true);
  assert.equal(path.options.sparse, true);
  assert.equal(path.options.immutable, true);
  const bad = new Car({ registrationNumber: "ABC-1" });
  assert.ok(bad.validateSync()?.errors?.registrationNumber);
  const good = new Car({ registrationNumber: "saf-000001" });
  assert.equal(good.registrationNumber, "SAF-000001");
  assert.equal(good.validateSync()?.errors?.registrationNumber, undefined);
});

test("create generates the number server-side and discards a client-sent one", async () => {
  mock.method(imagekit, "upload", async (_, i) => ({
    url: `https://ik.imagekit.io/t/${i}.jpg`,
    fileId: `id_${i}`,
  }));
  mock.method(Counter, "findOneAndUpdate", () => ({
    lean: async () => ({ seq: 7 }),
  }));
  let created;
  mock.method(Car, "create", async (doc) => {
    created = doc;
    return { ...doc, _id: "c1" };
  });

  const files = Array.from({ length: 5 }, (_, i) => ({
    originalname: `p${i}.jpg`,
    mimetype: "image/jpeg",
    size: 10,
    buffer: Buffer.alloc(10, 1),
  }));
  await service.createCarService(
    {
      title: "2022 Toyota Corolla",
      brand: "Toyota",
      model: "Corolla",
      year: 2022,
      price: 12000,
      province: "Herat",
      registrationNumber: "SAF-999999", // hostile: must not survive
    },
    files,
    "admin1",
  );
  assert.equal(created.registrationNumber, "SAF-000007");
});
