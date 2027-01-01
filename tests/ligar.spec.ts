import { test, expect } from '@playwright/test';

const TELEMOVEL = { width: 390, height: 844 };
const FICHA = '/robots/automower-305e-nera/';

test.describe('ligar agora', () => {
  for (const [caso, quando, visivel] of [
    ['terça às 10h, loja aberta', '2027-01-05T10:00:00Z', true],
    ['terça às 13h, hora de almoço', '2027-01-05T13:00:00Z', false],
    ['domingo', '2027-01-03T10:00:00Z', false],
    ['feriado, 1 de janeiro', '2027-01-01T10:00:00Z', false],
    ['julho às 18h30 de Lisboa', '2027-07-06T17:30:00Z', true],
  ] as const) {
    test(`${caso}: ${visivel ? 'aparece' : 'não aparece'}`, async ({ page }) => {
      await page.clock.setFixedTime(new Date(quando));
      await page.setViewportSize(TELEMOVEL);
      await page.goto(FICHA);
      const naFicha = page.locator('main .ligar-agora');
      const noMenu = page.locator('#menu-principal .nav-ligar');
      await page.locator('#menu-botao').click();
      await expect(page.locator('#menu-principal')).toBeVisible();
      await expect(naFicha).toBeVisible({ visible: visivel });
      await expect(noMenu).toBeVisible({ visible: visivel });
      if (visivel) await expect(noMenu).toHaveAttribute('href', 'tel:+351253312094');
    });
  }

  test('no computador não aparece, mesmo com a loja aberta', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-01-05T10:00:00Z'));
    await page.goto(FICHA);
    await expect(page.locator('[data-estado].aberto')).toBeVisible();
    await expect(page.locator('main .ligar-agora')).toBeHidden();
    await expect(page.locator('.nav-ligar')).toBeHidden();
  });
});

test('"Voltar ao topo": contorno branco sobre os painéis verdes, amarelo só no fim', async ({ page }) => {
  // ecrã baixo: o painel chega ao botão com ou sem a faixa da campanha no topo da página
  await page.setViewportSize({ width: 390, height: 600 });
  for (const [caminho, painel] of [['/perguntas-frequentes/', '.pf-ajuda'], ['/orcamento/', '.orc-painel']]) {
    await page.goto(caminho);
    const botao = page.locator('#topo-voltar');
    // encosta o fundo do painel ao fundo do ecrã: o botão fica por cima dele
    await page.locator(painel).evaluate((el) => window.scrollBy({ top: el.getBoundingClientRect().bottom - window.innerHeight, behavior: 'instant' }));
    await expect(botao, caminho).toHaveClass(/sobre-painel/);
    await expect(botao, caminho).not.toHaveClass(/sobre-escuro/);
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await expect(botao, caminho).toHaveClass(/sobre-escuro/);
    await expect(botao, caminho).not.toHaveClass(/sobre-painel/);
  }
});
