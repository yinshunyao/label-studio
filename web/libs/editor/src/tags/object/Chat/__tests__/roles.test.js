import { isUserRole } from "../roles";
import { readMessageRole, readMessageText } from "../readMessage";

describe("Chat message helpers", () => {
  it("aligns user-like roles to the right", () => {
    expect(isUserRole("user")).toBe(true);
    expect(isUserRole("USER")).toBe(true);
    expect(isUserRole("用户")).toBe(true);
    expect(isUserRole("assistant")).toBe(false);
    expect(isUserRole("agent")).toBe(false);
  });

  it("reads role/content and falls back to author/text", () => {
    expect(readMessageRole({ role: "assistant" })).toBe("assistant");
    expect(readMessageRole({ author: "user" })).toBe("user");
    expect(readMessageText({ content: "hello" })).toBe("hello");
    expect(readMessageText({ text: "hi" })).toBe("hi");
  });
});
