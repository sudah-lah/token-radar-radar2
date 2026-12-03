/* Token Radar radar-3 dashboard.
   Reads the board data written beside this page by main.ts, then renders
   the ranked board, filters, sorting, spotlight and per-protocol detail.
   No network calls are made here; everything comes from the local data.

   The model, as this page shows it (see renderPeers and recomputeNote):
     peer multiple = median market-cap/TVL of the live-token protocols in
       the same category (>= 3 live peers, capped at 0.60); categories with
       fewer live peers use the whole-market median (0.169 here).
     implied value = TVL x peer multiple x growth multiplier
                     x maturity multiplier x chain multiplier.
   Each row's detail view recomputes its own number from the same figures,
   so the board can be checked row by row. */
(function () {
  "use strict";

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function money(v) {
    var n = Number(v);
    if (!isFinite(n)) return "—";
    if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6) return "$" + (n / 1e6).toFixed(1) + "M";
    if (n >= 1e3) return "$" + (n / 1e3).toFixed(1) + "K";
    return "$" + Math.round(n).toLocaleString("en-US");
  }
  function fullMoney(v) {
    var n = Number(v);
    return isFinite(n) ? "$" + Math.round(n).toLocaleString("en-US") : "—";
  }
  function pct(v) {
    var n = Number(v);
    if (!isFinite(n)) return "—";
    return (n > 0 ? "+" : "") + n.toFixed(1) + "%";
  }
  function chainsOf(row) {
    if (Array.isArray(row.chains)) return row.chains;
    if (typeof row.chains === "string" && row.chains) return row.chains.split(",").map(function (c) { return c.trim(); });
    return [];
  }
  function isLive(row) {
    var s = String(row.token_status || "").toLowerCase();
    if (s.indexOf("live") !== -1) return true;
    if (s.indexOf("pre") !== -1) return false;
    return row.mcap_usd != null && Number(row.mcap_usd) > 0;
  }
  function normRows(raw) {
    if (Array.isArray(raw)) return raw;
    if (!raw || typeof raw !== "object") return [];
    if (Array.isArray(raw.rows)) return raw.rows;
    if (Array.isArray(raw.board)) return raw.board;
    if (Array.isArray(raw.protocols)) return raw.protocols;
    if (Array.isArray(raw.data)) return raw.data;
    return [];
  }
  function findData() {
    var names = ["RADAR_DATA", "BOARD_DATA", "TOKEN_RADAR", "RADAR", "DATA", "BOARD", "DASHBOARD_DATA", "RADAR2_DATA", "MODEL_DATA", "RADAR_BOARD"];
    var i, v;
    for (i = 0; i < names.length; i++) {
      try {
        v = window[names[i]];
        if (v && normRows(v).length) return v;
      } catch (e) { /* try the next name */ }
      try {
        v = eval("typeof " + names[i] + " !== 'undefined' ? " + names[i] + " : null");
        if (v && normRows(v).length) return v;
      } catch (e) { /* try the next name */ }
    }
    var keys = Object.keys(window);
    for (i = 0; i < keys.length; i++) {
      try {
        v = window[keys[i]];
        if (v && typeof v === "object" && normRows(v).length) return v;
      } catch (e) { /* ignore */ }
    }
    return null;
  }
  function findWatchlist(raw) {
    var slugs = {};
    var addList = function (list) {
      if (!Array.isArray(list)) return;
      list.forEach(function (item) {
        if (typeof item === "string") slugs[item] = true;
        else if (item && typeof item === "object" && item.slug) slugs[item.slug] = true;
      });
    };
    if (raw && typeof raw === "object") {
      ["watchlist", "watchlist_slugs", "watch", "watchlistSlugs"].forEach(function (k) { addList(raw[k]); });
      Object.keys(raw).forEach(function (k) {
        var val = raw[k];
        if (Array.isArray(val) && val.length >= 10 && val.length <= 100 && val.every(function (x) { return typeof x === "string"; })) addList(val);
      });
    }
    return slugs;
  }

  var raw = findData();
  var rows = normRows(raw).slice();
  var watchSlugs = findWatchlist(raw);
  rows.forEach(function (r) {
    if (r.watchlist === true || r.is_watchlist === true) watchSlugs[r.slug] = true;
  });

  var $ = function (id) { return document.getElementById(id); };
  var state = { q: "", category: "", chain: "", sort: "implied", watchOnly: false, tab: "pre" };

  var meta = $("metaLine");
  if (meta) {
    var asOf = (raw && (raw.as_of || raw.asOf || raw.snapshot_date)) || "14 Nov 2026";
    meta.textContent = "Snapshot " + asOf + " · " + rows.length + " ranked rows · " + Object.keys(watchSlugs).length + " watchlist";
  }

  function fillSelect(el, values) {
    values.sort().forEach(function (val) {
      var opt = document.createElement("option");
      opt.value = val;
      opt.textContent = val;
      el.appendChild(opt);
    });
  }
  var cats = {}, chains = {};
  rows.forEach(function (r) {
    if (r.category) cats[r.category] = true;
    chainsOf(r).forEach(function (c) { if (c) chains[c] = true; });
  });
  fillSelect($("categoryFilter"), Object.keys(cats));
  fillSelect($("chainFilter"), Object.keys(chains));

  function filtered() {
    var q = state.q.trim().toLowerCase();
    var out = rows.filter(function (r) {
      if (state.tab === "pre" && isLive(r)) return false;
      if (state.tab === "live" && !isLive(r)) return false;
      if (state.watchOnly && !watchSlugs[r.slug]) return false;
      if (state.category && r.category !== state.category) return false;
      if (state.chain && chainsOf(r).indexOf(state.chain) === -1) return false;
      if (q) {
        var hay = ((r.name || "") + " " + (r.slug || "") + " " + (r.category || "")).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
    var key = state.sort;
    out.sort(function (a, b) {
      if (key === "tvl") return (Number(b.tvl_usd) || 0) - (Number(a.tvl_usd) || 0);
      if (key === "growth") return (Number(b.change_7d) || 0) - (Number(a.change_7d) || 0);
      if (key === "age") return (Number(b.age_days) || 0) - (Number(a.age_days) || 0);
      if (key === "name") return String(a.name || "").localeCompare(String(b.name || ""));
      return (Number(b.implied_value_usd) || 0) - (Number(a.implied_value_usd) || 0);
    });
    return out;
  }

  function renderSpotlight() {
    var list = $("spotList");
    list.innerHTML = "";
    var top = rows.filter(function (r) { return !isLive(r); })
      .sort(function (a, b) { return (Number(b.implied_value_usd) || 0) - (Number(a.implied_value_usd) || 0); })
      .slice(0, 10);
    top.forEach(function (r) {
      var li = document.createElement("li");
      li.tabIndex = 0;
      li.innerHTML = '<span class="spot-rank">#' + escapeHtml(r.rank) + ' · FARM FIRST</span>' +
        '<span class="spot-name">' + escapeHtml(r.name) + '</span>' +
        '<span class="spot-value">' + escapeHtml(money(r.implied_value_usd)) + ' implied · ' + escapeHtml(r.category || "") + '</span>';
      li.addEventListener("click", function () { openDetail(r); });
      li.addEventListener("keydown", function (e) { if (e.key === "Enter") openDetail(r); });
      list.appendChild(li);
    });
  }

  function renderBoard() {
    var list = filtered();
    var body = $("boardBody");
    body.innerHTML = "";
    list.forEach(function (r) {
      var tr = document.createElement("tr");
      var g = Number(r.change_7d);
      var cls = isFinite(g) ? (g >= 0 ? "pos" : "neg") : "";
      var badge = watchSlugs[r.slug] ? '<span class="watch-badge">WATCHLIST</span>' : "";
      tr.innerHTML =
        '<td class="num">' + escapeHtml(r.rank) + '</td>' +
        '<td><span class="row-name">' + escapeHtml(r.name) + '</span>' + badge +
        '<span class="row-slug">' + escapeHtml(r.slug || "") + '</span></td>' +
        '<td class="chip">' + escapeHtml(r.category || "—") + '</td>' +
        '<td class="chip">' + escapeHtml(chainsOf(r).slice(0, 3).join(", ") + (chainsOf(r).length > 3 ? " +" + (chainsOf(r).length - 3) : "")) + '</td>' +
        '<td class="num">' + escapeHtml(money(r.tvl_usd)) + '</td>' +
        '<td class="num ' + cls + '">' + escapeHtml(pct(r.change_7d)) + '</td>' +
        '<td class="num">' + escapeHtml(r.age_days != null ? r.age_days + "d" : "—") + '</td>' +
        '<td class="num"><strong>' + escapeHtml(money(r.implied_value_usd)) + '</strong></td>';
      tr.addEventListener("click", function () { openDetail(r); });
      body.appendChild(tr);
    });
    $("emptyNote").hidden = list.length > 0;
    $("countLine").textContent = list.length + " of " + rows.length + " protocols shown · " +
      (state.tab === "pre" ? "pre-token" : "live-token") + (state.watchOnly ? " · watchlist only" : "");
  }

  function modelRows(r) {
    var m = r.model;
    if (!m || typeof m !== "object") return "";
    var html = "";
    Object.keys(m).forEach(function (k) {
      var val = m[k];
      var label = k.replace(/_/g, " ");
      var shown = typeof val === "number" ? (Math.abs(val) < 10 ? val.toFixed(4) : val.toLocaleString("en-US")) : escapeHtml(val);
      html += "<div><dt>" + escapeHtml(label) + "</dt><dd>" + shown + "</dd></div>";
    });
    return html ? '<dl class="kv">' + html + "</dl>" : "";
  }
  function recomputeNote(r) {
    var m = r.model;
    if (!m) return "";
    var need = ["peer_multiple", "growth_multiplier", "maturity_multiplier", "chain_multiplier"];
    for (var i = 0; i < need.length; i++) if (typeof m[need[i]] !== "number") return "";
    var calc = Math.round(Number(r.tvl_usd) * m.peer_multiple * m.growth_multiplier * m.maturity_multiplier * m.chain_multiplier);
    var ok = calc === Number(r.implied_value_usd);
    return "<p class=\"legend\">Recomputed from the same figures: " + escapeHtml(fullMoney(calc)) +
      (ok ? " — matches the board value." : " — board shows " + escapeHtml(fullMoney(r.implied_value_usd)) + ".") + "</p>";
  }
  function renderPeers() {
    var el = $("peerTable");
    if (!el || !raw) return;
    var list = Array.isArray(raw.peer_multiples) ? raw.peer_multiples : [];
    if (!list.length) { el.innerHTML = ""; return; }
    var html = "<table class=\"peers\"><thead><tr><th>Category</th><th class=\"num\">Live peers</th><th class=\"num\">Peer multiple</th></tr></thead><tbody>";
    list.slice(0, 12).forEach(function (p) {
      html += "<tr><td>" + escapeHtml(p.category) + "</td><td class=\"num\">" + escapeHtml(p.peers) + "</td><td class=\"num\">" + Number(p.multiple).toFixed(3) + "×</td></tr>";
    });
    html += "</tbody></table><p class=\"legend\">Peer multiple = median market-cap/TVL of the live-token protocols in that category (at least 3 peers, capped at 0.600×). Categories with fewer live peers use the whole-market median of " + escapeHtml(raw.overall_peer_multiple != null ? Number(raw.overall_peer_multiple).toFixed(3) : "0.169") + "×.</p>";
    el.innerHTML = html;
  }
  function whyRank(r) {
    var g = Number(r.change_7d);
    var grow = isFinite(g) ? (g >= 0 ? "grew " + pct(g) + " in the last 7 days" : "fell " + pct(g) + " in the last 7 days") : "has no recent growth figure";
    var age = r.age_days != null ? r.age_days + " days without a token" : "an unknown time without a token";
    var nChains = chainsOf(r).length;
    return "Rank #" + r.rank + " because " + r.name + " holds " + money(r.tvl_usd) + " of TVL in " +
      (r.category || "its category") + ", " + grow + ", has run for " + age +
      ", and reaches " + nChains + (nChains === 1 ? " chain" : " chains") +
      " — so its launch would be worth " + money(r.implied_value_usd) + " on this model.";
  }

  function openDetail(r) {
    var body = $("drawerBody");
    var steps = Array.isArray(r.farm_steps) ? r.farm_steps : [];
    var stepsHtml = steps.map(function (s) {
      return "<li>" + escapeHtml(s) + "</li>";
    }).join("");
    var liveNote = isLive(r)
      ? "<p class=\"legend\">This protocol already has a live token" + (r.mcap_usd ? " (market cap " + escapeHtml(money(r.mcap_usd)) + ")" : "") + ", so it is shown here for reference and never enters the ranking.</p>"
      : "";
    body.innerHTML =
      "<h2>" + escapeHtml(r.name) + "</h2>" +
      '<p class="sub">Rank #' + escapeHtml(r.rank) + " · " + escapeHtml(r.slug || "") + " · " + escapeHtml(r.category || "") +
      (watchSlugs[r.slug] ? " · WATCHLIST" : "") + "</p>" +
      '<dl class="kv">' +
      "<div><dt>Implied value</dt><dd>" + escapeHtml(fullMoney(r.implied_value_usd)) + "</dd></div>" +
      "<div><dt>TVL</dt><dd>" + escapeHtml(fullMoney(r.tvl_usd)) + "</dd></div>" +
      "<div><dt>7-day growth</dt><dd>" + escapeHtml(pct(r.change_7d)) + "</dd></div>" +
      "<div><dt>Age</dt><dd>" + escapeHtml(r.age_days != null ? r.age_days + " days" : "—") + "</dd></div>" +
      "<div><dt>Chains</dt><dd>" + escapeHtml(chainsOf(r).join(", ") || "—") + "</dd></div>" +
      "<div><dt>Status</dt><dd>" + escapeHtml(isLive(r) ? "Live token" : "Pre-token") + "</dd></div>" +
      "</dl>" + modelRows(r) + recomputeNote(r) +
      '<p class="why">' + escapeHtml(whyRank(r)) + "</p>" + liveNote +
      "<h2>Farm plan — 7 steps</h2><ol class=\"farm\">" + stepsHtml + "</ol>";
    $("drawer").hidden = false;
    $("scrim").hidden = false;
  }
  function closeDetail() {
    $("drawer").hidden = true;
    $("scrim").hidden = true;
  }

  $("searchBox").addEventListener("input", function (e) { state.q = e.target.value; renderBoard(); });
  $("categoryFilter").addEventListener("change", function (e) { state.category = e.target.value; renderBoard(); });
  $("chainFilter").addEventListener("change", function (e) { state.chain = e.target.value; renderBoard(); });
  $("sortSelect").addEventListener("change", function (e) { state.sort = e.target.value; renderBoard(); });
  $("watchOnly").addEventListener("change", function (e) { state.watchOnly = e.target.checked; renderBoard(); });
  $("tabPre").addEventListener("click", function () {
    state.tab = "pre";
    $("tabPre").classList.add("active"); $("tabLive").classList.remove("active");
    $("tabPre").setAttribute("aria-selected", "true"); $("tabLive").setAttribute("aria-selected", "false");
    renderBoard();
  });
  $("tabLive").addEventListener("click", function () {
    state.tab = "live";
    $("tabLive").classList.add("active"); $("tabPre").classList.remove("active");
    $("tabLive").setAttribute("aria-selected", "true"); $("tabPre").setAttribute("aria-selected", "false");
    renderBoard();
  });
  $("drawerClose").addEventListener("click", closeDetail);
  $("scrim").addEventListener("click", closeDetail);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeDetail(); });

  renderSpotlight();
  renderPeers();
  renderBoard();
})();
