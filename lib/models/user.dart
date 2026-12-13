class User {
  final String id;
  final String fullName;
  final String phoneNumber;
  final String? email;
  final String role;

  User({
    required this.id,
    required this.fullName,
    required this.phoneNumber,
    this.email,
    required this.role,
  });

  factory User.fromJson(Map<String, dynamic> json) {
    return User(
      id: json['id'] as String,
      fullName: json['fullName'] as String,
      phoneNumber: json['phoneNumber'] as String,
      email: json['email'] as String?,
      role: json['role'] as String,
    );
  }
}
