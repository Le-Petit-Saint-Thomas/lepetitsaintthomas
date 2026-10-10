import type { PublicAnnouncement } from '@lpst/api-hooks/types';

const isActiveAnnouncement = (
  data: unknown
): data is Required<PublicAnnouncement> =>
  !!data &&
  typeof data === 'object' &&
  'active' in data &&
  data.active === true &&
  'title' in data &&
  typeof data.title === 'string' &&
  'content' in data &&
  typeof data.content === 'string';

/** Keep the announcement in the first paint without making API outages block it. */
export const getPublicAnnouncement = async (
  apiUrl: string
): Promise<PublicAnnouncement> => {
  try {
    const response = await fetch(`${apiUrl}/announcement/public`, {
      next: { revalidate: 30 },
      signal: AbortSignal.timeout(1500),
    });
    if (!response.ok) {
      return { active: false };
    }
    const data: unknown = await response.json();
    if (!isActiveAnnouncement(data)) {
      return { active: false };
    }
    return { active: true, content: data.content, title: data.title };
  } catch {
    return { active: false };
  }
};
