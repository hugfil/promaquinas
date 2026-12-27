import { getCollection } from 'astro:content';

// Campanhas cuja data de hoje está entre dataInicio e dataFim (inclusive).
export async function campanhasAtivas() {
  const hoje = new Date();
  const todas = await getCollection('campanhas');
  return todas
    .filter((c) => {
      const fim = new Date(c.data.dataFim);
      fim.setUTCHours(23, 59, 59, 999);
      return c.data.dataInicio <= hoje && hoje <= fim;
    })
    .sort((a, b) => a.data.dataFim.getTime() - b.data.dataFim.getTime());
}

// Chaves ("robots/slug" ou "produtos/slug") dos produtos incluídos em campanhas ativas.
export async function produtosEmCampanha() {
  const ativas = await campanhasAtivas();
  const chaves = new Set<string>();
  ativas.forEach((c) => c.data.produtos.forEach((p) => chaves.add(limpar(p))));
  return chaves;
}

const limpar = (p: string) => p.replace(/^\/+|\/+$/g, '');

// Transforma a lista "produtos" de uma campanha em dados prontos para mostrar em cartões.
export async function resolverProdutos(chaves: string[], campanha: string) {
  const [robots, outros] = await Promise.all([getCollection('robots'), getCollection('outros')]);
  const resultado = [];
  for (const bruto of chaves) {
    const [tipo, slug] = limpar(bruto).split('/');
    const entrada =
      tipo === 'robots' ? robots.find((r) => r.id === slug)
      : tipo === 'produtos' ? outros.find((o) => o.id === slug)
      : undefined;
    if (!entrada) {
      console.warn('\n[AVISO] Campanha "' + campanha + '": produto "' + bruto + '" não encontrado (use robots/nome ou produtos/nome).\n');
      continue;
    }
    resultado.push({
      href: '/' + tipo + '/' + entrada.id + '/',
      nome: entrada.data.nome,
      marca: entrada.data.marca,
      resumo: entrada.data.resumo,
      imagem: entrada.data.imagem,
      // para os filtros e a ordem "Recomendados" da página das campanhas
      colecao: tipo,
      tipo: tipo === 'robots' ? 'Robots' : ('tipo' in entrada.data ? entrada.data.tipo ?? '' : ''),
      destaque: entrada.data.destaque,
      ordem: entrada.data.ordem,
      // dados completos da ficha (preco, precoDesde, precoCampanha) para o componente Preco
      dados: entrada.data,
    });
  }
  return resultado;
}

// Campanha ativa de um produto ("robots/slug" ou "produtos/slug"). Se houver várias, a que termina primeiro.
export async function campanhaDoProduto(chave: string) {
  const ativas = await campanhasAtivas();
  return ativas.find((c) => c.data.produtos.some((p) => limpar(p) === chave));
}
