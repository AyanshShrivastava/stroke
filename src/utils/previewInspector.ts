import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import nodeCrypto from 'node:crypto';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';

export interface PreviewVisualStats {
  meanLuminance: number;
  nearBlackRatio: number;
  dominantBucketRatio: number;
  colorVarietyCount: number;
}

export interface PreviewDomMetrics {
  rootTextLen: number;
  elementCount: number;
  canvasCount: number;
  hasSizedCanvas: boolean;
  brokenImages: number;
  horizontalOverflowPx: number;
  mobileOverflowPx?: number;
  interactiveCount: number;
  clickedButtonLabel?: string | null;
  errorBannerText: string;
  visualStats?: PreviewVisualStats;
}

export interface PreviewInspectionResult {
  available: boolean;
  screenshotDataUrl: string | null;
  runtimeErrors: string[];
  consoleErrors: string[];
  interactionErrors?: string[];
  domMetrics: PreviewDomMetrics | null;
  inspectionMs: number;
  reason?: string;
}

const DEFAULT_METRICS: PreviewDomMetrics = {
  rootTextLen: 0,
  elementCount: 0,
  canvasCount: 0,
  hasSizedCanvas: false,
  brokenImages: 0,
  horizontalOverflowPx: 0,
  mobileOverflowPx: 0,
  interactiveCount: 0,
  clickedButtonLabel: null,
  errorBannerText: '',
};

export function findChromeExecutable(): string | null {
  const envBin = (process.env.CHROME_BIN || process.env.CHROMIUM_BIN || '').trim();
  if (envBin && fs.existsSync(envBin)) {
    return envBin;
  }

  const macCandidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ];
  for (const p of macCandidates) {
    if (fs.existsSync(p)) return p;
  }

  for (const cmd of ['google-chrome', 'chromium', 'chromium-browser']) {
    try {
      const resolved = execFileSync('which', [cmd], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      if (resolved && fs.existsSync(resolved)) return resolved;
    } catch {
      // not found on PATH
    }
  }
  return null;
}

/**
 * Minimal zero-dependency RFC 6455 WebSocket JSON-RPC client for Chrome DevTools Protocol.
 */
class MinimalCdpClient {
  private socket: net.Socket;
  private buffer = Buffer.alloc(0);
  private nextId = 1;
  private pending = new Map<number, { resolve: (val: any) => void; reject: (err: Error) => void }>();
  private eventHandlers = new Map<string, Array<(params: any) => void>>();
  private closed = false;

  private constructor(socket: net.Socket) {
    this.socket = socket;
    this.socket.on('data', (chunk: Buffer) => this.handleData(chunk));
    this.socket.on('close', () => {
      this.closed = true;
      for (const [, waiter] of this.pending) {
        waiter.reject(new Error('CDP socket closed'));
      }
      this.pending.clear();
    });
    this.socket.on('error', () => {
      this.closed = true;
    });
  }

  static connect(wsUrl: string, timeoutMs = 4000): Promise<MinimalCdpClient> {
    const parsed = new URL(wsUrl);
    const port = Number(parsed.port || 80);
    const host = parsed.hostname || '127.0.0.1';
    const reqPath = `${parsed.pathname}${parsed.search}`;

    return new Promise((resolve, reject) => {
      const socket = net.createConnection({ host, port });
      const timer = setTimeout(() => {
        socket.destroy();
        reject(new Error('CDP WebSocket handshake timed out'));
      }, timeoutMs);

      const wsKey = nodeCrypto.randomBytes(16).toString('base64');
      let handshakeDone = false;
      let headerBuf = '';

      socket.on('connect', () => {
        socket.write(
          `GET ${reqPath} HTTP/1.1\r\n` +
            `Host: ${host}:${port}\r\n` +
            `Upgrade: websocket\r\n` +
            `Connection: Upgrade\r\n` +
            `Sec-WebSocket-Key: ${wsKey}\r\n` +
            `Sec-WebSocket-Version: 13\r\n\r\n`,
        );
      });

      const onInitialData = (chunk: Buffer) => {
        if (handshakeDone) return;
        headerBuf += chunk.toString('latin1');
        const idx = headerBuf.indexOf('\r\n\r\n');
        if (idx === -1) return;

        handshakeDone = true;
        clearTimeout(timer);
        socket.removeListener('data', onInitialData);

        const headerText = headerBuf.slice(0, idx);
        if (!/^HTTP\/1\.[01]\s+101\b/i.test(headerText)) {
          socket.destroy();
          reject(new Error(`CDP handshake rejected: ${headerText.split('\r\n')[0]}`));
          return;
        }

        const leftover = Buffer.from(headerBuf.slice(idx + 4), 'latin1');
        const client = new MinimalCdpClient(socket);
        if (leftover.length > 0) {
          client.handleData(leftover);
        }
        resolve(client);
      };

      socket.on('data', onInitialData);
      socket.once('error', (err) => {
        if (!handshakeDone) {
          clearTimeout(timer);
          reject(err);
        }
      });
    });
  }

