import { buildOptionsSchema, num, text, pass, bool, color, sel } from './fields.js';

export const CATEGORIES = [
  { id: 'pdf', name: 'PDF tools', icon: 'FileText', description: 'Merge, split, compress, convert, protect and stamp PDFs.' },
  { id: 'image', name: 'Image tools', icon: 'Image', description: 'Convert, compress, resize, crop and clean up images.' },
  { id: 'qr', name: 'QR codes', icon: 'QrCode', description: 'Create custom QR codes, scan them, or generate hundreds at once.' },
  { id: 'barcode', name: 'Barcodes', icon: 'Barcode', description: 'Generate and scan Code 128, Code 39, EAN, UPC and ITF barcodes.' },
  { id: 'ocr', name: 'OCR', icon: 'ScanText', description: 'Turn photos and scanned PDFs into text or searchable PDFs.' },
  { id: 'document', name: 'Documents', icon: 'FileSpreadsheet', description: 'Convert Word, Excel, PowerPoint and CSV files.' },
  { id: 'ai', name: 'AI document tools', icon: 'Sparkles', description: 'Chat with documents, summarise and generate notes.' },
  { id: 'id', name: 'ID & photo', icon: 'IdCard', description: 'Passport, visa and application photo utilities.' },
  { id: 'signature', name: 'Sign & forms', icon: 'PenLine', description: 'Sign documents and fill or create forms.' },
];

const IMG_FORMATS = ['JPG', 'PNG', 'WebP', 'GIF', 'BMP', 'TIFF', 'HEIC', 'AVIF'];
const KIND_LABEL = {
  pdf: ['PDF'], image: IMG_FORMATS, csv: ['CSV'], xlsx: ['XLSX'], text: ['TXT'],
  office: ['DOCX', 'DOC', 'PPTX', 'PPT', 'ODT', 'RTF'],
};
const keep = sel('format', 'Output format', [['keep', 'Same as input'], ['jpg', 'JPG'], ['png', 'PNG'], ['webp', 'WebP']], 'keep');
const colors = (g = 'Appearance') => [
  color('fgColor', 'Foreground colour', '#000000', { group: g }),
  color('bgColor', 'Background colour', '#ffffff', { group: g }),
];

/** Define an available tool. id = `${category}-${slug}` and MUST match the Python tool id. */
function tool(d) {
  const kinds = d.kinds ?? [];
  return {
    id: `${d.category}-${d.slug}`,
    status: 'available',
    queue: 'light',
    icon: 'File',
    tags: [],
    out: [],
    options: [],
    min: kinds.length ? 1 : 0,
    max: 1,
    ...d,
    cta: CTA[`${d.category}-${d.slug}`] ?? 'Start',
    inputFormats: kinds.flatMap((k) => KIND_LABEL[k] ?? []),
    outputFormats: d.out,
    seo: {
      slug: d.seoSlug ?? `${d.category}-${d.slug}`,
      title: `${d.name} online | Paperlane`,
      description: d.description,
    },
  };
}

const soon = (category, slug, name, description, icon = 'Clock', tags = []) => ({
  id: `${category}-${slug}`, category, slug, name, description, icon, tags, status: 'coming_soon',
  queue: 'light', kinds: [], min: 0, max: 0, options: [], inputFormats: [], outputFormats: [],
  seo: { slug: `${category}-${slug}`, title: `${name} | Paperlane`, description },
});


// Button label for each tool (fallback: "Start").
const CTA = {
  'pdf-merge': 'Merge PDFs', 'pdf-split': 'Split PDF', 'pdf-extract-pages': 'Extract pages', 'pdf-delete-pages': 'Delete pages',
  'pdf-rearrange': 'Rearrange pages', 'pdf-reverse': 'Reverse pages', 'pdf-rotate': 'Rotate PDF', 'pdf-compress': 'Compress PDF',
  'pdf-from-images': 'Create PDF', 'pdf-to-images': 'Convert to images', 'pdf-to-text': 'Extract text', 'pdf-watermark': 'Add watermark',
  'pdf-page-numbers': 'Add page numbers', 'pdf-protect': 'Protect PDF', 'pdf-unlock': 'Unlock PDF',
  'image-convert': 'Convert', 'image-compress': 'Compress', 'image-resize': 'Resize', 'image-crop': 'Crop', 'image-rotate': 'Apply',
  'image-adjust': 'Apply', 'image-strip-exif': 'Remove metadata',
  'qr-generate': 'Create QR code', 'qr-scan': 'Scan', 'qr-bulk': 'Create codes',
  'barcode-generate': 'Create barcode', 'barcode-scan': 'Scan', 'barcode-bulk': 'Create codes',
  'ocr-image': 'Extract text', 'ocr-pdf': 'Run OCR', 'document-to-pdf': 'Convert to PDF', 'document-xlsx-to-csv': 'Convert', 'document-csv-to-xlsx': 'Convert',
};

