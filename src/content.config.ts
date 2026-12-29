import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';

// Item de galeria: "/imagens/a.jpg", "/imagens/a.jpg | Legenda" ou { src: "/imagens/a.jpg", legenda: "Legenda" }
const itemGaleria = z.union([z.string(), z.object({ src: z.string(), legenda: z.string().optional() })]);

const robots = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/robots' }),
  schema: z.object({
    nome: z.string(),
    marca: z.string().default('Husqvarna'), // robots: só Husqvarna
    gama: z.string(),
    resumo: z.string(),
    areaMaxima: z.number(),      // m²
    decliveMaximo: z.number(),   // %
    ligacao: z.array(z.string()).default([]),
    // Usados no ajudante "Qual robot escolher?" (/escolher-robot/):
    delimitacao: z.enum(['fio', 'escolha', 'sem-fio']).default('sem-fio'), // só com fio no perímetro, com ou sem fio, ou só sem fio
    areaSemFio: z.number().optional(), // m², só se a instalação sem fio cobrir mais do que areaMaxima (ex.: 320 NERA)
    vantagem: z.string().optional(), // frase curta sobre o que distingue o modelo
    // Usados no comparador (/comparar/), iguais aos das "Especificações técnicas" da ficha:
    areaIrregular: z.number().optional(), // m² em modo irregular, se a ficha o indicar
    larguraCorte: z.number().optional(), // cm
    alturaCorte: z.string().optional(), // ex.: "20 a 50 mm"
    tempoCorte: z.number().optional(), // minutos por carga
    tempoCarga: z.number().optional(), // minutos
    ruido: z.number().optional(), // dB(A)
    preco: z.union([z.number(), z.string()]).optional(), // opcional, ex.: 1234.97. Sem este campo, o preço não aparece.
    precoDesde: z.boolean().default(false), // true = mostra "desde 1.234,97€"
    precoCampanha: z.union([z.number(), z.string()]).optional(), // preço em campanha (vermelho, com "antes" riscado); só aparece enquanto o produto estiver numa campanha ativa
    imagem: z.string().optional(), // ex.: /imagens/automower-305.jpg (ficheiro em /public)
    galeria: z.array(itemGaleria).default([]), // imagens extra, mostradas na ficha
    destaque: z.boolean().default(false),
    ordem: z.number().default(100),
  }),
});

const outros = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/outros' }),
  schema: z.object({
    nome: z.string(),
    marca: z.string(),           // ex.: Husqvarna
    tipo: z.string().optional(), // ex.: Motosserra, Corta-sebes
    resumo: z.string(),
    preco: z.union([z.number(), z.string()]).optional(), // opcional, ex.: 350
    precoDesde: z.boolean().default(false), // true = mostra "desde 350,00€"
    precoCampanha: z.union([z.number(), z.string()]).optional(), // preço em campanha; só aparece enquanto o produto estiver numa campanha ativa
    imagem: z.string().optional(),
    galeria: z.array(itemGaleria).default([]),
    // Ficha do produto, logo a seguir ao preço (opcionais):
    // destaques: números principais, ex.: "38,2 cm³ | Cilindrada"
    destaques: z.array(z.string()).default([]),
    // caracteristicas: linhas com visto; "imagem" (caminho de uma imagem da galeria, ou o número dela) mostra o botão "Ver"
    caracteristicas: z.array(z.union([z.string(), z.object({ texto: z.string(), imagem: z.union([z.string(), z.number()]).optional() })])).default([]),
    destaque: z.boolean().default(false),
    ordem: z.number().default(100), // menor aparece primeiro no carrossel da página inicial
  }),
});

const campanhas = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/campanhas' }),
  schema: z.object({
    titulo: z.string(),
    resumo: z.string(),
    dataInicio: z.coerce.date(),
    dataFim: z.coerce.date(),
    imagem: z.string().optional(),
    produtos: z.array(z.string()).default([]), // ex.: ["robots/automower-exemplo", "produtos/exemplo"]
    link: z.string().optional(), // destino à medida (opcional), ex.: /robots/automower-exemplo/
    folheto: z.union([itemGaleria, z.array(itemGaleria)]).optional(), // imagem do folheto, ou lista (frente e verso)
    folhetoPdf: z.string().optional(),
    video: z.union([itemGaleria, z.array(itemGaleria)]).optional(), // ficheiro em /videos/ ou ligação do YouTube (um ou vários)
 // ex.: /folhetos/campanha.pdf (opcional, para abrir ou descarregar)
  }),
});

const testemunhos = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/testemunhos' }),
  schema: z.object({
    texto: z.string(),
    autor: z.string(),
    localidade: z.string().optional(),
    estrelas: z.number().int().min(1).max(5).optional(), // avaliação dada pelo cliente (1 a 5); sem o campo, não mostra estrelas
    exemplo: z.boolean().default(false), // true = texto provisório, a substituir por um real
  }),
});

export const collections = { robots, outros, campanhas, testemunhos };
