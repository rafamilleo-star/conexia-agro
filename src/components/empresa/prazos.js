// Datas da carteira no fuso de São Paulo, usadas pela carteira e pelo painel.
export const hojeSP = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
// Próximo passo com data já passada (a data sem hora é comparada como texto, AAAA-MM-DD).
export const passoVencido = (conta) => Boolean(conta.next_action && conta.next_action_date && String(conta.next_action_date).slice(0, 10) < hojeSP());
