import { test } from "node:test";
import assert from "node:assert/strict";
import { safeSellerReturnPath } from "../src/shared/utils/authReturnPath.js";

test("post-sign-in return path accepts only internal seller pages", () => {
  // Legitimate intended pages survive, query included.
  assert.equal(safeSellerReturnPath("/seller/dashboard"), "/seller/dashboard");
  assert.equal(
    safeSellerReturnPath("/seller/listings?tab=draft"),
    "/seller/listings?tab=draft",
  );
  assert.equal(safeSellerReturnPath("/seller"), "/seller/dashboard");

  // Open-redirect and loop attempts are rejected.
  for (const bad of [
    "https://evil.example/seller/dashboard",
    "//evil.example/seller/dashboard",
    "/\\evil.example",
    "/seller/%2e%2e/admin/dashboard",
    "/admin/dashboard",
    "/seller/login",
    "/seller/register",
    "/seller/forgot-password",
    "/seller/google/complete",
    "seller/dashboard",
    "",
    null,
    undefined,
    42,
  ]) {
    assert.equal(safeSellerReturnPath(bad), null, String(bad));
  }
});
