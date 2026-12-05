(function () {
  const VP = window.VP, FONDOS = window.FONDOS, INFO = window.FONDOS_INFO;
  const ORDEN_FONDOS = Object.keys(INFO);
  const $ = (id) => document.getElementById(id);

  let lista = VP.lista();
  let sel = lista[0] ? lista[0].id : null;
  let enPantalla = null, sigPantalla = null, ultimoEstado = 0, estado = {};
  let cajaAzar = null;

  const elLista = $("lista"), elCuantos = $("cuantos"), inCita = $("cita"), inTexto = $("texto");
  const elFondos = $("fondos"), aviso = $("aviso"), guardado = $("guardado");
  const elegido = () => lista.find((v) => v.id === sel);
  const nuevoId = () => "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  // Altura real de la barra para que la lista lateral quede fija debajo
  const barra = document.querySelector(".barra");
  const midaBarra = () => document.documentElement.style.setProperty("--barra", barra.offsetHeight + "px");
  new ResizeObserver(midaBarra).observe(barra);

  // ---------- Guardar ----------
  let reloj;
  function guarda(inmediato) {
    clearTimeout(reloj);
    const hacer = () => {
      const ok = VP.guardaLista(lista);
      guardado.textContent = ok ? "Guardado en este equipo" : "No se pudo guardar: este navegador no permite guardar datos (¿ventana privada?)";
      guardado.classList.toggle("error", !ok);
    };
    guardado.textContent = "Guardando…";
    if (inmediato) hacer(); else reloj = setTimeout(hacer, 450);
  }

  // ---------- Lista ----------
  const GRIP = '<svg viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>';
  let arrastra = null;

  const elCanciones = $("listaCanciones"), elAnuncios = $("listaAnuncios");
  const esCancion = (v) => v.tipo === "cancion";
  const esPres = (v) => v.tipo === "presentacion";
  // canciones y presentaciones se proyectan por partes (estrofas o páginas)
  const porPartes = (v) => esCancion(v) || esPres(v);
  const secc = (v) => VP.seccion(v);
  const SECCIONES = {
    versos: { tab: "tabVersos", caja: "seccionVersos", lista: () => elLista, cuenta: "cuentaVersos", nombre: "Versículos" },
    canciones: { tab: "tabCanciones", caja: "seccionCanciones", lista: () => elCanciones, cuenta: "cuentaCanciones", nombre: "Alabanza" },
    anuncios: { tab: "tabAnuncios", caja: "seccionAnuncios", lista: () => elAnuncios, cuenta: "cuentaAnuncios", nombre: "Anuncios y presentaciones" },
  };
  const buscaLi = (id) => document.querySelector(`.lado [data-id="${CSS.escape(id)}"]`);
  const enHoy = (l) => l.filter((v) => v.activo !== false && VP.tieneContenido(v)).length;
  const deSeccion = (s) => lista.filter((v) => secc(v) === s);
  function cuenta() {
    const vs = deSeccion("versos"), cs = deSeccion("canciones"), as = deSeccion("anuncios");
    elCuantos.textContent = vs.length ? `Salen hoy ${enHoy(vs)} de ${vs.length}. Marca con ✓ los que vas a usar.` : "";
    $("cuantasCanciones").textContent = cs.length ? `Salen hoy ${enHoy(cs)} de ${cs.length}. Marca con ✓ las que se cantan hoy.` : "";
    $("cuantosAnuncios").textContent = as.length ? `Salen hoy ${enHoy(as)} de ${as.length}. Marca con ✓ los que vas a usar.` : "";
    $("sinVersos").hidden = vs.length > 0;
    $("sinCanciones").hidden = cs.length > 0;
    $("sinAnuncios").hidden = as.length > 0;
    for (const id of ["marcarTodos", "desmarcarTodos"]) $(id).parentElement.hidden = !vs.length;
    $("soloMarcadas").parentElement.hidden = !cs.length;
    $("buscarCancion").parentElement.hidden = cs.length < 6;
    $("marcarAnuncios").parentElement.hidden = !as.length;
    // en la pestaña y en el inicio: cuántas van hoy
    $("cuentaVersos").textContent = $("iVersos").textContent = enHoy(vs);
    $("cuentaCanciones").textContent = $("iCanciones").textContent = enHoy(cs);
    $("cuentaAnuncios").textContent = $("iAnuncios").textContent = enHoy(as);
    const aire = lista.find((v) => v.id === enPantalla);
    for (const [s, d] of Object.entries(SECCIONES)) $(d.tab).classList.toggle("al-aire", !!aire && secc(aire) === s);
    pintaBloques();
  }

  // ---------- Pestañas: Versículos | Alabanza | Anuncios ----------
  let pestana = SECCIONES[VP.leer("pestana")] ? VP.leer("pestana") : "versos";
  const selPor = { versos: null, canciones: null, anuncios: null };
  function ponPestana(p) {
    pestana = p;
    for (const [s, d] of Object.entries(SECCIONES)) {
      $(d.caja).hidden = s !== p;
      $(d.tab).setAttribute("aria-selected", String(s === p));
    }
    VP.guardar("pestana", p);
    // al cambiar de pestaña se abre lo que tenías elegido ahí (o el primero)
    const actual = elegido();
    if (!actual || secc(actual) !== p) {
      const otro = lista.find((v) => v.id === selPor[p] && secc(v) === p) || lista.find((v) => secc(v) === p);
      if (otro) selecciona(otro.id, true); else { sel = null; pintaLista(); pintaEditor(true); }
    }
  }
  for (const [s, d] of Object.entries(SECCIONES)) $(d.tab).addEventListener("click", () => ponPestana(s));

  // ---------- Orden del culto ----------
  const ICO_ARRIBA = '<svg class="ico" viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>';
  const ICO_ABAJO = '<svg class="ico" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>';
  function pintaBloques() {
    const b = VP.bloques();
    for (const ol of document.querySelectorAll("[data-orden]")) {
      ol.innerHTML = "";
      b.forEach((s, i) => {
        const li = document.createElement("li");
        const n = enHoy(deSeccion(s));
        li.innerHTML = `<span class="n">${i + 1}</span><span class="nom"></span><span class="cnt"></span>
          <button type="button" aria-label="Subir">${ICO_ARRIBA}</button><button type="button" aria-label="Bajar">${ICO_ABAJO}</button>`;
        li.querySelector(".nom").textContent = SECCIONES[s].nombre;
        li.querySelector(".cnt").textContent = n ? `${n} hoy` : "nada hoy";
        const [arr, aba] = li.querySelectorAll("button");
        arr.disabled = i === 0; aba.disabled = i === b.length - 1;
        const mueveBloque = (d) => {
          const nb = [...b]; [nb[i], nb[i + d]] = [nb[i + d], nb[i]];
          VP.guardar("bloques", nb.join(","));
          pintaLista();
        };
        arr.addEventListener("click", () => mueveBloque(-1));
        aba.addEventListener("click", () => mueveBloque(1));
        ol.appendChild(li);
      });
    }
  }

  // ---------- Pantalla de inicio ----------
  const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  { const h = new Date(); $("fechaHoy").textContent = `Hoy es ${DIAS[h.getDay()]} ${h.getDate()} de ${MESES[h.getMonth()]}`; }
  function muestraInicio(si) {
    $("inicio").hidden = !si;
    document.body.style.overflow = si ? "hidden" : "";
    if (si) { cuenta(); $("inicio").scrollTop = 0; }
  }
  for (const t of document.querySelectorAll(".tarjeta[data-ir]")) {
    t.addEventListener("click", () => { muestraInicio(false); ponPestana(t.dataset.ir); });
  }
  $("iPanel").addEventListener("click", () => muestraInicio(false));
  $("btnInicio").addEventListener("click", () => muestraInicio(true));
  $("iProyectar").addEventListener("click", () => {
    muestraInicio(false);
    abreProyeccion();
  });
  // Número de turno de cada elemento marcado (primero versículos e imágenes, luego canciones)
  let numeros = {};
  function numera() {
    numeros = {};
    if (cajaAzar && cajaAzar.checked) return;
    let n = 0;
    for (const v of VP.ordenados(lista)) if (v.activo !== false && VP.tieneContenido(v)) numeros[v.id] = ++n;
  }
  // Filtro de canciones (búsqueda y «solo marcadas»); se muestran hasta 150 a la vez para que el panel no se ponga lento
  let filtro = "", soloMarcadas = false;
  const normal = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const pasaFiltro = (v) =>
    (!soloMarcadas || v.activo !== false) &&
    (!filtro || normal(v.ref).includes(filtro) || normal(v.texto).includes(filtro));
  function pintaLista() {
    cuenta();
    numera();
    elLista.innerHTML = "";
    elCanciones.innerHTML = "";
    elAnuncios.innerHTML = "";
    const MAX = 150;
    let vistas = 0, ocultas = 0;
    const frag = document.createDocumentFragment();
    for (const v of lista) {
      if (!esCancion(v)) { SECCIONES[secc(v)].lista().appendChild(itemLista(v)); continue; }
      if (!pasaFiltro(v) && v.id !== sel) continue;
      if (vistas >= MAX && v.id !== sel) { ocultas++; continue; }
      frag.appendChild(itemLista(v)); vistas++;
    }
    elCanciones.appendChild(frag);
    const mas = $("masCanciones");
    mas.hidden = !ocultas && !(filtro && !vistas);
    mas.textContent = filtro && !vistas ? "Ninguna canción coincide con la búsqueda." : `Hay ${ocultas} canciones más. Escribe en el buscador para encontrarlas.`;
  }
  function rellenaItem(li, v) {
    const ref = li.querySelector(".ref");
    ref.textContent = "";
    if (numeros[v.id]) {
      const n = document.createElement("span");
      n.className = "num"; n.textContent = numeros[v.id];
      n.title = "Turno en la presentación";
      ref.appendChild(n);
    }
    ref.appendChild(document.createTextNode(v.ref.trim() || (v.tipo === "imagen" ? (v.video ? "Video" : "Imagen") : esPres(v) ? "Presentación" : esCancion(v) ? "Canción sin título" : v.anuncio ? "Aviso" : "Sin cita")));
    if (v.id === enPantalla) {
      const a = document.createElement("span");
      a.className = "aire"; a.textContent = "EN PANTALLA";
      ref.appendChild(a);
    } else if (v.id === sigPantalla) {
      const a = document.createElement("span");
      a.className = "sig-tag"; a.textContent = "SIGUE";
      ref.appendChild(a);
    }
    const chip = li.querySelector(".chip");
    if (porPartes(v) && v.paginas.length) {
      li.querySelector(".frag").textContent = `${esPres(v) ? "Presentación" : "Canción"} · ${v.paginas.length} página${v.paginas.length > 1 ? "s" : ""} de PDF`;
      chip.classList.add("foto");
      chip.title = "Presentación en PDF";
      chip.style.background = "#000";
      VP.imagenes.url(v.paginas[0]).then((u) => { if (u) chip.style.background = `#000 url("${u}")`; });
      return;
    }
    if (esCancion(v)) {
      const n = VP.estrofas(v.texto).length;
      chip.classList.remove("foto");
      li.querySelector(".frag").textContent = n ? `Canción · ${n} estrofa${n > 1 ? "s" : ""}` : "Falta la letra";
      chip.style.background = fondoInfo(v.fondo).color;
      chip.title = "Fondo: " + fondoInfo(v.fondo).nombre;
      return;
    }
    if (v.tipo === "imagen") {
      li.querySelector(".frag").textContent = (v.video ? "Video · " : "Imagen · ") + (v.ajuste === "cubrir" ? "llena la pantalla" : "completa");
      chip.classList.add("foto");
      chip.title = "Imagen";
      chip.style.background = "#000";
      VP.imagenes.url(v.imagen).then((u) => { if (u) chip.style.background = `#000 url("${u}")`; });
      return;
    }
    chip.classList.remove("foto");
    li.querySelector(".frag").textContent = v.texto.replace(/\n/g, " ").trim() || "Falta el texto";
    chip.style.background = fondoInfo(v.fondo).color;
    chip.title = "Fondo: " + fondoInfo(v.fondo).nombre;
  }
  function itemLista(v) {
    const li = document.createElement("li");
    li.className = "item" + (v.id === sel ? " sel" : "") + (v.activo === false ? " apagado" : "");
    li.draggable = true;
    li.dataset.id = v.id;
    li.innerHTML = `<span class="asa" title="Arrastra para cambiar el orden">${GRIP}</span>
      <input type="checkbox" class="activo" title="Mostrar en la presentación" aria-label="Mostrar en la presentación">
      <button type="button" class="info"><span class="ref"></span><span class="frag"></span></button>
      <span class="chip"></span>`;
    const caja = li.querySelector(".activo");
    caja.checked = v.activo !== false;
    caja.addEventListener("change", () => {
      v.activo = caja.checked;
      guarda(true); pintaLista();
      const otra = buscaLi(v.id);
      if (otra) otra.querySelector(".activo").focus();
    });
    li.querySelector(".info").addEventListener("click", () => selecciona(v.id));
    rellenaItem(li, v);

    li.addEventListener("dragstart", (e) => {
      arrastra = v.id; li.classList.add("arrastrando");
      e.dataTransfer.effectAllowed = "move";
      try { e.dataTransfer.setData("text/plain", v.id); } catch (_) {}
    });
    li.addEventListener("dragend", () => { arrastra = null; li.classList.remove("arrastrando"); limpiaMarcas(); });
    const despues = (e) => { const r = li.getBoundingClientRect(); return e.clientY > r.top + r.height / 2; };
    const mismaSeccion = () => { const a = lista.find((x) => x.id === arrastra); return a && secc(a) === secc(v); };
    li.addEventListener("dragover", (e) => {
      if (!arrastra || arrastra === v.id || !mismaSeccion()) return;
      e.preventDefault();
      limpiaMarcas();
      li.classList.add(despues(e) ? "marca-abajo" : "marca-arriba");
    });
    li.addEventListener("drop", (e) => {
      if (!arrastra || arrastra === v.id || !mismaSeccion()) return;
      e.preventDefault();
      mueve(arrastra, v.id, despues(e));
    });
    return li;
  }
  function limpiaMarcas() {
    document.querySelectorAll(".lado .marca-arriba,.lado .marca-abajo").forEach((n) => n.classList.remove("marca-arriba", "marca-abajo"));
  }
  function mueve(id, destinoId, despues) {
    const i = lista.findIndex((x) => x.id === id);
    const [it] = lista.splice(i, 1);
    let j = lista.findIndex((x) => x.id === destinoId);
    if (despues) j++;
    lista.splice(j, 0, it);
    guarda(true); pintaLista();
  }
  function actualizaItem(v) {
    const li = buscaLi(v.id);
    if (li) rellenaItem(li, v);
    if (v === elegido()) pintaCabecera(v);
    cuenta();
  }
  // Lugar para meter algo nuevo: después del elegido si es de la misma sección; si no, al final de esa sección
  function posicionNueva(s) {
    const actual = elegido();
    if (actual && secc(actual) === s) return lista.indexOf(actual) + 1;
    let ult = -1;
    lista.forEach((x, i) => { if (secc(x) === s) ult = i; });
    return ult >= 0 ? ult + 1 : lista.length;
  }

  // ---------- Editor ----------
  let estrofaSel = 0;
  function selecciona(id, desdePestana) {
    sel = id;
    estrofaSel = 0;
    const v = elegido();
    if (v) {
      selPor[secc(v)] = id;
      // si lo elegido es de otra sección, cambia de pestaña
      if (!desdePestana && secc(v) !== pestana) ponPestana(secc(v));
    }
    pintaLista();
    pintaEditor(true);
    const li = document.querySelector(".lado .item.sel");
    if (li) li.scrollIntoView({ block: "nearest" });
  }
  // Qué decir cuando la sección está vacía
  const VACIO = {
    versos: ["Agrega el primer versículo", "Escribe la cita, por ejemplo Juan 3:16 o Salmos 23:1-3, y toca «Traer el texto de la Biblia».", "Agregar un versículo", () => $("agregar").click()],
    canciones: ["Agrega la primera canción", "Escribe o pega la letra, o sube tu cancionero (Word, PowerPoint, PDF o Quelea).", "Agregar una canción", () => $("agregarCancion").click()],
    anuncios: ["Agrega el primer anuncio", "Sube la imagen o el video del evento, tu presentación en PDF o escribe un aviso.", "Subir imagen o video", () => $("agregarImg").click()],
  };
  $("sinSelBoton").addEventListener("click", () => VACIO[pestana][3]());
  // Pasos que se ven arriba del editor según lo que estás preparando
  function pasosDe(v) {
    if (esCancion(v) && v.paginas.length) return ["Revisa las páginas de abajo", "Toca una página para verla", "«Proyectar esta página»"];
    if (esCancion(v)) return ["Escribe el título", "Pega la letra (una línea en blanco entre estrofas)", "Elige un fondo", "Toca una estrofa para proyectarla"];
    if (esPres(v)) return ["Revisa las páginas", "Elige cómo se ven", "Toca una página para proyectarla"];
    if (v.tipo === "imagen") return ["Ponle un nombre", "Elige cómo se ve", "«Proyectar este ahora»"];
    if (v.anuncio) return ["Escribe el aviso", "Un título si quieres", "Elige un fondo", "«Proyectar este ahora»"];
    return ["Escribe la cita", "Toca «Traer el texto de la Biblia»", "Elige un fondo", "«Proyectar este ahora»"];
  }
  function pintaCabecera(v) {
    const tipo = esCancion(v) ? "Canción" : esPres(v) ? "Presentación" : v.tipo === "imagen" ? (v.video ? "Video" : "Imagen") : v.anuncio ? "Aviso" : "Versículo";
    const pill = $("edPill");
    pill.textContent = tipo;
    pill.className = "pill" + (esCancion(v) ? " cancion" : secc(v) === "anuncios" ? " anuncio" : "");
    $("edTitulo").textContent = v.ref.trim() || (v.anuncio ? "Aviso nuevo" : tipo === "Versículo" ? "Versículo nuevo" : tipo === "Canción" ? "Canción nueva" : "");
    const ol = $("edPasos");
    ol.innerHTML = "";
    pasosDe(v).forEach((p, i) => {
      const li = document.createElement("li");
      const n = document.createElement("span"); n.textContent = i + 1;
      li.append(n, document.createTextNode(p));
      ol.appendChild(li);
    });
  }
  function pintaEditor(forzar) {
    const v = elegido();
    $("editor").hidden = !v;
    $("sinSeleccion").hidden = !!v;
    if (!v) {
      const [t, p, b] = VACIO[pestana];
      $("sinSelTitulo").textContent = t; $("sinSelTexto").textContent = p; $("sinSelBoton").textContent = b;
      return;
    }
    const esImg = v.tipo === "imagen", esCan = esCancion(v), esP = esPres(v), conPdf = porPartes(v) && v.paginas.length > 0;
    pintaCabecera(v);
    $("camposImagen").hidden = !esImg;
    $("camposPres").hidden = !esP;
    $("camposVerso").hidden = esImg || esCan || esP;
    $("camposCancion").hidden = !esCan;
    $("campoFondo").hidden = esImg || conPdf || esP;
    $("fondoTodos").hidden = esImg || esP;
    $("proyectar").lastChild.textContent = conPdf || esP ? " Proyectar esta página" : esCan ? " Proyectar esta estrofa" : " Proyectar este ahora";
    if (forzar) { avisa(""); }
    marcaFondos(v.fondo);
    if (esP) {
      if (forzar || document.activeElement !== $("nombrePres")) $("nombrePres").value = v.ref;
      $("presContener").setAttribute("aria-pressed", String(v.ajuste !== "cubrir"));
      $("presCubrir").setAttribute("aria-pressed", String(v.ajuste === "cubrir"));
      pintaEstrofas();
    } else if (esCan) {
      if (forzar || document.activeElement !== $("tituloCancion")) $("tituloCancion").value = v.ref;
      if (forzar || document.activeElement !== $("letra")) $("letra").value = v.texto;
      $("mostrarTitulo").checked = v.verTitulo !== false;
      $("mostrarTitulo").parentElement.hidden = conPdf;
      $("campoLetra").hidden = conPdf;
      $("quitarPdf").hidden = !conPdf;
      $("campoPaginas").hidden = !conPdf;
      $("pdfContener").setAttribute("aria-pressed", String(v.ajuste !== "cubrir"));
      $("pdfCubrir").setAttribute("aria-pressed", String(v.ajuste === "cubrir"));
      pintaEstrofas();
    } else if (esImg) {
      if (forzar || document.activeElement !== $("nombreImg")) $("nombreImg").value = v.ref;
      $("ajContener").setAttribute("aria-pressed", String(v.ajuste !== "cubrir"));
      $("ajCubrir").setAttribute("aria-pressed", String(v.ajuste === "cubrir"));
      $("filaSonido").hidden = !v.video;
      $("conSonido").checked = !!v.sonido;
    } else {
      // un aviso escrito usa los mismos campos, sin Biblia ni versión
      const av = !!v.anuncio;
      $("etqCita").textContent = av ? "Título (opcional · sale abajo en dorado)" : "① Cita";
      inCita.placeholder = av ? "Ejemplo: Retiro de jóvenes · Sábado 14" : "Ejemplo: Juan 3:16 o Salmos 23:1-3";
      $("etqTexto").textContent = av ? "Texto del aviso" : "② Texto del versículo (se llena solo, y lo puedes corregir)";
      inTexto.placeholder = av ? "Ejemplo: ¡Bienvenidos! Nos alegra que estés aquí. Con Enter cortas la línea." : "Escribe o pega el versículo. Con Enter cortas la línea.";
      $("traer").hidden = av;
      $("campoVersion").hidden = av;
      if (forzar || document.activeElement !== inCita) inCita.value = v.ref;
      if (forzar || document.activeElement !== inTexto) inTexto.value = v.texto;
      if (forzar || document.activeElement !== $("version")) $("version").value = v.version || "";
    }
    pintaPrevia();
  }

  // ---------- Canciones ----------
  const partesDe = (v) => (v.paginas.length ? v.paginas.map((p) => ({ imagen: p })) : VP.estrofas(v.texto).map((t) => ({ texto: t })));
  function pintaEstrofas() {
    const v = elegido(); if (!v || !porPartes(v)) return;
    const caja = esPres(v) ? $("paginasPres") : $("estrofas");
    const partes = partesDe(v);
    if (estrofaSel >= partes.length) estrofaSel = Math.max(0, partes.length - 1);
    caja.innerHTML = "";
    if (!partes.length) { caja.innerHTML = `<p class="vacia">${esPres(v) ? "Esta presentación no tiene páginas. Toca «Cambiar el PDF»." : "Cuando escribas la letra aparecerán aquí las estrofas."}</p>`; return; }
    partes.forEach((p, k) => {
      const b = document.createElement("button");
      b.type = "button";
      const alAire = viva() && estado.id === v.id && estado.parte === k + 1;
      b.className = "estrofa" + (k === estrofaSel ? " sel" : "") + (alAire ? " aire" : "");
      const n = document.createElement("span");
      n.className = "n"; n.textContent = (p.imagen ? "Página " : "Estrofa ") + (k + 1);
      if (alAire) { const a = document.createElement("span"); a.className = "aire"; a.textContent = "EN PANTALLA"; n.appendChild(a); }
      b.appendChild(n);
      if (p.imagen) {
        const im = document.createElement("img"); im.alt = "";
        VP.imagenes.url(p.imagen).then((u) => { if (u) im.src = u; });
        b.appendChild(im);
      } else {
        const t = document.createElement("span"); t.className = "t"; t.textContent = p.texto;
        b.appendChild(t);
      }
      b.addEventListener("click", () => {
        estrofaSel = k;
        if (viva()) { if (v.activo === false) { v.activo = true; guarda(true); pintaLista(); } manda({ tipo: "ir", id: v.id, parte: k + 1 }); }
        pintaEstrofas(); pintaPrevia();
      });
      caja.appendChild(b);
    });
  }
  $("tituloCancion").addEventListener("input", () => { const v = elegido(); if (!v) return; v.ref = $("tituloCancion").value; actualizaItem(v); pintaPrevia(); guarda(); });
  $("letra").addEventListener("input", () => { const v = elegido(); if (!v) return; v.texto = $("letra").value; actualizaItem(v); pintaEstrofas(); pintaPrevia(); guarda(); });
  $("mostrarTitulo").addEventListener("change", () => { const v = elegido(); if (!v) return; v.verTitulo = $("mostrarTitulo").checked; guarda(true); pintaPrevia(); });
  $("pdfContener").addEventListener("click", () => ponAjuste("contener"));
  $("pdfCubrir").addEventListener("click", () => ponAjuste("cubrir"));
  $("quitarPdf").addEventListener("click", () => {
    const v = elegido(); if (!v) return;
    v.paginas = []; guarda(true); pintaEditor(true); actualizaItem(v); VP.imagenes.limpia(lista);
    $("letra").focus();
  });
  function nuevaCancion(datos) {
    return { id: nuevoId(), tipo: "cancion", ref: "", texto: "", fondo: "aurora", activo: true, imagen: "", ajuste: "contener", paginas: [], verTitulo: true, ...datos };
  }
  $("agregarCancion").addEventListener("click", () => {
    const it = nuevaCancion({});
    lista.splice(posicionNueva("canciones"), 0, it);
    guarda(true); selecciona(it.id);
    $("tituloCancion").focus();
  });
  $("subirCancion").addEventListener("click", () => $("archivoCancion").click());
  $("archivoCancion").addEventListener("change", async () => {
    const archivos = [...$("archivoCancion").files];
    $("archivoCancion").value = "";
    let ultimo = null, deUnPaquete = 0, repetidas = 0;
    // Repetida = mismo título y misma letra (si la letra cambia, es otra versión y se guarda)
    const claveDe = (c) => sinAcento(c.ref.trim()) + "|" + sinAcento(c.texto).replace(/[^a-z0-9ñ]+/g, "");
    const titulos = new Set(lista.filter(esCancion).map(claveDe));
    for (const f of archivos) {
      const r = await leeArchivoCancion(f);
      if (!r) continue;
      if (r.varias) {
        // De un paquete llegan apagadas: marcas solo las que vas a usar
        for (const c of r.varias) {
          const clave = claveDe(c);
          if (titulos.has(clave)) { repetidas++; continue; }
          titulos.add(clave);
          const it = nuevaCancion({ ...c, activo: false });
          lista.push(it); ultimo = ultimo || it; deUnPaquete++;
        }
        continue;
      }
      const it = nuevaCancion({ ref: sinExtension(f.name), ...r });
      lista.push(it); ultimo = it;
    }
    if (!ultimo) { if (repetidas) avisa(`Esas ${repetidas} canciones ya estaban en tu lista, con la misma letra.`, "ok"); return; }
    if (!guardaSeguro()) return;
    selecciona(ultimo.id);
    if (deUnPaquete) {
      avisa(`Se agregaron ${deUnPaquete} canciones${repetidas ? ` (${repetidas} no, porque estaban repetidas con la misma letra)` : ""}. Están sin marcar: márcalas o búscalas cuando las vayas a usar.`, "ok");
    } else avisa(archivos.length > 1 ? "Canciones agregadas. Revisa que las estrofas hayan quedado bien." : "Canción agregada. Revisa que las estrofas hayan quedado bien.", "ok");
  });
  // Guarda y avisa si el navegador ya no tiene espacio
  function guardaSeguro() {
    clearTimeout(reloj);
    if (VP.guardaLista(lista)) { guardado.textContent = "Guardado en este equipo"; guardado.classList.remove("error"); return true; }
    lista = VP.lista(); pintaLista(); pintaEditor(true);
    avisa("No hay espacio en este navegador para tantas canciones. Sube menos o borra algunas.", "error");
    return false;
  }
  $("subirLetra").addEventListener("click", () => $("archivoLetra").click());
  $("archivoLetra").addEventListener("change", async () => {
    const v = elegido(), f = $("archivoLetra").files[0];
    $("archivoLetra").value = "";
    if (!v || !f) return;
    const r = await leeArchivoCancion(f);
    if (!r) return;
    if (r.varias) return avisa("Ese es un paquete con varias canciones. Súbelo con el botón «Subir» de la sección Canciones.", "error");
    v.texto = r.texto || "";
    v.paginas = r.paginas || [];
    if (!v.ref.trim()) v.ref = sinExtension(f.name);
    estrofaSel = 0;
    guarda(true); pintaEditor(true); actualizaItem(v); VP.imagenes.limpia(lista);
    avisa("Listo. Revisa que las estrofas hayan quedado bien.", "ok");
  });

  // ---------- Anuncios: presentaciones en PDF y avisos escritos ----------
  async function agregaPresentacion(f, cambiar) {
    const nombre = f.name.toLowerCase();
    if (/\.(pptx|ppt|key|odp)$/.test(nombre)) {
      return avisa("Para que se vea igual que tu diseño, abre la presentación en PowerPoint y usa Archivo → Guardar como → PDF. Luego súbela aquí.", "error");
    }
    if (!nombre.endsWith(".pdf") && f.type !== "application/pdf") return avisa("Sube la presentación en PDF.", "error");
    let r;
    try { r = await leePdf(f); }
    catch (e) { return avisa(e.message === "sin conexión" ? "Para leer un PDF se necesita internet la primera vez. Revisa la conexión." : "No pude leer ese PDF.", "error"); }
    if (!r) return;
    if (cambiar) {
      const v = elegido(); if (!v || !esPres(v)) return;
      v.paginas = r.paginas; estrofaSel = 0;
      guarda(true); pintaEditor(true); actualizaItem(v); VP.imagenes.limpia(lista);
      return avisa("PDF cambiado.", "ok");
    }
    const it = { id: nuevoId(), tipo: "presentacion", ref: sinExtension(f.name), texto: "", fondo: "estrellas", activo: true, imagen: "", ajuste: "contener", paginas: r.paginas, version: "" };
    lista.splice(posicionNueva("anuncios"), 0, it);
    if (!guardaSeguro()) return;
    selecciona(it.id);
    avisa(`Presentación agregada con ${r.paginas.length} página${r.paginas.length > 1 ? "s" : ""}. Toca una página para proyectarla.`, "ok");
  }
  $("agregarPres").addEventListener("click", () => $("archivoPres").click());
  $("archivoPres").addEventListener("change", async () => {
    const f = $("archivoPres").files[0], cambiar = $("archivoPres").dataset.cambiar === "1";
    $("archivoPres").value = ""; delete $("archivoPres").dataset.cambiar;
    if (f) await agregaPresentacion(f, cambiar);
  });
  $("cambiarPres").addEventListener("click", () => { $("archivoPres").dataset.cambiar = "1"; $("archivoPres").click(); });
  $("nombrePres").addEventListener("input", () => { const v = elegido(); if (!v) return; v.ref = $("nombrePres").value; actualizaItem(v); guarda(); });
  $("presContener").addEventListener("click", () => ponAjuste("contener"));
  $("presCubrir").addEventListener("click", () => ponAjuste("cubrir"));
  $("agregarAviso").addEventListener("click", () => {
    const actual = elegido();
    const it = { id: nuevoId(), tipo: "verso", anuncio: true, ref: "", texto: "", fondo: actual && actual.tipo !== "imagen" && !esPres(actual) ? actual.fondo : "aurora", activo: true, imagen: "", ajuste: "contener", version: "" };
    lista.splice(posicionNueva("anuncios"), 0, it);
    guarda(true); selecciona(it.id);
    inTexto.focus();
    avisa("Escribe el aviso. El tamaño de la letra se acomoda solo.");
  });

  // ---------- Leer archivos de letra o presentación ----------
  const cargas = {};
  const cargaScript = (src) => cargas[src] || (cargas[src] = new Promise((res, rej) => {
    const s = document.createElement("script"); s.src = src; s.onload = res;
    s.onerror = () => { delete cargas[src]; rej(new Error("sin conexión")); };
    document.head.appendChild(s);
  }));
  const JSZIP = "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";
  const PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
  const PDFJS_WORKER = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  const NS_W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const NS_A = "http://schemas.openxmlformats.org/drawingml/2006/main";
  const xml = (s) => new DOMParser().parseFromString(s, "application/xml");
  // Texto de un párrafo de Office: une los trozos y respeta los saltos de línea
  function textoParrafo(p, ns, t, br) {
    let s = "";
    const recorre = (n) => {
      for (const h of n.childNodes) {
        if (h.namespaceURI === ns && h.localName === t) s += h.textContent;
        else if (h.namespaceURI === ns && (h.localName === br || h.localName === "cr")) s += "\n";
        else if (h.namespaceURI === ns && h.localName === "tab") s += " ";
        else if (h.nodeType === 1) recorre(h);
      }
    };
    recorre(p);
    return s.replace(/[ \t]+/g, " ").trim();
  }
  const ordenaLetra = (t) => t.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

  // Paquete de canciones de Quelea (.qsp): un zip con una canción en XML por archivo; cada <section> es una pantalla
  const ROTA = ["aurora", "estrellas", "amanecer", "rayos", "luces", "mar", "nebulosa", "luciernagas", "nubes"];
  const PISTAS = [
    [/milky|star|estrell|galax|space|espacio|night|noche|univers/i, "estrellas"],
    [/cloud|nube|sky|cielo/i, "nubes"],
    [/\bsea\b|ocean|\bmar\b|water|agua|wave|\bola|beach|falls/i, "mar"],
    [/sunrise|sunset|amanec|atardec|mountain|monta/i, "amanecer"],
    [/light|\bluz\b|\bray|rayo|cross|cruz/i, "rayos"],
    [/aurora/i, "aurora"],
    [/bokeh|particul|swirl|blur|abstract|fiber/i, "luces"],
    [/grass|pasto|campo|field/i, "luciernagas"],
    [/nebula|vine/i, "nebulosa"],
  ];
  async function leeQsp(f) {
    avisa("Abriendo el paquete de canciones…");
    await cargaScript(JSZIP);
    const zip = await window.JSZip.loadAsync(f);
    const archivos = Object.values(zip.files).filter((z) => !z.dir && /\.xml$/i.test(z.name));
    const canciones = [];
    for (const [k, z] of archivos.entries()) {
      if (k % 40 === 0) avisa(`Leyendo canciones… ${k} de ${archivos.length}`);
      const d = xml(await z.async("string"));
      if (d.getElementsByTagName("parsererror").length) continue;
      const cancion = d.getElementsByTagName("song")[0];
      if (!cancion) continue;
      const titulo = (cancion.getElementsByTagName("title")[0] || {}).textContent || sinExtension(z.name.split("/").pop());
      const secciones = [...cancion.getElementsByTagName("section")];
      const estrofas = secciones
        .map((s) => {
          const l = [...s.children].find((h) => h.tagName === "lyrics");
          return l ? l.textContent.replace(/\r/g, "").split("\n").map((x) => x.trim()).filter(Boolean).join("\n") : "";
        })
        .filter(Boolean);
      if (!estrofas.length) continue;
      const tema = (secciones[0] && secciones[0].getElementsByTagName("theme")[0] || {}).textContent || "";
      const fondoOriginal = (tema.match(/background(?:video|image):([^$]+)/) || [, ""])[1];
      const pista = PISTAS.find(([re]) => re.test(fondoOriginal) || re.test(titulo));
      canciones.push({ ref: titulo.trim(), texto: estrofas.join("\n\n"), fondo: pista ? pista[1] : ROTA[canciones.length % ROTA.length] });
    }
    if (!canciones.length) throw new Error("vacío");
    return { varias: canciones };
  }

  async function leeArchivoCancion(f) {
    const nombre = f.name.toLowerCase();
    try {
      if (nombre.endsWith(".qsp") || nombre.endsWith(".zip")) return await leeQsp(f);
      if (nombre.endsWith(".txt") || f.type === "text/plain") return { texto: ordenaLetra(await f.text()) };
      if (nombre.endsWith(".docx") || nombre.endsWith(".pptx")) {
        avisa("Leyendo el archivo…");
        await cargaScript(JSZIP);
        const zip = await window.JSZip.loadAsync(f);
        if (nombre.endsWith(".docx")) {
          const doc = xml(await zip.file("word/document.xml").async("string"));
          const ps = [...doc.getElementsByTagNameNS(NS_W, "p")].map((p) => textoParrafo(p, NS_W, "t", "br"));
          const texto = ordenaLetra(ps.join("\n"));
          if (!texto) throw new Error("vacío");
          return { texto };
        }
        // PowerPoint: cada diapositiva con texto es una estrofa
        const nombres = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
          .sort((a, b) => +a.match(/(\d+)\.xml$/)[1] - +b.match(/(\d+)\.xml$/)[1]);
        const estrofas = [];
        for (const n of nombres) {
          const d = xml(await zip.file(n).async("string"));
          const lineas = [...d.getElementsByTagNameNS(NS_A, "p")].map((p) => textoParrafo(p, NS_A, "t", "br")).filter(Boolean);
          if (lineas.length) estrofas.push(lineas.join("\n"));
        }
        if (!estrofas.length) throw new Error("vacío");
        return { texto: estrofas.join("\n\n") };
      }
      if (nombre.endsWith(".pdf") || f.type === "application/pdf") return await leePdf(f);
      if (/\.(ppt|doc|key|pages)$/.test(nombre)) {
        avisa("Ese formato es antiguo. Ábrelo y guárdalo como .pptx, .docx o PDF, y súbelo otra vez.", "error");
        return null;
      }
      avisa("Ese archivo no se puede leer. Usa .txt, Word (.docx), PowerPoint (.pptx) o PDF.", "error");
      return null;
    } catch (e) {
      avisa(e.message === "sin conexión"
        ? "Para leer Word, PowerPoint o PDF se necesita internet la primera vez. Revisa la conexión."
        : e.message === "vacío" ? "No encontré letra en ese archivo. Si es un PowerPoint con imágenes, guárdalo como PDF y súbelo." : "No pude leer ese archivo. Si es PowerPoint, prueba guardarlo como PDF.", "error");
      return null;
    }
  }
  // PDF: cada página se guarda como imagen para proyectarla tal como se ve
  async function leePdf(f) {
    await cargaScript(PDFJS);
    const lib = window.pdfjsLib;
    if (!lib.GlobalWorkerOptions.workerSrc) {
      try {
        const codigo = await (await fetch(PDFJS_WORKER)).text();
        lib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([codigo], { type: "text/javascript" }));
      } catch (e) { throw new Error("sin conexión"); }
    }
    const pdf = await lib.getDocument({ data: await f.arrayBuffer() }).promise;
    if (pdf.numPages > 80) { avisa("Ese PDF tiene más de 80 páginas. Sube solo la canción.", "error"); return null; }
    const paginas = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      avisa(`Preparando página ${i} de ${pdf.numPages}…`);
      const pg = await pdf.getPage(i);
      const base = pg.getViewport({ scale: 1 });
      const vp = pg.getViewport({ scale: Math.min(3, 1920 / base.width) });
      const cv = document.createElement("canvas");
      cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      const c = cv.getContext("2d");
      c.fillStyle = "#fff"; c.fillRect(0, 0, cv.width, cv.height);
      // intent "print" evita depender de requestAnimationFrame (sigue aunque la pestaña quede atrás)
      await pg.render({ canvasContext: c, viewport: vp, intent: "print" }).promise;
      const blob = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.9));
      paginas.push(await VP.imagenes.guarda(blob));
    }
    return { paginas, texto: "" };
  }
  $("nombreImg").addEventListener("input", () => { const v = elegido(); if (!v) return; v.ref = $("nombreImg").value; actualizaItem(v); guarda(); });
  function ponAjuste(a) { const v = elegido(); if (!v) return; v.ajuste = a; guarda(true); pintaEditor(); actualizaItem(v); }
  $("ajContener").addEventListener("click", () => ponAjuste("contener"));
  $("ajCubrir").addEventListener("click", () => ponAjuste("cubrir"));
  inCita.addEventListener("input", () => { const v = elegido(); if (!v) return; v.ref = inCita.value; actualizaItem(v); pintaPrevia(); guarda(); });
  inTexto.addEventListener("input", () => { const v = elegido(); if (!v) return; v.texto = inTexto.value; actualizaItem(v); pintaPrevia(); guarda(); });
  $("version").addEventListener("input", () => {
    const v = elegido(); if (!v) return;
    v.version = $("version").value;
    VP.guardar("version", v.version); // los versículos nuevos usan la última versión que escribiste
    pintaPrevia(); guarda();
  });
  inCita.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const v = elegido();
    if (v && v.anuncio) inTexto.focus(); else traer();
  });

  // ---------- Fondos (miniaturas animadas) ----------
  const miniaturas = [];
  for (const f of ORDEN_FONDOS) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "fondo-op"; b.dataset.fondo = f;
    b.setAttribute("role", "radio");
    const cv = document.createElement("canvas");
    cv.width = 224; cv.height = 126;
    const s = document.createElement("span");
    s.textContent = INFO[f].nombre;
    b.append(cv, s);
    b.addEventListener("click", () => {
      const v = elegido(); if (!v) return;
      v.fondo = f; guarda(true); pintaEditor(); actualizaItem(v);
    });
    elFondos.appendChild(b);
    miniaturas.push({ c: cv.getContext("2d"), dibujar: FONDOS[f].crear(cv.width, cv.height) });
  }

  // ---------- Fondos propios: imagen o video que suben ----------
  let propios = VP.fondosPropios();
  const elPropios = $("fondosPropios");
  // Nombre y muestra de color de cualquier fondo (de los nuestros o de los subidos)
  function fondoInfo(id) {
    if (VP.esPropio(id)) {
      const f = propios.find((x) => x.id === id);
      if (f) return { nombre: f.nombre + (f.tipo === "video" ? " (video)" : ""), color: f.mini ? `#000 url("${f.mini}") center / cover` : "#222" };
    }
    return INFO[id] || INFO.estrellas;
  }
  function marcaFondos(id) {
    for (const b of [...elFondos.children, ...elPropios.children]) if (b.dataset.fondo) b.setAttribute("aria-checked", String(b.dataset.fondo === id));
    $("filaBorrarFondo").hidden = !VP.esPropio(id) || !propios.some((f) => f.id === id);
  }
  function pintaPropios() {
    elPropios.innerHTML = "";
    for (const f of propios) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "fondo-op"; b.dataset.fondo = f.id;
      b.setAttribute("role", "radio");
      const im = document.createElement("img"); im.className = "mini"; im.alt = ""; if (f.mini) im.src = f.mini;
      const s = document.createElement("span"); s.textContent = f.nombre;
      b.append(im, s);
      if (f.tipo === "video") { const t = document.createElement("span"); t.className = "tipo"; t.textContent = "VIDEO"; b.appendChild(t); }
      b.addEventListener("click", () => {
        const v = elegido(); if (!v) return;
        v.fondo = f.id; guarda(true); pintaEditor(); actualizaItem(v);
      });
      elPropios.appendChild(b);
    }
    const subir = document.createElement("button");
    subir.type = "button"; subir.className = "fondo-op subir";
    subir.innerHTML = '<svg class="ico" viewBox="0 0 24 24" style="width:26px;height:26px"><path d="M12 16V4M7 9l5-5 5 5M4 20h16"/></svg><span>Subir fondo<br>imagen o video</span>';
    subir.addEventListener("click", () => $("archivoFondo").click());
    elPropios.appendChild(subir);
    const v = elegido(); if (v) marcaFondos(v.fondo);
  }
  // Foto pequeña del fondo para la lista y la cuadrícula (de un video toma un cuadro del primer segundo)
  async function miniatura(blob, esVideo) {
    const u = URL.createObjectURL(blob);
    try {
      let fuente;
      if (esVideo) {
        fuente = document.createElement("video");
        fuente.muted = true; fuente.playsInline = true; fuente.preload = "auto"; fuente.src = u;
        await new Promise((res, rej) => { fuente.onloadeddata = res; fuente.onerror = rej; setTimeout(rej, 15000); });
        await new Promise((res) => { fuente.onseeked = res; fuente.currentTime = Math.min(1, (fuente.duration || 2) / 2); setTimeout(res, 3000); });
      } else {
        fuente = new Image(); fuente.src = u; await fuente.decode();
      }
      const w = esVideo ? fuente.videoWidth : fuente.naturalWidth, h = esVideo ? fuente.videoHeight : fuente.naturalHeight;
      const cv = document.createElement("canvas"); cv.width = 224; cv.height = 126;
      const k = Math.max(cv.width / w, cv.height / h);
      cv.getContext("2d").drawImage(fuente, (cv.width - w * k) / 2, (cv.height - h * k) / 2, w * k, h * k);
      return cv.toDataURL("image/jpeg", 0.7);
    } catch (e) { return ""; } finally { URL.revokeObjectURL(u); }
  }
  $("archivoFondo").addEventListener("change", async () => {
    const f = $("archivoFondo").files[0];
    $("archivoFondo").value = "";
    if (!f) return;
    const esVideo = f.type.startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(f.name);
    if (!esVideo && !f.type.startsWith("image/")) return avisa("Ese archivo no es imagen ni video.", "error");
    if (esVideo && f.size > 300e6) return avisa("Ese video pesa más de 300 MB. Usa uno más ligero (un fondo de 20 a 60 segundos es suficiente).", "error");
    avisa(esVideo ? "Guardando el video…" : "Guardando la imagen…");
    const blob = esVideo ? f : await preparaImagen(f);
    if (!blob) return avisa("Ese formato no se puede abrir. Usa JPG, PNG, MP4 o WebM.", "error");
    const mini = await miniatura(blob, esVideo);
    if (esVideo && !mini) return avisa("Ese video no se puede reproducir en este navegador. Usa MP4 (H.264) o WebM.", "error");
    try {
      const idBlob = await VP.imagenes.guarda(blob);
      const nuevo = { id: "f-" + nuevoId(), nombre: sinExtension(f.name).slice(0, 40) || "Mi fondo", tipo: esVideo ? "video" : "imagen", blob: idBlob, mini };
      propios.push(nuevo);
      if (!VP.guardaFondos(propios)) { propios.pop(); return avisa("No hay espacio para guardar ese fondo.", "error"); }
      const v = elegido();
      if (v && v.tipo !== "imagen") { v.fondo = nuevo.id; guarda(true); actualizaItem(v); }
      pintaPropios(); pintaEditor();
      avisa("Fondo agregado. Ya lo puedes usar en cualquier versículo o canción.", "ok");
    } catch (e) { avisa("No se pudo guardar ese fondo en este navegador.", "error"); }
  });

  // ---------- Vista previa ----------
  const previa = $("previa"), lienzo = $("lienzoPrevia"), ctxP = lienzo.getContext("2d"), pVerso = $("pVerso"), pCita = $("pCita");
  let escenaP = { nombre: null, dibujar: null, t0: performance.now() };
  function preparaPrevia(nombre) {
    const k = Math.min(window.devicePixelRatio || 1, 1.5) * FONDOS[nombre].escala;
    lienzo.width = Math.max(1, Math.round(previa.clientWidth * k));
    lienzo.height = Math.max(1, Math.round(previa.clientHeight * k));
    escenaP = { nombre, dibujar: FONDOS[nombre].crear(lienzo.width, lienzo.height), t0: escenaP.nombre === nombre ? escenaP.t0 : performance.now() };
  }
  const pImagen = $("pImagen");
  function pintaPrevia() {
    const v = elegido(); if (!v) return;
    // Una canción se ve por estrofas (o páginas del PDF)
    let texto = v.texto, ref = v.ref, imagen = v.tipo === "imagen" ? v.imagen : "";
    if (porPartes(v)) {
      const p = partesDe(v)[estrofaSel] || {};
      imagen = p.imagen || "";
      texto = p.texto || "";
      ref = v.verTitulo === false ? "" : v.ref;
    }
    previa.classList.toggle("es-imagen", !!imagen);
    const esVideo = !!imagen && v.tipo === "imagen" && !!v.video;
    previa.classList.toggle("es-video", esVideo);
    const pVideo = $("pVideo");
    if (!esVideo) pVideo.pause();
    if (imagen) {
      pImagen.classList.toggle("cubrir", v.ajuste === "cubrir");
      pVideo.classList.toggle("cubrir", v.ajuste === "cubrir");
      VP.imagenes.url(imagen).then((u) => {
        if (elegido() !== v) return;
        if (esVideo) { if (pVideo.getAttribute("src") !== u) pVideo.src = u || ""; pVideo.play().catch(() => {}); }
        else pImagen.src = u || "";
      });
      return;
    }
    // Fondo propio (imagen o video) o uno de los animados
    const propio = VP.esPropio(v.fondo) ? propios.find((x) => x.id === v.fondo) : null;
    previa.classList.toggle("con-propio", !!propio);
    previa.classList.toggle("con-video", !!propio && propio.tipo === "video");
    const pFV = $("pFondoVid");
    if (propio) {
      VP.imagenes.url(propio.blob).then((u) => {
        if (elegido() !== v || !u) return;
        if (propio.tipo === "video") { if (pFV.getAttribute("src") !== u) pFV.src = u; pFV.play().catch(() => {}); }
        else { pFV.pause(); $("pFondoImg").src = u; }
      });
    } else pFV.pause();
    const f = FONDOS[v.fondo] ? v.fondo : "estrellas";
    if (escenaP.nombre !== f) preparaPrevia(f);
    pVerso.innerHTML = "";
    if (texto.trim()) {
      for (const l of texto.split("\n")) {
        const s = document.createElement("span");
        s.className = "linea"; s.textContent = l || " ";
        pVerso.appendChild(s);
      }
    } else pVerso.innerHTML = `<span class="linea fantasma">${esCancion(v) ? "Aquí aparecerá la letra" : v.anuncio ? "Aquí aparecerá tu aviso" : "Aquí aparecerá el versículo"}</span>`;
    pCita.textContent = ref.trim();
    pCita.hidden = !ref.trim();
    $("pVersion").textContent = v.tipo === "verso" && !v.anuncio ? (v.version || "").trim() : "";
    ajustaPrevia();
  }
  function ajustaPrevia() {
    const W = previa.clientWidth, H = previa.clientHeight;
    if (!W) return;
    let tam = Math.min(W * 0.072, H * 0.115);
    pVerso.style.fontSize = tam + "px";
    for (let n = 0; n < 40 && pVerso.scrollHeight > H * 0.58; n++) { tam *= 0.95; pVerso.style.fontSize = tam + "px"; }
    pCita.style.fontSize = Math.max(10, W * 0.023) + "px";
  }
  new ResizeObserver(() => { if (escenaP.nombre) preparaPrevia(escenaP.nombre); ajustaPrevia(); }).observe(previa);

  let cuadroN = 0;
  function cuadro(ahora) {
    if (escenaP.dibujar && !$("editor").hidden && !previa.classList.contains("es-imagen") && !previa.classList.contains("con-propio")) escenaP.dibujar(ctxP, (ahora - escenaP.t0) / 1000);
    // las miniaturas a medio ritmo para no cansar la computadora
    if (cuadroN++ % 2 === 0) for (const m of miniaturas) m.dibujar(m.c, ahora / 1000);
    requestAnimationFrame(cuadro);
  }

  // ---------- Traer texto de la Biblia (Reina-Valera 1909) ----------
  const LIBROS = ["Génesis","Éxodo","Levítico","Números","Deuteronomio","Josué","Jueces","Rut","1 Samuel","2 Samuel","1 Reyes","2 Reyes","1 Crónicas","2 Crónicas","Esdras","Nehemías","Ester","Job","Salmos","Proverbios","Eclesiastés","Cantares","Isaías","Jeremías","Lamentaciones","Ezequiel","Daniel","Oseas","Joel","Amós","Abdías","Jonás","Miqueas","Nahúm","Habacuc","Sofonías","Hageo","Zacarías","Malaquías","Mateo","Marcos","Lucas","Juan","Hechos","Romanos","1 Corintios","2 Corintios","Gálatas","Efesios","Filipenses","Colosenses","1 Tesalonicenses","2 Tesalonicenses","1 Timoteo","2 Timoteo","Tito","Filemón","Hebreos","Santiago","1 Pedro","2 Pedro","1 Juan","2 Juan","3 Juan","Judas","Apocalipsis"];
  const POETICOS = new Set(["Job", "Salmos", "Proverbios", "Eclesiastés", "Cantares", "Lamentaciones", "Isaías"]);
  const sinAcento = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const CLAVES = LIBROS.map((l) => sinAcento(l).replace(/[\s.]/g, ""));
  const ALIAS = {
    gn: "genesis", gen: "genesis", ex: "exodo", lv: "levitico", lev: "levitico", nm: "numeros", num: "numeros", dt: "deuteronomio", deut: "deuteronomio",
    jos: "josue", jue: "jueces", sam: "samuel", s: "samuel", re: "reyes", rey: "reyes", r: "reyes", cr: "cronicas", cro: "cronicas", cron: "cronicas",
    neh: "nehemias", est: "ester", sal: "salmos", salmo: "salmos", sl: "salmos", pr: "proverbios", prov: "proverbios", ec: "eclesiastes", ecl: "eclesiastes",
    cnt: "cantares", cant: "cantares", cantar: "cantares", cantardeloscantares: "cantares", is: "isaias", isa: "isaias", jer: "jeremias", lm: "lamentaciones", lam: "lamentaciones",
    ez: "ezequiel", eze: "ezequiel", dn: "daniel", dan: "daniel", os: "oseas", jl: "joel", am: "amos", abd: "abdias", jon: "jonas", mi: "miqueas", miq: "miqueas",
    nah: "nahum", hab: "habacuc", sof: "sofonias", hag: "hageo", zac: "zacarias", mal: "malaquias",
    mt: "mateo", mat: "mateo", mc: "marcos", mr: "marcos", lc: "lucas", jn: "juan", hch: "hechos", hech: "hechos", ro: "romanos", rom: "romanos",
    co: "corintios", cor: "corintios", ga: "galatas", gal: "galatas", ef: "efesios", efe: "efesios", fil: "filipenses", flp: "filipenses", col: "colosenses",
    ts: "tesalonicenses", tes: "tesalonicenses", ti: "timoteo", tim: "timoteo", tit: "tito", flm: "filemon", heb: "hebreos", stg: "santiago", sant: "santiago",
    pe: "pedro", ped: "pedro", jud: "judas", ap: "apocalipsis", apoc: "apocalipsis",
  };
  function buscaLibro(nombre) {
    const k0 = sinAcento(nombre).replace(/[\s.]/g, "");
    const m = k0.match(/^([123])(.*)$/);
    const num = m ? m[1] : "";
    let base = m ? m[2] : k0;
    if (ALIAS[base]) base = ALIAS[base];
    const k = num + base;
    let i = CLAVES.indexOf(k);
    if (i < 0 && base.length >= 2) i = CLAVES.findIndex((c) => c.startsWith(k) && (num || !/^\d/.test(c)));
    return i;
  }
  function interpreta(t) {
    const m = t.trim().match(/^([123]?\s*[^\d:]+?)\s*(\d+)(?:\s*[:.,\s]\s*(\d+)(?:\s*[-–]\s*(\d+))?)?\s*$/);
    if (!m) return null;
    const i = buscaLibro(m[1]);
    if (i < 0) return { error: `No encontré el libro «${m[1].trim()}». Escribe por ejemplo Juan 3:16.` };
    if (!m[3]) return { error: `Agrega el versículo, por ejemplo ${LIBROS[i]} ${m[2]}:1.` };
    const ini = +m[3], fin = m[4] ? +m[4] : ini;
    if (fin < ini) return { error: "El rango va al revés. Escribe por ejemplo Salmos 23:1-3." };
    if (fin - ini > 9) return { error: "Son muchos versículos para una sola pantalla. Pon máximo 10." };
    return { num: i + 1, libro: LIBROS[i], cap: +m[2], ini, fin };
  }
  const ACROSTICO = /^(ALEPH|BETH|GIMEL|DALETH|HE|VAU|ZAIN|CHETH|TETH|JOD|CAPH|LAMED|MEM|NUN|SAMECH|AIN|PE|TZADDI|COPH|RESH|SIN|TAU)\.\s+/;
  function moderniza(t) {
    return t
      .replace(/\s+/g, " ").trim()
      .replace(ACROSTICO, "")
      .replace(/(^|[^\p{L}])á(?=[^\p{L}]|$)/gu, "$1a")
      .replace(/(^|[^\p{L}])Á(?=[^\p{L}]|$)/gu, "$1A")
      .replace(/(^|[^\p{L}])é(?=[^\p{L}]|$)/gu, "$1e")
      .replace(/(^|[^\p{L}])ó(?=[^\p{L}]|$)/gu, "$1o")
      .replace(/^([A-ZÁÉÍÓÚÑ])([A-ZÁÉÍÓÚÑ]+)(?=[^\p{L}])/u, (m, a, b) => a + b.toLowerCase())
      .replace(/(?<!\p{L})(F|f)ué(?!\p{L})/gu, "$1ue")
      .replace(/(?<!\p{L})dió(?!\p{L})/gu, "dio").replace(/(?<!\p{L})vió(?!\p{L})/gu, "vio").replace(/(?<!\p{L})fuí(?!\p{L})/gu, "fui");
  }
  function avisa(txt, tipo) {
    for (const el of [aviso, $("avisoImg"), $("avisoCancion"), $("avisoPres")]) { el.textContent = txt; el.className = "aviso" + (tipo ? " " + tipo : ""); }
  }

  async function traer() {
    const v = elegido(); if (!v) return;
    const p = interpreta(inCita.value);
    if (!p) return avisa("Escribe la cita así: Juan 3:16 o Salmos 23:1-3", "error");
    if (p.error) return avisa(p.error, "error");
    avisa("Buscando en la Reina-Valera 1909…");
    try {
      const r = await fetch(`https://api.getbible.net/v2/valera/${p.num}/${p.cap}.json`);
      if (!r.ok) return avisa(`${p.libro} no tiene capítulo ${p.cap}.`, "error");
      const d = await r.json();
      const partes = (d.verses || []).filter((x) => x.verse >= p.ini && x.verse <= p.fin).map((x) => moderniza(x.text));
      if (!partes.length) return avisa(`${p.libro} ${p.cap} no tiene el versículo ${p.ini}.`, "error");
      if (elegido() !== v) return;
      v.texto = partes.join(POETICOS.has(p.libro) ? "\n" : " ");
      v.ref = `${p.libro} ${p.cap}:${p.ini}${p.fin !== p.ini ? "-" + p.fin : ""}`;
      v.version = "Reina-Valera 1909";
      inCita.value = v.ref; inTexto.value = v.texto; $("version").value = v.version;
      actualizaItem(v); pintaPrevia(); guarda(true);
      avisa("Listo. Si quieres, corrige o corta el texto abajo.", "ok");
    } catch (e) {
      avisa("No pude traer el texto (¿sin internet?). Puedes escribirlo a mano abajo.", "error");
    }
  }
  $("traer").addEventListener("click", traer);

  // ---------- Botones que piden confirmar con un segundo toque ----------
  function dobleToque(boton, texto, accion) {
    const original = boton.innerHTML;
    let armado = false, t;
    boton.addEventListener("click", () => {
      if (!armado) {
        armado = true; boton.classList.add("confirmar"); boton.textContent = texto;
        t = setTimeout(() => { armado = false; boton.classList.remove("confirmar"); boton.innerHTML = original; }, 3500);
        return;
      }
      clearTimeout(t); armado = false; boton.classList.remove("confirmar"); boton.innerHTML = original;
      accion();
    });
  }

  // ---------- Acciones ----------
  $("agregar").addEventListener("click", () => {
    const actual = elegido();
    const nuevo = { id: nuevoId(), tipo: "verso", ref: "", texto: "", fondo: actual && actual.tipo !== "imagen" && !esPres(actual) ? actual.fondo : "estrellas", activo: true, imagen: "", ajuste: "contener", version: VP.leer("version") ?? "Reina-Valera 1909" };
    lista.splice(posicionNueva("versos"), 0, nuevo);
    guarda(true);
    selecciona(nuevo.id);
    inCita.focus();
    avisa("Escribe la cita y toca «Traer el texto de la Biblia», o escribe el texto a mano.");
  });
  // ---------- Imágenes ----------
  // Achica fotos muy grandes (más de 2560 px) para que carguen rápido; GIF y SVG se guardan tal cual
  async function preparaImagen(file) {
    if (/gif|svg/.test(file.type)) return file;
    let bmp;
    try { bmp = await createImageBitmap(file); } catch (e) { return null; }
    const k = Math.min(1, 2560 / Math.max(bmp.width, bmp.height));
    if (k === 1 && file.size < 4e6) { bmp.close && bmp.close(); return file; }
    const cv = document.createElement("canvas");
    cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
    bmp.close && bmp.close();
    const tipo = file.type === "image/png" ? "image/png" : "image/jpeg";
    return new Promise((r) => cv.toBlob((b) => r(b || file), tipo, 0.9));
  }
  const sinExtension = (n) => n.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").trim();
  async function agregaImagenes(archivos) {
    const esVid = (f) => f.type.startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(f.name);
    const fotos = [...archivos].filter((f) => esVid(f) || f.type.startsWith("image/") || /\.(jpe?g|png|webp|gif|heic)$/i.test(f.name));
    if (!fotos.length) return avisa("Ese archivo no es imagen ni video. Usa JPG, PNG, WebP, GIF, MP4 o WebM.", "error");
    avisa(fotos.length > 1 ? `Cargando ${fotos.length} archivos…` : "Cargando…");
    let pos = posicionNueva("anuncios"), ultimo = null, fallidas = 0;
    for (const f of fotos) {
      const video = esVid(f);
      if (video && f.size > 500e6) { fallidas++; continue; }
      const blob = video ? f : await preparaImagen(f);
      if (!blob) { fallidas++; continue; }
      try {
        const imagen = await VP.imagenes.guarda(blob);
        const it = { id: nuevoId(), tipo: "imagen", ref: sinExtension(f.name), texto: "", fondo: "estrellas", activo: true, imagen, ajuste: "contener", video, sonido: video };
        lista.splice(pos++, 0, it);
        ultimo = it;
      } catch (e) { fallidas++; }
    }
    if (ultimo) { guarda(true); selecciona(ultimo.id); }
    if (fallidas) avisa(`${fallidas === fotos.length ? "No se pudo" : `No se pudieron ${fallidas} de ${fotos.length}`}: ese formato no se puede abrir (las fotos HEIC de iPhone, por ejemplo) o el video pesa más de 500 MB. Usa JPG, PNG o MP4.`, "error");
    else avisa(fotos.length > 1 ? `Se agregaron ${fotos.length} diapositivas.` : ultimo && ultimo.video ? "Video agregado. Ya puedes proyectarlo." : "Imagen agregada. Ya puedes proyectarla.", "ok");
  }
  $("conSonido").addEventListener("change", () => { const v = elegido(); if (!v) return; v.sonido = $("conSonido").checked; guarda(true); });
  dobleToque($("borrarFondo"), "¿Borrar este fondo? Toca otra vez", () => {
    const v = elegido(); if (!v || !VP.esPropio(v.fondo)) return;
    const id = v.fondo;
    propios = propios.filter((f) => f.id !== id);
    VP.guardaFondos(propios);
    for (const x of lista) if (x.fondo === id) x.fondo = "estrellas";
    guarda(true); pintaPropios(); pintaLista(); pintaEditor();
    VP.imagenes.limpia(lista);
    avisa("Fondo borrado. Los que lo usaban quedaron con Estrellitas.", "ok");
  });
  $("agregarImg").addEventListener("click", () => $("archivoImg").click());
  $("archivoImg").addEventListener("change", async () => { await agregaImagenes($("archivoImg").files); $("archivoImg").value = ""; });
  $("cambiarImg").addEventListener("click", () => $("archivoCambio").click());
  $("archivoCambio").addEventListener("change", async () => {
    const v = elegido(), f = $("archivoCambio").files[0];
    $("archivoCambio").value = "";
    if (!v || !f) return;
    const blob = await preparaImagen(f);
    if (!blob) return avisa("Ese formato no se puede abrir. Pídela en JPG o PNG.", "error");
    v.imagen = await VP.imagenes.guarda(blob);
    guarda(true); pintaEditor(); actualizaItem(v);
    VP.imagenes.limpia(lista);
    avisa("Imagen cambiada.", "ok");
  });
  // Arrastrar archivos de imagen sobre el panel
  const traeArchivos = (e) => e.dataTransfer && [...e.dataTransfer.types].includes("Files");
  let salida;
  addEventListener("dragover", (e) => {
    if (!traeArchivos(e)) return;
    e.preventDefault();
    document.body.classList.add("soltando");
    clearTimeout(salida);
    salida = setTimeout(() => document.body.classList.remove("soltando"), 300);
  });
  addEventListener("drop", (e) => {
    if (!traeArchivos(e)) return;
    e.preventDefault();
    document.body.classList.remove("soltando");
    const archivos = [...e.dataTransfer.files];
    const pdf = archivos.find((f) => /\.pdf$/i.test(f.name) || f.type === "application/pdf");
    const resto = archivos.filter((f) => f !== pdf);
    muestraInicio(false);
    if (pdf) agregaPresentacion(pdf);
    if (resto.length || !pdf) agregaImagenes(resto);
  });

  $("duplicar").addEventListener("click", () => {
    const v = elegido(); if (!v) return;
    const copia = { ...v, id: nuevoId() };
    lista.splice(lista.indexOf(v) + 1, 0, copia);
    guarda(true); selecciona(copia.id);
  });
  function corre(d) {
    const v = elegido(); if (!v) return;
    // cambia de lugar con el vecino de la misma sección
    const i = lista.indexOf(v);
    let j = i + d;
    while (j >= 0 && j < lista.length && secc(lista[j]) !== secc(v)) j += d;
    if (j < 0 || j >= lista.length) return;
    [lista[i], lista[j]] = [lista[j], lista[i]];
    guarda(true); pintaLista();
  }
  $("subir").addEventListener("click", () => corre(-1));
  $("bajar").addEventListener("click", () => corre(1));
  dobleToque($("eliminar"), "¿Eliminar? Toca otra vez", () => {
    const v = elegido(); if (!v) return;
    const i = lista.indexOf(v);
    lista.splice(i, 1);
    guarda(true);
    if (v.tipo !== "verso") VP.imagenes.limpia(lista);
    sel = lista[Math.min(i, lista.length - 1)] ? lista[Math.min(i, lista.length - 1)].id : null;
    pintaLista(); pintaEditor(true);
  });
  dobleToque($("fondoTodos"), "¿Cambiar el fondo de todos? Toca otra vez", () => {
    const v = elegido(); if (!v) return;
    for (const x of lista) x.fondo = v.fondo;
    guarda(true); pintaLista();
    avisa(`Todos los versículos tienen ahora el fondo ${fondoInfo(v.fondo).nombre}.`, "ok");
  });
  dobleToque($("restaurar"), "¿Borrar tus cambios y volver a los originales? Toca otra vez", () => {
    lista = VP.porDefecto();
    sel = lista[0] ? lista[0].id : null;
    guarda(true); pintaLista(); pintaEditor(true);
    VP.imagenes.limpia(lista);
  });

  // Copia en archivo
  const aTexto = (blob) => new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = () => r(null); fr.readAsDataURL(blob); });
  $("exportar").addEventListener("click", async () => {
    // Las imágenes van dentro del archivo para que la copia sirva en otra computadora
    const copia = [];
    const lee = async (id) => { const b = await VP.imagenes.lee(id).catch(() => null); return b ? aTexto(b) : null; };
    for (const v of lista) {
      if (v.tipo === "imagen") copia.push({ ...v, imagenData: (await lee(v.imagen)) || undefined });
      else if (v.paginas && v.paginas.length) {
        const datos = [];
        for (const p of v.paginas) datos.push(await lee(p));
        copia.push({ ...v, paginasData: datos });
      } else copia.push(v);
    }
    // también los fondos propios que se usan
    const usados = new Set(lista.map((v) => v.fondo));
    const fondos = [];
    for (const f of propios) if (usados.has(f.id)) fondos.push({ ...f, data: await lee(f.blob) });
    const blob = new Blob([JSON.stringify({ versiculos: copia, fondos }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "versiculos-en-pantalla.json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  $("importar").addEventListener("click", () => $("archivo").click());
  $("archivo").addEventListener("change", async () => {
    const f = $("archivo").files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      const l = VP.limpia(Array.isArray(d) ? d : d.versiculos || []);
      if (!l.length) throw new Error("vacío");
      for (const v of l) {
        if (v.tipo === "imagen" && v.imagenData) {
          try { v.imagen = await VP.imagenes.guarda(await (await fetch(v.imagenData)).blob()); } catch (e) { v.imagen = ""; }
        }
        if (Array.isArray(v.paginasData)) {
          const ids = [];
          for (const d of v.paginasData) {
            if (!d) continue;
            try { ids.push(await VP.imagenes.guarda(await (await fetch(d)).blob())); } catch (e) {}
          }
          v.paginas = ids;
        }
        delete v.imagenData;
        delete v.paginasData;
      }
      // fondos propios que venían en la copia (se conservan los que ya existen)
      if (Array.isArray(d.fondos)) {
        for (const fo of d.fondos) {
          if (!fo || !fo.id || !fo.data || propios.some((x) => x.id === fo.id)) continue;
          try {
            const idBlob = await VP.imagenes.guarda(await (await fetch(fo.data)).blob());
            propios.push({ id: String(fo.id), nombre: String(fo.nombre || "Fondo"), tipo: fo.tipo === "video" ? "video" : "imagen", blob: idBlob, mini: String(fo.mini || "") });
          } catch (e) {}
        }
        VP.guardaFondos(propios);
        pintaPropios();
      }
      lista = l; sel = lista[0].id;
      guarda(true); pintaLista(); pintaEditor(true);
      VP.imagenes.limpia(lista);
      guardado.textContent = `Se cargaron ${l.length} versículos del archivo`;
    } catch (e) {
      guardado.textContent = "Ese archivo no tiene versículos de esta presentación.";
      guardado.classList.add("error");
    }
    $("archivo").value = "";
  });

  // Ajustes de la presentación
  const selTiempo = $("tiempo");
  cajaAzar = $("azar");
  let ultimoAuto = "auto";
  function pintaModo() {
    const manual = selTiempo.value === "manual";
    $("mAuto").setAttribute("aria-pressed", String(!manual));
    $("mManual").setAttribute("aria-pressed", String(manual));
    if (!manual) ultimoAuto = selTiempo.value;
  }
  function ponTiempo(v) {
    selTiempo.value = v;
    if (!selTiempo.value) selTiempo.value = "auto";
    VP.guardar("tiempo", selTiempo.value);
    pintaModo();
  }
  selTiempo.value = VP.leer("tiempo") || "auto";
  if (!selTiempo.value) selTiempo.value = "auto";
  cajaAzar.checked = VP.leer("azar") === "1";
  pintaModo();
  selTiempo.addEventListener("change", () => ponTiempo(selTiempo.value));
  $("mAuto").addEventListener("click", () => ponTiempo(ultimoAuto));
  $("mManual").addEventListener("click", () => ponTiempo("manual"));
  cajaAzar.addEventListener("change", () => { VP.guardar("azar", cajaAzar.checked ? "1" : "0"); pintaLista(); });

  // Elegir varios de un jalón
  const marcaSeccion = (s, on) => { for (const v of lista) if (secc(v) === s) v.activo = on; guarda(true); pintaLista(); };
  $("marcarTodos").addEventListener("click", () => marcaSeccion("versos", true));
  $("desmarcarTodos").addEventListener("click", () => { marcaSeccion("versos", false); avisa("Ahora marca solo los versículos que vas a usar."); });
  $("marcarAnuncios").addEventListener("click", () => marcaSeccion("anuncios", true));
  $("desmarcarAnuncios").addEventListener("click", () => { marcaSeccion("anuncios", false); avisa("Ahora marca solo los anuncios que vas a usar."); });
  dobleToque($("nuevoDomingo"), "¿Seguro? Toca otra vez para quitar todas las palomitas", () => {
    for (const v of lista) v.activo = false;
    guarda(true); pintaLista();
  });
  $("quitarCanciones").addEventListener("click", () => { for (const v of lista) if (esCancion(v)) v.activo = false; guarda(true); pintaLista(); });
  $("soloMarcadas").addEventListener("click", () => {
    soloMarcadas = !soloMarcadas;
    $("soloMarcadas").setAttribute("aria-pressed", String(soloMarcadas));
    pintaLista();
  });
  let relojBusca;
  $("buscarCancion").addEventListener("input", () => {
    clearTimeout(relojBusca);
    relojBusca = setTimeout(() => { filtro = normal($("buscarCancion").value.trim()); pintaLista(); }, 150);
  });

  // ---------- Control de la proyección ----------
  const manda = (m) => VP.canal && VP.canal.postMessage(m);
  const viva = () => Date.now() - ultimoEstado < 2500;
  function abreProyeccion(inicio, parte) {
    const url = "./" + (inicio ? "?inicio=" + encodeURIComponent(inicio) + (parte > 1 ? "&parte=" + parte : "") : "");
    const w = window.open(url, "vp-proyeccion");
    if (!w) location.href = url;
  }
  $("abrir").addEventListener("click", () => (viva() ? abreProyeccion() : abreProyeccion(sel)));
  $("rAnt").addEventListener("click", () => manda({ tipo: "ant" }));
  $("rSig").addEventListener("click", () => manda({ tipo: "sig" }));
  $("rPausa").addEventListener("click", () => manda({ tipo: "pausa" }));
  $("rNegro").addEventListener("click", () => manda({ tipo: "negro" }));
  $("proyectar").addEventListener("click", () => {
    const v = elegido(); if (!v) return;
    if (!VP.tieneContenido(v)) return avisa(esCancion(v) ? "Primero escribe la letra de la canción." : "Primero escribe el texto del versículo.", "error");
    if (v.activo === false) { v.activo = true; pintaLista(); }
    guarda(true);
    const parte = porPartes(v) ? estrofaSel + 1 : 1;
    if (viva()) manda({ tipo: "ir", id: v.id, parte });
    else abreProyeccion(v.id, parte);
  });

  function pintaRemoto() {
    const ok = viva();
    $("remoto").classList.toggle("apagado", !ok);
    if (!ok) {
      $("enAire").textContent = "La proyección no está abierta";
      if (enPantalla || sigPantalla) { enPantalla = sigPantalla = null; pintaLista(); }
      return;
    }
    const v = lista.find((x) => x.id === estado.id);
    const s = lista.find((x) => x.id === estado.sigId);
    const nombre = (x) => x.ref || (x.tipo === "imagen" ? "imagen" : "sin título");
    let t = v ? `En pantalla: ${nombre(v)}` : "Proyección abierta";
    if (v && estado.partes > 1) t += ` (${estado.parte} de ${estado.partes})`;
    if (estado.negro) t = "Pantalla en negro · " + t;
    if (estado.manual && s) t += s === v ? ` · sigue: ${v.paginas && v.paginas.length ? "página" : "estrofa"} ${estado.sigParte}` : ` · sigue: ${nombre(s)}`;
    else t += estado.tocando ? ` · cambia en ${estado.restante} s` : " · en pausa";
    $("enAire").textContent = t;
    $("rNegro").setAttribute("aria-pressed", String(!!estado.negro));
    $("rPausaIco").innerHTML = estado.tocando
      ? '<rect class="lleno" x="6" y="5" width="4" height="14" rx="1"/><rect class="lleno" x="14" y="5" width="4" height="14" rx="1"/>'
      : '<path class="lleno" d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/>';
  }
  if (VP.canal) {
    VP.canal.addEventListener("message", (e) => {
      const m = e.data || {};
      if (m.tipo !== "estado") return;
      const parteAntes = estado.parte, idAntes = estado.id;
      estado = m; ultimoEstado = Date.now();
      if (enPantalla !== m.id || sigPantalla !== m.sigId) { enPantalla = m.id; sigPantalla = m.sigId; pintaLista(); }
      if ((parteAntes !== m.parte || idAntes !== m.id) && elegido() && porPartes(elegido())) {
        // sigue la estrofa en pantalla si estás viendo esa canción
        if (m.id === sel) estrofaSel = Math.max(0, m.parte - 1);
        pintaEstrofas(); pintaPrevia();
      }
      pintaRemoto();
    });
    manda({ tipo: "hola" });
  }

  // Siguiente/anterior con el teclado o con un control de presentación (manda → o AvPág)
  addEventListener("keydown", (e) => {
    const t = e.target;
    if (t.closest && t.closest("input, textarea, select, [contenteditable]")) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === "Escape" && !$("inicio").hidden) return muestraInicio(false);
    if (k === "ArrowRight" || k === "PageDown") { e.preventDefault(); manda({ tipo: "sig" }); }
    else if (k === "ArrowLeft" || k === "PageUp") { e.preventDefault(); manda({ tipo: "ant" }); }
    else if (k === "b" || k === "B" || k === ".") manda({ tipo: "negro" });
  });
  setInterval(pintaRemoto, 1000);

  // Si otra pestaña del panel cambia la lista, la tomamos
  addEventListener("storage", (e) => {
    if (e.key === VP.CLAVE) {
      lista = VP.lista();
      if (!elegido()) sel = lista[0] ? lista[0].id : null;
      pintaLista(); pintaEditor();
    } else if (e.key === "vp-tiempo") { selTiempo.value = e.newValue || "auto"; if (!selTiempo.value) selTiempo.value = "auto"; pintaModo(); }
    else if (e.key === "vp-azar") { cajaAzar.checked = e.newValue === "1"; pintaLista(); }
    else if (e.key === "vp-bloques") pintaLista();
  });

  // ---------- Inicio ----------
  midaBarra();
  pintaPropios();
  if (elegido()) selPor[secc(elegido())] = sel;
  ponPestana(pestana);
  pintaLista();
  pintaEditor(true);
  muestraInicio(true);
  if (document.fonts) document.fonts.ready.then(ajustaPrevia);
  requestAnimationFrame(cuadro);

  // Botón Actualizar: borra la copia guardada de la página (no tus datos) y recarga panel y proyección
  $("actualizar").addEventListener("click", async () => {
    const b = $("actualizar");
    const texto = b.querySelector("span");
    // Sin internet no se borra nada: si no, se perdería la copia para usar sin conexión
    let hayRed = navigator.onLine;
    if (hayRed) {
      try { await fetch("sw.js?comprobar=" + Date.now(), { cache: "no-store" }); } catch (e) { hayRed = false; }
    }
    if (!hayRed) {
      texto.textContent = "Sin internet";
      avisa("Para actualizar se necesita internet. Sin conexión la página sigue funcionando con la copia guardada.", "error");
      setTimeout(() => { texto.textContent = "Actualizar"; }, 3000);
      return;
    }
    b.disabled = true;
    texto.textContent = "Actualizando…";
    try { for (const k of await caches.keys()) await caches.delete(k); } catch (e) {}
    try {
      const regs = navigator.serviceWorker ? await navigator.serviceWorker.getRegistrations() : [];
      for (const r of regs) await r.unregister();
    } catch (e) {}
    manda({ tipo: "recargar" });
    setTimeout(() => location.reload(), 400);
  });

  // Copia para usar sin internet (la página, sus archivos y las librerías de lectura)
  if ("serviceWorker" in navigator && window.isSecureContext) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
