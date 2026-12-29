import test from "node:test";
import assert from "node:assert/strict";

// Dummy IMAGEKIT_* env BEFORE any model/service import: imagekit.js
// constructs its client at import time and throws without keys. Static
// imports hoist above this assignment, so everything below is imported
// dynamically (same pattern as test/catalog-images.test.js).
process.env.IMAGEKIT_PUBLIC_KEY ||= "test_public";
process.env.IMAGEKIT_PRIVATE_KEY ||= "test_private";
process.env.IMAGEKIT_URL_ENDPOINT ||= "https://ik.imagekit.io/test";

const {
  sumLineCents,
  computeQuotationTotal,
  toDisplay,
  validateSafarFeeLines,
  canPlaceBid,
  vinLast4,
  hashAuctionRequest,
  assertNonNegativeIntegerCents,
} = await import("../src/utils/auctionMoney.js");
const {
  isPublicationTransitionAllowed,
  isRequestTransitionAllowed,
  validateAuctionRequestCreate,
  validateQuotationCreate,
} = await import("../src/validators/auction.validator.js");
const { toPublicVehicle } = await import("../src/services/auction.service.js");
const { getSafarServiceFee } =
  await import("../src/constants/auction.constants.js");
const AuctionVehicle = (await import("../src/models/auctionVehicle.model.js"))
  .default;
const AuctionRequest = (await import("../src/models/auctionRequest.model.js"))
  .default;
const AuctionQuotation = (
  await import("../src/models/auctionQuotation.model.js")
).default;
const AuctionBidRecord = (
  await import("../src/models/auctionBidRecord.model.js")
).default;
const AuctionShipment = (await import("../src/models/auctionShipment.model.js"))
  .default;

test("money: integer-cent sums are exact (no float rounding)", () => {
  // 0.1 + 0.2 in floats is 0.30000000000000004   in integer cents it is exact.
  assert.equal(sumLineCents([{ amountCents: 10 }, { amountCents: 20 }]), 30);
  assert.equal(
    computeQuotationTotal([
      { amountCents: 123456 },
      { amountCents: 20000 },
      { amountCents: 999 },
    ]),
    144455,
  );
  assert.equal(sumLineCents([]), 0);
  assert.throws(
    () => sumLineCents([{ amountCents: 10.5 }]),
    /non-negative integer/,
  );
  assert.throws(
    () => sumLineCents([{ amountCents: -1 }]),
    /non-negative integer/,
  );
  assert.throws(
    () => sumLineCents([{ amountCents: "100" }]),
    /non-negative integer/,
  );
});

test("money: toDisplay uses integer division only", () => {
  assert.equal(toDisplay(0), "0.00");
  assert.equal(toDisplay(20000), "200.00");
  assert.equal(toDisplay(123456), "1234.56");
  assert.equal(toDisplay(5), "0.05");
  assert.throws(() => toDisplay(1.5), /non-negative integer/);
  assert.equal(assertNonNegativeIntegerCents(0), 0);
});

test("money: SAFAR fee defaults to USD 200 (20000 cents) and fee lines must match it", () => {
  const fee = getSafarServiceFee();
  assert.equal(fee.amountCents, 20000);
  assert.equal(fee.currency, "USD");
  assert.ok(fee.policyVersion);
  assert.doesNotThrow(() =>
    validateSafarFeeLines([
      { category: "safar_service_fee", amountCents: 20000 },
    ]),
  );
  assert.doesNotThrow(() =>
    validateSafarFeeLines([{ category: "vehicle_price", amountCents: 1 }]),
  );
  assert.throws(
    () =>
      validateSafarFeeLines([
        { category: "safar_service_fee", amountCents: 19999 },
      ]),
    /must equal the configured fee/,
  );
});

