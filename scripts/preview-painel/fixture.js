// Dados fictícios da AgroVale Insumos (contas de teste @conexia.dev), lidos
// do banco em 01/01/2027 como o admin os vê. Só para a prévia do painel.
export const AGORA = new Date('2027-01-01T22:50:00Z');

const P = { '08b7': 'Bruno', '1e1d': 'Thiago', '4aa6': 'Rodrigo', '57ae': 'Rafaela', '77bb': 'Camila', '9d71': 'Marcos', c947: 'Eduardo', cf78: 'Juliana', d40e: 'Larissa', ebc0: 'Fernanda' };
export const MEMBERS = Object.entries(P).map(([member_id, first_name]) => ({ member_id, first_name }));

const c = (name, main_culture, owner_id, last, status, next_action = null, next_action_date = null, attention_note = null) =>
  ({ name, main_culture, owner_id, owner_name: owner_id ? P[owner_id] : '', last_interaction_at: last, status, next_action, next_action_date, attention_note });

export const CONTAS = [
  c('Agrícola Horizonte do Rio Grande', 'soja e algodão', '4aa6', '2026-12-28T20:15:00Z', 'em_dia', 'Convidar para o dia de campo de fevereiro', '2027-01-11'),
  c('Agroindústria Sabor do Oeste', 'milho', 'd40e', '2026-12-30T14:18:00Z', 'em_dia', 'Levar o comparativo de produtividade da safra', '2027-01-11'),
  c('Agropecuária Três Buritis', 'algodão', '57ae', '2026-12-28T14:28:00Z', 'em_dia'),
  c('Algodoeira Chapada Sertaneja', 'algodão', null, null, 'esfriando'),
  c('Café do Mirante Azul', 'café', 'cf78', '2026-12-21T18:28:00Z', 'em_dia', 'Confirmar visita técnica de janeiro', '2027-01-21'),
  c('Campo Firme Insumos', 'soja', '57ae', '2026-12-22T18:41:00Z', 'em_dia'),
  c('Cooperativa Alvorada do Cerrado', 'soja e milho', '57ae', '2026-12-29T14:25:00Z', 'em_dia', 'Convidar para o dia de campo de fevereiro', '2027-01-21'),
  c('Cooperativa Campo Aberto do Pantanal', 'soja e pecuária', '9d71', '2026-12-29T11:02:00Z', 'em_dia', 'Levar o comparativo de produtividade da safra', '2027-01-21'),
  c('Cooperativa Colmeia do Oeste', 'soja e milho', '08b7', '2026-11-24T12:49:00Z', 'atencao'),
  c('Cooperativa Coxilha Verde', 'milho e aves', 'd40e', '2026-12-29T11:50:00Z', 'em_dia', 'Retomar a conversa sobre a safrinha', '2027-01-06'),
  c('Cooperativa Lajeado Grande', 'soja e leite', null, null, 'esfriando', null, null, 'Conta nova da região: falta definir quem assume.'),
  c('Estância Jaburu', 'algodão', 'ebc0', '2026-11-23T16:30:00Z', 'atencao', 'Enviar proposta do primeiro trimestre', '2027-01-06'),
  c('Fazenda Araucárias Altas', 'milho', '08b7', '2026-12-28T16:34:00Z', 'em_dia', 'Convidar para o dia de campo de fevereiro', '2027-01-06'),
  c('Fazenda Boa Fortuna dos Pinheirais', 'soja', null, null, 'esfriando'),
  c('Fazenda Cordilheira Vermelha', 'soja', 'ebc0', '2026-10-21T11:17:00Z', 'esfriando', 'Levar o comparativo de produtividade da safra', '2027-01-26'),
  c('Fazenda Coxilha do Trigo Dourado', 'trigo e soja', 'c947', '2026-12-28T13:33:00Z', 'em_dia'),
  c('Fazenda Lagoa da Garça Branca', 'milho', '1e1d', '2026-12-28T15:51:00Z', 'em_dia', 'Confirmar visita técnica de janeiro', '2027-01-06'),
  c('Fazenda Santa Clarinha', 'soja', '9d71', '2026-12-28T18:55:00Z', 'em_dia', 'Confirmar visita técnica de janeiro', '2027-01-26'),
  c('Fazenda Seriema Dourada', 'soja', '57ae', '2026-12-28T12:39:00Z', 'em_dia', 'Levar o comparativo de produtividade da safra', '2027-01-06'),
  c('Fazenda Varjão do Paranaíba', 'café e milho', '77bb', '2026-12-17T11:29:00Z', 'em_dia'),
  c('Granja Erva-Mate do Alto Uruguai', 'soja', 'c947', '2026-12-28T12:11:00Z', 'em_dia', 'Convidar para o dia de campo de fevereiro', '2027-01-26'),
  c('Grupo Agrícola Vereda Alta', 'soja', '1e1d', '2026-11-13T15:02:00Z', 'atencao'),
  c('Grupo Ribeirão das Antas', 'soja', 'cf78', '2026-12-28T13:35:00Z', 'em_dia', 'Enviar proposta do primeiro trimestre', '2027-01-26'),
  c('Rota do Grão Agrícola', 'soja e milho', 'ebc0', '2026-10-27T15:39:00Z', 'esfriando', null, null, 'Pedido da safrinha em jogo: retomar a conversa com o comprador antes de 15/01.'),
  c('Sementes Querência Nova', 'soja', 'c947', '2026-12-22T13:47:00Z', 'em_dia', 'Enviar proposta do primeiro trimestre', '2027-01-21'),
  c('Terra Roxa Viva Insumos', 'soja e café', 'cf78', '2026-12-29T13:48:00Z', 'em_dia', 'Retomar a conversa sobre a safrinha', '2027-01-11'),
  c('Triângulo Forte Insumos', 'soja e milho', '77bb', '2026-12-22T15:38:00Z', 'em_dia', 'Levar o comparativo de produtividade da safra', '2027-01-06'),
  c('Usina Boa Ventania', 'cana', '1e1d', '2026-12-29T13:35:00Z', 'em_dia', 'Retomar a conversa sobre a safrinha', '2027-01-21'),
];

