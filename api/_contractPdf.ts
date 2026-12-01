import { jsPDF } from 'jspdf';

export interface ContractPdfInput {
  clientLegalName: string;
  clientTaxId: string;
  clientEmail: string;
  clientAddress: string;
  scopeItems: string[];
  scopeNotes?: string;
  setupValue: number;
  monthlyFee: number;
  referenceDate?: Date;
}

export interface GeneratedContractPdfResult {
  pdfBuffer: Uint8Array;
  totalPages: number;
  signaturePositions: {
    page: number;
    agencyX: string;
    agencyY: string;
    clientX: string;
    clientY: string;
  };
  formattedDate: string;
}

function formatMoneyNumberPTBR(value: number): string {
  const safe = Math.max(0, Number(value) || 0);
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatPortugueseLongDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Sao_Paulo',
  }).format(date);
}

export function buildScopeBulletsText(scopeItems: string[], scopeNotes?: string): string {
  const cleanItems = (scopeItems || []).map((s) => s.trim()).filter(Boolean);
  const bullets =
    cleanItems.length > 0
      ? cleanItems.map((item) => `• ${item}`)
      : ['• Desenvolvimento Web e Posicionamento Digital conforme proposta comercial aprovada'];

  const cleanNotes = (scopeNotes || '').trim();
  if (cleanNotes) {
    bullets.push(`• Observações específicas do escopo: ${cleanNotes}`);
  }
  return bullets.join('\n');
}

