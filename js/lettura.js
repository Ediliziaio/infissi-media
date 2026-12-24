/* Infissi Media — indice dell'articolo: sul telefono si apre con un tocco.
   Senza script resta l'elenco aperto. */
(function () {
  'use strict';
  var indice = document.querySelector('.apertura > .toc, .apertura > .article-toc');
  if (!indice) return;
  var titolo = indice.querySelector('.toc-title, h2, strong');
  var voci = [].slice.call(indice.querySelectorAll('a[href^="#"]'));
  if (!titolo || !voci.length) return;

  var apri = document.createElement('button');
  apri.type = 'button';
  apri.className = 'toc-apri';
  apri.setAttribute('aria-expanded', 'false');
  apri.textContent = titolo.textContent;
  indice.insertBefore(apri, indice.firstChild);
  indice.classList.add('toc', 'chiuso');
  function chiudi(si) {
    indice.classList.toggle('chiuso', si);
    apri.setAttribute('aria-expanded', String(!si));
  }
  apri.addEventListener('click', function () { chiudi(!indice.classList.contains('chiuso')); });
  voci.forEach(function (v) { v.addEventListener('click', function () { chiudi(true); }); });
})();
