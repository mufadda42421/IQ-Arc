// @vitest-environment jsdom
import "../../test-setup.js";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SPATIAL_SYMBOLS } from "../../../shared/types.js";
import { QuestionVisual } from "./QuestionVisual.js";

describe("QuestionVisual", () => {
  it("renders every rotation symbol and its rotation instruction", () => {
    for (const symbol of SPATIAL_SYMBOLS) {
      const { container, unmount } = render(
        <QuestionVisual visual={{ kind: "rotation", symbol, degrees: 90, clockwise: true }} />,
      );

      expect(container.querySelector("svg")).not.toBeNull();
      expect(screen.getByText("Rotate 90° clockwise")).toBeInTheDocument();
      unmount();
    }
  });

  it("renders every spatial symbol in a matrix and marks the missing cell", () => {
    const { container } = render(
      <QuestionVisual
        visual={{
          kind: "matrix",
          grid: [SPATIAL_SYMBOLS.slice(0, 5), [...SPATIAL_SYMBOLS.slice(5), null]],
          missing: { row: 1, col: 10 },
          options: [{ grid: [[null]] }],
        }}
      />,
    );

    expect(screen.getByRole("img", { name: /pattern grid/i })).toBeInTheDocument();
    expect(container.querySelectorAll("svg")).toHaveLength(SPATIAL_SYMBOLS.length);
    expect(screen.getByText("?")).toHaveAttribute("aria-label", "Missing cell");
    expect(container.querySelector(".is-missing")).not.toBeNull();
  });
});
