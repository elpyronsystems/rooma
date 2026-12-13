import '../core/api_client.dart';
import '../models/booking.dart';

class BookingsService {
  final ApiClient _client = ApiClient();

  Future<Booking> create({
    required String listingId,
    String? roomTypeId,
    DateTime? checkIn,
    DateTime? checkOut,
    required double totalAmount,
    String currency = 'GHS',
  }) async {
    final response = await _client.post('/bookings', body: {
      'listingId': listingId,
      if (roomTypeId != null) 'roomTypeId': roomTypeId,
      if (checkIn != null) 'checkIn': checkIn.toIso8601String(),
      if (checkOut != null) 'checkOut': checkOut.toIso8601String(),
      'totalAmount': totalAmount,
      'currency': currency,
    });

    // A 409 here means the dates are no longer available — the backend's
    // double-booking check rejected it. ApiException.message will already
    // contain that explanation for you to show the user.
    return Booking.fromJson(response);
  }

  /// Only the listing owner (landlord/hotel_manager) or an admin can call this.
  Future<Booking> confirm(String bookingId) async {
    final response = await _client.patch('/bookings/$bookingId/confirm');
    return Booking.fromJson(response);
  }
}
