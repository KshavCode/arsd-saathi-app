import LZString from 'lz-string';

const PREFIX_V1 = 'P1:';
const PREFIX_RAW = 'P0:';
const PUA_BASE = 0xE000;
const PUA_RANGE_REGEX = /[\uE000-\uE0FF]/;

const TOKENS = [
  'ArsdSaathi', 'official ', 'college ', 'portal', 'timetable', 'attendance',
  'information', 'academic ', 'consequences', 'responsible', 'device',
  'stored ', 'locally', 'data ', 'user', 'app ', 'the ', ' to ', ' of ',
  ' and ', ' is ', ' in ', ' for ', ' your ', ' that ', ' not ', ' by ',
  ' or ', ' with ', ' you ',
];

const TYPE_TO_CODE = { heading: 'H', bullet: 'B', paragraph: 'P' };
const CODE_TO_TYPE = { H: 'heading', B: 'bullet', P: 'paragraph' };

const normalizeBlockText = (text) =>
  String(text ?? '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[\r\n]+/g, ' ')
    .trim();

const pushBlock = (blocks, type, rawText) => {
  const text = normalizeBlockText(rawText);
  if (text) blocks.push({ type, text, key: blocks.length });
};

export const parsePolicyDocument = (rawText) => {
  if (typeof rawText !== 'string') return [];
  const blocks = [];

  for (const rawLine of rawText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^[-*_]{3,}$/.test(line)) continue;

    if (/^#{1,6}\s/.test(line)) pushBlock(blocks, 'heading', line.replace(/^#{1,6}\s+/, ''));
    else if (/^[-*]\s/.test(line)) pushBlock(blocks, 'bullet', line.replace(/^[-*]\s+/, ''));
    else pushBlock(blocks, 'paragraph', line);
  }
  return blocks;
};

const packTokens = (text) =>
  TOKENS.reduce((acc, token, i) => acc.split(token).join(String.fromCharCode(PUA_BASE + i)), text);

const unpackTokens = (text) =>
  TOKENS.reduce((acc, token, i) => acc.split(String.fromCharCode(PUA_BASE + i)).join(token), text);

export const serializeBlocks = (blocks) =>
  Array.isArray(blocks)
    ? blocks
        .map((b) => {
          const text = normalizeBlockText(b?.text);
          return text ? `${TYPE_TO_CODE[b?.type] || 'P'}${text}` : '';
        })
        .filter(Boolean)
        .join('\n')
    : '';

export const deserializeBlocks = (flat) => {
  if (typeof flat !== 'string' || !flat) return [];
  const blocks = [];
  for (const line of flat.split('\n')) {
    const type = CODE_TO_TYPE[line[0]];
    const text = line.slice(1).trim();
    if (type && text) blocks.push({ type, text, key: blocks.length });
  }
  return blocks;
};

export const isCompressedPolicy = (stored) =>
  typeof stored === 'string' && (stored.startsWith(PREFIX_V1) || stored.startsWith(PREFIX_RAW));

export const compressPolicy = (input) => {
  const flat = serializeBlocks(Array.isArray(input) ? input : parsePolicyDocument(input));
  if (!flat) return '';

  const useTokens = !PUA_RANGE_REGEX.test(flat);
  const compressed = LZString.compressToUTF16(useTokens ? packTokens(flat) : flat);
  return compressed ? `${useTokens ? PREFIX_V1 : PREFIX_RAW}${compressed}` : '';
};

export const decompressPolicy = (stored) => {
  if (typeof stored !== 'string' || !stored.trim()) return [];
  if (!isCompressedPolicy(stored)) return parsePolicyDocument(stored);

  const useTokens = stored.startsWith(PREFIX_V1);
  const decompressed = LZString.decompressFromUTF16(stored.slice(PREFIX_V1.length));
  if (!decompressed) return [];

  return deserializeBlocks(useTokens ? unpackTokens(decompressed) : decompressed);
};
