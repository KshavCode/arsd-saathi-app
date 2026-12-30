import LZString from 'lz-string';

const PREFIX_V1 = 'P1:';
const PREFIX_RAW = 'P0:';
const PUA_BASE = 0xE000;
const PUA_RANGE_REGEX = /[\uE000-\uE0FF]/;

const Z85_ALPHABET =
  '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?&<>()[]{}@%$#';
const Z85_MAP = Object.fromEntries(
  Array.from(Z85_ALPHABET, (char, index) => [char, index])
);

const TOKENS = [
  'ArsdSaathi',
  'official ',
  'college ',
  'portal',
  'timetable',
  'attendance',
  'information',
  'academic ',
  'consequences',
  'responsible',
  'device',
  'stored ',
  'locally',
  'data ',
  'user',
  'app ',
  'the ',
  ' to ',
  ' of ',
  ' and ',
  ' is ',
  ' in ',
  ' for ',
  ' your ',
  ' that ',
  ' not ',
  ' by ',
  ' or ',
  ' with ',
  ' you ',
];

const TYPE_TO_CODE = {
  heading: 'H',
  bullet: 'B',
  paragraph: 'P',
};

const CODE_TO_TYPE = {
  H: 'heading',
  B: 'bullet',
  P: 'paragraph',
};

const stripInlineMarkdown = (text) =>
  text
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

const normalizeBlockText = (text) =>
  stripInlineMarkdown(String(text ?? ''))
    .replace(/[\r\n]+/g, ' ')
    .trim();

const pushBlock = (blocks, type, rawText) => {
  const text = normalizeBlockText(rawText);
  if (!text) return;
  const safeType = TYPE_TO_CODE[type] ? type : 'paragraph';
  blocks.push({ type: safeType, text, key: blocks.length });
};

const pushItem = (blocks, item, defaultType = 'paragraph') => {
  if (typeof item === 'string') {
    pushBlock(blocks, defaultType, item);
    return;
  }
  if (!item || typeof item !== 'object') return;

  if (typeof item.text === 'string') {
    const label = item.label || item.title;
    const combined = label ? `${label}: ${item.text}` : item.text;
    pushBlock(blocks, item.type || defaultType, combined);
  }
};

const parseJsonPolicy = (parsed) => {
  const blocks = [];

  if (Array.isArray(parsed)) {
    parsed.forEach((item) => pushItem(blocks, item));
    return blocks;
  }

  if (!parsed || typeof parsed !== 'object') return blocks;

  if (Array.isArray(parsed.blocks)) {
    parsed.blocks.forEach((item) => pushItem(blocks, item));
    return blocks;
  }

  if (typeof parsed.title === 'string') {
    pushBlock(blocks, 'heading', parsed.title);
  }

  if (Array.isArray(parsed.intro)) {
    parsed.intro.forEach((item) => pushItem(blocks, item, 'paragraph'));
  } else if (typeof parsed.intro === 'string') {
    pushBlock(blocks, 'paragraph', parsed.intro);
  }

  if (Array.isArray(parsed.sections)) {
    parsed.sections.forEach((section) => {
      if (!section || typeof section !== 'object') return;

      const heading = section.heading ?? section.title;
      if (typeof heading === 'string') {
        pushBlock(blocks, 'heading', heading);
      }

      if (Array.isArray(section.body)) {
        section.body.forEach((item) => pushItem(blocks, item, 'paragraph'));
      } else if (typeof section.body === 'string') {
        pushBlock(blocks, 'paragraph', section.body);
      }

      if (Array.isArray(section.paragraphs)) {
        section.paragraphs.forEach((item) => pushItem(blocks, item, 'paragraph'));
      }

      const listItems = section.bullets ?? section.items;
      if (Array.isArray(listItems)) {
        listItems.forEach((item) => pushItem(blocks, item, 'bullet'));
      }

      if (Array.isArray(section.blocks)) {
        section.blocks.forEach((item) => pushItem(blocks, item));
      }
    });
  }

  return blocks;
};

const parseMarkdown = (markdown) => {
  const blocks = [];
  const lines = markdown.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || /^[-*_]{3,}$/.test(line)) continue;

    if (/^#{1,6}\s/.test(line)) {
      pushBlock(blocks, 'heading', line.replace(/^#{1,6}\s+/, ''));
    } else if (/^[-*]\s/.test(line)) {
      pushBlock(blocks, 'bullet', line.replace(/^[-*]\s+/, ''));
    } else {
      pushBlock(blocks, 'paragraph', line);
    }
  }

  return blocks;
};

