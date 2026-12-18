// @vitest-environment jsdom
import "../../test-setup.js";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Result, type ResultViewModel } from "./Result.js";
import { downloadCertificate } from "./certificate.js";

vi.mock("./certificate.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./certificate.js")>();
  return {
    ...actual,
    downloadCertificate: vi.fn(),
  };
});

const mockedDownloadCertificate = vi.mocked(downloadCertificate);

const result: ResultViewModel = {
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
  domainBreakdown: [
    { domain: "logical", correct: 3, total: 6, percentage: 50 },
    { domain: "verbal", correct: 3, total: 6, percentage: 50 },
    { domain: "numerical", correct: 3, total: 6, percentage: 50 },
    { domain: "spatial", correct: 3, total: 6, percentage: 50 },
  ],
};

function renderResult() {
  return render(<Result result={result} />);
}

describe("Result", () => {
  it("shows the score, confidence range, and domain breakdown", () => {
    renderResult();

    expect(screen.getByRole("heading", { name: "Your result" })).toBeInTheDocument();
    expect(screen.getByText("12 of 24 correct")).toBeInTheDocument();
    expect(screen.getByText("50 / 100")).toBeInTheDocument();
    expect(screen.getByText("95% range 88–112")).toBeInTheDocument();
    expect(
      screen.getByLabelText("Estimated IQ 100, 95% confidence range 88 to 112"),
    ).toBeInTheDocument();
    expect(screen.getByText("Logical reasoning")).toBeInTheDocument();
  });

  it("previews the certificate with the typed name", async () => {
    const user = userEvent.setup();
    renderResult();

    const preview = screen.getByLabelText("Certificate preview");
    expect(preview).toHaveTextContent("Your name");
    expect(preview).toHaveTextContent("100");

    await user.type(screen.getByLabelText(/name on certificate/i), "Ada Lovelace");

    expect(preview).toHaveTextContent("Ada Lovelace");
    expect(screen.getByRole("button", { name: /download certificate/i })).toBeEnabled();
  });

  it("rejects a blank name without downloading", async () => {
    const user = userEvent.setup();
    renderResult();

    await user.click(screen.getByRole("button", { name: /download certificate/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/enter the name you want printed/i);
    expect(mockedDownloadCertificate).not.toHaveBeenCalled();
    expect(screen.getByText("50 / 100")).toBeInTheDocument();
  });

  it("rejects a name longer than the limit", async () => {
    const user = userEvent.setup();
    renderResult();

    await user.type(
      screen.getByLabelText(/name on certificate/i),
      "Bartholomew Montgomery Fitzwilliam Vandermere-Ashworth",
    );
    await user.click(screen.getByRole("button", { name: /download certificate/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/48 characters or fewer/i);
    expect(mockedDownloadCertificate).not.toHaveBeenCalled();
  });

  it("downloads a certificate and reports the generated filename", async () => {
    const user = userEvent.setup();
    mockedDownloadCertificate.mockResolvedValueOnce("IQ-Arc-Certificate-Ada-Lovelace.png");
    renderResult();

    await user.type(screen.getByLabelText(/name on certificate/i), "  Ada   Lovelace  ");
    await user.click(screen.getByRole("button", { name: /download certificate/i }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Downloaded IQ-Arc-Certificate-Ada-Lovelace.png",
    );
    expect(mockedDownloadCertificate).toHaveBeenCalledWith({
      name: "Ada Lovelace",
      result,
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps the score visible and explains a certificate rendering failure", async () => {
    const user = userEvent.setup();
    mockedDownloadCertificate.mockRejectedValueOnce(
      new Error("Certificate rendering is not supported in this browser."),
    );
    renderResult();

    await user.type(screen.getByLabelText(/name on certificate/i), "Ada Lovelace");
    await user.click(screen.getByRole("button", { name: /download certificate/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not create the certificate/i);
    expect(screen.getByText("50 / 100")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /download certificate/i })).toBeEnabled();
  });
});
