/*
 * Unit tests for the browser tools. Run with: node tests/core.test.js
 * These use only the standard library; no browser or DOM is required.
 */
"use strict";

var assert = require("assert");
var core = require("../docs/assets/core.js");

var passed = 0;
var failures = [];

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log("ok   " + name);
  } catch (error) {
    failures.push({ name: name, error: error });
    console.log("FAIL " + name);
  }
}

function labels(text) {
  return core.detect(text).map(function (finding) {
    return finding.label;
  });
}

function slice(text, finding) {
  return text.slice(finding.start, finding.end);
}

// ------------------------------------------------------------------ masklog
test("luhn accepts a valid card", function () {
  assert.strictEqual(core.luhn("4111 1111 1111 1111"), true);
});

test("luhn rejects an invalid card", function () {
  assert.strictEqual(core.luhn("4111 1111 1111 1112"), false);
});

test("detects an email and reports exact bounds", function () {
  var text = "login alice@example.com ok";
  var findings = core.detect(text);
  assert.deepStrictEqual(labels(text), ["EMAIL"]);
  assert.strictEqual(slice(text, findings[0]), "alice@example.com");
});

test("detects a credential value only, not the key name", function () {
  var text = "password=hunter2";
  var findings = core.detect(text);
  assert.deepStrictEqual(labels(text), ["CREDENTIAL"]);
  assert.strictEqual(slice(text, findings[0]), "hunter2");
});

test("accepts valid credit card numbers only", function () {
  assert.deepStrictEqual(labels("card 4111 1111 1111 1111 end"), ["CREDIT_CARD"]);
  assert.deepStrictEqual(labels("card 4111 1111 1111 1112 end"), []);
});

test("detects an AWS access key", function () {
  assert.deepStrictEqual(labels("key AKIAIOSFODNN7EXAMPLE here"), ["AWS_ACCESS_KEY"]);
});

test("detects a GitHub token", function () {
  var token = "ghp_" + "a".repeat(36);
  assert.deepStrictEqual(labels("token " + token), ["GITHUB_TOKEN"]);
});

test("detects a private key block", function () {
  var text = "-----BEGIN RSA PRIVATE KEY-----\nMIIabc\n-----END RSA PRIVATE KEY-----";
  assert.deepStrictEqual(labels(text), ["PRIVATE_KEY"]);
});

test("detects a phone number", function () {
  assert.deepStrictEqual(labels("call +1 415 555 2671 now"), ["PHONE"]);
});

test("finds multiple independent secrets", function () {
  var text = "user=alice@example.com ip=203.0.113.42";
  assert.deepStrictEqual(labels(text).sort(), ["EMAIL", "IPV4"]);
});

test("redact masks each finding and keeps surrounding text", function () {
  var text = "mail alice@example.com done";
  var output = core.redact(text, core.detect(text));
  assert.strictEqual(output, "mail [REDACTED:EMAIL] done");
  assert.ok(output.indexOf("alice@example.com") === -1);
});

test("redact on clean text is unchanged", function () {
  var text = "nothing to see";
  assert.strictEqual(core.redact(text, core.detect(text)), text);
});

test("findings never overlap", function () {
  var text = "a@b.co a@b.co a@b.co";
  var findings = core.detect(text);
  for (var i = 1; i < findings.length; i += 1) {
    assert.ok(findings[i].start >= findings[i - 1].end);
  }
});

test("report shows line, column and a masked preview", function () {
  var text = "first line\npassword=hunter2";
  var output = core.report(text, core.detect(text));
  assert.ok(/^2:10\s+CREDENTIAL\s+hu\*\*\*r2$/.test(output), output);
  assert.ok(output.indexOf("hunter2") === -1);
});

test("report explains when nothing is found", function () {
  assert.strictEqual(
    core.report("hello", []),
    "No secrets or personal data detected."
  );
  assert.strictEqual(core.report("", []), "");
});

test("summary counts findings by label", function () {
  var text = "a@b.co c@d.co password=hunter2";
  assert.strictEqual(
    core.summary(core.detect(text)),
    "3 finding(s): CREDENTIAL x1, EMAIL x2"
  );
  assert.strictEqual(core.summary([]), "");
});

// ---------------------------------------------------------------- linkclean
test("removes utm parameters and keeps the rest", function () {
  var result = core.cleanUrl("https://example.com/page?utm_source=x&a=1");
  assert.strictEqual(result.url, "https://example.com/page?a=1");
  assert.deepStrictEqual(result.changes, [{ kind: "tracking", name: "utm_source" }]);
});

test("removes several tracking parameters", function () {
  var result = core.cleanUrl("https://example.com/?utm_source=x&fbclid=y&gclid=z&q=hi");
  assert.strictEqual(result.url, "https://example.com/?q=hi");
  assert.strictEqual(result.changes.length, 3);
});

test("redacts a secret value without leaking it", function () {
  var result = core.cleanUrl("https://example.com/cb?token=abc123&x=1");
  assert.strictEqual(result.url, "https://example.com/cb?token=[REDACTED]&x=1");
  assert.ok(result.url.indexOf("abc123") === -1);
});

test("redacts a password in userinfo", function () {
  var result = core.cleanUrl("https://user:hunter2@example.com/private");
  assert.strictEqual(result.url, "https://user:REDACTED@example.com/private");
  assert.ok(result.url.indexOf("hunter2") === -1);
  assert.deepStrictEqual(result.changes, [{ kind: "userinfo", name: "password" }]);
});

test("keeps the fragment", function () {
  var result = core.cleanUrl("https://example.com/p?utm_source=x#section");
  assert.strictEqual(result.url, "https://example.com/p#section");
});

test("keep wins over removal and redaction", function () {
  var result = core.cleanUrl("https://example.com/?utm_source=x&token=abc", {
    keep: ["utm_source", "token"]
  });
  assert.strictEqual(result.url, "https://example.com/?utm_source=x&token=abc");
  assert.deepStrictEqual(result.changes, []);
});

test("can disable tracking removal", function () {
  var result = core.cleanUrl("https://example.com/?utm_source=x", {
    removeTracking: false
  });
  assert.ok(result.url.indexOf("utm_source=x") !== -1);
});

test("can disable secret redaction", function () {
  var result = core.cleanUrl("https://example.com/?token=abc", {
    redactSecrets: false
  });
  assert.ok(result.url.indexOf("token=abc") !== -1);
});

test("supports repeated parameters", function () {
  var result = core.cleanUrl("https://example.com/?a=1&a=2&utm_source=x");
  assert.strictEqual(result.url, "https://example.com/?a=1&a=2");
});

test("clean url reports no changes", function () {
  var result = core.cleanUrl("https://example.com/a?b=1");
  assert.strictEqual(result.url, "https://example.com/a?b=1");
  assert.strictEqual(result.changes.length, 0);
});

test("bare hosts are rejected so the UI can retry with a scheme", function () {
  assert.throws(function () {
    core.cleanUrl("example.com/page");
  });
});

// ------------------------------------------------------------------- result
if (failures.length) {
  console.error("\n" + failures.length + " test(s) failed:");
  failures.forEach(function (failure) {
    console.error("  " + failure.name + ": " + failure.error.message);
  });
  process.exit(1);
}

console.log("\n" + passed + " tests passed");
