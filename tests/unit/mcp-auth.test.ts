import { describe, expect, it } from "vitest";
import { isUsableKey, keyIsValid } from "../../mcp-server/auth";

const KEY = "correct-horse-battery-staple";

describe("ключ MCP-сервера", () => {
  it("пускает только с точным ключом", () => {
    expect(keyIsValid(`Bearer ${KEY}`, KEY)).toBe(true);
  });

  it("не пускает без ключа, с чужим ключом и с неверным форматом", () => {
    expect(keyIsValid(undefined, KEY)).toBe(false);
    expect(keyIsValid("", KEY)).toBe(false);
    expect(keyIsValid("Bearer ", KEY)).toBe(false);
    expect(keyIsValid(`Bearer ${KEY}x`, KEY)).toBe(false);
    expect(keyIsValid(`Bearer ${KEY.slice(1)}`, KEY)).toBe(false);
    expect(keyIsValid(KEY, KEY)).toBe(false);
    expect(keyIsValid(`Basic ${KEY}`, KEY)).toBe(false);
  });

  it("если ключ на сервере не задан или короткий — не пускает никого, даже с пустым ключом", () => {
    expect(keyIsValid("Bearer ", undefined)).toBe(false);
    expect(keyIsValid("Bearer ", "")).toBe(false);
    expect(keyIsValid("Bearer short", "short")).toBe(false);
    expect(isUsableKey(undefined)).toBe(false);
    expect(isUsableKey("short")).toBe(false);
    expect(isUsableKey(KEY)).toBe(true);
  });
});
