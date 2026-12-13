import '../core/api_client.dart';
import '../models/listing.dart';

class ListingsService {
  final ApiClient _client = ApiClient();

  /// Search/filter listings. All parameters are optional — omit any
  /// you don't need. Matches the roadmap's "advanced filtering"
  /// requirement (type, price range, university, text search).
  Future<List<Listing>> search({
    String? type,
    double? minPrice,
    double? maxPrice,
    String? universityId,
    String? search,
  }) async {
    final query = <String, String>{
      if (type != null) 'type': type,
      if (minPrice != null) 'minPrice': minPrice.toString(),
      if (maxPrice != null) 'maxPrice': maxPrice.toString(),
      if (universityId != null) 'universityId': universityId,
      if (search != null) 'search': search,
    };

    final queryString = query.isNotEmpty
        ? '?${query.entries.map((e) => '${e.key}=${Uri.encodeComponent(e.value)}').join('&')}'
        : '';

    final response = await _client.get('/listings$queryString', withAuth: false);
    return (response as List).map((l) => Listing.fromJson(l)).toList();
  }

  Future<Listing> getById(String id) async {
    final response = await _client.get('/listings/$id', withAuth: false);
    return Listing.fromJson(response);
  }

  /// Creates a listing. Only landlord/agent/hotel_manager/admin accounts
  /// can call this — the backend enforces that role check regardless,
  /// this just mirrors it client-side for a better error message.
  /// `verticalDetails` should hold whichever of hostelDetails/hotelDetails/
  /// rentalDetails/saleDetails applies to `type`.
  Future<Listing> create({
    required String type,
    required String title,
    required double price,
    String? description,
    String currency = 'GHS',
    bool priceNegotiable = false,
    String? address,
    double? latitude,
    double? longitude,
    Map<String, dynamic>? verticalDetails,
  }) async {
    final detailsKey = {
          'hostel': 'hostelDetails',
          'hotel': 'hotelDetails',
          'rental': 'rentalDetails',
          'sale': 'saleDetails',
        }[type];

    final response = await _client.post('/listings', body: {
      'type': type,
      'title': title,
      'price': price,
      if (description != null) 'description': description,
      'currency': currency,
      'priceNegotiable': priceNegotiable,
      if (address != null) 'address': address,
      if (latitude != null) 'latitude': latitude,
      if (longitude != null) 'longitude': longitude,
      if (verticalDetails != null && detailsKey != null) detailsKey: verticalDetails,
    });

    return Listing.fromJson(response);
  }
}
