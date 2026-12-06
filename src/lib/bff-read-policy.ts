/** Strict allowlist for retained Grammar, JPD133 and IELTS staging reads. */
const fixedRoutes = new Set<string>([
  'api/v1/status',
  'api/v1/grammar',
  'api/v1/grammar/practice',
  'api/v1/ielts/dashboard',
  'api/v1/ielts/materials',
  'api/v1/ielts/sessions',
  'api/v1/ielts/vocab',
  'api/v1/ielts/mistakes',
  'api/v1/content/overview',
  'api/v1/content/vocab',
  'api/v1/content/patterns',
  'api/v1/content/exercises',
]);

const idPattern = /^[A-Za-z0-9_-]{1,128}$/;

const allowedKeys: Record<string, ReadonlySet<string>> = {
  'api/v1/grammar/practice': new Set(['lessonId', 'limit']),
  'api/v1/ielts/sessions': new Set(['limit']),
  'api/v1/content/vocab': new Set(['deckId', 'slot', 'q', 'limit', 'offset']),
  'api/v1/content/patterns': new Set(['lessonId', 'jlpt', 'limit', 'offset']),
  'api/v1/content/exercises': new Set(['patternId', 'type', 'limit', 'offset']),
};

function hasControlCharacters(value: string): boolean {
  return [...value].some(character => {
    const code = character.codePointAt(0)!;
    return code < 32 || (code >= 127 && code <= 159);
  });
}

function isLimit(value: string, max: number): boolean {
  return /^[1-9][0-9]{0,3}$/.test(value) && Number(value) <= max;
}

export function isAllowedReadRoute(route: string): boolean {
  if (fixedRoutes.has(route)) return true;
  if (route.startsWith('api/v1/grammar/')) {
    return idPattern.test(route.slice('api/v1/grammar/'.length));
  }
  if (route.startsWith('api/v1/ielts/sessions/')) {
    return idPattern.test(route.slice('api/v1/ielts/sessions/'.length));
  }
  return false;
}

export function isAllowedReadQuery(route: string, search: string): boolean {
  if (!isAllowedReadRoute(route) || search.length > 2048) return false;
  // URLSearchParams is forgiving of invalid '%' escapes; fail closed instead.
  if (/%(?![0-9A-Fa-f]{2})/.test(search)) return false;

  const params = new URLSearchParams(search);
  const permitted = allowedKeys[route];
  const seen = new Set<string>();

  for (const [key, value] of params) {
    if (!permitted?.has(key) || seen.has(key)) return false;
    if (hasControlCharacters(key) || hasControlCharacters(value) ||
        key.includes('\uFFFD') || value.includes('\uFFFD')) return false;
    seen.add(key);

    switch (key) {
      case 'limit': {
        const max = route === 'api/v1/grammar/practice' ? 200 : 100;
        if (!isLimit(value, max)) return false;
        break;
      }
      case 'offset':
        if (!/^(0|[1-9][0-9]{0,5})$/.test(value)) return false;
        break;
      case 'lessonId':
        if (value !== 'all' && !idPattern.test(value)) return false;
        break;
      case 'deckId':
      case 'patternId':
        if (!idPattern.test(value)) return false;
        break;
      case 'slot':
        if (!/^(all|[1-9]|1[0-2])$/.test(value)) return false;
        break;
      case 'jlpt':
        if (!/^[Nn][1-5]$/.test(value)) return false;
        break;
      case 'type':
        if (!/^[a-z_]{1,32}$/.test(value)) return false;
        break;
      case 'q':
        if (value.length > 100) return false;
        break;
      default:
        return false;
    }
  }
  return true;
}
