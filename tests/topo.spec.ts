import { test, expect, type Page } from '@playwright/test';

// Topo fixo no computador; no telemóvel esconde-se ao descer e reaparece ao subir (Base.astro). Passa com e sem a faixa da campanha.
const descer = async (page: Page, y: number) => {
  await page.evaluate((v) => window.scrollBy({ top: v, behavior: 'instant' }), y);
  await page.waitForTimeout(350); // a animação dura 0,22 s
};
const caixa = (page: Page, seletor: string) => page.locator(seletor).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { topo: Math.round(r.top), fundo: Math.round(r.bottom) }; });

const inicioDoConteudo = (page: Page) => page.locator('main').evaluate((m) => m.getBoundingClientRect().top + window.scrollY);

test('telemóvel: o topo esconde-se ao descer, reaparece ao subir e a página não salta', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/robots/');
  const inicio = await inicioDoConteudo(page);
  await descer(page, 900);
  expect((await caixa(page, 'header.topo')).fundo).toBeLessThanOrEqual(0);
  await descer(page, -60);
  expect((await caixa(page, 'header.topo')).topo).toBe(0);
  expect(await inicioDoConteudo(page)).toBeCloseTo(inicio, 0);
  await descer(page, 60);
  expect((await caixa(page, 'header.topo')).fundo).toBeLessThanOrEqual(0);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(page.locator('header.topo')).not.toHaveClass(/topo-preso/);
});

test('telemóvel: com o menu aberto no início, deslizar não o tira do sítio', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/robots/');
  await page.locator('#menu-botao').click();
  await page.waitForTimeout(300);
  const ligacao = '#menu-principal a[href="/produtos/"]';
  const antes = await caixa(page, ligacao);
  await descer(page, 125);
  expect((await caixa(page, ligacao)).topo).toBeCloseTo(antes.topo - 125, 0);
  await page.locator(ligacao).click();
  await expect(page).toHaveURL(/\/produtos\/$/);
});

test('computador: o topo fica sempre fixo, mais baixo, e a página não salta', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/robots/');
  const inicio = await inicioDoConteudo(page);
  for (const y of [200, 700, 60, -300, 900]) {
    await descer(page, y);
    expect((await caixa(page, 'header.topo')).fundo, `depois de ${y}`).toBe(60);
    const logo = await caixa(page, 'header.topo .logo-icone');
    expect(logo.topo).toBeGreaterThanOrEqual(0);
    expect(logo.fundo).toBeLessThanOrEqual(60);
    expect(await inicioDoConteudo(page)).toBeCloseTo(inicio, 0);
  }
});

test('computador: ao voltar ao início, o topo não cresce de repente nem deixa um risco branco', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/robots/');
  await descer(page, 900);
  // mede logo a seguir a cada deslocamento, antes e depois de o código reagir
  const falhas = await page.evaluate(async () => {
    const topo = document.querySelector('header.topo')!, main = document.querySelector('main')!;
    const altura = topo.getBoundingClientRect().height;
    const falhas: string[] = [];
    const ver = (y: number, quando: string) => {
      const t = topo.getBoundingClientRect(), m = main.getBoundingClientRect();
      if (t.height !== altura) falhas.push(`${quando} ${y}: altura ${t.height}`);
      if (m.top > t.bottom + 0.5) falhas.push(`${quando} ${y}: espaço de ${m.top - t.bottom}px`);
    };
    for (let y = 200; y >= 0; y -= 3) {
      window.scrollTo({ top: y, behavior: 'instant' });
      ver(y, 'antes');
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      ver(y, 'depois');
    }
    return falhas;
  });
  expect(falhas).toEqual([]);
});

test('telemóvel: a meio da página o menu abre, mantém-se à vista ao descer e fecha', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/robots/');
  await descer(page, 900);
  await descer(page, -60);
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('link', { name: 'Campanhas' }).first()).toBeVisible();
  await descer(page, 80);
  expect((await caixa(page, 'header.topo')).topo).toBe(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('header.topo')).not.toHaveClass(/menu-aberto/);
});

test('teclado: no telemóvel, o topo escondido aparece quando o foco lá chega', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/robots/');
  await descer(page, 900);
  await page.keyboard.press('Tab');
  await page.locator('header.topo .marca').focus();
  await expect.poll(async () => (await caixa(page, 'header.topo')).topo).toBe(0);
});

test('perguntas e comparador: as barras próprias ficam por baixo do topo', async ({ page }) => {
  for (const [caminho, barra, width] of [['/perguntas-frequentes/', '.pf-temas', 390], ['/perguntas-frequentes/', '.pf-temas', 1366], ['/comparar/?modelos=308v,312v,450v-nera', '.cmp-nomes', 390], ['/comparar/?modelos=308v,312v,450v-nera', '.cmp-nomes th.ativa', 1366]] as const) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto(caminho);
    await descer(page, 1000);
    if (width < 900) expect((await caixa(page, 'header.topo')).fundo, caminho).toBeLessThanOrEqual(0);
    await descer(page, -60);
    const topo = await caixa(page, 'header.topo');
    expect(topo.topo, caminho).toBeLessThanOrEqual(0);
    expect(Math.abs((await caixa(page, barra)).topo - topo.fundo), `${caminho} a ${width}px`).toBeLessThanOrEqual(1);
  }
});

for (const [nome, width, desde] of [['telemóvel, para cima', 390, 1500], ['computador, a partir do início', 1366, 0], ['computador, para cima', 1366, 900]] as const) {
  test(`perguntas (${nome}): o tema escolhido não fica tapado`, async ({ page }) => {
    await page.setViewportSize({ width, height: 760 });
    await page.goto('/perguntas-frequentes/');
    await descer(page, desde);
    const ligacao = page.locator('.pf-temas a').nth(desde ? 0 : 1);
    const grupo = (await ligacao.getAttribute('href'))!.split('#')[1];
    await ligacao.click();
    await page.waitForTimeout(1300);
    const barra = await caixa(page, '.pf-temas a');
    const pergunta = await caixa(page, `#${grupo} summary`);
    expect(pergunta.topo).toBeGreaterThanOrEqual(barra.fundo);
  });
}
