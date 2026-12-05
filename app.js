(function () {
  const FONDOS = window.FONDOS, VP = window.VP;
  const $ = (id) => document.getElementById(id);
  const escena = $("escena"), verso = $("verso"), cita = $("cita"), barra = $("barra"), contador = $("contador");
  const vacio = $("vacio"), negroEl = $("negro");
  const reducido = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Opciones por dirección: ?t=15 (segundos), ?azar=1, ?inicio=<id>
  const params = new URLSearchParams(location.search);
  let modo = params.get("t") || VP.leer("tiempo") || "auto";
  let azar = params.get("azar") === "1" || VP.leer("azar") === "1";
  const inicio = params.get("inicio");

  // ---------- Fondos: dos lienzos que se cruzan ----------
  const capas = [$("fondoA"), $("fondoB")].map((cv) => ({ cv, c: cv.getContext("2d"), nombre: null, dibujar: null, t0: 0, hasta: 0 }));
  let activa = 0;

  function prepara(capa, nombre) {
    const def = FONDOS[nombre];
    const k = Math.min(window.devicePixelRatio || 1, 1.5) * def.escala;
    capa.cv.width = Math.max(1, Math.round(innerWidth * k));
    capa.cv.height = Math.max(1, Math.round(innerHeight * k));
    capa.nombre = nombre;
    capa.dibujar = def.crear(capa.cv.width, capa.cv.height);
  }
  // Fondo propio (imagen o video que subieron): capa encima de los lienzos
  const propio = $("fondoPropio"), propioImg = propio.querySelector("img"), propioVid = propio.querySelector("video");
  let propioActual = null, propioTurno = 0;
  async function muestraPropio(f) {
    const capa = capas[activa];
    if (!capa.oculta) { capa.cv.classList.remove("visible"); capa.hasta = performance.now() + 2600; capa.oculta = true; }
    if (propioActual === f.id) {
      propio.classList.add("visible");
      if (f.tipo === "video") propioVid.play().catch(() => {});
      return;
    }
    const mi = ++propioTurno;
    const u = await VP.imagenes.url(f.blob);
    if (mi !== propioTurno || !u) return;
    propioActual = f.id;
    propio.classList.toggle("es-video", f.tipo === "video");
    propio.classList.toggle("es-img", f.tipo !== "video");
    if (f.tipo === "video") { propioVid.src = u; propioVid.play().catch(() => {}); }
    else { propioVid.pause(); propioImg.src = u; }
    propio.classList.add("visible");
  }
  function ocultaPropio() {
    propioTurno++;
    if (!propio.classList.contains("visible")) return;
    propio.classList.remove("visible");
    setTimeout(() => { if (!propio.classList.contains("visible")) propioVid.pause(); }, 2500);
  }
  function cambiaFondo(nombre) {
    if (VP.esPropio(nombre)) {
      const f = VP.fondosPropios().find((x) => x.id === nombre);
      if (f) return muestraPropio(f);
      nombre = "estrellas";
    }
    ocultaPropio();
    if (!FONDOS[nombre]) nombre = "estrellas";
    const actual = capas[activa];
    if (actual.nombre === nombre) {
      if (actual.oculta) { actual.oculta = false; actual.hasta = 0; actual.cv.classList.add("visible"); }
      return;
    }
    const nueva = capas[1 - activa];
    prepara(nueva, nombre);
    nueva.t0 = performance.now();
    nueva.oculta = false;
    nueva.cv.classList.add("visible");
    actual.cv.classList.remove("visible");
    actual.hasta = performance.now() + 2600;
    activa = 1 - activa;
  }
  addEventListener("resize", () => {
    for (const capa of capas) if (capa.nombre) prepara(capa, capa.nombre);
    ajusta();
  });

  // ---------- Versículos (los que están activos en el panel) ----------
  const activos = () => VP.diapositivas(VP.lista());
  const diapo = $("diapo"), img = $("imagen");
  let VERSOS = activos();
  let orden = [], pos = 0, tocando = true, restante = 0, total = 1, cambiando = false, negro = false, turno = 0;
  const actual = () => VERSOS[orden[pos]];

  // Al azar se revuelven las diapositivas, pero las estrofas de una canción siguen juntas y en orden
  function baraja() {
    const a = [];
    VERSOS.forEach((v, i) => {
      const g = a[a.length - 1];
      if (g && VERSOS[g[0]].item === v.item) g.push(i); else a.push([i]);
    });
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    const fondo = (g, fin) => VERSOS[fin ? g[g.length - 1] : g[0]].fondo;
    for (let i = 1; i < a.length; i++) {
      if (fondo(a[i]) === fondo(a[i - 1], true)) {
        const j = a.findIndex((g, k) => k > i && fondo(g) !== fondo(a[i - 1], true));
        if (j > 0) [a[i], a[j]] = [a[j], a[i]];
      }
    }
    return a.flat();
  }
  const nuevoOrden = () => (azar ? baraja() : VERSOS.map((_, i) => i));
  function duracion(v) {
    if (!v) return 10;
    if (modo === "manual") return Infinity;
    if (modo === "auto" && v.tipo === "imagen") return 12;
    if (modo === "auto") return Math.min(24, Math.max(10, 6 + v.texto.length * 0.07));
    return Number(modo) || 15;
  }

  // Diapositiva de imagen: capa negra con la foto encima de todo
  const vid = $("video");
  async function ponImagen(v) {
    diapo.classList.toggle("cubrir", v.ajuste === "cubrir");
    const u = await VP.imagenes.url(v.imagen);
    const ahora = actual();
    if (!ahora || ahora.id !== v.id) return;
    if (!u) { diapo.classList.remove("visible"); return; }
    diapo.classList.toggle("es-video", !!v.video);
    if (v.video) {
      // Diapositiva de video: empieza desde el inicio; en automático dura lo que dura el video
      if (vid.getAttribute("src") !== u) vid.src = u;
      vid.loop = modo !== "auto";
      vid.muted = !v.sonido;
      try { vid.currentTime = 0; } catch (e) {}
      try { await vid.play(); } catch (e) { vid.muted = true; vid.play().catch(() => {}); }
      if (modo === "auto") {
        const pon = () => { const a = actual(); if (a && a.id === v.id && isFinite(vid.duration) && vid.duration > 0) total = restante = Math.min(600, vid.duration + 0.4); };
        if (vid.readyState >= 1) pon(); else vid.addEventListener("loadedmetadata", pon, { once: true });
      }
    } else {
      vid.pause();
      if (img.getAttribute("src") !== u) {
        img.src = u;
        try { await img.decode(); } catch (e) {}
      }
    }
    diapo.classList.add("visible");
  }
  function pinta(v, quieto) {
    // La versión de la Biblia (arriba a la derecha) solo en versículos que la tengan; nunca en canciones ni imágenes
    const ver = v.tipo === "verso" && !v.cancion ? (v.version || "").trim() : "";
    if (ver) $("version").textContent = ver;
    $("version").classList.toggle("oculta", !ver);
    if (v.tipo === "imagen") {
      verso.innerHTML = "";
      cita.textContent = "";
      cita.hidden = true;
      ponImagen(v);
      return;
    }
    diapo.classList.remove("visible");
    vid.pause();
    let i = 0;
    verso.innerHTML = "";
    for (const linea of v.texto.split("\n")) {
      const l = document.createElement("span");
      l.className = "linea";
      linea.split(" ").forEach((p, k, arr) => {
        const s = document.createElement("span");
        s.className = "palabra";
        s.style.setProperty("--i", i++);
        s.textContent = p || " ";
        l.appendChild(s);
        if (k < arr.length - 1) l.appendChild(document.createTextNode(" "));
      });
      verso.appendChild(l);
    }
    verso.classList.toggle("quieto", !!quieto);
    cita.classList.toggle("quieto", !!quieto);
    cita.textContent = v.ref;
    cita.hidden = !v.ref.trim();
    cita.style.setProperty("--retraso", (reducido ? 0 : 0.4 + i * 0.075) + "s");
    if (!quieto) { cita.style.animation = "none"; void cita.offsetWidth; cita.style.animation = ""; }
    ajusta();
  }

  // Ajusta el tamaño de letra para que el versículo llene la pantalla sin salirse
  function ajusta() {
    const maxAlto = innerHeight * 0.58;
    let tam = Math.min(innerWidth * (innerWidth < innerHeight ? 0.1 : 0.072), innerHeight * 0.115);
    verso.style.fontSize = tam + "px";
    for (let n = 0; n < 40 && verso.scrollHeight > maxAlto; n++) {
      tam *= 0.95;
      verso.style.fontSize = tam + "px";
    }
  }

  const cuenta = () => { contador.textContent = VERSOS.length ? pos + 1 + " / " + orden.length : "0 / 0"; };
  function muestraVacio() {
    turno++; cambiando = false;
    vacio.hidden = false; escena.hidden = true;
    diapo.classList.remove("visible");
    total = restante = 1;
    cambiaFondo("estrellas");
    cuenta(); avisa();
  }
  function muestra(nuevaPos, conTransicion, forzar) {
    if (!VERSOS.length) return muestraVacio();
    if (cambiando && !forzar) return;
    if (nuevaPos >= orden.length && azar) { orden = baraja(); nuevaPos = 0; }
    const n = orden.length;
    nuevaPos = ((nuevaPos % n) + n) % n;
    const v = VERSOS[orden[nuevaPos]];
    const mi = ++turno;
    const entra = () => {
      if (mi !== turno) return;
      pos = nuevaPos;
      vacio.hidden = true; escena.hidden = false;
      pinta(v);
      escena.classList.remove("saliendo");
      total = restante = duracion(v);
      cambiando = false;
      cuenta(); avisa();
    };
    cambiaFondo(v.fondo);
    if (conTransicion && !escena.hidden) {
      cambiando = true;
      escena.classList.add("saliendo");
      diapo.classList.remove("visible");
      vid.pause();
      setTimeout(entra, reducido ? 600 : 950);
    } else entra();
  }
  const siguiente = () => muestra(pos + 1, true);
  const anterior = () => muestra(pos - 1, true);

  // Cuando el panel cambia la lista, la tomamos sin cortar lo que está en pantalla
  function recarga() {
    const antes = escena.hidden ? null : actual();
    VERSOS = activos();
    orden = nuevoOrden();
    if (!VERSOS.length) return muestraVacio();
    const i = antes ? VERSOS.findIndex((v) => v.id === antes.id) : -1;
    if (i < 0) return muestra(antes ? Math.min(pos, orden.length - 1) : 0, !!antes, true);
    pos = orden.indexOf(i);
    const v = VERSOS[i];
    if (!cambiando && (v.texto !== antes.texto || v.ref !== antes.ref || v.version !== antes.version || v.tipo !== antes.tipo || v.imagen !== antes.imagen || v.ajuste !== antes.ajuste)) pinta(v, true);
    else if (v.video && v.sonido !== antes.sonido) vid.muted = !v.sonido;
    cambiaFondo(v.fondo);
    cuenta(); avisa();
  }
  function irA(id, parte) {
    VERSOS = activos();
    const i = VERSOS.findIndex((v) => v.item === id && v.parte === (parte || 1));
    if (i < 0) return;
    orden = nuevoOrden();
    muestra(orden.indexOf(i), true, true);
  }

  // ---------- Avisos al panel ----------
  function avisa() {
    if (!VP.canal) return;
    const v = escena.hidden ? null : actual();
    const sig = orden.length ? VERSOS[orden[(pos + 1) % orden.length]] : null;
    VP.canal.postMessage({
      tipo: "estado", id: v ? v.item : null, parte: v ? v.parte : 0, partes: v ? v.partes : 0,
      sigId: sig ? sig.item : null, sigParte: sig ? sig.parte : 0, tocando, negro, manual: modo === "manual",
      restante: isFinite(restante) ? Math.max(0, Math.ceil(restante)) : null, pos: pos + 1, n: orden.length,
    });
  }

  // ---------- Bucle ----------
  let antes = performance.now();
  setInterval(avisa, 800);
  function cuadro(ahora) {
    const dt = Math.min(0.1, (ahora - antes) / 1000);
    antes = ahora;
    for (let i = 0; i < 2; i++) {
      const capa = capas[i];
      if (!capa.dibujar) continue;
      if ((i === activa && !capa.oculta) || ahora < capa.hasta) capa.dibujar(capa.c, (ahora - capa.t0) / 1000);
    }
    if (tocando && !cambiando && VERSOS.length && !escena.hidden) {
      restante -= dt;
      if (restante <= 0) siguiente();
    }
    barra.style.transform = `scaleX(${isFinite(total) ? Math.max(0, Math.min(1, 1 - restante / total)) : 0})`;
    requestAnimationFrame(cuadro);
  }

  // ---------- Controles ----------
  const btnPausa = $("btnPausa"), btnAzar = $("btnAzar"), selTiempo = $("tiempo");
  function ponPausa(p) {
    tocando = !p;
    btnPausa.setAttribute("aria-label", tocando ? "Pausar" : "Reproducir");
    $("icoPausa").innerHTML = tocando
      ? '<rect class="lleno" x="6" y="5" width="4" height="14" rx="1"/><rect class="lleno" x="14" y="5" width="4" height="14" rx="1"/>'
      : '<path class="lleno" d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/>';
    avisa();
  }
  function ponNegro(b) {
    negro = b;
    negroEl.classList.toggle("activo", b);
    avisa();
  }
  function ponAzar(a, desdeOtro) {
    azar = a;
    btnAzar.setAttribute("aria-pressed", String(a));
    if (!desdeOtro) VP.guardar("azar", a ? "1" : "0");
    const v = actual();
    orden = nuevoOrden();
    if (v) pos = Math.max(0, orden.indexOf(VERSOS.indexOf(v)));
    cuenta();
  }
  function ponModo(m) {
    modo = m || "auto";
    if (![...selTiempo.options].some((o) => o.value === modo)) {
      const o = document.createElement("option"); o.value = modo; o.textContent = modo + " s"; selTiempo.appendChild(o);
    }
    selTiempo.value = modo;
    total = restante = duracion(actual());
  }
  async function pantallaCompleta() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch (e) {}
  }

  btnPausa.addEventListener("click", () => ponPausa(tocando));
  $("btnSiguiente").addEventListener("click", siguiente);
  $("btnAnterior").addEventListener("click", anterior);
  $("btnPantalla").addEventListener("click", pantallaCompleta);
  btnAzar.addEventListener("click", () => ponAzar(!azar));
  selTiempo.addEventListener("change", () => { VP.guardar("tiempo", selTiempo.value); ponModo(selTiempo.value); });

  addEventListener("keydown", (e) => {
    if (e.target === selTiempo) return;
    const k = e.key.toLowerCase();
    if (k === " " || k === "k") { e.preventDefault(); ponPausa(tocando); }
    else if (k === "arrowright" || k === "pagedown") siguiente();
    else if (k === "arrowleft" || k === "pageup") anterior();
    else if (k === "f") pantallaCompleta();
    else if (k === "r") ponAzar(!azar);
    else if (k === "b" || k === ".") ponNegro(!negro);
    // las teclas (y el control de presentación) no muestran los controles
  });

  // Cambios hechos en el panel (misma computadora)
  addEventListener("storage", (e) => {
    if (e.key === VP.CLAVE || e.key === "vp-bloques" || e.key === null) recarga();
    else if (e.key === "vp-tiempo") ponModo(e.newValue);
    else if (e.key === "vp-azar") ponAzar(e.newValue === "1", true);
  });
  if (VP.canal) {
    VP.canal.addEventListener("message", (e) => {
      const m = e.data || {};
      if (m.tipo === "ir") irA(m.id, m.parte);
      else if (m.tipo === "sig") siguiente();
      else if (m.tipo === "ant") anterior();
      else if (m.tipo === "pausa") ponPausa(tocando);
      else if (m.tipo === "negro") ponNegro(!negro);
      else if (m.tipo === "hola") avisa();
      else if (m.tipo === "recargar") setTimeout(() => location.reload(), 300);
    });
  }

  // Controles: en ventana aparecen al mover el ratón; en pantalla completa solo al hacer clic o tocar
  let reloj;
  const completa = () => !!document.fullscreenElement;
  function duerme() {
    clearTimeout(reloj);
    document.body.classList.add("quieto");
  }
  function despierta() {
    document.body.classList.remove("quieto");
    clearTimeout(reloj);
    reloj = setTimeout(duerme, completa() ? 2500 : 3200);
  }
  addEventListener("mousemove", () => { if (!completa()) despierta(); }, { passive: true });
  ["pointerdown", "touchstart"].forEach((ev) => addEventListener(ev, despierta, { passive: true }));
  document.addEventListener("fullscreenchange", () => {
    if (completa()) { duerme(); $("ayuda").classList.add("fuera"); }
    ajusta();
  });
  setTimeout(() => $("ayuda").classList.add("fuera"), 7000);

  // Mantiene la pantalla encendida mientras se proyecta
  async function sinApagar() {
    try { if ("wakeLock" in navigator && document.visibilityState === "visible") await navigator.wakeLock.request("screen"); } catch (e) {}
  }
  document.addEventListener("visibilitychange", sinApagar);

  // ---------- Inicio ----------
  ponModo(modo);
  btnAzar.setAttribute("aria-pressed", String(azar));
  orden = nuevoOrden();
  let primero = 0;
  if (inicio) {
    const i = VERSOS.findIndex((v) => v.item === inicio && v.parte === (Number(params.get("parte")) || 1));
    if (i >= 0) primero = Math.max(0, orden.indexOf(i));
  }
  muestra(primero, false);
  ponPausa(false);
  despierta();
  sinApagar();
  if (document.fonts) document.fonts.ready.then(ajusta);
  requestAnimationFrame(cuadro);

  if ("serviceWorker" in navigator && window.isSecureContext) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
