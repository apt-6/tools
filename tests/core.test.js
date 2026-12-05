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

// ------------------------------------------------------------------ jsonfmt
test("formats valid JSON with two spaces", function () {
  var result = core.formatJson('{"b":2,"a":[1,3]}', 2);
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.type, "object");
  assert.strictEqual(result.keys, 2);
  assert.strictEqual(result.output, '{\n  "b": 2,\n  "a": [\n    1,\n    3\n  ]\n}');
});

test("minifies JSON when spaces is zero", function () {
  var result = core.formatJson('{\n  "a": 1,\n  "b": [2, 3]\n}', 0);
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.output, '{"a":1,"b":[2,3]}');
});

test("reports a line and column for invalid JSON", function () {
  var result = core.formatJson('{\n  "a": 1,\n  "b":\n}', 2);
  assert.strictEqual(result.ok, false);
  assert.ok(result.error.line >= 2, JSON.stringify(result.error));
  assert.ok(result.error.column >= 1, JSON.stringify(result.error));
});

test("rejects empty JSON input", function () {
  var result = core.formatJson("   ", 2);
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.error.message, "Input is empty.");
});

test("describes arrays by element count", function () {
  var result = core.formatJson("[1,2,3]", 0);
  assert.strictEqual(result.type, "array");
  assert.strictEqual(result.keys, 3);
});

// ------------------------------------------------------------------ passgen
function cycleRandom(start) {
  var state = start || 0;
  return function (buffer) {
    for (var i = 0; i < buffer.length; i += 1) {
      buffer[i] = state % 256;
      state = (state + 37) % 256;
    }
  };
}

test("generates a password of the requested length", function () {
  var result = core.generatePassword({ length: 24, randomBytes: cycleRandom(1) });
  assert.strictEqual(result.password.length, 24);
  assert.strictEqual(result.length, 24);
});

test("generated characters all come from the selected charset", function () {
  var options = { length: 64, randomBytes: cycleRandom(7) };
  var charset = core.buildCharset(options).charset;
  var password = core.generatePassword(options).password;
  for (var i = 0; i < password.length; i += 1) {
    assert.ok(charset.indexOf(password.charAt(i)) !== -1, password.charAt(i));
  }
});

test("includes at least one character from every selected set", function () {
  var password = core.generatePassword({ length: 12, randomBytes: cycleRandom(3) }).password;
  assert.ok(/[a-z]/.test(password));
  assert.ok(/[A-Z]/.test(password));
  assert.ok(/[0-9]/.test(password));
  assert.ok(/[^A-Za-z0-9]/.test(password));
});

test("can exclude ambiguous characters", function () {
  var password = core.generatePassword({
    length: 128,
    excludeAmbiguous: true,
    randomBytes: cycleRandom(11)
  }).password;
  for (var i = 0; i < core.AMBIGUOUS.length; i += 1) {
    assert.ok(password.indexOf(core.AMBIGUOUS.charAt(i)) === -1, core.AMBIGUOUS.charAt(i));
  }
});

test("entropy equals length times log2 of the charset", function () {
  var options = { length: 20 };
  var size = core.buildCharset(options).charset.length;
  var result = core.generatePassword(options);
  assert.strictEqual(result.charsetSize, size);
  assert.ok(Math.abs(result.entropy - Math.round(20 * Math.log2(size) * 10) / 10) < 0.01);
});

test("rejects an empty character set", function () {
  assert.throws(function () {
    core.generatePassword({ lower: false, upper: false, digits: false, symbols: false });
  });
});

test("labels password strength by entropy", function () {
  assert.strictEqual(core.strengthLabel(30), "weak");
  assert.strictEqual(core.strengthLabel(60), "fair");
  assert.strictEqual(core.strengthLabel(90), "strong");
  assert.strictEqual(core.strengthLabel(120), "excellent");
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
