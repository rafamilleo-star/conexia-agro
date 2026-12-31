// Carteira e rotina fictícias da AgroVale Insumos (empresa de teste da CONÉXIA).
// Todos os nomes de pessoas, fazendas, revendas e cooperativas são inventados.

export const ORG = 'f9cd1e01-8c27-44a5-b8cf-a16709ca30b6';

export const U = {
  rafaela: '57aea11b-0ae2-4950-89ce-7520742b210c',
  thiago: '1e1d7a27-ec69-4b77-82d1-10641033d733',
  fernanda: 'ebc04c2a-374d-4430-b568-3baf6fb8608a',
  rodrigo: '4aa6dc49-fb2b-4b30-b811-0ec7a8e0267a',
  marcos: '9d7166a2-c3a8-4aab-bc26-00c7639014de',
  camila: '77bb13b2-0c20-4350-9fc5-5daf00922b8d',
  bruno: '08b78699-e79b-41b9-a961-c81755754ee4',
  juliana: 'cf78b13a-051f-486a-bc9e-31456913a12c',
  larissa: 'd40ee3b4-8b63-460d-9a04-3312332a401e',
  eduardo: 'c9479f40-d9ef-46b7-ac78-1b5fb10f93b2',
};

// Hierarquia: dois gestores respondendo ao admin.
export const GESTORES = ['marcos', 'camila'];
export const REPORTS = {
  rafaela: 'marcos', thiago: 'marcos', fernanda: 'marcos', rodrigo: 'marcos',
  bruno: 'camila', juliana: 'camila', larissa: 'camila', eduardo: 'camila',
};

// Ritmo de cada pessoa: fator de intensidade por fase (out-meados nov / meados nov-dez),
// taxa de "dando" (giving) e de conteúdo pessoal, antes e depois.
export const PERFIL = {
  rafaela: { antes: 0.7, depois: 1.7, giving: [0.30, 0.50], personal: [0.30, 0.45], valor: 0.55 },
  thiago: { antes: 0.85, depois: 1.4, giving: [0.30, 0.35], personal: [0.30, 0.40], valor: 0.45 },
  fernanda: { antes: 1.4, depois: 0.5, giving: [0.35, 0.15], personal: [0.40, 0.20], valor: 0.35, para: '2026-12-11' },
  rodrigo: { antes: 0, depois: 1.0, giving: [0.30, 0.30], personal: [0.30, 0.30], valor: 0.30, desde: '2026-12-07' },
  marcos: { antes: 0.8, depois: 1.25, giving: [0.35, 0.40], personal: [0.25, 0.30], valor: 0.50 },
  camila: { antes: 0.9, depois: 1.15, giving: [0.30, 0.34], personal: [0.30, 0.34], valor: 0.40, rajadas: true },
  bruno: { antes: 1.3, depois: 0.5, giving: [0.20, 0.15], personal: [0.15, 0.10], valor: 0.30 },
  juliana: { antes: 0.8, depois: 1.4, giving: [0.35, 0.60], personal: [0.35, 0.45], valor: 0.60 },
  larissa: { antes: 0.7, depois: 1.35, giving: [0.30, 0.40], personal: [0.25, 0.50], valor: 0.45 },
  eduardo: { antes: 0.5, depois: 1.6, giving: [0.25, 0.40], personal: [0.25, 0.35], valor: 0.50 },
};

