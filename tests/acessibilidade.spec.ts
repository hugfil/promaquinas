import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { paginasTipo } from './apoio/paginas';

// Regras WCAG 2.1 A/AA com axe-core, numa página de cada tipo, em computador e telemóvel.
const REGRAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const ECRAS = { computador: { width: 1280, height: 800 }, telemóvel: { width: 390, height: 844 } };

async function verificar(page: Page) {
  const { violations: todas } = await new AxeBuilder({ page }).withTags(REGRAS).analyze();
  // Falso alarme conhecido: no botão do folheto, o axe lê "PDF" e "Ampliar" colados ("PDFAmpliar"),
  // mas o nome acessível já começa por "PDF Ampliar".
  const violations = todas.filter((v) => !(v.id === 'label-content-name-mismatch' && v.nodes.every((n) => n.target.join(' ').includes('.folheto'))));
  const resumo = violations.map((v) => {
    const onde = v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ');
    return `${v.id}: ${v.help} (${v.nodes.length}x) → ${onde}`;
  });
  expect(resumo, 'problemas de acessibilidade').toEqual([]);
}

for (const [ecra, viewport] of Object.entries(ECRAS)) {
  test.describe(`acessibilidade (${ecra})`, () => {
    test.use({ viewport, reducedMotion: 'reduce' });
    for (const caminho of paginasTipo) {
      test(caminho, async ({ page }) => {
        await page.goto(caminho);
        await verificar(page);
      });
    }
  });
}

test.describe('acessibilidade (menu aberto)', () => {
  test.use({ viewport: ECRAS['telemóvel'], reducedMotion: 'reduce' });
  test('menu do telemóvel', async ({ page }) => {
    await page.goto('/robots/');
    await page.locator('#menu-botao').click();
    await expect(page.locator('#menu-principal')).toBeVisible();
    await verificar(page);
  });
});
