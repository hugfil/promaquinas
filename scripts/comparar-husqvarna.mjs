// Compara os preços das fichas com os da loja online da Husqvarna em Portugal (lojahusqvarna.pt).
// Uso: npm run precos   (precisa de internet; não altera nenhuma ficha)
//
// Guarda em relatorios/precos/ (pasta que não vai para o GitHub):
//   AAAA-MM-DD.html  relatório para ler no browser ou imprimir
//   AAAA-MM-DD.csv   os mesmos dados para abrir no Excel
//   historico.json   preços de cada verificação, para mostrar o que mudou desde a anterior
//
// husqvarna-produtos.json  liga cada ficha ao produto da loja (chave da ficha: id na loja). Para saber o id de um produto novo:
//   https://lojahusqvarna.pt/wp-json/wc/store/v1/products/?search=NOME&_fields=id,name
// husqvarna-decisoes.json  preços confirmados à mão (diferenças aceites, ou produtos que não estão na loja): motivo,
//   preços do site a que a confirmação se aplica e data-limite. Se o preço da ficha mudar ou a data passar, volta a ser assinalado.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ativasEm, lerCampanhas, lerProdutos } from './fichas.mjs';

const API = process.env.LOJA_API ?? 'https://lojahusqvarna.pt/wp-json/wc/store/v1/products/';
const PASTA = 'relatorios/precos';
const TOLERANCIA = 0.02; // a loja arredonda alguns preços com 1 cêntimo de diferença
const POR_PEDIDO = 25;

