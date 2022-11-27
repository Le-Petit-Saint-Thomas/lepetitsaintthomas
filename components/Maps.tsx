import {ReactElement, useEffect, useRef} from "react";

type MapsProps = {
  center: google.maps.LatLngLiteral;
  zoom: number;
};

export default function Maps(props: MapsProps): ReactElement {
  const {
    center,
    zoom,
  } = props;

  const ref = useRef<HTMLElement>();

  useEffect(() => {
    if (ref.current) {
      new window.google.maps.Map(ref.current, {
        center,
        zoom,
      });
    }
  }, []);

  return <div ref={ref} id="map" />;
}
