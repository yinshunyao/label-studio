import {
  GRID_LAYOUT_PRESETS,
  getCurrentPageTaskIds,
  matchesGridLayoutPreset,
  toggleSelectCurrentPage,
  isTypingFocusTarget,
} from "../gridLayoutPresets";

describe("gridLayoutPresets", () => {
  it("defines expected page size presets", () => {
    expect(GRID_LAYOUT_PRESETS.map((p) => p.pageSize)).toEqual([2, 6, 8, 15, 24]);
    GRID_LAYOUT_PRESETS.forEach((preset) => {
      expect(preset.pageSize).toBe(preset.rows * preset.cols);
    });
  });

  it("matches grid layout preset by rows and cols", () => {
    expect(matchesGridLayoutPreset(2, 3)).toBe(true);
    expect(matchesGridLayoutPreset(2, 4)).toBe(true);
    expect(matchesGridLayoutPreset(5, 5)).toBe(false);
  });

  it("toggles select all on current page", () => {
    const selected = {
      all: false,
      clear: jest.fn(function () {
        this.all = false;
      }),
      isSelected: jest.fn((id) => id === 1),
      toggleItem: jest.fn(),
    };

    toggleSelectCurrentPage(selected, [1, 2]);
    expect(selected.toggleItem).toHaveBeenCalledWith(2);

    selected.isSelected.mockImplementation((id) => [1, 2].includes(id));
    selected.toggleItem.mockClear();
    toggleSelectCurrentPage(selected, [1, 2]);
    expect(selected.toggleItem).toHaveBeenCalledWith(1);
    expect(selected.toggleItem).toHaveBeenCalledWith(2);
  });

  it("exits global all-mode before page toggle", () => {
    const selected = {
      all: true,
      clear: jest.fn(function () {
        this.all = false;
      }),
      isSelected: jest.fn(() => true),
      toggleItem: jest.fn(),
    };

    toggleSelectCurrentPage(selected, [10, 11]);
    expect(selected.clear).toHaveBeenCalled();
    expect(selected.toggleItem).toHaveBeenCalledWith(10);
    expect(selected.toggleItem).toHaveBeenCalledWith(11);
  });

  it("reads current page ids from data store list", () => {
    expect(getCurrentPageTaskIds({ list: [{ id: 1 }, { id: "2" }, {}, { id: null }] })).toEqual([1, "2"]);
    expect(getCurrentPageTaskIds(undefined)).toEqual([]);
  });

  it("detects typing focus targets", () => {
    document.body.innerHTML = '<input id="input" /><textarea id="area"></textarea>';
    expect(isTypingFocusTarget()).toBe(false);

    document.getElementById("input").focus();
    expect(isTypingFocusTarget()).toBe(true);

    document.getElementById("area").focus();
    expect(isTypingFocusTarget()).toBe(true);
  });
});
