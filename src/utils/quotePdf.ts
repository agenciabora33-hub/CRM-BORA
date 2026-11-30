import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

export async function exportProposalPdf(
  sourceElement: HTMLElement,
  filename: string
): Promise<void> {
  const canvas = await html2canvas(sourceElement, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff',
    logging: false,
    width: sourceElement.scrollWidth,
    windowWidth: sourceElement.scrollWidth,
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

  pdf.save(filename);
}
