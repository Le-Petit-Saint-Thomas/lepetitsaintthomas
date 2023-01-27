import { ReactElement } from 'react';
import Button, { ButtonColor, ButtonStyle } from './Button';

// TODO: URL based on ENV (prod & dev)
const URL = 'https://lepetitsaintthomas.com/';

const Buttons: Record<string, Record<string, string>> = {
  /*reserve: {
    name: 'Réserver',
    url: 'https://lepetitsaintthomas/reserve',
    color: ButtonColor.Orange,
    style: ButtonStyle.Outline,
  },*/
  offer: {
    name: 'Offrir',
    url: 'https://lepetitsaintthomas/offer',
    color: ButtonColor.Gray,
    style: ButtonStyle.Outline,
    trailingIcon: '/icons/cadeau.png',
  },
};

const Tabs: Array<string> = [
  'À propos',
  'Bar à vins',
  'Restaurants',
  'Traiteur',
  'Les Villas',
  'Contact',
];

export default function Navbar(): ReactElement {
  return (
    <nav className="bg-white border-gray-200 px-2 sm:px-4 py-2.5 rounded dark:bg-gray-900">
      <div className="container flex flex-wrap items-center justify-between mx-auto">
        <a href={URL} className="flex items-center">
          <img
            src="/logos/orange-navbar.png"
            className="h-6 mr-3 sm:h-9"
            alt="Le Petit Saint Thomas Logo"
          />
        </a>
        <div className="flex md:order-2">
          {/*{Object.values(Buttons).forEach((value: Record<string, string>, index: number) => {
                return (
                    <Button key={index}
                            onClick={() => console.log(value.url)}
                            color={value.color as ButtonColor}
                            style={value.style as ButtonStyle}
                            text={value.name}
                            trailingIcon={value.trailingIcon}
                    />
                );
              })}*/}
          <Button
            onClick={() => console.log('https://lepetitsaintthomas/reserve')}
            color={ButtonColor.Orange}
            style={ButtonStyle.Outline}
            text={'Réserver'}
          />
          <span className="mx-2"></span>
          <Button
            onClick={() => console.log('https://lepetitsaintthomas/offer')}
            color={ButtonColor.Gray}
            style={ButtonStyle.Outline}
            text={'Offrir'}
            trailingIcon={'/icons/present-gray.png'}
          />
          <button
            data-collapse-toggle="navbar-sticky"
            type="button"
            className="inline-flex items-center p-2 text-sm text-gray-500 rounded-lg md:hidden hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-gray-200 dark:text-gray-400 dark:hover:bg-gray-700 dark:focus:ring-gray-600"
            aria-controls="navbar-sticky"
            aria-expanded="false"
          >
            <span className="sr-only">Open main menu</span>
            <svg
              className="w-6 h-6"
              aria-hidden="true"
              fill="currentColor"
              viewBox="0 0 20 20"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                fillRule="evenodd"
                d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 10a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 15a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z"
                clipRule="evenodd"
              ></path>
            </svg>
          </button>
        </div>
        <div
          className="items-center justify-between hidden w-full md:flex md:w-auto md:order-1"
          id="navbar-sticky"
        >
          <ul className="flex flex-col p-4 mt-4 border border-gray-100 rounded-lg bg-gray-50 md:flex-row md:space-x-8 md:mt-0 md:text-sm md:font-medium md:border-0 md:bg-white dark:bg-gray-800 md:dark:bg-gray-900 dark:border-gray-700">
            {Tabs.map((text: string, index: number) => {
              return (
                <li key={index}>
                  <a
                    href="#"
                    className="block py-2 pl-3 pr-4 text-black bg-blue-700 rounded md:p-0"
                    aria-current="page"
                  >
                    {text}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </nav>
  );
}

export {};
