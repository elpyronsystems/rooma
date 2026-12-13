/// Represents a single media item (photo or short video) on a listing.
class ListingMedia {
  final String id;
  final String mediaType; // "image" | "video"
  final String url;

  ListingMedia({required this.id, required this.mediaType, required this.url});

  factory ListingMedia.fromJson(Map<String, dynamic> json) {
    return ListingMedia(
      id: json['id'] as String,
      mediaType: json['mediaType'] as String,
      url: json['url'] as String,
    );
  }
}

/// Represents one of the four verticals from the roadmap: hostel, hotel,
/// rental, or sale. Vertical-specific fields (hostelDetails, hotelDetails,
/// etc.) are nullable since only one applies per listing, matching how
/// the backend structures them.
class Listing {
  final String id;
  final String type;
  final String title;
  final String? description;
  final double price;
  final String currency;
  final bool priceNegotiable;
  final String status;
  final String? address;
  final double? latitude;
  final double? longitude;
  final double averageRating;
  final int ratingCount;
  final List<ListingMedia> media;

  Listing({
    required this.id,
    required this.type,
    required this.title,
    this.description,
    required this.price,
    required this.currency,
    required this.priceNegotiable,
    required this.status,
    this.address,
    this.latitude,
    this.longitude,
    required this.averageRating,
    required this.ratingCount,
    required this.media,
  });

  factory Listing.fromJson(Map<String, dynamic> json) {
    return Listing(
      id: json['id'] as String,
      type: json['type'] as String,
      title: json['title'] as String,
      description: json['description'] as String?,
      // Prisma's Decimal fields arrive as JSON strings, not numbers —
      // parsing explicitly avoids a runtime type error here.
      price: double.parse(json['price'].toString()),
      currency: json['currency'] as String,
      priceNegotiable: json['priceNegotiable'] as bool? ?? false,
      status: json['status'] as String,
      address: json['address'] as String?,
      latitude: json['latitude'] != null ? (json['latitude'] as num).toDouble() : null,
      longitude: json['longitude'] != null ? (json['longitude'] as num).toDouble() : null,
      averageRating: json['averageRating'] != null
          ? double.parse(json['averageRating'].toString())
          : 0.0,
      ratingCount: json['ratingCount'] as int? ?? 0,
      media: json['media'] != null
          ? (json['media'] as List).map((m) => ListingMedia.fromJson(m)).toList()
          : [],
    );
  }
}
