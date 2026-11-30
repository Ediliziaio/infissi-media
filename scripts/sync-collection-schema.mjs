import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const origin = 'https://www.infissimedia.it';
const decode = value => value.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&#x([0-9a-f]+);/gi, (_, value) => String.fromCodePoint(parseInt(value, 16))).replace(/&#(\d+);/g, (_, value) => String.fromCodePoint(Number(value)));
const plain = value => decode(value.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const attributes = tag => Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(match => [match[1].toLowerCase(), decode(match[2] ?? match[3])]));

for (const filename of ['news.html', 'bonus-normativa.html', 'mercato-fiere.html', 'classifiche.html']) {
  const file = join(root, filename);
  const original = readFileSync(file, 'utf8');
  const main = original.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1];
  if (!main) throw Error(`Missing visible collection: ${filename}`);
  const articles = new Map();
  const visible = main.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  for (const match of visible.matchAll(/<a\b[^>]*>/gi)) {
    const href = attributes(match[0]).href;
    if (!href) continue;
    const url = new URL(href, `${origin}/${filename}`);
    if (url.origin !== origin || !/^\/articoli\/[^/]+\.html$/.test(url.pathname)) continue;
    url.hash = ''; url.search = '';
    if (articles.has(url.href)) continue;
    const target = join(root, url.pathname.slice(1));
    if (!existsSync(target)) throw Error(`Broken collection link: ${url.href}`);
    const article = readFileSync(target, 'utf8');
    const canonical = [...article.matchAll(/<link\b[^>]*>/gi)].map(match => attributes(match[0])).find(link => link.rel === 'canonical')?.href;
    const title = plain(article.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '');
    if (canonical !== url.href || !title) throw Error(`Invalid collection target: ${url.href}`);
    articles.set(url.href, { url: url.href, name: title });
  }
  if (!articles.size) throw Error(`Empty collection: ${filename}`);
  const title = plain(original.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '');
  const description = [...original.matchAll(/<meta\b[^>]*>/gi)].map(match => attributes(match[0])).find(meta => meta.name === 'description')?.content;
  const listId = `${origin}/${filename}#articoli`;
  let collections = 0, lists = 0;
  const html = original.replace(/(<script\b[^>]*type=["']application\/ld\+json["'][^>]*>)([\s\S]*?)(<\/script>)/gi, (whole, open, body, close) => {
    const graph = JSON.parse(body); let changed = false;
    const visit = node => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(visit); return; }
      if (node['@type'] === 'CollectionPage') {
        collections++;
        Object.assign(node, { name: title, description, mainEntity: { '@id': listId } });
        changed = true;
      }
      if (node['@type'] === 'ItemList') {
        lists++;
        Object.assign(node, { '@id': listId, numberOfItems: articles.size, itemListOrder: 'https://schema.org/ItemListUnordered', itemListElement: [...articles.values()].map((article, index) => ({ '@type': 'ListItem', position: index + 1, ...article })) });
        changed = true;
      }
      if (node['@type'] === 'BreadcrumbList') {
        for (const item of node.itemListElement || []) if (typeof item.name === 'string') item.name = decode(item.name);
        changed = true;
      }
      if (node['@graph']) visit(node['@graph']);
    };
    visit(graph);
    return changed ? `${open}\n${JSON.stringify(graph, null, 2).replace(/</g, '\\u003c')}\n${close}` : whole;
  });
  if (collections !== 1 || lists !== 1) throw Error(`Unexpected collection schema: ${filename}`);
  if (html !== original) writeFileSync(file, html);
  console.log(`${filename}: ${articles.size} visible canonical article links; sequential unique positions.`);
}
