import { NextPage } from 'next';
import { LPSTPayPalForm } from '../../components/paypalForm';
import { LPSTGallery } from '../../components/gallery';

export const Offer: NextPage = () => {
  const images = [
    {
      src: '/photos/restaurant/gallery-1.jpg',
      alt: 'La salle',
    },
    {
      src: '/photos/restaurant/gallery-2.jpg',
      alt: 'Un dessert',
    },
    {
      src: '/photos/restaurant/gallery-3.jpg',
      alt: 'La deuxième salle',
    },
    {
      src: '/photos/restaurant/gallery-4.jpg',
      alt: 'Un plat',
    },
    {
      src: '/photos/restaurant/gallery-5.jpg',
      alt: 'Guide michelin',
    },
    {
      src: '/photos/restaurant/gallery-6.jpg',
      alt: 'Vu extérieur',
    },
  ];

  return (
    <>
      {/* Coffret Saint Thomas */}
      <LPSTPayPalForm value='6B3Z5RGG2FWWC' />
      {/* Coffret Maraichin */}
      <LPSTPayPalForm value='5LB97YPVDVSVJ' />
      {/* Coffret Découverte */}
      <LPSTPayPalForm value='XSHAZLWSQLDZA' />
      <LPSTGallery images={images} />
    </>
  );
};

export default Offer;
