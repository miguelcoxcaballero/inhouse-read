import { readFile } from 'node:fs/promises';

// A deterministic document with 500 pages, 32 text fragments and a CC0 photo per page.
// Page objects share the encoded asset, as many illustrated manuals do.
export async function makeHeavyPDF(pages=500) {
  const image = await readFile(new URL('../../tests/e2e/fixtures/cover-corpus/16-cc0-flower-photo.jpg', import.meta.url));
  const jpeg = image.toString('hex') + '>';
  const ids = Array.from({length:pages},(_,i)=>`${5+2*i} 0 R`).join(' ');
  const objects=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${ids}] /Count ${pages} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Type /XObject /Subtype /Image /Width 1319 /Height 1265 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length ${jpeg.length} >>\nstream\n${jpeg}\nendstream`
  ];
  for(let page=1;page<=pages;page++) {
    const title=`BT /F1 18 Tf 48 746 Td (Inhouse Reading Benchmark - Page ${page}) Tj ET\n`;
    const fragments=Array.from({length:32},(_,i)=>{
      const x=48+Math.floor(i/16)*280,y=365-(i%16)*18;
      return `BT /F1 ${i%2?11:12} Tf ${x} ${y} Td (Page ${page}, line ${i+1}: sample article text.) Tj ET\n`;
    }).join('');
    const content=title+'q 340 0 0 326 130 386 cm /Photo Do Q\n'+fragments;
    const streamId=objects.length+2;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 640 800] /Resources << /Font << /F1 3 0 R >> /XObject << /Photo 4 0 R >> >> /Contents ${streamId} 0 R >>`,
      `<< /Length ${content.length} >>\nstream\n${content}endstream`
    );
  }
  let body='%PDF-1.4\n';
  const offsets=objects.map((object,i)=>{
    const offset=body.length;
    body+=`${i+1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10,'0')} 00000 n \n`;
  });
  const xref=body.length;
  body+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body,'ascii');
}
