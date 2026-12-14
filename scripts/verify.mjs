import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = await readFile(path.join(root, 'index.html'), 'utf8');
const css = await readFile(path.join(root, 'styles.css'), 'utf8');
const appJs = await readFile(path.join(root, 'app.js'), 'utf8');
const rawJson = await readFile(path.join(root, 'content/research-data.json'), 'utf8');
const data = JSON.parse(rawJson);

// 1. HTML IDs, anchors, and local asset references
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
assert.equal(new Set(ids).size, ids.length, 'HTML IDs must be unique');
for (const match of html.matchAll(/\bhref="#([^"]+)"/g)) {
  assert(ids.includes(match[1]), `Missing anchor target: #${match[1]}`);
}
for (const match of html.matchAll(/\b(?:src|href)="((?:assets|content)\/[^"#]+|styles\.css|app\.js)"/g)) {
  await access(path.join(root, match[1]));
}

// 2. (주)새창 2020-2023 financial accounting identities
assert.equal(data.financials.years.length, 4, 'Expected 4 years of financial statements');
for (const y of data.financials.years) {
  assert.equal(y.revenue - y.cogs, y.grossProfit, `Gross profit mismatch for ${y.year}`);
  assert.equal(y.grossProfit - y.sga, y.operatingProfit, `Operating profit mismatch for ${y.year}`);
  assert.equal(y.liabilities + y.equity, y.assets, `Balance sheet mismatch for ${y.year}`);
}
const sgaSum = data.financials.sga2023Breakdown.reduce((acc, item) => acc + item.amountKrw, 0);
assert.equal(sgaSum, data.financials.sga2023Total, '2023 SGA breakdown must equal 1,857,214,266');
const yr2023 = data.financials.years.find((y) => y.year === 2023);
assert.equal(sgaSum, yr2023.sga, '2023 SGA total must match income statement');

// 3. June 2024 scrap + freight = tax invoice 1-KRW reconciliation
const jun = data.scrapOperations.monthlyPurchases.find((m) => m.id === 'jun');
const rec = data.scrapOperations.juneReconciliation;
assert.equal(jun.scrapSupplyKrw + jun.freightSupplyKrw, rec.totalSupplyKrw, 'June scrap + freight must equal tax invoice supply');
assert.equal(jun.totalReconciledSupplyKrw, rec.totalSupplyKrw, 'June reconciled supply mismatch');
assert.equal(rec.partners.reduce((s, p) => s + p.invoices, 0), rec.invoiceCount, 'June invoice count mismatch');
assert.equal(rec.partners.reduce((s, p) => s + p.supplyKrw, 0), rec.totalSupplyKrw, 'Partner supply sum must equal 38,192,900');
assert.equal(rec.partners.reduce((s, p) => s + p.grossKrw, 0), rec.totalGrossKrw, 'Partner gross sum must equal 42,012,190');
assert.equal(rec.totalSupplyKrw + rec.totalVatKrw, rec.totalGrossKrw, 'Supply + VAT must equal gross');

const sales = data.scrapOperations.salesShipment;
assert.equal(sales.weightKg * sales.unitPriceKrw, sales.supplyKrw, 'Sales shipment math mismatch');

// 4. R&D 52M budget & KEITI 300B loan check
const rndGroup = data.explorerGroups.find((g) => g.id === 'rnd_dx_budget');
const rndSum = rndGroup.items.filter((i) => i.isRndBudget).reduce((s, i) => s + i.amount, 0);
assert.equal(rndSum, rndGroup.rndTotalKrw, 'R&D budget items must sum to 52,000,000');

for (const group of data.explorerGroups) {
  assert.equal(group.items.length, group.sampleCount, `Sample count mismatch in ${group.id}`);
  assert.equal(Math.min(...group.items.map((i) => i.amount)), group.rangeMin, `Min mismatch in ${group.id}`);
  assert.equal(Math.max(...group.items.map((i) => i.amount)), group.rangeMax, `Max mismatch in ${group.id}`);
}

// 5. HTML fallback values align with JSON source of truth
for (const expectedLiteral of ['38,192,900', '42,012,190', '5,200만', '2027.05.11', '18.57억']) {
  assert(html.includes(expectedLiteral), `Missing synchronized headline figure in HTML: ${expectedLiteral}`);
}

// 6. All sourceIds resolve cleanly
const sourceIds = new Set(data.sources.map((s) => s.id));
function checkSources(node) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node.sourceIds)) {
    for (const sid of node.sourceIds) assert(sourceIds.has(sid), `Missing sourceId: ${sid}`);
  }
  if (typeof node.sourceId === 'string') {
    assert(sourceIds.has(node.sourceId), `Missing sourceId: ${node.sourceId}`);
  }
  Object.values(node).forEach(checkSources);
}
checkSources(data);

// 7. Strict PII / redaction guard across all public-facing files
const combined = [html, css, appJs, rawJson].join('\n');
const forbiddenPatterns = [
  { name: 'Mobile phone', re: /010[-.\s]?\d{3,4}[-.\s]?\d{4}/ },
  { name: 'Landline phone', re: /031-94[48]-\d{4}/ },
  { name: 'Exact birth dates', re: /02월\s*0[59]일|1996년\s*0?2월\s*0?5일|1987년\s*0?2월\s*0?9일/ },
  { name: 'Personal emails', re: /(seongjinchoi|reborn_0205|anatmanchoi|team\.gghf)@/i },
  { name: 'Unmasked BRN', re: /138-11-36963|705-36-00782/ },
  { name: '24-digit tax approval number', re: /202406\d{2}-\d{8}-\d{8}/ },
  { name: 'Raw scrap partner names', re: /현대폐차장|제왕폐차산업|도나폐차서비스|선진폐차산업|은포산업주식회사|한국ARC|철강산업|주식회사 알엠/ },
];
for (const rule of forbiddenPatterns) {
  assert(!rule.re.test(combined), `PII redaction violation detected (${rule.name})`);
}

console.log(
  `Verified ${ids.length} unique HTML anchors, 4-year financials, June 38,192,900 KRW reconciliation, 52M R&D budget, ${data.sources.length} sources, and 0 PII leaks.`
);
