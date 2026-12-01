import { useEffect, useState } from 'react';
import { QuoteItem, QuoteProposal } from '../types/crm';
import { formatCurrencyBRL, formatDateBR } from '../utils/crmLogic';
import {
  buildPublicProposalApprovalUrl,
  calculateSetupInstallments,
} from '../utils/proposalLogic';
import {
  BORA_BRAND_INFO,
  calculateQuoteTotals,
  formatValidityLabel,
  resolvePartnerContact,
} from '../utils/quoteLogic';

interface ProposalDocumentProps {
  quote: QuoteProposal;
  logoUrl?: string;
  companyName?: string;
}

const COLORS = {
  white: '#FFFFFF',
  pageBg: '#FFFFFF',
  surfaceSoft: '#F8FAFC',
  surfaceMuted: '#F1F5F9',
  navy: '#0F172A',
  navyLight: '#1E293B',
  blue: '#2563EB',
  blueSoft: '#EFF6FF',
  blueBorder: '#BFDBFE',
  emerald: '#10B981',
  emeraldDark: '#047857',
  emeraldSoft: '#ECFDF5',
  emeraldBorder: '#A7F3D0',
  slate700: '#334155',
  slate600: '#475569',
  slate500: '#64748B',
  slate400: '#94A3B8',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  amberSoft: '#FFFBEB',
  amberBorder: '#FDE68A',
  amberText: '#92400E',
};

function renderDeliverablesLines(text: string) {
  const lines = (text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) return null;

  return (
    <ul
      style={{
        margin: '6px 0 0 0',
        padding: 0,
        listStyle: 'none',
        display: 'flex',
        flexDirection: 'column',
        gap: '3px',
      }}
    >
      {lines.map((line, idx) => (
        <li
          key={idx}
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '6px',
            fontSize: '11px',
            lineHeight: 1.45,
            color: COLORS.slate600,
          }}
        >
          <span
            style={{
              color: COLORS.emerald,
              fontWeight: 700,
              flexShrink: 0,
              marginTop: '1px',
            }}
          >
            ✓
          </span>
          <span>{line}</span>
        </li>
      ))}
    </ul>
  );
}

