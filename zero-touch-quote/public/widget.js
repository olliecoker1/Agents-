/*!
 * Zero-Touch Quote widget
 *
 * Inline form (recommended; works on WordPress, Wix "Embed HTML", Squarespace, plain HTML):
 *   <div id="ztq-quote-form"></div>
 *   <script src="https://YOUR-APP.vercel.app/widget.js"
 *           data-business-id="YOUR-BUSINESS-UUID"
 *           data-target="#ztq-quote-form" async></script>
 *
 * Floating "Get a quote" button instead: omit data-target.
 *
 * Optional attributes:
 *   data-title       Heading text            (default "Get a free quote")
 *   data-button      Submit button text      (default "Send my enquiry")
 *   data-accent      Brand colour (hex)      (default "#0f172a")
 *   data-api-base    API origin override     (default: the origin this script is served from)
 */
(function () {
  "use strict";

  var script = document.currentScript;
  if (!script) return;

  var businessId = script.getAttribute("data-business-id");
  if (!businessId) {
    console.error("[ZTQ] data-business-id is required on the widget <script> tag.");
    return;
  }

  var apiBase = (script.getAttribute("data-api-base") || new URL(script.src).origin).replace(/\/+$/, "");
  var targetSelector = script.getAttribute("data-target");
  var title = script.getAttribute("data-title") || "Get a free quote";
  var buttonText = script.getAttribute("data-button") || "Send my enquiry";
  var accent = script.getAttribute("data-accent") || "#0f172a";
  if (!/^#[0-9a-f]{3,8}$/i.test(accent)) accent = "#0f172a";

  var instance = 0;

  var css =
    ":host{all:initial;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a}" +
    "*{box-sizing:border-box}" +
    ".card{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:20px;max-width:440px;width:100%;box-shadow:0 1px 2px rgba(15,23,42,.06)}" +
    "h2{margin:0 0 4px;font-size:20px;line-height:1.3}" +
    ".sub{margin:0 0 16px;font-size:14px;color:#475569}" +
    "label{display:block;margin-bottom:12px;font-size:14px;font-weight:600}" +
    "input,textarea{display:block;width:100%;margin-top:4px;padding:10px 12px;font:inherit;font-weight:400;font-size:15px;color:#0f172a;border:1px solid #cbd5e1;border-radius:8px;background:#fff}" +
    "input:focus,textarea:focus{outline:2px solid var(--accent);outline-offset:1px;border-color:transparent}" +
    "textarea{min-height:96px;resize:vertical}" +
    ".err{display:block;margin-top:4px;font-size:13px;font-weight:400;color:#b91c1c}" +
    "[aria-invalid=true]{border-color:#b91c1c}" +
    "button{width:100%;padding:12px 16px;font:inherit;font-weight:600;font-size:15px;color:#fff;background:var(--accent);border:0;border-radius:8px;cursor:pointer}" +
    "button[disabled]{opacity:.6;cursor:wait}" +
    ".hp{position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden}" +
    ".fine{margin:10px 0 0;font-size:12px;color:#64748b}" +
    ".status{margin:12px 0 0;font-size:14px}" +
    ".status.bad{color:#b91c1c}" +
    ".done{text-align:center;padding:12px 0}" +
    ".done .tick{font-size:36px;color:var(--accent)}" +
    ".fab{position:fixed;right:20px;bottom:20px;width:auto;border-radius:999px;padding:14px 20px;box-shadow:0 6px 20px rgba(15,23,42,.25);z-index:2147483000}" +
    ".panel{position:fixed;right:20px;bottom:84px;z-index:2147483000;max-height:calc(100vh - 110px);overflow:auto;width:min(440px,calc(100vw - 40px))}" +
    ".close{position:absolute;top:8px;right:10px;width:auto;padding:4px 8px;background:transparent;color:#475569;font-size:20px}" +
    ".rel{position:relative}" +
    "[hidden]{display:none!important}";

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      for (var key in attrs) {
        if (key === "text") node.textContent = attrs[key];
        else node.setAttribute(key, attrs[key]);
      }
    }
    (children || []).forEach(function (child) {
      if (child) node.appendChild(child);
    });
    return node;
  }

  function field(id, labelText, input) {
    var err = el("span", { class: "err", id: id + "-err", "aria-live": "polite" });
    input.setAttribute("id", id);
    input.setAttribute("aria-describedby", id + "-err");
    return el("label", { for: id, text: labelText }, [input, err]);
  }

  function buildForm(root) {
    var uid = "ztq" + ++instance;
    var form = el("form", { novalidate: "" });

    var inputs = {
      fullName: el("input", { name: "fullName", type: "text", autocomplete: "name", required: "", maxlength: "100" }),
      phone: el("input", { name: "phone", type: "tel", autocomplete: "tel", inputmode: "tel", required: "", maxlength: "32", placeholder: "07…" }),
      postcode: el("input", { name: "postcode", type: "text", autocomplete: "postal-code", required: "", maxlength: "10", style: "text-transform:uppercase" }),
      jobDescription: el("textarea", { name: "jobDescription", required: "", maxlength: "2000", placeholder: "e.g. Boiler service and a leaking radiator valve in a 3-bed semi" }),
    };
    var honeypot = el("input", { name: "website", type: "text", tabindex: "-1", autocomplete: "off" });

    var status = el("p", { class: "status", role: "status", "aria-live": "polite" });
    var button = el("button", { type: "submit", text: buttonText });

    form.appendChild(el("h2", { text: title }));
    form.appendChild(el("p", { class: "sub", text: "Tell us about the job and we'll text you back within minutes." }));
    form.appendChild(field(uid + "-name", "Your name", inputs.fullName));
    form.appendChild(field(uid + "-phone", "Mobile number", inputs.phone));
    form.appendChild(field(uid + "-postcode", "Postcode", inputs.postcode));
    form.appendChild(field(uid + "-job", "What do you need doing?", inputs.jobDescription));
    form.appendChild(el("div", { class: "hp", "aria-hidden": "true" }, [el("label", { text: "Website" }, [honeypot])]));
    form.appendChild(button);
    form.appendChild(
      el("p", {
        class: "fine",
        text: "By sending this you agree we can text you about your enquiry. Reply STOP at any time to opt out.",
      }),
    );
    form.appendChild(status);

    var idFor = { fullName: "-name", phone: "-phone", postcode: "-postcode", jobDescription: "-job" };

    function setErrors(errors) {
      Object.keys(inputs).forEach(function (name) {
        var msg = (errors && errors[name]) || "";
        var errEl = root.getElementById(uid + idFor[name] + "-err");
        if (errEl) errEl.textContent = msg;
        if (msg) inputs[name].setAttribute("aria-invalid", "true");
        else inputs[name].removeAttribute("aria-invalid");
      });
    }

    function clientValidate() {
      var errors = {};
      if (inputs.fullName.value.trim().length < 2) errors.fullName = "Please enter your name";
      if (inputs.phone.value.replace(/\D/g, "").length < 10) errors.phone = "Please enter a valid UK phone number";
      if (!/^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i.test(inputs.postcode.value.trim())) errors.postcode = "Please enter a valid UK postcode";
      if (inputs.jobDescription.value.trim().length < 5) errors.jobDescription = "Please tell us a little about the job";
      return errors;
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      status.textContent = "";
      status.className = "status";

      var errors = clientValidate();
      setErrors(errors);
      var firstBad = Object.keys(errors)[0];
      if (firstBad) {
        inputs[firstBad].focus();
        return;
      }

      button.disabled = true;
      button.textContent = "Sending…";

      fetch(apiBase + "/api/leads/" + encodeURIComponent(businessId), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: inputs.fullName.value,
          phone: inputs.phone.value,
          postcode: inputs.postcode.value,
          jobDescription: inputs.jobDescription.value,
          website: honeypot.value,
        }),
      })
        .then(function (res) {
          return res
            .json()
            .catch(function () {
              return {};
            })
            .then(function (data) {
              return { ok: res.ok, data: data };
            });
        })
        .then(function (result) {
          if (result.ok && result.data.ok) {
            var done = el("div", { class: "done" }, [
              el("div", { class: "tick", "aria-hidden": "true", text: "✓" }),
              el("h2", { text: "Thanks, we've got it!" }),
              el("p", { class: "sub", text: "Keep an eye on your phone: we'll text you shortly with a couple of quick questions." }),
            ]);
            form.replaceWith(done);
            done.setAttribute("tabindex", "-1");
            done.focus();
            return;
          }
          setErrors(result.data.fields || {});
          status.textContent = result.data.error || "Sorry, something went wrong. Please try again.";
          status.className = "status bad";
        })
        .catch(function () {
          status.textContent = "We couldn't send your enquiry. Please check your connection and try again.";
          status.className = "status bad";
        })
        .then(function () {
          button.disabled = false;
          button.textContent = buttonText;
        });
    });

    return form;
  }

  function mount() {
    var host = document.createElement("div");
    host.setAttribute("data-ztq-widget", "");
    var root = host.attachShadow({ mode: "open" });
    var style = document.createElement("style");
    style.textContent = css.replace(/var\(--accent\)/g, accent);
    root.appendChild(style);

    var target = targetSelector ? document.querySelector(targetSelector) : null;

    if (target) {
      root.appendChild(el("div", { class: "card" }, [buildForm(root)]));
      target.appendChild(host);
      return;
    }

    if (targetSelector) console.warn("[ZTQ] data-target " + targetSelector + " not found; showing a floating button instead.");

    var panel = el("div", { class: "card panel rel", role: "dialog", "aria-label": title, hidden: "" });
    var close = el("button", { class: "close", type: "button", "aria-label": "Close", text: "×" });
    var fab = el("button", { class: "fab", type: "button", "aria-expanded": "false", text: title });
    panel.appendChild(close);
    panel.appendChild(buildForm(root));

    function toggle(open) {
      if (open) panel.removeAttribute("hidden");
      else panel.setAttribute("hidden", "");
      fab.setAttribute("aria-expanded", String(open));
      if (open) {
        var first = panel.querySelector("input");
        if (first) first.focus();
      }
    }
    fab.addEventListener("click", function () {
      toggle(panel.hasAttribute("hidden"));
    });
    close.addEventListener("click", function () {
      toggle(false);
      fab.focus();
    });
    root.addEventListener("keydown", function (e) {
      if (e.key === "Escape") toggle(false);
    });

    root.appendChild(panel);
    root.appendChild(fab);
    document.body.appendChild(host);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