  on(method: string, handler: (params: any) => void) {
    const list = this.eventHandlers.get(method) || [];
    list.push(handler);
    this.eventHandlers.set(method, list);
  }

  send(method: string, params: Record<string, unknown> = {}, timeoutMs = 5000): Promise<any> {
    if (this.closed) {
      return Promise.reject(new Error('CDP socket is closed'));
    }
    const id = this.nextId++;
    const payload = Buffer.from(JSON.stringify({ id, method, params }), 'utf8');
    this.writeFrame(0x1, payload);

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP call ${method} timed out`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
    });
  }

  close() {
    if (!this.closed) {
      this.closed = true;
      try {
        this.writeFrame(0x8, Buffer.alloc(0));
      } catch {
        // ignore
      }
      this.socket.destroy();
    }
  }

  private writeFrame(opcode: number, payload: Buffer) {
    const len = payload.length;
    const mask = nodeCrypto.randomBytes(4);
    let header: Buffer;
    if (len < 126) {
      header = Buffer.alloc(6);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | len;
      mask.copy(header, 2);
    } else if (len < 65536) {
      header = Buffer.alloc(8);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 126;
      header.writeUInt16BE(len, 2);
      mask.copy(header, 4);
    } else {
      header = Buffer.alloc(14);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(len), 2);
      mask.copy(header, 10);
    }
    const masked = Buffer.alloc(len);
    for (let i = 0; i < len; i += 1) {
      masked[i] = payload[i]! ^ mask[i % 4]!;
    }
    this.socket.write(Buffer.concat([header, masked]));
  }

  private handleData(chunk: Buffer) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0]!;
      const b1 = this.buffer[1]!;
      const opcode = b0 & 0x0f;
      const isMasked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this.buffer.length < 4) return;
        payloadLen = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this.buffer.length < 10) return;
        payloadLen = Number(this.buffer.readBigUInt64BE(2));
        offset = 10;
      }

      const maskLen = isMasked ? 4 : 0;
      if (this.buffer.length < offset + maskLen + payloadLen) return;

      let framePayload = this.buffer.subarray(offset + maskLen, offset + maskLen + payloadLen);
      if (isMasked) {
        const mask = this.buffer.subarray(offset, offset + 4);
        const unmasked = Buffer.alloc(payloadLen);
        for (let i = 0; i < payloadLen; i += 1) {
          unmasked[i] = framePayload[i]! ^ mask[i % 4]!;
        }
        framePayload = unmasked;
      }

      this.buffer = this.buffer.subarray(offset + maskLen + payloadLen);

      if (opcode === 0x8) {
        this.close();
        return;
      }
      if (opcode === 0x9) {
        this.writeFrame(0xA, framePayload);
        continue;
      }
      if (opcode === 0x1 || opcode === 0x2) {
        this.dispatchMessage(framePayload.toString('utf8'));
      }
    }
  }

  private dispatchMessage(text: string) {
    try {
      const msg = JSON.parse(text) as {
        id?: number;
        result?: unknown;
        error?: { message?: string };
        method?: string;
        params?: unknown;
      };
      if (typeof msg.id === 'number') {
        const waiter = this.pending.get(msg.id);
        if (waiter) {
          this.pending.delete(msg.id);
          if (msg.error) {
            waiter.reject(new Error(msg.error.message || 'CDP error'));
          } else {
            waiter.resolve(msg.result);
          }
        }
      } else if (msg.method) {
        const handlers = this.eventHandlers.get(msg.method);
        if (handlers) {
          for (const h of handlers) h(msg.params);
        }
      }
    } catch {
      // ignore malformed frame
    }
  }
}

function launchChromeHeadless(chromePath: string, userDataDir: string): Promise<{ proc: ChildProcess; debugPort: number }> {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      chromePath,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-background-networking',
        '--disable-extensions',
        '--mute-audio',
        '--window-size=1280,800',
        '--remote-debugging-port=0',
        `--user-data-dir=${userDataDir}`,
        'about:blank',
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    );

    const timer = setTimeout(() => {
      try {
        proc.kill('SIGKILL');
      } catch {
        // ignore
      }
      reject(new Error('Headless Chrome startup timed out'));
    }, 6000);

    let stderrBuf = '';
    proc.stderr?.on('data', (chunk: Buffer) => {
      stderrBuf += chunk.toString('utf8');
      const m = stderrBuf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (m) {
        clearTimeout(timer);
        resolve({ proc, debugPort: Number(m[1]) });
      }
    });

    proc.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited early (${code}): ${stderrBuf.slice(0, 200)}`));
    });
  });
}