test("bids: only an approved, unexpired quotation within the max allows a bid", () => {
  const base = {
    quotationStatus: "approved",
    validUntil: null,
    bidCents: 500000,
    approvedMaxBidCents: 500000,
  };
  assert.deepEqual(canPlaceBid(base), { ok: true });
  assert.equal(
    canPlaceBid({ ...base, bidCents: 500001 }).reason,
    "bid_exceeds_approved_max",
  );
  assert.equal(
    canPlaceBid({ ...base, quotationStatus: "sent" }).reason,
    "quotation_not_approved",
  );
  assert.equal(
    canPlaceBid({ ...base, quotationStatus: "superseded" }).reason,
    "quotation_not_approved",
  );
  assert.equal(
    canPlaceBid({ ...base, validUntil: new Date(Date.now() - 1000) }).reason,
    "quotation_expired",
  );
  assert.equal(
    canPlaceBid({ ...base, bidCents: -5 }).reason,
    "invalid_bid_amount",
  );
});

test("transitions: publication and request machines accept only listed moves", () => {
  assert.equal(isPublicationTransitionAllowed("draft", "published"), true);
  assert.equal(isPublicationTransitionAllowed("published", "hidden"), true);
  assert.equal(isPublicationTransitionAllowed("archived", "published"), false);
  assert.equal(isPublicationTransitionAllowed("published", "draft"), false);
  assert.equal(isRequestTransitionAllowed("submitted", "under_review"), true);
  assert.equal(
    isRequestTransitionAllowed("submitted", "approved_by_customer"),
    false,
  );
  assert.equal(
    isRequestTransitionAllowed("approved_by_customer", "submitted"),
    false,
  );
  assert.equal(isRequestTransitionAllowed("rejected", "under_review"), false);
  assert.equal(
    isRequestTransitionAllowed(
      "awaiting_customer_approval",
      "approved_by_customer",
    ),
    true,
  );
  assert.equal(
    isRequestTransitionAllowed("expired", "quotation_in_preparation"),
    true,
  );
});

test("public projection: full VIN, admin notes, createdBy and history never leak", () => {
  const pub = toPublicVehicle({
    _id: "x",
    make: "Toyota",
    vin: "JTDBR32E642012345",
    adminNotes: "secret",
    createdBy: "admin-id",
    history: [{ field: "x" }],
    sourceUrl: "https://www.copart.com/lot/123",
  });
  assert.equal(pub.vin, undefined);
  assert.equal(pub.vinLast4, "2345");
  assert.equal(pub.adminNotes, undefined);
  assert.equal(pub.createdBy, undefined);
  assert.equal(pub.history, undefined);
  assert.equal(pub.sourceUrl, "https://www.copart.com/lot/123");
  assert.equal(pub.make, "Toyota");
  // Non-http(s) source URLs are never shown publicly.
  assert.equal(
    toPublicVehicle({ sourceUrl: "javascript:alert(1)" }).sourceUrl,
    null,
  );
  assert.equal(
    toPublicVehicle({ sourceUrl: "ftp://example.com/x" }).sourceUrl,
    null,
  );
  assert.equal(toPublicVehicle({}).vinLast4, null);
});

test("request hash is stable and order-independent", () => {
  const a = hashAuctionRequest({
    phone: "+93700123456",
    vehicle: "v1",
    b: 2,
    a: 1,
  });
  const b = hashAuctionRequest({
    a: 1,
    b: 2,
    vehicle: "v1",
    phone: "+93700123456",
  });
  assert.equal(a, b);
  assert.notEqual(
    a,
    hashAuctionRequest({ phone: "+93700123457", vehicle: "v1" }),
  );
});

test("validators: guest request requires all three acknowledgements", () => {
  const good = {
    customerName: "Ahmad",
    phone: "+93700123456",
    acknowledgements: {
      estimateUnderstood: true,
      noBidOnSubmit: true,
      contactConsent: true,
    },
  };
  const run = (body) => {
    let err = null;
    const next = (e) => {
      err = e;
    };
    validateAuctionRequestCreate({ body }, {}, next);
    return err;
  };
  assert.equal(run(good), undefined);
  const missingAck = run({
    ...good,
    acknowledgements: {
      estimateUnderstood: true,
      noBidOnSubmit: false,
      contactConsent: true,
    },
  });
  assert.equal(missingAck.statusCode, 400);
  assert.equal(run({ ...good, phone: "not-a-phone" }).statusCode, 400);
  assert.equal(run({ ...good, customerName: "" }).statusCode, 400);
});