const ranges = 'Examples: 1-3, 5, 8-10 (use "8-" for page 8 to the end)';

const AVAILABLE = [
  // ------------------------------ PDF ------------------------------
  tool({ category: 'pdf', slug: 'merge', seoSlug: 'merge-pdf', name: 'Merge PDF', icon: 'Combine',
    description: 'Combine several PDF files into one document, in the order you choose.',
    tags: ['combine', 'join', 'merge pdf', 'append'], kinds: ['pdf'], min: 2, max: 20, inputLabel: 'PDF files (drag to reorder)',
    out: ['PDF'], popular: true }),
  tool({ category: 'pdf', slug: 'split', seoSlug: 'split-pdf', name: 'Split PDF', icon: 'Scissors',
    description: 'Cut a PDF into separate files by page range, or every N pages.',
    tags: ['split', 'separate', 'cut', 'divide'], kinds: ['pdf'], out: ['PDF', 'ZIP'], popular: true,
    options: [
      sel('mode', 'Split by', [['ranges', 'Page ranges'], ['every', 'Every N pages'], ['each', 'Every page']], 'ranges'),
      text('ranges', 'Ranges (one file per range)', { placeholder: '1-3, 4-6, 7-10', showIf: { field: 'mode', equals: 'ranges' }, required: true, help: 'Separate ranges with commas. Each range becomes its own PDF.' }),
      num('every', 'Pages per file', { min: 1, max: 500, default: 1, showIf: { field: 'mode', equals: 'every' } }),
    ] }),
  tool({ category: 'pdf', slug: 'extract-pages', seoSlug: 'extract-pdf-pages', name: 'Extract pages', icon: 'FileOutput',
    description: 'Keep only the pages you need and save them as a new PDF.',
    tags: ['extract', 'select pages', 'keep pages'], kinds: ['pdf'], out: ['PDF'],
    options: [text('pages', 'Pages to keep', { placeholder: '1-3, 5', required: true, help: ranges })] }),
  tool({ category: 'pdf', slug: 'delete-pages', seoSlug: 'delete-pdf-pages', name: 'Delete pages', icon: 'FileMinus',
    description: 'Remove unwanted pages from a PDF.', tags: ['remove pages', 'delete', 'trim'], kinds: ['pdf'], out: ['PDF'],
    options: [text('pages', 'Pages to delete', { placeholder: '2, 4-6', required: true, help: ranges })] }),
  tool({ category: 'pdf', slug: 'rearrange', seoSlug: 'rearrange-pdf-pages', name: 'Rearrange & duplicate pages', icon: 'ArrowDownUp',
    description: 'Put pages in a new order. Repeat a number to duplicate a page. Pages you leave out are removed.',
    tags: ['reorder', 'organize', 'rearrange', 'duplicate pages', 'sort pages'], kinds: ['pdf'], out: ['PDF'],
    options: [text('order', 'New page order', { placeholder: '3, 1, 2, 2', required: true, help: 'Example: 3,1,2 puts page 3 first. 1,1,2 duplicates page 1.' })] }),
  tool({ category: 'pdf', slug: 'reverse', seoSlug: 'reverse-pdf-pages', name: 'Reverse page order', icon: 'ArrowUpDown',
    description: 'Flip a PDF so the last page comes first.', tags: ['reverse', 'flip order', 'backwards'], kinds: ['pdf'], out: ['PDF'] }),
  tool({ category: 'pdf', slug: 'rotate', seoSlug: 'rotate-pdf', name: 'Rotate PDF', icon: 'RotateCw',
    description: 'Rotate all pages or selected pages by 90, 180 or 270 degrees.', tags: ['rotate', 'turn', 'sideways', 'landscape'],
    kinds: ['pdf'], out: ['PDF'],
    options: [sel('angle', 'Rotate clockwise', [['90', '90°'], ['180', '180°'], ['270', '270°']], '90'),
      text('pages', 'Pages', { default: 'all', placeholder: 'all, or 1-3, 5', help: ranges })] }),
  tool({ category: 'pdf', slug: 'compress', seoSlug: 'compress-pdf', name: 'Compress PDF', icon: 'FileDown', queue: 'heavy',
    description: 'Make a PDF smaller. Optionally aim for a target size such as 2 MB.',
    tags: ['compress', 'smaller', 'reduce size', 'shrink', 'mb', 'kb', 'optimize', 'email'], kinds: ['pdf'], out: ['PDF'], popular: true,
    options: [
      sel('level', 'Compression level', [['lossless', 'Lossless (structure only)'], ['low', 'Low (best quality)'], ['medium', 'Medium (recommended)'], ['high', 'High (smallest)']], 'medium'),
      num('targetKB', 'Target size (KB), optional', { min: 10, max: 200000, placeholder: 'e.g. 2048 for 2 MB', help: 'We try gentler levels first and stop as soon as the file is small enough. Pages of plain text cannot shrink much.' }),
    ] }),
  tool({ category: 'pdf', slug: 'from-images', seoSlug: 'image-to-pdf', name: 'Images to PDF', icon: 'FileImage',
    description: 'Turn JPG, PNG, WebP, HEIC and other images into one PDF.', tags: ['jpg to pdf', 'png to pdf', 'image to pdf', 'photo to pdf', 'scan to pdf'],
    kinds: ['image'], min: 1, max: 30, inputLabel: 'Images (drag to reorder)', out: ['PDF'], popular: true,
    options: [
      sel('pageSize', 'Page size', [['a4', 'A4 (fit image on page)'], ['fit', 'Same size as image']], 'a4'),
      num('margin', 'Margin (points)', { min: 0, max: 100, default: 18, showIf: { field: 'pageSize', equals: 'a4' } }),
    ] }),
  tool({ category: 'pdf', slug: 'to-images', seoSlug: 'pdf-to-jpg', name: 'PDF to images', icon: 'Images', queue: 'heavy',
    description: 'Save PDF pages as JPG or PNG images.', tags: ['pdf to jpg', 'pdf to png', 'pdf to image', 'convert pdf'],
    kinds: ['pdf'], out: ['JPG', 'PNG', 'ZIP'], popular: true,
    options: [
      sel('format', 'Image format', [['png', 'PNG'], ['jpg', 'JPG']], 'png'),
      num('dpi', 'Quality (DPI)', { min: 50, max: 300, default: 150, help: '150 is good for screens, 300 for print.' }),
      text('pages', 'Pages', { default: 'all', placeholder: 'all, or 1-3, 5' }),
    ] }),
  tool({ category: 'pdf', slug: 'to-text', seoSlug: 'pdf-to-text', name: 'PDF to text', icon: 'FileType',
    description: 'Extract the text from a PDF. For scanned PDFs use OCR instead.', tags: ['pdf to txt', 'extract text', 'copy text'],
    kinds: ['pdf'], out: ['TXT'] }),
  tool({ category: 'pdf', slug: 'watermark', seoSlug: 'watermark-pdf', name: 'Add watermark', icon: 'Stamp',
    description: 'Stamp text such as "CONFIDENTIAL" across every page.', tags: ['watermark', 'stamp', 'confidential', 'draft'],
    kinds: ['pdf'], out: ['PDF'],
    options: [
      text('text', 'Watermark text', { required: true, maxLength: 80, placeholder: 'CONFIDENTIAL', help: 'Latin letters, numbers and common symbols.' }),
      sel('placement', 'Placement', [['center', 'Centre of each page'], ['tile', 'Repeated (tiled)']], 'center'),
      num('fontSize', 'Font size', { min: 8, max: 200, default: 48 }),
      num('opacity', 'Opacity (0.05–1)', { min: 0.05, max: 1, default: 0.25, step: 0.05 }),
      num('angle', 'Angle (degrees)', { min: -90, max: 90, default: 45 }),
      color('color', 'Colour', '#888888'),
    ] }),
  tool({ category: 'pdf', slug: 'page-numbers', seoSlug: 'add-page-numbers-to-pdf', name: 'Add page numbers', icon: 'Hash',
    description: 'Number the pages of a PDF.', tags: ['page numbers', 'numbering', 'footer'], kinds: ['pdf'], out: ['PDF'],
    options: [
      text('format', 'Format', { default: '{n}', maxLength: 60, help: 'Use {n} for the page number and {total} for the page count. Example: Page {n} of {total}' }),
      sel('position', 'Position', [['bottom-center', 'Bottom centre'], ['bottom-right', 'Bottom right'], ['bottom-left', 'Bottom left'], ['top-center', 'Top centre'], ['top-right', 'Top right'], ['top-left', 'Top left']], 'bottom-center'),
      num('startAt', 'Start numbering at', { min: 0, max: 100000, default: 1 }),
      num('fontSize', 'Font size', { min: 6, max: 48, default: 11 }),
    ] }),
  tool({ category: 'pdf', slug: 'protect', seoSlug: 'protect-pdf-with-password', name: 'Protect PDF with password', icon: 'Lock',
    description: 'Encrypt a PDF with AES-256 so it needs a password to open.', tags: ['password', 'encrypt', 'lock', 'secure', 'protect'],
    kinds: ['pdf'], out: ['PDF'],
    options: [
      pass('password', 'Password', { required: true, maxLength: 128, help: 'At least 4 characters. We cannot recover a forgotten password.' }),
      bool('allowPrint', 'Allow printing', true), bool('allowCopy', 'Allow copying text', false),
    ] }),
  tool({ category: 'pdf', slug: 'unlock', seoSlug: 'unlock-pdf', name: 'Unlock PDF', icon: 'LockOpen',
    description: 'Remove the password from a PDF you own. You must know the current password.', tags: ['unlock', 'remove password', 'decrypt'],
    kinds: ['pdf'], out: ['PDF'],
    options: [pass('password', 'Current password', { required: true, maxLength: 128, help: 'This tool does not crack or bypass passwords.' })] }),

  // ------------------------------ IMAGE ------------------------------
  tool({ category: 'image', slug: 'convert', seoSlug: 'image-converter', name: 'Convert image', icon: 'Repeat',
    description: 'Convert between JPG, PNG, WebP, GIF, BMP and TIFF. HEIC and AVIF photos can be converted too.',
    tags: ['png to jpg', 'jpg to png', 'webp', 'heic to jpg', 'convert image', 'tiff', 'bmp'], kinds: ['image'], max: 20,
    inputLabel: 'Images', out: ['JPG', 'PNG', 'WebP', 'GIF', 'BMP', 'TIFF'], popular: true,
    options: [
      sel('format', 'Convert to', [['jpg', 'JPG'], ['png', 'PNG'], ['webp', 'WebP'], ['gif', 'GIF'], ['bmp', 'BMP'], ['tiff', 'TIFF']], 'jpg'),
      num('quality', 'Quality', { min: 1, max: 100, default: 90, showIf: { field: 'format', in: ['jpg', 'webp'] } }),
    ] }),
  tool({ category: 'image', slug: 'compress', seoSlug: 'compress-image', name: 'Compress image', icon: 'Minimize2',
    description: 'Shrink JPG, PNG or WebP images. Set a target such as 100 KB for forms and applications.',
    tags: ['compress', 'reduce size', '100 kb', '50 kb', '200 kb', '500 kb', 'smaller image', 'shrink', 'kb', 'optimize'],
    kinds: ['image'], max: 20, inputLabel: 'Images', out: ['JPG', 'PNG', 'WebP'], popular: true,
    options: [
      num('targetKB', 'Target size (KB), optional', { min: 5, max: 50000, placeholder: 'e.g. 100', help: 'Finds the best quality that fits. If needed it also reduces the dimensions.' }),
      num('quality', 'Quality (when no target)', { min: 5, max: 95, default: 75, showIf: { field: 'targetKB', empty: true } }),
      bool('pngLossy', 'Smaller PNGs (reduce to 256 colours)', false),
    ] }),
  tool({ category: 'image', slug: 'resize', seoSlug: 'resize-image', name: 'Resize image', icon: 'Maximize',
    description: 'Change an image to exact pixel dimensions or a percentage.', tags: ['resize', 'dimensions', 'pixels', 'scale', 'change size'],
    kinds: ['image'], max: 20, inputLabel: 'Images', out: ['JPG', 'PNG', 'WebP'],
    options: [
      sel('mode', 'Resize by', [['pixels', 'Pixels'], ['percent', 'Percentage']], 'pixels'),
      num('width', 'Width (px)', { min: 1, max: 20000, showIf: { field: 'mode', equals: 'pixels' } }),
      num('height', 'Height (px)', { min: 1, max: 20000, showIf: { field: 'mode', equals: 'pixels' } }),
      bool('keepAspect', 'Keep proportions', true, { showIf: { field: 'mode', equals: 'pixels' } }),
      num('percent', 'Scale (%)', { min: 1, max: 400, default: 50, showIf: { field: 'mode', equals: 'percent' } }),
      keep,
    ] }),
  tool({ category: 'image', slug: 'crop', seoSlug: 'crop-image', name: 'Crop image', icon: 'Crop',
    description: 'Cut out a rectangle by pixel position and size.', tags: ['crop', 'cut', 'trim image'], kinds: ['image'], max: 20,
    inputLabel: 'Images', out: ['JPG', 'PNG', 'WebP'],
    options: [num('x', 'Left (px)', { min: 0, default: 0 }), num('y', 'Top (px)', { min: 0, default: 0 }),
      num('width', 'Width (px)', { min: 1, required: true }), num('height', 'Height (px)', { min: 1, required: true }), keep] }),
  tool({ category: 'image', slug: 'rotate', seoSlug: 'rotate-flip-image', name: 'Rotate & flip image', icon: 'FlipHorizontal',
    description: 'Rotate by any angle or mirror an image.', tags: ['rotate', 'flip', 'mirror', 'turn image'], kinds: ['image'], max: 20,
    inputLabel: 'Images', out: ['JPG', 'PNG', 'WebP'],
    options: [num('angle', 'Rotate clockwise (degrees)', { min: -360, max: 360, default: 90 }),
      bool('flipH', 'Flip horizontally', false), bool('flipV', 'Flip vertically', false), keep] }),
  tool({ category: 'image', slug: 'adjust', seoSlug: 'edit-image', name: 'Adjust & filters', icon: 'SlidersHorizontal',
    description: 'Brightness, contrast, saturation, sharpness, blur, grayscale and sepia.', tags: ['brightness', 'contrast', 'grayscale', 'black and white', 'sepia', 'blur', 'filter', 'edit photo'],
    kinds: ['image'], max: 20, inputLabel: 'Images', out: ['JPG', 'PNG', 'WebP'],
    options: [
      num('brightness', 'Brightness', { min: 0.1, max: 3, default: 1, step: 0.05, help: '1 = unchanged' }),
      num('contrast', 'Contrast', { min: 0.1, max: 3, default: 1, step: 0.05 }),
      num('saturation', 'Saturation', { min: 0, max: 3, default: 1, step: 0.05 }),
      num('sharpness', 'Sharpness', { min: 0, max: 4, default: 1, step: 0.1 }),
      num('blur', 'Blur radius', { min: 0, max: 20, default: 0, step: 0.5 }),
      bool('grayscale', 'Black & white', false), bool('sepia', 'Sepia', false), keep,
    ] }),
  tool({ category: 'image', slug: 'strip-exif', seoSlug: 'remove-exif-data', name: 'Remove photo metadata (EXIF)', icon: 'ShieldOff',
    description: 'Remove location, camera and other hidden metadata before sharing a photo.', tags: ['exif', 'metadata', 'privacy', 'gps', 'location', 'remove metadata'],
    kinds: ['image'], max: 20, inputLabel: 'Images', out: ['JPG', 'PNG', 'WebP'] }),

  // ------------------------------ QR ------------------------------
  tool({ category: 'qr', slug: 'generate', seoSlug: 'qr-code-generator', name: 'QR code generator', icon: 'QrCode',
    description: 'Create QR codes for links, text, Wi-Fi, contacts, phone, email, WhatsApp, UPI, maps and events. Choose colours, dot style and add a logo.',
    tags: ['qr', 'qr code', 'create qr', 'generate qr', 'wifi qr', 'upi qr', 'whatsapp qr', 'vcard', 'website qr', 'link'],
    kinds: ['image'], min: 0, max: 1, inputLabel: 'Logo for the centre (optional)', out: ['PNG', 'JPG', 'SVG', 'PDF'], popular: true,
    options: [
      sel('qrType', 'QR code type', [['url', 'Website link'], ['text', 'Plain text'], ['wifi', 'Wi-Fi network'], ['vcard', 'Contact (vCard)'], ['phone', 'Phone number'], ['email', 'Email'], ['sms', 'SMS'], ['whatsapp', 'WhatsApp'], ['geo', 'Location (lat/lng)'], ['upi', 'UPI payment'], ['event', 'Calendar event']], 'url'),
      text('data', 'Content', { required: true, maxLength: 1200, placeholder: 'https://example.com', showIf: { field: 'qrType', in: ['url', 'text'] } }),
      text('ssid', 'Network name (SSID)', { maxLength: 64, showIf: { field: 'qrType', equals: 'wifi' } }),
      sel('wifiSecurity', 'Security', [['WPA', 'WPA/WPA2/WPA3'], ['WEP', 'WEP'], ['nopass', 'No password']], 'WPA', { showIf: { field: 'qrType', equals: 'wifi' } }),
      pass('wifiPassword', 'Wi-Fi password', { maxLength: 64, showIf: { field: 'qrType', equals: 'wifi' } }),
      bool('wifiHidden', 'Hidden network', false, { showIf: { field: 'qrType', equals: 'wifi' } }),
      text('firstName', 'First name', { maxLength: 60, showIf: { field: 'qrType', equals: 'vcard' } }),
      text('lastName', 'Last name', { maxLength: 60, showIf: { field: 'qrType', equals: 'vcard' } }),
      text('org', 'Organisation', { maxLength: 80, showIf: { field: 'qrType', equals: 'vcard' } }),
      text('phone', 'Phone number (with country code)', { maxLength: 30, placeholder: '+91 98765 43210', showIf: { field: 'qrType', in: ['vcard', 'phone', 'sms', 'whatsapp'] } }),
      text('email', 'Email address', { maxLength: 120, showIf: { field: 'qrType', in: ['vcard', 'email'] } }),
      text('website', 'Website', { maxLength: 200, showIf: { field: 'qrType', equals: 'vcard' } }),
      text('subject', 'Subject / title', { maxLength: 120, showIf: { field: 'qrType', in: ['email', 'event'] } }),
      text('body', 'Message', { maxLength: 400, showIf: { field: 'qrType', in: ['email', 'sms', 'whatsapp', 'upi'] }, help: 'For UPI this is the payment note.' }),
      num('lat', 'Latitude', { min: -90, max: 90, step: 0.000001, showIf: { field: 'qrType', equals: 'geo' } }),
      num('lng', 'Longitude', { min: -180, max: 180, step: 0.000001, showIf: { field: 'qrType', equals: 'geo' } }),
      text('upiId', 'UPI ID', { maxLength: 80, placeholder: 'name@bank', showIf: { field: 'qrType', equals: 'upi' } }),
      text('upiName', 'Payee name', { maxLength: 80, showIf: { field: 'qrType', equals: 'upi' } }),
      num('upiAmount', 'Amount (₹), optional', { min: 0.01, max: 10000000, step: 0.01, showIf: { field: 'qrType', equals: 'upi' } }),
      text('eventStart', 'Starts', { placeholder: '2026-12-31T18:30', maxLength: 20, showIf: { field: 'qrType', equals: 'event' } }),
      text('eventEnd', 'Ends (optional)', { placeholder: '2026-12-31T20:00', maxLength: 20, showIf: { field: 'qrType', equals: 'event' } }),
      text('location', 'Location', { maxLength: 120, showIf: { field: 'qrType', equals: 'event' } }),
      ...colors().map((c) => c),
      sel('dotStyle', 'Dot style', [['square', 'Square'], ['rounded', 'Rounded'], ['dots', 'Dots']], 'square', { group: 'Appearance' }),
      num('size', 'Size (px)', { min: 128, max: 2048, default: 512, group: 'Appearance' }),
      num('margin', 'Quiet zone (modules)', { min: 0, max: 16, default: 4, group: 'Appearance' }),
      sel('errorCorrection', 'Error correction', [['L', 'Low (7%)'], ['M', 'Medium (15%)'], ['Q', 'Quartile (25%)'], ['H', 'High (30%)']], 'M', { group: 'Appearance' }),
      bool('transparent', 'Transparent background (PNG/SVG)', false, { group: 'Appearance' }),
      sel('format', 'Download as', [['png', 'PNG'], ['svg', 'SVG'], ['jpg', 'JPG'], ['pdf', 'PDF']], 'png', { group: 'Appearance' }),
    ] }),
  tool({ category: 'qr', slug: 'scan', seoSlug: 'qr-code-scanner', name: 'QR code scanner', icon: 'ScanLine',
    description: 'Read QR codes from images, screenshots or PDFs. Links are shown, never opened automatically.',
    tags: ['scan qr', 'read qr', 'qr reader', 'decode qr', 'screenshot'], kinds: ['image', 'pdf'], max: 10, inputLabel: 'Images or PDFs containing QR codes',
    out: ['CSV'], popular: true }),
  tool({ category: 'qr', slug: 'bulk', seoSlug: 'bulk-qr-code-generator', name: 'Bulk QR codes from CSV/Excel', icon: 'Grid3x3', queue: 'heavy',
    description: 'Make one QR code per row for IDs, tickets, inventory or certificates. Download PNGs and a printable label sheet.',
    tags: ['bulk qr', 'csv', 'excel', 'student id', 'inventory', 'labels', 'tickets', 'asset tags'], kinds: ['csv', 'xlsx'],
    inputLabel: 'CSV or Excel file (first row = column names)', out: ['ZIP'],
    options: [
      text('column', 'Column to encode', { placeholder: 'Leave empty to use the first column', maxLength: 80 }),
      sel('errorCorrection', 'Error correction', [['L', 'Low'], ['M', 'Medium'], ['Q', 'Quartile'], ['H', 'High']], 'M'),
      bool('labelSheet', 'Also create a printable label sheet (PDF)', true),
      num('columns', 'Labels per row', { min: 1, max: 6, default: 3, showIf: { field: 'labelSheet', equals: true } }),
      ...colors(),
    ] }),

  // ------------------------------ BARCODE ------------------------------
  tool({ category: 'barcode', slug: 'generate', seoSlug: 'barcode-generator', name: 'Barcode generator', icon: 'Barcode',
    description: 'Create Code 128, Code 39, EAN-13, EAN-8, UPC-A and ITF barcodes with correct check digits.',
    tags: ['barcode', 'code128', 'code 128', 'code39', 'ean13', 'ean 13', 'upc', 'itf', 'generate barcode', 'create barcode'],
    kinds: [], out: ['PNG', 'SVG', 'PDF'], popular: true,
    options: [
      sel('barcodeType', 'Barcode type', [['code128', 'Code 128 (any text)'], ['code39', 'Code 39'], ['ean13', 'EAN-13'], ['ean8', 'EAN-8'], ['upca', 'UPC-A'], ['itf', 'ITF (digits, even count)']], 'code128'),
      text('data', 'Data', { required: true, maxLength: 80, placeholder: 'e.g. 5901234123457', help: 'EAN/UPC: enter all digits or leave off the last check digit and we add it.' }),
      bool('code39Checksum', 'Add Code 39 check character', false, { showIf: { field: 'barcodeType', equals: 'code39' } }),
      bool('showText', 'Show the number below the bars', true),
      sel('format', 'Download as', [['png', 'PNG'], ['svg', 'SVG'], ['pdf', 'PDF']], 'png'),
      num('height', 'Bar height (mm)', { min: 5, max: 60, default: 15, group: 'Appearance' }),
      num('moduleWidth', 'Bar width (mm)', { min: 0.1, max: 1, default: 0.33, step: 0.01, group: 'Appearance' }),
      num('margin', 'Quiet zone (mm)', { min: 0, max: 25, default: 6.5, step: 0.5, group: 'Appearance' }),
      num('fontSize', 'Text size', { min: 4, max: 30, default: 10, group: 'Appearance' }),
      ...colors(),
    ] }),
  tool({ category: 'barcode', slug: 'scan', seoSlug: 'barcode-scanner', name: 'Barcode scanner', icon: 'ScanBarcode',
    description: 'Read barcodes from images, photos or PDFs and export the results to CSV.',
    tags: ['scan barcode', 'read barcode', 'barcode reader', 'decode barcode'], kinds: ['image', 'pdf'], max: 10,
    inputLabel: 'Images or PDFs containing barcodes', out: ['CSV'] }),
  tool({ category: 'barcode', slug: 'bulk', seoSlug: 'bulk-barcode-generator', name: 'Bulk barcodes from CSV/Excel', icon: 'Grid3x3', queue: 'heavy',
    description: 'Create a barcode for every row and download PNGs plus a printable label sheet.',
    tags: ['bulk barcode', 'labels', 'inventory', 'product labels', 'csv', 'excel'], kinds: ['csv', 'xlsx'],
    inputLabel: 'CSV or Excel file (first row = column names)', out: ['ZIP'],
    options: [
      sel('barcodeType', 'Barcode type', [['code128', 'Code 128'], ['code39', 'Code 39'], ['ean13', 'EAN-13'], ['ean8', 'EAN-8'], ['upca', 'UPC-A'], ['itf', 'ITF']], 'code128'),
      text('column', 'Column to encode', { placeholder: 'Leave empty to use the first column', maxLength: 80 }),
      bool('labelSheet', 'Also create a printable label sheet (PDF)', true),
      num('columns', 'Labels per row', { min: 1, max: 6, default: 3, showIf: { field: 'labelSheet', equals: true } }),
      ...colors(),
    ] }),

  // ------------------------------ OCR ------------------------------
  tool({ category: 'ocr', slug: 'image', seoSlug: 'image-to-text-ocr', name: 'Image to text (OCR)', icon: 'ScanText', queue: 'heavy',
    description: 'Extract text from photos and screenshots. Works best on clear, printed text.',
    tags: ['ocr', 'image to text', 'extract text from photo', 'read text', 'hindi ocr', 'screenshot to text'], kinds: ['image'], max: 10,
    inputLabel: 'Images', out: ['TXT'], popular: true,
    options: [sel('language', 'Language', [['eng', 'English'], ['hin', 'Hindi'], ['eng+hin', 'English + Hindi']], 'eng', { help: 'Printed text only. Handwriting is not reliably supported.' })] }),
  tool({ category: 'ocr', slug: 'pdf', seoSlug: 'scanned-pdf-to-searchable-pdf', name: 'Scanned PDF to searchable PDF', icon: 'FileSearch', queue: 'heavy',
    description: 'Run OCR on a scanned PDF so you can search and copy its text, or export the text.',
    tags: ['ocr pdf', 'searchable pdf', 'scanned pdf', 'convert scanned pdf', 'pdf to text ocr'], kinds: ['pdf'], out: ['PDF', 'TXT'], popular: true,
    options: [
      sel('mode', 'Output', [['searchable', 'Searchable PDF'], ['text', 'Plain text (TXT)']], 'searchable'),
      sel('language', 'Language', [['eng', 'English'], ['hin', 'Hindi'], ['eng+hin', 'English + Hindi']], 'eng'),
      text('pages', 'Pages', { default: 'all', placeholder: 'all, or 1-5', help: 'Up to 30 pages per run.' }),
      num('dpi', 'Scan quality (DPI)', { min: 100, max: 300, default: 200 }),
    ] }),

  // ------------------------------ DOCUMENTS ------------------------------
  tool({ category: 'document', slug: 'to-pdf', seoSlug: 'word-to-pdf', name: 'Word, Excel & PowerPoint to PDF', icon: 'FileCheck', queue: 'heavy',
    description: 'Convert DOC, DOCX, XLS, XLSX, PPT, PPTX, ODT, RTF, TXT and CSV files to PDF.',
    tags: ['word to pdf', 'docx to pdf', 'excel to pdf', 'powerpoint to pdf', 'ppt to pdf', 'office to pdf', 'doc to pdf', 'xlsx to pdf'],
    kinds: ['office', 'xlsx', 'csv', 'text'], out: ['PDF'], popular: true }),
  tool({ category: 'document', slug: 'xlsx-to-csv', seoSlug: 'excel-to-csv', name: 'Excel to CSV', icon: 'Table',
    description: 'Export a sheet from an Excel workbook as CSV.', tags: ['xlsx to csv', 'excel to csv', 'export csv'], kinds: ['xlsx'], out: ['CSV'],
    options: [num('sheet', 'Sheet number', { min: 1, max: 100, default: 1 })] }),
  tool({ category: 'document', slug: 'csv-to-xlsx', seoSlug: 'csv-to-excel', name: 'CSV to Excel', icon: 'Table2',
    description: 'Turn a CSV file into an Excel workbook.', tags: ['csv to xlsx', 'csv to excel'], kinds: ['csv'], out: ['XLSX'] }),
];

