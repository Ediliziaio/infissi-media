// Impagina le pagine già copiate in dist/: testata, menu, piè di pagina, prima
// pagina, sezioni e cornice degli articoli. Gira dopo build-static e NON tocca i
// file sorgente: chi aggiunge un articolo continua a lavorare come prima (pagina
// in articoli/, scheda in index.html e news.html) e qui prende la nuova grafica.
//
// Non cambia mai: indirizzi, title, meta, H1, dati strutturati, testo degli
// articoli, moduli, script di misurazione e consenso.
//
// Copertine con il titolo dentro la foto: vanno elencate in
// editorial/copertine-con-titolo.json. Se la copertina ha una parte di foto pulita,
// il suo ritaglio (editorial-assets/ritagli, elenco «ritagli» nello stesso file) la
// sostituisce negli elenchi e in testa all'articolo; altrimenti l'articolo esce senza foto.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dist = join(root, 'dist');
const leggi = (f) => readFileSync(join(dist, f), 'utf8');
const scrivi = (f, t) => writeFileSync(join(dist, f), t);
const copertine = JSON.parse(readFileSync(join(root, 'editorial/copertine-con-titolo.json'), 'utf8'));
const conTitolo = new Set(copertine.copertine);
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

const testo = (h = '') => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const attr = (tag, nome) => tag?.match(new RegExp(`\\s${nome}="([^"]*)"`))?.[1];
const uno = (t, re) => t.match(re)?.[1];
const impronta = (f) => createHash('sha256').update(readFileSync(join(dist, f))).digest('hex').slice(0, 10);

function fotoDi(slug, src, tag) {
  const ritaglio = copertine.ritagli?.[slug];
  if (ritaglio) return { src: ritaglio[0], alt: attr(tag, 'alt') ?? '', w: ritaglio[1], h: ritaglio[2], alta: ritaglio[2] >= 450 };
  return src && !conTitolo.has(slug) ? { src, alt: attr(tag, 'alt') ?? '', w: attr(tag, 'width') ?? 1200, h: attr(tag, 'height') ?? 630, alta: true } : null;
}

/* ---------- Articoli: tutto ciò che serve agli elenchi viene dalle pagine ---------- */
function leggiArticoli() {
  const elenco = new Map();
  for (const file of readdirSync(join(dist, 'articoli')).filter((f) => f.endsWith('.html'))) {
    const slug = file.slice(0, -5);
    const h = leggi(`articoli/${file}`);
    if (!h.includes('<main')) continue;
    const main = h.slice(h.indexOf('<main'));
    const pubblicato = uno(h, /"datePublished"\s*:\s*"([^"]+)"/) ?? uno(main, /<time datetime="([^"]+)"/) ?? '';
    const foto = main.match(/<img\b[^>]*>/)?.[0];
    const nota = testo(uno(main, /<(?:p|span)[^>]*role="note"[^>]*>([\s\S]*?)<\/(?:p|span)>/) ?? '');
    const occhiello = testo(uno(main, /<span class="kicker">([\s\S]*?)<\/span>/) ?? '');
    const src = attr(foto, 'src')?.replace(/^\.\.\//, '/');
    const [a, m, g] = pubblicato.slice(0, 10).split('-').map(Number);
    elenco.set(slug, {
      slug,
      titolo: uno(main, /<h1[^>]*>([\s\S]*?)<\/h1>/)?.trim() ?? slug,
      testo: uno(h, /<meta\s[^>]*?name="description"[^>]*?content="([^"]*)"/) ?? uno(h, /<meta\s[^>]*?content="([^"]*)"[^>]*?name="description"/) ?? '',
      quando: pubblicato.length > 10 ? pubblicato : `${pubblicato}T00:00`,
      giorno: pubblicato.slice(0, 10),
      data: a ? `${g} ${MESI[m - 1]} ${a}` : '',
      minuti: uno(testo(main.slice(0, main.search(/<\/header>|data-editorial-body/))), /(\d{1,2}) min(?:uti)?\b/),
      sezione: (uno(h, /"articleSection"\s*:\s*"([^"]+)"/) ?? 'News').replace(/&(?!amp;)/g, '&amp;'),
      occhiello: occhiello.split(' · ').pop() || '',
      sponsor: /sponsorizzato/i.test(nota) ? nota.split(' · ').pop() : '',
      foto: fotoDi(slug, src, foto),
    });
  }
  return elenco;
}

/* Le schede scritte a mano nelle pagine: titolo breve, occhiello e riassunto. */
const SCHEDA = /<article\b[^>]*class="[^"]*\b(?:card|mini|hero-main)\b[^"]*"[^>]*>[\s\S]*?<\/article>/g;
const slugDi = (h) => uno(h, /<h[23][^>]*>\s*<a[^>]*href="[^"]*articoli\/([\w-]+)\.html/);
function leggiSchede(pagina) {
  const viste = new Map();
  for (const [scheda] of pagina.matchAll(SCHEDA)) {
    const slug = slugDi(scheda);
    if (!slug) continue;
    const s = {
      slug,
      href: uno(scheda, /<h[23][^>]*>\s*<a[^>]*href="([^"]*)"/),
      titolo: uno(scheda, /<h[23][^>]*>\s*<a[^>]*>([\s\S]*?)<\/a>/)?.trim(),
      occhiello: testo(uno(scheda, /<span class="kicker"[^>]*>([\s\S]*?)<\/span>/) ?? '').replace(/^News · /, ''),
      testo: uno(scheda, /<p>([\s\S]*?)<\/p>/)?.trim(),
      dato: uno(scheda, /<article\b([^>]*)>/).match(/\sdata-[\w-]+="[^"]*"/)?.[0] ?? '',
      piccola: /class="mini"|hero-main/.test(scheda),
    };
    if (!viste.has(slug) || (viste.get(slug).piccola && !s.piccola)) viste.set(slug, s);
  }
  // Lo stesso riassunto incollato su articoli diversi: vale quello dell'articolo.
  const conta = {};
  for (const s of viste.values()) if (s.testo) conta[s.testo] = (conta[s.testo] ?? 0) + 1;
  for (const s of viste.values()) {
    if (conta[s.testo] > 1) s.testo = null;
    if (/^[a-zà-ù]/.test(s.titolo ?? '')) s.titolo = null; // testo di un collegamento finito al posto del titolo
  }
  return viste;
}