const json = (f, vazio) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : vazio);
const ligacoes = json('scripts/husqvarna-produtos.json', {});
const decisoes = json('scripts/husqvarna-decisoes.json', {});
const produtos = lerProdutos().filter((p) => p.marca === 'Husqvarna');
const agora = new Date();
const hoje = agora.toLocaleDateString('sv-SE'); // AAAA-MM-DD, na hora local
const emCampanha = new Set(ativasEm(lerCampanhas(), hoje).flatMap((c) => c.produtos));
const iguais = (a, b) => (a ?? null) === (b ?? null) || (a != null && b != null && Math.abs(a - b) <= TOLERANCIA + 1e-9);
const euros = (n) => (n == null ? '–' : n.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' }) + ' €');
const dataPt = (d) => d.split('-').reverse().join('/');

async function pedir(ids) {
  const resposta = await fetch(`${API}?include=${ids.join(',')}&per_page=100&_fields=id,name,permalink,prices`, {
    headers: { 'User-Agent': 'Promaquinas-comparador/1.0 (+https://lojapromaquinas.com)' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!resposta.ok) throw new Error(`a loja respondeu ${resposta.status}`);
  return resposta.json();
}

const loja = new Map();
try {
  const ids = produtos.map((p) => ligacoes[p.chave]).filter(Boolean);
  for (let i = 0; i < ids.length; i += POR_PEDIDO) {
    if (i) await new Promise((r) => setTimeout(r, 1000)); // poucos pedidos e espaçados
    for (const item of await pedir(ids.slice(i, i + POR_PEDIDO))) loja.set(item.id, item);
  }
} catch (erro) {
  console.error(`\nNão foi possível ler os preços da loja: ${erro.message}\nVerifique a ligação à internet e tente mais tarde. Nenhum relatório foi criado.\n`);
  process.exit(1);
}

const ESTADOS = { diferente: 'Diferente', verificar: 'Verificar à mão', aceite: 'Confirmado', igual: 'Igual' };
const RESUMO = { diferente: 'Diferentes', verificar: 'A verificar à mão', aceite: 'Confirmados à mão', igual: 'Iguais' };
const linhas = produtos.map((p) => {
  const campanha = emCampanha.has(p.chave) ? p.precoCampanha : undefined; // preço de campanha que o site mostra hoje
  const linha = { chave: p.chave, nome: p.nome, site: { normal: p.preco, promocao: campanha }, loja: null, url: '', notas: [], estado: 'igual' };
  const d = decisoes[p.chave];
  const valida = d && (!d.ate || hoje <= d.ate);
  const nota = () => `Confirmado: ${d.motivo}${d.ate ? ` (até ${dataPt(d.ate)})` : ''}.`;
  const item = loja.get(ligacoes[p.chave]);
  if (!item) {
    // Sem termo de comparação: vale a confirmação do preço que o cliente vê hoje.
    const confirmado = valida && (campanha != null ? d.precoCampanha != null && iguais(d.precoCampanha, campanha) : d.preco != null && iguais(d.preco, p.preco));
    linha.estado = confirmado ? 'aceite' : 'verificar';
    linha.notas.push(confirmado ? nota() : ligacoes[p.chave] ? 'Já não aparece na loja.' : 'Não está ligado a nenhum produto da loja.');
    return linha;
  }
  linha.url = item.permalink;
  const valor = (v) => Number(v) / 10 ** item.prices.currency_minor_unit;
  if (item.prices.price_range) {
    // Produto com várias versões (por exemplo só a máquina, ou kit com bateria): a loja só indica o mínimo e o máximo.
    const min = valor(item.prices.price_range.min_amount);
    const max = valor(item.prices.price_range.max_amount);
    const nosso = campanha ?? p.preco;
    linha.notas.push(`Na loja tem várias versões, de ${euros(min)} a ${euros(max)}.`);
    if (![min, max].some((v) => iguais(v, nosso))) linha.estado = 'verificar';
    return linha;
  }
  const normal = valor(item.prices.regular_price);
  const atual = valor(item.prices.price);
  linha.loja = { normal, promocao: atual < normal - TOLERANCIA ? atual : undefined };
  const difNormal = !iguais(p.preco, normal);
  const difPromocao = !iguais(campanha, linha.loja.promocao);
  if (difNormal) linha.notas.push('O preço normal é diferente.');
  if (difPromocao) {
    linha.notas.push(campanha == null ? 'A loja tem promoção e o site não.' : linha.loja.promocao == null ? 'O site tem campanha e a loja não.' : 'O preço de campanha é diferente.');
  }
  if (difNormal || difPromocao) {
    const aplica = valida
      && (!difNormal || (d.preco != null && iguais(d.preco, p.preco)))
      && (!difPromocao || (d.precoCampanha != null && iguais(d.precoCampanha, campanha)));
    linha.estado = aplica ? 'aceite' : 'diferente';
    if (aplica) linha.notas.push(nota());
  }
  return linha;
});
const ordem = Object.keys(ESTADOS);
linhas.sort((a, b) => ordem.indexOf(a.estado) - ordem.indexOf(b.estado)); // o que precisa de atenção fica primeiro
const contar = (e) => linhas.filter((l) => l.estado === e).length;

// O que mudou na loja desde a verificação anterior (de outro dia)
mkdirSync(PASTA, { recursive: true });
const historico = json(`${PASTA}/historico.json`, []).filter((h) => h.data !== hoje);
const anterior = historico.at(-1);
const mudancas = !anterior ? [] : linhas.filter((l) => l.loja && anterior.precos[l.chave]).flatMap((l) => {
  const [normalAntes, promocaoAntes] = anterior.precos[l.chave];
  const m = [];
  if (!iguais(normalAntes, l.loja.normal)) m.push(`preço normal de ${euros(normalAntes)} para ${euros(l.loja.normal)}`);
  if (!iguais(promocaoAntes, l.loja.promocao)) {
    m.push(promocaoAntes == null ? `nova promoção a ${euros(l.loja.promocao)}` : l.loja.promocao == null ? `terminou a promoção de ${euros(promocaoAntes)}` : `promoção de ${euros(promocaoAntes)} para ${euros(l.loja.promocao)}`);
  }
  return m.length ? [`${l.nome}: ${m.join('; ')}`] : [];
});
historico.push({ data: hoje, precos: Object.fromEntries(linhas.filter((l) => l.loja).map((l) => [l.chave, [l.loja.normal, l.loja.promocao ?? null]])) });
writeFileSync(`${PASTA}/historico.json`, JSON.stringify(historico, null, 1));

// Preço que o cliente paga hoje: site menos loja
const diferenca = (l) => (l.loja ? (l.site.promocao ?? l.site.normal) - (l.loja.promocao ?? l.loja.normal) : null);
const comSinal = (n) => (n == null ? '–' : Math.abs(n) <= TOLERANCIA + 1e-9 ? '0,00 €' : (n > 0 ? '+' : '−') + euros(Math.abs(n)));

// CSV para o Excel em português: separador ";" e vírgula decimal
const n = (v) => (v == null ? '' : v.toFixed(2).replace('.', ','));
const campo = (v) => (/[;"\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
writeFileSync(`${PASTA}/${hoje}.csv`, '\uFEFF' + [
  ['Data', 'Estado', 'Produto', 'Site: preço normal', 'Site: campanha', 'Loja: preço normal', 'Loja: promoção', 'Diferença hoje (site - loja)', 'Notas', 'Página na loja'],
  ...linhas.map((l) => [hoje, ESTADOS[l.estado], l.nome, n(l.site.normal), n(l.site.promocao), n(l.loja?.normal), n(l.loja?.promocao), n(diferenca(l)), l.notas.join(' '), l.url]),
].map((c) => c.map(campo).join(';')).join('\r\n') + '\r\n');

const h = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const preco = (v) => (v ? (v.promocao != null ? `<b>${euros(v.promocao)}</b><small>antes ${euros(v.normal)}</small>` : euros(v.normal)) : '–');
writeFileSync(`${PASTA}/${hoje}.html`, `<!doctype html>
<html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Preços: site e loja Husqvarna, ${dataPt(hoje)}</title>
<style>
body{margin:0 auto;max-width:72rem;padding:2rem 1.25rem;font:16px/1.5 system-ui,sans-serif;color:#222}
h1{margin:0;color:#163A2D;font-size:1.75rem}h2{margin:2rem 0 .5rem;color:#163A2D;font-size:1.2rem}
.resumo{display:flex;flex-wrap:wrap;gap:.75rem;margin:1.25rem 0;padding:0;list-style:none}.resumo li{flex:1 1 9rem;padding:.75rem 1rem;background:#f5f5f5;border-radius:8px}.resumo b{display:block;font-size:1.6rem;line-height:1.2}
.tabela{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:.9375rem}th,td{padding:.6rem .75rem;text-align:left;vertical-align:top;border-bottom:1px solid #ddd}th{color:#555;font-size:.8125rem}
.num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}td small{display:block;color:#666}
.e{display:inline-block;padding:.1rem .6rem;border-radius:99px;font-size:.8125rem;font-weight:600;white-space:nowrap;background:#e6efe9;color:#163A2D}.e.diferente{background:#fbdcdc;color:#8c0d0d}.e.verificar{background:#fdeec4;color:#5f4500}.e.aceite{background:#e3e8f4;color:#26406f}
a{color:#163A2D}@media print{body{max-width:none;padding:0;font-size:12px}tr{break-inside:avoid}}
</style></head><body>
<h1>Preços do site e da loja Husqvarna</h1>
<p>Verificação de ${dataPt(hoje)}, às ${agora.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}. ${linhas.length} produtos comparados com lojahusqvarna.pt.</p>
<ul class="resumo">${ordem.map((e) => `<li><b>${contar(e)}</b>${RESUMO[e]}</li>`).join('')}</ul>
<h2>O que mudou na loja${anterior ? ` desde ${dataPt(anterior.data)}` : ''}</h2>
${!anterior ? '<p>É a primeira verificação. A partir da próxima, aparecem aqui as mudanças.</p>' : mudancas.length ? `<ul>${mudancas.map((m) => `<li>${h(m)}</li>`).join('')}</ul>` : '<p>Nenhum preço mudou.</p>'}
<h2>Todos os produtos</h2>
<div class="tabela"><table><thead><tr><th>Estado</th><th>Produto</th><th class="num">Site</th><th class="num">Loja Husqvarna</th><th class="num">Diferença</th><th>Notas</th></tr></thead><tbody>
${linhas.map((l) => `<tr><td><span class="e ${l.estado}">${ESTADOS[l.estado]}</span></td><td>${l.url ? `<a href="${h(l.url)}">${h(l.nome)}</a>` : h(l.nome)}</td><td class="num">${preco(l.site)}</td><td class="num">${preco(l.loja)}</td><td class="num">${comSinal(diferenca(l))}</td><td>${h(l.notas.join(' '))}</td></tr>`).join('\n')}
</tbody></table></div>
<p><small>Diferença: preço que o cliente paga hoje no site menos o da loja. Diferenças até 2 cêntimos contam como iguais.</small></p>
</body></html>
`);

console.log(`\nPreços comparados com a loja Husqvarna (${dataPt(hoje)}): ${ordem.map((e) => `${contar(e)} ${RESUMO[e].toLowerCase()}`).join(', ')}.\n`);
for (const l of linhas.filter((x) => x.estado !== 'igual')) {
  const valores = l.loja ? ` site ${euros(l.site.promocao ?? l.site.normal)}, loja ${euros(l.loja.promocao ?? l.loja.normal)}.` : '';
  console.log(`- [${ESTADOS[l.estado]}] ${l.nome}:${valores} ${l.notas.join(' ')}`);
}
if (mudancas.length) console.log(`\nMudou na loja desde ${dataPt(anterior.data)}:\n${mudancas.map((m) => '- ' + m).join('\n')}`);
console.log(`\nRelatório: ${pathToFileURL(resolve(PASTA, hoje + '.html')).href}\nExcel:     ${resolve(PASTA, hoje + '.csv')}\n`);
