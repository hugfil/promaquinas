import { test, expect } from '@playwright/test';
import { paginas, paginasNoindex, SITE } from './apoio/paginas';

const DESCRICAO_MAX = 190; // o Google corta por volta dos 160; acima de 190 perde-se demasiado texto

test('SEO das páginas públicas', async ({ page, request, baseURL }) => {
  test.setTimeout(180_000);
  const titulos = new Map<string, string>();
  await page.route('**/*', (rota) => (rota.request().resourceType() === 'document' ? rota.continue() : rota.abort()));

  for (const caminho of paginas) {
    const resposta = await page.goto(caminho, { waitUntil: 'domcontentloaded' });
    const dados = await page.evaluate(() => {
      const conteudo = (s: string) => document.querySelector(s)?.getAttribute('content')?.trim() ?? '';
      return {
        titulo: document.title.trim(),
        descricao: conteudo('meta[name="description"]'),
        robots: conteudo('meta[name="robots"]'),
        imagem: conteudo('meta[property="og:image"]'),
        canonico: document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? '',
        h1: document.querySelectorAll('h1').length,
        lingua: document.documentElement.lang,
        semAlt: [...document.querySelectorAll('img:not([alt])')].map((i) => i.getAttribute('src')),
      };
    });
    expect.soft(resposta?.status(), `${caminho}: estado HTTP`).toBe(200);
    expect.soft(dados.titulo, `${caminho}: título`).not.toBe('');
    expect.soft(titulos.get(dados.titulo), `${caminho}: título repetido`).toBeUndefined();
    titulos.set(dados.titulo, caminho);
    expect.soft(dados.descricao, `${caminho}: descrição`).not.toBe('');
    expect.soft(dados.descricao.length, `${caminho}: tamanho da descrição`).toBeLessThanOrEqual(DESCRICAO_MAX);
    expect.soft(dados.canonico, `${caminho}: endereço canónico`).toBe(SITE + caminho);
    expect.soft(dados.robots, `${caminho}: não pode ter noindex`).not.toContain('noindex');
    expect.soft(dados.h1, `${caminho}: um só <h1>`).toBe(1);
    expect.soft(dados.lingua, `${caminho}: língua`).toBe('pt-PT');
    expect.soft(dados.semAlt, `${caminho}: imagens sem atributo alt`).toEqual([]);
    expect.soft(dados.imagem, `${caminho}: imagem de partilha`).toContain(SITE + '/');
    if (dados.imagem.startsWith(SITE)) {
      const imagem = await request.head(baseURL + new URL(dados.imagem).pathname);
      expect.soft(imagem.status(), `${caminho}: a imagem de partilha existe`).toBe(200);
    }
  }
});

for (const caminho of paginasNoindex) {
  test(`fora dos motores de busca: ${caminho}`, async ({ page }) => {
    await page.goto(caminho);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    expect(paginas).not.toContain(caminho);
  });
}

test('robots.txt indica o sitemap', async ({ request }) => {
  const resposta = await request.get('/robots.txt');
  expect(resposta.ok()).toBe(true);
  expect(await resposta.text()).toContain(`Sitemap: ${SITE}/sitemap.xml`);
});