export function generateOfficialContractPdf(
  input: ContractPdfInput
): GeneratedContractPdfResult {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const marginLeft = 20;
  const marginRight = 20;
  const marginTop = 22;
  const marginBottom = 22;
  const maxWidth = pageWidth - marginLeft - marginRight; // 170mm
  const usableBottom = pageHeight - marginBottom;

  let cursorY = marginTop;

  const ensureSpace = (neededHeightMm: number) => {
    if (cursorY + neededHeightMm > usableBottom) {
      doc.addPage();
      cursorY = marginTop;
    }
  };

  const writeParagraph = (
    text: string,
    options: {
      fontStyle?: 'normal' | 'bold' | 'italic';
      fontSize?: number;
      lineHeight?: number;
      spaceAfter?: number;
      align?: 'left' | 'center';
      color?: [number, number, number];
    } = {}
  ) => {
    const fontStyle = options.fontStyle || 'normal';
    const fontSize = options.fontSize || 10;
    const lineHeight = options.lineHeight || 4.8;
    const spaceAfter = options.spaceAfter ?? 2.8;
    const align = options.align || 'left';
    const color = options.color || [30, 41, 59];

    doc.setFont('helvetica', fontStyle);
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);

    const rawLines = text.split('\n');
    for (const rawLine of rawLines) {
      const wrapped = doc.splitTextToSize(rawLine, maxWidth) as string[];
      const lines = wrapped.length > 0 ? wrapped : [''];
      for (const line of lines) {
        ensureSpace(lineHeight);
        if (align === 'center') {
          doc.text(line, pageWidth / 2, cursorY, { align: 'center' });
        } else {
          doc.text(line, marginLeft, cursorY);
        }
        cursorY += lineHeight;
      }
    }
    cursorY += spaceAfter;
  };

  const setupTotal = Math.max(0, Number(input.setupValue) || 0);
  const entry50 = Math.round(setupTotal * 50) / 100;
  const delivery50 = Math.round((setupTotal - entry50) * 100) / 100;
  const monthlyFee = Math.max(0, Number(input.monthlyFee) || 0);

  const valorSetupStr = formatMoneyNumberPTBR(setupTotal);
  const valorEntradaStr = formatMoneyNumberPTBR(entry50);
  const valorEntregaStr = formatMoneyNumberPTBR(delivery50);
  const valorMensalidadeStr =
    monthlyFee > 0
      ? `${formatMoneyNumberPTBR(monthlyFee)}/mês`
      : '0,00 (sem plano recorrente contratado inicialmente)';
  const planoManutencaoStr =
    monthlyFee > 0
      ? `Plano de Manutenção e Gestão Contínua no valor de R$ ${formatMoneyNumberPTBR(monthlyFee)}/mês`
      : 'Sem plano recorrente contratado inicialmente';

  const escopoStr = buildScopeBulletsText(input.scopeItems, input.scopeNotes);
  const dataExtenso = formatPortugueseLongDate(input.referenceDate || new Date());

  // Header Accent Bar
  doc.setFillColor(15, 23, 42);
  doc.rect(marginLeft, cursorY - 6, maxWidth, 1.2, 'F');
  cursorY += 2;

  // Title
  writeParagraph(
    'CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE DESENVOLVIMENTO WEB, POSICIONAMENTO DIGITAL E MANUTENÇÃO',
    {
      fontStyle: 'bold',
      fontSize: 11.5,
      lineHeight: 5.5,
      spaceAfter: 5,
      align: 'center',
      color: [15, 23, 42],
    }
  );

  // Parties
  writeParagraph(
    'CONTRATADA: AGÊNCIA BORA DIGITAL STRATEGY, pessoa jurídica de direito privado, inscrita no CNPJ sob o nº 33.630.895/0001-05, com sede na Rua Alfredo Chaves, nº 1025, Sala 01, Caxias do Sul/RS, neste ato representada por seu titular Cláudio Augusto Tessmann Ribeiro.',
    { fontSize: 9.8, lineHeight: 4.7, spaceAfter: 3 }
  );

  writeParagraph(
    `CONTRATANTE: ${input.clientLegalName.trim()}, inscrita no CPF/CNPJ sob o nº ${input.clientTaxId.trim()}, com sede/endereço na ${input.clientAddress.trim()}, e-mail ${input.clientEmail.trim()}, doravante denominada simplesmente CONTRATANTE.`,
    { fontSize: 9.8, lineHeight: 4.7, spaceAfter: 3 }
  );

  writeParagraph(
    'As partes acima qualificadas têm entre si justo e acertado o presente Contrato de Prestação de Serviços, que se regerá pelas cláusulas e condições seguintes:',
    { fontSize: 9.8, lineHeight: 4.7, spaceAfter: 4 }
  );

  // Cláusula 1
  writeParagraph('CLÁUSULA 1ª – DO OBJETO E ESCOPO DOS SERVIÇOS', {
    fontStyle: 'bold',
    fontSize: 10.2,
    lineHeight: 5,
    spaceAfter: 1.5,
    color: [15, 23, 42],
  });
  writeParagraph(
    `1.1. O presente contrato tem por objeto a prestação de serviços digitais pela CONTRATADA à CONTRATANTE, conforme o pacote e escopo aprovados na Proposta Comercial aceita eletronicamente, compreendendo:\n${escopoStr}`,
    { fontSize: 9.6, lineHeight: 4.6, spaceAfter: 2 }
  );
  writeParagraph(
    '1.2. A infraestrutura de hospedagem do projeto será alocada na plataforma Vercel, garantindo alta disponibilidade e desempenho técnico.',
    { fontSize: 9.6, lineHeight: 4.6, spaceAfter: 3.5 }
  );

  // Cláusula 2
  writeParagraph('CLÁUSULA 2ª – DO DOMÍNIO E PROPRIEDADE', {
    fontStyle: 'bold',
    fontSize: 10.2,
    lineHeight: 5,
    spaceAfter: 1.5,
    color: [15, 23, 42],
  });
  writeParagraph(
    '2.1. A CONTRATADA fornecerá o registro de domínio nacional (.com.br via Registro.br) sem custo adicional durante o primeiro período de 12 (doze) meses de vigência.',
    { fontSize: 9.6, lineHeight: 4.6, spaceAfter: 2 }
  );
  writeParagraph(
    '2.2. Após o primeiro ano, as taxas anuais de renovação do domínio serão de inteira responsabilidade da CONTRATANTE, que será notificada previamente para quitação junto ao órgão registrador.',
    { fontSize: 9.6, lineHeight: 4.6, spaceAfter: 2 }
  );
  writeParagraph(
    '2.3. Após a quitação integral dos valores de implantação (setup inicial), a CONTRATANTE deterá o direito de uso pleno do projeto desenvolvido, reservando-se à CONTRATADA o direito de exibir o projeto em seu portfólio comercial e manter assinatura discreta no rodapé ("Desenvolvido por Agência Bora").',
    { fontSize: 9.6, lineHeight: 4.6, spaceAfter: 3.5 }
  );

  // Cláusula 3
  writeParagraph('CLÁUSULA 3ª – DO PRAZO DE ENTREGA E APROVAÇÃO', {
    fontStyle: 'bold',
    fontSize: 10.2,
    lineHeight: 5,
    spaceAfter: 1.5,
    color: [15, 23, 42],
  });
  writeParagraph(
    '3.1. O prazo para desenvolvimento, configuração do setup inicial e publicação do projeto é de 15 (quinze) dias úteis, contados a partir da confirmação do pagamento da primeira parcela e do envio integral dos materiais básicos (logotipo, informações comerciais e acessos) pela CONTRATANTE.',
    { fontSize: 9.6, lineHeight: 4.6, spaceAfter: 2 }
  );
  writeParagraph(
    '3.2. Apresentado o projeto finalizado para validação, a CONTRATANTE terá o prazo de 5 (cinco) dias úteis para solicitar eventuais ajustes de implantação ou aprovar a entrega. Decorrido esse prazo sem manifestação formal, o projeto será considerado tacitamente aprovado e entregue, autorizando o faturamento da parcela final.',
    { fontSize: 9.6, lineHeight: 4.6, spaceAfter: 3.5 }
  );

  // Cláusula 4
  writeParagraph('CLÁUSULA 4ª – DA MANUTENÇÃO E ALTERAÇÕES EXTRAS', {
    fontStyle: 'bold',
    fontSize: 10.2,
    lineHeight: 5,
    spaceAfter: 1.5,
    color: [15, 23, 42],
  });
  writeParagraph(
    `4.1. Após a conclusão e entrega do setup inicial, os serviços de suporte contínuo, atualizações e otimizações seguirão as condições do plano/pacote selecionado na proposta (${planoManutencaoStr}).`,
    { fontSize: 9.6, lineHeight: 4.6, spaceAfter: 2 }
  );
  writeParagraph(
    '4.2. Solicitações de alterações pontuais, modificações de layout, inserção de novos conteúdos ou ajustes não contemplados no pacote contratado serão cobrados à parte, no valor de R$ 50,00 (cinquenta reais) por solicitação/alteração extra, mediante aprovação prévia da CONTRATANTE.',
    { fontSize: 9.6, lineHeight: 4.6, spaceAfter: 3.5 }
  );

  // Cláusula 5
  writeParagraph('CLÁUSULA 5ª – DOS VALORES E CONDIÇÕES DE PAGAMENTO', {
    fontStyle: 'bold',
    fontSize: 10.2,
    lineHeight: 5,
    spaceAfter: 1.5,
    color: [15, 23, 42],
  });
  writeParagraph(
    `5.1. Pelos serviços de implantação (setup inicial), a CONTRATANTE pagará à CONTRATADA o valor total de R$ ${valorSetupStr}, dividido da seguinte forma:\na) 50% (cinquenta por cento), no valor de R$ ${valorEntradaStr}, a título de entrada na assinatura deste instrumento;\nb) 50% (cinquenta por cento), no valor de R$ ${valorEntregaStr}, na data de entrega/publicação do projeto.`,
    { fontSize: 9.6, lineHeight: 4.6, spaceAfter: 2 }
  );
  writeParagraph(
    `5.2. Havendo contratação de pacote recorrente de manutenção/gestão mensal no valor de R$ ${valorMensalidadeStr}, o vencimento ocorrerá todo dia 05 (cinco) de cada mês, podendo tal data ser alterada mediante acordo expresso entre as partes.`,
    { fontSize: 9.6, lineHeight: 4.6, spaceAfter: 2 }
  );
  writeParagraph(
    '5.3. O atraso no pagamento de qualquer parcela ou mensalidade implicará multa moratória de 2% (dois por cento) sobre o valor devido, acrescida de juros de mora de 1% (um por cento) ao mês calculados pro rata die, facultando à CONTRATADA a suspensão temporária da hospedagem e dos serviços após 10 (dez) dias de inadimplência até a regularização financeira.',
    { fontSize: 9.6, lineHeight: 4.6, spaceAfter: 3.5 }
  );

  // Cláusula 6
  writeParagraph('CLÁUSULA 6ª – DA RESCISÃO', {
    fontStyle: 'bold',
    fontSize: 10.2,
    lineHeight: 5,
    spaceAfter: 1.5,
    color: [15, 23, 42],
  });
  writeParagraph(
    '6.1. Em caso de desistência ou rescisão imotivada por iniciativa da CONTRATANTE após o início da execução dos serviços, o valor pago a título de entrada (50%) ficará integralmente retido pela CONTRATADA para cobertura das horas técnicas, planejamento, configuração de infraestrutura e registro de domínio já alocados, não cabendo restituição.',
    { fontSize: 9.6, lineHeight: 4.6, spaceAfter: 3.5 }
  );

  // Cláusula 7
  writeParagraph('CLÁUSULA 7ª – DA ASSINATURA ELETRÔNICA E DO FORO', {
    fontStyle: 'bold',
    fontSize: 10.2,
    lineHeight: 5,
    spaceAfter: 1.5,
    color: [15, 23, 42],
  });
  writeParagraph(
    '7.1. As partes reconhecem a plena validade jurídica deste contrato assinado eletronicamente por meio da plataforma Autentique, nos termos da Medida Provisória nº 2.200-2/2001 e da Lei nº 14.063/2020.',
    { fontSize: 9.6, lineHeight: 4.6, spaceAfter: 2 }
  );
  writeParagraph(
    '7.2. Fica eleito o foro da Comarca de Caxias do Sul/RS para dirimir quaisquer controvérsias oriundas do presente instrumento, com renúncia expressa a qualquer outro, por mais privilegiado que seja.',
    { fontSize: 9.6, lineHeight: 4.6, spaceAfter: 6 }
  );

  // Location & Date + Signature Block (keep together on last page)
  ensureSpace(48);
  writeParagraph(`Caxias do Sul/RS, ${dataExtenso}.`, {
    fontSize: 10,
    lineHeight: 5,
    spaceAfter: 14,
  });

  const sigLineY = cursorY + 4;
  const colWidth = 76;
  const leftColX = marginLeft;
  const rightColX = pageWidth - marginRight - colWidth;

  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  doc.line(leftColX, sigLineY, leftColX + colWidth, sigLineY);
  doc.line(rightColX, sigLineY, rightColX + colWidth, sigLineY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('AGÊNCIA BORA DIGITAL STRATEGY', leftColX, sigLineY + 5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('CNPJ: 33.630.895/0001-05 · CONTRATADA', leftColX, sigLineY + 9.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  const clientSigLines = doc.splitTextToSize(input.clientLegalName.trim(), colWidth) as string[];
  doc.text(clientSigLines.slice(0, 2), rightColX, sigLineY + 5);
  const clientOffset = clientSigLines.length > 1 ? 13.5 : 9.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`CPF/CNPJ: ${input.clientTaxId.trim()} · CONTRATANTE`, rightColX, sigLineY + clientOffset);

  // Add consistent page footer numbering across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginLeft, pageHeight - 14, pageWidth - marginRight, pageHeight - 14);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Agência Bora Digital Strategy · CNPJ 33.630.895/0001-05 · Caxias do Sul/RS',
      marginLeft,
      pageHeight - 9.5
    );
    doc.text(`Página ${p} de ${totalPages}`, pageWidth - marginRight, pageHeight - 9.5, {
      align: 'right',
    });
  }

  // Signature stamp positions on last page (Autentique uses % coordinates 0..100)
  const stampYPercent = Math.max(15, Math.min(84, Math.round(((sigLineY - 12) / pageHeight) * 100)));
  const arrayBuffer = doc.output('arraybuffer');

  return {
    pdfBuffer: new Uint8Array(arrayBuffer),
    totalPages,
    signaturePositions: {
      page: totalPages,
      agencyX: '10',
      agencyY: String(stampYPercent),
      clientX: '54',
      clientY: String(stampYPercent),
    },
    formattedDate: dataExtenso,
  };
}
