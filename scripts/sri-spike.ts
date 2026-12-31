/**
 * SRI electronic invoice spike (ambiente de pruebas only).
 *
 * Generates a fixed test factura XML (v1.1.0), signs it with XAdES-BES using a
 * PKCS#12 certificate from the environment, and optionally sends it to the SRI
 * test web services (recepcion + autorizacion).
 *
 * Usage:
 *   npm run sri:spike -- --dry-run     # generate + sign + verify offline
 *   npm run sri:spike                  # send to SRI pruebas
 *   npm run sri:spike -- --clave=<49>  # query an existing clave de acceso
 *
 * Optional flags: --out=<dir> (default /tmp/sri-spike-out), --secuencial=<9 digits>
 */
import * as crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as forge from 'node-forge';
import { C14nCanonicalization } from 'xml-crypto';
import { DOMParser } from '@xmldom/xmldom';

const DS_NS = 'http://www.w3.org/2000/09/xmldsig#';
const XADES_NS = 'http://uri.etsi.org/01903/v1.3.2#';
const XADES_SIGNED_PROPERTIES_TYPE = 'http://uri.etsi.org/01903#SignedProperties';
const C14N = 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315';
const ENVELOPED = 'http://www.w3.org/2000/09/xmldsig#enveloped-signature';
const SHA1 = 'http://www.w3.org/2000/09/xmldsig#sha1';
const RSA_SHA1 = 'http://www.w3.org/2000/09/xmldsig#rsa-sha1';

const PRUEBAS = {
  recepcion:
    'https://celcer.sri.gob.ec/comprobantes-electronicos-ws/RecepcionComprobantesOffline',
  autorizacion:
    'https://celcer.sri.gob.ec/comprobantes-electronicos-ws/AutorizacionComprobantesOffline',
};

interface Config {
  p12Path: string;
  p12Password: string;
  ruc: string;
  razonSocial: string;
  nombreComercial?: string;
  dirMatriz: string;
  dirEstablecimiento: string;
  estab: string;
  ptoEmi: string;
  obligadoContabilidad: 'SI' | 'NO';
  secuencial: string;
}

interface SigningMaterial {
  privateKeyPem: string;
  certificatePem: string;
  certificateBase64: string;
  certificateDigestBase64: string;
  modulusBase64: string;
  exponentBase64: string;
  issuerName: string;
  serialNumber: string;
  subjectName: string;
}

interface Args {
  dryRun: boolean;
  help: boolean;
  outDir: string;
  secuencial?: string;
  clave?: string;
  selftestSign: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { dryRun: false, help: false, outDir: '/tmp/sri-spike-out', selftestSign: false };
  for (const raw of argv) {
    if (raw === '--dry-run') args.dryRun = true;
    else if (raw === '--help' || raw === '-h') args.help = true;
    else if (raw === '--selftest-sign') args.selftestSign = true;
    else if (raw.startsWith('--out=')) args.outDir = raw.slice('--out='.length);
    else if (raw.startsWith('--secuencial=')) args.secuencial = raw.slice('--secuencial='.length);
    else if (raw.startsWith('--clave=')) args.clave = raw.slice('--clave='.length);
    else throw new Error(`Unknown argument: ${raw}`);
  }
  if (!args.help) assertCompatibleArgs(args);
  return args;
}

/** Rejects options that the selected mode would otherwise drop silently. */
function assertCompatibleArgs(args: Args): void {
  if (args.clave !== undefined && !/^\d{49}$/.test(args.clave)) throw new Error('--clave must be 49 digits');
  const modes = [
    args.dryRun && '--dry-run',
    args.clave !== undefined && '--clave',
    args.selftestSign && '--selftest-sign',
  ].filter(Boolean);
  if (modes.length > 1) throw new Error(`Options cannot be combined: ${modes.join(', ')}`);
  if (args.secuencial !== undefined && (args.clave !== undefined || args.selftestSign)) {
    throw new Error(`--secuencial cannot be combined with ${modes[0]}`);
  }
}

