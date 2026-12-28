// Regras do ajudante "Qual robot escolher?" (src/pages/escolher-robot.astro).
// Os dados dos robots vêm das fichas (src/content/robots); aqui só está a forma de escolher.

export const FOLGA = 1.2; // 20% de folga na área: para 600 m², só sugere robots a partir de 720 m²
export const MAXIMO = 3; // número máximo de sugestões

// "valor" é o texto usado também no formulário de orçamento, para as respostas passarem de um lado para o outro.
// "minimo" é o declive (%) que o robot tem de aguentar.
export const DECLIVES = [
  { id: 'plano', curto: 'Quase plano', ajuda: 'até 10%', valor: 'Praticamente plano (até 10%)', minimo: 10 },
  { id: 'moderado', curto: 'Moderada', ajuda: '10 a 25%', valor: 'Moderado (10% a 25%)', minimo: 25 },
  { id: 'acentuado', curto: 'Acentuada', ajuda: '25 a 40%', valor: 'Acentuado (25% a 40%)', minimo: 40 },
  { id: 'muito', curto: 'Muito acentuada', ajuda: 'mais de 40%', valor: 'Muito acentuado (mais de 40%)', minimo: 45 },
  { id: 'nao-sei', curto: 'Não sei', ajuda: '', valor: 'Não sei', minimo: 25 },
] as const;

export const REDES = [
  { id: 'sim', curto: 'Sim', valor: 'Wi-Fi chega ao jardim' },
  { id: 'nao', curto: 'Não', valor: 'Wi-Fi não chega a todo o jardim' },
  { id: 'nao-sei', curto: 'Não sei', valor: 'Não sei' },
] as const;

export interface Robot {
  id: string;
  area: number; // areaMaxima da ficha
  areaSemFio: number; // área com instalação sem fio, quando é diferente
  declive: number;
  delimitacao: 'fio' | 'escolha' | 'sem-fio';
  redeMovel: boolean; // já traz rede móvel, não depende só da Wi-Fi
  preco: number | null; // preço em vigor (o de campanha, enquanto durar)
}
export interface Respostas {
  area: number;
  declive: string;
  wifi: string;
  valor: number | null; // valor máximo para o robot, em euros; null = ainda não sabe
}
// Aviso de ligação a mostrar no cartão de cada robot
export type Nota = '' | 'fio' | 'movel' | 'reforco' | 'confirmar';
export interface Sugestao { id: string; area: number; nota: Nota }
export interface Resultado {
  estado: 'certo' | 'acima-do-valor' | 'no-limite' | 'visita';
  sugestoes: Sugestao[];
  maisEconomico: string | null;
}

const precoOuFim = (r: Robot) => r.preco ?? Infinity;

export function escolher(robots: Robot[], r: Respostas): Resultado {
  const minimo = DECLIVES.find((d) => d.id === r.declive)?.minimo ?? 25;
  const maximo = r.valor ?? Infinity;

  const candidatos = robots
    .filter((x) => x.declive >= minimo)
    .map((x) => {
      let nota: Nota = '';
      if (x.delimitacao === 'sem-fio' && !x.redeMovel) nota = r.wifi === 'nao' ? 'reforco' : r.wifi === 'nao-sei' ? 'confirmar' : '';
      else if (r.wifi === 'nao') nota = x.redeMovel ? 'movel' : 'fio';
      // A área maior da instalação sem fio precisa de Wi-Fi em todo o relvado. Sem essa garantia, conta a área menor;
      // se o jardim só couber na maior, o robot continua a servir, mas com o aviso da ligação.
      let area = r.wifi === 'sim' ? x.areaSemFio : x.area;
      if (area < r.area * FOLGA && x.areaSemFio >= r.area * FOLGA) {
        area = x.areaSemFio;
        nota = r.wifi === 'nao' ? 'reforco' : 'confirmar';
      }
      return { robot: x, nota, area };
    })
    // Primeiro os que funcionam já com a rede que existe; depois, do mais económico para o mais caro
    .sort((a, b) => Number(a.nota === 'reforco') - Number(b.nota === 'reforco') || precoOuFim(a.robot) - precoOuFim(b.robot) || a.area - b.area);

  const comFolga = candidatos.filter((c) => c.area >= r.area * FOLGA);
  const servem = comFolga.length ? comFolga : candidatos.filter((c) => c.area >= r.area);
  if (!servem.length) return { estado: 'visita', sugestoes: [], maisEconomico: null };

  // O jardim manda sobre o valor: nunca se sugere um robot que não chega só por ser mais barato
  const noValor = servem.filter((c) => c.robot.preco === null || c.robot.preco <= maximo);
  const acima = noValor.length === 0;
  const escolhidos = acima
    ? [...servem].sort((a, b) => precoOuFim(a.robot) - precoOuFim(b.robot)).slice(0, 2)
    : noValor.slice(0, MAXIMO);

  const precos = escolhidos.map((c) => precoOuFim(c.robot));
  const economico = escolhidos.length > 1 && Number.isFinite(Math.min(...precos)) ? escolhidos[precos.indexOf(Math.min(...precos))].robot.id : null;
  return {
    estado: acima ? 'acima-do-valor' : comFolga.length ? 'certo' : 'no-limite',
    sugestoes: escolhidos.map(({ robot, area, nota }) => ({ id: robot.id, area, nota })),
    maisEconomico: economico,
  };
}
