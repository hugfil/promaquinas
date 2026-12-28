import { defineConfig, devices } from '@playwright/test';

// Os testes correm sobre o site compilado (dist/), numa porta própria,
// para não se confundirem com um "npm run dev" que esteja aberto na 4321.
const PORTA = 4329;

// Segunda barreira: mesmo que um teste falhe a meio, o browser nunca chega ao serviço que recebe os pedidos de orçamento.
const BLOQUEIO = ['--host-resolver-rules=MAP api.qlist.io 127.0.0.1:9'];

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  workers: 2, // mais browsers ao mesmo tempo tornam os testes instáveis num portátil
  timeout: 60_000,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: `http://localhost:${PORTA}`, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: { args: BLOQUEIO } } }],
  webServer: {
    command: `npm run preview -- --port ${PORTA}`,
    url: `http://localhost:${PORTA}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
