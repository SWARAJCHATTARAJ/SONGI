import { describe, expect, it } from "vitest";
import {
  assertSafeExternalUrl,
  assertSafeExternalUrlWithDns,
  isBlockedIpAddress,
  safeFetchWithRedirects,
  trimToolOutput,
  type DnsLookupFn,
} from "@/modules/tools/lib/safe-fetch";

describe("SSRF protection", () => {
  it("blocks localhost, loopback, private IPv4/IPv6, metadata, and obfuscated IPs", () => {
    const blockedUrls = [
      "http://localhost:3000/api",
      "http://127.0.0.1:8080/",
      "http://169.254.169.254/latest/meta-data/",
      "http://10.0.0.5/admin",
      "http://172.16.10.1/internal",
      "http://192.168.1.1/router",
      "http://100.64.0.1/",
      "http://0.0.0.0/",
      "http://[::1]:3000/",
      "http://[::ffff:169.254.169.254]/",
      "http://2130706433/",
      "http://0x7f000001/",
      "http://0177.0.0.1/",
      "http://service.internal/",
      "http://printer.local/",
      "http://metadata.google.internal/computeMetadata/v1/",
      "file:///etc/passwd",
      "https://user:pass@example.com/",
    ];

    for (const url of blockedUrls) {
      expect(() => assertSafeExternalUrl(url), `Expected block for ${url}`).toThrow();
    }
  });

  it("allows normal public HTTP(S) URLs and detects blocked IPs", () => {
    expect(assertSafeExternalUrl("https://example.com/docs").hostname).toBe(
      "example.com"
    );
    expect(isBlockedIpAddress("8.8.8.8")).toBe(false);
    expect(isBlockedIpAddress("169.254.169.254")).toBe(true);
    expect(isBlockedIpAddress("::ffff:127.0.0.1")).toBe(true);
    expect(isBlockedIpAddress("::ffff:7f00:1")).toBe(true);
  });

  it("blocks hostnames whose DNS resolves to private or metadata IPs", async () => {
    const evilDns: DnsLookupFn = async () => [
      { address: "169.254.169.254", family: 4 },
    ];
    await expect(
      assertSafeExternalUrlWithDns("https://evil.example.com/hook", evilDns)
    ).rejects.toThrow(/blocked/i);

    const goodDns: DnsLookupFn = async () => [
      { address: "93.184.216.34", family: 4 },
    ];
    const ok = await assertSafeExternalUrlWithDns(
      "https://example.com/page",
      goodDns
    );
    expect(ok.hostname).toBe("example.com");
  });

  it("re-validates redirect targets and blocks redirects to internal/metadata URLs", async () => {
    const publicDns: DnsLookupFn = async () => [
      { address: "93.184.216.34", family: 4 },
    ];

    await expect(
      safeFetchWithRedirects(
        "https://public.example.com/start",
        {},
        5000,
        {
          dnsLookup: publicDns,
          fetchFn: async () =>
            new Response(null, {
              status: 302,
              headers: { Location: "http://169.254.169.254/latest/meta-data/" },
            }),
        }
      )
    ).rejects.toThrow(/blocked/i);
  });

  it("strips sensitive headers on cross-origin redirects and follows safe public hops", async () => {
    const publicDns: DnsLookupFn = async () => [
      { address: "93.184.216.34", family: 4 },
    ];
    const seenAuthHeaders: Array<string | null> = [];

    const { response, finalUrl } = await safeFetchWithRedirects(
      "https://one.example.com/a",
      { headers: { Authorization: "Bearer secret-token" } },
      5000,
      {
        dnsLookup: publicDns,
        fetchFn: async (url, init) => {
          const hdrs = new Headers(init?.headers);
          seenAuthHeaders.push(hdrs.get("authorization"));
          if (url.includes("one.example.com")) {
            return new Response(null, {
              status: 302,
              headers: { Location: "https://two.example.com/b" },
            });
          }
          return new Response("hello", { status: 200 });
        },
      }
    );

    expect(finalUrl.toString()).toBe("https://two.example.com/b");
    expect(await response.text()).toBe("hello");
    expect(seenAuthHeaders).toEqual(["Bearer secret-token", null]);
  });

  it("trims overly long tool outputs", () => {
    const long = "a".repeat(5000);
    const trimmed = trimToolOutput(long, 100);
    expect(trimmed.length).toBeLessThan(160);
    expect(trimmed).toContain("[Truncated to 100 characters]");
  });
});
