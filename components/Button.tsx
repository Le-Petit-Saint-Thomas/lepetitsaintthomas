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
  Circle = "circle",
}

type ButtonProps = {
  onClick: () => void;
  text: string;
  leadingIcon?: string;
  centerIcon?: string;
  trailingIcon?: string;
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
  "circle-orange": "bg-orange text-white border-orange rounded-full",
  "circle-gray": "bg-gray text-white border-gray rounded-full",
  "circle-white": "bg-white text-black border-white rounded-full",
  xs: "text-xs px-4 py-3",
  s: "text-sm px-4 py-3",
  m: "px-4 py-3",
  l: "text-lg px-4 py-3",
  xl: "text-xl px-4 py-3",
};

export default function Button(props: ButtonProps): ReactElement {
  const {
    leadingIcon,
    trailingIcon,
    centerIcon,
    color = ButtonColor.Orange,
    style = ButtonStyle.Outline,
    size = ButtonSize.M,
    text,
  } = props;

  return (
    <button
      className={` font-semibold text-center uppercase border inline-flex items-center ${
        ButtonConfigs[`${style}-${color}`]
      } ${ButtonConfigs[size]}`}
    >
      {leadingIcon && <img src={leadingIcon} alt='icon' className="mr-2 w-4 h-4 fill-current"></img>}
      {centerIcon ? <img src={centerIcon} alt='icon' className="w-4 h-4 fill-current"></img> : <span>{text}</span>}
      {trailingIcon && <img src={trailingIcon} alt='icon' className="ml-2 w-4 h-4 fill-current"></img>}
    </button>
  );
}

export { ButtonSize, ButtonStyle, ButtonColor };
