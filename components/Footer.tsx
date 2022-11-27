import { ReactElement } from "react";



export default function Footer(): ReactElement {
  return (
      <div className="container px-5 py-2 mx-auto">
        <div className="flex flex-wrap bg-gray">
            <img alt="logo" className="block object-cover object-center w-full h-full"
                 src="/logos/white-submenus.png"/>
        </div>
          <div className="flex flex-wrap content-between bg-black gap-px">
              <a className="text-white">Mention légales et CGV</a>
              <a className="text-white">Recrutement</a>
              <a className="text-white">Graphisme : www.pause-graphique.fr</a>
              <a className="text-white">Conception / Réalisation : Sarah Moinard, Maxime Bourmaud</a>
          </div>
      </div>
  );
}
