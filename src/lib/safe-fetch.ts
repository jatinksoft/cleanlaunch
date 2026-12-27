import "server-only";
import { lookup } from "node:dns";
import http, { type IncomingHttpHeaders } from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import type { Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

/**
 * The only way this app requests a URL a visitor typed (autofill, free tools).
 *
 * - The address check runs inside the socket's own DNS lookup, so the IP we approve is the IP we
 *   connect to. Checking first and calling fetch() after would resolve twice, and a hostile DNS
 *   server could answer with a private address the second time (DNS rebinding).
 * - Every redirect hop goes through the same checks.
 * - Standard ports only, no credentials in the URL, one deadline for the whole chain, capped body.
 */

const UA = "Mozilla/5.0 (compatible; LaunchevoBot/1.0; +https://launchevo.com)";

const blockedV4 = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3],
] as const) blockedV4.addSubnet(net, bits, "ipv4");

// IPv6 is an allow list: global unicast only, minus ranges that tunnel to IPv4 or are documentation.
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
const blockedV6 = new BlockList();
for (const [net, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16]] as const) blockedV6.addSubnet(net, bits, "ipv6");

export function isPublicIp(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) return !blockedV4.check(ip, "ipv4");
  if (family === 6) return globalV6.check(ip, "ipv6") && !blockedV6.check(ip, "ipv6");
  return false;
}

const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    if (!addresses.length || !addresses.every((a) => isPublicIp(a.address))) return callback(new Error("private"), "", 0);
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

function assertAllowed(url: URL, allowHttp: boolean) {
  if (url.protocol !== "https:" && !(allowHttp && url.protocol === "http:")) throw new Error("https_only");
  if (url.username || url.password || url.port) throw new Error("bad_url"); // URL drops default ports
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && !isPublicIp(host)) throw new Error("private"); // literals never reach the DNS lookup
}

/** How much of a page we read. Website builders put over 500 KB of code before the text, and Google itself stops at 2 MB. */
export const MAX_PAGE_BYTES = 2 * 1024 * 1024;

export type Hop = { url: string; status: number; ms: number };
export type SafeResponse = { url: URL; status: number; headers: IncomingHttpHeaders; body: Buffer; hops: Hop[] };
export type SafeFetchOptions = {
  accept?: string;
  /** Stop reading after this many (decompressed) bytes; the part read so far is returned. */
  maxBytes?: number;
  timeoutMs?: number;
  maxRedirects?: number;
  allowHttp?: boolean;
  /** Called after each response, so a caller can report the chain even when a later hop fails. */
  onHop?: (hop: Hop) => void;
};

const isRedirect = (status: number) => [301, 302, 303, 307, 308].includes(status);

export async function safeFetch(input: string | URL, options: SafeFetchOptions = {}): Promise<SafeResponse> {
  const { accept = "*/*", maxBytes = MAX_PAGE_BYTES, timeoutMs = 6000, maxRedirects = 3, allowHttp = false, onHop } = options;
  const signal = AbortSignal.timeout(timeoutMs);
  const hops: Hop[] = [];
  let url = new URL(input);
  for (;;) {
    assertAllowed(url, allowHttp);
    const started = performance.now();
    const res = await requestOnce(url, { accept, maxBytes, signal });
    const hop = { url: url.toString(), status: res.status, ms: Math.round(performance.now() - started) };
    hops.push(hop);
    onHop?.(hop);
    if (!isRedirect(res.status)) return { ...res, url, hops };
    const location = res.headers.location;
    if (!location || !URL.canParse(location, url)) throw new Error("bad_redirect");
    if (hops.length > maxRedirects) throw new Error("too_many_redirects");
    url = new URL(location, url);
  }
}

type RequestOptions = { accept: string; maxBytes: number; signal: AbortSignal };

function requestOnce(url: URL, { accept, maxBytes, signal }: RequestOptions) {
  return new Promise<{ status: number; headers: IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
    const req = (url.protocol === "https:" ? https : http).get(
      url,
      {
        agent: false, // one-off hosts: a keep-alive pool would only hold sockets open
        lookup: publicLookup,
        maxHeaderSize: 32 * 1024,
        signal,
        headers: { "user-agent": UA, accept, "accept-encoding": "gzip, br, deflate" },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const chunks: Buffer[] = [];
        let size = 0;
        const finish = () => {
          resolve({ status, headers: res.headers, body: Buffer.concat(chunks).subarray(0, maxBytes) });
          res.destroy();
        };
        res.on("error", reject); // after finish() this is a no-op: the promise is already settled
        if (isRedirect(status)) return finish();

        const body = decompress(res);
        body.on("error", reject);
        body.on("data", (chunk: Buffer) => {
          chunks.push(chunk);
          size += chunk.length;
          if (size >= maxBytes) {
            body.destroy();
            finish();
          }
        });
        body.on("end", finish);
      },
    );
    req.on("error", reject);
  });
}

function decompress(res: http.IncomingMessage): Readable {
  switch ((res.headers["content-encoding"] ?? "").trim().toLowerCase()) {
    case "gzip":
    case "x-gzip":
      return res.pipe(createGunzip());
    case "br":
      return res.pipe(createBrotliDecompress());
    case "deflate":
      return res.pipe(createInflate());
    default:
      return res;
  }
}