export const ATIVIDADE = [
  ['08b7', 1, '2026-12-28'], ['1e1d', 4, '2026-12-30'], ['4aa6', 2, '2026-12-28'], ['57ae', 4, '2026-12-29'], ['77bb', 0, '2026-12-22'],
  ['9d71', 2, '2026-12-29'], ['c947', 3, '2026-12-28'], ['cf78', 3, '2026-12-29'], ['d40e', 3, '2026-12-30'], ['ebc0', 0, '2026-12-07'],
].map(([member_id, interactions_7d, last_activity_on]) => ({ member_id, interactions_7d, last_activity_on }));

const W = [
  ['2026-10-16', 19, 18, 1, 8, 20], ['2026-10-23', 19, 18, 1, 9, 24], ['2026-10-30', 19, 18, 1, 7, 15], ['2026-11-06', 25, 23, 2, 8, 24],
  ['2026-11-13', 25, 23, 2, 8, 21], ['2026-11-20', 25, 22, 2, 8, 19], ['2026-11-27', 25, 21, 2, 9, 28], ['2026-12-04', 28, 22, 4, 9, 23],
  ['2026-12-11', 28, 23, 3, 9, 26], ['2026-12-18', 28, 22, 3, 9, 30], ['2026-12-25', 28, 20, 4, 8, 23], ['2027-01-01', 28, 20, 5, 8, 22],
];
const D = [["1e1d","2026-12-05",1],["cf78","2026-12-05",3],["ebc0","2026-12-07",1],["d40e","2026-12-07",1],["c947","2026-12-07",1],["4aa6","2026-12-07",1],["cf78","2026-12-07",1],["57ae","2026-12-07",7],["c947","2026-12-08",1],["c947","2026-12-09",1],["77bb","2026-12-09",1],["9d71","2026-12-09",1],["c947","2026-12-10",1],["4aa6","2026-12-10",1],["d40e","2026-12-10",1],["cf78","2026-12-10",1],["57ae","2026-12-10",1],["cf78","2026-12-11",1],["d40e","2026-12-12",1],["57ae","2026-12-12",1],["9d71","2026-12-12",2],["08b7","2026-12-14",1],["4aa6","2026-12-14",1],["cf78","2026-12-14",3],["1e1d","2026-12-14",3],["57ae","2026-12-14",2],["d40e","2026-12-14",1],["77bb","2026-12-14",1],["57ae","2026-12-15",1],["c947","2026-12-15",1],["d40e","2026-12-16",1],["57ae","2026-12-16",1],["9d71","2026-12-17",1],["c947","2026-12-17",3],["77bb","2026-12-17",1],["4aa6","2026-12-18",1],["57ae","2026-12-18",2],["cf78","2026-12-18",2],["77bb","2026-12-19",1],["cf78","2026-12-19",1],["57ae","2026-12-19",1],["9d71","2026-12-21",2],["4aa6","2026-12-21",1],["cf78","2026-12-21",1],["d40e","2026-12-21",1],["1e1d","2026-12-21",2],["57ae","2026-12-21",1],["cf78","2026-12-22",2],["57ae","2026-12-22",3],["77bb","2026-12-22",1],["c947","2026-12-22",2],["d40e","2026-12-23",2],["cf78","2026-12-23",1],["57ae","2026-12-23",1],["d40e","2026-12-28",1],["08b7","2026-12-28",1],["9d71","2026-12-28",1],["57ae","2026-12-28",2],["cf78","2026-12-28",2],["c947","2026-12-28",3],["1e1d","2026-12-28",2],["4aa6","2026-12-28",2],["d40e","2026-12-29",1],["1e1d","2026-12-29",1],["9d71","2026-12-29",1],["cf78","2026-12-29",1],["57ae","2026-12-29",2],["d40e","2026-12-30",1],["1e1d","2026-12-30",1]];

export const SERIES = {
  people: 10,
  weeks: W.map(([week_end, accounts, covered, cooling, active_people, interactions]) => ({ week_end, accounts, covered, cooling, active_people, interactions })),
  daily: D.map(([member_id, day, n]) => ({ member_id, day, n })),
};
