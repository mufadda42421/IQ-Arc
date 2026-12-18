// @vitest-environment jsdom
import "../../test-setup.js";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Quiz, type QuizQuestion } from "./Quiz.js";

const questions: QuizQuestion[] = [
  {
    id: "q1",
    domain: "logical",
    prompt: "What comes next?",
    options: ["A", "B", "C", "D"],
  },
  {
    id: "q2",
    domain: "verbal",
    prompt: "Choose the best answer.",
    options: ["One", "Two", "Three", "Four"],
  },
];

describe("Quiz", () => {
  it("renders an accessible radio group and tracks the selected answer", async () => {
    const user = userEvent.setup();
    render(<Quiz questions={questions} onSubmit={vi.fn()} />);

    expect(screen.getByRole("radiogroup", { name: /question 1 of 2/i })).toBeInTheDocument();
    expect(screen.getByText("What comes next?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /continue/i })).toBeDisabled();

    await user.click(screen.getByRole("radio", { name: "B" }));

    expect(screen.getByRole("radio", { name: "B" })).toBeChecked();
    expect(screen.getByRole("button", { name: /continue/i })).toBeEnabled();
  });

  it("submits the answer map after the final question", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Quiz questions={questions} onSubmit={onSubmit} />);

    await user.click(screen.getByRole("radio", { name: "A" }));
    await user.click(screen.getByRole("button", { name: /continue/i }));
    await user.click(screen.getByRole("radio", { name: "Two" }));
    await user.click(screen.getByRole("button", { name: /see my result/i }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({
      q1: 0,
      q2: 1,
    });
  });

  it("allows going back without losing an answer", async () => {
    const user = userEvent.setup();
    render(<Quiz questions={questions} onSubmit={vi.fn()} />);

    await user.click(screen.getByRole("radio", { name: "C" }));
    await user.click(screen.getByRole("button", { name: /continue/i }));
    await user.click(screen.getByRole("button", { name: /back/i }));

    expect(screen.getByRole("radio", { name: "C" })).toBeChecked();
  });
});
