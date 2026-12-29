import { readdirSync, readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

const PASTA = 'src/content/robots/';
const colunas = '.cmp-nomes .cmp-col.ativa';

test.describe('comparador', () => {
  test('da lista de robots para a comparação, no máximo 3', async ({ page }) => {
    await page.goto('/robots/');
    const caixas = page.locator('input[name="comparar"]');
    const barra = page.locator('#comparar-barra');
    await expect(barra).toBeHidden();
    await caixas.nth(0).check();
    await expect(barra).toContainText('Escolha mais 1 ou 2');
    await expect(page.locator('#comparar-ir')).not.toHaveAttribute('href', /./);
    await caixas.nth(1).check();
    await caixas.nth(2).check();
    await expect(caixas.nth(3)).toBeDisabled();
    await page.locator('#comparar-ir').click();
    await expect(page).toHaveURL(/\/comparar\/\?modelos=[^,]+,[^,]+,[^,]+$/);
    await expect(page.locator(colunas)).toHaveCount(3);
    await page.goBack();
    await expect(barra).toBeVisible();
    await page.locator('#comparar-limpar').click();
    await expect(barra).toBeHidden();
  });

  test('sem modelos pede para escolher; trocar de modelos muda a tabela e o endereço', async ({ page }) => {
    await page.goto('/comparar/');
    await expect(page.locator('#cmp-tabela')).toBeHidden();
    await expect(page.locator('#cmp-vazio')).toBeVisible();
    for (const id of ['450v-nera', 'aspire-r4']) await page.locator('.cmp-escolha label', { has: page.locator(`input[value="${id}"]`) }).click();
    await expect(page.locator('#cmp-vazio')).toBeHidden();
    await expect(page.locator(colunas)).toHaveCount(2);
    await expect(page).toHaveURL(/modelos=450v-nera,aspire-r4$/);
    // pela ordem escolhida, com os valores certos em cada coluna
    const area = page.locator('tr', { has: page.getByText('Área máxima', { exact: true }) }).locator('.cmp-col.ativa');
    await expect(area).toHaveText([/7\.500 m²/, /^400 m²/]);
    await expect(area.nth(0)).toHaveClass(/melhor/);
    await expect(area.nth(1)).not.toHaveClass(/melhor/);
  });

  test('remover: pelo botão da coluna, até ficar vazio, e voltar à lista com a mesma escolha', async ({ page }) => {
    await page.goto('/comparar/?modelos=308v,310e-nera,312v');
    await page.getByRole('button', { name: /Remover .*310E NERA/ }).click();
    await expect(page.locator(colunas)).toHaveCount(2);
    await expect(page).toHaveURL(/modelos=308v,312v$/);
    await page.getByRole('link', { name: /Voltar aos robots/ }).click();
    await expect(page.locator('input[name="comparar"]:checked')).toHaveCount(2);
    await page.locator('#comparar-ir').click();
    await page.getByRole('button', { name: /Remover .*308V/ }).click();
    await expect(page.locator('#cmp-vazio')).toContainText('Só tem o 312V escolhido');
    await page.locator('.cmp-escolha label', { has: page.locator('input:checked') }).click();
    await expect(page.locator('#cmp-vazio')).toContainText('Não há robots em comparação');
    await page.getByRole('link', { name: 'Escolher na lista de robots' }).click();
    await expect(page.locator('input[name="comparar"]:checked')).toHaveCount(0);
    await expect(page.locator('#comparar-barra')).toBeHidden();
  });

  test('com 3 modelos, os botões cabem numa linha e não se sobrepõem, mesmo em telemóveis pequenos', async ({ page }) => {
    for (const width of [320, 360, 390, 700, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/comparar/?modelos=aspire-r6v,410ve-nera,450v-nera');
      const caixas = await page.locator('.cmp-col.ativa .cmp-remover').evaluateAll((l) => l.map((b) => {
        const { left, right, height } = b.getBoundingClientRect();
        return { left, right, height, linhas: new Set([...b.childNodes].filter((n) => n.nodeType === 3 && n.textContent!.trim()).flatMap((n) => { const r = document.createRange(); r.selectNodeContents(n); return [...r.getClientRects()].map((c) => Math.round(c.top)); })).size };
      }));
      expect(caixas).toHaveLength(3);
      for (const [i, c] of caixas.entries()) {
        expect.soft(c.linhas, `${width}px, botão ${i + 1}: uma linha`).toBe(1);
        expect.soft(c.right, `${width}px, botão ${i + 1}: não toca no seguinte`).toBeLessThan(caixas[i + 1]?.left ?? width);
      }
      // os preços também cabem numa linha, com o € ao lado
      const precos = await page.locator('.cmp-precos .cmp-col.ativa .preco > span:first-child').evaluateAll((l) => l.map((e) => {
        const r = document.createRange();
        r.selectNodeContents(e);
        const coluna = e.closest('td')!.getBoundingClientRect();
        return { linhas: new Set([...r.getClientRects()].map((c) => Math.round(c.top))).size, cabe: r.getBoundingClientRect().right <= coluna.right + 1 };
      }));
      expect.soft(precos, `${width}px: preços`).toEqual([1, 2, 3].map(() => ({ linhas: 1, cabe: true })));
    }
  });

  test('valores iguais não levam destaque', async ({ page }) => {
    await page.goto('/comparar/?modelos=308v,312v');
    const ruido = page.locator('tr', { has: page.getByText('Ruído', { exact: true }) });
    await expect(ruido.locator('.cmp-col.ativa')).toHaveCount(2);
    await expect(ruido.locator('.melhor')).toHaveCount(0);
  });

  test('altura de corte: destaca o intervalo maior', async ({ page }) => {
    await page.goto('/comparar/?modelos=305e-nera,312v,450v-nera');
    const altura = page.locator('tr', { has: page.getByText('Altura de corte', { exact: true }) });
    await expect(altura.locator('.melhor')).toHaveText('20 a 60 mm');
  });

  test('modelos que já não existem no endereço são ignorados', async ({ page }) => {
    await page.goto('/comparar/?modelos=305,308v,308v,312v');
    await expect(page.locator(colunas)).toHaveCount(2);
  });

  test('o ajudante leva os modelos sugeridos para a comparação', async ({ page }) => {
    await page.goto('/escolher-robot/?area=600&declive=moderado&wifi=sim');
    const sugeridos = await page.locator('.aj-cartao:visible').evaluateAll((l) => l.map((c) => (c as HTMLElement).dataset.id!.replace('automower-', '')));
    await page.getByRole('link', { name: 'Comparar estes modelos' }).click();
    await expect(page.locator(colunas)).toHaveCount(sugeridos.length);
    expect(await page.locator(colunas).evaluateAll((l) => l.map((c) => (c as HTMLElement).dataset.id))).toEqual(sugeridos);
  });

  for (const ficheiro of readdirSync(PASTA).filter((f) => f.endsWith('.md'))) {
    test(`${ficheiro}: os dados do comparador batem certo com as especificações da ficha`, () => {
      const [, cabeca, texto] = readFileSync(PASTA + ficheiro, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---([\s\S]*)$/)!;
      const campo = (nome: string) => cabeca.match(new RegExp(`^${nome}: "?([^"\\r\\n]+)`, 'm'))?.[1];
      const linha = (padrao: RegExp) => (texto.split(/\r?\n/).filter((l) => padrao.test(l) && /\d/.test(l)).join(' ') || '').replace(/\.(?=\d{3})/g, '');
      const confere = (nome: string, padrao: RegExp, unidade: string) => {
        const valor = campo(nome);
        if (valor) expect.soft(linha(padrao), `${nome}: ${valor}`).toMatch(new RegExp(`\\b${valor}\\s*${unidade}`));
      };
      confere('areaMaxima', /área|capacidade/i, 'm²');
      confere('areaIrregular', /irregular/i, 'm²');
      confere('decliveMaximo', /inclinação|declive/i, '%');
      confere('larguraCorte', /largura de corte/i, 'cm');
      confere('tempoCorte', /tempo de corte|autonomia/i, 'min');
      confere('tempoCarga', /tempo de carga|carregamento/i, 'min');
      confere('ruido', /sonor|ruído/i, 'dB');
    });
  }
});

for (const [ficha, lista, nome] of [
  ['/robots/automower-450v-nera/', '/robots/', 'Voltar aos robots'],
  ['/produtos/motosserra-130/', '/produtos/', 'Voltar a outros produtos'],
]) {
  test(`fichas: o botão "${nome}" leva à lista`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(ficha);
    const botao = page.getByRole('link', { name: nome, exact: true });
    expect((await botao.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await botao.click();
    await expect(page).toHaveURL(new RegExp(lista + '$'));
  });
}
