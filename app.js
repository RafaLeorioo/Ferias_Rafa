// Coordenadas fijas de Biar (Alicante) como punto de salida y regreso
const BIAR_COORDS = { lat: 38.6305, lon: -0.7667 };
const DIAS_SEMANA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes"];

const diasContainer = document.getElementById("dias-container");
const lunesInput = document.getElementById("lunes-fecha");
const btnGenerar = document.getElementById("btn-generar");
const estadoEl = document.getElementById("estado");

function obtenerProximoLunes() {
  const hoy = new Date();
  const dia = hoy.getDay();
  const diff = dia === 0 ? 1 : (dia === 1 ? 0 : 8 - dia);
  hoy.setDate(hoy.getDate() + diff);
  return hoy.toISOString().split("T")[0];
}

lunesInput.value = obtenerProximoLunes();

// Limpia títulos tipo: "4 - COLEGIO SAN ANTONIO DE PADUA II – Catarroja – 350 – MAÑANA"
// Dejando solo el nombre del colegio y la localidad/lugar
function limpiarUbicacionEmpresa(textoOriginal) {
  let limpio = textoOriginal.trim();
  if (!limpio) return "";

  let partes = limpio.split(/\s*[–—-]\s*/);

  if (partes.length > 1 && /^\d+$/.test(partes[0].trim())) {
    partes.shift();
  }

  partes = partes.filter((parte) => {
    const p = parte.trim();
    if (!p) return false;
    if (/^\d+$/.test(p)) return false;
    if (/^(MAÑANA|MANANA|TARDE)$/i.test(p)) return false;
    return true;
  });

  if (partes.length === 0) return limpio;

  const colegio = partes[0].trim();
  let lugar = partes.slice(1).join(", ").trim();

  const matchArticulo = lugar.match(/^(.+?),\s*(el|la|los|las)$/i);
  if (matchArticulo) {
    lugar = `${matchArticulo[2]} ${matchArticulo[1]}`;
  }

  return lugar ? `${colegio}, ${lugar}` : colegio;
}

// Redondea una fecha al múltiplo de 15 minutos más cercano (:00, :15, :30, :45)
function redondearCuartoHora(fechaObj) {
  const copia = new Date(fechaObj);
  const totalMinutos = copia.getHours() * 60 + copia.getMinutes();
  const redondeado = Math.round(totalMinutos / 15) * 15;
  copia.setHours(0, 0, 0, 0);
  copia.setMinutes(redondeado);
  return copia;
}

function formatearHoraCorta(fechaObj) {
  return fechaObj.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
}

function formatearDuracion(totalMinutos) {
  if (totalMinutos < 60) {
    return `${totalMinutos} min`;
  }
  const horas = Math.floor(totalMinutos / 60);
  const minutos = totalMinutos % 60;
  return minutos === 0 ? `${horas} h` : `${horas} h ${minutos} min`;
}

function renderizarDias() {
  diasContainer.innerHTML = "";
  DIAS_SEMANA.forEach((nombre, index) => {
    const card = document.createElement("div");
    card.className = "dia-card inactivo";
    card.dataset.index = index;

    card.innerHTML = `
      <div class="dia-header">
        <label>
          <input type="checkbox" class="check-dia">
          <span>${nombre}</span>
        </label>
        <span class="dia-fecha-texto" id="fecha-label-${index}"></span>
      </div>
      <div class="dia-campos">
        <div class="field">
          <label>Inicio en colegio</label>
          <input type="time" class="hora-inicio" value="09:00">
        </div>
        <div class="field">
          <label>Fin en colegio</label>
          <input type="time" class="hora-fin" value="14:00">
        </div>
        <div class="field full">
          <label>Título del colegio (se quitan números y mañana/tarde)</label>
          <div class="ubicacion-row">
            <input type="text" class="ubicacion" placeholder="Ej: 4 - COLEGIO SAN ANTONIO DE PADUA II – Catarroja – 350 – MAÑANA">
            <button type="button" class="btn-calcular">Calcular</button>
          </div>
        </div>
        <div class="preview-ruta" style="display: none;"></div>
      </div>
    `;

    const checkbox = card.querySelector(".check-dia");
    const ubicacionInput = card.querySelector(".ubicacion");
    const btnCalc = card.querySelector(".btn-calcular");
    const horaInicioInput = card.querySelector(".hora-inicio");
    const horaFinInput = card.querySelector(".hora-fin");

    checkbox.addEventListener("change", () => {
      card.classList.toggle("activo", checkbox.checked);
      card.classList.toggle("inactivo", !checkbox.checked);
    });

    btnCalc.addEventListener("click", () => evaluarDia(card));
    ubicacionInput.addEventListener("change", () => {
      if (ubicacionInput.value.trim()) evaluarDia(card);
    });
    horaInicioInput.addEventListener("change", () => {
      if (card.dataset.minsViaje) evaluarDia(card);
    });
    horaFinInput.addEventListener("change", () => {
      if (card.dataset.minsViaje) evaluarDia(card);
    });

    diasContainer.appendChild(card);
  });
  actualizarEtiquetasFechas();
}

