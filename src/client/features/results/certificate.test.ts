// @vitest-environment jsdom
import "../../test-setup.js";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import type { AttemptResult } from "../../../shared/types.js";
import {
  CERTIFICATE_HEIGHT,
  CERTIFICATE_WIDTH,
  buildCertificateFilename,
  downloadCertificate,
  drawCertificate,
  formatCertificateDate,
  normalizeCertificateName,
  renderCertificatePng,
  validateCertificateName,
} from "./certificate.js";

const result: AttemptResult = {
  attemptId: "550e8400-e29b-41d4-a716-446655440000",
  questionSetId: "fixture-v1",
  score: 50,
  correctCount: 12,
  total: 24,
  estimatedIq: 100,
  iqRange: { low: 88, high: 112 },
  iqStandardError: 6.1,
  percentile: 50,
  completedAt: "2026-12-17T12:00:00.000Z",
  domainBreakdown: [],
};

interface FakeContext {
  fillRect: ReturnType<typeof vi.fn>;
  beginPath: ReturnType<typeof vi.fn>;
  arc: ReturnType<typeof vi.fn>;
  stroke: ReturnType<typeof vi.fn>;
  strokeRect: ReturnType<typeof vi.fn>;
  moveTo: ReturnType<typeof vi.fn>;
  lineTo: ReturnType<typeof vi.fn>;
  fillText: ReturnType<typeof vi.fn>;
  measureText: (text: string) => { width: number };
  font: string;
}

function createFakeContext(): FakeContext {
  const context: FakeContext = {
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    stroke: vi.fn(),
    strokeRect: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    fillText: vi.fn(),
    measureText: () => ({ width: 0 }),
    font: "",
  };

  context.measureText = (text: string) => {
    const size = Number(context.font.match(/(\d+(?:\.\d+)?)px/)?.[1] ?? 16);
    return { width: text.length * size * 0.6 };
  };

  return context;
}

const temporarySpies: MockInstance[] = [];

beforeEach(() => {
  mockedUrlObjects();
});

afterEach(() => {
  temporarySpies.splice(0).forEach((spy) => spy.mockRestore());
  vi.unstubAllGlobals();
});

function mockedUrlObjects(): void {
  vi.stubGlobal("URL", {
    createObjectURL: vi.fn(() => "blob:certificate-mock"),
    revokeObjectURL: vi.fn(),
  });
}

let lastCreatedCanvas: { width: number; height: number } | null = null;

function stubCreateElementCanvas(context: unknown, blob: Blob | null): void {
  const canvas = {
    width: 0,
    height: 0,
    getContext: vi.fn(() => context),
    toBlob: vi.fn((callback: (blob: Blob | null) => void) => {
      callback(blob);
    }),
  };
  lastCreatedCanvas = canvas;
  const spy = vi.spyOn(document, "createElement");
  (
    spy as unknown as { mockImplementation: (impl: (tagName: string) => unknown) => void }
  ).mockImplementation((tagName: string) => {
    if (tagName === "canvas") {
      return canvas as unknown as HTMLCanvasElement;
    }
    return document.createElementNS("http://www.w3.org/1999/xhtml", tagName);
  });
  temporarySpies.push(spy);
}

describe("certificate name helpers", () => {
  it("normalizes whitespace but keeps inner spacing", () => {
    expect(normalizeCertificateName("  Ada   Lovelace \n")).toBe("Ada Lovelace");
  });

  it("accepts a valid name", () => {
    expect(validateCertificateName("Ada Lovelace")).toEqual({ ok: true, name: "Ada Lovelace" });
  });

  it("rejects blank, control-character, and oversized names", () => {
    expect(validateCertificateName("   ")).toMatchObject({ ok: false });
    expect(validateCertificateName("Ada\u0007Lovelace")).toMatchObject({ ok: false });
    expect(validateCertificateName("Ada\nLovelace")).toMatchObject({ ok: false });
    expect(validateCertificateName("A".repeat(49))).toMatchObject({ ok: false });
    expect(validateCertificateName("A".repeat(48))).toEqual({ ok: true, name: "A".repeat(48) });
  });

  it("builds a sanitized PNG filename", () => {
    expect(buildCertificateFilename("Ada Lovelace")).toBe("IQ-Arc-Certificate-Ada-Lovelace.png");
    expect(buildCertificateFilename("  Dr.   José  O'Neil ")).toBe(
      "IQ-Arc-Certificate-Dr.-José-O'Neil.png",
    );
    expect(buildCertificateFilename("bad/name:here?")).toBe("IQ-Arc-Certificate-bad-name-here.png");
    expect(buildCertificateFilename("  --**--  ")).toBe("IQ-Arc-Certificate-Candidate.png");
    expect(buildCertificateFilename("a".repeat(64))).toBe(
      `IQ-Arc-Certificate-${"a".repeat(48)}.png`,
    );
  });

  it("formats the completion date and falls back for invalid input", () => {
    expect(formatCertificateDate("2026-12-17T12:00:00.000Z")).toBe("December 17, 2026");
    expect(formatCertificateDate("not-a-date")).toBe("not-a-date");
  });
});