function printHelp(): void {
  console.log(
    [
      'SRI spike (ambiente de pruebas)',
      '',
      '  npm run sri:spike -- --dry-run     genera el XML, firma y valida la firma (sin red)',
      '  npm run sri:spike                  envia a recepcion y consulta autorizacion',
      '  npm run sri:spike -- --clave=<49>  consulta la autorizacion de una clave',
      '  npm run sri:spike -- --selftest-sign  firma y verifica con una clave efimera en memoria',
      '',
      'Flags: --out=<dir> (default /tmp/sri-spike-out), --secuencial=<9 digitos>',
      'Variables requeridas: SRI_P12_PATH, SRI_P12_PASSWORD, SRI_RUC, SRI_RAZON_SOCIAL, SRI_DIR_MATRIZ',
    ].join('\n'),
  );
}

function loadConfig(args: Args): Config {
  const env = process.env;
  const required = ['SRI_P12_PATH', 'SRI_P12_PASSWORD', 'SRI_RUC', 'SRI_RAZON_SOCIAL', 'SRI_DIR_MATRIZ'];
  const missing = required.filter((name) => !env[name]);
  if (missing.length > 0) {
    throw new Error(`Missing environment variables: ${missing.join(', ')}`);
  }
  const ambiente = env.SRI_AMBIENTE ?? '1';
  if (ambiente !== '1') {
    throw new Error('This spike only runs in the SRI pruebas environment (SRI_AMBIENTE=1)');
  }
  const ruc = env.SRI_RUC!;
  if (!/^\d{13}$/.test(ruc)) throw new Error('SRI_RUC must be 13 digits');
  const estab = env.SRI_ESTAB ?? '001';
  const ptoEmi = env.SRI_PTO_EMI ?? '001';
  if (!/^\d{3}$/.test(estab) || !/^\d{3}$/.test(ptoEmi)) {
    throw new Error('SRI_ESTAB and SRI_PTO_EMI must be 3 digits');
  }
  const obligado = (env.SRI_OBLIGADO_CONTABILIDAD ?? 'NO').toUpperCase();
  if (obligado !== 'SI' && obligado !== 'NO') {
    throw new Error('SRI_OBLIGADO_CONTABILIDAD must be SI or NO');
  }
  const secuencial = args.secuencial ?? env.SRI_SECUENCIAL ?? randomSecuencial();
  if (!/^\d{9}$/.test(secuencial)) throw new Error('secuencial must be 9 digits');
  return {
    p12Path: env.SRI_P12_PATH!,
    p12Password: env.SRI_P12_PASSWORD!,
    ruc,
    razonSocial: env.SRI_RAZON_SOCIAL!,
    nombreComercial: env.SRI_NOMBRE_COMERCIAL,
    dirMatriz: env.SRI_DIR_MATRIZ!,
    dirEstablecimiento: env.SRI_DIR_ESTABLECIMIENTO ?? env.SRI_DIR_MATRIZ!,
    estab,
    ptoEmi,
    obligadoContabilidad: obligado,
    secuencial,
  };
}

function randomSecuencial(): string {
  return String(crypto.randomInt(1, 1_000_000_000)).padStart(9, '0');
}

function randomCodigoNumerico(): string {
  return String(crypto.randomInt(0, 100_000_000)).padStart(8, '0');
}

/** Modulo 11 with weights 2..7 from right to left, per SRI ficha tecnica table 1. */
function dvModulo11(base: string): string {
  if (!/^\d+$/.test(base)) throw new Error('dvModulo11 expects digits only');
  const weights = [2, 3, 4, 5, 6, 7];
  let sum = 0;
  for (let i = base.length - 1, k = 0; i >= 0; i -= 1, k += 1) {
    sum += Number(base[i]) * weights[k % weights.length];
  }
  const remainder = sum % 11;
  let dv = 11 - remainder;
  if (dv === 11) dv = 0;
  if (dv === 10) dv = 1;
  return String(dv);
}

function ddmmaaaa(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = String(date.getFullYear());
  return `${dd}${mm}${yyyy}`;
}

