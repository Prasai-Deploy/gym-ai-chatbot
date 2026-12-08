import { httpClient } from './httpClient';

export interface PlatformGym {
  id: string;
  name: string;
  slug: string;
  status: string;
  ownerId: string | null;
}

export interface GymSetup {
  name: string;
  slug: string;
  locationName: string;
  ownerId: string;
}

interface GymDirectory {
  items: PlatformGym[];
  total: number;
  page: number;
}

const path = '/platform/gyms';

export const platformApi = {
  listGyms: (page: number, search: string): Promise<{ data: GymDirectory }> =>
    httpClient.get(path, { params: { page, search } }),
  createGym: (setup: GymSetup): Promise<{ data: { id: string; created: boolean } }> =>
    httpClient.post(path, setup),
  assignOwner: (gymId: string, ownerId: string): Promise<{ data: { id: string } }> =>
    httpClient.put(path + '/' + encodeURIComponent(gymId) + '/owner', { ownerId }),
};
