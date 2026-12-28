// Configuração dos builds com data simulada: igual à do site, mas sem copiar imagens e vídeos (mais rápido).
import base from '../../astro.config.mjs';

export default { ...base, publicDir: './tests/apoio/sem-ficheiros', cacheDir: './.testes/cache' };
