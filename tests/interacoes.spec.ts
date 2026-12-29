import { test, expect } from '@playwright/test';

const TELEMOVEL = { width: 390, height: 844 };
const semDeslocamento = 'document.documentElement.scrollWidth - document.documentElement.clientWidth';

test.describe('menu', () => {
  test('no telemóvel abre e fecha no botão, com Esc e ao tocar fora', async ({ page }) => {
    await page.setViewportSize(TELEMOVEL);
    await page.goto('/robots/');
    const botao = page.locator('#menu-botao');
    const menu = page.locator('#menu-principal');
    await expect(menu).toBeHidden();
    await botao.click();
    await expect(menu).toBeVisible();
    await expect(botao).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await botao.click();
    await page.mouse.click(20, 800);
    await expect(menu).toBeHidden();
    await botao.click();
    await menu.getByRole('link', { name: 'Outros produtos' }).click();
    await expect(page).toHaveURL(/\/produtos\/$/);
  });

  test('no computador está sempre visível, sem botão', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#menu-botao')).toBeHidden();
    await expect(page.locator('#menu-principal').getByRole('link', { name: 'Robots' })).toBeVisible();
  });

  for (const largura of [320, 390, 768, 1280]) {
    test(`nada sai do ecrã a ${largura} px`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 800 });
      for (const caminho of ['/', '/robots/', '/escolher-robot/', '/perguntas-frequentes/', '/comparar/?modelos=308v,310e-nera,320-nera', '/produtos/', '/campanhas/', '/orcamento/']) {
        await page.goto(caminho);
        expect.soft(await page.evaluate(semDeslocamento), caminho).toBeLessThanOrEqual(0);
      }
    });
  }
});

test.describe('filtros', () => {
  test('filtra por tipo e por marca, e limpa', async ({ page }) => {
    await page.goto('/produtos/');
    const cartoes = page.locator('.grelha > .cartao');
    const visiveis = page.locator('.grelha > .cartao:visible');
    const total = await cartoes.count();
    await expect(visiveis).toHaveCount(total);
    await page.locator('label.chip', { has: page.locator('input[name="tipo"][value="Motosserras"]') }).click();
    const esperado = await page.locator('.grelha > .cartao[data-tipo="Motosserras"]').count();
    expect(esperado).toBeGreaterThan(0);
    await expect(visiveis).toHaveCount(esperado);
    await expect(page).toHaveURL(/tipo=Motosserras/);
    await page.locator('#limpar-filtros').click();
    await expect(visiveis).toHaveCount(total);
  });

  test('ordena os robots por preço', async ({ page }) => {
    await page.goto('/robots/?ordem=preco-asc');
    const precos = await page.locator('.grelha > .cartao:visible').evaluateAll((l) => l.map((c) => Number((c as HTMLElement).dataset.preco)));
    expect(precos.length).toBeGreaterThan(1);
    expect(precos).toEqual([...precos].sort((a, b) => a - b));
  });
});

test('galeria: abre, avança e fecha', async ({ page }) => {
  await page.goto('/robots/automower-305e-nera/');
  await page.locator('.galeria-abrir').first().click();
  const janela = page.locator('dialog.galeria-dialogo[open]');
  await expect(janela).toBeVisible();
  await expect(janela.locator('.g-atual')).toHaveText('1');
  await janela.locator('.galeria-seg').click();
  await expect(janela.locator('.g-atual')).toHaveText('2');
  await janela.locator('.galeria-fechar').click();
  await expect(janela).toBeHidden();
});

test.describe('pedido de orçamento', () => {
  // Nenhum teste envia pedidos a sério: tudo o que vai para o QList é intercetado aqui.
  test.beforeEach(async ({ page }) => {
    await page.route('**://api.qlist.io/**', (rota) => rota.fulfill({ status: 200, contentType: 'text/html', body: '<title>Intercetado</title>' }));
  });

  test('vindo da ficha, o modelo já está escolhido', async ({ page }) => {
    await page.goto('/robots/automower-305e-nera/');
    await page.getByRole('link', { name: 'Pedir Orçamento para este modelo' }).click();
    await expect(page.locator('input[name="modelo"]:checked')).toHaveValue('Automower® 305E NERA');
  });

  test('sem os campos obrigatórios não envia e mostra os erros', async ({ page }) => {
    let enviados = 0;
    page.on('request', (r) => { if (r.url().includes('api.qlist.io')) enviados++; });
    await page.goto('/orcamento/');
    await page.getByRole('button', { name: 'Enviar pedido' }).click();
    await expect(page.getByText('Preencha este campo.').first()).toBeVisible();
    expect(enviados).toBe(0);
  });

  test('preenchido, envia os dados certos', async ({ page }) => {
    await page.goto('/orcamento/?modelo=' + encodeURIComponent('Automower® 308V'));
    const campos = { nome: 'Teste', apelido: 'Automático', email: 'teste@example.com', telefone: '210000000', codigo_postal: '4730-575', localidade: 'Soutelo', area_m2: '500' };
    for (const [nome, valor] of Object.entries(campos)) await page.locator(`input[name="${nome}"]`).fill(valor);
    await page.locator('label.orc-pilula', { hasText: 'Moderado' }).click();
    await page.locator('input[name="consentimento"]').check();
    const pedido = page.waitForRequest('**://api.qlist.io/**');
    await page.getByRole('button', { name: 'Enviar pedido' }).click();
    const dados = new URLSearchParams((await pedido).postData() ?? '');
    expect(dados.get('modelo')).toBe('Automower® 308V');
    expect(dados.get('email')).toBe(campos.email);
    expect(dados.get('codigo_postal')).toBe(campos.codigo_postal);
    expect(dados.get('jg_id')).toBeTruthy();
    expect(dados.get('jg_redirect')).toContain('/obrigado/');
  });
});