function renderScopeSection(
  sectionTitle: string,
  accentColor: string,
  badgeBg: string,
  badgeColor: string,
  items: QuoteItem[],
  billingMode: 'setup' | 'monthly' | 'bonus'
) {
  if (items.length === 0) return null;

  return (
    <div style={{ marginBottom: '20px' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: `2px solid ${accentColor}`,
          paddingBottom: '6px',
          marginBottom: '10px',
        }}
      >
        <h3
          style={{
            margin: 0,
            fontSize: '12px',
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.07em',
            color: COLORS.navy,
          }}
        >
          {sectionTitle}
        </h3>
        <span
          style={{
            fontSize: '10px',
            fontWeight: 700,
            color: accentColor,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
          }}
        >
          {items.length} {items.length === 1 ? 'item' : 'itens'}
        </span>
      </div>

      <table
        style={{
          width: '100%',
          borderCollapse: 'collapse',
          border: `1px solid ${COLORS.border}`,
          borderRadius: '8px',
        }}
      >
        <thead>
          <tr style={{ backgroundColor: COLORS.surfaceMuted }}>
            <th
              style={{
                textAlign: 'left',
                padding: '8px 12px',
                fontSize: '10px',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: COLORS.slate600,
                borderBottom: `1px solid ${COLORS.border}`,
              }}
            >
              Escopo & Entregáveis
            </th>
            <th
              style={{
                textAlign: 'center',
                padding: '8px 10px',
                fontSize: '10px',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: COLORS.slate600,
                borderBottom: `1px solid ${COLORS.border}`,
                width: '52px',
              }}
            >
              Qtd
            </th>
            <th
              style={{
                textAlign: 'right',
                padding: '8px 12px',
                fontSize: '10px',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: COLORS.slate600,
                borderBottom: `1px solid ${COLORS.border}`,
                width: '132px',
              }}
            >
              Valor
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, idx) => {
            const qty = Math.max(1, Number(item.quantity) || 1);
            const unit = Math.max(0, Number(item.unitPrice) || 0);
            const lineTotal = qty * unit;
            const isLast = idx === items.length - 1;

            return (
              <tr
                key={item.id}
                style={{
                  backgroundColor: idx % 2 === 1 ? COLORS.surfaceSoft : COLORS.white,
                }}
              >
                <td
                  style={{
                    padding: '10px 12px',
                    verticalAlign: 'top',
                    borderBottom: isLast ? 'none' : `1px solid ${COLORS.border}`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {item.badge.trim() && (
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '2px 7px',
                          borderRadius: '4px',
                          backgroundColor: badgeBg,
                          color: badgeColor,
                          fontSize: '9.5px',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                        }}
                      >
                        {item.badge}
                      </span>
                    )}
                    <span
                      style={{
                        fontSize: '12.5px',
                        fontWeight: 700,
                        color: COLORS.navy,
                      }}
                    >
                      {item.title.trim() || 'Serviço Personalizado'}
                    </span>
                  </div>
                  {renderDeliverablesLines(item.deliverables)}
                </td>
                <td
                  style={{
                    padding: '10px',
                    textAlign: 'center',
                    verticalAlign: 'top',
                    fontSize: '11.5px',
                    fontWeight: 600,
                    color: COLORS.slate700,
                    borderBottom: isLast ? 'none' : `1px solid ${COLORS.border}`,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {qty}x
                </td>
                <td
                  style={{
                    padding: '10px 12px',
                    textAlign: 'right',
                    verticalAlign: 'top',
                    borderBottom: isLast ? 'none' : `1px solid ${COLORS.border}`,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {billingMode === 'bonus' ? (
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '2px 8px',
                        borderRadius: '4px',
                        backgroundColor: COLORS.emeraldSoft,
                        color: COLORS.emeraldDark,
                        fontSize: '11px',
                        fontWeight: 700,
                      }}
                    >
                      Cortesia
                    </span>
                  ) : (
                    <div>
                      <div
                        style={{
                          fontSize: '12.5px',
                          fontWeight: 700,
                          color: COLORS.navy,
                        }}
                      >
                        {formatCurrencyBRL(lineTotal)}
                        {billingMode === 'monthly' ? '/mês' : ''}
                      </div>
                      {qty > 1 && (
                        <div style={{ fontSize: '10px', color: COLORS.slate500, marginTop: '2px' }}>
                          {qty} × {formatCurrencyBRL(unit)}
                        </div>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function ProposalDocument({ quote, logoUrl }: ProposalDocumentProps) {
  const [logoFailed, setLogoFailed] = useState(false);
  const resolvedLogoUrl = (logoUrl || '').trim() || '/logo.jpg';

  useEffect(() => {
    setLogoFailed(false);
  }, [resolvedLogoUrl]);

  const totals = calculateQuoteTotals(quote.items, quote.setupDiscount, quote.monthlyDiscount);
  const setupInstallments = calculateSetupInstallments(totals.setupTotal);
  const partner = resolvePartnerContact(quote.author);
  const approvalUrl = buildPublicProposalApprovalUrl(quote.leadId || quote.id);
  const resolvedValidity =
    quote.validityPreset === 'custom'
      ? quote.validityText
      : formatValidityLabel(quote.issueDate, quote.validityPreset, quote.validityText);

  return (
    <div
      style={{
        width: '794px',
        minHeight: '1122px',
        backgroundColor: COLORS.pageBg,
        color: COLORS.navy,
        fontFamily: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <div>
        {/* Top Executive Header */}
        <div
          style={{
            backgroundColor: COLORS.navy,
            color: COLORS.white,
            padding: '28px 36px 24px 36px',
            borderBottom: `4px solid ${COLORS.blue}`,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '20px',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '10px' }}>
                {!logoFailed ? (
                  <div
                    style={{
                      backgroundColor: '#000000',
                      border: '1px solid #334155',
                      borderRadius: '8px',
                      padding: '5px 10px',
                      height: '44px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <img
                      src={resolvedLogoUrl}
                      alt="Logo Bora Digital Strategy"
                      referrerPolicy="no-referrer"
                      onError={() => setLogoFailed(true)}
                      style={{
                        height: '32px',
                        width: 'auto',
                        maxWidth: '140px',
                        objectFit: 'contain',
                        display: 'block',
                      }}
                    />
                  </div>
                ) : (
                  <div
                    style={{
                      backgroundColor: COLORS.white,
                      color: COLORS.navy,
                      padding: '4px 10px',
                      borderRadius: '6px',
                      fontWeight: 800,
                      fontSize: '15px',
                      letterSpacing: '-0.02em',
                    }}
                  >
                    bora<span style={{ color: COLORS.blue }}>&gt;&gt;</span>
                  </div>
                )}
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 800, letterSpacing: '-0.01em' }}>
                    {BORA_BRAND_INFO.name}
                  </div>
                  <div style={{ fontSize: '10.5px', color: '#CBD5E1' }}>
                    {BORA_BRAND_INFO.tagline} · {BORA_BRAND_INFO.cityState}
                  </div>
                </div>
              </div>

              <h1
                style={{
                  margin: '10px 0 4px 0',
                  fontSize: '21px',
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                  lineHeight: 1.2,
                  color: COLORS.white,
                }}
              >
                {quote.title.trim() || 'Proposta Comercial & Estratégia Digital'}
              </h1>
              <p
                style={{
                  margin: 0,
                  fontSize: '12px',
                  color: '#93C5FD',
                  fontWeight: 500,
                }}
              >
                {quote.subtitle.trim() || 'Estrutura de alta conversão para dominar o Google, Maps e WhatsApp'}
              </p>
            </div>

            <div
              style={{
                backgroundColor: COLORS.navyLight,
                border: '1px solid #334155',
                borderRadius: '8px',
                padding: '10px 14px',
                minWidth: '210px',
                textAlign: 'right',
                flexShrink: 0,
              }}
            >
              <div style={{ fontSize: '9.5px', textTransform: 'uppercase', letterSpacing: '0.08em', color: '#94A3B8' }}>
                Código da Proposta
              </div>
              <div
                style={{
                  fontSize: '13.5px',
                  fontWeight: 800,
                  color: COLORS.white,
                  fontFamily: '"JetBrains Mono", monospace',
                  marginTop: '2px',
                }}
              >
                {quote.code}
              </div>
              <div style={{ fontSize: '10.5px', color: '#CBD5E1', marginTop: '6px' }}>
                Emissão: <strong>{formatDateBR(quote.issueDate)}</strong>
              </div>
              <div style={{ fontSize: '10.5px', color: '#6EE7B7', marginTop: '2px', fontWeight: 600 }}>
                Validade: {resolvedValidity}
              </div>
            </div>
          </div>
        </div>

        {/* Body Content */}
        <div style={{ padding: '24px 36px 20px 36px' }}>
          {/* Client + Diagnostic Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1.15fr',
              gap: '16px',
              marginBottom: '22px',
            }}
          >
            {/* Preparado Para */}
            <div
              style={{
                backgroundColor: COLORS.surfaceSoft,
                border: `1px solid ${COLORS.border}`,
                borderRadius: '8px',
                padding: '14px 16px',
              }}
            >
              <div
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                  color: COLORS.blue,
                  marginBottom: '8px',
                }}
              >
                Preparado Para
              </div>
              <div style={{ fontSize: '15px', fontWeight: 800, color: COLORS.navy, marginBottom: '6px' }}>
                {quote.clientCompany.trim() || 'Empresa Cliente'}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', color: COLORS.slate700 }}>
                {quote.clientContact.trim() && (
                  <div>
                    <span style={{ color: COLORS.slate500 }}>Responsável: </span>
                    <strong>{quote.clientContact}</strong>
                  </div>
                )}
                {quote.clientPhone.trim() && (
                  <div>
                    <span style={{ color: COLORS.slate500 }}>WhatsApp / Fone: </span>
                    <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{quote.clientPhone}</strong>
                  </div>
                )}
                {(quote.clientSegment.trim() || quote.clientLocation.trim()) && (
                  <div>
                    <span style={{ color: COLORS.slate500 }}>Segmento / Região: </span>
                    <span>
                      {[quote.clientSegment.trim(), quote.clientLocation.trim()].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Diagnóstico Comercial & Objetivo */}
            <div
              style={{
                backgroundColor: COLORS.blueSoft,
                border: `1px solid ${COLORS.blueBorder}`,
                borderRadius: '8px',
                padding: '14px 16px',
              }}
            >
              <div
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                  color: COLORS.blue,
                  marginBottom: '6px',
                }}
              >
                Diagnóstico Comercial & Objetivo do Projeto
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: '11px',
                  lineHeight: 1.5,
                  color: COLORS.slate700,
                  whiteSpace: 'pre-wrap',
                }}
              >
                {quote.diagnosticObjective.trim() ||
                  'Estruturação de presença digital de alta conversão para captar clientes qualificados no Google e WhatsApp.'}
              </p>
            </div>
          </div>

          {/* Scope Tables */}
          {renderScopeSection(
            'Investimento Único — Implementação & Setup',
            COLORS.blue,
            COLORS.blueSoft,
            COLORS.blue,
            totals.setupItems,
            'setup'
          )}

          {renderScopeSection(
            'Acompanhamento & Gestão Mensal (Recorrência)',
            COLORS.emerald,
            COLORS.emeraldSoft,
            COLORS.emeraldDark,
            totals.monthlyItems,
            'monthly'
          )}

          {renderScopeSection(
            'Bônus & Cortesias Incluídas',
            COLORS.emeraldDark,
            COLORS.emeraldSoft,
            COLORS.emeraldDark,
            totals.bonusItems,
            'bonus'
          )}

          {/* Investment Summary */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns:
                totals.setupItems.length > 0 && totals.monthlyItems.length > 0 ? '1fr 1fr' : '1fr',
              gap: '14px',
              marginBottom: '18px',
            }}
          >
            {totals.setupItems.length > 0 && (
              <div
                style={{
                  border: `1.5px solid ${COLORS.blue}`,
                  backgroundColor: COLORS.surfaceSoft,
                  borderRadius: '8px',
                  padding: '14px 16px',
                }}
              >
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '0.07em',
                    color: COLORS.blue,
                    marginBottom: '8px',
                  }}
                >
                  Resumo • Investimento Único (Setup)
                </div>

                {totals.setupDiscountAmount > 0 && (
                  <>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '11px',
                        color: COLORS.slate600,
                        marginBottom: '4px',
                      }}
                    >
                      <span>Subtotal Setup</span>
                      <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                        {formatCurrencyBRL(totals.setupSubtotal)}
                      </span>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '11px',
                        color: COLORS.emeraldDark,
                        fontWeight: 700,
                        marginBottom: '6px',
                      }}
                    >
                      <span>
                        Desconto Especial{' '}
                        {quote.setupDiscount.type === 'percent' ? `(${quote.setupDiscount.value}%)` : ''}
                      </span>
                      <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                        -{formatCurrencyBRL(totals.setupDiscountAmount)}
                      </span>
                    </div>
                  </>
                )}

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    borderTop: totals.setupDiscountAmount > 0 ? `1px solid ${COLORS.border}` : 'none',
                    paddingTop: totals.setupDiscountAmount > 0 ? '8px' : '0',
                  }}
                >
                  <span style={{ fontSize: '12px', fontWeight: 700, color: COLORS.navy }}>
                    Total Setup
                  </span>
                  <span
                    style={{
                      fontSize: '20px',
                      fontWeight: 800,
                      color: COLORS.navy,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {formatCurrencyBRL(totals.setupTotal)}
                  </span>
                </div>

                <div
                  data-testid="pdf-setup-split-box"
                  style={{
                    marginTop: '10px',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    backgroundColor: '#FFF7ED',
                    border: '1px solid #FDBA74',
                  }}
                >
                  <div
                    style={{
                      fontSize: '13px',
                      fontWeight: 800,
                      color: '#C2410C',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    2x de {formatCurrencyBRL(setupInstallments.entry50)}
                  </div>
                  <div style={{ fontSize: '10px', fontWeight: 600, color: COLORS.slate700, marginTop: '2px' }}>
                    50% na aprovação da proposta • 50% na entrega do projeto
                  </div>
                </div>
              </div>
            )}

            {totals.monthlyItems.length > 0 && (
              <div
                style={{
                  border: `1.5px solid ${COLORS.emerald}`,
                  backgroundColor: COLORS.emeraldSoft,
                  borderRadius: '8px',
                  padding: '14px 16px',
                }}
              >
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '0.07em',
                    color: COLORS.emeraldDark,
                    marginBottom: '8px',
                  }}
                >
                  Resumo • Investimento Mensal (Recorrência)
                </div>

                {totals.monthlyDiscountAmount > 0 && (
                  <>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '11px',
                        color: COLORS.slate600,
                        marginBottom: '4px',
                      }}
                    >
                      <span>Subtotal Mensal</span>
                      <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                        {formatCurrencyBRL(totals.monthlySubtotal)}/mês
                      </span>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '11px',
                        color: COLORS.emeraldDark,
                        fontWeight: 700,
                        marginBottom: '6px',
                      }}
                    >
                      <span>
                        Desconto Mensal{' '}
                        {quote.monthlyDiscount.type === 'percent'
                          ? `(${quote.monthlyDiscount.value}%)`
                          : ''}
                      </span>
                      <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                        -{formatCurrencyBRL(totals.monthlyDiscountAmount)}/mês
                      </span>
                    </div>
                  </>
                )}

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    borderTop: totals.monthlyDiscountAmount > 0 ? `1px solid ${COLORS.emeraldBorder}` : 'none',
                    paddingTop: totals.monthlyDiscountAmount > 0 ? '8px' : '0',
                  }}
                >
                  <span style={{ fontSize: '12px', fontWeight: 700, color: COLORS.navy }}>
                    Total Mensal
                  </span>
                  <span
                    style={{
                      fontSize: '20px',
                      fontWeight: 800,
                      color: COLORS.emeraldDark,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {formatCurrencyBRL(totals.monthlyTotal)}
                    <span style={{ fontSize: '12px', fontWeight: 700 }}>/mês</span>
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Commercial Terms & Conditions */}
          <div
            style={{
              backgroundColor: COLORS.surfaceSoft,
              border: `1px solid ${COLORS.border}`,
              borderRadius: '8px',
              padding: '14px 16px',
            }}
          >
            <div
              style={{
                fontSize: '10px',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                color: COLORS.navy,
                marginBottom: '10px',
              }}
            >
              Condições Comerciais, Prazos & Transparência
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 1fr',
                gap: '12px',
                fontSize: '11px',
                color: COLORS.slate700,
              }}
            >
              <div>
                <div style={{ fontSize: '9.5px', fontWeight: 700, color: COLORS.slate500, textTransform: 'uppercase' }}>
                  Condição do Setup
                </div>
                <div style={{ marginTop: '3px', fontWeight: 600, color: COLORS.navy }}>
                  {quote.paymentSetupTerms.trim() || '50% aprovação + 50% entrega'}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '9.5px', fontWeight: 700, color: COLORS.slate500, textTransform: 'uppercase' }}>
                  Faturamento Mensal
                </div>
                <div style={{ marginTop: '3px', fontWeight: 600, color: COLORS.navy }}>
                  {quote.paymentMonthlyTerms.trim() || 'Mensal via PIX ou Boleto'}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '9.5px', fontWeight: 700, color: COLORS.slate500, textTransform: 'uppercase' }}>
                  Prazo de Entrega
                </div>
                <div style={{ marginTop: '3px', fontWeight: 600, color: COLORS.navy }}>
                  {quote.deliveryDeadline.trim() || '7 a 12 dias úteis'}
                </div>
              </div>
            </div>

            {quote.adBudgetNote.trim() && (
              <div
                style={{
                  marginTop: '10px',
                  padding: '8px 10px',
                  borderRadius: '6px',
                  backgroundColor: COLORS.amberSoft,
                  border: `1px solid ${COLORS.amberBorder}`,
                  fontSize: '10.5px',
                  lineHeight: 1.45,
                  color: COLORS.amberText,
                }}
              >
                {quote.adBudgetNote}
              </div>
            )}

            {quote.generalNotes.trim() && (
              <div
                style={{
                  marginTop: '8px',
                  fontSize: '10.5px',
                  lineHeight: 1.45,
                  color: COLORS.slate600,
                  whiteSpace: 'pre-wrap',
                }}
              >
                <strong style={{ color: COLORS.navy }}>Observações: </strong>
                {quote.generalNotes}
              </div>
            )}
          </div>

          {/* Clickable Contract Approval CTA Block (linked via jsPDF pdf.link annotation) */}
          <div
            style={{
              marginTop: '18px',
              padding: '16px 20px',
              borderRadius: '10px',
              backgroundColor: '#ECFDF5',
              border: '1.5px solid #10B981',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <a
              href={approvalUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-pdf-cta-button="true"
              data-pdf-cta-url={approvalUrl}
              style={{
                display: 'inline-block',
                backgroundColor: '#059669',
                color: '#FFFFFF',
                textDecoration: 'none',
                fontWeight: 800,
                fontSize: '13.5px',
                letterSpacing: '0.02em',
                padding: '12px 26px',
                borderRadius: '8px',
                border: '2px solid #EA580C',
              }}
            >
              ✅ APROVAR PROPOSTA E GERAR CONTRATO ONLINE
            </a>
            <p
              style={{
                margin: 0,
                fontSize: '10.5px',
                fontStyle: 'italic',
                color: '#065F46',
                fontWeight: 600,
              }}
            >
              Clique no botão acima para confirmar seus dados e assinar o contrato digitalmente.
            </p>
          </div>
        </div>
      </div>

      {/* Institutional EEAT Footer */}
      <div
        style={{
          backgroundColor: COLORS.surfaceMuted,
          borderTop: `1px solid ${COLORS.borderStrong}`,
          padding: '14px 36px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <span style={{ fontSize: '10px', fontWeight: 800, color: COLORS.navy, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            Qualificação Técnica & Certificações (E-E-A-T)
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {BORA_BRAND_INFO.certifications.map((cert) => (
              <span
                key={cert}
                style={{
                  fontSize: '9.5px',
                  fontWeight: 600,
                  color: COLORS.slate700,
                  backgroundColor: COLORS.white,
                  border: `1px solid ${COLORS.borderStrong}`,
                  borderRadius: '4px',
                  padding: '2px 7px',
                }}
              >
                {cert}
              </span>
            ))}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
            fontSize: '10px',
            color: COLORS.slate600,
            borderTop: `1px solid ${COLORS.border}`,
            paddingTop: '8px',
          }}
        >
          <span>
            <strong>{BORA_BRAND_INFO.name}</strong> · {BORA_BRAND_INFO.cityState} · Responsável:{' '}
            <strong>
              {partner.displayName} ({partner.phoneDisplay})
            </strong>
          </span>
          <span>
            Cláudio: {BORA_BRAND_INFO.claudioPhone} · Elizandra: {BORA_BRAND_INFO.elizandraPhone} ·{' '}
            {BORA_BRAND_INFO.email}
          </span>
        </div>
      </div>
    </div>
  );
}
