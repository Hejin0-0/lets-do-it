import { readFile } from 'node:fs/promises';
import { carvedSwans } from '../src/baths/sculpture.js';

const file = new URL('../public/baths/fountain.glb', import.meta.url);
const bytes = await readFile(file);
const original = await carvedSwans(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
export const sculpture = () => original.clone();
