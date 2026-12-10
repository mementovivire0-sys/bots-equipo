// HQ Espejo — ventanita de la extensión: conectar con HQ, opciones y últimos envíos.
"use strict";

const $ = (id) => document.getElementById(id);
const OPCIONES = ["activo", "rotar", "rotarSiempre", "recargarWs", "aviso", "pedidos"];
const PREFIJO = "HQESPEJO1.";

/** «HQESPEJO1.<base64url de {u,k,l,n,h}>» → objeto de conexión, o null. */
function leerCodigo(texto) {
  const t = String(texto || "").trim();
  if (!t.startsWith(PREFIJO)) return null;
  try {
    const b64 = t.slice(PREFIJO.length).replace(/-/g, "+").replace(/_/g, "/");
    const json = decodeURIComponent(escape(atob(b64)));
    const c = JSON.parse(json);
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(c.u) || !c.k || !/^[a-f0-9]{64}$/.test(c.l)) return null;
    return { u: c.u, k: c.k, l: c.l, n: c.n || "", h: /^https:\/\//.test(c.h || "") ? c.h : "" };
  } catch (e) {
    return null;
  }
}

async function probar(c) {
  const r = await fetch(`${c.u}/rest/v1/rpc/espejo_probar`, {
    method: "POST",
    headers: { apikey: c.k, Authorization: `Bearer ${c.k}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_llave: c.l }),
  });
  if (!r.ok) throw new Error(r.status === 400 || r.status === 401 ? "la llave no vale" : `error ${r.status}`);
  return r.json();
}

const hace = (ms) => {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return `hace ${s} s`;
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  return `hace ${Math.round(s / 3600)} h`;
};

async function pintar() {
  const v = await chrome.storage.local.get(["conexion", "envios", ...OPCIONES]);
  const c = v.conexion;
  $("bloque-conectar").hidden = Boolean(c);
  $("desconectar").hidden = !c;
  $("abrir-hq").href = `${(c && c.h) || "https://headquarters-seven-ebon.vercel.app"}/analitica/espejo`;
  if (!c) {
    $("estado-conexion").textContent = "⚠️ Falta conectar con HQ";
  } else {
    $("estado-conexion").textContent = "Comprobando la llave…";
    probar(c)
      .then((n) => ($("estado-conexion").textContent = `✅ Conectado a HQ${n ? ` (${n})` : ""}`))
      .catch((e) => ($("estado-conexion").textContent = `⚠️ ${e.message}: genera otro código en HQ`));
  }
  for (const k of OPCIONES) $(k).checked = v[k] !== false && !(k === "rotarSiempre" && v[k] !== true);
  const lista = Object.values(v.envios || {}).sort((a, b) => b.cuando - a.cuando);
  const ul = $("envios");
  ul.textContent = "";
  if (!lista.length) {
    const li = document.createElement("li");
    li.className = "suave";
    li.textContent = "Abre un partido en Flashscore o WhoScored.";
    ul.appendChild(li);
  }
  for (const e of lista.slice(0, 8)) {
    const li = document.createElement("li");
    const fase = e.fase === "en_vivo" ? `🔴 ${e.minuto || "en vivo"}` : e.fase === "final" ? "final" : e.fase === "descanso" ? "descanso" : "";
    li.innerHTML = "<b></b> <span class='marc'></span> <span class='suave'></span><div class='chico'></div>";
    li.querySelector("b").textContent = `${e.local || "?"} vs ${e.visitante || "?"}`;
    li.querySelector(".marc").textContent = e.marcador || "";
    li.querySelector(".suave").textContent = `· ${e.fuente === "whoscored" ? "WhoScored" : "Flashscore"} ${fase ? "· " + fase : ""}`;
    const d = li.querySelector(".chico");
    d.textContent = e.error ? `⚠️ ${e.error}` : `✅ enviado ${hace(e.cuando)}`;
    if (e.error) d.classList.add("error");
    ul.appendChild(li);
  }
}

$("conectar").addEventListener("click", async () => {
  const c = leerCodigo($("codigo").value);
  if (!c) {
    $("msg-conectar").textContent = "⚠️ Ese código no es válido. Cópialo entero desde HQ.";
    return;
  }
  $("msg-conectar").textContent = "Comprobando…";
  try {
    await probar(c);
    await chrome.storage.local.set({ conexion: c });
    $("codigo").value = "";
    $("msg-conectar").textContent = "";
    pintar();
  } catch (e) {
    $("msg-conectar").textContent = `⚠️ No funcionó: ${e.message}. Genera otro código en HQ.`;
  }
});

$("desconectar").addEventListener("click", async () => {
  await chrome.storage.local.remove("conexion");
  pintar();
});

for (const k of OPCIONES) $(k).addEventListener("change", (e) => chrome.storage.local.set({ [k]: e.target.checked }));

pintar();
setInterval(pintar, 5000);