function actualizarEtiquetasFechas() {
  if (!lunesInput.value) return;
  const base = new Date(lunesInput.value + "T00:00:00");
  DIAS_SEMANA.forEach((_, index) => {
    const d = new Date(base);
    d.setDate(base.getDate() + index);
    const label = document.getElementById(`fecha-label-${index}`);
    if (label) {
      label.textContent = d.toLocaleDateString("es-ES", { day: "2-digit", month: "short" });
    }
  });
}

lunesInput.addEventListener("change", actualizarEtiquetasFechas);

async function buscarConNominatim(consulta) {
  const query = encodeURIComponent(consulta);
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${query}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data) || data.length === 0) return null;
  return { lat: parseFloat(data[0].lat), lon: parseFloat(data[0].lon) };
}

async function buscarConPhoton(consulta) {
  const query = encodeURIComponent(consulta);
  const url = `https://photon.komoot.io/api/?q=${query}&limit=3&lang=es`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Photon HTTP ${res.status}`);
  const data = await res.json();
  if (!data || !Array.isArray(data.features) || data.features.length === 0) return null;

  const enEspana =
    data.features.find((f) => f.properties && f.properties.countrycode === "ES") ||
    data.features[0];
  const [lon, lat] = enEspana.geometry.coordinates;
  return { lat: parseFloat(lat), lon: parseFloat(lon) };
}

async function buscarConOpenMeteo(nombreMunicipio) {
  const query = encodeURIComponent(nombreMunicipio.trim());
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${query}&count=5&language=es&format=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`OpenMeteo HTTP ${res.status}`);
  const data = await res.json();
  if (!data || !Array.isArray(data.results) || data.results.length === 0) return null;

  const enEspana = data.results.find((r) => r.country_code === "ES") || data.results[0];
  return { lat: parseFloat(enEspana.latitude), lon: parseFloat(enEspana.longitude) };
}

async function buscarLugar(consulta) {
  try {
    const coords = await buscarConNominatim(consulta);
    if (coords) return coords;
  } catch (e) {
    console.warn("Nominatim falló:", e.message);
  }

  try {
    const coords = await buscarConPhoton(consulta);
    if (coords) return coords;
  } catch (e) {
    console.warn("Photon falló:", e.message);
  }

  return null;
}

async function obtenerCoordenadas(ubicacionLimpia) {
  let coords = await buscarLugar(`${ubicacionLimpia}, España`);
  if (coords) return coords;

  const partes = ubicacionLimpia.split(",");
  const soloLugar = partes.length > 1 ? partes.slice(1).join(",").trim() : ubicacionLimpia;
  const sinArticulo = soloLugar.replace(/^(el|la|los|las|l')\s+/i, "").trim();

  const variantesLugar = Array.from(
    new Set([
      soloLugar,
      sinArticulo,
      `${soloLugar}, Valencia`,
      `${sinArticulo}, Valencia`
    ].filter(Boolean))
  );

  for (const variante of variantesLugar) {
    coords = await buscarLugar(`${variante}, España`);
    if (coords) return coords;
  }

  for (const variante of variantesLugar) {
    try {
      coords = await buscarConOpenMeteo(variante);
      if (coords) return coords;
    } catch (e) {
      console.warn("Open-Meteo falló:", e.message);
    }
  }

  return null;
}

async function calcularMinutosViaje(destinoCoords) {
  const url = `https://router.project-osrm.org/route/v1/driving/${BIAR_COORDS.lon},${BIAR_COORDS.lat};${destinoCoords.lon},${destinoCoords.lat}?overview=false`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
  const data = await res.json();
  if (data.code !== "Ok" || !data.routes || data.routes.length === 0) return null;
  return Math.ceil(data.routes[0].duration / 60);
}