// Contas da empresa. owner null = sem dono. criada = mês em que entrou na carteira.
// contatos: [nome, cargo, categoria, proximidade, frequência ideal (dias), relevância 1-10 x4, a cada N dias, ativo até]
export const CONTAS = [
  // ── Equipe do Marcos (Centro-Oeste e Bahia)
  { k: 'seriema', nome: 'Fazenda Seriema Dourada', tipo: 'fazenda', cultura: 'soja', cidade: 'Sorriso', uf: 'MT', dono: 'rafaela', criada: '2026-08-03',
    contatos: [['Valdomiro Taschetto', 'Produtor e sócio', 'aliado', 4, 15, [8, 8, 6, 8], 9], ['Lucimar Taschetto', 'Gerente administrativa', 'ponte', 3, 30, [6, 6, 7, 6], 18]] },
  { k: 'buritis', nome: 'Agropecuária Três Buritis', tipo: 'fazenda', cultura: 'algodão', cidade: 'Sorriso', uf: 'MT', dono: 'rafaela', criada: '2026-08-03',
    contatos: [['Edenilson Brustolin', 'Gerente agrícola', 'potencial', 3, 21, [7, 8, 6, 9], 12]] },
  { k: 'alvorada', nome: 'Cooperativa Alvorada do Cerrado', tipo: 'cooperativa', cultura: 'soja e milho', cidade: 'Lucas do Rio Verde', uf: 'MT', dono: 'rafaela', criada: '2026-08-03',
    contatos: [['Marisa Dall’Agnol', 'Gerente de compras', 'aliado', 4, 15, [9, 9, 8, 9], 8], ['Jairo Spessatto', 'Agrônomo da cooperativa', 'mentor', 4, 30, [8, 6, 9, 7], 16]] },
  { k: 'campofirme', nome: 'Campo Firme Insumos', tipo: 'revenda', cultura: 'soja', cidade: 'Sinop', uf: 'MT', dono: 'rafaela', criada: '2026-11-04',
    contatos: [['Reinaldo Pozzobon', 'Dono da revenda', 'potencial', 2, 30, [7, 9, 7, 8], 14]] },
  { k: 'garca', nome: 'Fazenda Lagoa da Garça Branca', tipo: 'fazenda', cultura: 'milho', cidade: 'Rio Verde', uf: 'GO', dono: 'thiago', criada: '2026-08-03',
    contatos: [['Hermínio Ghisleni', 'Produtor', 'aliado', 4, 21, [7, 7, 6, 7], 10], ['Clarice Ghisleni', 'Responsável financeira', 'ponte', 3, 45, [5, 6, 6, 6], 25]] },
  { k: 'veredaalta', nome: 'Grupo Agrícola Vereda Alta', tipo: 'fazenda', cultura: 'soja', cidade: 'Jataí', uf: 'GO', dono: 'thiago', criada: '2026-08-03',
    contatos: [['Anselmo Rigotti', 'Diretor agrícola', 'potencial', 3, 30, [8, 9, 7, 8], 12, '2026-11-20']] },
  { k: 'ventania', nome: 'Usina Boa Ventania', tipo: 'industria', cultura: 'cana', cidade: 'Quirinópolis', uf: 'GO', dono: 'thiago', criada: '2026-11-04',
    contatos: [['Graziela Fontanive', 'Coordenadora de compras agrícolas', 'aliado', 3, 30, [7, 8, 6, 7], 14]] },
  { k: 'cordilheira', nome: 'Fazenda Cordilheira Vermelha', tipo: 'fazenda', cultura: 'soja', cidade: 'Campo Verde', uf: 'MT', dono: 'fernanda', criada: '2026-08-03',
    contatos: [['Olímpio Zanatta', 'Produtor', 'aliado', 4, 21, [8, 8, 7, 8], 9, '2026-10-24']] },
  { k: 'rotadograo', nome: 'Rota do Grão Agrícola', tipo: 'revenda', cultura: 'soja e milho', cidade: 'Primavera do Leste', uf: 'MT', dono: 'fernanda', criada: '2026-08-03',
    atencao: ['2026-12-29', 'Pedido da safrinha em jogo: retomar a conversa com o comprador antes de 15/01.'],
    contatos: [['Ivanir Lazzarotto', 'Comprador', 'potencial', 3, 21, [7, 9, 6, 9], 10, '2026-10-28']] },
  { k: 'jaburu', nome: 'Estância Jaburu', tipo: 'fazenda', cultura: 'algodão', cidade: 'Campo Verde', uf: 'MT', dono: 'fernanda', criada: '2026-08-03',
    contatos: [['Dirceu Fachinello', 'Gerente de fazenda', 'ponte', 3, 30, [6, 7, 6, 6], 11, '2026-11-24']] },
  { k: 'horizonte', nome: 'Agrícola Horizonte do Rio Grande', tipo: 'fazenda', cultura: 'soja e algodão', cidade: 'Luís Eduardo Magalhães', uf: 'BA', dono: 'rodrigo', criada: '2026-12-02',
    contatos: [['Severino Bortolanza', 'Gerente agrícola', 'potencial', 2, 21, [7, 8, 7, 8], 6]] },
  { k: 'campoaberto', nome: 'Cooperativa Campo Aberto do Pantanal', tipo: 'cooperativa', cultura: 'soja e pecuária', cidade: 'Campo Grande', uf: 'MS', dono: 'marcos', criada: '2026-08-03',
    contatos: [['Teodoro Krindges', 'Presidente da cooperativa', 'mentor', 4, 30, [9, 8, 9, 7], 13], ['Nadir Mallmann', 'Gerente técnica', 'aliado', 3, 21, [7, 7, 7, 7], 15]] },
  { k: 'clarinha', nome: 'Fazenda Santa Clarinha', tipo: 'fazenda', cultura: 'soja', cidade: 'Dourados', uf: 'MS', dono: 'marcos', criada: '2026-11-04',
    contatos: [['Ernesto Sbardelotto', 'Produtor', 'aliado', 3, 30, [7, 7, 6, 7], 17]] },
  // ── Equipe da Camila (Sul e Sudeste)
  { k: 'colmeia', nome: 'Cooperativa Colmeia do Oeste', tipo: 'cooperativa', cultura: 'soja e milho', cidade: 'Cascavel', uf: 'PR', dono: 'bruno', criada: '2026-08-03',
    contatos: [['Adelir Wonsoski', 'Gerente técnico', 'aliado', 3, 21, [8, 8, 7, 8], 9, '2026-11-30']] },
  { k: 'araucarias', nome: 'Fazenda Araucárias Altas', tipo: 'fazenda', cultura: 'milho', cidade: 'Toledo', uf: 'PR', dono: 'bruno', criada: '2026-08-03',
    contatos: [['Belmiro Stedile', 'Produtor', 'ponte', 3, 30, [6, 7, 6, 6], 9]] },
  { k: 'terraroxa', nome: 'Terra Roxa Viva Insumos', tipo: 'revenda', cultura: 'soja e café', cidade: 'Londrina', uf: 'PR', dono: 'juliana', criada: '2026-08-03',
    contatos: [['Mauro Kuzniewski', 'Sócio-gerente', 'aliado', 4, 15, [8, 9, 8, 8], 8], ['Elaine Kuzniewski', 'Compras', 'ponte', 3, 30, [6, 7, 6, 7], 16]] },
  { k: 'mirante', nome: 'Café do Mirante Azul', tipo: 'fazenda', cultura: 'café', cidade: 'Cornélio Procópio', uf: 'PR', dono: 'juliana', criada: '2026-08-03',
    contatos: [['Otacílio Baptistella', 'Cafeicultor', 'mentor', 4, 21, [8, 7, 9, 7], 11]] },
  { k: 'antas', nome: 'Grupo Ribeirão das Antas', tipo: 'fazenda', cultura: 'soja', cidade: 'Bandeirantes', uf: 'PR', dono: 'juliana', criada: '2026-11-04',
    contatos: [['Ronaldo Pegoraro', 'Diretor', 'potencial', 3, 30, [8, 9, 7, 8], 12]] },
  { k: 'coxilhaverde', nome: 'Cooperativa Coxilha Verde', tipo: 'cooperativa', cultura: 'milho e aves', cidade: 'Chapecó', uf: 'SC', dono: 'larissa', criada: '2026-08-03',
    contatos: [['Neiva Folador', 'Gerente de fomento', 'aliado', 4, 21, [8, 8, 8, 7], 10], ['Gilmar Tonial', 'Técnico de campo', 'ponte', 3, 30, [6, 6, 7, 6], 15]] },
  { k: 'sabor', nome: 'Agroindústria Sabor do Oeste', tipo: 'industria', cultura: 'milho', cidade: 'Concórdia', uf: 'SC', dono: 'larissa', criada: '2026-11-04',
    contatos: [['Jucelino Dametto', 'Comprador de grãos', 'potencial', 3, 30, [7, 8, 6, 7], 14]] },
  { k: 'trigodourado', nome: 'Fazenda Coxilha do Trigo Dourado', tipo: 'fazenda', cultura: 'trigo e soja', cidade: 'Passo Fundo', uf: 'RS', dono: 'eduardo', criada: '2026-08-03',
    contatos: [['Arlindo Tumelero', 'Produtor', 'aliado', 4, 21, [8, 7, 7, 8], 9]] },
  { k: 'querencia', nome: 'Sementes Querência Nova', tipo: 'revenda', cultura: 'soja', cidade: 'Carazinho', uf: 'RS', dono: 'eduardo', criada: '2026-08-03',
    contatos: [['Lorena Bianchetto', 'Gerente comercial', 'potencial', 3, 30, [7, 9, 7, 8], 12]] },
  { k: 'erva', nome: 'Granja Erva-Mate do Alto Uruguai', tipo: 'produtor', cultura: 'soja', cidade: 'Erechim', uf: 'RS', dono: 'eduardo', criada: '2026-12-02',
    contatos: [['Sidnei Grando', 'Produtor', 'potencial', 2, 30, [6, 7, 6, 7], 10]] },
  { k: 'varjao', nome: 'Fazenda Varjão do Paranaíba', tipo: 'fazenda', cultura: 'café e milho', cidade: 'Monte Carmelo', uf: 'MG', dono: 'camila', criada: '2026-08-03',
    contatos: [['Wanderley Menegatti', 'Produtor', 'aliado', 3, 30, [7, 7, 6, 7], 14]] },
  { k: 'triangulo', nome: 'Triângulo Forte Insumos', tipo: 'revenda', cultura: 'soja e milho', cidade: 'Uberaba', uf: 'MG', dono: 'camila', criada: '2026-08-03',
    contatos: [['Débora Castellan', 'Sócia', 'ponte', 3, 30, [7, 8, 7, 7], 16]] },
  // ── Sem dono (pré-cadastradas pelo admin ou de quem saiu)
  { k: 'pinheirais', nome: 'Fazenda Boa Fortuna dos Pinheirais', tipo: 'fazenda', cultura: 'soja', cidade: 'Ponta Grossa', uf: 'PR', dono: null, criada: '2026-08-03', contatos: [] },
  { k: 'lajeado', nome: 'Cooperativa Lajeado Grande', tipo: 'cooperativa', cultura: 'soja e leite', cidade: 'Frederico Westphalen', uf: 'RS', dono: null, criada: '2026-11-04',
    atencao: ['2026-12-22', 'Conta nova da região: falta definir quem assume.'], contatos: [] },
  { k: 'chapada', nome: 'Algodoeira Chapada Sertaneja', tipo: 'industria', cultura: 'algodão', cidade: 'Barreiras', uf: 'BA', dono: null, criada: '2026-12-02', contatos: [] },
];

