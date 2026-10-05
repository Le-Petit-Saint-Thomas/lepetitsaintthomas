import type { Dependencies } from '@presentation/container';
import type { IRouter } from 'express';

/**
 * Decodes Latin-1 URL-encoded characters and capitalizes the first letter
 * @param str - The string to decode and capitalize
 * @returns The decoded and capitalized string
 */
const decodeAndCapitalize = (str: string): string => {
  if (!str) {
    return '';
  }
  // Decode Latin-1 percent-encoded characters (e.g., %EB -> ë)
  const decoded = str.replaceAll(/%(?<hex>[0-9A-Fa-f]{2})/gu, (_match, hex) =>
    String.fromCodePoint(Number.parseInt(hex, 16))
  );
  // Capitalize: first letter uppercase, rest lowercase
  return decoded.charAt(0).toUpperCase() + decoded.slice(1).toLowerCase();
};

export const Make = ({
  dependencies,
  router,
}: {
  dependencies: Dependencies;
  router: IRouter;
}): IRouter => {
  /**
   * POST /make/decode-name
   * Decodes Latin-1 URL-encoded names and capitalizes them
   *
   * Request body:
   * {
   *   "firstName": "Ga%EBtan",
   *   "lastName": "DUPONT"
   * }
   *
   * Response:
   * {
   *   "firstName": "Gaëtan",
   *   "lastName": "Dupont",
   *   "fullName": "Gaëtan Dupont"
   * }
   */
  router.post('/decode-name', (request, response, next) => {
    const { firstName, lastName } = request.body;

    try {
      const cleanFirstName = decodeAndCapitalize(firstName || '');
      const cleanLastName = decodeAndCapitalize(lastName || '');

      dependencies.logger.info({
        input: { firstName, lastName },
        message: 'Name decoded successfully',
        output: { firstName: cleanFirstName, lastName: cleanLastName },
      });

      return response.status(200).json({
        firstName: cleanFirstName,
        fullName: `${cleanFirstName} ${cleanLastName}`.trim(),
        lastName: cleanLastName,
      });
    } catch (error) {
      return next(error);
    }
  });

  return router;
};
