// Regression tests for the 2026-12-22 Render login failure:
// backend ran with NODE_ENV=development on a split-host HTTPS
// deployment, so CSRF/refresh cookies were SameSite=Lax and the
// browser never sent them on cross-site login POSTs. Cookie
// security must follow the deployment shape, not NODE_ENV alone.
import test from "node:test";
import assert from "node:assert/strict";

const { isSecureCookieContext, crossSiteCookieOptions } = await import(
  "../src/utils/cookieSecurity.js"
);
const { csrfProtection, issueCsrfToken, isValidSignedCsrfToken } =
  await import("../src/middlewares/csrf.middleware.js");
const { cookieOptionsFor } = await import("../src/utils/tokenUtils.js");

const withEnv = (env, fn) => {
  const saved = { ...process.env };
  Object.assign(process.env, env);
  for (const key of Object.keys(env)) {
    if (env[key] === undefined) delete process.env[key];
  }
  try {
    return fn();
  } finally {
    process.env = saved;
  }
};

const httpsReq = {
  method: "GET",
  path: "/api/admin/csrf",
  headers: { "x-forwarded-proto": "https" },
  cookies: {},
};

test("HTTPS FRONTEND_URL forces Secure+None even when NODE_ENV=development", () => {
  withEnv(
    { NODE_ENV: "development", FRONTEND_URL: "https://safar-baed.onrender.com" },
    () => {
      assert.equal(isSecureCookieContext({ headers: {} }), true);
      const csrf = crossSiteCookieOptions({ headers: {} }, { httpOnly: false });
      assert.equal(csrf.secure, true);
      assert.equal(csrf.sameSite, "None");
      const refresh = cookieOptionsFor({ headers: {} });
      assert.equal(refresh.secure, true);
      assert.equal(refresh.sameSite, "None");
      assert.equal(refresh.httpOnly, true);
    },
  );
});

test("forwarded HTTPS proto forces Secure+None", () => {
  withEnv({ NODE_ENV: "development", FRONTEND_URL: undefined }, () => {
    assert.equal(isSecureCookieContext(httpsReq), true);
  });
});

test("plain-HTTP local development keeps Lax and non-Secure", () => {
  withEnv(
    { NODE_ENV: "development", FRONTEND_URL: "http://localhost:5173" },
    () => {
      const opts = crossSiteCookieOptions(
        { headers: {}, protocol: "http" },
        { httpOnly: true },
      );
      assert.equal(opts.secure, false);
      assert.equal(opts.sameSite, "Lax");
    },
  );
});

test("csrf middleware issues None+Secure cookie on HTTPS deployment", () => {
  withEnv(
    { NODE_ENV: "development", FRONTEND_URL: "https://safar-baed.onrender.com" },
    () => {
      let issued;
      const res = {
        cookie: (name, value, options) => {
          issued = { name, value, options };
        },
      };
      const req = { ...httpsReq, cookies: {} };
      let nextErr = "not-called";
      csrfProtection(req, res, (err) => {
        nextErr = err;
      });
      assert.equal(nextErr, undefined);
      assert.equal(issued.name, "csrfToken");
      assert.equal(issued.options.sameSite, "None");
      assert.equal(issued.options.secure, true);
      assert.equal(req.csrfToken, issued.value);
    },
  );
});

test("CSRF still rejects header-only POST and accepts header+cookie", () => {
  withEnv(
    { NODE_ENV: "development", FRONTEND_URL: "https://safar-baed.onrender.com" },
    () => {
      const token = "a".repeat(64);
      const base = {
        method: "POST",
        path: "/api/admin/login",
        headers: { "x-forwarded-proto": "https", "x-csrf-token": token },
      };
      // Header without cookie: exactly what the browser sent when the
      // Lax cookie was withheld cross-site. Must stay rejected.
      let err;
      csrfProtection(
        { ...base, cookies: {} },
        { cookie: () => {} },
        (e) => {
          err = e;
        },
      );
      assert.equal(err?.statusCode, 403);

      let ok = "not-called";
      csrfProtection(
        { ...base, cookies: { csrfToken: token } },
        { cookie: () => {} },
        (e) => {
          ok = e;
        },
      );
      assert.equal(ok, undefined);
    },
  );
});

test("existing valid signed cookie is re-issued with None+Secure, same token", () => {
  withEnv(
    { NODE_ENV: "development", FRONTEND_URL: "https://safar-baed.onrender.com" },
    () => {
      const token = issueCsrfToken();
      let issued;
      csrfProtection(
        { ...httpsReq, cookies: { csrfToken: token } },
        {
          cookie: (name, value, options) => {
            issued = { name, value, options };
          },
        },
        () => {},
      );
      assert.equal(issued.value, token);
      assert.equal(issued.options.sameSite, "None");
      assert.equal(issued.options.secure, true);
    },
  );
});

test("legacy unsigned cookie is upgraded to a signed token", () => {
  withEnv(
    { NODE_ENV: "development", FRONTEND_URL: "https://safar-baed.onrender.com" },
    () => {
      let issued;
      csrfProtection(
        { ...httpsReq, cookies: { csrfToken: "b".repeat(64) } },
        {
          cookie: (name, value, options) => {
            issued = { name, value, options };
          },
        },
        () => {},
      );
      assert.equal(isValidSignedCsrfToken(issued.value), true);
      assert.equal(issued.options.sameSite, "None");
      assert.equal(issued.options.secure, true);
    },
  );
});

// The 2026-12-22 follow-up failure: cookie attributes were fixed
// (None+Secure live), yet login still 403'd because the browser
// blocked the third-party cookie entirely (phone/incognito), so
// the POST arrived header-only. A signed header token must pass
// without any cookie; forged/tampered/expired tokens must not.
test("signed header token passes without cookie; forged tokens rejected", () => {
  withEnv(
    { NODE_ENV: "development", FRONTEND_URL: "https://safar-baed.onrender.com" },
    () => {
      const post = (headerToken) => {
        let err = "not-called";
        csrfProtection(
          {
            method: "POST",
            path: "/api/admin/login",
            headers: {
              "x-forwarded-proto": "https",
              "x-csrf-token": headerToken,
            },
            cookies: {},
          },
          { cookie: () => {} },
          (e) => {
            err = e;
          },
        );
        return err;
      };

      const token = issueCsrfToken();
      assert.equal(post(token), undefined);

      const tampered = token.slice(0, -2) + "xx";
      assert.equal(post(tampered)?.statusCode, 403);
      assert.equal(post("v1.9999999999999.forged.signature")?.statusCode, 403);
      assert.equal(post(undefined)?.statusCode, 403);
      assert.equal(isValidSignedCsrfToken("a".repeat(64)), false);
    },
  );
});