test("validators: quotation requires lines, a max bid, and integer cents", () => {
  const run = (body) => {
    let err = null;
    validateQuotationCreate({ body }, {}, (e) => {
      err = e;
    });
    return err;
  };
  assert.equal(
    run({
      lines: [
        { category: "vehicle_price", description: "Car", amountCents: 100 },
      ],
      maxBidCents: 100,
    }),
    undefined,
  );
  assert.equal(run({ lines: [], maxBidCents: 100 }).statusCode, 400);
  assert.equal(
    run({
      lines: [
        { category: "vehicle_price", description: "Car", amountCents: 10.5 },
      ],
      maxBidCents: 100,
    }).statusCode,
    400,
  );
  assert.equal(
    run({
      lines: [{ category: "nope", description: "Car", amountCents: 100 }],
      maxBidCents: 100,
    }).statusCode,
    400,
  );
});

test("auction index inventory contains the expected compound indexes (no DB)", () => {
  const specKey = (spec) =>
    JSON.stringify(Object.entries(spec).sort(([a], [b]) => (a < b ? -1 : 1)));
  const has = (model, spec) =>
    model.schema.indexes().some(([s]) => specKey(s) === specKey(spec));
  assert.ok(
    has(AuctionVehicle, {
      publicationStatus: 1,
      auctionStatus: 1,
      auctionAt: 1,
    }),
  );
  assert.ok(has(AuctionVehicle, { provider: 1, lotNumber: 1 }));
  assert.ok(has(AuctionVehicle, { make: 1, model: 1, year: 1 }));
  assert.ok(has(AuctionVehicle, { createdBy: 1, createdAt: -1 }));
  assert.ok(has(AuctionVehicle, { "images.public_id": 1 }));
  assert.ok(has(AuctionRequest, { vehicle: 1, createdAt: -1 }));
  assert.ok(has(AuctionRequest, { status: 1, createdAt: -1 }));
  assert.ok(has(AuctionRequest, { phone: 1, vehicle: 1, createdAt: -1 }));
  assert.ok(has(AuctionQuotation, { request: 1, version: 1 }));
  assert.ok(has(AuctionQuotation, { status: 1, validUntil: 1 }));
  assert.ok(has(AuctionBidRecord, { request: 1, bidAt: -1 }));
  assert.ok(has(AuctionBidRecord, { vehicle: 1, bidAt: -1 }));
  assert.ok(has(AuctionShipment, { deliveryStatus: 1, createdAt: -1 }));
});

test("vin: pasted VINs with spaces/dashes normalize before validation", async () => {
  const { normalizeVin, normalizeVinField } =
    await import("../src/utils/vin.js");
  const { validateCreateAuctionVehicle } =
    await import("../src/validators/auction.validator.js");
  assert.equal(normalizeVin("1hg-cm82633a004352"), "1HGCM82633A004352");
  assert.equal(normalizeVin(" 1HG CM82633A004352 "), "1HGCM82633A004352");
  assert.equal(normalizeVin(""), "");
  assert.equal(normalizeVin(null), "");
  assert.equal(normalizeVin(undefined), "");

  // Full chain: middleware first, then the real create validator   a
  // dashed/spaced VIN must pass, a genuinely bad VIN must still fail.
  const run = (body) => {
    const req = { body: { ...body } };
    normalizeVinField(req, {}, () => {});
    let err;
    validateCreateAuctionVehicle(req, {}, (e) => {
      err = e;
    });
    return err;
  };
  const base = { make: "Toyota", model: "Camry", year: 2024 };
  assert.equal(run({ ...base, vin: "1HG-CM82633A004352" }), undefined);
  assert.equal(run({ ...base, vin: "1HG CM82633A004352" }), undefined);
  assert.equal(run({ ...base, vin: "" }), undefined);
  assert.equal(run({ ...base }), undefined);
  const bad = run({ ...base, vin: "ABC1" });
  assert.equal(bad?.statusCode, 400);
  assert.match(bad.errors.join(" "), /VIN must be 5–17/);
  const badLetter = run({ ...base, vin: "1HGCM82633A00I352" });
  assert.equal(badLetter?.statusCode, 400);
});
