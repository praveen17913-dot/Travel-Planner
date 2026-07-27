/* ============================================================
   WAYPOINT — app.js
   All state persists to localStorage under the "wp:" prefix.
   Weather: Open-Meteo (no API key required).
   Map: Leaflet + OpenStreetMap tiles + Nominatim geocoding.
   ============================================================ */

(function () {
  "use strict";

  /* ---------- tiny storage helpers ---------- */
  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem("wp:" + key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem("wp:" + key, JSON.stringify(value)); }
      catch (e) { /* storage unavailable, fail silently */ }
    }
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const uid = () => Math.random().toString(36).slice(2, 10);
  const money = (n) => "$" + (Number(n) || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

  /* ============================================================
     TABS
     ============================================================ */
  function initTabs() {
    const tabs = $$(".tab");
    tabs.forEach(tab => {
      tab.addEventListener("click", () => {
        tabs.forEach(t => t.classList.remove("active"));
        $$(".panel").forEach(p => p.classList.remove("active"));
        tab.classList.add("active");
        $("#panel-" + tab.dataset.tab).classList.add("active");
      });
    });
  }

  /* ============================================================
     TRIP HEADER (boarding pass)
     ============================================================ */
  function initTripHeader() {
    const trip = store.get("trip", { name: "", destination: "", start: "", end: "" });
    $("#tripName").value = trip.name;
    $("#tripDestination").value = trip.destination;
    $("#tripStart").value = trip.start;
    $("#tripEnd").value = trip.end;
    updateTripStatus(trip);

    ["tripName", "tripDestination", "tripStart", "tripEnd"].forEach(id => {
      $("#" + id).addEventListener("input", () => {
        const t = {
          name: $("#tripName").value,
          destination: $("#tripDestination").value,
          start: $("#tripStart").value,
          end: $("#tripEnd").value
        };
        store.set("trip", t);
        updateTripStatus(t);
      });
    });
  }

  function updateTripStatus(trip) {
    const daysEl = $("#tripDays");
    const statusEl = $("#tripStatus");
    if (trip.start && trip.end) {
      const start = new Date(trip.start + "T00:00:00");
      const end = new Date(trip.end + "T00:00:00");
      const diff = Math.round((end - start) / 86400000);
      daysEl.textContent = diff >= 0 ? diff + (diff === 1 ? " day" : " days") : "—";

      const today = new Date(); today.setHours(0,0,0,0);
      if (diff < 0) statusEl.textContent = "Check dates";
      else if (today < start) statusEl.textContent = "Upcoming";
      else if (today > end) statusEl.textContent = "Completed";
      else statusEl.textContent = "In progress";
    } else {
      daysEl.textContent = "—";
      statusEl.textContent = "Planning";
    }
  }

  /* ============================================================
     ITINERARY
     ============================================================ */
  function initItinerary() {
    const listEl = $("#itineraryList");

    function render() {
      const days = store.get("itinerary", []);
      days.sort((a, b) => (a.date || "").localeCompare(b.date || ""));
      listEl.innerHTML = "";

      if (days.length === 0) {
        listEl.innerHTML = '<p class="empty-note">No days planned yet. Add your first day above.</p>';
        return;
      }

      days.forEach(day => {
        const card = document.createElement("div");
        card.className = "day-card";
        const dateLabel = day.date
          ? new Date(day.date + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })
          : "No date";

        card.innerHTML = `
          <div class="day-card__head">
            <div class="day-card__title">${escapeHtml(day.title || "Untitled day")}</div>
            <div class="day-card__date">${dateLabel}</div>
            <button class="btn-icon" data-remove-day="${day.id}" title="Remove day">✕</button>
          </div>
          <div class="day-card__stops"></div>
          <div class="day-card__add">
            <input type="time" class="time" data-stop-time="${day.id}">
            <input type="text" placeholder="Add a stop or activity" data-stop-text="${day.id}">
            <button class="btn btn--ghost" data-stop-add="${day.id}">+ Stop</button>
          </div>
        `;

        const stopsEl = card.querySelector(".day-card__stops");
        (day.stops || []).forEach(stop => {
          const row = document.createElement("div");
          row.className = "stop-row";
          row.innerHTML = `
            <span class="stop-row__time">${stop.time || ""}</span>
            <span class="stop-row__text">${escapeHtml(stop.text)}</span>
            <button class="btn-icon" data-remove-stop="${day.id}|${stop.id}" title="Remove">✕</button>
          `;
          stopsEl.appendChild(row);
        });

        listEl.appendChild(card);
      });
    }

    listEl.addEventListener("click", (e) => {
      const days = store.get("itinerary", []);

      const removeDayId = e.target.getAttribute("data-remove-day");
      if (removeDayId) {
        store.set("itinerary", days.filter(d => d.id !== removeDayId));
        render();
        return;
      }

      const removeStop = e.target.getAttribute("data-remove-stop");
      if (removeStop) {
        const [dayId, stopId] = removeStop.split("|");
        const day = days.find(d => d.id === dayId);
        if (day) day.stops = (day.stops || []).filter(s => s.id !== stopId);
        store.set("itinerary", days);
        render();
        return;
      }

      const addStopDayId = e.target.getAttribute("data-stop-add");
      if (addStopDayId) {
        const textInput = listEl.querySelector(`[data-stop-text="${addStopDayId}"]`);
        const timeInput = listEl.querySelector(`[data-stop-time="${addStopDayId}"]`);
        const text = textInput.value.trim();
        if (!text) return;
        const day = days.find(d => d.id === addStopDayId);
        if (day) {
          day.stops = day.stops || [];
          day.stops.push({ id: uid(), text, time: timeInput.value });
        }
        store.set("itinerary", days);
        render();
      }
    });

    $("#addDayBtn").addEventListener("click", () => {
      const date = $("#dayDate").value;
      const title = $("#dayTitle").value.trim();
      if (!date && !title) return;
      const days = store.get("itinerary", []);
      days.push({ id: uid(), date, title: title || "Untitled day", stops: [] });
      store.set("itinerary", days);
      $("#dayTitle").value = "";
      render();
    });

    render();
  }

  /* ============================================================
     BUDGET
     ============================================================ */
  function initBudget() {
    const listEl = $("#budgetList");

    function render() {
      const total = Number(store.get("budgetTotal", 0)) || 0;
      const categories = store.get("budgetCategories", []);
      const allocated = categories.reduce((sum, c) => sum + Number(c.amount || 0), 0);
      const pct = total > 0 ? Math.min(100, Math.round((allocated / total) * 100)) : 0;

      $("#totalBudget").value = total || "";
      $("#budgetAllocated").textContent = money(allocated);
      $("#budgetTotalLabel").textContent = money(total);
      $("#budgetMeterBar").style.width = pct + "%";
      $("#budgetMeterCaption").textContent = total > 0
        ? `${pct}% allocated${allocated > total ? " — over budget" : ""}`
        : "Set a total budget to track allocation";
      $("#budgetMeterBar").style.background = (allocated > total && total > 0)
        ? "linear-gradient(90deg,#B23A2E,#8a2c22)"
        : "";

      listEl.innerHTML = "";
      if (categories.length === 0) {
        listEl.innerHTML = '<p class="empty-note">No categories yet. Add lodging, food, transport, activities…</p>';
      } else {
        categories.forEach(c => {
          const row = document.createElement("div");
          row.className = "category-row";
          row.innerHTML = `
            <span class="category-row__name">${escapeHtml(c.name)}</span>
            <span class="category-row__amount">${money(c.amount)}</span>
            <button class="btn-icon" data-remove-cat="${c.id}" title="Remove">✕</button>
          `;
          listEl.appendChild(row);
        });
      }

      refreshExpenseCategoryOptions(categories);
    }

    $("#totalBudget").addEventListener("input", () => {
      store.set("budgetTotal", Number($("#totalBudget").value) || 0);
      render();
    });

    $("#addBudgetBtn").addEventListener("click", () => {
      const name = $("#budgetCategory").value.trim();
      const amount = Number($("#budgetAmount").value) || 0;
      if (!name) return;
      const categories = store.get("budgetCategories", []);
      categories.push({ id: uid(), name, amount });
      store.set("budgetCategories", categories);
      $("#budgetCategory").value = "";
      $("#budgetAmount").value = "";
      render();
    });

    listEl.addEventListener("click", (e) => {
      const removeId = e.target.getAttribute("data-remove-cat");
      if (removeId) {
        const categories = store.get("budgetCategories", []).filter(c => c.id !== removeId);
        store.set("budgetCategories", categories);
        render();
      }
    });

    render();
    return render; // exposed so expenses module can trigger a re-render on category changes
  }

  /* ============================================================
     EXPENSES
     ============================================================ */
  function refreshExpenseCategoryOptions(categories) {
    const select = $("#expenseCategory");
    const current = select.value;
    select.innerHTML = '<option value="">Category…</option>';
    categories.forEach(c => {
      const opt = document.createElement("option");
      opt.value = c.name;
      opt.textContent = c.name;
      select.appendChild(opt);
    });
    const opt = document.createElement("option");
    opt.value = "Other";
    opt.textContent = "Other";
    select.appendChild(opt);
    if ([...select.options].some(o => o.value === current)) select.value = current;
  }

  function initExpenses() {
    const listEl = $("#expenseList");
    const totalsEl = $("#expenseTotals");

    function render() {
      const expenses = store.get("expenses", []);
      const total = store.get("budgetTotal", 0);
      const spent = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);

      listEl.innerHTML = "";
      if (expenses.length === 0) {
        listEl.innerHTML = '<tr><td colspan="5" class="empty-note">No expenses logged yet.</td></tr>';
      } else {
        expenses.slice().sort((a, b) => (b.date || "").localeCompare(a.date || "")).forEach(exp => {
          const tr = document.createElement("tr");
          tr.innerHTML = `
            <td>${exp.date || "—"}</td>
            <td>${escapeHtml(exp.desc)}</td>
            <td>${escapeHtml(exp.category || "Other")}</td>
            <td class="amount">${money(exp.amount)}</td>
            <td><button class="btn-icon" data-remove-exp="${exp.id}" title="Remove">✕</button></td>
          `;
          listEl.appendChild(tr);
        });
      }

      totalsEl.innerHTML = `
        <div class="total-chip">Spent <strong>${money(spent)}</strong></div>
        <div class="total-chip ${total > 0 && spent > total ? "over" : ""}">Remaining <strong>${money(total - spent)}</strong></div>
        <div class="total-chip">Budget <strong>${money(total)}</strong></div>
      `;
    }

    $("#addExpenseBtn").addEventListener("click", () => {
      const date = $("#expenseDate").value;
      const desc = $("#expenseDesc").value.trim();
      const category = $("#expenseCategory").value;
      const amount = Number($("#expenseAmount").value) || 0;
      if (!desc || amount <= 0) return;
      const expenses = store.get("expenses", []);
      expenses.push({ id: uid(), date, desc, category, amount });
      store.set("expenses", expenses);
      $("#expenseDesc").value = "";
      $("#expenseAmount").value = "";
      render();
    });

    listEl.addEventListener("click", (e) => {
      const removeId = e.target.getAttribute("data-remove-exp");
      if (removeId) {
        store.set("expenses", store.get("expenses", []).filter(x => x.id !== removeId));
        render();
      }
    });

    render();
  }

  /* ============================================================
     WEATHER — Open-Meteo (free, no API key)
     ============================================================ */
  function initWeather() {
    const statusEl = $("#weatherStatus");
    const nowEl = $("#weatherNow");
    const forecastEl = $("#weatherForecast");

    const WEATHER_CODES = {
      0: ["Clear sky", "☀️"], 1: ["Mostly clear", "🌤"], 2: ["Partly cloudy", "⛅"], 3: ["Overcast", "☁️"],
      45: ["Fog", "🌫"], 48: ["Fog", "🌫"],
      51: ["Light drizzle", "🌦"], 53: ["Drizzle", "🌦"], 55: ["Dense drizzle", "🌦"],
      61: ["Light rain", "🌧"], 63: ["Rain", "🌧"], 65: ["Heavy rain", "🌧"],
      71: ["Light snow", "🌨"], 73: ["Snow", "🌨"], 75: ["Heavy snow", "❄️"],
      80: ["Rain showers", "🌦"], 81: ["Rain showers", "🌦"], 82: ["Violent showers", "⛈"],
      95: ["Thunderstorm", "⛈"], 96: ["Thunderstorm, hail", "⛈"], 99: ["Thunderstorm, hail", "⛈"]
    };
    const describe = code => WEATHER_CODES[code] || ["—", "🌡"];

    async function search(city) {
      if (!city) { statusEl.textContent = "Enter a city to check its forecast."; return; }
      statusEl.textContent = "Looking up " + city + "…";
      nowEl.classList.remove("show");
      forecastEl.innerHTML = "";
      try {
        const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`);
        const geo = await geoRes.json();
        if (!geo.results || geo.results.length === 0) {
          statusEl.textContent = `Couldn't find "${city}". Try a different spelling.`;
          return;
        }
        const place = geo.results[0];
        const wxRes = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto`);
        const wx = await wxRes.json();

        const [desc, icon] = describe(wx.current.weather_code);
        statusEl.textContent = "";
        nowEl.classList.add("show");
        const placeLabel = [place.name, place.admin1, place.country].filter(Boolean).join(", ");
        nowEl.innerHTML = `
          <div>
            <div class="weather__now-place">${escapeHtml(placeLabel)}</div>
            <div class="weather__now-temp">${Math.round(wx.current.temperature_2m)}°C ${icon}</div>
            <div class="weather__now-desc">${desc}</div>
          </div>
          <div class="weather__now-meta">
            Wind ${Math.round(wx.current.wind_speed_10m)} km/h<br>
            Updated ${new Date(wx.current.time).toLocaleTimeString([], {hour:"2-digit", minute:"2-digit"})}
          </div>
        `;

        forecastEl.innerHTML = "";
        wx.daily.time.forEach((dateStr, i) => {
          const [d, ic] = describe(wx.daily.weather_code[i]);
          const label = i === 0 ? "Today" : new Date(dateStr + "T00:00:00").toLocaleDateString(undefined, { weekday: "short" });
          const card = document.createElement("div");
          card.className = "forecast-day";
          card.innerHTML = `
            <div class="forecast-day__label">${label}</div>
            <div class="forecast-day__icon">${ic}</div>
            <div class="forecast-day__hi">${Math.round(wx.daily.temperature_2m_max[i])}°</div>
            <div class="forecast-day__lo">${Math.round(wx.daily.temperature_2m_min[i])}°</div>
          `;
          forecastEl.appendChild(card);
        });

        store.set("weatherLastCity", city);
      } catch (err) {
        statusEl.textContent = "Couldn't load weather right now — check your connection and try again.";
      }
    }

    $("#weatherSearchBtn").addEventListener("click", () => search($("#weatherCity").value.trim()));
    $("#weatherCity").addEventListener("keydown", (e) => { if (e.key === "Enter") search($("#weatherCity").value.trim()); });
    $("#weatherUseDestBtn").addEventListener("click", () => {
      const dest = store.get("trip", {}).destination || "";
      $("#weatherCity").value = dest;
      search(dest);
    });

    const lastCity = store.get("weatherLastCity", "") || store.get("trip", {}).destination;
    if (lastCity) { $("#weatherCity").value = lastCity; search(lastCity); }
    else { statusEl.textContent = "Enter a city to check its forecast."; }
  }

  /* ============================================================
     MAP — Leaflet + OpenStreetMap + Nominatim
     ============================================================ */
  function initMap() {
    if (typeof L === "undefined") return;

    const map = L.map("map", { scrollWheelZoom: true }).setView([20, 0], 2);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18
    }).addTo(map);

    const markers = {};
    const pinsEl = $("#mapPins");

    function renderPins() {
      const pins = store.get("mapPins", []);
      pinsEl.innerHTML = "";
      Object.values(markers).forEach(m => map.removeLayer(m));
      for (const k in markers) delete markers[k];

      pins.forEach(pin => {
        const marker = L.marker([pin.lat, pin.lon]).addTo(map).bindPopup(pin.name);
        markers[pin.id] = marker;

        const row = document.createElement("div");
        row.className = "pin-row";
        row.innerHTML = `
          <span class="pin-row__icon">📍</span>
          <span class="pin-row__name">${escapeHtml(pin.name)}</span>
          <span class="pin-row__coords">${pin.lat.toFixed(3)}, ${pin.lon.toFixed(3)}</span>
          <button class="btn-icon" data-remove-pin="${pin.id}" title="Remove">✕</button>
        `;
        row.addEventListener("mouseenter", () => marker.openPopup());
        pinsEl.appendChild(row);
      });

      if (pins.length) {
        const group = L.featureGroup(Object.values(markers));
        map.fitBounds(group.getBounds().pad(0.3), { maxZoom: 12 });
      }
    }

    pinsEl.addEventListener("click", (e) => {
      const id = e.target.getAttribute("data-remove-pin");
      if (id) {
        store.set("mapPins", store.get("mapPins", []).filter(p => p.id !== id));
        renderPins();
      }
    });

    async function search(query) {
      if (!query) return;
      try {
        const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1`);
        const results = await res.json();
        if (!results.length) { alert(`Couldn't find "${query}" on the map.`); return; }
        const r = results[0];
        const pins = store.get("mapPins", []);
        pins.push({ id: uid(), name: r.display_name.split(",").slice(0, 2).join(","), lat: parseFloat(r.lat), lon: parseFloat(r.lon) });
        store.set("mapPins", pins);
        $("#mapQuery").value = "";
        renderPins();
      } catch (err) {
        alert("Map search failed — check your connection and try again.");
      }
    }

    $("#mapSearchBtn").addEventListener("click", () => search($("#mapQuery").value.trim()));
    $("#mapQuery").addEventListener("keydown", (e) => { if (e.key === "Enter") search($("#mapQuery").value.trim()); });

    renderPins();

    // Fix Leaflet sizing issue when its container starts hidden (inactive tab)
    document.querySelector('[data-tab="map"]').addEventListener("click", () => {
      setTimeout(() => map.invalidateSize(), 50);
    });
  }

  /* ============================================================
     PACKING CHECKLIST
     ============================================================ */
  function initPacking() {
    const listEl = $("#packList");
    const STARTER = [
      ["Documents", ["Passport", "Boarding passes", "Travel insurance", "ID / driver's license"]],
      ["Essentials", ["Wallet & cards", "Phone charger", "Medication", "Reusable water bottle"]],
      ["Clothing", ["Everyday outfits", "Sleepwear", "Comfortable shoes", "Rain jacket"]],
      ["Toiletries", ["Toothbrush & toothpaste", "Sunscreen", "Skincare", "Contact lenses / glasses"]],
      ["Electronics", ["Phone", "Camera", "Headphones", "Power adapter"]]
    ];

    function render() {
      const items = store.get("packing", []);
      const groups = {};
      items.forEach(it => { (groups[it.category] = groups[it.category] || []).push(it); });

      listEl.innerHTML = "";
      const categories = Object.keys(groups);
      if (categories.length === 0) {
        listEl.innerHTML = '<p class="empty-note">Your list is empty. Add items, or load the starter list.</p>';
      } else {
        categories.forEach(cat => {
          const group = document.createElement("div");
          group.className = "pack-group";
          group.innerHTML = `<div class="pack-group__title">${escapeHtml(cat)}</div>`;
          groups[cat].forEach(item => {
            const row = document.createElement("div");
            row.className = "pack-item" + (item.checked ? " checked" : "");
            row.innerHTML = `
              <input type="checkbox" data-toggle="${item.id}" ${item.checked ? "checked" : ""}>
              <span class="pack-item__label">${escapeHtml(item.text)}</span>
              <button class="btn-icon" data-remove-pack="${item.id}" title="Remove">✕</button>
            `;
            group.appendChild(row);
          });
          listEl.appendChild(group);
        });
      }

      const total = items.length;
      const packed = items.filter(i => i.checked).length;
      $("#packMeterBar").style.width = (total ? Math.round((packed / total) * 100) : 0) + "%";
      $("#packMeterCaption").textContent = `${packed} of ${total} packed`;
    }

    $("#addPackBtn").addEventListener("click", () => {
      const text = $("#packItem").value.trim();
      const category = $("#packCategory").value;
      if (!text) return;
      const items = store.get("packing", []);
      items.push({ id: uid(), text, category, checked: false });
      store.set("packing", items);
      $("#packItem").value = "";
      render();
    });
    $("#packItem").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#addPackBtn").click(); });

    $("#presetPackBtn").addEventListener("click", () => {
      const items = store.get("packing", []);
      STARTER.forEach(([category, list]) => {
        list.forEach(text => {
          if (!items.some(i => i.text === text && i.category === category)) {
            items.push({ id: uid(), text, category, checked: false });
          }
        });
      });
      store.set("packing", items);
      render();
    });

    listEl.addEventListener("click", (e) => {
      const toggleId = e.target.getAttribute("data-toggle");
      if (toggleId) {
        const items = store.get("packing", []);
        const item = items.find(i => i.id === toggleId);
        if (item) item.checked = !item.checked;
        store.set("packing", items);
        render();
        return;
      }
      const removeId = e.target.getAttribute("data-remove-pack");
      if (removeId) {
        store.set("packing", store.get("packing", []).filter(i => i.id !== removeId));
        render();
      }
    });

    render();
  }

  /* ============================================================
     RESET
     ============================================================ */
  function initReset() {
    $("#resetAllBtn").addEventListener("click", () => {
      if (!confirm("Clear all trip data stored in this browser? This can't be undone.")) return;
      ["trip", "itinerary", "budgetTotal", "budgetCategories", "expenses", "weatherLastCity", "mapPins", "packing"]
        .forEach(k => localStorage.removeItem("wp:" + k));
      location.reload();
    });
  }

  /* ---------- utils ---------- */
  function escapeHtml(str) {
    return String(str ?? "").replace(/[&<>"']/g, m => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[m]));
  }

  /* ---------- boot ---------- */
  document.addEventListener("DOMContentLoaded", () => {
    initTabs();
    initTripHeader();
    initItinerary();
    initBudget();
    initExpenses();
    initWeather();
    initMap();
    initPacking();
    initReset();
  });
})();