describe("drawCertificate", () => {
  it("paints the branded certificate with the name and result values", () => {
    const context = createFakeContext();

    drawCertificate(context as unknown as CanvasRenderingContext2D, {
      name: "Ada Lovelace",
      result,
    });

    expect(context.fillRect).toHaveBeenCalled();
    expect(context.strokeRect).toHaveBeenCalled();
    expect(context.arc).toHaveBeenCalled();

    const drawnTexts = context.fillText.mock.calls.map((call) => call[0]);
    expect(drawnTexts).toContain("Certificate of Completion");
    expect(drawnTexts).toContain("Ada Lovelace");
    expect(drawnTexts).toContain("100");
    expect(drawnTexts).toContain("50 / 100");
    expect(drawnTexts).toContain("50th");
    expect(drawnTexts).toContain("95% range 88–112");
    expect(drawnTexts).toContain("Completed December 17, 2026");
    expect(drawnTexts).toContain("Attempt 550e8400");
  });

  it("shrinks an over-long name until it fits the printable width", () => {
    const context = createFakeContext();
    const longName = "B".repeat(48);

    drawCertificate(context as unknown as CanvasRenderingContext2D, { name: longName, result });

    const nameFont = context.font;
    const size = Number(nameFont.match(/(\d+)px/)?.[1] ?? 0);
    expect(longName.length * size * 0.6).toBeLessThanOrEqual(1280);
    expect(size).toBeLessThan(108);
  });
});

describe("renderCertificatePng", () => {
  it("rejects an invalid name before touching the canvas", async () => {
    await expect(renderCertificatePng({ name: "   ", result })).rejects.toThrow(
      /enter the name you want printed/i,
    );
  });

  it("waits for document fonts (tolerating load failures) before drawing", async () => {
    const context = createFakeContext();
    const blob = new Blob(["png-bytes"], { type: "image/png" });
    stubCreateElementCanvas(context, blob);
    const fonts = {
      load: vi
        .fn<(font: string) => Promise<unknown>>()
        .mockResolvedValueOnce([])
        .mockRejectedValueOnce(new Error("font offline")),
      ready: Promise.resolve(),
    };
    Object.defineProperty(document, "fonts", { configurable: true, value: fonts });

    await expect(renderCertificatePng({ name: "Ada Lovelace", result })).resolves.toBe(blob);

    expect(fonts.load).toHaveBeenCalledTimes(2);
    Reflect.deleteProperty(document, "fonts");
  });

  it("rejects when the browser has no 2D canvas support", async () => {
    stubCreateElementCanvas(null, null);

    await expect(renderCertificatePng({ name: "Ada Lovelace", result })).rejects.toThrow(
      /not supported in this browser/i,
    );
  });

  it("resolves a PNG blob after drawing on a supported canvas", async () => {
    const context = createFakeContext();
    const blob = new Blob(["png-bytes"], { type: "image/png" });
    stubCreateElementCanvas(context, blob);

    await expect(renderCertificatePng({ name: "Ada Lovelace", result })).resolves.toBe(blob);

    expect(lastCreatedCanvas?.width).toBe(CERTIFICATE_WIDTH);
    expect(lastCreatedCanvas?.height).toBe(CERTIFICATE_HEIGHT);
  });

  it("rejects when the canvas cannot produce an image", async () => {
    stubCreateElementCanvas(createFakeContext(), null);

    await expect(renderCertificatePng({ name: "Ada Lovelace", result })).rejects.toThrow(
      /image could not be created/i,
    );
  });
});

describe("downloadCertificate", () => {
  function stubAnchorClick(): MockInstance {
    return vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  }

  it("downloads the rendered blob under a sanitized filename and revokes the URL", async () => {
    stubAnchorClick();
    const context = createFakeContext();
    const blob = new Blob(["png-bytes"], { type: "image/png" });
    stubCreateElementCanvas(context, blob);

    await expect(downloadCertificate({ name: "Ada Lovelace", result })).resolves.toBe(
      "IQ-Arc-Certificate-Ada-Lovelace.png",
    );

    const url = URL as unknown as {
      createObjectURL: ReturnType<typeof vi.fn>;
      revokeObjectURL: ReturnType<typeof vi.fn>;
    };
    expect(url.createObjectURL).toHaveBeenCalledWith(blob);
    expect(url.revokeObjectURL).toHaveBeenCalledWith("blob:certificate-mock");
  });

  it("rejects an invalid name without creating a URL", async () => {
    stubAnchorClick();

    await expect(downloadCertificate({ name: "bad\u0007name", result })).rejects.toThrow(
      /one line of printable characters/i,
    );

    const url = URL as unknown as { createObjectURL: ReturnType<typeof vi.fn> };
    expect(url.createObjectURL).not.toHaveBeenCalled();
  });

  it("propagates rendering failures to the caller", async () => {
    stubAnchorClick();
    stubCreateElementCanvas(null, null);

    await expect(downloadCertificate({ name: "Ada Lovelace", result })).rejects.toThrow(
      /not supported in this browser/i,
    );
  });
});
