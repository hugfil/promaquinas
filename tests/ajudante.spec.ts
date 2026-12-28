import { test, expect, type Page } from '@playwright/test';
import { escolher, DECLIVES, REDES, FOLGA, type Robot } from '../src/lib/ajudante';

// Robots inventados, para as regras não dependerem dos preços nem das campanhas do momento.
const base = { areaSemFio: 0, declive: 40, delimitacao: 'sem-fio', redeMovel: false } as const;
const robot = (r: Partial<Robot> & Pick<Robot, 'id' | 'area' | 'preco'>): Robot => ({ ...base, ...r, areaSemFio: r.areaSemFio || r.area });
const ROBOTS = [
  robot({ id: 'pequeno-fio', area: 400, declive: 25, delimitacao: 'fio', preco: 700 }),
  robot({ id: 'medio', area: 800, preco: 1600 }),
  robot({ id: 'escolha', area: 1000, declive: 35, delimitacao: 'escolha', preco: 1800 }),
  robot({ id: 'grande', area: 2200, areaSemFio: 3300, declive: 45, delimitacao: 'escolha', preco: 2400 }),
  robot({ id: 'enorme', area: 7500, declive: 50, redeMovel: true, preco: 5400 }),
];
const pedir = (area: number, declive: string, wifi: string, valor: number | null = null) => escolher(ROBOTS, { area, declive, wifi, valor });
const ids = (r: ReturnType<typeof pedir>) => r.sugestoes.map((s) => s.id);

test.describe('ajudante: regras', () => {
  test('folga de 20% na área', () => {
    expect(ids(pedir(333, 'plano', 'sim'))[0]).toBe('pequeno-fio');
    expect(ids(pedir(334, 'plano', 'sim'))[0]).toBe('medio');
  });
  test('a área sem fio pede Wi-Fi em todo o relvado, ou leva aviso', () => {
    expect(ids(pedir(2500, 'moderado', 'sim'))).toEqual(['grande', 'enorme']);
    expect(pedir(2500, 'moderado', 'sim').sugestoes[0].nota).toBe('');
    expect(pedir(2500, 'moderado', 'nao').sugestoes).toEqual([{ id: 'enorme', area: 7500, nota: 'movel' }, { id: 'grande', area: 3300, nota: 'reforco' }]);
    expect(pedir(2500, 'moderado', 'nao-sei').sugestoes[0]).toEqual({ id: 'grande', area: 3300, nota: 'confirmar' });
    expect(pedir(1000, 'moderado', 'nao').sugestoes[0]).toEqual({ id: 'grande', area: 2200, nota: 'fio' });
  });
  test('sem Wi-Fi, primeiro os que funcionam com fio ou rede móvel', () => {
    const r = pedir(600, 'moderado', 'nao');
    expect(r.sugestoes.map((s) => s.nota)).toEqual(['fio', 'fio', 'movel']);
    const ingreme = pedir(600, 'acentuado', 'nao');
    expect(ids(ingreme)).toEqual(['grande', 'enorme', 'medio']);
    expect(ingreme.sugestoes[2].nota).toBe('reforco');
  });
  test('o jardim manda sobre o valor', () => {
    expect(ids(pedir(600, 'moderado', 'sim', 2500))).toEqual(['medio', 'escolha', 'grande']);
    const r = pedir(600, 'moderado', 'sim', 1500);
    expect(r.estado).toBe('acima-do-valor');
    expect(ids(r)).toEqual(['medio', 'escolha']);
  });
  test('perto do limite avisa; acima de todos pede visita', () => {
    expect(pedir(7000, 'plano', 'sim').estado).toBe('no-limite');
    expect(pedir(8000, 'plano', 'sim')).toEqual({ estado: 'visita', sugestoes: [], maisEconomico: null });
  });
  test('em todas as combinações, nunca sugere um robot insuficiente', () => {
    for (let area = 50; area <= 9000; area += 50)
      for (const d of DECLIVES) for (const w of REDES) for (const v of [null, 500, 1500, 1600, 2500, 6000]) {
        const r = pedir(area, d.id, w.id, v);
        for (const s of r.sugestoes) {
          const x = ROBOTS.find((y) => y.id === s.id)!;
          const caso = `${area} m², ${d.id}, Wi-Fi ${w.id}, valor ${v ?? 'livre'}: ${s.id}`;
          expect(x.declive, caso).toBeGreaterThanOrEqual(d.minimo);
          expect(s.area, caso).toBeGreaterThanOrEqual(area);
          if (r.estado === 'certo') expect(s.area, caso).toBeGreaterThanOrEqual(area * FOLGA);
          if (r.estado === 'certo') expect(x.preco!, caso).toBeLessThanOrEqual(v ?? Infinity);
        }
      }
  });
});

