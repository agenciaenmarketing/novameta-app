const {
  diaSemanaAbreviado,
  eDiaOperacaoPadrao,
  eDiaOperacao,
  adicionarDias,
  listarDiasOperacao,
  contarDiasOperacao
} = require('../src/server/core/datasOperacao');

const DIAS_OPERACAO_PADRAO = ['SEG', 'TER', 'QUA', 'QUI', 'SEX'];

describe('diaSemanaAbreviado', () => {
  test('identifica segunda-feira', () => {
    expect(diaSemanaAbreviado('2026-09-14')).toBe('SEG');
  });
  test('identifica domingo', () => {
    expect(diaSemanaAbreviado('2026-09-13')).toBe('DOM');
  });
});

describe('eDiaOperacaoPadrao', () => {
  test('segunda a sexta são dias de operação', () => {
    expect(eDiaOperacaoPadrao('2026-09-14', DIAS_OPERACAO_PADRAO)).toBe(true);
    expect(eDiaOperacaoPadrao('2026-09-18', DIAS_OPERACAO_PADRAO)).toBe(true);
  });
  test('sábado e domingo não são dias de operação', () => {
    expect(eDiaOperacaoPadrao('2026-09-19', DIAS_OPERACAO_PADRAO)).toBe(false);
    expect(eDiaOperacaoPadrao('2026-09-13', DIAS_OPERACAO_PADRAO)).toBe(false);
  });
});

describe('eDiaOperacao com exceções de Calendario', () => {
  test('feriado suspende um dia útil do padrão', () => {
    const calendario = [{ data: '2026-09-14', tipo: 'FERIADO', descricao: 'Feriado municipal' }];
    expect(eDiaOperacao('2026-09-14', DIAS_OPERACAO_PADRAO, calendario)).toBe(false);
  });
  test('recesso e sem_limpeza também suspendem', () => {
    const calendario = [
      { data: '2026-01-05', tipo: 'RECESSO' },
      { data: '2026-01-06', tipo: 'SEM_LIMPEZA' }
    ];
    expect(eDiaOperacao('2026-01-05', DIAS_OPERACAO_PADRAO, calendario)).toBe(false);
    expect(eDiaOperacao('2026-01-06', DIAS_OPERACAO_PADRAO, calendario)).toBe(false);
  });
  test('extra força operação num sábado', () => {
    const calendario = [{ data: '2026-09-19', tipo: 'EXTRA', descricao: 'Evento no sábado' }];
    expect(eDiaOperacao('2026-09-19', DIAS_OPERACAO_PADRAO, calendario)).toBe(true);
  });
  test('sem exceção cai no padrão semanal', () => {
    expect(eDiaOperacao('2026-09-14', DIAS_OPERACAO_PADRAO, [])).toBe(true);
    expect(eDiaOperacao('2026-09-19', DIAS_OPERACAO_PADRAO, [])).toBe(false);
  });
});

describe('adicionarDias', () => {
  test('soma dias simples dentro do mês', () => {
    expect(adicionarDias('2026-09-14', 1)).toBe('2026-09-15');
  });
  test('atravessa virada de mês', () => {
    expect(adicionarDias('2026-09-30', 1)).toBe('2026-10-01');
  });
  test('atravessa virada de ano', () => {
    expect(adicionarDias('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('listarDiasOperacao / contarDiasOperacao', () => {
  test('lista os dias úteis de uma semana cheia', () => {
    const dias = listarDiasOperacao('2026-09-14', '2026-09-20', DIAS_OPERACAO_PADRAO, []);
    expect(dias).toEqual(['2026-09-14', '2026-09-15', '2026-09-16', '2026-09-17', '2026-09-18']);
    expect(contarDiasOperacao('2026-09-14', '2026-09-20', DIAS_OPERACAO_PADRAO, [])).toBe(5);
  });
  test('desconta feriado no meio da semana', () => {
    const calendario = [{ data: '2026-09-16', tipo: 'FERIADO' }];
    expect(contarDiasOperacao('2026-09-14', '2026-09-20', DIAS_OPERACAO_PADRAO, calendario)).toBe(4);
  });
  test('intervalo de um único dia', () => {
    expect(contarDiasOperacao('2026-09-14', '2026-09-14', DIAS_OPERACAO_PADRAO, [])).toBe(1);
  });
});
