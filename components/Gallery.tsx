import { ReactElement } from "react";

enum GallerySize {
  S = "s",
  M = "m",
  L = "l",
  XL = "xl",
}

type GalleryProps = {
  images: Array<string>;
  size?: GallerySize;
};

const GalleryConfigs: Record<string, string> = {
  s: "w-1/2",
  m: "w-1/3",
  l: "w-1/4",
  xl: "w-1/5",
};

export default function Gallery(props: GalleryProps): ReactElement {
  const {
    images = [],
    size = GallerySize.M,
  } = props;

  return (
      <div className="container px-5 py-2 mx-auto lg:pt-12 lg:px-32">
        <div className="flex flex-wrap -m-1 md:-m-2">
          <>
            {images.map((image: string, index: number) => {
              return (<div className={`flex flex-wrap ${GalleryConfigs[size]}`} key={index}>
                <div className="w-full">
                  <img alt="gallery" className="block object-cover object-center w-full h-full"
                       src={image}/>
                </div>
              </div>);
            })}
          </>
        </div>
      </div>
  );
}

export { GallerySize };
