import { readFileSync } from 'node:fs';

export const SITE = 'https://lojapromaquinas.com';

// As páginas públicas vêm do sitemap compilado: produtos e robots novos entram nos testes sozinhos.
const sitemap = readFileSync('dist/sitemap.xml', 'utf8');
export const paginas: string[] = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, loc]) => new URL(loc).pathname);

// Páginas que existem, mas não devem aparecer nos motores de busca.
export const paginasNoindex = ['/obrigado/', '/404.html'];

// Uma página de cada tipo, para os testes mais demorados.
export const paginasTipo = [
  '/',
  '/robots/',
  '/escolher-robot/',
  '/perguntas-frequentes/',
  '/comparar/?modelos=308v,310e-nera,320-nera',
  paginas.find((p) => /^\/robots\/.+/.test(p))!,
  '/produtos/',
  paginas.find((p) => /^\/produtos\/.+/.test(p))!,
  '/campanhas/',
  '/orcamento/',
  '/privacidade/',
  '/404.html',
];