const articoli = leggiArticoli();
const perData = [...articoli.values()].sort((a, b) => (a.quando < b.quando ? 1 : -1));
const originali = Object.fromEntries(['index.html', 'news.html', 'bonus-normativa.html', 'mercato-fiere.html', 'classifiche.html'].map((f) => [f, leggi(f)]));
const schede = Object.fromEntries(Object.entries(originali).map(([f, t]) => [f, leggiSchede(t)]));

// Argomento da mostrare: quello scritto nelle schede, poi quello dell'articolo.
const GENERICI = /^(News|Normativa|Bonus &amp; Normativa|Mercato(?: &amp; Fiere)?|Classifiche|Top 10|In evidenza|Analisi|Guida|Guide e approfondimenti|guide|Aziende e prodotti|Approfondimento)$/;
for (const a of articoli.values()) {
  const scritti = ['index.html', 'news.html', 'bonus-normativa.html', 'mercato-fiere.html', 'classifiche.html'].map((f) => schede[f].get(a.slug)?.occhiello).filter(Boolean);
  a.argomento = scritti.find((o) => !GENERICI.test(o)) || (GENERICI.test(a.occhiello) ? '' : a.occhiello) || (GENERICI.test(a.sezione) ? 'Guida pratica' : a.sezione);
}

/* ---------- Pezzi di pagina ---------- */
const MARCHIO = '<svg class="marchio-segno" viewBox="0 0 44 40" width="44" height="40" aria-hidden="true" focusable="false"><path fill="currentColor" fill-rule="evenodd" d="M2 4h3.4v9H17v23H2zM5.4 16.4v16.2h8.2V16.4zM27 13h15v23H27zm3.4 3.4v16.2h8.2V16.4zM36 6h6v3.2h-2.8V13H36z"/><path fill="var(--ciano)" d="M17 16.5h10v3.4H17zM17 29h10v3.4H17zM19.4 0h1.8v13h-1.8zM25 0h1.8v11.5H25z"/></svg>';

const DISEGNO_FINESTRA = '<svg class="disegno" viewBox="0 0 190 128" aria-hidden="true" focusable="false"><g fill="none" stroke="#1d242a"><path stroke-width="1.6" d="M46.5 6.500h128v90h-128z"/><path d="M52.500 12.500h56v78h-56zM112.500 12.500h56v78h-56zM60.500 20.500h40v62h-40zM120.500 20.500h40v62h-40z"/><path stroke-dasharray="4 3" stroke="#77828b" d="M60.500 20.500l40 31-40 31M160.500 20.500l-40 31 40 31"/></g><g fill="none" stroke="#0091bd"><path d="M46.500 99v22M174.500 99v22M47 114.500h36M138 114.500h36M22 6.500h22M22 96.500h22M29.500 7v20M29.500 76v20"/></g><path fill="#0091bd" d="M47 114.500l9-2.800v5.600zM174 114.500l-9-2.800v5.600zM29.500 7l-2.800 9h5.600zM29.500 96l-2.800-9h5.600z"/><g fill="#4d5963" font-family="IBM Plex Sans,Arial,sans-serif" font-size="11"><text x="110.500" y="118" text-anchor="middle">larghezza</text><text transform="translate(33 51.500) rotate(-90)" text-anchor="middle">altezza</text></g></svg>';

const SEZIONI = [
  ['PVC', '<path d="M6.500 8.500h51v47h-51zM16.500 8.500v47M29.500 8.500v47M46.500 8.500v47M6.500 32h10M46.500 32h11"/><path stroke="#0091bd" stroke-width="2.4" d="M42 14H33.500v36H42"/>'],
  ['Alluminio', '<path d="M6.500 8.500h18v47h-18zM10.500 12.500h10v39h-10zM39.500 8.500h18v47h-18zM43.500 12.500h10v39h-10z"/><path stroke="#0091bd" stroke-width="3" d="M25 18h14M25 46h14"/>'],
  ['Legno', '<path fill="url(#trat)" d="M6.500 8.500h51v32h-9v15h-42z"/>'],
  ['Legno-alluminio', '<path fill="url(#trat)" d="M6.500 8.500h37v47h-37z"/><path stroke="#0091bd" stroke-width="2.400" d="M44 16h7M44 48h7"/><path d="M51.500 6.500h6v51h-6z"/>'],
];
const DISEGNO_MATERIALI = `<span class="sezioni-materiali" aria-hidden="true"><svg width="0" height="0" focusable="false"><defs><pattern id="trat" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v6" stroke="#77828b" stroke-width="1.500"/></pattern></defs></svg>${SEZIONI.map(([n, d]) => `<span><svg viewBox="0 0 64 64" width="64" height="64" focusable="false"><g fill="none" stroke="#1d242a">${d}</g></svg>${n}</span>`).join('')}</span>`;

const oraData = (a) => `<time datetime="${a.giorno}">${a.data}</time>`;
const riga = (a, conArgomento = true) => (a.sponsor
  ? `<p class="riga-info"><span class="sponsor">Contenuto sponsorizzato</span> <span>${a.sponsor}</span></p>`
  : `<p class="riga-info">${conArgomento && a.argomento ? `<span class="kicker">${a.argomento}</span> ` : ''}${oraData(a)}</p>`);
const immagine = (a, subito) => `<img src="${a.foto.src}" alt="${a.foto.alt}" width="${a.foto.w}" height="${a.foto.h}" decoding="async"${subito ? ' fetchpriority="high"' : ' loading="lazy"'}>`;

function scheda(a, s = {}, { classe = '', foto = true, h = 'h3', subito = false, riassunto = true } = {}) {
  const href = s.href ?? `/articoli/${a.slug}.html`;
  const conFoto = foto && a.foto;
  return `<article class="card${classe ? ` ${classe}` : ''}${conFoto ? '' : ' senza-foto'}"${s.dato ?? ''}>
${conFoto ? `<a class="card-foto" href="${href}" tabindex="-1" aria-hidden="true">${immagine({ foto: { ...a.foto, alt: '' } }, subito)}</a>\n` : ''}<div class="card-testo">
${riga(a)}
<${h}><a href="${href}">${s.titolo ?? a.titolo}</a></${h}>
${riassunto && (s.testo ?? a.testo) ? `<p class="sommario">${s.testo ?? a.testo}</p>\n` : ''}</div>
</article>`;
}

