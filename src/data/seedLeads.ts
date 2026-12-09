import { AgencySettings, Lead } from '../types/crm';

function offsetIsoDate(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const DEFAULT_SETTINGS: AgencySettings = {
  companyName: 'Bora CRM',
  logoUrl: '/logo.jpg',
  teamMembers: ['Cláudio', 'Elis'],
  activeUser: 'Cláudio',
  appsScriptUrl: 'https://script.google.com/macros/s/AKfycbwh9NSDHsLAFm1liPAPT9hNKyv02lofiKW4juXsFD0I8DcBAOHI1jKWVRrmuvQQEnh5bQ/exec',
  lastSyncedAt: null,
};

export function createSeedLeads(): Lead[] {
  const now = new Date();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600 * 1000).toISOString();
  const hoursAgoLogTimestamp = (h: number) => {
    const dt = new Date(now.getTime() - h * 3600 * 1000);
    const day = String(dt.getDate()).padStart(2, '0');
    const month = String(dt.getMonth() + 1).padStart(2, '0');
    const year = dt.getFullYear();
    const hours = String(dt.getHours()).padStart(2, '0');
    const minutes = String(dt.getMinutes()).padStart(2, '0');
    return `${day}/${month}/${year} ${hours}:${minutes}`;
  };

  return [
    {
      id: 'seed-lead-1',
      createdAt: hoursAgo(96),
      updatedAt: hoursAgo(12),
      owner: 'Cláudio',
      companyName: 'Clínica Odontológica Sorriso Vital',
      contactName: 'Dra. Camila Mendes',
      phone: '(11) 99482-3104',
      websiteOrSocial: '@sorrisovital.odonto',
      websiteUrl: '',
      googleBusinessUrl: 'https://maps.google.com/?q=Clinica+Sorriso+Vital',
      instagramUrl: 'https://instagram.com/sorrisovital.odonto',
      facebookUrl: '',
      otherSocialUrl: '',
      niche: 'Clínica',
      status: 'Proposta Enviada',
      callCount: 3,
      estimatedValue: 4800,
      nextFollowUp: offsetIsoDate(0),
      meetingTime: '14:00',
      meetingFormat: 'Online / Meet',
      meetingUrl: 'https://meet.google.com/bora-sorriso-vital',
      prototypeStatus: 'in_progress',
      prototypeUrl: 'https://preview.agenciabora.dev/sorriso-vital',
      prototypeChecklist: {
        auditedSiteGbp: true,
        adaptedToNiche: true,
        testedMobile: false,
      },
      contractStatus: 'awaiting_acceptance',
      notes: '10/11: Pediu proposta com agendamento online e página de implantes. Retornar hoje às 14h.',
      serviceLogs: [
        {
          id: 'seed-log-1',
          timestamp: hoursAgoLogTimestamp(12),
          author: 'Cláudio',
          contactType: 'WhatsApp',
          targetStatus: 'Proposta Enviada',
          content: 'Confirmado horário da apresentação online às 14h.',
        },
      ],
    },
    {
      id: 'seed-lead-2',
      createdAt: hoursAgo(72),
      updatedAt: hoursAgo(24),
      owner: 'Elis',
      companyName: 'Trattoria Bella Massa',
      contactName: 'Ricardo Bellini',
      phone: '(11) 98711-5520',
      websiteOrSocial: 'Site Antigo/Ruim',
      websiteUrl: 'https://bellamassa.exemplo.com.br',
      googleBusinessUrl: 'https://maps.google.com/?q=Trattoria+Bella+Massa',
      instagramUrl: 'https://instagram.com/trattoriabellamassa',
      facebookUrl: 'https://facebook.com/trattoriabellamassa',
      otherSocialUrl: '',
      niche: 'Restaurante',
      status: 'Interesse / Conversa',
      callCount: 2,
      estimatedValue: 3200,
      nextFollowUp: '',
      nextCallDate: offsetIsoDate(-1),
      notes: '08/11: Gostou da ideia de cardápio digital integrado ao WhatsApp para reservas.',
      serviceLogs: [
        {
          id: 'seed-log-2',
          timestamp: hoursAgoLogTimestamp(24),
          author: 'Elis',
          contactType: 'Ligação',
          targetStatus: 'Interesse / Conversa',
          content: 'Apresentei proposta inicial de cardápio digital integrado ao WhatsApp.',
        },
      ],
    },
    {
      id: 'seed-lead-3',
      createdAt: hoursAgo(48),
      updatedAt: hoursAgo(18),
      owner: 'Cláudio',
      companyName: 'Almeida & Costa Advocacia',
      contactName: 'Dr. Henrique Almeida',
      phone: '(21) 99204-8812',
      websiteOrSocial: 'Sem Site, Sem GBP',
      websiteUrl: '',
      googleBusinessUrl: 'https://maps.google.com/?q=Almeida+Costa+Advocacia',
      instagramUrl: '',
      facebookUrl: '',
      otherSocialUrl: 'https://linkedin.com/company/almeida-costa-advocacia',
      niche: 'Advocacia',
      status: 'Agendados',
      callCount: 1,
      estimatedValue: 4200,
      nextFollowUp: offsetIsoDate(2),
      meetingTime: '10:00',
      meetingFormat: 'WhatsApp Vídeo',
      prototypeStatus: 'pending',
      notes: 'Recepcionista passou o WhatsApp direto do sócio para enviarmos portfólio jurídico.',
      serviceLogs: [
        {
          id: 'seed-log-3',
          timestamp: hoursAgoLogTimestamp(18),
          author: 'Cláudio',
          contactType: 'WhatsApp',
          targetStatus: 'Agendados',
          content: 'Enviado portfólio jurídico e marcada chamada de vídeo.',
        },
      ],
    },
    {
      id: 'seed-lead-4',
      createdAt: hoursAgo(120),
      updatedAt: hoursAgo(6),
      owner: 'Elis',
      companyName: 'Studio Lumière Estética Avançada',
      contactName: 'Juliana Ferreira',
      phone: '(31) 99832-1190',
      websiteOrSocial: '@studiolumiere.bh',
      websiteUrl: 'https://studiolumiere.exemplo.com.br',
      googleBusinessUrl: '',
      instagramUrl: 'https://instagram.com/studiolumiere.bh',
      facebookUrl: '',
      otherSocialUrl: '',
      niche: 'Estética',
      status: 'Fechado (Ganho)',
      callCount: 4,
      estimatedValue: 5500,
      nextFollowUp: '',
      notes: 'Fechado pacote institucional + landing page para campanha de harmonização.',
      serviceLogs: [
        {
          id: 'seed-log-4',
          timestamp: hoursAgoLogTimestamp(6),
          author: 'Elis',
          contactType: 'Pessoal',
          targetStatus: 'Fechado (Ganho)',
          content: 'Contrato aprovado e alinhamento inicial concluído.',
        },
      ],
    },
    {
      id: 'seed-lead-5',
      createdAt: hoursAgo(30),
      updatedAt: hoursAgo(30),
      owner: 'Cláudio',
      companyName: 'Horizonte Imóveis Urbanos',
      contactName: 'Marcos Tavares',
      phone: '(41) 99155-7340',
      websiteOrSocial: 'horizonteimoveis.com.br (lento)',
      websiteUrl: 'https://horizonteimoveis.com.br',
      googleBusinessUrl: '',
      instagramUrl: 'https://instagram.com/horizonteimoveis',
      facebookUrl: '',
      otherSocialUrl: '',
      niche: 'Imobiliária',
      status: 'Para Prospectar',
      callCount: 0,
      estimatedValue: 6500,
      nextFollowUp: '',
      nextCallDate: offsetIsoDate(1),
      notes: 'Site atual demora 8s no mobile. Oportunidade de redesign completo com filtros rápidos.',
      serviceLogs: [],
    },
    {
      id: 'seed-lead-6',
      createdAt: hoursAgo(160),
      updatedAt: hoursAgo(50),
      owner: 'Elis',
      companyName: 'Auto Center Avenida',
      contactName: 'Carlos Eduardo',
      phone: '(11) 97640-2219',
      websiteOrSocial: 'Não possui site',
      websiteUrl: '',
      googleBusinessUrl: 'https://maps.google.com/?q=Auto+Center+Avenida',
      instagramUrl: '',
      facebookUrl: 'https://facebook.com/autocenteravenida',
      otherSocialUrl: '',
      niche: 'Comércio',
      status: 'Perdido',
      callCount: 3,
      estimatedValue: 2500,
      nextFollowUp: '',
      notes: 'Optou por manter apenas anúncios locais no momento; revisitar no próximo trimestre.',
      serviceLogs: [
        {
          id: 'seed-log-6',
          timestamp: hoursAgoLogTimestamp(50),
          author: 'Elis',
          contactType: 'Ligação',
          targetStatus: 'Perdido',
          content: 'Decidiu pausar investimentos em site neste trimestre.',
        },
      ],
    },
  ];
}
