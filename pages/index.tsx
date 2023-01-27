import Button, {ButtonColor, ButtonSize, ButtonStyle} from "../components/Button";
import Gallery, {GallerySize} from "../components/Gallery";
import Footer from "../components/Footer";
import Navbar from "../components/Navbar";
import Maps from "../components/Maps";
import { Wrapper, Status } from "@googlemaps/react-wrapper";
import Spinner from "../components/Spinner";
import {ReactElement} from "react";
import Items from "../components/Items";

const render = (status: Status): ReactElement => {
    if (status === Status.LOADING) return <Spinner/>;
    if (status === Status.FAILURE) return <h3>{status} ...</h3>;
    return <Maps center={{ lat: -34.397, lng: 150.644 }} zoom={4} />;
};

export default function Index() {
  return (
    <div className="mx-12 my-6">
        <Navbar></Navbar>

        <br />
        <br />

        <Button
            onClick={() => console.log("toto")}
            color={ButtonColor.Gray}
            style={ButtonStyle.Regular}
            text="Hello World Gray"
        />

        <Wrapper
            apiKey={'AIzaSyAKoV_BDJgixLc3iElZUUPVT1AgApwIKJU'}
            render={render}
        >
            <Maps center={{ lat: -34.397, lng: 150.644 }} zoom={4}/>
        </Wrapper>


        <Button
        onClick={() => console.log("toto")}
        color={ButtonColor.Gray}
        style={ButtonStyle.Outline}
        text="Hello World Gray"
      />

      <br />
      <br />

      <Button
        onClick={() => console.log("toto")}
        color={ButtonColor.Orange}
        style={ButtonStyle.Outline}
        size={ButtonSize.XS}
        text="Hello World Orange"
      />

      <br />
      <br />

      <Button
        onClick={() => console.log("toto")}
        color={ButtonColor.Orange}
        style={ButtonStyle.Outline}
        size={ButtonSize.S}
        text="Hello World Orange"
      />

      <br />
      <br />

      <Button
        onClick={() => console.log("toto")}
        color={ButtonColor.Orange}
        style={ButtonStyle.Outline}
        size={ButtonSize.M}
        text="Hello World Orange"
      />

      <br />
      <br />

      <Button
        onClick={() => console.log("toto")}
        color={ButtonColor.Orange}
        style={ButtonStyle.Outline}
        size={ButtonSize.L}
        text="Hello World Orange"
      />

      <br />
      <br />

      <Button
        onClick={() => console.log("toto")}
        color={ButtonColor.Orange}
        style={ButtonStyle.Outline}
        size={ButtonSize.XL}
        text="Hello World Orange"
      />

      <br />
      <br />

      <Button
        onClick={() => console.log("toto")}
        color={ButtonColor.Orange}
        style={ButtonStyle.Regular}
        size={ButtonSize.XS}
        text="Hello World Orange"
      />

      <br />
      <br />

      <Button
        onClick={() => console.log("toto")}
        color={ButtonColor.Orange}
        style={ButtonStyle.Regular}
        size={ButtonSize.S}
        text="Hello World Orange"
      />

      <br />
      <br />

      <Button
        onClick={() => console.log("toto")}
        color={ButtonColor.Orange}
        style={ButtonStyle.Regular}
        size={ButtonSize.M}
        text="Hello World Orange"
      />

      <br />
      <br />

      <Button
        onClick={() => console.log("toto")}
        color={ButtonColor.Orange}
        style={ButtonStyle.Regular}
        size={ButtonSize.L}
        text="Hello World Orange"
      />

      <br />
      <br />

      <Button
        onClick={() => console.log("toto")}
        color={ButtonColor.Orange}
        style={ButtonStyle.Regular}
        size={ButtonSize.XL}
        text="Hello World Orange"
      />

        <br />
        <br />

        <Button
            onClick={() => console.log("toto")}
            color={ButtonColor.Gray}
            style={ButtonStyle.Regular}
            text="Hello World Gray"
            leadingIcon="/icons/present-white.png"
        />

        <br />
        <br />

        <Button
            onClick={() => console.log("toto")}
            color={ButtonColor.Gray}
            style={ButtonStyle.Regular}
            text="Hello World Gray"
            trailingIcon="/icons/present-white.png"
        />

        <br />
        <br />

        <Button
            onClick={() => console.log("toto")}
            color={ButtonColor.Gray}
            style={ButtonStyle.Regular}
            text="Hello World Gray"
            leadingIcon="/icons/present-white.png"
            trailingIcon="/icons/present-white.png"
        />

        <Button
            onClick={() => console.log("toto")}
            color={ButtonColor.Orange}
            style={ButtonStyle.Circle}
            text="Hello World Gray"
            centerIcon="/icons/present-white.png"
        />

        <br />
        <br />

        <Items>
            <div key={1}>Toto</div>
            <div key={1}>Toto</div>
        </Items>

      {/* <header className="flex flex-row mb-6">
        <div>LOGO</div>
        <div className="flex flex-row flex-auto">
          <span className="px-2">A Propos</span>
          <span className="px-2">Bar à Vins</span>
          <span className="px-2">Restaurant</span>
          <span className="px-2">Traiteur</span>
          <span className="px-2">Les Villas</span>
          <span className="px-2">Contact</span>
          <span className="px-2">Réserver</span>
          <span className="px-2">Offrir</span>
          <span className="px-2">Panier</span>
        </div>
      </header> */}
      {/* <main className="relative flex flex-col">
        <div className="flex flex-row aspect-video bg-cover bg-[url('/photos/header-background.jpg')] align-middle justify-center">
          <span className='p-3 mx-3 text-white border-2 border-white'>button1</span>
          <span className='p-3 mx-3 text-white border-2 border-white'>button2</span>
        </div>
        <div className="justify-center -mx-12 -my-24 align-middle bg-orange-600 -z-10">
          <img src="/logos/white-submenus.png" className=''/>
        </div>
      </main> */}

        <Gallery images={['/photos/restaurant/gallery-1.jpg', '/photos/restaurant/gallery-2.jpg', '/photos/restaurant/gallery-3.jpg', '/photos/restaurant/gallery-4.jpg', '/photos/restaurant/gallery-5.jpg', '/photos/restaurant/gallery-6.jpg']} size={GallerySize.S}/>

        <br />
        <br />

        <Gallery images={['/photos/restaurant/gallery-1.jpg', '/photos/restaurant/gallery-2.jpg', '/photos/restaurant/gallery-3.jpg', '/photos/restaurant/gallery-4.jpg', '/photos/restaurant/gallery-5.jpg', '/photos/restaurant/gallery-6.jpg']} size={GallerySize.M}/>

        <br />
        <br />

        <Gallery images={['/photos/restaurant/gallery-1.jpg', '/photos/restaurant/gallery-2.jpg', '/photos/restaurant/gallery-3.jpg', '/photos/restaurant/gallery-4.jpg', '/photos/restaurant/gallery-5.jpg', '/photos/restaurant/gallery-6.jpg']} size={GallerySize.L}/>

        <br />
        <br />

        <Gallery images={['/photos/restaurant/gallery-1.jpg', '/photos/restaurant/gallery-2.jpg', '/photos/restaurant/gallery-3.jpg', '/photos/restaurant/gallery-4.jpg', '/photos/restaurant/gallery-5.jpg', '/photos/restaurant/gallery-6.jpg']} size={GallerySize.XL}/>

        <br />
        <br />

        <Footer></Footer>
    </div>
  );
}