const COMING_SOON = [
  soon('pdf', 'to-word', 'PDF to Word', 'Convert PDFs to editable Word documents.', 'FileType2', ['pdf to word', 'pdf to docx']),
  soon('pdf', 'to-excel', 'PDF to Excel', 'Extract tables from PDFs into spreadsheets.', 'FileSpreadsheet', ['pdf to excel', 'pdf tables']),
  soon('pdf', 'to-powerpoint', 'PDF to PowerPoint', 'Turn PDF pages into slides.', 'Presentation', ['pdf to ppt']),
  soon('pdf', 'html-to-pdf', 'HTML to PDF', 'Convert web pages and HTML to PDF.', 'Globe', ['html to pdf']),
  soon('pdf', 'edit', 'Edit PDF', 'Add text, images, shapes and annotations.', 'PenSquare', ['edit pdf', 'annotate']),
  soon('pdf', 'redact', 'Redact PDF', 'Permanently remove sensitive content.', 'EyeOff', ['redact', 'blackout']),
  soon('pdf', 'repair', 'Repair PDF', 'Recover damaged PDF files where possible.', 'Wrench', ['repair pdf', 'fix pdf']),
  soon('pdf', 'compare', 'Compare PDFs', 'Highlight differences between two documents.', 'Diff', ['compare documents']),
  soon('image', 'remove-background', 'Remove image background', 'AI background removal with transparent output.', 'Eraser', ['remove background', 'transparent background', 'cutout']),
  soon('image', 'upscale', 'Upscale image', 'Increase resolution with AI.', 'ZoomIn', ['upscale', 'enhance', 'sharpen']),
  soon('image', 'annotate', 'Add text & shapes', 'Annotate images with text, arrows and shapes.', 'Type', ['add text to image', 'watermark image']),
  soon('ocr', 'scanner', 'Document scanner', 'Edge detection, perspective correction and clean-up for phone photos of documents.', 'ScanLine', ['scan document', 'deskew', 'camera scan']),
  soon('qr', 'camera-scan', 'Live camera QR scanner', 'Scan QR codes with your camera.', 'Camera', ['camera scanner']),
  soon('barcode', 'more-formats', 'PDF417, Data Matrix & Aztec', 'Additional 2D barcode formats.', 'Boxes', ['pdf417', 'data matrix', 'aztec']),
  soon('id', 'passport-photo', 'Passport & visa photo maker', 'Country presets, white background and print sheets.', 'IdCard', ['passport photo', 'visa photo', 'id photo']),
  soon('signature', 'sign-pdf', 'Sign PDF', 'Draw, type or upload a visual signature.', 'PenLine', ['sign pdf', 'signature']),
  soon('signature', 'fill-forms', 'Fill PDF forms', 'Fill and flatten PDF forms.', 'FormInput', ['fill form']),
  soon('ai', 'pdf-chat', 'Chat with PDF', 'Ask questions about a document, with page references.', 'MessagesSquare', ['pdf chat', 'ask pdf']),
  soon('ai', 'summarize', 'Summarise document', 'Short summaries, notes and action items.', 'Sparkles', ['summarize', 'summary']),
  soon('ai', 'study-tools', 'Quizzes & flashcards', 'Generate MCQs and flashcards from documents.', 'GraduationCap', ['mcq', 'flashcards', 'quiz']),
];

export const TOOLS = [...AVAILABLE, ...COMING_SOON].map((t) => ({ ...t, schema: buildOptionsSchema(t.options) }));
export const TOOLS_BY_ID = new Map(TOOLS.map((t) => [t.id, t]));

/** Shape sent to the browser. */
export const publicTool = (t) => {
  const { schema, ...rest } = t;
  return rest;
};
