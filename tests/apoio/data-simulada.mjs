// Faz o build acreditar que hoje é DATA_SIMULADA (AAAA-MM-DD). Usado só por scripts/preparar-testes.mjs.
const Original = Date;
const desvio = Original.parse(process.env.DATA_SIMULADA + 'T12:00:00Z') - Original.now();
globalThis.Date = class Date extends Original {
  constructor(...args) {
    if (args.length) super(...args);
    else super(Original.now() + desvio);
  }
  static now() {
    return Original.now() + desvio;
  }
};
