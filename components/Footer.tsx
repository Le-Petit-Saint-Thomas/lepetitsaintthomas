import {ReactElement} from "react";
import Items, {ItemsSize} from "./Items";


export default function Footer(): ReactElement {
  return (
      <div className="container px-5 py-2 mx-auto">
        <div className="flex flex-wrap bg-gray">
            <img alt="logo" className="block object-cover object-center w-full h-full"
                 src="/logos/white-submenus.png"/>
        </div>
          <Items size={ItemsSize.M}>
              <div className="flex flex-wrap bg-gray">

                  <span className="text-white"><span className="font-bold">Le PETIT SAINT THOMAS</span><br/><span>25 rue de Lattre de Tassigny<br/>85710 La Garnache</span><br/><span className="font-bold">Tel : 02 51 49 05 99</span></span>
                  <span className="text-orange"><a>contact@lepetitsaintthomas.com</a><br/><a>reservationsaintthomas@gmail.com</a></span>
              </div>
              <div className="flex flex-wrap bg-gray">
                  <img alt="logo" className="block object-cover object-center w-full h-full"
                       src="/logos/white-submenus.png"/>
              </div>
              <div className="flex flex-wrap bg-gray">
                  <img alt="logo" className="block object-cover object-center w-full h-full"
                       src="/logos/white-submenus.png"/>
              </div>
          </Items>
          <div className="flex flex-wrap content-between bg-black gap-px">
              <a className="text-white">Mention légales et CGV</a>
              <a className="text-white">Recrutement</a>
              <a className="text-white">Graphisme : www.pause-graphique.fr</a>
              <a className="text-white">Conception / Réalisation : Sarah Moinard, Maxime Bourmaud</a>
          </div>
      </div>
  );
}
