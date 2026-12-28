import { existsSync, readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { ativasEm, lerCampanhas, lerProdutos } from '../scripts/fichas.mjs';

// Lê as versões do site feitas por scripts/preparar-testes.mjs, com a data simulada:
// uma no último dia da campanha mais recente e outra no dia seguinte ao fim de todas.
const versoes: Record<string, string> = existsSync('.testes/versoes.json') ? JSON.parse(readFileSync('.testes/versoes.json', 'utf8')) : {};
const produtos = lerProdutos();
const campanhas = lerCampanhas();
const ler = (versao: string, caminho: string) => readFileSync(`.testes/${versao}/${caminho}index.html`, 'utf8');
const NOTA = 'Preço de campanha válido de';
const ETIQUETA = '<p class="pill-ficha"';
const euros = (n: number) => {
  const [inteiro, centimos] = n.toFixed(2).split('.');
  return inteiro.replace(/\B(?=(\d{3})+$)/g, '.') + ',' + centimos + '€';
};
const vezes = (texto: string, parte: string) => texto.split(parte).length - 1;

test('os produtos das campanhas existem e têm preço de campanha', () => {
  for (const c of campanhas) {
    expect.soft(c.inicio <= c.fim, `${c.ficheiro}: a data de início é anterior à de fim`).toBe(true);
    for (const chave of c.produtos) {
      const p = produtos.find((x) => x.chave === chave);
      expect.soft(p, `${c.ficheiro}: "${chave}" não existe`).toBeDefined();
      if (p) expect.soft(p.precoCampanha, `${chave}: preço de campanha inferior ao normal`).toBeLessThan(p.preco ?? 0);
    }
  }
});

test('durante a campanha: nota, etiqueta e preço só nos produtos incluídos', () => {
  test.skip(!versoes['com-campanha'], 'não há campanhas em src/content/campanhas');
  const ativas = ativasEm(campanhas, versoes['com-campanha']);
  const incluidos = new Set(ativas.flatMap((c) => c.produtos));
  for (const p of produtos) {
    const html = ler('com-campanha', p.chave + '/');
    const sim = incluidos.has(p.chave);
    expect.soft(vezes(html, NOTA), `${p.chave}: nota da campanha`).toBe(sim && p.precoCampanha ? 1 : 0);
    expect.soft(html.includes(ETIQUETA), `${p.chave}: etiqueta "Campanha"`).toBe(sim);
    if (sim && p.precoCampanha) expect.soft(html, `${p.chave}: preço de campanha`).toContain(euros(p.precoCampanha));
  }
  expect(ler('com-campanha', 'campanhas/')).toContain(ativas[0].titulo);
  expect(ler('com-campanha', '')).toContain('Termina hoje');
});

test('depois da campanha: tudo desaparece', () => {
  test.skip(!versoes['sem-campanha'], 'não há campanhas em src/content/campanhas');
  for (const p of produtos) {
    const html = ler('sem-campanha', p.chave + '/');
    expect.soft(html.includes(NOTA), `${p.chave}: ainda tem a nota da campanha`).toBe(false);
    expect.soft(html.includes(ETIQUETA), `${p.chave}: ainda tem a etiqueta "Campanha"`).toBe(false);
    if (p.precoCampanha && p.preco) {
      expect.soft(html.includes(euros(p.precoCampanha)), `${p.chave}: ainda mostra o preço de campanha`).toBe(false);
      expect.soft(html, `${p.chave}: preço normal`).toContain(euros(p.preco));
    }
  }
  expect(ler('sem-campanha', '')).not.toMatch(/Termina (hoje|amanhã|em \d+ dias)/);
  expect(ler('sem-campanha', 'campanhas/')).toContain('De momento não há campanhas ativas');
});
