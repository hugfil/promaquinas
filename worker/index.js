// Pequeno programa que corre na Cloudflare ao lado do site estático. Faz só duas coisas:
// 1. Vídeos (/videos/*): responde a pedidos de uma parte do ficheiro (206). O Safari só reproduz
//    vídeos assim, e os ficheiros estáticos da Cloudflare respondem sempre com o vídeo inteiro.
// 2. Todos os dias (ver "crons" em wrangler.jsonc): pede uma nova compilação do site, para as
//    campanhas começarem e terminarem sozinhas. O endereço está no segredo DEPLOY_HOOK_URL.

/** "bytes=0-1" → [0, 1]; null se não for um pedido simples; false se estiver fora do ficheiro. */
function lerIntervalo(texto, tamanho) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(texto.trim());
  if (!m || (!m[1] && !m[2])) return null;
  let inicio = m[1] ? Number(m[1]) : Math.max(0, tamanho - Number(m[2]));
  let fim = m[1] && m[2] ? Number(m[2]) : tamanho - 1;
  if (m[1] && m[2] && fim < inicio) return null;
  if (inicio >= tamanho || (!m[1] && Number(m[2]) === 0)) return false;
  return [inicio, Math.min(fim, tamanho - 1)];
}

/** Deixa passar só os bytes de inicio a fim, sem guardar o vídeo em memória. */
function cortar(corpo, inicio, fim) {
  const leitor = corpo.getReader();
  let posicao = 0;
  return new ReadableStream({
    async pull(saida) {
      for (;;) {
        const { done, value } = await leitor.read();
        if (done) return saida.close();
        const de = Math.max(0, inicio - posicao);
        const ate = Math.min(value.byteLength, fim + 1 - posicao);
        posicao += value.byteLength;
        if (ate > de) saida.enqueue(value.subarray(de, ate));
        if (posicao > fim) {
          saida.close();
          leitor.cancel().catch(() => {});
          return;
        }
        if (ate > de) return;
      }
    },
    cancel: (motivo) => leitor.cancel(motivo),
  });
}

async function servirVideo(pedido, env) {
  const intervalo = pedido.headers.get('range');
  const cabecalhos = new Headers(pedido.headers);
  cabecalhos.delete('range');
  if (intervalo) for (const c of ['if-none-match', 'if-modified-since']) cabecalhos.delete(c);
  const original = await env.ASSETS.fetch(new Request(pedido.url, { method: 'GET', headers: cabecalhos }));
  if (original.status !== 200 || !original.body) return original;

  const h = new Headers(original.headers);
  h.set('Accept-Ranges', 'bytes');
  let corpo = original.body;
  let tamanho = Number(h.get('content-length'));
  if (!tamanho) {
    const tudo = await original.arrayBuffer();
    tamanho = tudo.byteLength;
    corpo = new Response(tudo).body;
  }
  const semCorpo = pedido.method === 'HEAD';
  const condicao = pedido.headers.get('if-range');
  const partes = intervalo && (!condicao || condicao === h.get('etag')) ? lerIntervalo(intervalo, tamanho) : null;

  if (partes === false) {
    await corpo.cancel();
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${tamanho}` } });
  }
  const [inicio, fim] = partes ?? [0, tamanho - 1];
  const quantos = fim - inicio + 1;
  h.set('Content-Length', String(quantos));
  if (partes) h.set('Content-Range', `bytes ${inicio}-${fim}/${tamanho}`);
  const status = partes ? 206 : 200;
  if (semCorpo) {
    await corpo.cancel();
    return new Response(null, { status, headers: h });
  }
  if (quantos === tamanho) return new Response(corpo, { status, headers: h });
  return new Response(cortar(corpo, inicio, fim).pipeThrough(new FixedLengthStream(quantos)), { status, headers: h });
}

export default {
  async fetch(pedido, env) {
    const { pathname } = new URL(pedido.url);
    if (pathname.startsWith('/videos/') && (pedido.method === 'GET' || pedido.method === 'HEAD')) return servirVideo(pedido, env);
    return env.ASSETS.fetch(pedido); // tudo o resto, incluindo a página 404
  },

  async scheduled(_evento, env) {
    if (!env.DEPLOY_HOOK_URL) throw new Error('Falta o segredo DEPLOY_HOOK_URL');
    const r = await fetch(env.DEPLOY_HOOK_URL, { method: 'POST' });
    if (!r.ok) throw new Error(`A compilação diária não arrancou: ${r.status}`);
  },
};