export async function inspectRenderedPreviewInBrowser(
  html: string,
  options?: { waitMs?: number; timeoutMs?: number },
): Promise<PreviewInspectionResult> {
  const startedAt = Date.now();
  const chromePath = findChromeExecutable();
  if (!chromePath) {
    return {
      available: false,
      screenshotDataUrl: null,
      runtimeErrors: [],
      consoleErrors: [],
      domMetrics: null,
      inspectionMs: Date.now() - startedAt,
      reason: 'Chrome/Chromium binary not installed in this environment.',
    };
  }

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mist-chrome-inspect-'));
  const server = http.createServer((_req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(html);
  });

  let chromeProc: ChildProcess | null = null;
  let cdp: MinimalCdpClient | null = null;

  try {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to bind local preview server');
    }
    const targetUrl = `http://127.0.0.1:${addr.port}/`;

    const launched = await launchChromeHeadless(chromePath, userDataDir);
    chromeProc = launched.proc;

    const listResp = await fetch(`http://127.0.0.1:${launched.debugPort}/json/list`, {
      signal: AbortSignal.timeout(3000),
    });
    const targets = (await listResp.json()) as Array<{ type?: string; webSocketDebuggerUrl?: string }>;
    const pageTarget = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl) || targets[0];
    if (!pageTarget?.webSocketDebuggerUrl) {
      throw new Error('No inspectable page target exposed by headless Chrome');
    }

    cdp = await MinimalCdpClient.connect(pageTarget.webSocketDebuggerUrl, 4000);

    const runtimeErrors: string[] = [];
    const consoleErrors: string[] = [];

    cdp.on('Runtime.exceptionThrown', (params: any) => {
      const details = params?.exceptionDetails;
      const text =
        details?.exception?.description ||
        details?.exception?.value ||
        details?.text ||
        'Uncaught runtime exception';
      if (runtimeErrors.length < 10) {
        runtimeErrors.push(String(text).slice(0, 500));
      }
    });

    cdp.on('Runtime.consoleAPICalled', (params: any) => {
      if (params?.type === 'error' && Array.isArray(params.args)) {
        const msg = params.args
          .map((a: { value?: unknown; description?: string }) => a.value ?? a.description ?? '')
          .filter(Boolean)
          .join(' ');
        if (msg && consoleErrors.length < 10) {
          consoleErrors.push(String(msg).slice(0, 400));
        }
      }
    });

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });

    const loadDone = new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, options?.timeoutMs ?? 6000);
      cdp?.on('Page.loadEventFired', () => {
        clearTimeout(timer);
        resolve();
      });
    });

    await cdp.send('Page.navigate', { url: targetUrl });
    await loadDone;
    await new Promise((r) => setTimeout(r, options?.waitMs ?? 650));

    const evalRes = await cdp.send('Runtime.evaluate', {
      returnByValue: true,
      expression: `(() => {
        const root = document.getElementById('root');
        const rootText = (root ? root.innerText : document.body?.innerText || '').trim();
        const canvases = Array.from(document.querySelectorAll('canvas'));
        const hasSizedCanvas = canvases.some((c) => {
          const r = c.getBoundingClientRect();
          return r.width > 20 && r.height > 20;
        });
        const brokenImages = Array.from(document.querySelectorAll('img')).filter(
          (img) => img.complete && img.naturalWidth === 0
        ).length;
        const overflow = Math.max(0, Math.round(document.documentElement.scrollWidth - window.innerWidth));
        const interactiveCount = document.querySelectorAll('button, input, select, textarea, a[href]').length;
        const textLower = rootText.toLowerCase();
        let errorBannerText = '';
        if (textLower.includes('build error') || textLower.includes('preview render error')) {
          errorBannerText = rootText.slice(0, 400);
        }
        return {
          rootTextLen: rootText.length,
          elementCount: root ? root.querySelectorAll('*').length : 0,
          canvasCount: canvases.length,
          hasSizedCanvas,
          brokenImages,
          horizontalOverflowPx: overflow,
          interactiveCount,
          errorBannerText,
        };
      })()`,
    });

    const metrics: PreviewDomMetrics =
      (evalRes?.result?.value as PreviewDomMetrics | undefined) || { ...DEFAULT_METRICS };

    const sampleScreenshotStats = async (dataUrl: string | null): Promise<PreviewVisualStats | undefined> => {
      if (!dataUrl) return undefined;
      try {
        const visualEval = await cdp?.send('Runtime.evaluate', {
          awaitPromise: true,
          returnByValue: true,
          expression: `new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
              try {
                const w = 48, h = 30;
                const c = document.createElement('canvas');
                c.width = w;
                c.height = h;
                const ctx = c.getContext('2d');
                if (!ctx) { resolve(null); return; }
                ctx.drawImage(img, 0, 0, w, h);
                const data = ctx.getImageData(0, 0, w, h).data;
                const buckets = new Map();
                let lumSum = 0, nearBlack = 0, total = w * h;
                for (let i = 0; i < data.length; i += 4) {
                  const r = data[i], g = data[i + 1], b = data[i + 2];
                  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
                  lumSum += lum;
                  if (r < 22 && g < 22 && b < 22) nearBlack += 1;
                  const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
                  buckets.set(key, (buckets.get(key) || 0) + 1);
                }
                let maxBucket = 0;
                for (const count of buckets.values()) {
                  if (count > maxBucket) maxBucket = count;
                }
                resolve({
                  meanLuminance: Math.round(lumSum / total),
                  nearBlackRatio: Number((nearBlack / total).toFixed(3)),
                  dominantBucketRatio: Number((maxBucket / total).toFixed(3)),
                  colorVarietyCount: buckets.size,
                });
              } catch { resolve(null); }
            };
            img.onerror = () => resolve(null);
            img.src = ${JSON.stringify(dataUrl)};
          })`,
        });
        if (visualEval?.result?.value && typeof visualEval.result.value === 'object') {
          return visualEval.result.value as PreviewVisualStats;
        }
      } catch {
        // Non-fatal pixel sampling failure
      }
      return undefined;
    };

    const shotRes = await cdp.send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: 72,
      fromSurface: true,
    });
    let screenshotDataUrl: string | null =
      typeof shotRes?.data === 'string' && shotRes.data.length > 0
        ? `data:image/jpeg;base64,${shotRes.data}`
        : null;

    const initialVisualStats = await sampleScreenshotStats(screenshotDataUrl);
    if (initialVisualStats) {
      metrics.visualStats = initialVisualStats;
    }

    // Probe responsive mobile layout (390x844) without polluting desktop screenshot
    try {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 390,
        height: 844,
        deviceScaleFactor: 1,
        mobile: true,
      });
      await new Promise((r) => setTimeout(r, 80));
      const mobEval = await cdp.send('Runtime.evaluate', {
        returnByValue: true,
        expression: `Math.max(0, Math.round(document.documentElement.scrollWidth - window.innerWidth))`,
      });
      if (typeof mobEval?.result?.value === 'number') {
        metrics.mobileOverflowPx = mobEval.result.value;
      }
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 1280,
        height: 800,
        deviceScaleFactor: 1,
        mobile: false,
      });
    } catch {
      // Non-fatal responsive probe failure
    }

    // Probe primary interactive control click (prefer Play/Start/Enter buttons so we inspect active gameplay too!)
    const beforeClickRuntimeCount = runtimeErrors.length;
    const beforeClickConsoleCount = consoleErrors.length;
    const interactionErrors: string[] = [];
    try {
      const clickEval = await cdp.send('Runtime.evaluate', {
        returnByValue: true,
        expression: `(() => {
          const root = document.getElementById('root') || document.body;
          if (!root) return null;
          const btns = Array.from(root.querySelectorAll('button:not([disabled])')).filter((b) => {
            const r = b.getBoundingClientRect();
            const cs = window.getComputedStyle(b);
            return r.width >= 16 && r.height >= 16 && cs.visibility !== 'hidden' && cs.display !== 'none';
          });
          if (btns.length === 0) return null;
          const launchBtn = btns.find((b) => /play|start|enter|launch|deploy|begin|spawn|arena/i.test((b.textContent || b.getAttribute('aria-label') || '')));
          const target = launchBtn || btns[0];
          const label = (target.textContent || target.getAttribute('aria-label') || 'button').trim().slice(0, 48);
          target.click();
          return { label, isLaunch: Boolean(launchBtn) };
        })()`,
      });
      const clickedInfo = clickEval?.result?.value as { label?: string; isLaunch?: boolean } | null;
      if (clickedInfo?.label) {
        metrics.clickedButtonLabel = clickedInfo.label;
        await new Promise((r) => setTimeout(r, clickedInfo.isLaunch ? 360 : 180));
        if (runtimeErrors.length > beforeClickRuntimeCount) {
          interactionErrors.push(...runtimeErrors.slice(beforeClickRuntimeCount));
        }
        if (consoleErrors.length > beforeClickConsoleCount) {
          interactionErrors.push(...consoleErrors.slice(beforeClickConsoleCount));
        }
        if (clickedInfo.isLaunch) {
          const postClickShot = await cdp.send('Page.captureScreenshot', {
            format: 'jpeg',
            quality: 72,
            fromSurface: true,
          });
          if (typeof postClickShot?.data === 'string' && postClickShot.data.length > 0) {
            screenshotDataUrl = `data:image/jpeg;base64,${postClickShot.data}`;
            const postStats = await sampleScreenshotStats(screenshotDataUrl);
            if (postStats) {
              metrics.visualStats = postStats;
            }
          }
        }
      }
    } catch {
      // Non-fatal click probe failure
    }

    return {
      available: true,
      screenshotDataUrl,
      runtimeErrors,
      consoleErrors,
      interactionErrors,
      domMetrics: metrics,
      inspectionMs: Date.now() - startedAt,
    };
  } catch (err) {
    return {
      available: false,
      screenshotDataUrl: null,
      runtimeErrors: [],
      consoleErrors: [],
      domMetrics: null,
      inspectionMs: Date.now() - startedAt,
      reason: err instanceof Error ? err.message : 'Browser inspection failed',
    };
  } finally {
    try {
      cdp?.close();
    } catch {
      // ignore
    }
    try {
      chromeProc?.kill('SIGKILL');
    } catch {
      // ignore
    }
    try {
      server.close();
    } catch {
      // ignore
    }
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}