// Contatos pessoais (fora da carteira da empresa), para a rede de cada um não ficar só de contas.
export const PESSOAIS = {
  rafaela: [['Simone Coradini', 'Consultora agronômica', 'mentor', 4, 30, [8, 6, 8, 6], 20]],
  thiago: [['Paulo Strapasson', 'Pesquisador de milho', 'mentor', 3, 45, [7, 5, 8, 6], 24]],
  fernanda: [['Rosângela Piovesan', 'Colega de faculdade, hoje em trading', 'ponte', 3, 45, [6, 6, 7, 6], 30, '2026-11-10'], ['Eliane Chiarello', 'Colega dos tempos de cooperativa', 'ponte', 4, 21, [6, 5, 6, 6], 5, '2026-12-11']],
  rodrigo: [['Joel Tremea', 'Ex-colega de revenda', 'ponte', 3, 30, [5, 6, 6, 6], 9]],
  marcos: [['Gerson Bonamigo', 'Consultor de mercado', 'mentor', 4, 30, [8, 7, 8, 7], 16]],
  camila: [['Fátima Bergamaschi', 'Engenheira agrônoma independente', 'ponte', 3, 30, [7, 6, 7, 6], 14]],
  bruno: [['Ademar Pelizzari', 'Técnico da assistência', 'ponte', 2, 45, [5, 5, 5, 5], 21, '2026-11-15']],
  juliana: [['Vera Lúcia Scopel', 'Líder do grupo de mulheres do café', 'mentor', 4, 21, [9, 6, 9, 7], 10], ['Cláudio Rossetto', 'Produtor amigo da família', 'ponte', 4, 30, [7, 6, 8, 6], 15]],
  larissa: [['Ivete Zanella', 'Jornalista do agro regional', 'ponte', 3, 30, [8, 5, 8, 6], 13]],
  eduardo: [['Nelson Sartori', 'Professor da faculdade de agronomia', 'mentor', 3, 45, [7, 5, 8, 6], 18]],
};