const annuncio = (pagina, id) => pagina.match(new RegExp(`<div\\b[^>]*\\bid="${id}"[^>]*>[\\s\\S]*?<\\/a>\\s*<\\/div>`))?.[0] ?? '';
const articoliN = (n) => `${n} ${n === 1 ? 'articolo' : 'articoli'}`;
const capo = (id, titolo, conto, altro = '') => `<div class="section-head"><h2${id ? ` id="${id}"` : ''}>${titolo}</h2>${conto ? `<span class="conto">${conto}</span>` : ''}${altro}</div>`;

/* L'apertura: titolo a sinistra e foto a destra su fondo antracite. Vale per la prima pagina e per le sezioni. */
const apertura = (a, s = {}, { sotto = '', h = 'h2' } = {}) => {
  const href = s.href ?? `/articoli/${a.slug}.html`;
  return `<div class="tavola${a.foto ? '' : ' senza-foto'}">
<article class="tavola-pezzo">
<div class="tavola-testo">
${riga(a)}
<${h}><a href="${href}">${s.titolo ?? a.titolo}</a></${h}>
<p class="excerpt">${s.testo ?? a.testo}</p>
${a.minuti ? `<p class="riga-info"><span>${a.minuti} min di lettura</span></p>\n` : ''}</div>
${a.foto ? `<a class="tavola-foto" href="${href}" tabindex="-1" aria-hidden="true">${immagine({ foto: { ...a.foto, alt: '' } }, true)}</a>\n` : ''}</article>
${sotto}</div>`;
};

