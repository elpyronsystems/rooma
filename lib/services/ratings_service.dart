import '../core/api_client.dart';

class Rating {
  final String id;
  final int rating;
  final String? comment;
  final String userFullName;

  Rating({required this.id, required this.rating, this.comment, required this.userFullName});

  factory Rating.fromJson(Map<String, dynamic> json) {
    return Rating(
      id: json['id'] as String,
      rating: json['rating'] as int,
      comment: json['comment'] as String?,
      userFullName: json['user']?['fullName'] as String? ?? 'Anonymous',
    );
  }
}

class RatingsService {
  final ApiClient _client = ApiClient();

  Future<List<Rating>> getForListing(String listingId) async {
    final response = await _client.get('/listings/$listingId/ratings', withAuth: false);
    return (response as List).map((r) => Rating.fromJson(r)).toList();
  }

  /// Rates 1-5, with an optional comment. Calling this again for the same
  /// listing updates your existing rating rather than creating a second one.
  Future<void> rate({required String listingId, required int rating, String? comment}) async {
    await _client.post('/listings/$listingId/ratings', body: {
      'rating': rating,
      if (comment != null) 'comment': comment,
    });
  }

  Future<void> deleteMyRating(String listingId) async {
    await _client.delete('/listings/$listingId/ratings');
  }
}
