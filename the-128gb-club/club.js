// The 128 GB Club: browse the model records (models.json, exported from the repository).
(function () {
  "use strict";
  var root = document.getElementById("club-browser");
  if (!root) return;

  var FEEDBACK = { rich: "Rich feedback", moderate: "Moderate feedback", thin: "Thin feedback", none: "No feedback found" };
  var FACTS = [
    ["licence", "Licence"], ["gated", "Gated"], ["publisher", "Publisher"], ["release_date", "Released"],
    ["parameters_total_b", "Parameters (B)"], ["parameters_active_b", "Active parameters (B)"], ["size_gb", "Size (GB)"],
    ["formats", "Formats"], ["languages", "Languages"], ["runtimes", "Runtimes"], ["fits_128gb", "Fits in 128 GB"],
    ["provenance", "Provenance"]
  ];
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  var data, els = {};

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function safeUrl(u) { return /^https?:\/\//.test(u) ? u : null; }
  function link(url, label) {
    var u = safeUrl(url);
    return u ? '<a href="' + esc(u) + '" rel="noopener">' + esc(label) + "</a>" : esc(label);
  }
  // Markdown-ish text: [label](url), `code` and bare URLs; everything else escaped.
  function rich(text) {
    var out = "", re = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|`([^`]+)`|(https?:\/\/[^\s,;)]+)/g, last = 0, m;
    text = String(text);
    while ((m = re.exec(text))) {
      out += esc(text.slice(last, m.index));
      if (m[1]) out += link(m[2], m[1]);
      else if (m[3]) out += "<code>" + esc(m[3]) + "</code>";
      else out += link(m[4], shortUrl(m[4]));
      last = re.lastIndex;
    }
    return out + esc(text.slice(last));
  }
  function shortUrl(u) {
    var s = u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
    return s.length > 48 ? s.slice(0, 45) + "…" : s;
  }
  function num(x) { return typeof x === "number" ? String(+x.toFixed(2)) : String(x); }
  function value(v) {
    if (v === true) return "yes";
    if (v === false) return "no";
    if (v === null || v === undefined) return "—";
    if (typeof v === "object") return Object.keys(v).map(function (k) { return k + ": " + num(v[k]); }).join(" · ");
    return num(v);
  }
  function month(iso) {
    var m = /^(\d{4})-(\d{2})/.exec(iso || "");
    return m ? MONTHS[+m[2] - 1] + " " + m[1] : "";
  }
  function date(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    return m ? +m[3] + " " + MONTHS[+m[2] - 1] + " " + m[1] : iso || "";
  }
  function fact(r, k) { return r.facts[k] ? r.facts[k].value : undefined; }
  function counts(r) {
    var c = { positive: 0, negative: 0, neutral: 0 };
    r.comments.forEach(function (x) { c[x.sentiment] = (c[x.sentiment] || 0) + 1; });
    return c;
  }
  function sourceUrl(s) {
    if (s.kind === "huggingface") return "https://huggingface.co/" + s.repo;
    if (s.kind === "github") return "https://github.com/" + s.repo;
    if (s.kind === "ollama") return "https://ollama.com/library/" + s.repo + (s.tag ? ":" + s.tag : "");
    return null;
  }

  function card(r) {
    var c = counts(r), d = r.derived, fb = r.appraisals.web.feedback, size = d.size_min_gb;
    var multi = r.facts.size_gb && typeof r.facts.size_gb.value === "object";
    var chips = [
      '<span class="chip lic' + (d.licence_class === "other" ? " other" : "") + '">' + esc(d.licence_class === "other" ? "Other licence" : d.licence_class) + "</span>",
      size != null ? '<span class="chip">' + (multi ? "from " : "") + esc(num(size)) + " GB</span>" : "",
      fact(r, "fits_128gb") === false ? '<span class="chip warn">Too large</span>' : "",
      month(fact(r, "release_date")) ? '<span class="chip">' + esc(month(fact(r, "release_date"))) + "</span>" : "",
      '<span class="chip fb-' + esc(fb) + '">' + esc(FEEDBACK[fb] || fb) + "</span>",
      c.positive ? '<span class="chip pos" title="positive comments">+' + c.positive + "</span>" : "",
      c.negative ? '<span class="chip neg" title="negative comments">−' + c.negative + "</span>" : ""
    ].join("");

    var rows = FACTS.filter(function (f) { return r.facts[f[0]]; }).map(function (f) {
      var x = r.facts[f[0]], src = x.source || "";
      var srcHtml = /^https?:\/\//.test(src) ? rich(src) : esc(src);
      return "<tr><th>" + esc(f[1]) + "</th><td>" + esc(value(x.value)) +
        (x.note ? '<div class="note">' + rich(x.note) + "</div>" : "") +
        (src ? '<div class="src">Source: ' + srcHtml + (x.checked ? ", checked " + esc(date(x.checked)) : "") + "</div>" : "") +
        "</td></tr>";
    }).join("");

    var web = r.appraisals.web;
    var speed = (r.appraisals.speed || []).map(function (s) {
      return "<li>" + esc(s.value) + " — " + esc([s.machine, s.runtime, s.quantisation].filter(Boolean).join(", ")) +
        " (" + link(s.url, date(s.date) || "source") + ")</li>";
    }).join("");
    var comments = r.comments.map(function (x) {
      var refs = /\]\(http/.test(x.text) ? "" : (x.refs || []).map(function (f) {
        return link(f.url, [f.label, date(f.date)].filter(Boolean).join(", ") || "source");
      }).join("; ");
      return '<li class="' + esc(x.sentiment) + '"><span class="mark" aria-label="' + esc(x.sentiment) + '">' +
        ({ positive: "+", negative: "−", neutral: "•" }[x.sentiment] || "•") + "</span><span>" + rich(x.text) +
        (refs ? " (" + refs + ")" : "") + "</span></li>";
    }).join("");
    var sources = r.sources.map(function (s) {
      var u = sourceUrl(s), label = s.repo + (s.tag ? ":" + s.tag : "");
      return "<li>" + (u ? link(u, label) : esc(label)) + (s.note ? ' <span class="note">' + esc(s.note) + "</span>" : "") + "</li>";
    }).join("");

    return '<details class="model" id="' + esc(r.id) + '"><summary>' +
      '<span class="head"><span class="name">' + esc(r.name) + '</span><span class="cat">' + esc(data.categories[r.category] || r.category) + "</span></span>" +
      '<span class="usage">' + esc(r.usage) + '</span><span class="chips">' + chips + "</span></summary>" +
      '<div class="body">' +
      (r.inputs ? '<p class="note">' + esc("Input: " + kinds(r.inputs) + " · Output: " + kinds(r.outputs)) + "</p>" : "") +
      "<h4>What users say</h4><p><strong>" + rich(web.verdict) + "</strong></p>" +
      (web.summary ? "<p>" + rich(web.summary) + "</p>" : "") +
      (web.scope ? '<p class="note">Searched ' + esc(date(web.searched)) + ". " + rich(web.scope) + "</p>" : "") +
      (comments ? '<ul class="comments">' + comments + "</ul>" : "") +
      (speed ? "<h4>Measured speed</h4><ul>" + speed + "</ul>" : "") +
      '<h4>Facts</h4><div class="facts-wrap"><table class="facts">' + rows + "</table></div>" +
      (sources ? '<h4>Repositories</h4><ul class="sources">' + sources + "</ul>" : "") +
      '<p class="permalink"><a href="#' + esc(r.id) + '">Link to this model</a> · <a href="https://github.com/fcardinaux/the-128gb-club/blob/main/models/' +
      esc(r.id) + '.json" rel="noopener">Record on GitHub</a></p>' +
      "</div></details>";
  }

  // Kinds of input and output: a model is kept when it has all the ticked ones.
  var KINDS = { text: "Text", image: "Image", video: "Video", audio: "Audio", midi: "MIDI", series: "Time series", mask: "Mask or boxes",
    "3d": "3D", vector: "Vector", score: "Score", other: "Other" };
  function kinds(list) { return (list || []).map(function (k) { return KINDS[k] || k; }).join(", "); }
  function hasAll(list, wanted) { return wanted.every(function (k) { return (list || []).indexOf(k) >= 0; }); }
  function ticked(k) {
    return Array.prototype.map.call(els[k].querySelectorAll("input:checked"), function (i) { return i.value; });
  }

  function matches(r, q, cat, lic, fits, fb, inputs, outputs) {
    if (!hasAll(r.inputs, inputs) || !hasAll(r.outputs, outputs)) return false;
    if (cat && r.category !== cat) return false;
    if (lic === "open" && r.derived.licence_class === "other") return false;
    if (lic && lic !== "open" && r.derived.licence_class !== lic) return false;
    if (fits && fact(r, "fits_128gb") === false) return false;
    if (fb === "some" && (r.appraisals.web.feedback === "none" || r.appraisals.web.feedback === "thin")) return false;
    if (fb && fb !== "some" && r.appraisals.web.feedback !== fb) return false;
    if (q) {
      var hay = [r.name, r.id, r.usage, fact(r, "publisher"), data.categories[r.category]].join(" ").toLowerCase();
      return q.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
    }
    return true;
  }

  function update() {
    var q = els.q.value.trim().toLowerCase(), cat = els.cat.value, lic = els.lic.value, fits = els.fits.checked,
      fb = els.fb.value, sort = els.sort.value, inputs = ticked("inputs"), outputs = ticked("outputs");
    var list = data.models.filter(function (r) { return matches(r, q, cat, lic, fits, fb, inputs, outputs); });
    list.sort(function (a, b) {
      if (sort === "new") return String(fact(b, "release_date")).localeCompare(String(fact(a, "release_date")));
      if (sort === "small") return (a.derived.size_min_gb == null ? 1e9 : a.derived.size_min_gb) - (b.derived.size_min_gb == null ? 1e9 : b.derived.size_min_gb);
      if (sort === "feedback") return b.comments.length - a.comments.length;
      return 0; // export order: by category, then name
    });
    els.count.textContent = list.length === data.models.length ? data.models.length + " models"
      : list.length + " of " + data.models.length + " models";
    els.list.innerHTML = list.length ? list.map(card).join("") : '<p class="empty">No model matches these filters.</p>';
  }

  function openHash() {
    var id = decodeURIComponent(location.hash.slice(1));
    if (!id || !data) return;
    var el = document.getElementById(id);
    if (!el || !el.classList.contains("model")) {
      if (data.models.some(function (r) { return r.id === id; })) { reset(); el = document.getElementById(id); }
    }
    if (el && el.classList.contains("model")) { el.open = true; el.scrollIntoView({ block: "start" }); }
  }
  function reset() {
    els.q.value = ""; els.cat.value = ""; els.lic.value = ""; els.fits.checked = false; els.fb.value = ""; els.sort.value = "";
    root.querySelectorAll(".kinds input").forEach(function (i) { i.checked = false; });
    update();
  }

  fetch(root.getAttribute("data-src"))
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) {
      data = d;
      ["q", "cat", "lic", "fits", "fb", "sort", "count", "list", "inputs", "outputs"].forEach(function (k) { els[k] = root.querySelector("[data-k=" + k + "]"); });
      var per = {};
      d.models.forEach(function (r) { per[r.category] = (per[r.category] || 0) + 1; });
      Object.keys(d.categories).forEach(function (k) {
        if (!per[k]) return;
        var o = document.createElement("option");
        o.value = k; o.textContent = d.categories[k] + " (" + per[k] + ")";
        els.cat.appendChild(o);
      });
      ["inputs", "outputs"].forEach(function (f) {
        Object.keys(KINDS).forEach(function (k) {
          var n = d.models.filter(function (r) { return hasAll(r[f], [k]); }).length;
          if (!n) return;
          var l = document.createElement("label"), i = document.createElement("input");
          i.type = "checkbox"; i.value = k;
          l.appendChild(i); l.appendChild(document.createTextNode(KINDS[k] + " (" + n + ")"));
          els[f].appendChild(l);
        });
      });
      root.querySelector(".updated").textContent = "Data of " + date(d.generated) + ".";
      lastUpdate([d.generated]);
      ["input", "change"].forEach(function (ev) { root.querySelector(".filters").addEventListener(ev, update); });
      root.querySelector("[data-k=reset]").addEventListener("click", reset);
      root.classList.add("ready");
      update();
      openHash();
    })
    .catch(function () {
      root.querySelector("[data-k=list]").innerHTML =
        '<p class="empty">The list could not be loaded. See the <a href="https://github.com/fcardinaux/the-128gb-club/blob/main/model-comparison.md">comparison on GitHub</a>.</p>';
    });

  // ------------------------------------------------------------ tabs and documents
  var REPO = "https://github.com/fcardinaux/the-128gb-club/blob/main/";
  var RAW = "https://raw.githubusercontent.com/fcardinaux/the-128gb-club/main/";
  var TABS = { models: 1, runtimes: 1, agents: 1, training: 1, companions: 1, actors: 1, taxonomies: 1, glossary: 1, method: 1 };
  var PAGES = { "runtimes.md": "#runtimes", "agents.md": "#agents", "training.md": "#training", "companions.md": "#companions", "actors.md": "#actors", "glossary.md": "#glossary", "research-method.md": "#method", "model-comparison.md": "#models" };
  var loaded = {};
  // "Last update" above the tabs: the most recent date found in the data, models, tools and actors.
  var newest = "";
  function lastUpdate(dates) {
    dates.forEach(function (x) { if (/^\d{4}-\d{2}-\d{2}$/.test(x || "") && x > newest) newest = x; });
    if (newest) document.querySelector(".club-updated").textContent = "Last update: " + date(newest);
  }
  function loadJson(file) {
    return loaded[file] || (loaded[file] = fetch(RAW + file).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }));
  }
  [["software.json", ["runtimes", "agents", "training", "companions"]], ["actors.json", ["actors"]]].forEach(function (x) {
    loadJson(x[0]).then(function (d) {
      x[1].forEach(function (k) { lastUpdate((d[k] || []).map(function (r) { return r.checked; })); });
    }).catch(function () { delete loaded[x[0]]; });
  });

  function resolve(base, href) {
    var parts = base.split("/").slice(0, -1);
    href.split("/").forEach(function (x) { if (x === "..") parts.pop(); else if (x !== ".") parts.push(x); });
    return parts.join("/");
  }
  // In-repository links stay on this page when it can show the target, else go to GitHub.
  function fixLinks(el, path) {
    el.querySelectorAll("a[href]").forEach(function (a) {
      var h = a.getAttribute("href");
      if (/^https?:/.test(h)) { a.rel = "noopener"; return; }
      if (h.charAt(0) === "#") { a.href = REPO + path + h; a.rel = "noopener"; return; }
      var m = /^([^#]*)(#.*)?$/.exec(h), target = resolve(path, m[1]);
      var tm = /^taxonomies\/([\w-]+)\.md$/.exec(target), mm = /^models\/([\w.-]+)\.json$/.exec(target);
      if (PAGES[target] && !m[2]) a.href = PAGES[target];
      else if (tm && !m[2]) a.href = "#taxonomies/" + tm[1];
      else if (mm) a.href = "#" + mm[1];
      else { a.href = REPO + target + (m[2] || ""); a.rel = "noopener"; }
    });
    el.querySelectorAll("table").forEach(function (t) {
      var heads = Array.prototype.map.call(t.querySelectorAll("thead th"), function (h) { return h.textContent.trim(); });
      t.querySelectorAll("tbody tr").forEach(function (tr) {
        Array.prototype.forEach.call(tr.children, function (td, i) { if (heads[i]) td.setAttribute("data-label", heads[i]); });
      });
      var w = document.createElement("div"); w.className = "table-wrap";
      t.parentNode.insertBefore(w, t); w.appendChild(t);
    });
  }
  function loadDoc(box, path) {
    if (box.getAttribute("data-shown") === path) return;
    box.setAttribute("data-shown", path);
    if (!window.marked || !window.DOMPurify) {
      box.innerHTML = '<p><a href="' + REPO + path + '">Read it on GitHub</a>.</p>';
      return;
    }
    box.innerHTML = '<p class="empty">Loading…</p>';
    (loaded[path] || (loaded[path] = fetch(RAW + path).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })))
      .then(function (md) {
        if (box.getAttribute("data-shown") !== path) return;
        box.innerHTML = DOMPurify.sanitize(marked.parse(md)) +
          '<p class="doc-src">From <a href="' + REPO + path + '" rel="noopener">' + path + "</a> in the repository.</p>";
        fixLinks(box, path);
      })
      .catch(function () {
        delete loaded[path];
        box.innerHTML = '<p class="empty">Could not load it. <a href="' + REPO + path + '">Read it on GitHub</a>.</p>';
      });
  }
  // ------------------------------------------------------------ runtimes and agents (software.json)
  var USES = { coding: "Coding", assistant: "Personal assistant", general: "General" };
  var ACTOR_TYPES = { company: "Company", foundation: "Foundation", research: "Research", person: "Person", ai: "AI" };
  var ACTOR_FIELDS = { models: "Models", runtimes: "Runtimes and local tools", agents: "Agents", training: "Training tools", research: "Research", teaching: "Teaching", video: "Video channels", labelling: "Data labelling", hardware: "Hardware" };
  var software = {};

  function toolTags(r) { return (r.formats || r.local_models || r.frameworks || r.files).tags; }
  function kindName(kind) { return { training: "training tools", companions: "companion tools" }[kind] || kind; }
  function toolCard(r, kind) {
    var chips = '<span class="chip lic' + (r.licence["class"] === "other" ? " other" : "") + '">' +
      esc(r.licence["class"] === "other" ? "Other licence" : r.licence["class"]) + "</span>" +
      (r.version.date ? '<span class="chip">' + esc(month(r.version.date)) + "</span>" : "") +
      ((r.trains || r.control || {}).tags || []).concat(toolTags(r), r.platforms.tags).map(function (x) { return '<span class="chip">' + esc(x) + "</span>"; }).join("");
    var rows = [
      ["Licence", r.licence.text],
      ["Version", r.version.text + (r.version.date ? ", " + date(r.version.date) : "")],
      ["Platforms", r.platforms.text],
    ].concat(
      r.formats ? [["Model formats", r.formats.text]] : [],
      r.local_models ? [["Local models", r.local_models.text]] : [],
      r.trains ? [["Trains or labels", r.trains.text]] : [],
      r.methods ? [["Methods", r.methods.text]] : [],
      r.domains ? [["Domain", r.domains.text]] : [],
      r.control ? [["How a model drives it", r.control.text]] : [],
      r.files ? [["Files", r.files.text]] : [],
      r.frameworks ? [["Frameworks", r.frameworks.text]] : [], [
      ["Maintainers", r.maintainers], ["Funding", r.funding],
      ["What it downloads or sends", r.data], ["Published security advisories", r.advisories]
    ]).map(function (x) { return "<tr><th>" + esc(x[0]) + "</th><td>" + rich(x[1]) + "</td></tr>"; }).join("");
    var speeds = (r.speeds || []).map(function (s) {
      return "<li>" + rich(s.model) + ": " + rich(s.result) + " (" + link(s.source.url, s.source.label) + ")</li>";
    }).join("");
    return '<details class="model" id="' + esc(kind + "/" + r.id) + '"><summary>' +
      '<span class="head"><span class="name">' + esc(r.name) + '</span><span class="cat">' +
      esc((r.uses || (r.methods || r.domains || {}).tags || []).map(function (u) { return USES[u] || u; }).join(", ")) + "</span></span>" +
      '<span class="usage">' + rich(r.use) + '</span><span class="chips">' + chips + "</span></summary>" +
      '<div class="body"><div class="facts-wrap"><table class="facts">' + rows + "</table></div>" +
      (speeds ? '<h4>Speeds claimed by the authors</h4><p class="note">Tokens per second on an M5 Max, measured by the authors with their own settings: not comparable between runtimes, not checked independently.</p><ul>' + speeds + "</ul>" : "") +
      '<h4>Sources</h4><p class="note">' + r.sources.map(function (s) { return link(s.url, s.label); }).join(" · ") +
      ". Read on " + esc(date(r.checked)) + ".</p>" +
      '<p class="permalink"><a href="#' + esc(kind + "/" + r.id) + '">Link to this ' + esc(r.kind === "training" || r.kind === "companion" ? "tool" : r.kind) + '</a> · <a href="' + REPO + esc(kind + "/" + r.id) +
      '.json" rel="noopener">Record on GitHub</a></p></div></details>';
  }
  function countries(r) { return r.country ? r.country.split(", ") : []; }
  function actorCard(r) {
    var names = {};
    software.actors.forEach(function (x) { names[x.id] = x.name; });
    var related = r.actors.map(function (x) { return '<a href="#actors/' + esc(x) + '">' + esc(names[x] || x) + "</a>"; })
      .concat(r.tools.map(function (x) { return '<a href="#' + esc(x) + '">' + esc(software.toolNames[x] || x) + "</a>"; })).join(" · ");
    var org = r.type !== "person" && r.type !== "ai";
    var links = (r.links || []).concat(r.wikipedia ? [r.wikipedia] : []).map(function (s) { return link(s.url, s.label); }).join(" · ");
    var rows = [["Role", rich(r.role)]];
    if (links) rows.push(["Links", links]);
    if (org) rows.push(["People", rich(r.people || "Not found")], ["Funding", rich(r.funding || "Not found")]);
    if (r.fields) rows.push(["Field", r.fields.map(function (x) { return esc(ACTOR_FIELDS[x] || x); }).join(", ")]);
    if (r.content_languages) rows.push(["Content language", esc(r.content_languages.join(", "))]);
    if (r.type !== "ai") rows.push(["Country", esc(r.country || "Not found")]);
    if (related) rows.push(["Related", related]);
    return '<details class="model" id="' + esc("actors/" + r.id) + '"><summary>' +
      '<span class="head"><span class="name">' + esc(r.name) + '</span><span class="cat">' + esc(ACTOR_TYPES[r.type] || r.type) + "</span></span>" +
      '<span class="usage">' + rich(r.summary) + '</span><span class="chips">' +
      countries(r).concat(r.tools.map(function (x) { return software.toolNames[x] || x; })).map(function (x) { return '<span class="chip">' + esc(x) + "</span>"; }).join("") +
      '</span></summary><div class="body"><div class="facts-wrap"><table class="facts">' +
      rows.map(function (x) { return "<tr><th>" + x[0] + "</th><td>" + x[1] + "</td></tr>"; }).join("") + "</table></div>" +
      '<h4>Sources</h4><p class="note">' + r.sources.map(function (s) { return link(s.url, s.label); }).join(" · ") + ". Read on " + esc(date(r.checked)) + ".</p>" +
      '<p class="permalink"><a href="#' + esc("actors/" + r.id) + '">Link to this entry</a> · <a href="' + REPO + esc("actors/" + r.id) +
      '.json" rel="noopener">Record on GitHub</a></p></div></details>';
  }
  function actorMatches(r, f) {
    if (f.type && r.type !== f.type) return false;
    if (f.field && (r.fields || []).indexOf(f.field) < 0) return false;
    if (f.language && (r.content_languages || []).indexOf(f.language) < 0) return false;
    if (f.country && countries(r).indexOf(f.country) < 0) return false;
    var hay = [r.name, r.id, r.summary, r.role, r.people].concat(r.tools.map(function (x) { return software.toolNames[x]; })).join(" ").toLowerCase();
    return f.q.trim().toLowerCase().split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
  }
  function toolMatches(r, f) {
    if (f.use && (r.uses || []).indexOf(f.use) < 0) return false;
    if (f.domain && r.domains.tags.indexOf(f.domain) < 0) return false;
    if (f.control && r.control.tags.indexOf(f.control) < 0) return false;
    if (f.trains && r.trains.tags.indexOf(f.trains) < 0) return false;
    if (f.method && r.methods.tags.indexOf(f.method) < 0) return false;
    if (f.tags && toolTags(r).indexOf(f.tags) < 0) return false;
    if (f.platform && r.platforms.tags.indexOf(f.platform) < 0) return false;
    if (f.licence && r.licence["class"] !== f.licence) return false;
    var hay = [r.name, r.id, r.command, r.use, r.maintainers].join(" ").toLowerCase();
    return f.q.trim().toLowerCase().split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
  }
  function updateTools(box) {
    var kind = box.getAttribute("data-software"), all = software[kind], f = { q: "" };
    var lang = box.querySelector("[data-k=language]");
    if (lang) { // only useful for courses and videos
      var field = box.querySelector("[data-k=field]").value;
      lang.parentNode.hidden = field !== "teaching" && field !== "video";
      if (lang.parentNode.hidden) lang.value = "";
    }
    box.querySelectorAll(".filters [data-k]").forEach(function (e) { f[e.getAttribute("data-k")] = e.value; });
    var list = all.filter(function (r) { return kind === "actors" ? actorMatches(r, f) : toolMatches(r, f); });
    if (f.sort === "new") list.sort(function (a, b) { return String(b.version.date || "").localeCompare(String(a.version.date || "")); });
    box.querySelector("[data-k=count]").textContent = list.length === all.length ? all.length + " " + kindName(kind) : list.length + " of " + all.length + " " + kindName(kind);
    box.querySelector("[data-k=list]").innerHTML = list.length ? list.map(function (r) { return kind === "actors" ? actorCard(r) : toolCard(r, kind); }).join("")
      : '<p class="empty">Nothing matches these filters.</p>';
  }
  function resetTools(box) {
    box.querySelectorAll(".filters [data-k]").forEach(function (e) { e.value = ""; });
    updateTools(box);
  }
  function openTool(box, id) {
    if (!id) return;
    var key = box.getAttribute("data-software") + "/" + id;
    if (!document.getElementById(key)) resetTools(box);
    var el = document.getElementById(key);
    if (el) { el.open = true; el.scrollIntoView({ block: "start" }); }
  }
  function showTools(box, id) {
    if (box.classList.contains("ready")) { openTool(box, id); return; }
    var kind = box.getAttribute("data-software");
    var file = kind === "actors" ? "actors.json" : "software.json";
    loadJson(file)
      .then(function (d) {
        if (kind === "actors") { software.actors = d.actors; software.toolNames = d.tools; }
        else { software.runtimes = d.runtimes; software.agents = d.agents; software.training = d.training || []; software.companions = d.companions || []; }
        if (!box.classList.contains("ready")) {
          if (kind === "actors") {
            var seen = {};
            d.actors.forEach(function (r) { countries(r).forEach(function (c) { seen[c] = (seen[c] || 0) + 1; }); });
            Object.keys(seen).sort().forEach(function (c) {
              var o = document.createElement("option");
              o.value = c; o.textContent = c + " (" + seen[c] + ")";
              box.querySelector("[data-k=country]").appendChild(o);
            });
          }
          ["input", "change"].forEach(function (ev) { box.querySelector(".filters").addEventListener(ev, function () { updateTools(box); }); });
          box.querySelector("[data-k=reset]").addEventListener("click", function () { resetTools(box); });
          box.classList.add("ready");
          updateTools(box);
        }
        openTool(box, id);
      })
      .catch(function () {
        delete loaded[file];
        box.querySelector("[data-k=count]").textContent = "";
        box.querySelector("[data-k=list]").innerHTML = '<p class="empty">The list could not be loaded. See the <a href="' + REPO + kind + '.md">table on GitHub</a>.</p>';
      });
  }
  function show(tab, sub) {
    document.querySelectorAll(".club-tabs [data-tab]").forEach(function (a) {
      a.setAttribute("aria-selected", a.getAttribute("data-tab") === tab ? "true" : "false");
    });
    document.querySelectorAll(".club-panel").forEach(function (p) { p.hidden = p.getAttribute("data-panel") !== tab; });
    var box = document.querySelector('[data-doc-target="' + tab + '"][data-doc-src]');
    if (box) loadDoc(box, box.getAttribute("data-doc-src"));
    var tools = document.querySelector('[data-software="' + tab + '"]');
    if (tools) showTools(tools, sub);
    if (tab === "taxonomies") {
      var links = document.querySelectorAll(".tax-list a");
      var chosen = sub ? "taxonomies/" + sub + ".md" : links[0].getAttribute("data-doc");
      links.forEach(function (a) { a.setAttribute("aria-current", a.getAttribute("data-doc") === chosen ? "true" : "false"); });
      loadDoc(document.querySelector('[data-doc-target="taxonomies"]'), chosen);
    }
  }
  function route() {
    var h = decodeURIComponent(location.hash.slice(1)), parts = h.split("/");
    if (TABS[parts[0]]) {
      show(parts[0], parts[1]);
      if ((parts[1] || parts[0] !== "models") && !(parts[1] && document.querySelector('[data-software="' + parts[0] + '"]'))) {
        var nav = document.querySelector(".club-tabs");
        if (nav && nav.getBoundingClientRect().top < 0) nav.scrollIntoView({ block: "start" });
      }
    } else { show("models"); openHash(); }
  }
  window.addEventListener("hashchange", route);
  route();
})();
