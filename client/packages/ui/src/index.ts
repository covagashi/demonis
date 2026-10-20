export const name = "@dc/ui";

export type {
  ButtonProps,
  ButtonSize,
  ButtonVariant,
} from "./components/Button";
export { Button } from "./components/Button";
export type { CheckboxProps } from "./components/Checkbox";
export { Checkbox } from "./components/Checkbox";
export type { GaugeKind, GaugeProps } from "./components/Gauge";
export { Gauge, gaugeRatio } from "./components/Gauge";
export type { NumberInputProps } from "./components/NumberInput";
export { NumberInput } from "./components/NumberInput";
export type { TabItem, TabsProps } from "./components/Tabs";
export { Tabs } from "./components/Tabs";
export type { TextFieldProps } from "./components/TextField";
export { TextField } from "./components/TextField";
export type { TooltipProps } from "./components/Tooltip";
export {
  TOOLTIP_CLOSE_DELAY_MS,
  TOOLTIP_OPEN_DELAY_MS,
  Tooltip,
} from "./components/Tooltip";
export { formatNumber } from "./format";
export type { I18nKey, I18nParams } from "./i18n";
export { t } from "./i18n";
export {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  computeUiScale,
  MAX_UI_SCALE,
  MIN_UI_SCALE,
  setUiScale,
  startUiScale,
  useUiScale,
} from "./scale";
