import { test, expect } from '@playwright/test';
import { paginas } from './apoio/paginas';

test.describe('perguntas frequentes', () => {
  test('abrem e fecham ao toque', async ({ page }) => {
    await page.goto('/perguntas-frequentes/');
    const item = page.locator('details.pf-item').first();
    const resposta = item.locator('.pf-resposta');
    await expect(resposta).toBeHidden();
    await item.locator('summary').click();
    await expect(resposta).toBeVisible();
    await item.locator('summary').click();
    await expect(resposta).toBeHidden();
  });

  test('só uma resposta aberta de cada vez', async ({ page }) => {
    await page.goto('/perguntas-frequentes/');
    const abertas = page.locator('details.pf-item[open]');
    for (const id of ['fio', 'chuva', 'garantia']) {
      await page.locator(`#${id} summary`).click();
      await expect(abertas).toHaveCount(1);
      await expect(page.locator(`#${id} .pf-resposta`)).toBeVisible();
    }
  });

  for (const [ecra, viewport] of Object.entries({ computador: { width: 1280, height: 800 }, telemóvel: { width: 390, height: 844 } })) {
    test(`os temas ficam à vista ao descer e levam ao sítio certo (${ecra})`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto('/perguntas-frequentes/');
      const temas = page.locator('.pf-temas');
      for (const id of ['manter', 'dia-a-dia']) {
        await temas.locator(`a[href="#${id}"]`).click();
        await expect(temas.locator(`a[href="#${id}"]`)).toHaveAttribute('aria-current', 'true');
        await expect(temas).toBeInViewport();
        // o título do tema fica por baixo da barra, sem ser tapado
        await expect.poll(() => page.evaluate((alvo) => {
          const barra = document.querySelector('.pf-temas a')!.getBoundingClientRect().bottom;
          const titulo = document.querySelector(`#${alvo} h2`)!.getBoundingClientRect().top;
          return titulo > barra && titulo < window.innerHeight;
        }, id)).toBe(true);
      }
    });
  }

  test('uma ligação direta abre a pergunta certa', async ({ page }) => {
    await page.goto('/perguntas-frequentes/#inverno');
    await expect(page.locator('#inverno .pf-resposta')).toBeVisible();
    await expect(page.locator('details.pf-item[open]')).toHaveCount(1);
  });

  test('chega-se lá a partir dos robots, do ajudante e do rodapé', async ({ page }) => {
    for (const caminho of ['/robots/', '/escolher-robot/?area=600&declive=moderado&wifi=sim']) {
      await page.goto(caminho);
      await page.locator('main').getByRole('link', { name: /perguntas frequentes/i }).click();
      await expect(page).toHaveURL(/\/perguntas-frequentes\/$/);
    }
    await page.goto('/');
    await expect(page.locator('footer').getByRole('link', { name: 'Perguntas frequentes' })).toBeVisible();
  });
});

test('nenhuma página tem notas de rascunho à vista, como "[Indicar…]"', async ({ request }) => {
  for (const caminho of paginas) {
    const html = (await (await request.get(caminho)).text()).replace(/<(script|style)[\s\S]*?<\/\1>|<!--[\s\S]*?-->|<[^>]+>/g, ' ');
    expect.soft(html.match(/\[(Indicar|Preencher|Completar|Confirmar|Substituir|A definir)[^\]]*\]/gi), caminho).toBeNull();
  }
});
