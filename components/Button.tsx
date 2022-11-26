import { ReactElement } from "react";

enum ButtonSize {
  XS = "xs",
  S = "s",
  M = "m",
  L = "l",
  XL = "xl",
}
enum ButtonColor {
  White = "white",
  Gray = "gray",
  Orange = "orange",
}

enum ButtonStyle {
  Outline = "outline",
  Regular = "regular",
}

type ButtonProps = {
  onClick: () => void;
  text: string;
  color: ButtonColor;
  style: ButtonStyle;
  size?: ButtonSize;
};

const ButtonConfigs: Record<string, string> = {
  "outline-orange": "text-orange border-orange",
  "outline-gray": "text-gray border-gray",
  "outline-white": "text-white border-white",
  "regular-orange": "bg-orange text-white border-orange",
  "regular-gray": "bg-gray text-white border-gray",
  "regular-white": "bg-white text-black border-white",
  xs: "text-xs px-4 py-3",
  s: "text-sm px-4 py-3",
  m: "px-4 py-3",
  l: "text-lg px-4 py-3",
  xl: "text-xl px-4 py-3",
};

export default function Button(props: ButtonProps): ReactElement {
  const {
    color = ButtonColor.Orange,
    style = ButtonStyle.Outline,
    size = ButtonSize.M,
    text,
  } = props;

  return (
    <button
      className={` font-semibold text-center uppercase border ${
        ButtonConfigs[`${style}-${color}`]
      } ${ButtonConfigs[size]}`}
    >
      {text}
    </button>
  );
}

export { ButtonSize, ButtonStyle, ButtonColor };
