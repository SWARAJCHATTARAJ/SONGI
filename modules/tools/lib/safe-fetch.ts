import { lookup } from "node:dns/promises";
import net from "node:net";

const DEFAULT_MAX_CHARS = 4000;
const DEFAULT_TIMEOUT_MS = 10000;
const DEFAULT_MAX_REDIRECTS = 5;

export function trimToolOutput(
  text: string,
  maxChars = DEFAULT_MAX_CHARS
): string {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (normalized.length <= maxChars) {
    return normalized;
  }
  return `${normalized.slice(0, maxChars)}\n\n[Truncated to ${maxChars} characters]`;
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error(`Request timed out after ${timeoutMs}ms`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata.goog",
  "metadata",
]);

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // multicast & reserved
  return false;
}

export function isBlockedIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().replace(/^\[|\]$/g, "").split("%")[0] ?? "";
  const version = net.isIP(ip);
  if (version === 4) {
    return isBlockedIpv4(ip);
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === "::" || lower === "::1") return true;
    // IPv4-mapped IPv6 e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1
    if (lower.startsWith("::ffff:")) {
      const mapped = lower.slice(7);
      if (net.isIPv4(mapped)) {
        return isBlockedIpv4(mapped);
      }
      const hexParts = mapped.split(":");
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0] ?? "", 16);
        const lo = parseInt(hexParts[1] ?? "", 16);
        if (Number.isFinite(hi) && Number.isFinite(lo)) {
          const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
          return isBlockedIpv4(ipv4);
        }
      }
      return true;
    }
    // Unique local (fc00::/7) and link-local (fe80::/10)
    if (/^(fc|fd|fe8|fe9|fea|feb)/.test(lower)) return true;
    return false;
  }
  return false;
}

function isNumericOrObfuscatedIp(hostname: string): boolean {
  if (/^\d+$/.test(hostname)) return true; // integer IP like 2130706433
  if (/^0x[0-9a-f]+$/i.test(hostname)) return true; // hex IP like 0x7f000001
  if (/^0\d+(\.0?\d+)*$/.test(hostname)) return true; // octal IP like 0177.0.0.1
  return false;
}

export function assertSafeExternalUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid URL format.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http:// and https:// URLs are allowed.");
  }

  if (parsed.username || parsed.password) {
    throw new Error("Credentials inside URLs are not allowed.");
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (!host) {
    throw new Error("URL hostname is missing.");
  }

  if (
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost") ||
    isNumericOrObfuscatedIp(host)
  ) {
    throw new Error("Access to local or private network addresses is blocked.");
  }

  const strippedHost = host.replace(/^\[|\]$/g, "");
  if (net.isIP(strippedHost) !== 0 && isBlockedIpAddress(strippedHost)) {
    throw new Error("Access to local or private network addresses is blocked.");
  }

  return parsed;
}

export type DnsLookupFn = (
  hostname: string
) => Promise<Array<{ address: string; family: number }>>;

const defaultDnsLookup: DnsLookupFn = async (hostname) => {
  const results = await lookup(hostname, { all: true, verbatim: true });
  return results;
};

export async function assertSafeExternalUrlWithDns(
  rawUrl: string,
  dnsLookup: DnsLookupFn = defaultDnsLookup
): Promise<URL> {
  const parsed = assertSafeExternalUrl(rawUrl);
  const host = parsed.hostname.replace(/^\[|\]$/g, "");

  if (net.isIP(host) === 0) {
    const addresses = await dnsLookup(host);
    if (addresses.length === 0) {
      throw new Error(`Could not resolve hostname "${host}".`);
    }
    for (const entry of addresses) {
      if (isBlockedIpAddress(entry.address)) {
        throw new Error(
          "Access to local or private network addresses is blocked."
        );
      }
    }
  }

  return parsed;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export async function safeFetchWithRedirects(
  rawUrl: string,
  init: RequestInit = {},
  timeoutMs = DEFAULT_TIMEOUT_MS,
  options?: {
    maxRedirects?: number;
    dnsLookup?: DnsLookupFn;
    fetchFn?: typeof fetchWithTimeout;
  }
): Promise<{ response: Response; finalUrl: URL }> {
  const maxRedirects = options?.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  const dnsLookup = options?.dnsLookup ?? defaultDnsLookup;
  const doFetch = options?.fetchFn ?? fetchWithTimeout;

  let currentUrl = await assertSafeExternalUrlWithDns(rawUrl, dnsLookup);
  let currentInit: RequestInit = { ...init, redirect: "manual" };

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const response = await doFetch(currentUrl.toString(), currentInit, timeoutMs);

    if (!REDIRECT_STATUSES.has(response.status)) {
      return { response, finalUrl: currentUrl };
    }

    const location = response.headers.get("location");
    if (!location) {
      throw new Error(`Redirect (${response.status}) missing Location header.`);
    }

    if (hop === maxRedirects) {
      throw new Error(`Too many redirects (max ${maxRedirects}).`);
    }

    const nextTarget = new URL(location, currentUrl).toString();
    const nextUrl = await assertSafeExternalUrlWithDns(nextTarget, dnsLookup);

    // Drop auth/cookie/api-key headers if redirecting across origins
    const nextHeaders = new Headers(currentInit.headers);
    if (nextUrl.origin !== currentUrl.origin) {
      nextHeaders.delete("authorization");
      nextHeaders.delete("cookie");
      nextHeaders.delete("x-api-key");
    }

    const nextMethod =
      response.status === 303 ||
      ((response.status === 301 || response.status === 302) &&
        currentInit.method === "POST")
        ? "GET"
        : currentInit.method;

    currentUrl = nextUrl;
    currentInit = {
      ...currentInit,
      method: nextMethod,
      headers: nextHeaders,
      body: nextMethod === "GET" ? undefined : currentInit.body,
      redirect: "manual",
    };
  }

  throw new Error("Redirect limit exceeded.");
}
