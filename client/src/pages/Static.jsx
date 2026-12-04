import { Link } from 'react-router-dom';
import { useSeo } from '../lib/seo.js';
import { Notice } from '../components/ui.jsx';

const Page = ({ title, description, children, path }) => {
  useSeo({ title: `${title} | Paperlane`, description, path });
  return (
    <article className="mx-auto max-w-3xl">
      <h1 className="text-3xl font-semibold">{title}</h1>
      <div className="mt-6 space-y-4 leading-relaxed text-ink/90 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_a]:text-accent-dark [&_a]:underline [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">{children}</div>
    </article>
  );
};

export function About() {
  return (
    <Page title="About Paperlane" description="What Paperlane is, what it can do today, and what is still planned.">
      <p>Paperlane puts everyday file tools in one place: PDF tools, image tools, QR codes, barcodes, OCR and a few document conversions. Every tool you can use here runs real processing on the server. There are no mock results.</p>
      <h2>What works today</h2>
      <ul>
        <li>PDF: merge, split, extract / delete / rearrange / rotate pages, compress, images ⇄ PDF, PDF to text, watermark, page numbers, password protect and unlock.</li>
        <li>Images: convert, compress to a target size, resize, crop, rotate, adjust, remove EXIF metadata.</li>
        <li>QR codes and barcodes: generate, scan, and bulk-generate from CSV or Excel.</li>
        <li>OCR for printed English text (and Hindi when the Hindi language pack is installed), searchable PDFs.</li>
        <li>Word, Excel, PowerPoint and text to PDF using LibreOffice, plus CSV ⇄ Excel.</li>
      </ul>
      <h2>What is still planned</h2>
      <p>AI tools, background removal, PDF editing and signing, ID photo tools and accounts are on the roadmap. They appear as “Coming soon” and are not switched on until they work.</p>
      <h2>Limits you should know about</h2>
      <ul>
        <li>Converting PDFs back to Word or Excel is hard to do well, so it is not offered yet.</li>
        <li>Office conversions use LibreOffice, so layout can differ slightly from Microsoft Office.</li>
        <li>OCR works best on clear printed text. Handwriting is not reliably supported.</li>
        <li>Barcodes for retail products need numbers officially allocated by GS1. Generating a barcode does not give you the right to use a number.</li>
      </ul>
    </Page>
  );
}

const FAQS = [
  ['Are my files kept?', 'Uploaded files and results are stored under random names and deleted automatically after a short retention period (the default is 60 minutes, and whoever hosts the site can change it). You can delete a job’s files immediately with “Delete my files now”.'],
  ['Do I need an account?', 'No. Tools work for guests. A small cookie keeps your own files and results separate from other visitors. Accounts, history and favourites are planned.'],
  ['Why was my file rejected?', 'We check what a file really contains, not just its name. A file renamed to .pdf that isn’t a PDF is rejected, and so are files over the size limit.'],
  ['Can you unlock any password-protected PDF?', 'No. “Unlock PDF” only removes the password when you enter the correct one. It does not crack or bypass passwords.'],
  ['Why couldn’t my PDF reach the target size?', 'Compression mainly shrinks the images inside a PDF. A PDF that is mostly text, or already optimised, may not get much smaller. We tell you when the target could not be reached.'],
  ['Does OCR support Hindi?', 'Yes, when the Hindi language pack is installed on the server (the Docker image includes it). If it is missing you’ll see a clear message instead of wrong output.'],
  ['Is a visual signature legally binding?', 'Signing tools are not available yet. When they are, a drawn signature is only a picture and is not the same as a cryptographic digital signature.'],
  ['Will scanned QR codes open automatically?', 'Never. We show you what the code contains and you decide whether to open a link.'],
  ['Can I use generated EAN/UPC barcodes on products?', 'The barcode image is valid, but numbers for products sold in shops must be allocated through GS1 or your local GS1 organisation.'],
];
export function FAQ() {
  useSeo({
    title: 'FAQ | Paperlane', description: 'Answers about privacy, limits, OCR, passwords and QR codes.',
    jsonLd: { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQS.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  });
  return (
    <article className="mx-auto max-w-3xl">
      <h1 className="text-3xl font-semibold">Frequently asked questions</h1>
      <div className="mt-6 divide-y divide-line rounded-xl border border-line bg-card">
        {FAQS.map(([q, a]) => (
          <details key={q} className="group px-5 py-4"><summary className="cursor-pointer font-medium">{q}</summary><p className="mt-2 text-muted">{a}</p></details>
        ))}
      </div>
    </article>
  );
}

export function Contact() {
  const email = import.meta.env.VITE_CONTACT_EMAIL;
  return (
    <Page title="Contact" description="How to get in touch about Paperlane.">
      {email
        ? <p>Questions, bug reports or requests? Email <a href={`mailto:${email}`}>{email}</a>.</p>
        : <Notice tone="warn">No contact address is configured yet. The site owner should set <code>VITE_CONTACT_EMAIL</code> when building the client.</Notice>}
      <p>When reporting a problem, please include the tool name, what you expected, and what happened. Please don’t email documents containing sensitive information.</p>
    </Page>
  );
}

export function Privacy() {
  return (
    <Page title="Privacy policy" description="What Paperlane stores, for how long, and why.">
      <Notice tone="warn">This is a starting template that describes how the software behaves. The person running this site must review it, add their legal details, and have it checked before launching publicly.</Notice>
      <h2>Files you upload</h2>
      <p>Files are sent to the server for processing, stored under random names that do not reveal the original name, and are only available to the browser session that uploaded them. They are deleted automatically after the retention period (default 60 minutes) or when you delete them.</p>
      <h2>Cookies</h2>
      <p>One functional, HttpOnly cookie (<code>pl_sid</code>) identifies your anonymous session so you can download your own results. It contains a random value, not personal information. This site includes no advertising or analytics cookies by default.</p>
      <h2>On your device</h2>
      <p>The “recently used” list is stored in your browser’s local storage and never sent to us.</p>
      <h2>Logs</h2>
      <p>Server logs record request details such as time, path and status code for security and debugging. They do not include file contents.</p>
    </Page>
  );
}

export function Terms() {
  return (
    <Page title="Terms of service" description="The rules for using Paperlane.">
      <Notice tone="warn">This is a starting template. The site owner should replace it with terms reviewed by a lawyer.</Notice>
      <h2>Use of the service</h2>
      <p>Only upload files you have the right to process. Do not upload unlawful content, and do not try to disrupt or attack the service. Automated abuse is rate limited.</p>
      <h2>No guarantees</h2>
      <p>Results are provided as is. Check important outputs before relying on them. OCR and format conversions can contain errors. Always keep your original files.</p>
      <h2>Independence</h2>
      <p>This service is not an official government service and is not affiliated with any government or document-issuing authority. Photo-size or document tools are conveniences and do not guarantee acceptance by any authority.</p>
      <p><Link to="/privacy">Read the privacy policy</Link>.</p>
    </Page>
  );
}