const encodeZ85 = (bytes) => {
  let out = '';
  for (let i = 0; i < bytes.length; i += 4) {
    const chunkLen = Math.min(4, bytes.length - i);
    let value = 0;
    for (let j = 0; j < chunkLen; j += 1) {
      value = value * 256 + bytes[i + j];
    }

    const outLen = chunkLen + 1;
    const chars = new Array(outLen);
    for (let j = outLen - 1; j >= 0; j -= 1) {
      chars[j] = Z85_ALPHABET[value % 85];
      value = Math.floor(value / 85);
    }
    out += chars.join('');
  }
  return out;
};

const decodeZ85 = (encoded) => {
  if (!encoded || encoded.length % 5 === 1) return null;

  const out = [];
  for (let i = 0; i < encoded.length; i += 5) {
    const chunkLen = Math.min(5, encoded.length - i);
    let value = 0;
    for (let j = 0; j < chunkLen; j += 1) {
      const digit = Z85_MAP[encoded[i + j]];
      if (digit === undefined) return null;
      value = value * 85 + digit;
    }

    const byteLen = chunkLen - 1;
    if (value >= 256 ** byteLen) return null;

    const bytes = new Array(byteLen);
    for (let j = byteLen - 1; j >= 0; j -= 1) {
      bytes[j] = value % 256;
      value = Math.floor(value / 256);
    }
    out.push(...bytes);
  }

  return new Uint8Array(out);
};

const packTokens = (text) =>
  TOKENS.reduce(
    (acc, token, index) => acc.split(token).join(String.fromCharCode(PUA_BASE + index)),
    text
  );

const unpackTokens = (text) =>
  TOKENS.reduce(
    (acc, token, index) => acc.split(String.fromCharCode(PUA_BASE + index)).join(token),
    text
  );

export const parsePolicyDocument = (rawText) => {
  if (typeof rawText !== 'string') return [];
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      const jsonBlocks = parseJsonPolicy(parsed);
      if (jsonBlocks.length > 0) return jsonBlocks;
    } catch {
      // Fall back to Markdown parsing if the input is not valid JSON.
    }
  }

  return parseMarkdown(trimmed);
};

export const serializeBlocks = (blocks) => {
  if (!Array.isArray(blocks) || blocks.length === 0) return '';

  return blocks
    .map((block) => {
      if (!block || typeof block !== 'object') return '';
      const text = normalizeBlockText(block.text);
      if (!text) return '';
      const code = TYPE_TO_CODE[block.type] || 'P';
      return `${code}${text}`;
    })
    .filter(Boolean)
    .join('\n');
};

export const deserializeBlocks = (flat) => {
  if (typeof flat !== 'string' || !flat) return [];

  const blocks = [];
  const lines = flat.split('\n');

  for (const line of lines) {
    if (line.length < 2) continue;
    const type = CODE_TO_TYPE[line[0]];
    const text = line.slice(1).trim();
    if (!type || !text) continue;
    blocks.push({ type, text, key: blocks.length });
  }

  return blocks;
};

export const isCompressedPolicy = (stored) =>
  typeof stored === 'string' &&
  (stored.startsWith(PREFIX_V1) || stored.startsWith(PREFIX_RAW));

export const compressPolicy = (input) => {
  const blocks = Array.isArray(input) ? input : parsePolicyDocument(input);
  const flat = serializeBlocks(blocks);
  if (!flat) return '';

  const useTokens = !PUA_RANGE_REGEX.test(flat);
  const payload = useTokens ? packTokens(flat) : flat;
  const compressedBytes = LZString.compressToUint8Array(payload);

  if (!compressedBytes || compressedBytes.length === 0) return '';
  return `${useTokens ? PREFIX_V1 : PREFIX_RAW}${encodeZ85(compressedBytes)}`;
};

export const decompressPolicy = (stored) => {
  if (typeof stored !== 'string' || !stored.trim()) return [];

  if (isCompressedPolicy(stored)) {
    const useTokens = stored.startsWith(PREFIX_V1);
    const bytes = decodeZ85(stored.slice(PREFIX_V1.length));
    if (!bytes) return [];

    const decompressed = LZString.decompressFromUint8Array(bytes);
    if (typeof decompressed !== 'string' || !decompressed) return [];

    const flat = useTokens ? unpackTokens(decompressed) : decompressed;
    return deserializeBlocks(flat);
  }

  return parsePolicyDocument(stored);
};
