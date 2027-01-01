// Gera o SQL da demonstração da AgroVale (dados fictícios, só contas de teste).
// Uso: node gen.mjs /caminho/conexia-agro  → escreve seed.sql, cleanup.sql e resumo.txt
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import * as D from './data.mjs';

const repo = process.argv[2] || path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const { computeObservedDimensions } = await import(pathToFileURL(path.join(repo, 'shared/dimensionObservation.js')).href);

const DAY = 86400000;
const uid = (s) => {
  const h = crypto.createHash('md5').update('agrovale-demo:' + s).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const q = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
function rng(seed) {
  let a = [...seed].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7);
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const INICIO = new Date('2026-08-24T12:00:00Z');
const RAMPA = new Date('2026-10-12T12:00:00Z');
const FIM = new Date('2026-12-30T22:00:00Z');
const VIRADA = new Date('2026-11-16T00:00:00Z');
const feriado = (d) => { const s = d.toISOString().slice(0, 10); return s >= '2026-12-24' && s <= '2026-12-27' || ['2026-09-07', '2026-10-12', '2026-11-02', '2026-11-15', '2026-11-20'].includes(s); };

// ── Textos (fictícios) ─────────────────────────────────────────────────
const NEG = {
  reuniao: ['Reunião na sede para revisar o plano de compras da safrinha.', 'Visita à propriedade: andamos as áreas de {cultura} e alinhamos o manejo de janeiro.', 'Reunião com a equipe técnica sobre o resultado das áreas de teste.', 'Apresentei o programa de fidelidade da AgroVale para 2027.', 'Revisamos juntos o calendário de entregas do primeiro trimestre.'],
  ligacao: ['Ligação para alinhar prazo de entrega do pedido.', 'Conversa rápida sobre preço e condição de pagamento para a safrinha.', 'Liguei para saber como está a lavoura depois das chuvas.', 'Retorno sobre a cotação enviada semana passada.'],
  mensagem: ['Mandei o comparativo das áreas de teste da região.', 'Troca de mensagens sobre a data da próxima visita.', 'Confirmou recebimento do material técnico.', 'Combinamos uma visita para a primeira quinzena de janeiro.'],
  evento: ['Encontro no dia de campo da cooperativa.', 'Conversamos no evento de encerramento da safra da revenda.'],
  email: ['Enviei a proposta revisada com o volume do primeiro trimestre.'],
};
const DANDO = ['Indiquei um consultor de solo que ajudou no problema da área nova.', 'Apresentei um produtor vizinho que quer trocar experiência sobre plantio direto.', 'Mandei um estudo sobre manejo de {cultura} que ele tinha comentado.', 'Ajudei a encontrar transporte para escoar o milho no fim do mês.', 'Levei o resultado do ensaio regional, sem pauta comercial.'];
const PEDINDO = ['Pedi indicação de outros produtores da região para visitar.', 'Pedi retorno sobre a proposta antes do fim do mês.', 'Pedi para apresentar a AgroVale ao sócio da fazenda.'];
const PESSOAL = ['Contou que a filha passou no vestibular de agronomia; mandei os parabéns.', 'Comentou da viagem com a família para a praia em janeiro.', 'Falou do neto que nasceu em dezembro; registrei para lembrar na próxima visita.', 'Conversamos sobre o time dele, que subiu de divisão.', 'Contou que está reformando a casa da sede; perguntei como está a obra.', 'Disse que o pai se recupera bem da cirurgia.'];

function textoDe(r, tipo, valor, pessoal, cultura) {
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  let t;
  if (pessoal) t = pick(PESSOAL);
  else if (valor === 'giving') t = pick(DANDO);
  else if (valor === 'asking') t = pick(PEDINDO);
  else t = pick(NEG[tipo] || NEG.reuniao);
  return t.replace('{cultura}', cultura || 'soja');
}

// ── Montagem ───────────────────────────────────────────────────────────
const contatos = [];
const interacoes = [];
const contas = [];

for (const c of D.CONTAS) {
  const id = uid('conta:' + c.k);
  contas.push({ ...c, id, owner: c.dono ? D.U[c.dono] : null });
  c.contatos.forEach((ct, i) => contatos.push({ conta: id, contaObj: c, pessoa: c.dono, def: ct, id: uid(`contato:${c.k}:${i}`) }));
}
for (const [p, lista] of Object.entries(D.PESSOAIS)) lista.forEach((ct, i) => contatos.push({ conta: null, contaObj: null, pessoa: p, def: ct, id: uid(`pessoal:${p}:${i}`) }));

const tipos = ['reuniao', 'ligacao', 'mensagem', 'mensagem', 'ligacao', 'reuniao', 'evento', 'email'];
for (const ct of contatos) {
  const [nome, cargo, cat, prox, freq, rel, cada, ate] = ct.def;
  const perfil = D.PERFIL[ct.pessoa];
  const r = rng(ct.id);
  const inicio = perfil.desde ? new Date(perfil.desde + 'T12:00:00Z') : INICIO;
  let fim = FIM;
  if (ate) fim = new Date(Math.min(fim, new Date(ate + 'T22:00:00Z')));
  if (perfil.para) fim = new Date(Math.min(fim, new Date(perfil.para + 'T22:00:00Z')));
  let d = new Date(inicio.getTime() + Math.floor(r() * Math.min(cada, 6)) * DAY);
  const datas = [];
  while (d <= fim) {
    let dia = new Date(d);
    while (feriado(dia) || dia.getUTCDay() === 0) dia = new Date(dia.getTime() + DAY);
    if (dia <= fim) {
      dia.setUTCHours(11 + Math.floor(r() * 10), Math.floor(r() * 60), 0, 0);
      datas.push(dia);
    }
    // Rampa suave do ritmo de outubro ao de dezembro.
    const prog = Math.min(1, Math.max(0, (d - RAMPA) / (new Date('2026-12-15T12:00:00Z') - RAMPA)));
    const fator = perfil.antes + (perfil.depois - perfil.antes) * prog;
    let passo = cada / Math.max(fator, 0.05);
    if (perfil.rajadas) passo = r() < 0.5 ? passo * 0.4 : passo * 1.6;
    d = new Date(d.getTime() + Math.max(2, Math.round(passo * (0.75 + r() * 0.5))) * DAY);
  }
  ct.datas = datas;
  for (const [n, dt] of datas.entries()) {
    const depois = dt >= VIRADA;
    const g = perfil.giving[depois ? 1 : 0];
    const pr = perfil.personal[depois ? 1 : 0];
    const x = r();
    const valor = x < g ? 'giving' : x < g + 0.22 ? 'asking' : 'neutral';
    const pessoal = r() < pr;
    const tipo = tipos[Math.floor(r() * tipos.length)];
    const intent = ct.pessoa === 'bruno' && r() < 0.5 ? 'reactive' : r() < 0.7 ? 'proactive' : 'ambiguous';
    const sent = r() < 0.08 ? 'neutro' : r() < 0.25 ? 'muito_positivo' : 'positivo';
    interacoes.push({
      id: uid(`int:${ct.id}:${n}`), user: D.U[ct.pessoa], contact: ct.id, tipo,
      desc: textoDe(r, tipo, valor, pessoal, ct.contaObj?.cultura),
      sent, tags: [`_intent:${intent}`, `_value:${valor}`, `_personal:${pessoal ? 'personal' : 'business'}`],
      valor: r() < perfil.valor, compartilhada: !!ct.conta && !pessoal && r() < 0.45, at: dt,
    });
  }
}

// ── Dados antigos (setembro) para o cálculo das leituras semanais ───────
const prefixo = Object.fromEntries(Object.entries(D.U).map(([k, v]) => [v.slice(0, 8), v]));
const antigos = { contatos: [], interacoes: [] };
for (const rec of fs.readFileSync(new URL('./old.txt', import.meta.url), 'utf8').trim().split(';')) {
  const f = rec.split('|');
  if (f[0] === 'C') {
    const [inf, ger, abre, mom] = f[7].split(',').map(Number);
    antigos.contatos.push({ id: f[2], user_id: prefixo[f[1]], created_at: f[3] + 'T12:00:00Z', proximity: +f[4], ideal_frequency_days: +f[5], last_interaction_at: f[6] ? f[6] + ':00Z' : null, influencia_pessoas: inf, gera_oportunidade: ger, abre_portas: abre, momento_atual: mom });
  } else if (f[0] === 'I') {
    antigos.interacoes.push({ user_id: prefixo[f[1]], contact_id: f[2], created_at: f[3] + ':00Z', tags: f[4].split(',') });
  }
}
if (antigos.contatos.length !== 39 || antigos.interacoes.length !== 81) throw new Error(`dados antigos incompletos: ${antigos.contatos.length} contatos, ${antigos.interacoes.length} interações`);

// last_interaction dos contatos novos
const criadoContato = (ct) => {
  const primeira = ct.datas[0] || new Date('2026-12-02T12:00:00Z');
  return new Date(Math.min(primeira.getTime() - 3 * DAY, new Date((ct.contaObj?.criada || '2026-08-03') + 'T12:00:00Z').getTime() + 2 * DAY));
};

// ── Leituras semanais (mesma função do cron das segundas) ───────────────
const segundas = [];
for (let w = 45; w <= 52; w++) segundas.push({ w, at: new Date(Date.UTC(2026, 10, 9, 11, 2) + (w - 45) * 7 * DAY) });
const leituras = [];
const resumo = [];
for (const [p, id] of Object.entries(D.U)) {
  const meus = contatos.filter((c) => c.pessoa === p);
  for (const s of segundas) {
    const cts = [
      ...antigos.contatos.filter((c) => c.user_id === id),
      ...meus.map((c) => {
        const [, , , prox, freq, rel] = c.def;
        const ultima = c.datas.filter((x) => x <= s.at).pop();
        return { id: c.id, name: c.def[0], created_at: criadoContato(c).toISOString(), proximity: prox, ideal_frequency_days: freq, last_interaction_at: ultima ? ultima.toISOString() : null, influencia_pessoas: rel[0], gera_oportunidade: rel[1], abre_portas: rel[2], momento_atual: rel[3] };
      }).filter((c) => new Date(c.created_at) <= s.at),
    ];
    const its = [
      ...antigos.interacoes.filter((i) => i.user_id === id),
      ...interacoes.filter((i) => i.user === id && i.at <= s.at).map((i) => ({ contact_id: i.contact, created_at: i.at.toISOString(), tags: i.tags })),
    ];
    const obs = computeObservedDimensions(cts, its, s.at);
    leituras.push({ user: id, w: s.w, at: s.at, obs });
  }
  const dele = interacoes.filter((i) => i.user === id);
  const ult = leituras.filter((l) => l.user === id).slice(-2).map((l) => Object.entries(l.obs).map(([k, v]) => `${k.slice(0, 6)}:${v.state.slice(0, 5)}`).join(' '));
  const n7 = dele.filter((i) => i.at > new Date('2026-12-24T22:00:00Z')).length;
  resumo.push(`${p.padEnd(9)} total ${String(dele.length).padStart(3)} | out ${dele.filter((i) => i.at >= new Date('2026-10-01') && i.at < new Date('2026-11-01')).length} nov ${dele.filter((i) => i.at >= new Date('2026-11-01') && i.at < new Date('2026-12-01')).length} dez ${dele.filter((i) => i.at >= new Date('2026-12-01')).length} | 7d ${n7}\n   s51 ${ult[0]}\n   s52 ${ult[1]}`);
}
// tendência como a tela mostra
for (const s of segundas) {
  let ev = 0, tot = 0;
  for (const l of leituras.filter((x) => x.w === s.w)) for (const v of Object.values(l.obs)) { tot++; if (v.state === 'evoluindo') ev++; }
  resumo.push(`semana ${s.w}: ${Math.round(100 * ev / tot)}% evoluindo`);
}
// carteira
const agora = new Date('2026-12-31T23:00:00Z');
for (const c of contas) {
  const ids = contatos.filter((x) => x.conta === c.id).map((x) => x.id);
  const ult = interacoes.filter((i) => ids.includes(i.contact)).map((i) => i.at).sort((a, b) => b - a)[0];
  const dias = ult ? Math.round((agora - ult) / DAY) : null;
  resumo.push(`conta ${c.nome.padEnd(38)} ${String(c.dono).padEnd(9)} ${dias === null ? 'sem interação' : dias + ' dias'} ${dias === null || dias > 60 ? 'ESFRIANDO' : dias > 30 ? 'ATENÇÃO' : 'em dia'}`);
}
const vals = interacoes.filter((i) => i.at > new Date('2026-09-01'));
resumo.push(`interações novas: ${interacoes.length}, com valor ${Math.round(100 * vals.filter((i) => i.valor).length / vals.length)}%, compartilhadas ${interacoes.filter((i) => i.compartilhada).length}`);

// ── SQL ────────────────────────────────────────────────────────────────
const out = [];
const testIds = Object.values(D.U).map(q).join(', ');
out.push(`-- Demonstração AgroVale: dados fictícios, só nas 10 contas @conexia.dev e na organização AgroVale.`);
out.push(`do $$ begin if (select count(*) from public.profiles where id in (${testIds}) and email like 'orgdemo.%@conexia.dev' and organization_id = ${q(D.ORG)}) <> 10 then raise exception 'contas de teste não conferem'; end if; end $$;`);
out.push(`-- 1. Envio por WhatsApp desligado nas contas de teste (os números delas não são de ninguém da equipe).`);
out.push(`update public.profiles set whatsapp_opt_in = false, notifications_enabled = false, weekly_summary_enabled = false where id in (${testIds});`);
out.push(`-- 2. Hierarquia: Marcos e Camila como gestores.`);
for (const g of D.GESTORES) out.push(`update public.profiles set org_role = 'gestor' where id = ${q(D.U[g])};`);
for (const [p, g] of Object.entries(D.REPORTS)) out.push(`update public.profiles set org_reports_to = ${q(D.U[g])} where id = ${q(D.U[p])};`);
for (const g of D.GESTORES) out.push(`insert into public.org_membership_events (organization_id, user_id, event, detail, created_at) values (${q(D.ORG)}, ${q(D.U[g])}, 'papel', 'gestor', '2026-10-01T12:00:00Z');`);
for (const [p, dt] of Object.entries(D.ENTRADA)) out.push(`update public.profiles set org_joined_at = '${dt}T12:00:00Z' where id = ${q(D.U[p])};`);
for (const [p, pl] of Object.entries(D.PLANO)) out.push(`update public.profiles set last_assessment_at = '${pl.diag}T13:00:00Z' where id = ${q(D.U[p])};`);
out.push(`-- 3. Contas da empresa.`);
for (const c of contas) {
  out.push(`insert into public.org_accounts (id, organization_id, name, account_type, main_culture, city, state_code, owner_id, created_by, attention_requested_at, attention_note, created_at) values (${q(c.id)}, ${q(D.ORG)}, ${q(c.nome)}, ${q(c.tipo)}, ${q(c.cultura)}, ${q(c.cidade)}, ${q(c.uf)}, ${q(c.owner)}, ${q(c.owner)}, ${c.atencao ? q(c.atencao[0] + 'T14:00:00Z') : 'null'}, ${c.atencao ? q(c.atencao[1]) : 'null'}, '${c.criada}T12:00:00Z');`);
}
out.push(`-- 4. Contatos (cada um do próprio vendedor; os de conta ficam ligados à conta da empresa).`);
const acoes = ['Levar o comparativo de produtividade da safra', 'Confirmar visita técnica de janeiro', 'Enviar proposta do primeiro trimestre', 'Convidar para o dia de campo de fevereiro', 'Retomar a conversa sobre a safrinha'];
for (const [n, ct] of contatos.entries()) {
  const [nome, cargo, cat, prox, freq, rel] = ct.def;
  const ultima = ct.datas[ct.datas.length - 1] || null;
  const temAcao = n % 3 !== 2;
  const acaoData = new Date(Date.UTC(2027, 0, 6) + (n % 6) * 5 * DAY).toISOString().slice(0, 10);
  const c = ct.contaObj;
  out.push(`insert into public.contacts (id, user_id, name, company, role, category, proximity, ideal_frequency, ideal_frequency_days, status, how_met, main_culture, city, state_code, influencia_pessoas, gera_oportunidade, abre_portas, momento_atual, next_action, next_action_date, last_interaction, last_interaction_at, org_account_id, created_at) values (${q(ct.id)}, ${q(D.U[ct.pessoa])}, ${q(nome)}, ${q(c ? c.nome : null)}, ${q(cargo)}, ${q(cat)}, ${prox}, ${freq}, ${freq}, 'active', ${q(c ? 'Conta da carteira da AgroVale.' : 'Rede pessoal.')}, ${q(c ? c.cultura : null)}, ${q(c ? c.cidade : null)}, ${q(c ? c.uf : null)}, ${rel[0]}, ${rel[1]}, ${rel[2]}, ${rel[3]}, ${temAcao ? q(acoes[n % acoes.length]) : 'null'}, ${temAcao ? q(acaoData) : 'null'}, ${ultima ? q(ultima.toISOString()) : 'null'}, ${ultima ? q(ultima.toISOString()) : 'null'}, ${q(ct.conta)}, ${q(criadoContato(ct).toISOString())});`);
}
out.push(`-- 5. Interações (já com as marcas de intenção, para o classificador não reprocessar).`);
for (const i of interacoes) {
  out.push(`insert into public.interactions (id, user_id, contact_id, type, description, sentiment, tags, value_generated, shared_with_team, created_at) values (${q(i.id)}, ${q(i.user)}, ${q(i.contact)}, ${q(i.tipo)}, ${q(i.desc)}, ${q(i.sent)}, array[${i.tags.map(q).join(', ')}], ${i.valor}, ${i.compartilhada}, ${q(i.at.toISOString())});`);
}
out.push(`-- 6. Leituras semanais (semanas 45 a 52), recalculadas com a mesma função do cron.`);
out.push(`delete from public.plan_insights where insight_type = 'dimension_observation' and week between 45 and 52 and user_id in (${testIds});`);
for (const l of leituras) out.push(`insert into public.plan_insights (user_id, week, insight_type, title, description, created_at) values (${q(l.user)}, ${l.w}, 'dimension_observation', 'Observação comportamental por dimensão', ${q(JSON.stringify(l.obs))}, ${q(l.at.toISOString())});`);
out.push(`-- 7. Plano de 4 semanas.`);
for (const [p, pl] of Object.entries(D.PLANO)) {
  const base = new Date(pl.diag + 'T13:00:00Z');
  for (const [w, n] of Object.entries(pl.passos)) for (let s = 0; s < n; s++) out.push(`insert into public.plan_step_completion (user_id, phase, week, step_number, completed_at) values (${q(D.U[p])}, 1, ${w}, ${s}, ${q(new Date(base.getTime() + ((+w - 1) * 7 + 1 + s) * DAY).toISOString())});`);
  for (const w of pl.metas) out.push(`insert into public.plan_step_completion (user_id, phase, week, step_number, completed_at) values (${q(D.U[p])}, 1, ${w}, -1, ${q(new Date(base.getTime() + ((w - 1) * 7 + 5) * DAY).toISOString())});`);
}
out.push(`-- 8. Pautas de 1:1, reconhecimentos, foco da semana e metas de cobertura.`);
for (const [n, p] of D.PAUTAS.entries()) out.push(`insert into public.org_one_on_ones (id, organization_id, manager_id, member_id, scheduled_for, points, member_point, agreements, status, created_at, updated_at) values (${q(uid('pauta:' + n))}, ${q(D.ORG)}, ${q(D.U[p.gestor])}, ${q(D.U[p.pessoa])}, ${q(p.data)}, array[${p.pontos.map(q).join(', ')}], ${q(p.pontoPessoa)}, ${q(p.combinados)}, ${q(p.status)}, ${q(p.criada)}, ${q(p.criada)});`);
for (const [n, r] of D.RECONHECIMENTOS.entries()) out.push(`insert into public.org_recognitions (id, organization_id, from_id, to_id, dimension, message, seen_at, created_at) values (${q(uid('rec:' + n))}, ${q(D.ORG)}, ${q(D.U[r.de])}, ${q(D.U[r.para])}, ${q(r.dim)}, ${q(r.msg)}, ${n === 0 ? q('2026-12-23T11:00:00Z') : 'null'}, ${q(r.quando)});`);
for (const [n, f] of D.FOCOS.entries()) {
  const fid = uid('foco:' + n);
  out.push(`insert into public.org_weekly_focus (id, organization_id, manager_id, dimension, message, week_start, created_at) values (${q(fid)}, ${q(D.ORG)}, ${q(D.U[f.gestor])}, ${q(f.dim)}, ${q(f.msg)}, ${q(f.semana)}, ${q(f.semana + 'T11:30:00Z')});`);
  for (const p of f.cumpriram) out.push(`insert into public.org_focus_checkins (focus_id, user_id, created_at) values (${q(fid)}, ${q(D.U[p])}, '2026-12-30T17:00:00Z');`);
}
for (const [p, pct] of Object.entries(D.METAS)) out.push(`insert into public.org_coverage_goals (member_id, organization_id, set_by, target_pct, window_days, updated_at) values (${q(D.U[p])}, ${q(D.ORG)}, ${q(D.U[D.REPORTS[p]])}, ${pct}, 30, '2026-12-01T12:00:00Z');`);

fs.writeFileSync(new URL('./seed.sql', import.meta.url), 'begin;\n' + out.join('\n') + '\ncommit;\n');

// Limpeza: desfaz só o que este script criou.
const cl = [];
cl.push(`delete from public.org_focus_checkins where focus_id in (${D.FOCOS.map((_, n) => q(uid('foco:' + n))).join(', ')});`);
cl.push(`delete from public.org_weekly_focus where id in (${D.FOCOS.map((_, n) => q(uid('foco:' + n))).join(', ')});`);
cl.push(`delete from public.org_recognitions where id in (${D.RECONHECIMENTOS.map((_, n) => q(uid('rec:' + n))).join(', ')});`);
cl.push(`delete from public.org_one_on_ones where id in (${D.PAUTAS.map((_, n) => q(uid('pauta:' + n))).join(', ')});`);
cl.push(`delete from public.org_coverage_goals where member_id in (${testIds});`);
cl.push(`delete from public.plan_step_completion where user_id in (${testIds}) and phase = 1;`);
cl.push(`delete from public.interactions where id in (${interacoes.map((i) => q(i.id)).join(', ')});`);
cl.push(`delete from public.plan_progress where user_id in (${testIds});`);
cl.push(`delete from public.contacts where id in (${contatos.map((c) => q(c.id)).join(', ')});`);
cl.push(`delete from public.org_accounts where id in (${contas.map((c) => q(c.id)).join(', ')});`);
cl.push(`delete from public.org_membership_events where organization_id = ${q(D.ORG)} and event = 'papel' and user_id in (${testIds});`);
cl.push(`update public.profiles set org_role = 'membro', org_reports_to = null where id in (${testIds});`);
fs.writeFileSync(new URL('./cleanup.sql', import.meta.url), 'begin;\n' + cl.join('\n') + '\ncommit;\n');

fs.writeFileSync(new URL('./resumo.txt', import.meta.url), resumo.join('\n') + '\n');
console.log(resumo.join('\n'));
console.log(`\ncontas ${contas.length}, contatos ${contatos.length}, interações ${interacoes.length}, leituras ${leituras.length}, linhas SQL ${out.length}`);


// ── SQL compacto (o mesmo conteúdo de seed.sql, empacotado em JSON) ─────
{
  const users = Object.keys(D.U);
  const ui = (id) => users.indexOf(Object.keys(D.U).find((k) => D.U[k] === id));
  const descs = [...new Set(interacoes.map((i) => i.desc))];
  const TIPOS = ['reuniao', 'ligacao', 'mensagem', 'evento', 'email'];
  const SENTS = ['positivo', 'muito_positivo', 'neutro'];
  const INT = ['proactive', 'ambiguous', 'reactive'];
  const VAL = ['giving', 'asking', 'neutral'];
  const keyDe = new Map();
  D.CONTAS.forEach((c) => c.contatos.forEach((_, i) => keyDe.set(uid(`contato:${c.k}:${i}`), `contato:${c.k}:${i}`)));
  Object.entries(D.PESSOAIS).forEach(([p, l]) => l.forEach((_, i) => keyDe.set(uid(`pessoal:${p}:${i}`), `pessoal:${p}:${i}`)));
  const T0 = Date.UTC(2026, 7, 1);
  const P = {
    u: users.map((k) => D.U[k]),
    a: contas.map((c) => [c.k, c.nome, c.tipo, c.cultura, c.cidade, c.uf, c.dono ? users.indexOf(c.dono) : -1, c.criada, c.atencao ? c.atencao[0] : null, c.atencao ? c.atencao[1] : null]),
    c: contatos.map((ct, n) => {
      const [nome, cargo, cat, prox, freq, rel] = ct.def;
      const ultima = ct.datas[ct.datas.length - 1] || null;
      const temAcao = n % 3 !== 2;
      return [keyDe.get(ct.id), users.indexOf(ct.pessoa), ct.contaObj ? ct.contaObj.k : null, nome, cargo, cat, prox, freq, rel, temAcao ? acoes[n % acoes.length] : null,
        temAcao ? new Date(Date.UTC(2027, 0, 6) + (n % 6) * 5 * DAY).toISOString().slice(0, 10) : null, ultima ? ultima.toISOString() : null, criadoContato(ct).toISOString()];
    }),
    d: descs,
    i: [],
    o: leituras.map((l) => {
      const enc = (v) => {
        const e = v.evidence; const st = ['evoluindo', 'estavel', 'perdendo_intensidade', 'sem_dados'].indexOf(v.state);
        if ('currentInteractions' in e) return [st, 0, e.currentInteractions, e.previousInteractions];
        if ('currentRate' in e) return [st, 1, e.currentRate, e.previousRate];
        if ('relevantContacts' in e) return [st, 2, e.relevantContacts, 0];
        if ('currentTagged' in e) return [st, 3, e.currentTagged, e.previousTagged];
        return [st, 4, 0, 0];
      };
      return [ui(l.user), l.w, l.at.toISOString(), enc(l.obs.presenca_mercado), enc(l.obs.intencao_estrategica), enc(l.obs.confianca_autentica), enc(l.obs.escuta_relacional)];
    }),
  };
  const idxContato = new Map(contatos.map((c, n) => [c.id, n]));
  const porContato = new Map();
  for (const i of interacoes) {
    const n = porContato.get(i.contact) || 0; porContato.set(i.contact, n + 1);
    if (i.id !== uid(`int:${i.contact}:${n}`)) throw new Error('ordem das interações mudou');
    const t = i.tags.map((x) => x.split(':')[1]);
    P.i.push([idxContato.get(i.contact), n, TIPOS.indexOf(i.tipo), descs.indexOf(i.desc), SENTS.indexOf(i.sent), INT.indexOf(t[0]), VAL.indexOf(t[1]), t[2] === 'personal' ? 1 : 0, i.valor ? 1 : 0, i.compartilhada ? 1 : 0, Math.round((i.at - T0) / 60000)]);
  }
  for (const row of P.i) if (row.some((v) => v === -1)) throw new Error('índice inválido ' + row);
  const json = JSON.stringify(P).replace(/'/g, "''");
  const pequenos = out.filter((l) => /^(update public\.profiles|insert into public\.(org_membership_events|plan_step_completion|org_one_on_ones|org_recognitions|org_weekly_focus|org_focus_checkins|org_coverage_goals))/.test(l) || l.startsWith('do $$') || l.startsWith('delete from public.plan_insights'));
  const sql = `begin;
create function pg_temp.duid(text) returns uuid language sql immutable as $f$
  select (substr(h,1,8)||'-'||substr(h,9,4)||'-4'||substr(h,14,3)||'-a'||substr(h,18,3)||'-'||substr(h,21,12))::uuid from (select md5('agrovale-demo:'||$1) h) x
$f$;
create function pg_temp.dobs(j jsonb) returns jsonb language sql immutable as $f$
  select jsonb_build_object('state', (array['evoluindo','estavel','perdendo_intensidade','sem_dados'])[(j->>0)::int + 1], 'evidence',
    case (j->>1)::int when 0 then jsonb_build_object('currentInteractions', (j->>2)::int, 'previousInteractions', (j->>3)::int)
      when 1 then jsonb_build_object('currentRate', (j->2), 'previousRate', (j->3))
      when 2 then jsonb_build_object('relevantContacts', (j->>2)::int)
      when 3 then jsonb_build_object('currentTagged', (j->>2)::int, 'previousTagged', (j->>3)::int)
      else '{}'::jsonb end)
$f$;
create temp table demo_payload on commit drop as select '${json}'::jsonb as p;
${pequenos.filter((l) => !/^insert into public\.(plan_step_completion|org_one_on_ones|org_recognitions|org_weekly_focus|org_focus_checkins|org_coverage_goals)/.test(l) && !l.startsWith('delete from public.plan_insights')).join('\n')}
insert into public.org_accounts (id, organization_id, name, account_type, main_culture, city, state_code, owner_id, created_by, attention_requested_at, attention_note, created_at)
select pg_temp.duid('conta:'||(e->>0)), '${D.ORG}', e->>1, e->>2, e->>3, e->>4, e->>5, case when (e->>6)::int >= 0 then ((select p from demo_payload)->'u'->>((e->>6)::int))::uuid end,
  case when (e->>6)::int >= 0 then ((select p from demo_payload)->'u'->>((e->>6)::int))::uuid end, ((e->>8)||'T14:00:00Z')::timestamptz, e->>9, ((e->>7)||'T12:00:00Z')::timestamptz
from demo_payload, jsonb_array_elements(p->'a') e;
insert into public.contacts (id, user_id, name, company, role, category, proximity, ideal_frequency, ideal_frequency_days, status, how_met, main_culture, city, state_code, influencia_pessoas, gera_oportunidade, abre_portas, momento_atual, next_action, next_action_date, last_interaction, last_interaction_at, org_account_id, created_at)
select pg_temp.duid(e->>0), (p->'u'->>((e->>1)::int))::uuid, e->>3, a->>1, e->>4, e->>5, (e->>6)::int, (e->>7)::int, (e->>7)::int, 'active',
  case when a is null then 'Rede pessoal.' else 'Conta da carteira da AgroVale.' end, a->>3, a->>4, a->>5,
  (e->8->>0)::int, (e->8->>1)::int, (e->8->>2)::int, (e->8->>3)::int, e->>9, (e->>10)::date, (e->>11)::timestamptz, (e->>11)::timestamptz,
  case when e->>2 is null then null else pg_temp.duid('conta:'||(e->>2)) end, (e->>12)::timestamptz
from demo_payload, jsonb_array_elements(p->'c') e
left join lateral (select x from jsonb_array_elements(p->'a') x where x->>0 = e->>2) aa(a) on true;
insert into public.interactions (id, user_id, contact_id, type, description, sentiment, tags, value_generated, shared_with_team, created_at)
select pg_temp.duid('int:'||pg_temp.duid(c->>0)::text||':'||(e->>1)), (p->'u'->>((c->>1)::int))::uuid, pg_temp.duid(c->>0),
  (array['reuniao','ligacao','mensagem','evento','email'])[(e->>2)::int + 1], p->'d'->>((e->>3)::int), (array['positivo','muito_positivo','neutro'])[(e->>4)::int + 1],
  array['_intent:'||(array['proactive','ambiguous','reactive'])[(e->>5)::int + 1], '_value:'||(array['giving','asking','neutral'])[(e->>6)::int + 1], '_personal:'||case when (e->>7)::int = 1 then 'personal' else 'business' end],
  (e->>8)::int = 1, (e->>9)::int = 1, timestamptz '2026-08-01T00:00:00Z' + make_interval(mins => (e->>10)::int)
from demo_payload, jsonb_array_elements(p->'i') e, lateral (select p->'c'->((e->>0)::int)) cc(c);
${pequenos.filter((l) => l.startsWith('delete from public.plan_insights')).join('\n')}
insert into public.plan_insights (user_id, week, insight_type, title, description, created_at)
select (p->'u'->>((e->>0)::int))::uuid, (e->>1)::int, 'dimension_observation', 'Observação comportamental por dimensão',
  jsonb_build_object('presenca_mercado', pg_temp.dobs(e->3), 'ritual_consistencia', jsonb_build_object('state','sem_dados','evidence','{}'::jsonb), 'intencao_estrategica', pg_temp.dobs(e->4),
    'reciprocidade_ativa', jsonb_build_object('state','sem_dados','evidence','{}'::jsonb), 'confianca_autentica', pg_temp.dobs(e->5), 'escuta_relacional', pg_temp.dobs(e->6))::text,
  (e->>2)::timestamptz
from demo_payload, jsonb_array_elements(p->'o') e;
insert into public.plan_step_completion (user_id, phase, week, step_number, completed_at)
select v.u::uuid, 1, v.w, s, v.d::timestamptz + make_interval(days => (v.w - 1) * 7 + 1 + s) from (values ${Object.entries(D.PLANO).flatMap(([p, pl]) => Object.entries(pl.passos).map(([w, n]) => `('${D.U[p]}', '${pl.diag}T13:00:00Z', ${w}, ${n})`)).join(', ')}) v(u, d, w, n), generate_series(0, v.n - 1) s;
insert into public.plan_step_completion (user_id, phase, week, step_number, completed_at)
select v.u::uuid, 1, v.w, -1, v.d::timestamptz + make_interval(days => (v.w - 1) * 7 + 5) from (values ${Object.entries(D.PLANO).flatMap(([p, pl]) => pl.metas.map((w) => `('${D.U[p]}', '${pl.diag}T13:00:00Z', ${w})`)).join(', ')}) v(u, d, w);
${pequenos.filter((l) => /^insert into public\.(org_one_on_ones|org_recognitions|org_weekly_focus|org_focus_checkins|org_coverage_goals)/.test(l)).join('\n')}
commit;
`;
  fs.writeFileSync(new URL('./seed_compacto.sql', import.meta.url), sql);
  console.log('seed_compacto bytes', Buffer.byteLength(sql));
}
