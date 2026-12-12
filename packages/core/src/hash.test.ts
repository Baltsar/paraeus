import { describe, expect, it } from "vitest";
import { sha256Hex } from "./hash";

describe("sha256Hex", () => {
  it("hashes the empty string", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  });

  it("hashes ascii text", () => {
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("hashes Swedish letters as UTF-8", () => {
    expect(sha256Hex("åäö")).toBe("5d0d31f63d1712b2ea533b0c4946c2f1014faf152f0c0e5ee5b81c85e8799953");
  });

  it("hashes input spanning several blocks", () => {
    expect(sha256Hex("a".repeat(1000))).toBe(
      "41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3",
    );
  });

  it("hashes a character outside the basic plane as one four-byte sequence", () => {
    expect(sha256Hex("\u{1D11E}")).toBe(
      "e419efd3d6046adf7662b0daadab65047e8014a523316d7ccc8710de694aa9b6",
    );
  });
});
