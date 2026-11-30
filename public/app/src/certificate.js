const templateUrls = [
  './assets/certificate-template.png?v=3',
  './assets/certificate-template-page2.png?v=1'
];
let templateImages;

async function loadTemplates() {
  if (templateImages) return templateImages;
  templateImages = await Promise.all(templateUrls.map(url => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  })));
  return templateImages;
}

const formatCompletionDate = value => {
  if (!value) return '';
  const [year, month, day] = value.split('-');
  return year && month && day ? `${day}/${month}/${year}` : value;
};

async function loadCertificateFonts() {
  if (!document.fonts) return;
  await Promise.all([
    document.fonts.load('italic 400 72px "Cormorant Garamond"'),
    document.fonts.load('88px "Arapey"')
  ]);
}

export async function drawCertificate(canvas, details = {}, page = 1) {
  const { name = '', completionDate = '', nameSize = 74 } = typeof details === 'string' ? { name: details } : details;
  const images = await loadTemplates();
  await loadCertificateFonts();
  const image = images[page - 1] || images[0];
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);

  // Only the certificate front receives student-entered details.
  if (page !== 1) return;

  if (name.trim()) {
    const maxWidth = canvas.width * 0.66;
    let size = Number(nameSize) || 74;
    context.font = `italic 400 ${size}px "Cormorant Garamond", serif`;
    while (context.measureText(name).width > maxWidth && size > 38) {
      size -= 2;
      context.font = `italic 400 ${size}px "Cormorant Garamond", serif`;
    }
    context.fillStyle = '#142f52';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(name.trim(), canvas.width / 2, canvas.height * 0.456);
  }

  const dateLabel = formatCompletionDate(completionDate);
  if (!dateLabel) return;
  context.font = '88px "Arapey", serif';
  context.fillStyle = '#142f52';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  // Center in the dedicated date field between “Ngày:” and the signature line.
  context.fillText(dateLabel, canvas.width * 0.289, canvas.height * 0.815);
}

function bytesFromDataUrl(dataUrl) {
  const binary = atob(dataUrl.split(',')[1]);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function makePdfFromJpegs(pages) {
  const encoder = new TextEncoder();
  const pageWidth = 595.5;
  const pageHeight = 425.25;
  const pageCount = pages.length;
  const firstPageObject = 3;
  const firstImageObject = firstPageObject + pageCount * 2;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pages.map((_, index) => `${firstPageObject + index * 2} 0 R`).join(' ')}] /Count ${pageCount} >>`
  ];

  pages.forEach((page, index) => {
    const pageObject = firstPageObject + index * 2;
    const contentObject = pageObject + 1;
    const imageObject = firstImageObject + index;
    const content = `q\n${pageWidth} 0 0 ${pageHeight} 0 0 cm\n/CertificateImage${index + 1} Do\nQ\n`;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /CertificateImage${index + 1} ${imageObject} 0 R >> >> /Contents ${contentObject} 0 R >>`);
    objects.push(`<< /Length ${encoder.encode(content).length} >>\nstream\n${content}endstream`);
  });

  pages.forEach(page => {
    objects.push({ image: page });
  });

  const parts = [encoder.encode('%PDF-1.3\n%âãÏÓ\n')];
  const offsets = [0];
  let position = parts[0].length;
  objects.forEach((object, index) => {
    offsets.push(position);
    if (typeof object === 'string') {
      const bytes = encoder.encode(`${index + 1} 0 obj\n${object}\nendobj\n`);
      parts.push(bytes);
      position += bytes.length;
      return;
    }
    const header = encoder.encode(`${index + 1} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${object.image.width} /Height ${object.image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${object.image.bytes.length} >>\nstream\n`);
    const footer = encoder.encode('\nendstream\nendobj\n');
    parts.push(header, object.image.bytes, footer);
    position += header.length + object.image.bytes.length + footer.length;
  });
  const xrefPosition = position;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach(offset => { xref += `${String(offset).padStart(10, '0')} 00000 n \n`; });
  parts.push(encoder.encode(`${xref}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPosition}\n%%EOF`));
  return new Blob(parts, { type: 'application/pdf' });
}

export async function downloadCertificate(details) {
  const pages = await Promise.all([1, 2].map(async page => {
    const canvas = document.createElement('canvas');
    await drawCertificate(canvas, details, page);
    return { bytes: bytesFromDataUrl(canvas.toDataURL('image/jpeg', 0.96)), width: canvas.width, height: canvas.height };
  }));
  const pdf = makePdfFromJpegs(pages);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(pdf);
  link.download = `IPU-certificate-${details.name.trim().replace(/\s+/g, '-') || 'student'}.pdf`;
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  setTimeout(() => { URL.revokeObjectURL(link.href); link.remove(); }, 1000);
}