// Plano de 4 semanas (data do último diagnóstico e passos feitos por semana).
export const PLANO = {
  rafaela: { diag: '2026-10-26', passos: { 1: 4, 2: 3, 3: 3, 4: 3 }, metas: [1, 2, 3, 4] },
  thiago: { diag: '2026-11-23', passos: { 1: 4, 2: 3, 3: 1 }, metas: [1, 2] },
  rodrigo: { diag: '2026-12-14', passos: { 1: 4, 2: 2, 3: 1 }, metas: [1] },
  bruno: { diag: '2026-12-10', passos: { 1: 1 }, metas: [] },
  juliana: { diag: '2026-11-02', passos: { 1: 4, 2: 3, 3: 3, 4: 2 }, metas: [1, 2, 3] },
  larissa: { diag: '2026-12-01', passos: { 1: 4, 2: 3, 3: 2 }, metas: [1, 2] },
  eduardo: { diag: '2026-12-05', passos: { 1: 4, 2: 3, 3: 2 }, metas: [1, 2] },
};

export const ENTRADA = { rodrigo: '2026-12-01' };

export const PAUTAS = [
  { gestor: 'marcos', pessoa: 'fernanda', data: '2027-01-06', status: 'aberta',
    pontos: ['Retomar a Rota do Grão antes da safrinha', 'O que travou o ritmo de visitas em dezembro', 'Combinar duas visitas por semana em janeiro'],
    pontoPessoa: 'Quero ajuda para reabrir a conversa com o Olímpio, da Cordilheira Vermelha.', combinados: null, criada: '2026-12-29T13:10:00Z' },
  { gestor: 'marcos', pessoa: 'rafaela', data: '2026-12-15', status: 'concluida',
    pontos: ['Como a Cooperativa Alvorada fechou o ano', 'Abrir a Campo Firme Insumos em janeiro'],
    pontoPessoa: 'Levar o caso da Alvorada para a reunião de equipe.',
    combinados: 'Rafaela apresenta o caso da Cooperativa Alvorada na reunião de janeiro. A meta de cobertura dela sobe para 90%.', criada: '2026-12-11T14:00:00Z' },
  { gestor: 'camila', pessoa: 'bruno', data: '2027-01-07', status: 'aberta',
    pontos: ['A presença no campo caiu nas últimas semanas', 'Quais contas da Colmeia do Oeste pedem visita', 'Como posso ajudar na agenda de janeiro'],
    pontoPessoa: null, combinados: null, criada: '2026-12-30T12:20:00Z' },
  { gestor: 'camila', pessoa: 'eduardo', data: '2026-12-18', status: 'concluida',
    pontos: ['O que funcionou na retomada de dezembro', 'Próximo passo com a Sementes Querência Nova'],
    pontoPessoa: 'Quero acompanhar a Camila numa visita ao Triângulo Forte.',
    combinados: 'Eduardo mantém uma visita por semana à Coxilha do Trigo Dourado até o plantio. Camila leva o Eduardo à Triângulo Forte em fevereiro.', criada: '2026-12-16T15:30:00Z' },
];

