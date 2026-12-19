import { apiRequest } from './api-client';
import { normalizeDestinationCard } from './destination-api';
import type { DestinationCardItem, RawDestination } from './destination-api';

export async function getRecommendedDestinations(
  token: string | null,
): Promise<DestinationCardItem[]> {
  const destinations = await apiRequest<RawDestination[]>(
    '/destinations/recommended?limit=4',
    { token },
  );

  return destinations.map(normalizeDestinationCard);
}