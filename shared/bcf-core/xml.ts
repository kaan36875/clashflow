// Minimal, dependency-light XML helpers used by the BCF reader and writer.
import { XMLParser } from 'fast-xml-parser';

/** A parsed XML element. Attributes are prefixed with "@_", text lives in "#text". */
export type XNode = Record<string, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  textNodeName: '#text',
  processEntities: true,
  ignoreDeclaration: true,
  ignorePiTags: true,
});

/** Strips a UTF-8 BOM and parses XML into a plain object tree. Throws on malformed XML. */
export function parseXml(xml: string): XNode {
  const clean = xml.charCodeAt(0) === 0xfeff ? xml.slice(1) : xml;
  const result: unknown = parser.parse(clean, true);
  if (!isNode(result)) throw new Error('XML root is not an element');
  return result;
}

export function isNode(v: unknown): v is XNode {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function findKey(node: XNode, name: string): string | undefined {
  if (name in node) return name;
  const lower = name.toLowerCase();
  return Object.keys(node).find((k) => k.toLowerCase() === lower);
}

/** All raw values of child elements named `name` (case-insensitive fallback). */
function rawChildren(node: XNode | undefined, name: string): unknown[] {
  if (!node) return [];
  const key = findKey(node, name);
  if (key === undefined) return [];
  const v = node[key];
  if (v === undefined || v === null) return [];
  return Array.isArray(v) ? v : [v];
}

/** Child elements as nodes. Text-only elements are wrapped as {"#text": value}. */
export function children(node: XNode | undefined, name: string): XNode[] {
  return rawChildren(node, name).map((v) => (isNode(v) ? v : { '#text': v === '' ? '' : String(v) }));
}

export function child(node: XNode | undefined, name: string): XNode | undefined {
  return children(node, name)[0];
}

/** Text content of a node. */
export function nodeText(node: XNode | undefined): string | undefined {
  if (!node) return undefined;
  const t = node['#text'];
  if (t === undefined || t === null) return undefined;
  return String(t);
}

/** Text content of the first child named `name`; empty strings become undefined. */
export function text(node: XNode | undefined, name: string): string | undefined {
  const t = nodeText(child(node, name));
  return t === undefined || t === '' ? undefined : t;
}

export function texts(node: XNode | undefined, name: string): string[] {
  return children(node, name)
    .map((c) => nodeText(c))
    .filter((t): t is string => t !== undefined && t !== '');
}

export function attr(node: XNode | undefined, name: string): string | undefined {
  if (!node) return undefined;
  const key = findKey(node, `@_${name}`);
  if (key === undefined) return undefined;
  const v = node[key];
  return v === undefined || v === null || v === '' ? undefined : String(v);
}

// ---------------------------------------------------------------------------
// Writer
// ---------------------------------------------------------------------------

export interface XmlEl {
  name: string;
  attrs: Record<string, string | number | boolean | undefined>;
  children: XmlEl[];
  text?: string;
}

type ChildArg = XmlEl | XmlEl[] | string | number | null | undefined | false;

/** Builds an element. String/number children become text content. */
export function h(name: string, attrs: XmlEl['attrs'] = {}, ...kids: ChildArg[]): XmlEl {
  const el: XmlEl = { name, attrs, children: [] };
  for (const k of kids) {
    if (k === null || k === undefined || k === false) continue;
    if (typeof k === 'string' || typeof k === 'number') el.text = (el.text ?? '') + String(k);
    else if (Array.isArray(k)) el.children.push(...k);
    else el.children.push(k);
  }
  return el;
}

/** Element with text content, or nothing when the value is empty. */
export function opt(name: string, value: string | number | undefined | null): XmlEl | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  return h(name, {}, String(value));
}

export function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function serializeEl(el: XmlEl, depth: number, out: string[]): void {
  const pad = '  '.repeat(depth);
  const attrs = Object.entries(el.attrs)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => ` ${k}="${escapeXml(String(v))}"`)
    .join('');
  if (el.children.length === 0) {
    if (el.text === undefined) out.push(`${pad}<${el.name}${attrs} />`);
    else out.push(`${pad}<${el.name}${attrs}>${escapeXml(el.text)}</${el.name}>`);
    return;
  }
  out.push(`${pad}<${el.name}${attrs}>`);
  for (const c of el.children) serializeEl(c, depth + 1, out);
  out.push(`${pad}</${el.name}>`);
}

export function serializeXml(root: XmlEl): string {
  const out: string[] = ['<?xml version="1.0" encoding="UTF-8"?>'];
  serializeEl(root, 0, out);
  return out.join('\n') + '\n';
}
