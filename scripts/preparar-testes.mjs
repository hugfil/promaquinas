// Gera duas versões do site para testar as campanhas em qualquer altura do ano:
//   .testes/com-campanha  como no último dia da campanha mais recente
//   .testes/sem-campanha  como no dia seguinte ao fim de todas as campanhas
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { lerCampanhas, somarDias } from './fichas.mjs';

rmSync('.testes', { recursive: true, force: true });
mkdirSync('.testes', { recursive: true });
const campanhas = lerCampanhas().sort((a, b) => b.fim.localeCompare(a.fim));
const versoes = {};
if (campanhas.length) {
  versoes['com-campanha'] = campanhas[0].fim;
  versoes['sem-campanha'] = somarDias(campanhas[0].fim, 1);
}
for (const [nome, dia] of Object.entries(versoes)) {
  console.log(`[testes] A compilar "${nome}" como se hoje fosse ${dia}...`);
  try {
    execFileSync(
      process.execPath,
      ['--import', './tests/apoio/data-simulada.mjs', 'node_modules/astro/bin/astro.mjs', 'build', '--config', './tests/apoio/astro.testes.mjs', '--outDir', `./.testes/${nome}`],
      { env: { ...process.env, DATA_SIMULADA: dia, ASTRO_TELEMETRY_DISABLED: '1' }, stdio: 'pipe' },
    );
  } catch (erro) {
    console.error(String(erro.stdout ?? '') + String(erro.stderr ?? ''));
    process.exit(1);
  }
}
writeFileSync('.testes/versoes.json', JSON.stringify(versoes, null, 2));
