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
            onClick={() => console.log('Réserver une table au restaurant')}
            color={ButtonColor.Orange}
            style={ButtonStyle.Outline}
            size={ButtonSize.M}
            text="Réserver une table au restaurant"
          />,
        ]}
      ></Card>
      <Card
        title="Traiteur le Petit Saint Thomas"
        body={
          <p className="mb-3 font-normal text-gray-700 dark:text-gray-400">
            A la recherche d’un traiteur mariage sur-mesure ? Découvrez nos
            prestations traiteur en Vendée et en Loire-Atlantique. Mariages,
            anniversaires, événements professionnels, événements particuliers…
            Confiez-nous vos plus beaux moments.
          </p>
        }
        actions={[
          <a key={0} href="#" className="text-orange font-bold mb-3">
            En savoir plus
          </a>,
        ]}
      ></Card>
      <Card
        title="Bar à Vins et à Manger du Petit Saint Thomas"
        body={
          <p className="mb-3 font-normal text-gray-700 dark:text-gray-400">
            Découvrez votre nouveau bar à vins en Vendée. Concept de bar à vins
            et bar à tapas, découvrez une sélection de vins et de petits plats
            travaillés avec soin, à partager.
            <br />
            <br />
            Profitez du bar à vin et à manger les jeudi et vendredi soir et lors
            de nos soirées dégustation de vin...
          </p>
        }
        actions={[
          <a key={0} href="#" className="text-orange font-bold mb-3">
            En savoir plus
          </a>,
          <Button
            key={1}
            onClick={() => console.log('Réserver une table au bar à vins')}
            color={ButtonColor.Orange}
            style={ButtonStyle.Outline}
            size={ButtonSize.M}
            text="Réserver une table au bar à vins"
          />,
        ]}
      ></Card>
      <Card
        title="Les Villas du Petit Saint Thomas"
        body={
          <p className="mb-3 font-normal text-gray-700 dark:text-gray-400">
            Et pourquoi ne pas privatiser ou louer une villa en Vendée ?
            Découvrez nos deux gîtes en Vendée avec piscine. Non loin du bord de
            mer, à proximité de la ville et des activités, choisissez la villa
            au charme d’antan ou la villa d’architecte…
          </p>
        }
        actions={[
          <a key={0} href="#" className="text-orange font-bold mb-3">
            Bientôt disponible
          </a>,
        ]}
      ></Card>
      {/*
            <Footer></Footer>
*/}
    </div>
  );
}
