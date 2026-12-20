(() => {
  const box = document.getElementById('confronto-pratico');
  if (!box) return;
  const fields = Array.from(box.querySelectorAll('input'));
  const result = box.querySelector('output');
  const unit = box.dataset.unit;
  const format = new Intl.NumberFormat('it-IT', {maximumFractionDigits: unit === '€' ? 2 : 4});
  const print = n => format.format(n) + ' ' + unit;
  function refresh() {
    const values = fields.map(field => {
      const raw = field.value.trim();
      const value = Number(raw.replace(',', '.'));
      const valid = /^\d+(?:[.,]\d+)?$/.test(raw) && value <= Number(field.dataset.max) &&
        (field.dataset.zero === 'yes' || value > 0);
      field.setAttribute('aria-invalid', String(!valid));
      return valid ? value : NaN;
    });
    const invalid = values.findIndex(Number.isNaN);
    if (invalid >= 0) {
      const field = fields[invalid];
      result.textContent = field.parentElement.firstChild.textContent + ' — inserisci un numero ' +
        (field.dataset.zero === 'yes' ? 'da 0 a ' : 'maggiore di zero e fino a ') + field.dataset.max +
        ', senza separatori delle migliaia.';
      return;
    }
    const [a,b,c,d] = values;
    const [x,y] = [a*b/10000,c*d/10000];
    result.textContent = 'A = ' + print(x) + ' · B = ' + print(y) + ' · Differenza assoluta = ' + print(Math.abs(x-y));
  }
  box.addEventListener('input', refresh);
  box.querySelector('button').addEventListener('click', () => {
    fields.forEach(field => { field.value = field.defaultValue; });
    refresh();
  });
  box.hidden = false;
  refresh();
})();
