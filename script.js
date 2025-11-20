
// Данные по выпускникам и муниципалитетам
let graduates = [];
let muniStats = {};

// Элементы
const metricTotal = document.getElementById("metricTotal");
const metricStudy = document.getElementById("metricStudy");
const metricWork = document.getElementById("metricWork");
const metricNeet = document.getElementById("metricNeet");

const topNeetList = document.getElementById("topNeetList");
const topStudyList = document.getElementById("topStudyList");
const topWorkList = document.getElementById("topWorkList");

// Обработчики файлов
document.getElementById("fileInput").addEventListener("change", handleFiles);
document.getElementById("clearDataBtn").addEventListener("click", () => {
  graduates = [];
  muniStats = {};
  updateAll();
});

// Инициализация карты без атрибуции
const map = L.map("map", { attributionControl: false }).setView([55.55, 38.2], 8);

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  attribution: ""
}).addTo(map);

let muniLayer = null;

// Загружаем GeoJSON Московской области
fetch("mo_municipalities.geojson")
  .then(r => r.json())
  .then(geo => {
    muniLayer = L.geoJSON(geo, {
      style: feature => ({
        weight: 1,
        color: "#ffffff",
        fillColor: "#e5e7eb",
        fillOpacity: 0.8
      }),
      onEachFeature: (feature, layer) => {
        layer.on("click", () => {
          const props = feature.properties || {};
          const name = props.name || props.NAME || props.Name || "Муниципалитет";
          const st = muniStats[name] || { total: 0, neet: 0, study: 0, work: 0 };
          const rateNeet = st.total ? (st.neet / st.total) * 100 : 0;
          const rateStudy = st.total ? (st.study / st.total) * 100 : 0;
          const rateWork = st.total ? (st.work / st.total) * 100 : 0;
          const html = `
            <b>${name}</b><br/>
            Всего выпускников: ${st.total}<br/>
            Учится: ${st.study} (${rateStudy.toFixed(1)}%)<br/>
            Работает: ${st.work} (${rateWork.toFixed(1)}%)<br/>
            NEET: ${st.neet} (${rateNeet.toFixed(1)}%)
          `;
          layer.bindPopup(html).openPopup();
        });
      }
    }).addTo(map);
    updateMapColors();
  })
  .catch(err => {
    console.warn("Ошибка загрузки mo_municipalities.geojson:", err);
  });

// Обработка Excel-файлов
function handleFiles(evt) {
  const files = evt.target.files;
  if (!files || !files.length) return;

  const promises = [];
  for (let i = 0; i < files.length; i++) {
    promises.push(readExcelFile(files[i]));
  }

  Promise.all(promises)
    .then(results => {
      graduates = results.flat();
      recalcMuniStats();
      updateAll();
    })
    .catch(err => {
      console.error(err);
      alert("Ошибка при чтении файлов. Проверьте формат шаблона.");
    });
}

function readExcelFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => {
      const data = new Uint8Array(e.target.result);
      const wb = XLSX.read(data, { type: "array" });
      const sheet = wb.SheetNames[0];
      const ws = wb.Sheets[sheet];
      const json = XLSX.utils.sheet_to_json(ws, { defval: "" });

      const mapped = json.map(row => ({
        municipality: row["Муниципалитет"] || "",
        status: (row["Статус (учится / работает / учится и работает / не учится и не работает)"] || row["Статус"] || "").toString().toLowerCase()
      }));

      resolve(mapped);
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
}

// Пересчёт статистики по муниципалитетам
function recalcMuniStats() {
  muniStats = {};
  graduates.forEach(g => {
    const name = g.municipality || "Не указано";
    if (!muniStats[name]) muniStats[name] = { total: 0, neet: 0, study: 0, work: 0 };
    const st = muniStats[name];
    st.total++;
    const s = g.status;
    if (s.includes("не учится") && s.includes("не работает")) {
      st.neet++;
    }
    if (s.includes("учится")) {
      st.study++;
    }
    if (s.includes("работает")) {
      st.work++;
    }
  });
}

// Обновление всех блоков
function updateAll() {
  updateTotals();
  updateMapColors();
  updateTopLists();
}

function updateTotals() {
  const total = graduates.length;
  let study = 0, work = 0, neet = 0;

  graduates.forEach(g => {
    const s = g.status;
    if (s.includes("не учится") && s.includes("не работает")) neet++;
    if (s.includes("учится")) study++;
    if (s.includes("работает")) work++;
  });

  metricTotal.textContent = total;
  metricStudy.textContent = study;
  metricWork.textContent = work;
  metricNeet.textContent = neet;
}

// Раскраска карты по доле NEET
function getNeetColor(rate) {
  if (rate > 0.3) return "#b91c1c";
  if (rate > 0.2) return "#f97316";
  if (rate > 0.1) return "#eab308";
  if (rate > 0.05) return "#22c55e";
  return "#bbf7d0";
}

function updateMapColors() {
  if (!muniLayer) return;
  muniLayer.eachLayer(layer => {
    const props = layer.feature.properties || {};
    const name = props.name || props.NAME || props.Name || "Не указано";
    const st = muniStats[name] || { total: 0, neet: 0 };
    const rate = st.total ? st.neet / st.total : 0;
    const color = getNeetColor(rate);

    layer.setStyle({
      fillColor: color,
      fillOpacity: 0.85,
      color: "#ffffff",
      weight: 1
    });

    const tooltipHtml = `
      ${name}<br/>
      Всего: ${st.total}<br/>
      NEET: ${st.neet} (${(rate * 100 || 0).toFixed(1)}%)
    `;
    layer.bindTooltip(tooltipHtml, { sticky: true });
  });
}

// Формирование ТОП-списков
function updateTopLists() {
  topNeetList.innerHTML = "";
  topStudyList.innerHTML = "";
  topWorkList.innerHTML = "";

  const arr = Object.entries(muniStats).map(([name, st]) => {
    const total = st.total || 0;
    return {
      name,
      total,
      rateNeet: total ? st.neet / total : 0,
      rateStudy: total ? st.study / total : 0,
      rateWork: total ? st.work / total : 0
    };
  }).filter(x => x.total > 0);

  if (!arr.length) return;

  const topNeet = [...arr].sort((a, b) => b.rateNeet - a.rateNeet).slice(0, 5);
  const topStudy = [...arr].sort((a, b) => b.rateStudy - a.rateStudy).slice(0, 5);
  const topWork = [...arr].sort((a, b) => b.rateWork - a.rateWork).slice(0, 5);

  topNeet.forEach(m => {
    const li = document.createElement("li");
    li.textContent = `${m.name}: ${(m.rateNeet * 100).toFixed(1)}% NEET (из ${m.total})`;
    topNeetList.appendChild(li);
  });

  topStudy.forEach(m => {
    const li = document.createElement("li");
    li.textContent = `${m.name}: ${(m.rateStudy * 100).toFixed(1)}% учится (из ${m.total})`;
    topStudyList.appendChild(li);
  });

  topWork.forEach(m => {
    const li = document.createElement("li");
    li.textContent = `${m.name}: ${(m.rateWork * 100).toFixed(1)}% работает (из ${m.total})`;
    topWorkList.appendChild(li);
  });
}

// Инициализация пустыми данными
updateAll();
