class Booking {
  final String id;
  final String listingId;
  final String? roomTypeId;
  final String status;
  final DateTime? checkIn;
  final DateTime? checkOut;
  final double totalAmount;
  final String currency;

  Booking({
    required this.id,
    required this.listingId,
    this.roomTypeId,
    required this.status,
    this.checkIn,
    this.checkOut,
    required this.totalAmount,
    required this.currency,
  });

  factory Booking.fromJson(Map<String, dynamic> json) {
    return Booking(
      id: json['id'] as String,
      listingId: json['listingId'] as String,
      roomTypeId: json['roomTypeId'] as String?,
      status: json['status'] as String,
      checkIn: json['checkIn'] != null ? DateTime.parse(json['checkIn']) : null,
      checkOut: json['checkOut'] != null ? DateTime.parse(json['checkOut']) : null,
      totalAmount: double.parse(json['totalAmount'].toString()),
      currency: json['currency'] as String,
    );
  }
}
