
import { FC, useEffect } from "react";

export const Axeptio: FC = () => {
  useEffect(() => {
    const el = document.createElement("script");
    el.setAttribute("src", "https://static.axept.io/sdk.js");
    el.setAttribute("type", "text/javascript");
    el.setAttribute("async", "true");
    //TODO: Replace with the axeptio id
    el.setAttribute("data-id", "5d40273ba87a1d369584df39");
    if (document.body !== null) {
      document.body.appendChild(el);
    }
  }, []);

  return null;
};