function ddmmaaaaSlashed(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${date.getFullYear()}`;
}

function buildClaveAcceso(params: {
  fecha: Date;
  tipoComprobante: string;
  ruc: string;
  ambiente: string;
  serie: string;
  secuencial: string;
  codigoNumerico: string;
  tipoEmision: string;
}): string {
  const base =
    ddmmaaaa(params.fecha) +
    params.tipoComprobante.padStart(2, '0') +
    params.ruc +
    params.ambiente +
    params.serie +
    params.secuencial +
    params.codigoNumerico +
    params.tipoEmision;
  if (base.length !== 48) throw new Error(`Clave base must be 48 digits, got ${base.length}`);
  return base + dvModulo11(base);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildFacturaXml(config: Config, fecha: Date, claveAcceso: string): string {
  const BASE = '10.00';
  const IVA = '1.50';
  const TOTAL = '11.50';
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<factura id="comprobante" version="1.1.0">',
    '  <infoTributaria>',
    '    <ambiente>1</ambiente>',
    '    <tipoEmision>1</tipoEmision>',
    `    <razonSocial>${escapeXml(config.razonSocial)}</razonSocial>`,
  ];
  if (config.nombreComercial) {
    lines.push(`    <nombreComercial>${escapeXml(config.nombreComercial)}</nombreComercial>`);
  }
  lines.push(
    `    <ruc>${config.ruc}</ruc>`,
    `    <claveAcceso>${claveAcceso}</claveAcceso>`,
    '    <codDoc>01</codDoc>',
    `    <estab>${config.estab}</estab>`,
    `    <ptoEmi>${config.ptoEmi}</ptoEmi>`,
    `    <secuencial>${config.secuencial}</secuencial>`,
    `    <dirMatriz>${escapeXml(config.dirMatriz)}</dirMatriz>`,
    '  </infoTributaria>',
    '  <infoFactura>',
    `    <fechaEmision>${ddmmaaaaSlashed(fecha)}</fechaEmision>`,
    `    <dirEstablecimiento>${escapeXml(config.dirEstablecimiento)}</dirEstablecimiento>`,
    `    <obligadoContabilidad>${config.obligadoContabilidad}</obligadoContabilidad>`,
    '    <tipoIdentificacionComprador>07</tipoIdentificacionComprador>',
    '    <razonSocialComprador>CONSUMIDOR FINAL</razonSocialComprador>',
    '    <identificacionComprador>9999999999999</identificacionComprador>',
    `    <totalSinImpuestos>${BASE}</totalSinImpuestos>`,
    '    <totalDescuento>0.00</totalDescuento>',
    '    <totalConImpuestos>',
    '      <totalImpuesto>',
    '        <codigo>2</codigo>',
    '        <codigoPorcentaje>4</codigoPorcentaje>',
    `        <baseImponible>${BASE}</baseImponible>`,
    `        <valor>${IVA}</valor>`,
    '      </totalImpuesto>',
    '    </totalConImpuestos>',
    '    <propina>0.00</propina>',
    `    <importeTotal>${TOTAL}</importeTotal>`,
    '    <moneda>DOLAR</moneda>',
    '    <pagos>',
    '      <pago>',
    '        <formaPago>01</formaPago>',
    `        <total>${TOTAL}</total>`,
    '      </pago>',
    '    </pagos>',
    '  </infoFactura>',
    '  <detalles>',
    '    <detalle>',
    '      <codigoPrincipal>SPIKE-001</codigoPrincipal>',
    '      <descripcion>Servicio de prueba SRI (spike)</descripcion>',
    '      <cantidad>1.00</cantidad>',
    `      <precioUnitario>${BASE}</precioUnitario>`,
    '      <descuento>0.00</descuento>',
    `      <precioTotalSinImpuesto>${BASE}</precioTotalSinImpuesto>`,
    '      <impuestos>',
    '        <impuesto>',
    '          <codigo>2</codigo>',
    '          <codigoPorcentaje>4</codigoPorcentaje>',
    '          <tarifa>15.00</tarifa>',
    `          <baseImponible>${BASE}</baseImponible>`,
    `          <valor>${IVA}</valor>`,
    '        </impuesto>',
    '      </impuestos>',
    '    </detalle>',
    '  </detalles>',
    '</factura>',
  );
  return lines.join('\n');
}

function modulusAndExponent(certificatePem: string): { modulusBase64: string; exponentBase64: string } {
  const jwk = crypto.createPublicKey(certificatePem).export({ format: 'jwk' }) as { n?: string; e?: string };
  if (!jwk.n || !jwk.e) throw new Error('The certificate key is not an RSA key');
  return {
    modulusBase64: Buffer.from(jwk.n, 'base64url').toString('base64'),
    exponentBase64: Buffer.from(jwk.e, 'base64url').toString('base64'),
  };
}

function materialFromCertificate(privateKey: forge.pki.PrivateKey, certificate: forge.pki.Certificate): SigningMaterial {
  const privateKeyPem = forge.pki.privateKeyToPem(privateKey);
  const certificatePem = forge.pki.certificateToPem(certificate);
  const certificateBase64 = certificatePem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const certificateDigestBase64 = crypto
    .createHash('sha1')
    .update(Buffer.from(certificateBase64, 'base64'))
    .digest('base64');
  const issuerName = certificate.issuer.attributes
    .slice()
    .reverse()
    .map((attr) => `${attr.shortName ?? attr.name}=${String(attr.value).replace(/,/g, '\\,')}`)
    .join(',');
  const serialNumber = BigInt(`0x${certificate.serialNumber}`).toString();
  const subjectName = certificate.subject.attributes
    .slice()
    .reverse()
    .map((attr) => `${attr.shortName ?? attr.name}=${String(attr.value)}`)
    .join(',');
  return {
    privateKeyPem,
    certificatePem,
    certificateBase64,
    certificateDigestBase64,
    ...modulusAndExponent(certificatePem),
    issuerName,
    serialNumber,
    subjectName,
  };
}

/** Ephemeral self-signed material for offline verification only (never written to disk). */
function ephemeralMaterial(): SigningMaterial {
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const certificate = forge.pki.createCertificate();
  certificate.publicKey = keys.publicKey;
  certificate.serialNumber = '01';
  certificate.validity.notBefore = new Date(Date.now() - 86_400_000);
  certificate.validity.notAfter = new Date(Date.now() + 86_400_000);
  const attrs = [
    { name: 'commonName', value: 'EMISOR PRUEBA SPIKE' },
    { name: 'organizationName', value: 'SPIKE TEST' },
    { shortName: 'C', value: 'EC' },
  ];
  certificate.setSubject(attrs);
  certificate.setIssuer(attrs);
  certificate.sign(keys.privateKey, forge.md.sha256.create());
  return materialFromCertificate(keys.privateKey, certificate);
}

/** Extract PEM blocks from a PKCS#12 file with the local openssl (handles modern PBES2/AES files). */
function extractP12Pem(p12Path: string, password: string): string {
  const run = (extra: string[]): string =>
    execFileSync('openssl', ['pkcs12', '-in', p12Path, '-passin', 'env:SRI_P12_PASSWORD', '-nodes', ...extra], {
      env: { ...process.env, SRI_P12_PASSWORD: password },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 16 * 1024 * 1024,
    });
  try {
    return run([]);
  } catch {
    try {
      return run(['-legacy']);
    } catch (error) {
      const detail = error instanceof Error ? error.message.split('\n')[0] : String(error);
      throw new Error(`No se pudo leer el PKCS#12 (${detail}). Revisar SRI_P12_PATH y SRI_P12_PASSWORD.`);
    }
  }
}