function calcularHorariosAjustados(card, minsViaje, fechaBaseDia = new Date(2026, 0, 1)) {
  const horaInicioStr = card.querySelector(".hora-inicio").value;
  const horaFinStr = card.querySelector(".hora-fin").value;
  const [hIni, mIni] = horaInicioStr.split(":").map(Number);
  const [hFin, mFin] = horaFinStr.split(":").map(Number);

  const inicioCole = new Date(fechaBaseDia);
  inicioCole.setHours(hIni, mIni, 0, 0);

  const finCole = new Date(fechaBaseDia);
  finCole.setHours(hFin, mFin, 0, 0);

  const salidaSinRedondeo = new Date(inicioCole);
  salidaSinRedondeo.setMinutes(salidaSinRedondeo.getMinutes() - minsViaje);

  const vueltaSinRedondeo = new Date(finCole);
  vueltaSinRedondeo.setMinutes(vueltaSinRedondeo.getMinutes() + minsViaje);

  const salidaBiar = redondearCuartoHora(salidaSinRedondeo);
  const vueltaBiar = redondearCuartoHora(vueltaSinRedondeo);

  return { minsViaje, salidaBiar, vueltaBiar };
}

async function evaluarDia(card) {
  const textoBruto = card.querySelector(".ubicacion").value.trim();
  const ubicacionLimpia = limpiarUbicacionEmpresa(textoBruto);
  const preview = card.querySelector(".preview-ruta");
  preview.style.display = "block";
  preview.className = "preview-ruta";

  if (!ubicacionLimpia) {
    delete card.dataset.minsViaje;
    delete card.dataset.ubicacionLimpia;
    preview.textContent = "Sin ubicación: se usarán exactamente las horas de inicio y fin indicadas.";
    return null;
  }

  preview.textContent = `Calculando ruta a "${ubicacionLimpia}" desde Biar...`;

  try {
    const coords = await obtenerCoordenadas(ubicacionLimpia);
    if (!coords) {
      delete card.dataset.minsViaje;
      delete card.dataset.ubicacionLimpia;
      preview.classList.add("error");
      preview.textContent = `No se encontró "${ubicacionLimpia}". Revisa el nombre del lugar.`;
      return null;
    }

    const mins = await calcularMinutosViaje(coords);
    if (mins === null) {
      delete card.dataset.minsViaje;
      delete card.dataset.ubicacionLimpia;
      preview.classList.add("error");
      preview.textContent = "No se pudo calcular la ruta en coche hasta ese punto.";
      return null;
    }

    card.dataset.minsViaje = mins;
    card.dataset.ubicacionLimpia = ubicacionLimpia;
    const calc = calcularHorariosAjustados(card, mins);
    const duracionTexto = formatearDuracion(mins);

    preview.classList.add("ok");
    preview.innerHTML = `
      <strong>Detectado:</strong> ${ubicacionLimpia}<br>
      <strong>Trayecto estimado:</strong> ${duracionTexto} (${mins} min) por sentido<br>
      <strong>Calendario (redondeado):</strong> salida de Biar <strong>${formatearHoraCorta(calc.salidaBiar)}</strong> · regreso <strong>${formatearHoraCorta(calc.vueltaBiar)}</strong>
    `;
    return mins;
  } catch (e) {
    console.error("Error evaluando ruta:", e);
    preview.classList.add("error");
    preview.textContent = `Error al consultar el mapa (${e.message || "Failed to fetch"}). Revisa si un bloqueador impide conexiones externas.`;
    return null;
  }
}

function formatearFechaICS(fechaObj) {
  const pad = (n) => String(n).padStart(2, "0");
  return (
    fechaObj.getFullYear() +
    pad(fechaObj.getMonth() + 1) +
    pad(fechaObj.getDate()) +
    "T" +
    pad(fechaObj.getHours()) +
    pad(fechaObj.getMinutes()) +
    "00"
  );
}

