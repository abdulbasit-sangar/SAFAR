import test from "node:test";
import assert from "node:assert/strict";
import {
  FORM_KEYS,
  carToForm,
  buildUpdatePayload,
} from "./listingFormModel.js";

const car = {
  _id: "1",
  title: "2020 Toyota Corolla",
  brand: "Toyota",
  model: "Corolla",
  year: 2020,
  price: 12000,
  currency: "USD",
  province: "Kabul",
  mileage: 50000,
  mileageUnit: "km",
  condition: "Used",
  color: "White",
  description: "Clean",
  importedDate: "2021-03-05T00:00:00.000Z",
  features: ["ABS", "Bluetooth"],
  images: [{ url: "u", public_id: "p" }],
  isHidden: true,
};

const usaCar = {
  ...car,
  province: "USA Auction Cars",
  saleTime: "2026-11-24T17:00:00.000Z",
  lotNumber: "12345678",
  directLink: "https://www.copart.com/lot/12345678",
  expenses: {
    copart: { winningBidPrice: 5000, buyerFee: 500, virtualBidFee: 0, gateFee: 0, environmentalFee: 0, titleMailingFee: 0 },
    usaTransport: { inlandTransportation: 300, loadingFee: 0, exportDocumentationFee: 0, portHandlingFee: 0, oceanShippingFee: 1200, marineInsurance: 0 },
    afghanistan: { destinationPortCharges: 0, transitTransportation: 0, customsDuty: 800, customsClearanceFee: 0, transportationWithinAfghanistan: 0 },
    other: { otherExpenses: 100 },
    expenseNotes: "Paid in cash",
  },
};

test("carToForm prefills every editable field as form strings", () => {
  const form = carToForm(car);
  assert.equal(form.year, "2020");
  assert.equal(form.price, "12000");
  assert.equal(form.importedDate, "2021-03-05");
  assert.deepEqual(form.features, ["ABS", "Bluetooth"]);
  for (const key of FORM_KEYS) assert.equal(typeof form[key], "string");
});

test("carToForm tolerates older listings with missing optional values", () => {
  const form = carToForm({ title: "Old", brand: "Toyota", model: "X" });
  assert.equal(form.color, "");
  assert.equal(form.currency, "USD");
  assert.equal(form.mileageUnit, "km");
  assert.deepEqual(form.features, []);
  assert.equal(form.saleTime, "");
  assert.equal(form.lotNumber, "");
  assert.equal(form.directLink, "");
  assert.equal(form.expenses.copart.winningBidPrice, 0);
  assert.equal(form.expenses.expenseNotes, "");
});

test("carToForm converts a stored UTC sale time to Kabul wall time and deep-copies expenses", () => {
  const form = carToForm(usaCar);
  assert.equal(form.saleTime, "2026-11-24T21:30");
  assert.equal(form.lotNumber, "12345678");
  assert.equal(form.directLink, "https://www.copart.com/lot/12345678");
  assert.equal(form.expenses.copart.winningBidPrice, 5000);
  assert.equal(form.expenses.usaTransport.oceanShippingFee, 1200);
  assert.equal(form.expenses.expenseNotes, "Paid in cash");
  // Mutating the form must never mutate the loaded car.
  form.expenses.copart.winningBidPrice = 1;
  assert.equal(usaCar.expenses.copart.winningBidPrice, 5000);
});

test("an untouched USA form produces an empty payload", () => {
  const original = carToForm(usaCar);
  assert.deepEqual(buildUpdatePayload({ ...original }, original), {});
});

test("changing saleTime sends the UTC ISO string, not wall time", () => {
  const original = carToForm(usaCar);
  const payload = buildUpdatePayload(
    { ...original, saleTime: "2026-11-25T10:00" },
    original,
  );
  assert.deepEqual(payload, { saleTime: "2026-11-25T05:30:00.000Z" });
});

test("clearing lotNumber and directLink sends empty strings", () => {
  const original = carToForm(usaCar);
  const payload = buildUpdatePayload(
    { ...original, lotNumber: "", directLink: "" },
    original,
  );
  assert.deepEqual(payload, { lotNumber: "", directLink: "" });
});

test("expenses are sent whole when any amount changes, and omitted when unchanged", () => {
  const original = carToForm(usaCar);
  const changed = {
    ...original,
    expenses: {
      ...original.expenses,
      copart: { ...original.expenses.copart, gateFee: 75 },
    },
  };
  const payload = buildUpdatePayload(changed, original);
  assert.equal(payload.expenses.copart.gateFee, 75);
  assert.equal(payload.expenses.copart.winningBidPrice, 5000);
  assert.equal(payload.expenses.other.otherExpenses, 100);
  assert.equal(Object.keys(payload).length, 1);

  // Same amounts in a different shape (strings, missing zeros) = no diff.
  const same = {
    ...original,
    expenses: {
      copart: { winningBidPrice: "5000", buyerFee: "500" },
      usaTransport: { inlandTransportation: 300, oceanShippingFee: 1200 },
      afghanistan: { customsDuty: 800 },
      other: { otherExpenses: 100 },
      expenseNotes: "Paid in cash",
    },
  };
  assert.deepEqual(buildUpdatePayload(same, original), {});
});

test("an untouched form produces an empty payload", () => {
  const original = carToForm(car);
  assert.deepEqual(buildUpdatePayload({ ...original }, original), {});
});

test("only changed fields are sent; images and status are never part of the form", () => {
  const original = carToForm(car);
  const payload = buildUpdatePayload(
    { ...original, price: "13000", title: "  New title  " },
    original,
  );
  assert.deepEqual(payload, { price: "13000", title: "New title" });
  assert.equal("images" in carToForm(car), false);
  assert.equal("isHidden" in carToForm(car), false);
});

test("clearing an optional field sends an empty string; non-clearable blanks are skipped", () => {
  const original = carToForm(car);
  const payload = buildUpdatePayload(
    { ...original, color: "", condition: "" },
    original,
  );
  assert.deepEqual(payload, { color: "" });
});

test("features are compared as a set and sent whole when they change", () => {
  const original = carToForm(car);
  assert.deepEqual(
    buildUpdatePayload({ ...original, features: ["Bluetooth", "ABS"] }, original),
    {},
  );
  assert.deepEqual(
    buildUpdatePayload({ ...original, features: ["ABS"] }, original),
    { features: ["ABS"] },
  );
  assert.deepEqual(
    buildUpdatePayload({ ...original, features: [] }, original),
    { features: [] },
  );
});
