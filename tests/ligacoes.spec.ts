import { test, expect } from '@playwright/test';
import { paginas, paginasNoindex } from './apoio/paginas';

// Todas as ligações, imagens, vídeos, PDF, estilos e scripts internos têm de existir.
// As ligações externas não são verificadas: muitos sites bloqueiam pedidos automáticos.
const ATRIBUTOS = /\s(?:href|src|poster|data-src|data-poster)="([^"]+)"/g;

test('ligações e ficheiros internos existem', async ({ request, baseURL }) => {
  test.setTimeout(120_000);
  const origem = new URL(baseURL!).origin;
  const usadoEm = new Map<string, string>(); // endereço -> primeira página onde aparece
  const ancoras: { pagina: string; destino: string; id: string }[] = [];
  const html = new Map<string, string>();

  for (const pagina of [...paginas, ...paginasNoindex]) {
    const resposta = await request.get(pagina);
    const texto = await resposta.text();
    html.set(pagina, texto);
    for (const [, valor] of texto.matchAll(ATRIBUTOS)) {
      if (!/^(\/|\.|#|https?:)/.test(valor)) continue; // mailto:, tel:, data: e códigos de vídeos do YouTube
      const url = new URL(valor.replaceAll('&amp;', '&'), origem + pagina);
      if (url.origin !== origem) continue;
      if (url.hash.length > 1) ancoras.push({ pagina, destino: url.pathname, id: decodeURIComponent(url.hash.slice(1)) });
      if (!usadoEm.has(url.pathname)) usadoEm.set(url.pathname, pagina);
    }
  }

  expect(usadoEm.size, 'endereços internos encontrados').toBeGreaterThan(50);
  for (const [endereco, pagina] of usadoEm) {
    const resposta = await request.head(endereco);
    expect.soft(resposta.status(), `${endereco} (usado em ${pagina})`).toBeLessThan(400);
  }
  for (const { pagina, destino, id } of ancoras) {
    const texto = html.get(destino);
    if (texto) expect.soft(texto.includes(`id="${id}"`), `${destino}#${id} (usado em ${pagina})`).toBe(true);
  }
});

test('endereços antigos dos robots encaminham para os novos', async ({ page }) => {
  await page.goto('/robots/automower-305/');
  await expect(page).toHaveURL(/\/robots\/automower-305e-nera\/$/);
  await page.goto('/robots/automower-310-mark-ii/');
  await expect(page).toHaveURL(/\/robots\/automower-310e-nera\/$/);
});
