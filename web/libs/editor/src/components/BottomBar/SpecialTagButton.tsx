import type React from "react";
import { observer } from "mobx-react";
import { Button, ButtonGroup, Dropdown, useDropdown } from "@humansignal/ui";
import { IconChevronDown, IconCross } from "@humansignal/icons";
import { SPECIAL_TAG_OPTIONS, SPECIAL_TAG_PLACEHOLDER } from "../../utils/specialTags";
import { cn } from "../../utils/bem";
import "./SpecialTagButton.scss";

type Props = {
  annotation: { specialTag?: string; setSpecialTag?: (value: string) => void };
  disabled?: boolean;
};

const SpecialTagMenu = observer(({ current, onSelect }: { current: string; onSelect: (value: string) => void }) => {
  const dropdown = useDropdown();
  const root = cn("special-tag");

  return (
    <div className={root.elem("menu").toClassName()}>
      {SPECIAL_TAG_OPTIONS.map((value) => (
        <button
          key={value}
          type="button"
          className={root.elem("option").mod({ selected: current === value }).toClassName()}
          onClick={() => {
            onSelect(value);
            dropdown?.close?.();
          }}
        >
          {value}
        </button>
      ))}
    </div>
  );
});

export const SpecialTagButton = observer(({ annotation, disabled = false }: Props) => {
  if (!annotation) return null;
  const current = annotation.specialTag || "";
  const root = cn("special-tag");

  const selectTag = (value: string) => {
    annotation.setSpecialTag?.(current === value ? "" : value);
  };

  const clearTag = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    annotation.setSpecialTag?.("");
  };

  return (
    <div className={root.toClassName()}>
      <ButtonGroup>
        <Dropdown.Trigger alignment="top-right" content={disabled ? null : <SpecialTagMenu current={current} onSelect={selectTag} />}>
          <Button
            aria-label="特殊标签"
            variant="neutral"
            look="outlined"
            size="smaller"
            className={root.elem("trigger").toClassName()}
            disabled={disabled}
          >
            <span className={root.elem("label").mod({ placeholder: !current }).toClassName()}>
              {current || SPECIAL_TAG_PLACEHOLDER}
            </span>
            {current && !disabled ? (
              <span
                className={root.elem("clear").toClassName()}
                role="button"
                aria-label="清除特殊标签"
                onMouseDown={clearTag}
                onClick={clearTag}
              >
                <IconCross />
              </span>
            ) : null}
          </Button>
        </Dropdown.Trigger>
        <Dropdown.Trigger alignment="top-right" content={disabled ? null : <SpecialTagMenu current={current} onSelect={selectTag} />}>
          <Button
            variant="neutral"
            look="outlined"
            size="smaller"
            className={root.elem("chevron").toClassName()}
            disabled={disabled}
            aria-label="打开特殊标签"
          >
            <IconChevronDown />
          </Button>
        </Dropdown.Trigger>
      </ButtonGroup>
    </div>
  );
});
