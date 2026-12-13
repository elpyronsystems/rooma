import '../core/api_client.dart';
import '../models/listing.dart';

class SavedListingsService {
  final ApiClient _client = ApiClient();

  Future<List<Listing>> getAll() async {
    final response = await _client.get('/saved-listings');
    return (response as List).map((l) => Listing.fromJson(l)).toList();
  }

  Future<void> save(String listingId) async {
    await _client.post('/saved-listings/$listingId');
  }

  Future<void> unsave(String listingId) async {
    await _client.delete('/saved-listings/$listingId');
  }
}
