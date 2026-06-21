import * as helpers from "../helpers";

describe("helpers", () => {
  const originalMaxSafeInteger = Number.MAX_SAFE_INTEGER;

  beforeEach(() => {
    // Mock Number.MAX_SAFE_INTEGER to a smaller value for testing purposes as NodeJS supports larger integers than Web.
    Object.defineProperty(Number, "MAX_SAFE_INTEGER", {
      value: 9007199254740991,
    });
  });

  afterEach(() => {
    Object.defineProperty(Number, "MAX_SAFE_INTEGER", {
      value: originalMaxSafeInteger,
    });
  });

  describe("jsonReviverWithBigInt", () => {
    it("should return the source value if the value is a number and the source is defined and exceeds MAX_SAFE_INTEGER", () => {
      const key = "key";
      const value = 9007199254740992;
      const source = "9007199254740992";
      const context = { source };

      const result = helpers.jsonReviverWithBigInt(key, value, context);
      expect(result).toBe(source);
    });

    it("should return the source value if the value is a number and the source defined is less than -MAX_SAFE_INTEGER", () => {
      const key = "key";
      const value = -9007199254740992;
      const source = "-9007199254740992";
      const context = { source };

      const result = helpers.jsonReviverWithBigInt(key, value, context);
      expect(result).toBe(source);
    });

    it("should return the value if the value is a number and the source defined is less than or equal to MAX_SAFE_INTEGER", () => {
      const key = "key";
      const value = 9007199254740991;
      const source = 9007199254740991;
      const context = { source };

      const result = helpers.jsonReviverWithBigInt(key, value, context);
      expect(result).toBe(source);
    });
  });

  it("should return the value if the value is a number and the source defined is greater than or equal to -MAX_SAFE_INTEGER", () => {
    const key = "key";
    const value = -9007199254740991;
    const source = -9007199254740991;
    const context = { source };

    const result = helpers.jsonReviverWithBigInt(key, value, context);
    expect(result).toBe(source);
  });

  describe("isTaskPdf", () => {
    it("detects pdf by text_render_type", () => {
      expect(helpers.isTaskPdf({ data: { text_render_type: "pdf" } })).toBe(true);
    });

    it("detects pdf by data_file extension", () => {
      expect(
        helpers.isTaskPdf({
          data: { data_file: "local-storage://docs/GBT4754-2017.pdf" },
        }),
      ).toBe(true);
    });

    it("returns false for image tasks", () => {
      expect(
        helpers.isTaskPdf({
          data: { data_file: "local-storage://images/sample.jpg", text_render_type: "plain_text" },
        }),
      ).toBe(false);
    });
  });

  describe("getTaskPdfFilename", () => {
    it("extracts filename from data_file", () => {
      expect(
        helpers.getTaskPdfFilename({
          data: { data_file: "local-storage://folder/GBT4754-2017 (1).pdf" },
        }),
      ).toBe("GBT4754-2017 (1).pdf");
    });

    it("strips query string from preview URLs", () => {
      expect(
        helpers.getTaskPdfFilename({
          data: {
            data_file: "/api/data-sources/local-storage/preview/?path=docs%2Freport.pdf&token=abc",
          },
        }),
      ).toBe("report.pdf");
    });
  });
});