function loadSigningMaterial(p12Path: string, password: string): SigningMaterial {
  const dump = extractP12Pem(p12Path, password);
  const pemBlocks = dump.match(/-----BEGIN [A-Z ]+-----[\s\S]*?-----END [A-Z ]+-----/g) ?? [];
  const certBlocks = pemBlocks.filter((block) => block.startsWith('-----BEGIN CERTIFICATE-----'));
  const keyBlocks = pemBlocks.filter((block) => /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(block));
  if (keyBlocks.length === 0) throw new Error('No private key found in the PKCS#12 file');
  if (certBlocks.length === 0) throw new Error('No certificate found in the PKCS#12 file');

  const privateKeyPem = `${keyBlocks[0]}\n`;
  const keyPublicSpki = crypto.createPublicKey(privateKeyPem).export({ type: 'spki', format: 'der' });
  const chosenPem =
    certBlocks.find((pem) => {
      try {
        return new crypto.X509Certificate(pem)
          .publicKey.export({ type: 'spki', format: 'der' })
          .equals(keyPublicSpki);
      } catch {
        return false;
      }
    }) ?? certBlocks[0];

  const x509 = new crypto.X509Certificate(chosenPem);
  const certificatePem = x509.toString();
  const certificateBase64 = certificatePem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const certificateDigestBase64 = crypto.createHash('sha1').update(x509.raw).digest('base64');

  return {
    privateKeyPem,
    certificatePem,
    certificateBase64,
    certificateDigestBase64,
    ...modulusAndExponent(certificatePem),
    issuerName: x509.issuer.replace(/\n/g, ','),
    serialNumber: BigInt(`0x${x509.serialNumber}`).toString(),
    subjectName: x509.subject.replace(/\n/g, ','),
  };
}

