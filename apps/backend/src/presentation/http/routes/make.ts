import { IRouter } from 'express';
import { Dependencies } from '@presentation/container';

/**
 * Decodes Latin-1 URL-encoded characters and capitalizes the first letter
 * @param str - The string to decode and capitalize
 * @returns The decoded and capitalized string
 */
function decodeAndCapitalize(str: string): string {
  if (!str) return '';

  // Decode Latin-1 percent-encoded characters (e.g., %EB -> ë)
  const decoded = str.replace(/%([0-9A-Fa-f]{2})/g, (_match, hex) => {
    return String.fromCharCode(parseInt(hex, 16));
  });

  // Capitalize: first letter uppercase, rest lowercase
  return decoded.charAt(0).toUpperCase() + decoded.slice(1).toLowerCase();
}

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
  router.post('/decode-name', async function decodeName(request, response, next) {
    const { firstName, lastName } = request.body;

    try {
      const cleanFirstName = decodeAndCapitalize(firstName || '');
      const cleanLastName = decodeAndCapitalize(lastName || '');

      dependencies.logger.info({
        message: 'Name decoded successfully',
        input: { firstName, lastName },
        output: { firstName: cleanFirstName, lastName: cleanLastName },
      });

      return response.status(200).json({
        firstName: cleanFirstName,
        lastName: cleanLastName,
        fullName: `${cleanFirstName} ${cleanLastName}`.trim(),
      });
    } catch (error) {
      return next(error);
    }
  });

  return router;
};
