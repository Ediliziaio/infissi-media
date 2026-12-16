/* Invio della candidatura «Diventa autore» al CRM. La conferma compare solo
   dopo che il CRM ha accettato: se l'invio fallisce il testo resta nel modulo. */
(function () {
  var modulo = document.querySelector("form[data-modulo-autore]");
  if (!modulo) return;
  var ENDPOINT = "https://rsbrguhkodgnqfomrevo.supabase.co/functions/v1/form-submit";
  var CAMPI = ["nome", "cognome", "email", "telefono", "professione", "argomento", "proposta", "presentazione", "profilo", "originalita", "privacy"];
  var CAMPAGNA = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "wbraid", "gbraid", "fbclid", "ttclid", "msclkid", "li_fat_id"];
  var bottone = modulo.querySelector("button[type=submit]");
  var errore = modulo.querySelector("[data-errore]");
  var conferma = document.querySelector("[data-conferma-autore]");
  var inCorso = false;

  /* Campagna di provenienza: indirizzo corrente, poi quella salvata dal sito. */
  function campagna() {
    var esito = {};
    try {
      var salvata = JSON.parse(localStorage.getItem("eic_parametri_campagna") || "null");
      if (salvata && salvata.p && Date.now() - salvata.t < 30 * 24 * 60 * 60 * 1000) esito = salvata.p;
    } catch (e) { /* memoria del browser bloccata */ }
    var qs = new URLSearchParams(location.search);
    CAMPAGNA.forEach(function (k) { if (qs.get(k)) esito[k] = qs.get(k).slice(0, 300); });
    return esito;
  }
  function fatto() {
    modulo.hidden = true;
    modulo.style.display = "none";
    conferma.hidden = false;
    conferma.focus();
  }

  modulo.addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (inCorso) return;
    var form = new FormData(modulo);
    if (String(form.get("sito_web") || "").trim()) return fatto();
    var dati = {};
    CAMPI.forEach(function (k) { var v = String(form.get(k) || "").trim(); if (v) dati[k] = v; });
    if (!dati.profilo) dati.profilo = "Non indicato";
    inCorso = true;
    errore.hidden = true;
    bottone.disabled = true;
    var testo = bottone.textContent;
    bottone.textContent = "Invio in corso…";
    fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.assign({ form_id: modulo.getAttribute("data-modulo-autore"), data: dati, page_url: location.href, referrer: document.referrer || null }, campagna()))
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || j.error) throw new Error(j.error || r.status); });
    }).then(fatto).catch(function () { errore.hidden = false; }).then(function () {
      inCorso = false;
      bottone.disabled = false;
      bottone.textContent = testo;
    });
  });
})();