export const RECONHECIMENTOS = [
  { de: 'marcos', para: 'rafaela', dim: 'reciprocidade_ativa', quando: '2026-12-22T16:40:00Z',
    msg: 'Rafaela, o jeito como você manteve a Cooperativa Alvorada por perto em dezembro fez diferença no fechamento do ano. Obrigado.' },
  { de: 'camila', para: 'juliana', dim: 'confianca_autentica', quando: '2026-12-19T18:05:00Z',
    msg: 'Juliana, as apresentações que você fez entre produtores do norte do Paraná abriram portas para a equipe toda.' },
  { de: 'camila', para: 'eduardo', dim: 'presenca_mercado', quando: '2026-12-29T19:15:00Z',
    msg: 'Eduardo, dezembro foi o seu mês de maior presença no campo. Dá para ver o resultado na Coxilha do Trigo Dourado.' },
];

export const FOCOS = [
  { gestor: 'marcos', semana: '2026-12-28', dim: 'presenca_mercado', msg: 'Antes da safrinha, uma visita ou ligação para cada conta que está esfriando.', cumpriram: ['rafaela', 'thiago'] },
  { gestor: 'marcos', semana: '2027-01-04', dim: 'presenca_mercado', msg: 'Antes da safrinha, uma visita ou ligação para cada conta que está esfriando.', cumpriram: [] },
  { gestor: 'camila', semana: '2026-12-28', dim: 'escuta_relacional', msg: 'Na próxima conversa, registre algo pessoal que o produtor contar.', cumpriram: ['juliana', 'larissa', 'eduardo'] },
  { gestor: 'camila', semana: '2027-01-04', dim: 'escuta_relacional', msg: 'Na próxima conversa, registre algo pessoal que o produtor contar.', cumpriram: [] },
];

export const METAS = {
  rafaela: 90, thiago: 80, fernanda: 80, rodrigo: 60,
  bruno: 70, juliana: 80, larissa: 80, eduardo: 80,
};