/* ---------- Testata, menu, piè di pagina: uguali ovunque ---------- */
function cornice(file, html) {
  // L'icona era il nome intero, illeggibile nella scheda del browser: ora è il solo segno. E la barra del telefono ha il colore della testata.
  html = html.replace(/(<link\b(?=[^>]*rel="icon")[^>]*?)\s+type="image\/png"/, '$1').replace(/(<link\b(?=[^>]*rel="icon")[^>]*href=")[^"]*"/, '$1/assets/favicon.svg"').replace(/(<meta\b(?=[^>]*name="theme-color")[^>]*content=")[^"]*"/, '$1#ffffff"');
  const casa = file === 'index.html';
  const nav = html.match(/<nav\b[^>]*class="mainnav"[^>]*>[\s\S]*?<\/nav>/)?.[0];
  if (!nav) return html;
  const voci = [...nav.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map(([, at, t]) => ({ href: attr(` ${at.trim()}`, 'href'), attiva: /aria-current|class="active"/.test(at), t: t.trim() }));
  // I due strumenti non segnavano la propria voce.
  if (!voci.some((v) => v.attiva)) voci.forEach((v) => { v.attiva = v.href.replace(/^\//, '') === file; });
  const utili = voci.filter((v) => /^(Cerca|Contatti)$/.test(v.t));
  const menu = voci.filter((v) => !utili.includes(v));
  const link = (v) => `<a href="${v.href}"${v.attiva ? ' class="active" aria-current="page"' : ''}>${v.t}</a>`;
  const payoff = uno(html, /(<h1 class="payoff">[\s\S]*?<\/h1>)/) ?? '';
  const tagline = uno(html, /<span class="tagline">([\s\S]*?)<\/span>/) ?? '';
  const testata = `<header class="masthead">
<div class="container">
<div class="testata">
<a class="marchio" href="/" title="Infissi Media — Home">${MARCHIO}<span>Infissi Media</span></a>
${casa ? payoff : `<p class="payoff">${tagline}</p>`}
<div class="testata-link">${utili.map(link).join('')}</div>
</div>
<div class="quota"><span class="date"></span></div>
</div>
</header>
<nav aria-label="Navigazione principale" class="mainnav">
<div class="container">
${menu.map(link).join('\n')}
</div>
</nav>`;
  const inizio = html.search(/<div class="topbar">/);
  const fine = html.indexOf(nav) + nav.length;
  html = html.slice(0, inizio) + testata + html.slice(fine);

  // Lo spazio «mobile anchor» sta nel flusso, sopra il piè di pagina: non copre più il testo.
  const ancora = annuncio(html, 'ad-mobile-sticky');
  if (ancora) html = html.replace(ancora, '').replace(/<footer\b/, `${ancora}\n<footer`);

  const pie = html.match(/<footer\b[\s\S]*?<\/footer>/)?.[0];
  if (pie) {
    html = html.replace(pie, pie
      .replace(/<img\b[^>]*logo\.webp[^>]*>/, `<span class="marchio">${MARCHIO}<span>Infissi Media</span></span>`)
      .replace(/<\/span><\/span>(\s*<p>)/, (x, dopo) => (casa ? `</span></span>\n<p class="tagline">${tagline}</p>${dopo}` : x))
      .replace(/Guide popolari/g, 'Guide e confronti'));
  }

  // Fogli di stile con impronta e carattere dei titoli precaricato.
  html = html.replace(/((?:\.\.\/|\/)?css\/(fonts|style|diventa-autore)\.css)(?:\?v=[\w]*)?"/g, (_, p, n) => `${p}?v=${impronta(`css/${n}.css`)}"`);
  html = html.replace(/<link\b[^>]*css\/fonts\.css/, '<link rel="preload" href="/fonts/saira-semi-condensed-latin-600-normal.woff2" as="font" type="font/woff2" crossorigin>\n$&');
  return html;
}

/* ---------- Prima pagina ---------- */
function primaPagina(html) {
  const p = originali['index.html'];
  const s = (a) => schede['index.html'].get(a.slug) ?? schede['news.html'].get(a.slug) ?? {};
  const usati = new Set();
  const prendi = (lista, n = 99) => { const r = lista.filter((a) => !usati.has(a.slug)).slice(0, n); r.forEach((a) => usati.add(a.slug)); return r; };
  const conFoto = (a) => a.foto;
  const redazione = perData.filter((a) => !a.sponsor && a.sezione !== 'Classifiche');
  const [apre] = prendi(redazione.filter(conFoto), 1);
  const freschi = prendi(redazione.filter(conFoto), 4);
  const deiProdotti = redazione.filter((a) => !/Normativa|Mercato/.test(a.sezione));
  const [notizia] = prendi(deiProdotti.filter(conFoto), 1);
  const seconde = prendi(deiProdotti.filter(conFoto), 2);
  const brevi = prendi(deiProdotti, 6); // le precedenti sono tutte in news.html
  const delleNorme = redazione.filter((a) => /Normativa/.test(a.sezione));
  const ultimeNorme = prendi(delleNorme, 4);
  const [norma] = prendi(delleNorme.filter(conFoto), 1);
  const altreNorme = prendi(delleNorme, 5);
  const delMercato = redazione.filter((a) => /Mercato/.test(a.sezione));
  const [affare] = prendi(delMercato.filter(conFoto), 1);
  const mercato = prendi(delMercato, 4);
  const aziende = prendi(perData.filter((a) => a.sponsor));
  const cinque = perData.filter((a) => a.slug.startsWith('top-5-'));
  const [primaTop5] = prendi(cinque.filter(conFoto), 1);
  const top5 = prendi(cinque);
  const vetrina = prendi(perData.filter((a) => a.slug.startsWith('top-10-') && a.foto?.alta), 5);
  const titoloBreve = (a) => s(a).titolo ?? a.titolo;
  const link = (a) => s(a).href ?? `/articoli/${a.slug}.html`;
  const voce = (a) => `<li>${riga(a)}<a href="${link(a)}">${titoloBreve(a)}</a></li>`;
  const prodotto = (a) => schede['classifiche.html'].get(a.slug)?.occhiello ?? a.argomento;
  const distinta = (lista) => `<table class="distinta"><thead><tr><th scope="col">Prodotto</th><th scope="col">Confronto</th><th scope="col">Lettura</th></tr></thead><tbody>${lista.map((a) => `<tr><th scope="row">${prodotto(a)}</th><td><a href="${link(a)}">${titoloBreve(a)}</a></td><td>${a.minuti ? `${a.minuti} min` : ''}</td></tr>`).join('')}</tbody></table>`;
  const vetrinetta = (a) => `<article class="card"><a class="card-foto" href="${link(a)}" tabindex="-1" aria-hidden="true">${immagine({ foto: { ...a.foto, alt: '' } })}</a><p class="riga-info"><span class="kicker">${prodotto(a)}</span></p><h3><a href="${link(a)}">${titoloBreve(a)}</a></h3></article>`;
  const newsletter = p.match(/<div class="widget newsletter">[\s\S]*?<\/form>\s*<\/div>/)?.[0].replace(' style="position:absolute;left:-9999px"', '') ?? '';
  const altro = (href, t) => `<a class="more" href="${href}">${t}</a>`;
  const strumenti = [...uno(p, /(<section aria-labelledby="sec-strumenti"[\s\S]*?<\/section>)/).matchAll(/<article class="card">([\s\S]*?)<\/article>/g)].map((m) => m[1].trim());
  const intro = uno(p, /<h2 id="sec-strumenti">[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/);

  const main = `<main class="container prima">
<section aria-label="In primo piano">
${apertura(apre, s(apre), { sotto: `<div class="ante">\n${freschi.map((a) => scheda(a, s(a), { classe: 'verticale', riassunto: false })).join('\n')}\n</div>\n` })}
</section>
${annuncio(p, 'ad-leaderboard-top')}
<section aria-labelledby="sec-news" class="section">
${capo('sec-news', 'News dal Settore', '', altro('news.html', 'Tutte le news →'))}
<div class="uno-e-due">
${scheda(notizia, s(notizia), { classe: 'verticale forte' })}
<div>
${seconde.map((a) => scheda(a, s(a), { classe: 'verticale media', riassunto: false })).join('\n')}
</div>
</div>
<div class="con-lato">
<div class="elenco">
${brevi.map((a) => scheda(a, s(a), { riassunto: false })).join('\n')}
</div>
${annuncio(p, 'ad-sidebar-1')}
</div>
</section>
<section aria-labelledby="sec-norme" class="section fascia">
${capo('sec-norme', 'Bonus e normativa', '', altro('bonus-normativa.html', 'Tutte le guide →'))}
<div class="norme">
${scheda(norma, s(norma), { classe: 'forte orizzontale' })}
<ul class="titoli">
${ultimeNorme.map(voce).join('\n')}
</ul>
</div>
<div class="fila-5">
${altreNorme.map((a) => scheda(a, s(a), { classe: 'verticale', riassunto: false })).join('\n')}
</div>
</section>
<section aria-labelledby="sec-strumenti" class="section">
${capo('sec-strumenti', 'I nostri strumenti')}
<p class="intro">${intro}</p>
<div class="strumenti">
<article class="card strumento">${DISEGNO_FINESTRA}<div>${strumenti[0]}</div></article>
<article class="card strumento">${DISEGNO_MATERIALI}<div>${strumenti[1]}</div></article>
</div>
</section>
${annuncio(p, 'ad-infeed-1')}
<section aria-labelledby="sec-top10" class="section">
${capo('sec-top10', 'Le Top 10', '', altro('classifiche.html#top-10', 'Tutte le Top 10 →'))}
<div class="vetrina">
${vetrina.map(vetrinetta).join('\n')}
</div>
</section>
<section aria-labelledby="sec-top5" class="section">
${capo('sec-top5', 'Guide, prodotti e aziende', '', altro('classifiche.html', 'Confronti e produttori →'))}
<div class="confronti">
${scheda(primaTop5, s(primaTop5), { classe: 'verticale forte' })}
${distinta(top5)}
${annuncio(p, 'ad-sidebar-2')}
</div>
</section>
<section aria-labelledby="sec-mercato" class="section">
${capo('sec-mercato', 'Mercato e fiere', '', altro('mercato-fiere.html', 'Tutte le analisi →'))}
<div class="mercato">
<div class="elenco">
${mercato.map((a) => scheda(a, s(a), { riassunto: false })).join('\n')}
</div>
${scheda(affare, s(affare), { classe: 'forte orizzontale' })}
</div>
</section>
<div class="coda">
${annuncio(p, 'ad-leaderboard-bottom')}
${newsletter}
</div>
<section aria-labelledby="sec-aziende" class="section fascia aziende">
${capo('sec-aziende', 'Dalle aziende', 'Contenuti sponsorizzati')}
<div class="fila-5">
${aziende.map((a) => scheda(a, s(a), { classe: 'verticale' })).join('\n')}
</div>
</section>
</main>`;
  return html.replace(/<div class="ticker">[\s\S]*?<\/div>\s*<\/div>/, '')
    .replace(/<div class="container">\s*<!--[^>]*-->\s*<div\b[^>]*id="ad-leaderboard-top"[\s\S]*?<\/a><\/div>\s*<\/div>/, '')
    .replace(/<main[\s\S]*<\/main>/, () => main);
}

/* ---------- Sezioni ---------- */
// Tre livelli: l'apertura, i due pezzi larghi, le righe con miniatura.
function elencoConAnnuncio(lista, s, ad, { primi = 6, apre = false } = {}) {
  const resto = [...lista];
  const testa = apre ? apertura(resto.shift(), {}, { h: 'h3' }) : '';
  const coppia = apre && resto.length > 5 ? resto.splice(0, 2) : [];
  const fila = resto.map((a) => scheda(a, s(a), { riassunto: !!a.foto }));
  if (fila.length > primi && fila.length - primi < 2) primi -= 2; // mai una scheda sola dopo l'annuncio
  const elenco = (l) => (l.length ? `<div class="elenco">\n${l.join('\n')}\n</div>` : '');
  return `${testa}
${coppia.length ? `<div class="coppia">\n${coppia.map((a) => scheda(a, s(a), { classe: 'verticale media' })).join('\n')}\n</div>` : ''}
${elenco(fila.slice(0, primi))}\n${ad}\n${elenco(fila.slice(primi))}`;
}
// Classifiche: i produttori con un pezzo forte e due medi, le Top 10 in vetrina; gli altri in righe.
function confronto(lista, s, ad, fondo) {
  const righe = (l) => (l.length ? `<div class="elenco">\n${l.map((a) => scheda(a, s(a), { riassunto: !!a.foto })).join('\n')}\n</div>` : '');
  const conFoto = lista.filter((a) => a.foto);
  if (fondo) {
    const vista = conFoto.filter((a) => a.foto.alta).slice(0, 5);
    return `<div class="vetrina">\n${vista.map((a) => scheda(a, s(a), { classe: 'verticale', riassunto: false })).join('\n')}\n</div>\n<div class="con-lato">\n${righe(lista.filter((a) => !vista.includes(a)))}\n${fondo}\n</div>`;
  }
  const [forte, ...medi] = conFoto.slice(0, 3);
  return `<div class="uno-e-due">
${scheda(forte, s(forte), { classe: 'verticale forte' })}
<div>${medi.map((a) => scheda(a, s(a), { classe: 'verticale media', riassunto: false })).join('\n')}</div>
</div>
${ad}
${righe(lista.filter((a) => a !== forte && !medi.includes(a)))}`;
}
function testaSezione(html) {
  const briciole = uno(html, /(<nav\b[^>]*class="breadcrumb"[^>]*>[\s\S]*?<\/nav>|<nav\b[^>]*aria-label="Percorso di navigazione"[^>]*>[\s\S]*?<\/nav>)/);
  const testa = uno(html, /<header class="cat-head"[^>]*>([\s\S]*?)<\/header>/);
  return `${briciole}\n<header class="cat-head">${testa}</header>`;
}
const tieni = (pagina, re) => pagina.match(re)?.[0] ?? '';
const insieme = (...liste) => [...new Set(liste.flat())].map((x) => articoli.get(x)).filter(Boolean).sort((a, b) => (a.quando < b.quando ? 1 : -1));
const slugIn = (h = '') => [...h.matchAll(/articoli\/([\w-]+)\.html/g)].map((m) => m[1]);

// Anche nell'indice di soli titoli un contenuto sponsorizzato si dichiara.
const conSponsor = (h) => h.replace(/(<a href="\/articoli\/([\w-]+)\.html">[^<]*<\/a>)(<\/li>)/g, (t, a, slug, fine) => (articoli.get(slug)?.sponsor ? `${a} <span class="sponsor">Contenuto sponsorizzato</span>${fine}` : t));
function news(html) {
  const p = originali['news.html'];
  const s = (a) => schede['news.html'].get(a.slug) ?? schede['index.html'].get(a.slug) ?? {};
  const attualita = tieni(p, /<section\b[^>]*id="attualita"[\s\S]*?<\/section>/);
  const ultime = tieni(p, /<section\b[^>]*id="ultime"[\s\S]*?<\/section>/);
  const archivio = tieni(p, /<!-- editorial-archive:start -->[\s\S]*?<!-- editorial-archive:end -->/);
  const sciolti = p.slice(p.indexOf(ultime) + ultime.length, p.indexOf(archivio)); // riquadri «Nuovo approfondimento»
  const seconda = insieme(slugIn(attualita)).filter((a) => !a.sponsor);
  const prima = insieme(slugIn(ultime), slugIn(sciolti)).filter((a) => !a.sponsor && !seconda.includes(a));
  const aziende = insieme(slugIn(attualita), slugIn(ultime), slugIn(sciolti)).filter((a) => a.sponsor);
  return html.replace(/<main[\s\S]*<\/main>/, () => `<main class="container">
${testaSezione(p)}
<section aria-labelledby="h-ultime" class="section" id="ultime">
${capo('h-ultime', 'Ultimi articoli dal magazine', articoliN(prima.length))}
${elencoConAnnuncio(prima, s, annuncio(p, 'ad-cat-news'), { apre: true, primi: 6 })}
</section>
<section aria-labelledby="h-attualita" class="section" id="attualita">
${capo('h-attualita', 'Attualità e innovazione', articoliN(seconda.length))}
<div class="elenco">
${seconda.map((a) => scheda(a, s(a))).toSpliced(1, 0, annuncio(p, 'ad-cat-news-bottom')).join('\n')}
</div>
</section>
${aziende.length ? `<section aria-labelledby="h-aziende" class="section fascia aziende">
${capo('h-aziende', 'Dalle aziende', 'Contenuti sponsorizzati')}
<div class="fila-5">
${aziende.map((a) => scheda(a, s(a), { classe: 'verticale' })).join('\n')}
</div>
</section>` : ''}
${conSponsor(archivio).replace('class="section"', 'class="section archivio"').replace(/<\/h2><\/div>/, `</h2><span class="conto">${articoliN(new Set(slugIn(archivio)).size)}</span></div>`)}
</main>`);
}

// Bonus, Mercato, Classifiche: stesse sezioni, schede rifatte al loro posto.
function sezione(file, html) {
  const p = originali[file];
  const s = (a) => schede[file].get(a.slug) ?? schede['news.html'].get(a.slug) ?? schede['index.html'].get(a.slug) ?? {};
  const main = tieni(p, /<main[\s\S]*<\/main>/);
  const alto = main.match(/<div\b[^>]*id="(ad-cat-[a-z]+)"/)?.[1];
  const basso = main.match(/<div\b[^>]*id="(ad-cat-[a-z]+-bottom)"/)?.[1];
  // I riquadri «Nuovo approfondimento» in coda entrano nell'elenco, al loro posto per data.
  const coda = [...main.matchAll(/<section\b[^>]*><h2>Nuovo approfondimento<\/h2>[\s\S]*?<\/section>/g)].map((m) => m[0]);
  const blocchi = [...main.matchAll(/<section\b[^>]*>[\s\S]*?<\/section>/g)].map((m) => m[0]).filter((b) => !coda.includes(b));
  const conSchede = blocchi.filter((b) => b.includes('class="grid-3"'));
  let ad = annuncio(p, alto);
  const visti = new Set();
  const fuori = [];
  for (const b of [...conSchede, ...blocchi.filter((x) => !conSchede.includes(x))]) {
    if (!conSchede.includes(b)) {
      // L'annuncio di coda riempie la colonna accanto al testo, senza un cartellone a parte.
      const fondo = annuncio(p, basso);
      const capitoli = [...b.matchAll(/<h3\b/g)];
      const meta = capitoli[Math.floor(capitoli.length / 2)]?.index ?? b.lastIndexOf('</section>');
      fuori.push(b.includes('article-body') ? `${b.slice(0, meta)}${fondo}${b.slice(meta)}` : file === 'classifiche.html' ? b.replace('class="', 'class="in-colonne ') : `<div class="due-colonne">${b}${fondo}</div>`);
      continue;
    }
    const prima = b === conSchede[0];
    let lista = insieme([...b.matchAll(SCHEDA)].map((m) => slugDi(m[0])), prima ? coda.flatMap(slugIn) : []).filter((a) => !visti.has(a.slug));
    lista.forEach((a) => visti.add(a.slug));
    const testa = b.match(/^<section\b[^>]*>/)[0];
    const h2 = b.match(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/);
    const tutto = file === 'classifiche.html' ? confronto(lista, s, ad, prima ? '' : annuncio(p, basso)) : elencoConAnnuncio(lista, s, prima ? ad : '', { primi: 6, apre: prima });
    fuori.push(`${testa}\n${capo(h2[1], h2[2], articoliN(lista.length))}\n${tutto}\n</section>`);
  }
  return html.replace(/<main[\s\S]*<\/main>/, () => `<main class="container">\n${testaSezione(p)}\n${fuori.join('\n')}\n</main>`);
}

/* ---------- Articoli ---------- */
const titoloPer = (a) => (schede['index.html'].get(a.slug) ?? schede['news.html'].get(a.slug))?.titolo ?? a.titolo;
function ultimi(slug, n = 5) {
  const lista = perData.filter((a) => a.slug !== slug && !a.sponsor);
  const primo = lista.find((a) => a.foto);
  return [primo, ...lista.filter((a) => a !== primo)].slice(0, n);
}
function freschiPer(slug, n) {
  const [primo, ...altri] = ultimi(slug, n);
  return `<div class="widget appena"><h2>Appena pubblicati</h2>${scheda(primo, { titolo: titoloPer(primo) }, { classe: 'verticale', riassunto: false })}<ul class="titoli">${altri.map((a) => `<li>${riga(a)}<a href="/articoli/${a.slug}.html">${titoloPer(a)}</a></li>`).join('')}</ul></div>`;
}

// Gli articoli da leggere dopo: stesso argomento, poi stessa sezione, dal più recente. Mai uno già in pagina.
function vicini(slug, n, altrove) {
  const qui = articoli.get(slug);
  const voto = (a) => (qui?.argomento && a.argomento === qui.argomento ? 2 : 0) + (a.sezione === qui?.sezione ? 1 : 0);
  const inPagina = new Set([slug, ...ultimi(slug).map((a) => a.slug), ...altrove]);
  return perData.filter((a) => !inPagina.has(a.slug) && !a.sponsor && a.foto).map((a, i) => [a, voto(a), i]).sort((x, y) => y[1] - x[1] || x[2] - y[2]).slice(0, n).map((x) => x[0]);
}

// Sul telefono ogni riga della tabella diventa una scheda: ogni cella porta il nome della sua colonna.
const tabelle = (html) => html.replace(/<table\b[\s\S]*?<\/table>/g, (t) => {
  if (/(?:col|row)span=/.test(t)) return t;
  const testa = t.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/)?.[0] ?? '';
  const nomi = [...testa.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map((m) => testo(m[1]).replace(/"/g, '&quot;'));
  if (nomi.length < 2) return t;
  let prima = true;
  return t.replace(/<table\b/, '<table data-schede').replace(/<tr\b[^>]*>[\s\S]*?<\/tr>/g, (r) => {
    if (prima) { prima = false; return r; }
    let i = -1;
    return r.replace(/<(td|th)\b/g, (x) => { i += 1; return nomi[i] ? `${x} data-voce="${nomi[i]}"` : x; });
  });
});

// A metà lettura il rimando a un altro articolo; ai tre quarti l'annuncio, lontano da quelli della colonna.
function spezza(html, a) {
  const ad = html.match(/<div\b[^>]*\bad-inarticle\b[^>]*>[\s\S]*?<\/a>\s*<\/div>/)?.[0] ?? '';
  const da = html.search(/class="[^"]*\barticle-body\b/);
  const fino = html.indexOf('<aside', html.indexOf('</article>', da) > 0 ? html.indexOf('</article>', da) : da);
  const corpo = html.slice(da, fino < 0 ? undefined : fino);
  const titoli = [...corpo.matchAll(/(?:<section\b[^>]*>\s*)?<h2\b[^>]*>([\s\S]*?)<\/h2>/g)].filter((m) => !/^(?:Domande frequenti|Fonti|In sintesi|Punti chiave|Indice|In questa guida|Articoli correlati)/i.test(testo(m[1])));
  if (titoli.length < 4) return html;
  const meta = Math.ceil(titoli.length / 2);
  const inserisci = (n, pezzo) => { const dove = da + titoli[n].index; html = `${html.slice(0, dove)}${pezzo}\n${html.slice(dove)}`; };
  const tardi = Math.min(titoli.length - 1, Math.max(meta + 1, Math.ceil(titoli.length * 0.75)));
  if (ad) inserisci(tardi, '<!--annuncio-->'); // dal fondo verso l'alto: le posizioni sopra restano valide
  if (a) inserisci(meta, `<aside class="leggi" aria-label="Leggi anche"><p class="leggi-capo">Leggi anche</p>${scheda(a, { titolo: titoloPer(a) }, { classe: 'orizzontale' })}</aside>`);
  return ad ? html.replace(ad, () => '').replace('<!--annuncio-->', () => ad) : html;
}

function articolo(slug, html) {
  // Lo stile scritto dentro la pagina dal vecchio modello lascia il posto al foglio comune.
  html = html.replace(/<style>\s*\.(?:seo|condono)-guide\{[\s\S]*?<\/style>/g, '');
  html = html.replace(/<main id="contenuto">/, '<main id="contenuto" class="container">');
  const argomento = articoli.get(slug)?.argomento;

  const guida = html.match(/<article class="(seo|condono)-guide">[\s\S]*?<\/article>/)?.[0];
  if (guida) {
    let g = guida.replace(/<article class="[^"]*">/, '').replace(/<\/article>$/, '').replace(/<\/?header>/g, '');
    const cava = (re) => { const m = g.match(re)?.[0] ?? ''; g = g.replace(m, ''); return m; };
    const percorso = cava(/<nav aria-label="Percorso">[\s\S]*?<\/nav>/).replace('<nav ', '<nav class="breadcrumb" ') || cava(/^\s*<p><a [\s\S]*?<\/p>/).replace('<p>', '<p class="breadcrumb">');
    const h1 = cava(/<h1[\s\S]*?<\/h1>/);
    const firma = cava(/<p class="byline">[\s\S]*?<\/p>/).replace('class="byline"', 'class="byline article-meta"');
    const google = cava(/<div class="gpref-wrap">[\s\S]*?<\/div>/);
    g = g.replace(/<nav aria-label="Indice/, '<nav class="toc" aria-label="Indice').replace(/<aside aria-label="In breve">/, '<aside class="answer-box" aria-label="In breve">');
    html = html.replace(guida, () => `<article class="guida">
<header class="article-hero">${percorso}${argomento ? `<span class="kicker">${argomento}</span>` : ''}${h1}<div class="article-dati">${firma}${google}</div></header>
<div class="article-layout"><div class="article-body">${g.trim()}</div>
<aside class="sidebar" aria-label="Barra laterale"><div class="sticky-box">${freschiPer(slug)}</div></aside>
</div></article>`);
  }

  // Firma, data e «preferiti su Google» stanno insieme, sotto il titolo.
  html = html.replace(/(<div class="article-meta">[\s\S]*?<\/div>)(\s*<\/header>)\s*(<div class="gpref-wrap">[\s\S]*?<\/div>)?/, (_, meta, fine, google = '') => `<div class="article-dati">${meta}${google}</div>${fine}`);

  // Testa dell'articolo su fondo antracite: percorso, titolo, foto e indice.
  const qui = articoli.get(slug);
  const cava = (re) => { const m = html.match(re)?.[0] ?? ''; if (m) html = html.replace(m, () => ''); return m; };
  const indice = cava(/<nav\b[^>]*class="[^"]*\btoc\b[^"]*"[^>]*>[\s\S]*?<\/nav>|<nav\b[^>]*class="article-toc"[^>]*>[\s\S]*?<\/nav>/);
  let copertina = cava(/<figure\b[^>]*>\s*<img\b[^>]*article-cover[^>]*>(?:(?!<\/figure>)[\s\S])*<\/figure>/) || cava(/<img\b[^>]*article-cover[^>]*>/);
  if (!copertina) {
    copertina = html.match(/article-body"[^>]*>\s*(<figure\b[\s\S]*?<\/figure>)/)?.[1] ?? '';
    if (copertina) html = html.replace(copertina, () => '');
  }
  let foto = '';
  let coda = '';
  if (copertina) {
    if (conTitolo.has(slug)) {
      // La copertina ha il titolo scritto dentro: in testa va la sola foto, la copertina resta in fondo, piccola.
      foto = qui?.foto ? `<figure class="apertura-foto">${immagine(qui, true)}</figure>` : '';
      const piccola = copertina.replace(/\sfetchpriority="high"/, ' loading="lazy"');
      coda = piccola.startsWith('<figure') ? piccola.replace(/<figure\b[^>]*>/, '<figure class="copertina">') : `<figure class="copertina">${piccola}</figure>`;
    } else foto = copertina.startsWith('<figure') ? copertina.replace(/<figure\b[^>]*>/, '<figure class="apertura-foto">') : `<figure class="apertura-foto">${copertina}</figure>`;
  }
  html = html.replace(/((?:<nav\b[^>]*class="breadcrumb"[^>]*>[\s\S]*?<\/nav>|<nav\b[^>]*aria-label="Percorso di navigazione"[^>]*>[\s\S]*?<\/nav>)\s*)?<header class="article-hero">([\s\S]*?)<\/header>/, (_, briciole = '', testa) => `<div class="apertura${foto ? '' : ' senza-foto'}">${briciole}<header class="article-hero">${testa}</header>${foto}${indice}</div>`);

  html = tabelle(html);
  const dopo = vicini(slug, 4, [...slugIn(html.slice(html.indexOf('</article>'))), ...[...(html.match(/class="related"[\s\S]*?<\/(?:nav|section)>/)?.[0] ?? '').matchAll(/href="(?:[^"]*\/)?([\w-]+)\.html"/g)].map((m) => m[1])]);
  html = spezza(html, dopo.shift());
  // I correlati scelti dalla redazione prendono la foto; dove non ci sono, li sceglie l'argomento.
  let correlati = false;
  html = html.replace(/(<(nav|section)\b[^>]*class="related"[^>]*>)([\s\S]*?)(<\/\2>)/, (_, apri, __, dentro, chiudi) => {
    correlati = true;
    return `${apri}${dentro.replace(/<article\b[^>]*>(?:(?!<\/article>)[\s\S])*<\/article>/g, (x) => {
      const a = articoli.get(uno(x, /href="(?:[^"]*\/)?([\w-]+)\.html"/));
      return a ? x.replace(/<article\b[^>]*>/, `<article class="card">${a.foto ? `<a class="card-foto" href="/articoli/${a.slug}.html" tabindex="-1" aria-hidden="true">${immagine({ foto: { ...a.foto, alt: '' } })}</a>` : ''}`) : x;
    })}${chiudi}`;
  });
  // In coda: la copertina originale, poi tre articoli con la foto.
  const seguito = correlati ? '' : `<section class="section continua" aria-label="Altri articoli"><div class="section-head"><h2>Continua a leggere</h2></div><div class="fila-3">${dopo.map((a) => scheda(a, { titolo: titoloPer(a) }, { classe: 'verticale media' })).join('\n')}</div></section>`;
  if (coda) html = html.replace(/(<\/article>|<\/div>)(\s*<aside\b[^>]*class="sidebar")|(<\/article>|<\/div>)(\s*<aside\b[^>]*aria-label="Barra laterale" class="sidebar")/, (x, a, b, c, d) => `${coda}${a ?? c}${b ?? d}`);

  // In mezzo al testo la stessa inserzione in formato striscia, non un quadrato alto quanto lo schermo.
  html = html.replace(/(<div\b[^>]*ad-inarticle[^>]*>\s*<a\b[^>]*>\s*<img\b[^>]*)eic-(?:square|box)\.webp("[^>]*?) width="\d+" height="\d+"/g, `$1eic-strip.webp$2 width="1940" height="180"`);

  // «I più letti» non aveva dati di lettura: le stesse guide restano, col nome giusto, sotto gli ultimi pubblicati.
  html = html.replace(/<div class="widget">\s*<h4>I più letti<\/h4>\s*<ol[^>]*>([\s\S]*?)<\/ol>\s*<\/div>/, (_, voci) => `<div class="widget consulta"><h2>Da consultare</h2><ul class="titoli">${voci}</ul></div>`);
  // Gli ultimi pubblicati chiudono la colonna e restano fermi durante la lettura: mai un annuncio che segue chi legge.
  if (html.includes('widget consulta')) html = html.replace(/(ad-art-side-2"[\s\S]*?<\/a>\s*<\/div>)/, (x) => `${x}\n${freschiPer(slug)}`);
  // Un articolo con la colonna mai aperta (chiusura </aside> senza apertura).
  if (html.includes('article-layout') && !/<aside\b[^>]*sidebar/.test(html)) {
    html = html.replace(/<\/aside>\s*<\/div>(?=\s*<section class="container")/, () => `</article>\n<aside class="sidebar" aria-label="Barra laterale"><div class="sticky-box">${freschiPer(slug)}</div></aside></div>`);
  }
  // Riquadri di rimando in coda alla pagina, affiancati.
  html = html.replace(/((?:<section class="container" aria-label="(?:Nuovo approfondimento|Nuova guida pratica)">[\s\S]*?<\/section>\s*)+)(?=<\/main>)/, '<div class="rimandi">$1</div>');
  // Prima dei rimandi, o in fondo alla pagina.
  if (seguito) html = html.includes('<div class="rimandi">') ? html.replace('<div class="rimandi">', () => `${seguito}\n<div class="rimandi">`) : html.replace(/<\/main>/, () => `${seguito}\n</main>`);
  return html.replace(/<\/body>/, '<script defer src="/js/lettura.js"></script>\n</body>');
}

/* ---------- Pagine di servizio e strumenti ---------- */
function servizio(file, html) {
  html = html.replace(/ style="(?:padding:[^"]*max-width:820px|padding:48px 0 24px|margin-top:16px|position:absolute;left:-9999px)"/g, (m) => (m.includes('-9999px') ? ' class="sr-only"' : ''));
  html = html.replace('<main class="container">', `<main class="container${file === 'cerca.html' ? '' : ' pagina'}">`);
  if (file.startsWith('comparatore')) html = html.replace(/(<h2>I quattro materiali a confronto<\/h2>)/, `$1\n${DISEGNO_MATERIALI}`);
  // Il modulo dei contatti ha lo stile scritto dentro: vale quello comune.
  return html.replace(/(<div class="richiesta-testata">)<style>[\s\S]*?<\/style>/, '$1');
}

for (const file of readdirSync(dist).filter((f) => f.endsWith('.html'))) {
  let html = leggi(file);
  if (!html.includes('<main')) continue;
  if (file === 'index.html') html = primaPagina(html);
  else if (file === 'news.html') html = news(html);
  else if (originali[file]) html = sezione(file, html);
  else html = servizio(file, html);
  scrivi(file, cornice(file, html));
}
for (const slug of articoli.keys()) {
  const file = `articoli/${slug}.html`;
  scrivi(file, cornice(file, articolo(slug, leggi(file))));
}
console.log(`Impaginate ${articoli.size} pagine di articolo; in apertura: ${perData.find((a) => a.foto && !a.sponsor && a.sezione !== 'Classifiche')?.slug}`);