test.describe('ajudante: página', () => {
  const opcao = (page: Page, nome: string, valor: string) => page.locator('label.aj-opcao', { has: page.locator(`input[name="${nome}"][value="${valor}"]`) }).click();
  const cartoes = (page: Page) => page.locator('.aj-cartao:visible');

  test('só sugere depois das 3 primeiras respostas e leva tudo para o orçamento', async ({ page }) => {
    await page.goto('/robots/');
    await page.getByRole('link', { name: /Não sabe qual robot escolher/ }).click();
    await expect(page).toHaveURL(/\/escolher-robot\/$/);
    await expect(cartoes(page)).toHaveCount(0);
    await page.locator('#aj-area').fill('600');
    await opcao(page, 'declive', 'moderado');
    await expect(page.locator('#aj-espera')).toHaveText('Falta indicar o Wi-Fi.');
    await opcao(page, 'wifi', 'nao');
    await expect(cartoes(page).first()).toBeVisible();
    await expect(page.locator('#aj-espera')).toBeHidden();
    const nome = await cartoes(page).first().getAttribute('data-nome');
    await cartoes(page).first().getByRole('link', { name: /Pedir orçamento/ }).click();
    await expect(page.locator('input[name="modelo"]:checked')).toHaveValue(nome!);
    await expect(page.locator('input[name="area_m2"]')).toHaveValue('600');
    await expect(page.locator('input[name="declive"]:checked')).toHaveValue('Moderado (10% a 25%)');
    await expect(page.locator('input[name="rede"]:checked')).toHaveValue('Wi-Fi não chega a todo o jardim');
    await page.goBack();
    await expect(page.locator('#aj-area')).toHaveValue('600');
    await expect(cartoes(page).first()).toHaveAttribute('data-nome', nome!);
  });

  test('a barra e o número andam juntos', async ({ page }) => {
    await page.goto('/escolher-robot/');
    await page.locator('#aj-barra').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#aj-area')).toHaveValue('150');
    await page.locator('#aj-area').fill('1000');
    await expect(page.locator('#aj-barra')).toHaveAttribute('aria-valuetext', '1.000 m²');
  });

  test('o valor é opcional: barra e número andam juntos, e no início da barra não há valor', async ({ page }) => {
    await page.goto('/escolher-robot/?area=600&declive=moderado&wifi=sim');
    await expect(page.locator('#aj-valor')).toHaveValue('');
    await expect(page.locator('#aj-valor-barra')).toHaveCSS('opacity', '0.4'); // apagada enquanto não há valor
    await expect(page.locator('#aj-barra')).toHaveCSS('opacity', '1');
    const livre = await cartoes(page).count();
    expect(livre).toBeGreaterThan(0);
    await page.locator('#aj-valor-barra').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#aj-valor')).toHaveValue('500');
    await expect(page.locator('#aj-aviso')).toContainText('Nenhum modelo até 500 €');
    await page.locator('#aj-valor').fill('2500');
    await expect(page.locator('#aj-valor-barra')).toHaveValue('2500');
    await expect(page.locator('#aj-valor-barra')).toHaveCSS('opacity', '1');
    await expect(page).toHaveURL(/valor=2500/);
    await page.locator('#aj-valor-barra').focus();
    await page.keyboard.press('Home');
    await expect(page.locator('#aj-valor')).toHaveValue('');
    await expect(page).not.toHaveURL(/valor=/);
    await expect(cartoes(page)).toHaveCount(livre);
  });

  test('jardim grande demais: convida a pedir visita', async ({ page }) => {
    await page.goto('/escolher-robot/?area=20000&declive=plano&wifi=sim');
    await expect(cartoes(page)).toHaveCount(0);
    await page.getByRole('link', { name: 'Pedir visita e orçamento' }).click();
    await expect(page.locator('input[name="area_m2"]')).toHaveValue('20000');
  });
});