function c14n(xml: string, inherited: Array<{ prefix?: string; uri: string }> = []): string {
  let prepared = xml;
  if (inherited.length > 0) {
    const declarations = inherited
      .map((ns) => ` xmlns${ns.prefix ? `:${ns.prefix}` : ''}="${ns.uri}"`)
      .join('');
    prepared = xml.replace(/^(\s*<[^?!\s/>]+)/, `$1${declarations}`);
  }
  const doc = new DOMParser().parseFromString(prepared, 'text/xml');
  return String(new C14nCanonicalization().process(doc.documentElement, {}));
}

function signFactura(xml: string, material: SigningMaterial): { signedXml: string; verified: boolean } {
  const uuid = crypto.randomUUID();
  const invoiceTagRefId = `DocumentRef-${uuid}`;
  const keyInfoTagId = `Certificate-${uuid}`;
  const keyInfoRefTagId = `CertificateRef-${uuid}`;
  const signedInfoTagId = `SignedInfo-${uuid}`;
  const signedPropertiesRefTagId = `SignedPropertiesRef-${uuid}`;
  const signedPropertiesTagId = `SignedProperties-${uuid}`;
  const signatureTagId = `Signature-${uuid}`;
  const signatureObjectTagId = `SignatureObject-${uuid}`;
  const signatureValueTagId = `SignatureValue-${uuid}`;
  const signingTime = new Date().toISOString();

  const keyInfoTag =
    `<ds:KeyInfo Id="${keyInfoTagId}">` +
    `<ds:X509Data><ds:X509Certificate>${material.certificateBase64}</ds:X509Certificate></ds:X509Data>` +
    `<ds:KeyValue><ds:RSAKeyValue><ds:Modulus>${material.modulusBase64}</ds:Modulus>` +
    `<ds:Exponent>${material.exponentBase64}</ds:Exponent></ds:RSAKeyValue></ds:KeyValue>` +
    '</ds:KeyInfo>';

  const signedPropertiesTag =
    `<xades:SignedProperties Id="${signedPropertiesTagId}">` +
    '<xades:SignedSignatureProperties>' +
    `<xades:SigningTime>${signingTime}</xades:SigningTime>` +
    '<xades:SigningCertificate><xades:Cert>' +
    `<xades:CertDigest><ds:DigestMethod Algorithm="${SHA1}"/>` +
    `<ds:DigestValue>${material.certificateDigestBase64}</ds:DigestValue></xades:CertDigest>` +
    `<xades:IssuerSerial><ds:X509IssuerName>${escapeXml(material.issuerName)}</ds:X509IssuerName>` +
    `<ds:X509SerialNumber>${material.serialNumber}</ds:X509SerialNumber></xades:IssuerSerial>` +
    '</xades:Cert></xades:SigningCertificate>' +
    '</xades:SignedSignatureProperties>' +
    '<xades:SignedDataObjectProperties>' +
    `<xades:DataObjectFormat ObjectReference="#${invoiceTagRefId}">` +
    '<xades:Description>Firma digital</xades:Description>' +
    '<xades:MimeType>text/xml</xades:MimeType>' +
    '<xades:Encoding>UTF-8</xades:Encoding>' +
    '</xades:DataObjectFormat>' +
    '</xades:SignedDataObjectProperties>' +
    '</xades:SignedProperties>';

  const invoiceHash = crypto.createHash('sha1').update(c14n(xml), 'utf8').digest('base64');
  const signedPropertiesHash = crypto
    .createHash('sha1')
    .update(c14n(signedPropertiesTag, [{ prefix: 'xades', uri: XADES_NS }, { prefix: 'ds', uri: DS_NS }]), 'utf8')
    .digest('base64');
  const keyInfoHash = crypto
    .createHash('sha1')
    .update(c14n(keyInfoTag, [{ prefix: 'ds', uri: DS_NS }]), 'utf8')
    .digest('base64');

  const signedInfoTag =
    `<ds:SignedInfo Id="${signedInfoTagId}">` +
    `<ds:CanonicalizationMethod Algorithm="${C14N}"/>` +
    `<ds:SignatureMethod Algorithm="${RSA_SHA1}"/>` +
    `<ds:Reference Id="${invoiceTagRefId}" URI="#comprobante">` +
    `<ds:Transforms><ds:Transform Algorithm="${ENVELOPED}"/></ds:Transforms>` +
    `<ds:DigestMethod Algorithm="${SHA1}"/><ds:DigestValue>${invoiceHash}</ds:DigestValue>` +
    '</ds:Reference>' +
    `<ds:Reference Id="${signedPropertiesRefTagId}" Type="${XADES_SIGNED_PROPERTIES_TYPE}" URI="#${signedPropertiesTagId}">` +
    `<ds:DigestMethod Algorithm="${SHA1}"/><ds:DigestValue>${signedPropertiesHash}</ds:DigestValue>` +
    '</ds:Reference>' +
    `<ds:Reference Id="${keyInfoRefTagId}" URI="#${keyInfoTagId}">` +
    `<ds:DigestMethod Algorithm="${SHA1}"/><ds:DigestValue>${keyInfoHash}</ds:DigestValue>` +
    '</ds:Reference>' +
    '</ds:SignedInfo>';

  const canonicalSignedInfo = c14n(signedInfoTag, [{ prefix: 'ds', uri: DS_NS }]);
  const signatureValue = crypto
    .sign('sha1', Buffer.from(canonicalSignedInfo, 'utf8'), material.privateKeyPem)
    .toString('base64');

  const signatureTag =
    `<ds:Signature xmlns:ds="${DS_NS}" Id="${signatureTagId}">` +
    signedInfoTag +
    `<ds:SignatureValue Id="${signatureValueTagId}">${signatureValue}</ds:SignatureValue>` +
    keyInfoTag +
    `<ds:Object Id="${signatureObjectTagId}">` +
    `<xades:QualifyingProperties xmlns:xades="${XADES_NS}" Target="#${signatureTagId}">` +
    signedPropertiesTag +
    '</xades:QualifyingProperties>' +
    '</ds:Object>' +
    '</ds:Signature>';

  const signedXml = xml.replace('</factura>', `${signatureTag}</factura>`);
  const verified = crypto.verify(
    'sha1',
    Buffer.from(canonicalSignedInfo, 'utf8'),
    crypto.createPublicKey(material.certificatePem),
    Buffer.from(signatureValue, 'base64'),
  );
  return { signedXml, verified };
}

