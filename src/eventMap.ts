/**
 * Maps a Laravel RideEventOccurred payload ({ type, data }) to one or more
 * Socket.IO events to emit into ride:{bookingId} — matching the original spec.
 */

export interface LaravelEvent {
  type: string;
  data: Record<string, any>;
}

export interface FanOutEvent {
  event: string;
  payload: Record<string, any>;
}

export function mapToFanOut(le: LaravelEvent): FanOutEvent[] {
  const { type, data } = le;
  const bookingId = data.bookingId;

  switch (type) {
    case 'driver_location':
      return [
        {
          event: 'ride:driver_location',
          payload: {
            bookingId,
            lat: data.lat,
            lng: data.lng,
            headingDeg: data.headingDeg ?? null,
            etaToCustomerSeconds: data.etaToCustomerSeconds ?? null,
            ts: data.ts,
          },
        },
      ];

    case 'ride_assigned':
      return [{ event: 'ride:status_changed', payload: { bookingId, status: 'matched' } }];

    case 'driver_en_route':
      return [{ event: 'ride:status_changed', payload: { bookingId, status: 'driver_en_route' } }];

    case 'driver_arrived':
      return [
        {
          event: 'ride:driver_arrived_at_user_stop',
          payload: { bookingId, stopId: data.stopId },
        },
        { event: 'ride:status_changed', payload: { bookingId, status: 'driver_arrived' } },
      ];

    case 'going_to_next': {
      const etaToNextSeconds = data.etaMin != null ? Number(data.etaMin) * 60 : null;
      return [
        {
          event: 'ride:driver_left_user_stop',
          payload: {
            bookingId,
            stopId: data.stopId ?? null,
            nextStopId: data.nextStopId,
            etaToNextSeconds,
          },
        },
        { event: 'ride:status_changed', payload: { bookingId, status: 'going_to_next' } },
      ];
    }

    case 'ride_completed':
      return [
        {
          event: 'ride:completed',
          payload: {
            bookingId,
            totalAmount: data.total,
            paidStatus: data.paidStatus ?? null,
          },
        },
        { event: 'ride:status_changed', payload: { bookingId, status: 'completed' } },
      ];

    case 'ride_cancelled':
      return [
        {
          event: 'ride:status_changed',
          payload: { bookingId, status: 'cancelled', reason: data.reason ?? null },
        },
      ];

    case 'status_changed':
      return [{ event: 'ride:status_changed', payload: { bookingId, status: data.status } }];

    default:
      // Unknown type: still surface a status_changed so the client never silently misses an event.
      return [{ event: 'ride:status_changed', payload: { bookingId, status: type } }];
  }
}
