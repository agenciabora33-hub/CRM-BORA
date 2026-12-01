import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

export interface RelativeRectPx {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PdfLinkPlacementMm {
  pageNumber: number;
  xMm: number;
  yMm: number;
  wMm: number;
  hMm: number;
}

export function computePdfLinkPlacement(
  rectPx: RelativeRectPx,
  sourceWidthPx: number,
  pageWidthMm: number,
  pageHeightMm: number,
  totalPages: number
): PdfLinkPlacementMm | null {
  if (sourceWidthPx <= 0 || rectPx.width <= 0 || rectPx.height <= 0 || totalPages < 1) {
    return null;
  }
  const pxToMm = pageWidthMm / sourceWidthPx;
  const xMm = Math.max(0, rectPx.x * pxToMm);
  const totalYMm = Math.max(0, rectPx.y * pxToMm);
  const wMm = Math.min(pageWidthMm - xMm, rectPx.width * pxToMm);
  const rawHMm = rectPx.height * pxToMm;

  const rawPage = Math.floor(totalYMm / pageHeightMm) + 1;
  const pageNumber = Math.max(1, Math.min(totalPages, rawPage));
  const yMm = Math.max(0, totalYMm - (pageNumber - 1) * pageHeightMm);
  const hMm = Math.max(4, Math.min(rawHMm, pageHeightMm - yMm));

  return {
    pageNumber,
    xMm,
    yMm,
    wMm,
    hMm,
  };
}

export async function exportProposalPdf(
  sourceElement: HTMLElement,
  filename: string
): Promise<void> {
  const sourceWidthPx = sourceElement.scrollWidth || sourceElement.getBoundingClientRect().width || 794;
  const ctaEl = sourceElement.querySelector<HTMLElement>('[data-pdf-cta-button="true"]');
  const ctaUrl = ctaEl?.getAttribute('data-pdf-cta-url') || '';
  let ctaRectRel: RelativeRectPx | null = null;

  if (ctaEl && ctaUrl) {
    const srcRect = sourceElement.getBoundingClientRect();
    const btnRect = ctaEl.getBoundingClientRect();
    if (srcRect.width > 0 && btnRect.width > 0 && btnRect.height > 0) {
      ctaRectRel = {
        x: btnRect.left - srcRect.left,
        y: btnRect.top - srcRect.top,
        width: btnRect.width,
        height: btnRect.height,
      };
    }
  }

  const canvas = await html2canvas(sourceElement, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff',
    logging: false,
    width: sourceWidthPx,
    windowWidth: sourceWidthPx,
    onclone: (clonedDoc) => {
      // Remove Tailwind v4 stylesheets (which contain oklch() colors unsupported by html2canvas)
      // while preserving Google Fonts stylesheet links if present.
      const styleNodes = clonedDoc.querySelectorAll('style, link[rel="stylesheet"]');
      styleNodes.forEach((node) => {
        if (node.tagName === 'LINK') {
          const href = (node as HTMLLinkElement).href || '';
          if (href.includes('fonts.googleapis.com')) {
            return;
          }
        }
        node.remove();
      });

      const resetStyle = clonedDoc.createElement('style');
      resetStyle.textContent = `
        *, *::before, *::after {
          box-sizing: border-box;
        }
        html, body {
          margin: 0;
          padding: 0;
          background-color: #ffffff;
          color: #0F172A;
          font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        }
      `;
      clonedDoc.head.appendChild(resetStyle);
    },
  });

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidthMm = pdf.internal.pageSize.getWidth();
  const pageHeightMm = pdf.internal.pageSize.getHeight();
  const imgWidthMm = pageWidthMm;
  const imgHeightMm = (canvas.height * imgWidthMm) / canvas.width;

  const imgData = canvas.toDataURL('image/png', 1.0);

  if (imgHeightMm <= pageHeightMm + 1) {
    pdf.addImage(imgData, 'PNG', 0, 0, imgWidthMm, imgHeightMm, undefined, 'FAST');
  } else {
    let heightLeft = imgHeightMm;
    let positionY = 0;

    pdf.addImage(imgData, 'PNG', 0, positionY, imgWidthMm, imgHeightMm, undefined, 'FAST');
    heightLeft -= pageHeightMm;

    while (heightLeft > 1) {
      positionY -= pageHeightMm;
      pdf.addPage();
      pdf.addImage(imgData, 'PNG', 0, positionY, imgWidthMm, imgHeightMm, undefined, 'FAST');
      heightLeft -= pageHeightMm;
    }
  }

  if (ctaRectRel && ctaUrl) {
    const totalPages = pdf.getNumberOfPages();
    const placement = computePdfLinkPlacement(
      ctaRectRel,
      sourceWidthPx,
      pageWidthMm,
      pageHeightMm,
      totalPages
    );
    if (placement) {
      pdf.setPage(placement.pageNumber);
      pdf.link(placement.xMm, placement.yMm, placement.wMm, placement.hMm, {
        url: ctaUrl,
      });
    }
  }

  pdf.save(filename);
}