function selfTest(): void {
  const fromFicha = dvModulo11('41261533');
  if (fromFicha !== '6') {
    throw new Error(`modulo 11 self-test failed: expected 6, got ${fromFicha}`);
  }
  const sample = buildClaveAcceso({
    fecha: new Date(2013, 2, 4),
    tipoComprobante: '01',
    ruc: '1768153530001',
    ambiente: '1',
    serie: '001501',
    secuencial: '000000008',
    codigoNumerico: '12345678',
    tipoEmision: '1',
  });
  if (sample.length !== 49 || sample.slice(0, 48) !== '040320130117681535300011001501000000008123456781') {
    throw new Error(`clave de acceso self-test failed: ${sample}`);
  }
}

function soapEnvelope(body: string): string {
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/">' +
    `<soapenv:Header/><soapenv:Body>${body}</soapenv:Body>` +
    '</soapenv:Envelope>'
  );
}

async function postSoap(url: string, body: string): Promise<string> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/xml; charset=utf-8', SOAPAction: '""' },
    body,
    signal: AbortSignal.timeout(30_000),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} from ${url}: ${text.slice(0, 300)}`);
  }
  return text;
}

function firstTag(xml: string, tag: string): string | null {
  const match = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`));
  return match ? match[1].trim() : null;
}

function allBlocks(xml: string, tag: string): string[] {
  const blocks: string[] = [];
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g');
  let match: RegExpExecArray | null;
  while ((match = re.exec(xml)) !== null) blocks.push(match[1]);
  return blocks;
}

