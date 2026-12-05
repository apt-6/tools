/*
 * core.js — pure, DOM-free logic for the Onionvuln-Ai browser tools.
 *
 * Kept separate from app.js so it can be unit tested in Node without a
 * browser. Nothing here touches the network, storage, or the document.
 */
(function (root) {
  "use strict";

  // ---------------------------------------------------------------- masklog
  var RULES = [
    {
      label: "PRIVATE_KEY",
      re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g
    },
    { label: "AWS_ACCESS_KEY", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
    { label: "GITHUB_TOKEN", re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/g },
    { label: "SLACK_TOKEN", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g },
    { label: "JWT", re: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g },
    { label: "EMAIL", re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
    {
      label: "IPV4",
      re: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g
    },
    { label: "BEARER_TOKEN", re: /\bbearer\s+[A-Za-z0-9._-]{10,}/gi },
    {
      label: "CREDENTIAL",
      re: /\b(?:api[_-]?key|secret|token|password|passwd|pwd)\b\s*[:=]\s*["']?([A-Za-z0-9_-]{6,})["']?/gi,
      group: 1
    },
    { label: "CREDIT_CARD", re: /(?<!\d)(?:\d[ -]?){13,19}(?!\d)/g, validate: luhn },
    {
      label: "PHONE",
      re: /(?<![\w.])\+\d{1,3}[\s.-]?(?:\(\d{1,4}\)[\s.-]?)?\d[\d\s.-]{6,12}\d(?![\w.])/g
    }
  ];

  function luhn(value) {
    var digits = String(value).replace(/\D/g, "");
    if (digits.length < 13 || digits.length > 19) return false;
    var sum = 0;
    for (var i = 0; i < digits.length; i += 1) {
      var digit = Number(digits.charAt(digits.length - 1 - i));
      if (i % 2 === 1) {
        digit *= 2;
        if (digit > 9) digit -= 9;
      }
      sum += digit;
    }
    return sum % 10 === 0;
  }

  function detect(text) {
    var found = [];
    RULES.forEach(function (rule) {
      rule.re.lastIndex = 0;
      var match;
      while ((match = rule.re.exec(text)) !== null) {
        if (match[0] === "") {
          rule.re.lastIndex += 1;
          continue;
        }
        if (rule.validate && !rule.validate(match[0])) continue;

        var start;
        var end;
        if (rule.group) {
          var value = match[rule.group];
          if (!value) continue;
          var offset = match[0].indexOf(value);
          start = match.index + Math.max(0, offset);
          end = start + value.length;
        } else {
          start = match.index;
          end = start + match[0].length;
        }
        found.push({ label: rule.label, start: start, end: end });
      }
    });

    found.sort(function (a, b) {
      return a.start - b.start || b.end - b.start - (a.end - a.start);
    });

    // Keep the first match at each position; drop anything overlapping it.
    var kept = [];
    var lastEnd = -1;
    found.forEach(function (item) {
      if (item.start >= lastEnd) {
        kept.push(item);
        lastEnd = item.end;
      }
    });
    return kept;
  }

  function redact(text, findings) {
    var out = "";
    var cursor = 0;
    findings.forEach(function (finding) {
      out += text.slice(cursor, finding.start) + "[REDACTED:" + finding.label + "]";
      cursor = finding.end;
    });
    return out + text.slice(cursor);
  }

  function preview(value) {
    if (value.length <= 4) return new Array(value.length + 1).join("*");
    return value.slice(0, 2) + "***" + value.slice(-2);
  }

  function report(text, findings) {
    if (!text) return "";
    if (!findings.length) return "No secrets or personal data detected.";
    return findings
      .map(function (finding) {
        var before = text.slice(0, finding.start);
        var line = before.split("\n").length;
        var column = finding.start - before.lastIndexOf("\n");
        var value = text.slice(finding.start, finding.end);
        var label = (finding.label + "              ").slice(0, 15);
        return line + ":" + column + "  " + label + " " + preview(value);
      })
      .join("\n");
  }

  function summary(findings) {
    if (!findings.length) return "";
    var counts = {};
    findings.forEach(function (finding) {
      counts[finding.label] = (counts[finding.label] || 0) + 1;
    });
    var parts = Object.keys(counts)
      .sort()
      .map(function (label) {
        return label + " x" + counts[label];
      });
    return findings.length + " finding(s): " + parts.join(", ");
  }

  // -------------------------------------------------------------- linkclean
  var TRACKING = new Set(
    (
      "utm_source utm_medium utm_campaign utm_term utm_content utm_id utm_name " +
      "utm_cid utm_reader utm_brand utm_social utm_social-type fbclid gclid dclid " +
      "gbraid wbraid gclsrc msclkid twclid igshid mc_cid mc_eid _hsenc _hsmi " +
      "hsctatracking vero_id yclid _openstat mkt_tok trk trk_contact oly_anon_id " +
      "oly_enc_id rb_clickid s_cid spm scm wickedid sc_cid cmpid campaignid adid " +
      "ad_id clickid srsltid ds_rl"
    ).split(" ")
  );

  var SECRETS = new Set(
    (
      "token access_token refresh_token id_token api_key apikey key secret " +
      "client_secret password passwd pwd auth authorization session sessionid " +
      "session_id sid sig signature jwt code sso ticket"
    ).split(" ")
  );

  function cleanUrl(raw, options) {
    options = options || {};
    var removeTracking = options.removeTracking !== false;
    var redactSecrets = options.redactSecrets !== false;
    var keepList = options.keep || [];

    var url = new URL(String(raw).trim());
    var changes = [];

    if (url.password) {
      changes.push({ kind: "userinfo", name: "password" });
      url.password = "REDACTED";
    }

    var keep = new Set(
      keepList.map(function (name) {
        return String(name).toLowerCase();
      })
    );

    var pairs = [];
    Array.from(url.searchParams.entries()).forEach(function (pair) {
      var name = pair[0];
      var value = pair[1];
      var lower = name.toLowerCase();
      if (keep.has(lower)) {
        pairs.push([name, value]);
      } else if (removeTracking && TRACKING.has(lower)) {
        changes.push({ kind: "tracking", name: name });
      } else if (redactSecrets && SECRETS.has(lower) && value) {
        changes.push({ kind: "secret", name: name });
        pairs.push([name, "[REDACTED]"]);
      } else {
        pairs.push([name, value]);
      }
    });

    url.search = "";
    pairs.forEach(function (pair) {
      url.searchParams.append(pair[0], pair[1]);
    });

    return {
      url: url.toString().replace(/%5BREDACTED%5D/gi, "[REDACTED]"),
      changes: changes
    };
  }

  // ---------------------------------------------------------------- jsonfmt
  function positionToLineColumn(text, position) {
    if (position < 0) return { line: 0, column: 0 };
    var before = text.slice(0, position);
    return {
      line: before.split("\n").length,
      column: position - before.lastIndexOf("\n")
    };
  }

  // Some engines no longer put a position in JSON.parse errors, so locate the
  // fault with a small structural scanner. It only runs after JSON.parse has
  // already rejected the input, so it can never reject valid JSON.
  function locateJsonError(source) {
    var i = 0;
    var n = source.length;

    function fail(message, at) {
      throw {
        jsonError: true,
        message: message,
        position: at === undefined ? i : at
      };
    }

    function ws() {
      while (i < n && /\s/.test(source.charAt(i))) i += 1;
    }

    function string() {
      i += 1;
      while (i < n) {
        var c = source.charAt(i);
        if (c === '"') {
          i += 1;
          return;
        }
        if (c === "\\") {
          i += 2;
          continue;
        }
        if (c < " ") fail("Control character in string");
        i += 1;
      }
      fail("Unterminated string", n);
    }

    function number() {
      if (source.charAt(i) === "-") i += 1;
      if (source.charAt(i) === "0") {
        i += 1;
      } else if (/[1-9]/.test(source.charAt(i))) {
        while (/[0-9]/.test(source.charAt(i))) i += 1;
      } else {
        fail("Invalid number");
      }
      if (source.charAt(i) === ".") {
        i += 1;
        if (!/[0-9]/.test(source.charAt(i))) fail("Invalid number");
        while (/[0-9]/.test(source.charAt(i))) i += 1;
      }
      if (/[eE]/.test(source.charAt(i))) {
        i += 1;
        if (/[+-]/.test(source.charAt(i))) i += 1;
        if (!/[0-9]/.test(source.charAt(i))) fail("Invalid number");
        while (/[0-9]/.test(source.charAt(i))) i += 1;
      }
    }

    function object() {
      i += 1;
      ws();
      if (source.charAt(i) === "}") {
        i += 1;
        return;
      }
      for (;;) {
        ws();
        if (source.charAt(i) !== '"') fail("Expected a property name in quotes");
        string();
        ws();
        if (source.charAt(i) !== ":") fail("Expected ':' after property name");
        i += 1;
        value();
        ws();
        var c = source.charAt(i);
        if (c === ",") {
          i += 1;
          continue;
        }
        if (c === "}") {
          i += 1;
          return;
        }
        fail("Expected ',' or '}' after property value");
      }
    }

    function array() {
      i += 1;
      ws();
      if (source.charAt(i) === "]") {
        i += 1;
        return;
      }
      for (;;) {
        value();
        ws();
        var c = source.charAt(i);
        if (c === ",") {
          i += 1;
          continue;
        }
        if (c === "]") {
          i += 1;
          return;
        }
        fail("Expected ',' or ']' after array element");
      }
    }

    function value() {
      ws();
      if (i >= n) fail("Unexpected end of input");
      var c = source.charAt(i);
      if (c === "{") return object();
      if (c === "[") return array();
      if (c === '"') return string();
      if (c === "-" || (c >= "0" && c <= "9")) return number();
      if (source.slice(i, i + 4) === "true") {
        i += 4;
        return undefined;
      }
      if (source.slice(i, i + 5) === "false") {
        i += 5;
        return undefined;
      }
      if (source.slice(i, i + 4) === "null") {
        i += 4;
        return undefined;
      }
      fail("Unexpected token '" + c + "'");
      return undefined;
    }

    try {
      value();
      ws();
      if (i < n) fail("Unexpected trailing content");
      return null;
    } catch (error) {
      if (error && error.jsonError) {
        return { message: error.message, position: error.position };
      }
      throw error;
    }
  }

  function formatJson(text, spaces) {
    var source = String(text);
    if (!source.trim()) {
      return {
        ok: false,
        error: { message: "Input is empty.", line: 0, column: 0 },
        output: "",
        type: "",
        keys: 0,
        length: 0
      };
    }

    var value;
    try {
      value = JSON.parse(source);
    } catch (error) {
      var message = String((error && error.message) || error);
      var location = /line (\d+) column (\d+)/i.exec(message);
      var positionMatch = /position (\d+)/i.exec(message);
      var point = location
        ? { line: Number(location[1]), column: Number(location[2]) }
        : positionToLineColumn(source, positionMatch ? Number(positionMatch[1]) : -1);

      if (!location && !positionMatch) {
        var located = locateJsonError(source);
        if (located) {
          point = positionToLineColumn(source, located.position);
          message = located.message;
        }
      }

      return {
        ok: false,
        error: { message: message, line: point.line, column: point.column },
        output: "",
        type: "",
        keys: 0,
        length: 0
      };
    }

    var indent = spaces === 0 ? 0 : spaces || 2;
    var output = indent === 0 ? JSON.stringify(value) : JSON.stringify(value, null, indent);

    return {
      ok: true,
      error: null,
      output: output,
      type: Array.isArray(value) ? "array" : value === null ? "null" : typeof value,
      keys: Array.isArray(value)
        ? value.length
        : value && typeof value === "object"
        ? Object.keys(value).length
        : 0,
      length: output.length
    };
  }

  // --------------------------------------------------------------- passgen
  var CHARSETS = {
    lower: "abcdefghijklmnopqrstuvwxyz",
    upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    digits: "0123456789",
    symbols: "!@#$%^&*()-_=+[]{};:,.?/"
  };

  var AMBIGUOUS = "il1Lo0O`'\"|";

  function defaultRandomBytes(buffer) {
    if (typeof crypto === "undefined" || !crypto.getRandomValues) {
      throw new Error("This browser does not expose a secure random source.");
    }
    crypto.getRandomValues(buffer);
  }

  function randomInt(max, randomBytes) {
    if (max <= 0) return 0;
    var limit = Math.floor(256 / max) * max;
    var buffer = new Uint8Array(1);
    for (var attempt = 0; attempt < 1024; attempt += 1) {
      randomBytes(buffer);
      if (buffer[0] < limit) return buffer[0] % max;
    }
    throw new Error("Random source rejected too many samples.");
  }

  function buildCharset(options) {
    options = options || {};
    var chosen = [];
    ["lower", "upper", "digits", "symbols"].forEach(function (name) {
      if (options[name] === false) return;
      var set = CHARSETS[name];
      if (options.excludeAmbiguous) {
        set = set
          .split("")
          .filter(function (character) {
            return AMBIGUOUS.indexOf(character) === -1;
          })
          .join("");
      }
      if (set) chosen.push(set);
    });
    return { sets: chosen, charset: chosen.join("") };
  }

  function generatePassword(options) {
    options = options || {};
    var length = Math.min(256, Math.max(4, Math.trunc(options.length || 20)));
    var parts = buildCharset(options);
    if (!parts.charset) {
      throw new Error("Select at least one character set.");
    }

    var randomBytes = options.randomBytes || defaultRandomBytes;
    var characters = [];

    // Guarantee at least one character from every selected set.
    parts.sets.forEach(function (set) {
      if (characters.length < length) {
        characters.push(set.charAt(randomInt(set.length, randomBytes)));
      }
    });
    while (characters.length < length) {
      characters.push(parts.charset.charAt(randomInt(parts.charset.length, randomBytes)));
    }

    // Fisher-Yates, driven by the same secure source.
    for (var i = characters.length - 1; i > 0; i -= 1) {
      var j = randomInt(i + 1, randomBytes);
      var swap = characters[i];
      characters[i] = characters[j];
      characters[j] = swap;
    }

    var entropy = length * Math.log2(parts.charset.length);
    return {
      password: characters.join(""),
      length: length,
      charsetSize: parts.charset.length,
      entropy: Math.round(entropy * 10) / 10,
      strength: strengthLabel(entropy)
    };
  }

  function strengthLabel(bits) {
    if (bits < 45) return "weak";
    if (bits < 70) return "fair";
    if (bits < 100) return "strong";
    return "excellent";
  }

  var api = {
    RULES: RULES,
    TRACKING: TRACKING,
    SECRETS: SECRETS,
    CHARSETS: CHARSETS,
    AMBIGUOUS: AMBIGUOUS,
    luhn: luhn,
    detect: detect,
    redact: redact,
    preview: preview,
    report: report,
    summary: summary,
    cleanUrl: cleanUrl,
    formatJson: formatJson,
    buildCharset: buildCharset,
    generatePassword: generatePassword,
    strengthLabel: strengthLabel
  };

  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.OVTools = api;
})(typeof window !== "undefined" ? window : globalThis);