function escaparICS(texto) {
  return texto.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

btnGenerar.addEventListener("click", async () => {
  const lunesStr = lunesInput.value;
  if (!lunesStr) {
    estadoEl.textContent = "Por favor, selecciona la fecha del lunes.";
    return;
  }

  const cards = document.querySelectorAll(".dia-card");
  const eventos = [];

  btnGenerar.disabled = true;
  estadoEl.textContent = "Revisando rutas y preparando eventos...";

  try {
    const fechaBase = new Date(lunesStr + "T00:00:00");

    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      if (!card.querySelector(".check-dia").checked) continue;

      const horaInicioStr = card.querySelector(".hora-inicio").value;
      const horaFinStr = card.querySelector(".hora-fin").value;
      const textoBruto = card.querySelector(".ubicacion").value.trim();
      const ubicacionLimpia = limpiarUbicacionEmpresa(textoBruto);

      if (!horaInicioStr || !horaFinStr) continue;

      const fechaDia = new Date(fechaBase);
      fechaDia.setDate(fechaBase.getDate() + i);

      const [hIni, mIni] = horaInicioStr.split(":").map(Number);
      const [hFin, mFin] = horaFinStr.split(":").map(Number);

      let inicioEvento = new Date(fechaDia);
      inicioEvento.setHours(hIni, mIni, 0, 0);

      let finEvento = new Date(fechaDia);
      finEvento.setHours(hFin, mFin, 0, 0);

      let infoRuta = "Sin desplazamiento calculado";

      if (ubicacionLimpia) {
        let mins = card.dataset.minsViaje ? parseInt(card.dataset.minsViaje, 10) : null;
        if (mins === null) {
          mins = await evaluarDia(card);
        }
        if (mins !== null) {
          const calc = calcularHorariosAjustados(card, mins, fechaDia);
          inicioEvento = calc.salidaBiar;
          finEvento = calc.vueltaBiar;
          infoRuta = `Desplazamiento desde/hasta Biar: ${formatearDuracion(mins)} (${mins} min) por sentido (redondeado a cuarto de hora)`;
        } else {
          infoRuta = "Ubicación no encontrada o sin ruta (horas sin desplazamiento)";
        }
      }

      const titulo = ubicacionLimpia ? `Feria - ${ubicacionLimpia}` : "Feria / Evento";
      const descripcionCompleta = [
        `Horario en colegio: ${horaInicioStr} - ${horaFinStr}`,
        infoRuta
      ].join("\n");

      eventos.push({
        uid: `${Date.now()}-${i}@planificador-biar`,
        dtstart: formatearFechaICS(inicioEvento),
        dtend: formatearFechaICS(finEvento),
        summary: escaparICS(titulo),
        location: escaparICS(ubicacionLimpia),
        description: escaparICS(descripcionCompleta)
      });
    }

    if (eventos.length === 0) {
      estadoEl.textContent = "Marca al menos un día con check para generar eventos.";
      btnGenerar.disabled = false;
      return;
    }

    const lineasICS = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Planificador Ferias Biar//ES",
      "CALSCALE:GREGORIAN"
    ];

    const ahoraICS = formatearFechaICS(new Date());
    eventos.forEach((ev) => {
      lineasICS.push(
        "BEGIN:VEVENT",
        `UID:${ev.uid}`,
        `DTSTAMP:${ahoraICS}`,
        `DTSTART:${ev.dtstart}`,
        `DTEND:${ev.dtend}`,
        `SUMMARY:${ev.summary}`,
        ev.location ? `LOCATION:${ev.location}` : "",
        `DESCRIPTION:${ev.description}`,
        "END:VEVENT"
      );
    });

    lineasICS.push("END:VCALENDAR");

    const blob = new Blob([lineasICS.filter(Boolean).join("\r\n")], {
      type: "text/calendar;charset=utf-8"
    });
    const urlDescarga = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = urlDescarga;
    a.download = `ferias-semana-${lunesStr}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(urlDescarga);

    estadoEl.textContent = `¡Listo! Se han generado ${eventos.length} evento(s). Importa el archivo .ics a tu calendario compartido.`;
  } catch (err) {
    console.error(err);
    estadoEl.textContent = "Ocurrió un error al generar el calendario.";
  } finally {
    btnGenerar.disabled = false;
  }
});

renderizarDias();
