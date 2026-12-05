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

  var api = {
    RULES: RULES,
    TRACKING: TRACKING,
    SECRETS: SECRETS,
    luhn: luhn,
    detect: detect,
    redact: redact,
    preview: preview,
    report: report,
    summary: summary,
    cleanUrl: cleanUrl
  };

  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.OVTools = api;
})(typeof window !== "undefined" ? window : globalThis);
