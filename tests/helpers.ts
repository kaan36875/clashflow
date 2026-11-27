import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const ROOT = join(__dirname, '..');
export const fixture = (...p: string[]): Uint8Array => new Uint8Array(readFileSync(join(ROOT, 'fixtures', 'bcf', ...p)));
export const demo = (name: string): Uint8Array => new Uint8Array(readFileSync(join(ROOT, 'demo', name)));
export const listFixtures = (dir: string): string[] => readdirSync(join(ROOT, 'fixtures', 'bcf', dir));
export const xsd = (name: string): string => readFileSync(join(ROOT, 'fixtures', 'xsd', '2.1', name), 'utf8');
