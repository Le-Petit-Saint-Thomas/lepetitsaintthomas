import Footer from '../../components/Footer';
import Navbar from '../../components/Navbar';
import Maps from '../../components/Maps';
import { Status } from '@googlemaps/react-wrapper';
import Spinner from '../../components/Spinner';
import React, { ReactElement } from 'react';
import Banner from '../../components/Banner';
import Button, {
  ButtonColor,
  ButtonSize,
  ButtonStyle,
} from '../../components/Button';
import Card from '../../components/Card';

const render = (status: Status): ReactElement => {
  if (status === Status.LOADING) return <Spinner />;
  if (status === Status.FAILURE) return <h3>{status} ...</h3>;
  return <Maps center={{ lat: -34.397, lng: 150.644 }} zoom={4} />;
};

export default function Home() {
  return (
    <div className="mx-12 my-6">
      <Navbar></Navbar>
      {/*<Banner image={'/photos/home/banner.jpg'}>
        <Button
          onClick={() => console.log('Réserver une table')}
          color={ButtonColor.White}
          style={ButtonStyle.Outline}
          size={ButtonSize.XL}
          text="Réserver une table"
        />
        <Button
          onClick={() => console.log('Offrir une expérience')}
          color={ButtonColor.White}
          style={ButtonStyle.Outline}
          size={ButtonSize.XL}
          text="Réserver une table"
          trailingIcon="/icons/present-white.png"
        />
      </Banner>*/}
      <Card
        title="Restaurant le Petit Saint Thomas"
        body={
          <p className="mb-3 font-normal text-gray-700 dark:text-gray-400">
            Un restaurant gastronomique en Vendée niché au cœur de la bande
            rétro-littorale vendéenne, entre Noirmoutier et Nantes.
            <br />
            <br />
            Restaurant BIB Michelin et Maître Restaurateur, le Petit Saint
            Thomas travaille des produits locaux, de saison et 100% fait-maison.
          </p>
        }
        actions={[
          <a key={0} href="#" className="text-orange font-bold mb-3">
            En savoir plus
          </a>,
          <Button
            key={1}
            onClick={() => console.log('Réserver une table')}
            color={ButtonColor.Orange}
            style={ButtonStyle.Outline}
            size={ButtonSize.M}
            text="Réserver une table au restaurant"
          />,
        ]}
      ></Card>
      {/*
            <Footer></Footer>
*/}
    </div>
  );
}
