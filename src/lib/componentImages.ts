import { assetPath } from '@/lib/utils';

export interface ComponentImageSet { card: string; hero: string; }

const C = '/images/components/640x440/';
const H = '/images/components/800x800/';

const ENTRIES: [string, string, string][] = [
  ['dynamic spec development',
    'Dynamic spec development 640x440_3604.png',
    'Dynamic spec development 800x800_3604.png'],
  ['capability and industry solutions library',
    'capability and industry solutions library 640x440_3604.png',
    'capability and industry solutions library 800x800_3604.png'],
  ['components library',
    'components library 640x440_2069.png',
    'components library 800x800_2069.png'],
  ['context library',
    'context library 640x440_3604.png',
    'context library 800x800_3604.png'],
  ['developer experience',
    'developer experience 640x440_3604.png',
    'developer experience 800x800_3604.png'],
  ['requirements capture & enrichment',
    'req captura and enrichment 640x440_3604.png',
    'req captura and enrichment 800x800_3604.png'],
  ['reverse engineering',
    'reverse engineering 640x440_3604.png',
    'reverse engineering 800x800_3604.png'],
  // NOTE: 800x800 filename has a typo — 'runtime ops 800 800_3604.png' (space not x)
  ['runtime operations',
    'runtime ops 640x440_3604.png',
    'runtime ops 800 800_3604.png'],
  ['spec-to-code',
    'spec to code 640x440_3604.png',
    'spec to code 800x800_3604.png'],
  ['llms & slms',
    'ai engine 640x440_3604.png',
    'ai engine 800x800_3604_3604.png'],
  ['control plane',
    'control plane 640x440_3604.png',
    'control plane 800x800_3604.png'],
];

const map: Record<string, ComponentImageSet> = {};
for (const [key, cardFile, heroFile] of ENTRIES) {
  map[key] = { card: assetPath(C + cardFile), hero: assetPath(H + heroFile) };
}

map['capabilities & industry solutions']   = map['capability and industry solutions library'];
map['capabilities and industry solutions']  = map['capability and industry solutions library'];
map['requirements capture and enrichment']  = map['requirements capture & enrichment'];
map['req capture and enrichment']           = map['requirements capture & enrichment'];
map['req captura and enrichment']           = map['requirements capture & enrichment'];
map['runtime ops']                          = map['runtime operations'];
map['spec to code']                         = map['spec-to-code'];
map['spec to code execution']               = map['spec-to-code'];

export function resolveComponentImages(name: string): ComponentImageSet | undefined {
  return map[name.toLowerCase().trim()];
}
