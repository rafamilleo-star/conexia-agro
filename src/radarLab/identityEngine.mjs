// CONEXIA Radar — evidence-based identity resolution, privacy-first.
// Inputs are user-provided, consented or permitted public profile records. No scraping.
const norm = v => String(v ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
const words = v => new Set(norm(v).split(/[^a-z0-9]+/).filter(x=>x.length>=2));
const overlap = (a,b) => {
  const A=words(a), B=words(b);
  if (!A.size || !B.size) return 0;
  let shared=0; for (const x of A) if(B.has(x))shared++;
  return shared / Math.max(A.size,B.size);
};
const safeUrl = value => {
  try { const u=new URL(String(value));if(u.protocol!=='https:' && u.protocol!=='http:')return null;
    const h=u.hostname.toLowerCase().replace(/^www\./,'');
    if(!h || h==='localhost'|| h.endsWith('.local') || /^(\d{1,3}\.){3}\d{1,3}$/.test(h))return null;
    return {host:h,path:u.pathname.replace(/\/$/,'').toLowerCase()};
  } catch {return null;}
};
const SIGNALS = Object.freeze({
  exactProfile:{weight:48,reason:'Mesmo endereço de perfil cadastrado'},
  exactHandle:{weight:30,reason:'Mesmo identificador social na mesma plataforma'},
  fullName:{weight:17,reason:'Nome completo consistente'},
  partialName:{weight:7,reason:'Parte do nome consistente'},
  company:{weight:12,reason:'Empresa compatível'},
  role:{weight:6,reason:'Cargo compatível'},
  city:{weight:5,reason:'Cidade compatível'},
  verifiedCrosslink:{weight:20,reason:'Vínculo explícito entre perfis verificado'},
  conflictProfile:{weight:-60,reason:'Conflito com perfil cadastrado na mesma plataforma'},
  conflictCompany:{weight:-12,reason:'Empresa divergente (pode estar desatualizada)'},
  conflictName:{weight:-22,reason:'Nome incompatível'},
});
export const supportedSources=['linkedin','instagram','facebook','tiktok','x','youtube','bluesky','website','news'];
const cleanSource = source => norm(source).replace(/[^a-z]/g,'');
const profileKey = p => {
  const u=safeUrl(p?.url);
  if (!u) return null;
  return `${u.host}${u.path}`;
};
const handle = p => norm(p?.handle||'').replace(/^@/,'').replace(/[^a-z0-9._-]/g,'');
const publicProfile = p => p && typeof p==='object' && supportedSources.includes(cleanSource(p.platform)) && Boolean(profileKey(p)||handle(p));
export function assessCandidate(contact,candidate) {
  if(!contact || !candidate) throw new TypeError('Contato e candidato são obrigatórios');
  const factors=[]; const add=(code,info)=>factors.push({code,impact:SIGNALS[code].weight,reason:SIGNALS[code].reason,...(info?{detail:info}:{})});
  const known=(contact.profiles||[]).filter(publicProfile);
  const proposed=(candidate.profiles||[]).filter(publicProfile);
  let exact=false, conflict=false;
  for (const p of proposed) {
    const same=known.filter(k=>cleanSource(k.platform)===cleanSource(p.platform));
    const pk=profileKey(p),ph=handle(p);
    const match=same.some(k=>(pk && profileKey(k)===pk)||(ph && handle(k)===ph));
    if(match){if(!exact){add(pk && same.some(k=>profileKey(k)===pk)?'exactProfile':'exactHandle');exact=true;}}
    else if(same.length && p.assertedSamePerson===true) { // contradictions are only assessed when candidate explicitly claims same social identity
      conflict=true; add('conflictProfile');
    }
  }
  const nameScore=overlap(contact.name,candidate.name);
  if(nameScore>=0.99 && words(contact.name).size>=2)add('fullName');
  else if(nameScore>=0.5)add('partialName');
  else if(norm(contact.name) && norm(candidate.name))add('conflictName');
  if(norm(contact.company) && norm(candidate.company)) {
    if(overlap(contact.company,candidate.company)>=0.7)add('company');
    else add('conflictCompany');
  }
  if(overlap(contact.role,candidate.role)>=0.7 && norm(contact.role))add('role');
  if(norm(contact.city) && norm(contact.city)===norm(candidate.city))add('city');
  if(candidate.verifiedCrosslink===true && candidate.crosslinkEvidenceUrl && safeUrl(candidate.crosslinkEvidenceUrl))add('verifiedCrosslink');
  const score=Math.max(0,Math.min(100,Math.round(8+factors.reduce((sum,f)=>sum+f.impact,0))));
  // No auto-merge based on name, company, city or unverified manual crosslink.
  const independent= new Set(factors.filter(f=>f.impact>0 && !['fullName','partialName'].includes(f.code)).map(f=>f.code)).size;
  const decision=conflict?'conflito':score>=75 && exact && independent>=1?'possivel_correspondencia_forte':score>=45?'revisar':'insuficiente';
  return {score,decision,requiresHumanConfirmation:true,signals:factors, candidateProfiles:proposed.map(p=>({platform:p.platform,url:p.url||null,handle:p.handle||null})),rule:'Nunca mesclar automaticamente, nunca identificar apenas pelo nome.'};
}
const EVENTS={promotion:['promovido','promovida','promotion','novo cargo','new role'],job:['nova empresa','new job','joined','novo desafio','nova posicao'],recognition:['premio','premiada','premiado','award','reconhecimento'],publication:['artigo','publicou','published','entrevista','interview'],project:['novo projeto','new project','lancamento','lançamento']};
export function classifyUpdate({text='',sourceUrl='',publishedAt=null,verifiedProfile=false}={}) {
  const url=safeUrl(sourceUrl);
  if(!url) return {status:'invalid_source',eventType:null,confidence:'none',requiresReview:true};
  const t=norm(text);let eventType='other';
  for(const [type,terms] of Object.entries(EVENTS))if(terms.some(term=>t.includes(norm(term)))){eventType=type;break;}
  const validDate=publishedAt && !Number.isNaN(Date.parse(publishedAt)) ? new Date(publishedAt).toISOString():null;
  return {status:'candidate_update',eventType,confidence:verifiedProfile?'source-linked':'unverified',requiresReview:true,source:`${url.host}${url.path}`,publishedAt:validDate,
    note:'Classificação heurística; o evento não foi verificado nem vinculado a uma pessoa real.'};
}
