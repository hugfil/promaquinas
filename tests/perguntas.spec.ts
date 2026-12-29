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

  for (const [ecra, viewport] of Object.entries({ computador: { width: 1280, height: 720 }, telemóvel: { width: 390, height: 700 } })) {
    test(`a pergunta aberta nunca fica atrás dos temas fixos (${ecra})`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto('/perguntas-frequentes/');
      const ids = await page.locator('details.pf-item').evaluateAll((l) => l.map((d) => d.id));
      // de cima para baixo, cada pergunta aberta fecha a anterior, que está por cima, e faz subir a página
      for (const id of ids) {
        const summary = page.locator(`#${id} summary`);
        // põe a pergunta logo por baixo da barra: o pior caso
        await summary.evaluate((el) => {
          const barra = document.querySelector('.pf-temas a')!.getBoundingClientRect();
          window.scrollBy({ top: el.getBoundingClientRect().top - barra.bottom - 24, behavior: 'instant' });
        });
        await page.waitForTimeout(100);
        await summary.click();
        await page.waitForTimeout(600); // fim da animação
        const folga = await summary.evaluate((el) => el.getBoundingClientRect().top - document.querySelector('.pf-temas a')!.getBoundingClientRect().bottom);
        expect.soft(folga, id).toBeGreaterThanOrEqual(0);
      }
    });
  }

  for (const [ecra, viewport] of Object.entries({ computador: { width: 1280, height: 720 }, telemóvel: { width: 390, height: 700 } })) {
    test(`uma pergunta aberta no fundo do ecrã sobe até se ler e acende o seu tema (${ecra})`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto('/perguntas-frequentes/');
      const ids = await page.locator('details.pf-item').evaluateAll((l) => l.map((d) => d.id));
      for (const id of ids) {
        const summary = page.locator(`#${id} summary`);
        // põe a pergunta junto ao fundo do ecrã: a resposta não cabe
        await summary.evaluate((el) => window.scrollBy({ top: el.getBoundingClientRect().bottom - window.innerHeight + 8, behavior: 'instant' }));
        await page.waitForTimeout(100);
        await summary.click({ position: { x: 60, y: 20 } });
        await page.waitForTimeout(600); // fim da animação
        const r = await page.locator(`#${id}`).evaluate((el) => {
          const c = el.getBoundingClientRect();
          const temas = document.querySelector('.pf-temas')!;
          const barra = temas.querySelector('a')!.getBoundingClientRect().bottom;
          return {
            tapada: c.top < barra,
            // visível até ao fim ou, se for mais alta do que o ecrã, encostada aos temas
            legivel: c.bottom <= window.innerHeight || c.top - barra < 40,
            tema: temas.classList.contains('presa') ? temas.querySelector('[aria-current]')?.getAttribute('href') : '#' + el.closest('section')!.id,
            esperado: '#' + el.closest('section')!.id,
          };
        });
        expect.soft(r, id).toEqual({ tapada: false, legivel: true, tema: r.esperado, esperado: r.esperado });
      }
    });
  }

  test('o tema aceso acompanha a pergunta aberta, mesmo sem a página se mexer', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/perguntas-frequentes/');
    const aceso = page.locator('.pf-temas a[aria-current]');
    await page.locator('#manutencao summary').click();
    await page.waitForTimeout(600);
    await expect(aceso).toHaveAttribute('href', '#manter');
    // a pergunta de cima, de outro tema, também está à vista
    await page.locator('#noite summary').evaluate((el) => window.scrollBy({ top: el.getBoundingClientRect().top - 300, behavior: 'instant' }));
    await page.waitForTimeout(200);
    await page.locator('#noite summary').click();
    await page.waitForTimeout(600);
    await expect(aceso).toHaveAttribute('href', '#dia-a-dia');
    await page.locator('#manutencao summary').click();
    await page.waitForTimeout(600);
    await expect(aceso).toHaveAttribute('href', '#manter');
  });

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