function firstPlainTag(xml: string, tag: string): string | undefined {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([^<]*)</${tag}>`).exec(xml);
  return match ? match[1].trim() : undefined;
}

function printMessages(xml: string): void {
  const idRe = /<identificador>([^<]*)<\/identificador>/g;
  let found = false;
  let match: RegExpExecArray | null;
  while ((match = idRe.exec(xml)) !== null) {
    found = true;
    const rest = xml.slice(match.index);
    const start = match.index;
    const afterId = rest.slice('<identificador>'.length);
    const nextIdOffset = afterId.search(/<identificador>/);
    const candidates = [rest.indexOf('</mensajes>')];
    if (nextIdOffset >= 0) candidates.push(match[0].length + nextIdOffset);
    const positive = candidates.filter((index) => index >= 0);
    const end = positive.length > 0 ? Math.min(...positive) : rest.length;
    const segment = xml.slice(start, start + end);
    const texto = firstPlainTag(segment, 'mensaje') ?? '';
    const informacion = firstPlainTag(segment, 'informacionAdicional') ?? '';
    const tipo = firstPlainTag(segment, 'tipo') ?? '';
    console.log(
      `  - [${match[1].trim()}]${tipo ? ` ${tipo}` : ''}: ${texto}${informacion ? ` (${informacion})` : ''}`,
    );
  }
  if (!found) {
    const plainMessages = [...xml.matchAll(/<mensaje>([^<]*)<\/mensaje>/g)].map((m) => m[1].trim()).filter(Boolean);
    for (const message of plainMessages) console.log(`  - ${message}`);
    if (plainMessages.length === 0) console.log('  (sin mensajes del SRI)');
  }
}

async function sendRecepcion(signedXml: string): Promise<string> {
  const body =
    '<ns2:validarComprobante xmlns:ns2="http://ec.gob.sri.ws.recepcion">' +
    `<xml>${Buffer.from(signedXml, 'utf8').toString('base64')}</xml>` +
    '</ns2:validarComprobante>';
  return postSoap(PRUEBAS.recepcion, soapEnvelope(body));
}

async function queryAutorizacion(claveAcceso: string): Promise<string> {
  const body =
    '<ns2:autorizacionComprobante xmlns:ns2="http://ec.gob.sri.ws.autorizacion">' +
    `<claveAccesoComprobante>${claveAcceso}</claveAccesoComprobante>` +
    '</ns2:autorizacionComprobante>';
  return postSoap(PRUEBAS.autorizacion, soapEnvelope(body));
}

function saveFile(dir: string, name: string, content: string): string {
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, name);
  fs.writeFileSync(target, content, 'utf8');
  return target;
}

async function run(): Promise<number> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return 0;
  }

  if (args.selftestSign) {
    selfTest();
    const config: Config = {
      p12Path: '',
      p12Password: '',
      ruc: '1712345678001',
      razonSocial: 'EMISOR PRUEBA',
      dirMatriz: 'Quito',
      dirEstablecimiento: 'Quito',
      estab: '001',
      ptoEmi: '001',
      obligadoContabilidad: 'NO',
      secuencial: '000000001',
    };
    const fecha = new Date(2026, 11, 31);
    const claveAcceso = buildClaveAcceso({
      fecha,
      tipoComprobante: '01',
      ruc: config.ruc,
      ambiente: '1',
      serie: '001001',
      secuencial: config.secuencial,
      codigoNumerico: '12345678',
      tipoEmision: '1',
    });
    const xml = buildFacturaXml(config, fecha, claveAcceso);
    const material = ephemeralMaterial();
    const { signedXml, verified } = signFactura(xml, material);
    console.log(`Clave de acceso: ${claveAcceso} (${claveAcceso.length} digitos)`);
    console.log(`Firma XAdES-BES con clave efimera: ${verified ? 'valida' : 'INVALIDA'}`);
    const saved = saveFile(args.outDir, `selftest-${claveAcceso}.xml`, signedXml);
    console.log(`XML de autoprueba: ${saved}`);
    return verified ? 0 : 1;
  }

  if (args.clave !== undefined) {
    selfTest();
    const response = await queryAutorizacion(args.clave);
    const autorizacion = firstTag(response, 'autorizacion');
    if (!autorizacion) {
      console.log(`Sin autorizacion todavia para ${args.clave}`);
      console.log(`  numeroComprobantes: ${firstTag(response, 'numeroComprobantes') ?? '?'}`);
      return 1;
    }
    const estado = firstTag(autorizacion, 'estado') ?? '?';
    console.log(`Clave: ${args.clave}`);
    console.log(`Autorizacion: ${estado}`);
    console.log(`  numeroAutorizacion: ${firstTag(autorizacion, 'numeroAutorizacion') ?? '-'}`);
    console.log(`  fechaAutorizacion: ${firstTag(autorizacion, 'fechaAutorizacion') ?? '-'}`);
    const comprobante = firstTag(autorizacion, 'comprobante');
    if (comprobante) {
      const saved = saveFile(args.outDir, `autorizado-${args.clave}.xml`, comprobante);
      console.log(`  comprobante autorizado: ${saved}`);
    }
    printMessages(autorizacion);
    return estado === 'AUTORIZADO' ? 0 : 1;
  }

  selfTest();
  const config = loadConfig(args);
  const fecha = new Date();
  const claveAcceso = buildClaveAcceso({
    fecha,
    tipoComprobante: '01',
    ruc: config.ruc,
    ambiente: '1',
    serie: `${config.estab}${config.ptoEmi}`,
    secuencial: config.secuencial,
    codigoNumerico: randomCodigoNumerico(),
    tipoEmision: '1',
  });
  const xml = buildFacturaXml(config, fecha, claveAcceso);
  const material = loadSigningMaterial(config.p12Path, config.p12Password);
  const { signedXml, verified } = signFactura(xml, material);

  console.log(`Clave de acceso: ${claveAcceso}`);
  console.log(`Secuencial: ${config.secuencial} (${config.estab}-${config.ptoEmi})`);
  console.log(`Titular del certificado: ${material.subjectName}`);
  console.log(`Firma electronica: ${verified ? 'valida (XAdES-BES, verificada localmente)' : 'INVALIDA'}`);
  const signedPath = saveFile(args.outDir, `factura-${claveAcceso}.xml`, signedXml);
  console.log(`XML firmado: ${signedPath}`);

  if (!verified) return 1;
  if (args.dryRun) {
    console.log('Dry run: no se envio nada al SRI.');
    return 0;
  }

  console.log('\nEnviando a recepcion (ambiente de pruebas)...');
  const recepcion = await sendRecepcion(signedXml);
  const recepcionPath = saveFile(args.outDir, `recepcion-${claveAcceso}.xml`, recepcion);
  const estadoRecepcion = firstTag(recepcion, 'estado') ?? 'DESCONOCIDO';
  console.log(`Recepcion: ${estadoRecepcion}`);
  console.log(`  respuesta: ${recepcionPath}`);
  if (estadoRecepcion !== 'RECIBIDA') {
    printMessages(recepcion);
    return 1;
  }

  console.log('\nConsultando autorizacion...');
  const respuesta = await queryAutorizacion(claveAcceso);
  const respuestaPath = saveFile(args.outDir, `autorizacion-${claveAcceso}.xml`, respuesta);
  console.log(`  respuesta: ${respuestaPath}`);
  const autorizacion = firstTag(respuesta, 'autorizacion');
  if (!autorizacion) {
    console.log(`Sin autorizacion todavia (numeroComprobantes: ${firstTag(respuesta, 'numeroComprobantes') ?? '?'}).`);
    console.log(`Reintentar con: npm run sri:spike -- --clave=${claveAcceso}`);
    return 1;
  }
  const estado = firstTag(autorizacion, 'estado') ?? '?';
  console.log(`Autorizacion: ${estado}`);
  console.log(`  numeroAutorizacion: ${firstTag(autorizacion, 'numeroAutorizacion') ?? '-'}`);
  console.log(`  fechaAutorizacion: ${firstTag(autorizacion, 'fechaAutorizacion') ?? '-'}`);
  const comprobante = firstTag(autorizacion, 'comprobante');
  if (comprobante) {
    const saved = saveFile(args.outDir, `autorizado-${claveAcceso}.xml`, comprobante);
    console.log(`  comprobante autorizado: ${saved}`);
  }
  printMessages(autorizacion);
  return estado === 'AUTORIZADO' ? 0 : 1;
}

run()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
