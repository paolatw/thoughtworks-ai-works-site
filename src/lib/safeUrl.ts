/**
 * Guards for URLs that originate from LLM output (agent RPCs, scene DSL).
 * Anything the model emits is untrusted, so only same-origin, root-relative
 * paths pass — never absolute URLs, `javascript:`/`data:` schemes, or
 * protocol-relative `//host` forms that would leave the site.
 */

// App routes the agent may navigate to. The site is a single-page static
// export (src/app/page.tsx), so this is just the root.
export const AGENT_NAVIGABLE_PATHS: ReadonlySet<string> = new Set(['/']);

// Placeholder base used only to parse relative paths; never fetched.
const PARSE_BASE = 'https://same-origin.invalid';

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;

function parseRootRelative(raw: unknown): URL | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  // `\` is normalised to `/` by browsers, so `/\evil.com` would become `//evil.com`.
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;
  if (CONTROL_CHARS_RE.test(value)) return null;
  try {
    const url = new URL(value, PARSE_BASE);
    return url.origin === PARSE_BASE ? url : null;
  } catch {
    return null;
  }
}

/** True when `src` is a same-origin, root-relative path (e.g. `/images/x.png`). */
export function isRootRelativePath(src: unknown): src is string {
  return parseRootRelative(src) !== null;
}

/**
 * Resolves an agent `navigate` request to a safe in-app URL, or `null` when
 * the target isn't an allowlisted route. Only primitive param values are kept.
 */
export function resolveAgentNavigation(page: unknown, params?: unknown): string | null {
  const url = parseRootRelative(page);
  if (!url || !AGENT_NAVIGABLE_PATHS.has(url.pathname)) return null;

  if (params && typeof params === 'object' && !Array.isArray(params)) {
    for (const [key, value] of Object.entries(params)) {
      if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return `${url.pathname}${url.search}${url.hash}`;
}
