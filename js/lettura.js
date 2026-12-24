/* Infissi Media — indice dell'articolo: sul telefono si apre con un tocco,
   sul computer segna il capitolo che si sta leggendo. Senza script resta l'elenco. */
(function () {
  'use strict';
  var indice = document.querySelector('.article-body > .toc, .article-body > .article-toc');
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

  if (!('IntersectionObserver' in window)) return;
  var perId = {};
  voci.forEach(function (v) { perId[decodeURIComponent(v.hash.slice(1))] = v; });
  var osserva = new IntersectionObserver(function (viste) {
    viste.forEach(function (x) {
      if (!x.isIntersecting) return;
      voci.forEach(function (v) { v.classList.remove('qui'); v.removeAttribute('aria-current'); });
      perId[x.target.id].classList.add('qui');
      perId[x.target.id].setAttribute('aria-current', 'true');
    });
  }, { rootMargin: '0px 0px -72% 0px' });
  Object.keys(perId).forEach(function (id) {
    var el = document.getElementById(id);
    if (el) osserva.observe(el);
  });
})();
