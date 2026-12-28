// Leitura simples das fichas (.md) para os testes e para a comparação de preços.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function cabecalho(caminho) {
  const texto = readFileSync(caminho, 'utf8').replace(/\r/g, '');
  const bloco = texto.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
  const campo = (nome) => bloco.match(new RegExp(`^${nome}:\\s*(.+?)\\s*$`, 'm'))?.[1]?.replace(/^(["'])(.*)\1$/, '$2');
  return { campo, bloco };
}
const ficheiros = (pasta) => readdirSync(pasta).filter((f) => f.endsWith('.md'));
const numero = (v) => (v === undefined ? undefined : Number(v));

// Robots e outros produtos: chave ("robots/slug" ou "produtos/slug"), nome, marca e preços.
export function lerProdutos() {
  return [['robots', 'src/content/robots'], ['produtos', 'src/content/outros']].flatMap(([tipo, pasta]) =>
    ficheiros(pasta).map((f) => {
      const { campo } = cabecalho(join(pasta, f));
      return {
        chave: `${tipo}/${f.replace(/\.md$/, '')}`,
        nome: campo('nome') ?? f,
        marca: campo('marca') ?? 'Husqvarna',
        preco: numero(campo('preco')),
        precoCampanha: numero(campo('precoCampanha')),
      };
    }),
  );
}

// Campanhas: título, datas (AAAA-MM-DD) e produtos incluídos.
export function lerCampanhas() {
  const pasta = 'src/content/campanhas';
  return ficheiros(pasta).map((f) => {
    const { campo, bloco } = cabecalho(join(pasta, f));
    const lista = bloco.match(/^produtos:\s*(\[[\s\S]*?\]|(?:\n\s*-.*)+)/m)?.[1] ?? '';
    return {
      ficheiro: f,
      titulo: campo('titulo') ?? f,
      inicio: (campo('dataInicio') ?? '').slice(0, 10),
      fim: (campo('dataFim') ?? '').slice(0, 10),
      produtos: [...lista.matchAll(/((?:robots|produtos)\/[\w-]+)/g)].map((m) => m[1]),
    };
  });
}

export const ativasEm = (campanhas, dia) => campanhas.filter((c) => c.inicio <= dia && dia <= c.fim);
export const somarDias = (dia, n) => new Date(Date.parse(dia + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
