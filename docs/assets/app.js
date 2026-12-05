/*
 * app.js — DOM wiring for the Onionvuln-Ai browser tools.
 * Pure logic lives in core.js and is tested by tests/core.test.js.
 */
(function () {
  "use strict";

  var core = window.OVTools;

  // ---------- tabs ----------
  var tabs = Array.prototype.slice.call(document.querySelectorAll(".tab"));
  var panels = {
    masklog: document.getElementById("panel-masklog"),
    linkclean: document.getElementById("panel-linkclean"),
    jsonfmt: document.getElementById("panel-jsonfmt"),
    passgen: document.getElementById("panel-passgen")
  };

  function selectTab(name) {
    tabs.forEach(function (tab) {
      var on = tab.dataset.tab === name;
      tab.classList.toggle("is-active", on);
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
    });
    Object.keys(panels).forEach(function (key) {
      panels[key].hidden = key !== name;
    });
  }

  function applyHash() {
    var name = (window.location.hash || "").replace(/^#/, "");
    if (panels[name]) selectTab(name);
  }

  function remember(name) {
    window.history.replaceState(null, "", "#" + name);
  }

  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      selectTab(tab.dataset.tab);
      remember(tab.dataset.tab);
    });
    tab.addEventListener("keydown", function (event) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      var index = tabs.indexOf(tab);
      var next =
        event.key === "ArrowRight"
          ? tabs[(index + 1) % tabs.length]
          : tabs[(index - 1 + tabs.length) % tabs.length];
      next.focus();
      selectTab(next.dataset.tab);
      remember(next.dataset.tab);
    });
  });

  window.addEventListener("hashchange", applyHash);
  applyHash();

  // ---------- shared helpers ----------
  function flash(button, message) {
    var original = button.dataset.label || button.textContent;
    button.dataset.label = original;
    button.textContent = message;
    window.setTimeout(function () {
      button.textContent = original;
    }, 1200);
  }

  function copyText(text, button) {
    if (!text) return;
    if (!navigator.clipboard) {
      flash(button, "Copy unavailable");
      return;
    }
    navigator.clipboard.writeText(text).then(
      function () {
        flash(button, "Copied");
      },
      function () {
        flash(button, "Copy failed");
      }
    );
  }

  // ---------- masklog ----------
  var mlInput = document.getElementById("ml-input");
  var mlOutput = document.getElementById("ml-output");
  var mlStats = document.getElementById("ml-stats");

  document.getElementById("ml-scan").addEventListener("click", function () {
    var findings = core.detect(mlInput.value);
    mlOutput.textContent = core.report(mlInput.value, findings);
    mlStats.textContent = core.summary(findings);
  });

  document.getElementById("ml-redact").addEventListener("click", function () {
    var findings = core.detect(mlInput.value);
    mlOutput.textContent = core.redact(mlInput.value, findings);
    mlStats.textContent = core.summary(findings);
  });

  document.getElementById("ml-clear").addEventListener("click", function () {
    mlInput.value = "";
    mlOutput.textContent = "";
    mlStats.textContent = "";
  });

  document.getElementById("ml-copy").addEventListener("click", function (event) {
    copyText(mlOutput.textContent, event.currentTarget);
  });

  // ---------- linkclean ----------
  var lcInput = document.getElementById("lc-input");
  var lcOutput = document.getElementById("lc-output");
  var lcChanges = document.getElementById("lc-changes");
  var lcKeep = document.getElementById("lc-keep");

  function linkcleanOptions() {
    return {
      removeTracking: document.getElementById("lc-tracking").checked,
      redactSecrets: document.getElementById("lc-secrets").checked,
      keep: lcKeep.value
        .split(",")
        .map(function (name) {
          return name.trim();
        })
        .filter(Boolean)
    };
  }

  function runLinkclean() {
    lcChanges.textContent = "";
    var raw = lcInput.value.trim();
    if (!raw) {
      lcOutput.textContent = "";
      return;
    }

    var options = linkcleanOptions();
    var result;
    try {
      result = core.cleanUrl(raw, options);
    } catch (error) {
      // A bare host such as example.com/page is a common paste; retry once
      // with a scheme instead of rejecting it.
      try {
        result = core.cleanUrl("https://" + raw, options);
      } catch (retryError) {
        lcOutput.textContent =
          "That does not look like a URL. Check it and try again.";
        return;
      }
    }

    lcOutput.textContent = result.url;

    if (!result.changes.length) {
      var none = document.createElement("li");
      none.textContent = "Nothing to change.";
      lcChanges.appendChild(none);
      return;
    }

    result.changes.forEach(function (change) {
      var item = document.createElement("li");
      if (change.kind === "tracking") item.textContent = "removed " + change.name;
      else if (change.kind === "secret") item.textContent = "redacted " + change.name;
      else item.textContent = "redacted password";
      lcChanges.appendChild(item);
    });
  }

  document.getElementById("lc-clean").addEventListener("click", runLinkclean);
  lcInput.addEventListener("keydown", function (event) {
    if (event.key === "Enter") {
      event.preventDefault();
      runLinkclean();
    }
  });
  document.getElementById("lc-clear").addEventListener("click", function () {
    lcInput.value = "";
    lcOutput.textContent = "";
    lcChanges.textContent = "";
  });
  document.getElementById("lc-copy").addEventListener("click", function (event) {
    copyText(lcOutput.textContent, event.currentTarget);
  });

  // ---------- jsonfmt ----------
  var jfInput = document.getElementById("jf-input");
  var jfOutput = document.getElementById("jf-output");
  var jfStats = document.getElementById("jf-stats");

  function runJson(spaces) {
    var result = core.formatJson(jfInput.value, spaces);
    if (!result.ok) {
      jfOutput.textContent = "";
      var where =
        result.error.line > 0
          ? " at line " + result.error.line + ", column " + result.error.column
          : "";
      jfStats.textContent = "Invalid JSON" + where + " — " + result.error.message;
      return;
    }

    jfOutput.textContent = result.output;

    var bits = ["Valid " + result.type];
    if (result.type === "array") {
      bits.push(result.keys + " item" + (result.keys === 1 ? "" : "s"));
    } else if (result.type === "object") {
      bits.push(result.keys + " key" + (result.keys === 1 ? "" : "s"));
    }
    bits.push(result.length + " characters");
    jfStats.textContent = bits.join(" · ");
  }

  document.getElementById("jf-format").addEventListener("click", function () {
    runJson(2);
  });
  document.getElementById("jf-minify").addEventListener("click", function () {
    runJson(0);
  });
  document.getElementById("jf-clear").addEventListener("click", function () {
    jfInput.value = "";
    jfOutput.textContent = "";
    jfStats.textContent = "";
  });
  document.getElementById("jf-copy").addEventListener("click", function (event) {
    copyText(jfOutput.textContent, event.currentTarget);
  });

  // ---------- passgen ----------
  var pgLength = document.getElementById("pg-length");
  var pgLengthLabel = document.getElementById("pg-length-label");
  var pgOutput = document.getElementById("pg-output");
  var pgStats = document.getElementById("pg-stats");
  var pgBar = document.getElementById("pg-bar");

  function passgenOptions() {
    return {
      length: Number(pgLength.value),
      lower: document.getElementById("pg-lower").checked,
      upper: document.getElementById("pg-upper").checked,
      digits: document.getElementById("pg-digits").checked,
      symbols: document.getElementById("pg-symbols").checked,
      excludeAmbiguous: document.getElementById("pg-ambiguous").checked
    };
  }

  function generatePassword() {
    pgLengthLabel.textContent = pgLength.value;
    try {
      var result = core.generatePassword(passgenOptions());
    } catch (error) {
      pgOutput.textContent = "";
      pgStats.textContent = error.message;
      pgBar.style.width = "0%";
      return;
    }

    pgOutput.textContent = result.password;
    pgStats.textContent =
      result.length +
      " characters · " +
      result.charsetSize +
      "-character alphabet · " +
      result.entropy +
      " bits · " +
      result.strength;
    pgBar.dataset.level = result.strength;
    pgBar.style.width = Math.min(100, Math.round((result.entropy / 128) * 100)) + "%";
  }

  document.getElementById("pg-generate").addEventListener("click", generatePassword);
  pgLength.addEventListener("input", generatePassword);
  ["pg-lower", "pg-upper", "pg-digits", "pg-symbols", "pg-ambiguous"].forEach(function (id) {
    document.getElementById(id).addEventListener("change", generatePassword);
  });
  document.getElementById("pg-copy").addEventListener("click", function (event) {
    copyText(pgOutput.textContent, event.currentTarget);
  });

  pgLengthLabel.textContent = pgLength.value;
  generatePassword();
})();
